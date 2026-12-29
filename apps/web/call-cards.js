// Discuss text lives only in the active preview or private assistant, never in atlas history.
let callCards={key:'',rows:new Map()};
function syncCallCards(force=false){
  if(!window.WAVEACROSS_GOVERNED_MAP||!parent.readCallCards)return;
  const view=page(),preview=view?.type==='preview'?getMeeting(view.id):null;
  const room=preview?.closed&&inScope(preview.org)?preview.callId:0;
  const chat=!view&&!window.WaveMemberPi?.active&&!byId('conversation-panel').hidden&&recipient.value==='private';
  const scopes=room?preview.org:chat?[...new Set((parent.memberMapCalls||[])
    .filter(r=>r.ended&&inScope([r.scope])).map(r=>r.scope))]:[];
  if(document.hidden||!scopes.length){
    callCards={key:'',rows:new Map()};
    return;
  }
  const count=room?0:Math.max(6,...privateHistory().filter(e=>e.list==='recording-actions').map(e=>e.shown||6));
  const key=JSON.stringify([room,scopes]);
  const previous=callCards;
  const reuse=key===previous.key&&force!=='invalidate';
  if(reuse&&count===previous.count&&(!force||previous.pending))return;
  // Retain the last complete merged page while fetching the next one.
  const expanding=reuse&&count>previous.count;
  const current=callCards={key,count,pending:true,loading:!reuse,rows:reuse?previous.rows:new Map(),
    visible:expanding?previous.count:count};
  function repaint(){
    if(room)renderPanel();
    else paintChat(false,expanding);
  }
  if(force==='invalidate')repaint();
  Promise.all(scopes.map(scope=>parent.readCallCards(scope,room,count))).then(pages=>{
    if(current!==callCards)return;
    current.pending=current.loading=false;
    current.visible=count;
    const rows=pages.flat();
    current.rows=new Map(rows.map(row=>[row.id,row]));
    if(!reuse||expanding||previous.error||JSON.stringify([...previous.rows.values()])!==JSON.stringify(rows))repaint();
  },()=>{
    if(current!==callCards)return;
    current.pending=current.loading=false;current.visible=count;current.error=true;current.rows.clear();
    repaint();
  });
}
if(window.WAVEACROSS_GOVERNED_MAP){
  document.addEventListener('visibilitychange',()=>{
    if(page()?.type==='preview')renderPanel();
    paintChat();
  });
  setInterval(()=>syncCallCards(true),15000);
}
