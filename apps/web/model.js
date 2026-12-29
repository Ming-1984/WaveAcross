const liveConfig = window.OPENMINUTES_INSTANCE || null;
const isLive = !!liveConfig;
const memberAtlas = window.WAVEACROSS_MEMBER_MAP === true;
let catalogAvailable=false;
const DAY = 1440;
const wallClock = new Date(Date.now() + 8*3600000);
const BASE = Date.UTC(2020,0,1);
let TODAY = Math.floor((wallClock.getTime()-BASE)/86400000);
let NOW = TODAY*DAY + wallClock.getUTCHours()*60 + wallClock.getUTCMinutes();
const orgs = {lab:liveConfig?.organization || '我的工作区'};
const cities = {
  london: ['伦敦', -0.13, 51.51], shenzhen: ['深圳', 114.06, 22.54],
  nairobi: ['内罗毕', 36.82, -1.29], seoul: ['首尔', 126.98, 37.57],
  singapore: ['新加坡', 103.82, 1.35], sf: ['旧金山', -122.42, 37.77],
  boston: ['波士顿', -71.06, 42.36], sao: ['圣保罗', -46.63, -23.55],
  tokyo: ['东京', 139.69, 35.68], berlin: ['柏林', 13.40, 52.52]
};
const workspaceStorage=memberAtlas?{getItem:()=>null,setItem:()=>{}}:isLive?sessionStorage:localStorage;
const storeKey=memberAtlas?'waveacross.member-atlas':isLive?'openminutes.local.'+liveConfig.scope:'openminutes.workspace.v03';
function emptyPersonal(){return {saved:[],subscribed:[],rsvps:[],joined:[],notes:{}};}
function initializeWorkspace(){
  const fresh={people:{lin:emptyPersonal()},meetings:[],materials:[],tasks:{},topics:{},serial:0,projection:'flat',base:BASE};
  try{
    const current=JSON.parse(workspaceStorage.getItem(storeKey));
    if(!current?.people?.lin)return fresh;
    if(!current.base){
      const offset=(TODAY-6)*DAY;
      for(const m of current.meetings)for(const key of ['start','end','pub'])m[key]+=offset;
      current.base=BASE;
    }
    return {...fresh,...current};
  }catch{return fresh;}
}
const local=initializeWorkspace();
const datasets=Object.assign(Object.create(null),local.topics);
function ensureIntakeTopic(){
  if(!isLive||datasets.research)return;
  datasets.research={title:liveConfig.topic,org:'lab',finding:'等待第一份有出处的判断。',task:'核对原文和适用条件，再记录验证结果。',keywords:liveConfig.keywords,sources:[]};
}
if(isLive&&(liveConfig.topicConfigured!==false||local.receipts?.length||local.materials.some(m=>m.topic==='research')))ensureIntakeTopic();
function persist(reportFailure=true){
  invalidateAtlas();
  try{workspaceStorage.setItem(storeKey,JSON.stringify(local));return true;}
  catch{
    if(reportFailure)toast('浏览器未能保存修改，本次打开期间仍可使用。');
    return false;
  }
}
let meetingCache=null;
// Source IDs remain valid for old material links. Only authorized copies participate in the shared view.
function calendarMeeting(copies,id=copies[0].id){
  if(copies.length===1&&copies[0].id===id)return copies[0];
  const visible=[...copies].sort((a,b)=>b.sequence-a.sequence
    ||b.sourceStamp.localeCompare(a.sourceStamp)||b.pub-a.pub||a.id.localeCompare(b.id));
  return {...visible[0],id,org:copies.map(m=>m.calendarOrg),calendarCopies:copies};
}
function calendarAt(m,cut){
  if(!m.calendarCopies)return m.pub<=cut?m:null;
  const copies=m.calendarCopies.filter(c=>c.pub<=cut);
  if(!copies.length)return null;
  return copies.length===m.calendarCopies.length?m:calendarMeeting(copies,m.id);
}
function meetingStore(cut=Infinity){
  const scope=JSON.stringify([state.member,state.org,owner().orgs]);
  if(!meetingCache||meetingCache.scope!==scope||meetingCache.primary!==local.meetings||meetingCache.n!==local.meetings.length||meetingCache.archive!==archiveRows||meetingCache.revision!==atlasRevision){
    const ordinary=[],groups=new Map(),revised=[],boundaries=new Set();
    function addVersion(row){
      if(!inScope(row.org))return;
      let versions=groups.get(row.calendarKey);
      if(!versions){versions=[];groups.set(row.calendarKey,versions);}
      versions.push(row);
    }
    for(const row of local.meetings){if(row.calendarKey)addVersion(row);else ordinary.push(row);}
    for(const row of local.calendarHistory||[])addVersion(row);
    for(const versions of groups.values()){
      if(versions.length===1&&versions[0].until===undefined){ordinary.push(versions[0]);continue;}
      versions.sort((a,b)=>a.id.localeCompare(b.id));revised.push(versions);
      for(const row of versions){boundaries.add(row.pub);if(Number.isFinite(row.until))boundaries.add(row.until);}
    }
    for(const row of archiveRows)if(!row.entryType)ordinary.push(row);
    meetingCache={ordinary,groups,revised,boundaries:[...boundaries].sort((a,b)=>a-b),scope,
      primary:local.meetings,n:local.meetings.length,archive:archiveRows,revision:atlasRevision};
  }
  const epoch=d3.bisectRight(meetingCache.boundaries,cut);
  const cacheSlot=epoch===meetingCache.boundaries.length?'current':'replay';
  if(meetingCache[cacheSlot]?.epoch!==epoch){
    const rows=meetingCache.ordinary.slice(),aliases=new Map();
    for(const versions of meetingCache.revised){
      const copies=versions.filter(m=>m.pub<=cut&&(m.until===undefined||cut<m.until));
      if(!copies.length)continue;
      rows.push(calendarMeeting(copies,versions[0].id));
      for(const copy of copies)aliases.set(copy.id,copy);
    }
    if((memberAtlas||liveConfig?.catalog)&&typeof catalogOverlayRows==='function'){
      for(const row of catalogOverlayRows(rows))rows.push(row);
    }
    meetingCache[cacheSlot]={rows,aliases,epoch,byId:null};
  }
  return meetingCache[cacheSlot];
}
const meetings=()=>meetingStore().rows;
const mapMeetingStore=()=>meetingStore(visibilityMinute());
function getMeeting(id){
  if(!id)return null;
  const store=mapMeetingStore();
  if(!store.byId)store.byId=new Map(store.rows.map(m=>[m.id,m]));
  const row=store.byId.get(id)||store.aliases.get(id);
  return row?.calendarKey&&row.pub>visibilityMinute()?undefined:row;
}
function httpsLink(value){
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
const byId=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayOf=t=>Math.floor(t/DAY);
const dt=t=>new Date(BASE+dayOf(t)*86400000);
const dateLabel=t=>(dt(t).getUTCMonth()+1)+'月'+dt(t).getUTCDate()+'日';
const clock=t=>{const m=((Math.floor(t)%DAY)+DAY)%DAY;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const dayInput=t=>dt(t).toISOString().slice(0,10);
function initialProjection(){
  try{return (workspaceStorage.getItem(storeKey+'.projection')||local.projection)==='globe'?'globe':'flat';}catch{return 'flat';}
}
const state={member:'lin',day:TODAY,span:1,timeView:'days',t:NOW,org:'all',proj:initialProjection(),rot:[-44,-19],lon:0,dy:0,zoom:1,selected:null,stack:[],playing:false};
function range(){return [(state.day-state.span+1)*DAY,(state.day+1)*DAY];}
function allowed(m){return inScope(m.org)&&(!m.importedArtifact||providerReady('tencent'));}
function visibilityMinute(){return state.timeView==='days'?NOW:Math.min(state.t,NOW);}
function known(m){return m.pub<=visibilityMinute();}
function visibleMeetings(){return atlasItemsInRange().filter(m=>!m.entryType);}
function phase(m,t=state.t){
  if(m.callId&&state.timeView==='days')return m.closed?'已结束':m.online?m.online+' 人在线':'等待入会';
  if(m.instantDiscussion)return '已发起';
  if(m.invitationOnly)return '已收录邀请';
  if(m.entryType)return '已收录';
  if(m.recordingOnly)return '已发现云录制';
  if(m.importedArtifact||m.catalogKind==='material')return '会后材料已到';
  if(t<m.start)return '即将开始';
  if(m.scheduledOnly||m.start>NOW)return '待确认';
  if(t>=m.end&&m.end<=NOW)return '已结束';
  if(t>NOW)return '待确认';
  return '进行中';
}
function newId(prefix){const words=crypto.getRandomValues(new Uint32Array(3));return prefix+'-'+Array.from(words,w=>w.toString(36)).join('-');}
function places(m){return state.t<m.start||m.start>NOW?m.planned||[]:m.cities;}
function signal(m){return state.t>=m.start+5&&m.start<=NOW?m.level:null;}
function lineStyle(m){
  const level=signal(m), upcoming=phase(m)==='即将开始'||m.start>NOW;
  if(level==null)return {color:upcoming?'#69716e':'#5f6563',width:1.6};
  const delta=Math.max(0,state.t-m.end);
  const strength=(.40+.60*Math.exp(-delta/(state.span===1?290:1800)))*(.60+.40*level/3);
  const c=[0,1,2].map(i=>Math.round([133,170,159][i]+([13,61,56][i]-[133,170,159][i])*strength));
  return {color:'rgb('+c.join(',')+')',width:1.2+.67*level};
}
const shownOrg=m=>m.org.filter(inOrg).map(k=>orgs[k]).join(' · ');
function toggleValue(key,id){const a=mine()[key];if(a.includes(id))a.splice(a.indexOf(id),1);else a.push(id);persist();}
