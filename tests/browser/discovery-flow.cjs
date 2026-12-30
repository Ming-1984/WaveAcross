const {selectMapScope}=require('./map-scope.cjs');
/* Run in a fresh Chromium profile with Playwright Core and CHROME_PATH if needed.
   All memberships, events and delayed network responses in this suite are isolated fixtures. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const file=process.env.WAVEACROSS_QA_HTML||path.resolve(__dirname,'../../apps/web/index.html');
const check=(v,message)=>assert.ok(v,message);
async function layout(browser,width,height,touch){
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,locale:'zh-CN'});
  const page=await context.newPage(),failures=[];
  page.on('pageerror',e=>failures.push(e.message));
  const observe=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:7000});
  const go=async(route)=>{
    await page.evaluate(value=>navigate(value),route);
  };
  try{
    await page.goto(pathToFileURL(file).href+'?workspace=1');
    await page.locator('#map-add summary').click();
    check(await page.locator('#atlas [data-hit]').count()===0,'fresh map must have no borrowed activity');
    await page.locator('[data-add=create]').click();
    const form=page.locator('#create-form');
    assert.equal(await form.locator('[name=day],[name=time],[name=city]').count(),0);
    await form.locator('[name=title]').fill('林地观测启动');
    await form.locator('button.primary').click();
    await observe(()=>local.meetings.some(m=>m.title==='林地观测启动'));
    const created=await page.evaluate(()=>{
      const m=local.meetings.find(m=>m.title==='林地观测启动');
      return {start:m.start,now:NOW,cities:m.cities,source:m.timeSource,point:m.pointEvent};
    });
    assert.ok(Math.abs(created.now-created.start)<=1);
    assert.deepEqual(created.cities,[]);assert.ok(created.source&&created.point);
    await go('map');
    await page.locator('#day-records').click();
    await page.locator('[data-act=atlas-list][data-id=unlocated-day]').click();
    await page.locator('#panel [data-item]').first().click();
    await observe(()=>page()?.type==='preview');
    await page.locator('#panel [data-act=meeting]').click();
    await page.locator('.docbar .work-views summary').click();
    await page.locator('.docbar [data-act=search]').click();
    const query=page.locator('#map-query');
    await query.fill('林地观测启动');await observe(()=>byId('found-items').children.length===1&&byId('found-items').textContent.includes('林地'));
    await query.press('ArrowDown');assert.ok(await query.getAttribute('aria-activedescendant'));
    await query.press('Enter');
    await observe(()=>page()?.type==='preview'&&!byId('map-area').hidden);
    await go('map');
    await page.evaluate(()=>{
      const low={id:'fieldpair',title:'近岸联合测量',org:['lab'],start:NOW-3,end:NOW+5,pub:NOW-5,
        cities:['shenzhen','tokyo'],planned:['shenzhen','tokyo'],platform:'隔离会议',scheduledOnly:true,level:null};
      orgs.field='外业小组';members.lin.orgs.push('field');
      local.meetings.push(low,{...low,id:'foreign',title:'非成员秘稿',org:['forbidden']});
      invalidateAtlas();update();paintOrgChoices();
    });
    check(await page.locator('#atlas path[stroke-dasharray]').count()>0,'pair route');
    await query.fill('非成员秘稿');await observe(()=>byId('found-count').textContent.includes('没有'));
    await query.press('Escape');
    await page.evaluate(()=>{
      const low=getMeeting('fieldpair');
      for(let i=0;i<170;i++)local.meetings.push({...low,id:'dense'+i,title:'聚合实验 '+i,org:i%3?['lab']:['field'],
        cities:i%2?['shenzhen','tokyo','london']:['london'],planned:i%2?['shenzhen','tokyo','london']:['london']});
      invalidateAtlas();update();
    });
    check(await page.locator('#atlas .cluster-count').count()>0,'dense map needs selectable groups');
    await page.locator('#time-views [data-view=replay]').click();
    check(await page.locator('#marks [data-bin]').count()>0,'dense timeline bins');
    await page.locator('#marks [data-bin]').first().focus();await page.keyboard.press('Enter');
    await observe(()=>page()?.type==='atlas-list');check(await page.locator('#panel [data-item]').count()<=18,'bounded drill-down');
    await go('map');await selectMapScope(page,'field');
    await observe(()=>state.org==='field'&&atlasItemsInRange().every(m=>m.org.includes('field')));
    await selectMapScope(page,'all');
    const dock=page.locator('#composer'),before=await dock.boundingBox();
    await page.locator('#expand-chat').click();
    const opened=await dock.boundingBox();
    assert.ok(Math.abs(before.x-opened.x)<1&&Math.abs(before.y-opened.y)<2&&Math.abs(before.width-opened.width)<1,'composer anchor across disclosure');
    const input=page.locator('#utterance'),send=page.locator('#send-chat');
    assert.equal(await input.evaluate(el=>el.tagName),'TEXTAREA');
    await input.fill('研究问题');
    await input.dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true});
    assert.equal(await page.evaluate(()=>privateHistory().length),0);
    await input.press(touch?'Enter':'Shift+Enter');check((await input.inputValue()).includes('\n'),'line break');
    await input.fill('查看会议');
    if(touch)await send.click();else await input.press('Enter');
    await observe(()=>privateHistory().length===1);
    check(await page.locator('#messages [data-go=preview]').count()>0,'query links to real meeting');
    assert.equal(await page.locator('#quick-actions [data-question]').count(),0,'suggestions leave room for the transcript after the first turn');
    await page.evaluate(()=>{
      local.topics.salt=datasets.salt={title:'海水观测',org:'lab',finding:'第二次读数待复核',task:'测量温度',sources:[],keywords:['海水']};
      newDraft({topic:'salt',sourceOrg:'lab',name:'样本乙测量原文',kind:'实验记录',body:'现场测得浓度四十七',conditions:'潮汐时',relation:'补充',locator:'第 3 段'});
    });
    await input.fill('样本乙测量原文');await send.click();
    await observe(()=>byId('messages').querySelector('[data-go=material]')&&byId('messages').textContent.includes('现场测得浓度四十七'));
    await page.evaluate(()=>{local.materials.find(m=>m.name==='样本乙测量原文').withdrawn=true;persist();paintChat();});
    assert.ok(!(await page.locator('#messages').innerText()).includes('现场测得浓度四十七'));
    await input.fill('私人草稿');
    await page.locator('#fold-chat').click();await page.locator('#expand-chat').click();assert.equal(await input.inputValue(),'私人草稿');
    check(await page.locator('#recipient').isHidden()&&await input.isEnabled(),'offline composer only offers the local query');
    assert.equal(await page.locator('#recipient').inputValue(),'private');assert.equal(await input.inputValue(),'私人草稿');
    await selectMapScope(page,'field');
    await observe(()=>byId('utterance').value==='');
    await selectMapScope(page,'all');
    assert.equal(await input.inputValue(),'私人草稿');
    await page.reload();assert.equal(await input.inputValue(),'私人草稿');
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=1,'horizontal overflow '+overflow);
    assert.deepEqual(failures,[]);
    console.log(JSON.stringify({width,height,touch,empty:true,autoTime:true,unknownVenue:true,mapSearch:true,cluster:true,scopeIsolation:true,composer:true,sourceRevocation:true,overflow}));
  }finally{await context.close();}
}
async function slowResponses(browser){
  const ctx=await browser.newContext({viewport:{width:1000,height:820}}),page=await ctx.newPage(),requests=[],postNonces=[];
  const base='http://127.0.0.1:49166',json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  let release,releaseRoom,roomAttempts=0,findings=[{topic:'model',version:1,title:'组织判断甲'}];
  const gate=new Promise(resolve=>{release=resolve;}),roomGate=new Promise(resolve=>{releaseRoom=resolve;});
  await page.addInitScript(()=>{window.OPENMINUTES_INSTANCE={scope:'qa-interaction',organization:'隔离组织',operator:'验收者',topicConfigured:false};});
  await page.route(base+'/**',async route=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:fs.readFileSync(file)});
    if(u.pathname==='/api/ask'){
      const {question}=route.request().postDataJSON();requests.push(question);await gate;
      if(question==='模拟查询失败'&&requests.filter(q=>q===question).length===1)return json(route,{},503);
      return json(route,{mode:'retrieval',answer:question==='确认最新依据'?'来源对应的回复':'本次检索已返回',refs:question==='确认最新依据'?findings:[]});
    }
    if(u.pathname==='/api/findings')return json(route,{items:findings});
    if(u.pathname==='/api/feed')return json(route,{status:{tencent:'尚未授权',feishu:'尚未授权'},events:[]});
    if(u.pathname==='/api/room'&&route.request().method()==='POST'){
      roomAttempts++;postNonces.push(route.request().postDataJSON().nonce);
      if(roomAttempts===1){await roomGate;return json(route,{},503);}
      return json(route,{id:18});
    }
    return json(route,{items:[]});
  });
  try{
    await page.goto(base+'/');
    const sel=page.locator('#recipient'),box=page.locator('#utterance'),send=page.locator('#send-chat');
    await sel.selectOption('shelf');await box.fill('确认最新依据');await send.click();
    await page.waitForFunction(()=>byId('composer').getAttribute('aria-busy')==='true');
    await page.evaluate(()=>sendQuestion('确认最新依据'));assert.equal(requests.length,1);
    await sel.selectOption('private');await box.fill('另一个草稿');
    release();await page.waitForFunction(()=>!shelfBusy);
    assert.equal(await box.inputValue(),'另一个草稿');assert.equal(await page.locator('#messages').getByText('来源对应的回复').count(),0);
    await sel.selectOption('shelf');await page.getByText('来源对应的回复',{exact:true}).waitFor();assert.equal(await box.inputValue(),'');
    await box.fill('模拟查询失败');await send.click();await page.getByText('组织库暂时无法回答，重新发送即可重试。').waitFor();
    assert.equal(await box.inputValue(),'模拟查询失败');
    await send.click();await page.waitForFunction(()=>!shelfBusy);
    assert.equal(await page.locator('#messages [data-chat-role=user]').count(),2,'retry reuses the failed question');
    await page.locator('#messages').getByText('本次检索已返回',{exact:true}).waitFor();
    await page.getByText('来源对应的回复',{exact:true}).waitFor();
    findings=[];
    await page.evaluate(()=>verifySharedAnswer());
    await page.getByText('当前来源已变化或无法确认，请重新查询。').waitFor();
    assert.equal(await page.locator('#messages').getByText('来源对应的回复').count(),0);
    assert.equal(await page.locator('#messages [data-go=shared]').count(),0);
    await page.locator('#messages').getByText('本次检索已返回',{exact:true}).waitFor();
    await sel.selectOption('room');await box.fill('发送失败请保留');await send.click();
    await page.waitForFunction(()=>roomSending);assert.ok(await send.isDisabled());
    await page.evaluate(()=>sendQuestion('发送失败请保留'));releaseRoom();await page.waitForFunction(()=>!roomSending);
    assert.equal(await box.inputValue(),'发送失败请保留');assert.equal(roomAttempts,1);
    await page.evaluate(()=>refreshRoom());await page.getByText('发送结果未确认。可以重试，原文已保留。').waitFor();
    await page.reload();await sel.selectOption('room');assert.equal(await box.inputValue(),'发送失败请保留');
    await send.click();await page.waitForFunction(()=>!roomSending&&byId('utterance').value==='');
    assert.equal(roomAttempts,2);assert.equal(postNonces[0],postNonces[1]);
    await page.evaluate(()=>{orgs.secondary='仅本机的第二个组织';owner().orgs.push('secondary');setOrganization('secondary');});
    assert.ok(await sel.isHidden());assert.equal(await sel.inputValue(),'private');
    console.log(JSON.stringify({fixture:'isolated-loopback-response-contract',shelfRequests:requests.length,roomAttempts,retryNonceRetained:true,draftPreserved:true}));
  }finally{release();releaseRoom();await ctx.close();}
}
(async()=>{
  const browser=await chromium.launch({...require('./chrome-options.cjs'),headless:true});
  try{
    for(const args of [[1224,729,false],[1440,900,false],[390,844,true],[320,720,true]])await layout(browser,...args);
    await slowResponses(browser);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
