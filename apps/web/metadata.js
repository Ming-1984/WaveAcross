/* Keep source timestamps and geographic evidence distinct from absence of either. */
const placeAliases=new Map();
function normalizePlace(value){return String(value||'').normalize('NFKC').trim().toLowerCase();}
function registerName(name,id){
  const key=normalizePlace(name);if(!key)return;
  const previous=placeAliases.get(key);
  placeAliases.set(key,previous===undefined||previous===id?id:null);
}
for(const [id,[name]] of Object.entries(cities)){registerName(id,id);registerName(name,id);}
const extraCities=[
  ['beijing','北京','Beijing',116.407,39.904],['shanghai','上海','Shanghai',121.474,31.230],
  ['hangzhou','杭州','Hangzhou',120.155,30.274],['guangzhou','广州','Guangzhou',113.264,23.129],
  ['chengdu','成都','Chengdu',104.067,30.572],['hongkong','香港','Hong Kong',114.169,22.319],
  ['newyork','纽约','New York',-74.006,40.713],['paris','巴黎','Paris',2.352,48.857],
  ['sydney','悉尼','Sydney',151.209,-33.869],['bangalore','班加罗尔','Bengaluru',77.595,12.972]
];
for(const [id,name,en,lon,lat] of extraCities){cities[id]=[name,lon,lat];registerName(name,id);registerName(en,id);}
for(const [key,name] of [['sf','San Francisco'],['sao','São Paulo'],['sao','Sao Paulo']])registerName(name,key);
for(const [key,zh,en,lon,lat] of atlasGazetteer){
  const old=placeAliases.get(normalizePlace(en))||placeAliases.get(normalizePlace(zh));
  const aligned=old&&Math.abs(cities[old][1]-lon)<.7&&Math.abs(cities[old][2]-lat)<.7;
  const id=aligned?old:'ne-'+key;
  if(!aligned)cities[id]=[zh||en,lon,lat];
  registerName(en,id);registerName(zh,id);
}
const citySearchNames=new Map();
for(const [alias,id] of placeAliases)if(id)citySearchNames.set(id,((citySearchNames.get(id)||'')+' '+alias).trim());
const geoCells=new Map();
for(const [id,c] of Object.entries(cities)){
  const key=Math.floor(c[1])+','+Math.floor(c[2]);if(!geoCells.has(key))geoCells.set(key,[]);geoCells.get(key).push(id);
}
function cityNear(lon,lat){
  if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90)return null;
  const lngRadius=Math.min(180,Math.ceil(.56/Math.max(.005,Math.cos(lat*Math.PI/180)))+1);
  let best=null,min=.008; // within ~51 km; the displayed coordinate is always the gazetteer city.
  for(let x=-lngRadius;x<=lngRadius;x++)for(let y=-1;y<=1;y++){
    const cell=((Math.floor(lon)+x+540)%360-180)+','+(Math.floor(lat)+y);
    for(const id of geoCells.get(cell)||[]){
      const distance=d3.geoDistance([lon,lat],cities[id].slice(1));
      if(distance<min){min=distance;best=id;}
    }
  }
  return best;
}
function reviveArea(id){
  if(typeof id!=='string'||!id.startsWith('area-')||cities[id])return;
  const match=/^area-(\d{1,4})-(\d{1,4})$/.exec(id);
  if(!match||+match[1]>3600||+match[2]>1800)return;
  const lon=(+match[1]-1800)/10,lat=(+match[2]-900)/10;
  cities[id]=['约 '+Math.abs(lat).toFixed(1)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(1)+'°'+(lon<0?'W':'E'),lon,lat];
}
function reviveRowPlaces(row){
  for(const id of row.cities||[])reviveArea(id);
  if(row.planned!==row.cities)for(const id of row.planned||[])reviveArea(id);
}
for(const row of local.meetings)reviveRowPlaces(row);
for(const row of local.calendarHistory||[])reviveRowPlaces(row);
function coordinatePlace(lon,lat){
  if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90)return null;
  const city=cityNear(lon,lat);
  if(city)return city;
  const id='area-'+(Math.round(lon*10)+1800)+'-'+(Math.round(lat*10)+900);
  reviveArea(id);return id;
}
function cityNames(location){
  const value=normalizePlace(location).replace(/(?:https?:\/\/|www\.)[^\s，；]+/gi,'');
  if(!value||value.length>500)return [];
  const found=new Set();
  for(const part of value.split(/[,，、;；/|·→]+/)){
    const name=part.trim(),direct=placeAliases.get(name)||placeAliases.get(name.replace(/市$/,''));
    if(direct){found.add(direct);continue;}
    for(const token of name.split(/\s+[-–—]\s+|\s+(?=会议室|office|campus)/i)){
      const id=placeAliases.get(token.replace(/市$/,'').trim());if(id)found.add(id);
    }
    // Only match a Chinese city prefix inside an explicitly labelled venue field.
    const prefix=name.match(/^([\u3400-\u9fff]{2,8}?)市/);if(prefix&&placeAliases.get(prefix[1]))found.add(placeAliases.get(prefix[1]));
  }
  return [...found];
}
function readVenue(location,lon,lat){
  const coord=coordinatePlace(lon,lat),ids=coord?[coord]:cityNames(location);
  const source=coord?(coord.startsWith('area-')?'来源坐标 · 约 0.1° 区域':'来源坐标 · 城市级'):'来源地点字段';
  return {cities:ids,planned:ids,placeSource:ids.length?source:'来源未提供可定位城市'};
}
function venueLine(text){return String(text||'').match(/(?:^|\n)\s*(?:会议地点|活动地点|地点|Location|Venue)\s*[:：]\s*([^\n]{1,240})/i)?.[1]||'';}
const minuteOfDate=ms=>Math.floor((ms+8*3600000-BASE)/60000);
function readInstant(value){
  if(typeof value==='number'&&Number.isFinite(value))return minuteOfDate(value);
  if(typeof value!=='string')return null;
  const parts=value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/i);
  if(!parts||+parts[2]<1||+parts[2]>12||+parts[3]<1||+parts[3]>new Date(Date.UTC(+parts[1],+parts[2],0)).getUTCDate()||+parts[4]>23||+parts[5]>59||+parts[6]>59)return null;
  const ms=Date.parse(value);return Number.isFinite(ms)?minuteOfDate(ms):null;
}
function meetingProviderLink(value){
  const href=httpsLink(value);
  return href&&/^(?:[\w-]+\.)*(?:zoom\.us|meeting\.tencent\.com|voovmeeting\.com|meet\.google\.com|teams\.microsoft\.com|teams\.cloud\.microsoft|teams\.live\.com|vc\.feishu\.cn|vc\.larksuite\.com|webex\.com|meeting\.dingtalk\.com|meet\.jit\.si)$/i.test(new URL(href).hostname)?href:'';
}
function invitationLinks(text,acceptBareLink=false){
  const choices=[];
  for(const match of text.matchAll(/https:\/\/[^\s<>"'，。；、（）【】]+/gi)){
    const url=httpsLink(match[0].replace(/[)\]},.;!]+$/,''));
    if(!url)continue;
    const prefix=text.slice(Math.max(0,match.index-100),match.index).trimEnd();
    const label=/(?:入会链接|参会链接|会议链接|加入会议|点击链接入会|join(?:\s+(?:the|zoom|google|microsoft|teams))*\s+meeting|meeting\s+(?:link|url))[\s:：(<\[]*$/i.test(prefix);
    const resource=/(?:资料|阅读|文档|议程|pre[- ]?read|documents?|agenda|notes)[\s:：(<\[]*$/i.test(prefix);
    const start=text.lastIndexOf('\n',match.index-1)+1,end=text.indexOf('\n',match.index);
    const alone=acceptBareLink&&httpsLink(text.slice(start,end<0?text.length:end).trim())===url;
    choices.push({url,label,resource,alone});
  }
  let join=choices.find(c=>c.label)||choices.find(c=>!c.resource&&meetingProviderLink(c.url));
  if(!join&&choices.length===1&&choices[0].alone&&!choices[0].resource)join=choices[0];
  return {url:join?.url||'',sourceUrl:choices.find(c=>c.url!==join?.url)?.url||''};
}
function invitationFields(text){
  const body=String(text||'');
  const raw=body.match(/(?:^|\n)\s*(?:开始(?:时间)?|会议时间|会议日期|时间|time|start(?:s at)?)\s*[:：]\s*([^\n]+)/i)?.[1]?.trim();
  let at=null,endAt=null,timeSource='邀请开始',sourceZone='';
  if(raw){
    at=readInstant(raw);
    if(at!==null)sourceZone=/Z$/i.test(raw)?'UTC':raw.slice(-6);
    if(at===null){
      const m=raw.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?[ T]+(\d{1,2}):(\d{2})(?:\s*[-–—~至]\s*(\d{1,2}):(\d{2}))?\s*(.*)$/i);
      if(m){
        const zone=m[8].match(/^\(?(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?\)?(?:\s.*)?$/i);
        const knownZone=!m[8]||/^(?:北京时间|中国标准时间)$/.test(m[8]);
        if(zone&&+zone[2]<=14&&+(zone[3]||0)<60||knownZone){
          const shift=zone?(zone[1]==='-'?-1:1)*(+zone[2]*60+ +(zone[3]||0)):480;
          const iso=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')+'T'+m[4].padStart(2,'0')+':'+m[5]+'Z';
          const instant=readInstant(iso);
          if(instant!==null){
            at=instant-shift;
            if(!m[8])timeSource='邀请开始 · 按 UTC+8 解读';
            else sourceZone=zone?zone[1]+zone[2].padStart(2,'0')+':'+(zone[3]||'00'):'Asia/Shanghai';
            const diff=+m[6]*60+ +m[7]-(+m[4]*60+ +m[5]);
            if(m[6]&&+m[6]<24&&+m[7]<60&&diff>0)endAt=at+diff;
          }
        }
      }
    }
  }
  return {at,endAt,...invitationLinks(body,true),timeSource,sourceZone,...readVenue(venueLine(body))};
}
function captureCity(){
  return new Promise(resolve=>{
    if(!navigator.geolocation)return resolve(null);
    try{
      navigator.geolocation.getCurrentPosition(p=>resolve(p.coords.accuracy>50000?null:coordinatePlace(p.coords.longitude,p.coords.latitude)),()=>resolve(null),
        {enableHighAccuracy:false,maximumAge:300000,timeout:4500});
    }catch{resolve(null);}
  });
}
function sourceMoment(body){
  const line=String(body||'').match(/(?:^|\n)\s*(?:原消息时间|消息发送时间|消息时间|发送时间|发布时间|Published at|Sent at)\s*[:：]\s*([^\n]+)/i);
  if(!line)return null;
  const parsed=invitationFields('时间：'+line[1]);
  if(parsed.at===null)return null;
  return {sourceAt:new Date(BASE+(parsed.at-8*60)*60000).toISOString(),
    timeSource:parsed.timeSource.includes('按 UTC+8')?'原文标注时间 · 按 UTC+8 解读':'原文标注时间'};
}
function eventClock(m){
  const prefix=m.timeSource|| (m.calendarOrg?'日历开始':m.importedArtifact?'材料时间':'会议时间');
  if(m.allDay)return prefix+' · '+dateLabel(m.start)+(m.end-m.start>DAY?'–'+dateLabel(m.end-1):'')+' 全天';
  return prefix+' · '+dateLabel(m.start)+' '+clock(m.start)+' UTC+8';
}
function locationLabel(m){return (m.cities||[]).map(k=>cities[k]?.[0]).filter(Boolean).join(' · ')||'地点未提供';}
function eventTimeRange(m){
  const start=eventClock(m);
  if(m.allDay||m.pointEvent||m.importedArtifact)return start;
  const endDay=dayOf(m.start)===dayOf(m.end)?'':dayInput(m.end)+' ';
  return start.replace(/ UTC\+8$/,'')+' – '+endDay+clock(m.end)+' UTC+8';
}
function meetingSourceZone(m){
  if(m.sourceZone)return m.sourceZone;
  if(m.timeSource?.startsWith('日历开始 · ')&&!m.timeSource.includes('按 UTC+8'))return m.timeSource.slice(7);
  return m.calendarOrg&&m.timeSource==='日历开始'?'UTC':'';
}
// Minute zero is stored against the organization's UTC+8 wall clock.
function clockInZone(m,zone){
  if(!zone||typeof zone!=='string'||zone.length>100)return null;
  const fixed=zone.match(/^([+-])([01]\d|2[0-3]):([0-5]\d)$/);
  try{
    const offset=fixed?(fixed[1]==='-'?-1:1)*(Number(fixed[2])*60+Number(fixed[3])):0;
    const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:fixed?'UTC':zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZoneName:'shortOffset'});
    const parts=t=>Object.fromEntries(fmt.formatToParts(BASE+(t-480+offset)*60000).map(p=>[p.type,p.value]));
    const a=parts(m.start),b=parts(m.end);
    const date=p=>p.year+'-'+p.month+'-'+p.day;
    const time=p=>p.hour+':'+p.minute;
    const utcOffset=p=>fixed?'UTC'+zone:p.timeZoneName.replace('GMT','UTC');
    let value=date(a)+' '+time(a);
    if(!m.pointEvent&&!m.importedArtifact){
      if(utcOffset(a)!==utcOffset(b))value+=' '+utcOffset(a);
      value+=' – '+(date(a)===date(b)?'':date(b)+' ')+time(b);
    }
    const name=fixed?'UTC'+zone:fmt.resolvedOptions().timeZone;
    return {name,value:value+' '+(fixed||name==='UTC'?name:name+' ('+utcOffset(m.pointEvent||m.importedArtifact?a:b)+')')};
  }catch{return null;}
}
function meetingTimeRows(m){
  if(m.allDay)return [['时间',eventClock(m)]];
  const source=clockInZone(m,meetingSourceZone(m)),localZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const viewer=clockInZone(m,localZone);
  const rows=[['时间线',eventTimeRange(source&&m.timeSource?.startsWith('日历开始 · ')?{...m,timeSource:'日历开始'}:m)]];
  const china=zone=>zone==='Asia/Shanghai'||zone==='UTC+08:00';
  if(viewer&&china(viewer.name))rows[0][0]+=' · 你的当地时间';
  else if(viewer)rows.push(['你的当地时间',viewer.value]);
  if(source){
    if(china(source.name))rows[0][0]+=' · 来源时间';
    else if(source.name===viewer?.name)rows[1][0]+=' · 来源时间';
    else rows.push(['来源时间',source.value]);
  }
  return rows;
}
function previewMeetingTimes(m){
  return meetingTimeRows(m).map(([label,value])=>'<span class="meeting-zone-time"><small>'+esc(label)+'</small>'+esc(value)+'</span>').join('');
}

