'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

async function visit(page, tool) {
  await page.locator('#org-tools summary').click();
  await page.locator('[data-org-tool="'+tool+'"]').click();
}

async function verifyMaterialScope(page,url){
  await page.goto(url+'#new-org');
  const create=page.locator('#new-org-form');await create.locator('[name=name]').fill('独立复核组');
  await create.getByRole('button').click();
  await page.locator('#org-tools summary').click();await page.locator('#map-org').selectOption('all');
  await page.goto(url+'#import');
  const form=page.locator('#import-form'),scope=form.locator('[name=sourceOrg]');
  assert.equal(await scope.inputValue(),'');
  const second=await scope.locator('option',{hasText:'独立复核组'}).getAttribute('value');
  const content='WEBVTT\n\n00:00:03.000 --> 00:00:07.000\n只有新组可以看到的摘录';
  await form.locator('#source-file').setInputFiles({name:'复测.vtt',mimeType:'text/vtt',buffer:Buffer.from(content)});
  await form.getByRole('button',{name:'保存材料草稿'}).click();
  assert.ok(await form.isVisible());
  await scope.selectOption(second);
  assert.equal(await form.locator('[name=topic] option[value]:not([value=""]):enabled').count(),0);
  await form.getByRole('button',{name:'保存材料草稿'}).click();
  await page.getByRole('heading',{name:'复测.vtt',exact:true}).waitFor();
  await page.getByText(/00:00:03.000–00:00:07.000/).waitFor();
  await page.getByRole('button',{name:'新建议题并归入'}).click();
  assert.deepEqual(await page.locator('#topic-form [name=org] option').allTextContents(),['独立复核组']);
  await page.goto(url+'#map');await page.locator('#org-tools summary').click();await page.locator('#map-org').selectOption('lab');
  await page.goto(url+'#inbox');
  assert.equal(await page.getByText('复测.vtt',{exact:true}).count(),0);
}

async function main() {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const url = pathToFileURL(process.env.WAVEACROSS_QA_HTML || path.resolve(__dirname,'../index.html')).href;
  const output = process.env.WA_CONNECTION_SHOTS;
  if (output) fs.mkdirSync(output,{recursive:true});
  try {
    for (const width of [1280,390,320]) {
      const page = await browser.newPage({viewport:{width,height:width>500?800:780}});
      const faults=[];
      page.on('pageerror',error=>faults.push(error.message));
      await page.goto(url+'#map');
      const menu = page.locator('#org-tools');
      await menu.locator('summary').click();
      const box = await menu.locator('.org-options').boundingBox();
      assert.ok(box.x>=0 && box.x+box.width<=width);
      if (output && width===390) await page.screenshot({path:path.join(output,'手机-地图组织菜单.png')});
      await menu.getByRole('button',{name:'资料来源'}).press('Escape');
      assert.equal(await menu.evaluate(node=>node.open),false);
      await visit(page,'sources');
      await page.getByRole('heading',{name:'来源与接入'}).waitFor();
      await page.getByText('腾讯会议',{exact:true}).first().waitFor();
      if(output && width===1280) await page.screenshot({path:path.join(output,'桌面-资料来源入口.png')});
      assert.equal(new URL(page.url()).hash,'#map');
      assert.equal(await page.locator('#map-connections').getByText(/下载.*说明/).count(),0);
      await page.getByText('一次性导入',{exact:true}).click();
      await page.getByRole('link',{name:'普通微信群',exact:true}).click();
      const material=page.locator('#import-form');
      await material.waitFor();
      assert.equal(await material.locator('[name=kind]').inputValue(),'微信群选摘');
      assert.equal(await material.locator('[name=topic]').inputValue(),'');
      await material.getByLabel('获准分享的原文').fill('两次复测通过。下周补充低温记录。');
      if(output) await page.screenshot({path:path.join(output,width+'-手工导入.png')});
      await material.getByRole('button',{name:'保存材料草稿'}).click();
      await page.getByRole('heading',{name:'两次复测通过',exact:true}).waitFor();
      await page.getByText('待归题',{exact:true}).waitFor();
      await page.getByText(/手动摘录 · 未提供上游定位/).first().waitFor();
      assert.equal(await page.locator('#publish-form').count(),0);
      assert.deepEqual(await page.evaluate(()=>[Object.keys(local.topics).length,local.materials[0].published,visibleSnapshot().topics.length]),[0,false,0]);
      await page.reload();await page.getByText('待归题',{exact:true}).waitFor();
      await page.getByRole('button',{name:'新建议题并归入'}).click();
      const topicForm=page.locator('#topic-form');
      await topicForm.locator('[name=title]').fill('试点研究');
      await topicForm.locator('[name=task]').fill('核对群里提出的问题');
      await topicForm.getByRole('button').click();
      await page.locator('#publish-form').waitFor();
      assert.equal(await page.locator('#publish-form [name=conditions]').inputValue(),'');
      assert.ok(await page.evaluate(()=>!local.materials[0].published&&datasets[local.materials[0].topic].title==='试点研究'));
      await page.goto(url+'#map');
      await visit(page,'agents');
      for(const title of ['个人回答方式','自动整理新资料','外部 Agent 读取资料'])
        await page.getByRole('heading',{name:title,exact:true}).waitFor();
      assert.equal(await page.locator('.document input[type=password]').count(),0);
      if(output && width===1280) await page.screenshot({path:path.join(output,'桌面-我的Agent入口.png')});
      await page.getByRole('link',{name:/导出可见资料/}).click();
      await page.getByText('在 Pi Web 中连接快照',{exact:true}).click();
      await page.locator('#snapshot-client input').first().waitFor();
      if(width===390)await verifyMaterialScope(page,url);
      assert.deepEqual(faults,[]);
      await page.close();
      console.log(width+'px: organization menu, source directory, three Agent choices and snapshot setup passed');
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
