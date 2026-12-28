// Credentials live only in this document and are attached to an explicit organization query.
window.WaveAgentConnection=(()=>{
  const dialog=document.getElementById('agent-connection');
  const form=dialog.querySelector('form'),select=form.elements.provider;
  const credentials=form.querySelector('#agent-credentials'),status=form.querySelector('[role=status]');
  const keyField=form.querySelector('vaadin-password-field'),share=form.querySelector('#agent-share');
  keyField.i18n={reveal:'显示密钥或令牌'};
  const disconnect=form.querySelector('#agent-disconnect'),save=form.querySelector('[type=submit]');
  const test=form.querySelector('#agent-test');
  const catalog=form.elements.catalog,manual=form.querySelector('#agent-model-override'),loadModels=form.querySelector('#agent-load-models');
  const names={openai:'OpenAI',anthropic:'Anthropic',harness:'自带 Harness','harness-new':'我的本机 Harness'};
  let active=null,scope='',opening=0,attempt=0,ready=false,returnFocus=null;
  function label(current){
    if(active?.scope!==current)return '';
    return active.provider==='search'?'本机检索':(active.routeLabel||names[active.provider])+' · '+active.model;
  }
  function clearForm(){
    form.reset();clearKey();select.replaceChildren();form.elements.harness.replaceChildren();credentials.hidden=share.hidden=true;
    resetCatalog();manual.open=false;
    form.querySelector('.agent-help').open=false;status.textContent='';ready=false;
  }
  function clearKey(){
    keyField.value='';keyField.invalid=false;
    if(keyField.passwordVisible)keyField.querySelector('[slot=reveal]')?.click();
  }
  function closeConnection(){
    // The native close event is queued. Empty the field before focus leaves the dialog.
    clearKey();
    dialog.close();
  }
  function validCredentials(){
    if(!validKey())return false;
    if(selectedModel())return true;
    status.textContent='请选择模型，或展开「手动指定模型」。';
    (catalog.options.length?catalog:loadModels).focus();return false;
  }
  function validKey(){
    if(!keyField.value.trim()&&retainedKey())return true;
    if(keyField.validate()&&keyField.value.trim())return true;
    keyField.invalid=true;keyField.focus();return false;
  }
  function retainedKey(){
    if(active?.scope!==scope||active.provider!==select.value)return '';
    if(select.value==='harness'&&active.harnessId!==form.elements.harness.value)return '';
    return active.key||'';
  }
  function currentKey(){return keyField.value.trim()||retainedKey();}
  function selectedModel(){return form.elements.model.value.trim()||catalog.value;}
  function resetCatalog(){catalog.replaceChildren();catalog.parentElement.hidden=true;loadModels.disabled=false;}
  function changed(){
    const current=document.querySelector('[data-personal-current]');
    if(current)current.textContent=label(deliveryScope())||'组织默认回答方式';
    window.dispatchEvent(new Event('wave-agent-change'));
  }
  function reset(){
    active=null;++opening;if(dialog.open)closeConnection();clearForm();scope='';changed();
  }
  function edit(){
    ++attempt;test.disabled=false;
    const target=select.value,remote=Object.hasOwn(names,target),pairing=target==='harness-new',harness=target==='harness'||pairing;
    credentials.hidden=share.hidden=!remote;
    form.querySelector('#agent-route').hidden=target!=='harness'||form.elements.harness.options.length<2;
    form.querySelector('#agent-local-port').hidden=!pairing;
    form.elements.port.required=pairing;form.elements.port.disabled=!pairing;
    form.elements.consent.required=remote;keyField.required=remote&&!retainedKey();
    clearKey();form.elements.consent.checked=false;
    resetCatalog();manual.open=false;form.querySelector('#agent-catalog').hidden=harness;
    const same=target===active?.provider&&(target!=='harness'||form.elements.harness.value===active.harnessId);
    form.elements.model.value=same?active.model:harness?'pi':'';
    manual.querySelector('summary').textContent=harness?'模型 · '+form.elements.model.value:'手动指定模型';
    if(same&&target!=='harness'){catalog.add(new Option(active.model,active.model));catalog.parentElement.hidden=false;form.elements.model.value='';}
    test.parentElement.hidden=!remote;
    form.querySelector('.agent-help').hidden=!remote||pairing;
    if(!remote)return;
    keyField.label=harness?'Harness 访问令牌':'个人 API 密钥';
    keyField.helperText=retainedKey()?'此连接已有会话凭据，留空可继续使用。':'密钥只在本页暂存，经组织服务转交给所选连接。';
    const destination=target==='harness'?form.elements.harness.selectedOptions[0]?.text:names[target];
    form.querySelector('#agent-destination').textContent='允许将问题和「'+orgs[scope]+'」中匹配的共享材料发送给 '+destination+'。';
  }
  async function open(trigger, mode){
    scope=deliveryScope();
    if(!scope){toast('请先在组织地图选择一个组织。');return;}
    if(dialog.open)return;
    returnFocus=trigger;
    const seq=++opening;
    clearForm();save.disabled=true;select.disabled=true;disconnect.hidden=!active;
    form.querySelector('#agent-scope').textContent='当前组织 · '+orgs[scope];
    status.textContent='正在读取可用连接…';dialog.showModal();
    try{
      const options=await organizationRequest('/api/agent-options',null,scope);
      if(seq!==opening||!dialog.open||scope!==deliveryScope())return;
      select.add(new Option(options.ollama?'默认 · 本机 Ollama':'默认 · 本机检索','default'));
      if(options.ollama)select.add(new Option('仅本机检索','search'));
      for(const name of options.providers||[])if(['openai','anthropic'].includes(name))select.add(new Option(names[name]+' · 自带密钥',name));
      if(options.harness){
        select.add(new Option(names.harness,'harness'));
        for(const h of options.harnesses||[{id:'default',label:'本机 Harness'}])form.elements.harness.add(new Option(h.label,h.id));
        if(active?.harnessId)form.elements.harness.value=active.harnessId;
      }
      if(options.pairLocal)select.add(new Option('连接新的本机 Harness','harness-new'));
      let preferred=active?.provider||'default';
      if(mode==='model')preferred=active?.provider==='anthropic'?'anthropic':'openai';
      if(mode==='harness'&&options.harness)preferred='harness';
      else if(mode==='harness'&&options.pairLocal)preferred='harness-new';
      select.value=preferred;
      if(!select.value)select.value='default';
      status.textContent=active?'本次会话正在使用 '+label(scope)+'。':'';
      ready=true;save.disabled=false;select.disabled=false;edit();
      if(mode==='harness'&&!options.harness&&!options.pairLocal){
        status.textContent='当前组织尚未为你登记 Harness。可选组织默认回答或使用个人模型。';
      }
    }catch{if(seq===opening&&dialog.open)status.textContent='暂时无法读取连接设置。请检查本机组织服务，关闭后可重试。';}
  }
  const changeRoute=()=>{editedCredentials();edit();};
  select.addEventListener('change',changeRoute);
  form.elements.harness.addEventListener('change',changeRoute);
  function editedCredentials(){
    ++attempt;test.disabled=false;loadModels.disabled=false;
    status.textContent='';form.elements.consent.checked=false;
  }
  keyField.addEventListener('input',()=>{resetCatalog();editedCredentials();});
  form.elements.model.addEventListener('input',()=>{catalog.value='';editedCredentials();});
  form.elements.port.addEventListener('input',editedCredentials);
  catalog.addEventListener('change',()=>{form.elements.model.value='';manual.open=false;editedCredentials();});
  async function readModels(focus){
    if(!ready||loadModels.disabled||!['openai','anthropic'].includes(select.value)||scope!==deliveryScope()||!validKey())return;
    const seq=++attempt,opened=opening;
    loadModels.disabled=true;status.textContent='正在向服务商读取模型目录…';
    try{
      const result=await organizationRequest('/api/agent-models',{provider:select.value,key:currentKey()},scope);
      if(seq!==attempt||opened!==opening||!dialog.open)return;
      if(!Array.isArray(result.models)||!result.models.length){
        status.textContent=result.error==='auth'?'密钥未通过验证。':'无法读取可用模型，可手动填写模型 ID。';manual.open=true;return;
      }
      form.elements.consent.checked=false;form.elements.model.value='';
      catalog.replaceChildren(new Option('选择回答模型',''),...result.models.map(id=>new Option(id,id)));
      const preferred=active?.scope===scope&&active.provider===select.value?active.model:
        (select.value==='openai'?'gpt-5.4-mini':'claude-haiku-5-5');
      if(result.models.includes(preferred))catalog.value=preferred;
      else if(result.models.length===1)catalog.value=result.models[0];
      catalog.parentElement.hidden=false;manual.open=false;if(focus)catalog.focus();
      status.textContent=catalog.value?'已选 '+catalog.value+'，可更换。':
        result.more?'只显示首批模型，其他模型可手动指定。':'请选择支持文本对话的模型。';
    }catch{if(seq===attempt&&opened===opening){status.textContent='目录暂时不可用，可手动填写模型 ID。';manual.open=true;}}
    finally{if(seq===attempt&&opened===opening)loadModels.disabled=false;}
  }
  loadModels.addEventListener('click',()=>readModels(true));
  function readAfterKeyEntry(){
    if(dialog.open&&keyField.value.trim()&&!catalog.options.length&&!form.elements.model.value.trim())readModels(false);
  }
  keyField.addEventListener('change',readAfterKeyEntry);
  keyField.addEventListener('paste',()=>requestAnimationFrame(readAfterKeyEntry));
  function fields(shareEvidence){
    const connection={provider:select.value,key:currentKey(),model:selectedModel(),allow_evidence:shareEvidence};
    if(select.value==='harness')connection.harness_id=form.elements.harness.value;
    return connection;
  }
  test.addEventListener('click',async()=>{
    if(!ready||scope!==deliveryScope()||!Object.hasOwn(names,select.value))return;
    if(!validCredentials())return;
    const seq=++attempt,opened=opening;test.disabled=true;status.textContent='正在测试连接…';
    const errors={auth:'凭据未通过验证。',rate_limit:'服务已限流，请稍后再试。',unavailable:'请核对服务和模型 ID。',invalid_answer:'服务未返回可核对的结果。'};
    try{
      const result=await organizationRequest('/api/agent-test',{connection:fields(false)},scope);
      if(seq!==attempt||opened!==opening||!dialog.open)return;
      status.textContent=result.ok?'测试通过，可以使用此连接。':errors[result.error]||'连接测试失败。';
    }catch{if(seq===attempt&&opened===opening)status.textContent='当前无法完成连接测试。';}
    finally{if(seq===attempt&&opened===opening)test.disabled=false;}
  });
  dialog.querySelector('.agent-close').addEventListener('click',closeConnection);
  dialog.addEventListener('cancel',clearKey);
  // The map dismisses its chat on outside presses. A modal opened from that chat owns this press.
  dialog.addEventListener('pointerdown',event=>event.stopPropagation());
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    ++opening;clearForm();
    if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
    returnFocus=null;
  });
  disconnect.addEventListener('click',()=>{reset();toast('已清除本次会话的个人连接。');});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(save.disabled||!ready||!scope||scope!==deliveryScope()||!form.reportValidity())return;
    const provider=select.value;
    if(provider==='default')active=null;
    else if(provider==='search')active={provider,scope};
    else{
      if(!validCredentials())return;
      const key=currentKey(),model=selectedModel();
      if(!key||!model||!form.elements.consent.checked){status.textContent='请填写模型、凭据并确认发送范围。';return;}
      if(provider==='harness-new'){
        const opened=opening,seq=++attempt;
        save.disabled=true;status.textContent='正在验证本机 Harness…';
        try{
          const response=await fetchSource('/api/owner-harness',{body:{port:form.elements.port.valueAsNumber,model,key}});
          const result=await response.json();
          if(!dialog.open||opened!==opening||seq!==attempt||scope!==deliveryScope()||!form.elements.consent.checked)return;
          if(!response.ok||!result.ok)throw Error(result.error==='auth'?'令牌未通过验证。':result.error==='port'?'此端口不可登记，请检查是否已有连接。':'未收到有效的测试回答，请检查端口、模型和运行状态。');
          active={scope,provider:'harness',key,model,harnessId:result.route,routeLabel:'我的本机 Harness'};
        }catch(error){if(opened===opening&&seq===attempt)status.textContent=error.message||'本机连接失败。';return;}
        finally{if(opened===opening)save.disabled=false;}
      }else active={scope,provider,key,model};
      if(provider==='harness'){
        active.harnessId=form.elements.harness.value;
        active.routeLabel=form.elements.harness.selectedOptions[0]?.text;
      }
    }
    const fromMap=!page()&&!byId('map-connections').open;
    if(fromMap)returnFocus=null;
    closeConnection();changed();
    if(!fromMap){toast('已应用到本次会话。');return;}
    if(recipient.value==='private'&&utterance.value.trim()){
      toast('组织库回答方式已更新，当前私人草稿已保留。');expandChat();
    }else if(recipient.value!=='shelf'){recipient.value='shelf';switchAudience();}
    else expandChat();
    utterance.focus();
  });
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-agent-settings]');
    if(trigger){event.preventDefault();open(trigger,trigger.dataset.agentSettings);}
  });
  if(memberAtlas)window.openMemberPersonalConnection=(target,mode)=>{
    if(!target||!inOrg(target)||window.WAVEACROSS_GOVERNED_MAP)return;
    if(deliveryScope()!==target)setOrganization(target);
    if(deliveryScope()===target)open(document.getElementById('org-tools').querySelector('summary'),mode);
  };
  window.addEventListener('pagehide',reset);
  function connectionFor(current){
    if(!active||!current||active.scope!==current||current!==deliveryScope())return {};
    if(active.provider==='search')return {connection:{provider:'search'}};
    const connection={provider:active.provider,model:active.model,key:active.key,allow_evidence:true};
    if(active.harnessId)connection.harness_id=active.harnessId;
    return {connection};
  }
  function ask(payload,current){
    if(!current||current!==deliveryScope())throw Error('组织已切换，请在当前范围重新提问。');
    return organizationRequest('/api/ask',{...payload,...connectionFor(current)},current);
  }
  return Object.freeze({reset,label,ask,open});
})();
