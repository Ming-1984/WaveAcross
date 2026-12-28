// Isolated records in a fresh Chrome context. No geolocation or provider requests.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const output = path.resolve(__dirname, '../../test-results/activity');
fs.mkdirSync(output,{recursive:true});

(async () => {
  const browser = await chromium.launch(require('./chrome-options.cjs'));
  try {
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
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width+'px activity, calendar uncertainty, replay, reduced motion and clustered expiry passed');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
