// The workbench scopes these routes to one source configuration. Never retry writes.
async function fetchSource(path,{body,signal}={}){
  const headers=new Headers({'X-WaveAcross-Source-Scope':liveConfig?.scope||''});
  const deadline=AbortSignal.timeout(body===undefined?20000:90000);
  const request={cache:'no-store',mode:'same-origin',redirect:'error',headers,
    signal:signal?AbortSignal.any([signal,deadline]):deadline};
  if(body!==undefined){
    headers.set('Content-Type','application/json');
    request.method='POST';
    request.body=JSON.stringify(body);
  }
  const result=await fetch(path,request);
  if(result.status===409){
    location.reload();
    throw Error('来源范围已变更。');
  }
  return result;
}

async function sourceJSON(path,{body,signal,query,error='暂时无法读取来源，请稍后重试。'}={}){
  const params=new URLSearchParams(query);
  const response=await fetchSource(params.size?path+'?'+params:path,{body,signal});
  const data=await response.json().catch(cause=>{
    if(cause.name==='AbortError'||cause.name==='TimeoutError')throw cause;
    throw Error(error);
  });
  if(!response.ok||!data||typeof data!=='object'||Array.isArray(data)){
    throw Error(typeof data?.error==='string'?data.error:error);
  }
  return data;
}
