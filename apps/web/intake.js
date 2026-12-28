const workflowTopic='research';
const sourceNames={tencent:'腾讯会议',feishu:'飞书研究群'};
local.receipts ||= [];
const receiptCurrent=e=>!!e&&!e.retired&&(!e.availability||e.availability==='available');
const activeReceipts=()=>local.receipts.filter(receiptCurrent);
const providerReady=p=>isLive&&sourceStatus[p]?.startsWith('原厂读取成功');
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
function reconcileFeed(events,coverage={}){
  if(!isLive)return;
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
  const byKey=new Map(next.map(e=>[e.key,e]));
  for(const m of local.materials){
    if(m.author!=='agent'||!m.refs)continue;
    const chat=m.refs.map(k=>byKey.get(k)).find(e=>e?.provider==='feishu');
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
  sourceStatus=data.status;sourceJournal=data.journal||{};sourceCoverage=data.coverage||{};
  if(Object.hasOwn(data,'sourceConnections'))sourceAdmin=data.sourceConnections||{};
  if(Object.hasOwn(data,'wecomArchive'))wecomArchiveStatus=data.wecomArchive;
  pendingSources=data.candidateQueue||{items:[],next:null};
  if(!providerReady('feishu'))olderSources=null;
  reconcileFeed(data.events,data.coverage);
}
function remoteCandidateRows(){
  if(!isLive||!inScope(['lab'])||!providerReady('feishu'))return [];
  return (olderSources||pendingSources).items.filter(item=>{
    const known=activeReceipts().find(e=>e.provider==='feishu'&&e.journalSeq===item.seq);
    const candidate=known&&receiptCandidate(known);
    return !candidate||!rawVisible(candidate)||candidate.published||candidate.rejected;
  });
}
function candidateRow(item){
  const caption='飞书研究群 · '+stamp(item.at)+(item.meetingSeq?' · 收件时关联到会议纪要':'');
  const checked=local.materials.some(m=>(m.published||m.rejected)&&m.refs?.some(key=>receiptByKey(key)?.journalSeq===item.seq));
  return '<div class="ledger"><strong>'+ (checked?'已在此工作区处理的线索':'后台发现的待核线索')+'</strong><p>'+esc(caption)+'</p><div class="actions">'+
    '<button type="button" class="secondary" data-source-check="'+item.seq+'">重新核对原消息</button>'+
    '<button type="button" class="secondary" data-source-dismiss="'+item.seq+'">'+(checked?'完成待办':'忽略线索')+'</button></div></div>';
}
function candidatePagination(){
  if(!isLive||!inScope(['lab'])||!providerReady('feishu'))return '';
  const next=(olderSources||pendingSources).next;
  return (olderSources?'<button type="button" class="secondary" data-source-page="0">最近的后台线索</button>':'')+
    (next?'<button type="button" class="secondary" data-source-page="'+next+'">较早的后台线索</button>':'');
}
async function fetchSource(path,options={}){
  const result=await fetch(path,{...options,headers:{...(options.headers||{}),'X-WaveAcross-Source-Scope':liveConfig?.scope||''}});
  if(result.status===409){location.reload();throw Error('来源范围已变更。');}
  return result;
}
async function processCandidate(seq,action){
  const request=++sourceRequest;
  const res=await fetchSource('/api/intake-candidates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({seq,action})});
  if(!res.ok)throw Error();
  const data=await res.json();olderSources=null;applySourceFeed(data.feed,request);
  return data.outcome;
}
document.addEventListener('click',async event=>{
  const target=event.target.closest('[data-source-check],[data-source-dismiss],[data-source-page]');
  if(!target||!isLive||!inScope(['lab']))return;
  target.disabled=true;
  try{
    if(target.hasAttribute('data-source-page')){
      const cursor=target.dataset.sourcePage;
      if(cursor==='0')olderSources=null;
      else{
        const res=await fetchSource('/api/intake-candidates?before='+encodeURIComponent(cursor),{cache:'no-store'});
        if(!res.ok)throw Error();
        const results=await res.json();
        olderSources=providerReady('feishu')?{...results,before:cursor}:null;
      }
    }else{
      const seq=Number(target.dataset.sourceCheck||target.dataset.sourceDismiss);
      const outcome=await processCandidate(seq,target.hasAttribute('data-source-check')?'check':'dismiss');
      if(outcome==='ready'){
        const current=activeReceipts().find(e=>e.provider==='feishu'&&e.journalSeq===seq);
        const material=current&&receiptCandidate(current);
        if(material&&rawVisible(material)){openPanel('material',material.id);return;}
        if(current){openPanel('receipt',current.key);return;}
      }
      const notices={dismissed:'后台待办已处理',deleted:'飞书已撤回这条消息',replaced:'原消息已有新版本，请查看最新线索',
        denied:'当前无权读取原消息',missing:'飞书未返回原消息',retry:'本次未能读取，请稍后重试',unsupported:'当前内容没有可读正文'};
      toast(notices[outcome]||'请重新查看待审核材料');
    }
    refreshIntake();
  }catch{toast('本次未能确认待办状态，请刷新后再试。');}finally{target.disabled=false;}
});
async function finishReviewedCandidate(material){
  if(!isLive)return;
  const source=material?.refs?.map(receiptByKey).find(e=>e?.provider==='feishu'&&e.journalSeq&&e.candidateHandled===false);
  if(!source)return;
  try{await processCandidate(source.journalSeq,'dismiss');refreshIntake();}catch{toast('本地复核已保存，可在待审核列表重试完成后台待办。');}
}
async function pollLive(){
  const request=++sourceRequest;
  try{
    const res=await fetchSource('/api/feed',{cache:'no-store'});
    if(!res.ok)throw Error();
    applySourceFeed(await res.json(),request);
    const cursor=olderSources?.before;
    if(cursor&&providerReady('feishu')){
      const older=await fetchSource('/api/intake-candidates?before='+encodeURIComponent(cursor),{cache:'no-store'});
      if(!older.ok)throw Error();
      const results=await older.json();
      if(request===latestSourceResponse&&olderSources?.before===cursor)olderSources={...results,before:cursor};
    }
  }catch{if(request>=latestSourceResponse){latestSourceResponse=request;sourceStatus={tencent:'本机接入服务不可用',feishu:'本机接入服务不可用'};sourceCoverage={tencent:{state:'unavailable'},feishu:{state:'unavailable'}};pendingSources={items:[],next:null};olderSources=null;wecomArchiveStatus={state:'unavailable'};reconcileFeed([]);}}
  appendCoverageNotes();refreshIntake();setTimeout(pollLive,15000);
}

const journalDate=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function wecomArchiveLabel(){
  const data=wecomArchiveStatus;
  if(!data)return isLive?'等待连接':'未连接';
  let label=({unconfigured:'未配置',disabled:'已停用',awaiting:'等待首次同步',active:'已连接',
    stale:'最近同步未完成',unavailable:'暂时无法读取状态'})[data.state]||'暂时无法读取状态';
  if(data.active)label+=' · 可用文本 '+data.received+' 条，已撤回 '+data.withdrawn+' 条';
  if(data.lastSyncAt)label+=' · 上次同步 '+journalDate.format(data.lastSyncAt*1000)+' UTC+8';
  if(data.historyGap)label+=' · 历史覆盖有缺口';
  return label;
}
function journalLinks(provider){
  const run=sourceJournal[provider];if(!run)return '';
  return '<p class="hint">上次完成窗口扫描：'+esc(journalDate.format(run.through*1000))+' UTC+8</p>'+
    '<div class="actions">'+linkTo('intake-history',provider+'/receipts/0','收件记录 · '+run.versions+' 个版本','secondary')+
    (run.gaps?linkTo('intake-history',provider+'/gaps/0','查看 '+run.gaps+' 段缺口','secondary'):'')+'</div>';
}
function intakeHistoryView(id){
  const [provider,kind,cursor]=id.split('/');
  if(!isLive||!inScope(['lab'])||!Object.hasOwn(sourceNames,provider)||
      !['receipts','gaps'].includes(kind)||!/^\d{1,16}$/.test(cursor||''))return panelFrame('来源连接',title('此收件记录不可见'));
  const gaps=kind==='gaps',heading=sourceNames[provider]+(gaps?' · 收件缺口':' · 服务端收件记录');
  const scan=sourceJournal[provider];
  queueMicrotask(async()=>{
    const box=byId('source-journal-rows');
    if(!box||box.dataset.id!==id)return;
    try{
      const res=await fetchSource('/api/intake-history?'+new URLSearchParams({source:provider,kind,before:cursor}),{cache:'no-store'});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(!box.isConnected)return;
      const stateLabels={observed:'已收到',superseded:'已有新版本',withdrawn:'原厂撤回'};
      box.innerHTML=data.items.map(r=>gaps?
        '<p>'+esc(journalDate.format(r.after*1000)+' — '+journalDate.format(r.until*1000))+'</p>':
        '<section><b>'+esc(r.id)+'</b><small class="meta">'+esc(stateLabels[r.state]||r.state)+
          ' · 来源时间 '+esc(journalDate.format(new Date(r.at)))+' · 首次收到 '+esc(journalDate.format(r.seen*1000))+
          '</small><p class="hint">版本 '+esc(r.version)+'</p></section>'
      ).join('')||'<p class="hint">尚无记录。</p>';
      if(data.next)box.innerHTML+=linkTo('intake-history',provider+'/'+kind+'/'+data.next,'更早记录','secondary');
    }catch{
      if(box.isConnected)box.innerHTML='<p role="status">暂时无法读取服务端收件记录。请刷新重试。</p>';
    }
  });
  return panelFrame('来源连接',title(heading)+'<p class="hint">'+(gaps?
    '下列时间段位于两次成功扫描之间，已超出来源的回看窗口。时间按 UTC+8 显示。':
    '每个原厂版本记录一次首次收件时间（UTC+8）。正文需要当前来源授权核验。')+'</p>'+
    (scan?'<p class="meta">首次扫描起点 '+esc(journalDate.format(scan.since*1000))+' · 最近扫至 '+esc(journalDate.format(scan.through*1000))+' UTC+8</p>':'')+
    '<div class="reader-section" id="source-journal-rows" data-id="'+esc(id)+'"><p role="status">正在读取…</p></div>'+
    linkTo('connectors',provider,'返回来源连接','section-link'));
}

