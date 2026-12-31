/* A member brief is scoped to one published topic. Only its active turn holds source text. */
let activeBrief=null,briefSequence=0;
function briefIntent(question){
  if(!window.WAVEACROSS_GOVERNED_MAP)return null;
  const topics=memberFindings();
  const named=topics.filter(t=>t.title&&question.includes(t.title));
  // A title such as “上周样机复盘” supplies context, not a request for a digest.
  const request=named.sort((a,b)=>b.title.length-a.title.length)
    .reduce((text,t)=>text.replaceAll(t.title,' '),question);
  if(!/变化|改变|变更|进展|复盘|总结|小结|周报|回顾/.test(request))return null;
  const period=/上周|上一周|上星期/.test(request)?'last-week':/本周|这周|本星期|这星期/.test(request)?'this-week':'recent';
  let choices=named.length?named:topics;
  let useContext=false;
  if(!named.length&&contextRef&&/这(?:个|项|场)|该议题|它/.test(question)){
    const obj=refObject(contextRef);
    const context=topics.find(t=>contextRef.type==='member-finding'?t.topic===contextRef.id&&t.scope===contextRef.scope:
      contextRef.type==='meeting'&&t.topic===(obj?.catalogTopic||obj?.topic)&&obj?.org.includes(t.scope));
    if(context){choices=[context];useContext=true;}
  }
  const refs=choices.slice(0,8).map(({topic,scope})=>({type:'member-finding',id:topic,scope}));
  const generic=/^(请|帮我|总结|一下|最近|七天|这|个|该|议题|判断|上周|本周|有|什么|哪些|变化|进展|的|了|[？?\s])+$/u.test(question);
  return {briefId:++briefSequence,period,refs,moreChoices:choices.length>refs.length,
    auto:refs.length===1&&(named.length>0||generic||useContext)};
}
function briefEndpoint(ref){
  const org=ref.scope.slice('group:'.length);
  return '/my/waveacross/map/'+encodeURIComponent(org)+'/digest/'+encodeURIComponent(ref.id);
}
function briefVersion(ref,record,label){
  return memberFindingButton({scope:ref.scope,topic:ref.id,title:record.title,version:record.version},label,false);
}
function briefMarkup(entry){
  const active=activeBrief?.entry===entry?activeBrief:null;
  if(!active){
    const refs=entry.refs.filter(ref=>refObject(ref));
    if(!refs.length)return '当前组织范围没有可查看的已发布议题。';
    return (refs.length===1?'查看议题的已发布版本。':'选择要比较的组织和议题。')+refs.map(ref=>{
      const f=refObject(ref);
      return '<button type="button" class="conv-link" data-brief-turn="'+entry.briefId+'" data-brief-choice="'+entry.refs.indexOf(ref)+'">'+esc(orgs[ref.scope]+' · '+f.title)+'</button>';
    }).join('')+(entry.moreChoices?'<small>输入议题名称可以查找其他议题。</small>':'');
  }
  const {data,ref}=active;
  if(!data)return '<p role="status">'+esc(active.error||'正在核对共享记录…')+'</p>'+(active.error?'<button data-brief-retry>重新读取</button>':'');
  const records=data.records,period=entry.period==='last-week'?'上周':entry.period==='this-week'?'本周':'近七天';
  let html='<p><strong>'+esc(orgs[ref.scope]+' · '+refObject(ref)?.title)+'</strong><br><small>'+esc(period+' · '+data.range_label)+'</small></p>';
  if(active.answer){
    html+='<strong>AI 摘要</strong>';
    for(const p of active.answer.passages){
      const r=records.find(record=>record.version===p.version);
      if(!r)continue;
      const e=p.kind==='共享摘录'&&r.evidence.find(item=>item.excerpt===p.text);
      const label=e?[e.name,e.locator].filter(Boolean).join(' · '):(r===records.at(-1)?'期末':'此前')+p.kind;
      html+='<blockquote>'+esc(p.text)+briefVersion(ref,r,label+' · v'+r.version)+'</blockquote>';
    }
  }else if(active.generating)html+='<p role="status">正在用本地模型归纳…</p>';
  else if(active.modelFailed)html+='<p>模型未能生成有引用的摘要。<button data-brief-generate>重试</button></p>';
  if(!records.length)html+='<p>所选时段没有发布新判断。</p>';
  if(data.clipped)html+='<p>显示本期最近六次发布。</p>';
  const latest=records.at(-1);
  const topic=refObject(ref);
  const ids=new Set(data.meetings.map(m=>m.call?'call-'+m.call:m.recording?'recording-'+m.recording:'org-meeting-'+m.id));
  const meetings=topic?topicEvents(topic).filter(m=>ids.has(m.id)):[];
  if(latest){
    const shown=new Set(active.answer?.passages.filter(p=>p.version===latest.version).map(p=>p.text));
    if(!shown.has(latest.finding))html+='<p><strong>期末判断</strong></p>'+markdownText(latest.finding);
    if(latest.change&&!shown.has(latest.change))html+='<p>变更说明 · '+esc(latest.change)+'</p>';
    if(latest.conditions)html+='<p>适用条件 · '+esc(latest.conditions)+'</p>';
    if(latest.plan_status)html+='<p>'+esc(latest.plan_status)+'</p>';
    else if(latest.next)html+='<p>下一步验证 · '+esc(latest.next)+'</p>';
  }
  if(meetings.length){
    if(meetings.length>1)html+='<p>同期关联会议'+(data.more_meetings?'（最近八场）':'')+'</p>';
    for(const m of meetings)html+=topicEventButton(topic,m);
  }
  if(latest){
    html+=briefVersion(ref,latest);
    if(topic?.version===latest.version)html+=followupButton(topic);
    const dateFormat=new Intl.DateTimeFormat('zh-CN',{timeZone:data.timezone,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    html+='<details class="brief-history"><summary>版本与出处 · '+records.length+'</summary>';
    for(const r of [...records].reverse()){
      html+='<section><small>'+esc((r.baseline?'此前判断':'本期发布')+' · '+dateFormat.format(new Date(r.at)))+'</small>';
      if(r!==latest)html+=markdownText(r.finding);
      for(const e of r.evidence)html+='<blockquote>'+esc(e.excerpt)+'<small>'+esc([e.name,e.locator].filter(Boolean).join(' · '))+'</small></blockquote>';
      html+=briefVersion(ref,r)+'</section>';
    }
    html+='</details>';
  }
  return html;
}
async function readBrief(active,generate=false){
  if(active!==activeBrief||active.reading||document.hidden)return;
  active.reading=true;
  try{
    const response=await fetch(active.url+'?period='+active.entry.period,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error();
    const data=await response.json();
    if(active!==activeBrief||document.hidden)return;
    const signature=JSON.stringify(data);
    if(active.signature!==signature){active.answer=null;active.modelFailed=false;active.signature=signature;}
    active.data=data;active.checkedAt=Date.now();active.error='';paintChat();
    if(generate&&data.can_generate&&data.records.length)void generateBrief(active);
  }catch{
    if(active===activeBrief){active.data=null;active.answer=null;active.error='暂时无法读取这个议题，或共享范围已变化。';paintChat();}
  }finally{active.reading=false;}
}
async function generateBrief(active){
  if(active!==activeBrief||!active.data||active.generating)return;
  active.generating=true;active.modelFailed=false;paintChat();
  const {can_generate,...basis}=active.data;
  const signature=active.signature;
  try{
    const body=new URLSearchParams({period:active.entry.period,csrf_token:parent.document.getElementById('governed-atlas').dataset.csrf});
    const response=await fetch(active.url+'/generate',{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(50000)});
    if(active!==activeBrief||document.hidden)return;
    if(!response.ok){active.data=null;throw Error();}
    const result=await response.json();
    if(active!==activeBrief||document.hidden)return;
    if(!active.data||JSON.stringify(basis)!==JSON.stringify(result.basis)||active.signature!==signature){
      active.data=null;throw Error();
    }
    active.answer=result.answer;active.modelFailed=!result.answer;
  }catch{active.modelFailed=true;if(!active.data)active.error='共享记录已变化或暂不可读，请重新读取。';}
  finally{active.generating=false;if(active===activeBrief)paintChat();}
}
function recheckBriefOnOpen(invalidate=false){
  if(!activeBrief||byId('conversation-panel').hidden)return;
  if(invalidate){
    const {entry,ref,url}=activeBrief;
    activeBrief={entry,ref,url};
    paintChat();
  }else if(activeBrief.reading||Date.now()-(activeBrief.checkedAt||0)<8000)return;
  activeBrief.data=null;activeBrief.answer=null;
  readBrief(activeBrief);
}
function startBrief(entry,ref){
  if(!refObject(ref))return;
  contextRef=ref;
  activeBrief={entry,ref,url:briefEndpoint(ref)};
  readBrief(activeBrief,true);
}
function briefClick(button){
  if(button.hasAttribute('data-brief-turn')){
    const entry=privateHistory().find(e=>e.briefId===Number(button.dataset.briefTurn));
    const ref=entry?.refs[Number(button.dataset.briefChoice)];
    if(ref)startBrief(entry,ref);
  }else if(activeBrief){
    if(button.hasAttribute('data-brief-retry'))readBrief(activeBrief,true);
    if(button.hasAttribute('data-brief-generate'))generateBrief(activeBrief);
  }
}
function memberReminders(){
  const calls=(parent.memberCallReminders||[]).filter(item=>inScope([item.scope]));
  return memberFindings().filter(item=>item.followup).concat(calls);
}
function memberReminderCount(){
  return memberReminders().filter(item=>item.followup.ready).length;
}
function meetingSummary(meeting,view="chat",link=""){
  if(!governedMap)return '';
  const {callId,recordingId}=meeting,scope=meeting.org[0];
  const card=callId?callCards.rows.get(callId):meeting.card;
  if(!card&&!callId)return '';
  const lines=callId?null:meeting.body.split('\n');
  const action=callId?card?.action:lines[card.follow]?.trim();
  function excerpt(text,index,line){
    const task=index===null;
    const value=task?'<strong>'+(card.hasReply?'核对回复':'建议跟进')+'</strong> · '+esc(text):esc(text.slice(0,120))+(text.length>120?'…':'');
    const source=task?card.sources?.action:card.sources?.points?.[index];
    const href=callId?source?.href:meeting.original;
    if(view!=='preview'||!href?.startsWith('/my/waveacross/'))return '<p>'+value+'</p>';
    const url=callId?href:href+'&line='+(line+1)+'#line-'+(line+1);
    const context=source?.reply?'<small>回复「'+esc(source.reply)+'」</small>':'';
    return '<a class="recap-source" target="_parent" href="'+esc(url)+'"><span>'+context+value+
      '</span><span>'+(callId?'原文':'第 '+(line+1)+' 行')+' ›</span></a>';
  }
  const points=view==='actions'?'':(card?.points||[]).map((point,index)=>
    excerpt(callId?point:lines[point]?.trim()||'',index,point)).join('');
  const reminders=(parent.memberCallReminders||[]).filter(r=>r.scope===scope&&
    (callId?r.callId===callId:r.recordingId===recordingId));
  const reminder=reminders.find(r=>!r.request);
  const button=followupButton({scope,callId,recordingId,version:callId?card?.version||'':meeting.edit,followup:reminder?.followup,hasRequests:reminders.some(r=>r.request)});
  const follow=action?excerpt(action,null,card.follow):'';
  if(view==='actions')return follow+button;
  if(view==='preview')return '<div class="recording-summary">'+points+follow+
    '<div class="recording-controls">'+button+link+'</div></div>';
  return '<section class="meeting-finding"><h2>AI 摘自共享纪要</h2>'+points+follow+button+'</section>';
}
function meetingSuggestions(limit=6){
  const rows=recordingSuggestions().slice(0,limit+1);
  for(const card of callCards.rows.values()){
    const meeting=getMeeting('call-'+card.id);
    if(card.action&&meeting?.closed&&meeting.org[0]===card.scope&&inScope(meeting.org))rows.push(meeting);
  }
  return rows.sort((a,b)=>b.start-a.start);
}
function recordingSuggestions(){
  if(!window.WAVEACROSS_GOVERNED_MAP)return [];
  const index=atlasIndexForScope();
  if(index.suggestionTime!==NOW){
    index.suggestionTime=NOW;
    index.suggestions=index.rows.filter(m=>m.recordingId&&Number.isInteger(m.card?.follow)&&m.pub<=NOW)
      .sort((a,b)=>b.start-a.start||b.recordingId-a.recordingId);
  }
  return index.suggestions;
}
const reminderDelays={hour:'1 小时',day:'24 小时',week:'7 天'};
function followupButton(item,chooseTime=false,comparing=false){
  if(!window.WAVEACROSS_GOVERNED_MAP||!parent.setMemberFollowup)return '';
  const due=item.followup;
  const target=item.callId?' data-call-reminder="'+esc(item.callId)+'"':item.recordingId?' data-recording-reminder="'+esc(item.recordingId)+'"':'';
  const action=(delay,label)=>'<button type="button" class="conv-link"'+target+' data-followup="'+esc(item.topic||'')+'" data-scope="'+esc(item.scope)+
    '" data-version="'+esc(item.version)+'" data-remind="'+delay+'">'+esc(label)+'</button>';
  if(due){
    const status=due.after_version
      ? (due.ready?'新版已发布 · '+due.when:'等待新版发布')
      : (chooseTime?(due.ready?'已到提醒时间':'已设提醒'):(due.ready?'待跟进':'个人提醒'))+' · '+(due.when||due.at);
    if(comparing && due.after_version && due.ready)return action('clear','清除提醒');
    if(due.after_version && due.ready && parent.readMemberEvidence){
      const compare='<button type="button" class="conv-link" data-pi-revision="'+esc(due.after_version)+
        '" data-topic="'+esc(item.topic)+'" data-scope="'+esc(item.scope)+'" data-version="'+esc(item.version)+
        '">查看变化 · v'+esc(due.after_version)+' → v'+esc(item.version)+'</button>';
      return '<div class="pi-reminder"><small>'+esc(status)+'</small>'+compare+action('clear','清除提醒')+'</div>';
    }
    if(chooseTime)return '<div class="pi-reminder"><span>'+esc(status)+'</span>'+action('clear','取消提醒')+'</div>';
    return action('clear',(item.hasRequests?'整场会议 · ':'')+status+' · 取消提醒');
  }
  if(!chooseTime)return item.plan_status?'':action('day',item.hasRequests?'24 小时后提醒我回顾整场会议':'24 小时后在站内提醒我');
  return '<div class="pi-reminder" role="group" aria-label="设置个人提醒"><small>在站内提醒我</small>'+
    Object.entries(reminderDelays).map(([delay,time])=>action(delay,time+'后')).join('')+
    (item.canFollowRevision?action('revision','新版发布时'):'')+'</div>';
}
if(window.WAVEACROSS_GOVERNED_MAP){
  document.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-followup]');
    if(!button||button.disabled)return;
    const {scope,followup,version,remind}=button.dataset;
    const controls=button.closest('.pi-reminder')?.querySelectorAll('button')||[button];
    controls.forEach(el=>el.disabled=true);
    try{
      if(button.dataset.callReminder)
        await parent.setCallFollowup(scope,Number(button.dataset.callReminder),version,remind);
      else if(button.dataset.recordingReminder)
        await parent.setRecordingFollowup(scope,Number(button.dataset.recordingReminder),Number(version),remind);
      else await parent.setMemberFollowup(scope,followup,Number(version),remind);
      toast(remind==='clear'?'已取消个人提醒':remind==='revision'?'新版发布时会提醒你':'已设为 '+reminderDelays[remind]+'后提醒');
    }catch{if(button.dataset.callReminder)syncCallCards('invalidate');toast('未确认保存结果，请重新查看「我的提醒」。');}
    finally{controls.forEach(el=>el.disabled=false);}
  });
  setInterval(()=>{if(activeBrief&&!byId('conversation-panel').hidden)readBrief(activeBrief);},8000);
  document.addEventListener('visibilitychange',()=>{
    if(!activeBrief)return;
    if(document.hidden){
      const {entry,ref,url}=activeBrief;
      activeBrief={entry,ref,url};paintChat();
    }else readBrief(activeBrief);
  });
}
