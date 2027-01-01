function calendarViewImport(){
  return panelFrame('日历来源',title('导入 ICS 日程')+'<form id="ics-form"><label class="field">导入到<select name="org" required>'+(needsOrganizationChoice()?'<option value="">选择接收组织</option>':'')+orgOptions()+'</select></label>'+
    '<label class="field">日历文件<input id="ics-file" type="file" accept=".ics,text/calendar"></label><label class="field">预览并编辑原文<textarea name="ics" required maxlength="180000" rows="6"></textarea></label>'+
    '<p class="hint">缺少时区时使用 UTC+8。重复日程导入过去 30 天至未来 60 天的场次。</p>'+
    '<p id="calendar-feedback" role="status" hidden></p><div class="actions"><button class="primary" disabled>核对并导入日程</button></div></form>');
}
const timeZoneFormats=new Map();
function zonedInstant(wall,zone){
  let fmt=timeZoneFormats.get(zone);
  if(!fmt){
    try{fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}
    catch{throw Error('无法识别时区 '+zone+'，请在文件中附 VTIMEZONE 或使用 UTC。');}
    timeZoneFormats.set(zone,fmt);
  }
  function offsetAt(ms){
    const p=Object.fromEntries(fmt.formatToParts(ms).map(({type,value})=>[type,value]));
    return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second)-ms;
  }
  const before=offsetAt(wall-86400000),after=offsetAt(wall+86400000);
  if(before===after)return wall-before;
  // RFC 5545 §3.3.5: first occurrence in a fold; offset before a nonexistent wall time.
  const candidates=[wall-before,wall-after].sort((a,b)=>a-b);
  return candidates.find(ms=>ms+offsetAt(ms)===wall)??wall-before;
}
function calendarMinute(t,property){
  if(!t)throw Error('缺少开始时间');
  const zone=property?.getParameter('tzid');
  const wall=Date.UTC(t.year,t.month-1,t.day,t.hour||0,t.minute||0,t.second||0);
  if(t.isDate)return Math.floor((wall-BASE)/60000);
  if(t.zone.tzid!=='floating'&&t.zone.tzid!=='local')return minuteOfDate(t.toUnixTime()*1000);
  return minuteOfDate(zone?zonedInstant(wall,zone):wall-8*3600000);
}
// RFC 5545 §§3.3.6, 3.8.5.3: DTEND fixes elapsed time for the series.
// DURATION advances local dates first, then adds exact hours, minutes and seconds.
function calendarEnd(ev,sp,start,ep){
  if(ep){
    const length=calendarMinute(ep.getFirstValue(),ep)-start;
    return (_,at)=>at+length;
  }
  const duration=ev.component.getFirstPropertyValue('duration');
  if(!duration)return (occurrence,at)=>at+(occurrence.isDate?DAY:1);
  if(duration.isNegative)throw Error('事件结束必须晚于开始。');
  const days=7*duration.weeks+duration.days;
  const minutes=duration.hours*60+duration.minutes+duration.seconds/60;
  return (occurrence,at)=>{
    if(days){
      const date=occurrence.clone();
      date.adjust(days,0,0,0);
      at=calendarMinute(date,sp);
    }
    return at+minutes;
  };
}
const calendarMetadataVersion=4;
function calendarConference(component,parent){
  const names=['conference','x-google-conference','x-microsoft-skypeteamsmeetingurl'];
  const source=names.some(name=>component.hasProperty(name))?component:parent;
  if(!source)return '';
  let first='';
  for(const property of source.getAllProperties('conference')){
    const link=httpsLink(property.getFirstValue());
    if(!link)continue;
    if(String(property.getParameter('feature')||'').toUpperCase().split(',').includes('VIDEO'))return link;
    if(!first)first=link;
  }
  return first||meetingProviderLink(source.getFirstPropertyValue('x-google-conference'))||
    meetingProviderLink(source.getFirstPropertyValue('x-microsoft-skypeteamsmeetingurl'));
}
function calendarMetadata(ev,inherited){
  const c=ev.component,parent=inherited?.component;
  const source=c.hasProperty('geo')||c.hasProperty('location')?c:parent||c;
  const geo=source.getFirstPropertyValue('geo'),where=source.getFirstPropertyValue('location')||'';
  const get=name=>(c.hasProperty(name)?c:parent)?.getFirstPropertyValue(name);
  const explicitLink=calendarConference(c,parent);
  const sourceUrl=httpsLink(get('url'));
  const body=String(get('description')||'');
  const joinUrl=explicitLink||meetingProviderLink(where)||meetingProviderLink(sourceUrl)||invitationLinks(body).url;
  const start=ev.component.getFirstProperty('dtstart'),allDay=ev.startDate.isDate;
  const zone=start.getParameter('tzid');
  const timeSource=allDay?'日历日期':zone?'日历开始 · '+zone:ev.startDate.zone.tzid==='UTC'?'日历开始':'日历开始 · 按 UTC+8 解读';
  const sourceZone=allDay?'':zone||(ev.startDate.zone.tzid==='UTC'?'UTC':'');
  return {...readVenue(where,geo?.[1],geo?.[0]),calendarLocation:String(where),calendarMetadataVersion,body,joinUrl,sourceUrl,timeSource,sourceZone,allDay};
}
function sameCalendarOccurrence(a,b){
  if(a.pub!==b.pub||a.sequence!==b.sequence||a.sourceStamp!==b.sourceStamp||a.title!==b.title||
    a.start!==b.start||a.end!==b.end)return false;
  if(!Object.hasOwn(a,'calendarLocation'))return true;
  return a.allDay===b.allDay&&a.pointEvent===b.pointEvent&&a.timeSource===b.timeSource&&
    a.calendarLocation===b.calendarLocation&&a.body===b.body&&a.joinUrl===b.joinUrl&&a.sourceUrl===b.sourceUrl&&
    a.cities.join('|')===b.cities.join('|');
}
function importCalendar(text,org){
  if(!inScope([org])||text.length>180000)throw Error('请选择当前范围内的组织并使用较小的日历文件。');
  const root=new ICAL.Component(ICAL.parse(text));
  if(root.name!=='vcalendar')throw Error('文件缺少 VCALENDAR。');
  ICAL.TimezoneService.reset();
  for(const zone of root.getAllSubcomponents('vtimezone'))ICAL.TimezoneService.register(new ICAL.Timezone(zone));
  const events=root.getAllSubcomponents('vevent');
  if(!events.length)throw Error('没有可导入的日程。');
  const merged={...(local.calendarRecords||{})};let changed=0;
  const requested=new Map();
  const key=(uid,rid)=>JSON.stringify([org,String(uid),rid]);
  for(const c of events){
    const uid=c.getFirstPropertyValue('uid');if(!uid)throw Error('事件缺少 UID。');
    const rp=c.getFirstProperty('recurrence-id');
    if(rp?.getParameter('range'))throw Error('系列范围修改请拆成单次例外后导入。');
    const rid=rp?calendarMinute(rp.getFirstValue(),rp):null, id=key(uid,rid);
    if(!requested.has(String(uid)))requested.set(String(uid),new Set());
    requested.get(String(uid)).add(rid);
    const seq=Number(c.getFirstPropertyValue('sequence')||0),stamp=String(c.getFirstPropertyValue('last-modified')||c.getFirstPropertyValue('dtstamp')||'');
    const cancel=String(root.getFirstPropertyValue('method')).toUpperCase()==='CANCEL'||String(c.getFirstPropertyValue('status')).toUpperCase()==='CANCELLED';
    if(!cancel&&!c.getFirstProperty('dtstart'))throw Error('有效事件缺少 DTSTART。');
    const old=merged[id],raw=c.toString();
    if(old&&(old.seq>seq||old.seq===seq&&(old.stamp>stamp||old.raw===raw&&old.cancel===cancel)))continue;
    merged[id]={org,uid:String(uid),rid,seq,stamp,cancel,raw,seenAt:NOW,zones:root.getAllSubcomponents('vtimezone').map(z=>z.toString())};changed++;
  }
  const belongs=row=>{
    if(row.calendarOrg!==org||!row.calendarKey)return false;
    const [uid,rid]=JSON.parse(row.calendarKey),slots=requested.get(uid);
    return slots&&(slots.has(null)||slots.has(rid));
  };
  const previous={meetings:local.meetings,calendarHistory:local.calendarHistory,calendarRecords:local.calendarRecords,
    calendarExpanded:local.calendarExpanded,calendarImports:local.calendarImports};
  const before=new Map(local.meetings.filter(belongs).map(row=>[row.id,row]));
  const result=expandCalendar(org,merged,changed,false);
  const entries=[],represented=new Set();
  function markOccurrence(row){
    const [uid,rid]=JSON.parse(row.calendarKey);
    represented.add(key(uid,null));
    represented.add(key(uid,rid));
  }
  for(const row of local.meetings.filter(belongs)){
    markOccurrence(row);
    const old=before.get(row.id);
    const status=!old?'新增':sameCalendarOccurrence(old,row)?'无变化':'更新';
    entries.push({id:row.id,title:row.title,start:row.start,allDay:!!row.allDay,status});
    before.delete(row.id);
  }
  for(const row of before.values()){
    markOccurrence(row);
    entries.push({id:row.id,title:row.title,start:row.start,allDay:!!row.allDay,status:'已撤出'});
  }
  for(const [uid,slots] of requested)for(const rid of slots){
    const recordKey=key(uid,rid);
    if(represented.has(recordKey))continue;
    const record=merged[recordKey],source=ICAL.Component.fromString(record.raw);
    entries.push({id:'',title:String(source.getFirstPropertyValue('summary')||uid).slice(0,100),
      start:rid,status:record.cancel?'取消通知 · 无现存实例':'展开范围内无实例'});
  }
  entries.sort((a,b)=>(a.start??Infinity)-(b.start??Infinity)||a.id.localeCompare(b.id));
  local.calendarImports={...local.calendarImports,[org]:{at:NOW,entries}};
  if(!persist(false)){
    Object.assign(local,previous);invalidateAtlas();
    throw Error('浏览器未能保存本次日程。请保留原文件，释放空间或恢复存储权限后再次导入。');
  }
  return {...result,entries};
}
function calendarImportResult(org){
  const receipt=inScope([org])&&local.calendarImports?.[org];
  if(!receipt)return panelFrame('日历来源',title('没有可查看的导入结果'));
  const current=new Map(local.meetings.filter(m=>m.calendarOrg===org).map(m=>[m.id,m]));
  const items=receipt.entries.map(entry=>{
    const row=current.get(entry.id);
    const time=Number.isFinite(entry.start)?dayInput(entry.start)+(entry.id?(entry.allDay?' 全天':' '+clock(entry.start)):''):'';
    const summary=[entry.status,time].filter(Boolean).join(' · ');
    const content='<span>'+esc(entry.title)+'</span><small>'+esc(summary)+'</small>';
    return row&&entry.status!=='已撤出'?'<a href="'+routeHref('meeting',row.id)+'" '+attr('open-imported',row.id)+'>'+content+icon('arrow')+'</a>':content;
  });
  const contents=items.length?'<ul class="calendar-import-list">'+items.map(item=>'<li>'+item+'</li>').join('')+'</ul>':
    quietEmpty('没有可显示的实例。取消通知或当前展开窗口外的系列也可产生此结果。');
  return panelFrame('日历来源',workHeading('本次导入',linkTo('ics','','再次导入','secondary'),orgs[org]+' · '+items.length+' 条 · 时间按 UTC+8 显示')+contents);
}
function restoreCalendars(){
  const records=local.calendarRecords||{};
  for(const org of new Set(Object.values(records).map(r=>r.org))){
    if(!inOrg(org))continue;
    try{expandCalendar(org,local.calendarRecords,0);}
    catch(err){toast('日历自动更新遇到问题：'+err.message);}
  }
}
function expandCalendar(org,merged,changed,save=true){
  const key=(uid,rid)=>JSON.stringify([org,String(uid),rid]);
  const prior=local.meetings.filter(m=>m.calendarOrg===org);
  const records=Object.values(merged).filter(v=>v.org===org);
  if(!changed&&local.calendarExpanded?.[org]===TODAY&&prior.every(m=>m.calendarKey&&m.calendarMetadataVersion===calendarMetadataVersion)&&records.every(r=>Number.isFinite(r.seenAt)))return {changed:0,count:prior.length};
  // Old files contain no receipt clock. Only claim availability from the first observation after migration.
  merged={...merged};
  for(const r of records){
    if(!Number.isFinite(r.seenAt))merged[key(r.uid,r.rid)]={...r,seenAt:NOW};
  }
  const previousIds=new Set(prior.map(m=>m.id));
  const out=[],lower=NOW-30*DAY,upper=NOW+60*DAY;
  let expandedInWindow=0;
  function unpack(record){
    ICAL.TimezoneService.reset();
    for(const raw of record.zones||[]){const z=ICAL.Component.fromString(raw);ICAL.TimezoneService.register(new ICAL.Timezone(z));}
    return new ICAL.Event(ICAL.Component.fromString(record.raw));
  }
  function add(record,start,end,rid,title,metadata){
    if(end<=start)throw Error('事件结束必须晚于开始。');
    const master=merged[key(record.uid,null)];
    const seenAt=Math.max(record.seenAt,master?.seenAt??record.seenAt);
    out.push({id:'ics-'+encodeURIComponent(key(record.uid,rid)),calendarOrg:org,calendarKey:JSON.stringify([record.uid,rid]),
      sequence:record.seq,sourceStamp:record.stamp,
      title:String(title||'日历活动').slice(0,100),org:[org],start,end,pub:seenAt,...metadata,topic:null,level:null,
      platform:'日历邀请',scheduledOnly:true,blurb:'来自导入的 ICS 日程。现场状态等待主持人确认。'});
  }
  for(const stored of records){
    const rec=merged[key(stored.uid,stored.rid)];
    if(rec.cancel)continue;
    const master=merged[key(rec.uid,null)];
    if(rec.rid!==null&&master?.cancel)continue;
    const inherited=rec.rid!==null&&master?unpack(master):null;
    const ev=unpack(rec),sp=ev.component.getFirstProperty('dtstart'),start=calendarMinute(ev.startDate,sp);
    const ep=ev.component.getFirstProperty('dtend');
    const metadata=calendarMetadata(ev,inherited);
    const title=ev.summary||inherited?.summary;
    if(ep&&ep.getFirstValue().isDate!==ev.startDate.isDate)throw Error('日程开始和结束的日期类型不一致。');
    const hasLength=!!ep||ev.component.hasProperty('duration');
    metadata.pointEvent=!hasLength&&!metadata.allDay;
    const endOf=calendarEnd(ev,sp,start,ep);
    if(rec.rid!==null||!ev.isRecurring()){add(rec,start,endOf(ev.startDate,start),rec.rid,title,metadata);continue;}
    const it=ev.iterator();let done=false;
    for(let i=0;i<2000;i++){
      const occurrence=it.next();if(!occurrence){done=true;break;}
      const at=calendarMinute(occurrence,sp);if(at>=upper){done=true;break;}
      const slot=key(rec.uid,at);
      if(merged[slot])continue;
      const end=endOf(occurrence,at),inWindow=end>lower;
      if(!inWindow&&!previousIds.has('ics-'+encodeURIComponent(slot)))continue;
      add(rec,at,end,at,title,metadata);
      if(inWindow&&++expandedInWindow>600)throw Error('同一窗口最多展开 600 场重复日程，请缩短系列。');
    }
    if(!done)throw Error('系列过长，请导出靠近当前日期的实例。');
  }
  // Keep the previously observed occurrence, including its old date, place and description.
  // Cancellation and removal from a series both end its visibility without creating a map node.
  const nextById=new Map(out.map(row=>[row.id,row]));
  const expired=[];
  for(const row of prior){
    if(!changed||!row.calendarKey||!Number.isFinite(row.pub))continue;
    const [uid,rid]=JSON.parse(row.calendarKey);
    const previousRecord=local.calendarRecords?.[key(uid,rid)]||local.calendarRecords?.[key(uid,null)];
    if(!Number.isFinite(previousRecord?.seenAt))continue;
    const next=nextById.get(row.id);
    if(next&&sameCalendarOccurrence(row,next))continue;
    expired.push({...row,until:NOW,closedAs:next?'已修订':'已撤出日程'});
    if(next)next.pub=NOW;
  }
  if(expired.length)local.calendarHistory=(local.calendarHistory||[]).concat(expired);
  local.calendarRecords=merged;local.calendarExpanded={...local.calendarExpanded,[org]:TODAY};
  local.meetings=local.meetings.filter(m=>m.calendarOrg!==org).concat(out);
  if(save)persist();
  return {changed,count:out.length};
}

