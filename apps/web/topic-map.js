/* Join the current publication and the visible atlas. Never infer a relationship
   from a title, a participant's name or a location mentioned in prose. */
function topicIndex(){
  const index=atlasIndexForScope();
  if(index.topics)return index.topics;
  const byTopic=new Map(),byEvent=new Map();
  const key=(scope,topic)=>scope+'/'+topic;
  function connect(f,m){
    if(!m||!f||m.org[0]!==f.scope)return;
    const bucket=byTopic.get(key(f.scope,f.topic));
    if(bucket.rows.has(m.id))return;
    bucket.rows.set(m.id,m);
    if(!byEvent.has(m.id))byEvent.set(m.id,[]);
    byEvent.get(m.id).push(f);
  }
  for(const f of memberFindings()){
    byTopic.set(key(f.scope,f.topic),{f,rows:new Map()});
    for(const id of f.discussions||[])connect(f,index.byKey.get('call-'+id));
    for(const origin of f.origins||[]){
      if(origin.call)connect(f,index.byKey.get('call-'+origin.call));
      if(origin.source){
        const m=index.byKey.get('recording-'+origin.source)||index.byKey.get('room-note:'+origin.source);
        if(m&&Number.isInteger(origin.edit)&&m.edit===origin.edit)connect(f,m);
      }
    }
  }
  for(const m of index.rows)if(m.catalogTopic)connect(byTopic.get(key(m.org[0],m.catalogTopic))?.f,m);
  for(const bucket of byTopic.values()){
    bucket.sorted=[...bucket.rows.values()].sort((a,b)=>b.start-a.start||a.id.localeCompare(b.id));
    delete bucket.rows;
  }
  return index.topics={byEvent,find:f=>byTopic.get(key(f.scope,f.topic))};
}

// A meeting keeps its own title after the research is withdrawn. Only the
// live member view may label an agenda discussion with its readable topic.
function discussionTitle(m){
  if(!governedMap||!m.callId||state.timeView!=='days')return m.title;
  const agenda=memberFindings().find(f=>f.scope===m.org[0]&&f.discussions?.includes(m.callId));
  return agenda?.title||m.title;
}

function topicEvents(f){
  if(!governedMap)return [];
  const bucket=topicIndex().find(f);
  if(!bucket||bucket.f.version!==f.version)return [];
  // Contact and review state is current. Only calendar associations have a playback clock.
  const cut=visibilityMinute(),replay=state.timeView==='replay';
  if(bucket.cut!==cut||bucket.replay!==replay){
    bucket.cut=cut;bucket.replay=replay;
    bucket.current=bucket.sorted.filter(m=>known(m)&&(!replay||m.catalogId));
  }
  return bucket.current;
}

function topicEventButton(f,m){
  const venue=places(m).map(id=>cities[id]?.[0]).filter(Boolean).join(' · ');
  const when=dayInput(m.start)+(m.allDay?' 全天':' '+clock(m.start)+' UTC+8');
  return '<button type="button" class="topic-event" data-topic-event="'+esc(m.id)+'" data-topic="'+esc(f.topic)+
    '" data-scope="'+esc(f.scope)+'" data-version="'+esc(f.version)+'">'+icon(venue?'pin':'time')+
    '<span>'+esc(m.title)+'<small>'+esc(when+' · '+(venue||(m.callId?m.platform:'查看日期')))+'</small></span></button>';
}

function topicEventPage(f,rows,start=0){
  const end=start+4;
  const controls=rows.length<=4?'':'<div class="topic-paging">'+
    '<button type="button" data-event-page="'+(start-4)+'"'+(start?'':' disabled')+'>上一页</button>'+
    '<span>'+(start+1)+'–'+Math.min(end,rows.length)+' / '+rows.length+'</span>'+
    '<button type="button" data-event-page="'+end+'"'+(end<rows.length?'':' disabled')+'>下一页</button></div>';
  return rows.slice(start,end).map(m=>topicEventButton(f,m)).join('')+controls;
}

function topicMapLinks(f){
  const rows=topicEvents(f);
  if(!rows.length)return '';
  const html=topicEventPage(f,rows);
  return rows.length===1?html:'<details class="topic-events"><summary>关联活动 · '+rows.length+'</summary><div>'+html+'</div></details>';
}

