/* Workspace destinations and their shared document frame. */
const workSections={
  meetings:['meeting','create','agenda'],topics:['topic','new-topic','shared','publish-summary','result'],
  inbox:['receipt','material','source','archive-source','import','import-channel','ics','calendar-import','bulk-import','meeting-import','withdraw-check','source-add'],
  settings:['profiles','new-org','export'],agents:['receipt-agent'],connectors:['intake-history'],personal:['personal-agent']
};
icons.upRight='<path d="M6 18 18 6M6 6h12v12"/>';
function workGroup(type){return Object.keys(workSections).find(k=>workSections[k].includes(type))||type;}
function memberNavigationOrg(){
  const originOrg=new URLSearchParams(location.search).get('return_org');
  if(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(originOrg))return originOrg;
  return liveConfig?.governanceAgentPortal?new URL(liveConfig.governanceAgentPortal).searchParams.get('org'):'';
}
function documentFrame(label,body){
  const type=page().type,group=workGroup(type);
  const portal=liveConfig?.governancePortal;
  const groupName=portal && group==='topics'?'议题编辑':[...workNav,...workUtilities].find(item=>item[0]===group)?.[1]||label;
  const scope=state.org==='all'?(owner().orgs.length===1?orgs[owner().orgs[0]]:'全部组织'):orgs[state.org];
  const scopeControl=owner().orgs.length>1?'<select id="work-scope" aria-label="工作区组织范围"><option value="all">全部组织</option>'+owner().orgs.map(k=>'<option value="'+esc(k)+'"'+(state.org===k?' selected':'')+'>'+esc(orgs[k])+'</option>').join('')+'</select>':'<span class="scope-name">'+esc(scope)+'</span>';
  const org=portal?memberNavigationOrg():'';
  const logo=byId('map-brand').querySelector('.wordmark').outerHTML;
  const child=type==='topic'?'议题详情':type==='meeting'?'会议详情':label;
  const breadcrumb=group!==type?linkTo(group,'',groupName,'trail-parent')+icon('arrow')+'<span>'+esc(child)+'</span>':'';
  return '<div class="work-shell">'+workspaceSidebar({active:group,portal,org,tools:'#',logo})+
    '<div class="work-main"><header class="docbar workbar">'+workspaceMenuButton()+
    '<div class="work-crumb">'+breadcrumb+'</div><div class="work-tools">'+scopeControl+workspaceViews(portal,org,true)+'</div></header>'+
    '<article class="document'+(['menu','meetings','topics','inbox','settings','source-add'].includes(type)?' collection':' reader')+'"><div class="panelbody">'+body+'</div></article></div></div>';
}
function workHeading(name,action='',meta=''){
  return '<div class="work-heading"><div>'+title(name)+(meta?'<p class="work-subtitle">'+esc(meta)+'</p>':'')+'</div>'+action+'</div>';
}
function sectionHead(name,route='',text='查看全部',id=''){
  return '<div class="list-heading"><h2>'+esc(name)+'</h2>'+(route?linkTo(route,id,text,'section-link'):'')+'</div>';
}
function quietEmpty(text){return '<div class="quiet-empty">'+esc(text)+'</div>';}
function stripCard(heading,name,sub,call,type,id='',ic='cal'){
  return '<section class="focus-card"><div class="focus-context">'+icon(ic)+'<span>'+esc(heading)+'</span></div><h2>'+esc(name)+'</h2>'+
    (sub?'<p>'+esc(sub)+'</p>':'')+linkTo(type,id,call,'primary')+'</section>';
}
function reviewQueue(){return local.materials.filter(m=>rawVisible(m)&&!m.rejected&&!m.published&&
  !(m.author==='agent'&&m.refs?.some(key=>receiptByKey(key)?.candidateHandled)));}
