const assert=require('node:assert/strict');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright-core');

async function run(){
  const root=path.resolve(__dirname,'../..');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wave-zones-'));
  const env={...process.env,OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(temp,'room.db'),OM_ORG_ID:'zones',PYTHONUTF8:'1'};
  for(const k of Object.keys(env))if(k.startsWith('OM_TENCENT_')||k.startsWith('OM_FEISHU_'))delete env[k];
  let args=['-B','tests/browser/legacy/fixture.py','--port','0'];
  if(process.env.WAVEACROSS_QA_HTML){
    fs.mkdirSync(path.join(temp,'live'));
    for(const name of ['unlock.html'])
      fs.copyFileSync(path.join(root,'apps/workbench',name),path.join(temp,'live',name));
    fs.mkdirSync(path.join(temp,'web'),{recursive:true});
    fs.copyFileSync(process.env.WAVEACROSS_QA_HTML,path.join(temp,'web','index.html'));
    env.QA_SERVER_PATH=path.join(temp,'live/server.py');
    args=['-B','-c',"import sys,os;sys.path.insert(0,'apps/workbench');import server;server.__file__=os.environ['QA_SERVER_PATH'];from tests.browser.legacy.fixture import main;main()", '--port','0'];
  }
  const service=spawn('python',args,{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  const closed=once(service,'close');
  let browser;
  try{
    const unlock=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('service startup timed out')),20000);
      let text='';
      service.stdout.on('data',c=>{text+=c;const m=text.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(m){clearTimeout(timer);resolve(m[0]);}});
      service.once('exit',()=>{clearTimeout(timer);reject(Error('service exited'));});
    });
    browser=await chromium.launch(require('./chrome-options.cjs'));
    const base=new URL(unlock).origin;
    const owner=await browser.newPage({timezoneId:'America/New_York',viewport:{width:1440,height:900}});
    await owner.goto(unlock);await owner.waitForURL('**/#map');await owner.goto(base+'/#ics');
    const dates=[['冬季讨论','DTSTART;TZID=America/New_York:20261227T203000','DTEND;TZID=America/New_York:20261227T210000'],
      ['夏季讨论','DTSTART;TZID=America/New_York:20260613T203000','DTEND;TZID=America/New_York:20260613T210000'],
      ['整日讨论','DTSTART;VALUE=DATE:20260613','DTEND;VALUE=DATE:20260614']];
    const rows=dates.flatMap(([name,start,end],i)=>['BEGIN:VEVENT','UID:zone-'+i+'@qa.invalid','DTSTAMP:20260101T010000Z',start,end,'SUMMARY:'+name,'END:VEVENT']);
    await owner.locator('#ics-form textarea').fill(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//WaveAcross QA//EN',...rows,'END:VCALENDAR'].join('\r\n'));
    await owner.locator('#ics-form button.primary').click();
    await owner.waitForFunction(()=>location.hash!=='#ics');
    const shared=[];
    function check(text,i,viewer){
      if(i===2){
        assert.match(text,/6月13日 全天/);assert.doesNotMatch(text,/当地时间|UTC[+-]\d|20:30/);return;
      }
      assert.match(text,i===0?/12月28日 09:30/:/6月14日 08:30/);
      assert.match(text,i===0?/2026-12-27 20:30 – 21:00 America\/New_York \(UTC-5\)/:/2026-06-13 20:30 – 21:00 America\/New_York \(UTC-4\)/);
      assert.match(text,/UTC\+8/);assert.match(text,/你的当地时间/);assert.match(text,/来源时间/);
      if(viewer==='shanghai')assert.match(text,/时间线 · 你的当地时间/);
    }
    for(let i=0;i<dates.length;i++){
      await owner.goto(base+'/#map');
      await owner.locator('#map-query').fill(dates[i][0]);await owner.locator('#found-items [data-item]').filter({hasText:dates[i][0]}).click();
      check(await owner.locator('.preview-when').innerText(),i,'new-york');
      await owner.locator('[data-act=meeting]').first().click();
      check(await owner.locator('.meeting-facts').innerText(),i,'new-york');
      await owner.locator('.catalog-share summary').click();await owner.locator('[data-act=catalog-publish]').click();
      const link=owner.locator('.catalog-share a[href^="/map?meeting="]');await link.waitFor();shared.push(await link.getAttribute('href'));
    }
    const token=JSON.parse(execFileSync('python',['-B','tests/browser/legacy/grants.py','issue','--kind','person','--name','时区验收'],{cwd:root,env,encoding:'utf8'})).token;
    const member=await browser.newPage({timezoneId:'Asia/Shanghai',viewport:{width:390,height:844}});
    for(let i=0;i<shared.length;i++){
      const entry=new URL(shared[i],base);entry.searchParams.set('access','credential');await member.goto(entry.href);
      await member.locator('#old-login summary').click();await member.locator('#ticket').fill(token);await member.locator('#login button').click();
      const frame=member.frameLocator('#member-map-viewport iframe');
      await frame.getByRole('heading',{name:dates[i][0],exact:true}).waitFor();
      check(await frame.locator('.preview-when').innerText(),i,'shanghai');
      assert.ok(await frame.locator('html').evaluate(el=>el.scrollWidth<=el.clientWidth));
    }
    console.log('PASS: imported winter, summer and all-day calendars; New York preview/details and Shanghai member cards');
  }finally{
    if(browser)await browser.close();
    if(service.exitCode===null&&service.signalCode===null){service.kill();await closed;}
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
