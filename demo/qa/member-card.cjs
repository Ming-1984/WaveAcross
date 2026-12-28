// Playwright Core + Chrome. WAVEACROSS_MCP_PYTHON should point to a Python with demo/mcp/requirements.txt.
const {chromium}=require('playwright-core');
const {spawn,execFileSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {once}=require('node:events'),readline=require('node:readline'),assert=require('node:assert/strict');
const cwd=path.resolve(__dirname,'../..'),stage=process.env.WA_SCREENSHOT_DIR;

async function run(){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'waveacross-room-card-'));
  const env={...process.env,PYTHONUTF8:'1',OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(tmp,'room.sqlite3'),OM_ORG_ID:'isolated',OM_ORG_NAME:'开放实验小组'};
  for(const key of Object.keys(env))if(/^OM_(FEISHU|TENCENT)_/.test(key))delete env[key];
  const topic={id:'q1',title:'冷启动的测量边界',version:2,finding:'两次试验的设备温度不同，当前样本还不能确认启动性能发生变化。',
    conditions:'同一台设备、同一环境温度。',next:'等待补充一次室温复测。',evidence_ids:['e1','e2']};
  const evidence=[{id:'e1',name:'周四的现场记录',body:'在相同环境温度下记录启动时间。',locator:'记录第 2 段'},
    {id:'e2',name:'复查清单',body:'两次实验都从断电状态开始。',locator:'清单第 3 条'}];
  const snapshot=path.join(tmp,'fixture.json');
  fs.writeFileSync(snapshot,JSON.stringify({format:'openminutes.snapshot/1',meetings:[],topics:[topic],evidence,changes:[]}));
  const python=process.env.WAVEACROSS_MCP_PYTHON||'python',children=[];
  const start=(exe,args,extra={})=>{const proc=spawn(exe,args,{cwd,env:{...env,...extra},windowsHide:true,stdio:['pipe','pipe','pipe']});children.push(proc);return proc;};
  const roomToken=(kind,name)=>JSON.parse(execFileSync('python',['demo/qa/legacy/grants.py','issue','--kind',kind,'--name',name],{cwd,env,windowsHide:true,encoding:'utf8'})).token;
  let browser,host;
  try{
    const person=roomToken('person','林忆'),agent=roomToken('agent','研究助手');
    const server=start('python',['demo/qa/legacy/fixture.py','--port','0']);
    const owner=await new Promise((ok,bad)=>{const timer=setTimeout(()=>bad(Error('HTTP startup timeout')),10000);
      readline.createInterface({input:server.stdout}).on('line',s=>{const link=s.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(link){clearTimeout(timer);ok(link[0]);}});});
    const room=new URL(owner).origin;
    async function connectMcp(args,extra){
      const mcp=start(python,args,extra),inflight=new Map();let serial=0;
      const send=(value)=>mcp.stdin.write(JSON.stringify({jsonrpc:'2.0',...value})+'\n');
      readline.createInterface({input:mcp.stdout}).on('line',s=>{
        let msg;try{msg=JSON.parse(s);}catch{return;}
        const job=inflight.get(msg.id);if(job){clearTimeout(job.timer);inflight.delete(msg.id);msg.error?job.bad(Error(msg.error.message)):job.ok(msg.result);}
      });
      mcp.once('exit',()=>{for(const job of inflight.values()){clearTimeout(job.timer);job.bad(Error('MCP stopped. Verify WAVEACROSS_MCP_PYTHON and demo/mcp/requirements.txt.'));}inflight.clear();});
      function call(method,params){return new Promise((ok,bad)=>{
        const id=++serial,timer=setTimeout(()=>{inflight.delete(id);bad(Error('MCP timeout: '+method));},12000);
        inflight.set(id,{ok,bad,timer});send({id,method,params});});}
      await call('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'isolated UI test',version:'1'}});
      send({method:'notifications/initialized'});
      return call;
    }
    const call=await connectMcp(['demo/mcp/server.py',snapshot]);
    const roomCall=await connectMcp(['demo/qa/legacy/room_server.py'],{OM_ROOM_TOKEN:agent,OM_ROOM_PORT:new URL(room).port});
    const resource=await call('resources/read',{uri:'ui://openminutes/topic.html'}),markup=resource.contents[0].text;
    const initial=await call('tools/call',{name:'get_topic',arguments:{topic_id:topic.id}});
    const captures=[];
    host=http.createServer(async(req,res)=>{
      if(req.url==='/card'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(markup);}
      if(req.url==='/source'&&req.method==='POST'){
        let data='';for await(const block of req)data+=block;
        const input=JSON.parse(data);
        assert.equal(input.name,'get_evidence');captures.push(input.arguments.evidence_id);
        const result=await call('tools/call',input);res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));}
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:10px}iframe{width:100%;border:0}</style><iframe id="frame" src="/card"></iframe><script>'+
        'onmessage=async e=>{const m=e.data,reply=o=>e.source.postMessage({jsonrpc:"2.0",...o},location.origin);if(m.method==="ui/initialize")reply({id:m.id,result:{protocolVersion:"2026-01-26",hostCapabilities:location.search?{}:{serverTools:{}}}});'+
        'if(m.method==="ui/notifications/initialized")reply({method:"ui/notifications/tool-result",params:'+JSON.stringify(initial)+'});'+
        'if(m.method==="tools/call")reply({id:m.id,result:await(await fetch("/source",{method:"POST",body:JSON.stringify(m.params)})).json()});'+
        'if(m.method==="ui/notifications/size-changed")frame.style.height=m.params.height+"px";};</script>');
    });
    await new Promise(done=>host.listen(0,'127.0.0.1',done));const hostURL='http://127.0.0.1:'+host.address().port+'/';
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const ownerContext=await browser.newContext(),ownerPage=await ownerContext.newPage();
    await ownerPage.goto(owner);await ownerPage.waitForURL('**/#map');
    // Isolated local research material. Publish each edition through the real reviewer's confirmation.
    for(const revision of [1,2]){
      await ownerPage.evaluate(n=>{
        const id='shared-test';
        if(!datasets[id])local.topics[id]=datasets[id]={title:'冷启动复测',org:'lab',finding:'待验证',task:'复测设备 A',keywords:['冷启动'],sources:[]};
        const item=newDraft({topic:id,sourceOrg:'lab',name:'实验记录 '+n,kind:'报告',body:'读数是 '+n+'。仅供操作员的背景。',conditions:'室温',locator:'第 '+n+' 段',relation:'补充'});
        if(!reviewDraft(item,'读数 '+n,'第 '+n+' 次复测'))throw Error('setup');
        navigate('publish-summary',id);
      },revision);
      if(revision===2){
        const source=ownerPage.locator('#share-edition details').first();
        await source.locator('summary').click();await source.locator('textarea').fill('读数是 2。');
        await source.locator('input').check();
      }
      await ownerPage.locator('[data-act=confirm-share]').click();
      await ownerPage.waitForFunction(()=>page()?.type==='shared'&&byId('shared-list').querySelector('[data-shared-topic]'));
      if(revision===1){
        const posted=await roomCall('tools/call',{name:'post_room_message',arguments:{body:'先根据第一轮复测讨论',request_id:'discuss-iteration-1',context_topic:'shared-test',context_version:1}});
        assert.ok(!posted.isError,JSON.stringify(posted.content));
      }
    }
    const ownerMap=await ownerPage.context().newPage();
    await ownerMap.goto(room+'/#map');await ownerMap.locator('#recipient').selectOption('room');
    await ownerMap.getByRole('button',{name:'当时依据 v1'}).click();
    await ownerMap.locator('.finding-detail h3').filter({hasText:'v1 · 引用版本'}).waitFor();
    assert.match(decodeURIComponent(new URL(ownerMap.url()).hash),/shared-test@1$/);
    const verifier=await browser.newPage({viewport:{width:390,height:844}});
    await verifier.goto(room+'/room?access=credential');await verifier.locator('#old-login summary').click();await verifier.locator('#ticket').fill(person);await verifier.locator('#login button').click();
    await verifier.locator('#enter-map').click();
    const memberMap=verifier.frameLocator('#member-map-viewport iframe');
    await memberMap.locator('#recipient').selectOption('room');
    await memberMap.getByRole('button',{name:'当时依据 v1'}).click();
    await verifier.locator('.finding-detail h3').filter({hasText:'v1 · 引用版本'}).waitFor();
    const cited=verifier.locator('#log article').filter({hasText:'先根据第一轮复测讨论'});
    await cited.getByRole('button',{name:'当时依据 v1'}).click();
    await verifier.locator('.finding-detail h3').filter({hasText:'v1 · 引用版本'}).waitFor();
    await verifier.locator('.finding-detail').getByText('读数 1',{exact:true}).waitFor();
    await verifier.locator('.finding-detail').getByRole('button',{name:'查看当前 v2'}).click();
    await verifier.locator('.finding-detail h3').filter({hasText:'v2 · 当前版本'}).waitFor();
    await verifier.getByText('读数是 2。',{exact:true}).waitFor();
    assert.ok(!(await verifier.locator('#shared').textContent()).includes('仅供操作员'));
    await verifier.getByText('和 v1 对照',{exact:true}).click();
    await verifier.getByText('判断（前版） · 读数 1',{exact:true}).waitFor();
    await verifier.getByRole('button',{name:'认领验证'}).click();
    await verifier.getByLabel('验证结果',{exact:true}).fill('已在设备 A 复现。');
    await verifier.getByLabel('报告出处或定位').fill('日志第 4 行');
    await verifier.getByRole('button',{name:'提交给组织复核'}).click();
    await verifier.getByText(/验证 · 待复核/).first().waitFor();
    await ownerPage.locator('.finding-detail>summary').click();await ownerPage.getByLabel('复核意见').fill('请补充设备编号');
    await ownerPage.getByRole('button',{name:'请成员补充'}).click();
    await ownerPage.getByText(/验证 · 待补充/).first().waitFor();
    await verifier.getByRole('button',{name:'刷新验证状态'}).click();
    await verifier.getByLabel('验证结果',{exact:true}).fill('设备 A 编号 04，再次复现。');
    await verifier.getByLabel('报告出处或定位').fill('日志第 9 行');
    await verifier.getByRole('button',{name:'提交给组织复核'}).click();
    await verifier.getByText(/验证 · 待复核/).first().waitFor();
    await ownerPage.getByRole('button',{name:'刷新验证状态'}).click();
    await ownerPage.getByLabel('复核意见').fill('条件一致，采纳结果');
    await ownerPage.getByRole('button',{name:'确认验证结果'}).click();
    await ownerPage.getByText(/验证 · 已复核/).first().waitFor();
    await verifier.getByRole('button',{name:'刷新验证状态'}).click();
    await verifier.getByText(/验证 · 已复核/).first().waitFor();
    const ledger=verifier.locator('.followup-history').first();
    await ledger.locator('summary').click();assert.equal(await ledger.locator('li').count(),5);
    for(const literal of ['已在设备 A 复现。','日志第 4 行','请补充设备编号','设备 A 编号 04，再次复现。','日志第 9 行','条件一致，采纳结果']){
      await ledger.getByText(literal,{exact:false}).waitFor();
    }
    if(process.env.WA_LEDGER_SCREENSHOT){
      await ledger.locator('li').nth(1).evaluate(el=>el.scrollIntoView({block:'start'}));
      await verifier.screenshot({path:process.env.WA_LEDGER_SCREENSHOT});
    }
    const current=await fetch(room+'/api/finding?topic=shared-test',{headers:{Authorization:'Bearer '+agent}});
    const detail=await current.json();assert.deepEqual(detail.versions.map(v=>v.version),[2,1]);
    assert.equal(detail.versions[0].task.stage,'approved');
    assert.deepEqual(detail.versions[0].history.map(h=>h.action),['claim','submit','return','submit','approve']);
    assert.ok(!detail.versions[1].evidence);assert.deepEqual(detail.versions[0].evidence.map(v=>v.excerpt),['读数是 2。']);
    const readFinding=()=>roomCall('tools/call',{name:'get_shared_finding',arguments:{topic:'shared-test'}});
    const result=await readFinding();assert.deepEqual(result.structuredContent||JSON.parse(result.content[0].text),detail);
    await ownerPage.locator('.delta details').filter({hasText:'确认撤下 v2'}).locator('summary').click();
    await ownerPage.getByRole('button',{name:'确认撤下 v2'}).click();
    await verifier.getByText('暂无组织已共享的判断。').waitFor();
    assert.equal(await cited.getByRole('button',{name:'当时依据 v1'}).count(),0);
    await ownerMap.bringToFront();await ownerMap.getByText('这个共享议题已撤下或不在此组织的可读范围。').waitFor();
    await ownerMap.close();
    assert.equal((await fetch(room+'/api/finding?topic=shared-test',{headers:{Authorization:'Bearer '+agent}})).status,404);
    assert.equal((await readFinding()).isError,true);
    const invoke=(name,args)=>roomCall('tools/call',{name,arguments:args});
    const dataOf=result=>{
      assert.ok(!result.isError,JSON.stringify(result.content));
      return result.structuredContent||JSON.parse(result.content[0].text);
    };
    const httpWrite=async(path,data,token)=>{
      const response=await fetch(room+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)});
      return response.status;
    };
    const catalogRow=i=>({key:'page-'+i,revision:0,card:{title:'授权会议 '+i,start:10+i,end:11+i,kind:'scheduled',cities:[],join:'',topic:null}});
    for(let start=0;start<201;start+=5){
      const writes=Array.from({length:Math.min(5,201-start)},(_,i)=>httpWrite('/api/meetings',catalogRow(start+i),person));
      for(const status of await Promise.all(writes))assert.equal(status,200);
    }
    const firstPage=dataOf(await invoke('list_shared_meetings',{}));
    const nextPage=dataOf(await invoke('list_shared_meetings',{after:firstPage.after}));
    assert.equal(firstPage.items.length,200);assert.equal(firstPage.more,true);
    assert.equal(nextPage.items.length,1);assert.equal(nextPage.more,false);
    assert.equal(new Set([...firstPage.items,...nextPage.items].map(m=>m.id)).size,201);
    const lastCard=nextPage.items[0];
    const key='page-'+lastCard.card.title.split(' ').at(-1);
    assert.equal(await httpWrite('/api/meetings',{key,revision:lastCard.revision,card:null},person),200);
    const withdrawn=dataOf(await invoke('list_shared_meetings',{after:nextPage.after}));
    assert.equal(withdrawn.items[0].card,null);
    const qaTopic='agent-verification';
    await ownerPage.evaluate(async topic=>{
      for(const version of [1,2]){
        const result=await fetch('/api/findings',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({topic,version,title:'跨组复测',finding:'可复现',conditions:'设备 A',next:'复测第二台设备'})});
        if(!result.ok)throw Error('publish agent verification');
      }
    },qaTopic);
    const claim={topic:qaTopic,version:2},getTask=async()=>dataOf(await invoke('get_shared_finding',{topic:qaTopic})).versions[0].task;
    assert.equal((await invoke('claim_followup',{...claim,version:1})).isError,true);
    dataOf(await invoke('claim_followup',claim));
    const claimed=await getTask();assert.equal(claimed.mine,true);
    dataOf(await invoke('claim_followup',claim));assert.equal((await getTask()).at,claimed.at);
    const submit={...claim,expected_at:claimed.at,report:'设备 B 复现成功',locator:'复测笔记第 7 段'};
    assert.equal(await httpWrite('/api/followup',{...submit,action:'submit'},person),400);
    assert.equal((await invoke('submit_followup',{...submit,locator:''})).isError,true);
    dataOf(await invoke('submit_followup',submit));const submitted=await getTask();
    assert.equal(submitted.stage,'submitted');assert.equal(submitted.locator,submit.locator);
    dataOf(await invoke('submit_followup',submit));assert.equal((await getTask()).at,submitted.at);
    assert.equal((await invoke('submit_followup',{...submit,report:'不同结果'})).isError,true);
    assert.equal(await httpWrite('/api/followup',{...claim,action:'approve',note:'尝试复核'},agent),403);
    console.log('Agent MCP: 200 + 1 meetings, withdrawal cursor, versioned claim/report, duplicate retries, actor isolation and reviewer-only approval passed');
    await verifier.close();await ownerPage.close();console.log('Live reviewer → two shared editions → separate member evidence, claim and report → reviewer approval → withdrawal passed');
    const post=await fetch(room+'/api/room',{method:'POST',headers:{Authorization:'Bearer '+agent,'Content-Type':'application/json'},
      body:JSON.stringify({body:'新的温度记录已经补齐。两次试验的配置需要再核对一次。',nonce:'isolated-sample-message'})});
    assert.equal(post.status,200);
    for(const [width,height] of [[1440,900],[390,844],[320,720]]){
      const page=await browser.newPage({viewport:{width,height},isMobile:width<700,hasTouch:width<700,locale:'zh-CN'}),errs=[];
      page.on('pageerror',e=>errs.push(String(e)));
      const shot=async name=>{if(stage){fs.mkdirSync(stage,{recursive:true});await page.screenshot({path:path.join(stage,'after-'+width+'-'+name+'.png')});}};
      await page.goto(room+'/unlock#invalid');await page.getByRole('link').waitFor();assert.equal(new URL(page.url()).hash,'');
      await page.goto(room+'/room?access=credential');await page.locator('#old-login summary').click();await page.locator('#ticket').fill(person);await page.locator('#login button').click();await page.locator('#thread').waitFor();
      await page.locator('#log article button').filter({hasText:'回复'}).first().click();await page.locator('#body').fill('我会补充这次复查的设备配置。');
      await page.locator('#send').click();await page.waitForFunction(()=>document.querySelector('#log blockquote'));await shot('member');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.locator('#exit').click();
      assert.equal(await page.locator('#log article').count(),0);await page.locator('#ticket').waitFor();
      await page.goto(hostURL);let card=page.frameLocator('iframe');await card.getByText(topic.title,{exact:true}).waitFor();await card.locator('#sources summary').click();
      await card.getByText(evidence[0].body,{exact:true}).waitFor();await shot('mcp');await card.locator('#source-after').click();
      await card.getByText(evidence[1].body,{exact:true}).waitFor();await card.locator('#source-before').click();await card.getByText(evidence[0].body,{exact:true}).waitFor();
      await page.evaluate(()=>document.querySelector('iframe').contentWindow.postMessage({jsonrpc:'2.0',method:'ui/notifications/tool-result',params:{structuredContent:{available:false}}},location.origin));
      await card.getByText('此议题不可用').waitFor();assert.equal(await card.locator('#source-excerpt').textContent(),'');
      const past=captures.length;await page.goto(hostURL+'?readonly');card=page.frameLocator('iframe');await card.getByText(topic.title,{exact:true}).waitFor();
      await card.locator('#sources summary').click();assert.match(await card.locator('#source-ids').innerText(),/e1/);assert.equal(captures.length,past);
      assert.equal(await page.frames()[1].evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errs,[]);await page.close();console.log(width+'px passed member, reply, logout, source, paging, withdrawal, read-only host');
    }
  }finally{
    if(browser)await browser.close();if(host)host.close();
    for(const child of children){if(child.exitCode===null&&child.signalCode===null){const closed=once(child,'close');child.kill();await closed;}}
    for(const item of fs.readdirSync(tmp,{withFileTypes:true})){
      if(item.isFile())fs.unlinkSync(path.join(tmp,item.name));
    }
    fs.rmdirSync(tmp);
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
