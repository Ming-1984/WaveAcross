/* One permission-filtered index for the map, time rail, search and drill-down. */
let atlasRevision=0,atlasIndex=null,windowMemo=null,archiveRows=[];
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
function invalidateAtlas(){atlasRevision++;atlasIndex=null;windowMemo=null;}
function projectedSource(type,key,title,start,pub,org,metadata,topic){
  if(!Number.isFinite(start)||!Number.isFinite(pub))return null;
  return {id:type+':'+key,entryType:type,sourceId:key,title,start,end:start+1,pub,org:[org],topic,
    ...metadata,platform:type==='receipt'?'群消息':'研究材料',timeSource:type==='receipt'?'原消息时间':'材料提交时间',pointEvent:true,level:null};
}
// Rows run newest first. Bound both ends of the window before testing exact overlap.
const byStart=d3.bisector(m=>-m.start);
function atlasIndexForScope(){
  const store=mapMeetingStore();
  const key=JSON.stringify([atlasRevision,state.member,state.org,owner().orgs,local.meetings.length,archiveRows.length,sourceStatus.tencent,sourceStatus.feishu]);
  if(atlasIndex?.key===key&&atlasIndex.store===store)return atlasIndex;
  const rows=store.rows.filter(allowed);
  for(const m of archiveRows)if(m.entryType&&allowed(m))rows.push(m);
  if((isLive||memberAtlas)&&!roomFailure)for(const note of roomRows){
    const scope=note.scope||'lab';if(!inScope([scope]))continue;
    const sent=readInstant(note.at);
    const revision=note.platform?(readInstant(note.revision)??sent):sent;
    const item=projectedSource('room-note',String(note.id),note.body.split('\n')[0].slice(0,70)||'组织讨论',sent,revision,scope,readVenue(venueLine(note.body)),null);
    if(item){item.edit=note.edit;item.body=note.body;item.replyContext=note.replyContext;item.authorName=note.name;item.timeSource=note.platform?'原消息时间':'讨论室发送时间';item.platform=note.platform||'组织讨论室';rows.push(item);}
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
  let earlier=0,later=0;
  for(const row of rows){
    byKey.set(row.id,row);
    later=Math.max(later,row.end-row.start);
    // A shared calendar may still show an earlier revision on either side of its current date.
    if(row.calendarCopies)for(const copy of row.calendarCopies){
      earlier=Math.max(earlier,row.start-copy.start);
      later=Math.max(later,copy.end-row.start);
    }
  }
  atlasIndex={key,store,rows,byKey,earlier,later,keywords:new WeakMap(),searchBodies:new WeakMap()};
  return atlasIndex;
}
function sourceDated(m){return Boolean(m.entryType||m.calendarOrg||m.archiveOrg||m.callId||m.recordingId||m.catalogId||m.importedArtifact);}
function atlasItemsInRange(){
  const index=atlasIndexForScope(),[a,b]=range(),key=a+'/'+b;
  if(windowMemo?.index!==index||windowMemo.key!==key){
    const overlaps=m=>m.start<b&&m.end>a;
    const rows=[],breaks=new Set(),moves=new Set();
    let first=0,last=index.rows.length;
    if(Number.isFinite(index.earlier+index.later)){
      first=byStart.right(index.rows,-b-index.earlier);
      last=byStart.left(index.rows,index.later-a,first);
    }
    for(let i=first;i<last;i++){
      const m=index.rows[i];
      if(!overlaps(m)&&!m.calendarCopies?.some(overlaps))continue;
      rows.push(m);
      breaks.add(m.pub);
      if(m.calendarCopies)for(const copy of m.calendarCopies)breaks.add(copy.pub);
      const planned=m.planned,actual=m.cities;
      if(planned!==actual&&((planned?.length||0)!==(actual?.length||0)||planned?.some((id,i)=>id!==actual[i])))moves.add(m.start);
    }
    windowMemo={index,key,rows,slots:new Uint32Array(rows.length),moves:[...moves].sort((x,y)=>x-y),breaks:[...breaks].sort((x,y)=>x-y),stamp:null,items:[]};
  }
  const cut=visibilityMinute();
  const selected=index.byKey.get(state.selected);
  const extra=selected&&!sourceDated(selected)&&selected.pub>cut&&selected.pub<=NOW?selected.id:'';
  const stamp=d3.bisectRight(windowMemo.breaks,cut)+'/'+d3.bisectRight(windowMemo.moves,Math.min(state.t,NOW))+'/'+extra;
  if(stamp!==windowMemo.stamp){
    const items=[];
    for(let i=0;i<windowMemo.rows.length;i++){
      const m=windowMemo.rows[i];
      const visible=m.id===extra?m:calendarAt(m,cut);
      if(visible&&visible.start<b&&visible.end>a){
        windowMemo.slots[items.length]=i;
        items.push(visible);
      }
    }
    windowMemo.items=items;windowMemo.stamp=stamp;
  }
  return windowMemo.items;
}
function unknownPlaces(items){
  if(windowMemo?.bucketIndex?.items===items)return windowMemo.bucketIndex.unknown;
  return items.filter(m=>!places(m).length);
}
