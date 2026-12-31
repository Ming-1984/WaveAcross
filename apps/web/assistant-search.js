// Match AI as a whole token in Chinese and English questions. Longer
// fragments can still suggest candidates without counting as a named topic.
function searchIncludes(text,term,title=false){
  if(!term||!text.includes(term))return false;
  if((!title&&term.length>2)||!/^[a-z0-9]+$/.test(term))return true;
  return text.match(/[a-z0-9]+/g).includes(term);
}
function searchTerms(q){
    const terms=(q.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g)||[]).flatMap(s=>/[\u3400-\u9fff]/.test(s)&&s.length>2?[s,...Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2))]:[s]);
    return [...new Set(terms)].slice(0,24);
}
const {markdownText}=WaveChat;
const {goButton,refObject,interpret,memberShortcut,memberFindingButton,responseFor}=(()=>{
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
    if(ref.type==='member-finding')return markdownText(item.finding)+memberFindingButton(item)+followupButton(item);
    if(memberAtlas&&ref.type==='archive-source'){
      return '<button type="button" class="conv-link" data-open-message="'+esc(item.sourceId)+'">'+esc(item.title)+' <span aria-hidden="true">›</span></button><blockquote>'+esc(item.body.slice(0,280))+'</blockquote>';
    }
    if(ref.type==='archive-source')return goButton('archive-source',item.title,item.id)+'<p>'+esc(eventClock(item))+'</p><blockquote>'+esc(item.body.slice(0,280))+'</blockquote>';
    if(ref.type==='meeting'){
      const topic=item.topic&&canTopic(item.topic)?goButton('topic',datasets[item.topic].title,item.topic):'';
      if(item.recordingId&&item.card)return goButton('preview',item.title,item.id)+meetingSummary(item);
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
    const needles=searchTerms(q),lower=q.toLowerCase();
    const best=[];let highest=0;
    function consider(type,id,title,source,scope){
      const text=source.toLowerCase();
      const exact=lower===title.toLowerCase();
      const score=(exact?1000:searchIncludes(lower,title.toLowerCase(),true)?100:0)+needles.reduce((n,t)=>n+Number(searchIncludes(text,t)),0);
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
  // Existing navigation and consent shortcuts never need model inference.
  function memberShortcut(question,pi=false){
    if(governedMap&&question==='核对条件')return {list:'comparisons'};
    if(governedMap&&/^(?:新反例|我的反例|查看反例|有哪些新反例|有新反例吗|我的验证)[？?。]?$/.test(question))
      return {list:'challenges'};
    if(governedMap&&/^(我的提醒|查看提醒|待跟进|提醒我跟进)[？?。]?$/.test(question)){
      if(!question.startsWith('提醒我'))return {list:'reminders'};
      return window.WaveMemberPi?.topicTitle ? null : {list:'schedule'};
    }
    if(governedMap&&/^(?:哪些会议需要跟进|会后跟进|会议待办|会议跟进|最近的?会议有哪些待办|会议下一步)[？?。]?$/.test(question))
      return {list:'recording-actions'};
    const contact=contactIntent(question,pi);if(contact)return contact;
    const brief=briefIntent(question);if(brief)return brief;
    if(/^(发起|安排|创建).*(会议|讨论)/.test(question))return window.WAVEACROSS_GOVERNED_MAP?{newCall:true}:{route:'create'};
    if(question==='查看会议')return {list:'meetings'};
  }
  function interpret(question){
    if(memberAtlas){
      const jump=memberShortcut(question);if(jump)return jump;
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
  function memberFindingButton(f,label,includeEvents=true){
    return '<button type="button" class="conv-link" data-open-finding="'+esc(f.topic)+'" data-version="'+esc(f.version)+'" data-scope="'+esc(f.scope)+'">'+esc(typeof label==='string'?label:orgs[f.scope]+' · '+f.title+' · v'+f.version)+' <span aria-hidden="true">›</span></button>'+(includeEvents===false?'':topicMapLinks(f));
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
    if(entry.list==='contacts')return contactResponse(entry);
    if(entry.list==='challenges'||entry.list==='comparisons'){
      const comparison=entry.list==='comparisons';
      const rows=reviewRows(memberFindings(),entry.list);
      const shown=entry.shown||6;
      if(!rows.length)return comparison?'当前没有待核对的条件差异。':'当前范围内没有待查看的已复核反例。';
      const lead=comparison?'新记录的测试条件不同，原判断仍保留。':'你参与验证的议题有新反例。';
      return lead+rows.slice(0,shown).map(({f,ref})=>{
        const m=topicEvents(f).find(item=>challengeMatches(ref,item));
        return challengeLink(f,ref,orgs[f.scope]+' · '+f.title+' · v'+f.version+(comparison?' · 核对条件':' · 查看反例'))+
          (m?topicEventButton(f,m):'');
      }).join('')+(rows.length>shown?'<button type="button" class="conv-link" data-more-reminders="'+privateHistory().indexOf(entry)+'">查看更多</button>':'');
    }
    if(entry.list==='recording-actions'){
      if(callCards.loading)return '正在核对会议原文…';
      const limit=entry.shown||6,shown=Math.min(limit,callCards.visible||limit),rows=meetingSuggestions(shown);
      const warning=callCards.error?'站内会议暂时无法读取。':'';
      if(!rows.length)return warning||'当前范围内没有可查看的会后跟进建议。';
      return 'AI 摘自会议记录'+rows.slice(0,shown).map(m=>
        goButton('preview',orgs[m.org[0]]+' · '+m.platform+' · '+m.title,m.id)+meetingSummary(m,'actions')).join('')+warning+
        (shown<limit?'<p role="status">正在读取更多会议…</p>':rows.length>shown?'<button type="button" class="conv-link" data-more-reminders="'+privateHistory().indexOf(entry)+'">查看更多</button>':'');
    }
    if(entry.list==='reminders'||entry.list==='schedule'){
      if(!window.WAVEACROSS_GOVERNED_MAP)return '';
      const rows=(entry.list==='schedule'?memberFindings():memberReminders())
        .sort((a,b)=>(a.followup?.at||'~').localeCompare(b.followup?.at||'~'));
      if(!rows.length)return entry.list==='schedule'?'当前没有可跟进的议题。':'当前范围内没有个人提醒。';
      const shown=entry.shown||6;
      return rows.slice(0,shown).map(item=>{
        if(!item.callId&&!item.recordingId)return memberFindingButton(item)+followupButton(item);
        const date=item.followup.when||item.followup.at;
        const label=item.request&&parent.memberOrganizations?.length===1?item.title:orgs[item.scope]+' · '+item.title;
        const when=(item.followup.ready?'待跟进 · ':'')+date;
        const meta=item.request?'<small>'+esc(when)+' ›</small>':' · '+esc(when)+' ›';
        return '<a class="conv-link meeting-reminder" target="_parent" href="'+esc(item.href)+'">'+esc(label)+meta+'</a>';
      }).join('')+
        (rows.length>shown?'<button type="button" class="conv-link" data-more-reminders="'+privateHistory().indexOf(entry)+'">查看更多</button>':'');
    }
    if(entry.briefId)return briefMarkup(entry);
    if(entry.newCall){
      const scope=parent.memberOrganizations?.length===1?parent.memberOrganizations[0].id:'';
      return '<a class="conv-link" target="_parent" href="/my/waveacross/meetings?new=1'+
        (scope?'&amp;org='+encodeURIComponent(scope):'')+'">'+(scope?'发起站内会议':'选择组织并发起会议')+' ›</a>';
    }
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
  return {goButton,refObject,interpret,memberShortcut,memberFindingButton,responseFor};
})();
