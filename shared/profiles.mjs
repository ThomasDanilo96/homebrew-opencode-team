import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { readQuotaState, updateQuotaState } from './best-quota.mjs';

const packageRoot = path.resolve(import.meta.dirname, '..');
const packageMarker = path.join(packageRoot, '.requires-session-guard');
const packaged = fs.existsSync(packageMarker);
const cellarRack = path.dirname(path.dirname(packageRoot));
const quotaAsset = 'shared/best-quota-plugin';
const skillsAsset = 'shared/skills';
// Native CLI defaults, not an overlay: values saved by the TUI take precedence.
const bestCliDefaults = {
  theme: { name: 'github' },
  session: { verbosity: 'high' },
  prompt: { image_preview: true, paste: 'compact' },
  scroll: { acceleration: true, speed: 3 },
  tabs: { scope: 'cwd', mode: 'on', indicators: 'status', layout: 'horizontal' },
  diffs: { wrap: 'word', source: 'working', tree: true, view: 'split', single: false },
  attention: { notifications: true, sound: false },
  animations: true,
  cursor: { style: 'block', blinking: true },
  mouse: true,
  leader: { timeout: 2000 },
  keybinds: {
    'diff.open': '<leader>d',
    'session.tab.next_unread': '<leader>j',
    'session.toggle.exploration_grouping': '<leader>z',
    'session.toggle.thinking': '<leader>shift+t',
  },
};
const profiles = ['best', 'free'];
const home = process.env.HOME;
if (!home) throw new Error('HOME is required');
const teamHome = process.env.OPENCODE_TEAM_HOME;
const roots = Object.fromEntries(['config', 'data', 'state', 'cache'].map((kind) => [kind,
  path.resolve(teamHome ? path.join(teamHome, kind) : path.join(home,
    { config: '.config', data: '.local/share', state: '.local/state', cache: '.cache' }[kind], 'opencode-team'))]));
const dependencyRoot = path.resolve(process.env.OPENCODE_TEAM_DEPENDENCY_ROOT || path.join(roots.data, 'dependencies'));
const eccPin = fs.readFileSync(path.join(packageRoot, 'shared/ecc.lock'), 'utf8').trim();
const legacySerena = path.join(roots.data, 'bin/serena');
const serenaBin = !process.env.OPENCODE_TEAM_DEPENDENCY_ROOT && fs.existsSync(legacySerena)
  ? legacySerena : path.join(dependencyRoot, 'bin/serena');
const eccSource = path.resolve(process.env.OPENCODE_TEAM_ECC_SOURCE || path.join(dependencyRoot, `ecc-${eccPin}`));
// Verified FREE catalog (models.dev cost 0, tool calling proven 2026-11-19).
// Excluded: glm-5.3-flash-free and minimax-m3.1-flash-free (deprecated),
// inkling-2-small-free (region/training restrictions).
const freeCatalog = {
  'deepseek-v4.1-flash-free': { context: 200000, output: 32000 },
  'beam-free': { context: 1048576, output: 131072 },
  'mimo-v2.6-flash-free': { context: 128000, output: 8192 },
  'big-pickle': { context: 200000, output: 32000 },
  'flint-40b-free': { context: 262144, output: 65536 },
  'iceman-free': { context: 262144, output: 131072 },
  'longcat-2.5-free': { context: 1000000, output: 262144 },
  'nemotron-3.5-lightning-free': { context: 262144, output: 262144 },
  'nemotron-3.5-super-vl-free': { context: 1048576, output: 131072 },
};
// Role assignment: Build/Plan/Reviewer coordinate and review with the strong
// zero-retention coordinator, Explore reads with the large-context model,
// General and the maintenance roles reuse the proven helper.
const freeID = 'deepseek-v4.1-flash-free';
const freeModel = `team-free/${freeID}`;
const freeExploreModel = 'team-free/beam-free';
const freeAuxModel = 'team-free/mimo-v2.6-flash-free';
const configFile = (profile) => path.join(roots.config, profile, 'opencode.jsonc');
const instructionFile = (profile) => path.join(roots.config, profile, 'v2/AGENTS.md');
const sharedRulesFile = path.resolve(process.env.OPENCODE_TEAM_RULES_FILE || path.join(home, '.config/opencode/AGENTS.md'));
const reportFiles = ['package.json', 'tui.js', 'report.mjs', 'server.js'];
const reportFile = (profile, file) => path.join(roots.config, profile,
  'v2/plugins/opencode-team.session-report', file);
const managed = profiles.flatMap((p) => [configFile(p), instructionFile(p),
  ...reportFiles.map((file) => reportFile(p, file))]);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const fail = (message) => { throw new Error(message); };
