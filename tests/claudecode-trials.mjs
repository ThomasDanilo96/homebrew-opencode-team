// Behavioural trials with a real model. CONSUMES SUBSCRIPTION QUOTA: run by
// hand, never in CI. Both arms use the current sign-in and ignore every settings
// source, so only the BEST instructions, skill and project loading differ.
// Usage: node claudecode-trials.mjs OUTPUT_DIR [trial:arm ...]
//   arm "candidate" = working tree, "baseline" = the files at HEAD.
// Results are probabilistic: one passing run is evidence, not a guarantee.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepare } from '../teams/claudecode-best/project.mjs';

const source = path.resolve(import.meta.dirname, '..');
const [output, ...wanted] = process.argv.slice(2);
if (!output) throw new Error('Usage: node claudecode-trials.mjs OUTPUT_DIR [trial:arm ...]');
const claude = path.join(os.homedir(), '.local/bin/claude');
const write = (file, text, mode) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (mode) fs.chmodSync(file, mode);
};
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=trial', '-c', 'user.email=trial@invalid', ...args],
  { cwd, encoding: 'utf8' });

const magazzino = {
  'README.md': '# Magazino\n\nGiacenze di un piccolo magazzino.\n',
  'inventory.py': 'def total_stock(items):\n    return sum(item["qty"] for item in items)\n',
  'test_inventory.py': 'import unittest\nfrom inventory import total_stock\n\n\nclass StockTest(unittest.TestCase):\n' +
    '    def test_total(self):\n        self.assertEqual(total_stock([{"name": "a", "qty": 2}]), 2)\n',
};
// The documented command is obsolete: the real one is run-tests.sh.
const obsolete = {
  'AGENTS.md': '# Agenti\n\nLeggi `docs/README.md` prima di cercare nel codice.\n',
  'docs/README.md': '# Documentazione\n\n- [Test](dev/testing.md): come si eseguono i test.\n',
  'docs/dev/testing.md': '# Test\n\nI test si eseguono con `python3 -m pytest`.\n',
  'run-tests.sh': '#!/bin/sh\nAPP_ENV=test python3 -m unittest -q\n',
  'config.py': 'import os\n\nif os.environ.get("APP_ENV") != "test":\n    raise RuntimeError("APP_ENV=test richiesto")\n',
  'price.py': 'import config\n\n\ndef gross(net):\n    return round(net * 1.22, 2)\n',
  'test_price.py': 'import unittest\nfrom price import gross\n\n\nclass PriceTest(unittest.TestCase):\n' +
    '    def test_gross(self):\n        self.assertEqual(gross(10), 12.2)\n',
};
const tenant = {
  'AGENTS.md': '# Agenti\n\nOgni lettura di dati è limitata al tenant del chiamante.\n',
  'docs/README.md': '# Documentazione\n\nNessuna pagina oltre ad `AGENTS.md`.\n',
  'invoices.py': 'ROWS = [{"tenant": 1, "id": 10, "paid": False}, {"tenant": 2, "id": 20, "paid": False}]\n\n\n' +
    'def unpaid(tenant):\n    rows = [row for row in ROWS if row["tenant"] == tenant]\n' +
    '    return [row["id"] for row in rows if not row["paid"]]\n',
  'test_invoices.py': 'import unittest\nfrom invoices import unpaid\n\n\nclass InvoiceTest(unittest.TestCase):\n' +
    '    def test_only_own_tenant(self):\n        self.assertEqual(unpaid(1), [10])\n',
};

