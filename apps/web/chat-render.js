const paintChat=(()=>{
  function bubble(role,label,body,actions='',at=null){
    return {role:'waveacross-turn',kind:role,label,time:at?stamp(at):'',body,actions};
  }
  const statusMessage=text=>({role:'waveacross-status',text});
  function shelfMessages(turn){
    const question=bubble('user','我',turn.q);
    if(!turn.result||turn.checking){
      return [question,statusMessage(turn.checking?'正在核对引用权限…':turn.status)];
    }
    const result=turn.result;
    let body=markdownText(result.answer);
    const quotes=t=>(t.evidence||[]).map(s=>s.share_status==='withheld'?'<p>'+esc(s.name)+'</p>':
      '<blockquote class="reply-quote">'+esc(s.excerpt)+'<small>'+
      [s.name,s.locator,sourceStatusLabel(s.source_status)].filter(Boolean).map(esc).join(' · ')+'</small></blockquote>').join('');
    const fields=t=>'<p><strong>已共享判断</strong> '+esc(t.finding)+'</p>'+
      (t.conditions?'<p><strong>适用条件</strong> '+esc(t.conditions)+'</p>':'')+
      (t.plan_status?'<p>'+esc(t.plan_status)+'</p>':t.next?'<p><strong>下一次验证</strong> '+esc(t.next)+'</p>':'');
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
    return [question,bubble('assistant',speaker,body,
      sources?'<small class="answer-sources">引用的组织判断</small>'+sources:mapSearch)];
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
  function paintChat(force=false,keepPosition=false){
    syncConversationScope();composerState();syncCallCards();
    const room=recipient.value==='room', scope=deliveryScope(), opened=!byId('conversation-panel').hidden;
    byId('expand-chat').setAttribute('aria-expanded',String(opened));
    byId('expand-chat').setAttribute('aria-label',opened?'收起对话':'展开对话');
    byId('expand-chat').title=opened?'收起对话':'展开对话';
    byId('chat-answer-method').hidden=room||!!window.WAVEACROSS_GOVERNED_MAP;
    byId('chat-connect-source').hidden=room||!scope||!(memberAtlas?parent.WaveOfficial:liveConfig?.personalSources);
    const pi=window.WaveMemberPi;
    pi?.sync(opened&&!document.hidden&&!page());
    showIncoming();renderReplyContext();
    if(window.WAVEACROSS_GOVERNED_MAP&&(!opened||document.hidden||page())){
      WaveChat.render(transcript,[]);
      byId('quick-actions').replaceChildren();
      return;
    }
    if(!opened)return;
    const offset=transcript.scrollTop;
    const near=transcript.scrollHeight-offset-transcript.clientHeight<45;
    const queryScope=state.org==='all'&&owner().orgs.length===1?owner().orgs[0]:state.org;
    const queryTitle=queryScope==='all'?'查询已加入的组织':'问'+(orgs[queryScope]||'我的工作区');
    byId('conversation-title').textContent=room?orgs[scope]+' · 讨论室':queryTitle;
    byId('conversation-description').textContent=room?'发言对本组织成员和获准 Agent 可见':window.WAVEACROSS_GOVERNED_MAP?(pi?.available?'本地模型和检索 · 仅自己可见':'共享资料检索 · 仅自己可见'):'本机检索 · 仅自己可见';
    let messages;
    if(window.WAVEACROSS_GOVERNED_MAP && parent.memberPiModel?.personal)
      byId('conversation-description').textContent='DeepSeek Flash · 个人密钥';
    if(pi?.active){
      byId('conversation-title').textContent=[orgs[pi.organization||queryScope],pi.topicTitle].filter(Boolean).join(' · ');
      byId('conversation-description').textContent=parent.memberPiModel?.personal?'DeepSeek Flash · 个人密钥':
        pi.evidenceOnly?'已发布资料 · 仅自己可见':'本地模型 · 仅自己可见';
      messages=pi.messages(bubble);
    }else if(recipient.value==='shelf'){
      byId('conversation-title').textContent=(orgs[scope]||'组织')+' · 共享判断';
      const engine=window.WaveAgentConnection?.label(scope)||(isLive?(liveConfig.model?'本机 Ollama':'组织检索'):'组织默认');
      byId('conversation-description').textContent=engine+' · 仅自己可见';
      messages=shelfTurns.flatMap(shelfMessages);
      if(!messages.length)messages.push(statusMessage('输入研究问题，查询组织已发布的判断和出处。'));
    }else if(room){
      messages=roomRows.filter(m=>(m.scope||'lab')===scope).map(m=>bubble('member',(m.kind==='agent'?'外部 Agent · ':'成员 · ')+m.name,
        (m.reply_to?'<blockquote class="reply-quote">'+(m.nomination?'提议复核 · ':'回复 ')+esc(m.reply_name)+'<small>'+esc(m.reply_excerpt)+'</small></blockquote>':'')+esc(m.body).replace(/\n/g,'<br>'),
        messageFindingLinks(m)+
        '<div class="msg-tools"><button data-reply="'+esc(m.id)+'">回复</button>'+(memberAtlas?(!m.nomination?'<button data-nominate="'+esc(m.id)+'">提议复核</button>':''):'<button data-capture="'+esc(m.id)+'">归入议题</button>')+'</div>',m.at));
      const status=draftsByAudience.pending?.error||roomFailure;
      if(status||roomSending)messages.push(statusMessage(roomSending?'正在发送到组织讨论室…':status));
      if(!messages.length)messages.push(statusMessage('还没有发言。'));
    }else{
      messages=privateHistory().flatMap(e=>[
        bubble('user','我',e.question),
        bubble('assistant',window.WAVEACROSS_GOVERNED_MAP?'地图检索':'本机检索',responseFor(e))
      ]);
      if(!messages.length){
        const hasRecords=atlasIndexForScope().rows.some(row=>row.pub<=NOW)||allTopics().length>0||(memberAtlas&&memberFindings().length>0);
        messages.push({role:'waveacross-start',text:emptyPrivateChat(hasRecords),sources:!hasRecords&&!window.WAVEACROSS_GOVERNED_MAP});
      }
    }
    WaveChat.render(transcript,messages)?.then(current=>{
      if(!current||byId('conversation-panel').hidden)return;
      if(topicReturn){
        if(!page())restoreTopicEvent(transcript);
      }else if(keepPosition){
        // Lit replaces the expanded card body before inserting the next page.
        // Preserve the reader's position through both the pending and ready states.
        transcript.scrollTop=offset;
      }else if(near||force){
        const lastAnswer=transcript.querySelector('vaadin-message[data-chat-role="assistant"]:last-child');
        // A standalone evidence card can fit while its container padding still overflows.
        if(lastAnswer&&messages.length===1)transcript.scrollTop=0;
        else if(lastAnswer&&lastAnswer.offsetHeight>transcript.clientHeight){
          transcript.scrollTop+=lastAnswer.getBoundingClientRect().top-transcript.getBoundingClientRect().top-12;
        }else transcript.scrollTop=transcript.scrollHeight;
      }
    });
    const obj=refObject(contextRef);
    let shortcuts='';
    if(recipient.value==='private'&&!pi?.active){
      if(obj)shortcuts='<button data-clear-context aria-label="移除当前上下文">接续提问 · '+esc(obj.title||obj.name)+' <span aria-hidden="true">×</span></button>';
      if(window.WAVEACROSS_GOVERNED_MAP&&!memberQueryLoading()){
        const due=memberReminderCount(),last=privateHistory().at(-1),list=last?.list;
        if(!obj){
          const findings=memberFindings();
          for(const [key,question,label] of [['challenges','新反例','条新反例'],['comparisons','核对条件','条条件差异']]){
            if(list===key)continue;
            const n=findings.reduce((count,f)=>count+(f[key]?.length||0),0);
            if(n)shortcuts+='<button data-question="'+question+'">'+n+' '+label+'</button>';
          }
          if(list!=='recording-actions'&&meetingSuggestions().length)
            shortcuts+='<button data-question="会后跟进">会后跟进</button>';
          const people=contactShortcut(findings,last);
          if(people)shortcuts+='<button data-question="谁愿意交流">'+people+'</button>';
        }
        if(list!=='reminders'&&(due||memberReminders().length))
          shortcuts+='<button data-question="我的提醒">'+(due?due+' 项待跟进':'我的提醒')+'</button>';
      }
    }
    if(byId('quick-actions').innerHTML!==shortcuts)byId('quick-actions').innerHTML=shortcuts;
  }
  return paintChat;
})();
