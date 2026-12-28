/* Private lookup runs in this browser. Shared lookup and room posts use their own explicit destinations. */
const recipient=byId('recipient'), utterance=byId('utterance'), transcript=byId('messages');
let contextRef=null, roomRows=[], roomFailure='', roomPolling=false, roomSending=false;
let roomTarget=null;
let currentSharedTitles=new Map(),roomVisited=false,roomInitialized=false;
const sentRoomIds=new Set(),unreadRoomIds=new Set();
function roomIsShowing(){return recipient.value==='room'&&!byId('conversation-panel').hidden&&!byId('convo').hidden&&!document.hidden;}
function showIncoming(){
  const control=byId('incoming-reply');
  control.hidden=!unreadRoomIds.size||roomIsShowing()||!deliveryScope();
  if(!control.hidden)control.textContent='组织讨论室 · '+unreadRoomIds.size+' 条新回复';
}
const draftScope=()=>JSON.stringify([state.member,state.org]);
const draftKey=storeKey+'.composer.drafts';
function loadDrafts(){
  if(memberAtlas)return new Map();
  try{return new Map(JSON.parse(sessionStorage.getItem(draftKey)||'[]'));}catch{return new Map();}
}
const conversationDrafts=loadDrafts();
function draftsFor(scope){
  const existing=conversationDrafts.get(scope);
  if(existing&&['private','room','shelf'].every(k=>typeof existing[k]==='string'))return existing;
  const drafts={private:'',room:'',shelf:''};conversationDrafts.set(scope,drafts);return drafts;
}
let currentDraftScope=draftScope(),draftsByAudience=draftsFor(currentDraftScope);
const shelfTurns=[];
let shelfBusy=false,shelfSeq=0,shelfCheck=0,checkingShelf=false,lastTranscript=null;
let previousAudience='private';
const syncMessageInput=WaveChat.bindComposer(byId('composer'),()=>draftsByAudience[previousAudience]||'');
function storeDrafts(){
  if(memberAtlas)return;
  try{
    const entries=[...conversationDrafts].filter(([,drafts])=>drafts.private||drafts.room||drafts.shelf||drafts.target||drafts.pending);
    if(entries.length)sessionStorage.setItem(draftKey,JSON.stringify(entries));
    else sessionStorage.removeItem(draftKey);
  }catch{}
}
function deliveryScope(){
  if(window.WAVEACROSS_GOVERNED_MAP||(!isLive&&!memberAtlas))return '';
  if(isLive&&state.member!=='lin')return '';
  const scope=state.org==='all'?(owner().orgs.length===1?owner().orgs[0]:''):state.org;
  if(!owner().orgs.includes(scope))return '';
  return (memberAtlas||scope==='lab')?scope:'';
}
function memberFindings(){
  return (parent.memberMapFindings||[]).filter(item=>inScope([item.scope]));
}
let lastDeliveryScope=null;
function resetComposerModes(){
  const scope=deliveryScope(),onlyPrivate=!scope;
  if(scope===lastDeliveryScope&&!recipient.selectedOptions[0]?.disabled)return;
  lastDeliveryScope=scope;
  recipient.options[1].disabled=!scope;
  recipient.options[1].hidden=!scope;
  recipient.options[2].disabled=!scope;
  if(recipient.selectedOptions[0]?.disabled){recipient.value=previousAudience='private';utterance.value=draftsByAudience.private;}
  recipient.hidden=onlyPrivate;
  byId('composer-scope').hidden=!onlyPrivate||(!memberAtlas&&!isLive);
  byId('composer-scope').textContent=isLive||memberAtlas?'私人查询':'本地查询';
}
function syncConversationScope(){
  const next=draftScope();if(next===currentDraftScope){resetComposerModes();return;}
  draftsByAudience[previousAudience]=utterance.value;draftsByAudience.target=roomTarget;
  conversationDrafts.set(currentDraftScope,draftsByAudience);
  draftsByAudience=draftsFor(next);
  currentDraftScope=next;contextRef=null;roomTarget=draftsByAudience.target||null;
  shelfSeq++;shelfCheck++;checkingShelf=false;shelfBusy=false;shelfTurns.length=0;lastTranscript=null;
  recipient.value=previousAudience='private';utterance.value=draftsByAudience.private;
  byId('conversation-panel').hidden=true;window.WaveAgentConnection?.reset();resetComposerModes();applyAudience();renderReplyContext();
  WaveChat.render(transcript,'');byId('quick-actions').replaceChildren();byId('expand-chat').setAttribute('aria-expanded','false');
}
function memberQueryLoading(){
  return window.WAVEACROSS_GOVERNED_MAP&&(!catalogAvailable||!parent.memberMapFindingsReady);
}
function composerState(){
  const room=recipient.value==='room',shelf=recipient.value==='shelf';
  const loading=memberQueryLoading();
  const busy=loading||(room&&roomSending)||(shelf&&shelfBusy);
  const send=byId('send-chat'),form=byId('composer');
  send.disabled=utterance.disabled||busy||!utterance.value.trim();
  const label=loading?'正在读取共享资料':busy?(room?'正在发送…':'正在查询…'):(room?'发送给组织':shelf?'查询共享判断':'向个人助手提问');
  send.setAttribute('aria-label',label);send.title=label;
  form.setAttribute('aria-busy',String(busy));
  syncMessageInput();
}