// The governed transcript is cleared while a preview is open. Restore only
// a pointer to the selected activity, never the previous answer or location.
let topicReturn=null;
function restoreTopicEvent(transcript){
  const ref=topicReturn;
  topicReturn=null;
  const turn=transcript.querySelectorAll('vaadin-message[data-chat-role="assistant"]')[ref.turn];
  if(!turn)return;
  const rows=topicEvents(ref),index=rows.findIndex(m=>m.id===ref.id);
  if(index<0)return;
  const buttons=()=>[...turn.querySelectorAll('[data-topic-event]')].filter(b=>
    b.dataset.scope===ref.scope&&b.dataset.topic===ref.topic&&Number(b.dataset.version)===ref.version);
  const first=buttons().find(b=>!b.dataset.citation),list=!ref.citation&&first?.closest('.topic-events');
  if(list){
    list.open=true;
    first.parentElement.innerHTML=topicEventPage(ref,rows,index-index%4);
  }
  const target=buttons().find(b=>b.dataset.topicEvent===ref.id&&b.dataset.citation===ref.citation);
  const more=target?.closest('.pi-more');
  if(more)more.open=true;
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'nearest'});
}

function openTopicEvent(button){
  const {eventPage,topicEvent}=button.dataset;
  const ref=button.closest('.topic-events')?.querySelector('[data-topic-event]')||button;
  const {scope,topic,version}=ref.dataset;
  const f={scope,topic,version:Number(version)},rows=topicEvents(f);
  if(eventPage!==undefined){
    const start=Number(eventPage);
    if(!rows[start]){paintChat();return;}
    const group=ref.parentElement;
    group.innerHTML=topicEventPage(f,rows,start);
    group.firstElementChild.focus();
    return;
  }
  const m=rows.find(row=>row.id===topicEvent);
  if(!m){paintChat();toast('活动已更新，请重新查看。');return;}
  const turn=[...transcript.querySelectorAll('vaadin-message[data-chat-role="assistant"]')].indexOf(button.closest('vaadin-message'));
  const target={...f,turn,id:m.id,citation:button.dataset.citation};
  if(window.WaveMemberPi?.active)return window.WaveMemberPi.preview(target);
  topicReturn=target;
  showTopicEvent(m);
}

function showTopicEvent(m){
  if(state.timeView==='days'){
    state.day=dayOf(m.start);
    state.t=Math.min(NOW,(state.day+1)*DAY-1);
  }
  openAtlasItem(m.id);
}

function reviewRows(findings,key){
  return findings.flatMap(f=>(f[key]||[]).map(ref=>({f,ref})));
}

function challengeLink(f,ref,label){
  const href='/my/waveacross/research/'+encodeURIComponent(f.scope.slice(6))+'/'+
    encodeURIComponent(f.topic)+'?version='+Number(f.version)+'#report-'+Number(ref.report);
  if(ref.canDiscuss)label+=' · 提交人愿意交流';
  else if(ref.reviewerAvailable)label+=' · 复核人愿意交流';
  return '<a class="conv-link event-topic" target="_parent" href="'+esc(href)+'">'+esc(label)+' ›</a>';
}

function challengeMatches(ref,m){
  return ref.call ? m.callId===ref.call : Number.isSafeInteger(ref.source)&&Number.isInteger(ref.edit)&&
    (m.recordingId===ref.source||m.entryType==='room-note'&&Number(m.sourceId)===ref.source)&&m.edit===ref.edit;
}

function suggestedEvidenceLink(m){
  if(!governedMap||state.timeView!=='days')return '';
  const finding=memberFindings().find(f=>f.scope===m.org[0]&&f.pending?.some(ref=>challengeMatches(ref,m)));
  return finding?'<a class="secondary" target="_top" href="/my/waveacross/sources/cite/'+
    encodeURIComponent(m.recordingId||m.sourceId)+'">核对建议 · '+esc(finding.title)+'</a>':'';
}

function eventTopicLinks(m){
  if(!governedMap||!m||!known(m)||state.timeView==='replay')return '';
  const cards=topicIndex().byEvent.get(m.id)||[];
  return cards.map(f=>{
    const link=eventTopicLink(f,m);
    const ask=window.WaveMemberPi?.eventButton(f,m);
    return ask?'<div class="event-research">'+link+ask+'</div>':link;
  }).join('');
}
function eventTopicLink(f,m){
  const ref=f.challenges?.find(r=>challengeMatches(r,m));
  if(ref)return challengeLink(f,ref,'新反例 · '+f.title+' · v'+f.version);
  const comparison=f.comparisons?.find(r=>challengeMatches(r,m));
  if(comparison)return challengeLink(f,comparison,'核对条件 · '+f.title+' · v'+f.version);
  const status=contactStatus(f);
  // Catalog previews already have a dedicated button for the edition.
  const edition=m.catalogId?'':'<a class="event-topic" target="_parent" href="'+esc(findingUrl(f))+'">'+
    icon('book')+'<span>'+esc(f.title)+' · v'+esc(f.version)+' ›</span></a>';
  const contacts=status?'<a class="event-topic" data-contacts="" aria-haspopup="dialog" target="_parent" href="'+
    esc(contactUrl(f,m.catalogId))+'">'+icon('person')+'<span>'+esc(status)+' ›</span></a>':'';
  return edition+contacts;
}
