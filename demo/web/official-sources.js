// The member portal and the local owner's map share this dialog. The host supplies a scoped request.
window.WaveOfficial=(()=>{
  const dialog=document.createElement('dialog');dialog.className='wa-official';
  dialog.setAttribute('aria-labelledby','official-title');
  const heading=document.createElement('h2');heading.id='official-title';
  const head=document.createElement('header'),close=document.createElement('button');
  close.type='button';close.textContent='关闭';close.onclick=()=>dialog.close();head.append(heading,close);
  const content=document.createElement('section'),note=document.createElement('p');note.setAttribute('role','status');
  dialog.append(head,content,note);document.body.append(dialog);
  let generation=0,timer,context,origin;
  const labels={tencent:'腾讯会议',feishu:'飞书研究群'};
  function button(label,fn,host=content){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;host.append(b);return b;
  }
  function text(value){const p=document.createElement('p');p.textContent=value;content.append(p);}
  function clear(title){clearTimeout(timer);generation++;heading.textContent=title;content.replaceChildren();note.textContent='';}
  function valid(seq){return dialog.open&&seq===generation&&context.valid();}
  async function call(data,fn,trigger,retry){
    const seq=generation,ctx=context;
    if(!valid(seq))return;
    if(trigger)trigger.disabled=true;
    note.textContent='正在读取…';
    try{
      const r=await ctx.request(data);
      if(!valid(seq))return;
      const value=await r.json().catch(()=>({}));
      if(!valid(seq))return;
      if(!r.ok)throw Error(value.error||'当前组织或账号无法使用此操作。');
      note.textContent='';fn(value);
    }catch(e){
      if(valid(seq)){
        note.textContent=e.message||'连接中断，请重试。';
        if(retry)button('重试',retry);
      }
    }
    finally{if(trigger)trigger.disabled=false;}
  }
  function home(){
    clear('我的会议与群聊');
    for(const [p,name] of Object.entries(labels))button(name,e=>call({provider:p,action:'status'},d=>state(p,d),e.currentTarget));
  }
  function state(p,d){
    clear(labels[p]);button('返回来源',home);
    if(!d.installed){text('本机尚未安装官方工具。请管理员运行「安装官方连接工具.cmd」。');return;}
    if(d.busy){
      text(d.phase||'等待原厂确认');
      if(d.url){const a=document.createElement('a');a.href=d.url;a.rel='noopener noreferrer';a.target='_blank';a.textContent='打开原厂授权';content.append(a);}
      const anchor=content.querySelector('a'),seq=generation;
      const poll=()=>{if(valid(seq))call({provider:p,action:'status'},v=>{
        if(v.busy&&v.url===d.url&&v.phase===d.phase){timer=setTimeout(poll,1500);return;}state(p,v);
      });};timer=setTimeout(poll,1500);
      button('刷新授权状态',()=>call({provider:p,action:'status'},v=>state(p,v)));anchor?.focus();
      return;
    }
    if(d.error)text(d.error);
    if(!d.linked){
      text(p==='tencent'?'授权后可选择自己有权读取的云录制。':'首次连接按飞书提示设置应用，再授权读取群聊。');
      button('连接我的'+(p==='tencent'?'腾讯会议':'飞书'),e=>call({provider:p,action:'connect'},v=>state(p,v),e.currentTarget));return;
    }
    button(p==='tencent'?'选择最近的录制':'选择研究群',()=>list(p,'','','',()=>state(p,d)));
    for(const w of d.watches||[]){
      text(w.label+' · '+(w.error||'自动收取中')+' · 进度 '+new Date(w.since*1000).toLocaleString());
      button('停止收取「'+w.label+'」',e=>call({provider:p,action:'unwatch',parent:w.chat},v=>state(p,v),e.currentTarget));
    }
    const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='管理连接';
    details.append(summary);content.append(details);
    button('断开此账号',e=>call({provider:p,action:'disconnect'},v=>state(p,v),e.currentTarget),details);
  }
  function list(p,parent,group,cursor,back){
    const reopen=()=>list(p,parent,group,cursor,back);
    clear(parent?group:p==='tencent'?'最近 30 天的录制':'选择研究群');button('返回',back);
    call({provider:p,action:'list',parent,cursor},d=>{
      if(p==='feishu'&&parent)button('自动收取这个群的新消息…',()=>{
        clear('自动收取「'+group+'」');
        text('今后新增的群文字将保存到「'+context.group+'」供管理员查阅。组织开启 Pi 整理后，新收件也会发送给组织选定的模型。');
        button('开启自动收取',e=>call({provider:p,action:'watch',parent},v=>state(p,v),e.currentTarget));
        button('返回',reopen);
      });
      if(!d.items.length)text(parent?'本页没有可读的文字消息。':'本页没有可选资料。');
      for(const row of d.items){
        const stamp=row.at?new Date(row.at).toLocaleString():'';
        button(row.title+(stamp?' · '+stamp:'')+(row.pending?' · 暂无纪要':''),()=>p==='feishu'&&!parent?list(p,row.id,row.title,'',reopen):
          preview(p,parent,group,row,reopen)).disabled=!!row.pending;
      }
      if(d.next)button('下一页',()=>list(p,parent,group,d.next,reopen));
    },null,reopen);
  }
  function preview(p,parent,group,row,back){
    clear('原文预览');button('返回列表',back);
    call({provider:p,action:'preview',id:row.id,parent},d=>{
      text(d.title);const body=document.createElement('blockquote');body.textContent=d.body;content.append(body);
      text('来源：'+labels[p]+(group?' · '+group:'')+' · '+row.id);
      text('组织管理员可以查阅这份副本。若组织已开启 Pi 整理，原文也会发送给选定的模型。');
      button('提交到「'+context.group+'」待审核',e=>call({provider:p,action:'share',ticket:d.ticket},()=>{
        clear('已送达组织资料箱');text('管理员可将这份材料归入议题。');button('完成',()=>dialog.close());
      },e.currentTarget));
    },null,()=>preview(p,parent,group,row,back));
  }
  const states={queued:'待整理',running:'整理中',failed:'整理失败',ready:'草稿待核'};
  function reviewSettings(){
    clear('新收件的 Pi 整理');button('返回资料箱',()=>inbox());
    for(const [provider,name] of Object.entries(labels))button(name,e=>call({action:'review-state',provider},d=>reviewSource(provider,d),e.currentTarget));
    button('模型连接',()=>{
      clear('整理模型');button('返回整理设置',reviewSettings);
      const host=document.createElement('div');content.append(host);context.settings(host);
    });
  }
  function modelLabel(model){return model.startsWith('byok:')?model.split(':').at(-1):model;}
  function reviewSource(provider,data){
    clear(labels[provider]+' · 新收件整理');button('返回整理设置',reviewSettings);
    if(data.model){
      text('已授权模型：'+modelLabel(data.model));
      if(data.paused)text('此临时模型已断开。请关闭原授权，连接模型后重新开启。');
      button('关闭整理…',()=>{
        clear('关闭此来源的整理');text('将清除此来源的后台草稿和排队任务，已转入审核的材料由议题管理。');
        button('确认关闭',e=>call({provider,action:'review-disable'},v=>reviewSource(provider,v),e.currentTarget));
        button('返回',()=>reviewSource(provider,data));
      });
    }else{
      button('选择已连接的模型',e=>call({action:'review-model'},v=>{
        clear('授权整理新收件');text('「'+context.group+'」从现在起收到的'+labels[provider]+'副本，其原文、标题和出处将发送给 '+modelLabel(v.model)+'。管理员审核后可以带入议题。');
        button('确认开启',e=>call({provider,action:'review-enable',model:v.model},r=>reviewSource(provider,r),e.currentTarget));
        button('返回',reviewSettings);
      },e.currentTarget));
    }
  }
  function showReceipt(full){
    const openReview=()=>{dialog.close();context.review(full);};
    if(!full.reviewState){openReview();return;}
    clear(full.title);text(states[full.reviewState]);
    if(full.draft){
      text(full.draft.summary);
      const quote=document.createElement('blockquote');quote.textContent=full.draft.quote;content.append(quote);
      if(full.draft.next)text('待验证：'+full.draft.next);
    }else if(full.reviewError){
      text(full.reviewError);
      button('重试整理',e=>call({action:'review-retry',provider:full.provider,seq:full.seq},()=>inbox(),e.currentTarget));
    }
    button(full.draft?'带入议题审核':'打开原文审核',openReview);
    button('返回资料箱',()=>inbox());
  }
  function inbox(before){
    clear('成员提交的资料');
    call({action:'inbox',...(before?{before}:{})},d=>{
      button('新收件的 Pi 整理',reviewSettings);
      if(!d.items.length)text('还没有成员提交的资料。');
      for(const r of d.items)button(labels[r.provider]+' · '+r.title+(r.reviewState?' · '+states[r.reviewState]:''),e=>call({action:'inbox',seq:r.seq},showReceipt,e.currentTarget));
      if(d.items.some(r=>['queued','running'].includes(r.reviewState)))button('刷新整理状态',()=>inbox(before));
      if(d.next)button('下一页',()=>inbox(d.next));
    });
  }
  dialog.addEventListener('cancel',e=>e.stopPropagation());
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  dialog.addEventListener('close',()=>{clearTimeout(timer);generation++;content.replaceChildren();note.textContent='';if(origin?.isConnected)origin.focus();});
  function reset(){if(dialog.open)dialog.close();}
  window.addEventListener('hashchange',reset);
  return {reset,open(ctx,trigger,review=false){
    if(!ctx.valid())return;
    context=ctx;origin=trigger;if(!dialog.open)dialog.showModal();
    if(review)inbox();else home();close.focus();
  }};
})();
