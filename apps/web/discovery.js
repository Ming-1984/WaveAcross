/* One permission-filtered index for the map, time rail, search and drill-down. */
let atlasRevision=0,atlasIndex=null,windowMemo=null,rangeGroups=null,archiveRows=[];
let activeList=null,listOffset=0,listTitle='',searchOffset=0,searchActive=-1,searchKind='all';
let searchFrame=0;
const resultPageSize=18;
// IBM Carbon categorical palette for light backgrounds. Names remain visible in the legend and filters.
const orgPalette=['#6929c4','#1192e8','#005d5d','#9f1853','#fa4d56','#570408','#198038','#002d9c','#ee538b','#b28600','#009d9a','#012749','#8a3800','#a56eff'];
let paletteMembership=null,paletteSize=0,paletteColors=new Map();
function orgColor(id){
  const ids=owner().orgs;
  if(paletteMembership!==ids||paletteSize!==ids.length){
    paletteMembership=ids;paletteSize=ids.length;paletteColors=new Map();
    const used=new Set();
    for(const org of [...ids].sort()){
      let hash=0;for(const ch of org)hash=(Math.imul(31,hash)+ch.charCodeAt(0))>>>0;
      let index=hash%orgPalette.length;
      if(used.size<orgPalette.length)while(used.has(index))index=(index+1)%orgPalette.length;
      used.add(index);paletteColors.set(org,orgPalette[index]);
    }
  }
  return paletteColors.get(id)||orgPalette[0];
}
function invalidateAtlas(){atlasRevision++;atlasIndex=null;windowMemo=null;rangeGroups=null;}
function projectedSource(type,key,title,start,pub,org,metadata,topic){
  if(!Number.isFinite(start)||!Number.isFinite(pub))return null;
  return {id:type+':'+key,entryType:type,sourceId:key,title,start,end:start+1,pub,org:[org],topic,
    ...metadata,platform:type==='receipt'?'群消息':'研究材料',timeSource:type==='receipt'?'原消息时间':'材料提交时间',pointEvent:true,level:null};
}
function atlasIndexForScope(){
  const store=mapMeetingStore();
  const key=JSON.stringify([atlasRevision,state.member,state.org,owner().orgs,local.meetings.length,archiveRows.length,sourceStatus.tencent,sourceStatus.feishu]);
  if(atlasIndex?.key===key&&atlasIndex.store===store)return atlasIndex;
  const rows=store.rows.filter(allowed);
  for(const m of archiveRows)if(m.entryType&&allowed(m))rows.push(m);
  if((isLive||memberAtlas)&&!roomFailure)for(const note of roomRows){
    const scope=note.scope||'lab';if(!inScope([scope]))continue;
    const sent=readInstant(note.at);
    const item=projectedSource('room-note',String(note.id),note.body.split('\n')[0].slice(0,70)||'组织讨论',sent,sent,scope,readVenue(venueLine(note.body)),null);
    if(item){item.body=note.body;item.authorName=note.name;item.timeSource='讨论室发送时间';item.platform='组织讨论室';rows.push(item);}
  }
  for(const e of readableReceipts()){
    if(e.provider==='tencent')continue;
    const m=projectedSource('receipt',e.key,e.name,readInstant(e.at),e.firstSeenAt,e.org,readVenue(e.location||venueLine(e.body),e.geo?.longitude,e.geo?.latitude),e.topic);
    if(m){m.body=e.body;rows.push(m);}
  }
  let migrated=false;
  for(const m of local.materials){
    if(!rawVisible(m)||m.rejected||m.refs)continue;
    const submitted=readInstant(m.createdAt),origin=readInstant(m.sourceAt);
    if(submitted===null&&!Number.isFinite(m.firstSeenAt)){
      m.firstSeenAt=minuteOfDate(Date.now());migrated=true;
    }
    const pub=submitted??m.firstSeenAt;
    const item=projectedSource('material',m.id,m.name,origin??pub,pub,m.sourceOrg||datasets[m.topic].org,readVenue(venueLine(m.body)),m.topic);
    if(item){item.timeSource=origin!==null?(m.timeSource||'原文标注时间'):submitted!==null?'材料提交时间':'首次观察时间';item.body=m.body;rows.push(item);}
  }
  if(migrated)persist();
  rows.sort((a,b)=>b.start-a.start||a.id.localeCompare(b.id));
  const byKey=new Map();
  for(const row of rows)byKey.set(row.id,row);
  atlasIndex={key,store,rows,byKey,keywords:new WeakMap(),searchBodies:new WeakMap()};
  return atlasIndex;
}
function passedBoundaries(times,cut){
  let lo=0,hi=times.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(times[mid]<=cut)lo=mid+1;else hi=mid;}
  return lo;
}
function sourceDated(m){return Boolean(m.entryType||m.calendarOrg||m.archiveOrg||m.catalogId||m.importedArtifact);}
function atlasItemsInRange(){
  const index=atlasIndexForScope(),[a,b]=range(),key=a+'/'+b;
  if(windowMemo?.index!==index||windowMemo.key!==key){
    const overlaps=m=>m.start<b&&m.end>a;
    const rows=[],breaks=new Set(),moves=new Set();
    for(const m of index.rows){
      if(!overlaps(m)&&!m.calendarCopies?.some(overlaps))continue;
      rows.push(m);
      breaks.add(m.pub);
      if(m.calendarCopies)for(const copy of m.calendarCopies)breaks.add(copy.pub);
      const planned=m.planned,actual=m.cities;
      if(planned!==actual&&((planned?.length||0)!==(actual?.length||0)||planned?.some((id,i)=>id!==actual[i])))moves.add(m.start);
    }
    windowMemo={index,key,rows,moves:[...moves].sort((x,y)=>x-y),breaks:[...breaks].sort((x,y)=>x-y),stamp:null,items:[]};
  }
  const cut=visibilityMinute();
  const selected=index.byKey.get(state.selected);
  const extra=selected&&!sourceDated(selected)&&selected.pub>cut&&selected.pub<=NOW?selected.id:'';
  const stamp=passedBoundaries(windowMemo.breaks,cut)+'/'+passedBoundaries(windowMemo.moves,Math.min(state.t,NOW))+'/'+extra;
  if(stamp!==windowMemo.stamp){
    const items=[];
    for(const m of windowMemo.rows){
      const visible=m.id===extra?m:calendarAt(m,cut);
      if(visible&&visible.start<b&&visible.end>a)items.push(visible);
    }
    windowMemo.items=items;windowMemo.stamp=stamp;
  }
  return windowMemo.items;
}
function unknownPlaces(items){
  if(windowMemo?.tiles?.items===items)return windowMemo.tiles.unknown;
  if(rangeGroups?.items===items&&rangeGroups.unknown)return rangeGroups.unknown;
  return items.filter(m=>!places(m).length);
}
function aggregatePlaces(items){
  if(rangeGroups?.items===items)return rangeGroups;
  const nodes=new Map(),unknown=[];
  for(let i=0;i<items.length;i++){
    const m=items[i];
    const spots=places(m);
    if(!spots.length){unknown.push(m);continue;}
    for(const id of spots){
      if(!cities[id])continue;
      let node=nodes.get(id);
      if(!node){
        if(nodes.size+1>=1800){
          // At this density the map groups nearby coordinates into geographic cells.
          rangeGroups={items,nodes:null};
          return rangeGroups;
        }
        node={id,count:0,positions:[]};nodes.set(id,node);
      }
      if(node.positions.at(-1)!==i){node.count++;node.positions.push(i);}
    }
  }
  rangeGroups={items,nodes:[...nodes.values()].sort((a,b)=>b.count-a.count),unknown};return rangeGroups;
}
function termsFor(index,m){
  if(!index.keywords.has(m))index.keywords.set(m,[m.title,m.body||'',m.calendarLocation||'',m.platform,...m.org.filter(inOrg).map(k=>orgs[k]),...(m.cities||[]).map(k=>citySearchNames.get(k)||cities[k]?.[0])].join(' ').toLowerCase());
  return index.keywords.get(m);
}
function matchesSearchCity(term,id){
  let matched=term.cities.get(id);
  if(matched===undefined){
    matched=(citySearchNames.get(id)||cities[id]?.[0]||'').toLowerCase().includes(term.text);
    term.cities.set(id,matched);
  }
  return matched;
}
function matchesMeetingTerms(index,row,title,lookups){
  for(const term of lookups){
    if(title.includes(term.text)||row.platform?.toLowerCase().includes(term.text)
      ||row.calendarLocation?.toLowerCase().includes(term.text))continue;
    if(term.orgs.size&&row.org.some(id=>term.orgs.has(id)))continue;
    if(row.cities?.some(id=>matchesSearchCity(term,id)))continue;
    if(!row.body)return false;
    let body=index.searchBodies.get(row);
    if(body===undefined){body=row.body.toLowerCase();index.searchBodies.set(row,body);}
    if(!body.includes(term.text))return false;
  }
  return true;
}
function discoveryResults(q,offset=0,limit=resultPageSize){
  const index=atlasIndexForScope(),query=q.trim().toLowerCase(),terms=query.split(/\s+/).filter(Boolean);
  const buckets=[[],[],[],[]],counts=[0,0,0,0];
  function add(item,title=query?item.title.toLowerCase():''){
    let rank=3;
    if(query && title===query)rank=0;
    else if(query && title.includes(query))rank=1;
    else if(terms.length && terms.every(term=>title.includes(term)))rank=2;
    counts[rank]++;
    if(buckets[rank].length<offset+limit)buckets[rank].push(item);
  }
  if(searchKind==='all'||searchKind==='topic')for(const [id,t] of allTopics()){
    const finding=latestFinding(id);
    if(terms.every(v=>(t.title+' '+finding).toLowerCase().includes(v)))add({id,title:t.title,body:finding,entryType:'topic',org:[t.org]});
  }
  if(memberAtlas&&(searchKind==='all'||searchKind==='topic'))for(const t of parent.memberMapFindings||[]){
    const scope=t.scope||'lab';
    if(inScope([scope])&&terms.every(v=>(t.title+' '+t.finding).toLowerCase().includes(v)))add({id:t.topic,title:t.title,body:t.finding,entryType:'topic',org:[scope]});
  }
  if(searchKind!=='topic'){
    const cut=visibilityMinute();
    const lookups=terms.map(text=>({text,cities:new Map(),orgs:new Set(owner().orgs.filter(id=>orgs[id]?.toLowerCase().includes(text)))}));
    for(const m of index.rows){
      if(m.pub>(m.calendarKey?cut:NOW)||(searchKind==='meeting'&&m.entryType)||(searchKind==='info'&&!m.entryType))continue;
      const title=query?m.title.toLowerCase():'';
      if(matchesMeetingTerms(index,m,title,lookups))add(m,title);
    }
  }
  return {hits:buckets.flat().slice(offset,offset+limit),total:counts.reduce((a,b)=>a+b,0)};
}
function bodyMatch(m,terms){
  if(!m.body||!terms?.length)return '';
  const body=m.body.replace(/\s+/g,' '),text=body.toLowerCase(),title=m.title.toLowerCase();
  const term=terms.find(word=>!title.includes(word)&&text.includes(word));
  if(!term)return '';
  const at=text.indexOf(term),start=Math.max(0,at-12),end=Math.min(body.length,at+term.length+30);
  const source=m.entryType==='topic'?'判断':'原文';
  return '<small class="search-excerpt">'+source+' · '+(start?'…':'')+esc(body.slice(start,at))+'<mark>'+
    esc(body.slice(at,at+term.length))+'</mark>'+esc(body.slice(at+term.length,end))+(end<body.length?'…':'')+'</small>';
}
function kindLabel(m){return m.entryType==='room-note'?'组织消息':m.entryType==='archive-info'?(m.fileKind==='message'?'消息':'材料'):m.entryType==='topic'?'议题':m.entryType==='receipt'?'群消息':m.entryType==='material'?'材料':'会议';}
function itemButton(m,i,terms){
  const scope=m.org.find(id=>id===state.org)||m.org.find(inOrg);
  const meta=m.entryType==='topic'?m.org.filter(inOrg).map(k=>orgs[k]).join(' · '):eventClock(m)+' · '+locationLabel(m)+' · '+m.org.filter(inOrg).map(k=>orgs[k]).join('、');
  return '<button type="button" class="atlas-result" data-item="'+esc(m.id)+'" data-scope="'+esc(scope||'')+'" data-kind="'+esc(m.entryType||'meeting')+'" '+(i!=null?'role="option" aria-selected="false" id="discovery-option-'+i+'"':'')+'><i style="background:'+orgColor(scope||'lab')+'"></i><span><strong>'+esc(m.title)+'</strong>'+bodyMatch(m,terms)+'<small>'+esc(meta)+'</small></span><em>'+kindLabel(m)+'</em></button>';
}
function openAtlasItem(id,type,scope){
  hideDiscovery();
  if(type==='topic'){if(memberAtlas)parent.openMemberTopic(id,scope);else if(canTopic(id))navigate('topic-preview',id);return;}
  const m=atlasIndexForScope().byKey.get(id);if(!m||m.pub>NOW)return;
  // Global search can find an import that had not yet arrived at the playback cursor.
  // Open its occurrence in the daily map without injecting a future receipt into historical playback.
  const [a,b]=range(),inWindow=m.start<b&&m.end>a;
  if(sourceDated(m)&&!m.calendarKey&&state.timeView==='replay'&&(!calendarAt(m,visibilityMinute())||(!inWindow&&!calendarAt(m,Math.min(m.end,NOW))))){
    state.replayPosition={day:state.day,span:state.span,t:state.t};
    state.timeView='days';state.span=1;state.day=dayOf(m.start);
    state.t=state.day===TODAY?NOW:(state.day+1)*DAY-1;
  }
  if(m.entryType){
    if(state.timeView==='days'||!inWindow){state.day=dayOf(m.start);state.t=Math.max(m.start,Math.min(NOW,m.end));}
    focusLocation(m);navigate('activity',m.id);return;
  }
  selectMeeting(id);
}
function openAtlasList(title,rows){
  activeList=rows;listOffset=0;listTitle=title;hideDiscovery();openPanel('atlas-list');
}
function atlasListView(){
  const kind=page()?.id,dayList=kind==='day'||kind==='unlocated-day';
  const index=atlasIndexForScope();
  let rows,heading,options='';
  if(dayList){
    const all=atlasItemsInRange(),unlocated=unknownPlaces(all);
    rows=kind==='unlocated-day'?unlocated:all;
    heading=dateLabel(state.day*DAY)+'的记录';
    if(unlocated.length || kind==='unlocated-day'){
      options='<div class="chips">'+chip('atlas-list','day','全部 '+all.length,kind==='day')+chip('atlas-list','unlocated-day','未定位 '+unlocated.length,kind==='unlocated-day')+'</div>';
    }
    if(!rows.length){
      const near=kind==='day'?nearestDiscussionDay(state.day):null;
      options+='<p class="empty">'+(kind==='day'?'这一天还没有可见记录。':'当天没有未定位的记录。')+'</p>';
      if(near!==null){
        options+='<button type="button" data-nearest-day class="secondary">查看邻近日期的记录 · '+dayInput(near*DAY)+'</button>';
      }else if(kind==='day'){
        options+=actions(button('create','','发起讨论'),button('ics','','导入日程'));
      }
    }
  }else{
    rows=(activeList||[]).map(m=>index.byKey.get(m.id)).filter(Boolean).map(m=>calendarAt(m,visibilityMinute())).filter(Boolean);
    heading=listTitle||'当前范围';
  }
  listOffset=Math.min(listOffset,Math.max(0,Math.floor((rows.length-1)/resultPageSize)*resultPageSize));
  const batch=rows.slice(listOffset,listOffset+resultPageSize);
  return panelFrame('地图结果',title(heading)+options+(rows.length?'<p class="hint">'+rows.length+' 条记录 · '+(listOffset+1)+'–'+(listOffset+batch.length)+'</p>':'')+
    batch.map(m=>itemButton(m)).join('')+pageControls(listOffset,rows.length,'list'));
}
function pageControls(offset,total,mode){
  if(total<=resultPageSize)return '';
  return '<div class="atlas-pager"><button type="button" data-turn="'+mode+'" data-step="-1" '+(offset===0?'disabled':'')+'>上一页</button><button type="button" data-turn="'+mode+'" data-step="1" '+(offset+resultPageSize>=total?'disabled':'')+'>下一页</button></div>';
}
function setOrganization(org){
  if(org!=='all'&&!inOrg(org))return;
  state.org=org;state.selected=null;activeList=null;saveIdentity();searchOffset=0;
  if(page())navigate('map');else update();
}
function paintOrgChoices(){
  const select=byId('map-org'),value=state.org;
  const list=['all',...owner().orgs];const tag=list.map(k=>k+':'+orgs[k]).join('|');
  const single=owner().orgs.length===1;
  if(select.dataset.key!==tag){
    select.dataset.key=tag;select.disabled=single;
    select.replaceChildren(...(single?[new Option(orgs[owner().orgs[0]],'all')]:list.map(k=>new Option(orgs[k]||'全部组织',k))));
  }
  select.value=single?'all':value;
  byId('org-choice').hidden=single;
  byId('org-tools-label').textContent=select.selectedOptions[0]?.text||'我的组织';
  byId('org-tools').querySelector('summary').title=byId('org-tools-label').textContent+' · 组织菜单';
}
function openMapConnection(kind){
  if(memberAtlas){
    const connections=parent.WaveMemberConnections;
    if(connections)connections.open(kind,deliveryScope());
    else toast('请从组织门户查看当前账号的连接。');
    return;
  }
  if(kind==='agents'){
    if(isLive&&deliveryScope())WaveAgentConnection.open(byId('org-tools').querySelector('summary'),'current');
    else navigate('agents');
  }else openSourceDialog();
}
if(memberAtlas)window.WaveMemberConnections={open:openMapConnection};
function hideDiscovery(){
  cancelAnimationFrame(searchFrame);searchFrame=0;
  const box=byId('discovery');box.hidden=true;byId('map-query').setAttribute('aria-expanded','false');
  byId('map-query').removeAttribute('aria-activedescendant');searchActive=-1;
}
function showDiscovery(){
  cancelAnimationFrame(searchFrame);searchFrame=0;
  const box=byId('discovery');if(page()&&isDocument(page().type))return;
  const query=byId('map-query').value;
  let {hits,total}=discoveryResults(query,searchOffset);
  if(searchOffset && !hits.length){
    searchOffset=Math.max(0,Math.floor((total-1)/resultPageSize)*resultPageSize);
    if(total)hits=discoveryResults(query,searchOffset).hits;
  }
  box.dataset.value=query;box.hidden=false;byId('map-query').setAttribute('aria-expanded','true');searchActive=-1;
  byId('map-query').removeAttribute('aria-activedescendant');
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  byId('found-items').innerHTML=hits.map((item,i)=>itemButton(item,i,terms)).join('');
  byId('found-count').textContent=total?total+' 个结果 · '+(searchOffset+1)+'–'+(searchOffset+hits.length):'当前组织范围没有匹配内容';
  byId('found-pages').innerHTML=pageControls(searchOffset,total,'search');
}
function focusAtlasSearch(){
  if(page())navigate('map');
  const input=byId('map-query');
  if(document.activeElement===input)showDiscovery();
  else input.focus({preventScroll:true});
}
function bindDiscovery(){
  const input=byId('map-query'),box=byId('discovery'),area=byId('find-area');
  input.addEventListener('focus',showDiscovery);
  input.addEventListener('click',()=>{if(box.hidden)showDiscovery();});
  function queueSearch(e){
    cancelAnimationFrame(searchFrame);searchFrame=0;searchOffset=0;searchActive=-1;delete box.dataset.value;
    byId('found-items').replaceChildren();byId('found-pages').replaceChildren();
    byId('found-count').textContent='正在查找…';input.removeAttribute('aria-activedescendant');
    if(!e.isComposing)searchFrame=requestAnimationFrame(()=>{if(document.activeElement===input)showDiscovery();});
  }
  input.addEventListener('input',queueSearch);
  input.addEventListener('compositionend',queueSearch);
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.stopPropagation();hideDiscovery();return;}
    if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;
    if(box.hidden&&!searchFrame&&e.key==='Enter')return;
    if(box.hidden||box.dataset.value!==input.value)showDiscovery();
    const choices=[...box.querySelectorAll('[role=option]')];if(!choices.length)return;
    e.preventDefault();
    if(e.key==='Enter'){choices[Math.max(0,searchActive)]?.click();return;}
    searchActive=Math.max(0,Math.min(choices.length-1,searchActive+(e.key==='ArrowDown'?1:-1)));
    choices.forEach((b,i)=>b.setAttribute('aria-selected',String(i===searchActive)));
    input.setAttribute('aria-activedescendant',choices[searchActive].id);choices[searchActive].scrollIntoView({block:'nearest'});
  });
  document.addEventListener('pointerdown',e=>{if(!area.contains(e.target))hideDiscovery();});
  area.addEventListener('focusout',e=>{if(e.relatedTarget&&!area.contains(e.relatedTarget))hideDiscovery();});
  const tools=byId('org-tools'),trigger=tools.querySelector('summary');
  tools.addEventListener('toggle',()=>{if(tools.open){hideDiscovery();byId('map-add').open=false;}});
  function closeTools(){tools.open=false;trigger.focus({preventScroll:true});}
  tools.addEventListener('keydown',e=>{if(e.key==='Escape'&&tools.open){e.preventDefault();e.stopPropagation();closeTools();}});
  tools.addEventListener('focusout',e=>{if(e.relatedTarget&&!tools.contains(e.relatedTarget))tools.open=false;});
  document.addEventListener('pointerdown',e=>{if(!tools.contains(e.target))tools.open=false;});
  tools.addEventListener('click',e=>{
    const tool=e.target.closest('[data-org-tool]')?.dataset.orgTool;
    if(!tool)return;
    closeTools();
    if(tool==='groups')parent.manageMemberGroups();else openMapConnection(tool);
  });
  byId('map-org').addEventListener('change',e=>{setOrganization(e.target.value);closeTools();});
  byId('search-kind').addEventListener('change',e=>{searchKind=e.target.value;searchOffset=0;showDiscovery();});
  document.addEventListener('click',e=>{
    const item=e.target.closest('[data-item]');if(item){openAtlasItem(item.dataset.item,item.dataset.kind,item.dataset.scope);return;}
    const turn=e.target.closest('[data-turn]');if(!turn)return;
    const step=Number(turn.dataset.step)*resultPageSize;
    if(turn.dataset.turn==='list'){listOffset=Math.max(0,listOffset+step);renderPanel();}
    else if(turn.dataset.turn==='directory'){
      directoryOffset=Math.max(0,directoryOffset+step);renderPanel();panel.scrollTop=0;
      (panel.querySelector('#library-results a,.directory a,.agenda-line')||byId('panel-title'))?.focus({preventScroll:true});
    }else{searchOffset=Math.max(0,searchOffset+step);showDiscovery();}
  });
}


