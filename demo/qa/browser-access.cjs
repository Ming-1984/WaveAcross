// Exercise two separate browser profiles. The OS browser opener is redirected into a private test file.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {chromium}=require('playwright-core');

async function run(){
  const cwd=path.resolve(__dirname,'../..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-access-'));
  const handoff=path.join(tmp,'window.txt');
  const env={...process.env};
  for(const k of Object.keys(env))if(/^(OM_|WA_)/.test(k))delete env[k];
  Object.assign(env,{PYTHONUTF8:'1',OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(tmp,'room.db'),QA_WINDOW:handoff});
  const main="import sys,webbrowser,os;from pathlib import Path;sys.path.insert(0,'demo/live');import server;webbrowser.open=lambda url: Path(os.environ['QA_WINDOW']).write_text(url);from demo.qa.legacy.fixture import main;main()";
  const service=spawn('python',['-Bu','-c',main,'--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  const closed=once(service,'close');let browser;
  try{
    const unlock=await new Promise((resolve,reject)=>{
      let log='';const timer=setTimeout(()=>reject(Error('startup timed out')),12000);
      service.stdout.on('data',d=>{log+=d;const m=log.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(m){clearTimeout(timer);resolve(m[0]);}});
      service.once('exit',()=>{clearTimeout(timer);reject(Error('service exited'));});
    });
    const origin=new URL(unlock).origin;
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const owner=await browser.newPage(),guest=await browser.newPage({viewport:{width:390,height:844}});
    await owner.context().addCookies([{name:'om_owner',value:'previous-instance',url:origin}]);
    await owner.goto(unlock);await owner.waitForURL('**/#map');
    const cookies=await owner.context().cookies(origin);
    assert.equal(cookies.find(c=>c.name==='om_owner').value,'previous-instance');
    assert.ok(cookies.some(c=>c.name==='om_owner_'+new URL(origin).port&&c.httpOnly));
    await guest.goto(origin+'/#connectors/feishu');
    await guest.getByRole('heading',{name:'打开资料来源'}).waitFor();
    await guest.getByText('在其他浏览器管理',{exact:true}).click();await guest.getByRole('button',{name:'请求本机管理授权'}).click();
    await guest.locator('output:visible').waitFor();
    const approval=fs.readFileSync(handoff,'utf8');
    const firstCode=await guest.locator('output').innerText();
    await guest.reload();await guest.locator('output:visible').waitFor();
    assert.equal(await guest.locator('output').innerText(),firstCode);
    await guest.route('**/api/browser-access',route=>route.fulfill({status:503,body:'Unavailable'}),{times:1});
    await guest.getByText('连接暂时中断，正在用原号码重连…').waitFor();
    assert.equal(await guest.locator('output').innerText(),firstCode);
    const result=await guest.evaluate(async url=>(await fetch('/api/browser-access',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:new URL(url).hash.slice(1),action:'allow'})})).status,approval);
    assert.equal(result,403);
    await owner.goto(approval);
    assert.equal(await owner.locator('output:visible').innerText(),await guest.locator('output').innerText());
    await owner.getByRole('button',{name:'允许此浏览器'}).click();
    await guest.getByRole('heading',{name:'来源与接入'}).waitFor();
    assert.equal(new URL(guest.url()).hash,'#connectors/feishu');
    assert.equal(await guest.locator('[data-source-service="feishu"] details').first().evaluate(el=>el.open),true);
    assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const member=await browser.newPage();await member.goto(origin);
    await member.locator('#personal-login').waitFor();
    await member.goto(origin+'/#settings');await member.getByText('在其他浏览器管理',{exact:true}).click();await member.getByRole('button',{name:'请求本机管理授权'}).click();
    await member.locator('output:visible').waitFor();
    let nextApproval=approval;
    for(let i=0;i<30&&nextApproval===approval;i++){
      await new Promise(r=>setTimeout(r,100));nextApproval=fs.readFileSync(handoff,'utf8');
    }
    assert.notEqual(nextApproval,approval);await owner.goto(nextApproval);
    await owner.getByRole('button',{name:'拒绝'}).click();await member.getByText('这次请求已被拒绝。').waitFor();
    execFileSync('python',['-B','-c',main,'--port',new URL(origin).port,'--open'],{cwd,env,timeout:12000});
    const reopened=fs.readFileSync(handoff,'utf8');assert.ok(reopened.startsWith(origin+'/unlock#')&&reopened!==unlock);
    const linkOutput=execFileSync('python',['-B','-c',main,'--port',new URL(origin).port,'--link'],{cwd,env,timeout:12000,encoding:'utf8'});
    const manual=linkOutput.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/)[0];
    assert.equal(fs.readFileSync(handoff,'utf8'),reopened,'link mode leaves browser choice to the user');
    await member.goto(origin+'/unlock#open/settings');await member.locator('#owner-help').waitFor();
    await member.goto(manual);await member.waitForURL('**/#settings');
    const repeated=await member.evaluate(async url=>(await fetch('/api/owner',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ticket:new URL(url).hash.slice(1)})})).status,manual);
    assert.equal(repeated,403);
    await owner.goto(origin+'/#settings');
    await owner.getByText('邀请成员',{exact:true}).click();
    await owner.getByRole('button',{name:'生成成员邀请链接'}).click();
    const link=await owner.locator('#member-credential input').inputValue();
    const newcomer=await browser.newPage({viewport:{width:390,height:844}});
    await newcomer.goto(link);
    await newcomer.getByRole('heading',{name:'登录 WaveAcross'}).waitFor();
    assert.equal(await newcomer.getByText('本机管理员入口').count(),0);
    assert.ok(await newcomer.locator('#old-login').isHidden());
    await newcomer.getByRole('button',{name:'首次使用？创建账号'}).click();
    await newcomer.getByLabel('账号名',{exact:true}).fill('研究员');
    await newcomer.getByLabel('密码',{exact:true}).fill('test-only-password-178');
    await newcomer.getByRole('button',{name:'创建账号',exact:true}).click();
    await newcomer.getByRole('heading',{name:'加入「本机研究空间」'}).waitFor();
    const orgCount=await newcomer.evaluate(()=>fetch('/api/session',{headers:{Authorization:'Session member'}}).then(r=>r.json()).then(d=>d.organizations.length));
    assert.equal(orgCount,0);await newcomer.reload();
    await newcomer.getByRole('button',{name:'以 研究员 加入'}).click();
    await newcomer.locator('#member-map-viewport iframe').waitFor();
    assert.equal(new URL(newcomer.url()).hash,'');
    await newcomer.reload();await newcomer.locator('#member-map-viewport iframe').waitFor();
    assert.equal(await newcomer.evaluate(()=>document.cookie.includes('wa_member_')),false);
    assert.equal(await newcomer.evaluate(()=>fetch('/api/member-directory',{headers:{Authorization:'Session member','X-WaveAcross-Org':'local'}}).then(r=>r.status)),403);
    const second=await browser.newPage();
    await second.goto(link);await second.getByRole('heading',{name:'登录 WaveAcross'}).waitFor();
    await second.getByLabel('账号名',{exact:true}).fill('研究员');await second.getByLabel('密码',{exact:true}).fill('test-only-password-178');
    await second.getByRole('button',{name:'登录',exact:true}).click();await second.getByRole('heading',{name:'无法加入组织'}).waitFor();
    await second.evaluate(()=>fetch('/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}));
    await second.goto(origin);await second.getByLabel('账号名',{exact:true}).fill('研究员');
    await second.getByLabel('密码',{exact:true}).fill('test-only-password-178');
    await second.getByRole('button',{name:'登录',exact:true}).click();
    await second.locator('#member-map-viewport iframe').waitFor();
    const additional=await owner.evaluate(async()=> (await fetch('/api/member-invite',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).json());
    await second.goto(origin+'/map#invite='+additional.invite);
    await second.getByRole('button',{name:'切换账号'}).click();
    await second.getByLabel('账号名',{exact:true}).fill('研究员');
    await second.getByLabel('密码',{exact:true}).fill('test-only-password-178');
    await second.getByRole('button',{name:'登录',exact:true}).click();
    await second.getByRole('button',{name:'以 研究员 加入'}).click();
    await second.locator('#member-map-viewport iframe').waitFor();
    await second.goto(origin+'/room');await second.locator('#exit').click();
    await second.reload();await second.locator('#personal-login').waitFor();
    assert.equal(await second.evaluate(()=>fetch('/auth/me').then(r=>r.json()).then(r=>r.name)),null);
    console.log('PASS mobile invitation registration, invite reuse denial, remembered session, independent browser sign-in, privilege boundary and sign-out.');
    console.log('PASS original route restored after explicit second-browser approval, member sign-in, refusal, and repeat launcher with single-use ticket.');
  }finally{
    if(browser)await browser.close();
    if(service.exitCode===null&&service.signalCode===null){service.kill();await closed;}
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
