// Capture the same isolated tasks on both sides of the workspace redesign.
const { chromium }=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'../..'),out=process.env.WA_SCREENSHOT_DIR||path.join(root,'规划/界面复查/实测');
const before=process.argv.includes('--before'),stage=before?'before':'after';
const file=before?(process.env.WAVEACROSS_BASELINE_HTML||path.join(os.tmpdir(),'waveacross-ia-before.html')):(process.env.WAVEACROSS_QA_HTML||path.join(root,'demo/index.html'));
fs.mkdirSync(out,{recursive:true});
async function capture(page,width,route,id='',shot=false){
  await page.evaluate(([r,key])=>navigate(r,key),[route,id]);
  await page.waitForFunction(route=>page()?.type===route,route);
  const stats=await page.evaluate(()=>{
    const body=document.querySelector('.document .panelbody')||panel;
    const rendered=e=>{
      if(!e.checkVisibility({visibilityProperty:true,opacityProperty:true}))return false;
      for(let node=e.parentElement;node;node=node.parentElement){
        if(node.matches('details:not([open])')&&!node.querySelector(':scope > summary')?.contains(e))return false;
      }
      return true;
    };
    const visible=e=>{const r=e.getBoundingClientRect();return rendered(e)&&r.width>0&&r.height>0&&r.top<innerHeight&&r.bottom>0;};
    const elements=[...body.querySelectorAll('a,button,summary,input:not([type=hidden]),select,textarea')];
    const tested=[...panel.querySelectorAll('a,button,summary,select,input:not([type=hidden]),textarea')].filter(visible);
    const name=e=>e.getAttribute('aria-label')||e.innerText?.trim()||e.labels?.[0]?.innerText?.trim()||e.getAttribute('title')||'';
    const touchTarget=e=>(e.matches('input[type=checkbox],input[type=radio]')&&e.labels?.[0]?e.labels[0]:e).getBoundingClientRect();
    const compact=tested.filter(e=>{const r=touchTarget(e);return r.width<24||r.height<24;}).map(name);
    const unnamed=tested.filter(e=>!name(e)).map(e=>e.outerHTML.slice(0,100));
    return {unnamed,compact,title:panel.querySelector('h1')?.textContent,firstScreenActions:elements.filter(visible).length,contentControls:elements.filter(rendered).length,
      scrollHeight:panel.scrollHeight,viewportOverflow:Math.max(0,document.documentElement.scrollWidth-innerWidth,panel.scrollWidth-panel.clientWidth),
      bodyWidth:Math.round(body.getBoundingClientRect().width)};
  });
  if(shot)await page.screenshot({path:path.join(out,stage+'-'+width+'-'+route+(id&&route==='menu'?'-empty':'')+'.png')});
  assert.ok(stats.title,route);if(!before){assert.equal(stats.viewportOverflow,0,width+' '+route);assert.deepEqual(stats.unnamed,[],width+' '+route+' missing name');assert.deepEqual(stats.compact,[],width+' '+route+' small control');}
  return {width,route,...stats};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});const results=[];
 try{
  for(const [width,height] of [[1440,900],[390,844],[320,720]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<800,locale:'zh-CN'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(pathToFileURL(file).href+'?workspace=1');await page.evaluate(()=>restoreAtlasArchive());
   results.push(await capture(page,width,'menu','empty',width!==320));
   await page.evaluate(()=>{
    const topic={org:'lab',title:'低温下的传感器能稳定采样吗？',task:'复查低温实验的第二组数据',finding:'低温条件下的有效采样率取决于启动时的电源状态。',sources:[],keywords:['传感器']};
    datasets.study=local.topics.study=topic;
    local.meetings=Array.from({length:26},(_,i)=>({id:'qa-m'+i,title:['原型评审与下一轮验证','低温采样复测','社区研究开放日','端侧模型读书会'][i%4]+' · '+(i+1),org:['lab'],topic:'study',start:NOW+(i-20)*25,end:NOW+(i-20)*25+15,pub:NOW-700,planned:['shenzhen','tokyo'],cities:['shenzhen','tokyo'],scheduledOnly:true,platform:'日历邀请',level:null}));
    mine().rsvps.push('qa-m24');
    for(let i=0;i<5;i++)newDraft({topic:'study',sourceOrg:'lab',name:['低温重启的反例记录','对照组的电源读数','完整实验笔记','论文复现条件','第二轮验证结果'][i],kind:'实验报告',origin:'verification',body:'第二组试验保留了时间戳与气温。低温启动的结果仍需核对。',conditions:'同一电源、相同采样窗口',locator:'研究笔记 · 第 '+(i+1)+' 段',relation:i?'依据':'反例',meetingId:'qa-m19'});
    persist();
   });
   const id=await page.evaluate(()=>local.materials[0].id);
   for(const [r,k] of [['menu',''],['meetings',''],['topics',''],['meeting','qa-m19'],['topic','study'],['inbox',''],['material',id],['agents',''],['personal',''],['create',''],['ics',''],['connectors',''],['export',''],['profiles',''],['new-org',''],['new-topic',''],['bulk-import',''],['import','study'],['meeting-import','qa-m19'],['agenda',''],['withdraw-check',id],...(!before?[['settings',''],['source-add','']]:[])]){
    results.push(await capture(page,width,r,k,width!==320&&['menu','meeting','topic','inbox','meetings','material'].includes(r)));
   }
   if(!before){
     await page.evaluate(()=>navigate('menu'));
     if(width<760){await page.locator('#open-work-navigation').click();await page.locator('#work-navigation [data-act=meetings]').click();}
     else await page.locator('#work-navigation [data-act=meetings]').click();
     await page.waitForFunction(()=>page()?.type==='meetings');
     await page.locator('#panel .document [data-act=meeting]').first().click();
     await page.locator('#panel .document [data-act=locate]').click();await page.waitForFunction(()=>page()?.type==='preview');
   }
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser.close();fs.writeFileSync(path.join(out,stage+'.json'),JSON.stringify(results,null,2));}
 console.log(stage+' '+results.length+' route/viewport checks');
})().catch(e=>{console.error(e);process.exitCode=1});

