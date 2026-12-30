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
const clusterCountFormat=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1,useGrouping:false});
function compactCount(n){return clusterCountFormat.format(n);}
function visibleRecordOrgs(row){
  return row.org.filter((id,i,orgs)=>inOrg(id)&&(state.org==='all'||state.org===id)&&orgs.indexOf(id)===i);
}
// Reuse only immutable metadata in the current, permission-filtered time window.
// Publication, calendar revision and position are resolved before aggregation.
function indexFrame(items){
  const win=windowMemo;
  if(!win.spatial){
    const orgNames=owner().orgs.filter(id=>state.org==='all'||state.org===id);
    win.spatial={orgNames,orgIndex:new Map(orgNames.map((id,i)=>[id,i])),rows:[],cities:new Map()};
  }
  const {orgNames,orgIndex,rows,cities:known}=win.spatial;
  const memberships=new Array(items.length),unknown=[],locations=new Array(items.length);
  let distinct=0;
  const counted={};
  for(let i=0;i<items.length;i++){
    const row=items[i],slot=win.slots[i],ids=places(row);
    if(!ids.length){unknown.push(row);continue;}
    let info=rows[slot];
    if(!info||info.row!==row||info.ids!==ids){
      const membership=row.org.length===1?orgIndex.get(row.org[0]):visibleRecordOrgs(row).map(id=>orgIndex.get(id));
      const spots=[];
      for(const id of ids){
        if(!cities[id])continue;
        let spot=known.get(id);
        if(!spot){spot={id};known.set(id,spot);}
        spots.push(spot);
      }
      info=rows[slot]={row,ids,membership,spots};
    }
    memberships[i]=info.membership;
    locations[i]=info.spots;
    for(const spot of info.spots)if(spot.frame!==counted){
      spot.frame=counted;distinct++;
    }
  }
  return {items,orgNames,memberships,unknown,locations,distinct,seen:new Uint32Array(items.length),generation:0};
}

