// Isolated functional regression. Runs the browser's shipped modules with in-memory storage.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../../apps/web');
const storage={getItem:()=>null,setItem(){}};
const context=vm.createContext({URL,crypto:require('node:crypto').webcrypto,window:{OPENMINUTES_INSTANCE:{topic:'隔离研究',keywords:[]}},
  roomRows:[],roomFailure:'',document:{addEventListener(){}},location:{href:'https://example.test/'},localStorage:storage,sessionStorage:storage});
const run=code=>vm.runInContext(code,context);
const sourceRules=fs.readFileSync(path.join(root,'../workbench/source_signals.json'),'utf8').trim();
for(const name of ['vendor/geo','vendor/ical','vendor/places','model','metadata','research','calendar','intake','source-intake','atlas-index','discovery','dayline']){
  run(fs.readFileSync(path.join(root,name+'.js'),'utf8').replace('/* SOURCE_RULES */null',()=>sourceRules));
}
run("NOW=readInstant('2026-03-08T12:00:00Z');TODAY=dayOf(NOW);state.t=NOW;state.day=TODAY;");
const event=(uid,...fields)=>['BEGIN:VEVENT','UID:'+uid,...fields,'END:VEVENT'].join('\r\n');
function sync(...events){
  const file=['BEGIN:VCALENDAR','VERSION:2.0',...events,'END:VCALENDAR'].join('\r\n');
  context.file=file;
  return run("importCalendar(file,'lab')");
}
const all=()=>JSON.parse(run('JSON.stringify(local.meetings)'));
const at=date=>run('readInstant('+JSON.stringify(date)+')');
const master=event('series','SUMMARY:研究讨论','DTSTART;TZID=America/New_York:20260307T090000','DTEND;TZID=America/New_York:20260307T093000',
  'RRULE:FREQ=DAILY;COUNT=4','GEO:31.230;121.474','LOCATION:线上讨论','CONFERENCE;VALUE=URI:https://video.example.test/join','URL:https://calendar.example.test/series');
const moved=event('series','RECURRENCE-ID;TZID=America/New_York:20260309T090000','SEQUENCE:1','DTSTART;TZID=America/New_York:20260309T113000');
const removed=event('series','RECURRENCE-ID;TZID=America/New_York:20260310T090000','SEQUENCE:1','STATUS:CANCELLED');
sync(master,moved,removed);
const items=all().sort((a,b)=>a.start-b.start);
assert.deepEqual(items.map(e=>e.start),['2026-03-07T14:00:00Z','2026-03-08T13:00:00Z','2026-03-09T15:30:00Z'].map(at));
assert.ok(items.every(e=>e.cities[0]==='shanghai'&&e.joinUrl==='https://video.example.test/join'&&e.sourceUrl==='https://calendar.example.test/series'));
assert.equal(sync(master,moved,removed).changed,0);
assert.equal(all().length,3);
const override=event('series','RECURRENCE-ID;TZID=America/New_York:20260309T090000','SEQUENCE:2','DTSTART;TZID=America/New_York:20260309T113000','LOCATION:深圳市南山区会议室');
sync(override);
assert.deepEqual(all().find(e=>e.start===at('2026-03-09T15:30:00Z')).cities,['shenzhen']);
sync(event('day','DTSTART;VALUE=DATE:20260308','DTEND;VALUE=DATE:20260310','LOCATION:https://meet.example.test/Paris','URL:https://calendar.example.test/event'),
     event('fall','DTSTART;TZID=America/New_York:20261101T013000'),
     event('gap','DTSTART;TZID=America/New_York:20260308T023000'),
     event('floating','DTSTART:20260308T121000','LOCATION:London / Singapore'));
