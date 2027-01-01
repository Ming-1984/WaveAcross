/* The private map assistant searches readable topics before considering availability. */
// Keep only scoped references in memory for the lifetime of each chat turn.
const contactMatches=new WeakMap();

function contactIntent(question,pi=false){
  if(!governedMap)return null;
  if(/^(交流邀请|我的交流)[？?。]?$/.test(question))return {list:'contacts'};
  // Inside an active Pi thread, even a short question refers to the pinned topic.
  if(pi&&window.WaveMemberPi.topicTitle)return null;
  if(/^(谁愿意交流|找人讨论|谁想一起讨论)[？?。]?$/.test(question))return {list:'contacts'};
  if(pi)return null;
  if(/谁(能|可以|愿意|有兴趣|想|在研究)|找(个?人|同伴|成员|.{1,24}聊)|约个?人|有(没有|没)人|想(和|跟).{0,16}(聊|交流|讨论)|\bwho (can|could|wants)\b/i.test(question))
    return {list:'contacts',byQuestion:true};
  return null;
}

function findingUrl(f){
  return '/my/waveacross/research/'+encodeURIComponent(f.scope.slice(6))+'/'+
    encodeURIComponent(f.topic)+'?version='+Number(f.version);
}

function contactUrl(f,meeting){
  return findingUrl(f)+'&people=1'+(meeting?'&meeting='+Number(meeting):'')+'#contacts';
}

function contactStatus(f){
  const c=f.contact||{};
  return [c.incoming&&c.incoming+' 个邀请待回应',c.outgoing&&c.outgoing+' 个邀请已发出',c.accepted&&c.accepted+' 个邀请已接受',
    c.available&&c.available+' 人愿意交流',!c.available&&!c.incoming&&!c.outgoing&&!c.accepted&&c.mine&&'你已开放交流'].filter(Boolean).join(' · ');
}

function contactShortcut(findings,last){
  if(last?.list==='contacts'&&!last.byQuestion)return '';
  const active=findings.filter(f=>f.contact&&contactStatus(f));
  const incoming=active.reduce((n,f)=>n+(f.contact.incoming||0),0);
  if(incoming)return incoming+' 个邀请待回应';
  if(active.some(f=>f.contact.outgoing||f.contact.accepted))return '我的交流';
  if(last?.list==='contacts')return '';
  // A visible source already leads to its willing author or reviewer.
  const key=last?.list;
  const covered=new Set();
  if(key==='challenges'||key==='comparisons'){
    for(const {f,ref} of reviewRows(findings,key).slice(0,last.shown||6))
      if(ref.canDiscuss||ref.reviewerAvailable)covered.add(f);
  }
  if(active.some(f=>f.contact.available&&!covered.has(f)))return '找人讨论';
  if(active.some(f=>f.contact.mine&&!covered.has(f)))return '我的交流';
  return '';
}

function contactLink(f,reason=false,showStatus=true){
  const url=contactUrl(f),status=contactStatus(f);
  const basis=reason?'<div>'+esc((f.finding||'').slice(0,96))+'</div>':'';
  return '<a class="conv-link" data-contacts="" aria-haspopup="dialog" target="_parent" href="'+esc(url)+'">'+esc(orgs[f.scope]+' · '+f.title)+' ›</a>'+
    basis+(showStatus?'<small>'+esc(status||'暂无可邀请的成员 · 可在议题上开放交流')+'</small>':'')+topicMapLinks(f);
}

function contactBasis(scope){
  return JSON.stringify(memberFindings().filter(f=>f.scope===scope).map(f=>[f.topic,f.version]));
}

function contactResponse(entry){
  const pos=privateHistory().indexOf(entry),topics=memberFindings();
  const score=f=>f.contact?.incoming?5:f.contact?.accepted?4:f.contact?.outgoing?3:
    f.contact?.available?2:f.contact?.mine?1:0;
  let matches,html='',showStatus=!entry.byQuestion;
  if(!entry.byQuestion){
    matches=topics.filter(score).sort((a,b)=>score(b)-score(a));
    if(!matches.length)return '当前没有可联系的成员。打开一个议题，选择「我愿意交流」。';
  }else{
    const active=contactMatches.get(entry);
    const scope=active?.scope;
    const rows=scope?topics.filter(f=>f.scope===scope):topics;
    const counts=new Map();
    for(const f of topics)counts.set(f.scope,(counts.get(f.scope)||0)+1);
    const possible=[...counts.keys()].filter(s=>counts.get(s)>1);
    if(active){
      if(active.state==='loading')return '<p role="status">正在匹配「'+esc(orgs[scope])+'」的已发布议题…</p>';
      const current=active.basis===contactBasis(scope);
      const item=current&&rows.find(f=>f.topic===active.match?.topic&&f.version===active.match?.version);
      if(item)return '<strong>本地模型建议核对</strong>'+contactLink(item,true)+
        (possible.length>1?'<button class="conv-link" data-change-match="'+pos+'">换个组织</button>':'');
      const reason=!current||active.state==='changed'?'议题已更新，请重新选择。':
        active.state==='uncertain'?'没有明确的单一匹配，请核对原文。':'本地匹配暂不可用。';
      html+='<p role="status">'+esc(reason)+'</p>';
    }
    const question=entry.question.toLowerCase();
    const named=rows.filter(f=>searchIncludes(question,f.title.toLowerCase(),true));
    showStatus=named.length>0;
    const terms=searchTerms(entry.question);
    matches=named.length?named:rows.map(f=>{
      const text=[f.title,f.finding,f.conditions].join(' ').toLowerCase();
      return {f,hits:terms.filter(term=>searchIncludes(text,term)).length};
    }).filter(r=>r.hits).sort((a,b)=>b.hits-a.hits).map(r=>r.f);
    if(parent.matchMemberTopic&&possible.length&&entry.question.length<=360&&!named.length){
      const controls=possible.map(s=>
        '<button class="conv-link" data-match-turn="'+pos+'" data-match-scope="'+esc(s)+'">匹配 · '+esc(orgs[s])+' ›</button>').join('');
      const label='用本地模型匹配议题';
      html+=possible.length>3?'<details class="answer-finding"><summary>'+label+'</summary>'+controls+'</details>':
        '<small>'+label+'</small>'+controls;
    }
    if(!matches.length)return html+'未找到相同用词。可以换个关键词，或问「谁愿意交流」。';
    html+='<strong>'+(named.length?'提到的议题':'原文搜索结果')+'</strong>';
  }
  const shown=entry.shown||6;
  return html+matches.slice(0,shown).map(f=>contactLink(f,entry.byQuestion,showStatus)).join('')+
    (matches.length>shown?'<button type="button" class="conv-link" data-more-reminders="'+pos+'">查看更多</button>':'');
}

async function matchContactTopic(button){
  const scope=button.dataset.matchScope,entry=privateHistory()[Number(button.dataset.matchTurn)];
  if(!entry?.byQuestion||!memberFindings().some(f=>f.scope===scope))return;
  const active={scope,basis:contactBasis(scope),state:'loading'};
  contactMatches.set(entry,active);
  paintChat(true);
  try{
    const result=await parent.matchMemberTopic(scope,entry.question);
    active.state=result.state;
    active.match=result.match;
  }catch{active.state='unavailable';}
  if(contactMatches.get(entry)===active)paintChat(privateHistory().at(-1)===entry);
}
