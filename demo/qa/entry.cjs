// Exercise the real first visit, return visit and old bookmarks in isolated browser profiles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

const workspace = pathToFileURL(process.env.WAVEACROSS_QA_HTML || path.resolve(__dirname, '../index.html')).href;
const output = process.env.WA_ENTRY_SHOTS;

function sourceCalendar(title) {
  // Use the active product day (UTC+8); neither the form nor the test supplies a map pin.
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10).replaceAll('-', '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WaveAcross QA//EN', 'BEGIN:VEVENT',
    'UID:entry-calendar@qa.invalid', 'DTSTAMP:' + day + 'T040000Z', 'DTSTART:' + day + 'T060000Z',
    'DTEND:' + day + 'T070000Z', 'SUMMARY:' + title, 'LOCATION:深圳 / 柏林',
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

async function verifyViewport(browser, width, height) {
  const mobile = width < 600;
  const p = await browser.newPage({viewport:{width,height}, isMobile:mobile, hasTouch:mobile, locale:'zh-CN', reducedMotion:'reduce'});
  const errors = [], network = [];
  p.on('pageerror', err => errors.push(err.message));
  p.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()); });
  p.setDefaultTimeout(12000);
  const guide = p.locator('#map-empty-guide');
  const screenshot = async label => {
    if (!output) return;
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({path:path.join(output, width + '-' + label + '.png')});
  };
  try {
    await p.goto(workspace);
    await guide.waitFor();
    assert.ok(await p.locator('#atlas').isVisible());
    assert.ok(await p.locator('#rail').isVisible());
    assert.equal(await p.locator('#atlas [data-hit]').count(), 0);
    assert.deepEqual(await p.evaluate(() => [local.meetings.length,local.materials.length,Object.keys(local.topics).length]), [0,0,0]);
    assert.equal(await p.locator('#tour-screen,[data-open-tour],#example-map').count(), 0);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await screenshot('首次进入');
    await guide.getByRole('button',{name:'查看资料来源'}).click();
    const connections=p.locator('#map-connections[open]');
    await connections.getByRole('heading',{name:'来源与接入'}).waitFor();
    await connections.getByRole('button',{name:'关闭来源与接入'}).click();
    await guide.waitFor();
    await p.locator('#map-add summary').click();
    await p.locator('[data-add=create]').click();
    const form = p.locator('#create-form');
    await form.locator('[name=title]').fill('研究资料复核');
    assert.equal(await form.locator('[name=city],[name=day],[name=time]').count(), 0);
    await form.getByRole('button',{name:'发起讨论'}).click();
    await p.getByRole('heading',{name:'研究资料复核',exact:true}).waitFor();
    assert.equal(await guide.isVisible(), false);
    await p.locator('#panel [data-act=close]').click();
    assert.equal(await p.locator('#atlas [data-hit]').count(), 0, 'discussion with no declared city must not invent a pin');
    assert.match(await p.locator('#day-records').innerText(), /1/);
    const hint = p.locator('#map-record-hint');
    await hint.getByRole('button').click();
    await p.locator('#panel').getByText('研究资料复核',{exact:true}).waitFor();
    await p.locator('#panel [data-act=close]').click();
    const calendarTitle = '研究资料跨城复核';
    await p.locator('#map-add summary').click();
    await p.locator('[data-add=ics]').click();
    await p.locator('#ics-file').setInputFiles({name:'研究日历.ics', mimeType:'text/calendar', buffer:Buffer.from(sourceCalendar(calendarTitle))});
    await p.waitForFunction(() => document.querySelector('#ics-form textarea')?.value.includes('BEGIN:VEVENT'));
    await p.locator('#ics-form button.primary').click();
    await p.getByText(calendarTitle,{exact:true}).first().waitFor();
    await p.goto(workspace + '#map');
    await p.locator('#atlas [data-hit]').first().waitFor({state:'attached'});
    assert.equal(await guide.isVisible(), false);
    await p.locator('#map-query').fill(calendarTitle);
    await p.locator('#found-items [data-kind=meeting]').filter({hasText:calendarTitle}).click();
    await p.getByRole('heading',{name:calendarTitle,exact:true}).waitFor();
    assert.match(await p.locator('.preview-when').innerText(), /深圳/);
    assert.match(await p.locator('.preview-when').innerText(), /柏林/);
    assert.match(await p.locator('.preview-when').innerText(), /14:00/);
    await p.locator('#panel [data-act=close]').click();
    await p.reload();
    await p.locator('#atlas [data-hit]').first().waitFor({state:'attached'});
    assert.match(await p.locator('#day-records').innerText(), /2/);
    assert.equal(await guide.isVisible(), false);
    await screenshot('已导入会议');
    const day = p.locator('#day-points [aria-pressed=false]').last();
    await day.click();
    assert.equal(await guide.isVisible(), false, 'an empty day in a populated workspace is not a first visit');
    await hint.getByRole('button').click();
    assert.match(await p.locator('#day-records').innerText(), /2/);
    await p.goto(workspace + '#search');
    await p.waitForFunction(() => document.activeElement?.id === 'map-query');
    await p.goto(workspace + '#meetings');
    await p.locator('#library-results').getByText(calendarTitle,{exact:true}).waitFor();
    assert.equal(await p.locator('#tour-screen,[data-open-tour],#example-map').count(), 0);
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
    console.log(width + ' × ' + height + ' fresh map, create, ICS, date/place recognition, empty day, reload, search, and deep link passed.');
  } finally {
    await p.close();
  }
}

