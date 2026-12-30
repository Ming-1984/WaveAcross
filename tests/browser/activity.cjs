// Isolated records in a fresh Chrome context. No geolocation or provider requests.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const output = path.resolve(__dirname, '../../test-results/activity');
fs.mkdirSync(output,{recursive:true});

async function verifyCamera(page){
  const width=page.viewportSize().width;
  await page.mouse.move(width*.3,280);
  await page.mouse.down();
  await page.mouse.move(width*.3+12,282);
  const result=await page.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame);
    await frame();
    const pointerId=[...pointers.keys()][0];
    const move=dx=>atlas.dispatchEvent(new PointerEvent('pointermove',{
      bubbles:true,pointerId,clientX:gesture.x+dx,clientY:gesture.y+4,buttons:1
    }));
    const paint=drawMap;
    let paints=0;
    drawMap=()=>{paints++;paint();};
    try{
      for(let i=13;i<=45;i++)move(i);
      const sync=paints;
      await frame();
      const queued=paints;
      const aligned=state.rot.every((v,i)=>Math.abs(v-project.rotate()[i])<1e-6);
      const markers=[...atlas.querySelectorAll('[data-hit]')].filter(g=>hitEntries[g.dataset.hit].action==='city');
      const placed=markers.length>0&&markers.every(g=>{
        const [x,y]=project(point(hitEntries[g.dataset.hit].ids[0]));
        const marker=g.querySelector('circle');
        return Math.abs(x-marker.cx.baseVal.value)<.1&&Math.abs(y-marker.cy.baseVal.value)<.1;
      });
      // Cancel between two frames. No delayed move can repaint a stale position.
      move(48);
      atlas.dispatchEvent(new PointerEvent('pointercancel',{pointerId,bubbles:true}));
      await frame();
      const paths=byId('atlas-base').querySelectorAll('path');
      const exact=paths[2].getAttribute('d')===geoPath(baseMap.land)&&paths[3].getAttribute('d')===geoPath(baseMap.borders);
      return {sync,queued,aligned,placed,exact,paints,ended:!gesture&&!pointers.size&&!atlas.classList.contains('drag')};
    }finally{drawMap=paint;}
  });
  await page.mouse.up();
  assert.deepEqual(result,{sync:0,queued:1,aligned:true,placed:true,exact:true,paints:2,ended:true});
  assert.deepEqual(await page.evaluate(async()=>{
    const frame=()=>new Promise(requestAnimationFrame);
    const zoom=state.zoom,scale=project.scale();
    const wheel=opts=>atlas.dispatchEvent(new WheelEvent('wheel',{cancelable:true,deltaY:-8,...opts}));
    const browserZoom=wheel({ctrlKey:true})&&wheel({metaKey:true})&&wheel({deltaY:0});
    for(let i=0;i<4;i++)wheel();
    const pending=project.scale()===scale&&cameraFrame!==null;
    await frame();
    const scaled=Math.abs(project.scale()/scale-1.1**4)<1e-6;
    state.zoom=zoom;drawMap();
    return {browserZoom,pending,scaled};
  }),{browserZoom:true,pending:true,scaled:true});
}

async function verifyTouch(browser){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    await page.goto(pathToFileURL(path.resolve(__dirname,'../../apps/web/index.html')).href);
    await page.locator('#globe').click();
    const session=await page.context().newCDPSession(page);
    const touch=(type,xs)=>session.send('Input.dispatchTouchEvent',{
      type,touchPoints:xs.map((x,i)=>({x,y:333,id:i+1}))
    });
    const start=await page.evaluate(()=>({lon:state.rot[0],scale:project.scale()}));
    for(const pinch of [false,true]){
      const xs=d=>pinch?[136-d,210+d]:[136+d];
      await touch('touchStart',xs(0));
      for(const d of [10,18,32,50,62])await touch('touchMove',xs(d));
      await touch('touchEnd',[]);
      const end=await page.evaluate(()=>({lon:state.rot[0],scale:project.scale(),done:!gesture&&!pointers.size}));
      assert.ok(end.done);
      assert.ok(Math.abs(end.lon-start.lon-62*55/start.scale)<.01,'drag continued across replaced SVG paths');
      assert.ok(Math.abs(end.scale/start.scale-(pinch?198/74:1))<.01,'both fingers kept capture');
    }
  }finally{await page.close();}
}

