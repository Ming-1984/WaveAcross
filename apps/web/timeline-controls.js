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
let assistantCursor=null;
function update(){
  if(typeof syncConversationScope==="function")syncConversationScope();
  paintOrgChoices();drawMap();updateRail();
  renderMapContext();
  if(governedMap){
    const cursor=state.timeView==='replay'?visibilityMinute():null;
    if(cursor!==assistantCursor){
      assistantCursor=cursor;
      if(!page()&&!byId('conversation-panel').hidden)paintChat(false,true);
    }
  }
}
function stopPlay(){if(timer!==null)clearInterval(timer);timer=null;state.playing=false;byId('play').innerHTML=icon('play');byId('play').setAttribute('aria-label','播放时间线');}
function setCursor(t){
  const [a,b]=range();state.t=Math.round(Math.max(a,Math.min(b-1,t)));
  if(page()?.type==='atlas-list'){closePanel();return;}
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
