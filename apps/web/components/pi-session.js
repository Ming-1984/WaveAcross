// The Odoo provider selects a published version. Only the read tool may return
// displayable text. No shell, filesystem, external models or persistence.
import {Agent} from '@earendil-works/pi-agent-core';
import {createAssistantMessageEventStream} from '@earendil-works/pi-ai';

export function researchAgent(request) {
  const model = {id:'published-findings', provider:'waveacross', api:'odoo', input:['text']};
  const read = {
    name:'read_finding', label:'核对出处', description:'读取当前组织的已发布判断和已复核的引文',
    parameters:{type:'object',properties:{key:{type:'string'}},required:['key'],additionalProperties:false},
    async execute(id, args, signal) {
      const row = await request('read', {key:args.key}, signal);
      return {content:[{type:'text',text:row.finding}],details:row};
    }
  };
  return new Agent({
    initialState:{model,tools:[read]},
    async streamFn(model, context, options) {
      const question = context.messages.at(-1).content[0].text;
      const {key} = await request('choose',{question},options.signal);
      const stream = createAssistantMessageEventStream();
      const message = {
        role:'assistant',api:model.api,model:model.id,provider:model.provider,timestamp:Date.now(),
        content:key ? [{type:'toolCall',id:crypto.randomUUID(),name:read.name,arguments:{key}}] : [],
        stopReason:key?'toolUse':'stop'
      };
      stream.push({type:'start',partial:message});
      stream.push({type:'done',reason:message.stopReason,message});
      return stream;
    },
    // Tool output is the final answer. Never feed reviewed quotes back into the model.
    afterToolCall:async () => ({terminate:true})
  });
}
