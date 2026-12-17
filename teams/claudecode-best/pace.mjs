#!/usr/bin/env node
// SessionStart and UserPromptSubmit hook: tells the coordinator the weekly pace of
// both subscriptions from the snapshots already on disk (the status line's quota
// file and the newest Codex rollout). No network, no model. SessionStart always
// says it (a new, resumed, cleared or compacted context has lost it); a prompt
// repeats it only when the picture changed or six hours have passed.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, fstatSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const WEEK = 604800, STALE = 12 * 3600, UNDER = -15, OVER = 15, REPEAT = 6 * 3600; // under/over: strictly more than 15 points

const newest = (dir, pattern, depth) => {
  const found = [];
  const walk = (path, level) => {
    let names; try { names = readdirSync(path); } catch { return; }
    for (const name of names) {
      const full = join(path, name);
      if (level < depth) walk(full, level + 1);
      else if (pattern.test(name)) { try { found.push([statSync(full).mtimeMs, full]); } catch { /* gone */ } }
    }
  };
  walk(dir, 0);
  return found.sort((a, b) => b[0] - a[0]).map(item => item[1]);
};

const tail = (file, bytes = 262144) => {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size, length = Math.min(size, bytes), buffer = Buffer.alloc(length);
    readSync(fd, buffer, 0, length, size - length);
    return buffer.toString('utf8').split('\n');
  } finally { closeSync(fd); }
};

// Each reader returns { used, resets, at } or undefined: missing, unreadable, past its reset or too old.
export function claudeSnapshot(profile, now) {
  const [file] = newest(join(profile, 'handoff/quota'), /\.json$/, 0);
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return fresh({ used: data.seven_day?.used_percentage, resets: data.seven_day?.resets_at, at: Date.parse(data.at) / 1000,
      five: open(data.five_hour?.used_percentage, data.five_hour?.resets_at, now) }, now);
  } catch { return undefined; }
}

export function codexSnapshot(profile, now) {
  for (const file of newest(join(profile, 'codex/sessions'), /^rollout-.*\.jsonl$/, 3).slice(0, 4)) {
    try {
      for (const line of tail(file).reverse()) {
        if (!line.includes('rate_limits')) continue;
        let event; try { event = JSON.parse(line); } catch { continue; }
        const limits = event?.payload?.rate_limits;
        if (limits?.secondary) return fresh({ used: limits.secondary.used_percent, resets: limits.secondary.resets_at,
          at: Date.parse(event.timestamp) / 1000, five: open(limits.primary?.used_percent, limits.primary?.resets_at, now) }, now);
      }
    } catch { /* next file */ }
  }
  return undefined;
}

// The five-hour figure counts only while its own window is still open.
const open = (used, resets, now) => Number.isFinite(used) && Number.isFinite(resets) && resets > now ? used : undefined;

const fresh = (snap, now) => Number.isFinite(snap.used) && Number.isFinite(snap.resets) && Number.isFinite(snap.at) &&
  snap.resets > now && snap.at <= now + 300 && now - snap.at <= STALE ? snap : undefined;

const state = (snap, now) => {
  if (!snap) return undefined;
  const elapsed = Math.min(100, Math.max(0, Math.round(100 * (1 - (snap.resets - now) / WEEK))));
  const elapsedRaw = 100 * (1 - (snap.resets - now) / WEEK), delta = snap.used - elapsedRaw;
  return { used: Math.round(snap.used), elapsed, delta, five: snap.five,
    kind: snap.used >= 90 ? 'near' : delta < UNDER ? 'under' : delta > OVER ? 'over' : 'on' };
};

const MEANING = {
  under: 'under pace', over: 'over pace', on: 'on pace', near: 'close to the limit: keep it for coordination and priority work',
};

export function signal(profile, now = Math.floor(Date.now() / 1000)) {
  const claude = state(claudeSnapshot(profile, now), now), codex = state(codexSnapshot(profile, now), now);
  const part = (name, s) => s
    ? `${name} week ${s.used}% used, ${s.elapsed}% elapsed (${MEANING[s.kind]})${s.five >= 80 ? `, 5h window ${Math.round(s.five)}%` : ''}`
    : `${name} snapshot missing or older than 12h: ordinary routing`;
  let text = `Pace: ${part('Claude', claude)}; ${part('Codex', codex)}.`;
  if (codex?.kind === 'under') text += ' Favour Codex for the independent productive parts it suits.';
  if (claude?.kind === 'under') text += ' Claude has room for the parts its specialists suit.';
  text += ' Fable has no counter. Never create a part to consume quota.';
  const hot = s => s?.five >= 80 ? '!' : '';
  return { text, key: `${claude?.kind ?? '-'}${hot(claude)}/${codex?.kind ?? '-'}${hot(codex)}` };
}

export function decide(profile, event, now = Math.floor(Date.now() / 1000)) {
  const name = event?.hook_event_name;
  if (name !== 'SessionStart' && name !== 'UserPromptSubmit') return '';
  const { text, key } = signal(profile, now);
  const session = /^[\w-]+$/.test(event.session_id ?? '') ? event.session_id : undefined;
  const file = session && join(profile, 'state/pace', `${session}.json`);
  if (name === 'UserPromptSubmit') {
    if (!file) return '';
    try {
      const last = JSON.parse(readFileSync(file, 'utf8'));
      if (last.key === key && now - last.at < REPEAT) return '';
    } catch { /* never said in this session */ }
  }
  if (file) {
    try {
      mkdirSync(join(profile, 'state/pace'), { recursive: true, mode: 0o700 });
      writeFileSync(`${file}.new`, JSON.stringify({ key, at: now }), { mode: 0o600 });
      renameSync(`${file}.new`, file);
    } catch { /* the signal still goes out */ }
  }
  return text;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  // A failure here must never get in the way of the prompt.
  try {
    const event = JSON.parse(readFileSync(0, 'utf8'));
    const profile = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.config/claudecode/best');
    const context = decide(profile, event);
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event.hook_event_name, additionalContext: context } }));
  } catch { /* unreadable payload */ }
}
