import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const binary = process.env.OPENCODE_TEAM_HANDOFF_NATIVE_BIN;
test('native Handoff routes command and prompt without adding work to the source session', { skip: !binary, timeout: 60000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'handoff-native-'));
  const directory = join(root, 'work');
  const configDir = join(root, 'best', 'v2');
  await Promise.all([mkdir(directory), mkdir(join(configDir, 'xdg-config'), { recursive: true })]);
  const config = join(root, 'opencode.json');
  await writeFile(config, JSON.stringify({
    plugins: [fileURLToPath(new URL('../shared/session-report', import.meta.url))],
  }));
  const password = randomBytes(32).toString('base64url');
  const server = spawn(binary, ['serve', '--hostname', '127.0.0.1', '--port', '0'], {
    cwd: directory, stdio: ['ignore', 'pipe', 'ignore'], env: {
      PATH: process.env.PATH, HOME: root, OPENCODE_CONFIG: config, OPENCODE_CONFIG_DIR: configDir,
      XDG_CONFIG_HOME: join(configDir, 'xdg-config'), XDG_DATA_HOME: join(root, 'data'),
      XDG_STATE_HOME: join(root, 'state'), XDG_CACHE_HOME: join(root, 'cache'),
      OPENCODE_PASSWORD: password, OPENCODE_DISABLE_MODELS_FETCH: '1', OPENCODE_SIMULATE: '1',
    },
  });
  const exited = once(server, 'exit');
  t.after(async () => { server.kill('SIGTERM'); await exited; await rm(root, { recursive: true }); });
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Native server not ready')), 15000);
    let output = '';
    server.stdout.on('data', chunk => {
      output += chunk;
      const m = /http:\/\/127\.0\.0\.1:\d+/.exec(output);
      if (m) { clearTimeout(timer); resolve(m[0]); }
    });
    server.once('exit', () => { clearTimeout(timer); reject(new Error('Native server exited')); });
  });
  const auth = `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`;
  const call = (path, body, authenticated = true) => fetch(url + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(authenticated ? { authorization: auth } : {}), 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
  });
  const json = async (path, body) => {
    const r = await call(path, body);
    assert.ok(r.ok, `${path}: HTTP ${r.status}`);
    return r.json();
  };
  const params = new URLSearchParams({ 'location[directory]': directory });
  const deadline = Date.now() + 12000;
  for (;;) {
    if ((await json(`/api/command?${params}`)).data.some(c => c.name === 'handoff-confirm')) break;
    if (Date.now() >= deadline) {
      const { data } = await json(`/api/plugin?${params}`);
      assert.fail(`Handoff not registered: ${JSON.stringify(data.filter(p => p.id?.includes('session-report')))}`);
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  const { data: source } = await json('/api/session', { title: 'Source fixture', location: { directory } });
  const command = (id, name, text = '') => call(`/api/session/${id}/command`, { name, text });
  const report = async () => {
    const rows = (await json('/api/session')).data.filter(row => row.title.startsWith('AI Handoff ·'));
    assert.equal(rows.length, 1);
    return rows[0].id;
  };
  assert.equal((await command(source.id, 'handoff-json')).status, 204);
  const first = await report();
  assert.equal((await call(`/api/session/${first}/message`, undefined, false)).status, 401);
  assert.equal((await command(first, 'handoff-confirm')).status, 204);
  // The fallback intentionally refuses prompt admission after its side effect.
  assert.equal((await call(`/api/session/${source.id}/prompt`, { text: '/handoff-incrementale' })).status, 500);
  const next = await report();
  assert.notEqual(next, first);
  const { data: messages } = await json(`/api/session/${next}/message`);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].metadata.background, true);
  assert.equal((await json(`/api/session/${source.id}/message`)).data.length, 0);
  assert.equal((await json(`/api/session/${source.id}/inbox`)).data.length, 0);
  assert.equal((await json(`/api/session/${next}/inbox`)).data.length, 0);
});
