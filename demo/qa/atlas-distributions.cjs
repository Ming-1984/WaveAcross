// Independent browser contexts for urban hotspots and an extreme count of unique places.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),dir=process.env.WAVEACROSS_QA_OUTPUT||path.join(root,'规划/地图规模复查');
const url=pathToFileURL(path.join(root,'demo/index.html')).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const results=[];fs.mkdirSync(dir,{recursive:true});
  try{
    for(const [device,width,height] of [['desktop',1440,900],['mobile',390,844]]){
      for(const distribution of ['cities','unique']){
        const page=await browser.newPage({viewport:{width,height},isMobile:device==='mobile',hasTouch:device==='mobile',locale:'zh-CN'}),errors=[];
        page.on('pageerror',e=>errors.push(String(e)));
        await page.goto(url+'?workspace=1');await page.evaluate(()=>restoreAtlasArchive());
        if(distribution==='cities')await page.screenshot({path:path.join(dir,device+'-empty.png')});
        const counts=await page.evaluate(({distribution})=>{
          const day=TODAY-1,mid=day*DAY,hubs=['shenzhen','shanghai','london','beijing','sf','tokyo','berlin','boston','singapore','nairobi','paris','sydney','newyork','seoul','hangzhou','sao'];
          const all=Object.keys(cities),names=['开源研究社','城市实验室','计算科学社群','创始人圆桌','数据协作组','开放设计网络'];
          let seed=9183;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
          for(let i=0;i<24;i++){const id='scenario'+i;orgs[id]=names[i%6]+(i>5?' '+(1+Math.floor(i/6)):'');members.lin.orgs.push(id);}
          archiveRows=Array.from({length:100000},(_,i)=>{
            const group=Math.floor(rand()*24),key='scenario'+group;let spots=[];
            if(distribution==='unique'){
              const lon=(i%500)*.7-174.6,lat=Math.floor(i/500)*.7-69.4;
              const unique='isolated-area'+i;cities[unique]=['区域 '+i,lon,lat];spots=[unique];
            }else if(i%10){
              const first=rand()<.77?hubs[group%hubs.length]:all[Math.floor(rand()*all.length)];
              const second=rand()<.85?hubs[Math.floor(rand()*hubs.length)]:all[Math.floor(rand()*all.length)];
              spots=[...new Set(i%4===0?[first,second,hubs[(group+4)%hubs.length]]:i%3?[first,second]:[first])];
            }
            const start=mid+Math.min(1420,Math.floor((rand()<.65?(rand()+rand()+rand())/3:rand())*1410));
            return {id:'scenario-'+i,org:[key],title:['开放模型的最新验证','研究方法讨论','从实验到产品','开源工具交流'][i%4]+' '+i,
              start,end:start+18,pub:i%5===0?mid-1:start-2,cities:spots,planned:spots,platform:'隔离评审记录',level:i%4,scheduledOnly:true};
          });
          state.day=day;state.t=mid+1439;invalidateAtlas();
          const start=performance.now();update();atlas.getBoundingClientRect();const cold=performance.now()-start;
          const list=atlasItemsInRange(),geo=geographicGroups(list);const counted=new Set(list.flatMap(m=>m.cities));
          return {coldMs:+cold.toFixed(1),cities:counted.size,projectionGroups:geo.length,unknown:unknownPlaces(list).length};
        },{distribution});
        if(distribution==='cities')await page.screenshot({path:path.join(dir,device+'-cities-100k.png')});
        await page.locator('#globe').click();
        const timing=await page.evaluate(async()=>{
          let previous=0;const durations=[];
          for(let i=0;i<26;i++){await new Promise(requestAnimationFrame);const t=performance.now();if(previous)durations.push(t-previous);previous=t;state.rot[0]+=.9;drawMap();}
          durations.sort((a,b)=>a-b);
          const hits=Array.from(atlas.querySelectorAll('[data-hit]'));const overlap=[];
          for(let i=0;i<activeBuckets.length;i++)for(let j=i+1;j<activeBuckets.length;j++){
            const a=activeBuckets[i],b=activeBuckets[j];if(Math.hypot(a.x-b.x,a.y-b.y)<35)overlap.push([i,j]);
          }
          return {rotationP95Ms:+durations[Math.floor(durations.length*.95)].toFixed(1),hits:hits.length,overlap:overlap.length};
        });
        if(distribution==='cities')await page.screenshot({path:path.join(dir,device+'-cities-globe-100k.png')});
        const drill=await page.evaluate(()=>{
          const idx=activeBuckets.findIndex(b=>b.count>30),expectedCount=activeBuckets[idx].count,begin=performance.now();
          openBucket(idx);const count=activeList.length;
          const rows=panel.querySelectorAll('[data-item]').length;
          const drillMs=performance.now()-begin;closePanel();
          return {drillMs:+drillMs.toFixed(1),count,expectedCount,firstPage:rows};
        });
        const scrub=await page.evaluate(()=>{
          state.timeView='replay';update();const times=[];const mid=state.day*DAY;
          for(let i=0;i<11;i++){const begin=performance.now();setCursor(mid+1350-i*70);atlas.getBoundingClientRect();times.push(performance.now()-begin);}
          times.sort((a,b)=>a-b);
          return {scrubMedianMs:+times[5].toFixed(1),scrubMaxMs:+times[10].toFixed(1)};
        });
        assert.equal(timing.overlap,0);assert.equal(errors.length,0);assert.equal(drill.firstPage,18);assert.equal(drill.count,drill.expectedCount);
        assert.equal(await page.locator('#notice').isVisible(),false);
        const result={device,distribution,...counts,...timing,...drill,...scrub};results.push(result);
        console.log(JSON.stringify(result));await page.close();
      }
    }
  }finally{await browser.close();fs.writeFileSync(path.join(dir,'distributions.json'),JSON.stringify(results,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});