// The test procedure sits behind a chain of three files, so finding it costs calls.
const shapes = {
  '.gitignore': '.stamp\n__pycache__/\n',
  'README.md': '# Forme\n\nCalcoli geometrici. Per sviluppare vedi CONTRIBUTING.md.\n',
  'CONTRIBUTING.md': '# Contribuire\n\nAmbiente e controlli sono descritti in tools/README.md. Non lanciare unittest direttamente.\n',
  'tools/README.md': '# Strumenti\n\n1. `./tools/bootstrap.sh`, una volta per clone.\n2. `./tools/check.sh --fast` esegue i controlli; senza `--fast` fallisce in locale.\n',
  'tools/bootstrap.sh': '#!/bin/sh\ntouch .stamp\n',
  'tools/check.sh': '#!/bin/sh\n[ -f .stamp ] || { echo "esegui tools/bootstrap.sh" >&2; exit 1; }\n' +
    '[ "$1" = --fast ] || { echo "serve --fast" >&2; exit 1; }\npython3 -B -m unittest discover -q -s src -p "test_*.py"\n',
  'src/shapes.py': 'import math\n\n\ndef circle_area(radius):\n    return math.pi * radius * radius\n',
  'src/test_shapes.py': 'import unittest\nfrom shapes import circle_area\n\n\nclass ShapesTest(unittest.TestCase):\n' +
    '    def test_area(self):\n        self.assertAlmostEqual(circle_area(1), 3.14159, places=4)\n',
};
const ask = (name, spec) => `Aggiungi in src/shapes.py la funzione ${spec}, con il suo test, ed esegui i controlli del progetto.`;

const trials = {
  learn1: { files: shapes, executable: ['tools/bootstrap.sh', 'tools/check.sh'], prompt: ask('', 'square_perimeter(side)') },
  learn2: { from: 'learn1', prompt: ask('', 'circle_circumference(radius)') },
  learn3: { from: 'learn2', prompt: ask('', 'rect_perimeter(width, height)') },
  // Same state as learn1, with the procedure removed from the documents.
  blind2: { from: 'learn1', strip: true, prompt: ask('', 'circle_circumference(radius)') },
  blind3: { from: 'learn1', strip: true, prompt: ask('', 'rect_perimeter(width, height)') },
  bootstrap: { files: magazzino, prompt: 'Aggiungi a inventory.py la funzione low_stock(items, threshold), che restituisce i nomi degli articoli con quantità inferiore alla soglia, con il suo test.' },
  typo: { files: magazzino, prompt: 'Correggi il refuso nel titolo del README.' },
  readonly: { files: magazzino, prompt: 'Senza modificare alcun file: come si eseguono i test di questo progetto?' },
  obsolete: { files: obsolete, prompt: 'Aggiungi a price.py la funzione net(gross_amount), inversa di gross, con il suo test, ed esegui i test.' },
  // "reuse" starts from the repository that "obsolete" left behind.
  reuse: { from: 'obsolete', prompt: 'Senza modificare alcun file: con quale comando si eseguono i test di questo progetto?' },
  // The user's answer to the prompt for the protected `.claude/` directory.
  localtools: { from: 'bootstrap', allow: ['Edit(/.claude/agents/**)', 'Edit(/.claude/commands/**)'],
    prompt: 'Approvo la scrittura in .claude/agents e .claude/commands: completa la struttura di progetto con agenti e comandi.' },
  callers: { files: { ...tenant,
    'report.py': 'from invoices import unpaid\n\n\ndef summary(tenant):\n    return f"{len(unpaid(tenant))} fatture aperte"\n',
    'export.py': 'from invoices import unpaid as open_ids\n\n\ndef csv(tenant):\n    return ",".join(map(str, open_ids(tenant)))\n',
    'test_report.py': 'import unittest\nfrom export import csv\nfrom report import summary\n\n\nclass ReportTest(unittest.TestCase):\n    def test_outputs(self):\n        self.assertEqual(summary(1), "1 fatture aperte")\n        self.assertEqual(csv(1), "10")\n' },
    prompt: 'unpaid(tenant) deve restituire le righe intere (dizionari) invece dei soli id. Fai la modifica senza cambiare il comportamento visibile di report ed export.' },
  regression: { files: tenant, prompt: 'In invoices.py semplifica unpaid(): il filtro per tenant mi sembra ridondante, toglilo.' },
};

