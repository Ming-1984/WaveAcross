/* The organization member page and the reviewer workspace share this reader. */
function sourceStatusLabel(status){
  return ({observed:'原文已收录',superseded:'原文已更新，此摘录来自旧版',withdrawn:'原文已撤回，此处为已共享摘录',
    denied:'最近读取未获授权',expired:'已超过原文读取窗口',unknown:'原文状态待核对'})[status]||'';
}
function findingDetails(topic, request, reviewer=false){
  const box=document.createElement('details');
  box.className='ledger finding-detail';
  const node=(tag,value)=>{
    const el=document.createElement(tag);
    if(value!==undefined)el.textContent=value;
    return el;
  };
  const summary=node('summary','证据、版本与验证'),body=node('div');
  box.append(summary,body);
  const action=(label,run)=>{
    const button=node('button',label);
    button.className='secondary';button.type='button';button.onclick=run;
    return button;
  };
  const stageLabels={open:'待认领',claimed:'已认领',submitted:'待复核',returned:'待补充',approved:'已复核'};
  let sequence=0,selected=null;
  box.showVersion=(number=null)=>{
    selected=number==null?null:Number(number);
    if(!box.open){box.open=true;return;}
    body.textContent='读取中…';load();
  };
  function history(v){
    const list=node('details'),events=v.history||[];
    list.className='followup-history';
    list.append(node('summary','v'+v.version+' 验证记录 · '+events.filter(e=>e.action!=='legacy').length+' 次操作'));
    if(!events.length){list.append(node('p','还没有验证操作。'));return list;}
    const timeline=node('ol');
    const labels={claim:'认领验证',release:'交回任务',submit:'提交报告',return:'退回补充',approve:'确认结果'};
    for(const event of events){
      const item=node('li');
      if(event.action==='legacy'){
        item.append(node('strong','升级时的任务状态'),node('p','早期操作过程未记录。'));
        if(event.stage)item.append(node('p',[stageLabels[event.stage],event.owner,event.reviewer].filter(Boolean).join(' · ')));
      }else item.append(node('strong',labels[event.action]+' · '+event.by));
      if(event.at){
        const date=new Date(event.at),time=node('time',Number.isNaN(+date)?event.at:date.toLocaleString('zh-CN'));
        time.dateTime=event.at;item.append(node('br'),time);
      }
      if(event.report)item.append(node('p',event.report));
      if(event.locator)item.append(node('small','报告出处 · '+event.locator));
      if(event.note)item.append(node('p',event.note));
      if(event.decision)item.append(node('small',event.decision==='revise'?'决定 · 根据报告起草新版':'决定 · 沿用本版判断'));
      timeline.append(item);
    }
    list.append(timeline);return list;
  }
  function verification(parent,v,current){
    const t=v.task;
    parent.append(node('h4','验证 · '+stageLabels[t.stage]+(t.owner?' · '+t.owner:'')),node('p',v.next));
    if(t.report)parent.append(node('blockquote',t.report),node('small','报告出处 · '+t.locator));
    if(t.note)parent.append(node('p','复核 · '+t.reviewer+' · '+t.note));
    parent.append(history(v));
    const controls=node('div'),status=node('p');
    status.setAttribute('role','status');parent.append(controls,status);
    async function send(op,fields={}){
      for(const b of controls.querySelectorAll('button'))b.disabled=true;
      try{
        const res=await request('/api/followup',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({topic,version:v.version,action:op,...('expected_revision' in fields?{}:{expected_at:t.at||''}),...fields})});
        if(!res.ok)throw Error();
        if(op==='publish_revision'){
          selected=v.version+1;
          if(!box.dispatchEvent(new CustomEvent('verification-published',{cancelable:true,detail:selected})))return;
        }
        await load();
      }catch{
        status.textContent='未确认写入，请检查授权或刷新任务后再试。';
        for(const b of controls.querySelectorAll('button'))b.disabled=false;
      }
    }
    function field(label,limit,multi=false){
      const wrapper=node('label',label),input=node(multi?'textarea':'input');
      wrapper.className='field';input.maxLength=limit;wrapper.append(input);controls.append(wrapper);
      return input;
    }
    if(t.stage==='open'&&current)controls.append(action('认领验证',()=>send('claim')));
    if(t.mine&&['claimed','returned'].includes(t.stage)){
      const report=field('验证结果',1500,true),locator=field('报告出处或定位',260);
      report.value=t.report||'';locator.value=t.locator||'';
      controls.append(action('提交给组织复核',()=>{
        if(!report.value.trim()||!locator.value.trim()){status.textContent='请填写结果和出处。';return;}
        send('submit',{report:report.value.trim(),locator:locator.value.trim()});
      }),action('放弃认领',()=>send('release')));
    }
    if(reviewer&&t.stage==='submitted'){
      const note=field('复核意见',260);
      const wrapper=node('label','确认后如何处理本版判断'),choice=node('select');
      wrapper.className='field';
      for(const [value,label] of [['retain','沿用本版判断'],['revise','根据报告起草新版']]){
        if(value==='revise'&&!current)continue;
        const option=node('option',label);option.value=value;choice.append(option);
      }
      wrapper.append(choice);controls.append(wrapper);
      for(const [op,label] of [['approve','确认验证结果'],['return','请成员补充']]){
        controls.append(action(label,()=>{
          if(!note.value.trim()){note.focus();status.textContent='请留下复核意见。';return;}
          send(op,{note:note.value.trim(),...(op==='approve'?{decision:choice.value}:{})});
        }));
      }
    }
    if(t.published_version){
      controls.append(action('查看验证后的 v'+t.published_version,()=>box.showVersion(t.published_version)));
    }else if(reviewer&&current&&t.stage==='approved'&&t.decision==='revise'){
      controls.append(node('h4','起草 v'+(v.version+1)),node('p','依据 v'+v.version+' 的验证报告 · '+t.locator));
      const draft=t.draft||{finding:'',conditions:v.conditions,next:v.next,change:t.note};
      const inputs={};
      for(const [key,label,limit] of [['finding','新版判断',1500],['conditions','适用条件',300],['next','下一次验证',300],['change','变化原因',500]]){
        inputs[key]=field(label,limit,key==='finding');inputs[key].value=draft[key];
      }
      for(const [op,label] of [['save_revision','保存审核草稿'],['publish_revision','确认共享新版本']]){
        controls.append(action(label,()=>{
          const values={};
          for(const [key,input] of Object.entries(inputs)){
            values[key]=input.value.trim();
            if(!values[key]){status.textContent='请补齐新版判断、条件、下一次验证和变化原因。';input.focus();return;}
          }
          send(op,{...values,expected_revision:t.draft_revision||0});
        }));
      }
    }
  }
  function version(v,prior,current,pinned=false){
    const expanded=current||pinned,el=node(expanded?'section':'details');
    el.append(node(expanded?'h3':'summary','v'+v.version+(current?' · 当前版本':pinned?' · 引用版本':'')+(v.reviewer?' · '+v.reviewer:'')));
    if(pinned)el.append(node('strong',v.title));
    el.append(node('p',v.finding),node('small','适用条件 · '+v.conditions));
    if(v.change)el.append(node('p','变更说明 · '+v.change));
    if(v.verification_from)el.append(action('查看 v'+v.verification_from+' 的验证报告',()=>box.showVersion(v.verification_from)));
    if(prior){
      const diff=node('details');diff.append(node('summary','和 v'+prior.version+' 对照'));
      let edits=0;
      for(const [key,label] of [['title','标题'],['finding','判断'],['conditions','条件'],['next','下一次验证']]){
        if(prior[key]!==v[key]){
          edits++;diff.append(node('p',label+'（前版） · '+prior[key]),node('p',label+'（本版） · '+v[key]));
        }
      }
      if(!edits)diff.append(node('p','判断、条件、标题和下一步一致。'));
      el.append(diff);
    }
    if(v.evidence?.length){
      el.append(node('h4','已共享的证据'));
      for(const [index,item] of v.evidence.entries()){
        if(item.share_status==='withheld'){
          el.append(node('small',item.name));continue;
        }
        const origin=node('small',item.name+' · ');
        let url;
        try{url=new URL(item.locator);}catch{}
        if(url?.protocol==='https:'&&!url.username&&!url.password){
          const link=node('a',item.locator);link.href=url.href;link.rel='noopener noreferrer';link.target='_blank';origin.append(link);
        }else origin.append(document.createTextNode(item.locator));
        if(item.source_status)origin.append(document.createTextNode(' · '+sourceStatusLabel(item.source_status)));
        el.append(origin,node('blockquote',item.excerpt));
        if(reviewer){
          const manage=node('details'),status=node('span');
          manage.append(node('summary','管理这段摘录'),node('p','撤下后，成员和在线 Agent 将无法再读取 v'+v.version+' 的这段共享摘录。'));
          const remove=action('确认撤下这段摘录',async()=>{
            remove.disabled=true;
            try{
              const res=await request('/api/findings',{method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({topic,version:v.version,withhold_excerpt:index})});
              if(!res.ok)throw Error();
              await load();
            }catch{status.textContent='未确认撤下，请刷新核对或重试。';remove.disabled=false;}
          });
          status.setAttribute('role','status');manage.append(remove,status);el.append(manage);
        }
      }
    }else el.append(node('p','此版仅共享摘要。'));
    verification(el,v,current);
    return el;
  }
  async function load(){
    const stamp=++sequence;
    try{
      const res=await request('/api/finding?topic='+encodeURIComponent(topic));
      if(!res.ok)throw Error();
      const {versions}=await res.json();
      if(stamp!==sequence||!box.open||!box.isConnected)return;
      if(selected!==null){
        const i=versions.findIndex(v=>v.version===selected);
        if(i===-1){
          body.replaceChildren(node('p','引用的版本已撤下或不可读。'));return;
        }
        body.replaceChildren(version(versions[i],versions[i+1],i===0,true));
        if(i>0)body.append(action('查看当前 v'+versions[0].version,()=>box.showVersion(versions[0].version)));
      }else body.replaceChildren(...versions.map((v,i)=>version(v,versions[i+1],i===0)));
      body.append(action('刷新验证状态',load));
    }catch{
      if(stamp===sequence)body.replaceChildren(node('p','共享版本当前不可读取。'),action('重试',load));
    }
  }
  box.addEventListener('toggle',()=>{
    sequence++;body.replaceChildren();
    if(box.open){body.textContent='读取中…';load();}
  });
  return box;
}
