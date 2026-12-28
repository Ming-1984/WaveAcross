// Uses isolated local workspaces and never posts to an external service.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict');
const dir=process.env.WAVEACROSS_QA_OUTPUT||path.resolve(__dirname,'../../规划/地图规模复查');
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    for(const [device,width,height] of [['desktop',1440,900],['mobile',390,844]]){
      const p=await b.newPage({viewport:{width,height},isMobile:device==='mobile',hasTouch:device==='mobile'});
      const errors=[];p.on('pageerror',e=>errors.push(String(e)));
      await p.goto(pathToFileURL(process.env.WAVEACROSS_QA_HTML||path.resolve(__dirname,'../index.html')).href+'?workspace=1');await p.evaluate(()=>restoreAtlasArchive());
      const now=new Date(Date.now()-900000).toISOString();
      const records=[{id:'s1',title:'开源社区 · 研究周会',location:'深圳 / 东京 / 新加坡',startAt:now,source:'社区日历'},
        {id:'s2',title:'异地验证提供了新条件',kind:'message',sentAt:now,body:'地点：深圳\n第二次复测保留了原始条件。',source:'研究群'},
        {id:'s3',title:'实验结果及复查范围',kind:'material',publishedAt:now,body:'还需核对设备条件。',source:'研究记录'},
        {id:'s4',title:'野外观测记录',kind:'material',publishedAt:now,geo:{longitude:-139.93762,latitude:-49.23467},source:'野外记录'}];
      const upload=async rows=>{
        await p.evaluate(()=>navigate('bulk-import'));
        await p.locator('[name=file]').setInputFiles({name:'isolated.jsonl',mimeType:'text/plain',buffer:Buffer.from(rows.map(r=>JSON.stringify(r)).join('\n'))});
        await p.locator('#bulk-import-form button[type=submit]').click();await p.getByRole('status').filter({hasText:'已处理'}).waitFor();
        await p.evaluate(()=>navigate('map'));
      };
      await upload(records);await p.reload();
      await p.waitForFunction(()=>archiveRows.length===4);
      const distribution=await p.evaluate(()=>({meetings:meetings().length,activity:atlasIndexForScope().rows.length,unknown:unknownPlaces(atlasItemsInRange()).length}));
      assert.deepEqual(distribution,{meetings:1,activity:4,unknown:1});
      const source=await p.evaluate(()=>atlasIndexForScope().rows.find(r=>r.title==='野外观测记录'));assert.ok(source.cities[0].startsWith('area-'));
      await p.locator('#map-query').fill('第二次复测');await p.locator('#found-items [data-item]').filter({hasText:'异地验证'}).click();
      assert.ok(await p.locator('#panel').getByText('原消息时间',{exact:false}).first().isVisible());
      await p.locator('#panel [data-act=archive-source]').click();await p.getByText('第二次复测保留了原始条件。',{exact:false}).last().waitFor();
      const answer=await p.evaluate(()=>responseFor({...interpret('异地验证提供了新条件'),question:'原文'}));assert.match(answer,/第二次复测/);
      await p.locator('#panel [data-act=locate-source]').click();await p.waitForFunction(()=>page()?.type==='activity');
      await p.evaluate(()=>navigate('map'));await p.locator('#map-query').fill('社区');
      await p.locator('#found-items [data-kind=meeting]').waitFor();
      await p.screenshot({path:path.join(dir,device+'-search.png')});
      await p.locator('#found-items [data-kind=meeting]').click();await p.waitForFunction(()=>page()?.type==='preview');
      await p.screenshot({path:path.join(dir,device+'-preview.png')});
      await p.locator('#panel [data-act=discuss]').click();
      await p.waitForFunction(()=>contextRef?.type==='meeting'&&refObject(contextRef)?.title==='开源社区 · 研究周会');
      await p.locator('#fold-chat').click();
      await upload([{id:'s2',source:'研究群',deleted:true,updatedAt:new Date().toISOString()}]);
      const revoked=await p.evaluate(()=>atlasIndexForScope().rows.some(x=>x.title==='异地验证提供了新条件')||!!refObject({type:'archive-source',id:'archive-'+JSON.stringify(['lab','研究群','s2'])}));
      assert.equal(revoked,false);assert.deepEqual(errors,[]);
      console.log(device+' source file → map → search → preview → source → map; withdrawals and approximate coordinates passed');
      await p.close();
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

