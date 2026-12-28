// Inspect the product entry, workbench and settings in fresh Chrome profiles.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

function luminance(color){
  const rgb=color.match(/[\d.]+/g).slice(0,3).map(s=>Number(s)/255)
    .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function contrast(a,b){
  const v=[luminance(a),luminance(b)].sort((x,y)=>x-y);
  return (v[1]+.05)/(v[0]+.05);
}
async function main(){
  const root=path.resolve(__dirname,'../..');
  const output=process.env.WA_DESIGN_PROOF;
  if(output)fs.mkdirSync(output,{recursive:true});
  const url=name=>pathToFileURL(path.join(root,'demo',name)).href;
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const errors=[];
  try{
    for(const width of [1440,390,320]){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},locale:'zh-CN',reducedMotion:'reduce'});
      page.on('pageerror',e=>errors.push(e.message));
      for(const [file,route,ready] of [
        ['index.html','地图','#map-empty-guide'],
        ['index.html#menu','工作台','#work-navigation'],
        ['index.html#agents','个人Agent','#panel-title']
      ]){
        const name=file.split(/[?#]/,1)[0];
        await page.goto(url(name)+file.slice(name.length));
        await page.locator(ready).first().waitFor({state:route==='地图'?'visible':'attached'});
        await page.evaluate(()=>document.fonts.ready);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' overflow');
        if(route==='工作台'){
          const colors=await page.evaluate(()=>{
            const heading=getComputedStyle(document.querySelector('.work-heading h1'));
            const paper=getComputedStyle(document.querySelector('.work-shell'));
            const button=getComputedStyle(document.querySelector('.work-heading .primary'));
            const sub=getComputedStyle(document.querySelector('.work-subtitle'));
            return {title:heading.color,bg:paper.backgroundColor,sub:sub.color,button:button.color,primary:button.backgroundColor};
          });
          assert.ok(contrast(colors.title,colors.bg)>=4.5);assert.ok(contrast(colors.sub,colors.bg)>=4.5);
          assert.ok(contrast(colors.button,colors.primary)>=4.5);
          assert.equal(await page.locator('.focus-card').count(),0);
        }
        if(route==='地图'){
          assert.equal(await page.locator('#map-org').isVisible(),false);
          const greens=await page.evaluate(()=>[1,2,3,4].map(level=>{
            const dot=document.createElement('i');dot.className='level-'+level;
            document.body.append(dot);const value=getComputedStyle(dot).backgroundColor;dot.remove();return value;
          }));
          const ramp=greens.map(luminance);assert.ok(ramp.slice(1).every((v,i)=>v<ramp[i]));
        }
        if(output&&width!==320&&['地图','工作台'].includes(route))await page.screenshot({path:path.join(output,width+'-'+route+'.png')});
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
    console.log('1440/390/320 atlas, workbench, Agent settings, actual text/button contrast and four-step activity ramp passed.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
