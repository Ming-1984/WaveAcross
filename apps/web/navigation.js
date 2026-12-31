const panel=byId('panel'), track=byId('track');
let timer=null,noticeTimer=null,returnFocus=null;
const page=()=>state.stack.at(-1);
function toast(message){const n=byId('notice');n.textContent=message;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,2400);}
function renderPanel(focus=false){
  const v=page(),full=isDocument(v?.type);
  if(window.WAVEACROSS_GOVERNED_MAP)paintChat();
  byId('app').classList.toggle('work-mode',full);
  byId('map-area').hidden=full;byId('rail').hidden=full;panel.hidden=!v;byId('convo').hidden=!!v;
  if(!v){panel.innerHTML='';document.title='WaveAcross · 会议地图';return;}
  panel.dataset.view=v.type;panel.setAttribute('role',full?'main':'dialog');
  const oldScroll=focus?0:panel.scrollTop;
  const active=document.activeElement,restoreQuery=!focus&&['library-query','list-query'].includes(active?.id);
  const querySelection=restoreQuery?[active.selectionStart,active.selectionEnd]:null;
  const expanded=!focus&&panel.querySelector('.meeting-tools')?.open;
  const sharing=focus?null:panel.querySelector('.catalog-share[open]');
  const shareJoin=sharing?.querySelector('input')?.checked;
  const keepDrawer=!focus&&panel.querySelector('.work-shell.nav-open');
  panel.innerHTML=view(v.type,v.id);
  if(v.type==='receipt-agent'&&byId('receipt-agent'))mountReceiptAgent(byId('receipt-agent'),v.id);
  for(const form of panel.querySelectorAll('form:has(.field)')){
    form.classList.add('pico','workspace-form');
    form.dataset.theme='light';
  }
  if(v.type==='shared')loadShared();panel.scrollTop=oldScroll;
  if(expanded&&panel.querySelector('.meeting-tools'))panel.querySelector('.meeting-tools').open=true;
  if(sharing&&panel.querySelector('.catalog-share')){
    const replacement=panel.querySelector('.catalog-share');replacement.open=true;
    if(replacement.querySelector('input')&&typeof shareJoin==='boolean')replacement.querySelector('input').checked=shareJoin;
  }
  if(keepDrawer&&document.querySelector('.work-shell'))toggleWorkNav(true);
  if(restoreQuery&&byId(active.id)){
    const input=byId(active.id);
    input.focus({preventScroll:true});input.setSelectionRange(...querySelection);
  }
  document.title=(panel.querySelector('h1')?.textContent||'工作区')+' · WaveAcross';
  if(focus)(panel.querySelector('#search-input')||panel.querySelector('#panel-title')||panel.querySelector('button'))?.focus({preventScroll:true});
}
const mapKey=storeKey+'.map';
function saveMap(){
  const cfg={day:state.day,span:state.span,timeView:state.timeView,replayPosition:state.replayPosition,t:state.t,proj:state.proj,lon:state.lon,dy:state.dy,rot:state.rot,zoom:state.zoom,manualCamera:cameraAdjusted};
  try{if(!memberAtlas)sessionStorage.setItem(mapKey,JSON.stringify(cfg));}catch{}
  return cfg;
}
function navigate(type,id='',replaceEntry=false){
  if(type==='calendar')calendarMonth=null;
  if(type==='atlas-list'&&id)listState=null;
  hideDiscovery();if(type==='search'){focusAtlasSearch();return;}
  stopPlay();byId('tip').hidden=true;
  if(!page())returnFocus=document.activeElement;
  const map=!isDocument(page()?.type)?saveMap():history.state?.atlas;
  const href=routeHref(type,id);
  if(location.hash!==href){
    if(isDocument(page()?.type))history.replaceState({...history.state,scroll:panel.scrollTop,listingPage:directoryOffset},'');
    const depth=history.state?.depth||0;
    if(replaceEntry)history.replaceState({om:true,depth,atlas:map},'',href);
    else history.pushState({om:true,depth:depth+1,atlas:map},'',href);
  }
  readRoute();
}
function openPanel(type,id=''){navigate(type,id);}
function closePanel(){navigate('map');}
function back(){if((history.state?.depth||0)>0)history.back();else closePanel();}
function readRoute(){
  const bits=location.hash.slice(1).split('/');let id;
  try{id=decodeURIComponent(bits.slice(1).join('/'));}catch{id='';}
  if(bits[0]==='menu' && liveConfig?.governancePortal){
    const target=new URL(liveConfig.governancePortal+'/workspace');
    const org=memberNavigationOrg();
    if(org)target.searchParams.set('org',org);
    location.replace(target.href);
    return;
  }
  if(window.WAVEACROSS_GOVERNED_MAP&&bits[0]==='create'){history.replaceState(history.state,'','#map');return readRoute();}
  if(memberAtlas&&bits[0]&&!['map','preview','activity','meeting','search','atlas-list','city','routes','org-key','guide','calendar','create'].includes(bits[0])){history.replaceState(history.state,'','#map');return readRoute();}
  if(memberAtlas&&bits[0]==='meeting'){history.replaceState(history.state,'',routeHref('preview',id));return readRoute();}
  if(bits[0]==='search'){history.replaceState(history.state,'','#map');readRoute();focusAtlasSearch();return;}
  const previous=page(),type=bits[0]||'map';directoryOffset=history.state?.listingPage||0;state.stack=type==='map'?[]:[{type,id}];
  if((previous?.type||'map')!==type||(previous?.id||'')!==id){
    clearTimeout(noticeTimer);byId('notice').hidden=true;
  }
  state.selected=['meeting','preview','activity'].includes(type)?id:null;
  const resume=type==='atlas-list'&&listState?.selection&&listState.scope===listScope();
  if(resume&&history.state?.atlas){
    const {manualCamera,...map}=history.state.atlas;
    Object.assign(state,map);cameraAdjusted=manualCamera;
  }
  renderPanel(true);
  if(resume)resumeMapList();
  if(!isDocument(type))update();else panel.scrollTop=history.state?.scroll||0;
  if(type==='map'&&previous){
    const fallback=state.timeView==='days'?byId('day-points').querySelector('[aria-pressed=true]'):track;
    if(window.WaveMemberPi?.active&&!byId('conversation-panel').hidden&&byId('find-area').contains(returnFocus)){
      returnFocus=byId('conversation-title');
    }
    (returnFocus?.isConnected && returnFocus!==document.body && returnFocus.getClientRects().length?returnFocus:fallback)?.focus({preventScroll:true});
  }
}
function selectMeeting(id,focusMap=true,replaceEntry=false){
  const m=getMeeting(id);if(!m||!allowed(m)||m.pub>NOW)return;
  const [a,b]=range();
  // Retain the observation clock when opening a calendar revision across date ranges.
  if(!(state.timeView==='replay'&&m.calendarKey)&&(m.start>=b||m.end<=a||!known(m))){
    state.day=dayOf(m.start);state.t=m.start>NOW?NOW:Math.min(NOW,m.end);
    if(state.t<state.day*DAY||state.t>=(state.day+1)*DAY)state.t=m.start;
  }
  if(focusMap)focusLocation(m);
  navigate('preview',id,replaceEntry);
}
