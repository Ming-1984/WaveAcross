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
      await page.goto(url);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('h1').textContent(), sample.slogan);
      assert.equal(await page.locator('form,script,iframe,[href*="localhost"],[href*="127.0.0.1"]').count(),0);
      assert.equal(await page.locator('a[href*="WaveAcross.html"]').count(),1);
      assert.equal(await page.locator('a[download]').getAttribute('href'),'WaveAcross.html');
      assert.ok(await page.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth)));
      console.log(lang, 'DOMContentLoaded ms',await page.evaluate(() => Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd)));
      for (const width of [320,390,820,1024,1440]) {
        const size = {width,height:width<600?844:900};
        await page.setViewportSize(size);
        const id = lang+width;
        await page.evaluate(() => scrollTo(0,0));
        await fits();
        if (cn) {
          assert.equal(await page.locator('h1').innerText(),'让每一种智能\n跨越星球协作。');
          const rows = await page.locator('h1').evaluate(h => h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight));
          assert.ok(Math.abs(rows-2)<0.05);
        }
        for(const node of await page.locator('header nav a,.pin,.primary').all()){
          const box = await node.boundingBox();
          assert.ok(box && box.x>=0 && box.x+box.width<=width+1 && box.y+box.height<=size.height, id+' '+await node.innerText());
        }
        await shot(id);
        await page.locator('.primary').focus();
        await page.keyboard.press('Enter');
        await page.waitForURL('**#product');
        assert.equal(await page.locator('.records .sz blockquote').innerText(),sample.line1);
        assert.equal(await page.locator('.records .de blockquote').innerText(),sample.line2);
        await page.locator('.records .next').click();
        await page.locator('.follow').waitFor();
        await fits();
        assert.ok((await page.locator('.follow').innerText()).includes(sample.timing));
        await shot(id+'-retest');
        await page.locator('.follow .next').click();
        await page.locator('.edition').waitFor();
        await fits();
        assert.equal(await page.locator('.edition blockquote').innerText(),sample.line3);
        assert.ok((await page.locator('.versions').innerText()).includes(sample.fresh));
        await shot(id+'-edition');
        await page.goBack();
        await page.locator('.follow').waitFor();
        await page.locator('.follow a[href="#berlin"]').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head a').click();
        for (const [city,selector] of [['berlin','.de'],['shenzhen','.sz']]) {
          await page.locator('.pin.'+city).click();
          await page.waitForURL('**#'+city);
          const selected = page.locator('.records '+selector);
          assert.notEqual(await selected.evaluate(el => getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
          await fits();
          if(city==='berlin')await shot(id+'-records');
          await page.locator('.story-head a').click();
        }
        await page.locator('.route').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head a').click();
        await page.locator('header [href="#vision"]').click();
        await page.waitForURL('**#vision');
        await page.locator('header [href="#product"]').click();
        await page.locator('.records').waitFor();
        await page.locator('.story-head a').click();
        console.log(id,'pins, source, contact, edition, back, keyboard and navigation passed');
      }
      await page.locator('header [lang]').click();
      await page.waitForURL(cn?'**/index.html':'**/zh.html');
      assert.equal(await page.locator('html').getAttribute('lang'),sample.altLang);
    }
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
