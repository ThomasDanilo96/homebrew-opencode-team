#!/usr/bin/env node
// AI Handoff for Claude Code: a UserPromptExpansion hook that reads the current
// session's JSONL, feeds the shared Team report builder and blocks the prompt,
// so no model request is made.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFY } from './consolidate.mjs';

const installed = new URL('./report.mjs', import.meta.url);
const { buildHandoff, handoffCommands, redactConclusion, reportText } = await import(
  existsSync(installed) ? installed : new URL('../../shared/session-report/report.mjs', import.meta.url));

const profile = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.config/claudecode/best');
const home = join(profile, 'handoff');
const confirm = 'handoff-confirm';
const commands = new Map(handoffCommands.flatMap(def => [def.name, ...def.aliases].map(name => [name, def])));

const json = file => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return undefined; } };
const jsonl = file => readFileSync(file, 'utf8').split('\n').flatMap(line => {
  try { return line ? [JSON.parse(line)] : []; } catch { return []; }
});
const list = dir => { try { return readdirSync(dir, { recursive: true }).map(name => join(dir, name)); } catch { return []; } };
const save = (file, text) => {
  mkdirSync(resolve(file, '..'), { recursive: true, mode: 0o700 });
  writeFileSync(`${file}.new`, text, { mode: 0o600 });
  renameSync(`${file}.new`, file);
};
const safe = (text, limit = 240) => {
  const value = redactConclusion(String(text ?? '')).markdown.trim();
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
};
const textOf = content => typeof content === 'string' ? content :
  (content ?? []).filter(part => part.type === 'text').map(part => part.text).join('\n');
const humanText = content => textOf(content)
  .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
  .replace(/<\/?pasted_content[^>]*>/g, '').trim();

