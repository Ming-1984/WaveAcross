/* Run with playwright-core on NODE_PATH and CHROME_PATH pointing to Chrome. No external data is sent. */
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {performance}=require('node:perf_hooks');
const root=path.resolve(__dirname,'..','..'),out=process.env.WAVEACROSS_QA_OUTPUT||path.join(root,'规划','地图规模复查');
const baseline=process.argv.includes('--baseline'), results=[];
const sizes=process.argv.includes('--repeat-large')?[100000,100000,100000]:baseline?[100,1000]:[100,1000,10000,100000];
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    for(const [device,width,height] of [['desktop',1440,900],['mobile',390,844]]){
      for(const n of sizes){
        const page=await browser.newPage({viewport:{width,height},locale:'zh-CN'});const errors=[];
        page.on('pageerror',e=>errors.push(String(e)));await page.goto(pathToFileURL(process.env.WAVEACROSS_QA_HTML||path.join(root,'demo/index.html')).href+'?workspace=1');
        const timing=await page.evaluate(({n,baseline})=>{
          const orgIds=Array.from({length:24},(_,i)=>'bench'+i);
          for(const [i,key] of orgIds.entries()){orgs[key]='隔离研究组 '+(i+1);members.lin.orgs.push(key);}
          const cityKeys=[];let seed=37;
          function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
          for(let i=0;i<680;i++){const id='benchcity'+i;cities[id]=['测试地点 '+i,random()*342-171,random()*132-59];cityKeys.push(id);}
          const org0=orgIds[0],start=TODAY*DAY;
          local.meetings=Array.from({length:n},(_,i)=>{
            const t=start+Math.floor(random()*1390),org=orgIds[Math.floor(random()*orgIds.length)];
            const spots=i%10===0?[]:Array.from(new Set(Array.from({length:1+(i%4)},()=>cityKeys[Math.floor(random()*680)])));
            return {id:'bench-'+i,title:'复测讨论 '+i,org:i%19===0&&org!==org0?[org,org0]:[org],start:t,end:t+30,pub:start-1,cities:spots,planned:spots,scheduledOnly:true,level:null,platform:'隔离数据',topic:null};
          });
          state.t=start+1439;if(typeof invalidateAtlas==='function')invalidateAtlas();
          const begin=performance.now();update();atlas.getBoundingClientRect();
          const coldMs=+(performance.now()-begin).toFixed(1);
          const points=document.querySelector('#day-points')?.childElementCount||0;
          if(!baseline&&points){state.timeView='replay';updateRail();}
          const marks=document.querySelector('#marks').childElementCount;
          if(!baseline&&points){state.timeView='days';updateRail();}
          return {coldMs,points,svgNodes:atlas.querySelectorAll('*').length,hits:atlas.querySelectorAll('[data-hit]').length,marks};
        },{n,baseline});
        const proj=await page.locator('#globe').click().then(()=>page.evaluate(()=>state.proj));if(proj!=='globe')throw Error('projection');
        const frame=await page.evaluate(async()=>{
          let previous=0;const times=[];
          for(let i=0;i<25;i++){await new Promise(requestAnimationFrame);const now=performance.now();if(previous)times.push(now-previous);previous=now;state.rot[0]+=.8;drawMap();}
          return {frameMedianMs:+times.sort((a,b)=>a-b)[Math.floor(times.length*.5)].toFixed(1),frameP95Ms:+times[Math.floor(times.length*.95)].toFixed(1)};
        });
        const extra=baseline?{}:await page.evaluate(()=>{
          state.proj='flat';update();const begin=performance.now();const matches=discoveryResults('复测讨论 998',0,12);const searchMs=performance.now()-begin;
          const before=atlasItemsInRange().length;state.org='bench0';const beginFilter=performance.now();update();const filterMs=performance.now()-beginFilter;
          const items=atlasItemsInRange(),out={searchMs:+searchMs.toFixed(1),filterMs:+filterMs.toFixed(1),matches:matches.total,visibleBefore:before,visibleAfter:items.length,
            foreign:items.filter(m=>!m.org.includes('bench0')).length};
          state.org='all';update();return out;
        });
        if(!baseline&&n===100000){await page.screenshot({path:path.join(out,device+'-100k.png')});await page.locator('#globe').click();await page.screenshot({path:path.join(out,device+'-globe-100k.png')});}
        if(errors.length||extra.foreign||(!baseline&&(timing.hits>350||timing.marks>110)))throw Error(JSON.stringify({errors,extra,timing}));
        const row={device,width,height,n,...timing,...frame,...extra};results.push(row);console.log(JSON.stringify(row));await page.close();
      }
    }
  }finally{await browser.close();fs.writeFileSync(path.join(out,baseline?'baseline.json':'stress.json'),JSON.stringify(results,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1;});