async function main() {
  if (output) fs.mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    for (const [width,height] of [[1440,900],[390,844]]) await verifyViewport(browser,width,height);
    const page = await browser.newPage({viewport:{width:320,height:720}, locale:'zh-CN', hasTouch:true});
    // The retired tour hands off to the member portal, including for signed-out users.
    const portalMap='http://127.0.0.1:18875/my/waveacross/map';
    await page.route(portalMap,route=>route.fulfill({status:200,contentType:'text/html',body:'<title>Member map</title>'}));
    await page.goto(new URL('tour.html', workspace).href);
    await page.waitForURL(portalMap);
    await page.goto(workspace+'#map');
    await page.locator('#dismiss-map-guide').click();
    await page.reload();
    await page.waitForFunction(() => archiveReadState === 'ready');
    assert.ok(await page.locator('#map-empty-guide').isHidden());
    await page.locator('#map-add summary').click();
    await page.locator('[data-add=create]').click();
    await page.locator('#create-form').waitFor();
    await page.close();
    console.log('320 px: retired bookmark destination, offline first visit, dismissal persists and permanent create entry remains usable.');
    await verifyArchiveRetry(browser);
  } finally {
    await browser.close();
  }
}

async function verifyArchiveRetry(browser) {
  const page = await browser.newPage({locale:'zh-CN'});
  try {
    const title = '持久化的苏州观察记录';
    await page.goto(workspace + '#bulk-import');
    const form = page.locator('#bulk-import-form');
    const record = {id:'first-run-archive', title, startAt:new Date().toISOString(), location:'苏州'};
    await form.locator('[type=file]').setInputFiles({name:'逐条会议.jsonl',mimeType:'application/x-ndjson',buffer:Buffer.from(JSON.stringify(record))});
    await form.locator('[type=submit]').click();
    await form.locator('[role=status]').getByText(/1 次/).waitFor();
    await page.goto(workspace + '#map');
    // IndexedDB.open may throw synchronously when access is blocked. Admit the next attempt.
    await page.addInitScript(() => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function(...args) {
        IDBFactory.prototype.open = open;
        throw new DOMException('QA temporary storage failure','SecurityError');
      };
    });
    await page.reload();
    const guide = page.locator('#map-empty-guide');
    const retry = page.locator('#map-record-hint').getByRole('button',{name:'重新读取'});
    await retry.waitFor();
    assert.ok(await guide.isHidden());
    await retry.click();
    await retry.waitFor({state:'hidden'});
    await page.locator('#map-query').fill(title);
    await page.locator('#found-items [data-kind=meeting]').filter({hasText:title}).click();
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
    assert.ok(await guide.isHidden());
    console.log('Temporary IndexedDB failure, contextual retry and reopening an existing source record passed.');
  } finally {
    await page.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
