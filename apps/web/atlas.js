const atlas=byId('atlas');
const grat=d3.geoGraticule().step([30,30])();
const point=id=>cities[id].slice(1);
const lineGeom=(a,b)=>({type:'LineString',coordinates:[a,b]});
let geometryKey='',baseGeometry='',project,geoPath,hitEntries=[],cameraAdjusted=false;
let framedScope='',mapHasVisiblePlaces=false;
const dp=x=>Math.round(x*10)/10;
function sharedHub(m,ids){
  if(m.hub&&ids.length===m.cities.length)return m.hub;
  const pts=ids.map(point), center=d3.geoCentroid({type:'MultiPoint',coordinates:pts});
  if(ids.length===2)center[1]=Math.min(76,center[1]+6);
  return center;
}
function projectionFor(w,h){
  if(state.proj==='globe')return d3.geoOrthographic().rotate(state.rot).translate([w/2,h/2]).scale(Math.min(w*.46,h*.455)*state.zoom).precision(.35);
  const size=w<650?Math.min(w/2.45,h/2.4):Math.min(w/5.58,h/2.62);
  return d3.geoNaturalEarth1().rotate([state.lon,0]).translate([w/2,h*.52+state.dy*h]).scale(size*state.zoom).precision(.3);
}
function pathTag(d,attrs){return d?'<path d="'+d+'" '+attrs+'/>':'';}
function screenVisible(p,w,h){
  if(state.proj==='globe'&&d3.geoDistance([-state.rot[0],-state.rot[1]],p)>Math.PI/2-.012)return false;
  const [x,y]=project(p);return x>3&&x<w-3&&y>3&&y<h-3;
}
function hit(action,ids,title){const index=hitEntries.push({action,ids,title})-1;return 'class="hit" data-hit="'+index+'" tabindex="0" role="button" aria-label="'+esc(title)+'"';}
function centerOnCoordinates(center,w,h){
  if(state.proj==='globe'){state.rot=[-center[0],-center[1]];return;}
  state.lon=-center[0];state.dy=0;
  if(w&&h)state.dy=Math.max(-.55,Math.min(.55,(h/2-projectionFor(w,h)(center)[1])/h));
}
function frameVisibleRecords(records,w=atlas.clientWidth,h=atlas.clientHeight){
  if(!records.length||!w||!h)return false;
  const groups=geographicGroups(records);
  if(!groups.length)return false;
  const coords=groups.map(group=>point(group.id));
  const centroid=d3.geoCentroid({type:'MultiPoint',coordinates:coords});
  const center=centroid.every(Number.isFinite)?centroid:coords[0];
  // Fill portrait space around a lone site without changing manual zoom or multi-site framing.
  state.zoom=state.proj==='flat'&&coords.length===1&&w<650
    ? Math.max(1,Math.min(1.7,h/w*1.05)) : 1;
  centerOnCoordinates(center,w,h);
  if(state.proj==='flat'&&coords.length>1){
    const projection=projectionFor(w,h);
    let extent=1;
    for(const coord of coords){
      const [x,y]=projection(coord);
      extent=Math.max(extent,Math.abs(x-w/2)/(w*.42),Math.abs(y-h/2)/(h*.39));
    }
    state.zoom=Math.max(.75,1/extent);
    centerOnCoordinates(center,w,h);
  }
  project=projectionFor(w,h);
  // Widely separated locations may straddle the globe or fall beyond a phone's flat map.
  if(!coords.some(coord=>screenVisible(coord,w,h)))centerOnCoordinates(coords[0],w,h);
  return true;
}
function syncVisiblePlaces(){
  const visible=hitEntries.some(entry=>entry.action==='city'||entry.action==='bucket');
  if(mapHasVisiblePlaces===visible)return;
  mapHasVisiblePlaces=visible;
  if(!page()&&state.timeView==='days')renderMapContext();
}
// Fit the selected route into the unobscured part of the map. Keep this
// transform local to the preview so closing it restores the full viewport.
function previewProjection(w,h){
  const projection=projectionFor(w,h),view=page();
  if(!state.selected||!['preview','activity'].includes(view?.type))return projection;
  const item=atlasIndexForScope().byKey.get(state.selected);
  const ids=item&&places(item);
  if(!ids?.length)return projection;
  const key=[w,h,state.proj,panel.offsetWidth,panel.offsetHeight].join('/');
  if(view.frame?.key!==key){
    const map=atlas.getBoundingClientRect(),sheet=panel.getBoundingClientRect();
    const top=Math.max(0,byId('map-query').getBoundingClientRect().bottom-map.top)+12;
    const bottom=sheet.width>w*.75?sheet.top-map.top:h;
    const right=sheet.width>w*.75?w:sheet.left-map.left;
    const coords=ids.map(id=>projection(point(id)));
    const [x0,x1]=d3.extent(coords,p=>p[0]),[y0,y1]=d3.extent(coords,p=>p[1]);
    if(bottom-top<90||right<120)return projection;
    const fit=Math.max(.25,Math.min(1,(right-84)/Math.max(1,x1-x0),(bottom-top-62)/Math.max(1,y1-y0)));
    const [tx,ty]=projection.translate();
    view.frame={key,fit,dx:right/2-tx-fit*((x0+x1)/2-tx),dy:(top+bottom)/2-ty-fit*((y0+y1)/2-ty)};
  }
  const {fit,dx,dy}=view.frame,[tx,ty]=projection.translate();
  return projection.scale(projection.scale()*fit).translate([tx+dx,ty+dy]);
}
// The whole caption belongs to its existing keyboard target. Never add a second tab stop.
function mapCaption(title,x,y,w,meta,above=false){
  const chars=Array.from(title);
  const short=chars.length>15?chars.slice(0,14).join('')+'…':title;
  const width=Math.min(w-20,252,Math.max(154,Array.from(short).length*14+32,meta.length*10+26));
  const side=x+width+20<w?x+16:x-width-16;
  const left=Math.min(w-width-8,Math.max(8,above?x-width/2:side));
  const top=Math.max(8,y-(above?65:48));
  return '<g data-map-caption transform="translate('+dp(left)+' '+dp(top)+')">'+
    '<rect width="'+width+'" height="46" rx="9"/><circle cx="13" cy="14" r="3"/>'+
    '<text x="22" y="18" class="caption-meta">'+esc(meta)+'</text>'+
    '<text x="11" y="37" class="caption-title">'+esc(short)+'</text></g>';
}
// Keep camera input synchronous, but project the last position only once per frame.
// An immediate redraw (scope change, resize, release) supersedes any queued paint.
let cameraFrame=null,gesture=null,ignoreClick=false;
function queueCamera(){
  if(cameraFrame===null)cameraFrame=requestAnimationFrame(()=>{cameraFrame=null;drawMap();});
}
function drawMap(){
  if(cameraFrame!==null){cancelAnimationFrame(cameraFrame);cameraFrame=null;}
  const w=atlas.clientWidth,h=atlas.clientHeight;if(!w||!h)return;
  // Automatic framing depends on the viewport and projection. Manual framing
  // survives rotation and resize until the user explicitly resets it.
  const events=atlasItemsInRange(),scope=JSON.stringify([state.member,state.org,state.proj,w,h]);
  if(!cameraAdjusted&&framedScope!==scope&&!page()&&state.timeView==='days'&&frameVisibleRecords(events,w,h))framedScope=scope;
  const globe=state.proj==='globe';
  project=previewProjection(w,h);geoPath=d3.geoPath(project);
  // At world scale Natural Earth already has closely spaced vertices. While
  // rotating, use those vertices directly for terrain only. Keep every route,
  // marker and grid on the normal projection, including at the horizon.
  const moving=globe&&!!gesture?.drag&&!gesture.pinch&&project.scale()<=512;
  const key=[w,h,globe,moving,project.scale(),...project.translate(),...project.rotate()].join('/');
  if(key!==geometryKey){
    geometryKey=key;
    let s='<defs><radialGradient id="sea" cx="41%" cy="34%" r="78%"><stop stop-color="var(--wa-surface)"/><stop offset="78%" stop-color="var(--wa-sea)"/><stop offset="100%" stop-color="var(--wa-edge)"/></radialGradient></defs>';
    const sphere=geoPath({type:'Sphere'});
    if(globe)s+=pathTag(sphere,'fill="url(#sea)" stroke="var(--wa-edge)" stroke-width="1.2"');
    s+=pathTag(geoPath(grat),'fill="none" stroke="var(--wa-edge)" opacity=".72" stroke-width=".65"');
    const terrain=moving?d3.geoPath(d3.geoOrthographic().rotate(project.rotate())
      .translate(project.translate()).scale(project.scale()).precision(0)):geoPath;
    s+=pathTag(terrain(baseMap.land),'fill="var(--wa-land)" stroke="var(--wa-line)" stroke-linejoin="round" stroke-width=".7"');
    s+=pathTag(terrain(baseMap.borders),'fill="none" stroke="var(--wa-surface)" stroke-width=".75"');
    if(!globe&&w>700){
      for(const [lat,label] of [[60,'60° N'],[30,'30° N'],[0,'0°'],[-30,'30° S'],[-60,'60° S']]){
        const y=project([0,lat])[1];if(y<20||y>h-12)continue;
        s+='<text x="13" y="'+dp(y)+'" class="coord">'+label+'</text>';
      }
    }
    baseGeometry=s;
  }
  hitEntries=[];
  if(events.length>denseThreshold||events.reduce((count,m)=>count+places(m).length,0)>(w<650?35:90)){denseSymbols(events,w,h);syncVisiblePlaces();return;}
  const routes=new Map(), nodeEvents=new Map(),hubs=[];
  for(const m of events){
    const ids=places(m);
    ids.forEach(id=>{if(!nodeEvents.has(id))nodeEvents.set(id,[]);nodeEvents.get(id).push(m);});
    if(ids.length<2)continue;
    if(ids.length>2||m.multi){
      const pos=sharedHub(m,ids);hubs.push([m,pos]);
      for(const id of ids)routes.set(m.id+'-'+id,{a:point(id),b:pos,ms:[m]});
    }else{
      const key=ids.slice().sort().join('/');
      if(!routes.has(key))routes.set(key,{a:point(ids[0]),b:point(ids[1]),ms:[]});
      routes.get(key).ms.push(m);
    }
  }
  let routesSvg='', targets='', labels='';
  for(const {a,b,ms} of routes.values()){
    const m=ms.find(v=>v.id===state.selected)||ms[ms.length-1],style=lineStyle(m);
    const d=geoPath(lineGeom(a,b));if(!d)continue;
    const chosen=ms.some(v=>v.id===state.selected),opacity=!state.selected||chosen?1:.37;
    const rank=Math.max(...(chosen?[m]:ms).map(activityRank));
    const title=(ms.length===1?m.title:ms.length+' 条活动共用此连线')+activityState(rank);
    routesSvg+=pathTag(d,'fill="none" stroke="var(--wa-surface)" opacity=".8" stroke-width="'+(style.width+1.8)+'"')+pathTag(d,routeMotion(rank)+'fill="none" opacity="'+opacity+'" stroke="'+style.color+'" stroke-width="'+(style.width+(chosen?.6:0))+'" stroke-dasharray="'+(style.width>2.5?'5 6':'3 5')+'" stroke-linecap="round"');
    targets+=pathTag(d,hit('route',ms.map(v=>v.id),title)+' fill="none" stroke="transparent" stroke-width="15" pointer-events="stroke"');
  }
  const pinned=new Set();
  for(const [m,pos] of hubs){
    if(!screenVisible(pos,w,h))continue;
    const [x,y]=project(pos),c=lineStyle(m).color;
    labels+='<g transform="translate('+dp(x)+' '+dp(y)+')" '+hit('route',[m.id],m.title)+'><circle r="15" fill="transparent"/><circle r="12" fill="#e1eee3" opacity=".9"/><path d="M0 -7 L7 0 0 7 -7 0Z" fill="white" stroke="'+c+'" stroke-width="2.3"/></g>';
    if((phase(m)==='进行中'||(phase(m)==='已结束'&&state.t-m.end<90))&&!pinned.has('title')){
      labels+='<g '+hit('route',[m.id],m.title)+'>'+mapCaption(m.title,x,y,w,phase(m)+' · '+places(m).length+' 城')+'</g>';
      pinned.add('title');
    }
  }
  const occupied=[];let pulses=0;
  for(const [id,ms] of nodeEvents){
    if(!screenVisible(point(id),w,h))continue;
    const [x,y]=project(point(id)),name=cities[id][0],rank=Math.max(...ms.map(activityRank)),single=ms.some(m=>places(m).length===1);
    const m=ms.find(v=>v.id===state.selected)||ms[ms.length-1],color=owner().orgs.length===1?'var(--wa-primary)':orgColor(visibleRecordOrgs(m)[0]||'lab');
    const lone=nodeEvents.size===1&&ms.length===1&&state.timeView==='days'&&!page()&&known(m)&&
      y>110&&y<h-55&&w>=280;
    const title=lone?discussionTitle(m):m.title;
    const meta=lone?name+' · '+(m.allDay?'全天':clock(m.start))+(rank?activityState(rank):' · '+phase(m,NOW)):'';
    const fs=w<650?12:14, len=name.length*fs;
    let align=id==='sf'||id==='london'?-1:1;
    if(x+11+len>w-4)align=-1;
    if(x-11-len<4)align=1;
    const dx=x+align*11, x0=align<0?dx-len:dx;
    let yy=y-9;
    if(occupied.some(([a,b])=>Math.abs(a-x0)<len+8&&Math.abs(b-yy)<17))yy=y+20;
    occupied.push([x0,yy]);
    labels+='<g '+hit('city',[id],lone?meta+' · '+title:name+' · '+ms.length+' 条活动'+activityState(rank))+'>'+
      '<circle cx="'+dp(x)+'" cy="'+dp(y)+'" r="'+(lone?22:14)+'" fill="transparent"/>'+
      (rank ? activityBadge(rank,x,y,9,rank>=3&&pulses++<6) :
        (single?'<circle cx="'+dp(x)+'" cy="'+dp(y)+'" r="7" fill="none" stroke="'+color+'" opacity=".42"/>':'')+
        '<circle cx="'+dp(x)+'" cy="'+dp(y)+'" r="4.6" fill="'+color+'" stroke="var(--wa-surface)" stroke-width="1.3"/>')+
      (lone?mapCaption(title,x,y,w,meta,true):'<text x="'+dp(dx)+'" y="'+dp(yy)+'" class="city-label" style="pointer-events:all" font-size="'+fs+'" text-anchor="'+(align<0?'end':'start')+'">'+esc(name)+'</text>')+'</g>';
  }
  paintAtlasLayers(routesSvg+targets+labels);
  syncVisiblePlaces();
}
function focusLocation(m){
  const ids=places(m);if(!ids.length)return;
  const c=ids.length>1?d3.geoCentroid({type:'MultiPoint',coordinates:ids.map(point)}):point(ids[0]);
  centerOnCoordinates(c.every(Number.isFinite)?c:point(ids[0]),atlas.clientWidth,atlas.clientHeight);
}
function resetView(){cameraAdjusted=false;framedScope='';state.zoom=1;state.rot=[-44,-19];state.lon=atlas.clientWidth<650?-47:0;state.dy=0;drawMap();}
function zoomBy(mult){
  const next=Math.max(.75,Math.min(3.8,state.zoom*mult));
  if(next===state.zoom)return;
  cameraAdjusted=true;state.zoom=next;queueCamera();
}
function activateHit(elem){
  const item=hitEntries[Number(elem.dataset.hit)];if(!item)return;
  if(item.action==='bucket'){openBucket(item.ids[0]);return;}
  const city=item.action==='city'?item.ids[0]:null;
  const rows=city?atlasItemsInRange().filter(m=>places(m).includes(city)):
    item.ids.map(id=>atlasIndexForScope().byKey.get(id)).filter(Boolean);
  if(!rows.length)return;
  if(rows.length===1){openAtlasItem(rows[0].id,rows[0].entryType);return;}
  if(city)rows.sort((a,b)=>activityRank(b)-activityRank(a)||b.start-a.start);
  openAtlasList(city?cities[city][0]:'这条连线上的讨论',rows);
}
const pointers=new Map();
const pointerGap=()=>{const a=[...pointers.values()];return a.length<2?0:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);};
atlas.addEventListener('pointerdown',e=>{
  if(cameraFrame!==null&&!gesture)drawMap();
  pointers.set(e.pointerId,[e.clientX,e.clientY]);byId('tip').hidden=true;
  if(pointers.size===1){gesture={x:e.clientX,y:e.clientY,rot:[...state.rot],lon:state.lon,dy:state.dy,drag:false};ignoreClick=false;}
  if(pointers.size===2&&gesture){
    gesture.pinch=Math.max(1,pointerGap());gesture.zoom=state.zoom;gesture.drag=true;
    for(const id of pointers.keys())atlas.setPointerCapture(id);
  }
});
atlas.addEventListener('pointermove',e=>{
  if(!gesture||!pointers.has(e.pointerId)){
    const el=e.target.closest('[data-hit]'),tip=byId('tip');
    if(el&&!el.querySelector('[data-map-caption]')&&e.pointerType==='mouse'&&!gesture){tip.textContent=hitEntries[el.dataset.hit]?.title||'';tip.hidden=false;tip.style.left=Math.max(8,Math.min(atlas.clientWidth-tip.offsetWidth-8,e.offsetX+12))+'px';tip.style.top=Math.max(5,e.clientY-38)+'px';}else tip.hidden=true;
    return;
  }
  pointers.set(e.pointerId,[e.clientX,e.clientY]);const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(gesture.pinch&&pointers.size===2){
    cameraAdjusted=true;
    state.zoom=Math.max(.75,Math.min(3.8,gesture.zoom*pointerGap()/gesture.pinch));
    queueCamera();return;
  }
  if(Math.hypot(dx,dy)<5&&!gesture.drag)return;
  if(!gesture.drag){
    gesture.drag=true;cameraAdjusted=true;atlas.setPointerCapture(e.pointerId);atlas.classList.add('drag');
  }
  const factor=55/project.scale();
  if(state.proj==='globe'){state.rot=[gesture.rot[0]+dx*factor,Math.max(-80,Math.min(80,gesture.rot[1]-dy*factor))];}
  else{state.lon=gesture.lon+dx*factor;state.dy=Math.max(-.55,Math.min(.55,gesture.dy+dy/atlas.clientHeight));}
  queueCamera();
});
function endGesture(e){
  if(!gesture)return;
  if(e.type!=='blur'&&(!pointers.delete(e.pointerId)||(pointers.size&&!gesture.pinch)))return;
  ignoreClick=gesture.drag;
  gesture=null;pointers.clear();atlas.classList.remove('drag');
  if(ignoreClick&&(cameraFrame!==null||state.proj==='globe'))drawMap();
}
for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,endGesture);
// Replacing the land paths releases their implicit touch capture. Only losing
// the stable SVG root's own capture ends a drag.
atlas.addEventListener('lostpointercapture',e=>{if(e.target===atlas)endGesture(e);});
atlas.addEventListener('pointerleave',()=>{byId('tip').hidden=true;});
atlas.addEventListener('click',e=>{if(ignoreClick){ignoreClick=false;return;}const el=e.target.closest('[data-hit]');if(el)activateHit(el);else closePanel();});
atlas.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.closest('[data-hit]')){e.preventDefault();activateHit(e.target.closest('[data-hit]'));}});
atlas.addEventListener('wheel',e=>{
  if(!e.deltaY||e.ctrlKey||e.metaKey)return;
  e.preventDefault();zoomBy(e.deltaY<0?1.1:1/1.1);
},{passive:false});

