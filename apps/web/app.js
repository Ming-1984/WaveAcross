const panel=byId('panel'), track=byId('track');
let timer=null,noticeTimer=null,returnFocus=null;
const page=()=>state.stack.at(-1);
function toast(message){const n=byId('notice');n.textContent=message;n.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,2400);}
function renderPanel(focus=false){
  const v=page(),full=isDocument(v?.type);
  byId('app').classList.toggle('work-mode',full);
  byId('map-area').hidden=full;byId('rail').hidden=full;panel.hidden=!v;byId('convo').hidden=!!v;
  if(!v){panel.innerHTML='';document.title='WaveAcross · 会议地图';return;}
  panel.dataset.view=v.type;panel.setAttribute('role',full?'main':'dialog');
  const oldScroll=focus?0:panel.scrollTop;
  const active=document.activeElement,restoreQuery=!focus&&active?.id==='library-query';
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
  if(restoreQuery&&byId('library-query')){byId('library-query').focus({preventScroll:true});try{byId('library-query').setSelectionRange(...querySelection);}catch{}}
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
  if(type==='atlas-list'&&id)listOffset=0;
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
  renderPanel(true);if(!isDocument(type))update();else panel.scrollTop=history.state?.scroll||0;
  if(type==='map'&&previous){
    const fallback=state.timeView==='days'?byId('day-points').querySelector('[aria-pressed=true]'):track;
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
function updateRail(){
  const [a,b]=range(),span=b-a,wrap=byId('time-wrap');
  byId('flat').setAttribute('aria-pressed',String(state.proj==='flat'));byId('globe').setAttribute('aria-pressed',String(state.proj==='globe'));
  const period=state.span===1?dateLabel(a):dateLabel(a)+'–'+dateLabel(b-1);
  const shortDate=t=>(dt(t).getUTCMonth()+1)+'/'+dt(t).getUTCDate();
  const shownDay=state.timeView==='days'?state.day*DAY:state.t;
  const dateButton=byId('date');
  dateButton.setAttribute('aria-label','选择日期和时间范围，'+period+'，UTC+8');
  dateButton.title=period+' · UTC+8';
  if(dateButton.dataset.day!==String(dayOf(shownDay))){
    dateButton.dataset.day=String(dayOf(shownDay));
    dateButton.innerHTML=icon('cal','cal')+'<span class="date-long">'+esc(dateLabel(shownDay))+'</span><span class="date-short">'+esc(shortDate(shownDay))+'</span>'+icon('down');
  }
  renderDayline();
  if(state.timeView==='days')return;
  const events=atlasItemsInRange();
  byId('play').innerHTML=icon(state.playing?'pause':'play');byId('play').setAttribute('aria-label',state.playing?'暂停时间线':'播放时间线');
  track.setAttribute('aria-valuemax',String(span-1));track.setAttribute('aria-valuenow',String(Math.round(state.t-a)));track.setAttribute('aria-valuetext',dateLabel(state.t)+' '+clock(state.t)+' UTC+8');
  const laneEnds=[-Infinity,-Infinity,-Infinity],width=wrap.clientWidth||500;
  const marks=events.length>denseThreshold?histogram(events,a,b,width):events.map(m=>{
    const start=Math.max(0,100*(m.start-a)/span),end=Math.min(100,100*(m.end-a)/span);
    let lane=laneEnds.findIndex(x=>x<=start);if(lane<0)lane=2;laneEnds[lane]=Math.max(end,start+100*10/width)+.3;
    return '<button class="mark lane'+lane+(phase(m)==='即将开始'||m.start>NOW?' future':'')+(m.id===state.selected?' sel':'')+'" data-meeting="'+esc(m.id)+'" title="'+esc(m.title+' · '+clock(m.start))+'" aria-label="'+esc(m.title+'，'+dateLabel(m.start)+clock(m.start))+'" style="left:'+start+'%;width:'+Math.max(.25,end-start)+'%;--mc:'+lineStyle(m).color+'"></button>';
  }).join('');
  byId('marks').innerHTML=marks;
  const count=state.span===7?7:(width<490?4:6),ticks=[];
  for(let i=0;i<=count;i++){
    const pct=i/count*100,t=a+i*span/count;
    if(state.span===7&&i===count)continue;
    const label=state.span===7?(dt(t).getUTCMonth()+1)+'/'+dt(t).getUTCDate():(i===count?'24:00':clock(t));
    ticks.push('<span class="tick major" style="left:'+pct+'%"><label>'+label+'</label></span>');
    if(i<count)for(let j=1;j<4;j++)ticks.push('<i class="tick" style="left:'+(pct+j/count*25)+'%"></i>');
  }
  byId('ticks').innerHTML=ticks.join('');
  const pct=Math.min(100,Math.max(0,100*(state.t-a)/span)),cursor=byId('cursor');
  cursor.style.left=pct+'%';
  byId('replay-clock').textContent=clock(state.t);
  let no=byId('emptytime');
  if(!events.length&&!no){no=document.createElement('button');no.id='emptytime';no.className='hint';no.textContent='本时段暂无活动';no.tabIndex=-1;no.disabled=true;wrap.appendChild(no);}
  if(events.length&&no)no.remove();
}
byId('map-search').onclick=focusAtlasSearch;
byId('map-search').innerHTML=icon('search');
byId('expand-chat').innerHTML=icon('agent');byId('expand-chat').title='展开或收起对话';
function update(){
  if(typeof syncConversationScope==="function")syncConversationScope();
  paintOrgChoices();drawMap();updateRail();
  renderMapContext();
}
function stopPlay(){if(timer!==null)clearInterval(timer);timer=null;state.playing=false;byId('play').innerHTML=icon('play');byId('play').setAttribute('aria-label','播放时间线');}
function setCursor(t){
  const [a,b]=range();state.t=Math.round(Math.max(a,Math.min(b-1,t)));
  if(page()&&['preview','city','agenda','routes'].includes(page().type)){
    if(state.selected&&!visibleMeetings().some(m=>m.id===state.selected)){closePanel();return;}renderPanel();
  }
  update();
}
function goDay(day,span=state.span){
  if(!Number.isFinite(day))return;
  stopPlay();state.day=day;state.span=span;
  state.t=day===TODAY?NOW:day*DAY+(state.timeView==='days'?DAY-1:((state.t%DAY)+DAY)%DAY);
  if(page())closePanel();else update();
}
function goNow(){state.replayPosition=null;goDay(TODAY);}
function play(){
  if(state.playing){stopPlay();updateRail();return;}
  if(page())closePanel();
  const [a,b]=range();if(state.t>=b-2)state.t=a;
  state.playing=true;updateRail();
  timer=setInterval(()=>{const next=Math.min(b-1,state.t+(state.span===1?5:30));if(next>=b-1)stopPlay();setCursor(next);},180);
}
function setProj(p){
  if(p===state.proj)return;
  const w=atlas.clientWidth,h=atlas.clientHeight;
  const center=cameraAdjusted&&project?.invert([w/2,h/2]);
  state.proj=p;local.projection=p;try{workspaceStorage.setItem(storeKey+'.projection',p);}catch{}
  if(center&&center.every(Number.isFinite)){
    if(p==='globe')state.rot=[-center[0],-center[1]];
    else{state.lon=-center[0];state.dy=0;state.dy=Math.min(.55,Math.max(-.55,(h/2-projectionFor(w,h)(center)[1])/h));}
  }else if(state.selected){const m=getMeeting(state.selected);if(m)focusLocation(m);}
  update();
}
byId('flat').innerHTML=icon('map')+'平面';byId('globe').innerHTML=icon('globe')+'地球仪';byId('menu').innerHTML='工作区 '+icon('arrow');byId('menu').setAttribute('aria-label','打开工作区');
byId('menu').addEventListener('click',()=>memberAtlas?parent.showMemberRoom(state.org):openPanel('menu'));
byId('date').addEventListener('click',()=>page()?.type==='calendar'?closePanel():openPanel('calendar','',true));
byId('flat').addEventListener('click',()=>setProj('flat'));byId('globe').addEventListener('click',()=>setProj('globe'));byId('now').addEventListener('click',goNow);byId('play').addEventListener('click',play);
byId('marks').addEventListener('click',e=>{if(suppressMark){suppressMark=false;return;}const bin=e.target.closest('[data-bin]');if(bin){openAtlasList('这段时间的活动',barBins[+bin.dataset.bin]||[]);return;}const b=e.target.closest('[data-meeting]');if(b)openAtlasItem(b.dataset.meeting);});
let scrub=null,scrubFrame=0,suppressMark=false;
function cursorAt(clientX){
  const r=track.getBoundingClientRect(),[a,b]=range();
  return Math.max(a,Math.min(b-1,Math.round(a+(b-a)*(clientX-r.left)/r.width)));
}
function paintScrub(){
  scrubFrame=0;if(!scrub)return;
  const t=cursorAt(scrub.x);
  if(atlasItemsInRange().length<20000){setCursor(t);return;}
  const [a,b]=range(),pct=(t-a)/(b-a)*100,cursor=byId('cursor');
  cursor.style.left=pct+'%';
  byId('replay-clock').textContent=clock(t);
  track.setAttribute('aria-valuenow',String(t-a));track.setAttribute('aria-valuetext',dateLabel(t)+' '+clock(t));
}
for(const surface of [track,byId('marks')]){
  surface.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    stopPlay();suppressMark=false;scrub={id:e.pointerId,x:e.clientX,startX:e.clientX,mark:surface!==track,drag:false};
    if(!scrub.mark){track.focus();track.setPointerCapture(e.pointerId);paintScrub();}
  });
  surface.addEventListener('pointermove',e=>{
    if(!scrub||scrub.id!==e.pointerId)return;
    scrub.x=e.clientX;
    if(!scrub.drag&&Math.abs(scrub.x-scrub.startX)>4){scrub.drag=true;surface.setPointerCapture(e.pointerId);}
    if((!scrub.mark||scrub.drag)&&!scrubFrame)scrubFrame=requestAnimationFrame(paintScrub);
  });
}
window.addEventListener('pointerup',e=>{
  if(!scrub||e.pointerId!==scrub.id)return;
  const commit=!scrub.mark||scrub.drag;suppressMark=scrub.mark&&scrub.drag;scrub=null;
  if(scrubFrame)cancelAnimationFrame(scrubFrame);scrubFrame=0;
  if(commit)setCursor(cursorAt(e.clientX));
});
function cancelScrub(){
  if(scrubFrame)cancelAnimationFrame(scrubFrame);
  scrubFrame=0;scrub=null;suppressMark=false;
}
window.addEventListener('pointercancel',e=>{
  if(scrub?.id===e.pointerId){cancelScrub();updateRail();}
});
track.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft','Home','End',' '].includes(e.key))return;
  e.preventDefault();
  if(e.key===' '){play();return;}
  stopPlay();const [a,b]=range();setCursor(e.key==='Home'?a:e.key==='End'?b-1:state.t+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?60:5)*(state.span===7?6:1));
});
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
    case 'catalog-publish':case 'catalog-withdraw':case 'catalog-topic':catalogAction(a,id,b);return;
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
panel.addEventListener('input',event=>{
  const field=event.target,form=field.form;
  if(form)form.dataset.dirty='1';
  if(form?.id!=='import-form')return;
  if(field.name==='sourceOrg'||field.id==='filter-meeting'){
    const meeting=form.elements.meetingId,selected=field.name==='sourceOrg'?meeting.value:'';
    meeting.innerHTML='<option value="">独立材料</option>'+meetingOptions(form.querySelector('#filter-meeting').value,selected,form.elements.sourceOrg.value);
  }
  if(field.name==='body'&&form.dataset.fileLocator){
    if(form.elements.locator.value===form.dataset.fileLocator)form.elements.locator.value='';
    delete form.dataset.fileLocator;
  }
  if(field.name==='sourceOrg'){
    for(const option of form.elements.topic.options)if(option.dataset.org){
      option.hidden=option.disabled=option.dataset.org!==field.value;
      if(option.selected&&option.disabled)form.elements.topic.value='';
    }
  }
});
function subtitleCues(text){
  const timing=/^((?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d{2,}:)?\d{2}:\d{2}[.,]\d{3})(?:\s.*)?$/;
  const cues=[];
  let offset=0,block=[];
  for(const line of text.split('\n').concat('')){
    if(line.trim())block.push({line,offset});
    else if(block.length){
      if(!/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block[0].line)){
        const header=timing.test(block[0].line.trim())?0:1;
        const times=block[header]?.line.trim().match(timing);
        if(times&&block.length>header+1){
          const last=block[block.length-1];
          cues.push({at:times[1],until:times[2],start:block[header+1].offset,end:last.offset+last.line.length});
        }
      }
      block=[];
    }
    offset+=line.length+1;
  }
  return cues;
}
function applySourceExcerpt(form,fileName,fullText,start,end,cues){
  const fields=form.elements;
  let text=fullText.slice(start,end),timeRange='';
  if(cues.length){
    const overlap=cues.filter(c=>c.start<end&&c.end>start&&fullText.slice(Math.max(start,c.start),Math.min(end,c.end)).trim());
    if(!overlap.length)return false;
    const first=overlap[0],last=overlap[overlap.length-1];
    text=overlap.map(c=>fullText.slice(Math.max(start,c.start),Math.min(end,c.end))).join('\n');
    start=Math.max(start,first.start);end=Math.min(end,last.end);
    timeRange=' · '+first.at+'–'+last.until;
    if(fields.kind.value==='研究材料')fields.kind.value='会议纪要';
  }
  const line=fullText.slice(0,start).split('\n').length;
  const last=line+fullText.slice(start,end).trimEnd().split('\n').length-1;
  const location=' · 第 '+(line===last?line:line+'–'+last)+' 行'+timeRange;
  fields.body.value=text;
  fields.body.setCustomValidity('');
  fields.locator.value=fileName.slice(0,260-location.length)+location;
  form.dataset.fileLocator=fields.locator.value;
  if(!fields.name.value||fields.name.value===form.dataset.importedTitle){
    fields.name.value=fileName.slice(0,80);form.dataset.importedTitle=fields.name.value;
  }
  form.dataset.dirty='1';
  return true;
}
function chooseSourceExcerpt(form,fileName,text,cues){
  const box=document.createElement('section');
  box.id='source-excerpt';
  box.innerHTML='<label class="field">选择要引用的原文片段<textarea rows="7" readonly aria-label="完整文件，选取引用片段"></textarea></label>'
    +'<p role="status" class="hint"></p><div class="actions"><button type="button" class="secondary" data-excerpt>使用选中片段</button><button type="button" data-cancel>取消选择</button></div>';
  const preview=box.querySelector('textarea'),hint=box.querySelector('[role=status]');
  preview.value=text;
  hint.textContent='文件共 '+text.length.toLocaleString()+' 个字符，请选中 5 至 6,000 个字符作为引用。';
  form.elements.body.setCustomValidity('请先选取文件中的引用片段，或取消选择。');
  box.onclick=e=>{
    if(e.target.closest('[data-cancel]')){
      form.elements.body.setCustomValidity('');box.remove();form.elements.body.focus();return;
    }
    if(!e.target.closest('[data-excerpt]'))return;
    const {selectionStart:a,selectionEnd:b,value}=preview;
    if(b-a>6000 || value.slice(a,b).trim().length<5){
      hint.textContent='已选 '+(b-a)+' 个字符，请选取 5 至 6,000 个字符。';preview.focus();return;
    }
    if(!applySourceExcerpt(form,fileName,value,a,b,cues)){
      hint.textContent='请选中字幕正文以定位起止时间。';preview.focus();return;
    }
    box.remove();form.elements.body.focus();
  };
  form.elements.body.closest('label').after(box);preview.focus();
}
function calendarFeedback(form,message){
  const output=form.querySelector('#calendar-feedback');
  output.textContent=message;
  output.hidden=!message;
}
panel.addEventListener('input',e=>{
  if(e.target.form?.id==='snapshot-client'&&e.target.name){
    const result=e.target.form.querySelector('[data-client-result]');
    result.hidden=true;result.querySelector('textarea').value='';return;
  }
  if(!e.target.matches('#ics-form [name=ics]'))return;
  const form=e.target.form;
  form.querySelector('button.primary').disabled=!e.target.value.trim();
  calendarFeedback(form,'');
});
panel.addEventListener('change',async e=>{
  if(e.target.id==='ics-file'){
    const input=e.target,file=input.files[0],form=input.form,text=form.elements.ics,submit=form.querySelector('button.primary');
    text.value='';text.readOnly=false;submit.disabled=true;
    if(!file){calendarFeedback(form,'');return;}
    if(file.size>180000){calendarFeedback(form,'文件超过 180 KB。请选择较小的日历文件，或粘贴日程原文。');return;}
    text.readOnly=true;
    calendarFeedback(form,'正在读取日历文件…');
    try{
      const value=await file.text();
      if(!form.isConnected||input.files[0]!==file)return;
      text.value=value;
      submit.disabled=!value.trim();
      calendarFeedback(form,submit.disabled?'日历文件为空。请选择其他文件或粘贴日程原文。':'');
    }catch{
      if(form.isConnected&&input.files[0]===file)calendarFeedback(form,'日历文件读取失败。请重新选择文件或粘贴日程原文。');
    }finally{
      if(input.files[0]===file)text.readOnly=false;
    }
    return;
  }
  if(e.target.id!=='source-file'||!e.target.files.length)return;
  const input=e.target,file=input.files[0],form=input.form;
  form.querySelector('#source-excerpt')?.remove();
  form.elements.body.setCustomValidity('');
  if(file.size>120000){toast('支持 120 KB 以内的文本。');return;}
  try{
    const value=(await file.text()).replace(/\r\n?/g,'\n');
    if(!form.isConnected||input.files[0]!==file)return;
    input.value='';
    const cues=subtitleCues(value);
    if(value.length>6000)chooseSourceExcerpt(form,file.name,value,cues);
    else applySourceExcerpt(form,file.name,value,0,value.length,cues);
  }catch{toast('读取失败，请粘贴文本后重试。');}
});
panel.addEventListener('submit',async e=>{
  e.preventDefault();const form=e.target,f=new FormData(form),val=k=>String(f.get(k)||'').trim(),id=page()?.id;
  switch(form.id){
      case 'snapshot-client':{
        const result=form.querySelector('[data-client-result]');
        const paths=['server','snapshot'].map(name=>val(name));
        if(paths.some(path=>!(/^(?:[a-z]:[\\/]|\/|\\\\)/i.test(path)))){
          result.hidden=true;toast('请填写脚本和 JSON 文件的完整路径。');return;
        }
        result.hidden=false;
        const output=result.querySelector('textarea');
        output.value=JSON.stringify({mcpServers:{waveacross:{command:val('python'),args:paths}}},null,2);
        output.focus();output.select();return;
      }
    case 'account-issue':await issueMemberAccess('account',{name:val('name')},form.querySelector('button'));return;
    case 'topic-form':{
      if(!val('title')||!val('task')||!inScope([val('org')]))return;
      const unassigned=id?.startsWith('material/')?getMaterial(id.slice(9)):null;
      if(id?.startsWith('material/')&&(!pendingAssignment(unassigned)||unassigned.sourceOrg!==val('org'))){toast('材料或来源组织已变更。请返回资料箱核对。');return;}
      const key=newId('topic');const item={org:val('org'),title:val('title'),task:val('task'),finding:'等待第一份有出处的判断。',sources:[],keywords:[val('title'),...val('keywords').split(/[,，、]/).map(x=>x.trim()).filter(Boolean)]};
      local.topics[key]=datasets[key]=item;if(unassigned)unassigned.topic=key;persist();
      if(unassigned)openPanel('material',unassigned.id);
      else if(id?.startsWith('channel/')&&Object.hasOwn(manualSources,id.slice(8)))openPanel('import-channel',id.slice(8));
      else if(id?.startsWith('meeting/')&&linkedMeeting(id.slice(8)))openPanel('meeting-import',id.slice(8));
      else openPanel(id==='import'?'import':'topic',key);
      return;
    }
    case 'note-form':if(!canTopic(id))return;mine().notes[id]=val('body');persist();toast('私人笔记已保存');return;
    case 'result-form':{
      const t=taskFor(id);if(!canTopic(id)||t.owner!==state.member||!['已认领','待补充'].includes(t.stage)||!val('body')||!val('locator')||!val('conditions'))return;
      const sourceOrg=state.org!=='all'?state.org:inOrg(datasets[id].org)?datasets[id].org:owner().orgs[0];
      const m=newDraft({topic:id,sourceOrg,name:'验证报告 · '+owner().name,kind:'实验报告',origin:'verification',relation:'验证',body:val('body'),locator:val('locator'),conditions:val('conditions')});
      t.stage=m.published?'已复核':'待复核';t.submission=m.id;persist();openPanel('topic',id,true);toast('报告已提交，等待复核');return;
    }
    case 'ics-form':{
      if(form.elements.ics.readOnly||!val('ics'))return;
      try{
        const org=val('org'),res=importCalendar(val('ics'),org),single=res.entries.length===1&&res.entries[0];
        const current=single&&getMeeting(single.id);
        if(current&&!current.calendarCopies?.length&&single.status!=='已撤出'&&visibilityMinute()>=local.calendarImports[org].at){
          openPanel('meeting',single.id);
          toast(single.status==='无变化'?'日程无变化':single.status==='更新'?'日程已更新':'日程已导入');
        }
        else openPanel('calendar-import',org);
      }catch(err){calendarFeedback(form,err.message||'导入失败，请检查日历原文。');}return;
    }
    case 'new-org-form':case 'bulk-import-form':await submitArchiveForm(form);return;
    case 'create-form':{
      if(form.dataset.busy||!val('title')||!inScope([val('org')]))return;
      const submit=form.querySelector('button.primary');submit.disabled=true;form.dataset.busy='1';
      try{
        const invite=val('invitation'),fields=invitationFields(invite);
        const city=!invite&&f.get('allowCity')?await captureCity():null;
        if(!form.isConnected||!inScope([val('org')]))return;
        const received=minuteOfDate(Date.now()),start=fields.at??received;
        const spots=city?[city]:fields.cities;
        const m={id:form.dataset.catalogKey||(form.dataset.catalogKey=newId('local')),title:val('title'),org:[val('org')],start,end:fields.endAt??(start+1),pub:received,cities:spots,planned:spots,multi:spots.length>2,
          timeSource:fields.at!==null?fields.timeSource:invite?'邀请收录时间':'发起时间',sourceZone:fields.sourceZone,placeSource:city?(city.startsWith('area-')?'已授权设备 · 约 0.1° 区域':'浏览器授权 · 城市级'):fields.placeSource,
          pointEvent:fields.endAt==null,instantDiscussion:!invite,invitationOnly:!!invite&&fields.at===null,scheduledOnly:!!invite,level:null,
          topic:id&&canTopic(id)?id:null,platform:invite?'外部邀请':'工作区讨论',joinUrl:fields.url,sourceUrl:fields.sourceUrl,blurb:''};
        let publishedId;
        if(memberAtlas||liveConfig?.catalog&&val('org')==='lab')publishedId=await writeCatalog(m.id,cardFromMeeting(m,!!f.get('allowJoin')),val('org'));
        let saved=true;
        if(!memberAtlas){
          local.meetings.push(m);saved=persist(false);
          if(!saved&&!publishedId){
            local.meetings.pop();invalidateAtlas();
            toast('讨论未保存。请保留本页，恢复浏览器存储后重试。');return;
          }
        }
        refreshClock();state.day=dayOf(start);state.t=start;
        closePanel();selectMeeting(memberAtlas?publishedId:m.id);
        toast(saved?(spots.length?'已加入时间线与地图':'已加入时间线 · 地点未提供'):'组织会议已发布，本机副本暂未保存。');
      }catch(err){toast(err.message||'发起未确认，请重试');}finally{delete form.dataset.busy;submit.disabled=false;}return;
    }
    case 'import-form':{
      const body=val('body'),sourceOrg=val('sourceOrg'),topic=val('topic')||null;
      if(!body||!inScope([sourceOrg])){toast('请确认原文和可见组织。');return;}
      const meeting=linkedMeeting(val('meetingId'));
      if(topic&&(!canTopic(topic)||datasets[topic].org!==sourceOrg)||val('meetingId')&&(!meeting||!meeting.org.includes(sourceOrg))){
        toast('所选议题或会议不属于原文可见组织。请核对后保存。');return;
      }
      const first=body.split(/[\n。！？]/u).find(line=>line.trim())||body;
      const name=val('name')||Array.from(first.trim()).slice(0,64).join('');
      const item=newDraft({topic,sourceOrg,meetingId:meeting?.id||null,kind:val('kind'),relation:val('relation'),
        conditions:val('conditions'),locator:val('locator')||'手动摘录 · 未提供上游定位',name,body});
      openPanel('material',item.id);return;
    }
    case 'assign-topic-form':{
      const m=getMaterial(id),topic=val('topic');
      if(!pendingAssignment(m)||!canTopic(topic)||datasets[topic].org!==m.sourceOrg){toast('议题或组织已变更。请重新核对。');return;}
      m.topic=topic;persist();openPanel('material',m.id);return;
    }
    case 'candidate-pair':{
      const m=getMaterial(id),chat=m?.refs?.map(receiptByKey).find(e=>e?.provider==='feishu');
      if(!rawVisible(m)||!chat||!canReview(m.topic)||m.published||m.rejected)return;
      const key=val('recording'),chosen=key?receiptByKey(key):null;
      if(key&&(!canReadReceipt(chosen)||chosen.provider!=='tencent'||chosen.org!==chat.org||chosen.topic!==chat.topic)){toast('录制已不可用，请重新选择');return;}
      const review=byId('publish-form');
      if(review){m.summary=review.elements.summary.value;m.conditions=review.elements.conditions.value;m.proposedChange=review.elements.change.value;}
      m.refs=chosen?[key,chat.key]:[chat.key];m.meetingId=chosen?.meetingId||null;m.pairEdited=true;
      persist();renderPanel();toast('已保存会议关联');return;
    }
    case 'publish-form':{
      const item=getMaterial(id);if(!rawVisible(item)||!canReview(item.topic)||!val('conditions'))return;
      const pair=byId('candidate-pair');
      if(pair&&pair.elements.recording.value!==(item.refs.map(receiptByKey).find(e=>e?.provider==='tencent')?.key||'')){
        toast('请先保存刚选择的会议关联');pair.elements.recording.focus();return;
      }
      item.conditions=val('conditions');if(!reviewDraft(item,val('summary'),val('change')))return;
      openPanel('topic',item.topic,true);toast('判断及依据已发布为新版本');finishReviewedCandidate(item);return;
    }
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
