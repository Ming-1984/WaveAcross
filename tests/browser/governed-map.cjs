// Local HTTP fixture for the Odoo portal adapter. Runs the shipped map.js/map.css and real atlas bundle.
// Memberships, HTTP responses, login and research detail shell below are synthetic; Odoo verifies its HTTP routes separately.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {once}=require('node:events');
const {chromium}=require('playwright-core');

const root=path.resolve(__dirname,'../..');
const base='/my/waveacross';
const staticRoot='/waveacross_workspace/static/src/';
const assets=path.join(root,'apps/odoo/addons/waveacross_workspace/static/src');
const atlas=require('node:child_process').execFileSync(process.env.PYTHON || 'python',
  [path.join(root,'apps/web/build.py'),'--member'], {encoding:'utf8',maxBuffer:2*1024*1024});
assert.ok(atlas.includes('window.WAVEACROSS_GOVERNED_MAP=true'));
for(const marker of ['agent-credentials','function restoreCalendars(','function mountReceiptAgent(',
  'window.WaveOfficial=','function fetchSource(','function restoreAtlasArchive(']){
  assert.ok(!atlas.includes(marker), 'Local code in member map: '+marker);
}
assert.ok(atlas.includes('const governedMap='),'Rebuild the atlas before testing its Odoo adapter.');
const orgs=[{id:'alpha',name:'器件社区'},{id:'beta',name:'创业社区'}];
// The fixture expects meetings five minutes ago to be on today's map.
// Use the same noon in UTC+8 in both the server and every browser frame.
const now=Date.UTC(2026,5,14,4);
const at=Math.floor((now-Date.UTC(2020,0,1))/60000)+480;
const data={
  alpha:{id:41,name:'器件复核会议',city:'berlin',title:'器件测量范围'},
  beta:{id:73,name:'创业者复盘会议',city:'shenzhen',title:'创业研究范围'}
};
const jsonType='application/json';
const htmlType='text/html; charset=utf-8';
async function test(){
  let reminded=true,callReminded=true,actionVisible=true,individual=false;
  let reviewSuggestions=[],includeCall=false,messageRevision="",signedIn=true,delayFinding=false,lateResponse;
  const activeOrgs=new Set(orgs.map(org=>org.id));
  const bound=new Set(activeOrgs);
  let startWaiting;
  const waiting=new Promise(resolve=>{startWaiting=resolve;});
  const reads=[],writes=[],errors=[];
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://fixture.invalid');
    const send=(status,type,body='')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);};
    if(req.method==='POST'&&url.pathname===base+'/map/alpha/pi/resolve'){
      req.resume();
      res.writeHead(200,{'Content-Type':'application/x-ndjson'});
      res.write('{"done":30,"total":120}\n{"done":6');
      const more=setTimeout(()=>res.write('0,"total":120}\n'),50);
      const timeout=setTimeout(()=>res.end(),10000);
      res.on('close',()=>{clearTimeout(more);clearTimeout(timeout);});
      return;
    }
    if(req.method==='POST'&&url.pathname===base+'/map/alpha/pi/stream'){
      // Send half a real SSE tool call. The SDK must stop before invoking the read.
      req.resume();
      res.writeHead(200,{'Content-Type':'text/event-stream'});
      res.write('data: '+JSON.stringify({id:'partial',model:'test',object:'chat.completion.chunk',
        choices:[{index:0,delta:{role:'assistant',tool_calls:[{index:0,id:'partial',type:'function',
          function:{name:'read_finding',arguments:'{'}}]},finish_reason:null}]})+'\n\n');
      const timeout=setTimeout(()=>res.end(),10000);
      res.on('close',()=>clearTimeout(timeout));
      return;
    }
    if(req.method==='POST'&&url.pathname===base+'/calls/71/action'){
      let body='';
      req.on('data',chunk=>{body+=chunk;});
      req.on('end',()=>{
        const form=new URLSearchParams(body);
        assert.equal(form.get('org'),'alpha');
        assert.equal(form.get('response'),'json');
        assert.equal(form.get('action'),callReminded?'clear':'day');
        assert.equal(form.get('version'),'rev71');
        if(!actionVisible)return send(409,jsonType,'{"changed":true}');
        callReminded=!callReminded;
        send(200,jsonType,'{"saved":true}');
      });
      return;
    }
    if(req.method==='POST'&&url.pathname===base+'/recordings/44'){
      let body='';
      req.on('data',chunk=>{body+=chunk;});
      req.on('end',()=>{
        const form=new URLSearchParams(body);
        assert.equal(form.get('org'),'alpha');
        assert.equal(form.get('edit'),'3');
        assert.equal(form.get('action'),reminded?'clear':'day');
        reminded=!reminded;
        send(200,jsonType,'{"saved":true}');
      });
      return;
    }
    if(req.method!=='GET'){writes.push(req.method);return send(405,jsonType,'{}');}
    if(url.pathname==='/waveacross_workspace/static/lib/pi-session.js')
      return send(200,'text/javascript',fs.readFileSync(path.join(assets,'../lib/pi-session.js')));
    if(url.pathname.startsWith(staticRoot)){
      const name=url.pathname.slice(staticRoot.length);
      if(!['map.css','map.js','map_contacts.js'].includes(name))return send(404,htmlType);
      return send(200,name.endsWith('.css')?'text/css':'text/javascript',fs.readFileSync(path.join(assets,name)));
    }
    if(url.pathname==='/favicon.ico')return send(204,'image/x-icon');
    if(!signedIn)return send(403,jsonType,'{}');
    const selected=url.searchParams.get('org')||'';
    if(selected&&!activeOrgs.has(selected))return send(404,jsonType,'{}');
    if(url.pathname===base+'/map'){
      const visible=orgs.filter(g=>activeOrgs.has(g.id)&&(!selected||g.id===selected));
      const options=orgs.filter(g=>activeOrgs.has(g.id)).map(g=>
        '<option value="'+g.id+'" '+(g.id===selected?'selected':'')+'>'+g.name+'</option>').join('');
      const markup=[
        '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
        '<link rel="stylesheet" href="'+staticRoot+'map.css"><style>body{height:100dvh;margin:0}</style><body id="governed-atlas" data-pi="'+(url.searchParams.has('pi')?'1':'')+'" data-match="'+(url.searchParams.has('model')?'1':'')+'" data-groups=\''+JSON.stringify(visible)+'\' data-org="'+selected+'">',
        url.searchParams.has('personal') ? '<dialog id="atlas-model"><form method="dialog"><button type="button" class="btn-close">取消</button><div data-setup><input type="password" required><button type="submit">使用</button></div><button type="button" data-forget>断开</button></form></dialog>' : '',
        '<header class="atlas-nav"><button id="wa-updates-entry" hidden aria-haspopup="dialog"><span data-count></span></button><a class="wa-workspace-entry" href="'+base+'/workspace">工作区</a><a href="'+base+'">我的组织</a>',
        '<label>地图范围<select id="org-selector"><option value="">全部正式组织</option>'+options+'</select></label>',
        '<a href="'+base+'/research'+(selected?'?org='+selected:'')+'">组织研究</a></header><div id="atlas-status" role="status" hidden></div>',
        visible.length?'<iframe id="atlas" title="组织会议地图与时间线"></iframe>':'<p>取得正式成员权限后即可查看地图。</p>',
        '<dialog id="atlas-updates" aria-label="组织动态"><form method="dialog"><button autofocus>返回地图</button></form><div data-org-updates></div></dialog>',
        '<dialog id="atlas-contacts"><button class="btn-close" autofocus>返回地图</button><div role="status"></div><div class="wa-people"></div></dialog>',
        '<script src="'+staticRoot+'map_contacts.js"></script><script src="'+staticRoot+'map.js"></script></body></html>'
      ].join('');
      return send(200,htmlType,markup);
    }
    if(url.pathname===base+'/atlas')return send(200,htmlType,atlas);
    if(url.pathname===base+'/research')return send(200,htmlType,'<h1>组织研究</h1>');
    const topic=url.pathname.match(/^\/my\/waveacross\/research\/(alpha|beta)\/common-topic$/);
    if(topic)return send(200,htmlType,'<h1>'+data[topic[1]].title+'</h1>');
    const resource=url.pathname.match(/^\/my\/waveacross\/map\/(alpha|beta)\/(meetings|findings|messages|changes|call-cards)$/);
    if(!resource)return send(404,jsonType,'{}');
    const [,org,kind]=resource,record=data[org];
    if(!activeOrgs.has(org))return send(404,jsonType,'{}');
    const after=Number(url.searchParams.get('after')),limit=Number(url.searchParams.get('limit'));
    reads.push({org,kind,after,limit});
    if(!bound.has(org)){
      const empty=kind==='meetings'?{items:[],after:Number(url.searchParams.get('after')),more:false,visibility:0,bound:false}:{items:[],next:null,bound:false};
      return send(200,jsonType,JSON.stringify(empty));
    }
    if(kind==='meetings'){
      if(org==='beta'&&!after){
        const older=Array.from({length:50},(_,i)=>({id:10000+i,revision:i+1,published:at-90,seen:at-90,card:null}));
        return send(200,jsonType,JSON.stringify({items:older,after:50,more:true,visibility:0,bound:true}));
      }
      const revision=org==='beta'?51:1;
      const item={id:record.id,revision,published:at-8,seen:at-8,card:{title:record.name,start:at-5,end:at+60,kind:'scheduled',cities:[record.city],join:'',topic:'common-topic'}};
      return send(200,jsonType,JSON.stringify({items:after<revision?[item]:[],after:Math.max(after,revision),more:false,visibility:0,bound:true}));
    }
    const revision=org==='alpha'?messageRevision:'';
    if(kind==='call-cards'){
      assert.equal(org,'alpha');
      const room=url.searchParams.get('room');
      if(room)assert.equal(room,'71');
      const items=includeCall&&actionVisible?[{id:71,version:'rev71',message:312,action:'请补充现场照片',points:room?['样机已到货']:[],
        sources:room?{points:[{href:base+'/calls/71/cite/311?original=abc&reply=def',reply:'<确认到货时间>'}],
          action:{href:base+'/calls/71/cite/312?original=ghi'}}:undefined}]:[];
      return send(200,jsonType,JSON.stringify({items,next:null}));
    }
    if(kind==='changes'){
      if(url.searchParams.get('previous')==='初稿:43'&&revision==='修订:43'){
        const stamp=new Date(now-90000).toISOString();
        return send(200,jsonType,JSON.stringify({revision,items:[
          {id:42,edit:1,platform:'飞书',name:'柏林小组',body:'QZ研究 修订\n地点：柏林',at:stamp,revision:stamp,replyContext:'new-stamp'}
        ]}));
      }
      return send(200,jsonType,'{"reset":true}');
    }
    if(kind==='messages'){
      assert.equal(limit,1000);
      const stamp=new Date(now-90000).toISOString();
      const items=revision&&!revision.startsWith('recording:')?[42,43].filter(id=>id>after&&id<=Number(url.searchParams.get('until'))).map(id=>({
        id,edit:0,platform:'飞书',name:'柏林小组',body:(id===42?'QZ研究 '+revision.split(':')[0]:'追加消息')+'\n地点：柏林',
        at:stamp,revision:stamp,replyContext:id===42?'reply-stamp':undefined
      })):[];
      if(revision==='recording:44'&&after<44)items.push({
        id:44,recording:true,edit:3,original:base+'/sources/cite/44?original=abc',card:{points:[1],follow:2},platform:'腾讯会议',name:'低温启动复测',
        body:'地点：深圳、柏林\n一次失败\n请补做一次启动验证',at:stamp,revision:stamp
      });
      return send(200,jsonType,JSON.stringify({items,revision,next:null}));
    }
    const personal=org==='alpha' ?{followup:{at:new Date(0).toISOString(),when:"1970-01-01 08:00+08:00",ready:true}}:{};
    const meeting=includeCall && org==='alpha' ? {
      calls:[{id:71,title:'会后回访',areas:[[580,1280]],count:0,
        at:new Date(now-120000).toISOString(),ended:new Date(now-60000).toISOString()}],
    }:{};
    const meetingReminders=[];
    if(meeting.calls&&individual)for(const n of [1,2]){
      meetingReminders.push({callId:71,title:'请核对第 '+n+' 张照片 · 会后回访',request:true,
        followup:personal.followup,href:base+'/calls/71?review=1#request-'+String(n).repeat(64)});
    }
    if(meeting.calls&&callReminded)meetingReminders.push({callId:71,title:'会后回访',
      followup:personal.followup,request:false,href:base+'/calls/71#followup'});
    if(revision==='recording:44'&&reminded)meetingReminders.push({recordingId:44,title:'低温启动复测',
      followup:personal.followup,request:false,href:base+'/recordings/44#followup'});
    // Deliberately keep an older reference during the incremental message edit.
    const origins=[{call:71},{source:42,edit:0},{source:44,edit:3}];
    const contact=revision==='初稿:42'?{available:1}:undefined;
    const body=JSON.stringify({...meeting,meetingReminders,reviewSuggestions:org==='alpha'?reviewSuggestions:[],newRecordings:revision==="recording:44"?2:0,messageRevision:revision,items:[{topic:'common-topic',version:2,origins,title:record.title,finding:record.title+'已复核',...personal,contact}],next:null,bound:true});
    if(delayFinding&&org==='beta'){
      lateResponse=()=>send(200,jsonType,body);startWaiting();return;
    }
    const tag='"'+Buffer.from(body).toString('base64url')+'"';
    res.setHeader('ETag',tag);
    if(req.headers['if-none-match']===tag)return send(304,jsonType);
    send(200,jsonType,body);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch(require('./chrome-options.cjs'));
  const output=process.env.WA_GOVERNED_MAP_SHOTS;
  if(output)fs.mkdirSync(output,{recursive:true});
  const capture=(page,name)=>output?page.screenshot({path:path.join(output,name+'.png')}):Promise.resolve();
  async function newPage(width){
    const p=await browser.newPage({viewport:{width,height:width<600?844:900},locale:'zh-CN',hasTouch:width<600,isMobile:width<600});
    await p.clock.setFixedTime(now);
    p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));return p;
  }
  try{
    includeCall=true;
    messageRevision='初稿:42';
    await verifyPersonal(newPage,origin);
    await verifyPi(newPage,origin);
    assert.ok(reads.some(r=>r.kind==='messages'&&r.org==='alpha'));
    assert.ok(!reads.some(r=>r.kind==='messages'&&r.org!=='alpha'));
    reads.length=0;
    includeCall=false;
    messageRevision='';
    for (const width of [390,1440]) {
      const page=await newPage(width);
      let counts={alpha:2,beta:1};
      await page.route("**/map/*/findings*",async route=>{
        const upstream=await route.fetch({headers:{...route.request().headers(),"if-none-match":""}});
        const data=await upstream.json();
        const org=new URL(route.request().url()).pathname.split("/").at(-2);
        await route.fulfill({json:{...data,newRecordings:counts[org]},headers:{"cache-control":"no-store"}});
      });
      await page.goto(origin+base+"/map");
      const desk=page.locator(".wa-workspace-entry");
      const updates=page.locator("#wa-updates-entry");
      await page.waitForFunction(()=>document.querySelector("#wa-updates-entry [data-count]").textContent==="3");
      assert.equal(await desk.getAttribute("href"),base+"/workspace");
      await updates.focus(); await page.keyboard.press("Enter");
      const dialog=page.getByRole("dialog",{name:"组织动态"});
      await dialog.waitFor();
      const first=dialog.locator("section").filter({has:page.getByRole("heading",{name:"器件社区"})});
      const second=dialog.locator("section").filter({has:page.getByRole("heading",{name:"创业社区"})});
      assert.equal(await first.getByRole("link",{name:/2 条新纪要.*仅自己可见/}).getAttribute("href"),base+"/workspace?org=alpha#new-recordings");
      const next=second.getByRole("link",{name:"1 条新纪要"});
      assert.equal(await next.getAttribute("href"),base+"/workspace?org=beta#new-recordings");
      await next.focus();
      counts={alpha:0,beta:2};
      await page.evaluate(()=>refreshContext());
      assert.equal(await dialog.locator("section").count(),1);
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute("href")),base+"/workspace?org=beta#new-recordings");
      await page.keyboard.press("Escape");
      await dialog.waitFor({state:"hidden"});
      assert.equal(await updates.evaluate(el=>el===document.activeElement),true);
      await desk.click();
      assert.equal(new URL(page.url()).pathname,base+"/workspace");
      assert.equal(new URL(page.url()).search,"");
      await page.close();
    }
    await verifyShortNames(newPage,origin);
    await verifyScopedList(newPage,origin);
    // Only an explicit choice sends the question to the selected organization's model.
    const lookup=await newPage(320),chat=lookup.frameLocator('#atlas'),queries=[];
    let offer=true;
    await lookup.route('**/map/*/meetings*',route=>{
      const url=new URL(route.request().url()),org=url.pathname.split('/').at(-2);
      const after=Number(url.searchParams.get('after'));
      const rows=Array.from({length:6},(_,i)=>{
        const start=at-5-i*1440;
        return {id:data[org].id+i,revision:i+1,published:start-10,seen:start-10,
          card:{title:data[org].name+i,start,end:start+60,kind:'scheduled',
            cities:i?[data[org].city]:[],join:'',topic:'boot'}};
      });
      return route.fulfill({json:{items:rows.slice(after),after:6,more:false,visibility:0,bound:true}});
    });
    await lookup.route('**/map/*/findings',route=>{
      const org=new URL(route.request().url()).pathname.split('/').at(-2);
      return route.fulfill({json:{items:[
        {topic:'boot',title:'样机冷启动',finding:'低温下开机失败',version:1,
          contact:org==='alpha'&&offer?{available:1}:undefined},
        {topic:'battery',title:'电池续航',finding:'低温放电',version:1,contact:{available:7}}
      ],bound:true}});
    });
    await lookup.route('**/map/*/match',route=>{
      const req=route.request();
      assert.equal(req.method(),'POST');
      assert.equal(new URLSearchParams(req.postData()).get('question'),'谁愿意聊低温开机');
      queries.push(new URL(req.url()).pathname);
      if(queries.length===1)return route.fulfill({json:{state:'suggested',match:{topic:'boot',version:1,contact:{available:1}}}});
      if(queries.length===2)return route.fulfill({status:409,json:{state:'changed'}});
      return route.fulfill({status:404,body:''});
    });
    await lookup.goto(origin+base+'/map?model=1');
    const atlasFrame=lookup.frames().find(f=>f!==lookup.mainFrame());
    await chat.locator('#utterance').click();
    await chat.locator('#quick-actions').getByText('找人讨论').waitFor();
    assert.deepEqual(await atlasFrame.evaluate(()=>{
      const topic={comparisons:[{canDiscuss:true}],contact:{available:1}};
      const other={contact:{available:1}};
      const quick=(items,shown=6)=>contactShortcut(items,{list:'comparisons',shown});
      const more=[{comparisons:Array(6).fill({})},topic];
      return [quick([topic]),quick([topic,other]),quick([{contact:{}}]),
        quick([topic,{contact:{incoming:2}}]),quick(more),quick(more,12),
        quick([{contact:{outgoing:1}}]),quick([{contact:{mine:true}}])];
    }),['','找人讨论','','2 个邀请待回应','找人讨论','','我的交流','我的交流']);
    await chat.locator('#utterance').fill('谁愿意聊低温开机');
    await chat.locator('#send-chat').click();
    const choose=chat.locator('[data-match-scope="group:alpha"]'),messages=chat.locator('#messages');
    await choose.waitFor();
    assert.deepEqual(queries,[]);
    assert.doesNotMatch(await messages.innerText(),/人愿意交流/);
    await choose.click();
    await messages.getByText('1 人愿意交流',{exact:true}).waitFor();
    assert.doesNotMatch(await messages.innerText(),/电池|创业社区/);
    assert.deepEqual(queries,[base+'/map/alpha/match']);
    const trail=messages.locator('.topic-events');
    await trail.getByText('关联活动 · 6').click();
    assert.equal(await trail.locator('[data-topic-event]').count(),4);
    await trail.getByText('下一页').click();
    assert.equal(await trail.locator('[data-topic-event]').count(),2);
    assert.doesNotMatch(await trail.innerText(),/创业者复盘会议|深圳/);
    assert.ok(await trail.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    for(const [id,venue] of [[46,'柏林'],[41,'查看日期']]){
      if(id===41)await trail.getByText('上一页').click();
      const target=trail.locator('[data-topic-event="org-meeting-'+id+'"]');
      assert.ok((await target.innerText()).includes(venue));
      await target.click();
      const panel=chat.locator('#panel');
      await panel.getByText(data.alpha.name+(id-41),{exact:true}).waitFor();
      assert.equal(await panel.locator('.event-topic').getAttribute('href'),
        base+'/research/alpha/boot?version=1&people=1&meeting='+id+'#contacts');
      await panel.locator('[data-act=back]').click();
      await target.waitFor();
      assert.ok(await target.evaluate(el=>document.activeElement===el));
    }
    assert.deepEqual(await atlasFrame.evaluate(()=>{
      const topic=memberFindings().find(f=>f.topic==='boot'&&f.scope==='group:alpha');
      switchTimeline('replay');
      const cut=atlasIndexForScope().byKey.get('org-meeting-45').pub-1;
      goDay(dayOf(cut),1);
      setCursor(cut);
      return topicEvents(topic).map(m=>m.id);
    }),['org-meeting-46']);
    await messages.locator('[data-topic-event="org-meeting-46"]').waitFor();
    assert.equal(await messages.locator('[data-topic-event]').count(),1);
    assert.equal(await atlasFrame.evaluate(()=>discoveryResults('样机冷启动').hits.some(m=>m.matchedTopic)),false);
    await atlasFrame.evaluate(()=>switchTimeline('days'));
    assert.equal(await atlasFrame.evaluate(()=>discoveryResults('样机冷启动 柏林').hits.filter(m=>m.matchedTopic).length),5);
    await trail.getByText('关联活动 · 6').waitFor();
    offer=false;
    await lookup.evaluate(()=>refreshContext());
    await messages.getByText(/暂无可邀请/).waitFor();
    await trail.locator('summary').click();
    await trail.locator('[data-topic-event]').first().click();
    await chat.locator('#panel [data-act=close]').waitFor();
    assert.equal(await chat.locator('#panel .event-topic').count(),0);
    await chat.locator('#panel [data-act=close]').click();
    await chat.locator('#utterance').fill('谁愿意聊低温开机');
    await chat.locator('#send-chat').click();
    await choose.click();
    await messages.getByText(/议题已更新/).waitFor();
    assert.equal(await messages.getByText(/暂无可邀请/).count(),1);
    await messages.getByText('换个组织').click();
    await chat.locator('[data-match-scope="group:beta"]').first().click();
    await lookup.locator('#atlas-status').getByText(/登录状态已变化/).waitFor();
    assert.equal(queries[2],base+'/map/beta/match');
    assert.equal(await lookup.locator('iframe').count(),0);
    await lookup.close();
    const page=await newPage(1440);
    const map=page.frameLocator('#atlas');
    let releaseFindings;
    const heldFindings=new Promise(resolve=>{releaseFindings=resolve;});
    await page.route('**/alpha/findings',async route=>{await heldFindings;await route.continue();},{times:1});
    await page.goto(origin+base+'/map');
    await map.locator('#day-records').getByText(/2 场/).waitFor();
    await map.locator('#utterance').fill(data.alpha.title);
    assert.ok(await map.locator('#send-chat').isDisabled());
    await map.locator('#messages').getByText(/可以先输入问题/).waitFor();
    await map.locator('#utterance').press('Enter');
    assert.equal(await map.locator('#utterance').inputValue(),data.alpha.title);
    assert.equal(await map.locator('#messages [data-open-finding]').count(),0);
    releaseFindings();
    await map.locator('#send-chat:enabled').waitFor();
    await map.locator('#send-chat').click();
    await map.locator('#messages [data-open-finding]').first().waitFor();
    await map.locator('#quick-actions').getByText('1 项待跟进').waitFor();
    await map.locator('#expand-chat[data-due]').waitFor({state:'attached'});
    assert.deepEqual(await page.evaluate(()=>[...window.memberDueTopics]),['group:alpha/common-topic']);
    assert.equal(await map.locator('#atlas [data-activity=due]').count(),1);
    await map.locator('#fold-chat').click();
    assert.ok(reads.filter(r=>r.kind==='meetings').every(r=>r.limit===1000));
    await page.waitForFunction(()=>window.memberMapFindings.length===2);
    const unchanged=page.waitForResponse(r=>r.url().includes('/findings')&&r.status()===304);
    await page.evaluate(async()=>{const original=window.memberMapFindings;await refreshContext();
      if(original!==window.memberMapFindings)throw Error('An unchanged publication repainted the map');});
    await unchanged;
    assert.deepEqual(reads.filter(r=>r.org==='beta'&&r.kind==='meetings').slice(0,2).map(r=>r.after),[0,50]);
    includeCall=true;
    await page.evaluate(()=>refreshContext());
    await page.waitForFunction(()=>window.memberCallReminders.length===1);
    await map.locator('#atlas [data-activity=due]').nth(1).waitFor({state:'attached'});
    await map.locator('#utterance').fill('我的提醒');
    await map.locator('#send-chat').click();
    const reminder=map.locator('a[href$="/calls/71#followup"]').first();
    await reminder.waitFor();
    assert.equal(await map.locator('#quick-actions [data-question="我的提醒"]').count(),0);
    assert.match(await reminder.innerText(),/会后回访.*1970-01-01 08:00[+]08:00/);
    individual=true;
    await page.evaluate(()=>refreshContext());
    const tasks=map.locator('#messages a[href*="?review=1#request-"]');
    await tasks.nth(1).waitFor();
    assert.equal(await tasks.count(),2);
    assert.equal(await tasks.nth(1).getAttribute('href'),base+'/calls/71?review=1#request-'+'2'.repeat(64));
    assert.equal(await tasks.first().getAttribute('target'),'_parent');
    assert.equal(await map.locator('#expand-chat').getAttribute('title'),'收起对话 · 有 4 项待跟进');
    assert.equal(await map.locator('#atlas [data-activity=due]').count(),2);
    callReminded=false;
    await page.evaluate(()=>refreshContext());
    await reminder.waitFor({state:'detached'});
    assert.equal(await tasks.count(),2);
    assert.equal(await map.locator('#expand-chat').getAttribute('aria-description'),'有 3 项待跟进');
    individual=false;
    callReminded=true;
    includeCall=false;
    await page.evaluate(()=>refreshContext());
    await reminder.waitFor({state:'detached'});
    assert.equal(await map.locator('#atlas [data-activity=due]').count(),1);
    assert.equal(await tasks.count(),0);
    await map.locator('#fold-chat').click();
    bound.delete('alpha');
    await map.locator('#day-records').getByText(/1 场/).waitFor();
    await map.locator('#map-query').fill('会议');
    await map.locator('#discovery').getByText(data.beta.name,{exact:true}).waitFor();
    assert.equal(await map.getByText(data.alpha.name,{exact:true}).count(),0);
    bound.add('alpha');
    await map.locator('#discovery').getByText(data.alpha.name,{exact:true}).waitFor();
    await map.locator('#map-query').press('Escape');
    assert.ok(await page.locator('#org-selector').isVisible());
    assert.ok(await map.locator('#map-org').isHidden(),'the portal already owns the organization selector');
    assert.ok(await map.locator('#menu').isHidden(),'the portal already links to this organization’s research');
    for(const selector of ['#map-add','[data-map-start=discuss]']){
      assert.ok(await map.locator(selector).isHidden(),'governed atlas must not offer '+selector);
    }
    await map.locator('#globe').click();
    await map.locator('#utterance').fill(data.alpha.title);
    await map.locator('#send-chat').click();
    const answer=map.locator('#messages [data-open-finding]');
    await answer.first().waitFor();
    assert.equal(await answer.first().getAttribute('data-scope'),'group:alpha');
    assert.ok(await map.locator('#recipient').isHidden());
    assert.ok(await map.locator('#chat-answer-method').isHidden());
    await map.locator('#fold-chat').click();
    await map.locator('#flat').click();
    assert.equal(await map.locator('#search-kind [value=info]').textContent(),'群消息');
    await map.locator('#map-query').fill('会议');
    await map.locator('#discovery').getByText(data.alpha.name,{exact:true}).waitFor();
    await map.locator('#discovery').getByText(data.beta.name,{exact:true}).waitFor();
    await capture(page,'双组织检索');
    await map.locator('#discovery').getByText(data.beta.name,{exact:true}).click();
    await map.getByRole('heading',{name:data.beta.name}).waitFor();
    const deepLink=await map.getByRole('link',{name:/成员地图链接/}).getAttribute('href');
    const deep=new URL(deepLink,origin);
    assert.equal(deep.pathname,base+'/map');assert.equal(deep.searchParams.get('org'),'beta');assert.equal(deep.searchParams.get('meeting'),'73');
    await map.getByRole('button',{name:'查看议题与共享证据'}).click();
    await page.waitForURL(origin+base+'/research/beta/common-topic?meeting=73');
    await page.getByRole('heading',{name:data.beta.title}).waitFor();
    await page.goBack();
    // The input mounts before either organization's initial reads finish.
    // Wait for both meeting pages and both findings before measuring a new navigation.
    await map.locator('#day-records').getByText(/2 场/).waitFor();
    await page.waitForFunction(()=>window.memberMapFindings?.length===2);
    const beforeSwitch=reads.length;
    await page.locator('#org-selector').selectOption('alpha');
    await page.waitForURL(origin+base+'/map?org=alpha');
    await map.locator('#day-records').getByText(/1 场/).waitFor();
    await page.waitForFunction(()=>window.memberMapFindings?.length===1);
    const caption=map.locator('#atlas [data-map-caption]');
    await caption.getByText(data.alpha.name,{exact:true}).waitFor();
    assert.match(await caption.textContent(),/柏林.*11:55.*待跟进/);
    assert.equal(await map.locator('#atlas [data-hit]').count(),1);
    await map.locator('#atlas [data-hit]').press('Enter');
    await map.getByRole('heading',{name:data.alpha.name}).waitFor();
    await map.locator('#panel [data-act=close]').click();
    await caption.waitFor();
    const selectedReads=reads.slice(beforeSwitch);
    assert.ok(selectedReads.some(r=>r.kind==='findings') && selectedReads.some(r=>r.kind==='meetings'));
    assert.ok(selectedReads.every(r=>r.org==='alpha'),JSON.stringify(selectedReads));
    await map.locator('#map-query').fill('会议');
    await map.locator('#discovery').getByText(data.alpha.name,{exact:true}).waitFor();
    assert.equal(await map.getByText(data.beta.name,{exact:true}).count(),0);
    await map.locator('#map-query').fill('范围');await map.getByText(data.alpha.title,{exact:true}).click();
    await page.waitForURL(origin+base+'/research/alpha/common-topic');
    await page.goto(origin+base+'/map?org=alpha&meeting=73');
    await page.locator('#atlas-status').getByText(/已撤下或不在/).waitFor();
    assert.ok(await map.getByRole('heading',{name:data.beta.name}).isHidden());
    const phone=await newPage(390);const phoneMap=phone.frameLocator('#atlas');
    await phone.goto(deep.href);await phoneMap.getByRole('heading',{name:data.beta.name}).waitFor();
    assert.ok(await phoneMap.getByRole('button',{name:'查看议题与共享证据'}).isVisible());
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await capture(phone,'手机成员深链');
    const frame=phone.frames().find(f=>f.url().includes(base+'/atlas'));
    await frame.goto(origin+base+'/atlas?org=beta#create');
    await frame.waitForURL(url=>url.hash==='#map');
    assert.ok(await phoneMap.locator('#create-form').isHidden(),'the old create bookmark is read-only on this map');
    await phone.getByRole('link',{name:'组织研究',exact:true}).click();await phone.waitForURL(origin+base+'/research?org=beta');
    await phone.route("**/beta/findings*", route => route.fulfill({status:503,body:""}));
    await phone.goto(deep.href);
    const retry = phone.getByRole("link",{name:"重试",exact:true});
    await retry.waitFor();
    assert.equal(await phone.locator("iframe").count(),0);
    await phone.unroute("**/beta/findings*");
    await retry.click();
    await phone.waitForURL(deep.href);
    await phoneMap.getByRole("heading",{name:data.beta.name}).waitFor();
    await phone.close();
    await page.goto(origin+base+'/map');
    await map.locator('#day-records').getByText(/2 场/).waitFor();
    messageRevision='初稿:42';
    await page.evaluate(()=>refreshContext());
    await page.waitForFunction(()=>window.memberMapMessages.length===1);
    assert.deepEqual(reads.filter(r=>r.kind==='messages').map(r=>r.org),['alpha']);
    await map.locator('#map-query').fill('QZ研究');
    await map.locator('[data-item="room-note:42"]').first().click();
    await map.getByRole('heading',{name:'柏林小组'}).waitFor();
    assert.equal(await map.getByRole('link',{name:'查看回复上下文'}).getAttribute('href'),
      base+'/sources/cite/42?original=reply-stamp');
    const topicLink=map.locator('#panel .event-topic:not([data-contacts])');
    await topicLink.waitFor();
    assert.equal(await topicLink.getAttribute('href'),base+'/research/alpha/common-topic?version=2');
    const peopleLink=map.locator('#panel [data-contacts]');
    assert.equal(await peopleLink.getAttribute('href'),base+'/research/alpha/common-topic?version=2&people=1#contacts');
    assert.match(await peopleLink.innerText(),/1 人愿意交流/);
    // A completed background match changes the member's notice without
    // reloading the unchanged group messages or implying a reviewed challenge.
    const desk=page.locator('.wa-workspace-entry');
    reviewSuggestions=[{source:42,edit:0,topic:'common-topic',version:2,title:'夜间观星',watching:false,reviewLabel:'核对条件',
      original:base+'/sources/cite/42?original=reply-stamp'}];
    await page.evaluate(()=>refreshContext());
    assert.equal(await desk.getAttribute('href'),base+'/workspace');
    const updates=page.locator('#wa-updates-entry');
    assert.match(await updates.getAttribute('aria-label'),/1 条相关资料待核对/);
    await updates.click();
    const candidate=page.locator('#atlas-updates').getByRole('link',{name:/夜间观星 · 核对原文.*我的验证 · v2 · 核对条件/});
    assert.equal(await candidate.getAttribute('href'),reviewSuggestions[0].original);
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:width===390?844:900});
      const dialog=page.locator('#atlas-updates');
      const box=await dialog.boundingBox();
      assert.ok(box.x>=0 && box.x+box.width<=width);
      assert.equal(await candidate.locator('small').evaluate(el=>getComputedStyle(el).display),'block');
      if(output)await dialog.screenshot({path:path.join(output,'推荐-'+width+'.png')});
    }
    await page.keyboard.press('Escape');
    assert.equal(reads.filter(r=>r.kind==='messages').length,1);
    const review=map.locator('#panel a[href$="/sources/cite/42"]');
    await review.filter({hasText:'核对建议'}).waitFor();
    reviewSuggestions=[{...reviewSuggestions[0],edit:1}];
    await page.evaluate(()=>refreshContext());
    assert.equal(await review.textContent(),'关联议题');
    reviewSuggestions=[];
    await page.evaluate(()=>refreshContext());
    assert.equal(await updates.isHidden(),true);
    messageRevision='初稿:43';
    await page.evaluate(()=>refreshContext());
    await page.waitForFunction(()=>window.memberMapMessages.length===2);
    assert.equal(reads.filter(r=>r.kind==='messages').at(-1).after,42);
    messageRevision='修订:43';
    await page.evaluate(()=>refreshContext());
    await map.getByText('QZ研究 修订 地点：柏林',{exact:true}).first().waitFor();
    assert.equal(await topicLink.count(),0);
    assert.equal(reads.filter(r=>r.kind==='messages'||r.kind==='changes').at(-1).kind,'changes');
    assert.deepEqual(await page.evaluate(()=>window.memberMapMessages.map(row=>row.id)),[42,43]);
    // An edit can land after the directory read but before the first full page.
    await page.route('**/map/alpha/messages?*',route=>{
      messageRevision='二次核对:43';
      return route.continue();
    },{times:1});
    messageRevision='重新授权:43';
    await page.evaluate(()=>refreshContext());
    assert.equal(reads.filter(r=>r.kind==='messages'||r.kind==='changes').at(-1).kind,'messages');
    assert.match(await page.evaluate(()=>window.memberMapMessages[0].body),/二次核对/);
    assert.equal(reads.filter(r=>r.kind==='messages').at(-1).after,0);
    messageRevision='修订:43';
    await page.evaluate(()=>refreshContext());
    await capture(page,'组织群消息');
    const sourcePage=await newPage(390);
    await sourcePage.goto(origin+base+'/map?org=alpha&message=42');
    await sourcePage.frameLocator('#atlas').getByRole('heading',{name:'柏林小组'}).waitFor();
    await sourcePage.goto(origin+base+'/map?org=beta&message=42');
    await sourcePage.locator('#atlas-status').getByText(/消息已撤下或不在/).waitFor();
    await sourcePage.close();
    await page.goto(origin+base+'/map');
    await page.waitForFunction(()=>window.memberMapMessages.length===2);
    await map.locator('#utterance').fill('QZ研究');
    await map.locator('#send-chat').click();
    await map.locator('#messages [data-open-message="42"]').first().click();
    await map.getByRole('heading',{name:'柏林小组'}).waitFor();
    const cite=map.getByRole('link',{name:'关联议题'});
    assert.equal(await cite.getAttribute('href'),'/my/waveacross/sources/cite/42');
    assert.equal(await cite.getAttribute('target'),'_top');
    messageRevision='';
    await page.evaluate(()=>refreshContext());
    await map.getByRole('heading',{name:'此来源不可见'}).waitFor();
    assert.equal(await map.getByText(/QZ研究 修订/).count(),0);
    assert.equal(await cite.count(),0);
    await page.goto(origin+base+'/map');
    await map.locator('#day-records').getByText(/2 场/).waitFor();
    messageRevision='recording:44';
    const rec=await newPage(390);
    await rec.goto(origin+base+'/map?org=alpha');
    await rec.waitForFunction(()=>window.memberMapMessages?.some(item=>item.recording));
    assert.equal(await rec.evaluate(()=>window.memberCallReminders[0].recordingId),44);
    const workspace=rec.locator('.wa-workspace-entry');
    const recordingUpdates=rec.locator("#wa-updates-entry");
    assert.equal(await recordingUpdates.getAttribute("aria-label"),"组织动态，2 条新纪要");
    assert.equal(await workspace.getAttribute("href"),base+"/workspace");
    const fm=rec.frameLocator('#atlas');
    await fm.locator('#utterance').fill('会后跟进');
    await fm.locator('#send-chat').click();
    const suggestion=fm.locator('#messages [data-recording-reminder="44"]');
    await suggestion.waitFor();
    assert.match(await fm.locator('#messages').innerText(),/请补做一次启动验证/);
    await suggestion.click();
    await fm.locator('#messages [data-remind="day"]').waitFor();
    assert.equal(reminded,false);
    await fm.locator('#utterance').fill('低温启动复测');
    await fm.locator('#send-chat').click();
    await fm.locator('[data-id="recording-44"]').first().click();
    const detail=fm.getByRole('link',{name:'纪要与提醒'});
    assert.match(await fm.locator('#panel .event-topic:not([data-contacts])').innerText(),/器件测量范围/);
    assert.equal(await detail.getAttribute('href'),base+'/recordings/44');
    const sourceLinks=fm.locator('#panel .recap-source');
    assert.deepEqual(await sourceLinks.evaluateAll(rows=>rows.map(a=>a.getAttribute('href'))),
      [2,3].map(n=>base+'/sources/cite/44?original=abc&line='+n+'#line-'+n));
    await fm.locator('#panel [data-remind="day"]').click();
    await fm.locator('#panel [data-remind="clear"]').waitFor();
    assert.equal(reminded,true);
    const recFrame=rec.frames().find(f=>f!==rec.mainFrame());
    const visibleCities=()=>recFrame.waitForFunction(()=>{
      const m=atlasIndexForScope().byKey.get('recording-44');
      const top=byId('map-query').getBoundingClientRect().bottom;
      const bottom=panel.getBoundingClientRect().top;
      const rect=atlas.getBoundingClientRect();
      return places(m).length===2&&places(m).every(id=>{
        const [x,y]=project(point(id));
        return x>0&&x<rect.width&&y+rect.top>top&&y+rect.top<bottom;
      });
    },null,{timeout:5000});
    await visibleCities();
    await fm.locator('#globe').evaluate(btn=>btn.click());
    await visibleCities();
    await capture(rec,'共享录制');
    messageRevision='';
    await rec.evaluate(()=>refreshContext());
    await rec.waitForFunction(()=>!window.memberMapMessages.length&&!window.memberCallReminders.length);
    await detail.waitFor({state:'detached'});
    const closePreview=fm.getByRole('button',{name:'关闭面板'});
    if(await closePreview.isVisible())await closePreview.click();
    await fm.locator('#utterance').click();
    await fm.locator('#messages').getByText(/当前范围内没有可查看的会后跟进建议/).waitFor();
    await suggestion.waitFor({state:'detached'});
    assert.doesNotMatch(await fm.locator('#messages').innerText(),/请补做一次启动验证/);
    assert.equal(await recordingUpdates.isHidden(),true);
    assert.equal(await workspace.getAttribute("href"),base+"/workspace");
    includeCall=true;
    messageRevision='recording:44';
    await rec.evaluate(()=>refreshContext());
    const callButton=fm.locator('#messages [data-call-reminder="71"]').last();
    await callButton.waitFor();
    const mixedAnswer=await fm.locator('#messages').innerText();
    assert.ok(mixedAnswer.indexOf('请补做一次启动验证')>=0&&mixedAnswer.indexOf('请补做一次启动验证')<mixedAnswer.indexOf('请补充现场照片'));
    assert.doesNotMatch(mixedAnswer,/样机已到货/);
    await fm.locator('#fold-chat').click();
    await callButton.waitFor({state:'detached'});
    await fm.locator('#utterance').fill('会后跟进');
    await fm.locator('#send-chat').click();
    await fm.locator('#messages [data-call-reminder="71"]').last().waitFor();
    await capture(rec,'两种会议跟进');
    await callButton.click();
    await fm.locator('#messages [data-call-reminder="71"][data-remind="day"]').last().waitFor();
    await fm.locator('#messages [data-go="preview"][data-id="call-71"]').last().click();
    assert.match(await fm.locator('#panel .event-topic:not([data-contacts])').innerText(),/器件测量范围/);
    const panelCall=fm.locator('#panel [data-call-reminder="71"]');
    await fm.locator('#panel').getByText('样机已到货').waitFor();
    assert.equal(await fm.getByRole('link',{name:'查看会后记录'}).getAttribute('href'),base+'/calls/71');
    assert.equal(await sourceLinks.first().getAttribute('href'),base+'/calls/71/cite/311?original=abc&reply=def');
    assert.equal(await sourceLinks.first().locator('small').innerText(),'回复「<确认到货时间>」');
    assert.equal(await sourceLinks.last().getAttribute('href'),base+'/calls/71/cite/312?original=ghi');
    assert.equal(await sourceLinks.last().getAttribute('target'),'_parent');
    // Enter from search without an open chat, which also hides the projection controls.
    const short=await newPage(320);
    await short.setViewportSize({width:320,height:568});
    await short.goto(origin+base+'/map?org=alpha');
    await short.waitForFunction(()=>window.memberMapCalls?.length);
    const shortFrame=short.frameLocator('#atlas');
    const modes=shortFrame.locator('#map-controls');
    await modes.waitFor({state:'visible'});
    await shortFrame.locator('#map-query').fill('会后回访');
    await shortFrame.locator('#found-items [data-item="call-71"]').click();
    const nextStep=shortFrame.locator('#panel .recap-source').last();
    await nextStep.waitFor();
    await modes.waitFor({state:'hidden'});
    assert.ok(await nextStep.evaluate(a=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      return rect('panel').top>=rect('map-query').bottom && a.getBoundingClientRect().bottom<=rect('rail').top;
    }),'Both citations fit above the timeline on a short phone');
    await shortFrame.getByRole('button',{name:'关闭面板'}).click();
    await modes.waitFor({state:'visible'});
    // A landscape phone shares its height with the portal header and org selector.
    await short.setViewportSize({width:844,height:290});
    const camera=shortFrame.locator('#camera-settings > summary');
    await camera.click();
    const zoom=shortFrame.getByRole('button',{name:'放大',exact:true});
    await zoom.click({timeout:3000});
    await short.keyboard.press('Escape');
    assert.ok(await camera.evaluate(el=>el===document.activeElement));
    await short.close();
    await panelCall.click();
    await fm.locator('#panel [data-call-reminder="71"][data-remind="clear"]').waitFor();
    await capture(rec,'会后回访');
    // Simulate tab backgrounding. Do not keep the old quote while reopening.
    await recFrame.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.doesNotMatch(await fm.locator('#panel').innerText(),/请补充现场照片|样机已到货/);
    await recFrame.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await fm.locator('#panel').getByText('样机已到货').waitFor();
    await panelCall.click();
    await fm.locator('#panel [data-call-reminder="71"][data-remind="day"]').waitFor();
    actionVisible=false;
    await panelCall.click();
    await fm.locator('#panel').getByText('样机已到货').waitFor({state:'detached'});
    assert.equal(callReminded,false);
    assert.doesNotMatch(await fm.locator('#panel').innerText(),/请补充现场照片/);
    await closePreview.click();
    await fm.locator('#utterance').click();
    await callButton.waitFor({state:'detached'});
    includeCall=false;
    messageRevision='';
    await rec.close();
    // The first six replies must stay put while the next page is in flight.
    const scroll=await newPage(390);
    const calls=Array.from({length:12},(_,i)=>({
      id:100-i,title:'讨论 '+i,areas:[],count:0,at:new Date(now-(i+2)*60000).toISOString(),
      ended:new Date(now-(i+1)*60000).toISOString()
    }));
    await scroll.route('**/map/alpha/findings',route=>route.fulfill({json:{calls,items:[]}}));
    let release;
    const wait=new Promise(resolve=>{release=resolve;});
    await scroll.route('**/map/alpha/call-cards?*',async route=>{
      const after=new URL(route.request().url()).searchParams.get('after');
      if(after){assert.equal(after,'93');await wait;}
      const items=(after?calls.slice(8):calls.slice(0,8)).map(({id})=>({id,version:'abc',action:'请核对 '+id}));
      await route.fulfill({json:{items,next:after?null:93}});
    });
    await scroll.goto(origin+base+'/map?org=alpha');
    const panel=scroll.frameLocator('#atlas'),list=panel.locator('#messages'),more=list.locator('[data-more-reminders]');
    await scroll.waitForFunction(()=>window.memberMapCalls.length===12);
    await panel.locator('#utterance').fill('会后跟进');
    await panel.locator('#send-chat').click();
    await more.scrollIntoViewIfNeeded();
    const offset=await list.evaluate(e=>e.scrollTop);
    assert.ok(offset>80);
    await more.click();
    await list.getByText(/正在读取更多会议/).waitFor();
    assert.ok(Math.abs(await list.evaluate(e=>e.scrollTop)-offset)<8, 'Keep the current meeting in view while loading');
    assert.equal(await list.locator('[data-call-reminder]').count(),6);
    release();
    await list.locator('[data-call-reminder]').nth(11).waitFor();
    assert.ok(Math.abs(await list.evaluate(e=>e.scrollTop)-offset)<8);
    await scroll.close();
    activeOrgs.delete('alpha');
    await page.locator('#atlas-status').getByText(/登录状态已变化/).waitFor();
    assert.equal(await page.locator('iframe').count(),0);
    assert.equal((await page.request.get(origin+base+'/map?org=alpha&meeting=41')).status(),404);
    await page.getByRole('link',{name:'重新进入'}).click();
    await map.locator('#day-records').getByText(/1 场/).waitFor();
    await map.locator('#map-query').fill('会议');await map.locator('#discovery').getByText(data.beta.name,{exact:true}).waitFor();
    assert.equal(await map.getByText(data.alpha.name,{exact:true}).count(),0);
    await page.waitForFunction(()=>window.memberMapFindings.length===1);
    // Hold a response that was authorized before signout, then let the normal catalog polling revalidate.
    delayFinding=true;
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await waiting;signedIn=false;
    await page.locator('#atlas-status').getByText(/登录状态已变化/).waitFor();
    assert.equal(await page.locator('iframe').count(),0);
    const lateRead=page.waitForResponse(r=>r.url().includes('/beta/findings')&&r.status()===200);
    lateResponse();lateResponse=null;
    await lateRead;
    await page.waitForFunction(()=>typeof refreshContext==='function');
    // Let the late fetch parse and the client's promise queue drain.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(()=>window.memberMapFindings.length),0);
    assert.deepEqual(await page.evaluate(()=>[window.memberOrganizations.length,window.memberMapMessages.length]),[0,0]);
    assert.ok(await page.locator('#org-selector').isDisabled());
    await capture(page,'身份失效');
    await page.getByRole('link',{name:'重新进入'}).click();
    await page.waitForURL(origin+base+'/map');
    assert.equal(await page.locator('iframe').count(),0);
    assert.equal((await page.request.get(deep.href)).status(),403);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    console.log('Shipped portal JS/CSS + bundled map with simulated memberships/HTTP: scoped topic suggestions, paged event return, replay, reviewed sources, mixed meeting actions, stale quotes, private reminders, two organizations, scoped deep links, topic return, mobile, membership revocation and signout during an in-flight authorized read passed.');
  }finally{
    lateResponse?.();await browser.close();await new Promise(resolve=>server.close(resolve));
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});

