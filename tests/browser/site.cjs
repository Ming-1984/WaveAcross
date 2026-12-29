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
          assert.ok(box && box.y>=-1 && box.y+box.height<=page.viewportSize().height+1,
            lang+' '+width+' '+stage+' '+await city.innerText()+' '+JSON.stringify(box));
        }
        assert.ok((await route.innerText()).includes(date));
        await page.locator('.steps a[aria-current="step"][href="#'+stage+'"]').waitFor();
      };
      await page.goto(url);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('h1').textContent(), sample.slogan);
      assert.equal(await page.locator('form,script:not([src="story.js"]),iframe,[href*="localhost"],[href*="127.0.0.1"]').count(),0);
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
        assert.equal(await page.locator('.records .sz blockquote').innerText(),sample.line1);
        assert.equal(await page.locator('.records .de blockquote').innerText(),sample.line2);
        await page.locator('.records .next').focus();
        await page.keyboard.press('Enter');
        await page.locator('.follow').waitFor();
        await page.locator('.follow h2:focus').waitFor({timeout:3000});
        assert.equal(await page.locator('.steps [aria-current="step"]').getAttribute('href'),'#followup');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator(':focus').getAttribute('href'),'#berlin');
        await fits();
        assert.ok((await page.locator('.follow').innerText()).includes(sample.timing));
        await stageVisible(width,'followup',sample.date2);
        await shot(id+'-retest');
        await page.locator('.follow .next').click();
        await page.locator('.edition').waitFor();
        await fits();
        assert.equal(await page.locator('.edition blockquote').innerText(),sample.line3);
        assert.ok((await page.locator('.versions').innerText()).includes(sample.fresh));
        await stageVisible(width,'edition',sample.date3);
        await page.locator('.answer img').evaluate(img=>img.decode());
        const asset = width<=500 || (width>740 && width<=1100) ? 'mobile' : 'pi';
        assert.ok((await page.locator('.answer img').evaluate(el=>el.currentSrc)).endsWith(asset+'-'+lang+'.png'));
        assert.ok((await page.locator('.answer img').getAttribute('alt')).includes(sample.line3));
        assert.equal(await page.locator('.versions a').first().getAttribute('href'),'#shenzhen');
        assert.equal(await page.locator('.versions a').last().getAttribute('href'),'#retest');
        await shot(id+'-edition');
        if(width===390 || width===1440) {
          await page.locator('.answer').scrollIntoViewIfNeeded();
          await stageVisible(width,'edition',sample.date3);
          await shot(id+'-pi');
          await page.locator('.versions a').last().click();
          await page.locator('#retest:focus').waitFor();
          await page.goBack();
          await page.waitForURL('**#edition');
        }
        await page.goBack();
        await page.locator('.follow').waitFor();
        await page.locator('.follow a[href="#berlin"]').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head [href="#map"]').click();
        for (const [city,selector] of [['berlin','.de'],['shenzhen','.sz']]) {
          await page.locator('.pin.'+city).click();
          await page.waitForURL('**#'+city);
          const selected = page.locator('.records '+selector);
          assert.notEqual(await selected.evaluate(el => getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
          await fits();
          await stageVisible(width,'product',sample.date2);
          if(city==='berlin')await shot(id+'-records');
          await page.locator('.story-head [href="#map"]').click();
        }
        await page.locator('.route').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head [href="#map"]').click();
        await page.locator('header [href="#vision"]').click();
        await page.waitForURL('**#vision');
        await page.locator('header [href="#product"]').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head [href="#map"]').click();
        console.log(id,'pins, source, contact, edition, back, keyboard and navigation passed');
      }
      for (const [width,height] of [[568,320],[640,360],[667,375]]) {
        await page.setViewportSize({width,height});
        await page.evaluate(()=>scrollTo(0,0));
        await fits();
        const cta=await page.locator('.primary').boundingBox();
        const pin=await page.locator('.pin.berlin').boundingBox();
        assert.ok(pin.y>=cta.y+cta.height || pin.x>=cta.x+cta.width,'Berlin obscures the action');
        await shot(lang+width+'-landscape');
      }
      await page.setViewportSize({width:390,height:844});
      for (const fragment of ['berlin','shenzhen','followup','edition','retest']) {
        await page.goto(url+'#'+fragment);
        const langLink = page.locator('.story-head a[lang]');
        await page.locator('.story-head a[href$="#'+fragment+'"]').waitFor();
        await langLink.click();
        await page.waitForURL(otherURL+'#'+fragment);
        assert.equal(await page.locator('html').getAttribute('lang'),sample.altLang);
        const stage = ['edition','retest'].includes(fragment)?'edition':fragment==='followup'?'followup':'product';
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
    const plain = await browser.newPage({javaScriptEnabled:false,viewport:{width:375,height:667}});
    await plain.goto(new URL('zh.html#berlin',base).href);
    await plain.locator('.records .next').click();
    await plain.locator('.follow .next').click();
    await plain.locator('.edition').waitFor();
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
