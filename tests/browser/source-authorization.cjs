// Real owner UI and HTTP callback. Only provider endpoints are replaced in the isolated service.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require('playwright-core');

async function run(){
  const cwd=path.resolve(__dirname,'../..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-source-auth-'));
  const env={...process.env,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1',OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(tmp,'room.db'),OM_ORG_ID:'auth-qa'};
  for(const key of Object.keys(env))if(/^OM_(SOURCE|FEISHU|TENCENT)_/.test(key))delete env[key];
  Object.assign(env,{OM_SOURCE_VAULT_KEY:require('node:crypto').randomBytes(32).toString('base64url')+'='});
  const live=path.join(tmp,'live');fs.mkdirSync(live);
  fs.mkdirSync(path.join(tmp,'web'),{recursive:true});
  fs.copyFileSync(process.env.WAVEACROSS_QA_HTML||path.join(cwd,'apps/web/index.html'),path.join(tmp,'web','index.html'));
  fs.copyFileSync(path.join(cwd,'apps/workbench/unlock.html'),path.join(live,'unlock.html'));
  env.TEST_SERVER_FILE=path.join(live,'server.py');
  env.TEST_GROUP_DIRECTORY=path.join(tmp,'enabled');
  const fixture=`import sys,time,os,json
sys.path.insert(0,'apps/workbench')
import server
from shared import source_readers
server.__file__=os.environ['TEST_SERVER_FILE']
def provider(host,path,*,body=None,params=None,headers=None):
    if host=='meeting.tencent.com' and path.endswith('/access_token'):
        assert body=={'sdk_id':'sdk','secret':'private-test-secret','auth_code':'fixture-code'}
        return {'data':{'open_id':'fixture-person','access_token':'private-ACCESS','refresh_token':'private-REFRESH','expires':int(time.time())+21600,'scopes':['VIEW_VIDEO']}}
    if host=='api.meeting.qq.com' and path=='/v1/records':
        assert headers['OpenId']=='fixture-person'
        return {'total_page':0,'record_meetings':[]}
    if host=='open.feishu.cn' and path.endswith('/internal'):
        return {'tenant_access_token':'private-feishu','expire':3600}
    if host=='open.feishu.cn' and path.endswith('/chats'):
        if not os.path.exists(os.environ['TEST_GROUP_DIRECTORY']):
            raise ValueError('Group directory unavailable')
        if params.get('page_token')=='page+2':
            return {'data':{'has_more':False,'items':[{'chat_id':'oc_research','name':'材料研究群','owner_id':'private-owner'}]}}
        return {'data':{'has_more':True,'page_token':'page+2','items':[{'chat_id':'oc_first','name':'第一组'}]}}
    if host=='open.feishu.cn' and '/chats/' in path:
        return {'data':{'chat_mode':'p2p' if path.endswith('oc_dm') else 'group'}}
    if host=='open.feishu.cn' and path.endswith('/messages'):
        assert params['container_id']=='oc_research'
        return {'data':{'has_more':False,'items':[{'chat_id':'oc_research','message_id':'om-compare','msg_type':'text','create_time':str(int(time.time())*1000),'body':{'content':json.dumps({'text':'获准研究群到件'})}}]}}
    raise AssertionError('unexpected provider path')
source_readers.api=provider
from tests.browser.legacy.fixture import main;main()`;
  let service,browser,closed;
  try{
    const member=JSON.parse(execFileSync('python',['-B','tests/browser/legacy/grants.py','issue','--kind','person','--name','成员'],{cwd,env,encoding:'utf8'}));
    service=spawn('python',['-B','-u','-c',fixture,'--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    closed=once(service,'close');
    const unlock=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('service startup timed out')),12000);
      let log='';service.stdout.on('data',buf=>{log+=buf;const m=log.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(m){clearTimeout(timer);resolve(m[0]);}});
      service.once('exit',()=>{clearTimeout(timer);reject(Error('service exited'));});
    });
    const origin=new URL(unlock).origin,endpoint=origin+'/api/source-connections';
    assert.equal((await fetch(endpoint)).status,403);
    assert.equal((await fetch(endpoint,{headers:{Authorization:'Bearer '+member.token}})).status,403);
    browser=await chromium.launch(require('./chrome-options.cjs'));
    const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN'}),errors=[];
    page.setDefaultTimeout(10000);page.on('pageerror',err=>errors.push(err.message));
    await page.goto(unlock);await page.waitForURL('**/#map');
    await page.locator('#org-tools summary').click();await page.locator('[data-org-tool=sources]').click();
    const area=key=>page.locator('[data-source-service="'+key+'"]'),t=area('tencent'),f=area('feishu');
    // Exercise a real cross-site browser return. Only the external hosts and provider data are fixtures.
    await page.context().route('https://meeting.tencent.com/marketplace/authorize.html?**',route=>route.fulfill({contentType:'text/html',body:'<h1>Fixture consent</h1>'}));
    await page.context().route('https://authorized.example/oauth/tencent/callback?**',async route=>{
      const u=new URL(route.request().url()),res=await fetch(origin+u.pathname+u.search);
      await route.fulfill({status:res.status,contentType:'text/html;charset=utf-8',body:await res.text()});
    });
    await t.locator('summary').first().click();
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:844});
      for(const allow of [false,true]){
        const blocked=width===1280&&!allow;
        if(blocked)await page.evaluate(()=>{window.originalOpen=window.open;window.open=()=>null;});
        const popup=page.context().waitForEvent('page');
        if(width===390&&!allow){
          const form=t.locator('[data-register-application]');
          for(const [k,v] of Object.entries({id:'sdk',secret:'private-test-secret',corp:'corp',redirect:'https://authorized.example/oauth/tencent/callback'}))await form.locator('[name='+k+']').fill(v);
          await form.locator('[type=submit]').click();
        }else await t.getByRole('button',{name:'连接腾讯会议',exact:true}).click();
        if(blocked){
          await t.getByRole('link',{name:'打开腾讯授权'}).click();
          await page.evaluate(()=>{window.open=window.originalOpen;delete window.originalOpen;});
          assert.equal(new URL(page.url()).hash,'#map');
        }
        const consent=await popup;await consent.waitForURL('https://meeting.tencent.com/**');
        const auth=new URL(consent.url()),params=new URLSearchParams({state:auth.searchParams.get('state')});
        if(allow)params.set('auth_code','fixture-code');
        await consent.goto(auth.searchParams.get('redirect_uri')+'?'+params,{waitUntil:'commit'});
        assert.equal(new URL(page.url()).hash,'#map');
        assert.equal((await fetch(origin+'/oauth/tencent/callback?'+params)).status,400);
        if(!allow)await t.getByText('授权未完成，可重新连接。').waitFor();
        else await t.getByRole('button',{name:/确认绑定腾讯账号/}).click();
      }
      await t.getByRole('button',{name:'断开本组织接入'}).waitFor();
      if(width===390){page.once('dialog',d=>d.accept());await t.getByRole('button',{name:'断开本组织接入'}).click();}
    }
    const wrong=await page.evaluate(()=>fetch('/api/feed',{headers:{'X-WaveAcross-Source-Scope':'another'}}).then(r=>r.status));assert.equal(wrong,409);
    await f.locator('summary').first().click();
    const registration=f.locator('[data-register-application]');
    await registration.getByLabel('App ID').fill('app');await registration.getByLabel('App Secret').fill('private-app');
    await registration.getByRole('button',{name:'验证应用并列出群聊'}).click();
    await f.getByText('输入群 ID',{exact:true}).click();await f.locator('[data-source-chat]').fill('oc_dm');
    let check=page.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST');
    await f.getByRole('button',{name:'核验并连接此群'}).click();assert.equal((await check).status(),400);
    fs.writeFileSync(env.TEST_GROUP_DIRECTORY,'yes');
    await f.getByRole('button',{name:'重新读取群列表'}).click();
    await f.getByRole('button',{name:'下一页群组'}).click();
    await f.locator('[data-source-group]').selectOption('oc_research');
    await f.getByRole('button',{name:'连接所选群'}).click();
    await f.locator('[data-latest-receipt] summary').click();
    await f.locator('blockquote').getByText('获准研究群到件',{exact:true}).waitFor();
    assert.equal(new URL(page.url()).hash,'#map');
    await f.getByRole('link',{name:/最新可读到件/}).click();
    await page.getByText('获准研究群到件',{exact:true}).waitFor();
    const payload=await page.evaluate(()=>fetchSource('/api/feed').then(r=>r.text()));
    for(const secret of ['private-ACCESS','private-REFRESH','private-feishu','private-app'])assert.ok(!payload.includes(secret));
    await page.goto(origin+'/#connectors');await f.locator(':scope > details > summary').click();page.once('dialog',d=>d.accept());
    await f.getByRole('button',{name:'断开本组织接入'}).click();
    await page.waitForFunction(()=>sourceAdmin.feishu?.connected===false&&!readableReceipts().some(e=>e.provider==='feishu'));
    assert.deepEqual(errors,[]);
    console.log('PASS: owner consent, single-use callback, confirmed binding, group permission, readable receipt, disconnect, member and stale-scope denial.');
  }finally{
    if(browser)await browser.close();
    if(service&&service.exitCode===null&&service.signalCode===null){service.kill();await closed;}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