// Exercise the same time window in both directions. An unpublished place
// must not affect the tile threshold, organization weights or drill-down.
async function verifyPlayback(page){
  const result=await page.evaluate(()=>{
    const base={org:['lab'],start:NOW-10,end:NOW+1,pub:NOW-30};
    const row=(id,spots,overrides={})=>({...base,id,cities:spots,planned:spots,...overrides});
    const other='playback-test';
    members.lin.orgs.push(other);
    orgs[other]='另一组织';
    state.timeView='replay';state.org='all';
    function sample(t,zoom=1){
      state.t=t;state.zoom=zoom;
      const items=atlasItemsInRange(),nodes=geographicGroups(items);
      return [items.length,nodes.length,nodes.reduce((n,g)=>n+g.placeCount,0),
        nodes.reduce((n,g)=>n+g.count,0),unknownPlaces(items).length];
    }
    local.meetings=Array.from({length:1800},(_,i)=>{
      const id='u'+i;
      cities[id]=[id,i/100,1];
      return row(id,[id,id],i===1799?{pub:NOW-5,org:[other]}:{});
    });
    invalidateAtlas();
    const before=sample(NOW-6),at=sample(NOW-5),zoomed=sample(NOW-5,3);
    const reverse=sample(NOW-6);
    state.org='lab';
    const scoped=sample(NOW);
    state.org='all';
    const copy=(id,org,sequence)=>row(id,[id],{sequence,calendarOrg:org,org:[org],pub:NOW-30+sequence*25});
    const copies=[copy('tokyo','lab',0),copy('london',other,1)];
    local.meetings=[row('moved',['berlin'],{planned:[]}),calendarMeeting(copies,'calendar')];
    invalidateAtlas();
    const phases=[-15,-10,-5,-15].map(dt=>{
      const stats=sample(NOW+dt);
      return [stats.at(-1),geographicGroups(atlasItemsInRange()).map(n=>n.id).sort()];
    });
    return {before,at,zoomed,reverse,scoped,phases};
  });
  const initial=[1799,1799,1799,1799,0];
  assert.deepEqual(result,{before:initial,at:[1800,2,1800,1800,0],zoomed:[1800,6,1800,1800,0],
    reverse:initial,scoped:initial,phases:[[1,['tokyo']],[0,['berlin','tokyo']],[0,['berlin','london']],[1,['tokyo']]]});
}

// Check the painted labels, activity badges and hit areas against real UI
// bounds. A rotation or zoom may change the grouping but must not lose a cell.
async function verifyDenseLayout(page){
  const checks=await page.evaluate(()=>{
    local.meetings=Array.from({length:400},(_,i)=>{
      const key='station'+i;
      cities[key]=[i%3?'观测站 '+i:'Station '+i,(i*137.5)%360-180,(i%31)*5-75];
      return {id:key,org:['lab'],title:key,start:NOW-3,end:NOW+15,pub:NOW-4,
        cities:[key],planned:[key],instantDiscussion:i%2===0};
    });
    state.timeView='days';state.org='all';state.t=NOW;
    invalidateAtlas();update();
    const errors=[];
    const intersects=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
    const bounds=el=>el.getBoundingClientRect();
    let frames=0,labels=0;
    for(const proj of ['flat','globe'])for(const zoom of [1,2])for(const lon of [-125,0,55]){
      state.proj=proj;state.zoom=zoom;state.rot=[lon,-15];state.lon=lon;drawMap();
      const visible=geographicGroups(atlasItemsInRange()).filter(n=>screenVisible(point(n.id),atlas.clientWidth,atlas.clientHeight));
      const targets=[...atlas.querySelectorAll('g[data-hit]')];
      if(!targets.length||activeBuckets.flatMap(b=>b.places).length!==visible.length)errors.push('missing place');
      const occupied=['map-controls','composer','atlas-head'].map(id=>bounds(byId(id)));
      for(const target of targets){
        const area=bounds(target.querySelector('circle'));
        const hit=document.elementFromPoint(area.x+area.width/2,area.y+area.height/2);
        if(area.width<43.9||!target.contains(hit)||occupied.some(r=>intersects(area,r)))errors.push('blocked '+proj+' '+zoom);
      }
      occupied.push(...targets.map(bounds));
      for(const caption of atlas.querySelectorAll('.cluster-name')){
        const box=bounds(caption);
        if(box.left<0||box.right>innerWidth||occupied.some(r=>intersects(box,r)))errors.push(caption.textContent);
        labels++;occupied.push(box);
      }
      frames++;
    }
    return {errors,frames,labels};
  });
  assert.deepEqual(checks.errors,[]);
  assert.ok(checks.labels>0);
  console.log(page.viewportSize().width+'px dense layout',checks.frames,'views',checks.labels,'labels');
}

