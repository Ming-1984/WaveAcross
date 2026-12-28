/* Keep member authorization in this page's memory when navigating between the room and atlas. */
if(location.pathname==='/map'&&/^#(?:connectors|receipt-agent|agents|export|settings)(?:\/|$)/.test(location.hash)){
  location.replace('/'+location.hash);
}
const mapViewport=el('member-map-viewport');
let mapFrame=null;
let mapSession=0;
let requestedCard=new URLSearchParams(location.search).get('meeting');
const memberQuery=new URLSearchParams(location.search);
let memberLink=location.pathname==='/room'&&/^[A-Za-z0-9_-]{1,100}$/.test(memberQuery.get('topic')||'')
  ?{org:memberQuery.get('org'),topic:memberQuery.get('topic'),version:Number(memberQuery.get('version'))||null}:null;
async function followMemberLink(seq){
  const link=memberLink;
  if(!link||!token)return;
  let org=activeOrg;
  if(!accountMode()){
    const res=await memberFetch('/api/session',null);
    if(!res.ok)return;
    org=(await res.json()).organizations[0]?.id;
  }
  if(seq!==generation||memberLink!==link)return;
  memberLink=null;
  if(link.org===org)jumpFinding(link.topic,link.version);
  else el('status').textContent='此链接属于另一个组织。';
}
window.memberMapOrganization='';
window.memberMapMessages=[];window.memberMapFindings=[];
const contexts=new Map();
function roomContext(org){
  if(!contexts.has(org))contexts.set(org,{messages:[],findings:[],signature:''});
  return contexts.get(org);
}
function publishContexts(){
  window.memberMapMessages=[...contexts.values()].flatMap(c=>c.messages);
  window.memberMapFindings=[...contexts.values()].flatMap(c=>c.findings);
  mapFrame?.contentWindow?.memberContextChanged?.();
}
function showMemberSurface(){
  el('signin').hidden=Boolean(token);
  const onMap=location.pathname==='/map'&&!!window.memberMapOrganization;
  const entering=onMap&&mapViewport.hidden;
  document.body.classList.toggle('member-map-open',onMap);
  mapViewport.hidden=!onMap;
  if(onMap&&!mapFrame){
    mapFrame=document.createElement('iframe');mapFrame.title='组织会议地图与时间线';
    mapFrame.src='/member-atlas';mapViewport.append(mapFrame);
  }else if(entering&&mapFrame){
    mapFrame.contentWindow?.memberContextChanged?.();mapFrame.contentWindow?.pullCatalog?.();
  }
  if(!token){
    el('title').textContent='登录 WaveAcross';
    el('login').querySelector('button').textContent=location.pathname==='/map'?'进入组织地图':'进入讨论室';
  }
}
function memberMapSession(organization){
  window.memberMapOrganization=organization;el('enter-map').hidden=false;showMemberSurface();
}
function memberMapReady(frame){
  if(!requestedCard||frame!==mapFrame?.contentWindow)return;
  const id=/^[1-9]\d*$/.test(requestedCard)?'org-meeting-'+requestedCard:'';
  requestedCard=null;
  if(id&&frame.getMeeting(id))frame.selectMeeting(id);
  else frame.toast('这场会议已撤下或不在当前组织。');
}
function clearMemberMap(){
  window.WaveOfficial?.reset();
  mapSession++;
  if(el('member-connections').open)el('member-connections').close();
  window.memberMapOrganization='';mapFrame?.remove();mapFrame=null;
  contexts.clear();
  window.memberMapMessages=[];window.memberMapFindings=[];
  mapViewport.hidden=true;document.body.classList.remove('member-map-open');el('enter-map').hidden=true;
}
function updateMemberMessages(items,org=activeOrg){
  if(!items.length)return;
  const c=roomContext(org),byId=new Map(c.messages.map(m=>[m.id,m]));
  for(const m of items)byId.set(m.id,{...m,scope:org?'group:'+org:'lab'});
  c.messages=[...byId.values()].sort((a,b)=>a.id-b.id).slice(-180);publishContexts();
}
function updateMemberFindings(items,org=activeOrg){
  const c=roomContext(org),signature=JSON.stringify(items);
  if(c.signature===signature)return;
  c.signature=signature;c.findings=items.map(f=>({...f,scope:org?'group:'+org:'lab'}));publishContexts();
}
async function refreshOtherContexts(seq){
  await Promise.all(window.memberOrganizations.filter(g=>g.id!==activeOrg).map(async g=>{
    const cursor=roomContext(g.id).messages.at(-1)?.id;
    try{
      const [mr,fr]=await Promise.all([memberFetch('/api/room'+(cursor?'?after='+cursor:''),g.id),memberFetch('/api/findings',g.id)]);
      if(!mr.ok||!fr.ok)throw Error();
      const [messages,findings]=await Promise.all([mr.json(),fr.json()]);
      if(generation===seq){updateMemberMessages(messages.items,g.id);updateMemberFindings(findings.items,g.id);}
    }catch{if(seq===generation){contexts.delete(g.id);publishContexts();}}
  }));
}
async function openMemberMessage(id){
  const note=window.memberMapMessages.find(m=>String(m.id)===String(id));
  if(accountMode()&&(!note||!scopeName(note.scope.slice(6))))return;
  if(accountMode())setRoomScope(note.scope.slice(6));
  const started=generation;
  showMemberRoom();
  await read();
  if(generation!==started)return;
  let post=el('log').querySelector('[data-message="'+Number(id)+'"]');
  if(!post&&note){ // An older loaded map message may have moved outside the room's initial recent page.
    const seq=generation,resp=await memberFetch('/api/room?after='+(Number(id)-1),activeOrg);
    if(resp.ok){const data=await resp.json(),source=data.items.find(m=>String(m.id)===String(id));
      if(source&&seq===generation){const fragment=document.createDocumentFragment();appendMessage(fragment,source);post=fragment.firstChild;el('log').prepend(fragment);}}
  }
  if(post){post.tabIndex=-1;post.focus();post.scrollIntoView({block:'nearest'});}
}
async function memberMapRequest(path,payload,scope){
  const catalog=/^\/api\/meetings(?:\?after=\d+(?:&limit=\d+)?)?$/.test(path);
  if(!token||!(catalog||(!payload&&['/api/findings','/api/agent-options'].includes(path))||(payload&&['/api/ask','/api/agent-test','/api/agent-models'].includes(path))))throw Error('请重新进入组织');
  const org=accountMode()&&scope?.startsWith('group:')?scope.slice(6):null;
  if(accountMode()&&!scopeName(org))throw Error('此组织不可用');
  const seq=mapSession;
  const response=await memberFetch(path,org,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{});
  if(seq!==mapSession)throw Error('成员会话已结束');
  if(response.status===403){await deniedMemberScope(generation);throw Error('授权已撤销');}
  if(!response.ok)throw Error(response.status===409?'记录已有更新，请重新核对':'组织地图暂不可用');
  return response.json();
}
function showMemberRoom(scope){
  if(accountMode()&&scope?.startsWith('group:')){setRoomScope(scope.slice(6));read();}
  if(location.pathname!=='/room')history.pushState(null,'','/room');
  showMemberSurface();el('enter-map').focus();
}
async function openMemberTopic(topic,scope,version=null){
  if(accountMode()&&(!scope?.startsWith('group:')||!scopeName(scope.slice(6))))return;
  showMemberRoom(scope);const started=generation;await read();if(token&&started===generation)jumpFinding(topic,version);
}
function manageMemberGroups(){
  showMemberRoom();el('member-organizations').open=true;el('join-org').elements.invite.focus();
}
el('enter-map').onclick=()=>{
  if(location.pathname!=='/map')history.pushState(null,'','/map');showMemberSurface();
};
window.addEventListener('popstate',showMemberSurface);
showMemberSurface();

