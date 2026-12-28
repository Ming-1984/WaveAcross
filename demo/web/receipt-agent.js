const receiptAgentNames={tencent:'腾讯会议',feishu:'飞书研究群'};
const receiptAgentStates={queued:'排队中',running:'正在整理',ready:'待核草稿',failed:'需要重试'};

function receiptAgentControls(){
  return '<div class="receipt-agent-controls"><div data-r-account></div><div data-r-config></div><p role="status" data-r-status>正在读取授权状态…</p><div data-r-items></div></div>';
}
function receiptAgentView(){
  const heading=workHeading('自动整理新资料');
  if(!isLive)return panelFrame('自动整理',heading+quietEmpty('自动整理需要组织工作台。在本机打开「打开组织工作台.cmd」即可配置。'));
  if(deliveryScope()!=='lab')return panelFrame('自动整理',heading+quietEmpty('请切换到本机已连接组织的管理员工作区。'));
  return panelFrame('自动整理',heading+'<div id="receipt-agent">'+receiptAgentControls()+'</div>');
}

function mountReceiptAgent(root,selected,accountOnly=false){
  const config=root.querySelector('[data-r-config]'),list=root.querySelector('[data-r-items]'),status=root.querySelector('[data-r-status]');
  const sources=Object.hasOwn(receiptAgentNames,selected)?[selected]:Object.keys(receiptAgentNames);
  const account=root.querySelector('[data-r-account]');
  let model='',snapshot=null,pages=[0],busy=false,confirm='',timer,initial=true,webState='';
  let edit=false,disconnect=false,probing=true;
  let backgroundRead=null;
  let runtime={state:'checking',message:'正在检查整理组件…'},runtimeBusy=false;
  const displayModel=value=>value?.startsWith('byok:')?value.split(':').at(-1):value;
  const here=()=>root.isConnected&&deliveryScope()==='lab';
  const btn=(action,label,provider='',seq='')=>'<button type="button" class="secondary" data-operation="'+action+'" data-provider="'+esc(provider)+'" data-seq="'+esc(String(seq))+'">'+esc(label)+'</button>';
  function paint(){
    if(!here())return;
    if(!snapshot){account.replaceChildren();account._shown='';}
    else{
      const inline=snapshot.inlineBinding;
      const entry=inline||model;
      const label=entry?'<p>'+esc(displayModel(entry))+' · '+(inline?'站内连接':'本机 Pi')+'</p>':'';
      const more=webState==='ready'?'<a class="section-link" data-pi-login href="http://127.0.0.1:30141/" target="_blank" rel="noopener noreferrer">打开已启动的 Pi Web ↗</a>':'';
      let actionsHtml='';
      const missing=runtime.state!=='ready';
      if(inline){
        actionsHtml=disconnect?'<p>断开将清除此密钥、相关后台草稿和排队任务。已转入议题的材料由议题管理。</p>'+actions(btn('disconnect-key','确认断开'),btn('cancel-key','保留连接')):btn('forget','断开模型');
      }else if(!missing&&(edit||(!entry&&!probing))){
        actionsHtml='<form class="pico" data-r-key autocomplete="off"><label>OpenAI 模型<select name="model">'+(snapshot.inlineModels||[]).map(m=>'<option>'+esc(m)+'</option>').join('')+'</select></label>'+
          '<label>OpenAI API 密钥<input type="password" name="key" required minlength="8" maxlength="4096" autocomplete="off" spellcheck="false"></label>'+
          '<p class="hint">密钥只存于当前组织的服务内存。关闭网页可继续整理；服务重启后需重新连接。测试会向 OpenAI 发送一句测试文本，可能计费。</p>'+
          '<button class="primary" type="submit">测试并连接</button>'+(entry?btn('cancel-edit','取消'):'')+'</form>';
      }else if(!missing&&entry)actionsHtml=btn('edit','连接其他模型');
      else if(!missing)actionsHtml='<p role="status">正在识别本机 Pi…</p>';
      if(missing){
        actionsHtml+='<p role="status">'+esc(runtime.message)+'</p>';
        if(['missing','failed'].includes(runtime.state))actionsHtml+=btn('install-runtime','下载并安装锁定组件');
        if(runtime.state==='unavailable')actionsHtml+=btn('check-runtime','重新检查');
      }
      const html='<section>'+sectionHead('整理模型')+label+actionsHtml+
        (!missing&&!inline?'<details class="reader-fold" data-local-pi><summary>本机 Pi 设置</summary>'+actions(btn('probe','重新检测'),more)+'</details>':'')+'</section>';
      if(html!==account._shown){
        const field=account.querySelector('[name=key]'),typed=field?.value,focused=field===document.activeElement;
        const previous=account.querySelector('[name=model]')?.value,open=account.querySelector('[data-local-pi]')?.open;
        account.innerHTML=html;account._shown=html;
        const key=account.querySelector('[name=key]');
        if(key&&typed){key.value=typed;if(focused)key.focus({preventScroll:true});}
        if(key&&previous)account.querySelector('[name=model]').value=previous;
        const advanced=account.querySelector('[data-local-pi]');
        if(advanced&&open)advanced.open=true;
      }
    }
    if(accountOnly)return;
    const cards=snapshot?sources.map(provider=>{
      const s=snapshot.sources[provider],name=receiptAgentNames[provider];
      let detail='',action='';
      if(s.enabled){
        const expired=s.model.startsWith('byok:')&&snapshot.inlineBinding!==s.model;
        detail=expired?'原模型已断开。连接站内模型可恢复整理。':'已启用 · '+displayModel(s.model)+(s.available?'':' · 等待来源恢复');
        if(confirm===provider){
          detail+='。关闭会清除后台草稿和排队任务。已由你带入议题的材料仍可在议题内管理。';
          action=actions(btn('disable','确认关闭',provider),btn('cancel','保留',provider));
        }else if(expired&&snapshot.inlineBinding&&s.available){
          detail='恢复后仅将新到原文、标题和出处发给 '+displayModel(snapshot.inlineBinding)+'。原后台草稿和排队任务会清除。';
          action=btn('rebind','允许恢复整理',provider);
        }else action=btn('stop','关闭整理',provider);
      }else if(!s.available){
        detail='等待来源授权与首次同步';action=linkTo('connectors',provider,'连接来源','section-link');
      }else if(!model||runtime.state!=='ready'){detail='来源已就绪，等待整理模型。';}
      else{
        detail='允许将新到原文、标题及出处发给 '+displayModel(model)+'。草稿仅管理员可见。';
        action=btn('enable','允许自动整理',provider);
      }
      return '<section class="agent-method"><div><h2>'+name+'</h2><p>'+esc(detail)+'</p></div>'+action+'</section>';
    }).join(''):'';
    const html=cards;
    if(config._shown!==html){config.innerHTML=html;config._shown=html;}
    const items=snapshot?.items||[];
    const drafts=items.map(item=>{
      const original=readableReceipts().find(e=>e.provider===item.provider&&e.journalSeq===item.seq&&e.version===item.version);
      return '<section class="reader-fold"><h3>'+esc(item.title)+'</h3><p class="hint">'+esc([receiptAgentNames[item.provider],receiptAgentStates[item.state],item.locator].filter(Boolean).join(' · '))+'</p>'+
        (item.state==='ready'?'<p>'+esc(item.summary)+'</p><blockquote>'+esc(item.quote)+'</blockquote>'+(item.next?'<p><strong>待验证</strong> '+esc(item.next)+'</p>':''):'')+
        (item.state==='failed'?'<p>'+esc(item.error||'处理未完成')+'</p>'+btn('retry','重试此版本',item.provider,item.seq):'')+
        (original?actions(linkTo('receipt',original.key,'查看原文','section-link'),
          item.state==='ready'&&canReview(original.topic)?btn('review','带入议题复核',item.provider,item.seq):''):'')+'</section>';
    }).join('');
    const results=snapshot?sectionHead('最近整理 · '+(sources.length===1?receiptAgentNames[selected]:'全部来源'))+(drafts||quietEmpty('还没有整理记录。启用后，下一份新到资料将在这里显示。'))+
      actions(pages.length>1?btn('previous','较新记录'):'',snapshot.next?btn('next','较早记录'):''):'';
    if(list._shown!==results){list.innerHTML=results;list._shown=results;}
  }
  async function request(payload,review,foreground=false){
    const passive=!payload&&!review&&!foreground;
    if(!here()||(busy&&(!backgroundRead||passive)))return;
    backgroundRead?.abort();
    const controller=passive?new AbortController():null;
    backgroundRead=controller;
    busy=true;clearTimeout(timer);
    const action=payload?.action;
    const autoProbe=action==='probe'&&probing;
    if(action&&!autoProbe)status.textContent='正在'+(action==='probe'?'检测 Pi 账户…':'更新…');
    try{
      const opts=payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store',signal:controller?.signal};
      const params=new URLSearchParams();
      if(!payload&&sources.length===1)params.set('provider',selected);
      if(!payload&&pages.at(-1))params.set('before',pages.at(-1));
      const res=await fetchSource('/api/receipt-agent'+(params.size?'?'+params:''),opts);
      let data=await res.json();if(!here()||controller?.signal.aborted)return;
      if(!res.ok)throw Error(data.error||'无法读取当前组织的整理状态。');
      if(action==='probe'){model=data.model;probing=false;if(!autoProbe)status.textContent='';}
      else if(action==='connect-key'){
        model=data.model;snapshot.inlineBinding=model;edit=false;probing=false;
        status.textContent='模型已连接。请选择允许整理的来源。';
      }else if(action==='disconnect-key'){
        if(!data.disconnected)throw Error('未能确认断开。');
        snapshot=null;model='';disconnect=false;edit=false;probing=true;
        account.innerHTML='';account._shown='';status.textContent='模型已断开。';
      }
      else{
        if(action&&sources.length===1){
          snapshot=null;pages=[0];
          try{
            const result=await fetchSource('/api/receipt-agent?provider='+selected,{cache:'no-store'});
            if(!result.ok)throw Error();
            data=await result.json();
          }catch{throw Error('更改已保存，暂时无法读取本来源的整理记录。正在重试。');}
          if(!here())return;
        }
        if(model?.startsWith('byok:')&&data.inlineBinding!==model){model='';probing=true;}
        snapshot=data;
        if(snapshot.inlineBinding){model=snapshot.inlineBinding;probing=false;}
        if(action){pages=[0];status.textContent={enable:'已启用，等待新资料。',rebind:'已恢复，等待新资料。',disable:'已关闭该来源的后台整理。',retry:'已加入重试队列。'}[action]||'';}
        else if(initial||(snapshot.items.length&&status.textContent==='已启用，等待新资料。'))status.textContent='';
      }
      if(review){
        const item=data.items?.find(i=>i.provider===review.provider&&i.seq===review.seq&&i.state==='ready');
        const raw=item&&readableReceipts().find(e=>e.provider===item.provider&&e.journalSeq===item.seq&&e.version===item.version);
        if(!raw||!canReview(raw.topic)||!raw.body.includes(item.quote))throw Error('来源或整理状态已变化，请刷新后再核对。');
        let material=local.materials.find(m=>m.piReceipt===raw.key&&rawVisible(m));
        if(!material){
          material=newDraft({piReceipt:raw.key,topic:raw.topic,sourceOrg:raw.org,meetingId:raw.meetingId||null,
            kind:'Pi 整理草稿',name:raw.name,origin:raw.origin,body:item.quote,refs:[raw.key],locator:raw.locator,
            relation:'依据',conditions:'',piNext:item.next});
          material.summary=item.summary;persist();
        }
        openPanel('material',material.id);return;
      }
      if(confirm&&!snapshot?.sources[confirm]?.enabled)confirm='';
      paint();
    }catch(error){
      if(!here()||controller?.signal.aborted)return;
      if(!action){snapshot=null;model='';probing=true;}
      if(action==='probe'||action==='enable')model='';
      if(action==='probe')probing=false;
      paint();if(!autoProbe)status.textContent=error.message||'连接失败，请重试。';
    }finally{
      if(controller?.signal.aborted)return;
      backgroundRead=null;busy=false;
      if(here()){
        const detect=probing&&runtime.state==='ready'&&snapshot&&!snapshot.inlineBinding;
        initial=!snapshot&&action!=='disconnect-key';
        timer=setTimeout(()=>request(detect?{action:'probe'}:null),detect||action==='disconnect-key'?0:10000);
      }
    }
  }
  async function runtimeRequest(action){
    if(runtimeBusy||!here())return;
    runtimeBusy=true;
    if(action==='install'){runtime={state:'installing',message:'正在安装整理组件…'};paint();}
    try{
      const res=await fetchSource('/api/pi-runtime',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});
      const data=await res.json();
      if(!here())return;
      if(!res.ok||!['ready','missing','installing','failed','unavailable'].includes(data.state))throw Error();
      runtime={state:data.state,message:data.message||'正在检查整理组件。'};
    }catch{runtime={state:'unavailable',message:'无法检查整理组件，请重试。'};}
    finally{
      runtimeBusy=false;
      if(here()){
        paint();
        if(runtime.state==='installing')setTimeout(()=>runtimeRequest('status'),1800);
        else if(runtime.state==='ready'&&snapshot&&!snapshot.inlineBinding&&probing&&!busy)request({action:'probe'});
      }
    }
  }
  root.addEventListener('submit',event=>{
    if(!event.target.matches('[data-r-key]'))return;
    event.preventDefault();
    const form=event.target;
    if((busy&&!backgroundRead)||!here()||!form.reportValidity())return;
    const key=form.elements.key.value.trim();
    form.elements.key.value='';
    request({action:'connect-key',model:form.elements.model.value,key});
  });
  root.addEventListener('toggle',async event=>{
    if(!event.target.matches?.('[data-local-pi]')||!event.target.open||webState)return;
    webState='checking';
    try{
      const response=await fetchSource('/api/receipt-agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'login-status'})});
      const data=await response.json();if(!here())return;
      webState=response.ok?data.state:'stopped';paint();
    }catch{webState='stopped';paint();}
  },true);
  root.addEventListener('click',e=>{
    const piSettings=e.target.closest('[data-local-pi] > summary')?.parentElement;
    if(piSettings&&!piSettings.open&&webState!=='checking')webState='';
    if(e.target.closest('[data-pi-login]')){
      window.addEventListener('focus',()=>{if(here())request({action:'probe'});},{once:true});return;
    }
    const b=e.target.closest('[data-operation]');if(!b||!here())return;
    const action=b.dataset.operation,provider=b.dataset.provider;
    if(action==='check-runtime'||action==='install-runtime'){runtimeRequest(action==='check-runtime'?'status':'install');return;}
    if(action==='edit'||action==='cancel-edit'){edit=action==='edit';paint();if(edit)account.querySelector('[name=key]')?.focus();return;}
    if(action==='forget'||action==='cancel-key'){disconnect=action==='forget';paint();return;}
    if(action==='stop'||action==='cancel'){confirm=action==='stop'?provider:'';paint();return;}
    if(busy&&!backgroundRead)return;
    if(action==='disconnect-key'){request({action,binding:snapshot.inlineBinding});return;}
    if(action==='review'){request(null,{provider,seq:Number(b.dataset.seq)});return;}
    if(action==='previous'||action==='next'){
      if(action==='previous'&&pages.length>1)pages.pop();
      else if(action==='next'&&snapshot?.next)pages.push(snapshot.next);
      request(null,null,true);return;
    }
    const payload=action==='probe'?{action}:{action,provider};
    if(action==='enable'||action==='rebind')payload.model=model;
    if(action==='rebind')payload.previous=snapshot.sources[provider].model;
    if(action==='retry')payload.seq=Number(b.dataset.seq);
    request(payload);
  });
  request();
  runtimeRequest('status');
}