(async () => {
  const browser = await chromium.launch(require('./chrome-options.cjs'));
  try {
    await verifyTouch(browser);
    for (const [width,height] of [[1440,900],[390,844],[320,670]]) {
      const page = await browser.newPage({viewport:{width,height},locale:'zh-CN'});
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      await page.clock.setFixedTime(new Date('2026-05-12T06:00:00Z'));
      await page.goto(pathToFileURL(path.resolve(__dirname,'../../apps/web/index.html')).href);
      await page.evaluate(() => {
        NOW=TODAY*DAY+840;
        state.t=NOW;
        state.proj='flat';
        const records=[
          ['跨城市技术讨论',['berlin','shenzhen'],{}],
          ['今天的群讨论',['nairobi'],{instantDiscussion:true}],
          ['研究记录',['singapore'],{catalogKind:'material'}],
          ['约定通话',['tokyo'],{scheduledOnly:true}],
          ['项目邀请',['london'],{invitationOnly:true}]
        ];
        local.meetings=records.map(([title,spots,flags],i)=>({
          id:'isolated-'+i,title,org:['lab'],start:NOW-12,end:NOW+19,pub:NOW-16,
          planned:spots,cities:spots,platform:'隔离测试',level:null,...flags
        }));
        invalidateAtlas();update();
      });
      const states=()=>page.locator('#atlas [data-activity]').evaluateAll(rows=>rows.map(el=>el.dataset.activity).sort());
      assert.deepEqual(await states(),['chat','evidence','live','live','scheduled']);
      assert.equal(await page.locator('#atlas .activity-flow').count(),1);
      assert.equal(await page.locator('#atlas .hit[aria-label*="待确认"]').count(),1);
      assert.equal(await page.evaluate(()=>phase(local.meetings[2])),'会后材料已到');
      await page.screenshot({path:path.join(output,width+'-flat.png')});
      await page.locator('#globe').click();
      await page.evaluate(()=>{state.rot=[-65,-20];state.zoom=1;drawMap();});
      assert.ok((await states()).includes('live'));
      await page.screenshot({path:path.join(output,width+'-globe.png')});
      await verifyCamera(page);
      await page.evaluate(()=>{state.rot=[-65,-20];drawMap();});
      await page.emulateMedia({reducedMotion:'reduce'});
      assert.equal(await page.locator('#atlas .activity-wave').first().evaluate(el=>getComputedStyle(el).animationName),'none');
      await page.evaluate(()=>{
        state.proj='flat';state.timeView='replay';state.t=NOW-15;
        state.zoom=1;state.lon=-65;drawMap();
      });
      assert.deepEqual(await states(),[]);
      await page.evaluate(()=>{
        const row=local.meetings[0];
        local.meetings=Array.from({length:180},(_,i)=>({...row,id:'dense-'+i}));
        state.timeView='days';state.t=NOW;invalidateAtlas();update();
      });
      assert.equal(await page.locator('#atlas [data-activity=live]').count(),2);
      assert.equal(await page.locator('#atlas .activity-flow').count(),1);
      await page.evaluate(()=>{NOW+=21;state.t=NOW;drawMap();});
      assert.deepEqual(await states(),[]);
      assert.equal(await page.locator('#atlas .activity-flow').count(),0);
      // Bring the same two-city meeting near both poles, under the header
      // and the composer. A visible aggregate must still open all 180 records.
      const blocked=await page.evaluate(()=>{
        state.proj='globe';drawMap();
        const failures=[];
        for(const tilt of [58,-18,-78]){
          state.rot=[-114,tilt];drawMap();
          const targets=atlas.querySelectorAll('g[data-hit]');
          if(!targets.length)failures.push('missing '+tilt);
          for(const target of targets){
            const b=target.querySelector('circle').getBoundingClientRect();
            const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
            if(b.top<byId('atlas-head').getBoundingClientRect().bottom||
              b.bottom>byId('composer').getBoundingClientRect().top||
              !target.contains(hit)||target.querySelector('.cluster-count')?.textContent!=='180')
              failures.push([tilt,target.getAttribute('aria-label'),hit?.id]);
          }
        }
        state.proj='flat';drawMap();
        return failures;
      });
      assert.deepEqual(blocked,[]);
      await verifyPlayback(page);
      await verifyDenseLayout(page);
      if(width===320){
        for(const size of [{width:320,height:568},{width:820,height:820}]){
          await page.setViewportSize(size);
          await verifyDenseLayout(page);
        }
      }
      // A due reminder must not hide reviewed evidence in the same cluster.
      assert.deepEqual(await page.evaluate(()=>{
        const index={orgNames:[],generation:0,seen:new Uint32Array(3),memberships:[],
          cells:[[0,1],[1,2]],ranks:['due','comparison','challenge'].map(k=>activityPriority.indexOf(k))};
        return [[0],[0,1],[1,0]].map(cells=>{
          const {count,rank}=bucketRecords(cells,index);
          return [count,activityPriority[rank]];
        });
      }),[[2,'comparison'],[3,'challenge'],[3,'challenge']]);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width+'px activity, calendar uncertainty, replay, reduced motion and clustered expiry passed');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
