const members={lin:{name:liveConfig?.operator||'我',role:'工作区管理者',orgs:['lab'],reviews:['lab']}};
const owner = () => members[state.member];
const mine = () => local.people[state.member];
const inOrg = id => owner().orgs.includes(id);
const inScope = ids => ids.some(id => inOrg(id) && (state.org==='all'||state.org===id));
const audience = k => [datasets[k].org];
const canTopic = k => Object.hasOwn(datasets,k) && inScope(audience(k));
const canReview = k => canTopic(k) && owner().reviews.includes(datasets[k].org);
const allTopics = () => Object.entries(datasets).filter(([k]) => canTopic(k));
const getMaterial = id => local.materials.find(m => m.id===id);
const pendingAssignment = m => m?.topic===null && !m.withdrawn && !m.rejected && !m.published &&
  inScope([m.sourceOrg]) && (m.author===state.member||owner().reviews.includes(m.sourceOrg));
const rawVisible = m => !!m && !m.withdrawn && lineageAvailable(m) && (pendingAssignment(m)||
  (canTopic(m.topic) && inScope([m.sourceOrg||datasets[m.topic].org]) && (m.published||m.author===state.member||canReview(m.topic))));
const approved = k => local.materials.filter(m => m.topic===k && m.published && !m.withdrawn && lineageAvailable(m));
const orderedRevisions = k => local.materials.filter(m=>m.topic===k && m.published && (m.withdrawn||lineageAvailable(m))).sort((a,b)=>a.revision-b.revision);
const baseNumber = k => 0;
const latestFinding = k => approved(k).sort((a,b)=>b.revision-a.revision)[0]?.summary || datasets[k].finding;
const nextRevision = k => Math.max(baseNumber(k),local.sharedVersions?.[k]||0,...local.materials.filter(m=>m.topic===k).map(m=>m.revision||0))+1;
const seedConditions = Object.create(null);
function linkedMeeting(id){
  const m=getMeeting(id);
  return m&&allowed(m)&&m.pub<=NOW?m:null;
}
const changeId = () => (local.serial=(local.serial||0)+1);
function topicVersions(k){
  seedConditions[k]='适用条件待核实。';
  const list=[{number:0,finding:datasets[k].finding,change:'等待首次发布。',reviewer:'',date:'尚未发布',cursor:0}];
  for(const m of orderedRevisions(k)){
    list.push({number:m.revision,finding:m.withdrawn?'':m.summary,change:m.withdrawn?'原始材料已撤回，此版本停止引用。':m.change,
      materialId:rawVisible(m)?m.id:null,reviewer:m.reviewer||'审核人',date:m.date||'',cursor:m.publishCursor,withdrawn:!!m.withdrawn});
  }
  return list;
}
function evidenceFor(k){
  if(!canTopic(k))return [];
  const linked=new Set(approved(k).flatMap(m=>m.refs||[]));
  const received=readableReceipts().filter(e=>e.topic===k&&linked.has(e.key)).map(e=>({id:'receipt:'+e.key,topic:k,name:e.name,kind:sourceNames[e.provider],locator:e.locator,body:e.body,relation:e.provider==='feishu'?'待核对的反例':'会议记录',conditions:e.conditions||'见原文',origin:e.origin,sourceOrg:e.org,receipt:e.key,meeting_id:linkedMeeting(e.meetingId)?.id||null,link:'#receipt/'+encodeURIComponent(e.key)}));
  return received.concat(approved(k).filter(rawVisible).map(m=>({id:m.id,topic:k,name:m.name,kind:m.kind,origin:m.origin||'manual',
    locator:m.locator,body:m.body,relation:m.relation,conditions:m.conditions,sourceOrg:m.sourceOrg,meeting_id:linkedMeeting(m.meetingId)?.id||null,link:'#material/'+encodeURIComponent(m.id)})));
}
function publicationState(id,versions,current){
  if(current.number)return 'published';
  if(local.materials.some(m=>m.topic===id&&m.published&&!m.withdrawn&&inScope([m.sourceOrg||datasets[id].org])&&!lineageAvailable(m)))return 'unknown';
  return versions.some(v=>v.withdrawn)?'withdrawn':'pending';
}
function visibleSnapshot(){
  const topics=allTopics().map(([id,t])=>{
    const versions=topicVersions(id).map(v=>v.number?v:{...v,finding:''});
    const current=versions.filter(v=>!v.withdrawn).at(-1);
    const publication=publicationState(id,versions,current);
    return {id,title:t.title,version:current.number,publication_status:publication,finding:current.finding,
      conditions:current.number?(approved(id).sort((a,b)=>b.revision-a.revision)[0]?.conditions||seedConditions[id]):'',
      next:t.task,validation:local.tasks[id]?.stage||'待认领',versions,evidence_ids:evidenceFor(id).map(s=>s.id),link:'#topic/'+id};
  });
  const changes=topics.flatMap(t=>t.versions.filter(v=>v.number>0).map(v=>({cursor:v.cursor,topic:t.id,version:v.number,change:v.change,link:t.link})));
  for(const m of local.materials.filter(m=>m.withdrawn&&m.revokeCursor&&canTopic(m.topic)&&m.published))
    changes.push({cursor:m.revokeCursor,topic:m.topic,version:m.revision,change:'一份来源已撤回，请刷新当前判断。',link:'#topic/'+m.topic});
  const includedOrgs=owner().orgs.filter(id=>inScope([id])).sort();
  if(!memberAtlas&&!isLive&&!local.exportWorkspaceId){local.exportWorkspaceId=newId('workspace');persist();}
  const workspaceId=isLive?liveConfig.scope:local.exportWorkspaceId;
  const snapshot={format:'openminutes.snapshot/1',kind:'static_export',generated_at:new Date().toISOString(),
    scope_id:workspaceId?JSON.stringify([workspaceId,state.member,includedOrgs]):null,
    mode:isLive?'local-live':'local',member:owner().name,scope:includedOrgs.map(id=>orgs[id]).join('、'),
    meetings:meetings().filter(m=>allowed(m)&&m.pub<=NOW).map(m=>({id:m.id,title:m.title,org:m.org.filter(id=>includedOrgs.includes(id)).map(k=>orgs[k]),start:m.importedArtifact||['邀请收录时间','首次收录时间','来源创建时间','发起时间'].includes(m.timeSource)?null:m.allDay?dayInput(m.start):dayInput(m.start)+' '+clock(m.start)+' +08:00',
      timeline_time:dayInput(m.start)+' '+clock(m.start)+' +08:00',time_source:m.timeSource||'会议时间',cities:(m.cities||[]).map(k=>cities[k]?.[0]).filter(Boolean),status:phase(m,NOW),link:'#meeting/'+encodeURIComponent(m.id)})),
    topics,evidence:topics.flatMap(t=>evidenceFor(t.id)),changes:changes.sort((a,b)=>a.cursor-b.cursor)};
  if(isLive)for(const list of [snapshot.meetings,snapshot.topics,snapshot.evidence,snapshot.changes])for(const item of list)item.link=new URL(item.link,location.href).href;
  return snapshot;
}
function saveFile(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function exportSnapshot(format){
  const s=visibleSnapshot();
  if(format==='json')saveFile('waveacross-'+state.member+'.json',JSON.stringify(s,null,2),'application/json');
  else {
    const statusLabels={pending:'待首次发布',withdrawn:'已撤回',unknown:'发布状态待核'};
    const sections=s.topics.map(t=>['## '+t.title+' · '+(statusLabels[t.publication_status]||'v'+t.version),t.finding,t.conditions&&'适用条件　'+t.conditions,'下一次验证　'+t.next,
      ...s.evidence.filter(x=>x.topic===t.id).map(x=>'- '+x.name+' · '+(x.origin==='live'?'原厂到件':x.origin==='simulation'?'模拟数据':'成员提交')+' · '+x.locator+'\n  '+x.body)].filter(Boolean).join('\n\n'));
    saveFile('waveacross-'+state.member+'.md','# WaveAcross · '+s.scope+'\n\n'+s.member+' 的静态快照 · '+s.generated_at+'\n\n'+sections.join('\n\n'),'text/markdown;charset=utf-8');
  }
}
function suggestTopic(text,org){
  const source=text.toLowerCase();
  const ranked=allTopics().filter(([,t])=>t.org===org).map(([id,t])=>({id,score:(t.keywords||[]).filter(w=>source.includes(w.toLowerCase())).length})).sort((a,b)=>b.score-a.score);
  return ranked[0]?.score>0&&ranked[0].score!==(ranked[1]?.score||0)?ranked[0].id:null;
}
function newDraft(fields){
  const same=local.materials.find(x=>rawVisible(x)&&!x.rejected&&(x.meetingId||null)===(fields.meetingId||null)&&x.topic===fields.topic&&x.sourceOrg===fields.sourceOrg&&x.kind===fields.kind&&x.body.trim()===fields.body.trim()&&x.locator===fields.locator&&x.conditions===fields.conditions&&x.relation===fields.relation);
  if(same)return same;
  const excerpt=fields.body.split(/\n/).map(s=>s.trim()).find(s=>s&&!/^WEBVTT|^\d+$|-->/.test(s));
  const d={...fields,...sourceMoment(fields.body),id:newId('source'),createdAt:new Date().toISOString(),author:state.member,published:false,summary:(excerpt||fields.body).slice(0,210)};
  local.materials.push(d);persist();return d;
}
function reviewDraft(m,summary,change){
  if(!rawVisible(m)||!canReview(m.topic)||m.published||m.rejected||!summary||!change)return false;
  m.basis=approved(m.topic).sort((a,b)=>b.revision-a.revision)[0]?.id||null;
  m.revision=nextRevision(m.topic);m.summary=summary;m.change=change;m.publishCursor=changeId();
  m.date=new Date().toLocaleDateString('zh-CN');m.reviewer=owner().name;m.published=true;
  if(local.tasks[m.topic]?.submission===m.id)local.tasks[m.topic].stage='已复核';
  persist();return true;
}
function withdrawMaterial(m){
  if(!rawVisible(m)||(!pendingAssignment(m)&&!canReview(m.topic)&&m.author!==state.member))return false;
  m.manuallyWithdrawn=true;
  retireMaterial(m);persist();return true;
}
function retireMaterial(m){
  const affected=new Set([m.id]);
  for(const v of local.materials.filter(v=>v.published&&v.topic===m.topic).sort((a,b)=>a.revision-b.revision))if(affected.has(v.basis))affected.add(v.id);
  for(const id of affected){const item=getMaterial(id);if(!item.withdrawn){item.withdrawn=true;item.revokeCursor=changeId();}}
  const task=local.tasks[m.topic];
  if(task&&affected.has(task.submission)){task.stage='待补充';delete task.submission;}
}
function taskFor(k){return local.tasks[k]||{stage:'待认领',owner:null};}
function claimTask(k){
  if(!canTopic(k))return;
  const t=taskFor(k);
  if(!t.owner)local.tasks[k]={owner:state.member,stage:'已认领'};
  else if(t.owner===state.member&&['已认领','待补充'].includes(t.stage))delete local.tasks[k];
  persist();
}

