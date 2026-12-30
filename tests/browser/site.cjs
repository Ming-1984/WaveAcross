// Run after node docs/site/build.mjs. WA_SITE_URL can point to the deployed Pages site.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

const root = path.resolve(__dirname, '../../test-results/pages');
const base = process.env.WA_SITE_URL || pathToFileURL(root + path.sep).href;
const shots = process.env.WA_SITE_SHOTS;
if (shots) fs.mkdirSync(shots, {recursive:true});

(async () => {
  const browser = await chromium.launch(require('./chrome-options.cjs'));
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const shot = name => shots && page.screenshot({path:path.join(shots, name+'.png')});
    const fits = async () => assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow ' + page.url() + ' ' + page.viewportSize().width);
    for (const lang of ['en','zh-CN']) {
      const cn = lang === 'zh-CN';
      const sample = require('../../docs/site/'+lang+'.json');
      const url = new URL(cn?'zh.html':'index.html',base).href;
      const otherURL = new URL(cn?'index.html':'zh.html',base).href;
      const stageVisible = async (width,stage,date) => {
        const route = page.locator(width<=740?'.track':'.earth');
        const cities = route.locator(width<=740?'a:visible':'.pin:visible');
        assert.equal(await cities.count(),2);
        for (const city of await cities.all()) {
          const box = await city.boundingBox();
          assert.ok(box && box.x>=-1 && box.x+box.width<=width+1 && box.y>=-1 && box.y+box.height<=page.viewportSize().height+1,
            lang+' '+width+' '+stage+' '+await city.innerText()+' '+JSON.stringify(box));
        }
        assert.ok((await route.innerText()).includes(date));
        await page.locator('.steps a[aria-current="step"][href="#'+stage+'"]').waitFor();
      };
      await page.goto(url);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('h1').textContent(), sample.slogan);
      assert.equal(await page.locator('form,script:not([src="story.js"],[src="globe.js"]),iframe,[href*="localhost"],[href*="127.0.0.1"]').count(),0);
      assert.equal(await page.locator('a[href*="WaveAcross.html"]').count(),1);
      assert.equal(await page.locator('script[src="story.js"][defer]').count(),1);
      assert.equal(await page.locator('a[download]').getAttribute('href'),'WaveAcross.html');
      assert.ok(await page.evaluate(() => [...document.images].every(i => i.loading==='lazy' || i.complete && i.naturalWidth)));
      console.log(lang, 'DOMContentLoaded ms',await page.evaluate(() => Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd)));
      for (const width of [320,375,390,820,1024,1440]) {
        const size = {width,height:width===320?568:width===375?667:width<600?844:900};
        await page.setViewportSize(size);
        const id = lang+width;
        await page.evaluate(() => scrollTo(0,0));
        await fits();
        if (cn) {
          assert.equal(await page.locator('h1').innerText(),'让每一种智能\n跨越星球协作。');
          const rows = await page.locator('h1').evaluate(h => h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight));
          assert.ok(Math.abs(rows-2)<0.05);
        }
        for(const node of await page.locator('header nav a,.pin:visible,.primary,.sample-label').all()){
          const box = await node.boundingBox();
          assert.ok(box && box.x>=0 && box.x+box.width<=width+1 && box.y+box.height<=size.height, id+' '+await node.innerText());
        }
        await shot(id);
        await page.locator('.primary').focus();
        await page.keyboard.press('Enter');
        await page.waitForURL('**#product');
        await page.locator('.records h2:focus').waitFor();
        const routeTop = async () => (await page.locator(width<=740?'.track':'.earth').boundingBox()).y;
        const initial = await routeTop();
        assert.equal(await page.locator('.records .chile-record blockquote').innerText(),sample.line1);
        assert.equal(await page.locator('.records .hawaii-record blockquote').innerText(),sample.line2);
        await page.locator('.records .next').focus();
        await page.keyboard.press('Enter');
        await page.locator('.follow').waitFor();
        await page.locator('.follow h2:focus').waitFor({timeout:3000});
        assert.equal(await page.locator('.steps [aria-current="step"]').getAttribute('href'),'#followup');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator(':focus').getAttribute('href'),'#hawaii');
        await fits();
        assert.ok((await page.locator('.follow').innerText()).includes(sample.timing));
        await stageVisible(width,'followup',sample.date2);
        const response = await routeTop();
        await shot(id+'-handoff');
        await page.locator('.follow .next').click();
        await page.locator('.edition').waitFor();
        await fits();
        assert.equal(await page.locator('.edition blockquote').innerText(),sample.line3);
        assert.ok((await page.locator('.versions').innerText()).includes(sample.fresh));
        await stageVisible(width,'edition',sample.date3);
        const revised = await routeTop();
        assert.ok(Math.max(initial,response,revised)-Math.min(initial,response,revised)<2,
          id+' stage jump '+[initial,response,revised]);
        assert.equal(await page.locator('.answer h3').innerText(),sample.ask);
        assert.equal(await page.locator('.answer p').innerText(),sample.fresh);
        assert.equal(await page.locator('.answer img').count(),0);
        assert.ok((await page.locator('.answer a[href="#handoff"]').innerText()).includes(sample.line3));
        assert.equal(await page.locator('.answer .original').getAttribute('href'),'pi-'+lang+'.png');
        assert.equal(await page.locator('.versions a').first().getAttribute('href'),'#chile');
        assert.equal(await page.locator('.versions a').last().getAttribute('href'),'#handoff');
        await shot(id+'-edition');
        const slider=page.getByRole('slider',{name:sample.scrub});
        const checkTime=async (time,station,label)=>{
          assert.equal(await slider.getAttribute('aria-valuetext'),time+' UTC · '+label);
          assert.equal(await page.locator('main').getAttribute('data-station'),station);
          const active=await page.locator('.route :is(.origin,.reply)').evaluateAll(rings=>
            rings.map(ring=>getComputedStyle(ring).opacity==='1'));
          assert.deepEqual(active,[station==='hawaii'||station==='both',station==='chile'||station==='both']);
          await stageVisible(width,'edition',sample.date3);
        };
        await checkTime('10:30','both',sample.shared);
        await slider.press('ArrowRight');
        await checkTime('11:00','hawaii',sample.second);
        await slider.press('End');
        await checkTime('15:00','done',sample.complete);
        await slider.press('Home');
        await checkTime('03:00','chile',sample.first);
        const bar=await page.locator('.intervals').boundingBox();
        await page.mouse.click(bar.x+bar.width*0.625,bar.y+bar.height/2);
        await checkTime('10:30','both',sample.shared);
        if(width===390 || width===1440) {
          await page.locator('.answer').scrollIntoViewIfNeeded();
          await stageVisible(width,'edition',sample.date3);
          await shot(id+'-pi');
          await page.locator('.versions a').last().click();
          await page.locator('#handoff:focus').waitFor();
          await page.goBack();
          await page.waitForURL('**#edition');
        }
        await page.goBack();
        await page.locator('.follow').waitFor();
        await page.locator('.follow a[href="#hawaii"]').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head [href="#map"]').click();
        for (const [city,selector] of [['hawaii','.hawaii-record'],['chile','.chile-record']]) {
          await page.locator('.pin.'+city).click();
          await page.waitForURL('**#'+city);
          const selected = page.locator('.records '+selector);
          assert.notEqual(await selected.evaluate(el => getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
          await fits();
          await stageVisible(width,'product',sample.date2);
          if(city==='hawaii')await shot(id+'-records');
          await page.locator('.story-head [href="#map"]').click();
        }
        await page.locator('.route').click();
        await page.waitForURL('**#map');
        await page.locator('.primary').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head [href="#map"]').click();
        await page.locator('header [href="#vision"]').click();
        await page.waitForURL('**#vision');
        await page.locator('header [href="#product"]').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head [href="#map"]').click();
        console.log(id,'pins, source, contact, edition, back, keyboard and navigation passed');
      }
      for(const [width,height] of [[320,568],[390,844],[1024,600],[1440,900]]) {
        await page.setViewportSize({width,height});
        await page.locator('.primary').click();
        await page.locator('.step-links [href="#answer"]').click();
        await page.locator('#answer:focus').waitFor();
        assert.deepEqual(await page.locator('.marks time').allTextContents(),['03:00','10:30','15:00']);
        await page.locator('.answer summary').focus();
        // A delayed hashchange must not take focus back from a disclosure.
        await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));
        assert.ok(await page.locator('.answer summary:focus').count());
        await page.keyboard.press('Enter');
        const older=page.locator('.answer a[href="#chile"]');
        await shot(lang+width+'-sources');
        assert.ok((await older.innerText()).includes(sample.line1));
        await page.keyboard.press('Tab');
        assert.equal(await page.locator(':focus').getAttribute('href'),'#chile');
        await page.keyboard.press('Enter');
        await page.locator('#chile:focus').waitFor();
        await page.locator('#chile .return').click();
        await page.locator('#answer:focus').waitFor();
        await page.locator('.answer [href="#handoff"]').click();
        await page.locator('#handoff:focus').waitFor();
        await page.locator('#handoff .return').click();
        await page.locator('#answer:focus').waitFor();
        await page.locator('.answer summary').click();
        await page.locator('.edition .next').click();
        await page.waitForURL('**#start');
        await page.locator('.steps [aria-current="step"][href="#edition"]').waitFor();
        assert.ok(await page.locator('.edition').isVisible());
        await page.locator('#start .resume').click();
        await page.locator('.edition h2:focus').waitFor();
        await page.goBack();
        await page.waitForURL('**#start');
        await page.goBack();
        await page.waitForURL('**#answer');
        await page.locator('#answer:focus').waitFor();
        await fits();
        await page.locator('.story-head [href="#map"]').click();
      }
      for (const [width,height] of [[568,320],[640,360],[667,375]]) {
        await page.setViewportSize({width,height});
        await page.evaluate(()=>scrollTo(0,0));
        await fits();
        const cta=await page.locator('.primary').boundingBox();
        const pin=await page.locator('.pin.hawaii').boundingBox();
        assert.ok(pin.y>=cta.y+cta.height || pin.x>=cta.x+cta.width,'Hawaii obscures the action');
        await shot(lang+width+'-landscape');
      }
      await page.setViewportSize({width:390,height:844});
      for (const fragment of ['hawaii','chile','followup','edition','handoff','answer','start']) {
        await page.goto(url+'#'+fragment);
        const langLink = page.locator('.story-head a[lang]');
        await page.locator('.story-head a[href$="#'+fragment+'"]').waitFor();
        await langLink.click();
        await page.waitForURL(otherURL+'#'+fragment);
        assert.equal(await page.locator('html').getAttribute('lang'),sample.altLang);
        const stage = ['edition','handoff','answer','start'].includes(fragment)?'edition':fragment==='followup'?'followup':'product';
        await page.locator('.steps a[aria-current="step"][href="#'+stage+'"]').waitFor();
        await langLink.click();
        await page.waitForURL(url+'#'+fragment);
        await page.locator('.story-head a[href$="#'+fragment+'"]').waitFor();
      }
      await page.locator('.story-head [href="#map"]').click();
      await page.locator('header [lang]').click();
      await page.waitForURL(cn?'**/index.html':'**/zh.html');
      assert.equal(await page.locator('html').getAttribute('lang'),sample.altLang);
    }
    if (shots) {
      // Use the same wordmark, projection, labels and type as the actual page.
      const card=await browser.newPage({viewport:{width:1200,height:630},reducedMotion:"reduce"});
      card.setDefaultTimeout(8000);
      await card.goto(new URL('index.html',base).href);
      await card.addStyleTag({content: `
        header{position:absolute;top:20px;border:0}
        header img{width:200px;height:auto}
        header nav,.actions,.intro,#product,.atlas figcaption{display:none}
        .hero{height:630px;padding-top:120px}
        h1{font-size:56px}
        .eyebrow{font-size:18px}
        .atlas{position:relative;top:0;margin:0 -22px;align-self:center}
        .earth{max-width:615px}
      `});
      await card.screenshot({path:path.join(shots,'share.png')});
      await card.close();
    }
    const landing=new URL('zh.html',base).href;
    await page.setViewportSize({width:1440,height:900});
    await page.goto(landing);
    const earth=page.locator('.route');
    const routePath=()=>page.locator('.route .link').getAttribute('d');
    const initial=await routePath();
    await earth.hover();
    await page.mouse.wheel(0,110);
    await page.waitForFunction(()=>scrollY>0);
    assert.equal(await routePath(),initial);
    await page.evaluate(()=>scrollTo(0,0));
    await earth.click();
    await page.waitForFunction(()=>typeof window.drawEarth==='function');
    await page.mouse.wheel(0,300);
    await page.locator('.route.turned').waitFor();
    const turned=await routePath();
    assert.notEqual(turned,initial);
    assert.ok((await page.locator('.route .land').getAttribute('d')).length>100);
    assert.equal(await page.evaluate(()=>scrollY),0);
    const checkPins=async view=>{
      // Touch inertia can move the entire page between two Playwright calls.
      // Read all rectangles in one frame, in the globe's coordinate system.
      const pins=await view.locator('.earth').evaluate(el=>{
        const frame=el.getBoundingClientRect();
        return [...el.querySelectorAll('.pin')].filter(pin=>pin.checkVisibility({visibilityProperty:true})).map(pin=>{
          const b=pin.getBoundingClientRect();
          return [b.left-frame.left,b.top-frame.top,frame.right-b.right,frame.bottom-b.bottom];
        });
      });
      assert.equal(pins.length,2);
      for(const margins of pins)assert.ok(Math.min(...margins)>=0,'rotated pin outside globe '+margins);
    };
    await checkPins(page);
    await shot('zh-CN1440-wheel');
    await page.locator('.pin.chile').hover();
    await page.mouse.wheel(0,-70);
    await page.waitForFunction(d=>document.querySelector('.route .link').getAttribute('d')!==d,turned);
    assert.equal(await page.evaluate(()=>scrollY),0);
    const overCity=await routePath();
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(d=>document.querySelector('.route .link').getAttribute('d')!==d,overCity);
    await page.keyboard.press('Escape');
    assert.equal(await routePath(),initial);
    assert.ok(await earth.evaluate(el=>el.dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:100,cancelable:true}))));
    const box=await earth.boundingBox();
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.75,box.y+box.height*.53,{steps:6});
    await page.mouse.up();
    await page.locator('.reset').click();
    assert.equal(await routePath(),initial);
    await page.mouse.move(10,30);
    await page.mouse.wheel(0,210);
    await page.waitForFunction(()=>scrollY>0);
    const mobile=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    mobile.on('pageerror', e=>errors.push(e.message));
    await mobile.goto(landing);
    const touch=await mobile.context().newCDPSession(mobile);
    const sphere=await mobile.locator('.route').boundingBox();
    const swipe=async(dx,dy)=>{
      const x=sphere.x+sphere.width/2,y=sphere.y+sphere.height/2;
      for(let i=0;i<=5;i++)await touch.send('Input.dispatchTouchEvent',{
        type:i?'touchMove':'touchStart',touchPoints:[{x:x+dx*i/5,y:y+dy*i/5}]
      });
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await swipe(90,0);
    await mobile.locator('.route.turned').waitFor({timeout:8000});
    await checkPins(mobile);
    await mobile.locator('.reset').tap();
    await swipe(0,-140);
    await mobile.waitForFunction(()=>scrollY>0);
    await mobile.close();
    const small=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:320,height:568}});
    await small.goto(landing+'#followup');
    await small.locator('.route').focus();
    await small.waitForFunction(()=>typeof window.drawEarth==='function');
    await small.evaluate(()=>{
      document.querySelector('.route').classList.add('turned');
      drawEarth(-15,45);
    });
    await checkPins(small);
    assert.equal(await small.locator('.earth .agreed').isVisible(),false);
    assert.equal(await small.locator('.track .agreed').isVisible(),true);
    await small.close();
    console.log('Globe wheel, keyboard, drag, touch, reset and page scrolling passed');
    const replay=await browser.newPage({viewport:{width:390,height:844}});
    await replay.goto(new URL('zh.html#edition',base).href);
    const play=replay.locator('.playback button');
    await play.click();
    await replay.locator('main[data-station="chile"]').waitFor();
    await play.click();
    assert.equal(await play.innerText(),'继续');
    await play.click();
    for (const station of ['both','hawaii','done']) {
      await replay.locator('main[data-station="'+station+'"]').waitFor({timeout:5000});
    }
    assert.equal(await play.innerText(),'回放');
    await play.click();
    await replay.locator('.steps a[href="#followup"]').click();
    await replay.locator('#followup:visible').waitFor();
    assert.equal(await play.evaluate(button=>button.classList.contains('playing')),false);
    await replay.close();
    console.log('Observation clock, pause, resume and navigation passed');
    const plain = await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:667}});
    await plain.goto(new URL('zh.html#hawaii',base).href);
    await plain.locator('.records .next').click();
    await plain.locator('.follow .next').click();
    await plain.locator('.edition').waitFor();
    assert.equal(await plain.locator('.timeline :is(input,button):visible').count(),0);
    assert.ok((await plain.locator('.timeline').innerText()).includes('10:30–11:00'));
    await plain.locator('.answer summary').click();
    await plain.locator('.answer a[href="#chile"]').click();
    await plain.locator('#chile .return').click();
    await plain.locator('.answer a[href="#handoff"]').click();
    await plain.locator('.edition .next').click();
    assert.ok(await plain.locator('.edition').isVisible());
    await plain.locator('#start .resume').click();
    await plain.locator('.versions a').first().click();
    await plain.locator('.records').waitFor();
    await plain.locator('#start summary').click();
    assert.ok(await plain.locator('#start code').isVisible());
    await plain.close();
    console.log('No-script sources, revision and deployment passed');
    // A slow globe must not block navigation. No application data on the website.
    const slow = await browser.newPage({viewport:{width:390,height:844}});
    let release;
    const gate = new Promise(resolve=>{release=resolve});
    await slow.route('**/globe.svg', async route=>{await gate; await route.continue()});
    await slow.goto(new URL('zh.html',base).href,{waitUntil:'domcontentloaded'});
    assert.ok(await slow.locator('.route img').evaluate(img => !img.complete));
    await slow.locator('.primary').click({noWaitAfter:true});
    await slow.locator('.records').waitFor();
    release();
    await slow.waitForLoadState('load');
    await slow.close();
    await page.goto(new URL('WaveAcross.html#map',base).href);
    await page.locator('#atlas').waitFor();
    await page.locator('#utterance').waitFor();
    assert.equal(await page.locator('.pin,.story,#product').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Delayed globe and separate offline application passed');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
