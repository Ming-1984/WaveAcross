// Browser acceptance on an isolated service. The provider and model transport return explicit fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright-core');

async function run() {
  const cwd=path.resolve(__dirname,'../..');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-private-draft-'));
  const live=path.join(tmp,'live');
  fs.mkdirSync(live);
  fs.mkdirSync(path.join(tmp,'web'),{recursive:true});
  fs.copyFileSync(process.env.WAVEACROSS_QA_HTML||path.join(cwd,'apps/web/index.html'),path.join(tmp,'web','index.html'));
  fs.copyFileSync(path.join(cwd,'apps/workbench/unlock.html'),path.join(live,'unlock.html'));
  const env={...process.env};
  for(const key of Object.keys(env))if(/^(OM_|WA_)/.test(key))delete env[key];
  const trigger=path.join(tmp,'message.json');
  Object.assign(env,{PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1',OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(tmp,'room.db'),
    OM_ORG_ID:'research-check',OM_ORG_NAME:'复现研究组（隔离验收）',OM_OPERATOR:'研究协调人',
    OM_TOPIC:'低温条件下能否稳定启动',OM_FEISHU_APP_ID:'fixture-app',OM_FEISHU_APP_SECRET:'fixture',
    OM_FEISHU_CHAT_ID:'oc_fixture',TEST_MESSAGE:trigger,TEST_SERVER_FILE:path.join(live,'server.py')});
  const fixture=`import json,os,sys,time
from pathlib import Path
sys.path.insert(0,'apps/workbench')
import server
from shared import source_readers
server.__file__=os.environ['TEST_SERVER_FILE']
class FixtureBridge(server.PiProfileBridge):
    def open_login(self,*,launch=False):
        return {'state':'ready'}
    def _run(self,mode,payload=None):
        if mode=='probe':
            return {'model':'fixture/receipt-review'}
        if mode=='test-key':
            assert set(payload)=={'inline'} and payload['inline']=={'id':'gpt-4.1-mini','key':'qa-inline-openai-key'}
            return {'ok':True}
        assert (payload['expected']=='fixture/receipt-review' or payload.get('inline',{}).get('key')=='qa-inline-openai-key') and '冷启动' in payload['source']['body']
        return {'draft':{'summary':'低温复测出现一次启动失败，目前的样本不足以确认能稳定启动。',
                         'quote':'5°C 下三次冷启动，第二次未进入系统。','next':'在相同温度下重复五次，记录每次的启动耗时与系统日志。'}}
server.PiProfileBridge=FixtureBridge
def provider(*args,**kwargs):
    marker=Path(os.environ['TEST_MESSAGE'])
    if not marker.exists():
        return [],'已同步'
    data=json.loads(marker.read_text(encoding='utf8'))
    return [source_readers.receipt('feishu',data['id'],data['stamp'],'5°C 下三次冷启动，第二次未进入系统。室温下的三次对照均成功。',
             name='低温启动复测记录',locator='飞书研究群 · '+data['id'])],'已同步'
source_readers.feishu=provider
def loop(self,name):
    while True:
        self.refresh(name)
        time.sleep(.4)
server.Feed.loop=loop
from tests.browser.legacy.fixture import main;main()`;
  let service,browser,closed;
  try {
    service=spawn('python',['-B','-u','-c',fixture,'--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    closed=once(service,'close');
    const unlock=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Service start timed out')),12000);
      let output='';service.stdout.on('data',buf=>{output+=buf;const m=output.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(m){clearTimeout(timer);resolve(m[0]);}});
      service.once('exit',()=>{clearTimeout(timer);reject(Error('Service exited'));});
    });
    const origin=new URL(unlock).origin;
    browser=await chromium.launch(require('./chrome-options.cjs'));
    const page=await browser.newPage({locale:'zh-CN'}),errors=[];
    page.setDefaultTimeout(35000);
    page.on('pageerror',err=>errors.push(err.message));
    // Exercise first-install recovery without reinstalling dependencies on the developer's computer.
    let installation='missing',attempts=0;
    await page.route('**/api/pi-runtime',async route=>{
      if(installation==='ready')return route.continue();
      const action=route.request().postDataJSON().action;
      if(action==='install')installation=++attempts===1?'failed':'installing';
      else if(installation==='installing'){installation='ready';return route.continue();}
      await route.fulfill({json:{state:installation,message:installation==='failed'?'测试网络暂不可用':'测试组件尚未就绪'}});
    });
    await page.goto(unlock);
    await page.waitForURL('**/#map');
    for(const [width,height,label] of [[1440,1000,'桌面'],[390,844,'手机']]){
      await page.setViewportSize({width,height});
      await page.goto(origin+'/#connectors');
      await page.locator('[data-source-service="feishu"] > details > summary').click();
      await page.getByText('自动整理新到资料',{exact:true}).click();
      assert.equal(new URL(page.url()).hash,'#connectors');
      const url=origin+'/#receipt-agent/feishu';
      if(width===1440){
        const install=page.getByRole('button',{name:'下载并安装锁定组件'});
        await install.waitFor();
        assert.equal(await page.getByLabel('OpenAI API 密钥').count(),0);
        await install.click();
        await page.getByText('测试网络暂不可用').waitFor();
        await install.click();
      }
      if(width===390){
        await page.getByRole('button',{name:'连接其他模型'}).click();
        assert.equal(await page.locator('a[href*="30141"]:visible').count(),0);
        await page.getByLabel('OpenAI API 密钥').fill('qa-inline-openai-key');
        await page.getByRole('button',{name:'测试并连接'}).click();
        await page.getByRole('button',{name:'断开模型'}).waitFor();
      }
      await page.getByRole('button',{name:'允许自动整理'}).click();
      await page.getByRole('button',{name:'关闭整理'}).waitFor();
      fs.writeFileSync(trigger,JSON.stringify({stamp:Date.now(),id:'复测-'+width}),'utf8');
      await page.getByRole('button',{name:'带入议题复核'}).waitFor();
      assert.equal(await page.getByRole('heading',{name:'低温启动复测记录'}).count(),1);
      await page.getByRole('button',{name:'带入议题复核'}).scrollIntoViewIfNeeded();
      if(process.env.WAVEACROSS_QA_RECEIPT_SCREENSHOTS){
        const directory=path.resolve(process.env.WAVEACROSS_QA_RECEIPT_SCREENSHOTS);
        fs.mkdirSync(directory,{recursive:true});
        await page.screenshot({path:path.join(directory,'自动整理-'+label+'.png')});
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.getByRole('link',{name:'查看原文'}).click();
      await page.locator('blockquote').filter({hasText:'室温下的三次对照均成功。'}).waitFor();
      await page.goto(url);
      await page.getByRole('button',{name:'带入议题复核'}).click();
      await page.getByRole('button',{name:'填写复核意见'}).waitFor();
      await page.getByText('Pi 建议核对',{exact:true}).waitFor();
      await page.goto(url);
      await page.getByRole('button',{name:'关闭整理'}).click();
      if(width===1440){
        const isSourceRead=res=>res.request().method()==='GET'&&new URL(res.url()).pathname==='/api/receipt-agent';
        await page.waitForResponse(isSourceRead);
        await page.getByRole('button',{name:'确认关闭'}).waitFor();
        let started,release;
        const reading=new Promise(resolve=>{started=resolve;});
        const hold=new Promise(resolve=>{release=resolve;});
        await page.route('**/api/receipt-agent?provider=feishu',async route=>{
          started();await hold;await route.abort().catch(()=>{});
        },{times:1});
        try{
          await Promise.race([reading,page.waitForTimeout(15000).then(()=>{throw Error('等待后台刷新超时');})]);
          await Promise.all([page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/receipt-agent')&&r.postDataJSON().action==='disable',{timeout:4000}),
            page.getByRole('button',{name:'确认关闭'}).click()]);
        }finally{release();}
      }else{
        // A write returns a snapshot for all sources. Only the scoped read may render here.
        await page.route('**/api/receipt-agent',async route=>{
          const response=await route.fetch(),data=await response.json();
          data.items=[{provider:'tencent',title:'其他来源的独有标题',state:'queued'}];
          await page.route('**/api/receipt-agent?provider=feishu',r=>r.fulfill({status:503,body:'Unavailable'}),{times:1});
          await route.fulfill({response,json:data});
        },{times:1});
        await page.getByRole('button',{name:'确认关闭'}).click();
        await page.getByText(/更改已保存，暂时无法读取/).waitFor();
        assert.equal(await page.getByText('其他来源的独有标题').count(),0);
        await page.getByRole('button',{name:'允许自动整理'}).waitFor();
      }
      if(width===1440)await page.locator('[data-r-status]').filter({hasText:'已关闭'}).waitFor();
      assert.equal(await page.getByRole('button',{name:'带入议题复核'}).count(),0);
      if(width===390){
        await page.getByRole('button',{name:'断开模型'}).click();
        await page.getByRole('button',{name:'确认断开'}).click();
        await page.locator('[data-r-status]').filter({hasText:'模型已断开'}).waitFor();
        await page.getByText('fixture/receipt-review · 本机 Pi',{exact:true}).waitFor();
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS desktop 1440 and mobile 390: model check, opt in, background draft, source, topic review, opt out.');
  } finally {
    if(browser)await browser.close();
    if(service&&service.exitCode===null&&service.signalCode===null){service.kill();await closed;}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
