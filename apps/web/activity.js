// Display at the map clock. Never infer attendance from an invitation or a calendar slot.
const activityKey = {
  comparison: ['核对条件', 'M-3-1.6H3M-3 1.6H3M-1.5-3V-.3M1.5.3V3'],
  challenge: ['新反例', 'M0-3V0.5M0 2.6V2.7'],
  due:       ['待跟进', 'M-3 1H3L2 0V-1A2 2 0 0 0-2-1V0ZM-.5 3H.5'],
  live:      ['进行中', 'M-3 0H-2L-1-3 1 3 2 0H3'],
  chat:      ['新讨论', 'M-3-2.5H3V1.5H0L-2.5 3V1.5H-3Z'],
  evidence:  ['新材料', 'M-2.5-3H2.5V3H-2.5ZM-1-1H1M-1 1H0'],
  scheduled: ['日程 · 待确认', 'M0-3A3 3 0 1 0 .01-3M0-1.5V0L1.5 1']
};
const activityPriority=['','scheduled','evidence','chat','live','due','comparison','challenge'];
function hasDueReminder(row){
  const target=row.recordingId?'recording:'+row.recordingId:row.callId?'call:'+row.callId:row.catalogTopic;
  return target&&window.WAVEACROSS_GOVERNED_MAP&&state.timeView==='days'&&
    parent.memberDueTopics?.has(row.org[0]+'/'+target);
}
function activityRank(row){
  const t=state.timeView==='days'?NOW:Math.min(state.t,NOW);
  if(row.pub>t)return 0;
  if(window.WAVEACROSS_GOVERNED_MAP&&state.timeView==='days'&&parent.memberChallengeEvents?.size){
    const key=row.callId?'call-'+row.callId:row.recordingId?'source-'+row.recordingId:
      row.entryType==='room-note'?'source-'+row.sourceId:null;
    const ref=key&&parent.memberChallengeEvents.get(row.org[0]+'/'+key);
    if(ref&&(ref.call||ref.edit===row.edit))return ref.comparison?6:7;
  }
  if(hasDueReminder(row))return 5;
  if(row.callId)return state.timeView==='days'&&!row.closed&&row.online?4:0;
  if(row.invitationOnly||row.allDay)return 0;
  if(row.entryType||row.instantDiscussion||row.importedArtifact||row.catalogKind==='material'){
    const age=t-Math.max(row.start,row.pub);
    if(age<0||age>=60)return 0;
    return row.instantDiscussion||['room-note','receipt','archive-info'].includes(row.entryType)?3:2;
  }
  if(t<row.start||t>=row.end)return 0;
  return row.scheduledOnly?1:4;
}
function activityState(rank){
  const kind=activityPriority[rank];
  if(!kind)return '';
  return ' · '+(state.timeView==='replay'?'回放 · ':'')+activityKey[kind][0];
}
function activityBadge(rank,x,y,radius,pulse){
  if(!rank)return '';
  const kind=activityPriority[rank];
  const ring=pulse&&rank>=3&&rank<5?'<circle class="activity-wave" r="'+(radius+2)+'"/>':'';
  const offset=radius>9?dp(radius*.81):0;
  return '<g transform="translate('+dp(x)+' '+dp(y)+')" aria-hidden="true" pointer-events="none" data-activity="'+kind+'">'+ring+
    '<g transform="translate('+offset+' '+offset+') scale('+(offset?1:1.3)+')"><circle r="7.5"/><path d="'+activityKey[kind][1]+'"/></g></g>';
}
function routeMotion(rank){
  return rank===3||rank===4?'class="activity-flow" ':'';
}
