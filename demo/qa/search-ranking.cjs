// Import real calendar entries in isolated browser profiles and search from the map.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

async function verify(browser,width){
  const page=await browser.newPage({viewport:{width,height:844},locale:'zh-CN',hasTouch:width<600});
  const base=pathToFileURL(path.join(__dirname,'../index.html')).href;
  const exact='电池寿命复测';
  try{
    const entries=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//WaveAcross QA//EN'];
    for(let i=0;i<=20;i++){
      const day=new Date(Date.now()+(i-20)*86400000).toISOString().slice(0,10).replaceAll('-','');
      entries.push('BEGIN:VEVENT','UID:ranking-'+i+'@qa.test','DTSTAMP:'+day+'T000000Z',
        'DTSTART:'+day+'T010000Z','DTEND:'+day+'T020000Z','SUMMARY:'+(i?'周报'+i:exact),
        'DESCRIPTION:'+(i?'记录中提及'+exact+'，需查原会议。':'实验条件'),
        'LOCATION:'+(i?'深圳':'柏林'),'END:VEVENT');
    }
    entries.push('END:VCALENDAR');
    await page.goto(base+'#ics');await page.locator('#ics-form textarea').fill(entries.join('\r\n'));
    await page.locator('#ics-form .primary').click();
    await page.locator('#ics-form').waitFor({state:'hidden'});
    await page.goto(base+'#map');
    const query=page.locator('#map-query'),choices=page.locator('#found-items [role=option]');
    await query.fill('BERLIN 实验条件');
    await choices.locator('strong').filter({hasText:exact}).first().waitFor();
    assert.equal(await choices.count(),1);
    // One input and Escape in the same frame must not reopen the list later.
    await query.evaluate(input=>{
      input.value='周报';input.dispatchEvent(new InputEvent('input',{bubbles:true}));
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    });
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await query.getAttribute('aria-expanded'),'false');
    await query.press('ArrowDown');
    const active=await query.getAttribute('aria-activedescendant');
    assert.equal(await page.locator('#'+active).getAttribute('aria-selected'),'true');
    await query.evaluate(input=>{
      input.value='周';input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));
    });
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await choices.count(),0);
    await query.evaluate(input=>{
      input.value='周报';input.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
    });
    await choices.first().waitFor();
    await query.fill(exact);await choices.locator('strong').filter({hasText:exact}).first().waitFor();
    assert.equal(await choices.count(),18);
    assert.equal(await choices.first().locator('strong').textContent(),exact);
    assert.equal(await choices.nth(1).locator('mark').textContent(),exact);
    assert.match(await choices.nth(1).locator('.search-excerpt').textContent(),/记录中提及电池寿命复测/);
    await query.press('Enter');
    await page.getByRole('heading',{name:exact,exact:true}).waitFor();
    console.log(width+'px: exact title first of 21, matching body snippet and keyboard preview passed.');
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{for(const width of [1440,390])await verify(browser,width);}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
