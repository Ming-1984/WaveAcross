// Exercise both authenticated UI entry points against a private, isolated loopback harness.
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright-core');

async function main(){
  const root=path.resolve(__dirname,'../..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'wave-agent-ui-'));
  const calls=[],errors=[];
  const harness=http.createServer(async(req,res)=>{
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const message=JSON.parse(Buffer.concat(chunks));
    calls.push({route:req.url,prompt:message.messages,auth:req.headers.authorization});
    const ok=req.headers.authorization==='Bearer qa-fixture-only';
    res.writeHead(ok?200:401,{'Content-Type':'application/json'});
    res.end(JSON.stringify(ok?{choices:[{message:{content:JSON.stringify({answer:'已在现场记录中核对。',citations:[1]})}}]}:{}));
  });
  harness.listen(0,'127.0.0.1');await once(harness,'listening');
  const env={...process.env,OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(temp,'room.db'),OM_ORG_ID:'connection-qa',OM_ORG_NAME:'器件研究组',
    OM_HARNESS_PORT:String(harness.address().port),PYTHONUTF8:'1'};
  for(const k of Object.keys(env))if(/^OM_(FEISHU|TENCENT)_/.test(k)||['OM_HARNESSES','OM_OLLAMA_MODEL'].includes(k))delete env[k];
  let service,browser;
  try{
    const fixture=`import sys,json
from types import SimpleNamespace
sys.path.insert(0,"apps/workbench")
import model_connection
class Provider:
    def __init__(self,host,timeout):
        assert host=="api.openai.com"
    def request(self,method,path,headers):
        assert method=="GET" and path=="/v1/models"
        assert headers=={"Accept":"application/json","Authorization":"Bearer unused-demo-value"}
    def getresponse(self):
        return SimpleNamespace(status=200,read=lambda n: json.dumps({"data":[{"id":"qa-chat-small"},{"id":"gpt-5.4-mini"}]}).encode())
    def close(self): pass
model_connection.http.client.HTTPSConnection=Provider
from tests.browser.legacy.fixture import main;main()`;
    service=spawn('python',['-B','-c',fixture,'--port','0'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    const unlock=await new Promise((resolve,reject)=>{
      let text='';const timer=setTimeout(()=>reject(Error('本机组织服务启动超时')),15000);
      service.stdout.on('data',chunk=>{text+=chunk;const m=text.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(m){clearTimeout(timer);resolve(m[0]);}});
      service.once('exit',()=>{clearTimeout(timer);reject(Error('本机组织服务已关闭'));});
    });
    const base=new URL(unlock).origin;
    browser=await chromium.launch(require('./chrome-options.cjs'));
    const owner=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});owner.setDefaultTimeout(12000);owner.on('pageerror',e=>errors.push(e.message));
    await owner.goto(unlock);await owner.waitForURL('**/#map');
    assert.equal(await owner.evaluate(async()=>{
      const res=await fetch('/api/findings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        topic:'lab-record',version:1,title:'设备测试',finding:'已经完成',conditions:'同温度',next:'跟进复测',
        evidence:[{name:'现场笔记',locator:'第 2 行',excerpt:'现场记录代号 LAMP92。'}]})});return res.status;
    }),200);
    const shot=async(p,name)=>{if(process.env.WA_DESIGN_PROOF)await p.screenshot({path:path.join(process.env.WA_DESIGN_PROOF,name+'.png')});};
    await owner.goto(base+'/#agents');
    const settings=owner.locator('#agent-connect-form');
    await owner.getByRole('button',{name:'配置回答方式'}).click();
    await settings.locator('[name=provider]').selectOption('openai');
    await settings.getByLabel('个人 API 密钥').fill('unused-demo-value');
    await settings.getByLabel('个人 API 密钥').press('Tab');
    await settings.getByText('已选 gpt-5.4-mini，可更换。').waitFor();
    await settings.locator('[name=consent]').check();
    await settings.locator('[type=submit]').click();
    assert.equal(new URL(owner.url()).hash,'#agents');
    await owner.locator('[data-personal-current]').getByText('OpenAI · gpt-5.4-mini').waitFor();
    await owner.getByRole('button',{name:'配置回答方式'}).click();
    assert.equal(await settings.getByLabel('个人 API 密钥').inputValue(),'');
    await settings.locator('#agent-load-models').click();
    await settings.getByText('已选 gpt-5.4-mini，可更换。').waitFor();
    await settings.locator('#agent-disconnect').click();
    await owner.goto(base+'/#map');
    async function openConnection(p,frame,ownerScope){
      if(await frame.locator('#conversation-panel').isHidden())await frame.locator('#expand-chat').click();
      await frame.getByRole('button',{name:'回答方式'}).click();
      await frame.locator('#agent-connection[open]').waitFor();
    }
    async function connect(p,frame,fromWorkspace){
      await openConnection(p,frame,fromWorkspace);
      const form=frame.locator('#agent-connect-form');
      const field=form.locator('vaadin-password-field'),key=field.locator('input[slot=input]');
      const reveal=field.getByRole('button',{name:'显示密钥或令牌'});
      assert.equal(await form.getByRole('link').count(),0);
      await form.locator('[name=provider]').selectOption('openai');
      assert.ok(await field.evaluate(el=>el instanceof customElements.get('vaadin-password-field')&&el.inputElement===el.querySelector('[slot=input]')));
      await key.fill('discarded-draft');await key.press('Tab');
      assert.ok(await reveal.evaluate(el=>el===el.ownerDocument.activeElement));
      await reveal.press('Space');await field.locator('input[slot=input][type=text]').waitFor();assert.equal(await reveal.getAttribute('aria-pressed'),'true');
      await reveal.press('Tab');await field.locator('input[slot=input][type=password]').waitFor();
      await key.press('Escape');await form.waitFor({state:'hidden'});
      await frame.locator('#chat-answer-method:focus').waitFor();
      await openConnection(p,frame,fromWorkspace);
      await form.locator('[name=provider]').selectOption('openai');
      assert.equal(await key.inputValue(),'');await key.fill('unused-demo-value');
      await form.locator('#agent-load-models').click();
      await form.locator('[name=catalog]').selectOption('qa-chat-small');
      await form.locator('[name=provider]').selectOption('anthropic');assert.equal(await key.inputValue(),'');
      await form.locator('[name=provider]').selectOption('harness');
      assert.ok(!await form.locator('[name=model]').isVisible());
      await form.locator('.agent-help summary').click();
      assert.ok(await form.locator('[name=model]').inputValue());
      assert.equal(await key.getAttribute('type'),'password');await shot(p,fromWorkspace?'桌面-个人连接':'手机-个人连接');
      await form.locator('#agent-test').click();assert.ok(await field.evaluate(el=>el.invalid));
      await key.fill('invalid-fixture-only');
      await form.locator('#agent-test').click();await form.locator('[role=status]').getByText('凭据未通过验证。').waitFor();
      await key.fill('qa-fixture-only');
      await form.locator('#agent-test').click();await form.locator('[role=status]').getByText('测试通过，可以使用此连接。').waitFor();
      assert.ok(!JSON.stringify(calls.at(-1).prompt).includes('LAMP92'));
      await form.locator('[type=submit]').click();assert.ok(await form.isVisible());
      await form.locator('[name=consent]').check();await key.fill('draft-change');assert.ok(!await form.locator('[name=consent]').isChecked());
      await key.fill('qa-fixture-only');await form.locator('[name=consent]').check();
      await key.evaluate(input=>{
        window.addEventListener('wave-agent-change',()=>{
          input.dataset.emptyOnChange=String(input.value==='');
        },{once:true});
      });
      await form.locator('[type=submit]').click();await form.waitFor({state:'hidden'});
      assert.equal(await key.getAttribute('data-empty-on-change'),'true');
      assert.equal(await key.inputValue(),'');
      assert.equal(await frame.locator('#recipient').inputValue(),'shelf');
    }
    await connect(owner,owner,true);
    assert.equal(calls.length,2);
    const ask=async frame=>{await frame.locator('#utterance').fill('LAMP92');await frame.locator('#send-chat').click();
      await frame.locator('#messages').getByText('已在现场记录中核对。',{exact:true}).last().waitFor();};
    await ask(owner);assert.equal(calls.at(-1).route,'/v1/chat/completions');
    assert.ok(JSON.stringify(calls.at(-1).prompt).includes('现场记录代号 LAMP92'));
    assert.equal(await owner.evaluate(()=>[JSON.stringify(sessionStorage),JSON.stringify(localStorage),document.body.innerHTML].some(s=>s.includes('qa-fixture-only'))),false);
    await openConnection(owner,owner,true);await owner.locator('#agent-disconnect').click();
    assert.equal(await owner.evaluate(()=>WaveAgentConnection.label(deliveryScope())), '');
    assert.ok(await owner.evaluate(async()=> (await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({nonce:'review-qx47-room',body:'现场群消息 QX47 尚待复核'})})).ok));
    const grant=JSON.parse(execFileSync('python',['-B','tests/browser/legacy/grants.py','issue','--kind','person','--name','手机成员'],{cwd:root,env,encoding:'utf8'}));
    const phone=await browser.newPage({viewport:{width:390,height:844},locale:'zh-CN',isMobile:true,hasTouch:true});phone.setDefaultTimeout(12000);phone.on('pageerror',e=>errors.push(e.message));
    await phone.goto(base+'/map?access=credential');await phone.locator('#old-login summary').click();await phone.locator('#ticket').fill(grant.token);await phone.locator('#login button').click();
    const frame=phone.frameLocator('#member-map-viewport iframe');await connect(phone,frame,false);await ask(frame);
    await shot(phone,'手机-个人Agent回答');assert.equal(calls.length,6);
    const question='QX47 这张工单在低温条件下实际复现了几次？';
    await frame.locator('#utterance').fill(question);await frame.locator('#send-chat').click();
    const fallback=frame.locator('#messages [data-search-map]');
    await fallback.click();
    assert.equal((await frame.locator('#map-query').inputValue()).toUpperCase(),'QX47');
    await frame.locator('#found-items').getByText('现场群消息 QX47 尚待复核',{exact:true}).waitFor();
    assert.equal(calls.length,6,'unpublished chat must not be sent to the connected harness');
    await frame.locator('#map-query').press('Escape');
    await frame.locator('#expand-chat').click();
    await openConnection(phone,frame,false);await frame.locator('#agent-disconnect').click();
    assert.ok(await owner.evaluate(async()=> (await fetch('/api/findings',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({topic:'qx47',version:1,title:'白屏复查',finding:'低温条件复现两次',conditions:'低于八度',next:'复核供电',
        evidence:[{name:'获准选摘',locator:'第 8 行',excerpt:'跟进工单 QX47。'}]})})).ok));
    await frame.locator('#utterance').fill(question);await frame.locator('#send-chat').click();
    const reply=frame.locator('#messages [data-chat-role=assistant]').last();
    await reply.getByText(/低温条件复现两次/).first().waitFor();
    for(const text of ['低于八度','复核供电','跟进工单 QX47。','第 8 行'])assert.ok((await reply.innerText()).includes(text));
    assert.equal(calls.length,6);
    const second=http.createServer(harness.listeners('request')[0]);
    second.listen(0,'127.0.0.1');await once(second,'listening');
    try{
      await owner.goto(base+'/#agents');
      await owner.getByRole('button',{name:'配置回答方式'}).click();
      await settings.locator('[name=provider]').selectOption('harness-new');
      await settings.locator('[name=port]').fill(String(second.address().port));
      await settings.getByLabel('Harness 访问令牌').fill('qa-fixture-only');
      await settings.locator('[name=consent]').check();
      await settings.locator('[type=submit]').click();
      await owner.locator('[data-personal-current]').getByText('我的本机 Harness · pi').waitFor();
      assert.equal(calls.length,7);
      const probe=JSON.stringify(calls.at(-1).prompt);
      assert.match(probe,/测试颜色为蓝色/);assert.doesNotMatch(probe,/LAMP92|QX47/);
      const options=await owner.evaluate(async()=> (await fetch('/api/agent-options')).json());
      assert.ok(options.harnesses.some(r=>r.label==='我的本机 Harness'));
      await frame.getByRole('button',{name:'回答方式'}).click();
      assert.equal(await frame.locator('option[value=harness-new]').count(),0);
      assert.equal(await frame.locator('[name=harness]').getByText('我的本机 Harness',{exact:true}).count(),0);
    }finally{await new Promise(resolve=>second.close(resolve));}
    await phone.reload();assert.equal(await phone.locator('iframe').count(),0);
    assert.deepEqual(errors,[]);console.log('Owner/member connection and credential isolation passed. Unpublished QX47 stayed in scoped map search with zero harness calls; the natural question returned the shared finding, conditions, next step and cited excerpt.');
  }finally{
    if(browser)await browser.close();
    if(service&&service.exitCode===null&&service.signalCode===null){const dead=once(service,'close');service.kill();await dead;}
    await new Promise(resolve=>harness.close(resolve));
    for(const f of fs.readdirSync(temp))fs.unlinkSync(path.join(temp,f));fs.rmdirSync(temp);
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
