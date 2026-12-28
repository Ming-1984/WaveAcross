/* Each published discussion belongs to the day it starts in the map's UTC+8 calendar. */
let dailyIndex=null, stripStart=null, stripLength=0, lastStrip='';
function isDatedDiscussion(m){
  return !m.entryType && !m.invitationOnly && !m.importedArtifact && m.catalogKind!=='material'
    && m.timeSource!=='来源创建时间' && m.timeSource!=='首次收录时间';
}
function dayCounts(){
  const index=atlasIndexForScope();
  if(dailyIndex?.index===index && dailyIndex.at<=NOW && NOW<dailyIndex.next)return dailyIndex;
  const counts=new Map(),other=new Map();
  let next=Infinity;
  for(const m of index.byKey.values()){
    if(m.pub>NOW){next=Math.min(next,m.pub);continue;}
    const d=dayOf(m.start),bucket=isDatedDiscussion(m)?counts:other;
    bucket.set(d,(bucket.get(d)||0)+1);
  }
  dailyIndex={index,counts,other,at:NOW,next};
  return dailyIndex;
}
function nearestDiscussionDay(day){
  let nearest=null,distance=Infinity;
  const {counts,other}=dayCounts();
  for(const bucket of [counts,other])for(const d of bucket.keys()){
    const delta=Math.abs(d-day);
    if(delta>0&&(delta<distance||(delta===distance&&d<nearest))){nearest=d;distance=delta;}
  }
  return nearest;
}
const dayLevel=n=>n===0?0:n===1?1:n<5?2:n<10?3:4;
const mapGuideKey=storeKey+'.map-start.dismissed';
let mapGuideDismissed=false;
try{mapGuideDismissed=workspaceStorage.getItem(mapGuideKey)==='1';}catch{}

