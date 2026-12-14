// MONARCH EDITION start screen: a few seconds of ANSI on the terminal, then the launcher starts Claude Code.
// Terminal output only: no file written, no network, no model, nothing reaches the AI context.
// Usage: node awaken.mjs <version>. Off with BEST_NO_AWAKEN=1 or a file `no-awaken` in the profile.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const env = process.env;
const profile = env.CLAUDE_CONFIG_DIR ?? '';
const out = process.stdout;
if (!out.isTTY || !process.stdin.isTTY || env.BEST_NO_AWAKEN || (profile && fs.existsSync(path.join(profile, 'no-awaken')))) process.exit(0);

const version = (process.argv[2] ?? '').replace(/[^0-9A-Za-z._+-]/g, '');
const cols = out.columns || 80, rows = out.rows || 24;
const plain = Boolean(env.NO_COLOR) || !env.TERM || env.TERM === 'dumb';
const truecolor = !plain && (/truecolor|24bit/.test(env.COLORTERM ?? '') || (env.TERM_PROGRAM === 'Apple_Terminal' && Number.parseInt(os.release(), 10) >= 25));
const PW = 56, PH = 33, GAP = 2, PANEL = 62;                       // portrait columns and rows, gap, panel width
const tier = cols < 66 || rows < 28 ? 'line' : truecolor && cols >= PW + GAP + PANEL && rows >= PH + 8 ? 'full' : 'panel';

const BG = [4, 3, 10], VIOLET = [140, 70, 245], LILAC = [190, 170, 240], PALE = [236, 226, 255], DIM = [92, 84, 130];
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const near = (v) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40)));
const level = (v) => [0, 95, 135, 175, 215, 255][near(v)];
const code = ([r, g, b], ground = 38) => {
  if (truecolor) return `\x1b[${ground};2;${r};${g};${b}m`;
  const cube = 16 + 36 * near(r) + 6 * near(g) + near(b);
  const grey = clamp(Math.round((r + g + b) / 3 / 10.6) + 231, 232, 255);
  const grey_d = (232 <= grey && grey <= 255) ? ((8 + (grey - 232) * 10 - r) ** 2 + (8 + (grey - 232) * 10 - g) ** 2 + (8 + (grey - 232) * 10 - b) ** 2) : 1e9;
  const cube_d = (level(r) - r) ** 2 + (level(g) - g) ** 2 + (level(b) - b) ** 2;
  return `\x1b[${ground};5;${grey_d < cube_d ? grey : cube}m`;
};

const BGC = () => (plain ? '' : code(BG, 48));
// A row of text: segments of known width, so rows can be centred and padded without counting escapes.
class Row {
  s = ''; w = 0;
  add(text, color, f = 1, bold = false) {
    if (plain) { this.s += text; } else this.s += `${BGC()}${bold ? '\x1b[1m' : ''}${code(mix(BG, color, clamp(f)))}${text}\x1b[22m`;
    this.w += [...text].length; return this;
  }
  gap(n) { this.s += ' '.repeat(Math.max(0, n)); this.w += Math.max(0, n); return this; }
  centered(width) { const left = Math.floor((width - this.w) / 2), r = new Row().gap(left); r.s += this.s; r.w += this.w; return r.gap(width - r.w); }
  padded(width) { return new Row().gap(0).raw(this.s, this.w).gap(width - this.w); }
  raw(s, w) { this.s += s; this.w += w; return this; }
}
const spaced = (text, between = 1) => text.split(' ').map((word) => [...word].join(' '.repeat(between))).join(' '.repeat(between * 2 + 1));

const FONT = { A: ['.###.', '#...#', '#####', '#...#', '#...#'], R: ['####.', '#...#', '####.', '#.#..', '#..#.'], I: ['#####', '..#..', '..#..', '..#..', '#####'],
  S: ['.####', '#....', '.###.', '....#', '####.'], E: ['#####', '#....', '####.', '#....', '#####'], '.': ['.....', '.....', '.....', '.....', '..#..'] };
const CROWN = ['......#......', '.#...###...#.', '.##.#####.##.', '.###########.', '.#.#.#.#.#.#.', '.###########.'];
const halves = (rowsOfPixels, width, colorOf, f) => {   // pixels in pairs of rows -> upper/lower half blocks
  const lines = [];
  for (let y = 0; y < rowsOfPixels.length; y += 2) {
    const line = new Row();
    for (let x = 0; x < width; x++) {
      const up = rowsOfPixels[y]?.[x] === '#', low = rowsOfPixels[y + 1]?.[x] === '#';
      line.add(up && low ? '█' : up ? '▀' : low ? '▄' : ' ', colorOf(y), f);
    }
    lines.push(line);
  }
  return lines;
};

