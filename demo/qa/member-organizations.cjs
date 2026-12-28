const {selectMapScope}=require('./map-scope.cjs');
// Two operator instances, one local SQLite installation, and two independent browsers for one member.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process'),{once}=require('node:events');
const cwd=path.resolve(__dirname,'../..');
async function measureOrganizations(temp,makePage,login){
  const source=[
    'import json,sqlite3,time,sys',
    'db=sqlite3.connect(sys.argv[1]); now=int((time.time()-1577836800)//60)+480',
    'places=["shenzhen","london","berlin","seoul","sf","nairobi","singapore","boston"]',
    'def rows(org,offset,rev):',
    ' for i in range(50000):',
    '  start=now-(i%30)*1440-(i%31)',
    '  card=dict(title=org+" 系列 "+str(i),start=start,end=start+30,kind="scheduled",cities=[places[(i+offset)%8],places[(i+offset+3)%8]],join="",topic=None)',
    '  yield (org,"fixture",str(i),rev+i+1,now,json.dumps(card,ensure_ascii=False),now)',
    'for offset,org in enumerate(["alpha","beta"]):',
    ' rev=db.execute("SELECT COALESCE(MAX(revision),0) FROM meeting_cards WHERE org=?",(org,)).fetchone()[0]',
    ' db.executemany("INSERT INTO meeting_cards(org,actor,source_key,revision,published,card,seen) VALUES(?,?,?,?,?,?,?)",rows(org,offset,rev))',
    'db.commit()'
  ].join('\n');
  execFileSync('python',['-c',source,path.join(temp,'rooms.sqlite')],{windowsHide:true});
  const results=[];
  async function sample(width,scenario){
    let requests=0;const p=await makePage(width);
    p.on('request',req=>{if(new URL(req.url()).pathname==='/api/meetings')requests++;});
    await login(p,'/map');
    await p.waitForFunction(()=>document.querySelector('iframe')?.contentWindow?.getMeeting);
    const f=p.frames().find(x=>x.url().includes('/member-atlas'));
    await f.waitForFunction(()=>catalogAvailable,null,{timeout:120000});
    const stats=await f.evaluate(()=>{
      const readyMs=Math.round(performance.now()),count=()=>atlasIndexForScope().rows.filter(r=>r.catalogId).length;
      const total=count(),start=performance.now();setOrganization('group:beta');const single=count();
      return {total,single,readyMs,scopeMs:Math.round(performance.now()-start),marks:document.querySelectorAll('#atlas [data-hit]').length};
    });
    const loadRequests=requests;assert.equal(stats.total,100003);assert.equal(stats.single,50001);
    await f.locator('#map-query').fill('alpha 系列 49999');await f.getByText('当前组织范围没有匹配内容').waitFor();
    const start=Date.now();await f.locator('#map-query').fill('beta 系列 49999');
    await f.locator('#found-items [data-kind=meeting]').click();await f.getByRole('heading',{name:'beta 系列 49999'}).waitFor();
    results.push({width,scenario,...stats,loadRequests,searchToPreviewMs:Date.now()-start});
    await f.locator('[data-act=close]').click();await selectMapScope(f,'all');
    if(process.env.WA_SCREENSHOT_DIR&&scenario==='steady')await p.screenshot({path:path.join(process.env.WA_SCREENSHOT_DIR,'双组织十万条-'+width+'.png')});
    await p.close();
  }
  await sample(1440,'after-bulk-import');
  for(const width of [1440,390])await sample(width,'steady');
  await Promise.all([sample(1440,'simultaneous'),sample(390,'simultaneous')]);
  console.log(JSON.stringify(results));
  if(process.env.WA_SCREENSHOT_DIR)fs.writeFileSync(path.join(process.env.WA_SCREENSHOT_DIR,'双组织目录规模.json'),JSON.stringify(results,null,2)+'\n');
}
async function main(){
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-orgs-')),hosts=[],errors=[];
  let browser;
  async function host(id,name){
    const env={...process.env,OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(temp,'rooms.sqlite'),OM_ORG_ID:id,OM_ORG_NAME:name,PYTHONUTF8:'1'};
    for(const k of Object.keys(env))if(/^OM_(TENCENT|FEISHU)_/.test(k))delete env[k];
    const proc=spawn('python',['-B','demo/qa/legacy/fixture.py','--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    hosts.push(proc);
    return new Promise((resolve,reject)=>{
      let out='';const timer=setTimeout(()=>reject(Error('启动超时')),12000);
      proc.stdout.on('data',chunk=>{out+=chunk;const url=out.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(url){clearTimeout(timer);resolve(url[0]);}});
    });
  }
  const seed=async(p,org)=>p.evaluate(async org=>{
    const post=async(path,body)=>{const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!r.ok)throw Error(path+' '+r.status);return r.json();};
    const code=org==='研究组'?'RUBY731':'ONYX612';
    await post('findings',{topic:'parallel-topic',version:1,title:'复测条件',finding:org+'的独立判断',conditions:'当前组织设备',next:'补充验证',
      evidence:[{name:org+'复测消息',locator:org+' 6 月 13 日 · B-03',excerpt:'现场复测的错误码为 '+code+'。'}]});
    await post('room',{body:org+'现场记录\n地点：深圳',nonce:'room-message-0001'});
    const at=Math.floor((Date.now()-Date.UTC(2020,0,1))/60000)+480;
    return (await post('meetings',{key:'identical-source-key',revision:0,card:{title:org+'讨论',cities:org==='创业组'?['shenzhen','london']:['tokyo','berlin'],
      start:at,end:at+20,kind:'discussion',join:'',topic:'parallel-topic'}})).id;
  },org);
  try{
    const aURL=await host('alpha','创业组'),bURL=await host('beta','研究组'),base=new URL(aURL).origin;
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const page=async(width=1440)=>{
      const p=await browser.newPage({viewport:{width,height:width<600?844:900},locale:'zh-CN',isMobile:width<600,hasTouch:width<600});
      p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));return p;
    };
    async function settings(url){
      const p=await page();await p.goto(url);await p.waitForURL('**/#map');
      await p.goto(new URL(url).origin+'/#settings');await p.getByText('邀请成员',{exact:true}).click();return p;
    }
    const visitor=await page(),reads=[];
    visitor.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))reads.push(r.url());});
    await visitor.goto(base+'/');
    await visitor.waitForURL(base+'/map');await visitor.locator('#personal-login').waitFor();
    const entries = [['/tour.html','/map'],['/tour?from=room','/room'],
      ['/tour?from=map&meeting=12','/map?meeting=12'],['/room','/room'],['/map?meeting=12','/map?meeting=12']];
    for(const [oldUrl, destination] of entries){
      await visitor.goto(base+oldUrl);
      await visitor.waitForURL(base+destination);
      await visitor.locator('#personal-login').waitFor();
      assert.equal(await visitor.locator('#try-tour,#tour-screen,iframe').count(),0);
    }
    assert.deepEqual(reads,[]);
    assert.equal((await visitor.request.get(base+'/api/meetings')).status(),403);await visitor.close();
    const a=await settings(aURL),b=await settings(bURL);
    await a.goto(base+'/tour');await a.waitForURL(base+'/#map');
    await a.locator('#map-empty-guide').waitFor();
    await a.goto(base+'/#settings');await a.getByText('邀请成员',{exact:true}).click();
    await a.getByText('使用旧版个人授权',{exact:true}).click();await a.locator('#account-issue input').fill('测试成员');await a.locator('#account-issue button').click();
    await a.locator('#member-credential input').waitFor();const token=await a.locator('#member-credential input').inputValue();
    await b.locator('[data-act=issue-invite]').click();await b.locator('#member-credential input').waitFor();const invite=await b.locator('#member-credential input').inputValue();
    const emptyMember = await page(390);
    let release, requested, allowRead=false;
    const held = new Promise(resolve => {release=resolve;});
    const pending = new Promise(resolve => {requested=resolve;});
    await emptyMember.route('**/api/meetings*', async route => {
      requested();await held;
      if(allowRead)await route.continue();
      else await route.fulfill({status:503,contentType:'application/json',body:'{}'});
    });
    await login(emptyMember,'/map');
    const emptyAtlas=emptyMember.frameLocator('#member-map-viewport iframe');
    await emptyAtlas.locator('#catalog-loading').waitFor();
    await pending;
    const memberGuide=emptyAtlas.locator('#map-empty-guide');
    assert.ok(await memberGuide.isHidden(),'a pending catalog must not be presented as an empty organization');
    release();
    const retry=emptyAtlas.locator('#catalog-sync');
    await retry.waitFor();
    assert.ok(await memberGuide.isHidden());
    assert.ok(await emptyAtlas.locator('#map-record-hint').isHidden());
    allowRead=true;
    await retry.click();
    await memberGuide.waitFor();
    assert.ok(await memberGuide.locator('[data-map-start=ics]').isHidden(),'members may only start actions they are allowed to finish');
    await emptyAtlas.locator('#map-add summary').click();
    await emptyAtlas.locator('[data-add=create]').click();
    await emptyAtlas.locator('#create-form').waitFor();
    await emptyMember.close();
    await seed(a,'创业组');const id=await seed(b,'研究组');
    async function api(route,org,body){
      const headers={Authorization:'Bearer '+token};if(org)headers['X-WaveAcross-Org']=org;
      if(body)headers['Content-Type']='application/json';
      return fetch(base+route,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
    }
    assert.equal((await api('/api/room','beta')).status,403);
    assert.equal((await api('/api/ask','beta',{question:'RUBY731'})).status,403);
    assert.equal((await api('/api/ask',null,{question:'RUBY731'})).status,403);
    assert.equal((await api('/api/room')).status,403);
    async function login(p,url){const entry=new URL(url,base);entry.searchParams.set('access','credential');await p.goto(entry.href);await p.locator('#old-login summary').click();await p.locator('#ticket').fill(token);await p.locator('#login button').click();}
    const desktop=await page(),phone=await page(390);
    // Deliver a parent context update while the child is between the catalog and app scripts.
    await desktop.route('**/member-atlas',async route=>{
      const response=await route.fetch(),html=await response.text();
      const boundary=html.lastIndexOf('<script>',html.indexOf('function update(){'));
      assert.ok(boundary>html.indexOf('function memberContextChanged(){'));
      const probe='<script>memberContextChanged();pullCatalog();window.earlyContextDelivered=true;</script>';
      await route.fulfill({response,body:html.slice(0,boundary)+probe+html.slice(boundary)});
    },{times:1});
    await login(desktop,'/map');const map=p=>p.frameLocator('#member-map-viewport iframe');
    const atlas=map(desktop);await atlas.locator('#org-tools summary').click();await atlas.locator('[data-org-tool=groups]').click();
    assert.ok(await desktop.frames().find(f=>f.url().endsWith('/member-atlas')).evaluate(()=>window.earlyContextDelivered));
    await desktop.getByLabel('组织邀请码').fill(invite);await desktop.locator('#join-org button').click();
    await desktop.waitForFunction(()=>document.querySelector('#room-scope').options.length===2);
    await desktop.locator('#enter-map').click();await atlas.locator('#map-query').fill('讨论');
    await atlas.locator('[data-kind=meeting]').filter({hasText:'研究组讨论'}).waitFor();
    assert.equal(await atlas.locator('#found-items [data-kind=meeting]').count(),2);
    const colors=await atlas.locator('#found-items [data-kind=meeting] i').evaluateAll(nodes=>nodes.map(n=>n.style.backgroundColor));
    assert.equal(new Set(colors).size,2);
    await selectMapScope(atlas,'group:alpha');
    await atlas.locator('#map-query').fill('研究组讨论');await atlas.getByText('当前组织范围没有匹配内容').waitFor();
    await atlas.locator('#utterance').fill('查看共享判断');await atlas.locator('#send-chat').click();
    await atlas.locator('#messages [data-open-finding][data-scope="group:alpha"]').first().waitFor();
    assert.equal(await atlas.locator('#messages [data-scope="group:beta"]').count(),0);
    await atlas.locator('#recipient').selectOption('shelf');
    async function ask(text){
      await atlas.locator('#utterance').fill(text);await atlas.locator('#send-chat').click();
    }
    await ask('RUBY731');await atlas.locator('#messages').getByText(/没有匹配的已共享判断/).waitFor();
    await selectMapScope(atlas,'group:beta');
    await atlas.locator('#recipient').selectOption('shelf');await ask('RUBY731');
    await atlas.locator('#messages blockquote').getByText(/研究组 6 月 13 日 · B-03/).waitFor();
    await ask('那是在哪一天？');
    await atlas.locator('#messages').getByText(/已共享摘录标注的时间和出处为「研究组 6 月 13 日 · B-03」/).waitFor();
    assert.equal(await atlas.locator('#messages [data-open-finding][data-version="1"][data-scope="group:beta"]').count(),2);
    if(process.env.WA_RESEARCH_PROOF_DIR){
      fs.mkdirSync(process.env.WA_RESEARCH_PROOF_DIR,{recursive:true});
      await desktop.screenshot({path:path.join(process.env.WA_RESEARCH_PROOF_DIR,'桌面-成员追问出处.png')});
    }
    await selectMapScope(atlas,'group:alpha');
    await atlas.locator('#recipient').selectOption('room');await atlas.locator('#utterance').fill('地图发言只到创业组');
    await atlas.locator('#send-chat').click();await atlas.locator('#messages [data-chat-role=member]').filter({hasText:'地图发言只到创业组'}).waitFor();
    assert.ok(JSON.stringify(await (await api('/api/room','alpha')).json()).includes('地图发言只到创业组'));
    assert.ok(!JSON.stringify(await (await api('/api/room','beta')).json()).includes('地图发言只到创业组'));
    await selectMapScope(atlas,'all');
    assert.ok(await atlas.locator('#recipient').isHidden());
    await atlas.locator('#utterance').fill('复测条件');await atlas.locator('#send-chat').click();
    await atlas.locator('#messages [data-open-finding][data-scope="group:alpha"]').waitFor();
    await atlas.locator('#messages [data-open-finding][data-scope="group:beta"]').waitFor();
    await atlas.locator('#map-query').fill('复测条件');
    await atlas.locator('#found-items [data-kind=topic][data-scope="group:beta"]').click();
    await desktop.getByText('研究组的独立判断',{exact:true}).first().waitFor();assert.equal(await desktop.locator('#room-scope').inputValue(),'beta');
    assert.ok(!(await desktop.locator('#shared').innerText()).includes('创业组的独立判断'));
    await desktop.locator('#body').fill('仅研究组接收此次发言');await desktop.locator('#send').click();
    await desktop.locator('#log').getByText('仅研究组接收此次发言',{exact:true}).waitFor();
    assert.ok(!JSON.stringify(await (await api('/api/room','alpha')).json()).includes('仅研究组接收此次发言'));
    await desktop.locator('#member-organizations').evaluate(d=>d.open=true);
    await desktop.locator('#body').fill('乙组未发送草稿');
    await desktop.locator('#room-scope').selectOption('alpha');await desktop.locator('#body').waitFor();
    assert.equal(await desktop.locator('#body').inputValue(),'');
    await desktop.locator('#room-scope').selectOption('beta');await desktop.locator('#body').waitFor();
    assert.equal(await desktop.locator('#body').inputValue(),'乙组未发送草稿');
    await login(phone,'/map?meeting='+id);const mobile=map(phone);
    await mobile.getByRole('heading',{name:'研究组讨论'}).waitFor();
    await mobile.getByRole('button',{name:'查看议题与共享证据'}).click();
    await phone.getByRole('button',{name:'认领验证'}).click();await phone.getByLabel('验证结果',{exact:true}).fill('已在乙组设备复现');
    await phone.getByLabel('报告出处或定位').fill('乙组第 4 行');await phone.getByRole('button',{name:'提交给组织复核'}).click();
    await phone.getByText(/验证 · 待复核/).waitFor();
    const detail=async org=>(await (await api('/api/finding?topic=parallel-topic',org)).json()).versions[0].task;
    assert.equal((await detail('alpha')).stage,'open');assert.equal((await detail('beta')).stage,'submitted');
    await desktop.locator('#enter-map').click();await atlas.locator('#map-add summary').click();await atlas.locator('[data-add=create]').click();
    await atlas.locator('[name=title]').fill('创业复盘');assert.equal(await atlas.locator('[name=org]').inputValue(),'');
    await atlas.locator('[name=org]').selectOption('group:alpha');await atlas.locator('#create-form button.primary').click();
    await atlas.getByRole('heading',{name:'创业复盘'}).waitFor();
    assert.ok(!JSON.stringify(await (await api('/api/meetings','beta')).json()).includes('创业复盘'));
    if(process.env.WA_SCREENSHOT_DIR){
      fs.mkdirSync(process.env.WA_SCREENSHOT_DIR,{recursive:true});
      await atlas.locator('[data-act=close]').click();await atlas.locator('#map-query').fill('讨论');
      await atlas.locator('#found-items [data-scope="group:beta"]').first().waitFor();
      await atlas.locator('#notice').waitFor({state:'hidden'});
      await desktop.screenshot({path:path.join(process.env.WA_SCREENSHOT_DIR,'桌面-跨组织搜索.png')});
      await phone.screenshot({path:path.join(process.env.WA_SCREENSHOT_DIR,'手机-组织内验证.png')});
    }
    if(process.argv.includes('--scale'))await measureOrganizations(temp,page,login);
    await phone.locator('#member-organizations summary').click();await phone.locator('#leave-org').click();await phone.locator('#confirm-leave').click();
    await phone.waitForFunction(()=>document.querySelector('#room-scope').options.length===1);
    await desktop.waitForFunction(()=>document.querySelector('#room-scope').options.length===1);
    await atlas.locator('#map-query').fill('研究组');await atlas.getByText('当前组织范围没有匹配内容').waitFor();
    assert.equal((await api('/api/meetings','beta')).status,403);
    assert.equal((await api('/api/memberships/join',null,{invite})).status,400);
    assert.equal((await api('/api/room','alpha')).status,200);
    assert.equal((await api('/api/feed','alpha')).status,403);
    assert.equal((await api('/api/member-directory','alpha')).status,403);
    await a.locator('#org-members summary').click();await a.getByRole('button',{name:'移出组织…'}).click();
    await a.getByRole('button',{name:'确认将「测试成员」移出「创业组」'}).click();
    await phone.waitForFunction(()=>document.querySelector('#room-scope').options.length===0);
    await phone.getByText('使用组织邀请码加入后即可查看地图。').waitFor();
    assert.equal((await api('/api/room','alpha')).status,403);
    await b.locator('[data-act=issue-invite]').click();await b.locator('#member-credential input').waitFor();
    const fresh=await b.locator('#member-credential input').inputValue();
    await phone.getByLabel('组织邀请码').fill(fresh);await phone.locator('#join-org button').click();
    await phone.waitForFunction(()=>document.querySelector('#room-scope').options.length===1);
    assert.equal((await api('/api/room','beta')).status,200);
    assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    console.log('PASS: two organizations, two independent browsers, one persistent account. Scoped search, deep link, explicit publication, identical topic IDs, report, leave, invitation reuse and access isolation.');
  }finally{
    if(browser)await browser.close();
    for(const h of hosts)if(h.exitCode===null&&h.signalCode===null){const done=once(h,'close');h.kill();await done;}
    for(const f of fs.readdirSync(temp))fs.unlinkSync(path.join(temp,f));fs.rmdirSync(temp);
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