const byUid=uid=>all().find(e=>JSON.parse(decodeURIComponent(e.id.slice(4)))[1]===uid);
assert.equal(byUid('day').end-byUid('day').start,2880);
assert.equal(byUid('day').allDay,true);
assert.equal(byUid('day').joinUrl,'');
assert.deepEqual(byUid('day').cities,[]);
assert.equal(byUid('fall').start,at('2026-11-01T05:30:00Z'));
assert.equal(byUid('gap').start,at('2026-03-08T07:30:00Z'));
assert.equal(byUid('floating').start,at('2026-03-08T04:10:00Z'));
assert.deepEqual(byUid('floating').cities,['london','singapore']);
const officeZone=['BEGIN:VTIMEZONE','TZID:Office/Local','BEGIN:STANDARD','DTSTART:19700101T000000','TZOFFSETFROM:+0300','TZOFFSETTO:+0300','END:STANDARD','END:VTIMEZONE'].join('\r\n');
sync(officeZone,event('office','DTSTART;TZID=Office/Local:20260308T100000','URL:https://meet.google.com/test'));
assert.equal(byUid('office').start,at('2026-03-08T07:00:00Z'));
assert.equal(byUid('office').joinUrl,'https://meet.google.com/test');
const count=all().length;
assert.throws(()=>sync(event('bad','DTSTART;TZID=Not/AZone:20260308T090000')),/时区/);
assert.equal(all().length,count);
const invite=run("invitationFields('会议时间：2026/03/08 09:30-10:00 (GMT+08:00) 中国标准时间 - 北京\\n地点：上海 / 纽约')");
assert.equal(invite.at,at('2026-03-08T01:30:00Z'));
assert.equal(invite.endAt-invite.at,30);
assert.deepEqual(Array.from(invite.cities),['shanghai','newyork']);
assert.equal(run("invitationFields('时间：2026-02-30T12:00Z').at"),null);
assert.equal(run("invitationFields('只是在北京讨论上海').cities.length"),0);
assert.equal(run("sourceMoment('消息时间：2026/03/08 09:31').sourceAt"),'2026-03-08T01:31:00.000Z');
assert.equal(run("sourceMoment('计划去北京讨论明天会议')"),null);
const area=run("readVenue('',-139.93762,-49.23467)");
assert.match(area.cities[0],/^area-/);
assert.match(area.placeSource,/0\.1°/);
context.region=area.cities[0];
run('delete cities[region];reviveRowPlaces({cities:[region]});');
assert.deepEqual(Array.from(run('cities[region].slice(1)')),[-139.9,-49.2]);
assert.deepEqual(Array.from(run("readVenue('',-250,91).cities")),[]);
run("delete local.calendarExpanded;local.meetings.find(m=>m.calendarOrg).cities=[];restoreCalendars()");
assert.deepEqual(byUid('series').cities,['shanghai']);
run("sourceCoverage={tencent:{state:'ready'},feishu:{state:'ready'}};");
const recording={id:'r1',provider:'tencent',origin:'live',version:'1',at:'2026-03-08T03:30:00Z',name:'隔离记录',meetingId:'tx-test',body:'地点：深圳'};
context.feed=[recording];run('reconcileFeed(feed)');
const imported=all().find(e=>e.id==='tx-test');
assert.equal(imported.timeSource,'原厂录制材料时间');
assert.deepEqual(imported.cities,['shenzhen']);
assert.equal(imported.start,at(recording.at));
context.feed=[{...recording,version:'2',body:'线上',at:'2026-03-08T03:35:00Z'}];run('reconcileFeed(feed)');
assert.deepEqual(all().find(e=>e.id==='tx-test').cities,[]);
run('reconcileFeed([])');assert.equal(all().some(e=>e.id==='tx-test'),false);
context.feed=[{id:'g1',provider:'feishu',origin:'live',version:'1',at:'2026-03-08T01:56:00Z',name:'隔离消息',body:'地点：伦敦'}];
run('reconcileFeed(feed)');
const message=run("atlasIndexForScope().rows.find(m=>m.entryType==='receipt')");
assert.equal(message.start,at(context.feed[0].at));
assert.deepEqual(Array.from(message.cities),['london']);
const before=run('atlasRevision');run('reconcileFeed(feed)');assert.equal(run('atlasRevision'),before);
run('reconcileFeed([])');
assert.equal(run("atlasIndexForScope().rows.some(m=>m.entryType==='receipt')"),false);
for(const [uid,properties,expected] of [
  ['rfc-video',['CONFERENCE;VALUE=URI:tel:+12025550123','CONFERENCE;FEATURE=CHAT:https://chat.example.test/room','CONFERENCE;FEATURE=VIDEO:https://video.example.test/test'],'https://video.example.test/test'],
  ['meet-x',['X-GOOGLE-CONFERENCE:https://meet.google.com/test'],'https://meet.google.com/test'],
  ['teams-x',['X-MICROSOFT-SKYPETEAMSMEETINGURL:https://teams.cloud.microsoft/meet/test'],'https://teams.cloud.microsoft/meet/test'],
  ['ding',['LOCATION:https://meeting.dingtalk.com/test'],'https://meeting.dingtalk.com/test'],
  ['jitsi',['LOCATION:https://meet.jit.si/test'],'https://meet.jit.si/test'],
  ['webex',['LOCATION:https://example.webex.com/meet/test'],'https://example.webex.com/meet/test'],
  ['feishu',['LOCATION:https://vc.feishu.cn/j/test'],'https://vc.feishu.cn/j/test'],
  ['lark',['LOCATION:https://vc.larksuite.com/j/test'],'https://vc.larksuite.com/j/test'],
  ['zoom',['LOCATION:https://example.zoom.us/j/test'],'https://example.zoom.us/j/test'],
  ['tencent',['LOCATION:https://meeting.tencent.com/dm/test'],'https://meeting.tencent.com/dm/test'],
  ['not-meet',['X-GOOGLE-CONFERENCE:https://meet.google.com.example.test/test'],''],
]){
  sync(event(uid,'DTSTART:20260309T093000Z',...properties));
  assert.equal(byUid(uid).joinUrl,expected,uid);
}
console.log('Calendar video entries, vendor fields and meeting locations resolve without a provider login.');
console.log('Calendar metadata, DST, recurrence exceptions, cancellation, invitation parsing and recording withdrawal passed.');