const ARMY = [['♛', 'Sonnet 5.5', 'Coordinator'], ['∞', 'Fable 5.2', 'Strategy'], ['≡', 'Opus 5.5', 'Advanced'],
  ['↯', 'Astra 6.3', 'Development'], ['◎', 'Haiku 5.5', 'Recon'], ['☼', 'Sol 6.2', 'Implementation'], ['☾', 'Luna 6', 'Tasks']];
const ORDER = [0, 1, 2, 3, 4, 5, 6];

// The portrait: the local one in the profile if there is one, else the bundled original character.
const load = (file) => { try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); return d.w === PW && d.h === PH * 2 && d.px.length === d.w * d.h ? d : null; } catch { return null; } };
const portrait = tier === 'full' ? (profile && load(path.join(profile, 'awaken/portrait.json'))) || load(path.join(import.meta.dirname, 'awaken/original.json')) : null;
let pix, glow;
if (portrait) {
  const ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+/';
  const pal = portrait.pal.map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
  pix = [...portrait.px].map((c) => pal[ALPHA.indexOf(c)]);
  glow = new Map();
  for (const e of portrait.eye) for (let dy = -6; dy <= 6; dy++) for (let dx = -9; dx <= 9; dx++) {
    const x = (e % PW) + dx, y = Math.floor(e / PW) + dy;
    if (x < 0 || y < 0 || x >= PW || y >= PH * 2) continue;
    glow.set(y * PW + x, Math.max(glow.get(y * PW + x) ?? 0, (1 - Math.hypot(dx / 9, dy / 6)) ** 2));
  }
}
const eyeSet = new Set(portrait?.eye ?? []);
const portraitRow = (y, gain, eye) => {
  let s = '', last = '';
  const color = (i) => {
    let c = pix[i];
    if (eyeSet.has(i)) c = mix(mix(c, BG, 0.2), mix(c, [225, 185, 255], 0.55), eye);
    else if (glow.has(i)) c = c.map((v, k) => Math.min(255, v + [120, 60, 230][k] * glow.get(i) * eye * 0.85));
    return c.map((v) => Math.round(v * gain));
  };
  for (let x = 0; x < PW; x++) {
    const a = code(color(2 * y * PW + x)) + code(color((2 * y + 1) * PW + x), 48);
    s += (a === last ? '' : a) + '▀'; last = a;
  }
  return s + BGC();
};

// Everything the screen shows, from the state of the animation: t title, a letters of ARISE, b brand, box, army, m message.
const frame = (st) => {
  const P = [];
  const crown = halves(CROWN, 13, (y) => (y < 2 ? PALE : VIOLET), st.t);
  for (const l of crown) P.push(l.centered(PANEL));
  P.push(new Row().gap(PANEL));
  P.push(new Row().add(spaced('MONARCH', 3), PALE, st.t, true).centered(PANEL));
  P.push(new Row().add(spaced('EDITION', 2), LILAC, st.t).centered(PANEL));
  P.push(new Row().add('─'.repeat(24), VIOLET, st.t * 0.7).add(' ◆ ', PALE, st.t).add('─'.repeat(24), VIOLET, st.t * 0.7).centered(PANEL));
  P.push(new Row().gap(PANEL));
  const letters = [...'ARISE.'];
  const art = [0, 1, 2].map(() => new Row());
  letters.forEach((ch, i) => {
    halves(FONT[ch], 5, (y) => [PALE, [214, 190, 255], [166, 112, 255]][y / 2], clamp(st.a - i)).forEach((l, r) => {
      art[r].raw(l.s, l.w);
      if (i < letters.length - 1) art[r].gap(2);
    });
  });
  for (const r of art) P.push(r.centered(PANEL));
  P.push(new Row().gap(PANEL));
  P.push(new Row().add(spaced('CLAUDECODE BEST', 1), LILAC, st.b).add(`   v${version}`, PALE, st.b).centered(PANEL));
  P.push(new Row().gap(PANEL));
  const title = ` ${spaced('THE SHADOW ARMY', 1)} `, side = PANEL - 2 - [...title].length;
  P.push(new Row().add('╭' + '─'.repeat(Math.floor(side / 2)), VIOLET, st.box).add(title, PALE, st.box).add('─'.repeat(Math.ceil(side / 2)) + '╮', VIOLET, st.box));
  const cell = (i, width) => { const [icon, name, role] = ARMY[i], f = clamp(st.army - ORDER.indexOf(i)); return new Row().add(icon + ' ', LILAC, f).add(name.padEnd(10), PALE, f).add(' — ', DIM, f).add(role, [150, 130, 255], f).padded(width); };
  for (let r = 0; r < 4; r++) {
    const left = r < 3 ? cell(r, 28) : new Row().gap(28), right = cell(3 + r, 29);
    P.push(new Row().add('│', VIOLET, st.box).gap(1).raw(left.s, 28).gap(1).raw(right.s, 29).gap(1).add('│', VIOLET, st.box));
  }
  P.push(new Row().add('│', VIOLET, st.box).add('configured here · availability follows your own plans'.padStart(56).padEnd(60), DIM, st.box * 0.9).add('│', VIOLET, st.box));
  P.push(new Row().add('╰' + '─'.repeat(PANEL - 2) + '╯', VIOLET, st.box));
  const top = Math.floor(((tier === 'full' ? PH : P.length) - P.length) / 2);
  const lines = [];
  for (let y = 0; y < (tier === 'full' ? PH : P.length); y++) {
    const panel = P[y - top];
    lines.push(BGC() + (portrait ? portraitRow(y, st.g, st.e) + ' '.repeat(GAP) : '') + (panel ? panel.s : ''));
  }
  const width = tier === 'full' ? PW + GAP + PANEL : PANEL;
  lines.push(BGC());
  lines.push(BGC() + new Row().add(spaced('THE SHADOW ARMY AWAITS YOUR COMMAND', 1) + ' .', PALE, st.m).centered(width).s);
  const ruleW = Math.min(width - 10, 74), rule = new Row();
  for (let i = 0; i < ruleW; i++) rule.add('━', VIOLET, st.m * (1 - Math.abs(i - ruleW / 2) / (ruleW / 2)) ** 0.6, false);
  lines.push(BGC() + rule.centered(width).s);
  lines.push(BGC());
  const margin = ' '.repeat(Math.max(0, Math.floor((cols - width) / 2)));
  return [BGC(), ...lines].map((l) => BGC() + margin + l);
};

