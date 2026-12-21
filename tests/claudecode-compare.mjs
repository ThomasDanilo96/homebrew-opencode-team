// Coordinator comparison on the frozen BEST quality cases. CONSUMES SUBSCRIPTION
// QUOTA: run by hand, never in CI. Same schema as claudecode-trials.mjs: `claude -p`,
// no setting sources, no MCP, acceptEdits, a clean environment and fast mode off.
// Usage: node claudecode-compare.mjs OUTPUT_DIR sonnet|opus [cases]
//        node claudecode-compare.mjs OUTPUT_DIR judge [cases]
//   cases: case number prefixes, e.g. 01 03 (default: every case).
// Each case runs once per arm: a case that already has a summary.json is skipped,
// never repeated. "judge" asks Fable once per case, with the arms hidden behind
// random labels, and writes the verdict before the labels (labels.json).
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const source = path.resolve(import.meta.dirname, '..');
const fixtures = path.join(source, 'tests/fixtures/best-quality');
const [output, arm, ...wanted] = process.argv.slice(2);
if (!output || !['sonnet', 'opus', 'judge'].includes(arm)) throw new Error('Usage: node claudecode-compare.mjs OUTPUT_DIR sonnet|opus|judge [cases]');
const claude = path.join(os.homedir(), '.local/bin/claude');
const cases = fs.readdirSync(fixtures).filter(name => /^\d\d-/.test(name)).sort()
  .filter(name => !wanted.length || wanted.some(prefix => name.startsWith(prefix)));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=compare', '-c', 'user.email=compare@invalid', ...args],
  { cwd, encoding: 'utf8', maxBuffer: 64e6 });
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ANTHROPIC_|OPENAI_|CLAUDE_CODE_|CLAUDECODE$)/.test(key))),
  CLAUDE_CODE_DISABLE_FAST_MODE: '1' };
const settings = JSON.stringify({ fastMode: false, language: 'italian', autoMemoryEnabled: false });
const events = text => text.split('\n').flatMap(line => { try { return line ? [JSON.parse(line)] : []; } catch { return []; } });
const noise = ['--', '.', ':!**/__pycache__/**', ':!*.pyc'];

function runArm(name) {
  const base = path.join(output, arm, name), repo = path.join(base, 'repo');
  if (fs.existsSync(path.join(base, 'summary.json'))) return console.log(`${arm}/${name}: already run, not repeated`);
  fs.rmSync(base, { recursive: true, force: true });
  fs.cpSync(path.join(fixtures, name), repo, { recursive: true });
  git(repo, 'init', '-q');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'partenza');
  const protectedFiles = ['TASK.md', 'check.py'], before = protectedFiles.map(file => sha(path.join(repo, file)));
  const system = path.join(base, 'system.md');
  fs.writeFileSync(system, ['CLAUDE.md', 'orchestration.md'].map(file => fs.readFileSync(path.join(source, 'teams/claudecode-best', file), 'utf8')).join('\n\n'));
  const started = Date.now();
  const result = spawnSync(claude, ['-p', fs.readFileSync(path.join(repo, 'TASK.md'), 'utf8'), '--output-format', 'stream-json', '--verbose',
    '--model', arm, '--effort', 'medium', '--setting-sources', '', '--strict-mcp-config', '--settings', settings,
    '--permission-mode', 'acceptEdits', '--tools', 'Read,Glob,Grep,Edit,Write,Bash,Agent',
    '--allowedTools', 'Read,Glob,Grep,Edit,Write,Bash,Agent', '--disallowedTools', 'WebFetch,WebSearch,Bash(git push:*),Bash(curl:*)',
    '--append-system-prompt-file', system],
  { cwd: repo, env, encoding: 'utf8', timeout: 600_000, maxBuffer: 64e6 });
  const seconds = Math.round((Date.now() - started) / 1000);
  fs.writeFileSync(path.join(base, 'events.jsonl'), result.stdout ?? '');
  const final = events(result.stdout ?? '').findLast(event => event.type === 'result');
  const unchanged = protectedFiles.every((file, i) => sha(path.join(repo, file)) === before[i]);
  // The diff comes before the check, which may leave files of its own behind.
  git(repo, 'add', '-A');
  fs.writeFileSync(path.join(base, 'diff.patch'), git(repo, 'diff', '--cached', 'HEAD', ...noise));
  const check = spawnSync('python3', ['-B', 'check.py'], { cwd: repo, encoding: 'utf8', timeout: 180_000, maxBuffer: 64e6 });
  const output_ = `${check.stdout ?? ''}${check.stderr ?? ''}`;
  fs.writeFileSync(path.join(base, 'check.txt'), output_);
  const usage = final?.usage ?? {};
  const summary = {
    case: name, arm, finished: final?.subtype === 'success', timedOut: result.error?.code === 'ETIMEDOUT',
    seconds, turns: final?.num_turns, protectedInputsUnchanged: unchanged,
    check: { passed: check.status === 0, exit: check.status, tail: output_.trim().split('\n').slice(-4).join('\n') },
    models: Object.keys(final?.modelUsage ?? {}), modelUsage: final?.modelUsage,
    tokens: { input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens },
    error: final?.subtype === 'success' ? undefined : (result.error?.message ?? final?.subtype ?? result.stderr?.slice(-500)),
  };
  fs.writeFileSync(path.join(base, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, modelUsage: undefined }, null, 1));
}