function geographicGroups(items){
  let frame=windowMemo.bucketIndex;
  if(frame?.items!==items)frame=windowMemo.bucketIndex=indexFrame(items);
  const degrees=frame.distinct<1800?0:state.zoom<1.5?10:state.zoom<2.7?6:3;
  if(frame.degrees===degrees)return frame.nodes;
  const groups=new Map(),counted={};
  for(let i=0;i<items.length;i++){
    const locations=frame.locations[i];
    if(!locations)continue;
    for(const spot of locations){
      const id=spot.id;
      if(degrees&&spot.degrees!==degrees){
        const c=cities[id];
        spot.tile=Math.floor((c[1]+180)/degrees)*256+Math.floor((c[2]+90)/degrees);
        spot.degrees=degrees;
      }
      const key=degrees?spot.tile:id;
      let node=groups.get(key);
      if(!node){node={id,count:0,positions:[],placeCount:0};groups.set(key,node);}
      if(spot.group!==counted){node.placeCount++;spot.group=counted;}
      if(node.positions.at(-1)!==i){node.count++;node.positions.push(i);}
    }
  }
  frame.degrees=degrees;
  frame.nodes=[...groups.values()].sort((a,b)=>b.count-a.count);
  frame.cells=frame.nodes.map(node=>node.positions);
  // Some legacy sources can supply overlapping IDs. Keep one entry per ID in a hotspot.
  if(windowMemo.index.byKey.size!==windowMemo.index.rows.length){
    const canonical=new Map();
    for(const cell of frame.cells)for(const pos of cell)canonical.set(items[pos].id,pos);
    frame.cells=frame.cells.map(cell=>cell.map(pos=>canonical.get(items[pos].id)));
  }
  return frame.nodes;
}
function bucketRecords(indices,index,rows){
  const weights=new Float64Array(index.orgNames.length);
  let count=0,rank=0;
  // Reuse one marker per record across buckets and frames. Rebuilding a string-ID
  // Set for every moving hotspot makes large multi-city meetings expensive to pan.
  if(index.generation===0xffffffff){index.seen.fill(0);index.generation=0;}
  const generation=++index.generation;
  for(const cell of indices)for(const n of index.cells[cell]){
    if(index.seen[n]===generation)continue;
    index.seen[n]=generation;count++;
    if(rows)rows.push(index.items[n]);
    else rank=Math.max(rank,index.ranks[n]);
    const membership=index.memberships[n];
    if(typeof membership==='number')weights[membership]++;
    else if(membership)for(const org of membership)weights[org]+=1/membership.length;
  }
  const orgs=new Map();
  weights.forEach((weight,i)=>{if(weight)orgs.set(index.orgNames[i],weight);});
  return {count,orgs,rank};
}
function denseSymbols(items,w,h){
  // Keep aggregate targets clear of the map overlays. Group at the final
  // screen positions so moving targets inward cannot stack them.
  const frame=atlas.getBoundingClientRect();
  const header=byId('atlas-head').getBoundingClientRect();
  const compose=byId('composer').getBoundingClientRect();
  const controls=byId('map-controls').getBoundingClientRect();
  const top=header.height?header.bottom-frame.top:0;
  const bottom=compose.height?compose.top-frame.top:h;
  const controlsBelow=controls.top-frame.top>(top+bottom)/2;
  const overlaps=(x,margin)=>controls.height&&x+margin>controls.left-frame.left&&x-margin<controls.right-frame.left;
  const upperEdge=(x,margin)=>!controlsBelow&&overlaps(x,margin)?Math.max(top,controls.bottom-frame.top):top;
  const lowerEdge=(x,margin)=>controlsBelow&&overlaps(x,margin)?Math.min(bottom,controls.top-frame.top):bottom;
  const nodes=geographicGroups(items);
  // Leave space for touch targets and state badges at world scale. Preserve
  // finer detail for local views and small sets of distinct places.
  const base=w<650?54:58;
  const spacing=nodes.length>48?Math.max(base,(w<650?76:68)/Math.max(1,state.zoom)):base;
  const step=Math.max(spacing,Math.sqrt(w*h/170)),grid=new Map(),groups=[];
  const radius=count=>Math.min(21,Math.max(13,count>=1000?19:0,8+Math.log2(count+1)*.88));
  const inset=27;
  for(const [index,node] of nodes.entries()){
    const coord=point(node.id);if(!screenVisible(coord,w,h))continue;
    const projected=project(coord),x=Math.max(inset,Math.min(w-inset,projected[0]));
    const upper=upperEdge(x,inset);
    const y=Math.max(upper+inset,Math.min(lowerEdge(x,inset)-inset,projected[1]));
    const gx=Math.floor(x/step),gy=Math.floor(y/step);let cluster=null;
    for(let dx=-1;dx<=1&&!cluster;dx++)for(let dy=-1;dy<=1&&!cluster;dy++){
      for(const near of grid.get((gx+dx)+','+(gy+dy))||[])if(Math.hypot(near.x-x,near.y-y)<step){cluster=near;break;}
    }
    if(!cluster){cluster={x,y,places:[],indices:[],placeCount:0};groups.push(cluster);const key=gx+','+gy;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(cluster);}
    cluster.places.push(node);cluster.indices.push(index);cluster.placeCount+=node.placeCount;
  }
  // A pan often moves a symbol without changing which geographic cells it contains.
  // Keep just the last frame for this permission-filtered, time-specific set of nodes.
  const index=windowMemo.bucketIndex;
  const minute=state.timeView==='days'?NOW:Math.min(state.t,NOW);
  const changed=index.minute!==minute||index.mode!==state.timeView;
  const previous=windowMemo.bucketCache?.nodes===nodes&&!changed?windowMemo.bucketCache.summaries:null;
  if(changed){
    index.minute=minute;
    index.mode=state.timeView;
    index.routes=[];
    index.ranks=new Uint8Array(items.length);
    for(let i=0;i<items.length;i++){
      const rank=index.ranks[i]=activityRank(items[i]);
      if((rank===3||rank===4)&&index.routes.length<12&&places(items[i]).length>1)
        index.routes.push(items[i]);
    }
  }
  const summaries=new Map();windowMemo.bucketCache={nodes,summaries};
  activeBuckets=groups;hitEntries=[];
  let symbols='',pulses=0;const captions=[];
  for(const [i,c] of groups.entries()){
    const key=c.indices.join(','),summary=previous?.get(key)||bucketRecords(c.indices,index);
    summaries.set(key,summary);c.orgs=summary.orgs;c.count=summary.count;
    const r=radius(c.count),circle=2*Math.PI*r;
    const ranked=[...c.orgs].sort((a,b)=>b[1]-a[1]),total=d3.sum(ranked,entry=>entry[1]);
    const label=cities[c.places[0].id][0]+(c.placeCount>1?' 等 '+c.placeCount+' 处地点':'')+' · '+c.count+' 条活动记录'+activityState(summary.rank);
    symbols+='<g transform="translate('+dp(c.x)+' '+dp(c.y)+')" '+hit('bucket',[i],label)+'><title>'+esc(label)+'</title><circle r="22" fill="transparent"/><circle r="'+(r+2)+'" fill="var(--wa-surface)"/><circle r="'+r+'" fill="var(--wa-paper)" stroke="var(--wa-line)" stroke-width="2"/>';
    let offset=0;
    for(const [org,count] of ranked.slice(0,3)){
      const seg=Math.max(.01,circle*count/total);
      symbols+='<circle r="'+r+'" fill="none" stroke="'+orgColor(org)+'" stroke-width="3" stroke-dasharray="'+dp(seg)+' '+dp(circle-seg)+'" stroke-dashoffset="'+dp(-offset)+'" transform="rotate(-90)"/>';offset+=seg;
    }
    if(captions.length<(w<650?3:7)){
      const name=cities[c.places[0].id][0],x=c.x;
      const half=Array.from(name).length*6+4;
      if(half<=64&&x>=half&&x<=w-half){
        // Reserve the lower right for the activity badge. Keep text outside
        // all other tap areas, even before their summaries have been drawn.
        for(const y of [c.y-34,c.y+38]){
          if(y<upperEdge(x,half)+10||y>lowerEdge(x,half)-10)continue;
          if(groups.some(g=>g!==c&&Math.abs(g.x-x)<half+26&&Math.abs(g.y-y)<36))continue;
          if(captions.some(g=>Math.abs(g.x-x)<half+g.half&&Math.abs(g.y-y)<21))continue;
          captions.push({x,y,half,name});break;
        }
      }
    }
    const badge=summary.rank>1?activityBadge(summary.rank,0,0,r+2,summary.rank>=3&&pulses++<6):'';
    symbols+='<text class="cluster-count" dy=".34em">'+compactCount(c.count)+'</text>'+badge+'</g>';
  }
  const selected=atlasIndexForScope().byKey.get(state.selected);
  symbols+=captions.map(c=>'<text class="cluster-name" dy=".34em" text-anchor="middle" x="'+dp(c.x)+'" y="'+dp(c.y)+'">'+esc(c.name)+'</text>').join('');
  if(!selected){
    // Show a bounded set of real multi-city links. Never connect cluster centroids.
    let paths='';
    const shown=new Set();
    for(const row of index.routes){
      const ids=places(row).filter(id=>cities[id]);
      const key=[...ids].sort().join('/');
      if(ids.length<2||ids.length>6||shown.has(key)||!ids.some(id=>screenVisible(point(id),w,h)))continue;
      const hub=ids.length>2?sharedHub(row,ids):point(ids[1]);
      for(const id of ids.length>2?ids:ids.slice(0,1)){
        paths+=pathTag(geoPath(lineGeom(point(id),hub)),'class="activity-flow" fill="none" opacity=".68" stroke-width="1.8" stroke-dasharray="4 7" pointer-events="none"');
      }
      shown.add(key);
      if(shown.size>=(w<650?2:4))break;
    }
    symbols=paths+symbols;
  }else{symbols='<g opacity=".38">'+symbols+'</g>';
    const stroke=lineStyle(selected);const ids=places(selected).filter(id=>cities[id]),hub=ids.length>2?sharedHub(selected,ids):null;
    const arcs=hub?ids.map(id=>[point(id),hub]):ids.length===2?[[point(ids[0]),point(ids[1])]]:[];
    for(const [a,b] of arcs){const d=geoPath(lineGeom(a,b));if(d)symbols+=pathTag(d,routeMotion(activityRank(selected))+'fill="none" stroke="'+stroke.color+'" stroke-width="'+(stroke.width+1)+'" stroke-dasharray="5 4" pointer-events="none"');}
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
  openAtlasList(name,rows.sort((a,b)=>activityRank(b)-activityRank(a)||b.start-a.start));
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

