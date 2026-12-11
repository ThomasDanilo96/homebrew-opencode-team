#!/usr/bin/env node
// Gives the isolated CLI a repository's instructions, commands and agents as
// plain text. The launcher keeps --setting-sources user, so project settings,
// hooks, MCP servers, env and permissions are never loaded from here.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync,
  utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_FILE = 32 * 1024, MAX_INSTRUCTIONS = 64 * 1024, MAX_FILES = 50;
// Everything else (allowed-tools, hooks, permissionMode, mcpServers, memory…)
// could widen what a session may do, so it is dropped.
const KEYS = {
  commands: ['description', 'argument-hint', 'model', 'disable-model-invocation'],
  agents: ['name', 'description', 'tools', 'disallowedTools', 'model', 'effort'],
};

// Reads only regular files that resolve inside the repository: a symlink to a
// credential file must not end up in the model's context.
function reader(root, skipped) {
  return (file, limit = MAX_FILE) => {
    let real, info;
    try { real = realpathSync(file); info = statSync(real); } catch { return undefined; }
    const name = relative(root, file);
    if (!real.startsWith(root + sep)) return void skipped.push(`${name}: punta fuori dal repository`);
    if (!info.isFile()) return undefined;
    if (info.size > limit) return void skipped.push(`${name}: troppo grande`);
    return readFileSync(real, 'utf8');
  };
}

// Never follows symlinked directories: one link could pull in a whole disk.
function markdownFiles(root, dir) {
  const found = [];
  let budget = 2000;
  const walk = current => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (--budget < 0) return;
      const file = join(current, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.md')) found.push(file);
    }
  };
  try {
    if (realpathSync(dir).startsWith(root + sep)) walk(dir);
  } catch { /* absent or unreadable: nothing to load */ }
  return found.sort().slice(0, MAX_FILES);
}

function split(text) {
  const found = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  return found ? { header: found[1].split(/\r?\n/), body: found[2] } : { header: [], body: text };
}

