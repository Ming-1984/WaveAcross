// Exercise the same source page and poll path as the live workspace, with isolated provider states.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');

async function run(){
  const html=fs.readFileSync(process.env.WAVEACROSS_QA_HTML||path.join(__dirname,'../../apps/web/index.html'),'utf8');
  const browser=await chromium.launch(require('./chrome-options.cjs'));
  try{
    for(const width of [1440,390]){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},locale:'zh-CN'});
      const faults=[];page.on('pageerror',e=>faults.push(e.message));
      let denied=false,deployment=false;
      await page.addInitScript(()=>{window.OPENMINUTES_INSTANCE={scope:'private-connector-qa',topic:'来源复核',keywords:[]};});
      await page.route('http://127.0.0.1:49911/**',async route=>{
        const uri=new URL(route.request().url());
        if(uri.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
        if(uri.pathname==='/api/feed')return route.fulfill({json:{
          events:[],status:{tencent:'原厂读取成功 · 1 份文件待生成',feishu:denied?'原厂读取成功':'已完成同步'},
          coverage:{tencent:{state:'ready',unavailable:{file:'pending'}},feishu:{state:denied?'denied':'ready'}},
          journal:{feishu:{since:1700000000,through:1700000200,versions:3,gaps:1}},
          sourceConnections:deployment?{feishu:{enabled:false,missing:['飞书应用 Secret（OM_FEISHU_APP_SECRET）']}}:{},
          wecomArchive:deployment?{state:'unconfigured',setup:'missing-ledger'}:{state:'stale',active:false,lastSyncAt:1700000200}
        }});
        return route.fulfill({json:{items:[]}});
      });
      await page.goto('http://127.0.0.1:49911/#connectors');
      const service=key=>page.locator('[data-source-service="'+key+'"]');
      await service('feishu').getByRole('status').filter({hasText:'已连接'}).waitFor();
      await service('tencent').getByRole('status').filter({hasText:'部分材料待核'}).waitFor();
      await service('wecom').getByRole('status').filter({hasText:'同步延迟'}).waitFor();
      // A translated label or stale success text must never override the provider state.
      assert.equal(await page.evaluate(()=>providerReady('feishu')),true);
      const disclosure=service('feishu').locator(':scope > details > summary');
      await disclosure.focus();await disclosure.press('Enter');
      await service('feishu').getByText(/仅读取所选群/).waitFor();
      denied=true;
      const sameRead=await page.evaluate(async()=>{
        const first=pollLive(),second=pollLive();
        await first;
        return first===second;
      });
      assert.equal(sameRead,true);
      assert.equal(await page.evaluate(()=>providerReady('feishu')),false);
      assert.match(await service('feishu').getByRole('status').innerText(),/授权受限/);
      assert.equal(await service('feishu').locator(':scope > details').evaluate(node=>node.open),true);
      assert.equal(await disclosure.evaluate(node=>node===document.activeElement),true);
      await disclosure.press('Space');
      assert.equal(await service('feishu').locator(':scope > details').evaluate(node=>node.open),false);
      await disclosure.press('Enter');
      await page.getByRole('link',{name:'查看 1 段缺口'}).click();
      await page.getByRole('heading',{name:'飞书研究群 · 收件缺口'}).waitFor();
      await page.getByRole('link',{name:'返回来源连接'}).click();
      await page.getByRole('heading',{name:'手动导入'}).waitFor();
      deployment=true;await page.evaluate(()=>pollLive());
      if(!await service('feishu').locator('details').first().evaluate(el=>el.open))await service('feishu').locator('summary').first().click();
      await service('feishu').getByText('管理员配置状态',{exact:true}).click();
      await service('feishu').getByText('飞书应用 Secret（OM_FEISHU_APP_SECRET）',{exact:true}).waitFor();
      assert.equal(await service('feishu').locator('a[target="_blank"]').count(),0);
      await service('wecom').locator('summary').first().click();
      await service('wecom').getByText('管理员配置状态',{exact:true}).click();
      await service('wecom').getByText(/当前台账文件不存在/).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#panel').scrollWidth<=document.querySelector('#panel').clientWidth));
      await page.getByRole('link',{name:'待审核材料'}).click();await page.waitForURL('**/#inbox/review');
      assert.deepEqual(faults,[]);
      await page.close();
      console.log(width+'px: live status, Pico disclosure/keyboard focus across polling, history, intake and page width passed.');
    }
  }finally{await browser.close();}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
