const {selectMapScope}=require('./map-scope.cjs');
// Follow the same map, forms and buttons as an organizer. Each viewport gets its own browser storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

const root = pathToFileURL(path.join(__dirname, '../index.html')).href;
const date = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10).replaceAll('-', '');
function event(uid, title, days, seq = 0, cancel = false) {
  return ['BEGIN:VEVENT', 'UID:' + uid, 'SUMMARY:' + title, 'SEQUENCE:' + seq,
    'DTSTAMP:' + date(0) + 'T000000Z', cancel ? 'STATUS:CANCELLED' : 'DTSTART:' + date(days) + 'T010000Z', 'END:VEVENT'];
}

async function verify(browser, width, height) {
  const page = await browser.newPage({viewport: {width,height}, locale:'zh-CN', hasTouch:width<500});
  const errors=[];
  page.on('pageerror', err => errors.push(err.message));
  async function load(events, scope) {
    await page.goto(root+'#ics');
    const form=page.locator('#ics-form');
    if(scope) await form.locator('[name=org]').selectOption(scope);
    await form.locator('textarea').fill(['BEGIN:VCALENDAR','VERSION:2.0',...events.flat(),'END:VCALENDAR'].join('\r\n'));
    await form.locator('.primary').click();
  }
  async function stableSwitch() {
    const geometry = () => page.evaluate(() => ['atlas','composer','time-views'].flatMap(id=>{
      const {x,y,width,height}=document.getElementById(id).getBoundingClientRect();
      return [x,y,width,height];
    }));
    const before=await geometry();
    for(const mode of ['replay','days']){
      await page.locator('#time-views [data-view='+mode+']').click();
      const current=await geometry();
      assert.ok(current.every((value,i)=>Math.abs(value-before[i])<=1),'geometry changed at '+mode+' '+JSON.stringify([before,current]));
    }
  }
  try {
    await page.goto(root+'#ics');
    const first=event('future','下周设备复查',7), second=event('today','当天测量',0);
    await load([first]);
    await page.getByRole('heading',{name:'下周设备复查',exact:true}).waitFor();
    await page.goto(root+'#map');
    await page.locator('#map-record-hint [data-action=date]').waitFor();
    await stableSwitch();
    await load([first,second]);
    const list=page.locator('.calendar-import-list');
    await list.waitFor();
    assert.match(await list.locator('li').filter({hasText:'下周设备复查'}).innerText(),/无变化/);
    assert.match(await list.locator('li').filter({hasText:'当天测量'}).innerText(),/新增/);
    await list.getByRole('link',{name:/下周设备复查/}).click();
    await page.getByRole('heading',{name:'下周设备复查'}).waitFor();
    await page.goto(root+'#map');
    await page.locator('#map-record-hint [data-action=unlocated]').waitFor();
    await stableSwitch();
    await load([event('future','改期的设备复查',9,1),event('today','当天测量',0,1,true)]);
    assert.match(await list.locator('li').filter({hasText:'改期的设备复查'}).innerText(),/更新/);
    assert.match(await list.locator('li').filter({hasText:'当天测量'}).innerText(),/已撤出/);
    if(process.env.WA_IMPORT_PROOF){
      fs.mkdirSync(process.env.WA_IMPORT_PROOF,{recursive:true});
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:path.join(process.env.WA_IMPORT_PROOF,width+'-日程导入.png')});
    }
    await page.reload();await list.getByRole('link',{name:/改期的设备复查/}).waitFor();
    await load([event('unseen','尚未导入的场次',0,1,true)]);
    assert.match(await list.innerText(),/取消通知 · 无现存实例/);
    assert.equal(await list.getByRole('link').count(),0);
    await page.goto(root+'#new-org');await page.locator('#new-org-form input').fill('另一个研究组');
    await page.locator('#new-org-form [type=submit]').click();await page.waitForURL(/#map$/);
    const org=await page.locator('#map-org').inputValue();await selectMapScope(page,'all');
    for(const route of ['#create','#ics']){
      await page.goto(root+route);
      const orgSelect=page.locator('form [name=org]:visible').first();
      assert.equal(await orgSelect.inputValue(),'');
      assert.equal(await orgSelect.evaluate(el=>el.validity.valueMissing),true);
    }
    await load([event('scoped','第二组的专属日程',2)],org);
    await page.getByRole('heading',{name:'第二组的专属日程'}).waitFor();
    await page.goto(root+'#map');await selectMapScope(page,org);
    await page.goto(root+'#calendar-import/lab');
    await page.getByRole('heading',{name:'没有可查看的导入结果'}).waitFor();
    assert.deepEqual(errors,[]);
    console.log(width+'px: future, unchanged, updated, cancelled and scoped imports; atlas/composer/switch stable on unlocated and empty dates.');
  } finally { await page.close(); }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{for(const [w,h] of [[1440,900],[390,844]])await verify(browser,w,h);}
  finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
