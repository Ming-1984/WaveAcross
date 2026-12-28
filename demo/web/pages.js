const overlays=new Set(['map','atlas-list','activity','topic-preview','org-key','preview','city','routes','guide','calendar']);
const isDocument=type=>Boolean(type&&!overlays.has(type)&&!(memberAtlas&&type==='create'));
function meetingOrigin(m){return m.catalogId?'组织成员地图':m.archiveOrg?'来源文件':m.importedArtifact?'原厂到件':m.calendarOrg?'ICS 导入':'本地创建';}
const routeHref=(type,id='')=>'#'+type+(id?'/'+encodeURIComponent(id):'');
function linkTo(type,id,label,cls=''){
  return '<a href="'+routeHref(type,id)+'" '+(cls==='chosen'?'aria-current="page" ':'')+'class="'+cls+'"'+attr(type,id)+'>'+esc(label)+'</a>';
}
function meetingPreview(id){
  const m=getMeeting(id);if(!m||!allowed(m)||m.pub>NOW)return panelFrame('会议预览',title('此会议不可见'));
  if(memberAtlas||m.catalogId)return catalogPreview(m);
  const location=locationLabel(m)+(m.placeSource&&m.cities?.length?' · '+m.placeSource:'');
  const join=m.end>NOW&&httpsLink(m.joinUrl)?'<a class="secondary" href="'+esc(httpsLink(m.joinUrl))+'" target="_blank" rel="noopener noreferrer">打开原邀请 ↗</a>':
    m.start>NOW?button('rsvp',id,mine().rsvps.includes(id)?'取消预约':'预约'):'';
  return panelFrame('会议预览',title(m.title)+'<div class="meta"><span class="status">'+esc(phase(m))+'</span>'+esc(m.platform)+' · '+meetingOrigin(m)+'</div>'+(m.blurb&&m.blurb!=='由工作区成员创建。'?'<p>'+esc(m.blurb)+'</p>':'')+'<div class="preview-when">'+previewMeetingTimes(m)+'<small>'+esc(location)+'</small></div>'+
    actions(linkTo('meeting',id,'查看会议详情','primary'),join,button('discuss',id,'问 Agent')));
}
function receiptByKey(key){return local.receipts.find(r=>r.key===key);}
function receiptRow(e){return row('receipt',e.key,e.name,sourceNames[e.provider]+' · '+stamp(e.at)+' · '+receiptOrigin(e),'source');}
function receiptPage(key){
  const e=receiptByKey(key);
  if(!canReadReceipt(e)){
    if(!isLive||!e||!inScope([e.org])||!canTopic(e.topic))return panelFrame('来源原文',title('此来源不可见'));
    const reason={expired:'已超过来源的读取窗口，保留收件记录供核对。',missing:'本轮未返回这条记录，等待来源再次确认。',
      denied:'当前授权无法核验原文，可在来源连接中检查权限。',retry:'来源读取暂时失败，下次到件时会重新核验。',
      pending:'上游仍在生成材料。',unsupported:'来源返回的消息类型目前没有可读取的正文。',replaced:'上游已经更新材料，此版本已撤回。',deleted:'上游已明确删除这条记录。'};
    return panelFrame('来源状态',title('当前无法查看原文')+'<p>'+esc(reason[e.availability]||'等待来源重新确认当前授权。')+'</p>'+linkTo('connectors','','查看来源连接','secondary'));
  }
  return panelFrame('来源原文',title(e.name)+'<div class="meta"><span class="edition">'+receiptOrigin(e)+'</span>'+esc(sourceNames[e.provider]+' · '+stamp(e.at)+' UTC+8')+'</div>'+
    '<div class="source-meta"><span>出处</span>'+esc(e.locator)+(e.provider==='feishu'?'<span>发送者</span>'+esc(e.sender?.id?(({user:'成员',app:'应用',anonymous:'匿名成员'}[e.sender.sender_type]||'发送者')+' · '+(e.sender.id_type||'标识')+' · '+e.sender.id):'来源未提供'):'')+'<span>可见范围</span>'+esc(orgs[e.org])+'</div><blockquote>'+esc(e.body)+'</blockquote>'+
    (e.thread?.parent_id?'<p class="hint">回复原消息 · '+esc(e.thread.parent_id)+'</p>':'')+
    (e.omittedTypes?.length?'<p class="hint">仅收录消息内文字，未读取的内容类型：'+esc(e.omittedTypes.join('、'))+'。</p>':'')+
    (e.conditions?'<p>'+esc(e.conditions)+'</p>':'')+(linkedMeeting(e.meetingId)?meetingRow(getMeeting(e.meetingId)):'')+
    (e.provider==='feishu'&&canReview(e.topic)?(receiptCandidate(e)?linkTo('material',receiptCandidate(e).id,'查看这条线索的复核','secondary'):button('nominate-receipt',e.key,'提名为待核对线索')):'')+topicRow(e.topic));
}
function pendingFor(k){return local.materials.filter(m=>m.topic===k&&!m.published&&!m.rejected&&rawVisible(m));}
function candidateStrip(k){
  const pending=pendingFor(k);if(!pending.length)return '';
  return '<div class="review-strip"><div><strong>待复核 · '+pending.length+' 份</strong><small>'+esc(pending[0].name)+'</small></div>'+linkTo('material',pending[0].id,canReview(k)?'核对材料 →':'查看提交','secondary')+'</div>';
}
function evidencePair(m){
  if(!m.refs)return '';
  return '<section class="pair-section">'+section('并排核对两份原文')+'<div class="pair">'+m.refs.map(key=>receiptByKey(key)).filter(canReadReceipt).map(e=>
    '<div><small>'+esc(sourceNames[e.provider]+' · '+receiptOrigin(e))+'</small><blockquote>'+esc(e.body)+'</blockquote>'+linkTo('receipt',e.key,e.locator+' ↗','textlink')+'</div>').join('')+'</div></section>';
}
function sourceTrail(m){
  const all=readableReceipts().filter(e=>e.meetingId===m.id);
  if(!all.length)return '';
  return '<section class="trail">'+section('会后自动到件')+(all.map(receiptRow).join(''))+
    (m.topic?candidateStrip(m.topic):'')+linkTo('inbox','','查看来源状态与群消息 →','textlink')+'</section>';
}
function statusScope(){
  return isLive?'本机单人工作区 · 原厂接入状态见「设置 → 来源连接」':'本机文件 · 来源服务未连接';
}

