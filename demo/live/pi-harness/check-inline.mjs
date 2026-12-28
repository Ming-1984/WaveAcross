// Test-only transport for the real Pi/OpenAI adapter; never contact the external model service.
import assert from 'node:assert/strict';

globalThis.fetch=async function(input,init){
  const request=new Request(input,init),body=await request.json();
  assert.equal(request.url,'https://api.openai.com/v1/responses');
  assert.equal(request.headers.get('authorization'),'Bearer test-waveacross-inline');
  assert.equal(body.model,'gpt-4.1-mini');
  assert.equal(body.tools?.length||0,0);
  const test=JSON.stringify(body.input).includes('Connection test.');
  if(test)assert.ok(!JSON.stringify(body).includes('R-17'));
  else assert.ok(JSON.stringify(body.input).includes('R-17'));
  const text=test?'OK':JSON.stringify({summary:'出现停滞。',quote:'低温复测出现停滞。',next:'核对样本。'});
  const item={type:'message',id:'item',role:'assistant',content:[{type:'output_text',text}],status:'completed'};
  const response={id:'fixture',object:'response',model:body.model,status:'completed',output:[item],usage:{input_tokens:12,output_tokens:12,total_tokens:24}};
  const events=[
    {type:'response.created',response:{...response,status:'in_progress',output:[]}},
    {type:'response.output_item.added',output_index:0,item:{...item,content:[]}},
    {type:'response.output_text.delta',output_index:0,content_index:0,delta:text},
    {type:'response.output_item.done',output_index:0,item},
    {type:'response.completed',response}
  ];
  return new Response(events.map(event=>'event: '+event.type+'\ndata: '+JSON.stringify(event)+'\n\n').join(''),
    {headers:{'Content-Type':'text/event-stream'}});
};
