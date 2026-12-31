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
let shelfBusy=false,shelfSeq=0,shelfCheck=0,checkingShelf=false;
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
  shelfSeq++;shelfCheck++;checkingShelf=false;shelfBusy=false;shelfTurns.length=0;
  recipient.value=previousAudience='private';utterance.value=draftsByAudience.private;
  byId('conversation-panel').hidden=true;window.WaveAgentConnection?.reset();resetComposerModes();applyAudience();renderReplyContext();
  WaveChat.render(transcript,[]);byId('quick-actions').replaceChildren();byId('expand-chat').setAttribute('aria-expanded','false');
}
function memberQueryLoading(){
  return window.WAVEACROSS_GOVERNED_MAP&&(!catalogAvailable||!parent.memberMapFindingsReady);
}
function composerState(){
  const room=recipient.value==='room',shelf=recipient.value==='shelf';
  const loading=memberQueryLoading();
  const busy=loading||window.WaveMemberPi?.busy||(room&&roomSending)||(shelf&&shelfBusy);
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
function privateHistory(){
  mine().conversations ||= {};
  return mine().conversations[state.org] ||= [];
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
async function sendQuestion(question,lookup=false){
  if(!question.trim()||memberQueryLoading())return;
  const shortcut=memberAtlas&&memberShortcut(question,!lookup&&window.WaveMemberPi?.available);
  if(!lookup&&!shortcut&&window.WaveMemberPi?.available){expandChat();return window.WaveMemberPi.ask(question);}
  window.WaveMemberPi?.clear();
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
    const answer=shortcut||interpret(question);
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
  if(b.hasAttribute('data-pi-retry')){window.WaveMemberPi?.retry();return;}
  if(b.matches('[data-topic-event],[data-event-page]')){openTopicEvent(b);return;}
  if(b.hasAttribute('data-change-match')){contactMatches.delete(privateHistory()[Number(b.dataset.changeMatch)]);paintChat(true);return;}
  if(b.hasAttribute('data-match-turn')){matchContactTopic(b);return;}
  if(b.matches('[data-brief-turn],[data-brief-retry],[data-brief-generate]')){briefClick(b);return;}
  if(b.hasAttribute('data-more-reminders')){
    const entry=privateHistory()[Number(b.dataset.moreReminders)];
    if(entry){entry.shown=(entry.shown||6)+6;paintChat(false,true);}
    return;
  }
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
  if(b.hasAttribute('data-question'))sendQuestion(b.dataset.question,true);
  if(memberAtlas&&b.hasAttribute('data-open-finding'))parent.openMemberTopic(b.dataset.openFinding,b.dataset.scope,Number(b.dataset.version));
  if(memberAtlas&&b.hasAttribute('data-open-message')){
    if(governedMap)openAtlasItem('room-note:'+b.dataset.openMessage);
    else parent.openMemberMessage(b.dataset.openMessage);
  }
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
  // Looking up an event does not end the active member conversation.
  if(window.WAVEACROSS_GOVERNED_MAP&&byId('find-area').contains(e.target))return;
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
