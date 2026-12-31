// Odoo member map only. One Pi session per open topic. No transcripts in browser storage.
window.WaveMemberPi = (() => {
  let session = null;
  const method = byId('chat-answer-method');
  method.removeAttribute('data-chat-connection');
  let model = parent.memberPiModel;
  const defaultScope = byId('composer-scope');
  if (model) {
    const picker = document.createElement('button');
    picker.type = 'button';
    picker.id = 'composer-scope';
    picker.setAttribute('aria-haspopup','dialog');
    picker.title = '选择个人模型';
    picker.setAttribute('aria-label','选择个人模型');
    picker.onclick = () => model.open();
    defaultScope.replaceWith(picker);
  }
  function modelChanged(disabled = false) {
    if (disabled) {
      model = null;
      byId('composer-scope').replaceWith(defaultScope);
      toast('组织已停用个人模型。');
    }
    const selection = session?.selection, org = session?.scope;
    clear();
    if (selection && !page() && !byId('conversation-panel').hidden && scope()===org) {
      start(org,selection);
      void ask();
    } else paintChat(true);
  }
  const personal = new Map([['read_contacts','查看交流意愿'],['read_reminder','查看我的提醒']]);
  function scope() {
    const ids = owner().orgs;
    const id = state.org === 'all' ? (ids.length === 1 ? ids[0] : session?.scope) : state.org;
    return ids.includes(id) ? id : null;
  }
  function canAsk() {
    return !!(parent.askMemberPi && (!model || model.available) && scope() && (!session?.record || session.key));
  }
  function clear() {
    const old = session;
    session = null;
    old?.agent?.abort();
    old?.controller.abort();
  }
  function sync(visible) {
    const s = session;
    // Keep a completed turn while reading its map preview or another tab.
    // Collapsing it or switching scopes still forgets it.
    const inPreview = !document.hidden && !byId('conversation-panel').hidden &&
      ['activity','preview'].includes(page()?.type);
    // A search result can open the same meeting as a citation. Keep the turn
    // only for an event linked to this exact publication, never its rendered data.
    if (inPreview && s?.record && !s.pending && !s.preview && !s.jump && !s.adding &&
        !s.suspended && state.timeView==='days' && scope()===s.scope) {
      const {topic,version} = s.record;
      const ref = {id:page().id,scope:s.scope,topic,version,fromSearch:true};
      if (checkedEvent(ref,s.record)) {
        s.preview=ref;
        dropResult(s);
      }
    }
    const peeking = inPreview && s?.preview && page().id===s.preview.id;
    const park = document.hidden && s?.record && !s.pending && !s.preview && !s.jump &&
      !page() && !byId('conversation-panel').hidden;
    if (s && (scope()!==s.scope || (!visible && !peeking && !park))) clear();
    else if (park && !s.suspended) {
      // The host refreshes the directory on return, then calls recheck().
      // An earlier tool read cannot authorize the resumed conversation.
      s.suspended=true;
      s.adding=null;
      dropResult(s);
      s.controller.abort();
      s.controller=new AbortController();
    } else if (visible && s?.preview && !s.returning) {
      s.returning = true;
      void recheck();
    }
    // Refreshing the directory and rechecking evidence can finish in either order.
    if (session?.selection && session.failed && !session.record) {
      const {target,version,event} = session.selection;
      const ref = {scope:session.scope,topic:target,version:Number(version)};
      if (event.startsWith('revision/') ? !released(ref,event) : !topicEvents(ref).some(m=>eventId(m)===event)) {
        session.selection = session.failed = null;
        session.status = event.startsWith('revision/') ? '提醒已清除或版本已变化。' : '这条记录的议题关联已失效。';
      }
    }
    method.hidden = !session;
    const text = session?.pending ? '停止' : canAsk() ? '新对话' : '关闭依据';
    if (method.textContent !== text) method.textContent = text;
    method.title = text;
    const pi = canAsk();
    byId('composer-scope').textContent = model?.personal ? 'Flash' : pi ? 'Pi' : model ? '模型' : '私人查询';
    utterance.placeholder = !pi ? '找会议、查出处…' : session?.record ? '继续追问这个议题…' : '问议题、查会议和出处…';
  }
  method.addEventListener('click', () => {
    if (session?.pending) {
      const s = session;
      if (s.pending.question && !utterance.value) utterance.value = draftsByAudience.private = s.pending.question;
      s.pending = null;
      s.agent?.abort();
      s.controller.abort();
      s.controller = new AbortController();
      s.status = '已停止。';
    } else clear();
    paintChat(true);
    utterance.focus();
  });
  function start(org=scope(),selection=null) {
    clear();
    return session = {scope:org,selection,controller:new AbortController(),completed:0};
  }
  function expire(s) {
    if (session !== s) return;
    const question = s.selection ? '' : s.first || s.pending?.question;
    const next = start(s.scope,s.selection);
    if (!s.suspended && (s.selection || question)) next.failed = {question};
    next.status = '资料已变化或暂时无法核对，请重新查询。';
    if (s.preview && page()?.id===s.preview.id) closePanel();
    else paintChat();
  }
  async function connect(s,pending,{key,tools}) {
    const {researchAgent} = await import('/waveacross_workspace/static/lib/pi-session.js?v=4');
    if (session !== s || pending !== s.pending) return;
    s.key = key;
    s.agent = researchAgent(tools,(action,values,signal) => {
      const active = s.pending;
      if (session!==s || !active || signal.aborted) throw new DOMException('Stopped','AbortError');
      // Evidence already contains the finding. Share that live projection
      // only if Pi validated an evidence call in this same batch.
      if (active.evidence && values.tool==='read_finding') values.tool='read_evidence';
      if (values.tool && values.tool!=='read_evidence' && hasEvidence(s)) values.include_sources='1';
      const send = () => parent.askMemberPi(s.scope,action,{key,event:s.selection?.event||'',...values},AbortSignal.any([s.controller.signal,signal]));
      if (action==='stream') return send().catch(error=>{
        // Pi owns the stream. Keep only a safe explanation for this turn.
        if (error.name==='ModelAccountError') active.failure='请检查个人模型密钥或余额。';
        if (error.name==='ModelRateError') active.failure='个人模型请求频繁，请稍后重试。';
        if (error.name==='TimeoutError') active.failure='模型响应超时。';
        if (error.name==='NetworkError') active.failure='模型暂时不可用。';
        throw error;
      });
      // Tools are argument-free and pinned to this one version. Share
      // only identical reads in this prompt, never across turns or retries.
      if (!active.reads.has(values.tool)) active.reads.set(values.tool,send());
      return active.reads.get(values.tool);
    });
    // Pi validates each tool before this hook. A research question can elicit
    // additional personal reads. Keep their IDs so only these deliberate
    // deferrals are distinguishable from a failed or unknown tool.
    s.agent.beforeToolCall = ({assistantMessage,toolCall}) => {
      if (toolCall.name==='read_evidence' && s.pending) s.pending.evidence=true;
      if (!personal.has(toolCall.name) || !assistantMessage.content.some(c=>
        c.type==='toolCall' && (c.name==='read_finding'||c.name==='read_evidence'))) return;
      s.pending?.deferred.set(toolCall.id,toolCall.name);
      return {block:true,reason:'由成员点选查看'};
    };
    s.agent.subscribe(event => {
      if (session!==s || !s.pending) return;
      const status = event.type==='tool_execution_start' ? '正在核对版本和出处…'
        : event.type==='message_update' ? 'Pi 正在查询…' : '';
      if (status && status!==s.status) { s.status=status; paintChat(); }
    });
  }
  function hasEvidence(s) {
    return !!s.selection || s.agent.state.messages.slice(0,s.completed).some(
      m => m.role==='toolResult' && m.toolName==='read_evidence');
  }
  function refreshRecord(s, signal, record=s.record, reads) {
    if (s.selection && !s.agent) {
      return parent.readMemberEvidence(s.scope,s.selection,signal).then(result=>{
        if (result.key!==s.key) throw Error();
        return result.record;
      });
    }
    const evidence = hasEvidence(s) || reads?.has('read_evidence');
    const contacts = Object.hasOwn(record,'contact') || s.adding==='read_contacts';
    const tool = Object.hasOwn(record,'followup') || s.adding==='read_reminder' ? 'read_reminder'
      : contacts ? 'read_contacts' : evidence ? 'read_evidence' : 'read_finding';
    return parent.askMemberPi(s.scope,'read',{key:s.key,tool,event:s.selection?.event||'',
      include_sources:evidence?'1':'0',include_contacts:contacts?'1':'0',
      include_finding:!reads && s.optional?.size?'1':'0'},signal);
  }
  // An explicit event pick supplies only the reference. The member directory
  // and the server independently check the relation. Never send preview text.
  function eventId(m) {
    if (m.callId) return 'call/'+m.callId;
    if (Number.isInteger(m.edit) && (m.recordingId || m.entryType==='room-note'))
      return 'source/'+(m.recordingId||m.sourceId)+'/'+m.edit;
    return '';
  }
  function eventButton(f,m) {
    if (!parent.readMemberEvidence || (session?.preview && !session.preview.fromSearch) || !eventId(m)) return '';
    return '<button type="button" class="secondary" data-pi-event="'+esc(eventId(m))+'" data-topic="'+
      esc(f.topic)+'" data-version="'+f.version+'" data-scope="'+esc(f.scope)+'" aria-label="'+
      esc('查看议题依据 · '+f.title+' · '+orgs[f.scope])+'">查看依据</button>';
  }
  function released(ref,event) {
    return memberFindings().some(f=>f.scope===ref.scope && f.topic===ref.topic && f.version===ref.version &&
      f.followup?.ready && f.followup.after_version && event==='revision/'+f.followup.after_version);
  }
  byId('messages').addEventListener('click',e=>{
    const button=e.target.closest('[data-pi-revision]');
    if (!button || memberQueryLoading() || session?.pending || session?.adding) return;
    const {scope:org,topic,version,piRevision}=button.dataset;
    const event='revision/'+piRevision;
    if (!parent.readMemberEvidence || !owner().orgs.includes(org) || !released({scope:org,topic,version:Number(version)},event)) {
      toast('提醒已清除或版本已变化。');return;
    }
    start(org,{target:topic,version,event});
    void ask();
  });
  byId('panel').addEventListener('click',e=>{
    const button=e.target.closest('[data-pi-event]');
    if (!button || memberQueryLoading()) return;
    const {piEvent,scope:org,topic,version}=button.dataset;
    const ref={scope:org,topic,version:Number(version)};
    const current=state.timeView==='days' && topicEvents(ref).some(m=>m.id===page()?.id && eventId(m)===piEvent);
    if (!current || !parent.readMemberEvidence || !owner().orgs.includes(org)) {
      renderPanel();toast('关联已变化，请重新查看。');return;
    }
    // Choosing a new evidence card supersedes the preview's return read.
    if (session?.preview) clear();
    closePanel();
    expandChat();
    start(org,{target:topic,version,event:piEvent});
    void ask();
  });
  async function ask(question='') {
    const fromEvent = !question && !!session?.selection;
    if (!fromEvent && (!question || !canAsk())) return;
    if (session?.suspended || session?.pending || session?.adding || session?.jump || session?.preview || !scope()) return;
    if (question.length > 360) { toast('问题请控制在 360 字以内。'); return; }
    // Only an explicit retry can reuse an event with no completed turn.
    const unfinished = session && !session.record && !fromEvent;
    if (session?.choices || (unfinished && (session.selection || (session.agent && session.first!==question)))) start();
    let s = session || start();
    const pending = s.pending = {question,reads:new Map(),deferred:new Map()};
    s.failed = s.unmatched = null;
    s.status = fromEvent ? '正在核对版本和出处…' : s.record ? '正在接续议题…' : '正在查找相关判断…';
    if (!fromEvent && utterance.value.trim() === question) utterance.value = draftsByAudience.private = '';
    paintChat(true);
    try {
      if (fromEvent) {
        const read = parent.readMemberEvidence(s.scope,s.selection,s.controller.signal);
        pending.reads.set('read_evidence',read);
        const result = await read;
        if (session!==s || s.pending!==pending) return;
        if (pending.revalidate || result.record?.topic!==s.selection.target ||
            result.record.version!==Number(s.selection.version)) return expire(s);
        s.key = result.key;
        s.tools = result.tools;
        s.optional = new Set();
        s.record = result.record;
        s.status = '';
        return;
      }
      if (!s.agent || s.record) {
        const result = await parent.askMemberPi(s.scope,'resolve',{question,key:s.key||''},s.controller.signal,
          (done,total) => {
            if (session !== s || s.pending !== pending) return;
            s.status = '正在匹配议题 · '+done+' / '+total;
            paintChat();
          });
        if (session!==s || s.pending!==pending) return;
        if (result.state === 'timeout') {
          s.failed = {question};
          s.status = '匹配议题超时。可以重试，或在问题里写出议题名称。';
          return;
        }
        if (!result.key && !result.choices?.length) {
          clear();
          return sendQuestion(question,true);
        }
        if (s.key && s.key!==result.key) {
          // A new subject starts a clean Pi history, including on retries.
          s = start();
          s.pending = pending;
          paintChat(true);
        }
        if (result.choices?.length) {
          s.choices = result.choices;
          s.unmatched = question;
          return;
        }
        if (!s.agent) {
          s.first = question;
          s.status = 'Pi 正在查询…';
          paintChat();
          await connect(s,pending,{key:result.key,tools:result.tools || s.tools});
        }
      }
      if (s.agent) await s.agent.waitForIdle();
      if (session !== s || s.pending !== pending) return;
      await s.agent.prompt(question);
      if (session !== s || s.pending !== pending) return;
      const last = s.agent.state.messages.at(-1);
      if (last?.role==='assistant' && last.stopReason==='stop') {
        if (s.record) {
          const fresh = await refreshRecord(s,s.controller.signal);
          if (session!==s || s.pending!==pending) return;
          s.record = fresh;
        }
        s.status = '没有查到相关记录。请补充问题或开始新对话。';
        s.unmatched = question;
        return;
      }
      const results = s.agent.state.messages.slice(s.completed).filter(m=>m.role==='toolResult');
      if (last?.role!=='toolResult' || !pending.reads.size ||
          results.some(r=>r.isError && pending.deferred.get(r.toolCallId)!==r.toolName)) throw Error();
      // Evidence includes the finding. Prefer its wider projection regardless
      // of which HTTP response arrived last.
      const reminder = pending.reads.get('read_reminder');
      const contacts = pending.reads.get('read_contacts');
      let record = await (pending.reads.get('read_evidence') || pending.reads.get('read_finding') || reminder || contacts);
      if (contacts) record.contact = (await contacts).contact;
      if (reminder) record.followup = (await reminder).followup;
      // A committed edit can overtake an in-flight Pi tool response.
      if (pending.revalidate && session===s && s.pending===pending) {
        pending.revalidate = false;
        record = await refreshRecord(s,s.controller.signal,record,pending.reads);
        if (pending.revalidate) throw Error();
      }
      if (session!==s || s.pending!==pending) return;
      s.record = record;
      s.optional = new Set(pending.deferred.values());
      s.dismissed = false;
      s.status = '';
      const history = s.agent.state.messages;
      const turns = history.flatMap((m,i)=>m.role==='user'?[i]:[]);
      if (turns.length>6) s.agent.state.messages = history.slice(turns.at(-6));
      s.completed = s.agent.state.messages.length;
    } catch {
      if (session===s && s.pending===pending) {
        // Only retry the follow-up when its pinned record is still readable.
        if (s.record) {
          try {
            const fresh = await refreshRecord(s,s.controller.signal);
            if (session===s && s.pending===pending) {
              s.record = fresh;
              s.failed = {question};
              s.status = pending.failure || '这次追问没有完成。';
            }
            return;
          } catch { /* Clear all history when the record cannot be revalidated. */ }
        }
        if (!s.record && pending.failure) {
          s.failed = {question};
          s.status = pending.failure;
        } else if (s.pending===pending) expire(s);
      }
    } finally {
      if (session===s) {
        if (s.agent) s.agent.state.messages = s.agent.state.messages.slice(0,s.completed);
        if (s.pending===pending) s.pending = null;
        paintChat(true);
      }
    }
  }
  function preview(ref) {
    const s=session;
    if (!s?.record || s.pending || s.adding || s.jump || s.preview || s.scope!==ref.scope) return;
    s.jump=ref;
    void recheck();
  }
  function checkedEvent(ref,row) {
    if (row.topic!==ref.topic || row.version!==ref.version) return;
    const event=topicEvents(ref).find(m=>m.id===ref.id);
    if (!event || !ref.citation) return event;
    return row.excerpts.some(e=>e.href===ref.citation && challengeMatches(e,event)) ? event : null;
  }
  // Keep only Pi's completed turns and the tool selection. Never park
  // the actual quotes, contact availability or reminder on this session.
  function dropResult(s) {
    const row = s.record;
    s.record = {topic:row.topic,version:row.version};
    for (const key of ['contact','followup']) if (Object.hasOwn(row,key)) s.record[key]=null;
  }
  function applyRead(s,fresh) {
    s.suspended=false;
    if (s.preview) {
      if (!s.returning) {
        if (!checkedEvent(s.preview,fresh)) closePanel();
        return;
      }
      if (!checkedEvent(s.preview,fresh)) toast('原记录已变化，已重新核对出处。');
      else if (!s.preview.fromSearch) topicReturn=s.preview;
      s.preview=null;
      s.returning=false;
    }
    s.record=fresh;
    if (!s.jump) return;
    const ref=s.jump, event=checkedEvent(ref,fresh);
    s.jump=null;
    if (!event) { toast('出处已变化，请重新核对。'); return; }
    // Pi keeps only prompts and tool names. Drop the response, including
    // contacts and reminders. Restore its projection from Odoo on return.
    s.preview=ref;
    dropResult(s);
    showTopicEvent(event);
  }
  // Expand the existing answer through the same pinned revalidation as a
  // map refresh. No new prompt, invitation or reminder write is needed.
  byId('messages').addEventListener('click',event=>{
    const button = event.target.closest('[data-pi-extra]');
    const s = session;
    if (!button || !s?.record || s.dismissed || s.adding || s.pending || s.preview ||
        s.suspended || s.jump || s.scope!==scope() || !pinnedFinding()) return;
    const tool = button.dataset.piExtra;
    if (tool==='skip') s.dismissed = true;
    else if (s.optional.has(tool)) {
      s.adding = tool;
      void recheck();
    }
    paintChat();
  });
  async function recheck() {
    const s = session;
    if (s?.pending?.reads.size) s.pending.revalidate = true;
    if (!s?.record || document.hidden) return;
    if (s.checking) { s.checkAgain = true; return; }
    s.checking = true;
    const {record,controller} = s;
    try {
      const fresh = await refreshRecord(s,controller.signal);
      if (session===s && record===s.record && !s.checkAgain) {
        const expanded = s.adding;
        s.adding = null;
        applyRead(s,fresh);
        if (expanded) requestAnimationFrame(()=>{
          if (session!==s || s.record!==fresh || s.pending || s.preview || document.hidden) return;
          // Lit replaced the pressed button. Reveal the newly checked field
          // instead of sending the reader to the start of a long answer.
          const selector = expanded==='read_contacts' ? '[data-contacts]' : '.pi-reminder';
          const result = transcript.querySelector('vaadin-message:last-child '+selector);
          result?.scrollIntoView({block:'nearest'});
          if (document.activeElement===document.body) {
            (result?.querySelector('button') || result)?.focus({preventScroll:true});
          }
        });
      }
    } catch {
      if (record===s.record && !controller.signal.aborted) expire(s);
    } finally {
      s.checking = false;
      if (session===s && s.checkAgain) {
        s.checkAgain = false;
        void recheck();
      } else if (session===s) paintChat();
    }
  }
  function pinnedFinding() {
    const row = !session?.suspended && session?.record;
    if (row?.comparison && !released({...row,scope:session.scope},session.selection.event)) return null;
    return row && memberFindings().find(f=>f.scope===session.scope && f.topic===row.topic && f.version===row.version);
  }
  function messages(bubble) {
    const s = session, row = s.record, rows = [];
    if (s.preview || s.suspended) return [{role:'waveacross-status',text:'正在核对版本和出处…'}];
    if (s.choices) {
      const matches = memberFindings().filter(f=>f.scope===s.scope &&
        s.choices.some(c=>c.topic===f.topic && c.version===f.version));
      const links = matches.map(f=>memberFindingButton(f,f.title+' · v'+f.version,false)).join('');
      return [bubble('user','我',s.unmatched),bubble('assistant','Pi',
        links ? '找到多个议题。可分别查看，或指定一个议题继续问。' : '议题已变化，请重新查询。',links)];
    }
    if (row) {
      const finding = pinnedFinding();
      if (!finding) return [{role:'waveacross-status',text:row.comparison ?
        '提醒已清除或版本已变化。' : '议题已更新，请开始新对话。'}];
      const events=topicEvents(finding);
      const linked = new Set();
      const quotes = row.excerpts.map(e=>{
        const event=events.find(m=>challengeMatches(e,m));
        if (event) linked.add(event.id);
        const locate=event ? '<button type="button" class="pi-locate" data-topic-event="'+esc(event.id)+
          '" data-citation="'+esc(e.href)+'" data-scope="'+esc(finding.scope)+'" data-topic="'+esc(row.topic)+
          '" data-version="'+esc(row.version)+'">'+icon(places(event).length?'pin':'time')+
          dateLabel(event.start)+' · '+(places(event).length?'地图定位':'预览')+'</button>' : '';
        return '<blockquote class="reply-quote">'+esc(e.text)+'<small><a class="pi-source" target="_blank" rel="noopener noreferrer" title="在新标签页查看原文" href="'+
          esc(e.href)+'">'+esc(e.label+' · '+e.room)+' ↗</a>'+locate+'</small></blockquote>';
      });
      const sources = (row.sources || []).map(item=>'<blockquote class="reply-quote">'+esc(item.excerpt)+
        '<small>'+esc([item.name,item.locator].filter(Boolean).join(' · '))+'</small></blockquote>');
      function citations([first,...more]) {
        if (!first) return '<small class="pi-empty">当前版本没有可查阅的复核引文。</small>';
        return first+(more.length
          ? '<details class="pi-more"><summary>另有 '+more.length+' 条出处</summary>'+more.join('')+'</details>' : '');
      }
      // An invitation is available only from a live, personally visible
      // report. The same meeting can contain several unrelated observations.
      let review = '';
      for (const [refs,label] of [[finding.challenges,'核对反例'],[finding.comparisons,'核对条件']]) {
        const ref = refs?.find(r=>row.excerpts.some(e=>e.report===r.report));
        if (ref) {
          const target = s.optional.has('read_contacts') && !Object.hasOwn(row,'contact') ? {report:ref.report} : ref;
          review = challengeLink(finding,target,label);
          break;
        }
      }
      const discuss = text => '<a class="conv-link" data-contacts="" aria-haspopup="dialog" target="_parent" href="'+esc(contactUrl(finding))+'">'+esc(text)+' ›</a>';
      // Only consent deferrals can be committed as errors. A real tool
      // failure rolls back the entire turn in ask().
      const history = s.agent?.state.messages.slice(0,s.completed).filter(m=>m.role!=='toolResult'||!m.isError) || [];
      let initial = true;
      function answer(batch,latest,direct=false) {
        const evidence = direct || batch.has('read_evidence'), findingRead = batch.has('read_finding');
        const reminder = batch.has('read_reminder') || (latest && Object.hasOwn(row,'followup'));
        const contacts = batch.has('read_contacts') || (latest && Object.hasOwn(row,'contact'));
        const detail = [row.conditions && '条件 · '+esc(row.conditions),row.next && '下一步 · '+esc(row.next)]
          .filter(Boolean).join('　');
        // A source-first answer still needs the statement its evidence supports.
        const personalOnly = !findingRead && !evidence;
        let summary = '';
        if (personalOnly) {
          if (reminder && !latest) summary = '<p>'+esc(row.next || row.title)+'</p>';
          else if (reminder && !row.followup) {
            summary = '<p>这个议题还没有设置个人提醒。</p>';
            if (row.next) summary += '<small>下一步 · '+esc(row.next)+'</small>';
          }
        } else {
          if (direct && row.comparison) {
            const {fields,version,needs_review,href} = row.comparison;
            summary = fields.map(field=>'<div class="pi-change"><strong>'+esc(field.label)+'</strong>'+
              '<p><small>v'+esc(version)+'</small>'+esc(field.before)+'</p>'+
              '<p><small>v'+esc(row.version)+'</small>'+esc(field.after)+'</p></div>').join('') ||
              '<p>两版的判断、条件和下一步相同。</p>';
            summary += '<small><a class="pi-source" target="_blank" rel="noopener noreferrer" href="'+esc(href)+
              '">查看 v'+esc(version)+' 全文 ↗</a></small>';
            if (needs_review) summary += '<p class="pi-review">v'+esc(version)+' 的依据待复核。</p>';
          } else if (initial || findingRead) summary = '<p>'+esc(row.finding)+'</p>';
          if (findingRead && detail) summary += '<small>'+detail+'</small>';
          initial = false;
        }
        if (row.plan_status && latest && (personalOnly ? reminder : !row.needs_review)) {
          summary += '<p>'+esc(row.plan_status)+'</p>';
        }
        const references = evidence ? citations([...quotes,...sources])
          : !personalOnly && latest && quotes.length ? citations(quotes.slice(0,3)) : '';
        let label = 'Pi · 当前判断';
        if (evidence) {
          label = quotes.length || sources.length
            ? (findingRead ? 'Pi · 判断与出处' : 'Pi · 已核对出处')
            : 'Pi · 暂无可查出处';
        }
        if (!personalOnly && row.needs_review) {
          label = 'Pi · '+(row.plan_status || '依据待复核');
          summary += '<p class="pi-review">v'+esc(row.version)+' 的部分出处已失效，请打开议题核对。</p>';
        }
        if (personalOnly) label = contacts ? 'Pi · 交流意愿' : 'Pi · 我的提醒';
        if (contacts) {
          // Never freeze someone's availability in an old turn.
          const status = latest && contactStatus(row);
          const text = status ? status+' · 一起讨论' : '本版暂无可邀请的成员 · 交流设置';
          summary += discuss(latest ? text : '查看当前交流意愿');
        }
        let actions = '';
        if (latest) {
          const target = reminder ? {...finding,followup:row.followup} : finding;
          // After sending an invitation, offer the same private reminder without another model turn.
          const waiting = contacts && row.contact?.outgoing;
          const controls = (!reminder && s.optional.has('read_reminder')) || (personalOnly && !reminder && !waiting) || (row.plan_status && !reminder && !target.followup && !waiting)
            ? '' : followupButton(target,true,!!row.comparison);
          let links = '';
          if (!personalOnly) {
            // Prefer a specific source invitation when available.
            const available = !contacts && !s.optional.has('read_contacts') && !review && contactStatus(finding);
            // Keep the activity list only when it adds events beyond these citations.
            const extra = linked.size<events.length || (!evidence && quotes.length>3);
            const c = finding.contact;
            const suggest = direct && row.comparison && c?.available && !c.incoming && !c.outgoing && !c.accepted;
            links = (available ? discuss(suggest ? '找人核对这次变化' : available) : review)+memberFindingButton(finding,direct?'查看议题':undefined,extra);
          } else if (!contacts) links = memberFindingButton(finding,'查看议题 · v'+finding.version,false);
          actions = reminder ? controls+links : links+controls;
          const choices = [...personal].filter(([name])=>s.optional.has(name) &&
            !(name==='read_contacts' ? contacts : reminder));
          if (choices.length && !s.dismissed && !s.pending) {
            const button = (name,text)=>'<button type="button" class="conv-link" data-pi-extra="'+name+'">'+text+'</button>';
            actions += '<div class="pi-reminder" role="group" aria-label="可选查询">'+
              (s.adding ? '<small role="status">正在核对…</small>' :
                choices.map(([name,text])=>button(name,text)).join('')+button('skip','跳过'))+'</div>';
          }
        }
        if (direct) label = row.comparison ? '议题变化 · v'+row.comparison.version+' → v'+row.version : '议题依据 · v'+row.version;
        rows.push(bubble('assistant',label,summary+references,actions));
      }
      const batch = new Set();
      if (s.selection) answer(batch,!history.length,true);
      for (const [i,message] of history.entries()) {
        if (message.role==='user') rows.push(bubble('user','我',message.content[0].text));
        if (message.role!=='toolResult') continue;
        batch.add(message.toolName);
        if (history[i+1]?.role==='toolResult') continue;
        answer(batch,i===history.length-1);
        batch.clear();
      }
    }
    const question = s.pending?.question || s.failed?.question || s.unmatched;
    if (question) rows.push(bubble('user','我',question));
    if (s.failed) rows.push(bubble('assistant',s.failed.question?'Pi':'议题依据',esc(s.status),'<button class="conv-link" data-pi-retry>重试</button>'));
    else if (s.status) rows.push({role:'waveacross-status',text:s.status});
    return rows;
  }
  window.addEventListener('pagehide',clear);
  function retry() {
    if (session?.failed) return ask(session.failed.question);
  }
  return {sync,clear,modelChanged,ask,messages,recheck,preview,eventButton,retry,get organization(){return session?.scope;},
    get evidenceOnly(){return !canAsk() || (!!session?.selection && !session.agent && !session.pending?.question);},
    get topicTitle(){return pinnedFinding()?.title;},get available(){return canAsk();},get active(){return !!session;},get busy(){return !!(session?.suspended||session?.pending||session?.adding||session?.jump||session?.preview);}};
})();
