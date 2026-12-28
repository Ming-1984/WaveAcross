// IndexedDB transactions serialize updates to the same organizational export, including across tabs.
const archiveStore = 'blocks';
const archiveLimit = 100000;
let archiveDatabase, archiveLoad = 0;
let archiveReadState='loading';
const archiveChannel = !isLive && !memberAtlas && typeof BroadcastChannel === 'function'
  ? new BroadcastChannel(storeKey + '.files') : null;

function restoreLocalOrganizations(){
  if(isLive)return;
  for(const [id,entry] of Object.entries(local.workspaceNames || {})){
    if(!/^org-[a-z0-9-]+$/.test(id)||typeof entry?.name!=='string'||!members[entry.member])continue;
    orgs[id]=entry.name;
    const person=members[entry.member];
    if(!person.orgs.includes(id))person.orgs.push(id);
    if(!person.reviews.includes(id))person.reviews.push(id);
  }
}
restoreLocalOrganizations();
function openArchiveDatabase(){
  if(isLive)throw Error('组织服务使用已授权的接入来源。');
  if(!window.indexedDB)throw Error('当前浏览器没有可用的本地数据库。');
  if(!archiveDatabase)archiveDatabase=new Promise((resolve,reject)=>{
    const request=indexedDB.open(storeKey+'.files',2);
    request.onupgradeneeded=e=>{
      if(e.oldVersion===0){
        const store=request.result.createObjectStore(archiveStore,{keyPath:'key'});
        store.createIndex('organization','org');
        return;
      }
      // v1 recorded source timestamps, not the time this version entered the local archive.
      const observed=minuteOfDate(Date.now());
      const cursor=request.transaction.objectStore(archiveStore).openCursor();
      cursor.onsuccess=()=>{
        const record=cursor.result;if(!record)return;
        const block=record.value;
        for(const {row} of block.entries)if(row){
          row.firstSeenAt=row.timeSource==='首次收录时间'?Math.min(observed,row.start):observed;
          row.pub=observed;
        }
        record.update(block);record.continue();
      };
    };
    request.onsuccess=()=>{
      request.result.onversionchange=()=>{request.result.close();archiveDatabase=null;};
      resolve(request.result);
    };
    request.onerror=()=>reject(request.error);
  }).catch(error=>{archiveDatabase=null;throw error;});
  return archiveDatabase;
}
function archiveRequest(request){
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function restoreAtlasArchive(){
  if(isLive)return;
  const load=++archiveLoad;
  try{
    const db=await openArchiveDatabase(), scope=[...owner().orgs];
    const index=db.transaction(archiveStore).objectStore(archiveStore).index('organization');
    const blocks=await Promise.all(scope.map(org=>archiveRequest(index.getAll(org))));
    if(load!==archiveLoad)return;
    const rows=[];
    for(const group of blocks)for(const block of group){
      if(!inOrg(block.org))continue;
      for(const entry of block.entries)if(entry.row){reviveRowPlaces(entry.row);rows.push(entry.row);}
    }
    archiveReadState='ready';
    archiveRows=rows;invalidateAtlas();
    const route=page()?.type;
    if(!isDocument(route))update();
    if(['preview','meeting','meetings','menu','inbox','personal','agenda','city','atlas-list'].includes(route))renderPanel();
    if(['activity','archive-source'].includes(route))renderPanel();
    if(!byId('conversation-panel').hidden)paintChat();
    if(byId('discovery')&&!byId('discovery').hidden)showDiscovery();
    return true;
  }catch(err){
    if(load!==archiveLoad)return;
    archiveReadState='error';
    if(!isDocument(page()?.type))update();
    toast('无法读取本地会议文件 · '+err.message);return false;
  }
}
if(archiveChannel)archiveChannel.onmessage=()=>restoreAtlasArchive();
window.addEventListener('storage',e=>{
  if(!isLive&&e.key===storeKey&&e.newValue)queueMicrotask(()=>{
    restoreLocalOrganizations();if(byId('map-org'))paintOrgChoices();
  });
});
function archiveView(){
  if(isLive)return panelFrame('来源文件',title('组织来源')+row('connectors','','查看接入状态'));
  const example='{"id":"m-48","title":"研究讨论","startAt":"2026-12-12T10:00:00+08:00","location":"上海","source":"calendar"}';
  return panelFrame('来源文件',title('导入来源文件')+'<form id="bulk-import-form"><label class="field">导入组织<select name="org">'+orgOptions()+'</select></label>'+
    '<label class="field">JSON Lines 文件<input type="file" name="file" required accept=".jsonl,.ndjson,application/x-ndjson,text/plain"></label>'+
    '<p class="hint">每行一场会议、一条消息或一份材料，单次最多 10 万条或 96 MiB。记录保存在当前浏览器。</p>'+
    '<details><summary>查看导出格式</summary><p>必填 id 和 title。startAt、endAt、createdAt、updatedAt 使用带时区的 ISO 时间。缺少开始时间时显示来源创建时间，再缺失则显示首次收录时间。kind 默认为 meeting；message 可传 sentAt，material 可传 publishedAt，两者可附 body 与原文 url。地点读取 location 或 geo.longitude、geo.latitude。</p>'+
    '<p>source 区分不同系统的同名 id。重传相同记录会去重。撤回使用相同的 source、id 和 deleted:true。按 updatedAt 处理有版本的更新。</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(example)+'</pre></details>'+
    '<p role="status" aria-live="polite"></p><div class="actions"><button type="submit" class="primary">导入记录</button>'+button('ics','','导入 ICS 日历').replace('<button ','<button type="button" ')+'</div></form>');
}
function orgCreateView(){
  if(isLive)return panelFrame('组织',title('当前组织')+'<p>'+esc(orgs.lab)+'</p>');
  return panelFrame('组织',title('创建本地组织')+'<form id="new-org-form"><label class="field">组织名称<input name="name" maxlength="60" required autofocus></label>'+
    '<p class="hint">组织范围保存在当前浏览器，可从地图顶栏切换。</p><p role="status"></p><button type="submit" class="primary">创建组织</button></form>');
}
function createLocalOrganization(raw){
  if(isLive)throw Error('当前组织由接入服务管理。');
  const name=String(raw||'').trim();
  if(!name||name.length>60)throw Error('请输入 1–60 字的组织名称。');
  if(owner().orgs.some(id=>orgs[id]===name))throw Error('已加入同名的本地组织。');
  const id=newId('org');
  local.workspaceNames||={};local.workspaceNames[id]={name,member:state.member};
  try{workspaceStorage.setItem(storeKey,JSON.stringify(local));}catch(err){delete local.workspaceNames[id];throw err;}
  restoreLocalOrganizations();invalidateAtlas();return id;
}
function archiveTime(item,field){
  if(item[field]==null||item[field]==='')return null;
  const value=item[field];
  if(typeof value!=='string'||readInstant(value)===null)throw Error(field+' 需要带时区的 ISO 时间');
  const y=Number(value.slice(0,4)),m=Number(value.slice(5,7)),d=Number(value.slice(8,10));
  const last=new Date(Date.UTC(y,m,0)).getUTCDate();
  if(m<1||m>12||d<1||d>last)throw Error(field+' 日期无效');
  return Date.parse(value);
}
function archiveEntry(item,org,received){
  if(!item||Array.isArray(item)||typeof item!=='object')throw Error('需要一个会议对象');
  if(item.org!=null&&item.org!==org)throw Error('组织与所选范围不符');
  if(typeof item.id!=='string'||!item.id.trim()||item.id.length>240)throw Error('需要有效的 id');
  if(item.source!=null&&(typeof item.source!=='string'||!item.source.trim()||item.source.length>100))throw Error('source 无效');
  const source=item.source?.trim()||'external';
  const key=JSON.stringify([source,item.id]), revision=archiveTime(item,'updatedAt');
  if(item.deleted===true)return {key,revision,row:null};
  if(typeof item.title!=='string'||!item.title.trim()||item.title.length>500)throw Error('需要 1–500 字的 title');
  const kind=item.kind||'meeting',info=['message','material'].includes(kind);
  if(!['meeting','会议','message','material'].includes(kind))throw Error('未知来源类型');
  if(info&&item.body!=null&&(typeof item.body!=='string'||item.body.length>16000))throw Error('原文最长 16000 字');
  const eventField=kind==='message'?'sentAt':kind==='material'?'publishedAt':'startAt';
  const startMs=archiveTime(item,eventField), created=archiveTime(item,'createdAt'), endMs=archiveTime(item,'endAt');
  if(endMs!==null&&(startMs===null||endMs<=startMs))throw Error('endAt 需要晚于 startAt');
  if(item.url&&!httpsLink(item.url))throw Error('会议链接需要 HTTPS');
  if(info&&endMs!==null)throw Error('消息与材料无需结束时间');
  const at=startMs??created??received, start=minuteOfDate(at);
  const geo=item.geo||{},place=readVenue(item.location||venueLine(item.body),geo.longitude,geo.latitude);
  const row={id:'archive-'+JSON.stringify([org,source,item.id]),title:item.title.trim(),archiveOrg:org,org:[org],
    start,end:endMs===null?start+1:Math.max(start+1,minuteOfDate(endMs)),pub:minuteOfDate(received),
    timeSource:startMs!==null?'来源会议开始':created!==null?'来源创建时间':'首次收录时间',pointEvent:endMs===null,
    ...place,platform:source==='external'?'会议文件':source,joinUrl:httpsLink(item.url),level:null,scheduledOnly:true,topic:null};
  if(info){row.entryType='archive-info';row.fileKind=kind;row.body=item.body||'';row.sourceUrl=row.joinUrl;row.joinUrl='';row.sourceId=row.id;row.timeSource=startMs!==null?(kind==='message'?'原消息时间':'材料发布时间'):row.timeSource;}
  row.firstSeenAt=row.pub;
  return {key,revision,row};
}
function archiveBlockNumber(value){
  let n=0;for(let i=0;i<value.length;i++)n=(Math.imul(31,n)+value.charCodeAt(i))|0;
  return n&255;
}
async function importAtlasFile(file,org,onProgress=()=>{}){
  if(isLive||!inScope([org]))throw Error('当前范围不能写入所选组织。');
  if(!file||!file.size||file.size>96*1024*1024)throw Error('文件需要大于零且不超过 96 MiB。');
  const received=Date.now(),groups=new Map();
  const text=await file.text();let count=0,lineNumber=0,offset=0;
  while(offset<text.length){
    const next=text.indexOf('\n',offset),line=text.slice(offset,next<0?text.length:next).trim();
    offset=next<0?text.length:next+1;lineNumber++;if(!line)continue;
    if(++count>archiveLimit)throw Error('单次最多 10 万条会议。');
    try{
      const entry=archiveEntry(JSON.parse(line),org,received),block=archiveBlockNumber(entry.key);
      if(!groups.has(block))groups.set(block,[]);
      groups.get(block).push(entry);
    }catch(err){throw Error('第 '+lineNumber+' 行 · '+err.message);}
    if(count%5000===0){onProgress('已读取 '+count.toLocaleString()+' 条');await new Promise(r=>setTimeout(r,0));}
  }
  if(!count)throw Error('文件中没有记录。');
  if(!inScope([org]))throw Error('组织范围已变更。');
  onProgress('正在保存 '+count.toLocaleString()+' 条会议…');
  const db=await openArchiveDatabase();
  let changed=0;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(archiveStore,'readwrite'),store=tx.objectStore(archiveStore);
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('写入已取消。'));
    for(const [number,updates] of groups){
      const key=org+'/'+number,get=store.get(key);
      get.onsuccess=()=>{
        if(!inScope([org])){tx.abort();return;}
        const previous=get.result?.entries||[],entries=new Map(previous.map(x=>[x.key,x]));let dirty=false;
        for(const next of updates){
          const old=entries.get(next.key);
          if(old){
            if(next.row&&old.row===null&&(next.revision===null||next.revision<=old.revision))continue;
            if(old.revision!==null&&(next.revision!==null?next.revision<old.revision:next.row!==null))continue;
            if(next.row&&old.row&&next.revision!==null&&next.revision===old.revision)continue;
            if(!next.row&&next.revision===null)next.revision=old.revision;
            if(old.row&&next.row){
              const observed=next.row.pub;
              next.row.firstSeenAt=old.row.firstSeenAt;
              if(next.row.timeSource==='首次收录时间'){
                next.row.start=next.row.firstSeenAt;next.row.end=next.row.start+1;
              }
              next.row.pub=old.row.pub;
              if(JSON.stringify(old.row)!==JSON.stringify(next.row)){
                next.row.pub=Math.max(old.row.pub,observed);
              }else if(next.revision===old.revision)continue;
            }
            if(!old.row&&!next.row&&old.revision===next.revision)continue;
          }
          entries.set(next.key,next);changed++;dirty=true;
        }
        if(dirty)store.put({key,org,entries:[...entries.values()]});
      };
    }
  });
  if(changed){await restoreAtlasArchive();archiveChannel?.postMessage('commit');}
  return {count,changed};
}
async function submitArchiveForm(form){
  if(form.dataset.pending)return;
  const status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
  form.dataset.pending='1';submit.disabled=true;
  const report=value=>{if(status)status.textContent=value;};
  try{
    if(form.id==='new-org-form'){
      const id=createLocalOrganization(form.elements.name.value);
      setOrganization(id);paintOrgChoices();toast('已切换到 '+orgs[id]);return;
    }
    const result=await importAtlasFile(form.elements.file.files[0],form.elements.org.value,report);
    report('已处理 '+result.count.toLocaleString()+' 条，写入或撤回 '+result.changed.toLocaleString()+' 次。');
  }catch(err){report(err.message);}finally{delete form.dataset.pending;submit.disabled=false;}
}