function visit(iso){
  context.moment=iso;
  run('NOW=readInstant(moment);TODAY=dayOf(NOW);state.day=TODAY;state.t=NOW');
}
visit('2026-05-01T10:00:00Z');
const weekly=event('retained','SUMMARY:观测例会','DTSTART:20260501T090000Z','RRULE:FREQ=WEEKLY;COUNT=20');
sync(weekly);
const original=byUid('retained').id;
visit('2026-06-15T10:00:00Z');
run('restoreCalendars()');
assert.ok(all().some(m=>m.id===original),'historical slot survives expansion on another day');
sync(event('retained','RECURRENCE-ID:20260501T090000Z','DTSTART:20260502T090000Z','SEQUENCE:1'));
assert.equal(all().find(m=>m.id===original).start,at('2026-05-02T09:00:00Z'));
sync(event('retained','RECURRENCE-ID:20260501T090000Z','STATUS:CANCELLED','SEQUENCE:2'));
assert.equal(all().some(m=>m.id===original),false,'a retained past slot still accepts cancellations');
sync(event('retained','STATUS:CANCELLED','SEQUENCE:3'));
assert.equal(byUid('retained'),undefined);

const joint=event('joint','SUMMARY:甲组日程','DTSTART:20260611T100000Z','DTEND:20260618T100000Z','SEQUENCE:0');
sync(joint);
const receivedA=run('NOW');
const scopeA=byUid('joint').id;
run("members.lin.orgs.push('field');orgs.field='另一组'");
visit('2026-06-16T10:00:00Z');
context.file=context.file.replace('甲组日程','乙组新日程').replace('SEQUENCE:0','SEQUENCE:1');
run("importCalendar(file,'field')");
const scopeB=all().find(m=>m.calendarOrg==='field').id;
const readJoint=()=>run("meetings().filter(m=>m.calendarKey===JSON.stringify(['joint',null]))");
assert.equal(readJoint().length,1);
assert.equal(readJoint()[0].title,'乙组新日程');
assert.deepEqual(Array.from(readJoint()[0].org).sort(),['field','lab']);
run("state.org='lab';invalidateAtlas()");
assert.equal(readJoint()[0].title,'甲组日程');
assert.equal(run("discoveryResults('乙组新日程').total"),0);
run("state.org='field';invalidateAtlas()");
assert.equal(readJoint()[0].title,'乙组新日程');
assert.equal(run('getMeeting('+JSON.stringify(scopeA)+')'),undefined);
run("state.org='all';state.day=dayOf(readInstant('2026-06-11T10:00Z'));state.timeView='days';invalidateAtlas()");
assert.equal(run('dayCounts().counts.get(state.day)'),1);
assert.ok(run('getMeeting('+JSON.stringify(scopeB)+')'));
sync(event('different-uid','SUMMARY:乙组新日程','DTSTART:20260611T100000Z'));
assert.equal(run('dayCounts().counts.get(state.day)'),2,'same title and start with a distinct UID stays separate');
run("state.timeView='replay';state.t=readInstant('2026-06-11T10:00Z')");
const replay=()=>run("atlasItemsInRange().filter(m=>m.calendarKey===JSON.stringify(['joint',null]))");
assert.equal(replay().length,0);
context.cut=receivedA;
run('state.t=cut;state.day=dayOf(cut)');
assert.equal(replay()[0].title,'甲组日程');
assert.deepEqual(Array.from(replay()[0].org),['lab']);
assert.equal(run('getMeeting('+JSON.stringify(readJoint()[0].id)+').title'),'甲组日程');

