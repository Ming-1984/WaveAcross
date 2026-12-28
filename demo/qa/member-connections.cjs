// Exercise the normal member menu, organization selection, export, and authenticated return link.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'../..');

async function main(){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-member-connections-'));
  const env={...process.env};
  for(const name of Object.keys(env))if(name.startsWith('OM_'))delete env[name];
  Object.assign(env,{PYTHONUTF8:'1',OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(temp,'qa.db'),OM_ORG_ID:'alpha',OM_ORG_NAME:'创业组'});
  const seed=[
    'import json,os,sys','sys.path.insert(0,"demo/live")','from room import Room','from membership import Memberships',
    'a=Memberships(Room(os.environ["OM_ROOM_DB"],"alpha"),"创业组")','b=Memberships(Room(os.environ["OM_ROOM_DB"],"beta"),"研究组")',
    'user=a.issue("测试成员")','a.join(user["account_id"],b.invite()["invite"])',
    'for group in (a,b):',' name=group.organization',
    ' group.room.save_finding(dict(topic="joint",version=1,title=name+"验证",finding=name+"结论",conditions="室温",next="重测",evidence=[dict(name="现场",locator="第 2 行",excerpt=name+"原句")]))',
    'print(json.dumps(user))'
  ].join('\n');
  let server,browser;
  try{
    const {token}=JSON.parse(execFileSync('python',['-B','-c',seed],{cwd:root,env,encoding:'utf8'}));
    server=spawn('python',['-B','demo/qa/legacy/fixture.py','--port','0'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    const base=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('启动超时')),20000);let text='';
      server.stdout.on('data',s=>{text+=s;const match=text.match(/http:\/\/127\.0\.0\.1:\d+(?=\/unlock#)/);if(match){clearTimeout(timeout);resolve(match[0]);}});
      server.once('exit',()=>{clearTimeout(timeout);reject(Error('测试实例退出'));});
    });
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const errors=[];
    for(const width of [390,1440]){
      const p=await browser.newPage({viewport:{width,height:width===390?844:900},locale:'zh-CN',isMobile:width===390,hasTouch:width===390});
      p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
      async function login(url){
        const entry=new URL(url);entry.searchParams.set('access','credential');await p.goto(entry.href);await p.locator('#old-login summary').click();await p.locator('#ticket').fill(token);await p.locator('#login button').click();
      }
      await login(base+'/map');
      const atlas=p.frameLocator('#member-map-viewport iframe'),dialog=p.locator('#member-connections');
      async function openTool(name){
        await atlas.locator('#org-tools summary').click();await atlas.locator('[data-org-tool="'+name+'"]').click();
      }
      await openTool('sources');await dialog.getByText('请选择要查看的组织。').waitFor();
      await dialog.getByLabel('组织',{exact:true}).selectOption('alpha');
      await dialog.getByText('腾讯会议',{exact:true}).waitFor();
      await dialog.getByText('飞书研究群',{exact:true}).waitFor();await dialog.getByText('企业微信内部群',{exact:true}).waitFor();
      assert.ok(await dialog.getByText('尚未配置',{exact:true}).count()>=3);
      await dialog.getByLabel('组织',{exact:true}).selectOption('beta');
      await dialog.getByText(/本服务未绑定此组织/).waitFor();
      assert.equal(await dialog.getByText('腾讯会议',{exact:true}).count(),0);
      await dialog.getByRole('button',{name:'关闭'}).click();
      await openTool('agents');await dialog.getByLabel('组织',{exact:true}).selectOption('beta');
      await dialog.getByText(/当前服务没有绑定此组织的实时连接/).waitFor();
      const download=p.waitForEvent('download');
      await dialog.getByRole('button',{name:'下载当前组织的 JSON'}).click();
      const localFile=path.join(temp,'beta.json');await (await download).saveAs(localFile);
      const data=JSON.parse(fs.readFileSync(localFile,'utf8'));
      assert.equal(data.scope,'研究组');assert.deepEqual(data.topics.map(t=>t.finding),['研究组结论']);
      assert.deepEqual(data.evidence.map(e=>e.body),['研究组原句']);
      assert.ok(!JSON.stringify(data).includes('创业组'));assert.ok(!JSON.stringify(data).includes(token));
      assert.equal(await dialog.getByText('查看客户端设置',{exact:true}).count(),0);
      await dialog.getByRole('button',{name:'配置本次会话'}).click();
      const personal=atlas.locator('#agent-connection');await personal.getByText('当前组织 · 研究组').waitFor();
      await personal.locator('[name=provider]').selectOption('openai');
      await personal.getByLabel('个人 API 密钥').fill('discard-qa-draft');
      await personal.getByRole('button',{name:'关闭个人模型设置'}).click();
      await openTool('agents');await dialog.getByLabel('组织',{exact:true}).selectOption('alpha');
      await dialog.getByText('查看客户端设置',{exact:true}).click();
      await dialog.getByText(/OM_ROOM_TOKEN=/).waitFor();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.env.WA_DESIGN_PROOF)await p.screenshot({path:path.join(process.env.WA_DESIGN_PROOF,(width===390?'手机':'桌面')+'-组织Agent入口.png')});
      await login(data.topics[0].link);await p.locator('#shared').getByText('研究组原句',{exact:false}).first().waitFor();
      assert.equal(await p.locator('#room-scope').inputValue(),'beta');await p.close();
    }
    if(process.env.WAVEACROSS_MCP_PYTHON){
      const probe=['import asyncio,sys','from mcp import ClientSession,StdioServerParameters','from mcp.client.stdio import stdio_client',
        'async def check():',' async with stdio_client(StdioServerParameters(command=sys.executable,args=[sys.argv[1],sys.argv[2]])) as (r,w):',
        '  async with ClientSession(r,w) as c:','   await c.initialize()',
        '   result=await c.call_tool("get_topic",{"topic_id":"joint"})','   topic=result.structuredContent',
        '   assert topic["finding"]=="研究组结论",topic','   result=await c.call_tool("get_evidence",{"evidence_id":topic["evidence_ids"][0]})',
        '   assert result.structuredContent["body"]=="研究组原句"','asyncio.run(check())'].join('\n');
      execFileSync(process.env.WAVEACROSS_MCP_PYTHON,['-c',probe,path.join(root,'demo/mcp/server.py'),path.join(temp,'beta.json')],{env,timeout:30000,windowsHide:true});
    }
    const headers={Authorization:'Bearer '+token};
    const left=await fetch(base+'/api/memberships/leave',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({org:'beta'})});
    assert.ok(left.ok);
    for(const route of ['member-sources','member-snapshot']){
      assert.equal((await fetch(base+'/api/'+route,{headers:{...headers,'X-WaveAcross-Org':'beta'}})).status,403);
      assert.equal((await fetch(base+'/api/'+route,{headers:{...headers,'X-WaveAcross-Org':'alpha'}})).status,200);
    }
    assert.deepEqual(errors,[]);console.log('PASS: mobile and desktop member menu, two organizations, source states, BYOK scope, MCP instructions, snapshot and authorized deep link.');
  }finally{
    if(browser)await browser.close();
    if(server&&server.exitCode===null&&server.signalCode===null){const done=once(server,'close');server.kill();await done;}
    for(const f of fs.readdirSync(temp))fs.unlinkSync(path.join(temp,f));fs.rmdirSync(temp);
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
