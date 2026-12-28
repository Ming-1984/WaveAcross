/* Personal loopback service. The selected Pi profile owns provider authentication. */
import http from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';

import {sdk, personalSession} from './session.mjs';
const [provider, modelId, portValue = '8844'] = process.argv.slice(2);
const port = Number(portValue);
if (!provider || !modelId || !Number.isInteger(port) || port < 0 || port > 65535) {
  throw Error('Usage: node server.mjs <Pi provider> <Pi model ID> [local port]');
}
const runtime = await sdk.ModelRuntime.create();
const model = runtime.getModel(provider, modelId);
if (!model) throw Error('此 Pi 配置中找不到指定模型。');

const token = process.env.WA_PI_BRIDGE_TOKEN || randomBytes(32).toString('base64url');
if (!/^[A-Za-z0-9._~+/=-]{16,512}$/.test(token)) throw Error('桥接 token 需要 16–512 个可用于 bearer 的字符。');
const bearer = Buffer.from('Bearer ' + token);
let busy = false;

function respond(res, status, data) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(data));
}

async function readPrompt(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 160000) throw Error('bad body');
    chunks.push(chunk);
  }
  const {model, messages, stream} = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (model !== 'pi' || stream === true || !Array.isArray(messages) || messages.length !== 2 ||
      messages[0]?.role !== 'system' || messages[1]?.role !== 'user' ||
      typeof messages[0].content !== 'string' || typeof messages[1].content !== 'string') throw Error('bad messages');
  const {question, sources} = JSON.parse(messages[1].content);
  if (typeof question !== 'string' || !Array.isArray(sources) || !sources.length || sources.length > 5) throw Error('bad question');
  return {system: messages[0].content, prompt: messages[1].content};
}

const server = http.createServer(async (req, res) => {
  const remote = Buffer.from(req.headers.authorization || '');
  if (req.headers.origin || remote.length !== bearer.length || !timingSafeEqual(remote, bearer)) {
    return respond(res, 401, {error: 'Unauthorized'});
  }
  if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return respond(res, 404, {error: 'Not found'});
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return respond(res, 415, {error: 'Expected JSON'});
  if (busy) return respond(res, 429, {error: 'A request is in progress'});
  busy = true;
  let session, timer;
  const abort = () => { if (session) void session.abort().catch(() => {}); };
  try {
    let request;
    try { request = await readPrompt(req); }
    catch { return respond(res, 400, {error: 'Invalid evidence request'}); }
    if (res.destroyed) return;
    ({session} = await personalSession(request.system,runtime,model));
    if (res.destroyed) return;
    res.on('close', abort);
    timer = setTimeout(abort, 40000);
    await session.prompt(request.prompt);
    const last = session.messages.at(-1), text = session.getLastAssistantText();
    if (last?.role !== 'assistant' || ['aborted', 'error'].includes(last.stopReason) || !text) {
      return respond(res, 502, {error: 'Pi could not answer'});
    }
    respond(res, 200, {object: 'chat.completion', model: 'pi', choices: [
      {index: 0, message: {role: 'assistant', content: text}, finish_reason: 'stop'}
    ]});
  } catch {
    respond(res, 502, {error: 'Pi could not answer'});
  } finally {
    clearTimeout(timer);
    res.off('close', abort);
    session?.dispose();
    busy = false;
  }
});
server.requestTimeout = 20000;
server.headersTimeout = 10000;
server.listen(port, '127.0.0.1', () => {
  console.log('Pi bridge · 127.0.0.1:' + server.address().port + ' · ' + provider + '/' + modelId);
  if (!process.env.WA_PI_BRIDGE_TOKEN) console.log('本次启动的个人桥接 token：' + token);
});