// Only exact dispatcher-backed legacy labels are eligible, never retired by setup.
// best-retention has a separate lifecycle and is deliberately excluded.
const LEGACY_NAMESPACE = 'it.danilodantoni.opencode-team.';
const LEGACY_RETIRE_LABELS = [
  'best-tool-output-gc', 'host-storage-gc', 'openai-retention',
  'playwright-gc', 'runtime-gc', 'version-check',
].map((task) => `${LEGACY_NAMESPACE}${task}`);
const PRODUCT_BINARY = '/opt/homebrew/bin/opencode-team';
const PRODUCT_SUBCOMMAND = 'maintenance';
// Parse a plist via the native plutil tool (macOS). Returns the decoded JSON.
function parsePlist(plist) {
  const result = spawnSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8' });
  if (result.error || result.status !== 0) fail(`Refusing unparseable plist: ${plist}`);
  try { return JSON.parse(result.stdout); } catch (error) { fail(`Refusing plist with invalid JSON: ${plist}`); }
}
function legacyArchivePath(label) {
  return path.join(roots.state, 'legacy-archive', `${label}.plist`);
}
// True if the login HOME matches $HOME (launchd GUI domain). On mismatch, status
// logs a notice and returns false (caller returns); retire fails.
function legacyHomeGuard(statusOnly) {
  const ok = path.resolve(home) === path.resolve(os.userInfo().homedir);
  if (ok) return true;
  if (statusOnly) { console.log('Legacy status: custom HOME/root; real LaunchAgents not addressed.'); return false; }
  fail('Legacy retire requires the login user HOME; custom HOME/root cannot address the real launchd GUI domain.');
}
function readLegacyReceipt(receiptFile, uid) {
  if (!fs.existsSync(receiptFile)) return {};
  safe(receiptFile);
  const stat = fs.statSync(receiptFile);
  if (stat.uid !== uid || stat.nlink !== 1 || (stat.mode & 0o022)) fail(`Refusing unsafe legacy receipt: ${receiptFile}`);
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(receiptFile, 'utf8')); } catch (error) { fail('Invalid legacy receipt'); }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) fail('Invalid legacy receipt');
  for (const label of Object.keys(parsed)) {
    if (!LEGACY_RETIRE_LABELS.includes(label)) fail('Invalid legacy receipt');
    const entry = parsed[label];
    if (!entry || typeof entry !== 'object' || typeof entry.retired !== 'boolean') fail('Invalid legacy receipt');
    if (entry.archive !== legacyArchivePath(label)) fail('Invalid legacy receipt');
    if (typeof entry.hash !== 'string' || !/^[0-9a-f]{64}$/.test(entry.hash)) fail('Invalid legacy receipt');
    const expected = [PRODUCT_BINARY, PRODUCT_SUBCOMMAND, label.slice(LEGACY_NAMESPACE.length)];
    if (!Array.isArray(entry.argv) || entry.argv.length !== 3 || entry.argv.some((arg, i) => arg !== expected[i])) fail('Invalid legacy receipt');
  }
  return parsed;
}
function legacyLaunchState(label, uid) {
  const result = spawnSync('/bin/launchctl', ['print', `gui/${uid}/${label}`], { encoding: 'utf8', timeout: 15000 });
  if (result.error || (result.status !== 0 && !(result.status === 113 && /Could not find service/.test(result.stderr)))) fail(`launchctl print failed: ${result.error?.message || result.stderr || result.status}`);
  return { loaded: result.status === 0, output: result.stdout };
}
function legacyStatus() {
  if (process.platform !== 'darwin') { console.log('Legacy cleanup: macOS only.'); return; }
  if (!legacyHomeGuard(true)) return;
  const uid = process.getuid();
  const launchAgents = path.join(home, 'Library/LaunchAgents');
  let valid = 0;
  let retired = 0;
  const lines = [];
  let receipt;
  try { receipt = readLegacyReceipt(path.join(roots.state, 'legacy-receipt.json'), uid); }
  catch (error) { lines.push(`  receipt: invalid (${error.message})`); receipt = {}; }
  for (const label of LEGACY_RETIRE_LABELS) {
    const plist = path.join(launchAgents, `${label}.plist`);
    try {
      const { loaded } = legacyLaunchState(label, uid);
      safe(plist);
      if (!fs.existsSync(plist)) {
        lines.push(`  ${label}: absent, ${loaded ? 'loaded (plist missing)' : 'not loaded'}`);
        const entry = receipt[label];
        if (entry) {
          if (loaded) continue;
          safe(entry.archive);
          if (!fs.existsSync(entry.archive) || fs.statSync(entry.archive).uid !== uid) fail('archive missing or not owned');
          if (crypto.createHash('sha256').update(fs.readFileSync(entry.archive)).digest('hex') !== entry.hash) fail('archive content hash differs');
          if (entry.retired) { lines.push(`  ${label}: retired (receipt; archive verified)`); retired++; }
          else lines.push(`  ${label}: in progress (intent recorded)`);
        }
        continue;
      }
      if (fs.statSync(plist).uid !== uid) { lines.push(`  ${label}: present, NOT OWNED (uid ${fs.statSync(plist).uid}); skipped`); continue; }
      const parsed = parsePlist(plist);
      if (parsed.Label !== label) { lines.push(`  ${label}: present, Label mismatch; skipped`); continue; }
      const task = label.slice(LEGACY_NAMESPACE.length);
      const expected = [PRODUCT_BINARY, PRODUCT_SUBCOMMAND, task];
      const argv = parsed.ProgramArguments;
      if (!Array.isArray(argv) || argv.length !== 3 || argv[0] !== expected[0] || argv[1] !== expected[1] || argv[2] !== expected[2]) {
        lines.push(`  ${label}: present, unexpected command; skipped`); continue;
      }
      if (parsed.Program !== undefined) { lines.push(`  ${label}: present, unexpected Program key; skipped`); continue; }
      lines.push(`  ${label}: present, valid, ${loaded ? 'loaded' : 'not loaded'}`);
      valid++;
    } catch (error) {
      lines.push(`  ${label}: suspicious (${error.message})`);
    }
  }
  console.log('Legacy LaunchAgents status (read-only):');
  for (const line of lines) console.log(line);
  console.log(`${LEGACY_NAMESPACE}best-retention: not managed here (preserved for rollback per docs).`);
  console.log(`No changes made. ${valid} valid present, ${retired}/${LEGACY_RETIRE_LABELS.length} retired. Use 'opencode-team cleanup legacy-retire LABEL --approve' after inspection.`);
}
function legacyRetire(label) {
  if (!LEGACY_RETIRE_LABELS.includes(label)) fail(`Refusing unknown label: ${label}`);
  if (process.platform !== 'darwin') fail('Legacy retire: macOS only.');
  if (!legacyHomeGuard(false)) return;
  const uid = process.getuid();
  const plist = path.join(home, 'Library/LaunchAgents', `${label}.plist`);
  const archivePath = legacyArchivePath(label);
  const archiveDir = path.dirname(archivePath);
  const receiptFile = path.join(roots.state, 'legacy-receipt.json');
  for (const file of [plist, archiveDir, archivePath, receiptFile]) safe(file, file === archiveDir);
  const receipt = readLegacyReceipt(receiptFile, uid);
  const task = label.slice(LEGACY_NAMESPACE.length);
  const expectedArgv = [PRODUCT_BINARY, PRODUCT_SUBCOMMAND, task];
  const prior = receipt[label];
  const { loaded, output } = legacyLaunchState(label, uid);
  if (!fs.existsSync(plist) && loaded) fail(`Refusing retire: ${label} is still loaded by launchd but its plist is missing; resolve before re-approving.`);
  // Fail-closed: never overwrite an existing archive, even with a matching receipt.
  if (fs.existsSync(plist) && fs.existsSync(archivePath)) fail(`Refusing retire: both plist and archive exist for ${label}; will not overwrite the archive.`);
  if (fs.existsSync(plist)) {
    const stat = fs.statSync(plist);
    if (stat.uid !== uid) fail(`Refusing plist not owned by this user: ${plist}`);
    if (stat.nlink !== 1) fail(`Refusing plist with unexpected link count: ${plist}`);
    if (stat.mode & 0o022) fail(`Refusing plist writable by group or other: ${plist}`);
    const parsed = parsePlist(plist);
    if (parsed.Label !== label) fail(`Refusing plist with unexpected Label: ${plist}`);
    const argv = parsed.ProgramArguments;
    if (!Array.isArray(argv) || argv.length !== 3 || argv[0] !== expectedArgv[0] || argv[1] !== expectedArgv[1] || argv[2] !== expectedArgv[2]) fail(`Refusing plist with unexpected command: ${plist}`);
    if (parsed.Program !== undefined) fail(`Refusing plist with unexpected Program key: ${plist}`);
    const target = `gui/${uid}/${label}`;
    if (loaded && !output.split('\n').some((line) => line.trim() === `path = ${plist}`)) fail(`Refusing retire: ${label} loaded but launchctl reports a different path.`);
    // Cross-device guard before any destructive step: fail fast, no intent/bootout.
    mkdir(archiveDir);
    const archiveStat = fs.statSync(archiveDir);
    if (archiveStat.uid !== uid || (archiveStat.mode & 0o077)) fail(`Refusing unsafe legacy archive directory: ${archiveDir}`);
    if (stat.dev !== archiveStat.dev) fail(`Refusing retire: ${label} LaunchAgents and archive are on different filesystems (${plist}); colocate them and re-approve.`);
    const bytes = fs.readFileSync(plist);
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    // Record intent + hash before destructive steps so a crash is recoverable.
    receipt[label] = { retired: false, archive: archivePath, hash, argv: expectedArgv };
    atomicWrite(receiptFile, json(receipt));
    if (loaded) command('/bin/launchctl', ['bootout', target], { timeout: 15000 });
    if (fs.existsSync(archivePath)) fail(`Refusing retire: archive already exists at ${archivePath}.`);
    try {
      fs.renameSync(plist, archivePath);
    } catch (error) {
      // EXDEV at rename time (paranoid: pre-check above should have caught it): keep
      // the intent truthful rather than faking a rollback, since bootout already ran.
      if (error.code === 'EXDEV') fail(`Refusing retire: ${label} could not be moved to the archive (different filesystem); colocate them and re-approve.`);
      throw error;
    }
    fs.chmodSync(archivePath, 0o600);
    if (crypto.createHash('sha256').update(fs.readFileSync(archivePath)).digest('hex') !== hash) fail(`Refusing retire: archived bytes hash mismatch for ${label}.`);
  } else if (!prior || !fs.existsSync(archivePath)) {
    fail(`Refusing retire: no plist and no prior archive for ${label}; nothing to do.`);
  } else {
    const st = fs.statSync(archivePath);
    if (st.uid !== uid) fail(`Refusing retire: archive not owned by this user: ${archivePath}`);
    if (crypto.createHash('sha256').update(fs.readFileSync(archivePath)).digest('hex') !== prior.hash) fail(`Refusing retire: archive content hash differs from intent for ${label}.`);
    if (prior.retired) {
      console.log(`${label}: already retired; archive verified at ${archivePath}. No changes.`);
      return;
    }
  }
  receipt[label] = { retired: true, archive: archivePath, hash: receipt[label].hash, argv: expectedArgv, retiredAt: new Date().toISOString() };
  atomicWrite(receiptFile, json(receipt));
  console.log(`${label}: retired. Archived to ${archivePath}; LaunchAgents cleared; logs, state, and data untouched.`);
}