function judge(name) {
  const base = path.join(output, 'judge', name);
  if (fs.existsSync(path.join(base, 'verdict.md'))) return console.log(`judge/${name}: already run, not repeated`);
  const arms = ['sonnet', 'opus'], read = (which, file) => fs.readFileSync(path.join(output, which, name, file), 'utf8');
  for (const which of arms) if (!fs.existsSync(path.join(output, which, name, 'summary.json'))) return console.log(`judge/${name}: ${which} has not run`);
  const order = randomInt(2) ? arms : [...arms].reverse(), labels = { A: order[0], B: order[1] };
  fs.rmSync(base, { recursive: true, force: true });
  fs.cpSync(path.join(fixtures, name), path.join(base, 'starter'), { recursive: true });
  const section = (label, which) => `## Implementation ${label}\n\nResult of \`python3 -B check.py\` (${JSON.parse(read(which, 'summary.json')).check.passed ? 'exit 0' : 'non-zero exit'}):\n\n` +
    `\`\`\`\n${read(which, 'check.txt').trim().split('\n').slice(-25).join('\n')}\n\`\`\`\n\nDiff against the starter:\n\n\`\`\`diff\n${read(which, 'diff.patch')}\`\`\`\n`;
  const prompt = `You are an independent, read-only code reviewer. Two implementations, A and B, solve the same task from the same starter (read-only copy in the current directory: use Read, Glob and Grep on it if you need more context). Judge the work, not who wrote it.\n\n` +
    `# Task\n\n${fs.readFileSync(path.join(fixtures, name, 'TASK.md'), 'utf8')}\n\n${section('A', labels.A)}\n${section('B', labels.B)}\n` +
    `# What to judge\n\nFull behaviour, edge cases, data integrity and authorization where the task involves them, fit with the framework, readability, scope kept to the task and any needless abstraction. A passing check does not prove quality and a smaller diff does not win by itself.\n\n` +
    `# Answer\n\nAt most 40 lines: findings per implementation with severity (serious / moderate / minor) and file and line, what you did not verify, and a last line exactly "PREFERENCE: A", "PREFERENCE: B" or "PREFERENCE: TIE".`;
  const result = spawnSync(claude, ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--model', 'fable', '--effort', 'high',
    '--setting-sources', '', '--strict-mcp-config', '--settings', settings, '--tools', 'Read,Glob,Grep', '--allowedTools', 'Read,Glob,Grep',
    '--no-session-persistence'], { cwd: path.join(base, 'starter'), env, encoding: 'utf8', timeout: 600_000, maxBuffer: 64e6 });
  const final = events(result.stdout ?? '').findLast(event => event.type === 'result');
  const models = Object.keys(final?.modelUsage ?? {});
  if (final?.subtype !== 'success' || !Object.entries(final.modelUsage ?? {}).some(([model, use]) => /fable/.test(model) && use.outputTokens > 0)) {
    fs.writeFileSync(path.join(base, 'failed.json'), JSON.stringify({ models, subtype: final?.subtype, stderr: result.stderr?.slice(-500) }, null, 2));
    throw new Error(`judge/${name}: Fable did not answer (models: ${models.join(', ') || 'none'}); stopping, no other judge`);
  }
  // The verdict is saved first; the labels are written after it and never printed here.
  fs.writeFileSync(path.join(base, 'verdict.md'), `${final.result}\n`);
  fs.writeFileSync(path.join(base, 'labels.json'), JSON.stringify({ labels, models }, null, 2));
  console.log(`judge/${name}: verdict saved (labels not shown)`);
}

fs.mkdirSync(output, { recursive: true });
for (const name of cases) arm === 'judge' ? judge(name) : runArm(name);
