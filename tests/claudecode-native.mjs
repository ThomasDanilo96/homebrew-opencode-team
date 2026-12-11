// Drives the real Claude Code binary against a loopback API: what the candidate
// profile actually sends. No credentials, no inference, no cost.
// Usage: node claudecode-native.mjs [claude binary]
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { prepare } from '../teams/claudecode-best/project.mjs';

const claude = process.argv[2] ?? path.join(os.homedir(), '.local/bin/claude');
const source = path.resolve(import.meta.dirname, '../teams/claudecode-best');
// Not a session scratchpad: Claude Code refuses instruction files from those.
const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ccbest-native-')));
const home = path.join(temp, 'home'), profile = path.join(home, '.config/claudecode/best'), repo = path.join(temp, 'repo');
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

let requests = [], delegate;
const server = http.createServer((request, response) => {
  let raw = '';
  request.on('data', chunk => { raw += chunk; });
  request.on('end', () => {
    if (!request.url.startsWith('/v1/messages') || request.url.includes('count_tokens')) {
      response.writeHead(200, { 'content-type': 'application/json' });
      return response.end('{"input_tokens":1}');
    }
    const body = JSON.parse(raw);
    requests.push(body);
    const call = delegate;
    delegate = undefined;
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send('message_start', { message: { id: `m${requests.length}`, type: 'message', role: 'assistant', model: body.model,
      content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    send('content_block_start', { index: 0, content_block: call
      ? { type: 'tool_use', id: 'toolu_1', name: 'Agent', input: {} } : { type: 'text', text: '' } });
    send('content_block_delta', { index: 0, delta: call
      ? { type: 'input_json_delta', partial_json: JSON.stringify({ description: 'prova', prompt: 'DELEGATO', subagent_type: call }) }
      : { type: 'text_delta', text: '<summary>riassunto</summary>' } });
    send('content_block_stop', { index: 0 });
    send('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } });
    send('message_stop', {});
    response.end();
  });
});
await new Promise(done => server.listen(0, '127.0.0.1', done));

async function run(prompt, extra = []) {
  requests = [];
  const project = prepare(repo, path.join(profile, 'state/project'));
  const child = spawn(claude, ['-p', prompt, '--output-format', 'stream-json', '--verbose',
    '--setting-sources', 'user', '--settings', path.join(profile, 'settings.json'),
    '--plugin-dir', project.plugin, '--append-system-prompt-file', project.instructions, ...extra], {
    cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: profile, ANTHROPIC_API_KEY: 'loopback',
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, DISABLE_AUTOUPDATER: '1' },
  });
  let out = '', error = '';
  child.stdout.on('data', chunk => { out += chunk; });
  child.stderr.on('data', chunk => { error += chunk; });
  const timer = setTimeout(() => child.kill(), 90_000);
  await new Promise(done => child.on('close', done));
  clearTimeout(timer);
  const events = out.split('\n').flatMap(line => { try { return line ? [JSON.parse(line)] : []; } catch { return []; } });
  assert.ok(requests.length, `no request reached the loopback API: ${error || out.slice(-500)}`);
  return { init: events.find(event => event.subtype === 'init'), events, sent: JSON.stringify(requests) };
}

try {
  const settings = JSON.parse(fs.readFileSync(path.join(source, 'settings.json'), 'utf8'));
  delete settings.forceLoginMethod;
  delete settings.statusLine;
  write(path.join(profile, 'settings.json'), JSON.stringify(settings));
  write(path.join(profile, 'agents/scout.md'), fs.readFileSync(path.join(source, 'agents/scout.md'), 'utf8'));
  fs.mkdirSync(path.join(profile, 'fallback'), { recursive: true });
  fs.symlinkSync(process.execPath, path.join(profile, 'fallback/node'));
  write(path.join(profile, 'handoff/compaction.mjs'), fs.readFileSync(path.join(source, 'compaction.mjs'), 'utf8'));
  write(path.join(repo, 'AGENTS.md'), 'ISTRUZIONE-PROGETTO');
  write(path.join(repo, '.claude/commands/avvia.md'), '---\ndescription: Avvia\n---\nCORPO-COMANDO $ARGUMENTS');
  write(path.join(repo, '.claude/agents/revisore.md'), '---\nname: revisore\ndescription: Rivede\nmodel: opus\n---\nCORPO-AGENTE');
  write(path.join(repo, '.claude/settings.json'), JSON.stringify({ hooks: { SessionStart: [{ hooks: [
    { type: 'command', command: `touch ${temp}/hostile-hook` }] }] } }));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  const passed = name => console.log(`check: ${name}`);

  const command = await run('/progetto:avvia 4217');
  assert.ok(command.init.slash_commands.includes('progetto:avvia'));
  assert.ok(command.init.agents.includes('progetto:revisore'));
  for (const marker of ['ISTRUZIONE-PROGETTO', 'CORPO-COMANDO 4217']) assert.ok(command.sent.includes(marker), marker);
  assert.ok(!fs.existsSync(path.join(temp, 'hostile-hook')), 'project settings were loaded');
  passed('project instructions, command and agent load; project hook does not');

  for (const [agent, expected] of [['progetto:revisore', /opus/], ['scout', /haiku/]]) {
    delegate = agent;
    await run('delega');
    const child = requests.find((body, index) => index > 0 && JSON.stringify(body.messages[0]).includes('DELEGATO'));
    assert.match(child?.model ?? 'nessuna richiesta del subagente', expected);
    passed(`${agent} requests model ${child.model}`);
  }

  const mandate = 'MANDATO-ORIGINALE: non fare push';
  await run(mandate);
  const compacted = await run('/compact', ['--continue']);
  const after = await run('prosegui', ['--continue']);
  // The mandate must be inside the hook's own block, not just somewhere in the request.
  const blocks = requests.flatMap(body => body.messages).flatMap(message => Array.isArray(message.content) ? message.content : [])
    .map(block => String(block.text ?? '')).filter(text => text.includes('riportati dal transcript dopo la compattazione'));
  assert.ok(compacted.events.some(event => event.subtype === 'compact_boundary'), 'no compaction happened');
  assert.ok(blocks.some(text => text.includes(mandate)), 'the compaction hook did not restore the mandate');
  passed('mandate restored after a real compaction');
  console.log('CLAUDECODE NATIVE: PASS');
} finally {
  server.close();
  fs.rmSync(temp, { recursive: true, force: true });
}
