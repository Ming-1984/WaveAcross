// Isolated browser exercises the workspace via links, tab stops and forms.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:width===1440?900:844},hasTouch:width<760,locale:'zh-CN'});const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(pathToFileURL(path.resolve(__dirname,'../index.html')).href+'?workspace=1');await page.evaluate(()=>restoreAtlasArchive());
   const targetOrg=await page.evaluate(()=>{
    const org=createLocalOrganization('外部验证组'),t={org:'lab',title:'功耗复测的适用范围',finding:'等待首次发布',task:'比较两个设备',sources:[],keywords:[]};
    local.topics.study=datasets.study=t;
    for(let i=0;i<35;i++)local.meetings.push({id:'win-'+i,title:'合作实验 '+i,org:['lab'],start:NOW+5+i,end:NOW+12+i,pub:NOW-60,cities:['berlin'],planned:['berlin'],platform:'实验室',level:null,scheduledOnly:true,topic:'study'});
    local.meetings.push({...local.meetings[0],id:'foreign',title:'专属研究会议',org:[org],topic:null});
    newDraft({topic:'study',sourceOrg:'lab',name:'低温样本',body:'复测显示温度改变了曲线。',kind:'实验报告',relation:'反例',conditions:'同一温度',locator:'表二'});
    persist();return org;
   });
   await page.locator('#menu').click();
   const gotoSection=async(type)=>{
     if(width<760)await page.locator('#open-work-navigation').click();
     await page.locator('#work-navigation [data-act="'+type+'"]').click();
     await page.waitForFunction(t=>window.location.hash==='#'+t,type);
   };
   if(width<760){await page.locator('#open-work-navigation').click();assert.equal(await page.locator('.work-main').evaluate(e=>e.inert),true);await page.keyboard.press('Escape');assert.equal(await page.locator('#open-work-navigation').evaluate(e=>e===document.activeElement),true);}
   await gotoSection('meetings');const q=page.locator('#library-query');
   assert.equal(await page.locator('#work-navigation a[data-act=map]').count(),0);
   const views=page.locator('.work-views summary');
   await views.click();assert.equal(new URL(page.url()).hash,'#meetings');
   const openMap=page.getByRole('link',{name:'打开会议地图'});
   const bounds=await openMap.boundingBox();assert.ok(bounds.x>=0 && bounds.x+bounds.width<=width);
   await page.keyboard.press('Escape');assert.equal(await openMap.isVisible(),false);
   await views.click();await openMap.click();assert.equal(new URL(page.url()).hash,'#map');
   await page.goBack();await q.waitFor();
   await q.fill('同页保留');const before=await q.elementHandle();
   await gotoSection('meetings');assert.ok(await before.evaluate(el=>el.isConnected));
   assert.equal(await q.inputValue(),'同页保留');
   await page.locator('#work-scope').selectOption('lab');await q.fill('专属');assert.match(await page.locator('#library-results').innerText(),/没有/);
   await page.locator('#work-scope').selectOption(targetOrg);await q.fill('专属');assert.equal(await page.locator('#library-results [data-act=meeting]').count(),1);
   await page.locator('#work-scope').selectOption('lab');await q.fill('');
   await page.locator('.library-toolbar [data-id=upcoming]').click();
   assert.equal(await page.locator('#library-results [data-act=meeting]').count(),18);
   await page.locator('[data-turn=directory][data-step="1"]').click();
   assert.equal(await page.locator('#library-results [data-act=meeting]').count(),17);
   const first=await page.locator('.agenda-line').first().getAttribute('data-id');
   await page.locator('.agenda-line').first().click();await page.locator('.meeting-tools summary').click();
   await page.locator('[data-act=rsvp]').click();assert.ok(await page.getByRole('button',{name:'取消预约'}).isVisible());
   const nbox=await page.locator('#notice').boundingBox();assert.ok(nbox.height<100);
   await page.goBack();assert.equal(await page.locator('.agenda-line').first().getAttribute('data-id'),first);
   await gotoSection('personal');await page.locator('.document [data-act=meeting]').first().waitFor();
   await gotoSection('inbox');await page.locator('.library-toolbar [data-id=review]').click();
   await page.locator('.document [data-act=material]').click();await page.locator('#publish-form').waitFor({state:'attached'});
   await gotoSection('settings');await page.locator('.document [data-act=agents]').click();assert.match(await page.locator('#panel h1').innerText(),/Agent/);
   await gotoSection('inbox');await page.locator('.document [data-act=source-add]').click();await page.locator('.document [data-act=ics]').click();
   assert.ok(await page.locator('#ics-form').isVisible());
   assert.deepEqual(errors,[]);console.log(width+' scope switch / search / filters / pager / return position / RSVP / review / settings / import passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