let directoryOffset=0;
function directorySlice(rows,display){
  if(!rows.length)return empty('当前范围暂无记录。');
  const last=Math.floor((rows.length-1)/resultPageSize)*resultPageSize;
  directoryOffset=Math.min(directoryOffset,last);
  return rows.slice(directoryOffset,directoryOffset+resultPageSize).map(display).join('')+pageControls(directoryOffset,rows.length,'directory');
}
function activityPreview(id){
  const m=atlasIndexForScope().byKey.get(id);
  if(!m?.entryType||m.pub>NOW)return panelFrame('地图预览',title('此来源不可见'));
  if(memberAtlas&&m.entryType==='room-note')return panelFrame('组织消息',title(m.authorName)+'<div class="preview-when">'+esc(eventClock(m))+
    '<small>'+esc(locationLabel(m))+'</small></div><p>'+esc(m.body.slice(0,160))+'</p>'+actions(button('member-message',m.sourceId,'在讨论室查看与回复',true)));
  const original=['room-note','archive-info'].includes(m.entryType)?m:m.entryType==='receipt'?receiptByKey(m.sourceId):getMaterial(m.sourceId);
  return panelFrame(kindLabel(m),title(m.title)+'<div class="preview-when">'+esc(eventClock(m))+'<small>'+esc(locationLabel(m))+'</small></div>'+
    (original?.body?'<p>'+esc(original.body.slice(0,160))+'</p>':'')+actions(linkTo(['room-note','archive-info'].includes(m.entryType)?'archive-source':m.entryType,m.entryType==='room-note'?m.id:m.sourceId,'查看来源','primary'),m.topic&&canTopic(m.topic)?linkTo('topic',m.topic,'关联议题'):'')); 
}
function topicMapPreview(id){
  if(!canTopic(id))return panelFrame('议题预览',title('此议题不可见'));
  const matches=atlasIndexForScope().rows.filter(m=>m.topic===id&&m.pub<=NOW);
  return panelFrame('议题预览',title(datasets[id].title)+'<p>'+esc(latestFinding(id))+'</p>'+actions(linkTo('topic',id,'打开议题','primary'))+
    (matches.length?section('最近的关联活动')+matches.slice(0,3).map(m=>itemButton(m)).join(''):''));
}
function orgKeyView(){
  const counts=new Map(),seen=new Set();
  for(const m of atlasItemsInRange()){
    if(seen.has(m.id))continue;
    seen.add(m.id);
    for(const o of visibleRecordOrgs(m))counts.set(o,(counts.get(o)||0)+1);
  }
  return panelFrame('地图图例',title('组织与活动')+'<p>当前时段共有 '+seen.size+' 条活动记录。</p>'+
    [...counts].sort((a,b)=>b[1]-a[1]).map(([o,n])=>'<button class="atlas-result" data-map-scope="'+esc(o)+'"><i style="background:'+orgColor(o)+'"></i><span>'+esc(orgs[o])+'</span><em>'+n+' 条</em></button>').join(''));
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-map-scope]');if(b)setOrganization(b.dataset.mapScope);});

function archiveSourcePage(id){
  const m=atlasIndexForScope().byKey.get(id);
  if(!['archive-info','room-note'].includes(m?.entryType)||m.pub>NOW)return panelFrame('来源',title('当前无法查看这条来源'));
  const ext=httpsLink(m.sourceUrl);
  return panelFrame(kindLabel(m),title(m.title)+'<div class="meta">'+esc(shownOrg(m)+' · '+m.platform+(m.authorName?' · '+m.authorName:''))+'</div><p>'+esc(eventClock(m)+' · '+locationLabel(m))+'</p>'+
    (m.body?'<blockquote>'+esc(m.body)+'</blockquote>':'')+
    (ext?'<a class="secondary" target="_blank" rel="noopener noreferrer" href="'+esc(ext)+'">打开来源链接 ↗</a>':'')+
    actions(button('locate-source',id,'在地图查看')));
}
