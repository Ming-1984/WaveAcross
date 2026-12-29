// Available only in the authenticated atlas. Never persist an agent response
// in the map history, local storage, or the drafts for another organization.
window.WaveMemberPi = (() => {
  let turn = null;
  const method = document.getElementById('chat-answer-method');
  method.removeAttribute('data-chat-connection');
  function scope() {
    const ids = owner().orgs;
    const id = state.org === 'all' && ids.length === 1 ? ids[0] : state.org;
    return parent.askMemberPi && ids.includes(id) ? id : null;
  }
  function clear() {
    const previous = turn;
    turn = null;
    previous?.agent?.abort();
    previous?.request?.abort();
  }
  function sync(visible) {
    const id = visible && scope();
    if (turn && id !== turn.scope) clear();
    method.hidden = !id;
    const text = turn?.busy ? '停止' : turn ? '返回检索' : '问 Pi';
    if (method.textContent !== text) method.textContent = text;
    method.title = turn ? text : '用组织的本地模型查询已发布判断';
    byId('composer-scope').textContent = turn ? '问 Pi' : '私人查询';
    utterance.placeholder = turn ? '问研究议题…' : '找会议、查出处…';
  }
  method.addEventListener('click', () => {
    const previous = turn;
    clear();
    if (!previous || previous.busy) {
      turn = {scope:scope(), status:previous ? '已停止，可以修改问题后重试。' : '查找已发布的判断，核对会议和消息原文。'};
      if (previous && !utterance.value) {
        utterance.value = previous.question;
        draftsByAudience.private = utterance.value;
      }
    }
    paintChat(true);
    utterance.focus();
  });
  async function ask(question) {
    if (turn?.busy || !turn || turn.scope !== scope()) return;
    if (question.length > 360) { toast('问题请控制在 360 字以内。'); return; }
    const id = turn.scope;
    clear();
    const active = turn = {scope:id,question,busy:true,status:'正在查找相关判断…',request:new AbortController()};
    if (utterance.value.trim() === question) utterance.value = draftsByAudience.private = '';
    paintChat(true);
    try {
      const {researchAgent} = await import('/waveacross_workspace/static/lib/pi-session.js?v=1');
      if (turn !== active) return;
      const agent = active.agent = researchAgent((action, values, signal) =>
        parent.askMemberPi(id, action, values, AbortSignal.any([active.request.signal, signal])));
      agent.subscribe(event => {
        if (turn === active && event.type === 'tool_execution_start') {
          active.status = '正在核对版本和出处…';
          paintChat();
        }
      });
      await agent.prompt(question);
      if (turn !== active) return;
      const last = agent.state.messages.at(-1);
      if (last?.role === 'assistant' && last.stopReason === 'stop') {
        active.status = '未能匹配已发布判断。可以写明议题名称，或返回检索查找会议和消息。';
      } else {
        if (last?.role !== 'toolResult' || last.isError || !last.details) throw Error();
        active.key = agent.state.messages.at(-2).content[0].arguments.key;
        active.result = last.details;
      }
    } catch {
      if (turn !== active) return;
      active.status = '未能核对当前资料。请重试或返回检索。';
      active.failed = true;
    } finally {
      if (turn === active) {
        active.agent = null;
        active.busy = false;
        paintChat(true);
      }
    }
  }
  async function recheck() {
    const active = turn;
    if (!active?.result || active.checking) return;
    active.checking = true;
    try {
      const fresh = await parent.askMemberPi(active.scope,'read',{key:active.key},active.request.signal);
      if (turn === active) active.result = fresh;
    } catch {
      if (turn !== active) return;
      delete active.result;
      active.status = '资料已变化或暂时无法核对，请重新查询。';
      active.failed = true;
    } finally {
      active.checking = false;
      if (turn === active) paintChat();
    }
  }
  function messages(bubble) {
    const rows = turn.question ? [bubble('user','我',turn.question)] : [];
    const row = turn.result;
    if (!row) {
      if (turn.failed) rows.push(bubble('assistant','Pi',esc(turn.status),'<button class="conv-link" data-pi-retry>重试</button>'));
      else rows.push({role:'waveacross-status',text:turn.status});
      return rows;
    }
    const finding = memberFindings().find(f=>f.scope===turn.scope && f.topic===row.topic && f.version===row.version);
    if (!finding) return [...rows,{role:'waveacross-status',text:'议题已更新，请重新查询。'}];
    const body = '<p>'+esc(row.finding)+'</p>'+
      row.excerpts.map(e=>'<blockquote class="reply-quote">'+esc(e.text)+
        '<small><a class="pi-source" target="_parent" href="'+esc(e.href)+'">'+esc(e.label+' · '+e.room)+'</a></small></blockquote>').join('');
    rows.push(bubble('assistant','Pi · 已发布记录',body,memberFindingButton(finding)+followupButton(finding)));
    return rows;
  }
  document.addEventListener('visibilitychange',()=>{ if(document.hidden && turn){clear();paintChat();} });
  window.addEventListener('pagehide',clear);
  return {sync,clear,ask,messages,recheck,retry:()=>turn?.failed && ask(turn.question),
    get active(){return !!turn;},get busy(){return !!turn?.busy;}};
})();
