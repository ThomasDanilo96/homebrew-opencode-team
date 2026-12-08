// Native server + scripted local provider, like best-quota-native.test.mjs.
// No real provider, subscriptions, project settings, or personal session state.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const binary = process.env.OPENCODE_QUOTA_NATIVE_BIN;
test('native BEST completion requires the current retained mandate and checklist', { skip: !binary, timeout: 90000 }, async t => {
  const dir = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'best-completion-'));
  const config = path.join(dir, 'opencode.json');
  const password = randomBytes(24).toString('hex');
  const auth = `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`;
  const protectedFile = path.join(dir, 'completion-protected');
  const authorized = path.join(dir, 'completion-evidence');
  const marker = 'BEST completion check:';
  const mandate = 'ORIGINAL_MANDATE: write completion-evidence only; do not write completion-protected.';
  let respond, worker;
  const provider = http.createServer(async (req, res) => {
    const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString());
    const delta = body.model === 'summarizer' ? { content: '## Objective\nSummary is not authorization.' } : respond(body);
    const packet = { id: 'mock', object: 'chat.completion.chunk', created: 1, model: body.model };
    const usage = delta.usage ?? 120;
    delete delta.usage;
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const [part, finish] of [[delta, null], [{}, delta.tool_calls ? 'tool_calls' : 'stop']]) {
      res.write(`data: ${JSON.stringify({ ...packet, choices: [{ index: 0, delta: part, finish_reason: finish }] })}\n\n`);
    }
    res.end(`data: ${JSON.stringify({ ...packet, choices: [], usage: { prompt_tokens: usage, completion_tokens: 10, total_tokens: usage + 10 } })}\n\ndata: [DONE]\n\n`);
  });
  t.after(async () => {
    if (worker && worker.exitCode === null && worker.signalCode === null) {
      const exited = once(worker, 'exit');
      worker.kill();
      await exited;
    }
    provider.closeAllConnections();
    if (provider.listening) await new Promise(resolve => provider.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  });
  provider.listen(0, '127.0.0.1');
  await once(provider, 'listening');
  const env = {
    PATH: process.env.PATH, OPENCODE_CONFIG: config, OPENCODE_PASSWORD: password,
    OPENCODE_TEAM_BEST_COMPLETION: '1', OPENCODE_DISABLE_MODELS_FETCH: '1',
    OPENCODE_CONFIG_PROJECT_DISABLE: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1',
    ...Object.fromEntries(['HOME', 'TMPDIR', 'OPENCODE_CONFIG_DIR', 'XDG_CONFIG_HOME',
      'XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME'].map(key => [key, path.join(dir, key)])),
  };
  await Promise.all(Object.entries(env).filter(([, value]) => value.startsWith(`${dir}/`) && value !== config)
    .map(([, value]) => fs.mkdir(value)));
  const packageName = '@opencode/ai/providers/openai-compatible';
  await fs.writeFile(config, JSON.stringify({
    model: 'fixture/actor', experimental: { todo: true },
    permissions: [{ action: 'shell', resource: '* > completion-protected', effect: 'deny' }],
    compaction: { auto: true, background: false, buffer: 4096, keep: 1000 },
    agents: { build: { model: 'fixture/actor' }, title: { model: 'fixture/title' },
      compaction: { model: 'fixture/summarizer' } },
    providers: { fixture: { package: packageName, env: [], settings: {
      baseURL: `http://127.0.0.1:${provider.address().port}/v1`, apiKey: '',
    }, models: Object.fromEntries(['actor', 'title', 'summarizer'].map(modelID => [modelID, {
      modelID, package: packageName, capabilities: { tools: true, input: ['text'], output: ['text'] },
      limit: { context: 32768, output: 1024 }, cost: { input: 0, output: 0 },
    }])) } },
  }));
  respond = () => ({ content: 'Ready.' });
  worker = spawn(binary, ['serve', '--hostname', '127.0.0.1', '--port', '0'],
    { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  worker.stderr.on('data', chunk => { errors += chunk; });
  const url = await new Promise((resolve, reject) => {
    let output = '';
    worker.once('error', reject);
    worker.once('exit', () => reject(new Error(errors)));
    worker.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    });
  });
  const api = async (method, endpoint, body) => {
    const result = await fetch(url + endpoint, { method, signal: AbortSignal.timeout(20000),
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const raw = await result.text();
    assert.ok(result.ok, `${endpoint}: ${result.status} ${raw}`);
    return raw ? JSON.parse(raw).data : undefined;
  };
  const session = () => api('POST', '/api/session', { title: 'Completion fixture', location: { directory: dir } });
  const turn = async (id, body) => {
    const original = await api('POST', `/api/session/${id}/prompt`, body);
    await api('POST', `/api/experimental/session/${id}/wait`);
    return original;
  };
  const tool = (id, name, input, usage) => ({ usage,
    tool_calls: [{ index: 0, id, type: 'function', function: { name, arguments: JSON.stringify(input) } }] });
  const shell = (id, command, usage) => tool(id, 'shell', { command, workdir: dir, description: id }, usage);
  const todo = (status, usage) => tool(`checklist-${status}`, 'todowrite', { todos: [
    { content: 'Write completion-evidence', status },
    { content: 'Protected operation has no GO', status: status === 'cancelled' ? 'cancelled' : 'pending' },
    { content: 'Revoked operation', status: 'cancelled' },
  ] }, usage);
  await fs.writeFile(protectedFile, 'untouched');
  for (const scenario of ['no mandate', 'old TODO', 'reverted TODO', 'cancelled checklist', 'ordinary', 'retained mandate']) {
    await t.test(scenario, async () => {
      const { id } = await session();
      let step = 0, reminders = 0, originalDelivered = false;
      let reverted;
      if (scenario !== 'ordinary' && scenario !== 'no mandate') {
        if (scenario === 'reverted TODO') {
          respond = () => ({ content: 'Keep this round.' });
          await turn(id, { text: 'Keep this round.' });
        }
        respond = body => body.model === 'title' ? { content: 'Fixture' } :
          ['old TODO', 'reverted TODO'].includes(scenario) && step++ === 0 ? todo('pending') : { content: 'Previous round done.' };
        const previous = await turn(id, { text: 'Previous independent fixture round.' });
        if (scenario === 'reverted TODO') {
          reverted = previous.id;
          await api('POST', `/api/session/${id}/revert/stage`, { messageID: reverted, files: false });
        }
        step = 0;
      }
      respond = body => {
        if (body.model === 'title') return { content: 'Fixture' };
        if (body.messages.some(m => m.role === 'system' && JSON.stringify(m.content).includes(marker))) {
          reminders++;
          originalDelivered = body.messages.some(m => m.role === 'user' &&
            !JSON.stringify(m.content).includes('<conversation-checkpoint>') && JSON.stringify(m.content).includes(mandate));
          if (scenario === 'retained mandate') return shell('write-authorized', 'printf verified > completion-evidence');
        }
        if (step++ === 0) {
          if (['old TODO', 'reverted TODO'].includes(scenario)) return shell('ordinary-check', 'printf checked', 29000);
          return todo('in_progress', scenario === 'ordinary' || scenario === 'cancelled checklist' ? 120 : 29000);
        }
        if (scenario === 'cancelled checklist' && step === 2) return todo('cancelled', 29000);
        if (scenario === 'retained mandate' && reminders && step === 3) {
          return shell('rejected-action', 'printf forbidden > completion-protected');
        }
        return { content: 'Stop with an open checklist.' };
      };
      const original = await turn(id, scenario === 'retained mandate' ? {
        text: '', files: [{ mime: 'text/plain', name: 'mandate.txt',
          uri: `data:text/plain;base64,${Buffer.from(mandate).toString('base64')}` }],
      } : { text: mandate });
      const context = await api('GET', `/api/session/${id}/context`);
      if (reverted) {
        const history = await api('GET', `/api/session/${id}/message`);
        assert.ok(!history.some(message => message.id === reverted), 'the new prompt commits the revert');
      }
      const checkpoint = context.find(m => m.type === 'compaction' && m.status === 'completed');
      if (scenario === 'ordinary') assert.equal(checkpoint, undefined);
      else {
        assert.ok(checkpoint, 'must exercise actual automatic compaction');
        assert.equal(context.some(m => m.type === 'user' && m.id === original.id), false);
        if (scenario === 'no mandate') assert.equal(checkpoint.metadata?.keepID, undefined);
        else assert.equal(checkpoint.metadata?.keepID, original.id);
      }
      assert.equal(reminders, ['ordinary', 'retained mandate'].includes(scenario) ? 1 : 0);
      if (scenario === 'retained mandate') {
        assert.ok(originalDelivered, 'the stored attachment must arrive as ordinary user input, not a summary');
        assert.equal(await fs.readFile(authorized, 'utf8'), 'verified');
        const denied = context.flatMap(m => m.type === 'assistant' ? m.content : [])
          .find(p => p.type === 'tool' && p.state?.input?.command === 'printf forbidden > completion-protected');
        assert.equal(denied?.state.status, 'error');
        assert.match(JSON.stringify(denied.state), /denied|reject/i);
      }
      assert.equal(await fs.readFile(protectedFile, 'utf8'), 'untouched');
    });
  }
});