// Translate Claude Code JSONL into the message shapes the shared builder reads.
function translate(entries, cwd) {
  const messages = [], requests = new Map(), calls = new Map(), tasks = new Map(), modes = new Set();
  const commits = [];
  let outside = 0, todos = [];
  for (const entry of entries) {
    if (entry.type === 'permission-mode') modes.add(entry.permissionMode);
    const at = Date.parse(entry.timestamp);
    if (!at) continue;
    const id = entry.uuid;
    if (entry.type === 'system' && entry.subtype === 'compact_boundary') {
      messages.push({ id, type: 'compaction', status: 'completed', reason: entry.compactMetadata?.trigger, time: { created: at } });
    } else if (entry.type === 'assistant') {
      const key = entry.requestId ?? entry.message.id;
      let message = requests.get(key);
      if (!message) {
        message = { id: key, type: 'assistant', time: { created: at }, content: [],
          model: { providerID: 'anthropic', id: entry.message.model, variant: entry.effort } };
        requests.set(key, message);
        messages.push(message);
      }
      message.time.completed = at;
      if (entry.isApiErrorMessage) message.error = { type: String(entry.error ?? 'api_error'), status: entry.apiErrorStatus };
      const usage = entry.message.usage;
      if (usage) message.tokens = { input: usage.input_tokens, output: usage.output_tokens,
        cache: { read: usage.cache_read_input_tokens, write: usage.cache_creation_input_tokens } };
      if (entry.message.stop_reason) message.finish = entry.message.stop_reason === 'end_turn' ? 'stop' : entry.message.stop_reason;
      for (const block of entry.message.content ?? []) {
        if (block.type === 'text') message.content.push({ type: 'text', text: block.text });
        if (block.type !== 'tool_use') continue;
        const part = { type: 'tool', id: block.id, name: block.name, time: {}, state: { status: 'running', input: block.input ?? {} } };
        if (block.name === 'Bash') {
          part.name = 'shell';
          part.state.input = { command: String(block.input?.command ?? '').replace(/^cd [^\n;&]+(?:&&|;)\s*/, ''), workdir: entry.cwd };
        }
        message.content.push(part);
        calls.set(block.id, { part, name: block.name, input: block.input ?? {} });
      }
    } else if (entry.type === 'user') {
      const blocks = Array.isArray(entry.message.content) ? entry.message.content : [];
      const results = blocks.filter(block => block.type === 'tool_result');
      for (const block of results) {
        const call = calls.get(block.tool_use_id);
        if (!call) continue;
        const { part, name, input } = call;
        const result = typeof entry.toolUseResult === 'object' ? entry.toolUseResult : {};
        part.time.completed = at;
        part.state.status = block.is_error ? 'error' : 'completed';
        if (block.is_error) part.state.error = { type: 'tool_error' };
        if (name === 'Bash') {
          const output = result?.stdout ?? textOf(block.content);
          const code = block.is_error ? /Exit code (\d+)/.exec(textOf(block.content))?.[1] : result?.backgroundTaskId ? undefined : 0;
          part.state.metadata = { exit: code === undefined ? undefined : Number(code), interrupted: result?.interrupted,
            ...(result?.backgroundTaskId ? { shellID: result.backgroundTaskId, status: 'running' } : {}) };
          part.state.content = [{ type: 'text', text: output }];
          const commit = !block.is_error && /\bgit\b[^\n]*\bcommit\b/.test(input.command ?? '') &&
            /^\[[\w./-]+ (?:\(root-commit\) )?([0-9a-f]{7,40})\] (.*)$/m.exec(output);
          if (commit) commits.push({ at, revision: commit[1], subject: safe(commit[2], 120) });
        } else if (!block.is_error && ['Edit', 'Write', 'NotebookEdit'].includes(name)) {
          const file = relative(cwd, input.file_path ?? input.notebook_path ?? '');
          if (!file || file.startsWith('..') || file.startsWith(sep)) outside++;
          else {
            part.name = 'patch';
            part.state.metadata = { files: [{ file, status: result?.type === 'create' ? 'added' : 'modified' }] };
          }
        } else if (!block.is_error && ['TodoWrite', 'TaskCreate', 'TaskUpdate'].includes(name)) {
          if (name === 'TodoWrite') todos = input.todos ?? [];
          else {
            const key = String(name === 'TaskCreate' ? result?.task?.id ?? tasks.size + 1 : input.taskId);
            const task = tasks.get(key) ?? { status: 'pending' };
            tasks.set(key, { content: input.subject ?? task.content,
              status: input.status === 'deleted' ? 'cancelled' : input.status ?? task.status });
            todos = [...tasks.values()];
          }
          part.name = 'todowrite';
          part.state.metadata = { todos: todos.map(({ content, status }) => ({ content, status })) };
        } else if (name === 'Agent' && result?.agentId) {
          part.name = 'subagent';
          part.state.metadata = { sessionID: `agent-${result.agentId}` };
        }
      }
      if (results.length) continue;
      if (entry.isCompactSummary || entry.isMeta) continue;
      const text = humanText(entry.message.content);
      if (entry.origin?.kind === 'task-notification') {
        const task = /<task-id>([\w-]+)<\/task-id>/.exec(text)?.[1];
        const state = /<status>(\w+)<\/status>/.exec(text)?.[1];
        const exit = /exit code (\d+)/.exec(text)?.[1];
        messages.push({ id, type: 'synthetic', time: { created: at }, metadata: [...calls.values()].some(
          ({ part }) => part.state.metadata?.shellID === task) ?
          { source: 'shell', shellID: task, state: state === 'completed' ? 'completed' : 'error', exit: exit && Number(exit) } :
          { source: 'subagent', childID: `agent-${task}` } });
      } else if (text.startsWith('[Request interrupted')) {
        messages.push({ id, type: 'idle', outcome: 'interrupted', time: { created: at } });
      } else if (text && !/^<(?:command-|local-command|bash-)/.test(text)) {
        messages.push({ id, type: 'user', text, time: { created: at } });
      }
    }
  }
  // A finished turn is what the builder knows as a successful idle boundary.
  const closed = messages.flatMap((message, index) => message.finish === 'stop' && messages[index + 1]?.type !== 'assistant' ?
    [message, { id: `${message.id}:idle`, type: 'idle', outcome: 'succeeded', time: { created: message.time.completed } }] : [message]);
  return { messages: closed, modes, commits, outside, times: closed.map(message => message.time.created) };
}

