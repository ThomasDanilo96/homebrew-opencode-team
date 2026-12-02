import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';

const binary = process.env.OPENCODE_TEAM_CAFFEINATE_TEST_BIN;
test('native BEST activity owns one macOS idle-sleep assertion', {
  skip: process.platform !== 'darwin' || !binary, timeout: 175_000,
}, async t => {
  const tmp = realpathSync(tmpdir());
  const scratch = path.join(tmp, 'opencode');
  const dir = mkdtempSync(path.join(existsSync(scratch) ? scratch : tmp, 'best-awake-'));
  const holds = new Map();
  function hold(name) {
    let started, release;
    const entered = new Promise(resolve => { started = resolve; });
    const done = new Promise(resolve => { release = resolve; });
    holds.set(name, { started, done, release });
    return { entered, release };
  }
  const mock = createServer(async (req, res) => {
    let input = '';
    for await (const chunk of req) input += chunk;
    const body = JSON.parse(input);
    const text = JSON.stringify(body.messages.findLast(m => m.role === 'user')?.content);
    const wait = [...holds].find(([name]) => text?.includes(name))?.[1];
    if (wait) {
      wait.started();
      await wait.done;
    }
    const tool = text?.includes('dispatch-job') && !body.messages.some(m => m.role === 'tool');
    const delta = tool ? { tool_calls: [{
      index: 0, id: 'awake-job', type: 'function', function: { name: 'shell',
        arguments: JSON.stringify({ command: '/bin/sleep 67', description: 'Isolated power test',
          background: true, timeout: 90_000 }) },
    }] } : { content: 'done' };
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const [value, finish] of [[delta, null], [{}, tool ? 'tool_calls' : 'stop']]) {
      res.write(`data: ${JSON.stringify({ id: 'mock', model: 'probe', choices: [
        { index: 0, delta: value, finish_reason: finish },
      ] })}\n\n`);
    }
    res.end('data: [DONE]\n\n');
  });
  let child;
  async function stop(signal) {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill(signal);
    await exited;
  }
  t.after(async () => {
    for (const wait of holds.values()) wait.release();
    await stop('SIGKILL');
    await new Promise(resolve => mock.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const config = path.join(dir, 'opencode.json');
  const model = 'power-test/probe';
  writeFileSync(config, JSON.stringify({
    model, agents: { build: { model }, title: { model } },
    permissions: [{ action: '*', effect: 'allow', resource: '*' }],
    providers: { 'power-test': { package: '@opencode/ai/providers/openai-compatible', env: [],
      settings: { baseURL: `http://127.0.0.1:${mock.address().port}/v1`, apiKey: '' },
      models: { probe: { modelID: 'probe', package: '@opencode/ai/providers/openai-compatible',
        capabilities: { tools: true, input: ['text'], output: ['text'] },
        limit: { context: 128000, output: 4096 }, cost: { input: 0, output: 0 } } } } },
  }));
  const password = randomBytes(24).toString('hex');
  let url, errors;
  async function start(enabled = true) {
    errors = '';
    child = spawn(binary, ['serve', '--hostname', '127.0.0.1', '--port', '0', '--print-logs'], {
      cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: {
        HOME: dir, PATH: process.env.PATH, SHELL: '/bin/sh', TMPDIR: dir, OPENCODE_CONFIG: config,
        OPENCODE_PASSWORD: password,
        OPENCODE_PTY_BIN: path.join(dir, 'no-daemon'),
        OPENCODE_DISABLE_MODELS_FETCH: '1', OPENCODE_CONFIG_PROJECT_DISABLE: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1',
        OPENCODE_TEAM_BEST_AUTO_CAFFEINATE: enabled ? '1' : '',
        ...Object.fromEntries(['config', 'data', 'cache', 'state'].map(key =>
          [`XDG_${key.toUpperCase()}_HOME`, path.join(dir, key)])),
      },
    });
    child.stderr.on('data', chunk => { errors += chunk; });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    url = await until(() => output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0], 'loopback listener', 20_000);
  }
  async function until(fn, label, timeout = 8_000) {
    const deadline = performance.now() + timeout;
    for (;;) {
      const value = await fn();
      if (value) return value;
      assert.ok(performance.now() < deadline, `${label}: ${errors}`);
      await delay(100);
    }
  }
  async function api(endpoint, body) {
    const response = await fetch(url + '/api/' + endpoint, {
      headers: { Authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`,
        ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { method: 'POST', body: JSON.stringify(body) }), signal: AbortSignal.timeout(25_000),
    }).catch(error => { throw new Error(`${endpoint}: ${error.message}\n${errors}`, { cause: error }); });
    assert.ok(response.ok, `${endpoint}: ${response.status} ${await response.clone().text()}`);
    return (await response.json()).data;
  }
  const session = async () => (await api('session', { location: { directory: dir } })).id;
  const prompt = (id, text, options) => api(`session/${id}/prompt`, { text, ...options });
  const idle = () => until(async () => Object.keys(await api('session/active')).length === 0, 'idle sessions');
  const ps = (...args) => execFileSync('/bin/ps', args, { encoding: 'utf8' }).trim();
  const helpers = () => ps('-axo', 'pid=,ppid=,command=').split('\n').flatMap(line => {
    const match = line.trim().match(/^(\d+)\s+\d+\s+\/usr\/bin\/caffeinate -i -w (\d+)$/);
    return match?.[2] === String(child.pid) ? [Number(match[1])] : [];
  });
  const power = pid => execFileSync('/usr/bin/pmset', ['-g', 'assertions'], { encoding: 'utf8' })
    .split('\n').filter(line => line.includes(`pid ${pid}(caffeinate):`));
  async function assertion() {
    return until(() => {
      const pids = helpers();
      assert.ok(pids.length <= 1, `duplicate caffeinate processes: ${pids}`);
      if (!pids.length || !power(pids[0]).length) return;
      assert.deepEqual(power(pids[0]).map(line => line.match(/\bPrevent\w+Sleep\b/)?.[0]),
        ['PreventUserIdleSystemSleep']);
      return pids[0];
    }, 'idle-system-sleep assertion');
  }
  const released = pid => until(() => !helpers().length && !power(pid).length, 'process and assertion released');
  const sample = (phase, pid) => t.diagnostic(`${phase} PID / CPU% / RSS KiB:\n${ps('-p',
    pid ? `${child.pid},${pid}` : `${child.pid}`, '-o', 'pid=,%cpu=,rss=')}`);

  await start();
  const a = await session(), b = await session();
  await prompt(b, 'parked-not-runnable', { delivery: 'queue', resume: false });
  assert.deepEqual(helpers(), []);
  const first = hold('hold-first'), queued = hold('hold-queued'), other = hold('hold-other');
  await prompt(a, 'hold-first');
  await first.entered;
  const pid = await assertion();
  await prompt(a, 'hold-queued', { delivery: 'queue' });
  await prompt(b, 'hold-other');
  await other.entered;
  assert.equal(await assertion(), pid);
  sample('active (server + helper)', pid);
  first.release();
  await queued.entered;
  other.release();
  assert.equal(await assertion(), pid);
  queued.release();
  await idle();
  sample('grace (server + helper)', pid);

  const runningJob = async () => (await api('experimental/job')).some(row => row.status === 'running');
  await prompt(a, 'dispatch-job');
  await until(runningJob, 'background command started');
  await idle();
  assert.equal(await assertion(), pid, 'new work cancels release without replacing the helper');
  // The job, not a session or the previous grace period, must now own the hold.
  await delay(61_000);
  assert.ok(await runningJob());
  assert.deepEqual(Object.keys(await api('session/active')), []);
  assert.equal(await assertion(), pid);
  sample('background job only (server + helper)', pid);
  await until(async () => !(await runningJob()), 'settled job', 12_000);
  const idleSince = performance.now();
  await delay(58_000);
  assert.equal(await assertion(), pid);
  await released(pid);
  assert.ok(performance.now() - idleSince >= 59_000);
  sample('idle (server only)');

  const again = hold('hold-again');
  await prompt(a, 'hold-again');
  await again.entered;
  const normal = await assertion();
  assert.notEqual(normal, pid);
  again.release();
  await idle();
  await stop('SIGTERM');
  await released(normal);
  await start();
  const crash = hold('hold-crash');
  await prompt(await session(), 'hold-crash');
  await crash.entered;
  const abnormal = await assertion();
  await stop('SIGKILL');
  await released(abnormal);
  crash.release();

  await start(false);
  const disabled = hold('hold-disabled');
  await prompt(await session(), 'hold-disabled');
  await disabled.entered;
  assert.deepEqual(helpers(), [], 'an unmarked runtime never starts caffeinate');
  disabled.release();
});
