/* Published summaries have their own organization audience and never include private raw sources. */
function sharedTopicId(id){return id==='research'?'intake-'+liveConfig.scope:id;}
function localTopicId(id){return id==='intake-'+liveConfig.scope?'research':id;}
function editionSources(topic,current){
  const ids=new Set([current.id,...(current.refs||[]).map(k=>'receipt:'+k)]);
  return evidenceFor(topic).filter(item=>item.body?.trim()).sort((a,b)=>Number(ids.has(b.id))-Number(ids.has(a.id)));
}
function publishSummaryView(id){
  if(liveConfig?.memberEditions)return sharedView();
  if(!isLive||!canReview(id))return panelFrame('组织议题库',title('当前无法共享'));
  const t=datasets[id],version=topicVersions(id).filter(v=>!v.withdrawn).at(-1);
  const current=approved(id).sort((a,b)=>b.revision-a.revision)[0];
  if(!version?.number||!current)return panelFrame('组织议题库',title('请先复核并发布一个版本'));
  const evidence=editionSources(id,current).map(s=>'<details class="ledger" data-source-id="'+esc(s.id)+'"><summary>'+esc(s.name)+'</summary><p>'+esc(s.locator)+'</p><label class="field">共享摘录（最多 600 字，可缩短为连续原文）<textarea maxlength="600">'+esc(s.body.trim().slice(0,220))+'</textarea></label><label><input type="checkbox"> 同时共享这个来源名、定位和选摘文字</label></details>').join('');
  return panelFrame('组织议题库',title('共享本版判断')+'<p>「'+esc(orgs.lab)+'」的成员及获准 Agent 可以读取以下版本。</p><dl class="agent-list">'+
    [['议题',t.title+' · v'+version.number],['当前判断',version.finding],['适用条件',current.conditions],['下一次验证',t.task]].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
    '<section id="share-edition" data-version="'+version.number+'"><label class="field">共享变更说明<textarea name="change" maxlength="500">'+esc((current.change||'').slice(0,500))+'</textarea></label>'+
    (evidence?'<h2>选择共享证据</h2><p>可从本议题历次已复核的来源中选取最多 5 条。只有勾选的摘录会随本版共享。</p>'+evidence:'')+'</section>'+actions(button('confirm-share',id,'确认共享到组织议题库',true),button('back','','返回'))+
    '<p class="hint">选摘将成为独立共享副本。已共享的关联会议可从组织地图打开本议题。撤下整个共享议题会同时移除历版摘录及验证记录。</p>');
}
async function updateShared(action,id,buttonEl){
  if(!isLive)return;
  let payload,meetingIds=[];
  if(action==='confirm-share'){
    if(!canReview(id))return;
    const t=datasets[id],current=approved(id).sort((a,b)=>b.revision-a.revision)[0];
    if(!current)return;
    const form=byId('share-edition');
    if(!form||Number(form.dataset.version)!==current.revision){toast('议题已更新，请重新打开共享预览。');return;}
    const available=new Map(editionSources(id,current).map(s=>[s.id,s]));
    const selectedMeetings=new Set([current.meetingId]);
    const evidence=[];
    for(const choice of form.querySelectorAll('[data-source-id]')){
      if(!choice.querySelector('[type=checkbox]').checked)continue;
      const item=available.get(choice.dataset.sourceId),excerpt=choice.querySelector('textarea').value.trim();
      if(evidence.length===5){toast('每版最多共享 5 条证据，请减少勾选。');return;}
      if(!item||!excerpt||[...excerpt].length>600||!item.body.includes(excerpt)){toast('请核对可见来源并选用 600 字以内的连续原文。');return;}
      // For an edited candidate, link its excerpt only when exactly one original contains it.
      const originals=item.receipt?[receiptByKey(item.receipt)]:
        (getMaterial(item.id)?.refs||[]).map(receiptByKey).filter(r=>r?.body?.includes(excerpt));
      const source=originals.length===1?originals[0]:null;
      evidence.push({name:item.name,locator:item.locator,excerpt,
        ...(Number.isSafeInteger(source?.journalSeq)?{journal_seq:source.journalSeq}:{})});
      if(item.meeting_id)selectedMeetings.add(item.meeting_id);
    }
    meetingIds=[...selectedMeetings].filter(Boolean);
    payload={topic:sharedTopicId(id),version:current.revision,title:t.title,finding:current.summary,conditions:current.conditions,next:t.task,
      evidence,change:form.querySelector('[name=change]').value.trim()};
  }else{
    payload={topic:id,version:Number(buttonEl.dataset.version),withdraw:true};
  }
  buttonEl.disabled=true;
  try{
    const res=await fetch('/api/findings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!res.ok)throw Error();
    let message=payload.withdraw?'摘要已从组织议题库撤下':'组织成员和获准 Agent 现在可以读取此版本';
    if(!payload.withdraw&&typeof bindPublishedMeetingToTopic==='function'){
      for(const meeting of meetingIds){
        try{await bindPublishedMeetingToTopic(meeting,payload.topic);}
        catch{message='共享版本已发布，部分地图关联尚未确认。';}
      }
    }
    navigate('shared');toast(message);
  }catch{buttonEl.disabled=false;toast('共享状态未确认，请重新打开组织议题库检查版本。');}
}
function sharedView(){
  if(liveConfig?.memberEditions)return panelFrame('组织研究','<a class="section-link" href="/room">进入组织研究</a>');
  return panelFrame('组织议题库',title('组织共享的判断')+'<p>'+esc(orgs.lab)+' · 成员和获准 Agent 可读</p><div id="shared-list" aria-live="polite">'+(isLive?'正在读取…':'请启动本机接入服务以读取组织共享议题。')+'</div>');
}
function sharedVersionId(topic,version){return version?topic+'@'+version:topic;}
async function loadShared(){
  const box=byId('shared-list');if(!box||!isLive||box.reading)return;
  box.reading=true;
  box.setAttribute('aria-busy','true');
  const id=page()?.id||'',[topic,version]=id.split('@');
  try{
    const res=await fetch('/api/findings',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error();
    const data=await res.json();
    if(!box.isConnected)return;
    // A reviewer can publish a verification-based edition directly in the organization library.
    let advanced=false;
    for(const card of data.items||[]){
      const key=localTopicId(card.topic);
      if(!Object.hasOwn(datasets,key)||card.version<=(local.sharedVersions?.[key]||0))continue;
      (local.sharedVersions||={})[key]=card.version;advanced=true;
    }
    if(advanced)persist();
    const visible=(data.items||[]).filter(t=>!id||t.topic===topic);
    const signature=JSON.stringify(visible);
    if(signature===box.sharedSignature)return;
    box.sharedSignature=signature;
    box.innerHTML=visible.map(t=>version?
      '<section class="delta" data-shared-topic="'+esc(t.topic)+'"></section>':
      '<section class="delta" data-shared-topic="'+esc(t.topic)+'"><small>v'+t.version+' · '+esc(stamp(t.at))+'</small><h2>'+esc(t.title)+'</h2><p>'+esc(t.finding)+'</p><small>适用条件 · '+esc(t.conditions)+'</small><p>下一次验证 · '+esc(t.next)+'</p>'+
      '<button class="secondary" data-act="room-topic" data-id="'+esc(t.topic)+'" data-version="'+t.version+'" data-title="'+esc(t.title)+'">围绕议题交流</button> '+(canTopic(localTopicId(t.topic))?linkTo('topic',localTopicId(t.topic),'打开本机议题 →','textlink'):'')+'<details class="ledger"><summary>撤下共享议题…</summary><p>撤下后组织库将清除本议题的历版摘要、证据选摘和验证报告。已另存的副本需要分别更新。</p><button class="secondary" data-act="confirm-unshare" data-version="'+t.version+'" data-id="'+esc(t.topic)+'">确认撤下 v'+t.version+'</button></details></section>').join('')||empty(id?'这个共享议题已撤下或不在此组织的可读范围。':'还没有共享判断。议题复核后，可选择「共享到组织议题库」。');
    for(const card of box.querySelectorAll('[data-shared-topic]')){
      const reader=findingDetails(card.dataset.sharedTopic,(url,options)=>fetch(url,{cache:'no-store',...options}),true);
      reader.addEventListener('verification-published',event=>{
        event.preventDefault();navigate('shared',sharedVersionId(card.dataset.sharedTopic,event.detail));
      });
      card.insertBefore(reader,card.lastElementChild);
      if(version)reader.showVersion(version);
    }
  }catch{
    if(box.isConnected&&!box.querySelector('[data-act="retry-shared"]')){
      delete box.sharedSignature;
      box.innerHTML='<p>暂时无法读取组织议题库。</p><button class="secondary" data-act="retry-shared">重新读取</button>';
    }
  }finally{box.reading=false;box.setAttribute('aria-busy','false');}
}
function refreshSharedPage(){if(!document.hidden&&page()?.type==='shared')loadShared();}
if(isLive){
  setInterval(refreshSharedPage,3500);
  document.addEventListener('visibilitychange',refreshSharedPage);
}

