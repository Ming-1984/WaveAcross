function sourceRow(s){
  if(s.receipt)return receiptRow(receiptByKey(s.receipt));
  return row(s.id.includes('|')?'source':'material',s.id,s.name,s.relation+' · '+s.locator,'source');
}
const topicReading = {key:'', tab:'overview', tools:false, personal:false,noteDraft:null};
const readingTabs = [['overview','概览'], ['evidence','证据'], ['history','版本']];

function topicFollowup(k){
  const task=taskFor(k),owned=task.owner===state.member;
  let next='';
  if(!task.owner)next=button('claim',k,'认领验证',true);
  if(owned&&['已认领','待补充'].includes(task.stage)){
    next=button('result',k,'交回验证报告',true)+button('claim',k,'取消认领');
  }
  if(task.submission&&rawVisible(getMaterial(task.submission))){
    next+=button('material',task.submission,task.stage==='待复核'&&canReview(k)?'复核报告':'查看报告');
  }
  const assignee=task.owner?members[task.owner]?.name:'';
  return '<section class="followup-block"><div><h2>下一次验证</h2><span class="task-stage">'+esc([task.stage,assignee].filter(Boolean).join(' · '))+'</span></div>'+
    '<p>'+esc(datasets[k].task)+'</p>'+(next?actions(next):'')+'</section>';
}
function topicPersonal(k){
  return '<details class="reader-fold" data-reader-fold="personal"'+(topicReading.personal?' open':'')+'><summary>我的收藏、订阅与笔记</summary><div class="fold-contents">'+
    actions(button('save',k,mine().saved.includes(k)?'取消收藏':'收藏议题'),button('subscribe',k,mine().subscribed.includes(k)?'取消订阅':'订阅更新'))+
    '<form id="note-form"><label class="field">私人笔记<textarea name="body" maxlength="1500" rows="3" placeholder="只保存在你的个人空间">'+esc(topicReading.noteDraft??mine().notes[k]??'')+'</textarea></label><button class="secondary">保存笔记</button></form></div></details>';
}
function topicTools(k,active){
  return '<details class="reader-fold" data-reader-fold="tools"'+(topicReading.tools?' open':'')+'><summary>讨论与分享</summary><div class="fold-contents">'+
    row('discuss',k,'询问这个议题','让个人 Agent 带着当前议题回答','agent')+
    row('create',k,'围绕议题发起讨论','','cal')+
    button('copy-url','','复制本工作区位置')+
    (isLive&&active.number>0?row('publish-summary',k,'共享到组织议题库','核对摘要与可见范围后发布','source')+row('share-finding',k,'分享本版摘要到讨论室','发送前可编辑内容','person'):'')+
    '</div></details>';
}
function versionEntry(version,previous){
  const ref=version.materialId?linkTo('material',version.materialId,'查看本版来源','textlink'):'';
  const compare=version.finding?'<details class="reader-fold version-compare"><summary>查看本版判断</summary><div class="fold-contents"><p>'+esc(version.finding)+'</p>'+
    (previous?.number?'<strong>上一有效版本 v'+previous.number+'</strong><p>'+esc(previous.finding)+'</p>':'')+'</div></details>':'';
  return '<div class="revision"><b>v'+version.number+'</b><span>'+esc(version.change)+
    '<small>'+esc([version.date,version.reviewer].filter(Boolean).join(' · '))+'</small>'+compare+ref+'</span></div>';
}
function topicView(k){
  if(!canTopic(k))return panelFrame('研究议题',title('此议题不可见'));
  const scope=JSON.stringify([state.member,state.org,k]);
  if(topicReading.key!==scope)Object.assign(topicReading,{key:scope,tab:'overview',tools:false,personal:false,noteDraft:null});
  const versions=topicVersions(k), active=versions.filter(v=>!v.withdrawn).at(-1);
  const publication=publicationState(k,versions,active);
  const history=versions.filter(v=>v.number>0).reverse(), sources=evidenceFor(k);
  const tab=topicReading.tab, counts={evidence:sources.length,history:history.length};
  const tabs=readingTabs.map(([id,name])=>'<button type="button" id="reader-tab-'+id+'" role="tab" aria-selected="'+(id===tab)+'" tabindex="'+(id===tab?0:-1)+'" aria-controls="reader-pane-'+id+'" data-reader-tab="'+id+'">'+name+
    (id==='overview'?'':' <span>'+counts[id]+'</span>')+'</button>').join('');
  let content='';
  if(tab==='overview'){
    const condition=active.number?approved(k).find(m=>m.revision===active.number)?.conditions||'':'';
    const ref=active.materialId?linkTo('material',active.materialId,'核对本版出处','textlink'):'';
    content='<section class="judgment">'+(active.number?'<h2>当前判断</h2><p>'+esc(active.finding)+'</p>':'')+
      (condition||active.number?'<dl>'+(condition?'<dt>适用条件</dt><dd>'+esc(condition)+'</dd>':'')+(active.number&&active.change?'<dt>本次变化</dt><dd>'+esc(active.change)+'</dd>':'')+'</dl>':'')+
      (ref||!active.number?'<div class="judgment-ref">'+(ref||button('import',k,publication==='pending'?'补充第一份证据':'补充可核对的证据'))+'</div>':'')+'</section>'+
      topicFollowup(k)+candidateStrip(k);
  }else if(tab==='evidence'){
    content='<div class="reader-section-head"><h2>支撑判断的材料</h2>'+button('import',k,'补充证据')+'</div>'+
      (sources.length?directorySlice(sources,sourceRow):empty('暂无已发布的证据。'));
  }else{
    const previousByVersion=new Map();let previous;
    for(const version of versions){previousByVersion.set(version.number,previous);if(!version.withdrawn)previous=version;}
    content=history.length?directorySlice(history,version=>versionEntry(version,previousByVersion.get(version.number))):empty('暂无已发布版本。');
  }
  return panelFrame('议题详情','<div class="reader-page">'+title(datasets[k].title)+
    '<div class="reader-byline">'+esc(audience(k).filter(inOrg).map(n=>orgs[n]).join(' · '))+'<span>'+esc(active.number?'已发布 v'+active.number:({pending:'待首次发布',withdrawn:'判断已撤回',unknown:'原依据暂不可核对'})[publication])+'</span></div>'+
    '<div class="reader-tabs" role="tablist" aria-label="议题内容">'+tabs+'</div>'+
    readingTabs.map(([id])=>'<div id="reader-pane-'+id+'" role="tabpanel" aria-labelledby="reader-tab-'+id+'" '+(id===tab?'tabindex="0"':'hidden')+'>'+(id===tab?'<div id="topic-tab-content">'+content+'</div>':'')+'</div>').join('')+
    '<div class="reader-secondary">'+topicTools(k,active)+topicPersonal(k)+'</div></div>');
}
function switchReaderTab(id){
  if(page()?.type!=='topic'||!readingTabs.some(([key])=>key===id))return;
  topicReading.tab=id;directoryOffset=0;
  renderPanel();
  document.getElementById('reader-tab-'+id)?.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-reader-review]'))document.querySelector('#publish-form [name=summary]')?.focus();
  const tab=e.target.closest('[data-reader-tab]');
  if(tab&&tab.dataset.readerTab!==topicReading.tab)switchReaderTab(tab.dataset.readerTab);
});
document.addEventListener('keydown',e=>{
  const tab=e.target.closest('[data-reader-tab]');
  if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const i=readingTabs.findIndex(([key])=>key===tab.dataset.readerTab),n=readingTabs.length;
  const next=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowRight'?1:-1)+n)%n;
  switchReaderTab(readingTabs[next][0]);
});
document.addEventListener('input',e=>{if(e.target.matches('#note-form [name=body]'))topicReading.noteDraft=e.target.value;});
document.addEventListener('toggle',e=>{
  const field=e.target.dataset?.readerFold;
  if(e.target.isConnected&&(field==='personal'||field==='tools'))topicReading[field]=e.target.open;
},true);
function agentsView(){
  const scope=deliveryScope();
  const current=scope?(WaveAgentConnection.label(scope)||'组织默认回答方式'):(isLive?'请先选择已接入的组织。':'离线地图 · 本机检索');
  const configure=scope?'<button type="button" class="secondary" data-agent-settings="current">配置回答方式</button>':'';
  const portal=scope&&liveConfig.governancePortal?'<a class="section-link" href="'+esc(liveConfig.governanceAgentPortal||liveConfig.governancePortal)+'">管理组织 Agent 授权</a>':
    scope?'<p>由管理员签发组织 Agent 授权，可查询已共享判断、会议及署名参与讨论。</p>':'';
  return panelFrame('我的 Agent','<div class="reader-page agent-settings">'+title('我的 Agent')+
    '<section class="agent-method"><div><h2>个人回答方式</h2><p data-personal-current>'+esc(current)+'</p></div>'+configure+'</section>'+
    '<section class="agent-method"><div><h2>自动整理新资料</h2><p>腾讯会议与飞书研究群</p></div>'+linkTo('receipt-agent','','查看整理草稿','section-link')+'</section>'+
    '<section><h2>外部 Agent 读取资料</h2>'+row('export','','导出可见资料','JSON、Markdown 或只读 MCP 快照','source')+
    (scope?'<details class="reader-fold"><summary>连接实时组织 MCP</summary><div class="fold-contents">'+portal+'</div></details>':'')+'</section></div>');
}
const connectorSetup={
  tencent:{name:'腾讯会议',scope:'读取授权创建者近七天的云录制与已生成纪要，或部署指定的一场会议。'},
  feishu:{name:'飞书研究群',scope:'仅读取所选群近 24 小时的文本和富文本消息。'},
  wecom:{name:'企业微信 · 内部群存档',scope:'存档由企业管理员启用，这里显示同步状态，原文保存在企业内。'}
};
function connectorHealth(key){
  const archive=key==='wecom',data=archive?wecomArchiveStatus:sourceCoverage[key];
  const state=!isLive?'offline':data?.state||'waiting';
  if(!archive&&state==='ready'&&Object.keys(data.unavailable||{}).length)return ['attention','部分材料待核'];
  if(key==='tencent'&&sourceAdmin.tencent?.confirm)return ['attention','待确认账号'];
  if(key==='tencent'&&sourceAdmin.tencent?.waiting)return ['neutral','等待腾讯授权'];
  if(!archive&&sourceAdmin[key]?.enabled&&!sourceAdmin[key]?.connected)return ['neutral','可连接'];
  return ({
    offline:['neutral','本机服务未连接'],unconfigured:['neutral','未配置'],waiting:['neutral','等待读取'],
    awaiting:['neutral','等待首次同步'],disabled:['neutral','已停用'],ready:['good','已连接'],active:['good','已连接'],
    denied:['attention','授权受限'],retry:['attention','读取失败'],unavailable:['attention','状态不可用'],stale:['attention','同步延迟']
  })[state]||['neutral','等待确认'];
}
function sourceSyncText(key){
  const info=key==='wecom'?wecomArchiveLabel():sourceStatus[key];
  return info==='未配置 · 未连接'?'':info;
}
function connectorDetail(key,expanded){
  const setup=connectorSetup[key],[tone,label]=connectorHealth(key);
  const info=sourceSyncText(key);
  return '<section class="source-service" data-source-service="'+key+'">'+(key==='tencent'?'<div data-start-source>'+quickTencentAction()+'</div>':'')+'<details'+(expanded?' open':'')+'><summary>'+
    '<span class="source-service-heading"><strong>'+esc(setup.name)+'</strong>'+(isLive?'<span class="source-state" data-tone="'+tone+'" data-source-status role="status">'+esc(label)+'</span>':'')+'</span></summary>'+
    '<p class="source-scope">'+esc(setup.scope)+'</p>'+
    (key==='wecom'?'<div data-archive-setup>'+archiveSetup()+'</div>':'<div data-source-admin data-state="'+esc(sourceAdminState(key))+'">'+sourceAdminPanel(key)+'</div>')+
    '<p class="source-sync" data-source-info>'+esc(info)+'</p>'+
    (key==='wecom'?'':'<div data-source-recent>'+sourceRecent(key)+'</div><div data-source-next>'+sourceAgentLink(key)+'</div><div data-source-history>'+journalLinks(key)+'</div>')+
    '</details></section>';
}
function quickTencentAction(){
  const s=sourceAdmin.tencent;
  return isLive&&deliveryScope()==='lab'&&s?.enabled&&!s.connected&&!s.waiting&&!s.confirm?sourceControl('start','连接腾讯会议'):'';
}
function setupInstructions(key,missing){
  if(!missing?.length)return '';
  return '<details class="setup-gaps"><summary>管理员配置状态</summary><ul>'+missing.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul></details>';
}
function applicationForm(key,replace=false){
  const feishu=key==='feishu';
  const input=(label,name,type='text')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" required maxlength="2048" autocomplete="off" spellcheck="false"></label>';
  const form='<form data-register-application="'+key+'" autocomplete="off"><p>使用组织已有的'+(feishu?'飞书自建应用。':'腾讯会议应用。回调路径为 /oauth/tencent/callback。')+'</p>'+
    input(feishu?'App ID':'SDK ID','id')+input(feishu?'App Secret':'SDK Secret','secret','password')+
    (feishu?'':input('企业 ID','corp')+input('已登记的 HTTPS 回调地址','redirect','url'))+
    '<button type="submit" class="primary">'+(feishu?'验证应用并列出群聊':'保存应用，继续账号授权')+'</button><p role="status"></p></form>';
  return replace?'<details><summary>更新应用凭据</summary>'+form+'</details>':form;
}
function archiveSetup(){
  if(!isLive||!wecomArchiveStatus)return '';
  const missing={
    'missing-path':'将企业读取器的存档台账关联到工作台（OM_WECOM_ARCHIVE_DB）。',
    'missing-ledger':'当前台账文件不存在。请启动企业读取器，并核对服务端的台账位置。',
    unbound:'台账尚未绑定此组织。请由企业管理员核验内部群并启用读取器。'
  }[wecomArchiveStatus.setup];
  if(missing)return setupInstructions('wecom',[missing]);
  if(wecomArchiveStatus.state==='awaiting')return '<p>读取器已绑定，等待首次成功同步。</p>';
  return '';
}
function sourceAgentLink(key){
  return isLive&&(sourceAdmin[key]?.connected||sourceCoverage[key]?.state==='ready')?
    '<details data-source-automation="'+key+'"><summary>自动整理新到资料</summary><div data-automation-slot></div></details>':'';
}
function sourceRecent(key){
  if(!isLive||deliveryScope()!=='lab')return '';
  const latest=readableReceipts().filter(item=>item.provider===key).sort((a,b)=>
    (b.receivedAt||0)-(a.receivedAt||0)||Date.parse(b.at)-Date.parse(a.at))[0];
  return latest?'<details data-latest-receipt><summary>最新到件 · '+esc(latest.name)+'</summary><blockquote>'+esc((latest.body||'').slice(0,240))+'</blockquote>'+
    linkTo('receipt',latest.key,'最新可读到件 · '+latest.name,'textlink')+'</details>':'';
}
let feishuDirectory=null,feishuLoading=false,feishuError='';
let tencentConsentLink='',tencentAttempt=0;
function sourceAdminState(key){
  return JSON.stringify([sourceAdmin[key]||{},key==='feishu'?[feishuDirectory,feishuLoading,feishuError]:tencentConsentLink]);
}
const sourceControl=(action,label)=>'<button type="button" class="secondary outline" data-connect-action="'+action+'">'+esc(label)+'</button>';
function groupPicker(){
  let body='';
  if(feishuLoading)body+='<p role="status">正在读取可选群…</p>';
  if(feishuError)body+='<p role="status">'+esc(feishuError)+'</p>'+sourceControl('groups','重新读取群列表');
  if(feishuDirectory){
    const {groups,next,history}=feishuDirectory,single=groups.length===1&&!next&&history.length===1;
    if(groups.length)body+='<label>研究群<select data-source-group>'+(single?'':'<option value="">选择研究群</option>')+
      groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select></label>'+sourceControl('choose','连接所选群');
    else body+='<p>此页没有可选群。请先将机器人添加到研究群。</p>'+sourceControl('groups','重新读取群列表');
    if(history.length>1)body+=sourceControl('prev','上一页群组');
    if(next)body+=sourceControl('next','下一页群组');
  }
  if(feishuError||feishuDirectory&&!feishuDirectory.groups.length)body+='<details><summary>输入群 ID</summary><label>群 ID<input type="text" data-source-chat maxlength="131" placeholder="oc_…" autocomplete="off"></label>'+sourceControl('verify','核验并连接此群')+'</details>';
  return body;
}
function sourceAdminPanel(key){
  if(!isLive||deliveryScope()!=='lab'||!sourceAdmin[key])return '';
  const state=sourceAdmin[key],control=sourceControl;
  if(!state.enabled&&state.registerable)return applicationForm(key);
  if(!state.enabled&&state.notice)return '<p role="status">'+esc(state.notice)+'</p>';
  if(key==='feishu'&&state.canVerify)return '<p>研究群由服务端指定。</p>'+control('verify','核验指定群权限');
  if(!state.enabled)return state.missing?.length?setupInstructions(key,state.missing):
    (sourceCoverage[key]?.state==='ready'?'<p>此来源已由服务端配置。</p>':'');
  const lines=[];
  if(state.connected&&state.target)lines.push('<p>'+esc((key==='feishu'?'已连接研究群 · ':'已连接腾讯账号 · ')+state.target)+'</p>');
  if(key==='tencent'){
    if(state.confirm)lines.push(control('confirm','确认绑定腾讯账号 '+state.confirm),control('cancel','取消'));
    else if(state.waiting)lines.push('<p>等待腾讯授权，完成后此处会更新。</p>',tencentConsentLink?
      '<a href="'+esc(tencentConsentLink)+'" target="_blank" rel="noopener noreferrer">打开腾讯授权</a>':control('start','重新打开腾讯授权'),control('cancel','取消本次授权'));
    else lines.push(control('start',state.connected?'重新授权腾讯会议':'连接腾讯会议'));
  }else if(!state.connected)lines.push(groupPicker());
  if(state.notice)lines.push('<p role="status">'+esc(state.notice)+'</p>');
  if(state.connected)lines.push(control('disconnect','断开本组织接入'));
  if(state.registerable&&!state.waiting&&!state.confirm)lines.push(applicationForm(key,true));
  return lines.join(' ');
}
async function loadFeishuDirectory(action='groups'){
  if(feishuLoading||!isLive||deliveryScope()!=='lab'||!sourceAdmin.feishu?.enabled||sourceAdmin.feishu.connected)return;
  const history=action==='groups'?[null]:action==='prev'?feishuDirectory.history.slice(0,-1):[...feishuDirectory.history,feishuDirectory.next];
  const payload={provider:'feishu',action:'groups'};
  if(history.at(-1))payload.cursor=history.at(-1);
  feishuLoading=true;feishuError='';refreshConnectorStatuses();
  try{
    const res=await fetchSource('/api/source-connections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await res.json();
    if(!res.ok)throw Error(data.error||'暂时无法读取群列表。');
    if(data.next&&history.includes(data.next))throw Error('群列表分页重复，请重新读取。');
    feishuDirectory={groups:data.groups,next:data.next,history};
  }catch(error){feishuError=error.message||'读取群列表失败。';}
  finally{feishuLoading=false;refreshConnectorStatuses();}
}
document.addEventListener('toggle',event=>{
  const details=event.target;
  if(details.matches?.('[data-source-service="feishu"] > details[open]')&&!feishuDirectory&&!feishuError)loadFeishuDirectory();
  if(details.matches?.('[data-source-automation]')){
    const slot=details.querySelector('[data-automation-slot]');
    if(!details.open){slot.replaceChildren();return;}
    if(!slot.childElementCount){
      slot.innerHTML=receiptAgentControls();
      mountReceiptAgent(slot.firstElementChild,details.dataset.sourceAutomation);
    }
  }
},true);
function openTencentConsent(){
  const popup=window.open('about:blank','_blank','popup,width=600,height=740');
  if(popup){
    popup.opener=null;
    try{popup.sessionStorage.setItem('wa.tencent.consent','popup');}catch{}
    popup.document.title='腾讯会议授权';
    popup.document.body.textContent='正在打开腾讯会议授权…';
  }
  return popup;
}
document.addEventListener('submit',async event=>{
  const form=event.target.closest('[data-register-application]');
  if(!form||!isLive||deliveryScope()!=='lab')return;
  event.preventDefault();
  const provider=form.dataset.registerApplication,button=form.querySelector('button'),status=form.querySelector('[role=status]');
  if(button.disabled)return;
  const application=Object.fromEntries(new FormData(form));form.elements.secret.value='';
  const section=form.closest('[data-source-service]');
  const popup=provider==='tencent'?openTencentConsent():null;
  button.disabled=true;status.textContent='正在保存应用…';
  try{
    const response=await fetchSource('/api/source-connections',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({provider,action:'register',application})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'保存失败，请重试。');
    if(!section.isConnected||deliveryScope()!=='lab'){popup?.close();return;}
    status.textContent='应用凭据已保存。';
    sourceAdmin=result.connections;
    if(provider==='feishu'){feishuDirectory=null;feishuError='';}
    refreshConnectorStatuses();
    if(provider==='tencent'){
      const start=section.querySelector('[data-connect-action=start]');
      if(start)await updateSource(start,popup);else popup?.close();
    }
  }catch(e){popup?.close();status.textContent=e.message||'保存失败，请重试。';}
  finally{button.disabled=false;}
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-connect-action]');
  if(!button||!isLive||deliveryScope()!=='lab')return;
  updateSource(button,button.dataset.connectAction==='start'?openTencentConsent():null);
});
async function updateSource(button,consentWindow){
  const section=button.closest('[data-source-service]'),provider=section.dataset.sourceService,action=button.dataset.connectAction;
  if(['groups','prev','next'].includes(action)){loadFeishuDirectory(action);return;}
  if(action==='disconnect'&&!window.confirm('断开后，本组织将停止同步这个来源。是否继续？'))return;
  const payload={provider,action:action==='choose'?'verify':action},input=section.querySelector(action==='choose'?'[data-source-group]':'[data-source-chat]');
  if(payload.action==='verify'&&input){
    payload.chat=input.value.trim();
    if(!/^oc_[A-Za-z0-9_-]{1,128}$/.test(payload.chat)){toast(action==='choose'?'请先选一个研究群。':'请输入有效的群 ID。');input.focus();return;}
  }
  button.disabled=true;
  try{
    const res=await fetchSource('/api/source-connections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),data=await res.json();
    if(!section.isConnected||deliveryScope()!=='lab'){consentWindow?.close();return;}
    if(!res.ok)throw Error(data.error||'无法更新当前组织的来源。');
    if(action==='start'){
      const url=new URL(data.authorizeUrl);
      if(url.origin!=='https://meeting.tencent.com'||url.pathname!=='/marketplace/authorize.html')throw Error('授权地址无效。');
      sourceAdmin.tencent={...sourceAdmin.tencent,waiting:true,confirm:null,notice:''};
      const attempt=++tencentAttempt;
      tencentConsentLink=consentWindow&&!consentWindow.closed?'':url.href;
      section.querySelector('details').open=true;
      refreshConnectorStatuses();
      if(!tencentConsentLink)consentWindow.location.replace(url.href);
      const poll=async()=>{
        if(attempt!==tencentAttempt||!section.isConnected||deliveryScope()!=='lab')return;
        try{
          const r=await fetchSource('/api/source-connections',{cache:'no-store'});
          if(r.ok&&section.isConnected&&deliveryScope()==='lab'){
            sourceAdmin=(await r.json()).connections;
            if(!sourceAdmin.tencent?.waiting)tencentConsentLink='';
            refreshConnectorStatuses();
            if(!sourceAdmin.tencent?.waiting){consentWindow?.close();return;}
          }
        }catch{}
        if(!consentWindow?.closed)setTimeout(poll,1500);
      };
      setTimeout(poll,1000);return;
    }
    if(data.connections)sourceAdmin=data.connections;
    if(provider==='feishu'&&['verify','disconnect'].includes(payload.action)){feishuDirectory=null;feishuError='';}
    refreshConnectorStatuses();
    if(['verify','confirm','disconnect'].includes(payload.action)){
      toast(action==='disconnect'?'已断开。':payload.action==='verify'?'已核验研究群读取权限。':'已绑定腾讯会议账号。');
      const request=++sourceRequest;
      const latest=await fetchSource('/api/feed',{cache:'no-store'});
      if(latest.ok){applySourceFeed(await latest.json(),request);refreshIntake();}
    }
  }catch(error){consentWindow?.close();toast(error.message||'暂时无法更新来源。');}
  finally{button.disabled=false;}
}
function refreshConnectorStatuses(){
  for(const service of document.querySelectorAll('[data-source-service]')){
    const key=service.dataset.sourceService,[tone,label]=connectorHealth(key);
    const status=service.querySelector('[data-source-status]'),info=service.querySelector('[data-source-info]');
    const quick=service.querySelector('[data-start-source]');
    if(quick&&Boolean(quick.firstElementChild)!==Boolean(quickTencentAction()))quick.innerHTML=quickTencentAction();
    if(status){
      if(status.textContent!==label)status.textContent=label;
      status.dataset.tone=tone;
    }
    const detail=sourceSyncText(key);
    if(info.textContent!==detail)info.textContent=detail;
    const archive=service.querySelector('[data-archive-setup]');
    if(archive){const setup=archiveSetup();if(archive.dataset.view!==setup){archive.innerHTML=setup;archive.dataset.view=setup;}}
    const history=service.querySelector('[data-source-history]');
    const controls=service.querySelector('[data-source-admin]');
    if(controls){
      const state=sourceAdminState(key);
      if(controls.dataset.state!==state){controls.innerHTML=sourceAdminPanel(key);controls.dataset.state=state;}
      const next=service.querySelector('[data-source-next]'),target=sourceAgentLink(key);
      if(Boolean(next.firstElementChild)!==Boolean(target))next.innerHTML=target;
      if(key==='feishu'&&service.querySelector('details').open&&!feishuDirectory&&!feishuError&&!feishuLoading)loadFeishuDirectory();
      const recent=service.querySelector('[data-source-recent]'),link=sourceRecent(key);
      if(recent.dataset.link!==link){const expanded=recent.querySelector('details')?.open;recent.innerHTML=link;recent.dataset.link=link;if(expanded&&recent.firstElementChild)recent.firstElementChild.open=true;}
    }
    if(history){
      const run=sourceJournal[key],revision=run?[run.through,run.versions,run.gaps].join('/'):'';
      if(history.dataset.revision!==revision){
        const focused=history.contains(document.activeElement)?document.activeElement.getAttribute('href'):null;
        history.innerHTML=journalLinks(key);history.dataset.revision=revision;
        if(focused)[...history.querySelectorAll('a')].find(a=>a.getAttribute('href')===focused)?.focus({preventScroll:true});
      }
    }
  }
}
const manualSources={
  wechat:{name:'普通微信群',kind:'微信群选摘'},
  zoom:{name:'Zoom',kind:'Zoom 会议记录'},
  teams:{name:'Microsoft Teams',kind:'Microsoft Teams 会议记录'},
  meet:{name:'Google Meet',kind:'Google Meet 会议记录'},
  slack:{name:'Slack',kind:'Slack 消息'},
  telegram:{name:'Telegram',kind:'Telegram 消息'}
};
function importLinks(keys){
  return keys.map(key=>linkTo('import-channel',key,manualSources[key].name,'section-link')).join('');
}
function connectorsView(){
  return panelFrame('资料来源',connectorContent(false));
}
function openSourceDialog(){
  const dialog=byId('map-connections');
  if(dialog.open)return;
  dialog.querySelector('[data-connect-content]').innerHTML=connectorContent(true);
  dialog.showModal();
  dialog.querySelector('button').focus({preventScroll:true});
}
{
  const dialog=byId('map-connections');
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.querySelector('[data-connect-content]').replaceChildren());
  dialog.addEventListener('click',e=>{
    if(e.target.closest('a[href^="#"]'))dialog.close();
  });
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();});
}
function connectorContent(inMap){
  const scoped=isLive?deliveryScope()==='lab':inScope(['lab']),selected=page()?.id;
  const personal=inMap&&isLive&&deliveryScope()?'<button type="button" class="textlink" data-agent-settings="current">设置回答模型</button>':'';
  return '<div class="reader-page source-page">'+(inMap?'':title('来源与接入'))+
    (isLive&&scoped?(liveConfig?.personalSources?'<button type="button" data-official-personal>连接我的会议与群聊</button>':!liveConfig?.governancePortal&&liveConfig?.memberships?'<p>重启本机工作台后可使用个人官方连接。</p>':''):'')+
    '<section aria-labelledby="source-auto"><div class="source-section-heading"><h2 id="source-auto">组织自动接入'+(!isLive&&scoped?' <small class="source-state">本机服务未连接</small>':'')+'</h2>'+
    (scoped?linkTo('inbox','review','待审核材料','textlink'):'')+'</div>'+
    (scoped?'<div class="pico source-services" data-theme="light">'+Object.keys(connectorSetup).map(key=>connectorDetail(key,key===selected)).join('')+'</div>':
      quietEmpty(isLive&&state.org==='all'?'选择一个组织后查看来源连接。':'当前组织没有配置自动接入。'))+
    '</section>'+
    (personal?'<div class="source-personal"><div><strong>个人 Agent</strong><small data-personal-current>'+esc(WaveAgentConnection.label(deliveryScope())||'组织默认回答方式')+'</small></div>'+personal+'</div>':'')+
    (inMap?'<details class="source-manual"><summary>一次性导入</summary>':'')+'<section aria-labelledby="source-import"><div class="source-section-heading"><h2 id="source-import">手动导入</h2>'+
    linkTo('inbox','records','查看已收资料','textlink')+'</div>'+
    '<div class="manual-sources"><div><h3>获准分享的群聊摘录</h3>'+importLinks(['wechat','slack','telegram'])+'</div>'+
    '<div><h3>会议纪要与字幕</h3>'+importLinks(['zoom','teams','meet'])+'</div></div>'+
    row('ics','','导入日历','ICS 日程、改期和取消','cal')+
    row('import','','其他研究材料','实验报告、文献与代码摘录','source')+
    (!isLive?row('bulk-import','','批量导入活动','JSON Lines 格式的会议、消息与资料','layers'):'')+
    '</section>'+(inMap?'</details>':'')+'</div>';
}
function importView(k,meetingId='',channel=''){
  const ts=allTopics();
  const preset=Object.hasOwn(manualSources,channel)?manualSources[channel]:null;
  const heading=preset?'导入'+preset.name+(preset.kind.includes('会议')?'会议记录':'摘录'):'补充来源证据';
  const groups=owner().orgs.filter(id=>inScope([id]));
  const meeting=linkedMeeting(meetingId);
  const hintedOrg=canTopic(k)?datasets[k].org:meeting?.org?.length===1?meeting.org[0]:'';
  const selected=groups.length===1?groups[0]:groups.includes(hintedOrg)?hintedOrg:'';
  const choices=meetingOptions('',meetingId,selected);
  const scopeOptions=(selected?'':'<option value="">选择原文可见组织</option>')+groups.map(id=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(orgs[id])+'</option>').join('');
  const topicOptions=ts.map(([id,t])=>'<option data-org="'+esc(t.org)+'" value="'+esc(id)+'"'+
    (t.org!==selected?' disabled hidden':k===id?' selected':'')+'>'+esc(t.title)+'</option>').join('');
  const sourceGroups={'会议':['会议纪要','腾讯会议逐字稿','Zoom 会议记录','Microsoft Teams 会议记录','Google Meet 会议记录'],'讨论':['微信群选摘','飞书群消息','Slack 消息','Telegram 消息'],'研究':['实验报告','文献或代码引用']};
  const kinds='<option>研究材料</option>'+Object.entries(sourceGroups).map(([group,items])=>
    '<optgroup label="'+group+'">'+items.map(label=>'<option'+(preset?.kind===label?' selected':'')+'>'+label+'</option>').join('')+'</optgroup>').join('');
  return panelFrame('添加材料','<div class="reader-page reader-form-page">'+title(heading)+
    '<form id="import-form"><fieldset class="reader-fields" aria-label="来源材料">'+
    '<label class="field">获准分享的原文<textarea name="body" rows="4" required maxlength="6000" placeholder="粘贴一条消息、一段会议记录或实验观察"></textarea></label>'+
    '<label class="field">或读取文本、字幕文件<input id="source-file" type="file" accept=".txt,.md,.vtt,.srt"></label>'+
    '<label class="field">原文可见组织<select name="sourceOrg" required>'+scopeOptions+'</select></label></fieldset>'+
    '<details class="reader-fold form-fold"'+(canTopic(k)||meetingId?' open':'')+'><summary>标题、出处与议题（可选）</summary><div class="fold-contents">'+
    '<label class="field">材料标题<input name="name" maxlength="80" placeholder="默认取文件名或原文首句"></label>'+
    '<label class="field">来源类型<select name="kind">'+kinds+'</select></label>'+
    '<label class="field">出处定位<input name="locator" maxlength="260" placeholder="原消息链接、时间码或版本；无定位可留空"></label>'+
    '<div class="fields"><label class="field">研究议题<select name="topic"><option value="">稍后归入议题</option>'+topicOptions+'</select></label>'+
    '<label class="field">证据性质<select name="relation"><option>依据</option><option>反例</option><option>补充条件</option></select></label></div>'+
    '<label class="field">适用条件<input name="conditions" maxlength="280" placeholder="未知可留空，复核时补充"></label>'+
    '<details class="reader-fold form-fold"'+(meetingId?' open':'')+'><summary>关联会议'+(meetingId?'':'（可选）')+'</summary><div class="fold-contents">'+
    '<label class="field">筛选会议<input id="filter-meeting" type="search" placeholder="输入会议标题或城市"></label>'+
    '<label class="field">会议<select name="meetingId"><option value="">独立材料</option>'+choices+'</select></label></div></details></div></details>'+
    '<div class="reader-submit"><button class="primary">保存材料草稿</button></div></form></div>');
}
function resultView(k){
  const t=taskFor(k);
  if(!canTopic(k)||t.owner!==state.member||!['已认领','待补充'].includes(t.stage))return panelFrame('研究跟进',title('当前无法提交'));
  return panelFrame('研究跟进','<div class="reader-page reader-form-page">'+title('交回验证报告')+'<p class="reader-lead">'+esc(datasets[k].task)+'</p>'+
    '<form id="result-form"><label class="field">结果与依据<textarea required rows="4" name="body" minlength="5" maxlength="1500"></textarea></label>'+
    '<label class="field">实验条件<input required name="conditions" maxlength="280" placeholder="设备、配置与输入"></label>'+
    '<label class="field">报告出处<input required name="locator" maxlength="260" placeholder="例如：实验手记 v3，第 2 段"></label>'+
    '<div class="reader-submit"><button class="primary">提交给审核人</button></div></form></div>');
}
function quotedSource(text){
  const raw=String(text||'');
  if(raw.length<=110&&raw.split('\n').length<=3)return '<blockquote>'+esc(raw)+'</blockquote>';
  return '<blockquote class="source-preview">'+esc(raw.slice(0,160))+(raw.length>160?'…':'')+'</blockquote><details class="reader-fold excerpt-fold"><summary>展开完整原文（'+raw.length+' 字）</summary><div class="fold-contents"><blockquote>'+esc(raw)+'</blockquote></div></details>';
}
function materialReading(m){
  if(m.refs){
    const receipts=m.refs.map(receiptByKey).filter(canReadReceipt);
    return '<section class="material-original"><h2>核对原文</h2>'+receipts.map(e=>'<div class="source-excerpt"><div class="excerpt-caption">'+
      esc(sourceNames[e.provider])+' · '+linkTo('receipt',e.key,e.locator,'textlink')+'</div>'+quotedSource(e.body)+'</div>').join('')+'</section>';
  }
  return '<section class="material-original"><h2>来源原文</h2><div class="source-excerpt"><div class="excerpt-caption">'+esc(m.locator)+'</div>'+
    quotedSource(m.body)+'</div><dl class="source-authorization"><dt>适用条件</dt><dd>'+esc(m.conditions||'待核')+'</dd></dl></section>'+
    (m.officialDraft?'<section><h2>Pi 整理建议</h2><p>'+esc(m.officialDraft.summary)+'</p><blockquote>'+esc(m.officialDraft.quote)+'</blockquote>'+
      (m.officialDraft.next?'<p><strong>待验证</strong> '+esc(m.officialDraft.next)+'</p>':'')+'</section>':'');
}
function pairEditor(m){
  const chat=m.refs?.map(receiptByKey).find(e=>e?.provider==='feishu');
  if(!chat||!canReadReceipt(chat))return '';
  const recordings=possibleRecordings(chat,readableReceipts()),selected=recordings.find(c=>m.refs.includes(c.event.key));
  const current=selected?(m.pairEdited?'审核人选择':'建议关联')+' · '+selected.why:'尚未关联录制';
  return '<form id="candidate-pair"><h2>核对会议关联</h2><p>'+esc([m.signal||exceptionSignal(chat.body),current].filter(Boolean).join('。'))+'</p>'+
    '<label class="field">对照的会议录制<select name="recording"><option value="">仅保留群消息</option>'+
    recordings.map(c=>'<option value="'+esc(c.event.key)+'"'+(selected===c?' selected':'')+'>'+esc(c.event.name+' · '+c.why+' · '+c.event.locator)+'</option>').join('')+
    '</select></label><button type="submit" class="secondary">保存关联</button></form>';
}
function materialView(id){
  const m=getMaterial(id);if(!m||!rawVisible(m))return panelFrame('资料箱',title('材料不可用'));
  if(pendingAssignment(m)){
    const topics=allTopics().filter(([,t])=>t.org===m.sourceOrg);
    const suggestion=suggestTopic(m.name+' '+m.body,m.sourceOrg);
    const choices=topics.map(([key,t])=>'<option value="'+esc(key)+'"'+(key===suggestion?' selected':'')+'>'+esc(t.title)+(key===suggestion?'（建议）':'')+'</option>').join('');
    const assign=topics.length?'<form id="assign-topic-form"><label class="field">归入研究议题<select name="topic" required><option value="">选择本组织的议题</option>'+choices+'</select></label><button class="primary">归入议题待审核</button></form>':'';
    return panelFrame('材料草稿','<div class="reader-page reader-form-page">'+title(m.name)+
      '<div class="reader-byline"><span>待归题</span>'+esc(orgs[m.sourceOrg])+'</div>'+materialReading(m)+
      '<section><h2>跟进这份材料</h2>'+assign+actions(button('new-topic','material/'+m.id,'新建议题并归入'))+'</section>'+
      '<details class="reader-fold management-fold"><summary>管理这份材料</summary>'+actions(button('withdraw-check',m.id,'撤回来源'))+'</details></div>');
  }
  const can=canReview(m.topic),stage=m.rejected?'已退回':m.published?'已确认':'待审核';
  const meeting=linkedMeeting(m.meetingId),topicLink=linkTo('topic',m.topic,datasets[m.topic].title,'textlink');
  const meta=[materialOrigin(m),m.kind,m.relation].filter(Boolean).join(' · ');
  let body=title(m.name)+'<div class="reader-byline"><span>'+stage+'</span>'+esc(meta)+'</div>'+
    '<div class="source-context"><span>归入议题</span>'+topicLink+'<span>原文范围</span>'+esc(orgs[m.sourceOrg]||orgs[datasets[m.topic].org])+'</div>'+
    (can&&!m.published&&!m.rejected&&m.piNext?'<p><strong>Pi 建议核对</strong> '+esc(m.piNext)+'</p>':'')+
    (can&&!m.published&&!m.rejected?pairEditor(m):'')+
    (can&&!m.published&&!m.rejected?'<div class="actions"><button type="button" class="secondary" data-reader-review>填写复核意见</button></div>':'')+materialReading(m);
  if(m.published){
    body+='<section class="published-change"><h2>本次判断变化</h2><p>'+esc(m.change)+'</p></section>';
  }else if(can&&!m.rejected){
    const orgNames=audience(m.topic).filter(inOrg).map(o=>orgs[o]).join('、');
    body+='<section class="review-editor"><h2>复核判断</h2>'+
      '<details class="reader-fold"><summary>对照上一版判断</summary><div class="fold-contents"><p>'+esc(latestFinding(m.topic))+'</p></div></details>'+
      '<form id="publish-form"><label class="field">确认后的当前判断<textarea name="summary" rows="3" required maxlength="1500">'+esc(m.summary)+'</textarea></label>'+
      '<label class="field">相对上一版改变了什么<input name="change" required maxlength="280" value="'+esc(m.proposedChange||'')+'" placeholder="例如：将结论限定到冷启动条件"></label>'+
      '<label class="field">发布的适用条件<input name="conditions" required maxlength="280" value="'+esc(m.conditions)+'"></label>'+
      '<p class="hint">发布到'+esc(orgNames)+'的本机议题。共享到组织议题库需要另行确认。</p>'+
      '<div class="reader-submit"><button class="primary">确认并发布新版本</button></div></form></section>';
  }else body+=empty(m.rejected?'审核人已退回这份材料。':'审核人确认后，议题判断会更新。');
  if(meeting)body+='<section class="material-linked"><h2>关联会议</h2>'+meetingRow(meeting)+'</section>';
  if(can||m.author===state.member){
    body+='<details class="reader-fold management-fold"><summary>管理这份材料</summary><div class="fold-contents">'+actions(
      can&&!m.published&&!m.rejected?button('reject',m.id,'退回材料'):'',
      button('withdraw-check',m.id,'撤回来源'))+'</div></details>';
  }
  return panelFrame(can&&!m.published&&!m.rejected?'复核材料':'来源材料','<div class="reader-page reader-form-page">'+body+'</div>');
}
function exportView(){
  const s=visibleSnapshot();
  const scope='<p class="reader-lead">'+esc(s.scope)+' · '+s.meetings.length+' 场会议 · '+s.topics.length+' 个议题 · '+s.evidence.length+' 份可读证据</p>';
  let script='';
  if(location.protocol==='file:'){
    try{
      const url=new URL('mcp/server.py',location.href);
      const path=decodeURIComponent(url.pathname);
      script=url.host?'//'+url.host+path:/^\/[a-z]:\//i.test(path)?path.slice(1):path;
    }catch{}
  }
  return panelFrame('Agent 与 MCP','<div class="reader-page agent-settings">'+title('导出可见快照')+scope+
    '<p>文件仅包含当前可见资料，后续变更需重新导出。</p>'+actions(button('download','json','下载 JSON 快照',true),button('download','md','下载 Markdown'))+
    '<details class="reader-fold pico"><summary>在 Pi Web 中连接快照</summary><div class="fold-contents">'+
    '<form id="snapshot-client"><label>JSON 文件在客户端电脑上的完整路径<input name="snapshot" required spellcheck="false"></label>'+
    '<details'+(script?'':' open')+'><summary>执行环境</summary>'+
    '<label>快照读取脚本<input name="server" required spellcheck="false" placeholder="demo/mcp/server.py 的完整路径" value="'+esc(script)+'"></label>'+
    '<label>已安装 MCP 依赖的 Python<input name="python" required value="python" spellcheck="false"></label></details>'+
    '<button type="submit" class="secondary">生成连接配置</button><div data-client-result hidden>'+
    '<label>复制到 Pi Web 的 Settings → MCP → Add MCP<textarea readonly rows="6" spellcheck="false"></textarea></label>'+
    '<small>保存后在客户端测试连接。</small></div></form></div></details></div>');
}
function profilesView(){
  return panelFrame('我的空间','<div class="reader-page">'+title(owner().name)+'<p class="reader-lead">'+esc(owner().role)+'</p>'+
    section('已加入的组织')+owner().orgs.map(o=>'<div class="profile-membership">'+esc(orgs[o])+'</div>').join('')+'</div>');
}
function meetingOptions(q,id,sourceOrg){
  if(!sourceOrg&&!id)return '';
  const list=[],index=atlasIndexForScope(),selected=linkedMeeting(id);
  if(selected&&(!sourceOrg||selected.org.includes(sourceOrg)))list.push(selected);
  const term=q.trim().toLowerCase();
  for(const m of index.rows){
    if(list.length===20)break;
    if(m.entryType||!m.org?.includes(sourceOrg)||m.pub>NOW||m.id===id||term&&!termsFor(index,m).includes(term))continue;
    list.push(m);
  }
  return list.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===id?'selected':'')+'>'+esc(m.title)+'</option>').join('');
}

