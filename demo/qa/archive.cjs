/* Real DOM file import and browser restart, using an isolated temporary Chrome profile. */
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..');
const url=pathToFileURL(process.env.WAVEACROSS_QA_HTML||path.join(root,'demo/index.html')).href;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'waveacross-file-qa-'));
const timings={},options={headless:true,locale:'zh-CN',executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'};
let context;
async function start(legacy=false){
  context=await chromium.launchPersistentContext(profile,options);
  const page=context.pages()[0];
  if(legacy){
    const fixture=url+'?legacy';
    await page.route(fixture,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await page.goto(fixture);
    await page.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('openminutes.workspace.v03.files',1);
      req.onerror=()=>reject(req.error);
      req.onupgradeneeded=()=>{
        const store=req.result.createObjectStore('blocks',{keyPath:'key'});
        store.createIndex('organization','org');
        // A separate, unjoined organization in this temporary profile exercises the v1 upgrade.
        store.put({key:'legacy/1',org:'legacy',entries:[
          {key:'timed',revision:null,row:{start:500,end:501,pub:450,timeSource:'来源会议开始'}},
          {key:'untimed',revision:null,row:{start:600,end:601,pub:600,timeSource:'首次收录时间'}},
          {key:'withdrawn',revision:null,row:null}]});
      };
      req.onsuccess=()=>{req.result.close();resolve();};
    }));
  }
  await page.goto(url+'?workspace=1#map');
  await page.waitForFunction(()=>typeof importAtlasFile==='function');
  return page;
}
async function fileImport(page,records,org){
  await page.evaluate(()=>navigate('bulk-import'));
  const form=page.locator('#bulk-import-form');
  await form.locator('select').selectOption(org);
  await form.locator('[type=file]').setInputFiles({name:'export.jsonl',mimeType:'application/x-ndjson',buffer:Buffer.from(records)});
  const started=Date.now();
  await form.locator('[type=submit]').click();
  await page.waitForFunction(()=>{
    const form=document.querySelector('#bulk-import-form');
    return form&&!form.dataset.pending&&form.querySelector('[role=status]').textContent.trim();
  },null,{timeout:150000});
  return {ms:Date.now()-started,text:await form.locator('[role=status]').innerText()};
}
async function run(){
  let page=await start(true);
  const migrated=await page.evaluate(async()=>{
    const db=await openArchiveDatabase();
    return (await archiveRequest(db.transaction(archiveStore).objectStore(archiveStore).get('legacy/1'))).entries.map(e=>e.row);
  });
  assert.equal(migrated[0].start,500);assert.equal(migrated[1].firstSeenAt,600);
  assert.ok(migrated[0].pub>600&&migrated[0].pub===migrated[0].firstSeenAt);
  assert.equal(migrated[1].pub,migrated[0].pub);assert.equal(migrated[2],null);
  await page.evaluate(()=>navigate('new-org'));
  await page.locator('#new-org-form [name=name]').fill('隔离验收组织');
  await page.locator('#new-org-form [type=submit]').click();
  const second=await page.evaluate(()=>state.org);
  assert.match(second,/^org-/);
  await page.evaluate(()=>setOrganization('all'));
  const base=new Date(Date.now()-3600*1000).toISOString();
  const rows=[];
  for(let i=0;i<100000;i++){
    rows.push(JSON.stringify({id:'m-'+i,title:'隔离导入 '+i,source:'file-qa',startAt:base,location:i%10?'Shanghai':'',updatedAt:base}));
  }
  const payload=rows.join('\n'), first=await fileImport(page,payload,'lab');
  assert.match(first.text,/100,000 次/);timings.first100kMs=first.ms;
  const repeat=await fileImport(page,payload,'lab');assert.match(repeat.text,/撤回 0 次/);timings.repeat100kMs=repeat.ms;
  const clock=await page.evaluate(()=>{
    const row=archiveRows.find(m=>m.title==='隔离导入 8');
    const originalNow=Date.now.bind(Date);
    Date.now=()=>originalNow()+120000;
    refreshClock();
    return {start:row.start,first:row.firstSeenAt,pub:row.pub};
  });
  assert.ok(clock.first>clock.start);assert.equal(clock.pub,clock.first);
  const bad=await fileImport(page,JSON.stringify({id:'rollback',title:'不得落盘'})+'\n{', 'lab');
  assert.match(bad.text,/第 2 行/);
  const small=(title,extra={})=>JSON.stringify({id:'m-8',source:'file-qa',title,...extra});
  const rev=new Date(Date.now()).toISOString();
  await fileImport(page,small('新标题',{updatedAt:rev,startAt:base,location:'北京'}),'lab');
  await fileImport(page,small('旧标题',{updatedAt:base,startAt:base}),'lab');
  const revisionClock=await page.evaluate(()=>{
    const row=archiveRows.find(m=>m.title==='新标题');
    const prev={day:state.day,t:state.t,timeView:state.timeView,span:state.span,selected:state.selected};
    Object.assign(state,{day:dayOf(row.pub),span:7,t:row.firstSeenAt,timeView:'replay',selected:row.id});
    const early=atlasItemsInRange().some(m=>m.id===row.id);
    state.t=row.pub;const current=atlasItemsInRange().some(m=>m.id===row.id);
    Object.assign(state,prev);
    return {early,current,first:row.firstSeenAt,pub:row.pub,start:row.start};
  });
  assert.equal(revisionClock.start,clock.start);assert.equal(revisionClock.first,clock.first);
  assert.ok(revisionClock.pub>clock.first);assert.equal(revisionClock.early,false);assert.equal(revisionClock.current,true);
  await fileImport(page,small('隔离组织内相同外部 ID',{createdAt:base}),second);
  const noTime=JSON.stringify({id:'unknown-time',title:'只有收录时间'});
  await fileImport(page,noTime,'lab');
  const known=await page.evaluate(()=>archiveRows.find(m=>m.title==='只有收录时间').start);
  assert.match((await fileImport(page,noTime,'lab')).text,/撤回 0 次/);
  const stateBefore=await page.evaluate(second=>{
    state.org='lab';const lab=atlasIndexForScope().rows,labCount=lab.length;
    state.org=second;const right=atlasIndexForScope().rows;
    return {labCount,rightCount:right.length,rightTitle:right[0].title,old:lab.some(m=>m.title==='旧标题'),
      updated:lab.find(m=>m.title==='新标题')?.cities.length,invalid:lab.some(m=>m.title==='不得落盘'),
      noTime:lab.find(m=>m.title==='只有收录时间')?.timeSource};
  },second);
  assert.deepEqual(stateBefore,{labCount:100001,rightCount:1,rightTitle:'隔离组织内相同外部 ID',old:false,updated:1,invalid:false,noTime:'首次收录时间'});
  await page.evaluate(()=>setOrganization('all'));
  const removal=small('',{deleted:true,updatedAt:new Date(Date.parse(rev)+1000).toISOString()});
  assert.match((await fileImport(page,removal,'lab')).text,/撤回 1 次/);
  assert.match((await fileImport(page,small('已撤回的旧标题',{updatedAt:base,startAt:base}),'lab')).text,/撤回 0 次/);
  await context.close();context=null;
  const reopen=Date.now();page=await start();
  await page.waitForFunction(()=>archiveRows.length===100001,null,{timeout:120000});
  timings.restart100kMs=Date.now()-reopen;
  const counts=await page.evaluate(second=>{
    state.org='lab';const lab=atlasIndexForScope().rows;
    state.org=second;const other=atlasIndexForScope().rows;
    return {lab:lab.length,other:other.length,stableTime:lab.find(m=>m.title==='只有收录时间').start,
      otherName:orgs[second],deleted:lab.some(m=>m.title==='新标题'||m.title==='已撤回的旧标题')};
  },second);
  assert.deepEqual(counts,{lab:100000,other:1,stableTime:known,otherName:'隔离验收组织',deleted:false});
  const result={records:100000,bytes:Buffer.byteLength(payload),timings,scopeCounts:[counts.lab,counts.other],
    checks:['file-picker','duplicate-replay','stale-update','versioned-tombstone','atomic-rejection','organization-isolation','source-identity','browser-restart','persistent-local-organization','first-receipt-time','separate-occurrence-and-receipt','revision-replay','legacy-clock-migration']};
  const out=process.env.WAVEACROSS_ARCHIVE_RESULT||path.join(root,'规划','地图规模复查','archive-test.json');
  fs.writeFileSync(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
run().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{
  if(context)await context.close();
  if(path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('waveacross-file-qa-'))fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
});
