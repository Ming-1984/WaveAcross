const {selectMapScope}=require('./map-scope.cjs');
/* Chrome + Playwright Core. All example activity lives inside a fresh browser context. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'../..');
const workspaceUrl=pathToFileURL(process.env.WAVEACROSS_QA_HTML||path.join(root,'demo/index.html')).href+'?workspace=1';
const output=process.env.WAVEACROSS_QA_OUTPUT;
function seed(){
  const titles=['跨海观测数据复核','港口传感网络','海洋数据开放协议','远程实验协作','新材料验证进展'];
  const routes=[['shenzhen','tokyo'],['london','berlin'],['sf','shenzhen'],['nairobi','singapore'],['shenzhen','tokyo','london']];
  orgs.field='野外研究组';members.lin.orgs.push('field');
  const recent=[1,3,5,10,0,2,4,7,1,0,12,4];
  for(let daysAgo=0;daysAgo<40;daysAgo++){
    const d=TODAY-daysAgo,n=recent[daysAgo%recent.length];
    for(let i=0;i<n;i++){
      const spots=routes[(i+daysAgo)%routes.length],start=d*DAY+32+i*37;
      local.meetings.push({id:'dayline-'+daysAgo+'-'+i,title:titles[i%titles.length],org:i===0?['lab','field']:i%3===0?['field']:['lab'],
        start,end:start+45,pub:d*DAY-60,cities:spots,planned:spots,level:i%4,platform:'隔离讨论',scheduledOnly:true});
    }
  }
  const base=local.meetings[0],d=TODAY-2;
  // The same meeting belongs to two orgs, crosses midnight, and only arrived today.
  local.meetings.push({...base,id:'late',title:'跨日补录',start:d*DAY+1430,end:(d+1)*DAY+90,pub:NOW,cities:[],planned:[]});
  for(const [id,over] of [['foreign',{org:['foreign']}],['unpublished',{pub:NOW+90}],['link',{invitationOnly:true}],['fallback',{timeSource:'来源创建时间'}]]){
    local.meetings.push({...base,id,title:id,start:d*DAY+100,end:d*DAY+110,...over,...(id==='unpublished'?{}:{pub:d*DAY})});
  }
  archiveRows.push({...base,id:'note',title:'讨论后的原始消息',start:d*DAY+112,end:d*DAY+113,pub:d*DAY,entryType:'archive-info',fileKind:'message'});
  archiveRows.push({...archiveRows.at(-1),id:'quiet-note',start:(TODAY-4)*DAY+12,end:(TODAY-4)*DAY+13,pub:(TODAY-4)*DAY});
  invalidateAtlas();update();
}
// The common controls and the usable timeline lane must stay in place during a round trip.
async function verifySwitching(page,width){
  const mode=view=>page.locator('#time-views [data-view='+view+']');
  const boxes=()=>page.evaluate(()=>{
    const lane=state.timeView==='days'?'#day-points':'#time-wrap';
    const selectors=['#rail','.timeline-stage','#time-views [data-view=days]','#time-views [data-view=replay]','#now','#date','#atlas','#convo'];
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    return [...selectors.flatMap(s=>{const {x,y,width,height}=rect(s);return [x,y,width,height];}),rect(lane).x,rect(lane).width];
  });
  const railShot=async name=>{
    if(output&&[390,1440].includes(width))await page.locator('#rail').screenshot({path:path.join(output,'rail-'+name+'-'+width+'.png')});
  };
  const days=await boxes();
  await railShot('days');
  await mode('replay').click();
  const replay=await boxes();
  const shift=Math.max(...days.map((v,i)=>Math.abs(v-replay[i])));
  assert.ok(shift<=.5,'timeline layout moved '+shift+' px');
  await railShot('replay');
  await page.locator('#date').click();await page.locator('[data-act=span][data-id="7"]').click();
  await page.locator('#date').click();
  assert.equal(await page.locator('#panel input[type=date],#panel .day-legend').count(),0);
  const endCell=page.locator('[data-calendar-day][aria-pressed=true]');
  const end=Number(await endCell.getAttribute('data-calendar-day'));
  await endCell.focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(()=>[state.span,state.day]),[7,end-1]);
  const track=page.locator('#track');
  await track.focus();await track.press('Home');await track.press('ArrowRight');
  const checkpoint=()=>page.evaluate(()=>({day:state.day,t:state.t,span:state.span}));
  const saved=await checkpoint();
  const cursorDay=await page.evaluate(()=>dayOf(state.t));
  await track.press('Space');assert.ok(await page.evaluate(()=>state.playing));
  await track.press('Space');assert.equal(await page.evaluate(()=>state.playing),false);
  await track.press('Home');await track.press('ArrowRight');
  await mode('days').click();
  assert.equal((await checkpoint()).day,cursorDay);
  assert.equal(await mode('days').getAttribute('aria-pressed'),'true');
  await page.reload();
  for(let i=0;i<3;i++){
    await mode('replay').click();assert.deepEqual(await checkpoint(),saved);
    assert.ok(await mode('replay').evaluate(el=>el===document.activeElement));
    await mode('days').click();
  }
  await page.locator('#day-points [tabindex="0"]').press('ArrowRight');
  const moved=await checkpoint();
  await mode('replay').click();assert.deepEqual(await checkpoint(),moved);
  await mode('days').click();
  return shift;
}
async function device(browser,width,height){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<500,locale:'zh-CN'}),page=await ctx.newPage(),errors=[];
  const button=d=>page.locator('#day-points [data-day="'+d+'"]');
  page.on('pageerror',e=>errors.push(e.message));
  async function shot(name){if(output&&[390,1440].includes(width))await page.screenshot({path:path.join(output,name+'-'+width+'.png')});}
  try{
    await page.goto(workspaceUrl);
    const today=await page.evaluate(()=>TODAY);
    assert.equal(await page.locator('#day-points i:not(.level-0)').count(),0);
    assert.equal(await page.locator('.add-options button:visible').count(),0);
    await shot('empty');
    await page.locator('#day-records').click();assert.ok(await page.getByText('这一天还没有可见记录。').isVisible());
    await page.locator('#panel [data-act=close]').click();
    await page.evaluate(()=>{
      const start=(TODAY-1)*DAY+600;
      archiveRows.push({id:'lone-message',entryType:'archive-info',fileKind:'message',title:'唯一的一条群消息',org:['lab'],start,end:start+1,pub:start,cities:[],planned:[]});
      invalidateAtlas();update();
    });
    await page.locator('#day-records').click();await page.locator('[data-nearest-day]').click();
    assert.equal(await page.locator('#day-records').innerText(),'1 条记录 ›');
    await page.locator('#day-records').click();assert.ok(await page.locator('[data-item=lone-message]').isVisible());
    await page.locator('#panel [data-act=close]').click();await page.locator('#now').click();
    await page.evaluate(()=>{archiveRows=[];invalidateAtlas();});
    await page.evaluate(seed);
    const length=await page.locator('#day-points button').count();
    const area=await button(today).boundingBox();assert.ok(area.width>=35&&area.height>=40,JSON.stringify(area));
    await button(today-4).click();assert.ok(await button(today-4).locator('.other-only').isVisible());
    assert.equal(await page.locator('#day-records').innerText(),'1 条记录 ›');
    await button(today-2).click();
    assert.equal(await page.locator('#day-records').innerText(),'6 场讨论 ›');
    assert.ok(await button(today-2).locator('.level-3').isVisible());
    assert.equal(await button(today-1).getAttribute('title').then(s=>s.endsWith('3 场讨论')),true);
    await shot('discussion');
    await page.locator('#day-records').click();
    assert.equal(await page.locator('[data-item=late]').count(),1);
    assert.equal(await page.locator('[data-item=note]').count(),1);
    assert.equal(await page.locator('[data-item=unpublished],[data-item=foreign]').count(),0);
    await page.locator('[data-act=atlas-list][data-id=unlocated-day]').click();
    assert.equal(await page.locator('#panel [data-item]').count(),1);
    await page.locator('[data-item=late]').click();
    assert.ok(await page.locator('#panel').getByRole('heading',{name:'跨日补录'}).isVisible());
    await page.locator('#panel [data-act=close]').click();
    await page.locator('#time-views [data-view=replay]').click();assert.ok(await page.locator('#track').isVisible());
    assert.equal(await page.evaluate(()=>atlasItemsInRange().some(m=>m.id==='late')),false);
    await page.locator('#time-views [data-view=days]').click();assert.equal(await page.evaluate(()=>atlasItemsInRange().some(m=>m.id==='late')),true);
    await selectMapScope(page,'field');
    assert.equal(await page.locator('#day-records').innerText(),'3 场讨论 ›');
    await selectMapScope(page,'all');
    await button(today-2).focus();await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator(':focus').getAttribute('data-day'),String(today-3));
    await page.keyboard.press('Home');await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator(':focus').getAttribute('data-day'),String(today-length));
    await page.locator('#now').click();
    assert.equal(await page.locator('#day-points [aria-pressed=true]').getAttribute('data-day'),String(today));
    await page.locator('#date').click();
    await page.locator('[data-month-step="-1"]').click();await page.locator('[data-month-step="1"]').click();
    if(!await page.locator('[data-calendar-day="'+(today-2)+'"]').count())await page.locator('[data-month-step="-1"]').click();
    await page.locator('[data-calendar-day="'+(today-2)+'"]').click();
    assert.equal(await page.locator('#day-records').innerText(),'6 场讨论 ›');
    await page.locator('#date').click();await shot('month');
    assert.equal(await page.locator('#panel input[type=date],#panel .date-jump,#panel p.hint').count(),0);
    await page.locator('[data-month-step="1"]').click();
    await page.locator('[data-month-step="1"]').click();
    await page.locator('[data-calendar-day]').first().focus();await page.keyboard.press('ArrowRight');
    const selectedDay=await page.locator(':focus').getAttribute('data-calendar-day');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#day-points [aria-pressed=true]').getAttribute('data-day'),selectedDay);
    await page.locator('#day-next').click();await page.locator('#day-prev').click();
    assert.equal(await page.locator('#day-points [aria-pressed=true]').getAttribute('data-day'),selectedDay);
    await page.locator('#day-records').click();await page.locator('[data-nearest-day]').click();
    assert.ok(await page.evaluate(()=>dayCounts().counts.has(state.day)));
    await page.locator('#map-add summary').click();assert.ok(await page.locator('[data-add=ics]').isVisible());
    await page.keyboard.press('Escape');assert.equal(await page.locator('#map-add').getAttribute('open'),null);
    await page.locator('#map-add summary').click();await page.locator('[data-add=ics]').click();assert.ok(await page.locator('#ics-form').isVisible());
    await page.goBack();await page.locator('#now').click();await page.locator('#time-views [data-view=replay]').click();
    await page.locator('#date').click();await page.locator('[data-act=span][data-id="7"]').click();
    assert.equal(await page.evaluate(()=>state.span),7);
    await page.locator('#time-views [data-view=days]').click();assert.equal(await page.evaluate(()=>state.span),1);
    const switchShiftPx=await verifySwitching(page,width);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.deepEqual(errors,[]);console.log(JSON.stringify({width,height,switchShiftPx,dates:length,dayTarget:[Math.round(area.width),area.height],lateReceipt:true,scopeIsolation:true,weekReplay:true}));
  }finally{await ctx.close();}
}
async function scale(browser,width,height){
  const page=await browser.newPage({viewport:{width,height},locale:'zh-CN'});
  try{
    await page.goto(workspaceUrl);
    const result=await page.evaluate(()=>{
      const n=100000,days=366,groups=24;
      for(let g=0;g<groups;g++){orgs['g'+g]='隔离组 '+g;members.lin.orgs.push('g'+g);}
      local.meetings=Array.from({length:n},(_,i)=>{
        const org='g'+(i%groups),spot=['london','shenzhen','tokyo','berlin','nairobi'][i%5],start=(TODAY-i%days)*DAY+i%1000;
        return {id:'scale-'+i,title:'讨论 '+i,org:[org],start,end:start+25,pub:start-2*DAY,cities:[spot],planned:[spot],level:null};
      });
      invalidateAtlas();
      const t=performance.now();update();atlas.getBoundingClientRect();const cold=performance.now()-t;
      const counts=dayCounts();if([...counts.counts.values()].reduce((a,b)=>a+b,0)!==n)throw Error('lost day');
      const times=[];
      for(let j=1;j<=36;j++){const at=performance.now();goDay(TODAY-j,1);atlas.getBoundingClientRect();times.push(performance.now()-at);}
      if(dayCounts()!==counts)throw Error('rebuilt counts while paging');
      times.sort((a,b)=>a-b);
      setOrganization('g0');const visible=[...dayCounts().counts.values()].reduce((a,b)=>a+b,0);
      if(visible!==Math.ceil(n/groups))throw Error('wrong scope');
      return {records:n,days,groups,visible,points:byId('day-points').children.length,coldMs:+cold.toFixed(1),pageP95Ms:+times[Math.floor(times.length*.95)].toFixed(1)};
    });
    console.log(JSON.stringify({width,height,...result}));
  }finally{await page.close();}
}
async function calendarUi(browser){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  async function visit(hour){
    await p.clock.setFixedTime(new Date('2026-06-17T'+hour+':00:00+08:00'));
    await p.goto(workspaceUrl);
    await p.reload();
  }
  async function importFields(fields){
    await p.locator('#map-add summary').click();await p.locator('[data-add=ics]').click();
    await p.locator('#ics-form [name=ics]').fill(['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:version-browser',...fields,'END:VEVENT','END:VCALENDAR'].join('\r\n'));
    await p.locator('#ics-form button.primary').click();
    await p.waitForURL(/#(?:meeting|calendar-import)\//);
  }
  async function find(query,title){
    await p.locator('#map-query').fill(query);
    const result=p.locator('#found-items [data-item]').filter({hasText:title});
    try{await result.first().waitFor({timeout:8000});}
    catch(err){throw Error(JSON.stringify(await p.evaluate(q=>({query:q,announcement:byId('found-count').textContent,focused:document.activeElement?.id,
      menuHidden:byId('discovery').hidden,day:dayInput(state.t),clock:clock(state.t),returned:discoveryResults(q).hits.map(m=>m.title)}),query)),{cause:err});}
    return result.first();
  }
  try{
    await visit('09');await importFields(['SUMMARY:隔离旧日程','DTSTART:20260617T040000Z','LOCATION:Berlin','DESCRIPTION:甲批次说明','SEQUENCE:1']);
    await visit('10');await importFields(['SUMMARY:隔离改期日程','DTSTART:20260618T040000Z','LOCATION:深圳','DESCRIPTION:乙批次说明','SEQUENCE:2']);
    await visit('10');
    await (await find('乙批次说明','隔离改期日程')).click();await p.locator('#panel [data-act=meeting]').click();
    const ledger=p.locator('details').filter({has:p.getByText('日历版本记录 · 2',{exact:true})});
    await ledger.locator('summary').click();assert.match(await ledger.innerText(),/隔离旧日程/);
    await visit('11');await importFields(['STATUS:CANCELLED','SEQUENCE:3']);await visit('11');
    await p.locator('#map-query').fill('隔离改期日程');
    await p.getByText('当前组织范围没有匹配内容',{exact:true}).waitFor();
    await p.locator('#map-query').press('Escape');await p.locator('#now').click();await p.locator('#time-views [data-view=replay]').click();
    await p.locator('#track').press('Home');
    for(let i=0;i<9;i++)await p.locator('#track').press('Shift+ArrowRight');
    const playback=await p.evaluate(()=>({day:dayInput(state.t),clock:clock(state.t),view:state.timeView,
      versions:local.calendarHistory.filter(m=>m.id.includes('version-browser')).map(m=>[m.title,dayInput(m.pub),clock(m.pub),clock(m.until)])}));
    assert.deepEqual(playback,{day:'2026-06-17',clock:'09:00',view:'replay',versions:[['隔离旧日程','2026-06-17','09:00','10:00'],['隔离改期日程','2026-06-17','10:00','11:00']]});
    await (await find('柏林 甲批次说明','隔离旧日程')).click();await p.locator('#panel [data-act=meeting]').click();
    assert.ok(await p.locator('#panel').getByRole('heading',{name:'隔离旧日程'}).isVisible());
    assert.equal(await p.getByText(/日历版本记录/).count(),0);
    assert.deepEqual(errors,[]);
    console.log('ICS UI: import, reschedule, reload, source-version history, cancellation, time-rail replay, bilingual/source text search and opening the historical detail passed.');
  }finally{await ctx.close();}
}
(async()=>{
  if(output)fs.mkdirSync(output,{recursive:true});
  const b=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    if(process.argv.includes('--calendar'))await calendarUi(b);
    else if(process.argv.includes('--scale')){
      for(const [w,h] of [[1440,900],[390,844]])await scale(b,w,h);
    }else{
      for(const [w,h] of [[1440,900],[390,844],[320,720],[812,375]])await device(b,w,h);
    }
  }
  finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