function newTopicView(){
  const from=page()?.id||'',m=from.startsWith('material/')?getMaterial(from.slice(9)):null;
  const choices=pendingAssignment(m)?'<option value="'+esc(m.sourceOrg)+'">'+esc(orgs[m.sourceOrg])+'</option>':orgOptions();
  return panelFrame('研究议题',title('建立研究议题')+'<form id="topic-form"><label class="field">想弄清的问题<input name="title" required maxlength="100" placeholder="把问题写成一句话"></label><label class="field">所属工作区<select name="org">'+choices+'</select></label><label class="field">下一次验证<input name="task" required maxlength="240" placeholder="怎样的观察能推进这个问题？"></label><label class="field">检索关键词（可选）<input name="keywords" maxlength="240" placeholder="用逗号分开"></label><button class="primary">建立议题</button></form>');
}
function agentDirectory(){
  return '<dl class="agent-list"><div><dt>我的 Agent</dt><dd>本机检索。回答可以打开会议、议题和出处，私人问题保存在此浏览器。</dd></div><div><dt>组织整理助手</dt><dd>腾讯会议与飞书群均有授权并匹配到线索时，会产生待复核材料。</dd></div><div><dt>外部个人 Agent</dt><dd>可用 MCP 查询你导出的快照。另授讨论室权限后，可用独立身份收发组织消息。</dd></div></dl>'+actions(button('discuss','','打开私人查询'),button('export','','连接我的 Agent'));
}
function privateHistory(){
  mine().conversations ||= {};
  return mine().conversations[state.org] ||= [];
}
function goButton(route,label,id=''){
  return '<button type="button" class="conv-link" data-go="'+esc(route)+'" data-id="'+esc(id)+'">'+esc(label)+' <span aria-hidden="true">›</span></button>';
}
function refObject(ref){
  if(!ref)return null;
  if(memberAtlas&&ref.type==='member-finding')return memberFindings().find(f=>f.topic===ref.id&&f.scope===ref.scope);
  if(ref.type==='meeting')return linkedMeeting(ref.id);
  if(ref.type==='archive-source'){const row=atlasIndexForScope().byKey.get(ref.id);return ['archive-info','room-note'].includes(row?.entryType)&&row.pub<=NOW?row:null;}
  if(ref.type==='topic'&&canTopic(ref.id))return datasets[ref.id];
  if(ref.type==='receipt'){const e=receiptByKey(ref.id);return canReadReceipt(e)?e:null;}
  if(ref.type==='material'){const m=getMaterial(ref.id);return rawVisible(m)&&!m.rejected?m:null;}
  return null;
}
function objectAnswer(ref,question){
  const item=refObject(ref);
  if(!item)return markdownText('此内容在当前范围不可用。');
  if(ref.type==='member-finding')return markdownText(item.finding)+memberFindingButton(item);
  if(memberAtlas&&ref.type==='archive-source'){
    return '<button type="button" class="conv-link" data-open-message="'+esc(item.sourceId)+'">'+esc(item.title)+' <span aria-hidden="true">›</span></button><blockquote>'+esc(item.body.slice(0,280))+'</blockquote>';
  }
  if(ref.type==='archive-source')return goButton('archive-source',item.title,item.id)+'<p>'+esc(eventClock(item))+'</p><blockquote>'+esc(item.body.slice(0,280))+'</blockquote>';
  if(ref.type==='meeting'){
    const topic=item.topic&&canTopic(item.topic)?goButton('topic',datasets[item.topic].title,item.topic):'';
    return '<p>'+esc(locationLabel(item))+'</p><p class="chat-meeting-time">'+esc(eventClock(item))+'</p>'+goButton('preview',item.title,item.id)+topic;
  }
  if(ref.type==='receipt'||ref.type==='material'){
    const topic=canTopic(item.topic)?goButton('topic',datasets[item.topic].title,item.topic):'';
    return goButton(ref.type,item.name+' · '+item.locator,ref.id)+'<blockquote>'+esc((item.body||'').slice(0,280))+'</blockquote>'+topic;
  }
  const versions=topicVersions(ref.id).filter(v=>!v.withdrawn),latest=versions.at(-1);
  const evidence=evidenceFor(ref.id);
  let content='';
  if(/跟进|下一步|验证|待办/.test(question))content=markdownText(item.task+' · '+taskFor(ref.id).stage);
  else if(/依据|证据|来源|出处/.test(question))content=markdownText(evidence.length?'已发布的判断可追溯到以下材料。':'这个议题还没有已发布的证据。');
  else content=markdownText(latest?.number?'v'+latest.number+' · '+latest.finding:'这个议题目前没有可引用的已发布判断。');
  return goButton('topic',item.title,ref.id)+content+evidence.slice(0,3).map(e=>goButton(e.receipt?'receipt':'material',e.name+' · '+e.locator,e.receipt||e.id)).join('');
}
function matchObjects(q){
  const terms=(q.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g)||[]).flatMap(s=>/[\u3400-\u9fff]/.test(s)&&s.length>2?[s,...Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2))]:[s]);
  const needles=[...new Set(terms)].slice(0,24),lower=q.toLowerCase();
  const best=[];let highest=0;
  function consider(type,id,title,source,scope){
    const text=source.toLowerCase();
    const exact=lower===title.toLowerCase();
    const score=(exact?1000:lower.includes(title.toLowerCase())?100:0)+needles.reduce((n,t)=>n+Number(text.includes(t)),0);
    if(!score||score<highest)return;
    if(score>highest){best.length=0;highest=score;}
    if(best.length<4)best.push({type,id,scope});
  }
  if(memberAtlas)for(const f of memberFindings())consider('member-finding',f.topic,f.title,[f.title,f.finding,f.conditions,f.next].join(' '),f.scope);
  for(const [id,t] of allTopics())consider('topic',id,t.title,[t.title,...(t.keywords||[]),latestFinding(id)].join(' '));
  for(const e of readableReceipts())consider('receipt',e.key,e.name,[e.name,e.locator,e.body].join(' '));
  for(const m of local.materials)if(rawVisible(m)&&!m.rejected)consider('material',m.id,m.name,[m.name,m.locator,m.body].join(' '));
  const index=atlasIndexForScope();
  for(const m of index.rows){if(m.pub>NOW)continue;if(!m.entryType)consider('meeting',m.id,m.title,termsFor(index,m));else if(['archive-info','room-note'].includes(m.entryType))consider('archive-source',m.id,m.title,termsFor(index,m)+' '+m.body);}
  return best;
}
function interpret(question){
  if(memberAtlas){
    const brief=briefIntent(question);if(brief)return brief;
    if(/^(发起|安排|创建).*(会议|讨论)/.test(question))return window.WAVEACROSS_GOVERNED_MAP?{readOnly:true}:{route:'create'};
    if(question==='查看会议')return {list:'meetings'};
    const matches=matchObjects(question);
    if(matches.length)return matches.length===1?{ref:matches[0]}:{matches};
    if(contextRef&&refObject(contextRef)&&/它|这场|依据|证据|下一步/.test(question))return {ref:contextRef};
    if(/议题|判断|验证|跟进/.test(question))return {list:'member-findings'};
    return /会议|日程/.test(question)?{list:'meetings'}:{};
  }
  if(/^(建立|新建|创建|发起).*(议题|课题)/.test(question))return {route:'new-topic'};
  if(/^(建立|新建|创建|发起|安排).*(讨论|会议)/.test(question))return {route:'create'};
  if(/^(连接|授权|接入|查看来源|自动到件)/.test(question))return {route:'inbox'};
  if(/^(添加|补充|导入).*(材料|来源|证据)/.test(question))return {route:'import'};
  if(question==='查看会议')return {list:'meetings'};
  const matches=matchObjects(question);
  if(contextRef&&refObject(contextRef)&&!matches.length&&/它|这[场个条]|依据|下一步|证据|跟进|结论|出处/.test(question))return {ref:contextRef};
  if(matches.length)return matches.length===1?{ref:matches[0]}:{matches};
  if(/议题|课题|研究问题/.test(question))return {list:'topics'};
  if(/会议|日程|旁听|加入/.test(question))return {list:'meetings'};
  if(/待办|跟进|验证/.test(question))return {list:'tasks'};
  return {};
}
const routeTitles={'new-topic':'建立议题',create:'发起讨论',inbox:'查看到件与授权',import:'补充来源证据'};
function memberFindingButton(f,label){
  return '<button type="button" class="conv-link" data-open-finding="'+esc(f.topic)+'" data-version="'+esc(f.version)+'" data-scope="'+esc(f.scope)+'">'+esc(typeof label==='string'?label:orgs[f.scope]+' · '+f.title+' · v'+f.version)+' <span aria-hidden="true">›</span></button>';
}
let nearbyCache=null;
function nearbyMeetings(){
  const index=atlasIndexForScope();
  if(nearbyCache?.index===index&&nearbyCache.at===state.t&&nearbyCache.now===NOW)return nearbyCache.rows;
  const rows=[];
  for(const m of index.rows){
    if(m.entryType||m.pub>NOW)continue;
    if(rows.length===4&&Math.abs(m.start-state.t)>=Math.abs(rows[3].start-state.t))continue;
    rows.push(m);rows.sort((a,b)=>Math.abs(a.start-state.t)-Math.abs(b.start-state.t));if(rows.length>4)rows.pop();
  }
  nearbyCache={index,at:state.t,now:NOW,rows};return rows;
}
function responseFor(entry){
  if(entry.briefId)return briefMarkup(entry);
  if(entry.readOnly)return markdownText('这里可以查询已共享的会议和研究判断。');
  if(entry.matches){
    const choices=entry.matches.map(ref=>{
      const obj=refObject(ref);if(!obj)return '';
      if(ref.type==='member-finding')return memberFindingButton(obj);
      if(memberAtlas&&ref.type==='archive-source')return '<button type="button" class="conv-link" data-open-message="'+esc(obj.sourceId)+'">'+esc(orgs[obj.org[0]]+' · '+obj.title)+' <span aria-hidden="true">›</span></button>';
      return goButton(ref.type==='meeting'?'preview':ref.type,obj.title||obj.name,ref.id);
    }).join('');
    return choices?markdownText('有多条匹配记录，可以打开一条核对。')+choices:markdownText('这些记录已不在当前可见范围。');
  }
  if(entry.ref)return objectAnswer(entry.ref,entry.question);
  if(entry.route)return '打开后可以检查并填写。'+goButton(entry.route,routeTitles[entry.route]);
  if(entry.list==='meetings'){
    const rows=nearbyMeetings();
    if(!rows.length)return markdownText('当前可检索的记录中没有找到会议。');
    return '所选日期附近的会议'+rows.slice(0,4).map(m=>goButton('preview',m.title,m.id)).join('')+(memberAtlas?'':goButton('meetings','所有会议'));
  }
  if(entry.list==='member-findings'){
    const rows=memberFindings().slice(0,4);return rows.length?rows.map(memberFindingButton).join(''):'当前组织范围还没有已共享的判断。';
  }
  if(entry.list){
    const rows=allTopics();
    return (rows.length?'':'还没有研究议题。')+rows.slice(0,4).map(([id,t])=>goButton('topic',entry.list==='tasks'?t.task+' · '+taskFor(id).stage:t.title,id)).join('')+goButton(rows.length?'topics':'new-topic',rows.length?'所有议题':'建立议题');
  }
  return markdownText('没有找到可以引用的记录。可以用议题名称、会议标题或材料里的关键词再问一次。');
}
function markdownText(text){
  return '<div data-ai-markdown>'+esc(text)+'</div>';
}
function bubble(role,label,body,actions='',at=null){
  return '<wa-chat-turn data-role="'+role+'"><span slot="label">'+esc(label)+(at?'<time>'+esc(stamp(at))+'</time>':'')+'</span><div slot="body">'+body+'</div>'+
    (actions?'<div slot="actions">'+actions+'</div>':'')+'</wa-chat-turn>';
}
function shelfTurnMarkup(turn){
  const question=bubble('user','我',esc(turn.q));
  if(!turn.result||turn.checking){
    const status=turn.checking?'正在核对引用权限…':turn.status;
    return question+'<p class="chat-empty" role="status">'+esc(status)+'</p>';
  }
  const result=turn.result;
  let body=markdownText(result.answer);
  const quotes=t=>(t.evidence||[]).map(s=>s.share_status==='withheld'?'<p>'+esc(s.name)+'</p>':
    '<blockquote class="reply-quote">'+esc(s.excerpt)+'<small>'+
    [s.name,s.locator,sourceStatusLabel(s.source_status)].filter(Boolean).map(esc).join(' · ')+'</small></blockquote>').join('');
  const fields=t=>'<p><strong>已共享判断</strong> '+esc(t.finding)+'</p>'+
    (t.conditions?'<p><strong>适用条件</strong> '+esc(t.conditions)+'</p>':'')+
    (t.next?'<p><strong>下一次验证</strong> '+esc(t.next)+'</p>':'');
  if(result.mode==='search'){
    const cards=result.refs.filter(t=>t.finding);
    if(cards.length===1){
      if(result.answer==='可核对以下共享判断。')body='';
      body+=fields(cards[0])+quotes(cards[0]);
    }else if(cards.length>1)body+=cards.map(t=>'<details class="answer-finding"><summary>'+esc(t.title)+'</summary>'+fields(t)+quotes(t)+'</details>').join('');
  }else{
    if(result.refs.length===1&&result.refs[0].finding)body+=fields(result.refs[0]);
    body+=result.refs.map(quotes).join('');
  }
  const sources=result.refs.map(t=>memberAtlas?memberFindingButton({...t,scope:deliveryScope()}):
    goButton('shared',t.title+' · v'+t.version,sharedVersionId(t.topic,t.version))).join('');
  const engines={openai:'OpenAI',anthropic:'Anthropic',harness:'个人 Agent',ollama:'本机 Ollama'};
  const speaker=result.mode==='model'?(engines[result.engine]||'本机模型'):
    result.provider_error?'组织库检索 · '+(engines[result.engine]||'所选服务')+' 未完成':'组织库检索';
  const mapSearch=result.map_query&&!result.refs.length?
    '<button type="button" class="conv-link" data-search-map="'+esc(result.map_query)+'">在当前组织的会议和消息中搜索 <span aria-hidden="true">›</span></button>':'';
  return question+bubble('assistant',speaker,body,
    sources?'<small class="answer-sources">引用的组织判断</small>'+sources:mapSearch);
}
function messageFindingLinks(m){
  if(!m.context_topic)return '';
  const current=memberAtlas?memberFindings().find(f=>f.topic===m.context_topic&&f.scope===m.scope):currentSharedTitles.get(m.context_topic);
  const cited=m.context_version;
  if(!current||(cited||m.context_current_version||0)<(current.first_version||1))return '';
  const link=(label,version)=>memberAtlas?
    '<button type="button" class="conv-link" data-open-finding="'+esc(m.context_topic)+'" data-scope="'+esc(m.scope)+'" data-version="'+version+'">'+esc(label)+' <span aria-hidden="true">›</span></button>':
    goButton('shared',label,sharedVersionId(m.context_topic,version));
  return (cited?link('当时依据 v'+cited,cited):'<small>原消息未记录版本 </small>')+
    (current.version===cited?'':link('当前 v'+current.version,current.version));
}
function emptyPrivateChat(hasRecords){
  if(memberQueryLoading())return '正在读取共享会议和议题，可以先输入问题。';
  if(hasRecords&&window.WAVEACROSS_GOVERNED_MAP)return '输入会议名称，或问「这个议题上周有什么变化？」';
  if(hasRecords)return '按会议标题、议题名称或原文关键词查找。';
  if(memberAtlas||isLive){
    if(catalogReadFailed||roomFailure)return '部分组织记录暂时无法读取，可查看来源状态。';
    if((memberAtlas||liveConfig.catalog)&&!catalogAvailable)return '正在读取组织记录…';
    return '当前已读取的组织记录中，还没有可供检索的资料。';
  }
  if(archiveReadState==='error')return '本机资料暂时无法读取。';
  if(archiveReadState!=='ready')return '正在读取本机资料…';
  return '本机还没有可查询的会议或研究资料。';
}
function paintChat(force=false){
  syncConversationScope();composerState();
  const room=recipient.value==='room', scope=deliveryScope(), opened=!byId('conversation-panel').hidden;
  byId('expand-chat').setAttribute('aria-expanded',String(opened));
  byId('expand-chat').setAttribute('aria-label',opened?'收起对话':'展开对话');
  byId('expand-chat').title=opened?'收起对话':'展开对话';
  byId('chat-answer-method').hidden=room||!!window.WAVEACROSS_GOVERNED_MAP;
  byId('chat-connect-source').hidden=room||!scope||!(memberAtlas?parent.WaveOfficial:liveConfig?.personalSources);
  showIncoming();renderReplyContext();
  if(!opened)return;
  const near=transcript.scrollHeight-transcript.scrollTop-transcript.clientHeight<45;
  const queryScope=state.org==='all'&&owner().orgs.length===1?owner().orgs[0]:state.org;
  const queryTitle=queryScope==='all'?'查询已加入的组织':'问'+(orgs[queryScope]||'我的工作区');
  byId('conversation-title').textContent=room?orgs[scope]+' · 讨论室':queryTitle;
  byId('conversation-description').textContent=room?'发言对本组织成员和获准 Agent 可见':window.WAVEACROSS_GOVERNED_MAP?'共享资料检索 · 仅自己可见':'本机检索 · 仅自己可见';
  let markup;
  if(recipient.value==='shelf'){
    byId('conversation-title').textContent=(orgs[scope]||'组织')+' · 共享判断';
    const engine=window.WaveAgentConnection?.label(scope)||(isLive?(liveConfig.model?'本机 Ollama':'组织检索'):'组织默认');
    byId('conversation-description').textContent=engine+' · 仅自己可见';
    markup=shelfTurns.map(shelfTurnMarkup).join('');
    if(!markup)markup='<p class="chat-empty">输入研究问题，查询组织已发布的判断和出处。</p>';
  }else if(room){
    markup=roomRows.filter(m=>(m.scope||'lab')===scope).map(m=>bubble('member',(m.kind==='agent'?'外部 Agent · ':'成员 · ')+m.name,
      (m.reply_to?'<blockquote class="reply-quote">'+(m.nomination?'提议复核 · ':'回复 ')+esc(m.reply_name)+'<small>'+esc(m.reply_excerpt)+'</small></blockquote>':'')+esc(m.body).replace(/\n/g,'<br>'),
      messageFindingLinks(m)+
      '<div class="msg-tools"><button data-reply="'+esc(m.id)+'">回复</button>'+(memberAtlas?(!m.nomination?'<button data-nominate="'+esc(m.id)+'">提议复核</button>':''):'<button data-capture="'+esc(m.id)+'">归入议题</button>')+'</div>',m.at)).join('');
    const status=draftsByAudience.pending?.error||roomFailure;
    if(status||roomSending)markup+='<p class="chat-empty" role="status">'+esc(roomSending?'正在发送到组织讨论室…':status)+'</p>';
    if(!markup)markup='<p class="chat-empty">还没有发言。</p>';
  }else{
    markup=privateHistory().map(e=>bubble('user','我',esc(e.question))+bubble('assistant',window.WAVEACROSS_GOVERNED_MAP?'地图检索':'本机检索',responseFor(e))).join('');
    if(!markup){
      const hasRecords=atlasIndexForScope().rows.some(row=>row.pub<=NOW)||allTopics().length>0||(memberAtlas&&memberFindings().length>0);
      markup='<div class="chat-start-state"><p class="chat-empty">'+emptyPrivateChat(hasRecords)+'</p>'+
        (hasRecords||window.WAVEACROSS_GOVERNED_MAP?'':'<button type="button" data-chat-connection="sources">查看来源 <span aria-hidden="true">›</span></button>')+'</div>';
    }
  }
  if(lastTranscript!==markup){
    const settled=WaveChat.render(transcript,markup);lastTranscript=markup;
    if(near||force)Promise.resolve(settled).then(()=>{
      if(lastTranscript!==markup||byId('conversation-panel').hidden)return;
      const lastAnswer=transcript.querySelector('vaadin-message[data-chat-role="assistant"]:last-child');
      if(lastAnswer&&lastAnswer.offsetHeight>transcript.clientHeight){
        transcript.scrollTop+=lastAnswer.getBoundingClientRect().top-transcript.getBoundingClientRect().top-12;
      }else transcript.scrollTop=transcript.scrollHeight;
    });
  }
  const obj=refObject(contextRef);
  let shortcuts='';
  if(recipient.value==='private'){
    if(obj)shortcuts='<button data-clear-context aria-label="移除当前上下文">接续提问 · '+esc(obj.title||obj.name)+' <span aria-hidden="true">×</span></button>';
  }
  if(byId('quick-actions').innerHTML!==shortcuts)byId('quick-actions').innerHTML=shortcuts;
}
function expandChat(){
  const wasHidden=byId('conversation-panel').hidden;
  byId('conversation-panel').hidden=false;
  if(wasHidden&&window.WAVEACROSS_GOVERNED_MAP)recheckBriefOnOpen();
  if(wasHidden&&recipient.value==='shelf')verifySharedAnswer(true);
  paintChat(true);
  if(recipient.value==='room'){roomVisited=true;if(roomIsShowing())unreadRoomIds.clear();showIncoming();refreshRoom();}
}
function collapseChat(){
  byId('conversation-panel').hidden=true;paintChat();byId('expand-chat').focus({preventScroll:true});
}
function openConversation(type,id){
  if(type==='preview')type='meeting';
  contextRef=['topic','meeting','receipt','material','archive-source'].includes(type)?{type,id}:null;
  closePanel();recipient.value='private';switchAudience();expandChat();utterance.focus();
}
function renderReplyContext(){
  draftsByAudience.target=roomTarget;
  const bar=byId('reply-context');
  bar.hidden=recipient.value!=='room'||!roomTarget||byId('conversation-panel').hidden;
  if(!bar.hidden)bar.innerHTML='<span>'+esc(roomTarget.label)+'</span><button aria-label="取消回复或议题" data-clear-target>×</button>';
}
function startTopicConversation(id,label,version=null){
  if(!isLive||!deliveryScope()){toast('请先在地图选择已连接的组织。');return;}
  closePanel();recipient.value='room';switchAudience();
  roomTarget=id?{topic:id,version,label:'讨论议题 · '+label+(version?' · v'+version:'')}:null;paintChat();storeDrafts();utterance.focus();
}
function prepareRoomShare(id){
  if(!isLive||!canTopic(id)||!deliveryScope()){toast('请先在地图选择已连接的组织。');return;}
  const current=topicVersions(id).filter(v=>!v.withdrawn).at(-1);
  if(!current?.number)return;
  closePanel();recipient.value='room';switchAudience();
  roomTarget=null;renderReplyContext();
  utterance.value=('《'+datasets[id].title+'》 v'+current.number+' · '+current.finding+'\n下一次验证：'+datasets[id].task).slice(0,2000);
  utterance.dispatchEvent(new Event('input'));utterance.focus();toast('核对文本后发送，讨论室将保留这份摘要。');
}
function switchAudience(){
  syncConversationScope();
  draftsByAudience[previousAudience]=utterance.value;
  previousAudience=recipient.value;utterance.value=draftsByAudience[previousAudience];
  applyAudience();
  if(recipient.value==='shelf'&&!byId('conversation-panel').hidden)verifySharedAnswer(true);
  expandChat();
}
function applyAudience(){
  const scope=deliveryScope();
  const message=recipient.value==='room'?'发给「'+orgs[scope]+'」…':recipient.value==='shelf'?'查已发布的判断…':'找会议、查出处…';
  const editor=utterance.closest('vaadin-message-input');
  editor.value=utterance.value;
  editor.i18n={message,send:recipient.value==='room'?'发送':'查询'};
  utterance.placeholder=message;
  utterance.setAttribute('aria-label',recipient.value==='room'?'发送到'+orgs[scope]:recipient.value==='shelf'?'查询组织共享判断':'输入私人问题');
  utterance.maxLength=recipient.value==='shelf'?1400:2000;
  utterance.disabled=recipient.value!=='private'&&!scope;
  composerState();
}
async function refreshRoom(){
  if(!isLive||roomPolling||document.hidden)return;
  const before=roomRows.at(-1)?.id,failed=!!roomFailure,wasInitialized=roomInitialized;
  roomPolling=true;
  try{
    const cursor=roomRows.at(-1)?.id;
    const res=await fetch('/api/room'+(cursor?'?after='+cursor:''),{cache:'no-store'});
    if(!res.ok){if(res.status===401||res.status===403){roomRows=[];unreadRoomIds.clear();sentRoomIds.clear();}throw Error();}
    const data=await res.json();
    if(roomInitialized&&!roomIsShowing()){
      for(const m of data.items)if(sentRoomIds.has(m.reply_to)&&!sentRoomIds.has(m.id))unreadRoomIds.add(m.id);
    }
    roomInitialized=true;roomRows=roomRows.concat(data.items).slice(-180);roomFailure='';
    if((roomVisited||data.items.length)&&roomRows.some(m=>m.context_topic)){
      const shelf=await fetch('/api/findings',{cache:'no-store'});
      currentSharedTitles=shelf.ok?new Map((await shelf.json()).items.map(t=>[t.topic,t])):new Map();
    }
  }catch{currentSharedTitles.clear();roomFailure='讨论室暂时无法读取。请检查接入服务。';}
  finally{
    roomPolling=false;
    if(before!==roomRows.at(-1)?.id||failed!==!!roomFailure||wasInitialized!==roomInitialized){
      invalidateAtlas();
      if(!isDocument(page()?.type))update();
      if(['activity','archive-source','atlas-list','inbox'].includes(page()?.type))renderPanel();
      if(!byId('discovery').hidden)showDiscovery();
    }
    paintChat();
  }
}
async function sendQuestion(question){
  if(!question.trim()||memberQueryLoading())return;
  const mode=recipient.value,scope=deliveryScope();
  if(mode!=='private'&&!scope)return;
  const sourceDraft=draftsByAudience;
  expandChat();
  if(recipient.value==='shelf'){
    if(!scope||shelfBusy)return;
    const seq=++shelfSeq;
    const last=shelfTurns.at(-1);
    const context=last?.result?.refs.map(({topic,version,evidence_indexes})=>({topic,version,evidence_indexes}))||[];
    const turn=last?.failed&&last.q===question?last:{q:question,context};
    if(turn!==last){shelfTurns.push(turn);if(shelfTurns.length>24)shelfTurns.shift();}
    turn.status='正在查询共享判断…';turn.failed=false;shelfBusy=true;paintChat(true);
    try{
      const payload={question,...(turn.context.length?{context:turn.context}:{})};
      const result=await WaveAgentConnection.ask(payload,scope);if(seq!==shelfSeq)return;
      if(typeof result.answer!=='string'||!Array.isArray(result.refs))throw Error();
      turn.result=result;
      if(recipient.value==='shelf'&&utterance.value.trim()===question)utterance.value='';
      if(sourceDraft.shelf.trim()===question)sourceDraft.shelf='';storeDrafts();
    }catch{if(seq===shelfSeq){turn.failed=true;turn.status='组织库暂时无法回答，重新发送即可重试。';}}
    finally{if(seq===shelfSeq)shelfBusy=false;paintChat();}
    return;
  }
  if(recipient.value==='room'){
    if(roomSending)return;
    const sentTarget=roomTarget,reply=sentTarget?.reply||null,topic=sentTarget?.topic||null,version=sentTarget?.version||null;
    let pending=sourceDraft.pending;
    const nomination=!!sentTarget?.nomination;
    if(!pending||pending.payload.body!==question||pending.payload.reply_to!==reply||pending.payload.context_topic!==topic||(pending.payload.context_version||null)!==version||!!pending.payload.nomination!==nomination){
      pending={payload:{nonce:newId('msg'),body:question,reply_to:reply,context_topic:topic,context_version:version,...(nomination?{nomination:true}:{})},error:''};
    }
    sourceDraft.pending=pending;storeDrafts();
    roomSending=true;pending.error='';paintChat();
    try{
      const options={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending.payload)};
      const r=memberAtlas?await parent.memberFetch('/api/room',scope.startsWith('group:')?scope.slice(6):null,options):await fetch('/api/room',options);
      if(!r.ok)throw Error();
      const delivered=await r.json();sentRoomIds.add(delivered.id);unreadRoomIds.delete(delivered.id);
      delete sourceDraft.pending;
      if(sourceDraft.target===sentTarget)sourceDraft.target=null;
      if(sourceDraft===draftsByAudience&&roomTarget===sentTarget)roomTarget=null;
      if(sourceDraft===draftsByAudience&&recipient.value==='room'&&utterance.value.trim()===question)utterance.value='';
      if(sourceDraft.room.trim()===question)sourceDraft.room='';
      storeDrafts();toast('已发到「'+orgs[scope]+'」');
      if(memberAtlas)await parent.read();else await refreshRoom();
    }catch{pending.error='发送结果未确认。可以重试，原文已保留。';storeDrafts();}
    finally{roomSending=false;composerState();}
  }else{
    const answer=interpret(question);
    if(answer.ref)contextRef=answer.ref;
    else if(answer.route||answer.list||answer.matches)contextRef=null;
    const history=privateHistory();
    const entry={question,at:new Date().toISOString(),...answer};
    history.push(entry);
    if(entry.briefId&&entry.auto)startBrief(entry,entry.refs[0]);
    if(history.length>60)history.shift();
    persist();if(utterance.value.trim()===question){utterance.value='';draftsByAudience.private='';storeDrafts();}
  }
  paintChat(true);
}
byId('expand-chat').addEventListener('click',()=>{
  if(!byId('conversation-panel').hidden){collapseChat();return;}
  expandChat();
  byId('conversation-title').focus({preventScroll:true});
});
byId('fold-chat').addEventListener('click',collapseChat);
utterance.value=draftsByAudience.private;roomTarget=draftsByAudience.target||null;resetComposerModes();applyAudience();
utterance.addEventListener('input',()=>{draftsByAudience[previousAudience]=utterance.value;storeDrafts();composerState();});
utterance.addEventListener('focus',()=>{if(byId('conversation-panel').hidden)expandChat();});
window.addEventListener('wave-agent-change',()=>paintChat());
composerState();
byId('composer').addEventListener('submit',e=>{e.preventDefault();sendQuestion(utterance.value.trim());});
recipient.addEventListener('change',switchAudience);
byId('incoming-reply').onclick=()=>{recipient.value='room';switchAudience();utterance.focus();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&roomVisited)refreshRoom();});
byId('convo').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.matches('[data-brief-turn],[data-brief-retry],[data-brief-generate]')){briefClick(b);return;}
  if(b.dataset.chatConnection){
    if(b.dataset.chatConnection==='agents'&&deliveryScope()&&!window.WAVEACROSS_GOVERNED_MAP){
      WaveAgentConnection.open(b);return;
    }
    if(!memberAtlas)collapseChat();
    openMapConnection(b.dataset.chatConnection);return;
  }
  if(b.hasAttribute('data-search-map')&&deliveryScope()){
    collapseChat();
    searchKind='all';searchOffset=0;byId('search-kind').value='all';
    byId('map-query').value=b.dataset.searchMap;focusAtlasSearch();return;
  }
  if(b.hasAttribute('data-question'))sendQuestion(b.dataset.question);
  if(memberAtlas&&b.hasAttribute('data-open-finding'))parent.openMemberTopic(b.dataset.openFinding,b.dataset.scope,Number(b.dataset.version));
  if(memberAtlas&&b.hasAttribute('data-open-message'))parent.openMemberMessage(b.dataset.openMessage);
  if(b.hasAttribute('data-clear-context')){contextRef=null;paintChat();}
  if(b.dataset.reply||b.dataset.nominate){
    const m=roomRows.find(row=>String(row.id)===(b.dataset.reply||b.dataset.nominate)),nomination=!!b.dataset.nominate;
    if(m&&(m.scope||'lab')===deliveryScope()){roomTarget={reply:m.id,nomination,label:(nomination?'提议复核，请写明原因 · ':'回复 ')+m.name+' · '+m.body.slice(0,48)};paintChat();storeDrafts();utterance.focus();}
    return;
  }
  if(b.hasAttribute('data-clear-target')){roomTarget=null;paintChat();storeDrafts();utterance.focus();return;}
  if(b.dataset.capture){
    const msg=roomRows.find(m=>String(m.id)===b.dataset.capture);
    if(!msg)return;
    navigate('import');
    const form=byId('import-form');
    if(form){
      const f=form.elements;f.kind.add(new Option('组织讨论室','组织讨论室',true,true));
      f.name.value=(msg.name+'的讨论记录').slice(0,80);f.locator.value=orgs.lab+' · 讨论室 #'+msg.id+' · '+stamp(msg.at);
      if(msg.nomination){
        const original=roomRows.find(row=>row.id===msg.reply_to);
        f.name.value='复核提议 · 讨论室 #'+msg.reply_to;
        f.locator.value=orgs.lab+' · 讨论室 #'+msg.reply_to+' · 提议 #'+msg.id;
        f.body.value=(original?'原消息：'+original.body:'原消息节选：'+(msg.reply_excerpt||''))+'\n提议理由：'+msg.body;
      }else f.body.value=msg.body;
      form.dataset.dirty='1';f.topic.focus();
    }
    return;
  }
  if(b.dataset.go){if(b.dataset.go==='preview')selectMeeting(b.dataset.id);else navigate(b.dataset.go,b.dataset.id||'');}
});
byId('convo').addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!byId('conversation-panel').hidden){e.preventDefault();e.stopPropagation();collapseChat();}
});
document.addEventListener('pointerdown',e=>{
  if(!byId('convo').hidden&&!byId('conversation-panel').hidden&&!byId('convo').contains(e.target)){
    byId('conversation-panel').hidden=true;paintChat();
  }
});
async function verifySharedAnswer(hideUntilChecked=false){
  if(recipient.value!=='shelf'||byId('conversation-panel').hidden)return;
  if(checkingShelf&&!hideUntilChecked)return;
  const turns=shelfTurns.filter(turn=>turn.result?.refs.length);
  if(!turns.length)return;
  const check=++shelfCheck;checkingShelf=true;
  if(hideUntilChecked){for(const turn of turns)turn.checking=true;paintChat();}
  let visible=[];
  try{
    const rows=(await organizationRequest('/api/findings',null,deliveryScope())).items;
    if(Array.isArray(rows))visible=rows;
  }catch{}
  if(check!==shelfCheck)return;
  checkingShelf=false;
  for(const turn of turns){
    turn.checking=false;
    if(turn.result.refs.every(t=>visible.some(v=>v.topic===t.topic&&v.version===t.version&&v.source_states===t.source_states)))continue;
    turn.result=null;turn.status='当前来源已变化或无法确认，请重新查询。';
  }
  paintChat();
}
if(isLive||memberAtlas)setInterval(()=>{if(isLive)refreshRoom();verifySharedAnswer();},3500);

