document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();if(page()&&!isDocument(page().type))back();else stopPlay();}});
function refreshAction(msg,action){
  renderPanel();update();if(action)panel.querySelector('[data-act="'+action+'"]')?.focus({preventScroll:true});if(msg)toast(msg);
}
panel.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  if(b.matches('a')&&(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey))return;
  e.preventDefault();const a=b.dataset.act,id=b.dataset.id||'';
  switch(a){
    case 'retry-shared':loadShared();return;
    case 'open-imported':{
      const row=local.meetings.find(m=>m.id===id&&m.calendarOrg&&inScope([m.calendarOrg]));
      if(!row)return;
      if(state.org==='all'&&getMeeting(id)?.calendarCopies?.length>1){
        state.org=row.calendarOrg;saveIdentity();
      }
      if(!getMeeting(id)||visibilityMinute()<row.pub){state.timeView='days';state.span=1;state.day=dayOf(row.start);state.t=row.start;}
      openPanel('meeting',id);return;
    }
    case 'issue-invite':issueMemberAccess('invite',{},b);return;
    case 'member-message':if(memberAtlas)parent.openMemberMessage(id);return;
    case 'catalog-publish':case 'catalog-withdraw':case 'catalog-topic':case 'catalog-call':catalogAction(a,id,b);return;
    case 'room-topic':startTopicConversation(id,b.dataset.title||'当前议题',Number(b.dataset.version)||null);return;
    case 'confirm-share':case 'confirm-unshare':updateShared(a,id,b);return;
    case 'share-finding':prepareRoomShare(id);return;
    case 'discuss':openConversation(page()?.type,id);return;
    case 'personal-agent':openConversation();return;
    case 'copy-url':case 'copy-member-meeting':{
      const shared=a==='copy-member-meeting',row=shared&&catalogOwn(id);
      if(shared&&!row?.card){toast('会议已撤下，请重新查看共享状态。');return;}
      const url=shared?new URL('/map?meeting='+encodeURIComponent(row.id),location.origin).href:location.href;
      const fallback=shared?'可在「组织成员地图」中打开并复制成员链接。':'可从地址栏复制，仅用于返回本工作区。';
      if(!navigator.clipboard?.writeText){toast(fallback);return;}
      navigator.clipboard.writeText(url).then(()=>toast(shared?'已复制成员会议链接，打开时检查组织权限。':'已复制位置，仅用于返回本工作区。'),()=>toast(fallback));
      return;
    }
    case 'back':back();return;
    case 'close':closePanel();return;
    case 'search':focusAtlasSearch();return;
    case 'locate-source':closePanel();openAtlasItem(id);return;
    case 'locate':closePanel();selectMeeting(id);return;
    case 'map':closePanel();return;
    case 'meeting':if(['city','routes'].includes(page()?.type))selectMeeting(id,false);else openPanel('meeting',id);return;
    case 'org':if(id!=='all'&&!inOrg(id))return;state.org=id;saveIdentity();openPanel('menu');return;
    case 'span':goDay(state.day,Number(id));return;
    case 'today':goNow();return;
    case 'save':if(!canTopic(id))return;toggleValue('saved',id);refreshAction(mine().saved.includes(id)?'引用已保存到我的空间':'已移除引用','save');return;
    case 'subscribe':if(!canTopic(id))return;toggleValue('subscribed',id);refreshAction(mine().subscribed.includes(id)?'已订阅议题更新':'已取消订阅','subscribe');return;
    case 'claim':claimTask(id);refreshAction('验证状态已更新');return;
    case 'rsvp':toggleValue('rsvps',id);refreshAction(mine().rsvps.includes(id)?'已添加到我的预约':'已取消预约','rsvp');return;
    case 'switch-member':
      if(!members[id])return;
      state.member=id;state.org='all';saveIdentity();openPanel('menu');return;
    case 'download':exportSnapshot(id);return;
    case 'withdraw':if(withdrawMaterial(getMaterial(id))){openPanel('inbox','review');toast('已撤回来源及其依赖版本');}return;
    case 'nominate-receipt':{
      const receipt=receiptByKey(id);
      if(!canReadReceipt(receipt)||receipt.provider!=='feishu'||!canReview(receipt.topic))return;
      const draft=nominateReceipt(receipt,readableReceipts(),'人工提名');persist();openPanel('material',draft.id);return;
    }
    case 'reject':{
      const m=getMaterial(id);if(!m||!rawVisible(m)||!canReview(m.topic)||m.published)return;
      m.rejected=true;if(local.tasks[m.topic]?.submission===id){local.tasks[m.topic].stage='待补充';delete local.tasks[m.topic].submission;}persist();openPanel('inbox','review');toast('已退回材料');finishReviewedCandidate(m);return;
    }
    case 'zoom':zoomBy(Number(id));return;
    case 'reset-map':resetView();return;
    default:openPanel(a,id);
  }
});
function saveIdentity(){try{sessionStorage.setItem(storeKey+'.identity',JSON.stringify({member:state.member,org:state.org}));}catch{}}
state.lon=atlas.clientWidth<650?-47:0;
try{
  const ident=!memberAtlas&&JSON.parse(sessionStorage.getItem(storeKey+'.identity'));
  if(ident&&members[ident.member]){state.member=ident.member;state.org=inOrg(ident.org)?ident.org:'all';}
  const lastMap=!memberAtlas&&JSON.parse(sessionStorage.getItem(mapKey));
  const map=location.hash==='#map'||!location.hash?(lastMap||history.state?.atlas):(history.state?.atlas||lastMap);
  if(map){
    Object.assign(state,map.day>1000?map:{proj:map.proj});
    cameraAdjusted=map.manualCamera??(map.zoom!=null&&map.zoom!==1);
  }
}catch{}
new ResizeObserver(()=>{if(!isDocument(page()?.type))update();}).observe(byId('map-area'));
new ResizeObserver(()=>{if(state.selected&&!panel.hidden)drawMap();}).observe(panel);
window.addEventListener('hashchange',readRoute);
window.addEventListener('pagehide',()=>{if(!isDocument(page()?.type))saveMap();});
if(state.span!==1 && state.timeView==='days')state.timeView='replay';
bindDayline();if(!memberAtlas)restoreCalendars();bindDiscovery();readRoute();
if(!isLive&&!memberAtlas)restoreAtlasArchive();
if(isLive){pollLive();refreshRoom();}
startMeetingCatalog();
// The iframe can paint these native controls while the remaining inline scripts still load.
syncConversationScope();
byId('recipient').disabled=false;
byId('convo').inert=false;
document.addEventListener('change',e=>{
  if(!e.target.matches('#create-form [name=org]')||!byId('catalog-audience'))return;
  const scope=e.target.value;byId('catalog-audience').hidden=memberAtlas?!scope:scope!=='lab';
  byId('catalog-audience').querySelector('strong').textContent=orgs[scope]||'';
});
function refreshClock(){
  const minute=Math.floor((Date.now()+8*3600000-BASE)/60000);
  if(minute===NOW)return;
  const following=state.t===NOW&&state.day===TODAY&&!state.playing;
  NOW=minute;TODAY=dayOf(minute);
  if(governedMap&&parent.memberMapCalls?.some(call=>!call.ended))invalidateAtlas();
  if(following){state.t=NOW;state.day=TODAY;}
  if(!page())update();
  else if(page().type==='preview'){renderPanel();update();}
}
setInterval(refreshClock,15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshClock();});
window.addEventListener('storage',e=>{
  if(memberAtlas||e.key!==storeKey||!e.newValue)return;
  try{
    const fresh=JSON.parse(e.newValue);if(!fresh.people?.lin)return;
    Object.assign(local,{calendarHistory:[],calendarRecords:{},calendarExpanded:{}},fresh);
    for(const rows of [local.meetings,local.calendarHistory])for(const row of rows)reviveRowPlaces(row);
    invalidateAtlas();Object.assign(datasets,local.topics);renderPanel();update();
  }catch{}
});
