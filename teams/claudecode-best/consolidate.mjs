#!/usr/bin/env node
// Stop hook: when a session changed files and ran a verification command that
// the project's documents never mention, ask for it to be written down, at most
// once per session.
// Reads the transcript and the documents only. Never loops: the continuation
// it causes carries stop_hook_active, and read-only sessions have no edits.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Commands that verify or build; the matched fragment is what documents must name.
export const VERIFY = new RegExp([
  // The keyword is a whole word of the file name: `ci` in `policies` or `check` in `checkout` is not one.
  String.raw`(?:\.{0,2}/)?[\w./-]*?(?<![a-z])(?:check|tests?|lint|verify|build|ci)(?![a-z])[\w.-]*\.(?:sh|py|mjs|js|rb)\b`,
  String.raw`\b(?:pytest|unittest|tox|nox|ruff|rspec|phpunit)\b`,
  String.raw`\b(?:npm|yarn|pnpm|bun)(?: run)? (?:test|build|lint)\b`,
  String.raw`\b(?:cargo|go|mvn|gradle|dotnet) (?:test|build)\b`,
  String.raw`(?<=(?:^|[;&|(])\s*)make(?: [\w-]+)?`, // a command, not the word in a sentence
].join('|'), 'g');
// Writes made through the shell: redirections, sed -i and tee are read from the
// code only; scripted writes (a heredoc running Python) from the whole command.
const REDIRECT = /(?:^|[^>&\d])>>?\s*(?!\/dev\/)[\w./~$"'-]|\bsed\s+-i|\btee\b/;
const SCRIPT_WRITE = /write_text|open\([^)]*['"][wa]/;
// The command without heredoc bodies, quoted text and comments: what the shell runs.
const code = command => command
  .replace(/(<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?\n\s*\3(?=\s|$)/g, '$1')
  // One left-to-right pass: a quote inside a comment goes with the comment, a # inside quotes stays quoted.
  .replace(/'[^']*'|"(?:[^"\\]|\\.)*"|(^|\s)#.*$/gm, (match, lead) => lead ?? match[0] + match[0]);
const EDITS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

const records = text => text.split('\n').flatMap(line => { try { const entry = JSON.parse(line); return entry ? [entry] : []; } catch { return []; } });

// Only the turn that just ended counts: edits and runs of earlier prompts were
// already answered, and must not raise the same reminder again.
const isPrompt = entry => entry.type === 'user' && !entry.isSidechain && !entry.isMeta && (typeof entry.message?.content === 'string' ||
  (Array.isArray(entry.message?.content) && entry.message.content.some(part => part?.type === 'text')));

export function verifiedCommands(transcript, root) {
  const calls = new Map(), succeeded = new Set();
  let edited = false;
  const all = records(transcript);
  for (const entry of all.slice(all.findLastIndex(isPrompt) + 1)) {
    if (entry.isSidechain || !Array.isArray(entry.message?.content)) continue;
    for (const part of entry.message.content) {
      if (part?.type === 'tool_use') calls.set(part.id, part);
      if (part?.type === 'tool_result' && !part.is_error) succeeded.add(part.tool_use_id);
    }
  }
  const found = new Set();
  for (const [id, call] of calls) {
    if (!succeeded.has(id)) continue; // no result, or a failed one: it did not happen
    const path = call.input?.file_path ?? call.input?.notebook_path;
    if (EDITS.has(call.name) && path && !relative(root, path).startsWith('..')) edited = true;
    if (call.name !== 'Bash') continue;
    const raw = String(call.input?.command ?? ''), script = code(raw);
    if (REDIRECT.test(script) || SCRIPT_WRITE.test(raw)) edited = true;
    // The result of a background run only says that it started.
    if (call.input?.run_in_background) continue;
    // `a || b` does not say which of the two ran or failed: it proves nothing.
    if (script.includes('||')) continue;
    // Output of cat, grep or echo is not a run of the command it prints.
    for (const segment of script.split(/&&|;|\n/)) {
      if (/^\s*(?:cat|grep|rg|echo|printf|ls|head|tail|sed|git|touch)\b/.test(segment)) continue;
      for (const [fragment] of segment.matchAll(VERIFY)) {
        const name = fragment.replace(/^\.\//, '').trim();
        // A script that is not in this repository (a fixture, another project) is not its procedure.
        if (/\.\w+$/.test(name) && !existsSync(join(root, name))) continue;
        found.add(name);
      }
    }
  }
  return edited ? [...found] : [];
}

export function documented(root) {
  let text = '';
  const add = file => { try { if (statSync(file).size < 200_000) text += `\n${readFileSync(file, 'utf8')}`; } catch { /* absent */ } };
  for (const name of ['AGENTS.md', 'CLAUDE.md']) add(join(root, name));
  const walk = dir => { try { for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) walk(join(dir, entry.name)); else if (entry.name.endsWith('.md')) add(join(dir, entry.name)); } } catch { /* absent */ } };
  walk(join(root, 'docs'));
  return text.replaceAll('./', '');
}

const LEAD = 'Hai eseguito con successo, e la documentazione del progetto non cita: ';
// The record Claude Code writes when this hook blocks a stop; the same words in a
// tool result, an answer or a prompt are only a quotation.
const reminded = transcript => records(transcript).some(({ type, isSidechain, attachment }) => type === 'attachment' && !isSidechain &&
  attachment?.type === 'hook_blocking_error' && attachment.hookEvent === 'Stop' &&
  String(attachment.blockingError?.blockingError).startsWith(LEAD));

export function reminder(transcript, root) {
  if (reminded(transcript)) return '';
  const known = documented(root);
  const missing = verifiedCommands(transcript, root).filter(fragment => !known.includes(fragment));
  return missing.length ? LEAD +
    `${missing.slice(0, 5).map(fragment => `\`${fragment}\``).join(', ')}. Scrivi ora come si esegue, con i prerequisiti che hai trovato ` +
    '(in `docs/dev/testing.md`, `setup.md` o `AGENTS.md`, dove il progetto li tiene), poi concludi. ' +
    'Documenta il comando riutilizzabile (esecutore e prerequisiti), non un elenco dei file eseguiti: se quello generale è già scritto, non aggiungere nulla. ' +
    'Se il mandato vieta di toccare i documenti, non farlo e dillo in una riga.' : '';
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  // A failure here must never keep the session from ending.
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    if (input.stop_hook_active || !existsSync(input.transcript_path)) process.exit(0);
    const root = realpathSync(execFileSync('git', ['rev-parse', '--show-toplevel'],
      { cwd: input.cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
    const reason = reminder(readFileSync(input.transcript_path, 'utf8'), root);
    if (reason) process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  } catch { /* not a Git project, or unreadable transcript */ }
}
