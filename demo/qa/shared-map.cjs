// Use an isolated supplier feed. Identity, HTTP, publication, map reads and reviews use the local service.
const {chromium}=require('playwright-core');
const {spawn,execFileSync}=require('node:child_process'),{once}=require('node:events');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const cwd=path.resolve(__dirname,'../..');
async function measureCatalog(makePage,login,grant,env,save){
  // Seed the isolated SQLite fixture in bulk; all measured reads use the member HTTP endpoint.
  const seed=[
    'import sqlite3,os,json,time',
    'db=sqlite3.connect(os.environ["OM_ROOM_DB"]); now=int((time.time()-1577836800)//60)+480',
    'org=os.environ["OM_ORG_ID"]; revision=db.execute("SELECT MAX(revision) FROM meeting_cards WHERE org=?",(org,)).fetchone()[0]',
    'cities=["shenzhen","london","berlin","seoul","sf","nairobi","singapore","boston"]',
    'def rows():',
    ' for i in range(100000):',
    '  start=now-i%90*1440-i%60',
    '  card=dict(title="规模复查 "+str(i),start=start,end=start+30,kind="scheduled",cities=[cities[i%8],cities[(i+1)%8]],join="",topic=None)',
    '  yield (org,"qa-seeder",str(i),revision+i+1,now,json.dumps(card,ensure_ascii=False),now)',
    'db.executemany("INSERT INTO meeting_cards(org,actor,source_key,revision,published,card,seen) VALUES(?,?,?,?,?,?,?)",rows());db.commit()'
  ].join('\n');
  execFileSync('python',['-c',seed],{cwd,env,windowsHide:true});
  const report=[];
  for(const [width,height] of [[1440,900],[390,844]]){
    const page=await makePage(width,height);let requests=0;
    page.on('request',r=>{if(new URL(r.url()).pathname==='/api/meetings')requests++;});
    await login(page,grant,'/map');
    const frame=page.frames().find(f=>f.url().includes('/member-atlas'))||await page.waitForEvent('framenavigated',f=>f.url().includes('/member-atlas'));
    await frame.waitForFunction(()=>typeof catalogAvailable!=='undefined'&&catalogAvailable,null,{timeout:120000});
    const stats=await frame.evaluate(()=>{
      return {records:meetings().length,visibleNodes:document.querySelectorAll('#atlas [data-hit]').length,
        marks:document.querySelectorAll('#time-wrap .mark').length,dayButtons:document.querySelectorAll('#day-points [data-day]').length,
        frameLoadMs:Math.round(performance.now())};
    });
    assert.equal(stats.records,100001);assert.ok(stats.visibleNodes<350);
    const initialRequests=requests;const field=frame.locator('#map-query');const t=Date.now();await field.fill('规模复查 99999');
    await frame.locator('#found-items [data-kind=meeting]').click();await frame.getByRole('heading',{name:'规模复查 99999'}).waitFor();
    const searchToPreviewMs=Date.now()-t;await frame.locator('[data-act=close]').click();
    await save(page,'成员地图十万条-'+width);
    report.push({width,...stats,initialRequests,searchToPreviewMs});await page.close();
  }
  console.log(JSON.stringify(report));
  if(process.env.WA_SCREENSHOT_DIR)fs.writeFileSync(path.join(process.env.WA_SCREENSHOT_DIR,'成员地图规模.json'),JSON.stringify(report,null,2)+'\n');
}
async function run(){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-shared-map-'));
  const env={...process.env,PYTHONUTF8:'1',OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(tmp,'room.sqlite'),OM_ORG_ID:'map-qa',
    OM_ORG_NAME:'联合研究组',OM_TOPIC:'冷启动的复现条件',OM_KEYWORDS:'冷启动'};
  for(const key of Object.keys(env))if(/^OM_(FEISHU|TENCENT)_/.test(key))delete env[key];
  const cli=args=>execFileSync('python',['demo/qa/legacy/grants.py',...args],{cwd,env,encoding:'utf8',windowsHide:true});
  const grant=name=>JSON.parse(cli(['issue','--kind','person','--name',name]));
  const first=grant('林'),second=grant('周');
  const host=spawn('python',['demo/qa/legacy/fixture.py','--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let browser;
  try{
    const unlock=await new Promise((ok,bad)=>{
      const timer=setTimeout(()=>bad(Error('server startup timeout')),10000);let log='';
      host.stdout.on('data',buf=>{log+=buf;const match=log.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#\S+/);if(match){clearTimeout(timer);ok(match[0]);}});
    });
    const base=new URL(unlock).origin,recordTitle='冷启动会议记录',meetingKey='tx-map-11',at=new Date().toISOString();
    const events=[
      {id:'record1',meetingId:meetingKey,meetingTitle:recordTitle,name:'冷启动会议摘记',provider:'tencent',location:'深圳、伦敦',locator:'录制第 3 分钟',body:'冷启动通过。未公开的内部原文。'},
      {id:'msg1',name:'研究群复测',provider:'feishu',locator:'研究群消息 11',body:'冷启动卡住了。未公开的实验批次。'}
    ].map(e=>({...e,at,version:'1',origin:'live'}));
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
    const errors=[];const makePage=async(width,height)=>{
      const p=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600,locale:'zh-CN'});
      p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));return p;
    };
    const owner=await makePage(1440,900);
    await owner.route('**/api/feed',r=>r.fulfill({json:{status:{feishu:'原厂读取成功',tencent:'原厂读取成功'},events}}));
    await owner.goto(unlock);await owner.waitForURL('**/#map');
    await owner.locator('#map-query').fill(recordTitle);await owner.locator('#found-items [data-kind=meeting]').click();
    await owner.locator('[data-act=meeting]').filter({hasText:'查看会议详情'}).click();
    await owner.locator('.catalog-share summary').click();await owner.locator('[data-act=catalog-publish]').click();
    await owner.locator('.catalog-share summary').filter({hasText:'已共享'}).waitFor();
    const memberURL=await owner.locator('.catalog-share a[href^="/map?meeting="]').getAttribute('href');
    await owner.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.copiedMeeting=value;}}}));
    const copyLink=owner.getByRole('button',{name:'复制成员会议链接',includeHidden:true});
    await copyLink.evaluate(b=>{for(let p=b.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
    await copyLink.click();assert.equal(await owner.evaluate(()=>window.copiedMeeting),base+memberURL);
    await owner.goto(base+'/#inbox/review');await owner.getByText('候选反例 · 研究群复测',{exact:true}).first().click();
    await owner.locator('#publish-form [name=summary]').fill('当前条件下已有一次冷启动失败。');
    await owner.locator('#publish-form [name=conditions]').fill('同一设备断电后重启。');
    await owner.locator('#publish-form button.primary').click();
    await owner.goto(base+'/#publish-summary/research');
    const excerpts=['冷启动通过。','冷启动卡住了。'];
    for(const [i,name] of ['冷启动会议摘记','研究群复测'].entries()){
      const src=owner.locator('#share-edition details').filter({has:owner.locator('summary',{hasText:new RegExp('^'+name+'$')})});
      await src.locator('summary').click();await src.locator('textarea').fill(excerpts[i]);await src.locator('input').check();
    }
    await owner.locator('[data-act=confirm-share]').click();await owner.locator('#shared-list .delta').waitFor();
    async function login(p,g,url){const entry=new URL(url,base);entry.searchParams.set('access','credential');await p.goto(entry.href);await p.locator('#old-login summary').click();await p.locator('#ticket').fill(g.token);await p.locator('#login button').click();await p.locator('#member-map-viewport iframe').waitFor();}
    const a=await makePage(1440,900),b=await makePage(390,844);
    await login(a,first,'/map');await login(b,second,memberURL);
    const map=p=>p.frameLocator('#member-map-viewport iframe');
    await map(b).getByRole('heading',{name:recordTitle}).waitFor();
    await map(b).getByRole('button',{name:'查看议题与共享证据'}).click();
    await b.getByText('录制第 3 分钟',{exact:false}).waitFor();
    for(const excerpt of excerpts)await b.getByText(excerpt,{exact:true}).waitFor();
    assert.ok(!(await b.locator('#shared').innerText()).includes('未公开'));
    await b.getByRole('button',{name:'认领验证'}).click();await b.getByLabel('验证结果',{exact:true}).fill('已复测同一设备。');
    await b.getByLabel('报告出处或定位').fill('复测日志第 8 行');await b.getByRole('button',{name:'提交给组织复核'}).click();
    await b.getByText(/验证 · 待复核/).waitFor();
    await owner.locator('.finding-detail>summary').click();await owner.getByLabel('复核意见').fill('现场记录和条件一致');
    await owner.getByLabel('确认后如何处理本版判断').selectOption('revise');
    await owner.getByRole('button',{name:'确认验证结果'}).click();await owner.getByText(/验证 · 已复核/).waitFor();
    await b.getByRole('button',{name:'刷新验证状态'}).click();await b.getByText(/验证 · 已复核/).waitFor();
    const capture=async(p,name)=>{if(process.env.WA_SCREENSHOT_DIR){fs.mkdirSync(process.env.WA_SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.WA_SCREENSHOT_DIR,name+'.png')});}};
    await capture(b,'手机-共享证据与验证');await b.locator('#enter-map').click();
    const m=map(a);await m.locator('#map-add summary').click();await m.locator('[data-add=create]').click();
    const follow='复测对齐会';await m.locator('[name=title]').fill(follow);
    await m.locator('[name=invitation]').fill('地点：深圳、伦敦\nhttps://example.org/internal-invite');await m.locator('#create-form button.primary').click();
    await m.getByRole('heading',{name:follow}).waitFor();await capture(a,'桌面-成员会议');
    await map(b).locator('[data-act=close]').click();await map(b).locator('#map-query').fill(follow);
    await map(b).locator('#found-items [data-kind=meeting]').click();await map(b).getByRole('heading',{name:follow}).waitFor();
    assert.equal(await map(b).locator('a[href*="internal-invite"]').count(),0);
    await capture(b,'手机-成员会议');await m.getByRole('button',{name:'撤下我的卡片'}).click();
    await map(b).getByRole('heading',{name:'此会议不可见'}).waitFor();
    await map(b).locator('[data-act=close]').click();
    await m.locator('#menu').click();await a.locator('#body').fill('复测现场已补充\n地点：深圳');await a.locator('#send').click();
    await map(b).locator('#map-query').fill('复测现场');await map(b).locator('#found-items [data-kind=room-note]').click();
    await map(b).getByRole('button',{name:'在讨论室查看与回复'}).click();
    await b.locator('#log [data-message]').filter({hasText:'复测现场已补充'}).waitFor();
    await b.locator('#log [data-message]').filter({hasText:'复测现场已补充'}).first().getByRole('button',{name:'提议复核'}).click();
    await b.locator('#body').fill('请核对现场设备编号');await b.locator('#send').click();
    await b.locator('#log article').filter({hasText:'请核对现场设备编号'}).getByText(/提议复核 · /).waitFor();
    await b.locator('#enter-map').click();await map(b).locator('#map-query').fill('冷启动的复现条件');
    await map(b).locator('#found-items [data-kind=topic]').click();await b.getByText('冷启动通过。',{exact:true}).waitFor();
    await b.locator('#enter-map').click();
    assert.equal((await fetch(base+'/api/meetings')).status,403);
    const data=await (await fetch(base+'/api/meetings',{headers:{Authorization:'Bearer '+second.token}})).json();
    assert.ok(!JSON.stringify(data).includes('internal-invite'));assert.ok(!JSON.stringify(data).includes('未公开'));
    assert.ok(data.items.every(row=>!row.key));assert.equal(data.items.filter(r=>r.card).length,1);
    await owner.getByLabel('新版判断',{exact:true}).fill('仅在已复测的设备上通过。');
    await owner.getByRole('button',{name:'保存审核草稿'}).click();
    const editionPath=base+'/api/finding?topic='+encodeURIComponent(await owner.locator('[data-shared-topic]').first().getAttribute('data-shared-topic'));
    const memberEdition=async()=>await (await fetch(editionPath,{headers:{Authorization:'Bearer '+first.token}})).json();
    await owner.waitForFunction(()=>document.querySelector('.finding-detail button')&&!Array.from(document.querySelectorAll('.finding-detail button')).some(b=>b.disabled));
    assert.ok(!JSON.stringify(await memberEdition()).includes('仅在已复测的设备上通过'));
    await owner.getByRole('button',{name:'确认共享新版本'}).click();
    await owner.getByRole('button',{name:/查看 v\d+ 的验证报告/}).waitFor();
    const {versions:history}=await memberEdition();
    assert.equal(history[0].verification_from,history[1].version);
    assert.equal(history[0].finding,'仅在已复测的设备上通过。');
    assert.equal(history[0].evidence[0].locator,'复测日志第 8 行');
    await owner.getByRole('button',{name:/查看 v\d+ 的验证报告/}).click();
    await owner.getByRole('button',{name:'查看验证后的 v'+history[0].version}).waitFor();
    cli(['revoke',second.grant_id]);await b.locator('#ticket').waitFor();assert.equal(await b.locator('iframe').count(),0);
    await owner.goto(base+'/#new-topic');
    await owner.locator('#topic-form [name=title]').fill('异地复测对照');
    await owner.locator('#topic-form [name=task]').fill('核对现场报告');await owner.locator('#topic-form button.primary').click();
    const topic=await owner.evaluate(()=>{
      const topic=page().id;
      for(const [locator,body] of [['A-12','旧版独立测量'],['C-99','仅在工作区保留'],['B-09','新版独立测量']]){
        const row=newDraft({topic,sourceOrg:'lab',kind:'实验报告',name:locator,locator,body,conditions:'同条件',relation:'验证'});
        if(!reviewDraft(row,body,'补入新测量'))throw Error('发布失败');
      }
      return topic;
    });
    await owner.goto(base+'/#publish-summary/'+topic);
    const options=owner.locator('#share-edition details');
    assert.equal(await options.count(),3);assert.equal(await options.locator('input:checked').count(),0);
    for(const name of ['A-12','B-09']){
      const choice=options.filter({has:owner.getByText(name,{exact:true}).first()});
      await choice.locator('summary').click();await choice.locator('input').check();
    }
    await owner.locator('[data-act=confirm-share]').click();await owner.locator('#shared-list [data-shared-topic="'+topic+'"]').waitFor();
    const finding=await (await fetch(base+'/api/finding?topic='+topic,{headers:{Authorization:'Bearer '+first.token}})).json();
    assert.equal(finding.versions[0].version,3);
    assert.deepEqual(finding.versions[0].evidence.map(s=>s.locator).sort(),['A-12','B-09']);assert.ok(!JSON.stringify(finding).includes('C-99'));
    await owner.goto(base+'/#shared/'+topic+'@3');
    const manage=owner.locator('#shared-list details').filter({has:owner.locator(':scope > summary',{hasText:'管理这段摘录'})}).first();
    await manage.locator('summary').click();
    await manage.getByRole('button',{name:'确认撤下这段摘录'}).click();
    await owner.locator('#shared-list').getByText('本版已撤下这段共享摘录',{exact:true}).waitFor();
    const updated=await (await fetch(base+'/api/finding?topic='+topic,{headers:{Authorization:'Bearer '+first.token}})).json();
    assert.equal(updated.versions[0].version,3);
    assert.deepEqual(updated.versions[0].evidence[0],{name:'本版已撤下这段共享摘录',locator:'',excerpt:'',share_status:'withheld'});
    assert.deepEqual(updated.versions[0].evidence[1],finding.versions[0].evidence[1]);
    if(process.argv.includes('--scale')){
      await a.close();await b.close();await owner.close();await measureCatalog(makePage,login,first,env,capture);
    }
    assert.deepEqual(errors,[]);console.log('Two isolated member sessions: authenticated map, deep link to two selected source excerpts, verification and approval, cross-member creation and withdrawal, private link omission, and revocation passed.');
  }finally{
    if(browser)await browser.close();if(host.exitCode===null&&host.signalCode===null){const done=once(host,'close');host.kill();await done;}
    for(const f of fs.readdirSync(tmp))fs.unlinkSync(path.join(tmp,f));fs.rmdirSync(tmp);
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
