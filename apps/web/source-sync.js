function remoteCandidateRows(){
  if(!isLive||!inScope(['lab'])||!providerReady('feishu'))return [];
  const {items}=olderSources||pendingSources;
  if(!items.length)return [];
  const active=new Map(),handled=new Set();
  for(const row of local.receipts){
    if(row.provider==='feishu'&&receiptCurrent(row)&&row.journalSeq)active.set(row.journalSeq,row);
  }
  for(const material of local.materials){
    if(!material.published&&!material.rejected)continue;
    for(const key of material.refs||[]){
      const row=receiptByKey(key);
      if(row?.provider==='feishu')handled.add(row.journalSeq);
    }
  }
  return items.filter(item=>{
    const known=active.get(item.seq);
    const candidate=known&&receiptCandidate(known);
    return !candidate||!rawVisible(candidate)||candidate.published||candidate.rejected;
  }).map(item=>({...item,checked:handled.has(item.seq)}));
}
function candidateRow(item){
  const {checked}=item;
  const caption='飞书研究群 · '+stamp(item.at)+(item.meetingSeq?' · 收件时关联到会议纪要':'');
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
const readCandidates=before=>sourceJSON('/api/intake-candidates',{query:{before}});
async function processCandidate(seq,action){
  const request=++sourceRequest;
  const data=await sourceJSON('/api/intake-candidates',{body:{seq,action}});
  olderSources=null;applySourceFeed(data.feed,request);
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
        const results=await readCandidates(cursor);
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
let feedTimer,feedRead;
function pollLive(){
  if(feedRead)return feedRead;
  clearTimeout(feedTimer);
  feedRead=readSourceFeed().finally(()=>{
    feedRead=null;
    feedTimer=setTimeout(pollLive,15000);
  });
  return feedRead;
}
async function readSourceFeed(){
  const request=++sourceRequest;
  try{
    applySourceFeed(await sourceJSON('/api/feed'),request);
    const cursor=olderSources?.before;
    if(cursor&&providerReady('feishu')){
      // A failed history page must not invalidate a successful current feed.
      const results=await readCandidates(cursor).catch(()=>null);
      if(request===latestSourceResponse&&olderSources?.before===cursor){
        olderSources=results?{...results,before:cursor}:null;
      }
    }
  }catch{
    if(request>=latestSourceResponse){
      const status={},coverage={};
      for(const name of Object.keys(sourceNames)){
        status[name]='本机接入服务不可用';
        coverage[name]={state:'unavailable'};
      }
      applySourceFeed({events:[],status,coverage,wecomArchive:{state:'unavailable'}},request);
    }
  }finally{
    refreshIntake();
  }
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
      const data=await sourceJSON('/api/intake-history',{query:{source:provider,kind,before:cursor}});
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