async function verifyPersonal(newPage,origin){
  const page=await newPage(390),frame=page.frameLocator('#atlas'),dialog=page.locator('#atlas-model');
  const picker=frame.locator('#composer-scope'),input=frame.locator('#utterance');
  const dummy='fixture-personal-key',question=data.alpha.title+'的结论是什么？',calls=[];
  await page.route('**/map/alpha/pi/*',async route=>{
    const req=route.request(),action=req.url().split('/').pop(),body=new URLSearchParams(req.postData());
    assert.ok(!req.postData().includes(dummy));
    assert.equal(body.get('provider'),'deepseek');
    assert.equal(req.headers()['x-waveacross-model-key'],action==='stream'?dummy:undefined);
    calls.push(action);
    if(calls.length===3)return route.fulfill({status:409,json:{state:'off'}});
    if(action==='resolve')return route.fulfill({json:{key:'trial.'+'a'.repeat(64),tools:{
      read_finding:'研究判断',read_evidence:'出处',read_reminder:'我的提醒',read_contacts:'交流意愿'}}});
    assert.equal(action,'stream');
    assert.deepEqual(JSON.parse(body.get('prompts')),[question]);
    return route.fulfill({status:422,json:{state:'provider'}});
  });
  await page.goto(origin+base+'/map?org=alpha&personal=1');
  await input.fill(question);
  await picker.click();
  assert.ok(await dialog.locator('.btn-close').evaluate(el=>el===document.activeElement));
  await dialog.locator('input').fill(dummy);
  await page.keyboard.press('Escape');
  assert.equal(await dialog.locator('input').inputValue(),'');
  assert.equal(await input.inputValue(),question);
  await picker.click();
  await dialog.locator('input').fill(dummy);
  await dialog.locator('[type=submit]').click();
  assert.equal(await picker.innerText(),'Flash');
  assert.deepEqual(calls,[]);
  await frame.locator('#send-chat').click();
  await frame.locator('#messages').getByText(/密钥或余额/).first().waitFor({timeout:6000});
  assert.deepEqual(calls,['resolve','stream']);
  for(const context of page.frames()){
    assert.ok(await context.evaluate(value=>![document.documentElement.outerHTML,
      JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(s=>s.includes(value)),dummy));
  }
  await picker.click();
  await dialog.locator('[data-forget]').click();
  assert.equal(await picker.innerText(),'模型');
  await picker.click();
  await dialog.locator('input').fill(dummy);
  await dialog.locator('[type=submit]').click();
  await input.fill(question);
  await frame.locator('#send-chat').click();
  await page.waitForFunction(()=>!window.memberPiModel && !window.askMemberPi,null,{timeout:5000});
  assert.equal(await picker.innerText(),'私人查询');
  assert.deepEqual(calls,['resolve','stream','resolve']);
  await page.close();
}

async function verifyPi(newPage,origin){
  // The real Pi runtime must call the scoped read tool, not display provider output.
  const pi=await newPage(390),frame=pi.frameLocator('#atlas'),transcript=frame.locator('#messages');
  const method=frame.locator('#chat-answer-method'),send=frame.locator('#send-chat');
  const input=frame.locator('#utterance');
  const key='trial.'+'a'.repeat(64),otherKey='battery.'+'b'.repeat(64);
  const other={topic:'battery',version:3,title:'续航复盘',finding:'室温八小时'};
  let planStatus='', contact={available:2}, batch=null, available=true, holdRead, reminder=null, revisionReminders=false, earlierOnly=false;
  const writes=[];
  await pi.route('**/research/alpha/common-topic/followup',async route=>{
    const params=new URLSearchParams(route.request().postData());
    assert.equal(params.get('version'),'2');
    writes.push(params.get('action'));
    reminder=params.get('action')==='clear'?null:params.get('action')==='revision'
      ?{after_version:2,ready:false,at:null,when:null}:{at:'2026-06-14T15:00:00Z',when:'2026-06-14 23:00+08:00'};
    await route.fulfill({json:{saved:true}});
  });
  await pi.route('**/map/alpha/findings*',async route=>{
    const response=await route.fetch({headers:{'If-None-Match':''}});
    const data=await response.json();
    if(unlink)data.items[0].origins=[];
    data.items[0].comparisons=unlink?[]:[{report:208,call:71,canDiscuss:available}];
    data.revisionReminders=revisionReminders;
    data.items[0].followup=reminder;
    data.items.push(other);
    await route.fulfill({json:data});
  });
  const dispatches=[];
  let unlink=false, expanded=false, reads=[], prompts=[], resolutions=0, noQuotes=false, revoked=false, hold=true, fail=false;
  const tools={read_finding:'研究判断',read_evidence:'出处',read_reminder:'我的提醒',read_contacts:'交流意愿'};
  const evidencePath='**/map/alpha/evidence?*';
  let withModel=false;
  await pi.route(evidencePath,async route=>{
    const req=route.request(), args=new URL(req.url()).searchParams;
    assert.equal(req.method(),'GET');
    assert.deepEqual(Object.fromEntries(args),{target:'common-topic',version:'2',event:'call/71'});
    const record={topic:'common-topic',title:data.alpha.title,version:2,finding:data.alpha.title+'已复核',
      excerpts:[{call:71,report:208,room:'柏林会',label:'条件不同',href:base+'/calls/71',text:'测试引文'}]};
    return route.fulfill(revoked?{status:409,json:{state:'changed'}}:{json:withModel?{record,key,tools}:{record}});
  });
  await pi.route('**/map/alpha/pi/resolve',async route=>{
    const request=route.request();
    assert.equal(request.method(),'POST');
    const params=new URLSearchParams(request.postData()),q=params.get('question')||'';
    assert.equal(params.get('progress'),'1');
    if(q==='暂停匹配')return route.continue();
    if(q==='慢查询')return route.fulfill({contentType:'application/x-ndjson',body:'{"done":30,"total":120}\n{"state":"timeout"}\n'});
    if(q==='缺少最后一页')return route.fulfill({contentType:'application/x-ndjson',body:'{"done":30,"total":120}\n'});
    resolutions++;
    if(q==='器件测量范围与续航复盘')return route.fulfill({json:{key:null,choices:[
      {topic:'common-topic',version:2},{topic:'battery',version:3},{topic:'hidden',version:4}]}});
    const selected=q==='未命中'?null:q.includes(other.title)?otherKey:params.get('key')||key;
    await route.fulfill({json:params.get('key')===selected?{key:selected}:{key:selected,tools}});
  });
  await pi.route('**/map/alpha/pi/stream',async route=>{
    const body=new URLSearchParams(route.request().postData());
    assert.ok([key,otherKey].includes(body.get('key')));
    const questions=JSON.parse(body.get('prompts'));
    assert.ok(questions.length<=6 && questions.every(q=>typeof q==='string'));
    assert.ok(!body.has('tools')&&!body.has('model')&&!body.has('messages'));
    prompts.push(questions);
    const name=['请核对这个议题的出处和原文','依据呢？'].includes(questions.at(-1))?'read_evidence':'read_finding';
    const chunk=(delta,finish_reason=null)=>'data: '+JSON.stringify({id:'qa',model:'test',object:'chat.completion.chunk',choices:[{index:0,delta,finish_reason}]})+'\n\n';
    if(hold)return route.continue();
    if(fail)return route.fulfill({status:503,json:{state:'unavailable'}});
    if(batch){
      // Prevent a regressed loop from generating unbounded test traffic.
      const {names,reason='tool_calls',invalid}=batch;
      batch=null;
      fail=true;
      const calls=names.map((name,index)=>chunk({tool_calls:[
        {index,id:'call_'+prompts.length+'_'+index,type:'function',function:{name,arguments:index===invalid?'{"unexpected":1}':'{}'}}
      ]})).join('');
      return route.fulfill({contentType:'text/event-stream',body:
        chunk({role:'assistant'})+calls+chunk({},reason)+'data: [DONE]\n\n'});
    }
    await route.fulfill({contentType:'text/event-stream',body:
      chunk({role:'assistant',tool_calls:[{index:0,id:'call_'+prompts.length,type:'function',function:{name,arguments:'{'}}]})+
      chunk({tool_calls:[{index:0,function:{arguments:'}'}}]})+chunk({},'tool_calls')+'data: [DONE]\n\n'});
  });
  await pi.route('**/map/alpha/pi/read',async route=>{
    const body=new URLSearchParams(route.request().postData());
    if(body.get('key')===otherKey)return route.fulfill({json:{...other,excerpts:[]}});
    assert.equal(body.get('key'),key);
    assert.equal(body.has('question'),false);
    reads.push(body.get('tool'));
    // Periodic permission refreshes carry both visibility flags. They are not Pi tool calls.
    if(!body.has('include_contacts'))dispatches.push(body.get('tool'));
    const withhold=noQuotes;
    if(holdRead) {
      const wait=holdRead;
      holdRead=null;
      await wait;
    }
    const evidence=body.get('tool')==='read_evidence'||body.get('include_sources')==='1';
    if(body.get('tool')==='read_finding')await new Promise(resolve=>setTimeout(resolve,80));
    await route.fulfill(revoked?{status:409,json:{state:'changed'}}:{json:{
      topic:'common-topic',title:data.alpha.title,version:2,finding:data.alpha.title+'已复核',
      next:planStatus?'':'验证下一批样机',plan_status:planStatus,conditions:'使用同批电池',
      ...(body.get('tool')==='read_reminder'?{followup:reminder}:{}),
      ...(body.get('tool')==='read_contacts'||body.get('include_contacts')==='1'?{contact}:{}),
      needs_review:earlierOnly,
      sources:evidence&&!withhold&&!earlierOnly?[{name:'测试台',excerpt:'本版原始摘录'}]:[],
      excerpts:withhold?[]:earlierOnly?[{label:'早期记录 · 首版依据',room:'筹备会',href:base+'/calls/70',text:'最初计划'}]:[
        {call:71,report:208,label:'条件不同',room:'柏林会',href:base+'/calls/71',text:'测试引文 <i>纯文本</i>'},
        ...(expanded?[
          {source:42,edit:0,label:'首次提交',room:'柏林小组',href:base+'/sources/cite/42',text:'获准的群消息'},
          {source:42,edit:1,label:'不同修订',room:'另一版',href:base+'/sources/cite/42',text:'与地图版本不一致'},
          {label:'旧版',room:'另一组',href:base+'/calls/71',text:'只有相同链接'}
        ]:[])]
    }});
  });
  // A workspace without a provider can inspect the same linked event,
  // then use ordinary member search without sending any prompt.
  await pi.goto(origin+base+'/map');
  const search=frame.locator('#map-query'),linked=frame.locator('#found-items [data-item="call-71"]');
  const showEvent=async()=>{
    await search.fill(data.alpha.title);
    await linked.waitFor({timeout:5000});
    assert.equal(await linked.locator('.search-excerpt').innerText(),'关联议题 · '+data.alpha.title);
    assert.equal(await frame.locator('#found-items [data-scope="group:beta"]').count(),0);
    await search.fill('测量范围 回访');
    await linked.click();
    await frame.locator('#panel [data-pi-event="call/71"]').click({timeout:5000});
    await transcript.locator('.pi-source').first().waitFor();
  };
  await showEvent();
  assert.equal(await frame.locator('#composer-scope').innerText(),'私人查询');
  assert.equal(await method.innerText(),'关闭依据');
  assert.equal(await input.getAttribute('placeholder'),'找会议、查出处…');
  await input.fill('我的提醒');
  await send.click();
  await transcript.getByText('我的提醒',{exact:true}).first().waitFor();
  assert.equal(await transcript.locator('.pi-source').count(),0);
  await showEvent();
  await search.fill(data.alpha.title);
  await linked.waitFor();
  revoked=unlink=true;
  await pi.evaluate(()=>refreshContext());
  await linked.waitFor({state:'detached',timeout:5000});
  await search.press('Escape');
  await transcript.getByText(/关联已失效/).waitFor({timeout:6500});
  assert.equal(await transcript.locator('.pi-source,[data-pi-retry]').count(),0);
  assert.equal(await frame.locator('#conversation-description').innerText(),'已发布资料 · 仅自己可见');
  assert.equal(await transcript.getByText(/可以直接提问/).count(),0);
  await input.fill('器件测量范围');
  await send.click();
  await transcript.getByText('器件测量范围',{exact:true}).first().waitFor();
  assert.equal(await frame.locator('#conversation-description').innerText(),'共享资料检索 · 仅自己可见');
  assert.deepEqual([reads,prompts,resolutions],[[],[],0]);
  revoked=unlink=false;
  withModel=true;
  await pi.goto(origin+base+'/map?pi=1');
  await input.click();
  assert.ok(await method.isHidden());
  // Pick one agenda from all organizations without forwarding the draft or meeting title.
  hold=false;
  await input.fill('保留草稿');
  await frame.locator('#map-query').fill('会后回访');
  await frame.locator('#found-items [data-item="call-71"]').click();
  // A temporary failure can retry the same selection without sending the draft.
  await pi.route(evidencePath,route=>route.fulfill({status:503}),{times:1});
  await frame.locator('#panel [data-pi-event="call/71"]').click();
  await transcript.locator('[data-pi-retry]').waitFor({timeout:6000});
  assert.equal(await input.inputValue(),'保留草稿');
  assert.deepEqual(prompts,[]);
  const request=pi.waitForRequest(evidencePath);
  await transcript.locator('[data-pi-retry]').click();
  await request;
  assert.deepEqual([reads,resolutions],[[],0]);
  await transcript.locator('.pi-source').first().waitFor();
  assert.equal(await input.inputValue(),'保留草稿');
  assert.match(await frame.locator('#conversation-title').innerText(),/器件社区/);
  assert.deepEqual(writes,[]);
  assert.equal(await frame.locator('#conversation-description').innerText(),'已发布资料 · 仅自己可见');
  assert.equal(await transcript.locator('[data-open-finding]').innerText(),'查看议题 ›');
  // The event already names an edition. Show its evidence before loading Pi.
  assert.deepEqual(prompts,[]);
  assert.equal(await transcript.locator('vaadin-message[data-chat-role="user"]').count(),0);
  assert.equal(await transcript.locator('vaadin-message[data-chat-role="assistant"]').last().evaluate(el=>el.userName),'议题依据 · v2');
  assert.equal(await frame.locator('body').evaluate(el=>el.ownerDocument.defaultView.performance.getEntriesByType('resource').some(r=>r.name.includes('/pi-session.js'))),false);
  // A gateway timeout on the first actual question must leave the authorized evidence available.
  await pi.route('**/map/alpha/pi/stream',route=>route.fulfill({status:504}),{times:1});
  await input.fill('谁愿意交流？');
  await send.click();
  await transcript.getByText(/模型响应超时/).waitFor({timeout:6000});
  assert.ok(await transcript.locator('.pi-source').count());
  await transcript.locator('[data-pi-retry]').click();
  await method.filter({hasText:'新对话'}).waitFor({timeout:6000});
  assert.deepEqual(prompts,[['谁愿意交流？']]);
  assert.equal(await frame.locator('#conversation-description').innerText(),'本地模型 · 仅自己可见');
  // Cancelling map search must keep the same Pi turn, citations and draft.
  // Hit-test actual options: the short map drawing used to clip the entire list.
  await input.fill('接着问');
  const rail=frame.locator('#rail');
  for(const [width,height] of [[320,568],[568,320],[844,390],[1440,900],[390,844]]){
    await pi.setViewportSize({width,height});
    assert.ok(await transcript.evaluate(el=>el.clientHeight>=55),String(width));
    if(height<=390)assert.ok(await rail.isHidden());
    await search.click({timeout:3500});
    await search.fill(data.alpha.title);
    await linked.waitFor();
    assert.match(await frame.locator('#found-count').innerText(),/^\d+ 个结果$/);
    await linked.scrollIntoViewIfNeeded();
    assert.ok(await linked.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }),String(width));
    if(width<600)await frame.locator('#resume-chat').click();
    else await search.press('Escape');
    assert.ok(await input.evaluate(el=>document.activeElement===el));
    assert.equal(await input.inputValue(),'接着问');
    assert.ok(await transcript.locator('.pi-source').count());
    assert.deepEqual(prompts,[['谁愿意交流？']]);
  }
  assert.ok(await rail.isVisible());
  // Keyboard selection opens a related result. The previous quotes leave
  // the DOM and the scoped read has to succeed again on return.
  await search.click();
  await search.fill('会后回访');
  await linked.waitFor();
  await search.press('Enter');
  const previewBack=frame.locator('#panel [data-act=back]');
  await previewBack.waitFor();
  assert.equal(await transcript.locator('.pi-source').count(),0);
  const resumeRead=pi.waitForResponse('**/map/alpha/pi/read');
  await previewBack.click();
  assert.equal((await resumeRead).status(),200);
  await transcript.locator('.pi-source').first().waitFor({timeout:5000});
  assert.equal(await input.inputValue(),'接着问');
  assert.ok(await frame.locator('#discovery').isHidden());
  assert.deepEqual(prompts,[['谁愿意交流？']]);
  // The evidence shortcut is not a user instruction for subsequent turns.
  // Keep actual questions, even an identical one, through the history limit.
  const followups=['谁愿意交流？','请核对这个议题的出处和原文','计划呢？','判断呢？','下一步','然后呢？','现状','依据呢？'];
  for(let i=1;i<followups.length;i++){
    await input.fill(followups[i]);
    await send.click();
    await method.filter({hasText:'新对话'}).waitFor({timeout:6000});
    assert.deepEqual(prompts.at(-1),followups.slice(0,i+1).slice(-6));
    assert.ok(await transcript.locator('.pi-source').count());
  }
  await input.fill('保留草稿');
  // Revalidation must still run while a search covers the conversation.
  await search.click();
  await search.fill(data.alpha.title);
  await linked.waitFor();
  unlink=revoked=true;
  await pi.evaluate(()=>refreshContext());
  await transcript.getByText(/关联已失效/).waitFor({timeout:6500});
  assert.equal(await transcript.locator('.pi-source,[data-pi-retry]').count(),0);
  assert.equal(await input.inputValue(),'保留草稿');
  await linked.waitFor({state:'detached',timeout:5000});
  await search.press('Escape');
  assert.equal(prompts.length,followups.length);
  const nextQuestion=pi.waitForRequest('**/map/alpha/pi/resolve');
  await input.fill(other.title);
  await send.click();
  const fresh=new URLSearchParams((await nextQuestion).postData());
  assert.ok(!fresh.has('target')&&!fresh.has('event')&&!fresh.get('key'));
  await transcript.getByText(other.finding,{exact:true}).waitFor({timeout:6000});
  assert.deepEqual(prompts.at(-1),[other.title]);
  unlink=revoked=false;
  await method.click();
  assert.ok(await method.isHidden());
  hold=true;prompts=[];reads=[];resolutions=0;
  await pi.goto(origin+base+'/map?pi=1&org=alpha');
  await pi.waitForFunction(()=>window.memberMapFindingsReady);
  const ask=async q=>{await input.fill(q);await send.click();};
  await ask('暂停匹配');
  await transcript.getByText('正在匹配议题 · 60 / 120').waitFor({timeout:6000});
  await method.click();
  assert.equal(await input.inputValue(),'暂停匹配');
  await transcript.getByText(/已停止/).waitFor();
  await ask('慢查询');
  await transcript.getByText(/匹配议题超时/).waitFor();
  await ask('缺少最后一页');
  await transcript.getByText('重试').waitFor({timeout:6000});
  assert.equal(prompts.length,0);
  assert.deepEqual(reads,[]);
  await method.click();
  // On a standalone timeout, the app must offer one deliberate retry
  // without suggesting that the selected edition has changed.
  await pi.route('**/map/alpha/pi/stream',route=>route.fulfill({status:504}),{times:1});
  await ask('低温情况');
  await transcript.getByText(/模型响应超时/).waitFor();
  assert.equal(await transcript.getByText(/资料已变化/).count(),0);
  assert.deepEqual(reads,[]);
  const query=pi.waitForRequest('**/pi/stream',{timeout:6000});
  await transcript.locator('[data-pi-retry]').click();
  await query;
  await transcript.getByText('Pi 正在查询…').waitFor({timeout:5000});
  assert.equal(await method.innerText(),'停止');
  await method.click();
  hold=false;
  assert.equal(await input.inputValue(),'低温情况');
  await send.click();
  await transcript.getByText(/测试引文/).waitFor({timeout:6000});
  assert.equal(resolutions,1);
  assert.deepEqual(reads,['read_finding']);
  assert.equal(await transcript.locator('blockquote i').count(),0);
  fail=true;
  await ask('依据呢？');
  await transcript.getByText(/模型暂时不可用/).waitFor({timeout:6000});
  fail=false;
  await transcript.getByText('重试').click();
  await frame.locator('#chat-answer-method').filter({hasText:'新对话'}).waitFor({timeout:5000});
  assert.deepEqual(prompts.at(-1),['低温情况','依据呢？']);
  assert.deepEqual(reads,['read_finding','read_finding','read_evidence']);
  assert.equal(await transcript.locator('[data-open-finding]').count(),1);
  const answers=transcript.locator('vaadin-message[data-chat-role="assistant"]');
  const sendBatch=async(q,names,reason,invalid)=>{
    const before=prompts.length,start=dispatches.length;
    batch={names,reason,invalid};
    await ask(q);
    await method.filter({hasText:'新对话'}).waitFor({timeout:6000});
    fail=false;
    assert.equal(prompts.length,before+1);
    return dispatches.slice(start).sort();
  };
  const F='read_finding',E='read_evidence';
  assert.deepEqual(await sendBatch('请查判断',[F,F,F]),[F]);
  assert.equal(await answers.count(),3);
  assert.equal(await transcript.getByText(/本版原始摘录/).count(),1);
  await method.click();
  assert.deepEqual(await sendBatch('判断与出处',[E,F,E]),[E]);
  assert.equal(await answers.count(),1);
  assert.equal(await answers.last().evaluate(el=>el.userName),'Pi · 判断与出处');
  assert.match(await answers.innerText(),/已复核/);
  const more=answers.locator('.pi-more summary');
  await more.focus();
  await pi.keyboard.press('Enter');
  await answers.getByText(/本版原始摘录/).waitFor();
  await more.click();
  assert.ok(await answers.getByText(/本版原始摘录/).isHidden());
  assert.equal(await transcript.locator('[data-open-finding]').count(),1);
  for(const width of [320,1280,390]){
    await pi.setViewportSize({width,height:760});
    await answers.waitFor();
    assert.ok(await transcript.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok(await transcript.evaluate(el=>el.getBoundingClientRect().top>=0));
  }
  for(const [names,reason,expected,invalid] of [[[E],'length',[]],[[F,'unknown'],'tool_calls',[F]],
    // A malformed evidence call must not widen an otherwise valid finding read.
    [[F,E],'tool_calls',[F],1],
    [[F,'read_reminder','unknown'],'tool_calls',[F]]]){
    // A failed batch must revalidate the previous citation, never publish a partial answer.
    const beforeFailure=reads.length;
    assert.deepEqual(await sendBatch('未完成的追问',names,reason,invalid),expected);
    assert.ok(reads.slice(beforeFailure).includes(E));
    assert.equal(await transcript.getByText(/本版原始摘录/).count(),1);
    await transcript.getByText('重试').click();
    await method.filter({hasText:'新对话'}).waitFor({timeout:6000});
    assert.equal(prompts.at(-1).length,new Set(prompts.at(-1)).size);
    await method.click();
    assert.deepEqual(await sendBatch('判断与出处',[F,E]),[E]);
    assert.equal(await answers.count(),1);
  }
  assert.deepEqual(await sendBatch('只读判断',[F]),[F]);
  await method.click();
  const R='read_reminder',C='read_contacts';
  const extra=tool=>answers.last().locator('[data-pi-extra="'+tool+'"]');
  // A real Flash response for this question asked for two unrelated reads.
  // Keep the finding, do not expose cached offers, and preserve genuine failures.
  await pi.setViewportSize({width:320,height:568});
  const mixedStart=reads.length;
  assert.deepEqual(await sendBatch('What are our next steps?',[R,F,C,R]),[F]);
  await extra(C).waitFor();
  assert.match(await answers.last().innerText(),/验证下一批样机/);
  assert.doesNotMatch(await answers.last().innerText(),/愿意交流|已设提醒/);
  assert.equal(await transcript.locator('[data-remind]').count(),0);
  assert.equal(await extra(R).count(),1);
  assert.ok(await transcript.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await extra('skip').click();
  await extra(R).waitFor({state:'detached'});
  await pi.evaluate(()=>refreshContext());
  assert.ok(reads.slice(mixedStart).every(tool=>tool===F));
  assert.equal(await transcript.getByText('重试').count(),0);
  assert.deepEqual(writes,[]);
  await method.click();
  assert.deepEqual(await sendBatch('判断和我的提醒',[F,R]),[F]);
  revoked=true;
  await extra(R).click();
  await transcript.getByText('重试').waitFor({timeout:5000});
  assert.equal(await transcript.locator('[data-pi-extra],[data-remind],.reply-quote').count(),0);
  revoked=false;
  await method.click();
  planStatus='本次验证已完成';
  assert.deepEqual(await sendBatch('下一次验证是什么？',[F]),[F]);
  assert.match(await answers.last().innerText(),/本次验证已完成/);
  assert.doesNotMatch(await answers.last().innerText(),/验证下一批样机/);
  assert.equal(await transcript.locator('[data-remind]').count(),0);
  planStatus='完成依据待核对';
  assert.deepEqual(await sendBatch('再核对一次',[F]),[F]);
  assert.match(await answers.last().innerText(),/完成依据待核对/);
  assert.equal(await transcript.getByText('本次验证已完成').count(),0);
  assert.equal(await transcript.locator('[data-remind]').count(),0);
  await method.click();
  planStatus='';
  assert.deepEqual(await sendBatch('这个议题有我的提醒吗？',[R,R]),[R]);
  assert.deepEqual(writes,[]);
  assert.equal(await answers.last().evaluate(el=>el.userName),'Pi · 我的提醒');
  const noReminder=answers.last().getByText('这个议题还没有设置个人提醒。',{exact:true});
  await noReminder.waitFor({timeout:5000});
  const controls=transcript.locator('.pi-reminder button[data-remind]:not([data-remind=clear])');
  assert.deepEqual(await controls.allTextContents(),['1 小时后','24 小时后','7 天后']);
  await pi.setViewportSize({width:320,height:568});
  assert.ok(await transcript.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await controls.first().focus();
  await pi.keyboard.press('Enter');
  const clearReminder=transcript.locator('[data-remind="clear"]');
  await clearReminder.waitFor({timeout:5000});
  assert.deepEqual(writes,['hour']);
  assert.deepEqual(await sendBatch('提醒我跟进',[R]),[R]);
  assert.deepEqual(await sendBatch('我的提醒和原文',[E,R]),[E]);
  assert.equal(await clearReminder.count(),0);
  const beforeExpand=prompts.length;
  await extra(R).focus();
  await pi.keyboard.press('Enter');
  await clearReminder.waitFor({timeout:5000});
  await frame.locator('#messages [data-remind=clear]:focus').waitFor({timeout:5000});
  assert.ok(await clearReminder.evaluate(el=>{
    const box=el.getBoundingClientRect(), viewport=el.closest('#messages').getBoundingClientRect();
    return box.top>=viewport.top-1 && box.bottom<=viewport.bottom+1;
  }));
  assert.equal(prompts.length,beforeExpand);
  assert.equal(await clearReminder.count(),1);
  assert.match(await transcript.locator('.pi-reminder').innerText(),/23:00/);
  assert.equal(await clearReminder.innerText(),'取消提醒');
  assert.equal(await transcript.locator('[data-remind]').count(),1);
  assert.equal(await transcript.locator('.pi-more').count(),1);
  assert.deepEqual(writes,['hour']);
  await clearReminder.click();
  await controls.last().waitFor({timeout:5000});
  assert.deepEqual(writes,['hour','clear']);
  await pi.setViewportSize({width:390,height:760});
  await method.click();
  assert.deepEqual(await sendBatch('查会议原文',[E]),[E]);
  assert.deepEqual(await sendBatch('谁愿意和我一起核对？',[C,C]),[C]);
  assert.deepEqual(prompts.at(-1),['查会议原文','谁愿意和我一起核对？']);
  const people=answers.last().locator('a[href$="#contacts"]');
  assert.equal(await people.getAttribute('href'),base+'/research/alpha/common-topic?version=2&people=1#contacts');
  assert.match(await people.innerText(),/2 人愿意交流/);
  assert.equal(await answers.last().locator('[data-remind]').count(),0);
  // Names stay in the portal. Rechecking an offer never sends a second invitation.
  const modal=pi.locator('#atlas-contacts'), invited=[], startUrl=pi.url();
  let offerVisible=true;
  await pi.route('**/research/alpha/common-topic?version=2&people=panel',route=>route.fulfill({
    contentType:'text/html',body:'<section id="contacts">'+(offerVisible?
      '<form method="post" action="'+base+'/research/alpha/common-topic/contact"><input name="version" value="2">'+
      '<input name="target" value="401"><strong>观测员甲</strong><button name="action" value="invite">邀请交流</button></form>':
      '暂无可邀请的成员')+'</section>'}));
  await pi.route('**/research/alpha/common-topic/contact',async route=>{
    invited.push(route.request().postData());
    offerVisible=false;
    await route.fulfill({status:409,json:{message:'交流意愿已变化。'}});
  });
  await people.click();
  await modal.getByText('观测员甲').waitFor({timeout:5000});
  assert.equal(pi.url(),startUrl);
  assert.equal(await transcript.getByText('观测员甲').count(),0);
  assert.equal(invited.length,0);
  await modal.getByText('邀请交流').click();
  await modal.getByText('暂无可邀请的成员').waitFor({timeout:5000});
  assert.equal(invited.length,1);
  assert.match(invited[0],/name="action"\s+invite/);
  assert.equal(await modal.getByText('观测员甲').count(),0);
  await pi.keyboard.press('Escape');
  await modal.waitFor({state:'hidden'});
  await pi.waitForFunction(()=>!document.querySelector('#atlas-contacts #contacts'));
  assert.equal(pi.url(),startUrl);
  const beforeRefresh=prompts.length;
  contact={outgoing:1};
  await pi.evaluate(()=>document.getElementById('governed-atlas').dispatchEvent(new Event('waveacross:refresh')));
  await answers.last().getByText(/1 个邀请已发出/).waitFor({timeout:5000});
  assert.equal(await answers.last().locator('[data-remind]').count(),3);
  assert.equal(prompts.length,beforeRefresh);
  assert.deepEqual(writes,['hour','clear']);
  contact={available:2};
  assert.deepEqual(await sendBatch('谁愿意交流？',[C]),[C]);
  assert.equal(await answers.getByText(/2 人愿意交流/).count(),1);
  assert.deepEqual(await sendBatch('Who can help? Show my reminders and sources.',[C,R,E]),[E]);
  const mixedPrompts=prompts.length;
  assert.equal(await transcript.locator('[data-remind]').count(),0);
  assert.equal(await answers.last().locator('.pi-more').count(),1);
  await extra(C).click();
  await answers.last().getByText(/2 人愿意交流/).waitFor({timeout:5000});
  assert.equal(await transcript.locator('[data-remind]').count(),0);
  assert.equal(await extra(C).count(),0);
  await extra(R).click();
  await controls.first().waitFor({timeout:5000});
  assert.equal(prompts.length,mixedPrompts);
  assert.equal(await controls.count(),3);
  assert.equal(await answers.last().locator('.pi-more').count(),1);
  const updateContacts=async(value,pattern)=>{
    contact=value;
    await pi.evaluate(()=>document.getElementById('governed-atlas').dispatchEvent(new Event('waveacross:refresh')));
    await answers.last().getByText(pattern).waitFor({timeout:5000});
    assert.equal(await controls.count(),3);
    assert.equal(await answers.last().locator('.pi-more').count(),1);
    assert.equal(await answers.getByText(/2 人愿意交流/).count(),0);
  };
  await updateContacts({incoming:1},/1 个邀请待回应/);
  await updateContacts({},/本版暂无可邀请的成员/);
  assert.deepEqual(writes,['hour','clear']);
  revisionReminders=true;
  await pi.evaluate(()=>document.getElementById('governed-atlas').dispatchEvent(new Event('waveacross:refresh')));
  const onPublish=transcript.locator('[data-remind="revision"]');
  await onPublish.waitFor({timeout:5000});
  assert.equal(await controls.count(),4);
  await onPublish.click();
  await transcript.getByText('等待新版发布',{exact:true}).waitFor({timeout:5000});
  assert.equal(await transcript.getByText('这个议题还没有设置个人提醒。',{exact:true}).count(),0);
  await clearReminder.click();
  await onPublish.waitFor({timeout:5000});
  assert.deepEqual(writes,['hour','clear','revision','clear']);
  assert.equal(prompts.length,mixedPrompts);
  await method.click();
  assert.deepEqual(await sendBatch('先看依据',[E]),[E]);
  assert.equal(await answers.count(),1);
  assert.match(await answers.innerText(),/已复核/);
  await more.click();
  await answers.getByText(/本版原始摘录/).waitFor();
  // A source-only edit keeps the edition live. Refresh old turns without
  // claiming a successful evidence check or asking the model a second time.
  const sent=prompts.length;
  const check=transcript.locator('a[href$="#report-208"]');
  assert.match(await check.innerText(),/核对条件 · 提交人愿意交流/);
  const wake=()=>pi.evaluate(()=>{
    const map=document.getElementById('governed-atlas');
    for(let i=0;i<8;i++) map.dispatchEvent(new Event('waveacross:refresh'));
  });
  available=false;
  await wake();
  await transcript.getByRole('link',{name:'核对条件 ›',exact:true}).waitFor({timeout:3000});
  assert.doesNotMatch(await check.innerText(),/愿意交流/);
  earlierOnly=true;
  await wake();
  await answers.getByText('v2 的部分出处已失效，请打开议题核对。').waitFor({timeout:3000});
  assert.equal(await answers.last().evaluate(el=>el.userName),'Pi · 依据待复核');
  assert.match(await answers.innerText(),/早期记录 · 首版依据/);
  assert.doesNotMatch(await answers.innerText(),/测试引文|本版原始摘录/);
  assert.equal(await check.count(),0);
  earlierOnly=false;
  await wake();
  await answers.getByText(/测试引文/).waitFor({timeout:3000});
  assert.equal(await answers.locator('.pi-review').count(),0);
  // Hold a response from before the edit. A second commit must schedule a
  // new read even though Pi is still checking the old quotation.
  let release;
  holdRead=new Promise(resolve=>{ release=resolve; });
  const reading=pi.waitForRequest('**/pi/read');
  await wake();
  await reading;
  noQuotes=true;
  const updated=pi.waitForResponse('**/map/alpha/findings*');
  await wake();
  await updated;
  release();
  await answers.getByText(/当前版本没有可查阅的复核引文/).waitFor({timeout:3000});
  assert.equal(await answers.last().evaluate(el=>el.userName),'Pi · 暂无可查出处');
  assert.equal(await answers.locator('.reply-quote').count(),0);
  assert.equal(await check.count(),0);
  assert.match(await answers.innerText(),/已复核/);
  noQuotes=false;
  await pi.evaluate(()=>refreshContext());
  await answers.getByText(/测试引文/).waitFor();
  assert.equal(await answers.last().evaluate(el=>el.userName),'Pi · 已核对出处');
  assert.equal(prompts.length,sent);
  await ask('续航复盘结论？');
  await transcript.getByText('室温八小时').waitFor();
  assert.match(await frame.locator('#conversation-title').innerText(),/续航复盘/);
  assert.deepEqual(prompts.at(-1),['续航复盘结论？']);
  assert.equal(await transcript.getByText(/测试引文|先看依据/).count(),0);
  await ask('依据呢？');
  await method.filter({hasText:'新对话'}).waitFor();
  assert.deepEqual(prompts.at(-1),['续航复盘结论？','依据呢？']);
  const beforeChoice=prompts.length;
  await ask('器件测量范围与续航复盘');
  await transcript.getByText(/找到多个议题/).waitFor();
  assert.equal(await transcript.locator('[data-open-finding]').count(),2);
  assert.equal(await transcript.getByText(/室温八小时|测试引文/).count(),0);
  assert.equal(prompts.length,beforeChoice);
  await ask('器件测量范围有什么依据？');
  await transcript.getByText(/测试引文/).waitFor();
  assert.deepEqual(prompts.at(-1),['器件测量范围有什么依据？']);
  const visibility=hidden=>pi.evaluate(hidden=>{
    for(const doc of [document,document.querySelector('#atlas').contentDocument]) {
      if(hidden) Object.defineProperty(doc,'hidden',{configurable:true,value:true});
      else delete doc.hidden;
      doc.dispatchEvent(new Event('visibilitychange'));
    }
  },hidden);
  const suspendedPromptCount=prompts.length;
  await visibility(true);
  revoked=true;
  await visibility(false);
  await transcript.getByText(/暂时无法核对/).waitFor();
  assert.equal(await transcript.getByText('器件测量范围有什么依据？').count(),0);
  assert.equal(await transcript.locator('[data-pi-retry]').count(),0);
  assert.equal(prompts.length,suspendedPromptCount);
  revoked=false;
  await ask('器件测量范围有什么依据？');
  await transcript.getByText(/测试引文/).waitFor();
  revoked=true;
  await pi.evaluate(()=>refreshContext());
  await transcript.getByText(/暂时无法核对/).waitFor();
  assert.equal(await transcript.getByText(/测试引文|本版原始摘录|已复核/).count(),0);
  revoked=false;
  await transcript.getByText('重试').click();
  await transcript.getByText(/测试引文/).waitFor();
  await method.click();
  await transcript.getByText(/测试引文/).waitFor({state:'hidden'});
  // The user bubble renders before Odoo resolves a topic. Wait for the
  // negative response and the handoff to local search before the next turn.
  const noMatch=pi.waitForResponse('**/pi/resolve',{timeout:6000});
  const callsBefore=prompts.length;
  await ask('未命中');
  const response=await noMatch;
  assert.equal((await response.json()).key,null);
  await method.waitFor({state:'hidden',timeout:6000});
  await transcript.getByText('未命中',{exact:true}).waitFor();
  assert.equal(prompts.length,callsBefore);
  await ask('低温情况');
  await transcript.getByText(/测试引文/).waitFor();
  await frame.locator('#fold-chat').click();
  await input.click();
  assert.equal(await transcript.getByText(/测试引文/).count(),0);
  expanded=true;
  await sendBatch('从哪次会议得知？',[E]);
  const locate=transcript.locator('.pi-locate');
  const panel=frame.locator('#panel');
  assert.equal(await locate.count(),2);
  assert.match(await locate.first().innerText(),/地图定位/);
  assert.equal(await locate.first().getAttribute('data-topic-event'),'call-71');
  assert.equal(await locate.last().getAttribute('data-topic-event'),'room-note:42');
  const beforePreview=prompts.length;
  const sourceLink=transcript.locator('a.pi-source').first();
  assert.equal(await sourceLink.getAttribute('target'),'_blank');
  assert.match(await sourceLink.getAttribute('rel'),/noopener/);
  // A suspended tab must not replay pre-edit data, even briefly while the
  // directory refresh or the new tool read is still in flight.
  await visibility(true);
  await transcript.locator('.reply-quote').first().waitFor({state:'detached'});
  assert.equal(await transcript.getByText('从哪次会议得知？').count(),0);
  noQuotes=true;
  holdRead=new Promise(resolve=>{ release=resolve; });
  const resuming=pi.waitForRequest('**/pi/read');
  await visibility(false);
  await resuming;
  await transcript.getByText('正在核对版本和出处…').waitFor();
  await input.fill('下一问');
  assert.ok(await send.isDisabled());
  assert.equal(await transcript.locator('.reply-quote').count(),0);
  release();
  await transcript.getByText(/当前版本没有可查阅的复核引文/).waitFor();
  assert.equal(await input.inputValue(),'下一问');
  assert.ok(await send.isEnabled());
  assert.equal(prompts.length,beforePreview);
  noQuotes=false;
  await visibility(true);
  await visibility(false);
  await locate.first().waitFor();
  for (const [index,text] of [[0,'会后回访'],[1,'QZ研究 初稿']]) {
    if(index) await transcript.locator('.pi-more summary').click();
    await locate.nth(index).click();
    await panel.getByText(text,{exact:!index}).first().waitFor();
    assert.equal(await transcript.locator('.reply-quote').count(),0);
    await panel.locator('[data-act=back]').click();
    await locate.nth(index).waitFor();
    assert.ok(await locate.nth(index).evaluate(el=>document.activeElement===el));
    assert.equal(prompts.length,beforePreview);
  }
  await sendBatch('谁愿意核对这次会议？',[C]);
  assert.deepEqual(prompts.at(-1),['从哪次会议得知？','谁愿意核对这次会议？']);
  // A removed quote cannot open an old map entry even if the atlas still has a copy.
  noQuotes=true;
  await locate.first().click();
  await transcript.getByText(/当前版本没有可查阅的复核引文/).waitFor();
  assert.ok(await panel.isHidden());
  noQuotes=false;
  await wake();
  await locate.first().click();
  await panel.getByText('会后回访',{exact:true}).first().waitFor();
  noQuotes=true;
  await wake();
  const notice=frame.locator('#notice').filter({hasText:'原记录已变化'});
  await notice.waitFor();
  assert.ok(await notice.evaluate(el=>{
    const box=el.getBoundingClientRect();
    return box.left>=0 && box.right<=innerWidth && box.bottom<=innerHeight &&
      Number(getComputedStyle(el).zIndex)>Number(getComputedStyle(document.querySelector('#convo')).zIndex);
  }));
  await transcript.getByText(/当前版本没有可查阅的复核引文/).waitFor();
  assert.ok(await panel.isHidden());
  noQuotes=false;
  await wake();
  await locate.first().click();
  await panel.getByText('会后回访',{exact:true}).first().waitFor();
  revoked=true;
  await panel.locator('[data-act=back]').click();
  await transcript.getByText(/暂时无法核对/).waitFor();
  assert.equal(await transcript.locator('.reply-quote').count(),0);
  // A member can leave the organization view while an extra read is in flight.
  revoked=false;
  await method.click();
  assert.deepEqual(await sendBatch('查依据和交流意愿',[C,E]),[E]);
  holdRead=new Promise(resolve=>{release=resolve;});
  const extraRequest=pi.waitForRequest(r=>r.url().endsWith('/pi/read') &&
    new URLSearchParams(r.postData()).get('tool')===C);
  await extra(C).click();
  await extraRequest;
  await pi.locator('#org-selector').selectOption('beta');
  await pi.waitForURL(origin+base+'/map?org=beta');
  release();
  await input.click();
  assert.equal(await transcript.locator('[data-pi-extra],.reply-quote,[data-contacts]').count(),0);
  assert.equal(await transcript.getByText(/查依据和交流意愿|愿意交流/).count(),0);
  await pi.goto(origin+base+'/map?pi=1&org=alpha');
  await input.click();
  hold=true;
  const pending=pi.waitForRequest('**/pi/stream');
  await ask('低温情况');
  await pending;
  await pi.locator('#org-selector').selectOption('beta');
  await pi.waitForURL(origin+base+'/map?org=beta');
  await input.click();
  assert.equal(await transcript.getByText(/测试引文|低温情况/).count(),0);
  await pi.goBack();
  await pi.waitForURL(origin+base+'/map?pi=1&org=alpha');
  await pi.waitForFunction(()=>window.memberMapFindingsReady);
  assert.equal(await pi.locator('#org-selector').inputValue(),'alpha');
  await pi.close();
  console.log('Member evidence with and without a model: direct read with no SDK or prompt, manual timeout recovery, one composer, topic switch, ambiguity, scoped review link, citation previews, background resume and revalidation, SDK stream, stop, retry, deduplicated and mixed tools, opt-in personal reads, private reminder confirmation, scoped opt-in contacts, truncated and unknown calls, revoke, no match, fold and switch during streaming passed.');
}

async function verifyScopedList(newPage,origin){
  const page=await newPage(390),map=page.frameLocator('#atlas');
  let withdrawn=false;
  try{
    await page.route('**/map/*/meetings*',route=>{
      const url=new URL(route.request().url());
      const items=url.pathname.includes('/alpha/')?Array.from({length:24},(_,i)=>({
        id:520+i,revision:i+1,published:at-10,seen:at-10,
        card:{title:(i===0?'交接窗口':'轮值')+i,start:at-5,end:at+5,kind:'scheduled',cities:['berlin'],join:''}
      })).slice(withdrawn?1:0):[];
      return route.fulfill({json:{items:items.slice(+url.searchParams.get('after')),after:items.length,
        more:false,visibility:withdrawn?1:0,bound:true}});
    });
    await page.goto(origin+base+'/map?org=alpha');
    await map.locator('#day-records').getByText(/24 场/).waitFor();
    await map.locator('#day-records').click();
    const input=map.locator('#list-query');
    await input.fill('交接窗口');
    assert.equal(await map.locator('#list-results [data-item]').count(),1);
    withdrawn=true;
    await page.frames().find(f=>f!==page.mainFrame()).evaluate(()=>syncCatalog());
    assert.equal(await input.inputValue(),'交接窗口');
    assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.match(await map.locator('#list-results').innerText(),/没有匹配/);
    await input.fill('');
    assert.match(await map.locator('#list-results').innerText(),/23 条记录/);
    console.log('Member day list: withdrawal removed the open match and retained query focus.');
  }finally{await page.close();}
}
async function verifyShortNames(newPage,origin){
  const page=await newPage(390),chat=page.frameLocator('#atlas');
  await page.route('**/map/alpha/findings*',route=>route.fulfill({json:{bound:true,items:[
    {topic:'ai',title:'AI',finding:'短标题判断',version:1,contact:{available:7}},
    {topic:'comet',title:'Comet Watch',finding:'接力观测',version:1},
    {topic:'art',title:'Art',finding:'艺术展',version:1,contact:{available:3}},
    {topic:'quarter',title:'Q1',finding:'季度总结',version:1,contact:{available:5}},
  ]}}));
  await page.goto(origin+base+'/map?org=alpha');
  await page.waitForFunction(()=>window.memberMapFindings?.some(f=>f.topic==='ai'));
  const answers=chat.locator('#messages vaadin-message[data-chat-role="assistant"]');
  async function lookup(question){
    await chat.locator('#utterance').fill(question);
    await chat.locator('#send-chat').click();
    await chat.locator('#messages').getByText(question,{exact:true}).waitFor();
    return answers.last().innerText();
  }
  for(const q of ['explain','air ticket','tomorrow at 4','Who can explain this?','Who can help with earth?']){
    assert.doesNotMatch(await lookup(q),/短标题判断|Comet Watch|人愿意交流|提到的议题/,q);
  }
  assert.match(await lookup('关于AI？'),/短标题判断/);
  assert.match(await lookup('谁愿意聊AI？'),/7 人愿意交流/);
  assert.match(await lookup('Who can discuss Art?'),/3 人愿意交流/);
  assert.match(await lookup('Comet Wat'),/接力观测/);
  assert.doesNotMatch(await lookup('谁愿意交流Q10？'),/5 人愿意交流|提到的议题/);
  assert.match(await lookup('谁愿意交流（q1）？'),/5 人愿意交流/);
  console.log('Local topic search: whole short names, mixed Chinese, punctuation and longer fragments passed.');
  await page.close();
}
