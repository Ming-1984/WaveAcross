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
    (isLive&&active.number>0?(liveConfig?.memberEditions?'<a class="row" href="/room">'+icon('source')+'<span>进入组织研究</span></a>':row('publish-summary',k,'共享到组织议题库','核对摘要与可见范围后发布','source'))+row('share-finding',k,'分享本版摘要到讨论室','发送前可编辑内容','person'):'')+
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
    '<label>快照读取脚本<input name="server" required spellcheck="false" placeholder="apps/mcp/server.py 的完整路径" value="'+esc(script)+'"></label>'+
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
