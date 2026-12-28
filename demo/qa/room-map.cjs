const {chromium}=require('playwright-core'),{spawn,execFileSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const cwd=path.resolve(__dirname,'../..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wa-room-map-'));
 const env={...process.env,OM_MEMBERSHIP_MODE:'local',OM_ROOM_DB:path.join(tmp,'room.sqlite3'),OM_ORG_ID:'isolated-qa',OM_ORG_NAME:'隔离组织'};
 for(const k of Object.keys(env))if(/^OM_(FEISHU|TENCENT)_/.test(k))delete env[k];
 const grant=JSON.parse(execFileSync('python',['demo/qa/legacy/grants.py','issue','--kind','agent','--name','测试 Agent'],{cwd,env,windowsHide:true,encoding:'utf8'}));
 const server=spawn('python',['demo/qa/legacy/fixture.py','--port','0'],{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 let browser;
 try{
   const owner=await new Promise((resolve,reject)=>{let output='';const timeout=setTimeout(()=>reject(Error('loopback start timeout')),10000);
     server.stdout.on('data',d=>{output+=d.toString();const match=output.match(/http:\/\/127\.0\.0\.1:\d+\/unlock#[^\s]+\s/);if(match){clearTimeout(timeout);resolve(match[0].trim());}});server.once('error',reject);});
   const base=new URL(owner).origin;
   browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
   const page=await browser.newPage();await page.goto(owner);await page.waitForURL('**/#map');
   assert.equal(await page.locator('#recipient').inputValue(),'private');
   const post=await fetch(base+'/api/room',{method:'POST',headers:{Authorization:'Bearer '+grant.token,'Content-Type':'application/json'},body:JSON.stringify({body:'讨论室的最新观测\n地点：深圳',nonce:'isolated-map-001'})});
   assert.equal(post.status,200);
   await page.waitForFunction(()=>atlasIndexForScope().rows.some(m=>m.entryType==='room-note'&&m.cities.includes('shenzhen')),{},{timeout:10000});
   await page.locator('#map-query').fill('最新观测');await page.locator('#found-items [data-kind=room-note]').click();
   await page.locator('#panel [data-act=archive-source]').click();
   assert.match(await page.locator('#panel blockquote').innerText(),/地点：深圳/);
   assert.equal(await page.locator('#recipient').inputValue(),'private');
   assert.equal((await fetch(base+'/api/room')).status,403);
   console.log('Isolated SQLite room + real loopback HTTP: authorized Agent post appeared on map without opening the room; source, scope and anonymous denial passed.');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});

