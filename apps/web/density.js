/* Aggregate by city once per time window, then lay out collision-free symbols in screen space. */
const denseThreshold=48;
let activeBuckets=[],barBins=[],basePaintKey='',lastBarWindow=null,lastBarWidth=0;
function paintAtlasLayers(markup){
  if(!atlas.firstElementChild||!atlas.querySelector('#atlas-base')){
    atlas.innerHTML='<g id="atlas-base"></g><g id="atlas-data"></g>';basePaintKey='';
  }
  if(basePaintKey!==geometryKey){byId('atlas-base').innerHTML=baseGeometry;basePaintKey=geometryKey;}
  byId('atlas-data').innerHTML=markup;
}
function compactCount(n){return n<1000?String(n):n<10000?(n/1000).toFixed(1).replace(/\.0$/,'')+'k':(n/10000).toFixed(1).replace(/\.0$/,'')+'万';}
function geographicGroups(items){
  const citiesInView=aggregatePlaces(items).nodes;
  if(citiesInView)return citiesInView;
  const degrees=state.zoom<1.5?10:state.zoom<2.7?6:3;
  if(windowMemo.tiles?.items===items&&windowMemo.tiles.degrees===degrees)return windowMemo.tiles.cells;
  if(windowMemo.tileKeys?.degrees!==degrees)windowMemo.tileKeys={degrees,keys:new Map()};
  const cells=new Map(),keys=windowMemo.tileKeys.keys,unknown=[];
  for(let i=0;i<items.length;i++){
    const row=items[i];
    const ids=places(row);
    if(!ids.length){unknown.push(row);continue;}
    for(const id of ids){
      let key=keys.get(id);
      if(key===undefined){const c=cities[id];if(!c)continue;key=Math.floor((c[1]+180)/degrees)*256+Math.floor((c[2]+90)/degrees);keys.set(id,key);}
      let group=cells.get(key);
      if(!group){group={id,ids:new Set(),positions:[],count:0};cells.set(key,group);}
      group.ids.add(id);
      if(group.positions.at(-1)!==i){group.positions.push(i);group.count++;}
    }
  }
  const result=[...cells.values()].sort((a,b)=>b.count-a.count);
  windowMemo.tiles={items,degrees,cells:result,unknown};
  return result;
}
function visibleRecordOrgs(row){
  return row.org.filter((id,i,orgs)=>inOrg(id)&&(state.org==='all'||state.org===id)&&orgs.indexOf(id)===i);
}
function bucketIndex(nodes,items){
  let index=windowMemo.bucketIndex;
  if(index?.items!==items){
    const orgNames=owner().orgs.filter(id=>state.org==='all'||state.org===id);
    const orgIndex=new Map(orgNames.map((id,i)=>[id,i]));
    const memberships=items.map(row=>row.org.length===1?orgIndex.get(row.org[0]):
      visibleRecordOrgs(row).map(org=>orgIndex.get(org)));
    index={items,orgNames,memberships,seen:new Uint32Array(items.length),generation:0};
    windowMemo.bucketIndex=index;
  }
  if(index.nodes===nodes)return index;
  index.nodes=nodes;
  index.cells=nodes.map(node=>node.positions);
  // Some legacy sources can supply overlapping IDs. Keep one entry per ID in a hotspot.
  if(windowMemo.index.byKey.size!==windowMemo.index.rows.length){
    const canonical=new Map();
    for(const cell of index.cells)for(const pos of cell)canonical.set(items[pos].id,pos);
    index.cells=index.cells.map(cell=>cell.map(pos=>canonical.get(items[pos].id)));
  }
  return index;
}
function bucketRecords(indices,index,rows){
  const weights=new Float64Array(index.orgNames.length);
  let count=0;
  // Reuse one marker per record across buckets and frames. Rebuilding a string-ID
  // Set for every moving hotspot makes large multi-city meetings expensive to pan.
  if(index.generation===0xffffffff){index.seen.fill(0);index.generation=0;}
  const generation=++index.generation;
  for(const cell of indices)for(const n of index.cells[cell]){
    if(index.seen[n]===generation)continue;
    index.seen[n]=generation;count++;
    if(rows)rows.push(index.items[n]);
    const membership=index.memberships[n];
    if(typeof membership==='number')weights[membership]++;
    else if(membership)for(const org of membership)weights[org]+=1/membership.length;
  }
  const orgs=new Map();
  weights.forEach((weight,i)=>{if(weight)orgs.set(index.orgNames[i],weight);});
  return {count,orgs};
}
function denseSymbols(items,w,h){
  const nodes=geographicGroups(items);
  const step=Math.max(w<650?54:58,Math.sqrt(w*h/170)),grid=new Map(),groups=[];
  for(const [index,node] of nodes.entries()){
    const coord=point(node.id);if(!screenVisible(coord,w,h))continue;
    const projected=project(coord),x=Math.max(22,Math.min(w-22,projected[0])),y=Math.max(22,Math.min(h-22,projected[1])),gx=Math.floor(x/step),gy=Math.floor(y/step);let cluster=null;
    for(let dx=-1;dx<=1&&!cluster;dx++)for(let dy=-1;dy<=1&&!cluster;dy++){
      for(const near of grid.get((gx+dx)+','+(gy+dy))||[])if(Math.hypot(near.x-x,near.y-y)<step){cluster=near;break;}
    }
    if(!cluster){cluster={x,y,places:[],indices:[],placeCount:0};groups.push(cluster);const key=gx+','+gy;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(cluster);}
    cluster.places.push(node);cluster.indices.push(index);cluster.placeCount+=node.ids?.size||1;
  }
  // A pan often moves a symbol without changing which geographic cells it contains.
  // Keep just the last frame for this permission-filtered, time-specific set of nodes.
  const index=bucketIndex(nodes,items);
  const previous=windowMemo.bucketCache?.nodes===nodes?windowMemo.bucketCache.summaries:null;
  const summaries=new Map();windowMemo.bucketCache={nodes,summaries};
  activeBuckets=groups;hitEntries=[];
  let symbols='';const captions=[];
  for(const [i,c] of groups.entries()){
    const key=c.indices.join(','),summary=previous?.get(key)||bucketRecords(c.indices,index);
    summaries.set(key,summary);c.orgs=summary.orgs;c.count=summary.count;
    const r=Math.min(step*.40,8+Math.log2(c.count+1)*1.08),circle=2*Math.PI*r;
    const ranked=[...c.orgs].sort((a,b)=>b[1]-a[1]),total=ranked.reduce((n,v)=>n+v[1],0);
    const label=cities[c.places[0].id][0]+(c.placeCount>1?' 等 '+c.placeCount+' 处地点':'')+' · '+c.count+' 条活动记录';
    symbols+='<g transform="translate('+dp(c.x)+' '+dp(c.y)+')" '+hit('bucket',[i],label)+'><title>'+esc(label)+'</title><circle r="'+(r+2)+'" fill="var(--wa-surface)" stroke="var(--wa-muted)" stroke-width=".9"/><circle r="'+r+'" fill="var(--wa-paper)" stroke="var(--wa-line)" stroke-width="3"/>';
    let offset=0;
    for(const [org,count] of ranked.slice(0,3)){
      const seg=Math.max(.01,circle*count/total);
      symbols+='<circle r="'+r+'" fill="none" stroke="'+orgColor(org)+'" stroke-width="3" stroke-dasharray="'+dp(seg)+' '+dp(circle-seg)+'" stroke-dashoffset="'+dp(-offset)+'" transform="rotate(-90)"/>';offset+=seg;
    }
    if(captions.length<(w<650?3:7)){
      const name=cities[c.places[0].id][0],length=Array.from(name).length*11;
      const x=c.x,y=c.y+r+14;
      if(length<110&&x-length/2>12&&x+length/2<w-12&&y<h-12&&
        !groups.some(g=>g!==c&&Math.abs(g.x-x)<length/2+20&&Math.abs(g.y-y)<24)&&
        !captions.some(g=>Math.abs(g.x-x)<(length+g.length)/2+5&&Math.abs(g.y-y)<15)){
        captions.push({x,y,length,name});
      }
    }
    symbols+='<text class="cluster-count" dy=".34em">'+compactCount(c.count)+'</text></g>';
  }
  const selected=atlasIndexForScope().byKey.get(state.selected);
  symbols+=captions.map(c=>'<text class="cluster-name" text-anchor="middle" x="'+dp(c.x)+'" y="'+dp(c.y)+'">'+esc(c.name)+'</text>').join('');
  if(selected){symbols='<g opacity=".38">'+symbols+'</g>';
    const stroke=lineStyle(selected);const ids=places(selected).filter(id=>cities[id]),hub=ids.length>2?sharedHub(selected,ids):null;
    const arcs=hub?ids.map(id=>[point(id),hub]):ids.length===2?[[point(ids[0]),point(ids[1])]]:[];
    for(const [a,b] of arcs){const d=geoPath(lineGeom(a,b));if(d)symbols+=pathTag(d,'fill="none" stroke="'+stroke.color+'" stroke-width="'+(stroke.width+1)+'" stroke-dasharray="5 4" pointer-events="none"');}
    for(const id of ids)if(screenVisible(point(id),w,h)){const [x,y]=project(point(id));symbols+='<circle cx="'+dp(x)+'" cy="'+dp(y)+'" r="6" fill="var(--wa-primary)" stroke="white" stroke-width="2"/>';}
    if(hub&&screenVisible(hub,w,h)){const [x,y]=project(hub);symbols+='<path transform="translate('+dp(x)+' '+dp(y)+')" d="M0 -7L7 0 0 7 -7 0Z" fill="white" stroke="var(--wa-primary)" stroke-width="2"/>';}
  }
  paintAtlasLayers(symbols);
}
function openBucket(index){
  const bucket=activeBuckets[index];if(!bucket)return;
  const name=bucket.places.slice(0,2).map(n=>cities[n.id][0]).join('、')+(bucket.placeCount>2?'等 '+bucket.placeCount+' 处':'');
  const rows=[];
  bucketRecords(bucket.indices,windowMemo.bucketIndex,rows);
  openAtlasList(name,rows.sort((a,b)=>b.start-a.start));
}
function histogram(items,a,b,width){
  const n=Math.max(20,Math.min(84,Math.floor(width/10)));
  if(lastBarWindow!==items||lastBarWidth!==n){
    barBins=Array.from({length:n},()=>[]);
    for(const row of items){const bin=Math.max(0,Math.min(n-1,Math.floor((row.start-a)/(b-a)*n)));barBins[bin].push(row);}
    lastBarWindow=items;lastBarWidth=n;
  }
  const peak=Math.sqrt(Math.max(...barBins.map(v=>v.length)));
  return barBins.map((rows,i)=>rows.length?'<button class="time-bin" data-bin="'+i+'" style="left:'+i/n*100+'%;width:'+100/n+'%;--bar:'+Math.round(4+20*Math.sqrt(rows.length)/peak)+'px" aria-label="'+esc(clock(a+i*(b-a)/n)+' 起 · '+rows.length+' 条活动')+'" title="'+rows.length+' 条活动"></button>':'').join('');
}