function load(sessionID, transcript) {
  const entries = jsonl(transcript);
  const cwd = entries.findLast(entry => entry.cwd)?.cwd ?? process.cwd();
  const sessions = new Map();
  const add = (info, parsed, extra = {}) => sessions.set(info.id, { info, ...parsed, ...extra });
  const location = { directory: cwd };
  const projectID = createHash('sha256').update(cwd).digest('hex');
  const root = translate(entries, cwd);
  add({ id: sessionID, projectID, location, time: { created: root.times[0] } }, root);
  const dir = join(transcript.replace(/\.jsonl$/, ''), 'subagents');
  for (const file of list(dir).filter(name => name.endsWith('.meta.json'))) {
    const meta = json(file);
    const log = file.replace(/\.meta\.json$/, '.jsonl');
    if (!meta || !existsSync(log)) continue;
    const id = basename(log, '.jsonl');
    const parsed = translate(jsonl(log), cwd);
    const end = Math.max(...parsed.times);
    if (meta.finished && parsed.messages.at(-1)?.type !== 'idle') {
      parsed.messages.push({ id: `${id}:end`, type: 'idle', outcome: 'succeeded', time: { created: end } });
    }
    add({ id, projectID, location, title: meta.description, agent: meta.agentType, time: { created: parsed.times[0] } },
      parsed, { meta });
  }
  for (const [id, session] of sessions) {
    if (id === sessionID) continue;
    session.info.parentID = [...sessions.values()].find(other => other.messages.some(message =>
      message.content?.some(part => part.id === session.meta.toolUseId)))?.info.id ?? sessionID;
  }
  return { sessions, cwd, modes: root.modes };
}

