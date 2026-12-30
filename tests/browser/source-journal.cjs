// A provider fixture runs through the normal service, owner login and mobile workspace.
const assert = require('node:assert/strict');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright-core');

async function run() {
  const root = path.resolve(__dirname, '../..');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wave-source-journal-'));
  const env = {...process.env, PYTHONUTF8:'1', OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(temp,'room.db'), OM_ORG_ID:'journal-qa',
    QA_ARCHIVE_AT:String(Math.floor(Date.now()/1000)-3*86400),
    OM_FEISHU_APP_ID:'fixture', OM_FEISHU_APP_SECRET:'fixture', OM_FEISHU_CHAT_ID:'allowed'};
  for (const key of Object.keys(env)) if (key.startsWith('OM_TENCENT_')) delete env[key];
  Object.assign(env,{OM_TENCENT_OPEN_ID:'fixture-owner',OM_TENCENT_ACCESS_TOKEN:'fixture',OM_TENCENT_DISCOVERY:'user-recordings'});
  const common = `import os,sys,time
sys.path.insert(0,'apps/workbench')
import server
from shared import source_readers
from collections import Counter
from source_journal import SourceJournal
from room import Room
def sample(key, now):
    return dict(provider='feishu',origin='live',id=key,version='v1',at=source_readers.iso(now-12),
                body='isolated receipt body',name='isolated message',locator=key)
def archived():
    return {'message_id':'archived-qa','chat_id':'allowed','create_time':str(int(os.environ['QA_ARCHIVE_AT'])*1000),
            'msg_type':'text','body':{'content':'{"text":"三家里两家只接受免费试用。"}'}}
`;
  const seed = `from unittest.mock import patch
feed=server.Feed(os.environ,journal=SourceJournal(Room(os.environ['OM_ROOM_DB'],'journal-qa'),os.environ))
earlier=int(os.environ['QA_ARCHIVE_AT'])
row=source_readers.feishu_event(archived(),Counter(),Counter(),{})
with patch('waveacross_runtime.source_readers.time.time',return_value=earlier),patch('waveacross_runtime.source_readers.feishu',return_value=([row],'ok')):
    feed.refresh('feishu')`;
  let browser, service, closed;
  try {
    execFileSync('python',['-B','-c',common+seed],{cwd:root,env});
    const start = `def provider(conf, token, *, now, unavailable):
    token['token']='fixture'
    return [sample('live-'+str(i),now) for i in range(42)],'fixture'
source_readers.feishu=provider
def tencent_api(host,path,*,params=None,headers):
    if host=='open.feishu.cn' and path=='/open-apis/im/v1/messages/archived-qa':
        return {'data':{'items':[archived()]}}
    assert host=='api.meeting.qq.com' and 'meeting_id' not in params
    if path=='/v1/records':
        return {'current_page':1,'total_page':1,'record_meetings':[{'meeting_id':'fixture-meeting',
            'meeting_record_id':'first','subject':'无纪要隔离云录制','media_start_time':(int(time.time())-1800)*1000,
            'record_files':[]}]}
    raise AssertionError('unexpected upstream request')
source_readers.api=tencent_api
`;
    const html = process.env.WAVEACROSS_QA_HTML;
    let override = '';
    if (html) {
      const live = path.join(temp,'live');
      fs.mkdirSync(live);
      fs.mkdirSync(path.join(temp,'web'),{recursive:true});
      fs.copyFileSync(html,path.join(temp,'web','index.html'));
      fs.copyFileSync(path.join(root,'apps/workbench/unlock.html'),path.join(live,'unlock.html'));
      env.QA_SERVER_PATH=path.join(live,'server.py');
      override="server.__file__=os.environ['QA_SERVER_PATH']\n";
    }
    service=spawn('python',['-B','-u','-c',common+start+override+'from tests.browser.legacy.fixture import main;main()','--port','0'],{
      cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    closed=once(service,'close');
    const unlock=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('service did not start')),15000);
      let output='';
      service.stdout.on('data',chunk=>{
        output+=chunk;
        const match=output.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);
        if(match){clearTimeout(timer);resolve(match[0]);}
      });
      service.once('exit',()=>{clearTimeout(timer);reject(Error('service exited'));});
    });
    const base=new URL(unlock).origin;
    browser=await chromium.launch(require('./chrome-options.cjs'));
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN'});
    const faults=[];page.on('pageerror',err=>faults.push(err.message));
    await page.goto(unlock);
    await page.waitForURL('**/#map');
    const recordingId='tx-fixture-meeting-record-first';
    await page.waitForFunction(id=>getMeeting(id)?.recordingOnly===true,recordingId);
    await page.goto(base+'/#meeting/'+recordingId);
    await page.getByText('无纪要隔离云录制',{exact:true}).first().waitFor();
    const detail=await page.locator('#panel').innerText();
    assert.match(detail,/已发现云录制/);
    assert.match(detail,/云录制开始时间/);
    assert.doesNotMatch(detail,/会后材料已到/);
    assert.equal(await page.evaluate(id=>readableReceipts().filter(e=>e.meetingId===id).length,recordingId),0);
    await page.goto(base+'/#connectors');
    await page.locator('[data-source-service="feishu"] > details > summary').click();
    await page.getByRole('link',{name:'收件记录 · 43 个版本'}).click();
    await page.locator('#source-journal-rows').getByText('live-41',{exact:true}).waitFor();
    assert.equal(await page.locator('#source-journal-rows section').count(),40);
    await page.getByRole('link',{name:'更早记录'}).click();
    await page.locator('#source-journal-rows').getByText('archived-qa',{exact:true}).waitFor();
    assert.ok(!(await page.locator('#source-journal-rows').innerText()).includes('isolated receipt body'));
    await page.getByRole('link',{name:'返回来源连接'}).click();
    assert.equal(new URL(page.url()).hash,'#connectors/feishu');
    await page.getByRole('link',{name:'查看 1 段缺口'}).click();
    await page.locator('#source-journal-rows').getByText(/—/).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const url=base+'/api/intake-history?source=feishu';
    assert.equal((await fetch(url)).status,403);
    const grant=JSON.parse(execFileSync('python',['-B','tests/browser/legacy/grants.py','issue','--kind','person','--name','隔离成员'],{cwd:root,env,encoding:'utf8'}));
    assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+grant.token}})).status,403);
    assert.equal((await fetch(base+'/api/intake-candidates',{headers:{Authorization:'Bearer '+grant.token}})).status,403);
    await page.goto(base+'/#inbox/review');
    await page.getByText('后台发现的待核线索',{exact:true}).waitFor();
    assert.ok(!(await page.locator('#library-results').innerText()).includes('免费试用'));
    await page.getByRole('button',{name:'重新核对原消息'}).click();
    await page.locator('#publish-form').waitFor();
    assert.match(await page.locator('#panel').innerText(),/三家里两家只接受免费试用/);
    await page.locator('.management-fold summary').click();
    const ack=page.waitForResponse(r=>r.url().endsWith('/api/intake-candidates')&&r.request().postData()?.includes('dismiss'));
    await page.locator('[data-act="reject"]').click();
    assert.equal((await ack).status(),200);
    await page.reload();
    await page.waitForFunction(()=>providerReady('feishu'));
    assert.equal(await page.locator('[data-source-check]').count(),0);
    assert.deepEqual(faults,[]);
    console.log('PASS: offline collection, restarted owner history, mobile paging, gap dates and member isolation');
  } finally {
    if(browser)await browser.close();
    if(service&&service.exitCode===null&&service.signalCode===null){service.kill();await closed;}
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
