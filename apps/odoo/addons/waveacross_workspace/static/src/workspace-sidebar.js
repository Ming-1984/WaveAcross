const workNav=[['menu','工作台','home'],['meetings','会议','cal'],['topics','研究议题','book'],['inbox','资料箱','inbox'],['connectors','资料来源','layers']];
const workUtilities=[['agents','我的 Agent','agent'],['personal','我的空间','person'],['settings','设置','settings']];
const workspaceIcons={
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M4 11h16"/>',
  book:'<path d="M4 4h13a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2zm0 13h15"/>',
  inbox:'<path d="M3 14l3-9h12l3 9v5H3z M3 14h5l2 3h4l2-3h5"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5m-18 4 9 5 9-5"/>',
  agent:'<rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 3v4M8 12h2m4 0h2m-7 4h6"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>',
  settings:'<path d="M4 7h7m4 0h5M4 17h2m4 0h10"/><circle cx="13" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  source:'<path d="M7 3h8l4 4v14H7zm7 0v5h5M9 12h7m-7 4h7"/>'
};

function workspaceIcon(key){
  return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+workspaceIcons[key]+'</svg>';
}
function workspaceMenuButton(){
  return '<button type="button" id="open-work-navigation" aria-label="打开工作区导航" aria-controls="work-navigation" aria-expanded="false">'+workspaceIcon('menu')+'</button>';
}
function workspaceViews(portal, org, includeSearch=false){
  const query=org?'?org='+encodeURIComponent(org):'';
  const target=portal?portal+'/map'+query:'#map';
  const safeHref=target.replaceAll('&','&amp;').replaceAll('"','&quot;');
  const search=includeSearch?'<a href="#search" data-act="search">'+(portal?'搜索本机地图':'搜索地图')+'</a>':'';
  return '<details class="work-views"><summary>切换视图</summary><div>'+
    '<a href="'+safeHref+'"'+(portal?'':' data-act="map"')+'>打开会议地图</a>'+search+'</div></details>';
}
function workspaceSidebar({active,portal,org,tools,logo}){
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
  const query=org?'?org='+encodeURIComponent(org):'';
  const memberLinks=portal?{
    menu:portal+'/workspace'+query,
    sharedMeetings:portal+'/meetings'+query,
    research:portal+'/research'+query,
    sources:portal+'/sources'+query,
    organization:portal+query
  }:{};
  const group=(items,label,cls='')=>{
    const rows=items.map(([key,name,symbol])=>{
      const href=memberLinks[key] || (tools && tools+key+(tools.startsWith('#')?'':query));
      if(!href)return '';
      const local=href.startsWith('#');
      const selected=active===key;
      return '<a class="work-link'+(selected?' current':'')+'" href="'+escape(href)+'"'+(local?' data-act="'+key+'" data-id=""':!memberLinks[key]?' referrerpolicy="origin"':'')+
        (selected?' aria-current="page"':'')+'>'+workspaceIcon(symbol)+'<span>'+escape(name)+'</span></a>';
    }).join('');
    return rows?'<nav aria-label="'+label+'" class="'+cls+'">'+rows+'</nav>':'';
  };
  const main=workNav.map(item=>portal&&item[0]==='topics'?['topics','议题编辑','book']:item);
  const shared=[['sharedMeetings','共享会议','cal'],['research','组织研究','source'],['sources','组织连接','layers'],['organization','组织与邀请','person']];
  const localLinks=group(main.slice(1),'本机工具','side-map')+group(workUtilities,'个人与配置','side-bottom');
  const inMemberPortal=portal&&tools!=='#';
  const management=inMemberPortal&&tools?'<details class="operator-tools"><summary>本机管理工具</summary>'+localLinks+'</details>':'';
  return '<aside id="work-navigation" aria-label="工作区导航"><div class="work-side-top"><span class="work-brand">'+logo+'</span>'+
    '<button type="button" id="close-work-navigation" aria-label="关闭导航">'+workspaceIcon('close')+'</button></div>'+
    (portal ? group([main[0],...shared],'组织工作区')+(inMemberPortal?management:localLinks) : group(main,'主要页面')+group(workUtilities,'个人与配置','side-bottom'))+'</aside>'+
    '<button id="work-backdrop" type="button" tabindex="-1" aria-label="关闭导航"></button>';
}

// On member pages the server renders the content and enforces membership. Only the shell is mounted here.
const portalDesk=document.querySelector('[data-wa-member-desk]');
if(portalDesk){
  const config=portalDesk.dataset;
  portalDesk.insertAdjacentHTML('afterbegin',workspaceSidebar({
    active:config.active,portal:'/my/waveacross',org:config.org,tools:config.tools,
    logo:'<img class="wordmark" src="/web/binary/company_logo" alt="WaveAcross">'
  }));
  portalDesk.querySelector('.workbar').insertAdjacentHTML('afterbegin',workspaceMenuButton()+workspaceViews('/my/waveacross',config.org));
}
