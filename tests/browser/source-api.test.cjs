const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const source = readFileSync(path.join(__dirname, '../../apps/web/source-api.js'), 'utf8');
function client(fetch, reload = assert.fail) {
  return vm.runInNewContext(source + '\nsourceJSON', {
    fetch, location: {reload}, liveConfig: {scope: 'org-A'}, Headers, URLSearchParams, AbortSignal
  });
}

test('encode cursors and keep requests scoped to the current origin', async () => {
  const request = client(async (url, options) => {
    assert.equal(url, '/api/intake-history?before=1%2B2%26x');
    assert.equal(options.headers.get('X-WaveAcross-Source-Scope'), 'org-A');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.body, undefined);
    return Response.json({items: []});
  });
  assert.deepEqual(await request('/api/intake-history', {query: {before: '1+2&x'}}), {items: []});
});

test('scope change reloads once and never replays a write', async () => {
  let requests = 0, reloads = 0;
  const request = client(async (url, options) => {
    requests++;
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.get('content-type'), 'application/json');
    assert.deepEqual(JSON.parse(options.body), {action: 'cancel'});
    return new Response(null, {status: 409});
  }, () => reloads++);
  await assert.rejects(request('/api/source-connections', {body: {action: 'cancel'}}), /来源范围已变更/);
  assert.equal(requests, 1);
  assert.equal(reloads, 1);
});

test('cancel an in-flight background read and reject malformed replies', async () => {
  const controller = new AbortController();
  const request = client((url, {signal}) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {once: true});
  }));
  const pending = request('/api/feed', {signal: controller.signal});
  controller.abort();
  await assert.rejects(pending, {name: 'AbortError'});
  const interrupted = client(async () => ({
    ok: true, json: async () => { throw new DOMException('Cancelled', 'AbortError'); }
  }));
  await assert.rejects(interrupted('/api/feed'), {name: 'AbortError'});
  for (const raw of ['<html>Login</html>', 'null', '[]']) {
    const read = client(async () => new Response(raw));
    await assert.rejects(read('/api/feed'), /无法读取来源/);
  }
});