// Reject links in every existing ancestor, including dangling links. Never walk
// historical profile trees recursively: only boundaries used by native V2.
function safe(file, directory = false) {
  const absolute = path.resolve(file);
  let current = path.parse(absolute).root;
  for (const part of absolute.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (stat.isSymbolicLink()) fail(`Refusing symlink: ${current}`);
    if (current !== absolute && !stat.isDirectory()) fail(`Not a directory: ${current}`);
    if (current === absolute && (directory ? !stat.isDirectory() : !stat.isFile())) fail(`Unexpected path type: ${current}`);
  }
}
function mkdir(directory) {
  safe(directory, true);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
}
function preflight() {
  for (const directory of [...Object.values(roots), dependencyRoot]) safe(directory, true);
  for (const p of profiles) {
    for (const directory of [path.join(roots.config, p, 'v2/xdg-config/opencode'),
      path.join(roots.data, p, 'data/opencode'), path.join(roots.state, p), path.join(roots.cache, p)]) safe(directory, true);
    for (const file of [configFile(p), instructionFile(p), ...['auth.json', 'opencode.db', 'opencode.db-wal', 'opencode.db-shm'].map((f) => path.join(roots.data, p, 'data/opencode', f))]) safe(file);
  }
  safe(path.join(roots.config, 'backups'), true);
  safe(path.join(roots.config, '.pending'));
}
function profileEnvironment(profile) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(OPENCODE_|XDG_|CLAUDE_CONFIG_DIR|SERENA_HOME)/.test(key)) delete env[key];
    // Connections belong to the profile, never the calling shell's paid account.
    if (/(?:KEY|TOKEN|SECRET|AUTH|CREDENTIAL)|^(AWS_|AZURE_|GOOGLE_|GCP_|GCLOUD_)/i.test(key)) delete env[key];
  }
  if (profile === 'best') {
    env.PATH = [path.join(roots.data, 'best/bin'),
      path.join(roots.data, 'best/quality/node_modules/.bin'), env.PATH].filter(Boolean).join(path.delimiter);
    env.npm_config_cache = path.join(roots.cache, 'best/npm');
    env.CTX7_TELEMETRY_DISABLED = '1';
  }
  if (packaged) {
    env.OPENCODE_TEAM_PACKAGE_ROOT = packageRoot;
    env.OPENCODE_DISABLE_AUTOUPDATE = '1';
    // Core adds plugin entries across config documents; keep the profile file and CLI config unchanged.
    env.OPENCODE_CONFIG_CONTENT = JSON.stringify({ plugins: [path.join(packageRoot, 'shared/session-guard')] });
    if (profile === 'best') {
      env.OPENCODE_CLI_CONFIG_DEFAULTS = JSON.stringify(bestCliDefaults);
      env.OPENCODE_TEAM_BEST_COMPLETION = '1';
      if (process.platform === 'darwin') env.OPENCODE_TEAM_BEST_AUTO_CAFFEINATE = '1';
    }
  }
  return { ...env, XDG_CONFIG_HOME: path.join(roots.config, profile, 'v2/xdg-config'),
    XDG_DATA_HOME: path.join(roots.data, profile, 'data'), XDG_STATE_HOME: path.join(roots.state, profile),
    XDG_CACHE_HOME: path.join(roots.cache, profile), OPENCODE_CONFIG: configFile(profile),
    OPENCODE_CONFIG_DIR: path.join(roots.config, profile, 'v2'),
    SERENA_HOME: path.join(roots.state, profile, 'serena') };
}
function command(executable, args, options = {}) {
  const result = spawnSync(executable, args, { encoding: 'utf8', timeout: 180000, ...options });
  if (result.error || result.status !== 0) fail(`${path.basename(executable)} ${args[0]} failed: ${result.error?.message || result.stderr || result.status}`);
  return result.stdout.trim();
}
function persistedAssetRoot() {
  if (!packaged) return packageRoot;
  try {
    const stable = fs.readFileSync(packageMarker, 'utf8').trim();
    if (path.isAbsolute(stable) && path.basename(stable) === 'libexec' &&
        path.basename(path.dirname(stable)) === path.basename(cellarRack) &&
        path.basename(path.dirname(path.dirname(stable))) === 'opt' &&
        fs.realpathSync(stable) === packageRoot) return stable;
  } catch (error) {
    if (!['ENOENT', 'EACCES', 'ENOTDIR'].includes(error.code)) throw error;
  }
  fail('Packaged OpenCode runtime is not linked through the Homebrew opt path; relink or reinstall opencode-team');
}
function legacyKegAsset(value, asset) {
  if (!packaged || typeof value !== 'string' || !path.isAbsolute(value)) return false;
  const relative = path.relative(cellarRack, value);
  const version = relative.split(path.sep)[0];
  return /^\d+\.\d+\.\d+(?:[._+-][\w.+-]+)?$/.test(version) &&
    relative === path.join(version, 'libexec', asset);
}
function rebaseKegReferences(text, stable) {
  // Only inspect values in the root skills/plugins arrays, keeping all other JSONC bytes.
  const tokens = [...text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|[{}\[\]:,]/g)]
    .filter(([token]) => !token.startsWith('/'));
  const stack = [];
  let offset = 0, result = '';
  for (const [i, match] of tokens.entries()) {
    const [token] = match;
    const previous = tokens[i - 1]?.[0];
    const key = previous === ':' ? tokens[i - 2]?.[0] : undefined;
    if (token === '{' || token === '[') {
      stack.push(stack.length === 1 && stack[0] === '{' && token === '[' ? key : token);
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else if (token.startsWith('"')) {
      const asset = stack.length === 2 && stack[1] === '"skills"' ? skillsAsset :
        stack[1] === '"plugins"' && (stack.length === 2 ||
          (stack.length === 3 && stack[2] === '{' && key === '"package"')) ? quotaAsset : null;
      if (!asset) continue;
      let value;
      try { value = JSON.parse(token); } catch { return text; }
      if (!legacyKegAsset(value, asset)) continue;
      result += text.slice(offset, match.index) + JSON.stringify(path.join(stable, asset));
      offset = match.index + token.length;
    }
  }
  return result + text.slice(offset);
}
function repairKegReferences(profile) {
  if (!packaged) return;
  const stable = persistedAssetRoot();
  const file = configFile(profile);
  const current = fs.readFileSync(file, 'utf8');
  if (rebaseKegReferences(current, stable) === current) return;
  locked(() => {
    safe(file);
    transaction([{ file, bytes: rebaseKegReferences(fs.readFileSync(file, 'utf8'), stable) }], console.error);
  });
}
function packagedBinary() {
  persistedAssetRoot();
  const runtime = path.join(packageRoot, 'runtime');
  const manifestFile = path.join(runtime, 'manifest.json');
  const binary = path.join(runtime, 'opencode');
  const invalid = (reason) => fail(`Packaged OpenCode runtime ${reason}; reinstall opencode-team`);
  let manifest, pin;
  try {
    const file = path.join(packageRoot, '.github/runtime-source.json');
    if (fs.lstatSync(file).isFile()) pin = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (fs.lstatSync(runtime).isDirectory() && fs.lstatSync(manifestFile).isFile()) {
      manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    }
  } catch {
    invalid('manifest or source pin is missing, unreadable or malformed');
  }
  if (!/^2\.\d+\.\d+$/.test(pin?.version) || !/^[0-9a-f]{40}$/.test(pin.upstream) ||
      !/^[0-9a-f]{64}$/.test(pin.patch_sha256) ||
      manifest?.version !== pin.version || manifest.upstream !== pin.upstream || manifest.patch_sha256 !== pin.patch_sha256 ||
      manifest.platform !== process.platform || manifest.arch !== process.arch ||
      typeof manifest.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(manifest.sha256)) {
    invalid('manifest identity or checksum field is invalid');
  }
  let digest;
  try {
    if (fs.lstatSync(binary).isFile()) {
      fs.accessSync(binary, fs.constants.X_OK);
      const fd = fs.openSync(binary, 'r');
      try {
        // Hash the installed binary without buffering the entire executable.
        const hash = crypto.createHash('sha256');
        const chunk = Buffer.allocUnsafe(1024 * 1024);
        for (let n; (n = fs.readSync(fd, chunk)) > 0;) hash.update(chunk.subarray(0, n));
        digest = hash.digest('hex');
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch {
    invalid('executable is missing, unreadable or not executable');
  }
  if (!digest) invalid('executable is not a regular file');
  if (digest !== manifest.sha256) invalid('checksum mismatch');
  if (['package.json', 'index.js', 'tui.js', 'guard.mjs'].some((file) =>
    !fs.lstatSync(path.join(packageRoot, 'shared/session-guard', file), { throwIfNoEntry: false })?.isFile())) {
    invalid('is missing the packaged Session Guard plugin');
  }
  const { version } = pin;
  const probe = spawnSync(binary, ['--version'], { env: profileEnvironment('best'), encoding: 'utf8', timeout: 15000 });
  if (probe.error || probe.status !== 0) invalid('executable failed its version check');
  if (probe.stdout.trim().replace(/^(?:opencode\s+)?v?/, '') !== version) invalid(`version mismatch (expected ${version})`);
  return { binary, version };
}
function nativeBinary() {
  const override = process.env.OPENCODE_TEAM_OPENCODE_BIN;
  if (packaged) {
    if (override !== undefined) fail('Packaged OpenCode runtime does not accept OPENCODE_TEAM_OPENCODE_BIN; unset it');
    return packagedBinary();
  }
  if (override && !path.isAbsolute(override)) fail('OPENCODE_TEAM_OPENCODE_BIN must be an absolute executable path');
  // BEST's private tools remain on the child PATH, but must never select the
  // native runtime (including a historical retention fork) for either profile.
  const privateBins = profiles.flatMap((p) => ['bin', 'quality/node_modules/.bin'].map((bin) => {
    const directory = path.join(roots.data, p, bin);
    return fs.existsSync(directory) ? fs.realpathSync(directory) : directory;
  }));
  let binary = override;
  if (!binary) {
    for (const directory of (process.env.PATH || '').split(path.delimiter)) {
      const candidate = path.resolve(directory, 'opencode');
      try {
        if (privateBins.includes(fs.realpathSync(path.dirname(candidate)))) continue;
        const resolved = fs.realpathSync(candidate);
        if (privateBins.some((bin) => resolved.startsWith(`${bin}${path.sep}`)) || !fs.statSync(resolved).isFile()) continue;
        fs.accessSync(resolved, fs.constants.X_OK);
        binary = resolved;
        break;
      } catch (error) {
        if (!['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code)) throw error;
      }
    }
  }
  if (!binary) fail('OpenCode V2 executable not found on caller PATH outside profile-owned bins; install official OpenCode or set OPENCODE_TEAM_OPENCODE_BIN');
  const version = command(binary, ['--version'], { env: profileEnvironment('best') });
  if (!/^(?:opencode\s+)?v?2\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)) fail(`OpenCode V2 required; found ${version}. Install V2 yourself; no automatic replacement.`);
  return { binary, version };
}
function checkSerena() {
  // uv tool entrypoints may legitimately be symlinks into their managed venv.
  const version = command(serenaBin, ['--version']);
  if (!/(?:^|\s|,)1\.7\.0(?:\s|$)/.test(version)) fail(`Serena 1.7.0 required: ${version}`);
}
function checkECC() {
  safe(eccSource, true);
  for (const file of ['LICENSE', 'skills/tdd-workflow/SKILL.md']) safe(path.join(eccSource, file));
  if (!fs.existsSync(path.join(eccSource, 'skills/tdd-workflow/SKILL.md')) || !fs.existsSync(path.join(eccSource, 'LICENSE'))) fail('ECC skills or LICENSE missing');
  const actual = command('git', ['-C', eccSource, 'rev-parse', 'HEAD']);
  if (!process.env.OPENCODE_TEAM_ECC_SOURCE && actual !== eccPin) fail(`ECC pin mismatch: expected ${eccPin}`);
  if (command('git', ['-C', eccSource, 'status', '--porcelain'])) fail(`Refusing modified ECC source: ${eccSource}`);
  return actual;
}
function provision() {
  mkdir(dependencyRoot);
  if (!fs.existsSync(serenaBin)) {
    for (const directory of ['serena', 'bin', 'uv-cache', 'python']) mkdir(path.join(dependencyRoot, directory));
    command('uv', ['tool', 'install', '--python', '3.13', 'serena-agent==1.7.0'], {
      env: { ...process.env, UV_TOOL_DIR: path.join(dependencyRoot, 'serena'), UV_TOOL_BIN_DIR: path.join(dependencyRoot, 'bin'), UV_CACHE_DIR: path.join(dependencyRoot, 'uv-cache'), UV_PYTHON_INSTALL_DIR: path.join(dependencyRoot, 'python') },
    });
  }
  checkSerena();
  if (!fs.existsSync(eccSource) && !process.env.OPENCODE_TEAM_ECC_SOURCE) {
    const staging = fs.mkdtempSync(path.join(dependencyRoot, '.ecc-'));
    try {
      const gitOptions = { env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never',
        SSH_ASKPASS_REQUIRE: 'never', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o NumberOfPasswordPrompts=0 -o ConnectTimeout=15' } };
      command('git', ['-c', 'credential.interactive=false', 'clone', '--filter=blob:none', '--depth', '1', '--no-checkout', '--sparse', 'https://github.com/affaan-m/ECC.git', staging], gitOptions);
      command('git', ['-c', 'credential.interactive=false', '-C', staging, 'sparse-checkout', 'set', '--no-cone', '/skills/', '/LICENSE'], gitOptions);
      command('git', ['-c', 'credential.interactive=false', '-C', staging, 'fetch', '--depth', '1', 'origin', eccPin], gitOptions);
      command('git', ['-c', 'credential.interactive=false', '-C', staging, 'checkout', '--detach', eccPin], gitOptions);
      fs.renameSync(staging, eccSource);
    } finally { if (fs.existsSync(staging)) fs.rmSync(staging, { recursive: true }); }
  }
  const actual = checkECC();
  if (process.env.OPENCODE_TEAM_ECC_SOURCE) console.error(`Explicit local ECC source: ${eccSource} (${actual}; official pin ${eccPin})`);
}
const rule = (action, effect, resource = '*') => ({ action, resource, effect });
// Native command wildcards are approval guardrails, not a shell sandbox.
const approvalShell = ['git *reset *--hard*', 'git *clean *', 'git *push *-f*', 'git *push *--force*',
  'git *push +*', 'git *push * +*', 'git *push *--mirror*',
  'git *commit *--amend*', 'git *rebase *', 'git *filter-*',
  'rm *', '*/rm *', 'rmdir *', '*/rmdir *',
  'git *config *', 'git *credential *', 'ssh-keygen *', 'ssh-add *', 'security *',
  '*.ssh/*', '*.git-credentials*', '*.netrc*', '*auth.json*',
  'dropdb *', 'psql *', 'mysql *', 'opencode *api delete *',
  'sudo *', 'launchctl *', 'kubectl *', 'helm *', 'terraform *', 'aws *', 'gcloud *', 'az *'];
// FREE additionally prompts for any remote push, force-free or not.
const freeApprovalShell = [...approvalShell, 'git *push *', 'git push'];
const secretFiles = ['*.pem', '*.key', '*.env', '*.env.*', '*auth.json*', '*credentials*', '*secrets*',
  '*.ssh/*', '*.aws/*', '*.gnupg/*', '*.netrc'];
const bestExternalPermissions = [rule('external_directory', 'ask'),
  ...['~/Sites/Github/*', '~/Sites/Python/*', '~/.local/bin/*', '~/Library/LaunchAgents/*',
    ...new Set([os.tmpdir(), fs.realpathSync(os.tmpdir())].map((directory) => path.join(directory, 'opencode', '*')))]
    .map((directory) => rule('external_directory', 'allow', directory))];
function readonlyPermissions(profile, agent) {
  return [rule('*', 'deny'), ...['read', 'glob', 'grep', 'webfetch', 'websearch', 'skill', 'question',
    'serena_initial_instructions', 'serena_get_current_config', 'serena_get_symbols_overview', 'serena_find_symbol',
    'serena_find_declaration', 'serena_find_implementations', 'serena_find_referencing_symbols',
    'serena_get_diagnostics_for_file', 'serena_search_for_pattern', 'serena_list_dir', 'serena_find_file'].map((a) => rule(a, 'allow')),
  ...(profile === 'best' ? [
    rule('execute', agent === 'plan' ? 'allow' : 'deny'),
    ...['serena_activate_project', 'serena_list_memories', 'serena_read_memory'].map((a) => rule(a, 'allow')),
    ...bestExternalPermissions,
  ] : [rule('external_directory', 'ask')]),
  rule('read', profile === 'best' ? 'deny' : 'ask', '*.env'),
  rule('read', profile === 'best' ? 'deny' : 'ask', '*.env.*'),
  ...(profile === 'best' ? [rule('read', 'allow', '*.env.example')] : [])];
}
function configuration(profile) {
  const bestModel = process.env.OPENCODE_TEAM_BEST_MODEL || 'openai/gpt-6.2-sol';
  const goModel = process.env.OPENCODE_TEAM_BEST_GO_MODEL || 'opencode-go/qwen3.7-plus';
  if (!/^openai\/[A-Za-z0-9][\w./-]*$/.test(bestModel)) fail('BEST coordinator model must be an openai/model ID without #variant');
  if (!/^opencode-go\/[A-Za-z0-9][\w./-]*$/.test(goModel)) fail('BEST worker model must be an opencode-go/model ID without #variant');
  const freeOverride = process.env.OPENCODE_TEAM_FREE_MODEL;
  const freeOverrideID = freeOverride && freeOverride.startsWith('team-free/')
    ? freeOverride.slice('team-free/'.length) : '';
  if (freeOverride && !freeCatalog[freeOverrideID]) {
    fail(`FREE supports only verified zero-cost team-free models (${Object.keys(freeCatalog).join(', ')}); no unverified paid models`);
  }
  const freeCoordinator = freeOverride || freeModel;
  const model = profile === 'best' ? bestModel : freeCoordinator;
  const agents = Object.fromEntries(['build', 'plan', 'explore', 'general', 'reviewer', 'title', 'summary', 'compaction'].map((id) => [id, { model }]));
  if (profile === 'best') {
    agents.build.model = `${bestModel}#medium`;
    agents.build.description = 'Coordinate structured work through native subagents; implement small tasks directly';
    agents.build.permissions = [rule('subagent', 'deny'),
      ...['explore', 'general', 'specialist', 'reviewer', 'visual-designer'].map((id) => rule('subagent', 'allow', id))];
    for (const id of ['plan', 'reviewer']) agents[id].model = `${bestModel}#medium`;
    agents.explore.model = 'opencode-go/mimo-v2.6-flash';
    agents.general.model = goModel;
    agents.explore.mode = agents.general.mode = 'subagent';
    agents.general.permissions = [rule('subagent', 'deny')];
    agents.title.model = 'openai/gpt-6-luna#low';
    // Worker selection must not replace the validated continuity model.
    for (const id of ['summary', 'compaction']) agents[id].model = 'opencode-go/minimax-m3';
    agents.general.description = 'Implement an independent, well-scoped task using Go; return focused changes and actual test results';
    agents.specialist = { model: `${bestModel}#medium`, mode: 'subagent',
      description: 'Complex scoped implementation or critical technical analysis with Sol Medium; preserve file ownership and return concise evidence',
      permissions: [rule('question', 'deny'), rule('subagent', 'deny')] };
    agents['visual-designer'] = { model: 'opencode-go/glm-5.3-flash', mode: 'subagent',
      description: 'Visual UI/UX, HTML/CSS and templates; preserve supplied themes and accessibility',
      permissions: [rule('subagent', 'deny')] };
  } else {
    agents.explore.model = freeExploreModel;
    for (const id of ['general', 'title', 'summary', 'compaction']) agents[id].model = freeAuxModel;
    agents.build.description = 'Coordinate structured work through native subagents; implement small tasks directly';
    // Only Build may delegate, only to Explore and General, never recursively.
    agents.build.permissions = [rule('subagent', 'deny'),
      ...['explore', 'general'].map((id) => rule('subagent', 'allow', id))];
    agents.explore.mode = agents.general.mode = 'subagent';
    agents.general.permissions = [rule('subagent', 'deny')];
    agents.general.description = 'Implement an independent, well-scoped task using verified free models; return focused changes and actual test results';
  }
  for (const id of ['plan', 'explore', 'reviewer']) agents[id].permissions = readonlyPermissions(profile, id);
  agents.reviewer = { ...agents.reviewer, description: 'Review changes for correctness, security and regressions without editing',
    mode: 'subagent', system: 'Read-only review. Report verified findings with file references and missing regressions. Never mutate files or run shell commands.' };
  for (const id of ['title', 'summary', 'compaction']) agents[id].permissions = [rule('*', 'deny')];
  const instructions = [instructionFile(profile)];
  if (profile === 'best') {
    if (fs.existsSync(sharedRulesFile)) {
      if (!fs.statSync(sharedRulesFile).isFile()) fail(`Shared rules must be a file: ${sharedRulesFile}`);
      const source = fs.realpathSync(sharedRulesFile);
      if (managed.some((file) => fs.existsSync(file) && fs.realpathSync(file) === source)) fail('Shared rules must be outside generated profile files');
      instructions.unshift(sharedRulesFile);
    } else if (process.env.OPENCODE_TEAM_RULES_FILE) fail(`Shared rules not found: ${sharedRulesFile}`);
    else console.error(`BEST: ${sharedRulesFile} not found; using profile instructions only.`);
  }
  const config = { $schema: 'https://opencode.ai/config.json', model, default_agent: 'build', agents,
    policies: [rule('provider.use', 'deny'), ...(profile === 'best' ? ['opencode-go', 'openai'] : ['team-free']).map((provider) => rule('provider.use', 'allow', provider))],
    permissions: [...(profile === 'best' ? bestExternalPermissions : [rule('external_directory', 'ask')]),
      rule('shell', 'allow'),
      ...(profile === 'best' ? approvalShell : freeApprovalShell).map((resource) => rule('shell', 'ask', resource)),
      ...secretFiles.map((resource) => rule('edit', 'ask', resource)),
      rule('edit', 'allow', '*.env.example'),
      rule('edit', profile === 'best' ? 'deny' : 'ask', '~/Library/LaunchAgents/*'),
      ...(profile === 'best'
        ? [rule('read', 'deny', '*.env'), rule('read', 'deny', '*.env.*')]
        : secretFiles.map((resource) => rule('read', 'ask', resource))),
      rule('read', 'allow', '*.env.example')],
    skills: [path.join(eccSource, 'skills'), ...(profile === 'best' ? [path.join(persistedAssetRoot(), skillsAsset)] : [])], instructions,
    mcp: { servers: { serena: { type: 'local', command: [serenaBin, 'start-mcp-server', '--context', 'ide', '--project-from-cwd', '--enable-web-dashboard', 'false', '--open-web-dashboard', 'false'],
      codemode: false, disabled: false, environment: { SERENA_HOME: path.join(roots.state, profile, 'serena') },
      timeout: { startup: 45000, catalog: 30000, execution: 600000 } } } } };
  if (profile === 'best') config.mcp.servers.playwright = {
    type: 'local',
    command: ['/opt/homebrew/opt/node@22/bin/npx', '--yes', '@playwright/mcp@0.0.83', '--headless', '--isolated', '--browser', 'chromium', '--image-responses', 'omit', '--snapshot-mode', 'none', '--no-webmcp'],
    environment: { PATH: '/opt/homebrew/opt/node@22/bin:{env:PATH}' },
  };
  // Depth 1 keeps subagents from spawning subagents in both profiles.
  config.experimental = { subagent_depth: 1, ...(profile === 'best' ? { todo: true } : {}) };
  if (profile === 'best') {
    config.plugins = [{ package: path.join(persistedAssetRoot(), quotaAsset),
      options: { stateFile: path.join(roots.state, 'best/quota/state.json') } }];
  }
  // V2 drops the root variant; low must also be the model's native default.
  if (profile === 'best') config.providers = { openai: {
    models: { [bestModel.slice('openai/'.length)]: { settings: { reasoningEffort: 'low' } } },
  } };
  else config.providers = { 'team-free': {
    name: 'Team FREE (verified zero-cost models)', env: [], package: '@opencode/ai/providers/openai-compatible',
    settings: { baseURL: 'https://opencode.ai/inference/openai/v1', apiKey: '' },
    // Explicitly blank authorization prevents historical accounts from paying.
    headers: { Authorization: '' },
    models: Object.fromEntries(Object.entries(freeCatalog).map(([id, limits]) => [id, {
      modelID: id,
      capabilities: { tools: true, input: ['text'], output: ['text'] },
      limit: { context: limits.context, output: limits.output },
      cost: { input: 0, output: 0 },
    }])),
  } };
  return config;
}
function atomicWrite(file, bytes) {
  safe(file);
  mkdir(path.dirname(file));
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, bytes, { mode: 0o600, flag: 'wx' });
    fs.renameSync(temp, file);
  } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
function readManifest(id) {
  if (!/^[\dT.Z-]+-[a-f0-9-]+$/.test(id)) fail('Invalid backup ID');
  const directory = path.join(roots.config, 'backups', id);
  safe(directory, true);
  safe(path.join(directory, 'manifest.json'));
  const entries = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  if (!Array.isArray(entries) || entries.length > managed.length) fail('Invalid backup manifest');
  for (const entry of entries) {
    if (!managed.includes(path.join(roots.config, entry.path)) || typeof entry.existed !== 'boolean' || !/^\d+$/.test(entry.backup)) fail('Invalid backup entry');
    safe(path.join(directory, entry.backup));
  }
  return entries.map((entry) => ({ file: path.join(roots.config, entry.path), bytes: entry.existed ? fs.readFileSync(path.join(directory, entry.backup)) : null }));
}
function recover() {
  const pending = path.join(roots.config, '.pending');
  if (!fs.existsSync(pending)) return;
  const id = fs.readFileSync(pending, 'utf8').trim();
  for (const { file, bytes } of readManifest(id)) {
    if (bytes === null) { safe(file); if (fs.existsSync(file)) fs.unlinkSync(file); }
    else atomicWrite(file, bytes);
  }
  fs.unlinkSync(pending);
  console.error(`Recovered interrupted configuration transaction ${id}; credentials and databases untouched.`);
}
function transaction(updates, log = console.log) {
  const changed = updates.filter(({ file, bytes }) => {
    safe(file);
    return bytes === null ? fs.existsSync(file) : !fs.existsSync(file) || !fs.readFileSync(file).equals(Buffer.from(bytes));
  });
  if (!changed.length) return;
  const id = `${new Date().toISOString().replaceAll(':', '-')}-${crypto.randomUUID()}`;
  const directory = path.join(roots.config, 'backups', id);
  mkdir(directory);
  const entries = changed.map(({ file }, index) => {
    const existed = fs.existsSync(file);
    if (existed) fs.writeFileSync(path.join(directory, String(index)), fs.readFileSync(file), { mode: 0o600, flag: 'wx' });
    return { path: path.relative(roots.config, file), existed, backup: String(index) };
  });
  atomicWrite(path.join(directory, 'manifest.json'), json(entries));
  atomicWrite(path.join(roots.config, '.pending'), id);
  try {
    for (const { file, bytes } of changed) {
      if (bytes === null) fs.unlinkSync(file);
      else atomicWrite(file, bytes);
    }
    fs.unlinkSync(path.join(roots.config, '.pending'));
  } catch (error) { recover(); throw error; }
  if (!entries.some((entry) => entry.existed)) fs.rmSync(directory, { recursive: true });
  else log(`Configuration backup: ${id}`);
}
function locked(action) {
  mkdir(roots.config);
  const lock = path.join(roots.config, '.setup-lock');
  safe(lock);
  let fd;
  try { fd = fs.openSync(lock, 'wx', 0o600); } catch (error) {
    if (error.code === 'EEXIST') fail(`Setup locked: ${lock}. If no setup is running, remove this lock and rerun setup to recover.`);
    throw error;
  }
  try { fs.writeFileSync(fd, String(process.pid)); recover(); action(); }
  finally { fs.closeSync(fd); fs.unlinkSync(lock); }
}
function cleanupSystemd(action, automatic) {
  const quiet = automatic === 'launch';
  if (teamHome) {
    if (automatic || action === 'status') return;
    fail('Linux scheduling requires the default Team root');
  }
  const timer = 'opencode-team-maintenance.timer';
  const service = 'opencode-team-maintenance.service';
  const directory = path.join(home, '.config/systemd/user');
  const marker = path.join(roots.state, 'cleanup-systemd.json');
  const own = file => {
    safe(file);
    if (!fs.existsSync(file)) return;
    const info = fs.statSync(file);
    if (info.uid !== process.getuid() || info.nlink !== 1 || info.mode & 0o022) fail(`Refusing unsafe file: ${file}`);
  };
  own(marker);
  const state = fs.existsSync(marker) ? JSON.parse(fs.readFileSync(marker, 'utf8')) : null;
  if (state && (typeof state.enabled !== 'boolean' || !state.units || typeof state.units !== 'object')) fail('Invalid systemd ownership receipt');
  if (automatic && state?.enabled === false) return;
  const files = [service, timer];
  for (const name of files) {
    const file = path.join(directory, name);
    own(file);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') !== state?.units[name]) fail(`Refusing modified or unowned unit: ${file}`);
  }
  const assets = packaged && action === 'enable' ? persistedAssetRoot() : packageRoot;
  const quote = value => {
    if (/[\x00-\x1f\x7f]/.test(value)) fail('Unsupported characters in systemd path');
    return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('%', '%%')}"`;
  };
  const brewBin = packaged ? path.resolve(assets, '../../..', 'bin') + ':' : '';
  const units = {
    [service]: `[Unit]\nDescription=OpenCode Team maintenance\n[Service]\nType=oneshot\nExecStart=:/usr/bin/python3 -B ${quote(path.join(assets, 'shared/maintenance.py'))} --scheduled\nUnsetEnvironment=OPENCODE_TEAM_HOME\nEnvironment=${quote('HOME=' + home)} ${quote('PATH=' + brewBin + '/usr/local/bin:/usr/bin:/bin')}\nTimeoutStartSec=15min\n`,
    [timer]: '[Unit]\nDescription=Daily OpenCode Team maintenance\n[Timer]\nOnCalendar=*-*-* 04:15:00\nAccuracySec=1s\nPersistent=true\n[Install]\nWantedBy=timers.target\n',
  };
  const changed = files.filter(name => state?.units[name] !== units[name] || !fs.existsSync(path.join(directory, name)));
  if (quiet && state?.enabled && state.ready && !changed.length) return;
  const systemctl = '/usr/bin/systemctl';
  const options = { encoding: 'utf8', timeout: 15000 };
  const manager = spawnSync(systemctl, ['--user', 'show', '--property=Version', '--value'], options);
  if (manager.error || manager.status !== 0 || !manager.stdout.trim()) {
    if (automatic || action === 'status') {
      if (!quiet) console.log('Cleanup scheduling unavailable: no systemd user manager.');
      if (action === 'status') cleanupReceipts();
      return;
    }
    fail('Cleanup scheduling requires a reachable systemd user manager');
  }
  const inspect = (name, expected = state?.units) => {
    const result = spawnSync(systemctl, ['--user', 'show',
      '--property=LoadState,FragmentPath,DropInPaths,ActiveState,UnitFileState', name], options);
    const fields = Object.fromEntries((result.stdout ?? '').trim().split('\n').map(line => {
      const i = line.indexOf('=');
      return [line.slice(0, i), line.slice(i + 1)];
    }));
    if (result.error || (result.status !== 0 && !(result.status === 1 && fields.LoadState === 'not-found'))) fail(`Cannot inspect user unit: ${name}`);
    if (fields.LoadState !== 'not-found' && (fields.LoadState !== 'loaded' || fields.DropInPaths ||
        fields.FragmentPath !== path.join(directory, name) || !expected?.[name])) {
      fail(`Refusing foreign or overridden user unit: ${name}`);
    }
    return fields;
  };
  const loaded = files.map(name => inspect(name));
  if (action === 'status') {
    console.log(`Cleanup ${state?.enabled ? 'enabled' : 'disabled'} (preference); timer ${loaded[1].ActiveState ?? 'not loaded'}.`);
    if (state?.enabled) console.log('Schedule: 04:15 local time (systemd user timer).');
    cleanupReceipts();
    return;
  }
  const run = (...args) => command(systemctl, ['--user', ...args], options);
  if (action === 'disable' || action === 'uninstall') {
    atomicWrite(marker, json({ enabled: false, units: state?.units ?? {} }));
    if (loaded[1].LoadState !== 'not-found') run('disable', '--now', timer);
    for (const name of files) if (fs.existsSync(path.join(directory, name))) fs.unlinkSync(path.join(directory, name));
    if (loaded.some(item => item.LoadState !== 'not-found')) run('daemon-reload');
    console.log('Cleanup disabled; running maintenance and profile services were not stopped.');
    return;
  }
  if (changed.length || !state?.ready) {
    // Keep an exact receipt even when activation fails, so a later launch can retry.
    atomicWrite(marker, json({ enabled: true, units, ready: false }));
    try {
      for (const name of changed) atomicWrite(path.join(directory, name), units[name]);
    } catch (error) {
      for (const name of changed) {
        const file = path.join(directory, name);
        if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== units[name]) continue;
        if (state?.units[name]) atomicWrite(file, state.units[name]);
        else fs.unlinkSync(file);
      }
      atomicWrite(marker, json(state ?? { enabled: true, units: {}, ready: false }));
      throw error;
    }
    run('daemon-reload');
    for (const name of files) if (inspect(name, units).LoadState !== 'loaded') fail(`User unit not found after reload: ${name}`);
  }
  run('enable', '--now', timer);
  if (changed.length || !state?.ready) atomicWrite(marker, json({ enabled: true, units, ready: true }));
  if (!quiet) console.log('Maintenance enabled: systemd user timer at 04:15.');
}
function cleanupReceipts() {
  for (const origin of ['scheduled', 'manual']) {
    const receipt = path.join(roots.state, 'maintenance', `last-${origin}.json`);
    safe(receipt);
    if (!fs.existsSync(receipt)) {
      console.log(`Last ${origin}: no completed run recorded.`);
      continue;
    }
    const run = JSON.parse(fs.readFileSync(receipt, 'utf8'));
    const tasks = Object.entries(run.tasks).map(([name, task]) => `${name}=${task.status}`).join(', ');
    console.log(`Last ${origin}: ${run.finished_at} — ${run.status} (exit ${run.exit_code}); ${tasks}.`);
  }
}
function cleanup(action, automatic = false) {
  const quiet = automatic === 'launch';
  if (!['enable', 'disable', 'uninstall', 'status', 'run', 'dry-run'].includes(action)) fail('Expected cleanup enable, disable, uninstall, status, run or dry-run');
  if (!['darwin', 'linux'].includes(process.platform)) { console.log('Cleanup scheduler unsupported.'); return; }
  if (action === 'run' || action === 'dry-run') {
    const result = spawnSync('/usr/bin/python3', [path.join(packageRoot, 'shared/maintenance.py'),
       ...(action === 'dry-run' ? ['--dry-run'] : [])], { stdio: 'inherit', timeout: 900000 });
    if (result.error) fail(`Maintenance failed: ${result.error.code}`);
    process.exitCode = result.status ?? 1;
    return;
  }
  // launchctl targets the login user, not $HOME. Isolated setup fixtures must
  // never register jobs in that user's real GUI domain.
  if (path.resolve(home) !== path.resolve(os.userInfo().homedir) || (automatic && teamHome)) {
    if (automatic || action === 'status') {
      if (!quiet) console.log('Cleanup not installed: custom HOME/root; scheduling skipped.');
      return;
    }
    fail('Cleanup scheduling requires the login user HOME; custom OPENCODE_TEAM_HOME needs explicit cleanup enable');
  }
  if (process.platform === 'linux') return cleanupSystemd(action, automatic);
  const label = 'io.opencode-team.safe-caches';
  const plist = path.join(home, 'Library/LaunchAgents', `${label}.plist`);
  const marker = path.join(roots.state, 'cleanup.json');
  const uid = process.getuid();
  for (const file of [plist, marker]) {
    safe(file);
    if (fs.existsSync(file) && fs.statSync(file).uid !== uid) fail(`Refusing cleanup file not owned by this user: ${file}`);
  }
  const state = fs.existsSync(marker) ? JSON.parse(fs.readFileSync(marker, 'utf8')) : null;
  if (fs.existsSync(marker) && (!state || typeof state.enabled !== 'boolean' || (state.plist !== null && typeof state.plist !== 'string'))) fail('Invalid cleanup ownership marker');
  if (fs.existsSync(plist) && (!state?.plist || fs.readFileSync(plist, 'utf8') !== state.plist)) fail(`Refusing unowned or modified cleanup agent: ${plist}`);
  if (automatic && state?.enabled === false) {
    if (!quiet) console.log('Cleanup disabled; preserving your preference.');
    return;
  }
  const script = () => packaged ? path.join(persistedAssetRoot(), 'shared/maintenance.py')
    : path.resolve(path.dirname(process.argv[1]), 'maintenance.py');
  if (automatic === 'launch' && state?.enabled && fs.existsSync(plist) &&
      state.plist.includes(script()) && state.plist.includes('<string>--scheduled</string>')) return;
  if (action === 'status' && !state) {
    console.log('Cleanup not installed.');
    return;
  }
  const target = `gui/${uid}/${label}`;
  const result = spawnSync('/bin/launchctl', ['print', target], { encoding: 'utf8', timeout: 15000 });
  if (automatic && /Could not find domain/.test(result.stderr ?? '')) {
    if (!quiet) console.log('Cleanup scheduling deferred: no login GUI domain.');
    return;
  }
  if (result.error || (result.status !== 0 && !(result.status === 113 && /Could not find service/.test(result.stderr)))) fail(`launchctl print failed: ${result.error?.message || result.stderr || result.status}`);
  const loaded = result.status === 0;
  if (loaded && (!state?.plist || !fs.existsSync(plist) || !result.stdout.split('\n').some((line) => line.trim() === `path = ${plist}`))) fail('Refusing cleanup label already loaded without exact owned agent');
  if (action === 'status') {
    console.log(`Cleanup ${state.enabled ? 'enabled' : 'disabled'} (preference); agent ${loaded ? 'loaded' : 'not loaded'}.`);
    if (loaded) {
      const last = /^\s*last exit code = (-?\d+)\s*$/m.exec(result.stdout)?.[1];
      console.log(`Schedule: 04:15 local time; launchd last exit: ${last ?? 'not recorded'}.`);
    }
    cleanupReceipts();
    return;
  }
  if (action === 'disable' || action === 'uninstall') {
    // Persist the user's choice even if bootout fails; report that failure and
    // retain the owned plist so the operation can safely be retried.
    atomicWrite(marker, json({ enabled: false, plist: state?.plist || null }));
    if (loaded) command('/bin/launchctl', ['bootout', target], { timeout: 15000 });
    // An unloaded plist in LaunchAgents is automatically loaded at next login.
    if (fs.existsSync(plist)) fs.unlinkSync(plist);
    if (action === 'uninstall') {
      atomicWrite(marker, json({ enabled: false, plist: null }));
    }
    console.log(`Cleanup ${action === 'disable' ? 'disabled' : 'uninstalled'}; profile data and legacy jobs untouched.`);
    return;
  }
  const xml = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  const log = path.join(roots.state, 'maintenance/logs/maintenance.launchd.log');
  safe(log);
  if (fs.existsSync(log) && fs.statSync(log).uid !== uid) fail(`Refusing maintenance log not owned by this user: ${log}`);
  mkdir(path.dirname(log));
  // The packaged marker identifies the stable opt path. Source launchers can
  // also be invoked through a stable symlink, which argv retains.
  const bytes = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>${xml(script())}</string><string>--scheduled</string></array>
<key>EnvironmentVariables</key><dict><key>HOME</key><string>${xml(home)}</string><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>${teamHome ? `<key>OPENCODE_TEAM_HOME</key><string>${xml(path.resolve(teamHome))}</string>` : ''}</dict>
<key>StandardOutPath</key><string>${xml(log)}</string>
<key>StandardErrorPath</key><string>${xml(log)}</string>
<key>StartCalendarInterval</key><dict><key>Hour</key><integer>4</integer><key>Minute</key><integer>15</integer></dict>
<key>ProcessType</key><string>Background</string>
</dict></plist>
`;
  const changed = state?.plist !== bytes;
  if (loaded && changed && /^\s*pid = \d+\s*$/m.test(result.stdout)) fail('Maintenance in progress; retry after it finishes');
  if (loaded && changed) command('/bin/launchctl', ['bootout', target], { timeout: 15000 });
  if (changed || !fs.existsSync(plist)) {
    // The exact previous plist is the ownership receipt, not just a filename.
    const previous = fs.existsSync(plist) ? fs.readFileSync(plist) : null;
    atomicWrite(plist, bytes);
    try { atomicWrite(marker, json({ enabled: true, plist: bytes })); }
    catch (error) {
      if (previous) atomicWrite(plist, previous);
      else fs.unlinkSync(plist);
      throw error;
    }
  } else if (!state.enabled) atomicWrite(marker, json({ enabled: true, plist: bytes }));
  if (!loaded || changed) command('/bin/launchctl', ['bootstrap', `gui/${uid}`, plist], { timeout: 15000 });
  if (!quiet) console.log('Maintenance enabled: daily at 04:15; session deletion disabled; no maintenance run during setup.');
}
function setup(initializeOnly = false) {
  nativeBinary();
  preflight();
  const updates = profiles.flatMap((p) => [{ file: configFile(p), bytes: json(configuration(p)) },
    { file: instructionFile(p), bytes: Buffer.concat([
      fs.readFileSync(path.join(packageRoot, 'shared/instructions.md')),
      ...(p === 'best'
        ? [Buffer.from('\n'), fs.readFileSync(path.join(packageRoot, 'shared/best-hybrid.md'))]
        : [Buffer.from('\n'), fs.readFileSync(path.join(packageRoot, 'shared/free-hybrid.md'))]),
    ]) }, ...reportFiles.map((file) => ({ file: reportFile(p, file),
      bytes: fs.readFileSync(path.join(packageRoot, 'shared/session-report', file)) }))]);
  locked(() => {
    const pending = initializeOnly ? updates.filter(({ file }) => !fs.existsSync(file)) : updates;
    if (!pending.length) return;
    provision();
    for (const p of profiles) for (const directory of [path.join(roots.config, p, 'v2/xdg-config/opencode'),
      path.join(roots.data, p, 'data/opencode'), path.join(roots.state, p, 'serena'), path.join(roots.cache, p)]) mkdir(directory);
    transaction(pending);
    if (!initializeOnly) cleanup('enable', true);
  });
  if (initializeOnly) return;
  console.log('BEST and FREE configured for native OpenCode V2. No auth imported; connect Go and OpenAI independently inside BEST with /connect.');
  console.log('Existing sessions keep their selected model; use /models or start a new session to adopt the configured coordinator.');
}
function validateProfile(profile) {
  if (!profiles.includes(profile)) fail('Expected profile: best or free');
}
function checkIdle() {
  if (fs.existsSync(path.join(roots.config, '.setup-lock'))) fail('Setup or rollback in progress; retry after it finishes');
  if (fs.existsSync(path.join(roots.config, '.pending'))) fail('Interrupted setup; rerun setup before launching');
}
function holdLaunchLease() {
  if (!packaged || !['darwin', 'linux'].includes(process.platform)) return;
  const directory = path.join(roots.config, '.launch-leases-v1');
  mkdir(directory);
  const stat = fs.lstatSync(directory);
  if (stat.uid !== process.getuid() || (stat.mode & 0o077)) fail('Unsafe Team launch lease directory');
  // Publish before the caller checks .setup-lock. Maintenance creates that
  // lock before looking for readers, so the two sides cannot both proceed.
  const lease = path.join(directory, `${process.pid}-${crypto.randomUUID()}`);
  fs.writeFileSync(lease, '', { flag: 'wx', mode: 0o600 });
  const release = () => {
    process.off('exit', release);
    fs.unlinkSync(lease);
  };
  process.once('exit', release);
  checkIdle();
  return release;
}
const managedPort = { best: '49376', free: '49377' };
const managedFile = (profile) => path.join(roots.config, profile, '.managed-service');
function managedService(profile) {
  const file = managedFile(profile);
  safe(file);
  return fs.existsSync(file);
}
function changeServiceMode(profile, binary, env, action) {
  const native = (...args) => command(binary, ['service', ...args], { env, timeout: 15000 });
  locked(() => {
    if (managedService(profile) === (action === 'adopt')) fail(`${profile} is already in the requested service mode`);
    if (native('status') !== 'stopped') fail('Stop the existing managed service normally before changing mode');
    const db = path.join(roots.data, profile, 'data/opencode/opencode.db');
    const files = [db, `${db}-wal`, `${db}-shm`].filter(file => fs.existsSync(file));
    if (files.length) {
      const holders = spawnSync('/usr/sbin/lsof', ['-nP', '-w', '-t', ...files], { encoding: 'utf8', timeout: 10000 });
      if (holders.stdout?.trim()) fail(`Close ${profile} database holders normally before changing mode: ${holders.stdout.trim().split(/\s+/).join(', ')}`);
      if (holders.status !== 1 || holders.stderr?.trim()) fail(`Could not verify that ${profile} database is idle`);
    }
    if (native('get', 'remote') !== 'false') fail('Disable native remote access before changing service mode');
    if (action === 'release') {
      fs.unlinkSync(managedFile(profile));
      return;
    }
    const hostname = native('get', 'hostname');
    // Native saved environment can override XDG data and profile config in the detached server.
    const savedEnv = spawnSync(binary, ['service', 'get', 'env'], { env, encoding: 'utf8', timeout: 15000 });
    if (native('get', 'disabled') !== 'false' || (hostname && hostname !== '127.0.0.1') ||
        savedEnv.status !== 0 || !/^\{\s*\}$/.test(savedEnv.stdout.trim())) {
      fail('Adoption requires enabled native service settings, a loopback listener and no saved environment overrides');
    }
    const port = native('get', 'port');
    if (port && port !== managedPort[profile]) fail(`Native port is already configured; review it before adopting port ${managedPort[profile]}`);
    if (!port) native('set', 'port', managedPort[profile]);
    atomicWrite(managedFile(profile), 'managed\n');
  });
  console.log(`${profile}: ${action === 'adopt' ? 'managed mode enabled; use service start to start it' : 'standalone mode restored'}`);
}
function doctor() {
  const { version } = nativeBinary();
  preflight();
  checkSerena();
  const commit = checkECC();
  checkIdle();
  for (const p of profiles) {
    const config = JSON.parse(fs.readFileSync(configFile(p), 'utf8'));
    if (config.default_agent !== 'build' || !config.agents?.reviewer || !fs.existsSync(instructionFile(p))) fail(`${p} needs setup`);
    console.log(`${p}: config present; auth/model availability NOT tested`);
  }
  console.log(`OpenCode ${version}; Serena 1.7.0; ECC ${commit}. Native network acceptance is a separate check.`);
}
function launch(profile, args) {
  validateProfile(profile);
  if (packaged && ['upgrade', 'update'].includes(args[0])) {
    fail('OpenCode Team is Homebrew-managed. Run `brew upgrade ThomasDanilo96/opencode-team/opencode-team` in your shell.');
  }
  const serviceStatus = args.length === 2 && args[0] === 'service' && args[1] === 'status';
  const modeChange = args.length === 2 && args[0] === 'service' && ['adopt', 'release'].includes(args[1]);
  preflight();
  const release = holdLaunchLease();
  checkIdle();
  const normalLaunch = !args.length || ['run', 'mini', '-s', '--session', '-c', '--continue'].includes(args[0]);
  if (normalLaunch && managed.some(file => !fs.existsSync(file))) setup(true);
  const managedMode = managedService(profile);
  if (!managedMode && !serviceStatus && !modeChange && ['pair', 'service'].includes(args[0])) {
    fail('Pairing and service changes require a qualified managed service cutover. Use service status to check the native service.');
  }
  const separator = args.indexOf('--');
  if (managedMode && (args[0] === 'serve' || args.slice(0, separator < 0 ? args.length : separator)
    .some(arg => /^--(?:standalone|server)(?:=|$)/.test(arg)))) fail('Managed profiles cannot launch private servers or override the server URL');
  const serviceAction = args.join(' ');
  if (managedMode && args[0] === 'service' && !modeChange && ![
    'service status', 'service start', 'service stop', 'service get remote', 'service unset remote',
  ].includes(serviceAction)) fail('Unsupported managed service command; use status, start, stop, get remote, unset remote or release');
  if (managedMode && args[0] === 'pair' && !(args.length === 2 && args[1] === '--remote')) fail('Use pair --remote for native mobile pairing');
  if (!fs.existsSync(configFile(profile)) || !fs.existsSync(instructionFile(profile))) fail('Profile not configured; run opencode-team setup');
  const { binary } = nativeBinary();
  checkIdle();
  const env = profileEnvironment(profile);
  if (modeChange) return changeServiceMode(profile, binary, env, args[1]);
  if (args[0] === 'pair' &&
      command(binary, ['service', 'status'], { env, timeout: 15000 }) !== `http://127.0.0.1:${managedPort[profile]}`) {
    fail(`Start and verify the dedicated ${profile} service before remote pairing`);
  }
  if (!serviceStatus) repairKegReferences(profile);
  checkIdle();
  if (managedService(profile) !== managedMode) fail('Profile service mode changed; retry');
  if (['darwin', 'linux'].includes(process.platform) && !teamHome && normalLaunch) {
    try {
      if (process.platform === 'linux') locked(() => cleanup('enable', 'launch'));
      else cleanup('enable', 'launch');
    }
    catch (error) { console.warn(`Maintenance not reconciled: ${error.message}`); }
  }
  const nativeArgs = [...args];
  if (!managedMode && !serviceStatus) nativeArgs.splice(separator < 0 ? nativeArgs.length : separator, 0, '--standalone');
  const child = spawn(binary, nativeArgs, { env, stdio: 'inherit' });
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const handlers = signals.map((signal) => {
    const handler = () => child.kill(signal);
    process.on(signal, handler);
    return handler;
  });
  child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', (code, signal) => {
    signals.forEach((s, i) => process.off(s, handlers[i]));
    release?.();
    if (signal) process.kill(process.pid, signal);
    else process.exitCode = code ?? 1;
  });
}
function help() {
  console.log(`OpenCode Team: native V2 profiles\n\n  opencode-team best|free [native OpenCode arguments]\n  opencode-team start best|free [native OpenCode arguments]\n  opencode-team setup\n  opencode-team doctor\n  opencode-team config best|free\n  opencode-team rollback BACKUP_ID\n  opencode-team cleanup enable|disable|uninstall|status|run|dry-run
  opencode-team best|free service status|adopt|start|stop|release
  opencode-team best|free pair --remote
  opencode-team cleanup legacy-status
  opencode-team cleanup legacy-retire LABEL --approve
  opencode-team best quota status|forecast|doctor
  opencode-team best quota report --days 7
  opencode-team best quota monitor|refresh|verify-runtime|activate|disable
  opencode-team best quota install
  opencode-team best quota confirm-extra-usage-off --confirmed-by USER_LABEL --confirmed-at ISO_TIMESTAMP
  opencode-team best quota revoke-extra-usage-confirmation --confirmed-by USER_LABEL
  opencode-team best quota configure < policy.json
  opencode-team best quota manual openai|opencode-go < verified-usage.json
   opencode-team version\n\nBEST: OpenAI coordinator + Go workers; connect both subscriptions with /connect.\nFREE: verified free models only; no paid credentials or fallback.\nmacOS setup schedules safe maintenance daily; session deletion is disabled.\nDisable/uninstall persist across setup.\nCustom HOME/root skips automatic scheduling; explicit enable requires the login HOME.\nResume natively: opencode-team best -s SESSION_ID\nProfiles use standalone mode until explicitly adopted into their dedicated native service.\nSee docs/opencode-v2-compatibility.md for cutover, rollback and remote security.`);
}
try {
  const [action = 'help', ...args] = process.argv.slice(2);
  if (action === 'best' && args[0] === 'quota') {
    holdLaunchLease();
    const { quotaCLI, nativeUsageReport } = await import('./best-quota-cli.mjs');
    const file = path.join(roots.state, 'best/quota/state.json');
    const quotaScope = { configFile: configFile('best'), databaseDirectory: path.join(roots.data, 'best/data/opencode') };
    if (args[1] === 'install' && args.length === 2) {
      // Extend the active file, never run setup or regenerate either profile.
      await updateQuotaState(file, current => ({ ...current, policy: current.policy ?? { mode: 'monitor' } }));
      locked(() => {
        safe(configFile('best'));
        const config = JSON.parse(fs.readFileSync(configFile('best'), 'utf8'));
        const plugin = path.join(persistedAssetRoot(), quotaAsset);
        config.plugins ??= [];
        const previous = config.plugins.findIndex(p => {
          const source = typeof p === 'string' ? p : p.package;
          if (source === plugin || legacyKegAsset(source, quotaAsset)) return true;
          if (!path.isAbsolute(source) || path.basename(source) !== 'best-quota-plugin') return false;
          const manifest = path.join(source, 'package.json');
          safe(manifest);
          try { return JSON.parse(fs.readFileSync(manifest, 'utf8')).name === 'opencode-team-best-quota'; }
          catch { fail('Cannot verify previous governor package; configuration not changed'); }
        });
        if (previous >= 0 && (typeof config.plugins[previous] === 'string' ? config.plugins[previous] : config.plugins[previous].package) !== plugin) {
          const entry = config.plugins[previous];
          config.plugins[previous] = typeof entry === 'string' ? { package: plugin, options: { stateFile: file } }
            : { ...entry, package: plugin };
          transaction([{ file: configFile('best'), bytes: json(config) }]);
        } else if (previous < 0) {
          config.plugins.push({ package: plugin, options: { stateFile: file } });
          transaction([{ file: configFile('best'), bytes: json(config) }]);
        }
      });
      console.log(json(await quotaCLI(['status'], file, quotaScope)));
    } else if (args[1] === 'refresh' && args.length === 2) {
      if (!readQuotaState(file).policy || readQuotaState(file).policy.mode === 'disabled') fail('Enable read-only quota collection first: best quota monitor');
      checkIdle();
      const { binary } = nativeBinary();
      checkIdle();
      const nativeArgs = managedService('best') ? ['debug', 'agents'] : ['api', 'get', '/api/agent', '--standalone'];
      command(binary, nativeArgs, { env: profileEnvironment('best'), timeout: 90000 });
      console.log(json(await quotaCLI(['status'], file, quotaScope)));
    } else if (args[1] === 'verify-runtime' && args.length === 2) {
      const { binary, version } = nativeBinary();
      command(process.execPath, ['--test', path.join(packageRoot, 'tests/best-quota-native.test.mjs')], {
        cwd: packageRoot, env: { ...process.env, OPENCODE_QUOTA_NATIVE_BIN: binary,
          OPENCODE_QUOTA_NATIVE_BUILD_FALLBACK: packaged ? '1' : '',
          OPENCODE_QUOTA_NATIVE_BEST_COMPLETION: packaged ? '1' : '' }, timeout: 90000,
      });
      // Record the actual installed runtime version, not a remembered one:
      // activation gates compare this receipt against the verified allow-list.
      const actual = version.match(/2\.\d+\.\d+/)?.[0];
      if (!actual) fail(`Cannot determine OpenCode runtime version from: ${version}`);
      await updateQuotaState(file, current => ({ ...current, runtime: { ...current.runtime,
        version: actual, loadedAt: current.runtime?.loadedAt ?? new Date().toISOString(),
        hookVerified: true, verifiedAt: new Date().toISOString() } }));
      console.log(json(await quotaCLI(['doctor'], file, quotaScope)));
    } else if (args[1] === 'report') {
      const report = await quotaCLI(args.slice(1), file, quotaScope);
      report.historical = { status: 'UNAVAILABLE' };
      if (fs.existsSync(configFile('best'))) {
        const packagedRuntime = packaged ? nativeBinary() : undefined;
        const to = Date.now(), from = to - report.days * 86400000;
        try {
          checkIdle();
          const { binary } = packagedRuntime ?? nativeBinary();
          checkIdle();
          const nativeArgs = ['api', 'get', `/api/experimental/session/stats?from=${from}&to=${to}&tools=summary`];
          if (!managedService('best')) nativeArgs.push('--standalone');
          report.historical = nativeUsageReport(JSON.parse(command(binary, nativeArgs,
            { env: profileEnvironment('best'), timeout: 90000 })));
        } catch {
          report.historical = { status: 'UNAVAILABLE', error: 'NATIVE_STATS_UNAVAILABLE' };
        }
      }
      console.log(json(report));
    } else console.log(json(await quotaCLI(args.slice(1), file, quotaScope)));
  }
  else if (profiles.includes(action)) launch(action, args);
  else if (action === 'start') launch(args[0], args.slice(1));
  else if (['help', '--help', '-h'].includes(action)) help();
  else if (action === 'version' || action === '--version') console.log(`OpenCode Team ${fs.readFileSync(path.join(packageRoot, 'VERSION'), 'utf8').trim()}`);
  else if (action === 'setup' && !args.length) setup();
  else if (action === 'doctor' && !args.length) doctor();
  else if (action === 'cleanup') {
    if (args[0] === 'legacy-status' && args.length === 1) legacyStatus();
    else if (args[0] === 'legacy-retire' && args.length === 3 && args[2] === '--approve') {
      if (process.platform !== 'darwin') fail('Legacy retire: macOS only.');
      locked(() => legacyRetire(args[1]));
    }
    else if (args.length === 1) {
      if (!['darwin', 'linux'].includes(process.platform) || ['status', 'dry-run', 'run'].includes(args[0])) cleanup(args[0]);
      else locked(() => cleanup(args[0]));
    }
    else fail(`Unknown cleanup subcommand: cleanup ${args.join(' ')}. Use --help for supported subcommands.`);
  }
  else if (action === 'config' && args.length === 1) { validateProfile(args[0]); console.log(configFile(args[0])); }
  else if (action === 'rollback' && args.length === 1) { preflight(); locked(() => transaction(readManifest(args[0]))); }
  else fail(`Unknown command or arguments: ${action}. Use --help; only best/free profiles are supported.`);
} catch (error) { console.error(`opencode-team: ${error.message}`); process.exitCode = 1; }