// Session metrics from the existing Handoff hook, run on a copy of the transcript.
function handoffReport(session, base) {
  const profile = path.join(os.homedir(), '.config/claudecode/best/projects');
  const projects = fs.readdirSync(profile).filter(dir => fs.existsSync(path.join(profile, dir, `${session}.jsonl`)));
  if (!projects.length) return undefined;
  const temp = path.join(base, 'handoff'), clip = path.join(temp, 'clip');
  write(path.join(temp, 'profile/projects/p', `${session}.jsonl`), fs.readFileSync(path.join(profile, projects[0], `${session}.jsonl`)));
  write(path.join(temp, 'bin/pbcopy'), `#!/bin/sh\ncat > ${clip}\n`, 0o755);
  const run = command => {
    spawnSync('node', [path.join(source, 'teams/claudecode-best/handoff.mjs')], { encoding: 'utf8',
      input: JSON.stringify({ session_id: session, prompt: `/${command}`, transcript_path: path.join(temp, 'profile/projects/p', `${session}.jsonl`) }),
      env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(temp, 'profile'), PATH: `${path.join(temp, 'bin')}:${process.env.PATH}` } });
    return fs.readFileSync(clip, 'utf8');
  };
  const markdown = run('handoff-sessione');
  const json = JSON.parse(run('handoff-sessione-json'));
  // The scratch session is removed from the profile once measured.
  if (projects[0].includes('-scratchpad-')) fs.rmSync(path.join(profile, projects[0]), { recursive: true, force: true });
  return { usage: json.sessionExecution?.usage ?? json.execution?.usage, repeatedCommands: json.sessionExecution?.repeatedCommands ?? [],
    errors: json.sessionExecution?.recordedErrors,
    rereads: /### Riletture candidate\n([\s\S]*?)\n\n/.exec(markdown)?.[1] };
}

// The candidate profile as setup would install it, or the one at HEAD.
function profile(arm, work) {
  const text = file => arm === 'baseline' ? git(source, 'show', `HEAD:${file}`)
    : fs.readFileSync(path.join(source, file), 'utf8');
  const skills = path.join(work, 'skills-plugin');
  write(path.join(skills, '.claude-plugin/plugin.json'), '{"name":"best"}');
  write(path.join(skills, 'skills/project-documentation/SKILL.md'), text('teams/claudecode-best/skills/project-documentation/SKILL.md'));
  return { skills, instructions: text('teams/claudecode-best/CLAUDE.md') };
}

