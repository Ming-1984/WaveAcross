const workflowTopic='research';
const sourceNames={tencent:'腾讯会议',feishu:'飞书研究群'};
local.receipts ||= [];
// A sync replaces the receipt array. Only index the current snapshot.
const receiptIndexes=new WeakMap();
function receiptByKey(key){
  let index=receiptIndexes.get(local.receipts);
  if(!index){
    index=new Map();
    for(const row of local.receipts)if(!index.has(row.key))index.set(row.key,row);
    receiptIndexes.set(local.receipts,index);
  }
  return index.get(key);
}
const receiptCurrent=e=>!!e&&!e.retired&&(!e.availability||e.availability==='available');
const activeReceipts=()=>local.receipts.filter(receiptCurrent);
const providerReady=p=>isLive&&sourceCoverage[p]?.state==='ready';
function lineageAvailable(m){
  if(!isLive)return true;
  for(let v=m;v;v=v.basis?getMaterial(v.basis):null){
    if(v.refs?.some(key=>{const e=receiptByKey(key);return !receiptCurrent(e)||!providerReady(e.provider);}))return false;
  }
  return true;
}
const canReadReceipt=e=>receiptCurrent(e)&&providerReady(e.provider)&&inScope([e.org])&&canTopic(e.topic);
const readableReceipts=()=>activeReceipts().filter(canReadReceipt);
const stamp=at=>new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(new Date(at));
const materialOrigin=m=>m.origin==='live'?'原厂 API 到件':m.origin==='simulation'?'模拟到件':m.origin==='verification'?'成员验证报告':'手工提交';
const receiptOrigin=e=>e.origin==='live'?'原厂 API 到件':'模拟到件';
let sourceStatus={tencent:isLive?'等待连接':'未连接 · 需启动接入服务',feishu:isLive?'等待连接':'未连接 · 需启动接入服务'};
let sourceJournal={};
let sourceCoverage={};
let sourceAdmin={};
let pendingSources={items:[],next:null},olderSources=null,sourceRequest=0,latestSourceResponse=0;
let wecomArchiveStatus=null;