function agendaLine(m){
  const time=m.allDay?'全天':clock(m.start),locations=locationLabel(m);
  const org=state.org==='all'&&owner().orgs.length>1?shownOrg(m):'';
  return '<a class="agenda-line" '+attr('meeting',m.id)+' href="'+routeHref('meeting',m.id)+'"><span class="agenda-time">'+esc(time)+'</span><span><strong>'+esc(m.title)+'</strong><small>'+esc([m.timeSource||m.platform,locations,org].filter(Boolean).join(' · '))+'</small></span>'+icon('arrow')+'</a>';
}
function calendarRows(rows){
  let previous='';
  return rows.map(m=>{
    const date=dayInput(m.start),head=date!==previous?'<h3 class="date-divider">'+esc(dateLabel(m.start))+'<small>UTC+8</small></h3>':'';
    previous=date;return head+agendaLine(m);
  }).join('');
}
function calendarPage(rows){
  directoryOffset=Math.min(directoryOffset,Math.floor((rows.length-1)/resultPageSize)*resultPageSize);
  return calendarRows(rows.slice(directoryOffset,directoryOffset+resultPageSize))+pageControls(directoryOffset,rows.length,'directory');
}
function menuView(){
  const index=atlasIndexForScope(),meetings=index.rows.filter(m=>!m.entryType&&m.pub<=NOW);
  const pending=reviewQueue().filter(m=>pendingAssignment(m)||canReview(m.topic));
  const topics=allTopics();
  const next=meetings.filter(m=>m.start>NOW&&!m.invitationOnly&&!m.importedArtifact).at(-1);
  const task=Object.entries(local.tasks).find(([id,t])=>canTopic(id)&&t.owner===state.member&&['已认领','待补充'].includes(t.stage));
  let feature;
  if(task)feature=stripCard('我的验证',datasets[task[0]].task,datasets[task[0]].title,'继续验证','topic',task[0],'book');
  else if(pending.length){
    const material=pending.at(-1),unfiled=pendingAssignment(material);
    feature=stripCard(unfiled?'待归题':'待我审核',material.name,unfiled?orgs[material.sourceOrg]:datasets[material.topic].title,
      unfiled?'归入议题':'核对材料','material',material.id,'source');
  }
  else if(remoteCandidateRows().length)feature=stripCard('待我审核','后台发现了待核线索','飞书研究群','查看待办','inbox','review','source');
  else if(next)feature=stripCard('下一场会议',next.title,eventClock(next)+' · '+locationLabel(next),'打开会议','meeting',next.id);
  else feature='';
  const visibleMeetings=meetings.filter(m=>m.start<=NOW).slice(0,3);
  const recentTopics=topics.slice(-3).reverse();
  let content=workHeading('工作台',linkTo('create','','发起讨论','primary'),dateLabel(NOW))+feature;
  if(!meetings.length&&!topics.length&&!pending.length){
    content+=sectionHead('近期会议')+quietEmpty('还没有会议。')+
      '<div class="source-choices">'+row('ics','','导入日历','ICS 文件','cal')+row('new-topic','','建立研究议题','','book')+'</div>';
  }else{
    content+='<section class="work-section">'+sectionHead('近期会议','meetings')+
      (calendarRows(visibleMeetings)||quietEmpty('尚无已开始的会议。'))+'</section>'+
      '<section class="work-section">'+sectionHead('研究议题','topics')+(recentTopics.map(([id])=>topicRow(id)).join('')||linkTo('new-topic','','建立第一个议题','section-link'))+'</section>';
  }
  return panelFrame('工作台',content);
}
function settingsView(){
  return panelFrame('设置',workHeading('设置')+
    (liveConfig?.governancePortal?'':sectionHead('组织与身份')+row('profiles','',owner().name,owner().role,'person'))+(!isLive?row('new-org','','创建本地组织','','plus'):'')+
    (!liveConfig?.governancePortal&&liveConfig?.catalog?'<a class="row" href="/map" target="_blank" rel="noopener noreferrer">'+icon('map')+'<span><strong>成员地图入口</strong><small>使用个人账号进入地图与讨论室</small></span>'+icon('arrow','arrow')+'</a>':'')+
    (liveConfig?.membershipMode==='local'?'<details class="ledger"><summary>邀请成员</summary><button type="button" class="secondary" data-act="issue-invite">生成成员邀请链接</button>'+
      '<details><summary>使用旧版个人授权</summary><form id="account-issue"><label class="field">成员姓名<input name="name" maxlength="80" required></label><button class="secondary">生成个人授权</button></form></details>'+
      '<div id="member-credential"></div></details><details class="ledger" id="org-members"><summary>组织成员</summary><div class="org-roster" aria-live="polite"></div></details>':'')+
    sectionHead('数据与工具')+row('connectors','','来源连接','腾讯会议、飞书和文件导入','layers')+
    row('agents','','Agent 与 MCP','个人模型、Harness 和外部客户端','agent')+row('export','','导出数据','JSON 或 Markdown','source'));
}
function sourceAddView(){
  return panelFrame('添加资料',workHeading('添加资料')+
    row('ics','','导入日历','ICS 文件或原文','cal')+row('import','','提交研究材料','为议题补充原文、反例或验证报告','book')+
    (!isLive?row('bulk-import','','批量导入文件','JSON Lines 格式的会议、消息和材料','layers'):'')+
    linkTo('connectors','','查看自动接入方式','section-link'));
}
const libraryGroups={
  meetings:[['all','全部'],['upcoming','即将开始'],['elapsed','过往记录']],
  topics:[['all','全部'],['published','已发布'],['draft','待首次发布']],
  inbox:[['records','全部资料'],['review','待审核']]
};
const libraryQueries=new Map();
function libraryKey(type,id){return [state.member,state.org,type,id].join('|');}
function libraryTab(type,id){
  if(libraryGroups[type].some(([key])=>key===id))return id;
  return libraryGroups[type][0][0];
}
function libraryToolbar(type,id){
  const tabs=libraryGroups[type],active=libraryTab(type,id),q=libraryQueries.get(libraryKey(type,active))||'';
  const label=type==='meetings'?'搜索会议':type==='topics'?'搜索议题':'搜索资料';
  return '<div class="library-toolbar"><nav aria-label="列表筛选">'+tabs.map(([k,n])=>'<a '+attr(type,k)+' href="'+routeHref(type,k)+'"'+(k===active?' class="active" aria-current="page"':'')+'>'+esc(n)+'</a>').join('')+'</nav>'+
   '<label class="library-search">'+icon('search')+'<input id="library-query" type="search" aria-label="'+label+'" placeholder="'+label+'" value="'+esc(q)+'"></label></div>';
}
function libraryRows(type,id){
  const tab=libraryTab(type,id),q=(libraryQueries.get(libraryKey(type,tab))||'').trim().toLowerCase(),has=(...parts)=>!q||parts.some(p=>String(p||'').toLowerCase().includes(q));
  let rows,display;
  if(type==='meetings'){
    const index=atlasIndexForScope();
    rows=index.rows.filter(m=>!m.entryType&&m.pub<=NOW&&(tab==='all'||(tab==='upcoming'?!m.invitationOnly&&!m.importedArtifact&&m.start>NOW:m.start<=NOW))&&(!q||has(termsFor(index,m))));
    if(tab==='upcoming')rows.reverse();
    if(tab==='all'){const upcoming=rows.filter(m=>m.start>NOW).reverse();rows=upcoming.concat(rows.filter(m=>m.start<=NOW));}
    display=meetingRow;
  }else if(type==='topics'){
    rows=allTopics().filter(([k,t])=>has(t.title,latestFinding(k))&&(tab==='all'||Boolean(approved(k).length)===(tab==='published'))).reverse();
    display=([k,t])=>row('topic',k,t.title,latestFinding(k),'book');
  }else if(tab==='review'){
    rows=reviewQueue().filter(m=>has(m.name,m.relation,datasets[m.topic]?.title)).reverse();
    rows.push(...remoteCandidateRows().filter(m=>has('飞书研究群','后台发现的待核线索',stamp(m.at))));
    display=m=>m.seq?candidateRow(m):row('material',m.id,m.name,m.relation+' · '+(datasets[m.topic]?.title||'待归题'),'source');
  }else{
    const collected=[],seen=new Set();
    const add=(kind,key,name,meta,at)=>{
      if(!has(name,meta))return;const uid=kind+'/'+key;if(seen.has(uid))return;seen.add(uid);collected.push({kind,key,name,meta,at:Date.parse(at)||0});
    };
    for(const e of readableReceipts())add('receipt',e.key,e.name,sourceNames[e.provider]+' · '+stamp(e.at),e.at);
    for(const m of local.materials)if(rawVisible(m)&&!m.rejected)add('material',m.id,m.name,materialOrigin(m)+' · '+(pendingAssignment(m)?'待归题':m.published?'已复核':'待审核'),m.createdAt);
    for(const m of atlasIndexForScope().rows)if(['archive-info','room-note'].includes(m.entryType)&&m.pub<=NOW)add('archive-source',m.id,m.title,m.platform+' · '+eventClock(m),new Date(BASE+(m.start-480)*60000).toISOString());
    rows=collected.sort((a,b)=>b.at-a.at);display=m=>row(m.kind,m.key,m.name,m.meta,'source');
  }
  if(!rows.length)return quietEmpty(q?'没有与“'+q+'”匹配的记录。':tab==='review'?'目前没有待审核材料。':type==='inbox'?'当前范围还没有资料。':tab==='all'?'当前范围还没有'+(type==='topics'?'研究议题。':'会议。'):'这个筛选范围内暂无记录。');
  return type==='meetings'?calendarPage(rows):directorySlice(rows,display);
}
function libraryView(type,id){
  const heading=type==='meetings'?'会议':type==='topics'?(liveConfig?.governancePortal?'议题编辑':'研究议题'):'资料箱';
  const action=type==='meetings'?['create','发起讨论']:type==='topics'?['new-topic','建立议题']:['source-add','添加资料'];
  return panelFrame(heading,workHeading(heading,linkTo(action[0],'',action[1],'primary'))+libraryToolbar(type,id)+
    '<div id="library-results" class="directory" aria-label="'+heading+'列表">'+libraryRows(type,id)+'</div>'+
    (type==='inbox'&&isLive&&liveConfig?.personalSources&&deliveryScope()==='lab'?'<button type="button" data-official-inbox>成员提交的资料</button>':'')+
    (type==='inbox'&&id==='review'?candidatePagination():'')+
    (type==='meetings'?linkTo('agenda','','地图当前时段的日程','section-link'):'')+
    (type==='topics'&&isLive?liveConfig?.memberEditions?'<a class="section-link" href="/room">查看组织研究</a>':linkTo('shared','','查看组织共享的判断','section-link'):''));
}


document.addEventListener('change',e=>{
  if(e.target.id!=='work-scope')return;
  const org=e.target.value;if(org!=='all'&&!inOrg(org))return;
  state.org=org;activeList=null;state.selected=null;saveIdentity();
  const group=workGroup(page()?.type);
  navigate([...workNav,...workUtilities].some(([r])=>r===group)?group:'menu');syncConversationScope();
});
document.addEventListener('input',e=>{
  if(e.target.id!=='library-query')return;
  const {type,id}=page(),tab=libraryTab(type,id);libraryQueries.set(libraryKey(type,tab),e.target.value);
  directoryOffset=0;byId('library-results').innerHTML=libraryRows(type,id);
});
