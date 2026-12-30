const workflowTopic='research';
const sourceNames={tencent:'腾讯会议',feishu:'飞书研究群'};
local.receipts ||= [];
// A sync replaces the receipt array. Only index the current snapshot.
const receiptIndexes=new WeakMap();
function receiptByKey(key){
  let index=receiptIndexes.get(local.receipts);
  if(!index){
    index=new Map();
    for(const row of local.receipts)if(!index.has(row.key))index.set(row.key,row);
    receiptIndexes.set(local.receipts,index);
  }
  return index.get(key);
}
const receiptCurrent=e=>!!e&&!e.retired&&(!e.availability||e.availability==='available');
const activeReceipts=()=>local.receipts.filter(receiptCurrent);
const providerReady=p=>isLive&&sourceCoverage[p]?.state==='ready';
function lineageAvailable(m){
  if(!isLive)return true;
  for(let v=m;v;v=v.basis?getMaterial(v.basis):null){
    if(v.refs?.some(key=>{const e=receiptByKey(key);return !receiptCurrent(e)||!providerReady(e.provider);}))return false;
  }
  return true;
}
const canReadReceipt=e=>receiptCurrent(e)&&providerReady(e.provider)&&inScope([e.org])&&canTopic(e.topic);
const readableReceipts=()=>activeReceipts().filter(canReadReceipt);
const stamp=at=>new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(new Date(at));
const materialOrigin=m=>m.origin==='live'?'原厂 API 到件':m.origin==='simulation'?'模拟到件':m.origin==='verification'?'成员验证报告':'手工提交';
const receiptOrigin=e=>e.origin==='live'?'原厂 API 到件':'模拟到件';
let sourceStatus={tencent:isLive?'等待连接':'未连接 · 需启动接入服务',feishu:isLive?'等待连接':'未连接 · 需启动接入服务'};
let sourceJournal={};
let sourceCoverage={};
let sourceAdmin={};
let pendingSources={items:[],next:null},olderSources=null,sourceRequest=0,latestSourceResponse=0;
let wecomArchiveStatus=null;

function receiptCandidate(chat){
  return local.materials.findLast(m=>!m.withdrawn&&m.topic===chat.topic&&m.refs?.includes(chat.key));
}
