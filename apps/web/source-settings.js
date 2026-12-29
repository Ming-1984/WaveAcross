const {refreshConnectorStatuses,manualSources,connectorsView,openSourceDialog}=(()=>{
  const connectorSetup={
    tencent:{name:'腾讯会议',scope:'读取授权创建者近七天的云录制与已生成纪要，或部署指定的一场会议。'},
    feishu:{name:'飞书研究群',scope:'仅读取所选群近 24 小时的文本和富文本消息。'},
    wecom:{name:'企业微信 · 内部群存档',scope:'存档由企业管理员启用，这里显示同步状态，原文保存在企业内。'}
  };
  function connectorHealth(key){
    const archive=key==='wecom',data=archive?wecomArchiveStatus:sourceCoverage[key];
    const state=!isLive?'offline':data?.state||'waiting';
    if(!archive&&state==='ready'&&Object.keys(data.unavailable||{}).length)return ['attention','部分材料待核'];
    if(key==='tencent'&&sourceAdmin.tencent?.confirm)return ['attention','待确认账号'];
    if(key==='tencent'&&sourceAdmin.tencent?.waiting)return ['neutral','等待腾讯授权'];
    if(!archive&&sourceAdmin[key]?.enabled&&!sourceAdmin[key]?.connected)return ['neutral','可连接'];
    return ({
      offline:['neutral','本机服务未连接'],unconfigured:['neutral','未配置'],waiting:['neutral','等待读取'],
      awaiting:['neutral','等待首次同步'],disabled:['neutral','已停用'],ready:['good','已连接'],active:['good','已连接'],
      denied:['attention','授权受限'],retry:['attention','读取失败'],unavailable:['attention','状态不可用'],stale:['attention','同步延迟']
    })[state]||['neutral','等待确认'];
  }
  function sourceSyncText(key){
    const info=key==='wecom'?wecomArchiveLabel():sourceStatus[key];
    return info==='未配置 · 未连接'?'':info;
  }
  function connectorDetail(key,expanded){
    const setup=connectorSetup[key],[tone,label]=connectorHealth(key);
    const info=sourceSyncText(key);
    return '<section class="source-service" data-source-service="'+key+'">'+(key==='tencent'?'<div data-start-source>'+quickTencentAction()+'</div>':'')+'<details'+(expanded?' open':'')+'><summary>'+
      '<span class="source-service-heading"><strong>'+esc(setup.name)+'</strong>'+(isLive?'<span class="source-state" data-tone="'+tone+'" data-source-status role="status">'+esc(label)+'</span>':'')+'</span></summary>'+
      '<p class="source-scope">'+esc(setup.scope)+'</p>'+
      (key==='wecom'?'<div data-archive-setup>'+archiveSetup()+'</div>':'<div data-source-admin data-state="'+esc(sourceAdminState(key))+'">'+sourceAdminPanel(key)+'</div>')+
      '<p class="source-sync" data-source-info>'+esc(info)+'</p>'+
      (key==='wecom'?'':'<div data-source-recent>'+sourceRecent(key)+'</div><div data-source-next>'+sourceAgentLink(key)+'</div><div data-source-history>'+journalLinks(key)+'</div>')+
      '</details></section>';
  }
  function quickTencentAction(){
    const s=sourceAdmin.tencent;
    return isLive&&deliveryScope()==='lab'&&s?.enabled&&!s.connected&&!s.waiting&&!s.confirm?sourceControl('start','连接腾讯会议'):'';
  }
  function setupInstructions(key,missing){
    if(!missing?.length)return '';
    return '<details class="setup-gaps"><summary>管理员配置状态</summary><ul>'+missing.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul></details>';
  }
  function applicationForm(key,replace=false){
    const feishu=key==='feishu';
    const input=(label,name,type='text')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" required maxlength="2048" autocomplete="off" spellcheck="false"></label>';
    const form='<form data-register-application="'+key+'" autocomplete="off"><p>使用组织已有的'+(feishu?'飞书自建应用。':'腾讯会议应用。回调路径为 /oauth/tencent/callback。')+'</p>'+
      input(feishu?'App ID':'SDK ID','id')+input(feishu?'App Secret':'SDK Secret','secret','password')+
      (feishu?'':input('企业 ID','corp')+input('已登记的 HTTPS 回调地址','redirect','url'))+
      '<button type="submit" class="primary">'+(feishu?'验证应用并列出群聊':'保存应用，继续账号授权')+'</button><p role="status"></p></form>';
    return replace?'<details><summary>更新应用凭据</summary>'+form+'</details>':form;
  }
  function archiveSetup(){
    if(!isLive||!wecomArchiveStatus)return '';
    const missing={
      'missing-path':'将企业读取器的存档台账关联到工作台（OM_WECOM_ARCHIVE_DB）。',
      'missing-ledger':'当前台账文件不存在。请启动企业读取器，并核对服务端的台账位置。',
      unbound:'台账尚未绑定此组织。请由企业管理员核验内部群并启用读取器。'
    }[wecomArchiveStatus.setup];
    if(missing)return setupInstructions('wecom',[missing]);
    if(wecomArchiveStatus.state==='awaiting')return '<p>读取器已绑定，等待首次成功同步。</p>';
    return '';
  }
  function sourceAgentLink(key){
    return isLive&&(sourceAdmin[key]?.connected||sourceCoverage[key]?.state==='ready')?
      '<details data-source-automation="'+key+'"><summary>自动整理新到资料</summary><div data-automation-slot></div></details>':'';
  }
  function sourceRecent(key){
    if(!isLive||deliveryScope()!=='lab')return '';
    const latest=readableReceipts().filter(item=>item.provider===key).sort((a,b)=>
      (b.receivedAt||0)-(a.receivedAt||0)||Date.parse(b.at)-Date.parse(a.at))[0];
    return latest?'<details data-latest-receipt><summary>最新到件 · '+esc(latest.name)+'</summary><blockquote>'+esc((latest.body||'').slice(0,240))+'</blockquote>'+
      linkTo('receipt',latest.key,'最新可读到件 · '+latest.name,'textlink')+'</details>':'';
  }
  let feishuDirectory=null,feishuLoading=false,feishuError='';
  let tencentConsentLink='',tencentAttempt=0;
  function sourceAdminState(key){
    return JSON.stringify([sourceAdmin[key]||{},key==='feishu'?[feishuDirectory,feishuLoading,feishuError]:tencentConsentLink]);
  }
  const sourceControl=(action,label)=>'<button type="button" class="secondary outline" data-connect-action="'+action+'">'+esc(label)+'</button>';
  function groupPicker(){
    let body='';
    if(feishuLoading)body+='<p role="status">正在读取可选群…</p>';
    if(feishuError)body+='<p role="status">'+esc(feishuError)+'</p>'+sourceControl('groups','重新读取群列表');
    if(feishuDirectory){
      const {groups,next,history}=feishuDirectory,single=groups.length===1&&!next&&history.length===1;
      if(groups.length)body+='<label>研究群<select data-source-group>'+(single?'':'<option value="">选择研究群</option>')+
        groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select></label>'+sourceControl('choose','连接所选群');
      else body+='<p>此页没有可选群。请先将机器人添加到研究群。</p>'+sourceControl('groups','重新读取群列表');
      if(history.length>1)body+=sourceControl('prev','上一页群组');
      if(next)body+=sourceControl('next','下一页群组');
    }
    if(feishuError||feishuDirectory&&!feishuDirectory.groups.length)body+='<details><summary>输入群 ID</summary><label>群 ID<input type="text" data-source-chat maxlength="131" placeholder="oc_…" autocomplete="off"></label>'+sourceControl('verify','核验并连接此群')+'</details>';
    return body;
  }
  function sourceAdminPanel(key){
    if(!isLive||deliveryScope()!=='lab'||!sourceAdmin[key])return '';
    const state=sourceAdmin[key],control=sourceControl;
    if(!state.enabled&&state.registerable)return applicationForm(key);
    if(!state.enabled&&state.notice)return '<p role="status">'+esc(state.notice)+'</p>';
    if(key==='feishu'&&state.canVerify)return '<p>研究群由服务端指定。</p>'+control('verify','核验指定群权限');
    if(!state.enabled)return state.missing?.length?setupInstructions(key,state.missing):
      (sourceCoverage[key]?.state==='ready'?'<p>此来源已由服务端配置。</p>':'');
    const lines=[];
    if(state.connected&&state.target)lines.push('<p>'+esc((key==='feishu'?'已连接研究群 · ':'已连接腾讯账号 · ')+state.target)+'</p>');
    if(key==='tencent'){
      if(state.confirm)lines.push(control('confirm','确认绑定腾讯账号 '+state.confirm),control('cancel','取消'));
      else if(state.waiting)lines.push('<p>等待腾讯授权，完成后此处会更新。</p>',tencentConsentLink?
        '<a href="'+esc(tencentConsentLink)+'" target="_blank" rel="noopener noreferrer">打开腾讯授权</a>':control('start','重新打开腾讯授权'),control('cancel','取消本次授权'));
      else lines.push(control('start',state.connected?'重新授权腾讯会议':'连接腾讯会议'));
    }else if(!state.connected)lines.push(groupPicker());
    if(state.notice)lines.push('<p role="status">'+esc(state.notice)+'</p>');
    if(state.connected)lines.push(control('disconnect','断开本组织接入'));
    if(state.registerable&&!state.waiting&&!state.confirm)lines.push(applicationForm(key,true));
    return lines.join(' ');
  }
  async function loadFeishuDirectory(action='groups'){
    if(feishuLoading||!isLive||deliveryScope()!=='lab'||!sourceAdmin.feishu?.enabled||sourceAdmin.feishu.connected)return;
    const history=action==='groups'?[null]:action==='prev'?feishuDirectory.history.slice(0,-1):[...feishuDirectory.history,feishuDirectory.next];
    const payload={provider:'feishu',action:'groups'};
    if(history.at(-1))payload.cursor=history.at(-1);
    feishuLoading=true;feishuError='';refreshConnectorStatuses();
    try{
      const data=await sourceJSON('/api/source-connections',{body:payload,error:'暂时无法读取群列表。'});
      if(deliveryScope()!=='lab'||sourceAdmin.feishu?.connected||!sourceAdmin.feishu?.enabled)return;
      if(data.next&&history.includes(data.next))throw Error('群列表分页重复，请重新读取。');
      feishuDirectory={groups:data.groups,next:data.next,history};
    }catch(error){feishuError=error.message||'读取群列表失败。';}
    finally{feishuLoading=false;refreshConnectorStatuses();}
  }
  document.addEventListener('toggle',event=>{
    const details=event.target;
    if(details.matches?.('[data-source-service="feishu"] > details[open]')&&!feishuDirectory&&!feishuError)loadFeishuDirectory();
    if(details.matches?.('[data-source-automation]')){
      const slot=details.querySelector('[data-automation-slot]');
      if(!details.open){slot.replaceChildren();return;}
      if(!slot.childElementCount){
        slot.innerHTML=receiptAgentControls();
        mountReceiptAgent(slot.firstElementChild,details.dataset.sourceAutomation);
      }
    }
  },true);
  function openTencentConsent(){
    const popup=window.open('about:blank','_blank','popup,width=600,height=740');
    if(popup){
      popup.opener=null;
      try{popup.sessionStorage.setItem('wa.tencent.consent','popup');}catch{}
      popup.document.title='腾讯会议授权';
      popup.document.body.textContent='正在打开腾讯会议授权…';
    }
    return popup;
  }
  document.addEventListener('submit',async event=>{
    const form=event.target.closest('[data-register-application]');
    if(!form||!isLive||deliveryScope()!=='lab')return;
    event.preventDefault();
    const provider=form.dataset.registerApplication,button=form.querySelector('button'),status=form.querySelector('[role=status]');
    if(button.disabled)return;
    const application=Object.fromEntries(new FormData(form));form.elements.secret.value='';
    const section=form.closest('[data-source-service]');
    const popup=provider==='tencent'?openTencentConsent():null;
    button.disabled=true;status.textContent='正在保存应用…';
    try{
      const result=await sourceJSON('/api/source-connections',{
        body:{provider,action:'register',application},error:'保存失败，请重试。'
      });
      if(!section.isConnected||deliveryScope()!=='lab'){popup?.close();return;}
      status.textContent='应用凭据已保存。';
      sourceAdmin=result.connections;
      if(provider==='feishu'){feishuDirectory=null;feishuError='';}
      refreshConnectorStatuses();
      if(provider==='tencent'){
        const start=section.querySelector('[data-connect-action=start]');
        if(start)await updateSource(start,popup);else popup?.close();
      }
    }catch(e){popup?.close();status.textContent=e.message||'保存失败，请重试。';}
    finally{button.disabled=false;}
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-connect-action]');
    if(!button||!isLive||deliveryScope()!=='lab')return;
    updateSource(button,button.dataset.connectAction==='start'?openTencentConsent():null);
  });
  async function updateSource(button,consentWindow){
    const section=button.closest('[data-source-service]'),provider=section.dataset.sourceService,action=button.dataset.connectAction;
    if(['groups','prev','next'].includes(action)){loadFeishuDirectory(action);return;}
    if(action==='disconnect'&&!window.confirm('断开后，本组织将停止同步这个来源。是否继续？'))return;
    const payload={provider,action:action==='choose'?'verify':action},input=section.querySelector(action==='choose'?'[data-source-group]':'[data-source-chat]');
    if(payload.action==='verify'&&input){
      payload.chat=input.value.trim();
      if(!/^oc_[A-Za-z0-9_-]{1,128}$/.test(payload.chat)){toast(action==='choose'?'请先选一个研究群。':'请输入有效的群 ID。');input.focus();return;}
    }
    button.disabled=true;
    try{
      const data=await sourceJSON('/api/source-connections',{body:payload,error:'无法更新当前组织的来源。'});
      if(!section.isConnected||deliveryScope()!=='lab'){consentWindow?.close();return;}
      if(provider==='tencent')tencentAttempt++;
      if(action==='start'){
        const url=new URL(data.authorizeUrl);
        if(url.origin!=='https://meeting.tencent.com'||url.pathname!=='/marketplace/authorize.html')throw Error('授权地址无效。');
        sourceAdmin.tencent={...sourceAdmin.tencent,waiting:true,confirm:null,notice:''};
        const attempt=tencentAttempt;
        tencentConsentLink=consentWindow&&!consentWindow.closed?'':url.href;
        section.querySelector('details').open=true;
        refreshConnectorStatuses();
        if(!tencentConsentLink)consentWindow.location.replace(url.href);
        // The server expires a pending authorization after five minutes.
        const deadline=AbortSignal.timeout(300000);
        const active=()=>!deadline.aborted&&attempt===tencentAttempt&&section.isConnected&&deliveryScope()==='lab';
        const poll=async()=>{
          if(!active())return;
          try{
            const {connections}=await sourceJSON('/api/source-connections',{signal:deadline});
            if(active()){
              sourceAdmin=connections;
              if(!sourceAdmin.tencent?.waiting)tencentConsentLink='';
              refreshConnectorStatuses();
              if(!sourceAdmin.tencent?.waiting){consentWindow?.close();return;}
            }
          }catch{}
          if(active()&&!consentWindow?.closed)setTimeout(poll,1500);
        };
        setTimeout(poll,1000);return;
      }
      if(data.connections)sourceAdmin=data.connections;
      if(provider==='feishu'&&['verify','disconnect'].includes(payload.action)){feishuDirectory=null;feishuError='';}
      refreshConnectorStatuses();
      if(['verify','confirm','disconnect'].includes(payload.action)){
        toast(action==='disconnect'?'已断开。':payload.action==='verify'?'已核验研究群读取权限。':'已绑定腾讯会议账号。');
        const request=++sourceRequest;
        try{
          applySourceFeed(await sourceJSON('/api/feed'),request);
          refreshIntake();
        }catch{toast('连接状态已保存，资料将在下次同步时刷新。');}
      }
    }catch(error){consentWindow?.close();toast(error.message||'暂时无法更新来源。');}
    finally{button.disabled=false;}
  }
  function refreshConnectorStatuses(){
    for(const service of document.querySelectorAll('[data-source-service]')){
      const key=service.dataset.sourceService,[tone,label]=connectorHealth(key);
      const status=service.querySelector('[data-source-status]'),info=service.querySelector('[data-source-info]');
      const quick=service.querySelector('[data-start-source]');
      if(quick&&Boolean(quick.firstElementChild)!==Boolean(quickTencentAction()))quick.innerHTML=quickTencentAction();
      if(status){
        if(status.textContent!==label)status.textContent=label;
        status.dataset.tone=tone;
      }
      const detail=sourceSyncText(key);
      if(info.textContent!==detail)info.textContent=detail;
      const archive=service.querySelector('[data-archive-setup]');
      if(archive){const setup=archiveSetup();if(archive.dataset.view!==setup){archive.innerHTML=setup;archive.dataset.view=setup;}}
      const history=service.querySelector('[data-source-history]');
      const controls=service.querySelector('[data-source-admin]');
      if(controls){
        const state=sourceAdminState(key);
        if(controls.dataset.state!==state){controls.innerHTML=sourceAdminPanel(key);controls.dataset.state=state;}
        const next=service.querySelector('[data-source-next]'),target=sourceAgentLink(key);
        if(Boolean(next.firstElementChild)!==Boolean(target))next.innerHTML=target;
        if(key==='feishu'&&service.querySelector('details').open&&!feishuDirectory&&!feishuError&&!feishuLoading)loadFeishuDirectory();
        const recent=service.querySelector('[data-source-recent]'),link=sourceRecent(key);
        if(recent.dataset.link!==link){const expanded=recent.querySelector('details')?.open;recent.innerHTML=link;recent.dataset.link=link;if(expanded&&recent.firstElementChild)recent.firstElementChild.open=true;}
      }
      if(history){
        const run=sourceJournal[key],revision=run?[run.through,run.versions,run.gaps].join('/'):'';
        if(history.dataset.revision!==revision){
          const focused=history.contains(document.activeElement)?document.activeElement.getAttribute('href'):null;
          history.innerHTML=journalLinks(key);history.dataset.revision=revision;
          if(focused)[...history.querySelectorAll('a')].find(a=>a.getAttribute('href')===focused)?.focus({preventScroll:true});
        }
      }
    }
  }
  const manualSources={
    wechat:{name:'普通微信群',kind:'微信群选摘'},
    zoom:{name:'Zoom',kind:'Zoom 会议记录'},
    teams:{name:'Microsoft Teams',kind:'Microsoft Teams 会议记录'},
    meet:{name:'Google Meet',kind:'Google Meet 会议记录'},
    slack:{name:'Slack',kind:'Slack 消息'},
    telegram:{name:'Telegram',kind:'Telegram 消息'}
  };
  function importLinks(keys){
    return keys.map(key=>linkTo('import-channel',key,manualSources[key].name,'section-link')).join('');
  }
  function connectorsView(){
    return panelFrame('资料来源',connectorContent(false));
  }
  function openSourceDialog(){
    const dialog=byId('map-connections');
    if(dialog.open)return;
    dialog.querySelector('[data-connect-content]').innerHTML=connectorContent(true);
    dialog.showModal();
    dialog.querySelector('button').focus({preventScroll:true});
  }
  {
    const dialog=byId('map-connections');
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>dialog.querySelector('[data-connect-content]').replaceChildren());
    dialog.addEventListener('click',e=>{
      if(e.target.closest('a[href^="#"]'))dialog.close();
    });
    dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
    window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();});
  }
  function connectorContent(inMap){
    const scoped=isLive?deliveryScope()==='lab':inScope(['lab']),selected=page()?.id;
    const personal=inMap&&isLive&&deliveryScope()?'<button type="button" class="textlink" data-agent-settings="current">设置回答模型</button>':'';
    return '<div class="reader-page source-page">'+(inMap?'':title('来源与接入'))+
      (isLive&&scoped?(liveConfig?.personalSources?'<button type="button" data-official-personal>连接我的会议与群聊</button>':!liveConfig?.governancePortal&&liveConfig?.memberships?'<p>重启本机工作台后可使用个人官方连接。</p>':''):'')+
      '<section aria-labelledby="source-auto"><div class="source-section-heading"><h2 id="source-auto">组织自动接入'+(!isLive&&scoped?' <small class="source-state">本机服务未连接</small>':'')+'</h2>'+
      (scoped?linkTo('inbox','review','待审核材料','textlink'):'')+'</div>'+
      (scoped?'<div class="pico source-services" data-theme="light">'+Object.keys(connectorSetup).map(key=>connectorDetail(key,key===selected)).join('')+'</div>':
        quietEmpty(isLive&&state.org==='all'?'选择一个组织后查看来源连接。':'当前组织没有配置自动接入。'))+
      '</section>'+
      (personal?'<div class="source-personal"><div><strong>个人 Agent</strong><small data-personal-current>'+esc(WaveAgentConnection.label(deliveryScope())||'组织默认回答方式')+'</small></div>'+personal+'</div>':'')+
      (inMap?'<details class="source-manual"><summary>一次性导入</summary>':'')+'<section aria-labelledby="source-import"><div class="source-section-heading"><h2 id="source-import">手动导入</h2>'+
      linkTo('inbox','records','查看已收资料','textlink')+'</div>'+
      '<div class="manual-sources"><div><h3>获准分享的群聊摘录</h3>'+importLinks(['wechat','slack','telegram'])+'</div>'+
      '<div><h3>会议纪要与字幕</h3>'+importLinks(['zoom','teams','meet'])+'</div></div>'+
      row('ics','','导入日历','ICS 日程、改期和取消','cal')+
      row('import','','其他研究材料','实验报告、文献与代码摘录','source')+
      (!isLive?row('bulk-import','','批量导入活动','JSON Lines 格式的会议、消息与资料','layers'):'')+
      '</section>'+(inMap?'</details>':'')+'</div>';
  }

  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-official-personal],[data-official-inbox]');
    if(!trigger)return;
    if(memberAtlas){parent.WaveMemberConnections?.personal(deliveryScope(),trigger);return;}
    const scope=deliveryScope();if(!isLive||scope!=='lab')return;
    WaveOfficial.open({group:orgs[scope],valid:()=>deliveryScope()===scope,
      request:data=>fetchSource('/api/official-sources',{body:data}),
      settings:host=>{
        host.innerHTML=receiptAgentControls();
        mountReceiptAgent(host.firstElementChild,null,true);
      },
      review:item=>{
        const key=String(item.seq);
        const m=local.materials.find(r=>r.officialSeq===key&&r.sourceOrg===scope)||newDraft({officialSeq:key,topic:null,sourceOrg:scope,
          kind:item.provider==='tencent'?'腾讯会议纪要':'飞书群消息',relation:'依据',conditions:'',name:item.title,body:item.body,
          locator:(item.provider==='tencent'?'腾讯会议录制 ':'飞书原消息 ')+item.source+(item.at?' · '+item.at:'')});
        if(item.at){m.sourceAt=item.at;m.timeSource='原厂记录时间';}
        if(!m.published&&!m.rejected&&item.draft&&m.body.includes(item.draft.quote))m.officialDraft=item.draft;
        persist();
        openPanel('material',m.id);
      }},trigger,trigger.hasAttribute('data-official-inbox'));
  });
  return {refreshConnectorStatuses,manualSources,connectorsView,openSourceDialog};
})();
