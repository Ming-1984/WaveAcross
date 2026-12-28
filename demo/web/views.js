const icons={...workspaceIcons,
  play:'<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',pause:'<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  dots:'<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  down:'<path d="m6 9 6 6 6-6"/>',arrow:'<path d="m9 6 6 6-6 6"/>',back:'<path d="m14 5-7 7 7 7"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>'
};
function icon(k,cls=''){return '<svg class="ico '+cls+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||'')+'</svg>';}
function attr(a,id){return ' data-act="'+esc(a)+'" data-id="'+esc(id??'')+'"';}
function button(a,id,label,primary=false){return '<button class="'+(primary?'primary':'secondary')+'"'+attr(a,id)+'>'+esc(label)+'</button>';}
function row(a,id,title,sub='',ic=''){const linked=['meeting','topic','receipt','material','source','inbox','meetings','topics','archive-source','ics','bulk-import','import','new-topic','new-org','profiles','connectors','agents','export','personal','settings','shared','create','result'].includes(a),tag=linked?'a':'button';return '<'+tag+(linked?' href="'+routeHref(a,id)+'"':'')+' class="row"'+attr(a,id)+'>'+(ic?icon(ic):'')+'<span><strong>'+esc(title)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'+icon('arrow','arrow')+'</'+tag+'>';}
function chip(a,id,label,on){return '<button class="chip'+(on?' active':'')+'" aria-pressed="'+Boolean(on)+'"'+attr(a,id)+'>'+esc(label)+'</button>';}
function actions(...xs){return '<div class="actions">'+xs.join('')+'</div>';}
function empty(s){return '<div class="empty">'+esc(s)+'</div>';}
function title(s){return '<h1 id="panel-title" tabindex="-1">'+esc(s)+'</h1>';}
function section(s){return '<h2>'+esc(s)+'</h2>';}
function panelFrame(k,body){
  if(isDocument(page()?.type))return documentFrame(k,body);
  const hasBack=(history.state?.depth||0)>0;
  return '<div class="panelhead"><div class="kicker">'+(hasBack?'<button class="back" aria-label="返回" data-act="back">'+icon('back')+'</button>':'')+esc(k)+'</div><button class="icon" data-act="close" aria-label="关闭面板">'+icon('close')+'</button></div><div class="panelbody">'+body+'</div>';
}
function meetingRow(m){return row('meeting',m.id,m.title,eventClock(m)+' · '+shownOrg(m),'time');}
function topicRow(k){return row('topic',k,datasets[k].title,orgs[datasets[k].org],'book');}
function calendarTrail(m){
  if(!m.calendarKey)return '';
  const cut=visibilityMinute();
  const versions=(meetingCache.groups.get(m.calendarKey)||[]).filter(v=>v.pub<=cut).sort((a,b)=>b.pub-a.pub||b.sequence-a.sequence);
  if(versions.length<2)return '';
  return '<details class="ledger"><summary>日历版本记录 · '+versions.length+'</summary><ol>'+versions.map(v=>{
    const closed=v.until<=cut?' · '+v.closedAs+'于 '+dayInput(v.until)+' '+clock(v.until):'';
    const line=orgs[v.calendarOrg]+' · '+dayInput(v.pub)+' '+clock(v.pub)+' 收到'+closed;
    return '<li><strong>'+esc(v.title)+'</strong><p>'+esc(eventTimeRange(v)+' · '+locationLabel(v))+'</p><small>'+esc(line)+'</small></li>';
  }).join('')+'</ol></details>';
}
function meetingView(id){
  const m=getMeeting(id);if(!m||!allowed(m)||m.pub>NOW)return panelFrame('会议',title('此范围内未找到会议'));
  if(m.catalogId)return catalogPreview(m);
  const topic=m.topic&&canTopic(m.topic)?datasets[m.topic]:null;
  const join=httpsLink(m.joinUrl),source=httpsLink(m.sourceUrl);
  const joinNow=join&&m.end>NOW;
  const external=(url,text,cls)=>'<a class="'+cls+'" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(text)+' ↗</a>';
  const basic=[...meetingTimeRows(m),['地点',locationLabel(m)],['组织',shownOrg(m)],['来源',m.platform+' · '+meetingOrigin(m)]];
  const main=joinNow?external(join,'打开会议邀请','primary'):button('discuss',id,'询问这场会议',true);
  const more=[joinNow?button('discuss',id,'询问这场会议'):'',m.start>NOW?button('rsvp',id,mine().rsvps.includes(id)?'取消预约':'预约这场讨论'):'',
    m.start<=NOW?button('meeting-import',id,'补充本场材料'):'',isLive?button('room-topic','','向组织提问'):'',join&&!joinNow?external(join,'查看原会议邀请','secondary'):'',source&&source!==join?external(source,m.calendarOrg?'查看原日程':'查看邀请附带资料','secondary'):'',
    isLive&&catalogOwn(id)?.card?button('copy-member-meeting',id,'复制成员会议链接'):button('copy-url','','复制本工作区位置')];
  let body=title(m.title)+'<div class="meta"><span class="status">'+esc(phase(m,NOW))+'</span></div>'+
    '<dl class="meeting-facts">'+basic.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
    (m.blurb&&m.blurb!=='由工作区成员创建。'?'<p>'+esc(m.blurb)+'</p>':'')+actions(main,button('locate',id,'在地图查看'));
  if(topic)body+=sectionHead('关联议题')+row('topic',m.topic,topic.title,latestFinding(m.topic),'book');
  body+=(m.calendarKey&&m.body?'<details class="ledger"><summary>日历说明</summary><p>'+esc(m.body)+'</p></details>':'')+calendarTrail(m)+sourceTrail(m);
  if(liveConfig?.catalog&&m.org.includes('lab'))body+=catalogSharing(m);
  const associated=allTopics().flatMap(([k])=>evidenceFor(k)).filter(s=>s.meeting_id===id&&!s.receipt);
  if(associated.length)body+=sectionHead('研究材料')+associated.slice(0,4).map(sourceRow).join('')+
    (associated.length>4?'<details class="ledger"><summary>其余 '+(associated.length-4)+' 份</summary>'+associated.slice(4).map(sourceRow).join('')+'</details>':'');
  const strength=signal(m);
  body+='<details class="meeting-tools"><summary>更多会议操作</summary>'+actions(...more)+
    (strength==null?'':'<p class="hint">来源标注的互动程度 · '+esc(['','较少','一般','较多'][strength])+'</p>')+'</details>';
  return panelFrame('会议详情',body);
}
function agenda(ms){return ms.length?directorySlice(ms,meetingRow):empty('当前时间范围暂无可见会议。');}
function personalView(){
  const person=mine(),saved=new Set(person.saved.filter(canTopic)),subscribed=new Set(person.subscribed.filter(canTopic));
  const meetingsById=person.rsvps.map(linkedMeeting).filter(Boolean).sort((a,b)=>b.start-a.start);
  const tasks=Object.entries(local.tasks).filter(([k,t])=>canTopic(k)&&t.owner===state.member);
  const groups=[
    ['tasks','我的验证',tasks.map(([k,t])=>({type:'topic',key:k,name:datasets[k].task,sub:datasets[k].title+' · '+t.stage}))],
    ['following','关注的议题',[...new Set([...saved,...subscribed])].map(k=>({type:'topic',key:k,name:datasets[k].title,sub:[saved.has(k)?'已收藏':'',subscribed.has(k)?'已订阅':''].filter(Boolean).join(' · ')}))],
    ['rsvps','预约',meetingsById.map(m=>({type:'meeting',key:m.id,name:m.title,sub:eventClock(m)}))],
    ['notes','私人笔记',Object.entries(person.notes).filter(([k,t])=>canTopic(k)&&t).map(([k,t])=>({type:'topic',key:k,name:datasets[k].title,sub:t}))]
  ];
  const available=groups.filter(g=>g[2].length);
  let body=workHeading('我的空间',button('personal-agent','','私人查询'));
  if(!available.length)return panelFrame('个人空间',body+quietEmpty('收藏议题、认领验证或预约会议后，可以在这里继续。')+linkTo('topics','','浏览研究议题','section-link'));
  const active=available.find(g=>g[0]===page().id)||available[0];
  body+='<div class="library-toolbar"><nav aria-label="个人记录">'+available.map(([id,label])=>'<a '+attr('personal',id)+' href="'+routeHref('personal',id)+'"'+(id===active[0]?' class="active" aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav></div>'+
    directorySlice(active[2],item=>row(item.type,item.key,item.name,item.sub,item.type==='meeting'?'cal':'book'));
  return panelFrame('个人空间',body);
}
function calendarView(){
  const daily=state.timeView==='days';
  const heading=daily?'选择日期':state.span===7?'回放结束日期':'回放日期';
  const range=daily?'':'<div class="chips">'+chip('span','1','按日',state.span===1)+chip('span','7','近七天',state.span===7)+'</div>';
  const legend=daily?'<div class="day-legend" aria-label="每天开始的讨论场数">'+['0','1','2–4','5–9','10+ 场'].map((label,i)=>'<span><i class="level-'+i+'"></i>'+label+'</span>').join('')+'</div>':'';
  return panelFrame('时间线',title(heading)+range+'<div id="activity-month">'+calendarGrid()+'</div>'+legend);
}
function createView(){
  const choose=needsOrganizationChoice();
  const scope=state.org==='all'?owner().orgs[0]:state.org;
  return panelFrame('会议',title('发起讨论')+'<form id="create-form"><label class="field">讨论主题<input name="title" required maxlength="100" placeholder="希望一起讨论什么？"></label><label class="field">所属组织<select name="org" required>'+(choose?'<option value="">选择发起组织</option>':'')+orgOptions()+'</select></label>'+
    '<label class="field">已有会议邀请（可选）<textarea name="invitation" rows="3" maxlength="4000" placeholder="粘贴原邀请，自动读取时间、地点和入会链接"></textarea></label>'+
    '<label class="privacy-check"><input type="checkbox" name="allowCity">发起即时讨论时，允许浏览器识别并分享我的城市</label>'+
    ((memberAtlas||liveConfig?.catalog)?'<div id="catalog-audience"'+(choose||!memberAtlas&&scope!=='lab'?' hidden':'')+'><p>主题、时间和已识别的地点将显示在「<strong>'+esc(orgs[scope])+'</strong>」的成员地图。</p><label class="privacy-check"><input type="checkbox" name="allowJoin">同时分享邀请中的入会链接</label></div>':'')+'<button class="primary">发起讨论</button></form>');
}
function needsOrganizationChoice(){return state.org==='all'&&owner().orgs.length>1;}
function orgOptions(){return Object.entries(orgs).filter(([k])=>inOrg(k)).filter(([k])=>state.org==='all'||state.org===k).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('');}
function view(type,id){
  switch(type){
    case 'archive-source':return archiveSourcePage(id);
    case 'atlas-list':return atlasListView();
    case 'activity':return activityPreview(id);
    case 'topic-preview':return topicMapPreview(id);
    case 'org-key':return orgKeyView();
    case 'new-org':return orgCreateView();
    case 'bulk-import':return archiveView();
    case 'preview':return meetingPreview(id);
    case 'meetings':case 'topics':case 'inbox':return libraryView(type,id);
    case 'settings':return settingsView();
    case 'source-add':return sourceAddView();
    case 'receipt':return receiptPage(id);
    case 'shared':return sharedView();
    case 'publish-summary':return publishSummaryView(id);
    case 'menu':return menuView();
    case 'meeting':return meetingView(id);
    case 'topic':return topicView(id);
    case 'calendar':return calendarView();
    case 'personal':return personalView();
    case 'create':return createView();
    case 'agents':return agentsView();
    case 'receipt-agent':return receiptAgentView(id);
    case 'profiles':return profilesView();
    case 'connectors':return connectorsView();
    case 'intake-history':return intakeHistoryView(id);
    case 'ics':return calendarViewImport();
    case 'calendar-import':return calendarImportResult(id);
    case 'export':return exportView();
    case 'import':return importView(id);
    case 'import-channel':return importView('','',id);
    case 'meeting-import':{const m=linkedMeeting(id);return m?importView(m.topic,m.id):panelFrame('会议材料',title('此会议不可见'));}
    case 'material':return materialView(id);
    case 'agenda':return panelFrame('时间线',title('会议日程')+agenda(visibleMeetings()));
    case 'city':return panelFrame('城市',title(cities[id]?.[0]||'未知城市')+agenda(visibleMeetings().filter(m=>places(m).includes(id))));
    case 'routes':return panelFrame('会议连线',title('这条线上的会议')+agenda(id.split(',').map(getMeeting).filter(m=>m&&allowed(m)&&known(m))));
    case 'personal-agent':return panelFrame('私人查询',title('我的 Agent')+actions(button('discuss','','打开私人查询',true)));
    case 'new-topic':return newTopicView();
    case 'source':{
      const [k]=id.split('|'),src=evidenceFor(k).find(v=>v.id===id);
      if(!src)return panelFrame('来源证据',title('此来源不可见'));
      return panelFrame('来源证据',title(src.name)+'<div class="meta">'+esc(src.locator+' · '+src.relation)+'</div><blockquote>'+esc(src.body)+'</blockquote>'+section('适用条件')+'<p>'+esc(src.conditions)+'</p>'+topicRow(k)+(src.meeting_id?meetingRow(getMeeting(src.meeting_id)):''));
    }
    case 'result':return resultView(id);
    case 'withdraw-check':return panelFrame('来源管理',title('撤回这份材料？')+'<p>引用这份材料的本地版本将标记为撤回，关联验证可重新补充。已导出的副本需另行更新。</p>'+actions(button('withdraw',id,'确认撤回',true),button('back','','返回')));
    case 'guide':return panelFrame('地图说明',title('地图怎么读')+'<p>圆点标出来源中的地点。虚线连接同一场会议的两地，多地会议用菱形节点汇合。有来源信号时，线的深浅随互动程度和时间变化。</p><p>活动密集时，圆内显示去重后的活动记录数，色环区分主要组织。点圆可查看这些活动；未定位的记录也能从搜索和时间线找到。</p><p class="hint">拖动可改变视野，滚轮或双指可缩放。下方每个点是一天，绿色越深，当天开始的讨论越多。点日期切换地图，点数量查看当天记录。回放可按小时浏览来源时间线。地理轮廓来源于 Natural Earth。</p>');
  }
  return panelFrame('页面不存在',title('页面不存在')+actions(linkTo('menu','','打开工作台','primary')));
}

