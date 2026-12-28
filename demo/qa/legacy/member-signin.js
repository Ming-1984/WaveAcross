/* Local members use their own account. An invitation grants access to one organization. */
async function authPost(action,data,authorization){
  const res=await fetch('/auth/'+action,{method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json',...(authorization?{Authorization:authorization}:{})},body:JSON.stringify(data)});
  if(!res.ok){const error=await res.json().catch(()=>({}));throw Error(error.error||'暂时无法连接，请重试。');}
  return res.status===204?null:res.json();
}
(()=>{
  const form=el('personal-login'),switcher=el('switch-login'),note=el('signin-note'),submit=form.querySelector('button');
  const invite=new URLSearchParams(location.hash.slice(1)).get('invite');
  window.addEventListener('hashchange',()=>{
    if(new URLSearchParams(location.hash.slice(1)).get('invite')!==invite)location.reload();
  });
  let separateJoin=false,destination=null,register=false,who=null,busy=false,legacy='';
  const credentialEntry=new URLSearchParams(location.search).get('access')==='credential'&&!invite;
  function render(){
    const joining=Boolean(who&&destination);
    el('title').textContent=legacy?'设置个人登录':joining?'加入「'+destination.name+'」':register?'创建本机账号':'登录 WaveAcross';
    form.hidden=false;
    for(const input of form.querySelectorAll('input')){
      input.disabled=joining;
      input.closest('label').hidden=joining;
    }
    form.elements.password.autocomplete=register?'new-password':'current-password';
    form.elements.password.minLength=register?12:1;
    submit.textContent=legacy?'保存并进入':joining?'以 '+who+' 加入':register?'创建账号':'登录';
    switcher.hidden=!legacy&&(!invite||(!who&&!separateJoin));
    switcher.textContent=who?'切换账号':legacy?'取消':register?'已有账号？登录':'首次使用？创建账号';
    el('old-login').hidden=!credentialEntry||Boolean(legacy);
    if(!note.textContent&&register)note.textContent='密码至少 12 个字符。';
  }
  async function invitation(){
    try{
      destination=await authPost('invitation',{invite});register=false;note.textContent='';render();
    }catch(error){
      form.hidden=true;switcher.hidden=true;el('old-login').hidden=true;el('title').textContent='无法加入组织';
      note.textContent=error.message+' ';
      const back=document.createElement('a');back.href=location.pathname+location.search;back.textContent='我的组织';note.append(back);
    }
  }
  function enter(){
    who=null;register=false;destination=null;
    generation++;token='browser-session';el('signin').hidden=true;el('status').textContent='';
    form.reset();el('login').hidden=true;read();
  }
  async function initialize(){
    submit.disabled=true;
    try{
      const response=await fetch('/auth/me',{cache:'no-store'});
      if(!response.ok)throw Error('无法检查登录状态，请刷新重试。');
      const session=await response.json();who=session.name;separateJoin=session.separateJoin===true;
      if(who&&invite){await invitation();return;}
      if(who){enter();return;}
      render();
    }catch(e){note.textContent=e.message;}
    finally{submit.disabled=false;}
  }
  el('ticket').addEventListener('input',()=>{el('activate-login').hidden=!el('ticket').value.trim().startsWith('wa-member-');});
  el('activate-login').onclick=()=>{
    legacy=el('ticket').value.trim();el('ticket').value='';el('activate-login').hidden=true;
    register=true;note.textContent='';render();form.elements.username.focus();
  };
  switcher.onclick=async()=>{
    if(who){
      submit.disabled=switcher.disabled=true;
      try{await authPost('logout',{});who=null;destination=null;register=false;}
      catch(error){note.textContent=error.message;return;}
      finally{submit.disabled=switcher.disabled=false;}
    }else{legacy='';register=!register;}
    form.elements.password.value='';note.textContent='';render();
  };
  form.onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    busy=true;submit.disabled=switcher.disabled=true;note.textContent='';
    try{
      if(!who){
        const values={username:form.elements.username.value,password:form.elements.password.value};
        if(register&&!legacy)values.invite=invite;
        await authPost(legacy?'activate':register?'create-account':'login',values,legacy?'Bearer '+legacy:null);
        legacy='';
        who=values.username;form.elements.password.value='';
        if(invite){await invitation();return;}
      }
      if(destination){
        const res=await fetch('/api/memberships/join',{method:'POST',headers:{Authorization:'Session member','Content-Type':'application/json'},body:JSON.stringify({invite})});
        if(!res.ok)throw Error('无法加入，邀请可能已使用或过期。');
      }
      if(destination){window.joinedMemberOrg=destination.org;history.replaceState(null,'',location.pathname+location.search);}
      who=null;destination=null;register=false;render();enter();
    }catch(e){note.textContent=e.message;render();}
    finally{busy=false;submit.disabled=switcher.disabled=false;}
  };
  initialize();
})();