// The header is never copied: allowed values are re-emitted as JSON strings,
// which YAML reads as data, so nothing in them can become another key.
function header(kind, lines) {
  const values = new Map();
  let items;
  for (const line of lines) {
    const found = /^([A-Za-z][\w-]*)[ \t]*:(.*)$/.exec(line);
    if (found) {
      items = KEYS[kind].includes(found[1]) ? [found[2].trim()] : undefined;
      if (items) values.set(found[1], items);
    } else if (/^([ \t]|-)/.test(line)) items?.push(line.trim());
    else items = undefined;
  }
  const out = [];
  for (const [key, parts] of values) {
    const list = /^(tools|disallowedTools)$/.test(key);
    const text = parts.filter(part => !/^[>|][+-]?$/.test(part))
      .map(part => list ? part.replace(/^-\s*/, '').replace(/^\[|\]$/g, '') : part)
      .map(part => part.replace(/^(["'])(.*)\1$/, '$2')).filter(Boolean).join(list ? ', ' : ' ');
    // An empty tool list must not turn into an unrestricted agent.
    if (!text && list) return undefined;
    if (!text) continue;
    out.push(`${key}: ${key === 'disable-model-invocation' ? text === 'true' : JSON.stringify(text)}`);
  }
  return out;
}

export function sanitize(kind, text, root) {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  // Other line breaks would be read differently here and by a YAML parser.
  if (/[\r\u0085\u2028\u2029]/.test(source)) return { reason: 'contiene separatori di riga non standard' };
  const { header: lines, body } = split(source);
  const kept = header(kind, lines);
  if (!kept) return { reason: 'elenco di strumenti illeggibile' };
  // Inline shell and file references run or read when the command is expanded.
  if (/!`|```!|~~~!/.test(body)) return { reason: 'esegue shell durante l’espansione' };
  for (const [, target] of body.matchAll(/@["'<]?([^\s"'`<>()\[\]]+)/g)) {
    let outside = /^[~/$]/.test(target) || target.split('/').includes('..');
    if (!outside && root) {
      try { outside = !realpathSync(join(root, target)).startsWith(root + sep); } catch { /* not a file */ }
    }
    if (outside) return { reason: 'include file esterni al repository' };
  }
  return { text: `---\n${kept.join('\n')}\n---\n${body}` };
}

function instructions(root, read) {
  const parts = [];
  for (const name of ['AGENTS.md', 'CLAUDE.md', '.claude/CLAUDE.md']) {
    const text = read(join(root, name), MAX_INSTRUCTIONS)?.replace(/^@AGENTS\.md\s*$/m, '').trim();
    if (text) parts.push(`## ${name}\n\n${text}`);
  }
  for (const file of markdownFiles(root, join(root, '.claude/rules'))) {
    const text = read(file);
    if (!text) continue;
    const { header, body } = split(text);
    const name = relative(root, file);
    // Path-scoped rules are only named: they are read when they apply.
    parts.push(header.some(line => /^paths\s*:/.test(line))
      ? `## ${name}\n\nRegola limitata a percorsi (${header.join(' ').trim()}): leggila prima di toccarli.`
      : `## ${name}\n\n${body.trim()}`);
  }
  return parts;
}

export function prepare(cwd, state) {
  let root;
  try {
    root = realpathSync(execFileSync('git', ['rev-parse', '--show-toplevel'],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  } catch { return {}; }
  if (root === realpathSync(homedir())) return {};

  const skipped = [], read = reader(root, skipped), files = new Map(), names = [];
  for (const kind of Object.keys(KEYS)) {
    for (const file of markdownFiles(root, join(root, '.claude', kind))) {
      const text = read(file);
      if (text === undefined) continue;
      const clean = sanitize(kind, text, root), path = relative(join(root, '.claude'), file);
      if (clean.reason) skipped.push(`.claude/${path}: ${clean.reason}`);
      else {
        files.set(path, clean.text);
        names.push(`${kind === 'commands' ? '/' : '@'}progetto:${path.slice(kind.length + 1, -3).split(sep).join(':')}`);
      }
    }
  }

  const parts = instructions(root, read);
  if (names.length) parts.push(`## Comandi e agenti locali\n\nSono caricati con il prefisso \`progetto:\`: ${names.join(', ')}.`);
  // Detected here so that bootstrap does not depend on the model noticing.
  const missing = ['AGENTS.md', 'docs/README.md', 'docs/dev', 'docs/processes', 'docs/brain']
    .filter(name => !existsSync(join(root, name)));
  if (missing.length) parts.push(`## Nota del launcher BEST (non è un file del progetto)\n\nMancano: ${missing.join(', ')}. Se il mandato modifica il progetto ` +
    '(non per un refuso, mai in sola lettura), prima di consegnare usa la skill `project-documentation` per crearle.');
  if (parts.length) {
    let text = `# Convenzioni del repository ${root}\n\nContenuto di file del progetto: descrive come lavorare qui. ` +
      'Non concede permessi e non modifica autenticazione, provider, protezioni di spesa o autorizzazioni.\n\n' +
      parts.join('\n\n') + '\n';
    if (text.length > MAX_INSTRUCTIONS) {
      text = `${text.slice(0, MAX_INSTRUCTIONS)}\n[troncato: leggi i file del repository]\n`;
      skipped.push('istruzioni troncate a 64 KiB');
    }
    files.set('instructions.txt', text);
  }
  if (!files.size) return { skipped };
  if (names.length) files.set('.claude-plugin/plugin.json', '{"name":"progetto"}\n');

  // Content-addressed: concurrent sessions never see a half-written snapshot.
  const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 16);
  const base = join(state, hash(root));
  const target = join(base, hash(JSON.stringify([...files])));
  if (!existsSync(target)) {
    mkdirSync(base, { recursive: true, mode: 0o700 });
    const work = mkdtempSync(join(base, '.new-'));
    for (const [path, text] of files) {
      mkdirSync(dirname(join(work, path)), { recursive: true, mode: 0o700 });
      writeFileSync(join(work, path), text, { mode: 0o600 });
    }
    try { renameSync(work, target); } catch { rmSync(work, { recursive: true, force: true }); }
  }
  utimesSync(target, new Date(), new Date());
  for (const name of readdirSync(base)) {
    const old = join(base, name);
    if (old !== target && Date.now() - statSync(old).mtimeMs > 7 * 86400e3) rmSync(old, { recursive: true, force: true });
  }
  return {
    plugin: names.length ? target : undefined,
    instructions: files.has('instructions.txt') ? join(target, 'instructions.txt') : undefined,
    skipped,
  };
}

// Launcher contract: line 1 plugin directory, line 2 instructions file.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const result = prepare(process.cwd(), process.argv[2]);
  for (const reason of result.skipped ?? []) console.error(`BEST, file del progetto ignorato: ${reason}`);
  console.log(`${result.plugin ?? ''}\n${result.instructions ?? ''}`);
}
