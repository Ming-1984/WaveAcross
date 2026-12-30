const {selectMapScope}=require('./map-scope.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const url=pathToFileURL(path.join(__dirname,'../../apps/web/index.html')).href;

function calendar(day,count,cities,version){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//WaveAcross QA//EN'];
  for(let i=0;i<count;i++)lines.push('BEGIN:VEVENT','UID:joint-'+i+'@qa.test','SUMMARY:联合研究 '+i,
    'DTSTAMP:'+day+'T000000Z','DTSTART;TZID=Asia/Shanghai:'+day+'T090000','DTEND;TZID=Asia/Shanghai:'+day+'T100000',
    'SEQUENCE:'+version,'LOCATION:'+cities,'END:VEVENT');
  return [...lines,'END:VCALENDAR'].join('\r\n');
}
async function verify(browser,width){
  const page=await browser.newPage({viewport:{width,height:width===690?390:844},hasTouch:width<600,locale:'zh-CN'});
  page.setDefaultTimeout(10000);
  try{
    await page.goto(url);
    const day=await page.evaluate(()=>dayInput(TODAY*DAY).replaceAll('-',''));
    async function submit(data,scope){
      await page.goto(url+'#ics');
      await page.locator('#ics-form [name=org]').selectOption(scope);
      await page.locator('#ics-form textarea').fill(data);
      await page.locator('#ics-form .primary').click();
      await page.locator('#ics-form').waitFor({state:'hidden'});
    }
    async function locate(){
      await page.goto(url+'#map');
      await page.locator('#map-query').fill('联合研究 0');
      await page.locator('#found-items [role=option]').first().click();
      await page.locator('#panel [data-act=close]').click();
    }
    await submit(calendar(day,49,'深圳 / 香港',0),'lab');await locate();
    const bucket=page.locator('#atlas [aria-label*="2 处地点"][aria-label*="49 条活动记录"]');
    assert.equal(await bucket.locator('.cluster-count').textContent(),'49');
    await bucket.focus();await bucket.press('Enter');
    await page.locator('#panel').getByText(/49 条记录/).waitFor();
    assert.equal(await page.evaluate(()=>new Set(listState.ids).size),49);
    const close=page.locator('#panel [data-act=close]');
    const bounds=await page.locator('#panel').boundingBox();
    const header=await page.locator('#atlas-head').boundingBox();
    assert.ok(bounds.y>=header.y+header.height,'The map header must leave the list controls accessible');
    const query=page.getByRole('searchbox',{name:'在这些记录中搜索'});
    const status=page.locator('#list-results [role=status]');
    const hits=page.locator('#list-results [data-item]');
    await query.fill('深圳 研究');
    assert.match(await status.textContent(),/49 条记录/);
    await page.locator('[data-turn=list][data-step="1"]').click();
    assert.match(await status.textContent(),/19–36/);
    const chosen=hits.nth(12),id=await chosen.getAttribute('data-item');
    const camera=await page.evaluate(()=>[state.day,state.t,state.zoom,state.rot,state.lon]);
    await chosen.click();
    await page.locator('#panel[data-view=preview] [data-act=back]').click();
    await query.waitFor();
    assert.equal(await query.inputValue(),'深圳 研究');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.item),id);
    assert.deepEqual(await page.evaluate(()=>[state.day,state.t,state.zoom,state.rot,state.lon]),camera);
    assert.match(await status.textContent(),/19–36/);
    await query.scrollIntoViewIfNeeded();
    const initial=await query.boundingBox();
    await query.fill('联合研究 4');
    assert.equal(await hits.count(),13); // 4, 14, 24, 34 and 40 through 48
    assert.equal(await hits.first().locator('strong').innerText(),'联合研究 4');
    await query.fill('空结果');
    assert.equal(await hits.count(),0);
    const filtered=await query.boundingBox();
    assert.ok(Math.abs(initial.y-filtered.y)<2,'search input must not jump with result count');
    assert.match(await status.innerText(),/没有匹配/);
    await query.press('Escape');
    assert.equal(await query.inputValue(),'');
    assert.match(await status.innerText(),/1–18/);
    await query.fill('联合研究 48');
    await query.press('Enter');
    await page.locator('#panel[data-view=preview]').waitFor();
    await page.goBack();
    await query.waitFor();
    assert.equal(await hits.count(),1);
    assert.ok(!await page.evaluate(()=>JSON.stringify(history.state).includes('联合研究 48')||location.href.includes(encodeURIComponent('联合研究 48'))));
    await close.click();
    await page.locator('#panel').waitFor({state:'hidden'});
    await page.goto(url+'#new-org');await page.locator('#new-org-form input').fill('联合小组');
    await page.locator('#new-org-form [type=submit]').click();
    await page.waitForFunction(()=>state.org.startsWith('org-'));
    const second=await page.evaluate(()=>state.org);
    await page.goto(url+'#map');await selectMapScope(page,'all');
    await submit(calendar(day,9,'深圳 / 香港 / 广州',1),'lab');
    await submit(calendar(day,9,'深圳 / 香港 / 广州',1),second);
    await locate();
    const tri=page.locator('#atlas [aria-label*="3 处地点"][aria-label*="49 条活动记录"]');
    assert.equal(await tri.locator('.cluster-count').textContent(),'49');
    const ring=await page.evaluate(()=>[...activeBuckets.find(group=>group.placeCount===3).orgs]);
    assert.deepEqual(Object.fromEntries(ring),{lab:44.5,[second]:4.5});
    await page.goto(url+'#org-key');
    await page.locator('#panel').getByText(/当前时段共有 49 条活动记录/).waitFor();
    assert.match(await page.locator('[data-map-scope="lab"]').innerText(),/49 条/);
    assert.match(await page.locator('[data-map-scope="'+second+'"]').innerText(),/9 条/);
    console.log(width+'px: 49 joint meetings, same markers/accessibility/list total, 9 shared records in two groups, correct weighted ring and legend.');
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch(require('./chrome-options.cjs'));
  try{for(const width of [1440,820,690,390])await verify(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