window.WaveMemberConnections=(()=>{
  const dialog=el('member-connections'),picker=el('mc-org'),content=el('mc-content'),notice=el('mc-notice');
  const sourceNames={tencent:'腾讯会议',feishu:'飞书研究群',wecom:'企业微信内部群'};
  const states={unconfigured:'尚未配置',waiting:'等待首次读取',ready:'最近读取成功',denied:'原厂授权不可用',
    retry:'读取失败，等待重试',disabled:'已停用',awaiting:'等待首次同步',stale:'同步已延迟',
    unavailable:'归档服务暂不可用',active:'最近同步成功',unknown:'状态待确认'};
  let mode='',sequence=0;
  function node(tag,text){
    const element=document.createElement(tag);element.textContent=text;return element;
  }
  function group(){
    return accountMode()?scopeName(picker.value):window.memberMapOrganization;
  }
  function scope(){
    return accountMode()?'group:'+picker.value:'lab';
  }
  async function lookup(path,seq){
    const res=await memberFetch(path,accountMode()?picker.value:null);
    if(!res.ok)throw Error(res.status===403?'当前授权无法使用此项。':'暂时无法读取，请重新打开。');
    const body=await res.json();
    if(!dialog.open||seq!==sequence||!token)throw Error('组织已变更。');
    return body;
  }
  function section(title,text){
    const part=node('section','');part.append(node('h3',title),node('p',text));content.append(part);return part;
  }
  function describeCoverage(data){
    if(!data.bound){content.append(node('p','本服务未绑定此组织的自动收件。已发布的判断仍可在该组织内查看。'));return;}
    const list=node('dl','');
    for(const source of data.items){
      let label=states[source.state]||states.unknown;
      if(source.through){
        const end=new Date(source.through),start=source.from?new Date(source.from):null;
        if(Number.isFinite(end.getTime())){
          label+=start&&Number.isFinite(start.getTime())?' · '+start.toLocaleString('zh-CN')+' 至 ':' · ';
          label+=end.toLocaleString('zh-CN');
        }
      }
      if(source.partial)label+=' · 部分材料暂不可读';
      if(source.historyGap)label+=' · 历史记录有缺口';
      list.append(node('dt',sourceNames[source.provider]),node('dd',label));
    }
    content.append(node('p','这里显示自动收件的读取状态。获准公开的摘录随议题判断发布。'),list);
  }
  function instructions(section,title,lines){
    const detail=node('details','');detail.append(node('summary',title),node('pre',lines.join('\n')));section.append(detail);
  }
  function describeAgents(data,coverage,seq){
    const personal=section('地图内的模型',data.harness?'可使用个人模型密钥或已获准的 Harness。':'可使用个人 OpenAI 或 Anthropic 密钥。此账号尚无已登记的 Harness。');
    const connect=node('button','配置本次会话');connect.type='button';
    connect.onclick=()=>{
      const target=scope(),frame=mapFrame?.contentWindow;
      if(typeof frame?.openMemberPersonalConnection!=='function'){notice.textContent='请重新进入地图后打开个人连接。';return;}
      dialog.close();frame.openMemberPersonalConnection(target);
    };
    personal.append(connect);
    if(data.harness){
      personal.append(node('p','已获准的 Harness · '+data.harnesses.map(h=>h.label).join('、')));
    }
    const realtime=section('让 Pi Web 或其他 Agent 实时查询组织',coverage.bound?
      '使用管理员单独签发的 Agent 授权。客户端可实时读取共享判断和会议，并以 Agent 身份参与讨论。':
      '当前服务没有绑定此组织的实时连接。请向该组织的管理员获取对应服务和 Agent 授权。');
    if(coverage.bound)instructions(realtime,'查看客户端设置',[
      '命令：已安装 MCP 依赖的 Python','参数：tests/browser/legacy/room_server.py 的绝对路径',
      'OM_ROOM_PORT='+location.port,'OM_ROOM_TOKEN=在客户端凭据设置中填写独立的 Agent 授权'
    ]);
    const copy=section('组织判断快照','导出当前已发布版及获准摘录。文件可交给个人 Agent，导出后的变更不会自动更新。');
    const download=node('button','下载当前组织的 JSON');download.type='button';copy.append(download);
    download.onclick=async()=>{
      download.disabled=true;notice.textContent='正在生成快照…';
      try{
        const data=await lookup('/api/member-snapshot',seq);
        const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
        const link=node('a','');link.href=url;link.download='WaveAcross-'+group().replace(/[^\p{L}\p{N}_-]/gu,'_')+'-共享判断.json';
        document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
        notice.textContent='已导出 '+data.topics.length+' 条当前判断、'+data.evidence.length+' 段共享摘录。';
      }catch(err){if(seq===sequence&&dialog.open)notice.textContent=err.message;}
      finally{download.disabled=false;}
    };
    instructions(copy,'在个人 Agent 中使用快照',['Pi Web 入口：Settings → MCP → Add MCP','命令：已安装 MCP 依赖的 Python',
      '参数 1：apps/mcp/server.py 的绝对路径','参数 2：刚下载的 JSON 文件的绝对路径']);
  }
  async function refresh(){
    const seq=++sequence;
    content.replaceChildren();notice.textContent='';
    const name=group();el('mc-scope').textContent=name&&el('mc-switch').hidden?'当前组织 · '+name:'';
    if(!name){notice.textContent='请选择要查看的组织。';return;}
    notice.textContent='正在读取…';
    try{
      if(mode==='sources'){
        const coverage=await lookup('/api/member-sources',seq);
        if(coverage.bound&&window.WaveOfficial){
          const trigger=node('button','连接我的会议与群聊');trigger.type='button';content.append(trigger);
          trigger.onclick=()=>personal(scope(),trigger);
        }
        describeCoverage(coverage);
      }else{
        const [options,coverage]=await Promise.all([lookup('/api/agent-options',seq),lookup('/api/member-sources',seq)]);
        describeAgents(options,coverage,seq);
      }
      notice.textContent='';
    }catch(err){if(seq===sequence&&dialog.open)notice.textContent=err.message;}
  }
  function personal(selectedScope,trigger){
    const selected=accountMode()&&selectedScope?.startsWith('group:')?selectedScope.slice(6):null;
    const groupName=accountMode()?scopeName(selected):window.memberMapOrganization;
    if(!groupName||!token)return;
    const original=token,session=mapSession;
    WaveOfficial.open({group:groupName,valid:()=>mapSession===session&&token===original&&(!accountMode()||scopeName(selected)===groupName),
      request:data=>memberFetch('/api/official-sources',selected,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})},trigger);
  }
  function open(kind,selected){
    if(!token||!window.memberMapOrganization||!['sources','agents'].includes(kind))return;
    const groups=window.memberOrganizations;
    mode=kind;el('mc-title').textContent=kind==='sources'?'组织数据来源':'我的 Agent';
    picker.replaceChildren(new Option('选择组织',''),...groups.map(g=>new Option(g.name,g.id)));
    picker.value=selected?.startsWith('group:')&&scopeName(selected.slice(6))?selected.slice(6):
      groups.length===1?groups[0].id:'';
    el('mc-switch').hidden=!accountMode()||groups.length<2;
    if(!dialog.open)dialog.showModal();
    refresh();
  }
  picker.onchange=refresh;el('mc-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(!dialog.open){++sequence;content.replaceChildren();notice.textContent='';picker.replaceChildren();el('mc-scope').textContent='';}
  });
  return Object.freeze({open,personal});
})();
