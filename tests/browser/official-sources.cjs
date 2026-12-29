// Uses the real app, HTTP sessions and SQLite. Vendor CLI and model transports return isolated fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {spawn,execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright-core');
async function run(){
  const cwd=path.resolve(__dirname,'../..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-official-'));
  const env={...process.env,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'};
  for(const name of Object.keys(env))if(name.startsWith('OM_'))delete env[name];
  Object.assign(env,{OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(temp,'qa.db'),OM_ORG_ID:'alpha',OM_ORG_NAME:'研究社区'});
  const token=JSON.parse(execFileSync('python',['-B','tests/browser/legacy/grants.py','issue','--kind','person','--name','成员'],{cwd,env,encoding:'utf8'})).token;
  const fixture=[
    'import sys, os','sys.path.insert(0,"apps/workbench")','import server','from test_official_sources import FixtureCLI',
    'from pathlib import Path','class Installed(FixtureCLI):',' def __init__(self,room):',
    '  super().__init__(room,Path(os.environ["OM_ROOM_DB"]).parent/"tools")','  for p in ("feishu","tencent"):',
    '   exe=self.executable(p);exe.parent.mkdir(parents=True,exist_ok=True);exe.touch()',
    'def pi(self,operation,payload=None):',
    ' if operation=="probe":return {"model":"qa/research"}',
    ' assert operation=="process" and payload["expected"]=="qa/research"',
    ' return {"draft":{"summary":"需要复核样本","quote":payload["source"]["body"][:4],"next":"补充独立样本"}}',
    'server.PiProfileBridge._run=pi','server.VendorCLI=Installed','from tests.browser.legacy.fixture import main;main()' ].join('\n');
  const service=spawn('python',['-B','-u','-c',fixture,'--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  const closed=once(service,'close');let browser;
  try{
    const unlock=await new Promise((resolve,reject)=>{
      let log='';const timer=setTimeout(()=>reject(Error('本机工作台启动超时')),15000);
      service.stdout.on('data',buf=>{log+=buf;const m=log.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(m){clearTimeout(timer);resolve(m[0]);}});
      service.once('exit',()=>{clearTimeout(timer);reject(Error('服务退出'));});
    });
    const base=new URL(unlock).origin;
    browser=await chromium.launch(require('./chrome-options.cjs'));
    const member=await browser.newPage({viewport:{width:390,height:844}}),owner=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
    for(const p of [member,owner]){p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));}
    await member.goto(base+'/map?access=credential');await member.locator('#old-login summary').click();
    await member.locator('#ticket').fill(token);await member.locator('#login button').click();
    const map=member.frameLocator('#member-map-viewport iframe');
    await map.locator('#expand-chat').click();await map.locator('#chat-connect-source').click();
    const modal=member.locator('dialog.wa-official'),inside=name=>modal.getByRole('button',{name,exact:true});
    await inside('飞书研究群').click();await inside('连接我的飞书').click();await inside('选择研究群').click();
    await inside('研究群').click();await inside('自动收取这个群的新消息…').click();
    await inside('开启自动收取').click();await inside('停止收取「研究群」').click();
    await inside('选择研究群').click();await inside('研究群').click();
    await modal.getByRole('button',{name:/低温复测/}).click();await modal.locator('blockquote').waitFor();
    await modal.getByRole('button',{name:/提交到.*待审核/}).click();await inside('完成').click();
    const memberInbox=await member.evaluate(async token=>(await fetch('/api/official-sources',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'inbox'})})).status,token);
    assert.equal(memberInbox,403);
    await owner.goto(base+'/unlock#open/connectors');
    await owner.getByRole('button',{name:'检查授权状态'}).waitFor();
    await owner.goto(unlock);await owner.waitForURL('**/#connectors');
    await owner.getByRole('heading',{name:'来源与接入',exact:true}).waitFor();
    const returnOrg='18040bd8-7417-4870-a640-628802a9dab0';
    await owner.goto(base+'/unlock#open/settings?org='+returnOrg);
    await owner.waitForURL(base+'/?return_org='+returnOrg+'#settings');
    const piDialog=owner.locator('dialog.wa-official');
    await owner.goto(base+'/#inbox/review');await owner.locator('[data-official-inbox]').click();
    await piDialog.getByRole('button',{name:'新收件的 Pi 整理'}).click();
    await piDialog.getByRole('button',{name:'模型连接'}).click();await piDialog.locator('[data-r-account]').waitFor();
    await piDialog.getByRole('button',{name:'返回整理设置'}).click();
    await piDialog.getByRole('button',{name:'腾讯会议',exact:true}).click();
    await piDialog.getByRole('button',{name:'选择已连接的模型'}).click();
    await piDialog.getByText(/其原文、标题和出处将发送给 qa\/research/).waitFor();
    await piDialog.getByRole('button',{name:'确认开启'}).click();
    await piDialog.getByText('已授权模型：qa/research').waitFor();
    await piDialog.getByRole('button',{name:'关闭',exact:true}).click();
    await owner.goto(base+'/#map');await owner.locator('#org-tools summary').click();
    await owner.locator('[data-org-tool=sources]').click();await owner.locator('[data-official-personal]:visible').click();
    const d=owner.locator('dialog.wa-official');
    await d.getByRole('button',{name:'腾讯会议',exact:true}).click();await d.getByRole('button',{name:'连接我的腾讯会议'}).click();
    await d.getByRole('button',{name:'选择最近的录制'}).click();await d.getByRole('button',{name:/研究例会/}).click();
    await d.locator('blockquote').waitFor();await d.getByRole('button',{name:/提交到.*待审核/}).click();await d.getByRole('button',{name:'完成'}).click();
    await owner.goto(base+'/#inbox/review');await owner.locator('[data-official-inbox]').click();
    const ready=d.getByRole('button',{name:/腾讯会议 · 研究例会 · 草稿待核/});
    if(!await ready.count()){
      const refresh=d.getByRole('button',{name:'刷新整理状态'});
      await d.getByRole('button',{name:/腾讯会议 · 研究例会/}).waitFor();
      for(let n=0;n<20&&!await ready.count();n++){
        if(await refresh.isVisible())await refresh.click();
        await owner.waitForTimeout(200);
      }
    }
    await ready.click();await d.getByText('需要复核样本').waitFor();
    await d.getByRole('button',{name:'带入议题审核'}).click();
    await d.waitFor({state:'hidden'});
    const review=owner.locator('#panel');
    await review.getByRole('heading',{name:'Pi 整理建议'}).waitFor();
    await review.getByText('需要复核样本',{exact:true}).waitFor();
    await owner.goto(base+'/#inbox/review');await owner.locator('[data-official-inbox]').click();
    await d.getByRole('button',{name:/飞书研究群 · 低温复测/}).click();
    await owner.waitForURL('**/#material/**');assert.equal(errors.length,0,errors.join('\n'));
    console.log('PASS 390px member chat, Feishu opt-in/stop/share, member inbox denied; 1440px owner Tencent preview, both receipts, material review');
  }finally{
    await browser?.close();service.kill();await closed;fs.rmSync(temp,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