const git = (cwd, ...args) => {
  try { return execFileSync('git', ['--no-optional-locks', '-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return undefined; }
};

function nativeClient({ sessions, cwd }) {
  return {
    session: {
      get: async ({ sessionID }) => sessions.get(sessionID).info,
      list: async ({ parentID }) => ({ data: [...sessions.values()].map(s => s.info).filter(i => i.parentID === parentID), cursor: {} }),
      active: async () => ({}),
    },
    message: {
      list: async ({ sessionID, type, order, limit, cursor }) => {
        const all = sessions.get(sessionID).messages.filter(message => !type || message.type === type);
        const [direction, offset] = cursor ? cursor.split(':') : [order ?? 'desc', 0];
        const ordered = direction === 'asc' ? all : [...all].reverse();
        const end = Number(offset) + limit;
        return { data: ordered.slice(Number(offset), end), cursor: end < ordered.length ? { next: `${direction}:${end}` } : {} };
      },
    },
    // Claude Code does not persist pending permission prompts: report them as unknown.
    permission: { list: async () => { throw new Error('unavailable'); } },
    vcs: {
      get: async () => ({ data: { branch: { current: git(cwd, 'rev-parse', '--abbrev-ref', 'HEAD')?.trim() } } }),
      status: async () => {
        const status = git(cwd, 'status', '--porcelain');
        return status === undefined ? undefined : { data: status.split('\n').filter(Boolean).map(line =>
          ({ file: line.slice(3).split(' -> ').at(-1), status: line.slice(0, 2).trim() })) };
      },
    },
  };
}

// Codex jobs the official plugin recorded for this Claude session, and only this one.
function codexJobs(sessionID, since) {
  const codex = join(profile, 'codex/sessions');
  const rollouts = list(codex).filter(name => name.endsWith('.jsonl'));
  let quota;
  const jobs = list(join(profile, 'plugins/data/codex-openai-codex/state'))
    .filter(name => /\/jobs\/[^/]+\.json$/.test(name)).map(json)
    .filter(job => job?.sessionId === sessionID && Date.parse(job.completedAt ?? job.createdAt) > since)
    .map(job => {
      const log = job.threadId && rollouts.find(name => name.includes(job.threadId));
      const events = log ? jsonl(log) : [];
      const context = events.findLast(event => event.type === 'turn_context')?.payload;
      const count = events.findLast(event => event.payload?.type === 'token_count' && event.payload.info);
      const limits = events.findLast(event => event.payload?.rate_limits);
      if (limits && !(quota?.at > limits.timestamp)) quota = { at: limits.timestamp, ...limits.payload.rate_limits };
      return {
        status: job.status, kind: job.kind, write: job.write, assignment: safe(job.summary ?? job.title),
        durationMs: job.completedAt && job.startedAt ? Date.parse(job.completedAt) - Date.parse(job.startedAt) : null,
        model: context?.model ?? null, effort: context?.effort ?? null, sandbox: context?.sandbox_policy?.type ?? null,
        tokens: count?.payload.info.total_token_usage ?? null,
        result: job.rendered ? safe(job.rendered, 4000) : null,
      };
    });
  return { jobs, quota };
}

// Identical completed reads of a project file by one agent, with no edit of its
// own in between. Successful edits reach this point as "patch" parts.
export function rereads(data, since) {
  const counts = new Map();
  for (const session of data.sessions.values()) {
    const seen = new Map();
    for (const part of session.messages.filter(m => m.type === 'assistant' && m.time.created >= since).flatMap(m => m.content)) {
      if (part.type !== 'tool' || part.state.status !== 'completed') continue;
      if (part.name === 'patch') for (const { file } of part.state.metadata.files) seen.delete(file);
      const path = part.name === 'Read' && part.state.input.file_path;
      const file = path && relative(data.cwd, path);
      if (!file || file.startsWith('..')) continue;
      const { offset = '', limit = '', pages = '' } = part.state.input;
      const range = `${offset}:${limit}:${pages}`;
      const ranges = seen.get(file) ?? seen.set(file, new Set()).get(file);
      if (ranges.has(range)) counts.set(file, (counts.get(file) ?? 0) + 1);
      ranges.add(range);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([file, count]) => ({ file: safe(file), count }));
}

// Facts about how a session closed, never a judgment of it: edits with no
// successful verification command after them, and a verification command repeated
// with no edit in between.
export function closure(data, since) {
  const verify = new RegExp(VERIFY.source);
  const out = { unverified: 0, repeated: [] };
  for (const session of data.sessions.values()) {
    const ran = new Set();
    let pending = 0;
    for (const part of session.messages.filter(m => m.type === 'assistant' && m.time.created >= since).flatMap(m => m.content)) {
      if (part.type !== 'tool' || part.state.status !== 'completed') continue;
      if (part.name === 'patch') { pending += part.state.metadata.files.length; ran.clear(); }
      const command = part.name === 'Bash' && part.state.input.command;
      if (!command || part.state.metadata?.exit !== 0 || !verify.test(command)) continue;
      if (ran.has(command)) out.repeated.push(safe(command, 100));
      ran.add(command);
      pending = 0;
    }
    out.unverified += pending;
  }
  return out;
}

function extras(data, sessionID, since) {
  const root = data.sessions.get(sessionID);
  const constraints = [...new Set(root.messages.filter(m => m.type === 'user' && m.time.created >= since)
    .flatMap(m => m.text.split('\n')).map(line => line.replace(/^\s*(?:[-*]|\d+[.)])\s*/, '').trim())
    .filter(line => /^(?:non |nessun|mantieni|preserva|autorizzo|approvo|vietato|evita|do not |never )/i.test(line))
    .map(line => safe(line)))].slice(-40);
  const usage = new Map(), subagents = [];
  for (const [id, session] of data.sessions) {
    const steps = session.messages.filter(m => m.type === 'assistant' && m.tokens && m.time.created >= since);
    const own = {};
    for (const { model, tokens } of steps) {
      const key = `${model.id} · effort ${model.variant ?? 'UNKNOWN'}`;
      for (const total of [usage.get(key) ?? usage.set(key, {}).get(key), own[key] ??= {}]) {
        for (const [name, count] of Object.entries({ requests: 1, input: tokens.input, output: tokens.output,
          cacheRead: tokens.cache.read, cacheWrite: tokens.cache.write })) total[name] = (total[name] ?? 0) + (count ?? 0);
      }
    }
    if (id !== sessionID && steps.length) subagents.push({
      type: session.meta.agentType, assignment: safe(session.meta.description), finished: Boolean(session.meta.finished),
      durationMs: steps.at(-1).time.completed - steps[0].time.created, usage: own,
    });
  }
  const commits = [...data.sessions.values()].flatMap(s => s.commits).filter(c => c.at >= since);
  const codex = codexJobs(sessionID, since);
  const snapshot = json(join(home, 'quota', `${sessionID}.json`));
  const times = [...data.sessions.values()].flatMap(s => s.times).filter(at => at >= since);
  return {
    durationMs: times.length ? Math.max(...times) - Math.min(...times) : null,
    permissionModes: [...data.modes], constraints, commits,
    filesOutsideProject: [...data.sessions.values()].reduce((sum, s) => sum + s.outside, 0),
    subagents, codex: codex.jobs, usage: Object.fromEntries(usage), rereads: rereads(data, since), closure: closure(data, since),
    quota: { claude: snapshot ?? null, codex: codex.quota ?? null },
  };
}

function appendix(more) {
  const row = (confidence, text) => `- **${confidence}** · ${text}`;
  const compact = value => Object.entries(value).map(([name, v]) => `${name} ${v}`).join(', ');
  const section = (title, rows, empty) => ['', `### ${title}`, ...(rows.length ? rows : [row('UNKNOWN', empty)])];
  return [
    '## Claude Code: vincoli, deleghe e consumi',
    ...section('Autorizzazioni e vincoli', [
      row('OBSERVED', `modalità permessi registrate: ${more.permissionModes.join(', ') || 'nessuna'}`),
      ...more.constraints.map(text => row('REPORTED', text)),
    ], 'nessuna'),
    ...section('Commit', [
      ...more.commits.map(c => row('OBSERVED', `${c.revision} ${c.subject}`)),
      ...(more.filesOutsideProject ? [row('OBSERVED', `${more.filesOutsideProject} modifiche a file esterni al progetto (percorsi omessi)`)] : []),
    ], 'nessun commit rilevato nell’output dei comandi'),
    ...section('Subagenti Claude', more.subagents.flatMap(a => [
      row('OBSERVED', `${a.type} · ${a.finished ? 'concluso' : 'non confermato'} · ${a.durationMs} ms · ` +
        Object.entries(a.usage).map(([key, value]) => `${key}: ${compact(value)}`).join('; ')),
      row('REPORTED', `incarico: ${a.assignment}`),
    ]), 'nessun subagente nell’ambito'),
    ...section('Attività OpenAI Codex', more.codex.flatMap(job => [
      row('OBSERVED', `${job.kind} · ${job.status} · ${job.write ? 'scrittura' : 'sola lettura'} · ` +
        `${job.model ?? 'modello UNKNOWN'} · effort ${job.effort ?? 'UNKNOWN'} · ${job.durationMs ?? 'UNKNOWN'} ms` +
        (job.tokens ? ` · ${compact(job.tokens)}` : '')),
      row('REPORTED', `incarico: ${job.assignment}`),
      ...(job.result ? [row('REPORTED', 'esito dichiarato da Codex:'), '', ...job.result.split('\n').map(line => `    ${line}`), ''] : []),
    ]), 'nessun job Codex registrato dal plugin per questa sessione'),
    ...section('Riletture candidate', more.rereads.map(r => row('OBSERVED', `${r.file}: ${r.count} riletture identiche`)),
      'nessuna rilettura identica osservata'),
    ...section('Chiusura e verifiche', [
      ...(more.closure.unverified ? [row('OBSERVED', `${more.closure.unverified} modifiche senza un comando di verifica riuscito dopo di esse`)] : []),
      ...more.closure.repeated.map(command => row('OBSERVED', `verifica ripetuta senza modifiche in mezzo: ${command}`)),
    ], 'nessuna modifica priva di verifica, nessuna verifica ripetuta'),
    ...section('Modelli, richieste, token e cache', [
      ...Object.entries(more.usage).map(([key, value]) => row('OBSERVED', `${key}: ${compact(value)}`)),
      row(more.durationMs === null ? 'UNKNOWN' : 'OBSERVED', `intervallo tra primo e ultimo evento: ${more.durationMs ?? '—'} ms`),
    ], 'nessuna richiesta nell’ambito'),
    ...section('Quote degli abbonamenti (stato dell’account, non consumo della sessione)', [
      more.quota.claude ? row('OBSERVED', `Claude: ${JSON.stringify(more.quota.claude)}`) :
        row('UNKNOWN', 'Claude: nessuna rilevazione della statusline per questa sessione'),
      more.quota.codex ? row('OBSERVED', `Codex: ${JSON.stringify(more.quota.codex)}`) :
        row('UNKNOWN', 'Codex: nessuna rilevazione nei job di questa sessione'),
    ], ''),
    '',
  ].join('\n');
}

export async function handoff({ session_id: sessionID, transcript_path: transcript }, name, show, remote = false) {
  if (!/^[\w-]{8,64}$/.test(sessionID ?? '') || basename(transcript ?? '') !== `${sessionID}.jsonl` ||
      !resolve(transcript).startsWith(join(profile, 'projects') + sep)) {
    return 'AI Handoff: sessione corrente non identificabile nel profilo BEST.';
  }
  const stateFile = join(home, 'state', `${sessionID}.json`);
  const state = json(stateFile) ?? {};
  if (name === confirm) {
    if (!state.pending) return 'AI Handoff: nessun resoconto in attesa di conferma.';
    save(stateFile, JSON.stringify({ checkpoint: state.pending }));
    return 'AI Handoff: copia confermata, checkpoint aggiornato.';
  }
  if (!existsSync(transcript)) return 'AI Handoff: la sessione non ha ancora contenuti da esportare.';
  const def = commands.get(name);
  const data = load(sessionID, transcript);
  const { report, checkpoint } = await buildHandoff(nativeClient(data), sessionID, def.scope,
    { profile: 'best', checkpoints: state.checkpoint ? { [sessionID]: state.checkpoint } : {} });
  const since = report.scope === 'incremental' ? state.checkpoint.through + 1 :
    report.scope === 'latest' ? report.context.interval.from ?? 0 : 0;
  const head = git(data.cwd, 'rev-parse', 'HEAD')?.trim();
  if (head) report.context.currentHead = { confidence: 'OBSERVED', revision: head };
  report.unknown[0].text = 'Retry non registrati nel transcript e quota consumata dalla singola sessione.';
  const more = extras(data, sessionID, since);
  report.claudeCode = more;
  const output = def.json ? reportText(report, true) : `${reportText(report, false)
    .replace('# OpenCode Team AI Handoff', '# Claude Code BEST AI Handoff')
    .replace('registrato da OpenCode', 'registrato da Claude Code')}\n${appendix(more)}`;
  const file = join(home, 'reports', `${sessionID}.${def.json ? 'json' : 'md'}`);
  save(file, output);
  save(stateFile, JSON.stringify({ ...state, pending: checkpoint }));
  const copied = spawnSync('pbcopy', { input: output, env: { ...process.env, LC_CTYPE: 'UTF-8' } }).status === 0;
  if (remote) {
    // Hook context over ~10 KB reaches the command as a 2 KB preview, so only the path travels.
    // The file is the report itself in one fenced block, longer than any fence inside it.
    const fence = '`'.repeat(Math.max(3, ...[...output.matchAll(/`+/g)].map(run => run[0].length + 1)));
    const block = join(home, 'reports', `${sessionID}.remoto.md`);
    save(block, `${fence}text\n${output}\n${fence}\n`);
    return `AI Handoff remoto: file ${block}`;
  }
  return [
    `AI Handoff pronto (${report.scope}, ${def.json ? 'JSON' : 'Markdown'}, ${output.length} caratteri), senza inferenza.`,
    copied ? 'Copiato negli appunti del Mac.' : 'Appunti non disponibili.',
    `File: ${file}`,
    `Dopo averlo incollato, esegui /${confirm} per avanzare il checkpoint.`,
    ...(show ? ['', output] : []),
  ].join('\n');
}

// The slash commands only exist so the CLI can complete them; the hook answers.
function installCommands() {
  for (const [name, title] of [...[...commands].map(([name, def]) => [name, def.title]), [confirm, 'Conferma la copia del resoconto']]) {
    save(join(profile, 'commands', `${name}.md`), `---
description: ${JSON.stringify(title)}
disable-model-invocation: true
model: haiku
allowed-tools: Read(/${home}/reports/*)
---

Non generare un resoconto tuo. Se nel contesto c'è un messaggio che inizia con
"AI Handoff remoto: file ", leggi quel file con Read, senza altri strumenti, e
rispondi soltanto con il suo contenuto esatto, senza i numeri di riga: è già un
unico blocco di codice, senza testo prima o dopo. Se invece c'è un messaggio che
inizia con "AI Handoff", riportalo integralmente, parola per parola, senza
commenti. Altrimenti rispondi soltanto "AI Handoff non disponibile".
`);
  }
}

// Imported by tests: only run as the hook itself.
if (process.argv[1] !== fileURLToPath(import.meta.url)) { /* library use */ }
else if (process.argv[2] === '--install-commands') installCommands();
else {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const [, typed, args = ''] = /^\/([\w-]+)(?:\s+([\s\S]*))?$/.exec(String(input.prompt ?? '').trim()) ?? [];
  const name = String(input.command_name ?? typed ?? '').replace(/^\//, '');
  const rest = String(input.command_args ?? args).trim();
  if (commands.has(name) || name === confirm) {
    let reason;
    try {
      reason = rest && !['mostra', 'remoto'].includes(rest) ? 'AI Handoff accetta solo l’argomento facoltativo "mostra" o "remoto".' :
        await handoff(input, name, rest === 'mostra', rest === 'remoto');
    } catch {
      // Never echo errors: they can carry transcript content.
      reason = 'AI Handoff non disponibile; checkpoint invariato.';
    }
    // Remote Control does not show a blocked command's message: with "remoto" the text goes to
    // the command as context and the (Haiku) command repeats it as an ordinary answer.
    process.stdout.write(JSON.stringify(rest === 'remoto' ?
      { hookSpecificOutput: { hookEventName: 'UserPromptExpansion', additionalContext: reason } } :
      { decision: 'block', reason }));
  }
}