run("state.timeView='days';archiveRows.push({id:'archive-text',sourceId:'archive-text',entryType:'archive-info',fileKind:'message',title:'采样简报',body:'精确检索叶绿素浓度',org:['field'],start:NOW,pub:NOW,end:NOW+1,cities:[],planned:[]});invalidateAtlas()");
assert.equal(run("discoveryResults('叶绿素').total"),1);
run("state.org='lab';invalidateAtlas()");
assert.equal(run("discoveryResults('叶绿素').total"),0);
run("state.org='all';archiveRows=[];invalidateAtlas()");
assert.equal(run("discoveryResults('叶绿素').total"),0);
console.log('Late calendar receipt, shared UID and revision scope, retained/cancelled history and scoped body search passed.');

const originalRevision=event('travel','SUMMARY:微藻观测','DTSTART:20260617T150000Z','DTEND:20260618T011500Z','LOCATION:Berlin','DESCRIPTION:样本批次 Alpha','SEQUENCE:1');
const movedRevision=event('travel','SUMMARY:微藻复检','DTSTART:20260619T010000Z','LOCATION:深圳','DESCRIPTION:样本批次 Beta','SEQUENCE:2');
visit('2026-06-17T01:00:00Z');sync(originalRevision);
const travelId=byUid('travel').id;
context.travelId=travelId;
const cut1=run('NOW');
assert.match(run('eventTimeRange(getMeeting(travelId))'),/2026-06-18 09:15 UTC\+8/);
visit('2026-06-18T01:00:00Z');sync(movedRevision);
const cut2=run('NOW');
assert.equal(sync(movedRevision).changed,0);
assert.equal(sync(originalRevision).changed,0);
assert.equal(run("local.calendarHistory.filter(r=>r.id===travelId).length"),1);
visit('2026-06-19T01:00:00Z');sync(event('travel','STATUS:CANCELLED','SEQUENCE:3'));
const cut3=run('NOW');
assert.equal(byUid('travel'),undefined);
const replayAt=(cut,day=cut)=>{context.cut=cut;context.day=day;run("state.timeView='replay';state.t=cut;state.day=dayOf(day)");};
const hasTravel=q=>run('discoveryResults('+JSON.stringify(q)+').hits.some(m=>m.id===travelId)');
replayAt(cut1-1);assert.equal(run('getMeeting(travelId)'),undefined);
replayAt(cut1);
assert.ok(hasTravel('微藻 柏林 alpha')&&hasTravel('Berlin'));
assert.equal(hasTravel('beta'),false);
assert.equal(run('atlasItemsInRange().find(v=>v.id===travelId).title'),'微藻观测');
replayAt(cut2,cut3);
assert.ok(hasTravel('深圳 beta'));
assert.equal(hasTravel('Berlin'),false);
assert.equal(run('atlasItemsInRange().find(v=>v.id===travelId).title'),'微藻复检');
replayAt(cut3);assert.equal(run('getMeeting(travelId)'),undefined);
assert.equal(hasTravel('微藻'),false);
visit('2026-06-20T01:00:00Z');sync(event('travel','SUMMARY:微藻恢复','DTSTART:20260621T010000Z','SEQUENCE:4'));
assert.equal(run('getMeeting(travelId).title'),'微藻恢复');
run("state.org='field'");replayAt(cut1);assert.equal(run('getMeeting(travelId)'),undefined);assert.equal(hasTravel('alpha'),false);
run("state.org='lab';state.timeView='days'");
// An old installation without receipt timestamps may only establish visibility upon restoration.
run("delete local.calendarRecords[JSON.stringify(['lab','travel',null])].seenAt;delete local.meetings.find(m=>m.id===travelId).calendarLocation");
visit('2026-06-21T01:00:00Z');run('restoreCalendars()');
const restoredAt=run('NOW');
replayAt(restoredAt-1);assert.equal(run('getMeeting(travelId)'),undefined);
replayAt(restoredAt);assert.equal(run('getMeeting(travelId).title'),'微藻恢复');
run("state.timeView='days';archiveRows=[{id:'single-message',entryType:'archive-info',title:'隔离消息',org:['lab'],start:(TODAY+700)*DAY,end:(TODAY+700)*DAY+1,pub:NOW,cities:[],planned:[]}];invalidateAtlas()");
assert.equal(run('nearestDiscussionDay(TODAY+701)'),run('TODAY+700'));
console.log('Same-organization rename, reschedule, cancel, restore, stale/duplicate import, receipt-clock migration, bilingual search and message-only date passed.');