function renderMapContext(){
  const context=byId('map-context'),guide=byId('map-empty-guide'),hint=byId('map-record-hint');
  let first=false,action='',message='',label='',targetDay=null;
  if(!page()){
    const {counts,other}=dayCounts();
    if(!counts.size&&!other.size){
      if(!isLive&&!memberAtlas&&archiveReadState==='error'){
        action='retry-files';message='本地会议文件尚未读入';label='重新读取';
      }else if(isLive&&catalogReadFailed){
        action='retry-catalog';message='暂时无法读取组织会议';label='重试连接';
      }else if(isLive&&roomFailure){
        action='retry-room';message='暂时无法读取讨论室记录';label='重试连接';
      }else{
        const ready=memberAtlas?catalogAvailable:isLive?
          (!liveConfig.catalog||catalogAvailable)&&roomInitialized&&!roomFailure:archiveReadState==='ready';
        first=ready&&!mapGuideDismissed;
      }
    }else if(state.timeView==='days'){
      const records=atlasItemsInRange();
      if(!records.length){
        targetDay=nearestDiscussionDay(state.day);
        if(targetDay!==null){
          const time=targetDay*DAY;
          const date=dt(time).getUTCFullYear()===dt(state.day*DAY).getUTCFullYear()?dateLabel(time):dayInput(time);
          action='date';message='当天没有记录';label='查看 '+date+'的记录';
        }
      }else if(unknownPlaces(records).length===records.length){
        action='unlocated';message='来源未提供地点';label='查看 '+records.length+' 条记录';
      }else if(!mapHasVisiblePlaces){
        action='locate';message='地点在当前视野外';label='定位当天记录';
      }
    }
  }
  guide.hidden=!first;
  hint.hidden=!action;
  if(action){
    const button=hint.querySelector('button'),caption=hint.querySelector('span');
    if(caption.textContent!==message)caption.textContent=message;
    if(button.textContent!==label)button.textContent=label;
    button.dataset.action=action;
    if(targetDay!==null)button.dataset.day=String(targetDay);else delete button.dataset.day;
  }
  byId('timeline-zone').hidden=first||!!action;
  context.hidden=!!page();
}
function fullDay(d){
  const date=dt(d*DAY);
  return date.getUTCFullYear()+'年'+dateLabel(d*DAY)+' 星期'+'日一二三四五六'[date.getUTCDay()];
}
let calendarMonth=null;
function monthStart(d,offset=0){
  const date=dt(d*DAY);
  return (Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+offset,1)-BASE)/86400000;
}
function dayDescription(d,n,other){
  return fullDay(d)+(d===TODAY?'，今天':'')+'，'+n+' 场讨论'+(other?'，另有 '+other+' 条记录':'');
}
function dayDot(n,other){
  return '<i aria-hidden="true" class="level-'+dayLevel(n)+(!n&&other?' other-only':'')+'"></i>';
}
function calendarGrid(focusDay){
  const start=calendarMonth??monthStart(state.day),end=monthStart(start,1);
  const date=dt(start*DAY),activity=state.timeView==='days'?dayCounts():null;
  const tabstop=focusDay??(state.day>=start&&state.day<end?state.day:start);
  let cells='一二三四五六日'.split('').map(x=>'<small aria-hidden="true">'+x+'</small>').join('');
  for(let i=0;i<(date.getUTCDay()+6)%7;i++)cells+='<span aria-hidden="true"></span>';
  for(let d=start;d<end;d++){
    const n=activity?.counts.get(d)||0,extra=activity?.other.get(d)||0;
    const label=esc(activity?dayDescription(d,n,extra):fullDay(d));
    cells+='<button type="button" data-calendar-day="'+d+'" tabindex="'+(d===tabstop?'0':'-1')+'" aria-pressed="'+(d===state.day)+'"'+
      (d===TODAY?' aria-current="date"':'')+' aria-label="'+label+'" title="'+label+'"><span>'+dt(d*DAY).getUTCDate()+'</span>'+(activity?dayDot(n,extra):'')+'</button>';
  }
  return '<div class="month-head"><button type="button" data-month-step="-1" aria-label="上个月">'+icon('back')+'</button><strong aria-live="polite">'+date.getUTCFullYear()+'年'+(date.getUTCMonth()+1)+'月</strong><button type="button" data-month-step="1" aria-label="下个月">'+icon('arrow')+'</button></div>'+
    '<div class="month-grid" role="group" aria-label="选择日期，左右键按天、上下键按周">'+cells+'</div>';
}
function renderDayline(){
  const daily=state.timeView==='days';
  byId('rail').dataset.timeView=state.timeView;
  for(const option of byId('time-views').children){
    option.setAttribute('aria-pressed',String(option.dataset.view===state.timeView));
  }
  byId('day-strip').hidden=!daily;
  byId('day-records').hidden=!daily;
  byId('replay-strip').hidden=daily;
  byId('replay-clock').hidden=daily;
  if(!daily)return;
  const points=byId('day-points'),width=points.clientWidth||innerWidth-120;
  const length=[28,21,14,7,5,3].find(n=>n*36<=width)||3;
  if(length!==stripLength||stripStart===null||state.day<stripStart||state.day>=stripStart+length){
    const offset=Math.floor((state.day-TODAY+length-1)/length);
    stripStart=TODAY-length+1+offset*length;
    stripLength=length;
  }
  const {counts,other}=dayCounts(),selectedCount=counts.get(state.day)||0;
  const records=byId('day-records');
  const visibleCount=atlasItemsInRange().length;
  records.textContent=selectedCount||!visibleCount?selectedCount+' 场讨论 ›':visibleCount+' 条记录 ›';
  records.setAttribute('aria-label',fullDay(state.day)+'开始的讨论 '+selectedCount+' 场，查看当天全部记录');
  records.title='查看当天全部记录，包括消息和材料';
  const key=[stripStart,length,state.day,TODAY,...Array.from({length},(_,i)=>(counts.get(stripStart+i)||0)+','+(other.get(stripStart+i)||0))].join('/');
  if(key===lastStrip)return;
  lastStrip=key;
  const restore=points.contains(document.activeElement);
  const buttons=[];
  for(let d=stripStart;d<stripStart+length;d++){
    const date=dt(d*DAY),n=counts.get(d)||0,selected=d===state.day;
    const extra=other.get(d)||0;
    const label=dayDescription(d,n,extra);
    const dayText=d===TODAY?'今天':(date.getUTCDate()===1||d===stripStart?(date.getUTCMonth()+1)+'/':'')+date.getUTCDate();
    buttons.push('<button type="button" data-day="'+d+'" tabindex="'+(selected?'0':'-1')+'" aria-pressed="'+selected+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+dayDot(n,extra)+'<span>'+dayText+'</span></button>');
  }
  points.innerHTML=buttons.join('');
  if(restore)points.querySelector('[tabindex="0"]').focus({preventScroll:true});
}
// The daily map follows the cursor's date. Returning from that date restores the whole replay window.
function switchTimeline(view){
  cancelScrub();stopPlay();
  if(view==='days'){
    state.replayPosition={day:state.day,span:state.span,t:state.t};
    state.timeView='days';
    goDay(dayOf(state.t),1);
    return;
  }
  state.timeView='replay';
  const saved=state.replayPosition;
  if(saved && dayOf(saved.t)===state.day && [1,7].includes(saved.span)
      && saved.t>=(saved.day-saved.span+1)*DAY && saved.t<(saved.day+1)*DAY){
    state.day=saved.day;
    state.span=saved.span;
    state.t=saved.t;
  }
  if(page())closePanel();else update();
}
function bindDayline(){
  const points=byId('day-points'),add=byId('map-add');
  const guide=byId('map-empty-guide');
  guide.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.id==='dismiss-map-guide'){
      mapGuideDismissed=true;
      try{workspaceStorage.setItem(mapGuideKey,'1');}catch{}
      renderMapContext();
      add.querySelector('summary').focus({preventScroll:true});
    }else if(button.dataset.mapStart==='sources')openMapConnection('sources');
  });
  byId('map-record-hint').addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    switch(button.dataset.action){
      case 'date':
        goDay(Number(button.dataset.day),1);
        byId('day-records').focus({preventScroll:true});break;
      case 'unlocated':openPanel('atlas-list','unlocated-day');break;
      case 'locate':
        if(frameVisibleRecords(atlasItemsInRange())){
          cameraAdjusted=true;drawMap();
          byId('day-records').focus({preventScroll:true});
        }break;
      case 'retry-files':restoreAtlasArchive();break;
      case 'retry-catalog':pullCatalog();break;
      case 'retry-room':refreshRoom();break;
    }
  });
  const openRecords=()=>openPanel('atlas-list','day');
  byId('day-records').onclick=openRecords;
  byId('day-prev').onclick=()=>goDay(state.day-stripLength,1);
  byId('day-next').onclick=()=>goDay(state.day+stripLength,1);
  points.addEventListener('click',e=>{
    const b=e.target.closest('[data-day]');if(!b)return;
    const d=Number(b.dataset.day);
    if(d===state.day){openRecords();return;}
    goDay(d,1);
  });
  points.addEventListener('keydown',e=>{
    const d={ArrowLeft:state.day-1,ArrowRight:state.day+1,Home:stripStart,End:stripStart+stripLength-1}[e.key];
    if(d===undefined)return;
    e.preventDefault();goDay(d,1);
  });
  byId('time-views').addEventListener('click',e=>{
    const option=e.target.closest('[data-view]');
    if(!option||state.timeView===option.dataset.view)return;
    switchTimeline(option.dataset.view);
    option.focus({preventScroll:true});
  });
  panel.addEventListener('click',e=>{
    if(e.target.closest('[data-nearest-day]')){
      const d=nearestDiscussionDay(state.day);if(d!==null)goDay(d,1);return;
    }
    const cell=e.target.closest('[data-calendar-day]');
    if(cell){goDay(Number(cell.dataset.calendarDay),state.timeView==='days'?1:state.span);return;}
    const step=e.target.closest('[data-month-step]');if(!step)return;
    calendarMonth=monthStart(calendarMonth??state.day,Number(step.dataset.monthStep));
    byId('activity-month').innerHTML=calendarGrid();
    byId('activity-month').querySelector('[data-month-step="'+step.dataset.monthStep+'"]').focus({preventScroll:true});
  });
  panel.addEventListener('keydown',e=>{
    const cell=e.target.closest('[data-calendar-day]');
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if(!cell||delta===undefined)return;
    e.preventDefault();const d=Number(cell.dataset.calendarDay)+delta;calendarMonth=monthStart(d);
    byId('activity-month').innerHTML=calendarGrid(d);
    byId('activity-month').querySelector('[data-calendar-day="'+d+'"]').focus({preventScroll:true});
  });
  add.querySelector('[data-add=room]').hidden=!isLive;
  add.addEventListener('toggle',()=>{if(add.open)hideDiscovery();});
  add.addEventListener('click',e=>{
    const action=e.target.closest('[data-add]')?.dataset.add;if(!action)return;
    add.open=false;add.querySelector('summary').focus();
    if(action==='room')startTopicConversation('','');else openPanel(action);
  });
  add.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&add.open){e.preventDefault();e.stopPropagation();add.open=false;add.querySelector('summary').focus();}
  });
  document.addEventListener('pointerdown',e=>{if(!add.contains(e.target))add.open=false;});
  add.addEventListener('focusout',e=>{if(e.relatedTarget&&!add.contains(e.relatedTarget))add.open=false;});
}
