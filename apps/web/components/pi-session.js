// Pi owns the transcript, provider protocol, streaming, cancellation and tool loop.
// The transport is same-origin. Only Odoo can resolve a version or read its sources.
import {Agent} from '@earendil-works/pi-agent-core';
import {stream} from '@earendil-works/pi-ai/api/openai-completions';

export function researchAgent(declarations, request) {
  const model = {
    id:'organization', name:'组织本地模型', provider:'waveacross', api:'openai-completions',
    baseUrl:location.origin, input:['text'], reasoning:false, contextWindow:8192, maxTokens:256,
    cost:{input:0,output:0,cacheRead:0,cacheWrite:0}
  };
  const tools = Object.entries(declarations).map(([name,description]) => ({
    name, label:description, description,
    parameters:{type:'object',properties:{},additionalProperties:false},
    async execute(id,args,signal) {
      await request('read',{tool:name},signal);
      // Resolve the visible result from live Odoo data, never from a saved excerpt.
      return {content:[{type:'text',text:name}],details:{tool:name}};
    }
  }));
  return new Agent({
    initialState:{model,tools},
    streamFn:(model,context,options) => stream(model,context,{
      ...options, apiKey:'local', maxRetries:0,
      fetch:(_url,init) => {
        // Do not proxy client credentials, provider settings, system prompts or tool results.
        const prompts = context.messages.filter(m=>m.role==='user').slice(-6).map(m=>m.content[0].text);
        return request('stream',{prompts:JSON.stringify(prompts)},init.signal);
      }
    }),
    // This endpoint never sends tool results to the provider. End after Pi
    // finalizes the whole batch, including invalid or truncated calls.
    finishTurn:() => ({action:'end'})
  });
}
