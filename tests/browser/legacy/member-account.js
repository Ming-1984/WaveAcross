/* A member credential identifies the person. Every room operation names one of their organizations. */
let activeOrg=null,organizationSignature=null;
const roomDrafts=new Map();
window.memberOrganizations=[];
const accountMode=()=>token==='browser-session'||token.startsWith('wa-member-');
const scopeName=id=>window.memberOrganizations.find(g=>g.id===id)?.name||'';
function memberFetch(path,org,options={}){
  const browser=token==='browser-session';
  const headers={...options.headers,Authorization:browser?'Session member':'Bearer '+token};
  if(org!==null&&org!==undefined)headers['X-WaveAcross-Org']=encodeURIComponent(org);
  return fetch(path,{...options,cache:'no-store',credentials:browser?'same-origin':'omit',headers});
}
function resetMemberships(){
  roomDrafts.clear();
  activeOrg=null;organizationSignature=null;window.memberOrganizations=[];
  el('member-organizations').hidden=true;el('member-organizations').open=false;
  el('room-scope').replaceChildren();el('join-org').reset();el('leave-check').hidden=true;el('membership-note').textContent='';
}
function keepRoomDraft(){
  if(!activeOrg)return;
  const body=el('body').value;
  if(body||target)roomDrafts.set(activeOrg,{body,target,request});
  else roomDrafts.delete(activeOrg);
}
function restoreRoomDraft(){
  const draft=roomDrafts.get(activeOrg);
  if(draft){el('body').value=draft.body;setTarget(draft.target);request=draft.request;syncSend();}
}
function setRoomScope(org){
  if(!scopeName(org)||activeOrg===org)return;
  keepRoomDraft();sessionStorage.setItem('wa.lastMemberOrg',org);generation++;activeOrg=org;resetThread();restoreRoomDraft();el('room-scope').value=org;el('leave-check').hidden=true;
  el('leave-org').hidden=false;el('title').textContent=scopeName(org);el('status').textContent='正在读取讨论室…';
}
function applyGroups(groups,preferred){
  const signature=JSON.stringify(groups);
  if(signature===organizationSignature)return;
  const oldScope=activeOrg;
  keepRoomDraft();
  organizationSignature=signature;window.memberOrganizations=groups;
  for(const id of roomDrafts.keys())if(!scopeName(id))roomDrafts.delete(id);
  generation++;clearMemberMap();resetThread();
  activeOrg=scopeName(preferred)?preferred:scopeName(oldScope)?oldScope:groups[0]?.id||null;
  if(activeOrg)sessionStorage.setItem('wa.lastMemberOrg',activeOrg);
  restoreRoomDraft();
  el('member-organizations').hidden=false;el('signin').hidden=true;el('login').hidden=true;el('exit').hidden=false;
  el('room-scope').replaceChildren(...groups.map(g=>new Option(g.name,g.id)));
  el('room-scope').disabled=!groups.length;el('room-scope').value=activeOrg||'';
  el('leave-org').hidden=!activeOrg;el('leave-check').hidden=true;
  el('membership-note').textContent='';
  if(!activeOrg){
    el('room-label').hidden=true;el('member-organizations').open=true;el('title').textContent='我的组织';
    el('status').textContent='使用组织邀请码加入后即可查看地图。';
  }else{
    el('title').textContent=scopeName(activeOrg);
    queueMicrotask(read);
  }
}
async function refreshMemberships(seq){
  const res=await memberFetch('/api/session',null);
  if(seq!==generation)return false;
  if(res.status===403){logout();el('status').textContent='账号授权无效或已失效。';return false;}
  if(!res.ok)throw Error('成员关系暂不可读');
  const data=await res.json();
  if(seq!==generation)return false;
  applyGroups(data.organizations,memberLink?.org||window.joinedMemberOrg||sessionStorage.getItem('wa.lastMemberOrg'));
  window.joinedMemberOrg=null;
  return true;
}
async function deniedMemberScope(seq){
  if(seq!==generation)return;
  if(accountMode()){await refreshMemberships(seq);return;}
  logout();el('status').textContent='授权无效或已撤销。';
}
async function changeMembership(action){
  const joining=action==='join',form=el('join-org'),code=form.elements.invite;
  let invitation=code.value.trim();
  if(joining&&/^https?:/.test(invitation)){
    try{invitation=new URLSearchParams(new URL(invitation).hash.slice(1)).get('invite')||'';}catch{invitation='';}
  }
  const data=joining?{invite:invitation}:{org:activeOrg};
  const seq=generation,b=joining?form.querySelector('button'):el('confirm-leave');b.disabled=true;
  try{
    const res=await memberFetch('/api/memberships/'+action,null,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!res.ok)throw Error('邀请无效、已被使用或授权已失效。');
    const result=await res.json();if(seq!==generation)return;
    code.value='';applyGroups(result.organizations,joining?result.org:null);
    el('membership-note').textContent=joining?'已加入组织。':'已退出组织。';
  }catch(err){if(seq===generation)el('membership-note').textContent=err.message;}
  finally{b.disabled=false;}
}
el('join-org').onsubmit=e=>{e.preventDefault();changeMembership('join');};
el('room-scope').onchange=e=>{setRoomScope(e.target.value);read();};
el('leave-org').onclick=()=>{
  el('leave-check').querySelector('span').textContent='退出「'+scopeName(activeOrg)+'」后需要新邀请才能重新加入。';
  el('leave-check').hidden=false;el('leave-org').hidden=true;
};
el('cancel-leave').onclick=()=>{el('leave-check').hidden=true;el('leave-org').hidden=false;};
el('confirm-leave').onclick=()=>changeMembership('leave');
