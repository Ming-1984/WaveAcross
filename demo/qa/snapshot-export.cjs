// Download actual workspace exports in a fresh browser and inspect the MCP card.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

async function download(page,label){
  await page.evaluate(()=>navigate('export'));
  const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:label}).click()]);
  return fs.readFile(await file.path(),'utf8');
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await browser.newPage();
    const url=pathToFileURL(process.env.WAVEACROSS_QA_HTML||path.join(__dirname,'../index.html')).href;
    await page.goto(url+'?workspace=1#map');
    await page.evaluate(()=>navigate('export'));
    await page.getByText('在 Pi Web 中连接快照',{exact:true}).click();
    const config=page.locator('#snapshot-client');
    const python=process.env.WAVEACROSS_MCP_PYTHON||'python';
    const server=path.resolve(__dirname,'../mcp/server.py'),snapshotPath=path.resolve(__dirname,'../mcp/example-studio.json');
    if(!await config.locator('[name=python]').isVisible())await config.getByText('执行环境',{exact:true}).click();
    await config.locator('[name=python]').fill(python);
    await config.locator('[name=server]').fill(server);
    await config.locator('[name=snapshot]').fill(snapshotPath);
    await config.getByRole('button').click();
    const configText=await config.locator('textarea').inputValue();
    assert.deepEqual(JSON.parse(configText),{mcpServers:{waveacross:{command:python,args:[server,snapshotPath]}}});
    if(process.env.WA_QA_PI_CONFIG)await fs.writeFile(process.env.WA_QA_PI_CONFIG,configText);
    await config.locator('[name=snapshot]').fill('relative.json');
    assert.ok(await config.locator('textarea').isHidden());
    await page.evaluate(()=>navigate('map'));
    await page.evaluate(()=>navigate('new-topic'));
    const form=page.locator('#topic-form');
    await form.locator('[name=title]').fill('隔离试点研究');
    await form.locator('[name=task]').fill('由第二位成员复核材料');
    await form.getByRole('button',{name:'建立议题'}).click();
    const snapshot=()=>download(page,'下载 JSON 快照').then(JSON.parse);
    const first=await snapshot(),topic=first.topics[0];
    assert.equal(first.kind,'static_export');assert.ok(Number.isFinite(Date.parse(first.generated_at)));
    assert.ok(first.scope_id);assert.equal(topic.publication_status,'pending');assert.equal(topic.finding,'');
    assert.equal(topic.versions[0].finding,'');
    await page.reload();
    assert.equal((await snapshot()).scope_id,first.scope_id);
    const material=await page.evaluate(key=>{
      const row=newDraft({topic:key,sourceOrg:'lab',kind:'研究记录',body:'隔离观察',locator:'第 1 行',conditions:'试点',relation:'支持'});
      if(!reviewDraft(row,'复核完成的结论','第一次发布'))throw Error('review failed');
      return row.id;
    },topic.id);
    const published=(await snapshot()).topics[0];
    assert.equal(published.publication_status,'published');assert.equal(published.finding,'复核完成的结论');
    await page.evaluate(id=>withdrawMaterial(getMaterial(id)),material);
    const withdrawn=(await snapshot()).topics[0];
    assert.equal(withdrawn.publication_status,'withdrawn');assert.equal(withdrawn.finding,'');
    assert.equal(withdrawn.versions.at(-1).withdrawn,true);
    assert.ok((await download(page,'下载 Markdown')).includes('已撤回'));
    await page.evaluate(()=>{state.org=createLocalOrganization('另一个研究组织');});
    const other=await snapshot();
    assert.notEqual(other.scope_id,first.scope_id);assert.equal(other.scope,'另一个研究组织');assert.equal(other.topics.length,0);
    await page.goto(pathToFileURL(path.join(__dirname,'../mcp/topic-card.html')).href);
    for(const [data,label] of [[topic,'待首次发布'],[published,'v1'],[withdrawn,'已撤回']]){
      await page.evaluate(({data,snapshot})=>showTopic({...data,snapshot}),{data,snapshot:first});
      assert.equal(await page.locator('#rev').innerText(),label);
      assert.equal(await page.locator('#finding').innerText(),data.finding);
      assert.ok((await page.locator('#snapshot-info').innerText()).includes(first.scope));
    }
    console.log('Downloaded JSON and Markdown, stable scope across reload, scoped second organization, pending/published/withdrawn cards passed.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
