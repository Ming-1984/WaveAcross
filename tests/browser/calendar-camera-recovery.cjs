// Exercise local storage, disk file replacement and camera interactions using isolated Chrome profiles.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

const workspace=pathToFileURL(path.resolve(__dirname,'../../apps/web/index.html')).href;
const timeStamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
function ics(title,extra=[],seq=0){
  const today=new Date(Date.now()+8*3600e3).toISOString().slice(0,10).replaceAll('-','');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//WaveAcross QA//EN','BEGIN:VEVENT','UID:qa-record@qa.invalid',
    'DTSTAMP:'+timeStamp(Date.now()),'SEQUENCE:'+seq,'DTSTART:'+today+'T060000Z','DTEND:'+today+'T070000Z',
    'SUMMARY:'+title,...extra,'END:VEVENT','END:VCALENDAR'].join('\r\n');
}
async function checkFilesAndStorage(browser){
  const page=await browser.newPage({locale:'zh-CN'});page.setDefaultTimeout(10000);
  const file=page.locator('#ics-file'),text=page.locator('#ics-form textarea'),submit=page.locator('#ics-form button.primary');
  const choose=(name,value)=>file.setInputFiles({name,mimeType:'text/calendar',buffer:Buffer.from(value)});
  try{
    await page.goto(workspace+'#ics');
    await choose('第一份.ics',ics('初次研究记录'));
    await page.waitForFunction(()=>document.querySelector('#ics-form textarea').value.includes('初次研究记录'));
    await choose('超限.ics','x'.repeat(180001));
    assert.equal(await text.inputValue(),'');
    assert.ok(await submit.isDisabled());
    await page.getByText(/文件超过 180 KB/).waitFor();
    await page.evaluate(()=>{
      const read=File.prototype.text;
      File.prototype.text=async function(){
        if(this.name==='慢速.ics')await new Promise(resolve=>{window.finishSlowRead=resolve;});
        return read.call(this);
      };
    });
    await choose('慢速.ics',ics('已被替换的会议'));
    assert.ok(await submit.isDisabled());
    await choose('新选择.ics',ics('初次研究记录'));
    await page.waitForFunction(()=>document.querySelector('#ics-form textarea').value.includes('初次研究记录'));
    await page.evaluate(()=>window.finishSlowRead());
    await submit.click();
    await page.getByRole('heading',{name:'初次研究记录',exact:true}).waitFor();
    await page.goto(workspace+'#ics');
    const corrected=ics('此后修订的研究记录',['DESCRIPTION:'+'z'.repeat(3000)],1);
    await text.fill(corrected);
    // Fill the real origin quota, leaving other data untouched. Only this fresh test origin is used.
    await page.evaluate(()=>{
      for(const size of [100000,1000,16]){
        const value='q'.repeat(size);
        for(let n=0;;n++){
          try{localStorage.setItem('qa-space-'+size+'-'+n,value);}catch{break;}
        }
      }
    });
    await submit.click();await page.locator('#calendar-feedback').getByText(/浏览器未能保存/).waitFor();
    assert.equal(await text.inputValue(),corrected.replaceAll('\r\n','\n'));
    assert.deepEqual(await page.evaluate(()=>[local.meetings[0].title,JSON.parse(localStorage.getItem(storeKey)).meetings[0].title]),['初次研究记录','初次研究记录']);
    await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('qa-space-')).forEach(k=>localStorage.removeItem(k)));
    await submit.click();
    await page.getByText('此后修订的研究记录',{exact:true}).first().waitFor();
    await page.reload();await page.getByText('此后修订的研究记录',{exact:true}).first().waitFor();
    assert.equal(await page.evaluate(()=>local.meetings.length),1);
  }finally{await page.close();}
}
async function checkLinks(browser){
  const page=await browser.newPage({locale:'zh-CN'});
  try{
    const ref='https://research.example.invalid/brief';
    const join='https://meet.google.com/abc-defg-hij';
    await page.goto(workspace+'#create');
    await page.locator('[name=title]').fill('会前资料与入会链接');
    await page.locator('[name=invitation]').fill('会议时间：'+new Date(Date.now()+3600e3).toISOString().replace(/\.\d+Z$/,'Z')+'\n会前阅读：'+ref+'\n入会链接：'+join);
    await page.locator('#create-form button.primary').click();
    await page.getByRole('heading',{name:'会前资料与入会链接'}).waitFor();
    assert.equal(await page.locator('#panel a[target=_blank]').first().getAttribute('href'),join);
    await page.getByText('查看会议详情',{exact:true}).click();
    await page.locator('.meeting-tools summary').click();
    assert.equal(await page.getByRole('link',{name:/查看邀请附带资料/}).getAttribute('href'),ref);
    await page.goto(workspace+'#ics');
    await page.locator('#ics-form textarea').fill(ics('会议信息原文',['URL:'+ref,'DESCRIPTION:Join the meeting: '+join]));
    await page.locator('#ics-form button.primary').click();
    await page.getByRole('heading',{name:'会议信息原文',exact:true}).waitFor();
    const saved=await page.evaluate(()=>local.meetings.find(m=>m.calendarOrg));
    assert.equal(saved.joinUrl,join);assert.equal(saved.sourceUrl,ref);
    assert.deepEqual(await page.evaluate(()=>[
      invitationFields('会前资料：https://docs.example.test/read').url,
      invitationFields('https://custom.example.test/join').url,
      invitationFields('入会链接：https://custom.example.test/1\n会议链接：https://meet.google.com/abc-defg-hij').url
    ]),['','https://custom.example.test/join','https://custom.example.test/1']);
  }finally{await page.close();}
}
async function checkCamera(browser,width,view){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,locale:'zh-CN'});
  try{
    await page.goto(workspace);
    await page.locator('#map-empty-guide').waitFor();
    if(view==='globe')await page.locator('#globe').click();
    await page.locator('#map-add summary').click();
    await page.locator('[data-add=ics]').click();
    await page.locator('#ics-form textarea').fill(ics('西海岸研究讨论',['LOCATION:San Francisco']));
    await page.locator('#ics-form button.primary').click();
    await page.getByRole('heading',{name:'西海岸研究讨论'}).waitFor();
    await page.goto(workspace+'?reopen=1#map');
    const point=page.locator('#atlas [data-hit][aria-label*="旧金山"]');
    await point.waitFor();
    assert.deepEqual(await page.evaluate(()=>[999,1000,8500,9999,10000,12800,100000000].map(compactCount)),
      ['999','1000','8500','9999','1万','1.3万','1亿']);
    const centered=()=>page.waitForFunction(()=>{
      const marker=document.querySelector('#atlas [data-hit][aria-label*="旧金山"]');
      if(!marker)return false;
      const rect=marker.getBoundingClientRect(),map=atlas.getBoundingClientRect();
      return Math.abs(rect.y+rect.height/2-map.y-map.height/2)<32 &&
             Math.abs(rect.x+rect.width/2-map.x-map.width/2)<46;
    },null,{timeout:4500});
    await centered();
    const original=page.viewportSize();
    await page.setViewportSize(width===390?{width:1440,height:820}:{width:390,height:844});
    await centered();
    await page.locator(view==='flat'?'#globe':'#flat').click();
    await centered();
    await page.setViewportSize(original);
    await centered();
    await page.locator('#'+view).click();
    await centered();
    const move=page.locator('#map-record-hint button[data-action=locate]');
    await page.mouse.move(width*.12,340);await page.mouse.down();
    await page.mouse.move(width*.9,340,{steps:18});await page.mouse.up();
    await move.waitFor();
    const camera=()=>page.evaluate(()=>[state.lon,state.dy,state.zoom,...state.rot]);
    const dragged=await camera();
    await page.setViewportSize({...original,height:original.height-110});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.deepEqual(await camera(),dragged);
    await page.setViewportSize(original);
    await page.reload();await move.waitFor();
    assert.ok(await point.isHidden());
    await move.click();await point.waitFor();
    assert.ok(await move.isHidden());
    const caption=point.locator('[data-map-caption]');
    await caption.getByText('西海岸研究讨论').waitFor();
    if(width===390)await caption.tap();else await point.press('Enter');
    await page.getByRole('heading',{name:'西海岸研究讨论'}).waitFor();
    assert.equal(await page.locator('#panel[data-view=atlas-list]').count(),0);
    await page.locator('#panel [data-act=close]').click();
    await page.evaluate(()=>{
      const row=atlasItemsInRange()[0];
      const ids=places(row);
      local.meetings.push({id:'second',title:'同城另一场',org:row.org,start:row.start,end:row.end,
        pub:row.pub,planned:ids,cities:ids,platform:'测试',level:null});
      invalidateAtlas();update();
    });
    await point.waitFor();
    assert.equal(await caption.count(),0);
    await point.press('Enter');
    await page.locator('#panel[data-view=atlas-list]').waitFor();
    assert.equal(await page.locator('#panel [data-item]').count(),2);
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch(require('./chrome-options.cjs'));
  try{
    await checkFilesAndStorage(browser);await checkLinks(browser);
    await checkCamera(browser,390,'flat');await checkCamera(browser,1440,'globe');
    console.log('Superseded/oversize ICS, storage rollback and retry, meeting vs source links, automatic framing and manual camera recovery passed.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
