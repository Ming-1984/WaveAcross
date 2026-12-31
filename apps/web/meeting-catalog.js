/* The organization publishes a small meeting card. Local source documents stay in the workbench. */
let catalogCards=new Map(),catalogOffsets=new Map(),catalogRead=null;
let memberMapStarted=false;
let catalogReadFailed=false;
const governedMap=Boolean(window.WAVEACROSS_GOVERNED_MAP);
function memberMapHostVisible(){
  return parent.location.pathname===(governedMap?'/my/waveacross/map':'/map');
}
const catalogTimes={discussion:'发起时间',scheduled:'来源会议开始','all-day':'日历日期',invitation:'邀请收录时间',material:'来源材料时间'};
const materialTimeLabels=new Set(['录制文件结束时间','录制媒体开始时间','原厂录制材料时间','首次收录时间','来源创建时间']);
function catalogOwn(key,scope='lab'){
  for(const row of catalogCards.values())if(row.key===key&&row.scope===scope)return row;
  return null;
}
function catalogOverlayRows(localRows){
  const localIds=new Set(localRows.map(m=>m.id)),rows=[];
  if(governedMap&&parent!==window)for(const recording of parent.memberMapMessages||[]){
    if(!recording.recording||!Number.isSafeInteger(recording.id))continue;
    const start=readInstant(recording.at);
    if(start==null)continue;
    // A city mentioned in an excerpt need not be a participant's location.
    const fromMeeting=['Google Meet','Zoom','Microsoft Teams'].includes(recording.platform);
    const venue=readVenue(fromMeeting?'':venueLine(recording.body));
    if(recording.platform==='Microsoft Teams'&&recording.venues?.length){
      const ids=recording.venues.map(value=>placeAliases.get(normalizePlace(value).replace(/市$/,''))).filter(Boolean);
      venue.cities=venue.planned=[...new Set(ids)];
      venue.placeSource='日程地点';
    }
    rows.push({id:'recording-'+recording.id,recordingId:recording.id,catalogKind:'material',
      title:recording.name,body:recording.body,card:recording.card,original:recording.original,edit:recording.edit,start,end:start+1,pub:readInstant(recording.revision)??start,
      org:[recording.scope],...venue,multi:venue.cities.length>2,level:null,platform:recording.platform,
      timeSource:recording.platform==='Microsoft Teams'?'计划开始时间':fromMeeting?'会议开始时间':'录制开始时间',pointEvent:true,blurb:''});
  }
  if(governedMap&&parent!==window)for(const call of parent.memberMapCalls||[]){
    const start=readInstant(call.at),stop=readInstant(call.ended);
    if(start==null||!Number.isSafeInteger(call.id))continue;
    const spots=[...new Set(call.areas.map(([x,y])=>coordinatePlace((x-1800)/10,(y-900)/10)).filter(Boolean))];
    rows.push({id:'call-'+call.id,callId:call.id,closed:Boolean(call.ended),online:call.count,attending:call.attending,recaps:call.recaps,
      title:call.title,start,end:Math.max(start+1,call.ended?stop:NOW+1),pub:start,
      org:[call.scope],cities:spots,planned:spots,multi:spots.length>2,level:null,platform:'站内会议',
      timeSource:'发起时间',blurb:''});
  }
  for(const item of catalogCards.values()){
    const c=item.card;
    if(!c||(item.key&&localIds.has(item.key)))continue;
    for(const place of c.cities)reviveArea(place);
    const spots=c.cities.filter(k=>Object.hasOwn(cities,k));
    rows.push({id:'org-meeting-'+item.id,catalogId:item.id,catalogKind:c.kind,title:c.title,start:c.start,end:c.end,pub:item.seen??item.published,
      org:[item.scope],cities:spots,planned:spots,multi:spots.length>2,level:null,platform:'成员共享',joinUrl:c.join,
      timeSource:c.timeLabel||catalogTimes[c.kind],sourceZone:c.sourceZone,allDay:c.kind==='all-day',instantDiscussion:c.kind==='discussion',
      scheduledOnly:c.kind==='scheduled'||c.kind==='all-day',invitationOnly:c.kind==='invitation',pointEvent:c.end===c.start+1,
      catalogTopic:c.topic,blurb:''});
  }
  return rows;
}
async function organizationRequest(path,payload,scope){
  if(memberAtlas){
    if(governedMap&&payload)throw Error('此地图仅展示正式成员已获准查看的会议。');
    if(parent===window||!parent.memberMapRequest)throw Error('请从成员入口进入组织地图');
    return parent.memberMapRequest(path,payload,scope);
  }
  const res=await fetch(path,{cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
  if(!res.ok)throw Error(res.status===409?'记录已有更新，请重新核对':'组织地图服务暂不可用');
  return res.json();
}
async function readCatalogScope(scope,full){
  const saved=catalogOffsets.get(scope);
  let reset=full||!saved,cursor=reset?0:saved.after,visibility=reset?null:saved.visibility;
  let items=[];
  // The publications service can return a shorter page to keep its response below the byte limit.
  const pageSize=1000;
  for(;;){
    const batch=await organizationRequest('/api/meetings?after='+cursor+'&limit='+pageSize,null,scope);
    if(governedMap&&batch.bound===false){
      return {scope,bound:false,reset:full||!saved||saved.visibility!==null||saved.after!==0,items:[],after:0,visibility:null};
    }
    if(!Array.isArray(batch.items)||batch.more&&batch.after<=cursor)throw Error('地图响应不完整');
    if(cursor&&visibility!==null&&batch.visibility!==visibility){
      reset=true;cursor=0;visibility=null;items=[];continue;
    }
    for(const row of batch.items){row.scope=scope;items.push(row);}
    cursor=batch.after;visibility=batch.visibility;
    if(!batch.more)return {scope,reset,items,after:cursor,visibility};
    if(memberAtlas&&!catalogAvailable)byId('catalog-loading').textContent='正在读取组织会议 · '+items.length.toLocaleString();
  }
}
async function syncCatalog(full=false){
  while(catalogRead){await catalogRead;if(!full)return;}
  const read=async()=>{
    const scopes=memberAtlas?owner().orgs:['lab'];
    // Odoo supplies live rooms, history and shared recordings through memberContextChanged.
    const catalogScopes=governedMap&&parent.memberUsesCatalog?scopes.filter(parent.memberUsesCatalog):scopes;
    const batches=await Promise.all(catalogScopes.map(scope=>readCatalogScope(scope,full)));
    if(governedMap){
      byId('map-empty-guide').querySelector('span').textContent=!scopes.length?'加入组织后，这里会显示共享会议':batches.length===scopes.length&&batches.every(b=>b.bound===false)
        ?'所选组织的研究库尚未连接':'还没有共享到地图的会议';
    }
    let changed=false;
    for(const batch of batches){
      if(batch.reset&&!full&&catalogOffsets.has(batch.scope)){
        for(const [key,item] of catalogCards)if(item.scope===batch.scope)catalogCards.delete(key);
      }
      if(full&&!changed)catalogCards.clear();
      changed=changed||batch.reset||batch.items.length>0;
      for(const item of batch.items)catalogCards.set(item.id,item);
      catalogOffsets.set(batch.scope,{after:batch.after,visibility:batch.visibility});
    }
    const recovered=!catalogAvailable;catalogAvailable=true;catalogReadFailed=false;
    if(changed||recovered){
      invalidateAtlas();refreshClock();
      refreshMapPanels();
      if(page()?.type==='meeting'&&!document.querySelector('.catalog-share:focus-within'))renderPanel();
      if(memberAtlas&&parent!==window)parent.memberMapReady?.(window);
    }
  };
  const pending=read();catalogRead=pending;
  try{await pending;}finally{if(catalogRead===pending)catalogRead=null;}
}
function pullCatalog(full=false){
  if(memberAtlas&&!memberMapStarted)return;
  syncCatalog(full).then(()=>{if(memberAtlas){byId('catalog-sync').hidden=true;byId('catalog-loading').hidden=true;}}).catch(()=>{
    catalogAvailable=false;catalogReadFailed=true;
    if(memberAtlas){
      catalogCards.clear();catalogOffsets.clear();invalidateAtlas();refreshMapPanels();
      byId('catalog-sync').hidden=false;byId('catalog-loading').hidden=true;
    }else renderMapContext();
  });
}
async function writeCatalog(key,card,scope='lab'){
  if(catalogRead)await catalogRead;
  if(!catalogAvailable)await syncCatalog();
  const result=await organizationRequest('/api/meetings',{key,revision:catalogOwn(key,scope)?.revision||0,card},scope);
  if(catalogRead)await catalogRead;
  await syncCatalog();return 'org-meeting-'+result.id;
}
function cardFromMeeting(m,allowJoin){
  const kind=m.allDay?'all-day':m.instantDiscussion?'discussion':m.invitationOnly?'invitation':
    m.importedArtifact||['来源创建时间','首次收录时间'].includes(m.timeSource)?'material':'scheduled';
  const sourceZone=meetingSourceZone(m);
  return {title:m.title,start:m.start,end:m.end,kind,cities:m.cities||[],join:allowJoin?httpsLink(m.joinUrl):'',
    ...(sourceZone&&!m.allDay&&clockInZone(m,sourceZone)?{sourceZone}:{}),
    ...(materialTimeLabels.has(m.timeSource)?{timeLabel:m.timeSource}:{}),
    topic:isLive&&m.topic&&canTopic(m.topic)?sharedTopicId(m.topic):null};
}
async function bindPublishedMeetingToTopic(key,topic){
  if(!liveConfig?.catalog)return;
  await syncCatalog();
  const row=catalogOwn(key);
  if(row?.card&&row.card.topic!==topic)await writeCatalog(key,{...row.card,topic});
}
function catalogSharing(m){
  const row=catalogOwn(m.id),shared=!!row?.card,join=httpsLink(m.joinUrl);
  return '<details class="ledger catalog-share"><summary>组织成员地图 · '+(shared?'已共享':'未共享')+'</summary>'+
    '<p>公开到「'+esc(orgs.lab)+'」的成员地图后，成员可以看到这场讨论的主题、时间和地点。</p>'+
    (join?'<label class="privacy-check"><input type="checkbox" name="catalogJoin" '+(row?.card?.join?'checked':'')+'>同时分享入会链接</label>':'')+
    actions(button('catalog-publish',m.id,shared?'更新共享卡片':'共享到成员地图',true),shared?catalogLink(row.id):'',shared?button('catalog-withdraw',m.id,'撤下卡片'):'')+'</details>';
}
function catalogLink(id){
  const query=new URLSearchParams({meeting:String(id)});
  const scope=catalogCards.get(id)?.scope;
  if(governedMap&&scope?.startsWith('group:'))query.set('org',scope.slice(6));
  return '<a class="secondary" href="'+esc((governedMap?'/my/waveacross/map':'/map')+'?'+query)+'" target="_blank" rel="noopener noreferrer">成员地图链接 ↗</a>';
}
function meetingRecordLink(section,id,card,label){
  const count=card?.requestCount;
  const review=Number.isInteger(count)&&count>1;
  return '<a class="primary" target="_parent" href="/my/waveacross/'+section+'/'+id+
    (review?'?review=1#requests':'')+'">'+(review?'核对 '+count+' 条请求':label)+'</a>';
}
function catalogPreview(m){
  if(m.recordingId){
    const excerpt=m.body.replace(/^(?:会议地点|活动地点|地点|Location|Venue)\s*[:：][^\n]*\n/i,'').trim()||m.body;
    const link=meetingRecordLink('recordings',m.recordingId,m.card,'纪要与提醒')+suggestedEvidenceLink(m);
    const isMeet=m.platform==='Google Meet';
    const venue=m.platform==='Microsoft Teams'&&m.cities.length?'日程地点 · '+locationLabel(m):locationLabel(m);
    const heading=isMeet||m.platform==='Microsoft Teams'?'转写摘录':m.platform==='Zoom'?'AI 摘要摘录':'会议纪要';
    if(m.card){
      return panelFrame(heading+' · AI 摘选','<div class="recording-preview">'+title(m.title)+
        '<div class="recording-meta">'+esc(shownOrg(m)+' · '+m.platform)+'<br>'+esc(eventClock(m))+
        '<br>'+esc(venue)+'</div>'+eventTopicLinks(m)+meetingSummary(m,'preview',link)+'</div>');
    }
    const content='<p>'+esc(excerpt.slice(0,180)).replace(/\n/g,'<br>')+(excerpt.length>180?'…':'')+'</p>';
    return panelFrame(heading,title(m.title)+'<div class="meta">'+esc(shownOrg(m)+(isMeet?'':' · '+m.platform))+
      (hasDueReminder(m)?' · 待跟进':'')+'</div><div class="preview-when">'+esc(eventClock(m))+
      '<small>'+esc(venue)+'</small></div>'+content+eventTopicLinks(m)+actions(link));
  }
  if(m.callId){
    if(m.closed){
      const card=callCards.rows.get(m.callId);
      const link=meetingRecordLink('calls',m.callId,card,'查看会后记录');
      return panelFrame('站内会议'+(card?' · AI 摘选':''),
        '<div class="recording-preview">'+title(discussionTitle(m))+'<div class="recording-meta">'+
        esc(shownOrg(m))+' · 已结束<br>'+esc(eventTimeRange(m))+' · '+esc(locationLabel(m))+'</div>'+
        eventTopicLinks(m)+meetingSummary(m,'preview',link)+'</div>');
    }
    const link=m.attending?button('catalog-call',m.id,'在此页打开入会预览'):
      '<p>组织正式成员可查看会议聊天和获准的大致区域。'+(m.recaps?'会后由本地 AI 从聊天中摘选要点。':'')+'</p>'+
      button('catalog-call',m.id,'打开入会预览',true);
    return panelFrame('站内会议',title(discussionTitle(m))+'<div class="meta">'+esc(shownOrg(m))+' · '+
      esc(phase(m))+(m.attending?' · 你正在参会':'')+'</div><div class="preview-when">'+esc(eventClock(m))+
      '<small>'+esc(locationLabel(m))+'</small></div>'+eventTopicLinks(m)+actions(link));
  }
  const item=catalogCards.get(m.catalogId);
  const card=governedMap&&m.catalogTopic&&memberFindings().find(f=>f.scope===m.org[0]&&f.topic===m.catalogTopic);
  const summary=card?'<section class="meeting-finding"><h2>议题进展 · v'+esc(card.version)+'</h2><p>'+
    esc(card.finding)+'</p>'+(card.plan_status?'<p>'+esc(card.plan_status)+'</p>':card.next?'<p>下一步 · '+esc(card.next)+'</p>':'')+eventTopicLinks(m)+followupButton(card)+'</section>':'';
  const url=httpsLink(m.joinUrl),links=[
    m.catalogTopic?button('catalog-topic',m.catalogTopic,'查看议题与共享证据',true):'',
    url?'<a class="secondary" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">打开会议邀请 ↗</a>':''];
  links.push(catalogLink(m.catalogId));
  if(item?.key)links.push(button('catalog-withdraw',m.id,'撤下我的卡片'));
  return panelFrame('组织会议',title(m.title)+'<div class="meta">'+esc(orgs[m.org[0]])+' · 成员共享</div><div class="preview-when">'+
    previewMeetingTimes(m)+'<small>'+esc(locationLabel(m))+'</small></div>'+summary+actions(...links));
}
async function catalogAction(action,id,b){
  if(action==='catalog-call'&&governedMap){
    const call=getMeeting(id);
    if(call?.callId&&!call.closed)parent.joinOrganizationCall(call.callId,call.org[0]);
    return;
  }
  if(action==='catalog-topic'){
    if(memberAtlas){
      const meeting=getMeeting(page()?.id);
      parent.openMemberTopic(id,meeting?.org[0],undefined,meeting?.catalogId);
    }else navigate('shared',id);
    return;
  }
  const m=getMeeting(id);if(!m||!allowed(m))return;
  const key=m.catalogId?catalogCards.get(m.catalogId)?.key:m.id;
  if(!key)return;
  b.disabled=true;
  try{
    const remove=action==='catalog-withdraw';
    const card=remove?null:cardFromMeeting(m,!!b.closest('.catalog-share')?.querySelector('input:checked'));
    if(card&&!card.topic)card.topic=catalogOwn(key)?.card?.topic||null;
    await writeCatalog(key,card,m.org[0]);
    if(remove&&m.catalogId)closePanel();else renderPanel();
    toast(remove?'已从组织地图撤下':'组织成员地图已更新');
  }catch(err){pullCatalog();toast(err.message);}
  finally{b.disabled=false;}
}
function startMeetingCatalog(){
  if(!memberAtlas&&!liveConfig?.catalog)return;
  if(memberAtlas){
    if(parent===window){location.replace(governedMap?'/my/waveacross/map'+location.search:'/map');return;}
    document.body.classList.add('member-atlas');
    const groups=parent.memberOrganizations||[];
    if(groups.length){
      owner().orgs=groups.map(g=>'group:'+g.id);owner().reviews=[];
      for(const g of groups)orgs['group:'+g.id]=g.name;
      byId('org-tools').querySelector('[data-org-tool=groups]').hidden=false;
    }else orgs.lab=parent.memberMapOrganization||'成员地图';
    byId('map-query').placeholder='搜索会议、消息或议题';byId('map-query').setAttribute('aria-label','搜索会议、消息、议题或城市');
    byId('menu').innerHTML='讨论室 '+icon('arrow');byId('menu').setAttribute('aria-label','进入组织讨论室');
    if(governedMap){
      owner().orgs=groups.map(group=>'group:'+group.id);
      document.body.classList.add('governed-atlas');
      if(!groups.length){
        const link=document.createElement('a');
        link.href='/my/waveacross';link.target='_parent';link.textContent='查看组织邀请';
        byId('map-empty-guide').querySelector('span').after(link);
      }
      byId('menu').innerHTML='组织研究 '+icon('arrow');byId('menu').setAttribute('aria-label','返回组织研究');
      byId('map-query').placeholder='搜索会议、消息、议题或城市';byId('map-query').setAttribute('aria-label',byId('map-query').placeholder);
      byId('search-kind').querySelector('[value=info]').textContent='群消息';
      byId('map-empty-guide').querySelector('span').textContent='还没有共享到地图的会议';
    }
    const retry=document.createElement('button');retry.id='catalog-sync';retry.className='secondary';retry.hidden=true;
    retry.textContent='组织地图未连接 · 重试';retry.onclick=()=>pullCatalog();byId('map-area').append(retry);
    const status=document.createElement('output');status.id='catalog-loading';status.textContent='正在读取组织会议…';byId('map-area').append(status);
    memberMapStarted=true;
    if(governedMap&&parent!==window)parent.memberMapMounted?.(window);
    memberContextChanged();
  }
  function needsCatalog(){
    if(document.hidden)return false;
    if(memberAtlas)return memberMapHostVisible();
    const type=page()?.type;
    return !isDocument(type)||['menu','meetings','meeting','create','personal','export','agenda'].includes(type);
  }
  const whenVisible=()=>{if(needsCatalog())pullCatalog();};
  whenVisible();setInterval(whenVisible,4000);
  window.addEventListener('hashchange',whenVisible);
  document.addEventListener('visibilitychange',whenVisible);
}
function syncChatTrigger(opened){
  const trigger=byId('expand-chat'),label=opened?'收起对话':'展开对话';
  const count=window.WAVEACROSS_GOVERNED_MAP?memberReminderCount():0;
  const status=count?'有 '+count+' 项待跟进':'';
  trigger.setAttribute('aria-expanded',String(opened));
  trigger.setAttribute('aria-label',label);
  trigger.toggleAttribute('data-due',!!count);
  if(status)trigger.setAttribute('aria-description',status);
  else trigger.removeAttribute('aria-description');
  trigger.title=status?label+' · '+status:label;
}
function refreshMapPanels(){
  update();
  if(['preview','atlas-list'].includes(page()?.type))renderPanel();
  if(!byId('conversation-panel').hidden)paintChat();
  else if(governedMap)syncChatTrigger(false);
  if(!byId('discovery').hidden)showDiscovery();
}
function memberContextChanged(){
  if(!memberMapStarted||!memberAtlas||parent===window)return;
  roomRows=(parent.memberMapMessages||[]).filter(note=>!note.recording);
  invalidateAtlas();
  if(!memberMapHostVisible())return;
  refreshMapPanels();
  if(page()?.type==='activity'||(governedMap&&page()?.type==='archive-source'))renderPanel();
}
async function issueMemberAccess(type,data,button){
  const box=byId('member-credential');if(!box||button.disabled)return;
  const section=button.closest('details'),buttons=[...section.querySelectorAll('button')];
  for(const b of buttons)b.disabled=true;
  box.replaceChildren();
  try{
    const response=await fetch('/api/member-'+type,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!response.ok)throw Error();
    const result=await response.json(),label=document.createElement('label'),value=document.createElement('input');
    label.className='field';label.textContent=type==='account'?'个人授权 · 仅本次显示':'本机邀请链接 · 此电脑可用，7 天内有效一次';
    value.readOnly=true;value.value=result.token||new URL('/map#invite='+encodeURIComponent(result.invite),location.origin).href;value.onclick=()=>value.select();
    label.append(value);box.append(label);value.focus();value.select();
    if(type==='account'){
      const entry=document.createElement('a');entry.href='/map?access=credential';
      entry.textContent='使用此凭据的本机入口';box.append(entry);
    }
  }catch{box.textContent='签发状态未确认，请检查组织服务。';}
  finally{for(const b of buttons)b.disabled=false;}
}
document.addEventListener('toggle',async e=>{
  if(e.target.id!=='org-members'||!e.target.open)return;
  const box=e.target.querySelector('.org-roster');
  box.textContent='正在读取成员…';
  try{
    const response=await fetch('/api/member-directory',{cache:'no-store'});if(!response.ok)throw Error();
    const {items}=await response.json();box.replaceChildren();
    for(const item of items){
      const row=document.createElement('div'),label=document.createElement('span'),remove=document.createElement('button');
      row.className='actions';label.textContent=item.name;label.title=item.id;
      remove.type='button';remove.className='secondary';remove.textContent='移出组织…';
      remove.onclick=async()=>{
        if(!remove.dataset.confirm){
          remove.dataset.confirm='1';remove.textContent='确认将「'+item.name+'」移出「'+orgs.lab+'」';
          const cancel=document.createElement('button');cancel.type='button';cancel.className='secondary';cancel.textContent='取消';
          cancel.onclick=()=>{cancel.remove();delete remove.dataset.confirm;remove.textContent='移出组织…';};row.append(cancel);return;
        }
        remove.disabled=true;
        try{
          const r=await fetch('/api/member-remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:item.id})});
          if(!r.ok)throw Error();row.remove();if(!box.children.length)box.textContent='暂无使用成员账号加入的人。';toast('已移出本组织');
        }catch{remove.disabled=false;toast('成员状态未确认，请重新打开成员列表');}
      };
      row.append(label,remove);box.append(row);
    }
    if(!items.length)box.textContent='暂无使用成员账号加入的人。';
  }catch{box.textContent='暂时无法读取成员列表。';}
},true);
