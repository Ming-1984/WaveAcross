// Isolated feed contract and long-file excerpt through the shipped workspace.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');

async function verifyReplay(page){
  const check=await page.evaluate(()=>{
    const wall=Date.now,oldNow=NOW;
    const first=Date.parse('2026-11-24T02:00:00Z'),at='2026-11-24T01:00:00Z';
    try{
      Date.now=()=>first;
      NOW=minuteOfDate(first);
      const seen=NOW,earlier=readInstant(at);
      const record={origin:'live',provider:'tencent',id:'clock-file',meetingId:'clock-meet',name:'早场录制',version:'one',at,body:'文件',timeSource:'录制文件结束时间'};
      const note={origin:'live',provider:'feishu',id:'clock-note',name:'早场消息',version:'one',at,body:'消息'};
      const key=receiptKey(note),projected='receipt:'+key;
      local.receipts.push({...note,org:'lab',topic:'research',key,retired:false});
      const material={id:'clock-doc',topic:'research',sourceOrg:'lab',author:'lin',sourceAt:at,name:'早场文件',body:'原件',createdAt:new Date(first).toISOString()};
      local.materials.push(material,{...material,id:'clock-legacy',createdAt:null});
      local.meetings.push({id:'clock-card',catalogId:'test',org:['lab'],start:earlier,end:earlier+1,pub:seen,cities:[],planned:[],title:'另行发布'});
      sourceCoverage={tencent:{state:'ready'},feishu:{state:'ready'}};
      reconcileFeed([note,record]);
      const ids=[record.meetingId,projected,'material:clock-doc','material:clock-legacy','clock-card'];
      const moments=ids.map(id=>{const m=atlasIndexForScope().byKey.get(id);return [m.start-earlier,m.pub-seen];});
      state.timeView='replay';state.span=1;state.day=dayOf(earlier);state.t=seen-1;
      const hidden=ids.every(id=>{state.selected=id;return !atlasItemsInRange().some(m=>m.id===id);});
      state.t=seen;const revealed=ids.every(id=>atlasItemsInRange().some(m=>m.id===id));
      state.t=seen-1;openAtlasItem(projected);
      const daily=state.timeView==='days' && state.replayPosition.t===seen-1;
      navigate('map');
      Date.now=()=>first+3600000;NOW=minuteOfDate(Date.now());
      reconcileFeed([record]);reconcileFeed([record,note]);
      const same=receiptByKey(key).firstSeenAt===seen;
      const edit={...note,version:'two',body:'修订'};
      reconcileFeed([record,edit]);
      const revised=receiptByKey(receiptKey(edit)).firstSeenAt===NOW;
      const saved=JSON.parse(workspaceStorage.getItem(storeKey));
      return {moments,hidden,revealed,daily,same,revised,persisted:saved.receipts.find(e=>e.key===key).firstSeenAt===seen
        && saved.materials.find(m=>m.id==='clock-legacy').firstSeenAt===seen,
        label:atlasIndexForScope().byKey.get(record.meetingId).timeSource};
    }finally{Date.now=wall;NOW=oldNow;}
  });
  assert.deepEqual(check,{moments:Array.from({length:5},()=>[0,0]),hidden:true,revealed:true,daily:true,same:true,revised:true,persisted:true,label:'录制文件结束时间'});
}
async function exercise(page){
  const states=await page.evaluate(()=>{
    const at='2026-12-24T01:00:00Z',from='2026-12-24T00:00:00Z';
    const recording={origin:'live',provider:'tencent',id:'file1',meetingId:'tx-1',version:'1',at,body:'模型复测记录',name:'隔离录制'};
    const message={origin:'live',provider:'feishu',id:'msg1',version:'1',at,body:'模型在128M设备上一直卡在开机界面',name:'隔离消息'};
    const success={...message,id:'msg-pass',body:'模型未出现失败，复测通过'};
    const ready={state:'ready',from,unavailable:{}};
    const status={feishu:'原厂读取成功',tencent:'原厂读取成功'};
    sourceStatus={...status};
    reconcileFeed([success,message,recording],{feishu:ready,tencent:ready});
    const matched=local.materials.filter(m=>m.refs);
    if(matched.length!==1||!matched[0].refs.includes(receiptKey(message)))throw Error('incorrect candidate for observed boot issue');
    const draft=matched[0];
    if(!draft||!reviewDraft(draft,'隔离判断','第一次发布'))throw Error('missing candidate');
    const key=receiptKey(message);
    const result=[];
    const inspect=()=>{const e=receiptByKey(key);result.push([e.availability||'available',!!draft.withdrawn,rawVisible(draft),canReadReceipt(e),Boolean(e.body),Boolean(draft.body)]);};
    inspect();
    reconcileFeed([recording],{feishu:{...ready,from:'2026-12-25T00:00:00Z'},tencent:ready});inspect();
    reconcileFeed([recording],{feishu:ready,tencent:ready});inspect();
    sourceStatus.feishu='读取失败';
    reconcileFeed([recording],{feishu:{state:'retry'},tencent:ready});inspect();
    const maskedTopic=visibleSnapshot().topics.find(x=>x.id===draft.topic);
    if(maskedTopic?.publication_status!=='unknown'||maskedTopic.finding!=='')throw Error('unconfirmed source presented as a finding or never published');
    reconcileFeed([recording],{feishu:{state:'denied'},tencent:ready});inspect();
    sourceStatus={...status};
    reconcileFeed([recording,message],{feishu:ready,tencent:ready});inspect();
    reconcileFeed([recording,{...message,version:'2',deleted:true,body:''}],{feishu:ready,tencent:ready});inspect();
    reconcileFeed([recording,message],{feishu:ready,tencent:ready});inspect();
    if(!receiptPage(key).includes('上游已明确删除')||receiptPage(key).includes(message.body))throw Error('withdrawn source status');
    const negative=[success.body,'失败次数为零','暂时假设会失败','没有发现反例','测试并未失败','复测不再卡在开机界面','没有一直卡在开机界面',
      '没有任何证据表明本次测试失败','一切正常，历史失败已排除','未出现黑屏','尚无迹象显示界面卡住',
      '显卡在驱动更新后工作正常','no failures','not stuck','no longer gets stuck','unstuck','failsafe','contradictor'];
    const positive=[message.body,'两队列效应方向相反','三家里两家只接受免费试用','启动没有失败，但处理输入时卡住了','曾卡在开机界面，但复测通过','屏幕始终黑着，十分钟后仍无画面',
      '尚无证据表明启动失败，但重试后一直无信号','did not fail at boot but got stuck during load','load failed'];
    return {result,unexpected:negative.filter(reportsException),missed:positive.filter(note=>!reportsException(note)),snapshot:JSON.stringify(visibleSnapshot())};
  });
  const missing=reason=>[reason,false,false,false,false,false];
  assert.deepEqual(states.result,[['available',false,true,true,true,true],missing('expired'),missing('missing'),missing('retry'),missing('denied'),
    ['available',false,true,true,true,true],['deleted',true,false,false,false,false],['deleted',true,false,false,false,false]]);
  assert.deepEqual(states.unexpected,[]);assert.deepEqual(states.missed,[]);
  assert.ok(!states.snapshot.includes('模型在128M设备上一直卡在开机界面'));
  await page.evaluate(()=>navigate('import','research'));
  const source=page.locator('#source-file'),body=page.locator('[name=body]');
  const tail='结尾反例：离线重启后卡住了。';
  const content='甲'.repeat(7100)+'\n'+tail;
  await source.setInputFiles({name:'隔离长稿.txt',mimeType:'text/plain',buffer:Buffer.from(content)});
  const preview=page.locator('#source-excerpt textarea');await preview.waitFor();
  assert.ok(!await body.evaluate(b=>b.checkValidity()));
  await preview.evaluate(e=>{e.focus();e.select();});
  await page.locator('[data-excerpt]').click();
  assert.ok(await preview.isVisible());
  assert.equal(await body.inputValue(),'');
  await preview.evaluate((e,tail)=>{e.focus();const start=e.value.indexOf(tail);e.setSelectionRange(start,e.value.length);},tail);
  await page.locator('[data-excerpt]').click();assert.equal(await body.inputValue(),tail);
  assert.equal(await page.locator('[name=locator]').inputValue(),'隔离长稿.txt · 第 2 行');
  assert.ok(await body.evaluate(b=>b.checkValidity()));
  assert.ok(!await page.locator('#source-excerpt').count());
}
async function verifyFeishuRevisions(page){
  const results=await page.evaluate(()=>{
    const base={origin:'live',provider:'feishu',id:'edit-history',at:'2026-12-24T01:00:00Z',name:'群消息'};
    const old={...base,version:'hash-a',body:'第一句'};
    const revision=(n,body,hash)=>({...base,sourceRevision:n,version:n+':'+hash,legacyVersion:hash,body,
      sender:{sender_type:'user',id_type:'open_id',id:'ou_isolated'},thread:{parent_id:'parent-ref'},omittedTypes:['img']});
    const one=revision(1,'第一句','hash-a'),two=revision(2,'第二句','hash-b'),three=revision(3,'第一句','hash-a');
    const ready={state:'ready',from:'2026-12-24T00:00:00Z'};
    sourceStatus={feishu:'原厂读取成功',tencent:'原厂读取成功'};
    const sync=(events,window=ready)=>reconcileFeed(events,{feishu:window});
    const active=()=>activeReceipts().filter(x=>x.id===base.id);
    sync([old]);
    const firstKey=active()[0].key;
    sync([one]);
    const migrated=active()[0]?.key===firstKey&&active()[0].version===one.version&&canReadReceipt(receiptByKey(firstKey));
    const origin=receiptPage(firstKey);
    sync([two]);sync([three,two]);
    const history=local.receipts.filter(x=>x.id===base.id).map(x=>[x.sourceRevision,x.body||null,x.availability||'available']);
    sync([two]);
    const ordered=active().map(x=>x.version);
    sourceStatus.feishu='读取失败';sync([three],{state:'denied'});
    sourceStatus.feishu='原厂读取成功';sync([two]);
    const denied=receiptByKey(receiptKey(three));
    sync([three]);
    const restored=active()[0]?.body;
    sync([three],{...ready,unavailable:{[base.id]:'unsupported'}});
    const unsupported=receiptPage(receiptKey(three)).includes('没有可读取的正文');
    sync([three]);sync([{...three,deleted:true}]);sync([three,{...three,sourceRevision:4,version:'4:hash-a'}]);
    return {migrated,metadata:['ou_isolated','parent-ref','img'].every(v=>origin.includes(v)),history,ordered,
      denied:[denied.availability,!!denied.body,!!denied.sender],restored,unsupported,final:active().length};
  });
  assert.deepEqual(results,{migrated:true,metadata:true,history:[[1,null,'replaced'],[2,null,'replaced'],[3,'第一句','available']],
    ordered:['3:hash-a'],denied:['denied',false,false],restored:'第一句',unsupported:true,final:0});
}
async function verifyPairReview(page){
  const sample=await page.evaluate(()=>{
    sourceCoverage={tencent:{state:'ready'},feishu:{state:'ready'}};
    const base={version:'1',origin:'live',at:'2026-12-24T06:01:00Z',locator:'隔离记录第 1 行'};
    const row=(provider,id,body,minutes)=>({...base,provider,id,name:id,body,at:'2026-12-24T06:'+minutes+':00Z',
      ...(provider==='tencent'?{meetingId:'shared-call'}:{})});
    const a=row('tencent','A 录制','模型 A 型机冷箱正常启动。','01');
    const b=row('tencent','B 录制','模型 B 型机风扇通过复测。','08');
    const fail=row('feishu','冷箱反馈','模型 A 型机冷箱启动失败。','09');
    const drop=row('feishu','数值反馈','模型 A 型机完赛率从 95% 降至 20%。','10');
    const other=row('feishu','中性观察','模型需要补充温度测量。','11');
    const vague=row('feishu','不明确的对象','模型加载失败','12');
    reconcileFeed([a,b,fail,drop]);
    const candidate=local.materials.find(m=>m.refs?.includes(receiptKey(fail)));
    const numeric=local.materials.find(m=>m.refs?.includes(receiptKey(drop)));
    if(!candidate||!numeric||candidate.refs[0]!==receiptKey(a)||numeric.refs[0]!==receiptKey(a)||candidate.published)throw Error('对象或数值反例误判');
    if(activeReceipts().length!==4||pendingFor('research').filter(m=>m.refs).length!==2)throw Error('原四条输入应形成两个待核判断');
    reconcileFeed([a,b,fail,drop,other,vague]);
    const ambiguous=receiptCandidate(receiptByKey(receiptKey(vague)));
    if(!ambiguous||ambiguous.refs.length!==1)throw Error('时间相近不能解决对象歧义');
    navigate('material',candidate.id);
    return {id:candidate.id,b:receiptKey(b),other:receiptKey(other)};
  });
  await page.getByText(/同一型号 A/).first().waitFor();
  const select=page.locator('#candidate-pair select');
  await select.selectOption(sample.b);await page.locator('#candidate-pair button').click();
  assert.match(await page.locator('.material-original').innerText(),/风扇/);
  await select.selectOption('');await page.locator('#candidate-pair button').click();
  assert.equal(await page.locator('.material-original .source-excerpt').count(),1);
  await page.evaluate(key=>navigate('receipt',key),sample.other);
  await page.getByRole('button',{name:'提名为待核对线索'}).click();
  await page.getByText(/人工提名/).first().waitFor();
  const stable=await page.evaluate(id=>{matchReceipts();const m=getMaterial(id);return m.refs.length===1&&m.pairEdited&&!m.published;},sample.id);
  assert.ok(stable);
}
async function verifyCaptions(page){
  await page.evaluate(()=>navigate('import','research'));
  const source=page.locator('#source-file'),preview=page.locator('#source-excerpt textarea'),locator=page.locator('[name=locator]');
  const kind=page.locator('#import-form [name=kind]');
  assert.equal(await kind.inputValue(),'研究材料');
  for(const [name,separator] of [['发言.vtt','.'],['发言.srt',',']]){
    const explicit=name.endsWith('.srt');
    if(explicit)await kind.selectOption('Zoom 会议记录');
    const clock=n=>'00:00:'+n+separator+'000';
    const line1=clock('10')+' --> '+clock('14'),line2=clock('50')+' --> '+clock('55');
    const first='第一句研究发言',second='第二句提供反例';
    const cues=(name.endsWith('.vtt')?'WEBVTT\n\n':'')+'1\n'+line1+'\n'+first+'\n\n2\n'+line2+'\n'+second;
    const content=cues+'\n\n3\n00:01:00'+separator+'000 --> 00:02:00'+separator+'000\n'+'末'.repeat(6100);
    for(const [from,through,until,expected] of [[first,first,'14',first],[first,line2,'14',first],[first,second,'55',first+'\n'+second]]){
      await source.setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(content.replace(/\n/g,'\r\n'))});
      await preview.waitFor();
      await preview.evaluate((e,[from,through])=>{e.focus();e.setSelectionRange(e.value.indexOf(from),e.value.indexOf(through)+through.length);},[from,through]);
      await page.locator('[data-excerpt]').click();
      assert.ok((await locator.inputValue()).endsWith(clock('10')+'–'+clock(until)));
      assert.equal(await page.locator('[name=body]').inputValue(),expected);
      assert.equal(await kind.inputValue(),explicit?'Zoom 会议记录':'会议纪要');
    }
  }
  const body=page.locator('#import-form [name=body]');
  const repeated='WEBVTT\n\n00:01.000 --> 00:02.000\n相同的观察结果\n\n00:05.000 --> 00:06.000\n相同的观察结果';
  await source.setInputFiles({name:'重复.vtt',mimeType:'text/vtt',buffer:Buffer.from(repeated+'\n'+'末'.repeat(6000))});
  await preview.waitFor();
  await preview.evaluate(e=>{const i=e.value.lastIndexOf('相同的观察结果');e.setSelectionRange(i,i+7);});
  await page.locator('[data-excerpt]').click();
  assert.equal(await body.inputValue(),'相同的观察结果');
  assert.equal(await locator.inputValue(),'重复.vtt · 第 7 行 · 00:05.000–00:06.000');
  const previous=[await body.inputValue(),await locator.inputValue()];
  for(const [name,line] of [
    ['无效.VTT','00:01.000 --> 00:00.100'],
    ['错误.srt','00:00:61,700 --> 00:01:10,000'],
    ['空.vtt','NOTE 无字幕'],
    ['缺失.vtt','00:00.100 --> 00:00.900\n第一条\n\n00:01.000 -->'],
    ['漏分隔.srt','1\n00:00:01,000 --> 00:00:02,000\n第一条\n2\n00:00:03,000 --> 00:00:04,000'],
    ['漏分隔.vtt','00:01.000 --> 00:02.000\n第一条\n00:03.000 --> 00:04.000'],
    ['断行.vtt','00:01.000 --> 00:02.000\n第一条\n00:03.000 -->'],
    ['坏时间.srt','00:00:01,000 --> 00:00:02,000\n第一条\n2\n00:00:xx,000 --> 00:00:04,000'],
    ['漏首条.vtt','NOTE 说明\n00:01.000 --> 00:02.000\n第一条\n\n00:03.000 --> 00:04.000'],
  ]){
    await page.locator('#notice').evaluate(n=>{n.textContent='';});
    await source.setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from((name.endsWith('.srt')?'':'WEBVTT\n\n')+line+'\n不要引用')});
    await page.locator('#notice').filter({hasText:'未能核对字幕时间'}).waitFor();
    assert.deepEqual([await body.inputValue(),await locator.inputValue()],previous);
  }
  const arrow='先测 A --> B，再复核。';
  await source.setInputFiles({name:'记录.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:01,000 --> 00:00:02,000\n'+arrow)});
  await page.waitForFunction(t=>document.querySelector('#import-form [name=body]').value===t,arrow);
  const raw='00:00:01.000 --> 00:00:02.000\n请保留原始文档';
  await source.setInputFiles({name:'研究.txt',mimeType:'text/plain',buffer:Buffer.from(raw)});
  await page.waitForFunction(()=>document.querySelector('#import-form [name=locator]').value.startsWith('研究.txt'));
  assert.equal(await body.inputValue(),raw);
  await body.fill('重新粘贴的独立摘录');assert.equal(await locator.inputValue(),'');
  await locator.fill('实验手记 5 页');await body.fill('手工选择出处后的独立摘录');
  assert.equal(await locator.inputValue(),'实验手记 5 页');
}
(async()=>{
  const browser=await chromium.launch(require('./chrome-options.cjs'));
  try{
    const html=fs.readFileSync(process.env.WAVEACROSS_QA_HTML||path.join(__dirname,'../../apps/web/index.html'),'utf8');
    const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.OPENMINUTES_INSTANCE={scope:'isolated-source-flow',topic:'隔离研究',keywords:['模型'],topicConfigured:true};});
    await page.route('http://127.0.0.1:49883/**',r=>{
      const url=new URL(r.request().url());
      if(url.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
      return r.fulfill({json:url.pathname==='/api/feed'?{events:[],status:{tencent:'等待',feishu:'等待'}}:{items:[]}});
    });
    await page.goto('http://127.0.0.1:49883/');
    await page.waitForFunction(()=>sourceStatus.feishu==='等待');
    await exercise(page);
    await verifyReplay(page);
    await verifyFeishuRevisions(page);
    await verifyCaptions(page);
    await verifyPairReview(page);
    assert.deepEqual(errors,[]);console.log('Source lifecycle, scoped disclosure, model-aware pairing, numeric decline, ambiguous and manually rebound/cleared nominations, excerpts and replay passed.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