function matchingWords(a,b){
  const keys=liveConfig?.keywords||[];
  return keys.filter(key=>[a,b].every(e=>e.body.toLowerCase().includes(key.toLowerCase())));
}
const sourceSignalRules=/* SOURCE_RULES */null;
const clauseBreaks=new RegExp(sourceSignalRules.split);
const excludedSignals=sourceSignalRules.exclude.map(pattern=>new RegExp(pattern,'g'));
const numericChange=new RegExp(sourceSignalRules.change),hypothetical=new RegExp(sourceSignalRules.hypothesis);
const symptoms=sourceSignalRules.symptoms.map(([pattern,label])=>[new RegExp(pattern),label]);
function exceptionSignal(body){
  for(let clause of body.toLowerCase().split(clauseBreaks)){
    for(const excluded of excludedSignals)clause=clause.replace(excluded,' ');
    const change=clause.match(numericChange);
    if(change&&Number(change[1])>Number(change[2])&&!hypothetical.test(clause))return sourceSignalRules.decline;
    for(const [pattern,label] of symptoms)if(pattern.test(clause))return label;
  }
  return '';
}
const reportsException=body=>Boolean(exceptionSignal(body));
function modelLabels(text){
  const labels=new Set();
  for(const m of text.matchAll(/\b([A-Z][A-Z0-9_-]{0,20})\s*型(?:机|号|设备)?|(?:型号|机型|设备|样机)\s*[:：]?\s*([A-Z][A-Z0-9_-]{0,20})\b|\b([A-Z][A-Z\d-]{0,12})\s+(?=[\u4e00-\u9fff])/g)){
    labels.add((m[1]||m[2]||m[3]).toUpperCase());
  }
  return [...labels];
}
function possibleRecordings(chat,events){
  const labels=modelLabels(chat.body);
  return events.filter(e=>e.provider==='tencent'&&e.org===chat.org&&e.topic===chat.topic).map(e=>{
    const words=matchingWords(e,chat),other=modelLabels(e.name+' '+e.body);
    const same=labels.filter(x=>other.includes(x)),conflict=labels.length&&other.length&&same.length<labels.length;
    const why=conflict?'型号未完全对应：'+other.join('、'):[same.length?'同一型号 '+same.join('、'):'',words.length?'共同关键词 '+words.join('、'):''].filter(Boolean).join(' · ')||'仅同一议题';
    return {event:e,why,score:conflict?-1:same.length?1000+words.length:words.length};
  }).sort((a,b)=>b.score-a.score||String(a.event.name).localeCompare(String(b.event.name)));
}
function receiptCandidate(chat){
  return local.materials.findLast(m=>!m.withdrawn&&m.topic===chat.topic&&m.refs?.includes(chat.key));
}
function nominateReceipt(chat,events,signal){
  const existing=receiptCandidate(chat);
  if(existing&&(existing.author!=='agent'||existing.published||existing.rejected||existing.pairEdited))return existing;
  if(existing?.refs.some(key=>!events.some(e=>e.key===key)))return existing;
  const choices=possibleRecordings(chat,events),best=choices[0];
  const match=best?.score>0&&(!choices[1]||choices[1].score<best.score)?best:null;
  if(existing){
    if(!existing.signal){
      existing.signal=signal;
      if(existing.conditions?.startsWith('共同关键词：'))existing.conditions='';
      if(existing.summary?.startsWith('会议记录与群内报告提及「'))existing.summary='';
      if(existing.proposedChange==='加入群内例外情况，保留两份出处。')existing.proposedChange='补入群内报告的观察。';
    }
    existing.refs=match?[match.event.key,chat.key]:[chat.key];existing.meetingId=match?.event.meetingId||null;
    return existing;
  }
  const draft={id:newId('candidate'),author:'agent',sourceOrg:chat.org,topic:chat.topic,origin:chat.origin,
    refs:match?[match.event.key,chat.key]:[chat.key],meetingId:match?.event.meetingId||null,
    name:'候选反例 · '+chat.name,kind:'跨来源对照',relation:'反例',locator:chat.locator,body:chat.body,
    conditions:'',summary:'',proposedChange:'补入群内报告的观察。',signal,published:false};
  local.materials.push(draft);
  return draft;
}
function matchReceipts(){
  const events=activeReceipts().filter(e=>providerReady(e.provider));
  for(const chat of events.filter(e=>e.provider==='feishu')){
    if(chat.candidateHandled)continue;
    if(local.materials.some(m=>m.withdrawn&&m.manuallyWithdrawn&&m.refs?.includes(chat.key)))continue;
    const signal=exceptionSignal(chat.body);
    if(signal)nominateReceipt(chat,events,signal);
  }
}
function syncRecordingMeetings(metadata){
  const recordings=new Map();
  for(const e of activeReceipts()){
    if(e.provider!=='tencent'||!e.meetingId)continue;
    const at=readInstant(e.at);if(at===null)continue;
    // One meeting can have several recording files. Use the newest surviving receipt.
    const prev=recordings.get(e.meetingId);
    if(!prev||at>=prev.start){
      const venue=readVenue(e.location||venueLine(e.body),e.geo?.longitude,e.geo?.latitude);
      recordings.set(e.meetingId,{id:e.meetingId,title:e.meetingTitle||'授权腾讯会议',platform:'腾讯会议',org:[e.org],topic:e.topic,
        start:at,end:at+1,pub:e.firstSeenAt,...venue,timeSource:e.timeSource||'原厂录制材料时间',pointEvent:true,level:null,importedArtifact:true,
        blurb:'此时间来自录制文件。会议的实际开始和结束时间尚未同步。'});
    }
  }
  const previous=new Map(local.meetings.filter(m=>m.importedArtifact).map(m=>[m.id,m]));
  for(const item of metadata){
    const start=readInstant(item.at);
    if(!item.id||start===null)continue;
    const received=recordings.get(item.id);
    recordings.set(item.id,{...(received||readVenue('')),id:item.id,title:item.title||'腾讯会议',platform:'腾讯会议',
      org:['lab'],topic:received?.topic||null,start,end:start+1,pub:previous.get(item.id)?.pub??received?.pub??NOW,
      timeSource:'云录制开始时间',pointEvent:true,level:null,importedArtifact:true,recordingOnly:!received,
      blurb:received?'时间来自腾讯会议云录制。':'已发现云录制，本次未取得智能纪要。'});
  }
  local.meetings=local.meetings.filter(m=>!m.importedArtifact).concat([...recordings.values()]);
}
function refreshIntake(){
  const current=page();
  if(current?.type==='connectors'||byId('map-connections').open)refreshConnectorStatuses();
  else if(current&&['menu','activity','atlas-list','topic-preview','preview','meeting','meetings','topics','topic','inbox','agents','receipt','material','source','export','personal-agent','personal'].includes(current.type)&&(!panel.querySelector('form[data-dirty],form :focus')||isLive&&current.type==='material'&&!rawVisible(getMaterial(current.id))))renderPanel();
  if(!current||!isDocument(current.type)){update();if(!byId('discovery').hidden)showDiscovery();}
  if(!current&&!byId('conversation-panel').hidden&&recipient.value!=='room')paintChat();
}
let previousReadable=null,previousRecordingMetadata='';
const sourceKey=e=>JSON.stringify([e.provider,e.id]);
const receiptKey=e=>JSON.stringify([e.provider,e.id,e.version]);
function unavailableReason(e,window){
  if(!providerReady(e.provider))return window?.state==='denied'?'denied':'retry';
  if(window?.unavailable&&Object.hasOwn(window.unavailable,e.id))return window.unavailable[e.id];
  if(Date.parse(e.at)<Date.parse(window?.from))return 'expired';
  return 'missing';
}
function receiptMarker(e,availability){
  // A citation can survive a rolling window without keeping a readable original.
  const {provider,id,version,key,sourceRevision,at,topic,org,origin,firstSeenAt}=e;
  const retired=availability==='deleted'||availability==='replaced';
  return {provider,id,version,key,sourceRevision,at,topic,org,origin,firstSeenAt,availability,retired};
}
function reconcileFeed(events,coverage=sourceCoverage){
  if(!isLive)return;
  sourceCoverage=coverage;
  const incoming=new Map(),current=new Set();
  const deletedIds=new Set(),retiredVersions=new Set(),latestRevision=new Map(),staleIds=new Set();
  for(const e of local.receipts){
    if(e.availability==='deleted')deletedIds.add(sourceKey(e));
    if(e.retired){retiredVersions.add(e.key);retiredVersions.add(receiptKey(e));}
    if(e.sourceRevision)latestRevision.set(sourceKey(e),Math.max(latestRevision.get(sourceKey(e))||0,e.sourceRevision));
  }
  for(const e of events){
    if(e.origin!=='live'||!Object.hasOwn(sourceNames,e.provider)||!providerReady(e.provider)||!e.id||!e.version)continue;
    const id=sourceKey(e);
    if(!e.deleted){
      if(deletedIds.has(id)||incoming.get(id)?.deleted||coverage[e.provider]?.unavailable?.[e.id])continue;
      if((e.sourceRevision||0)<(latestRevision.get(id)||0)||retiredVersions.has(receiptKey(e))){
        staleIds.add(id);continue;
      }
    }
    if(e.sourceRevision)latestRevision.set(id,e.sourceRevision);
    incoming.set(id,e);
  }
  let changed=false;
  const observed=minuteOfDate(Date.now());
  const receivedAt=e=>Number.isSafeInteger(e.receivedAt)?Math.min(observed,minuteOfDate(e.receivedAt*1000)):observed;
  const next=local.receipts.map(previous=>{
    if(!Number.isFinite(previous.firstSeenAt)){
      previous={...previous,firstSeenAt:observed};changed=true;
    }
    const id=sourceKey(previous),event=incoming.get(id);
    const legacyMatch=event?.legacyVersion===previous.version&&!previous.sourceRevision;
    if(event&&!event.deleted&&!previous.retired&&(event.version===previous.version||legacyMatch)){
      current.add(receiptKey(event));
      if(receiptCurrent(previous)&&event.version===previous.version&&event.timeSource===previous.timeSource
        &&event.journalSeq===previous.journalSeq&&event.candidateHandled===previous.candidateHandled
        &&JSON.stringify(event.sender)===JSON.stringify(previous.sender)&&JSON.stringify(event.thread)===JSON.stringify(previous.thread)
        &&JSON.stringify(event.omittedTypes)===JSON.stringify(previous.omittedTypes))return previous;
      changed=true;
      return {...event,key:previous.key,firstSeenAt:previous.firstSeenAt,topic:previous.topic,org:previous.org,retired:false};
    }
    let reason;
    if(previous.retired)reason=previous.availability||(previous.deleted?'deleted':'replaced');
    else if(event)reason=event.deleted?'deleted':'replaced';
    else {
      reason=unavailableReason(previous,coverage[previous.provider]);
      // A replay of an older edit confirms neither a change nor restored access.
      if(reason==='missing'&&staleIds.has(id))return previous;
    }
    if(previous.availability===reason && !('body' in previous))return previous;
    const marker=receiptMarker(previous,reason);
    if(reason==='deleted')deletedIds.add(sourceKey(previous));
    if(marker.retired&&!previous.retired){
      for(const m of local.materials.filter(m=>!m.withdrawn&&m.refs?.includes(previous.key)))retireMaterial(m);
    }
    changed=true;
    return marker;
  });
  for(const e of incoming.values()){
    const key=receiptKey(e);
    if(e.deleted){
      if(!deletedIds.has(sourceKey(e))){
        next.push(receiptMarker({...e,key,firstSeenAt:receivedAt(e),topic:workflowTopic,org:'lab'},'deleted'));changed=true;
      }
      continue;
    }
    if(current.has(key))continue;
    ensureIntakeTopic();
    next.push({...e,key,firstSeenAt:receivedAt(e),topic:workflowTopic,org:'lab',retired:false});changed=true;
  }
  const ready=Object.keys(sourceNames).filter(providerReady).join('/');
  const metadata=providerReady('tencent')&&Array.isArray(coverage.tencent?.recordings)?coverage.tencent.recordings:[];
  const metadataKey=JSON.stringify(metadata);
  if(!changed&&previousReadable===ready&&previousRecordingMetadata===metadataKey)return;
  previousReadable=ready;
  previousRecordingMetadata=metadataKey;
  local.receipts=next;
  for(const m of local.materials){
    if(m.author!=='agent'||!m.refs)continue;
    const chat=m.refs.map(receiptByKey).find(e=>e?.provider==='feishu');
    if(chat)m.body=receiptCurrent(chat)?chat.body:'';
  }
  syncRecordingMeetings(metadata);matchReceipts();persist();
}
function appendCoverageNotes(){
  const labels={expired:'过窗待核',missing:'本轮未返回',denied:'权限待核',retry:'等待读取',pending:'等待生成',unsupported:'没有可读取的正文'};
  for(const provider of Object.keys(sourceNames)){
    const counts=new Map();
    for(const e of local.receipts){
      if(e.provider===provider&&Object.hasOwn(labels,e.availability))counts.set(e.availability,(counts.get(e.availability)||0)+1);
    }
    for(const [reason,count] of counts)sourceStatus[provider]+=' · '+count+' 条'+labels[reason];
  }
}
function applySourceFeed(data,request){
  if(request<latestSourceResponse)return;
  latestSourceResponse=request;
  sourceStatus={...data.status};sourceJournal=data.journal||{};
  if(Object.hasOwn(data,'sourceConnections'))sourceAdmin=data.sourceConnections||{};
  if(Object.hasOwn(data,'wecomArchive'))wecomArchiveStatus=data.wecomArchive;
  pendingSources=data.candidateQueue||{items:[],next:null};
  reconcileFeed(data.events,data.coverage||{});
  if(!providerReady('feishu'))olderSources=null;
  appendCoverageNotes();
}