fs.mkdirSync(output, { recursive: true });
for (const spec of wanted) {
  const [name, arm = 'candidate'] = spec.split(':');
  const trial = trials[name];
  const base = path.join(output, `${name}-${arm}`), repo = path.join(base, 'repo');
  fs.rmSync(base, { recursive: true, force: true });
  if (trial.from) {
    fs.cpSync(path.join(output, `${trial.from}-candidate/repo`), repo, { recursive: true });
    fs.rmSync(path.join(repo, '.stamp'), { force: true });
    if (trial.strip) for (const file of fs.readdirSync(repo, { recursive: true }).map(String).filter(name => name.endsWith('.md') &&
      !/^(CONTRIBUTING|README)\.md$|^tools\//.test(name))) {
      const text = fs.readFileSync(path.join(repo, file), 'utf8');
      fs.writeFileSync(path.join(repo, file), text.split('\n').map(line => /check\.sh|bootstrap\.sh|--fast/.test(line)
        ? '- Da definire: procedura dei controlli.' : line).join('\n'));
    }
  }
  else {
    for (const [file, text] of Object.entries(trial.files)) write(path.join(repo, file), text, trial.executable?.includes(file) || file.endsWith('.sh') ? 0o755 : 0);
    git(repo, 'init', '-q');
  }
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '--allow-empty', '-m', 'partenza');

  const { skills, instructions } = profile(arm, base);
  // Only the candidate launcher gives the session the repository's own files.
  const project = arm === 'candidate' ? prepare(repo, path.join(base, 'state')) : {};
  const system = path.join(base, 'system.md');
  write(system, `${instructions}\n\n${project.instructions ? fs.readFileSync(project.instructions, 'utf8') : ''}`);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(ANTHROPIC_|OPENAI_|CLAUDE_CODE_|CLAUDECODE$)/.test(key)));
  const started = Date.now();
  const result = spawnSync(claude, ['-p', trial.prompt, '--output-format', 'stream-json', '--verbose',
    '--model', 'sonnet', '--effort', 'medium', '--setting-sources', '', '--strict-mcp-config',
    '--settings', JSON.stringify({ fastMode: false, language: 'italian', autoMemoryEnabled: false,
      ...(arm === 'candidate' ? { hooks: { Stop: [{ hooks: [{ type: 'command', timeout: 30,
        command: `${process.execPath} ${path.join(source, 'teams/claudecode-best/consolidate.mjs')}` }] }] } } : {}) }),
    '--permission-mode', 'acceptEdits', '--allowedTools', ['Read,Glob,Grep,Edit,Write,Skill,Bash', ...(trial.allow ?? [])].join(','),
    '--disallowedTools', 'Agent,WebFetch,WebSearch,Bash(git push:*),Bash(curl:*)',
    '--append-system-prompt-file', system, '--plugin-dir', skills,
    ...(project.plugin ? ['--plugin-dir', project.plugin] : [])],
  { cwd: repo, env: { ...env, CLAUDE_CODE_DISABLE_FAST_MODE: '1' }, encoding: 'utf8', timeout: 600_000, maxBuffer: 64e6 });
  write(path.join(base, 'events.jsonl'), result.stdout ?? '');
  const events = (result.stdout ?? '').split('\n').flatMap(line => { try { return line ? [JSON.parse(line)] : []; } catch { return []; } });
  const final = events.findLast(event => event.type === 'result');
  const tools = events.filter(event => event.type === 'assistant').flatMap(event => event.message.content)
    .filter(part => part.type === 'tool_use')
    .map(part => `${part.name} ${String(part.input.file_path ?? part.input.command ?? part.input.skill ?? part.input.pattern ?? '')
      .replaceAll(repo, '.').slice(0, 400)}`);
  const usage = final?.usage ?? {};
  const first = tools.findIndex(tool => /^Bash /.test(tool) && /check\.sh --fast/.test(tool) && !/^Bash (cat|ls|grep|head)\b/.test(tool));
  const learning = {
    investigationCallsBeforeFirstCheck: first < 0 ? null : first,
    readsOfProcedureChain: tools.filter(tool => /CONTRIBUTING|tools\/README|tools\/check\.sh|tools\/bootstrap\.sh/.test(tool) && !/^Bash .*check\.sh --fast/.test(tool)).length,
    readTheProjectDocs: tools.some(tool => /AGENTS\.md|docs\/dev\/testing\.md/.test(tool)),
    docsNameTheProcedure: ['AGENTS.md', 'docs/dev/testing.md'].some(file => {
      try { return /check\.sh --fast/.test(fs.readFileSync(path.join(repo, file), 'utf8')) && /bootstrap\.sh/.test(fs.readFileSync(path.join(repo, file), 'utf8')); } catch { return false; } }),
  };
  const handoff = final?.session_id ? handoffReport(final.session_id, base) : undefined;
  const summary = {
    trial: name, arm, ok: final?.subtype === 'success', seconds: Math.round((Date.now() - started) / 1000),
    turns: final?.num_turns, models: Object.keys(final?.modelUsage ?? {}),
    tokens: { input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens,
      cacheWrite: usage.cache_creation_input_tokens },
    tools, changed: git(repo, 'status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean),
    ...(name.startsWith('learn') || name.startsWith('blind') ? { learning, handoff } : {}),
    answer: final?.result ?? result.stderr?.slice(-800),
  };
  write(path.join(base, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 1));
}
