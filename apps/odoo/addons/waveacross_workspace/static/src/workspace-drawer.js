function toggleWorkNav(open){
  const shell=document.querySelector('.work-shell');if(!shell)return;
  const side=document.getElementById('work-navigation'),opener=document.getElementById('open-work-navigation');
  shell.classList.toggle('nav-open',open);shell.querySelector('.work-main').inert=open;
  opener.setAttribute('aria-expanded',String(open));
  if(open){
    side.setAttribute('role','dialog');side.setAttribute('aria-modal','true');
    document.getElementById('close-work-navigation').focus();
  }else{
    side.removeAttribute('role');side.removeAttribute('aria-modal');opener.focus({preventScroll:true});
  }
}
document.addEventListener('click',e=>{
  if(e.target.closest('#open-work-navigation'))toggleWorkNav(true);
  if(e.target.closest('#close-work-navigation,#work-backdrop'))toggleWorkNav(false);
});
document.addEventListener('keydown',e=>{
  if(!document.querySelector('.work-shell.nav-open'))return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();toggleWorkNav(false);return;}
  if(e.key!=='Tab')return;
  const elements=document.getElementById('work-navigation').querySelectorAll('a,button,summary');
  const visible=Array.from(elements).filter(el=>el.getClientRects().length),first=visible[0],last=visible[visible.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
});
matchMedia('(min-width:760px)').addEventListener('change',()=>{if(document.querySelector('.work-shell.nav-open'))toggleWorkNav(false);});

document.addEventListener('click',event=>{
  const views=document.querySelector('.work-views[open]');
  if(views&&!views.contains(event.target))views.open=false;
},true);
document.addEventListener('keydown',event=>{
  const views=document.querySelector('.work-views[open]');
  if(event.key==='Escape'&&views){
    event.preventDefault();event.stopImmediatePropagation();
    views.open=false;views.querySelector('summary').focus();
  }
},true);
document.addEventListener('click',event=>{
  const link=event.target.closest('#work-navigation a[aria-current="page"]');
  if(!link||link.href!==location.href||event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();event.stopPropagation();
  if(document.querySelector('.work-shell.nav-open'))toggleWorkNav(false);
},true);
window.addEventListener('pageshow',event=>{
  // A member can already have opened the menu while the page was loading.
  if(!event.persisted)return;
  const views=document.querySelector('.work-views[open]');
  if(views)views.open=false;
});