const FULL = { g: 1, e: 1, t: 1, a: 7, b: 1, box: 1, army: 8, m: 1 };
const H = frame(FULL).length;
const write = (lines) => out.write(`\x1b[?2026h\x1b[${H}A\r${lines.map((l) => `${l}\x1b[K`).join('\x1b[0m\n')}\x1b[0m\n\x1b[?2026l`);
const restore = () => { out.write('\x1b[0m\x1b[?25h'); if (saved) try { execFileSync('stty', [saved], { stdio: [0, 'ignore', 'ignore'] }); } catch {} };
let saved = '';

if (tier === 'line') {
  out.write(plain ? `MONARCH EDITION v${version}  ARISE\n` : `${code(VIOLET)}MONARCH EDITION\x1b[0m v${version}  ${code(PALE)}ARISE\x1b[0m\n`);
  process.exit(0);
}
if (plain) { out.write('\n' + frame(FULL).join('\n') + '\n'); process.exit(0); }

try { saved = execFileSync('stty', ['-g'], { stdio: [0, 'pipe', 'ignore'], encoding: 'utf8' }).trim(); execFileSync('stty', ['-icanon', '-echo', 'min', '0', 'time', '0'], { stdio: [0, 'ignore', 'ignore'] }); } catch { saved = ''; }
let skipped = false;
process.on('SIGINT', () => { skipped = true; });                                         // Ctrl-C skips, like any key
for (const signal of ['SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(1));
process.on('exit', restore);
out.write('\x1b[?25l' + '\n'.repeat(H));
const key = Buffer.alloc(1);
const pressed = () => { try { return saved !== '' && fs.readSync(0, key, 0, 1, null) > 0; } catch { return false; } };
const nap = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ease = (t) => 1 - (1 - t) ** 2.2;

const steps = [];
const run = (n, f) => { for (let i = 1; i <= n; i++) steps.push((st) => f(st, i / n, i)); };
run(18, (st, t) => { st.g = ease(t); });                                               // the portrait emerges from the dark
run(7, (st, t, i) => { st.e = [0.2, 0.6, 0.25, 0.9, 0.5, 1, 1][i - 1]; });             // the eye ignites
run(6, (st, t) => { st.t = t; });                                                      // crown, MONARCH, EDITION
run(8, (st, t) => { st.a = t * 7; });                                                  // ARISE, letter by letter
run(3, (st, t) => { st.b = t; });
run(3, (st, t) => { st.box = t; });
run(10, (st, t) => { st.army = t * 8; });                                              // the shadow army, one by one
run(4, (st, t) => { st.m = t; });
const st = { g: 0, e: 0, t: 0, a: 0, b: 0, box: 0, army: 0, m: 0 };
for (const step of steps) {
  step(st);
  write(frame(st));
  if (skipped || pressed()) { skipped = true; break; }
  await nap(66);
}
if (skipped) write(frame(FULL)); else await nap(700);