document.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-official-personal],[data-official-inbox]');
  if(!trigger)return;
  if(memberAtlas){parent.WaveMemberConnections?.personal(deliveryScope(),trigger);return;}
  const scope=deliveryScope();if(!isLive||scope!=='lab')return;
  WaveOfficial.open({group:orgs[scope],valid:()=>deliveryScope()===scope,
    request:data=>fetchSource('/api/official-sources',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),
    settings:host=>{
      host.innerHTML=receiptAgentControls();
      mountReceiptAgent(host.firstElementChild,null,true);
    },
    review:item=>{
      const key=String(item.seq);
      const m=local.materials.find(r=>r.officialSeq===key&&r.sourceOrg===scope)||newDraft({officialSeq:key,topic:null,sourceOrg:scope,
        kind:item.provider==='tencent'?'腾讯会议纪要':'飞书群消息',relation:'依据',conditions:'',name:item.title,body:item.body,
        locator:(item.provider==='tencent'?'腾讯会议录制 ':'飞书原消息 ')+item.source+(item.at?' · '+item.at:'')});
      if(item.at){m.sourceAt=item.at;m.timeSource='原厂记录时间';}
      if(!m.published&&!m.rejected&&item.draft&&m.body.includes(item.draft.quote))m.officialDraft=item.draft;
      persist();
      openPanel('material',m.id);
    }},trigger,trigger.hasAttribute('data-official-inbox'));
});