// A local handoff at the same hour tomorrow can be 23 or 25 elapsed hours away.
visit('2026-03-07T10:00:00Z');
const intervalRows=title=>all().filter(r=>r.title===title).sort((a,b)=>a.start-b.start);
const lengths=title=>intervalRows(title).map(r=>r.end-r.start);
const span=(id,duration,date='20260307',zone='America/New_York',...extra)=>event(id,'SUMMARY:'+id,
  'DTSTART;TZID='+zone+':'+date+'T090000','DURATION:'+duration,...extra);
const daily='RRULE:FREQ=DAILY;COUNT=2';
const seriesDay=span('spring-day','P1D',undefined,undefined,daily);
sync(seriesDay,span('fall-day','P1D','20261031'),span('elapsed','PT24H'),
  span('week','P1W'),span('mixed','P1DT2H'),span('half','P1D','20260404','Australia/Lord_Howe'),
  event('explicit','SUMMARY:explicit','DTSTART;TZID=America/New_York:20260307T090000','DTEND;TZID=America/New_York:20260308T090000',daily));
assert.deepEqual(lengths('spring-day'),[1380,1440]);
assert.equal(intervalRows('spring-day')[0].end,at('2026-03-08T13:00:00Z'));
assert.deepEqual(lengths('fall-day'),[1500]);
assert.deepEqual(lengths('elapsed'),[1440]);
assert.deepEqual(lengths('week'),[10020]);
assert.deepEqual(lengths('mixed'),[1500]);
assert.deepEqual(lengths('half'),[1470]);
assert.deepEqual(lengths('explicit'),[1380,1380]);
// Recompute a cached expansion without changing the receipt clock or inventing a revision.
const saved=intervalRows('spring-day'),historySize=run('local.calendarHistory.length');
run("Object.assign(local.meetings.find(m=>m.title==='spring-day'),{calendarMetadataVersion:2,end:0})");
visit('2026-03-07T12:00:00Z');
run('restoreCalendars()');
assert.deepEqual(intervalRows('spring-day'),saved);
assert.equal(run('local.calendarHistory.length'),historySize);
assert.equal(sync(seriesDay).changed,0);
console.log('Calendar day, week, elapsed hours, recurrence, half-hour DST and cache recovery passed.');

// Calendar windows are half-open. A moved copy can fall on either side of the
// visible row's sort key, and must not leak across membership or replay cuts.
run(`
  state.org='all';state.span=1;state.timeView='replay';state.day=TODAY-40;
  const origin=state.day*DAY;
  state.t=origin-2;
  local.calendarHistory=[];
  local.meetings=[];
  function slot(id,start,end,org='lab'){
    return {id,title:id,org:[org],start:origin+start,end:origin+end,pub:origin-5,cities:[],planned:[]};
  }
  local.meetings.push(slot('past',-15,0),slot('tomorrow',DAY,DAY+1),slot('cross',-DAY,1),
    slot('late',DAY-1,DAY),slot('same-a',0,1),slot('same-b',0,1));
  for(const [name,when] of [['forward',7*DAY],['backward',-7*DAY]]){
    const a={...slot(name+'1',2,3),calendarOrg:'lab',sequence:1};
    const b={...slot(name+'2',when,when+1,'field'),calendarOrg:'field',sequence:2,pub:origin-1};
    a.calendarKey=b.calendarKey=name;
    local.meetings.push(a,b);
  }
  members.lin.orgs=['lab','field'];
  local.meetings.push(slot('other',5,6,'field'));
  invalidateAtlas();
`);
const inWindow=()=>Array.from(run('atlasItemsInRange().map(m=>m.title)')).sort();
assert.deepEqual(inWindow(),['backward1','cross','forward1','late','other','same-a','same-b']);
run('state.t=origin');
assert.deepEqual(inWindow(),['cross','late','other','same-a','same-b']);
run("members.lin.orgs=['lab']");
assert.deepEqual(inWindow(),['backward1','cross','forward1','late','same-a','same-b']);
run('state.day+=7');
assert.deepEqual(inWindow(),[]);
run('state.day-=6');
assert.deepEqual(inWindow(),['tomorrow']);
console.log('Map windows preserve overlap, same-time events, moved copies, replay and scope.');
