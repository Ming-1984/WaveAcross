// Run from any directory. See apps/mcp/README.md for the pinned host packages.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const script = fileURLToPath(import.meta.url);
const mcpDir = path.resolve(path.dirname(script), '../../apps/mcp');
const [, , prefix, python, mode] = process.argv;
if (!prefix || !python) throw Error('Usage: node pi-mcp.mjs <npm install prefix> <venv python>');

if (!mode) {
  for (const route of ['builtin', 'adapter']) {
    const root = mkdtempSync(path.join(tmpdir(), 'waveacross-pi-'));
    const agentDir = path.join(root, '.pi', 'agent');
    try {
      mkdirSync(agentDir, { recursive: true });
      const file = path.join(root, 'snapshot.json');
      writeFileSync(file, readFileSync(path.join(mcpDir, 'example-studio.json')));
      const config = { mcpServers: { waveacross: {
        command: path.resolve(python),
        args: [path.join(mcpDir, 'server.py'), file],
        exposure: 'direct'
      } } };
      writeFileSync(path.join(agentDir, 'mcp.json'), JSON.stringify(config));
      const systemKeys = ['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'SYSTEMDRIVE', 'TEMP', 'TMP', 'TMPDIR', 'LANG'];
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => systemKeys.includes(key.toUpperCase())));
      Object.assign(env, {
        HOME: root, USERPROFILE: root, XDG_CONFIG_HOME: path.join(root, 'config'),
        APPDATA: path.join(root, 'appdata'), LOCALAPPDATA: path.join(root, 'localappdata'),
        PI_CODING_AGENT_DIR: agentDir, PI_OFFLINE: '1', MCP_UI_VIEWER: 'none', PYTHONUTF8: '1'
      });
      const result = spawnSync(process.execPath, [script, path.resolve(prefix), path.resolve(python), route], {
        cwd: root, env, stdio: 'inherit', timeout: 60000
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, route + ' check failed');
    } finally {
      rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    }
  }
} else {
  assert.ok(['builtin', 'adapter'].includes(mode));
  assert.equal(process.cwd(), process.env.USERPROFILE, 'Use the launcher to isolate the Pi profile.');
  const require = createRequire(path.join(prefix, 'package.json'));
  const sdkEntry = path.join(prefix, 'node_modules/@earendil-works/pi-coding-agent/dist/index.js');
  const sdk = await import(pathToFileURL(sdkEntry).href);
  const cwd = process.cwd();
  const agentDir = process.env.PI_CODING_AGENT_DIR;
  const loader = new sdk.DefaultResourceLoader({
    cwd, agentDir, noContextFiles: true, noSkills: true, noThemes: true, noPromptTemplates: true,
    ...(mode === 'builtin' ? { extensionFactories: [sdk.createMcpExtension()] }
      : { additionalExtensionPaths: [require.resolve('pi-mcp-adapter')] })
  });
  await loader.reload();
  assert.deepEqual(loader.getExtensions().errors, []);
  const { session } = await sdk.createAgentSession({
    cwd, agentDir, resourceLoader: loader, noTools: 'builtin', sessionManager: sdk.SessionManager.inMemory(cwd)
  });
  const findTool = name => session.agent.state.tools.find(tool => tool.name === name);
  const builtinPrefix = 'mcp__waveacross__';
  const firstTool = mode === 'builtin' ? builtinPrefix + 'list_meetings' : 'mcp';
  const expectedTools = ['get_evidence', 'get_topic', 'list_changes', 'list_meetings', 'search_topics'];
  let calls = 0;
  async function invoke(name, args) {
    const tool = findTool(name);
    assert.ok(tool, 'Missing Pi tool ' + name);
    const id = 'qa-' + ++calls;
    // A deterministic assistant tool-call fixture supplies the parent of the adapter's nested call.
    session.agent.state.messages = [...session.agent.state.messages, {
      role: 'assistant', timestamp: Date.now(), model: 'fixture', provider: 'local-fixture', api: 'fixture',
      stopReason: 'toolUse', content: [{ type: 'toolCall', id, name, arguments: args }]
    }];
    const result = await tool.execute(id, args, new AbortController().signal);
    return result.content.filter(block => block.type === 'text').map(block => block.text);
  }
  async function call(name, args = {}) {
    const blocks = mode === 'builtin' ? await invoke(builtinPrefix + name, args)
      : await invoke('mcp', { tool: 'waveacross_' + name, args });
    // The community adapter appends a human-readable structuredContent block.
    return blocks.filter(text => text.trimStart().startsWith('{')).map(text => JSON.parse(text));
  }
  try {
    await session.bindExtensions({});
    for (let retry = 0; retry < 100 && !findTool(firstTool); retry++) await delay(200);
    if (mode === 'builtin') {
      const tools = session.agent.state.tools.map(tool => tool.name).filter(name => name.startsWith(builtinPrefix));
      assert.deepEqual(tools.map(name => name.slice(builtinPrefix.length)).sort(), expectedTools);
    } else {
      const discovery = await invoke('mcp', { server: 'waveacross', search: 'list_meetings' });
      assert.match(discovery.join(' '), /waveacross_list_meetings/);
    }
    const story = JSON.parse(readFileSync(path.join(mcpDir, '../../docs/site/zh-CN.json'), 'utf8'));
    const file = path.join(cwd, 'snapshot.json');
    const snapshot = JSON.parse(readFileSync(file, 'utf8'));
    const meetings = await call('list_meetings');
    assert.equal(meetings.length, 1);
    assert.equal(meetings[0].title, story.topic);
    const [match] = await call('search_topics', {query: '彗星'});
    const [topic] = await call('get_topic', {topic_id: match.id});
    assert.equal(topic.version, 2);
    assert.equal(topic.finding, story.fresh);
    assert.deepEqual(topic.versions.map(v=>v.finding), [story.old,story.fresh]);
    assert.equal(topic.evidence_ids.length, 2);
    for(const [i, anchor] of ['handoff', 'chile'].entries()){
      const [excerpt] = await call('get_evidence', {evidence_id: topic.evidence_ids[i]});
      assert.equal(excerpt.body, i ? story.line1 : story.line3);
      assert.equal(excerpt.link, 'https://ming-1984.github.io/WaveAcross/zh.html#' + anchor);
    }
    assert.deepEqual(await call('get_evidence', { evidence_id: 'outside-snapshot' }), [{ available: false }]);
    const [changes] = await call('list_changes', { after: 0, limit: 1 });
    assert.equal(changes.items.length, 1);
    assert.equal(changes.snapshot.snapshot_id, match.snapshot.snapshot_id);
    const [later] = await call('list_changes', {after: changes.next_cursor});
    assert.equal(later.items[0].change, story.reason);

    // Exercise legacy pagination on a private copy without padding the public example.
    for(let i=1;i<=4;i++) snapshot.meetings.push({...meetings[0],id:'page-'+i});
    writeFileSync(file,JSON.stringify(snapshot));
    assert.equal((await call('list_meetings')).length, 5);
    const [firstPage] = await call('list_meetings', { limit: 3 });
    assert.equal(firstPage.result.length, 3);
    assert.equal(firstPage.has_more, true);
    assert.equal(firstPage.snapshot.generated_at, null);
    assert.equal(firstPage.snapshot.scope_id, null);
    assert.equal(firstPage.snapshot.scope, '彗星观测组');
    assert.equal(firstPage.snapshot.kind, 'static_export');
    const [lastPage] = await call('list_meetings', { limit: 3, cursor: firstPage.next_cursor });
    assert.equal(lastPage.result.length, 2);
    assert.equal(lastPage.has_more, false);
    assert.equal(lastPage.next_cursor, null);
    assert.notEqual(changes.snapshot.snapshot_id, firstPage.snapshot.snapshot_id);
    console.log(mode + ' PASS · one meeting · two versions · both citations · 3+2 paging');
  } finally {
    await session.extensionRunner.emit({ type: 'session_shutdown', reason: 'quit' });
    session.dispose();
  }
}
