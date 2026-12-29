// Verify private search and the registered chat components from the real atlas.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');

async function main() {
  const browser = await chromium.launch(require('./chrome-options.cjs'));
  try {
    for (const [width, height] of [[1224,729], [390,844], [320,568], [844,390]]) {
      const page = await browser.newPage({viewport: {width,height}, locale: 'zh-CN',hasTouch:width<=390});
      const errors = [], external = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route(/^https?:/, route => { external.push(route.request().url()); return route.abort(); });
      const dir = process.env.WA_COMPONENT_SHOTS;
      async function capture(label) {
        if (!dir || ![390,1224].includes(width)) return;
        fs.mkdirSync(dir, {recursive: true});
        await page.screenshot({path: path.join(dir, (width===390?'手机':'桌面')+'-'+label+'.png')});
      }
      const url = pathToFileURL(path.resolve(__dirname, '../../apps/web/index.html')).href;
      await page.goto(url + '#map');
      const toggle=page.locator('#expand-chat'), panel=page.locator('#conversation-panel');
      const answerMethod=panel.getByRole('button',{name:'回答方式'});
      await toggle.click();
      await panel.getByText('本机还没有可查询的会议或研究资料。').waitFor();
      assert.equal(await panel.getByRole('button',{name:/发起|导入/}).count(),0);
      await capture('地图助手空态');
      await panel.getByRole('button',{name:'查看来源'}).click();
      const sources=page.locator('#map-connections');
      await sources.getByRole('heading',{name:'来源与接入'}).waitFor();
      assert.equal(new URL(page.url()).hash,'#map');
      await page.keyboard.press('Escape');
      await sources.waitFor({state:'hidden'});
      if(await panel.isHidden())await toggle.click();
      await answerMethod.click();
      await page.waitForURL(url=>url.hash==='#agents');
      await page.getByRole('heading',{name:'我的 Agent',exact:true}).waitFor();
      await page.goBack();
      async function verifyInput(form, id) {
        const result=await page.locator(form+' vaadin-message-input').evaluate((host,id)=>{
          const slotted=name=>host.shadowRoot.querySelector('slot[name="'+name+'"]').assignedElements()[0];
          return {defined:host instanceof customElements.get('vaadin-message-input'),
            textarea:slotted('textarea')?.id,button:slotted('button')?.type,language:host.i18n.message};
        },id);
        assert.equal(result.defined,true);assert.equal(result.textarea,id);
        assert.equal(result.button,'submit');assert.ok(/[\u3400-\u9fff]/.test(result.language));
      }
      await page.locator('#map-add summary').click();
      await page.locator('[data-add=create]').click();
      const title='海岸传感器 · 两地复测';
      await page.locator('#create-form [name=title]').fill(title);
      const meetingTime=new Date(Date.now()-15*60000).toISOString().replace(/\.\d+Z$/,'Z');
      await page.locator('#create-form [name=invitation]').fill('会议时间：'+meetingTime+'\n地点：深圳、伦敦');
      await page.locator('#create-form button.primary').click();
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
      await page.locator('#panel [data-act=close]').click();
      const previousDay=page.locator('#day-points [data-day]:not([aria-pressed=true])').last();
      await previousDay.click();
      await toggle.click();
      await panel.getByText('按会议标题、议题名称或原文关键词查找。').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('#now').click();
      const privateInput = page.locator('#utterance');
      await verifyInput('#composer','utterance');
      assert.equal(await page.locator('[data-agent-settings]:visible').count(),0);
      const composerRect=await page.locator('#composer').boundingBox();
      await toggle.click();
      await panel.getByText('按会议标题、议题名称或原文关键词查找。').waitFor();
      assert.equal(await panel.getByRole('button',{name:'查看来源'}).count(),0);
      assert.equal(await toggle.getAttribute('aria-expanded'),'true');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'conversation-title','reading history must not summon the keyboard');
      const openedRect=await page.locator('#composer').boundingBox();
      for(const prop of ['x','y','width']) assert.ok(Math.abs(composerRect[prop]-openedRect[prop])<2,'composer anchor drifted: '+prop);
      await page.keyboard.press('Escape');
      assert.equal(await panel.isHidden(),true);
      assert.equal(await toggle.evaluate(el=>el===document.activeElement),true);
      await privateInput.fill('1、观察');
      await privateInput.press('End');
      await privateInput.press('Shift+Enter');
      assert.equal(await privateInput.inputValue(),'1、观察\n2、','Pi should continue a Chinese ordered list on a real line break');
      assert.equal(await page.locator('#messages [data-chat-role=user]').count(),0,'a continued list must stay a draft');
      await privateInput.fill('输入法候选');
      await privateInput.dispatchEvent('compositionstart');await privateInput.dispatchEvent('compositionend');
      await privateInput.press('Enter');
      assert.equal(await page.locator('#messages [data-chat-role=user]').count(),0,'confirming a composition must not send the draft');
      await privateInput.fill('这场两地复测在哪里开？');
      await page.locator('#send-chat').click();
      const answer = page.locator('#messages message-list vaadin-message[data-chat-role=assistant]');
      const meetingLink = answer.locator('[data-go=preview]').filter({hasText:title});
      await meetingLink.waitFor();
      assert.equal(await answer.evaluate(el => el.shadowRoot.querySelector('[part=name]').textContent), '本机检索');
      await answer.getByText(/深圳.*伦敦/).waitFor();
      await capture('地图对话');
      await meetingLink.focus();await page.keyboard.press('Escape');
      assert.ok(await panel.isHidden());
      assert.equal(await page.evaluate(()=>document.activeElement.id),'expand-chat');
      await toggle.click();
      await privateInput.fill('查看会议');
      await page.locator('#send-chat').click();
      const latest=answer.last();
      const lastLink=latest.getByRole('button',{name:title,exact:true});
      await lastLink.waitFor();
      assert.equal(await page.locator('#messages [data-chat-role=user]').count(),2);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const inputSize=await privateInput.evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
      if(width<=390)assert.ok(inputSize>=16,'mobile text input must remain readable at native zoom');
      await lastLink.click();
      await page.getByRole('heading',{name:title,exact:true}).waitFor();
      await page.locator('#panel [data-act=close]').click();
      await page.locator('#messages').evaluate(el=>{el.style.maxHeight='72px';});
      await privateInput.fill(title);
      await page.locator('#send-chat').click();
      // A constrained transcript models the remaining space above a soft keyboard.
      await page.waitForFunction(()=>{
        const log=document.getElementById('messages');
        const last=log.querySelector('vaadin-message[data-chat-role="assistant"]:last-child');
        return log.querySelectorAll('[data-chat-role=user]').length===3 && last &&
          last.offsetHeight>log.clientHeight && Math.abs(last.getBoundingClientRect().top-log.getBoundingClientRect().top-12)<2;
      },null,{timeout:3500});
      const result = await page.evaluate(async () => {
        const container = document.createElement('div');
        document.body.append(container);
        const first = {
          role:'waveacross-turn',kind:'assistant',label:'资料助手',time:'12:30',
          body:WaveChat.markdownText('**会议**\n\n- 一条证据\n\n<aside>原文</aside>\n\n![附件](https://example.org/photo)'),
          actions:'<button>核对</button>'
        };
        await WaveChat.render(container, [first]);
        const message = container.querySelector('vaadin-message');
        await message.updateComplete;
        const control = message.querySelector('button');
        control.focus();
        const list = container.querySelector('message-list');
        const same = WaveChat.render(container, [{...first}]) === undefined;
        const range = new Range();
        range.selectNodeContents(message.querySelector('strong'));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        await WaveChat.render(container, [{...first}, {role:'waveacross-status',text:'等待下一条记录'}]);
        const checked = {
          components: ['message-list','vaadin-message'].every(tag => !!customElements.get(tag)),
          body: [message.querySelector('strong').textContent, message.querySelector('li').textContent],
          time: message.time, rawText: message.textContent.includes('<aside>原文</aside>'),
          embeds: message.querySelectorAll('img,aside').length,
          stable: same && list.messages[0].body === first.body && getSelection().toString() === "会议" && document.activeElement === control && container.querySelector('button') === control
        };
        const pending = WaveChat.render(container, [{...first,body:'已更新',actions:''}]);
        const cleared = WaveChat.render(container, []);
        checked.cleared = !(await pending) && await cleared && !list.messages.length && !container.textContent.trim();
        container.remove();
        return checked;
      });
      assert.deepEqual(result, {components: true, body: ['会议','一条证据'], time: '12:30', rawText: true, embeds: 0, stable: true, cleared: true});
      assert.deepEqual(external, []); assert.deepEqual(errors, []);
      console.log(width + ' × ' + height + ' actual Pi/Vaadin turns, list continuation, IME, disclosure, anchored composer, two-turn query, citation, Markdown and offline isolation passed');
      await page.close();
    }
    const unavailable=await browser.newPage({viewport:{width:390,height:844}});
    await unavailable.addInitScript(()=>{
      IDBFactory.prototype.open=()=>{throw new DOMException('Isolated storage failure','InvalidStateError');};
    });
    await unavailable.goto(pathToFileURL(path.resolve(__dirname,'../../apps/web/index.html')).href+'#map');
    await unavailable.locator('#expand-chat').click();
    await unavailable.getByText('本机资料暂时无法读取。',{exact:true}).waitFor();
    assert.equal(await unavailable.getByText('本机还没有可查询的会议或研究资料。',{exact:true}).count(),0);
    await unavailable.close();
    console.log('An unreadable local archive is distinct from an empty workspace.');
  } finally { await browser.close(); }
}
main().catch(error => {console.error(error);process.exitCode=1;});
