#!/usr/bin/env node
// Cube Cooperation (#430): the level designer. Cubes are laid out with a real mouse and real (emulated) touch, checked, saved, printed, moved to
// another device and played, on one screen and on two. Nothing sets a square or moves a player except the page's own input.
//
//   codes    - no browser. A cube comes back from its code the same; codes written down once still open; slips, other kinds, junk and
//              oversized text are refused, and whatever is let in is a proper cube.
//   verdicts - no browser. "Can it be finished?", "does it need both?" and "can you get stuck?" on cubes where the answer is known, "couldn't
//              tell" when there is too much to try, and made-up cubes (the same ones every time) played at random by two players through the
//              game's own step: never won after a no, never out alone after "needs help", never at rest where the search says nobody can be.
//              Then small cubes with blinking lasers, where everything two players can do, pressing on the beat, is played out through that same step, with
//              none of the page's search in it, and every definite answer has to agree. And the time limit, reached inside each part of the search in turn.
//   edit     - a cube with every piece, by mouse and again by touch; dragging, changing your mind, undo and redo, the players and the way out.
//   saves    - reload, change, delete; progress on the built-in cubes is byte for byte the same throughout; a damaged, newer, full or blocked storage.
//   check    - the answers on the screen, the page alive meanwhile, stopping, giving up, and a browser without Workers.
//   play     - a cube laid out by touch, then played to the end by touch; another by code, played by keys. Menus on the way.
//   two      - on two devices through the home server: played to the end, kept by the friend, the friend dropping out and coming back, the leader
//              dropping out, hostile codes from a made-up friend (after a proper one, and as the first there is), and the longest message.
//   layout   - 8 phone and tablet sizes and a laptop: every button on screen, at least 44 px, none over another, and the squares clear of them.
//   paper    - the sheet: one US Letter page, no colour, a picture of every piece, letters and numbers.
//
// Usage:
//   node scripts/cc-design.mjs                    # everything (about 13 minutes; longer on a busy laptop)
//   node scripts/cc-design.mjs --run edit         # one run (repeatable)
//   node scripts/cc-design.mjs path/cube-cooperation.html --shots dir
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { useRulesOf, loadRules, planFor, clash, waiting, strayTips } from './cc-solver.mjs';
import { ask } from './cc-hints.mjs';
import { useDevices, sleep, checker, startRelay, lineTo, killAll, device, must, host, join, together, stand, begin, pick, play, byKeys, CantJudge } from './cc-device.mjs';

const RUN_TIMEOUT_MS = 40 * 60000, SAVE = 'cube-cooperation:v1', KEY = 'cube-cooperation-designs:v1';
const args = process.argv.slice(2), runs = []; let target = null, shots = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--run') runs.push(args[++i]);
  else if (args[i] === '--shots') fs.mkdirSync(shots = path.resolve(args[++i]), { recursive: true });
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
if (!runs.length) runs.push('codes', 'verdicts', 'edit', 'saves', 'check', 'play', 'two', 'layout', 'paper');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), page = path.resolve(target ?? path.join(repo, 'cube-cooperation.html'));
if (path.basename(page) !== 'cube-cooperation.html') { console.error('the page must be called cube-cooperation.html: the relay serves its folder'); process.exit(2); }
try { useRulesOf(page); } catch (e) { console.error(e.message); process.exit(2); }
useDevices({ page, shots });
// the search and the designer's own part, from the page that is being checked
const html = fs.readFileSync(page, 'utf8'), part = (id) => new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`).exec(html)[1], { Solver, Design } = vm.runInNewContext(part('cube-solver') + part('cube-design') + ';({ Solver, Design })', {}), P = Design.PIECES;
const { atRest, schedule, carried } = Solver, explore = (Rules, n, who, lasers, avoid = false, more = {}) => Solver.explore(Rules, n, who, lasers, avoid, { pause: () => new Promise(setImmediate), ...more });

// ---- cubes drawn with one letter a square: as in the rules' maps, and w x y z for the platforms a b c d, W X Y Z for their stops,
// > } ] lasers to the right (always, first, second) and < { [ to the left
const MARK = '.#12Eabcd' + 'ABCD' + 'kmKM' + 'o~ts_' + 'wxyz' + 'WXYZ' + 'v^gj' + '>}]<{[';
const cube = (rows, pic = 0, hue = 0) => ({ size: rows.length, pic, hue, cells: [...rows.join('')].map((c) => MARK.indexOf(c)) }), codeOf = (rows, ...more) => Design.encode(cube(rows, ...more));
const OPEN = ['..EE...', '.......', '.......', '.......', '.......', '.......', '..1.2..'];
const KNOWN = {                                              // what is true of each is plain from the drawing
  open: [OPEN, { can: 'yes', solo: [true, true], stuck: false }],
  'walled off': [['..EE...', '.......', '#######', '.......', '.......', '.......', '..1.2..'], { can: 'no' }],
  'a door each way': [['##EE###', '#..a..#', '#.....#', '###A###', '#.....#', '#..a..#', '#.1.2.#'], { can: 'yes', solo: [false, false], stuck: false }],
  'only player 1 is shut in': [['..EE...', '...a...', '....2..', '.......', '##A####', '..1...#', '......#'], { can: 'yes', solo: [false, true], stuck: false }],
  'a spring into a pit': [['..EE...', '.......', '...####', '..j#.##', '...####', '.......', '..1.2..'], { can: 'yes', solo: [true, true], stuck: true }],
  'a platform each way': [['..EE...', '..a.a..', '___W___', '_______', '...w...', '.a...a.', '..1.2..'], { can: 'yes', solo: [false, false], stuck: false }],
  'a platform one way': [['..EE...', '.......', '___W___', '_______', '...w...', '.a...a.', '..1.2..'], { can: 'no' }],
  'a lock and its key': [['##EE###', '#.....#', '###K###', '#.....#', '#..k..#', '#.....#', '#.1.2.#'], { can: 'yes', solo: [true, true] }],
  'a lock without a key': [['##EE###', '#.....#', '###K###', '#.....#', '#.....#', '#.....#', '#.1.2.#'], { can: 'no' }],
  'a laser that is always on': [['##EE###', '#.....#', '>.....<', '#.....#', '#.....#', '#.....#', '#.1.2.#'], { can: 'no' }],
  'a laser that blinks': [['##EE###', '#.....#', '}......', '#.....#', '#.....#', '#.....#', '#.1.2.#'], { can: 'yes', solo: [true, true], stuck: false }],
  'teleporters over a wall': [['..EE...', '...t...', '#######', '.......', '...t...', '.......', '..1.2..'], { can: 'yes', solo: [true, true], stuck: false }],
  'a pillar and no switch': [['##EE###', '#.....#', '###v###', '#.....#', '#.....#', '#.....#', '#.1.2.#'], { can: 'no' }],
  // thrown over a wall, and the way back crosses or follows blinking lasers (#434): each beam is off for 7 squares' time
  'thrown over a wall, and two lasers that take turns keep the way back lit': ['100E4T083RC7171R13RR7KG0K1V1', { can: 'yes', solo: [true, true], stuck: true }],
  'thrown into a pit, and 10 squares back along one blinking laser': ['1G03H6000713GR00Y22NAN9AM2ANAJ00YDANANANANANANAS3H3', { can: 'yes', solo: [true, true], stuck: true }],
  // (nobody can really get back over these 8, but the answer only says so when there is a whole beat to spare)
  '8 squares back along a blinking laser: too close to call': [['EE12.j#.#', '.######.#', '.######.#', '........{', '#########', '#########', '#########', '#########', '#########'], { can: 'yes', solo: [true, true], stuck: null }],
  '7 squares back: only for somebody quicker than the beat, so couldn\'t tell': [['EE12j#.##', '.#####.##', '.#####.##', '.......{#', '#########', '#########', '#########', '#########', '#########'], { can: 'yes', solo: [true, true], stuck: null }],
  '6 squares back: there is always time': [['EE12j#.##', '#.####.##', '#.####.##', '#......{#', '#########', '#########', '#########', '#########', '#########'], { can: 'yes', solo: [true, true], stuck: false }],
  // player 1 is hit on the button every time, but the friend, holding their key, is through the door before that
  'a door open for only a moment': [['##EE###', '#b....#', '#B###A#', '#1###2#', '#a....<', '#######', '#######'], { can: 'unsure' }],
  'a pillar and a switch': [['##EE###', '#.....#', '###v###', '#.....#', '#..g..#', '#.....#', '#.1.2.#'], { can: 'yes', solo: [true, true] }],
};
const EVERY = ['####EE#####', 'kmKMo.ottss', 'abcdABCDv^g', 'w_W.x_Xy__Y', 'z_Z.~~~.j..', '>.........<', '}.........{', '].........[', '...........', '.o.........', '....1.2....'];      // every piece there is
const BOTH = KNOWN['a door each way'][0], say = (S) => console.log('  ... ' + S);
const same2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const seeded = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
function madeUp(r, sizes = [7, 7, 7, 9]) {                    // squares filled in anyhow, through the designer's own put()
  const ri = (n) => Math.floor(r() * n);
  for (;;) {
    let d = Design.blank(sizes[ri(sizes.length)], ri(8), ri(10)); const N = d.size, kinds = Array.from({ length: 3 + ri(6) }, () => ri(P.length)), set = (k, i) => { const v = Design.put(d, k, i); if (Array.isArray(v)) d = { ...d, cells: v }; }; let blocks = 0, most = 1 + ri(2);
    for (let i = 6 + ri(N * N * 0.7); i > 0; i--) { const c = r() < 0.35 ? 1 : kinds[ri(kinds.length)]; if (P[c].kit !== 'block' || blocks++ < most) set(ri(N * N), c); }
    for (const s of 'ts') { const i = Design.find('ring', s); for (let k = 0; k < 50 && Design.count(d, i) === 1; k++) set(ri(N * N), i); }
    for (const s of 'abcd') { const a = Design.find('lift', s), b = Design.find('stop', s); if (!d.cells.includes(a) && !d.cells.includes(b)) continue; const x = ri(N), y = 1 + ri(N - 2), h = r() < 0.5; set(h ? y * N : N + x, a); set(h ? y * N + 1 + ri(N - 1) : (2 + ri(N - 2)) * N + x, b); }
    if (Design.sound(d) && !Design.problems(d).length) return d;
  }
}
// the page's clean(), which looks at every state that comes from another device
const cleaner = (Rules) => { const at = html.indexOf('function clean(s, n) {'); return new Function('Rules', `const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;\n${html.slice(at, html.indexOf('\n}\n', at) + 2)}\nreturn clean;`)(Rules); };
async function planOf(d) { const Rules = loadRules(); Rules.setDesign(Design.compile(d)); const { plan } = await explore(Rules, Rules.DESIGN, [0, 1], 'real', true); return plan && schedule(Rules, Rules.DESIGN, plan); }

// ---- codes
const WRITTEN = {                                            // written down on 2026-12-30. If one of these stops opening, so do the cubes on everybody's devices
  '100E4R00000003GKGRCTQY': cube(OPEN), '101BH6N8WAA0NBJDA0ME557171MGZDA': cube(BOTH),
  '100E4R1RM0W602Q4TME2208BS4R': cube(KNOWN['only player 1 is shut in'][0]), '100E4R00AMF1JGN807171GWPD4': cube(KNOWN['a spring into a pit'][0]),
};
async function runCodes(ok) {
  for (const [code, d] of Object.entries(WRITTEN)) ok(`${code} still opens as the same cube`, same2(Design.decode(code).d, d) && Design.encode(d) === code, [Design.decode(code), Design.encode(d)]);
  const every = cube(EVERY); ok(`a cube with every one of the ${P.length} pieces comes back the same`, new Set(every.cells).size === P.length && same2(Design.decode(Design.encode(every)).d, every), Design.encode(every));
  { const c = Design.compile(every), Z = (x, y, dir, at) => ({ x, y, dir, ...(at !== undefined && { on: 7, off: 7, at }) }), same = (a, b) => same2([...a].sort((p, q) => p.y - q.y || p.x - q.x).map((o) => Object.entries(o).sort()), b.map((o) => Object.entries(o).sort()));
    ok('  and becomes the lasers and platforms that were drawn: which way, when, how far', same(c.lasers, [Z(0, 5, 1), Z(10, 5, 3), Z(0, 6, 1, 0), Z(10, 6, 3, 0), Z(0, 7, 1, 7), Z(10, 7, 3, 7)]) && same(c.lifts, [{ id: 'a', x: 0, y: 3, dir: 1, n: 2 }, { id: 'b', x: 4, y: 3, dir: 1, n: 2 }, { id: 'c', x: 7, y: 3, dir: 1, n: 3 }, { id: 'd', x: 0, y: 4, dir: 1, n: 2 }]), [c.lasers, c.lifts]); }
  const r = seeded(5), wrong = []; let longest = 0, slips = 0, near = 0;
  for (let i = 0; i < 600; i++) {
    const d = madeUp(r, [7, 9, 11]), code = Design.encode(d), typed = code.toLowerCase().replace(/(.{4})/g, '$1 ').replace(/0/g, 'o').replace(/1/g, i % 2 ? 'l' : 'I'); longest = Math.max(longest, typed.length);
    if (!same2(Design.decode(typed).d, d)) wrong.push(['typed', code]);
    for (let k = 0; k < 20; k++) { const at = Math.floor(r() * code.length), c = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[Math.floor(r() * 32)]; if (c === code[at]) continue; slips++; if (Design.decode(code.slice(0, at) + c + code.slice(at + 1)).d) near++; }
    const at = Math.floor(r() * (code.length - 1)); if (code[at] !== code[at + 1]) { slips++; if (Design.decode(code.slice(0, at) + code[at + 1] + code[at] + code.slice(at + 2)).d) near++; }
  }
  ok('600 made-up cubes come back the same from small letters, with gaps, O for 0 and I or L for 1', !wrong.length, wrong.slice(0, 3)); ok(`  ${slips} codes with one letter wrong or two swapped are all refused`, near === 0, near);
  const big = { size: 11, pic: 7, hue: 9, cells: Array(121).fill(0) }; [...EVERY.join('')].forEach((c, i) => { big.cells[i] = c === '.' || c === '#' ? 5 + i % 8 : MARK.indexOf(c); }); const long = Design.encode(big).replace(/(.{4})/g, '$1 ');
  ok(`the longest code there can be, with gaps, fits what the box and the page take (${long.length} of ${Design.LONGEST})`, Design.decode(long).d && long.length <= Design.LONGEST, long);
  // the sum, as anybody could work it out: so a code that adds up is not to be trusted either
  const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', sum = (t) => { let h = 0x811c9dc5; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 13; let out = ''; for (let i = 0; i < 4; i++) out += ABC[h >>> i * 5 & 31]; return out; }, seal = (t) => t + sum(t);
  ok('the check letters are worked out the same way here', seal('100E4R00000003GKGR') === '100E4R00000003GKGRCTQY', seal('100E4R00000003GKGR'));
  ok('a whole code of a later kind says so, and is not opened', same2(Design.decode(seal('200E4R00000003GKGR')), { why: 'newer' }), Design.decode(seal('200E4R00000003GKGR')));
  const junk = [null, undefined, 7, {}, [], ['100E4R00000003GKGRCTQY'], { length: 5, toUpperCase: () => 'x' }, '', ' ', '1', 'constructor', '__proto__', '<img src=x onerror="window.pwned=1">', '100E4R00000003GKGRCTQY<b>', '1'.repeat(401), '1'.repeat(1e6), ' '.repeat(1e6), seal('1'), seal('1' + 'Z'.repeat(300)), seal('1' + '0'.repeat(40)), seal('100E4R00000003GKG'), seal('100E4R00000003GKGR0'), seal('100E4R00000003GKGR00000000')];
  ok(`${junk.length} pieces of junk are refused, oversized ones too`, junk.every((j) => !Design.decode(j).d), junk.filter((j) => Design.decode(j).d));
  let let_ = 0; const odd = []; for (let i = 0; i < 30000; i++) { const base = i % 2 ? Design.encode(madeUpOnce(r, i)).slice(0, -4) : '1' + Array.from({ length: 12 + Math.floor(r() * 60) }, () => ABC[Math.floor(r() * 32)]).join(''); let t = [...base]; if (i % 2) for (let k = 0; k < 1 + i % 3; k++) t[1 + Math.floor(r() * (t.length - 1))] = ABC[Math.floor(r() * 32)]; const x = seal(t.join('')), v = Design.decode(x); if (v.d) { let_++; if (!Design.sound(v.d) || Design.encode(v.d) !== x) odd.push(x); } }
  ok(`of 30000 codes made to add up, those let in (${let_}) are proper cubes, each with just one way to write it`, let_ > 100 && !odd.length, [let_, odd.slice(0, 3)]);
}
const pool = []; const madeUpOnce = (r, i) => (pool[i % 60] ??= madeUp(r));

// ---- everything two players can do in a cube, by playing it: only Rules.start and Rules.step. Both choose again every `every` ticks.
// bad: whatever they can get into from which it is never won
function played(Rules, n, { who = [0, 1], limit = 60000, every = Rules.MOVE } = {}) {
  const L = Rules.level(n), round = Rules.MOVE * L.lasers.reduce((c, z) => (z.on ? Math.max(c, z.on + z.off) : c), 1), nb = L.blocks.length;      // (designed lasers all come round together)
  const copy = (S) => ({ ...S, lifts: S.lifts.map((o) => ({ ...o })), taken: [...S.taken], opened: [...S.opened], blocks: S.blocks.map((o) => ({ ...o })), players: S.players.map((o) => ({ ...o })), events: [] });
  const name = (S) => JSON.stringify([S.tick % round, S.up, S.turn, S.lifts, [...S.taken].sort(), [...S.opened].sort(), [...S.blocks, ...S.players].map((o) => (o.m || o.how ? [o.x, o.y, o.px, o.py, o.m, o.how] : [o.x, o.y])), S.players.map((P) => [nb ? P.dir : 0, P.zap, P.safe])]);
  const keys = (S, p) => {
    const P = S.players[p], out = [{}]; if (!who.includes(p) || P.zap >= every || P.m >= every) return out; const g = nb && Rules.blockBeside(S, p) >= 0;
    for (let dir = 0; dir < 4; dir++) { const x = P.x + Rules.DX[dir], y = P.y + Rules.DY[dir]; if (!nb && (L.tile[y * L.w + x] ?? '#') === '#') continue; out.push({ dir }); if (g) out.push({ dir, grab: true }); } return out;
  };
  const all = [Rules.start(n)], ids = new Map([[name(all[0]), 0]]), back = [[]], wins = [], out = [false, false];
  for (let i = 0; i < all.length; i++) {
    const S = all[i]; S.players.forEach((P, p) => { if (L.tile[P.y * L.w + P.x] === 'E') out[p] = true; });
    if (S.won) { wins.push(i); continue; } if (all.length > limit) return null;
    for (const a of keys(S, 0)) for (const b of keys(S, 1)) {
      const T = copy(S); for (let t = 0; t < every; t++) Rules.step(T, t ? [{ grab: a.grab }, { grab: b.grab }] : [a, b]);
      const k = T.won ? 'won' : name(T); let j = ids.get(k); if (j === undefined) { j = all.length; ids.set(k, j); all.push(T); back.push([]); } back[j].push(i);
    }
  }
  const good = new Set(wins); for (const i of good) for (const j of back[i]) good.add(j);
  return { won: wins.length > 0, out, bad: all.flatMap((S, i) => (good.has(i) ? [] : [S])) };
}
// small cubes with blinking lasers, for that. pit: a spring throws you in, and the way back follows a lane with lasers in it. Else: passages anyhow
function blinking(r, pit) {
  const ri = (n) => Math.floor(r() * n), N = pit ? 9 : 7, wall = 1, f = (ch) => MARK.indexOf(ch);
  for (;;) {
    const g = Array(N * N).fill(wall), free = () => g.flatMap((c, i) => (c ? [] : [i])), put = (ch) => { const at = free(); if (at.length) g[at[ri(at.length)]] = f(ch); };
    if (pit) {
      const far = ri(2), c = ri(4), row = 3, x = 6 + far;
      [...('EE12.'.slice(0, 4 + far) + 'j#.')].forEach((ch, i) => { g[i] = f(ch); }); for (let y = 1; y < row; y++) g[y * N + x] = g[y * N + c] = 0; for (let i = c; i <= x; i++) g[row * N + i] = 0;
      const right = r() < 0.7, left = c > 0 && (!right || r() < 0.45); if (right || !left) g[row * N + x + 1] = f('{['[ri(2)]); if (left) g[row * N + c - 1] = f('}]'[ri(2)]);
      if (r() < 0.3) g[N + (r() < 0.5 ? c : x) + 1] = f('{');
    } else {
      let x = ri(N), y = ri(N), n = 0; const most = 6 + ri(9);
      for (let i = 0; i < 200 && n < most; i++) for (let d = ri(4), k = 1 + ri(6); k > 0; k--) { const X = x + [0, 1, 0, -1][d], Y = y + [-1, 0, 1, 0][d]; if (X < 0 || Y < 0 || X >= N || Y >= N) break; x = X; y = Y; if (g[y * N + x]) { g[y * N + x] = 0; n++; } }
      const e = free().filter((i) => i % N < N - 1 && !g[i + 1]); if (!e.length) continue; const E = e[ri(e.length)]; g[E] = g[E + 1] = f('E'); put('1'); put('2');
      for (let i = 1 + ri(3); i > 0; i--) { const at = g.flatMap((c, k) => (c === wall && ((k % N < N - 1 && g[k + 1] !== wall) || (k % N && g[k - 1] !== wall)) ? [k] : [])); if (!at.length) break; const k = at[ri(at.length)], right = k % N < N - 1 && g[k + 1] !== wall && (k % N === 0 || g[k - 1] === wall || r() < 0.5); g[k] = f((right ? '>}]' : '<{[')[r() < 0.12 ? 0 : 1 + ri(2)]); }
      for (const ch of ['j', 'jaA', 'jo', 'aaA', 'tt', 'gv'][ri(6)] + (r() < 0.15 ? '~' : '') + (r() < 0.15 ? 'kK' : '')) put(ch);
    }
    const d = { size: N, pic: 0, hue: 0, cells: g }; if (Design.sound(d) && !Design.problems(d).length && Design.compile(d).lasers.some((q) => q.on)) return d;
  }
}
async function runBlinking(ok, Rules, rest) {
  const r = seeded(434), wrong = [], tally = {}, had = new Set(); let compared = 0, tried = 0, never = 0;
  for (; compared < 100 && tried < 400; tried++) {
    const d = blinking(r, compared % 2 === 0), code = Design.encode(d), no = (why, v) => wrong.push([why, code, v]); if (had.has(code)) continue; had.add(code); Rules.setDesign(Design.compile(d)); const n = Rules.DESIGN;
    const all = played(Rules, n); await rest(); if (!all || (!all.won && ++never > 25)) continue; compared++; if (compared % 20 === 0) say(`${compared} cubes with blinking lasers played out`);
    const v = await Design.check(Rules, Solver, n, { limit: 3e5, pause: rest }), can = v.can; tally[can] = (tally[can] || 0) + 1;
    if (can !== 'unsure' && (can === 'yes') !== all.won) no(all.won ? 'it can be won' : 'it is never won', v);
    for (const p of [0, 1]) if (v.solo[p] !== null) { const one = played(Rules, n, { who: [p] }); if (one && one.out[p] !== v.solo[p]) no(`player ${p + 1} alone`, v); }
    if (can === 'yes') { const k = 'stuck: ' + v.stuck; tally[k] = (tally[k] || 0) + 1; }
    if (v.stuck === false && all.bad.length) no('stuck for good at ' + all.bad[0].players.map((P) => [P.x, P.y]).join(' and '), v);
    if (v.stuck === true) { const quick = (tally.quick || 0) < 12 && played(Rules, n, { limit: 250000, every: Rules.MOVE / 2 }); if (!all.bad.length || (quick && !quick.bad.length)) no('nobody is ever stuck', v); if (quick) tally.quick = (tally.quick || 0) + 1; }      // and not by pressing half a square early or late either
  }
  ok(`${compared} different small cubes with blinking lasers (${JSON.stringify(tally)}): every definite answer is what comes of playing them out`, !wrong.length && compared >= 100 && tally['stuck: true'] >= 5 && tally['stuck: false'] >= 15 && tally.quick >= 5 && tally.no >= 5, [tally, tried, wrong.length, wrong.slice(0, 5)]);
}

// ---- the time limit (#436), with a clock of its own: `looks` is how often Check has asked for the time, and the time is up at whichever look is
// wanted. So this doesn't depend on how fast or how busy the computer is. Work is counted too, in the game's own steps between two looks
const SNAKE = ['>>>#EE>>>>#', '}.........[', '..........#', '.}>>>>>>>>#', '...........', '>>>>>>>>>{.', '...........', '.]>>>>>>>>#', '...........', '>>>>>>>>>[.', '....1.2....'];      // a long walk to a row that is always lit: no timing gets through. The lasers that shine on walls are there to make every game step more work, so that trying all the timings still takes a few seconds (#441)
const TIMED = { 'a door each way': cube(BOTH), 'walled off': cube(KNOWN['walled off'][0]), 'a spring into a pit': cube(KNOWN['a spring into a pit'][0]), 'thrown over a wall': Design.decode('100E4T083RC7171R13RR7KG0K1V1').d, 'a door open for only a moment': cube(KNOWN['a door open for only a moment'][0]),
  'a short walk to a row that is always lit': cube(['..EE...', '}.....[', '......#', '.######', '.......', '######.', '..1.2..']), 'a very small one': cube(['EE12###', ...Array(6).fill('#######')]), 'one loose block': cube(['..EE...', '.......', '.......', '...o...', '.......', '.......', '..1.2..']) };
async function timed(def, upAt = Infinity) {                 // Check, with the time up at look number `upAt`
  const Q = loadRules(); Q.setDesign(def); const looks = [], parts = [], said = [JSON.stringify([ 'unsure', [null, null], null ])]; let part = null, work = 0, since = 0, late = 0;
  const begin = (name) => { part = { name, looks: 0, first: null, most: 0, size: 0, after: looks.length >= upAt }; parts.push(part); since = work; }, done = () => { if (part) part.most = Math.max(part.most, work - since); since = work; };
  const count = (f) => (...a) => { work++; if (looks.length >= upAt) late++; return f(...a); }, R = { ...Q, step: count(Q.step), move: count(Q.move), beam: count(Q.beam), start: count(Q.start) };
  const S = { ...Solver,
    explore: async (Ru, n, who, lasers, avoid, more) => { begin(`${avoid ? 'a way out' : more.dead ? 'every position, for getting stuck' : 'every position'}${who.length < 2 ? ', alone' : ''}`); const mine = part, x = await Solver.explore(Ru, n, who, lasers, avoid, more); done(); mine.size = x.size; return { ...x, ends: async () => { begin('dead ends'); part.size = x.size; const e = await x.ends(); done(); return e; } }; },
    schedule: (...a) => { begin('the timing'); const then = (x) => { done(); if (x) begin('playing it through'); return x; }, x = Solver.schedule(...a); return x?.then ? x.then(then) : then(x); } };      // (it answered at once before #436)
  const v = await Design.check(R, S, Q.DESIGN, { limit: 2.5e6, say: (o) => said.push(JSON.stringify([o.can, o.solo, o.stuck])), pause: () => { done(); part.first ??= work; part.looks++; looks.push({ part, known: said.at(-1) }); return looks.length < upAt; } });
  done(); return { v: JSON.stringify([v.can, v.solo, v.stuck]), looks, parts, late };
}
async function runTimed(ok) {
  const wrong = [], seen = {}, names = new Set(); let tried = 0, most = 0;
  for (const [cubeName, d] of Object.entries(TIMED)) {
    const def = Design.compile(d), full = await timed(def); let i = 0;
    for (const P of full.parts) {                            // the time is up at this part's first look, its last, and some between
      names.add(P.name); most = Math.max(most, P.most); if (!P.looks) { wrong.push([cubeName, P.name, 'never looks at the time']); continue; }
      if (P.most > 20000) wrong.push([cubeName, P.name, 'goes on for ' + P.most + ' steps without a look']);
      if (P.name === 'dead ends' && P.looks < P.size / 1000) wrong.push([cubeName, P.name, P.looks + ' looks for ' + P.size + ' positions']);
      for (const k of new Set([0, 1, 2, P.looks >> 2, P.looks >> 1, P.looks - 2, P.looks - 1].filter((k) => k >= 0 && k < P.looks))) {
        const t = await timed(def, i + k + 1), no = (why) => wrong.push([cubeName, `${P.name}, look ${k + 1} of ${P.looks}`, why, t.v]); tried++; seen[P.name] = (seen[P.name] || 0) + 1;
        if (t.v !== full.looks[i + k].known) no('should be what was already proved: ' + full.looks[i + k].known);
        if (t.looks.length !== i + k + 1) no('asked for the time again'); if (t.parts.some((q) => q.after)) no('began another part'); if (t.late > 50) no('did ' + t.late + ' more steps');
      }
      i += P.looks;
    }
  }
  const all = ['a way out', 'the timing', 'playing it through', 'every position', 'a way out, alone', 'every position, alone', 'every position, for getting stuck', 'dead ends'];
  ok(`the time is up inside each part of Check in turn (${tried} times: ${JSON.stringify(seen)}): it stops there and then, keeps what was proved, and says no more (at most ${most} steps between two looks)`, !wrong.length && same2([...names].sort(), all.sort()), [wrong.length, wrong.slice(0, 12), [...names]]);
}

// ---- the timing past blinking lasers (#441): what was tried is remembered by the point the lasers' cycle has reached, and that cycle is the time until
// all of them are back where they began. Counted in the game's own steps, so it doesn't depend on how fast the computer is
async function runCycle(ok) {
  const LANE = ['##EE#######', '##.########', '##........{', '#########.#', '.........1#', '2##########'], CORNER = ['##EE#######', '###....{###', '######1####', '######2####'];      // CORNER can be won: go in as the beam goes off
  const WALLS = Array(4).fill('}#}#}#}####'), fill = (rows, more) => { const g = [...rows, ...more]; while (g.length < 11) g.push('#'.repeat(11)); return cube(g); };      // lasers that shine on a wall and change nothing
  const run = async (def) => { const Q = loadRules(); Q.setDesign(def); let steps = 0; const R = { ...Q, step: (...a) => { steps++; return Q.step(...a); } }, S = { ...Solver, schedule: (_, ...a) => Solver.schedule(R, ...a) }, v = await Design.check(Q, S, Q.DESIGN, { limit: 1e5 }); return { v: [v.can, v.solo, v.stuck], steps }; };
  for (const [name, rows, want] of [['no timing gets through', LANE, 'unsure'], ['there is a way', CORNER, 'yes']]) {
    const one = await run(Design.compile(fill(rows, []))), few = await run(Design.compile(fill(rows, WALLS.slice(0, 1)))), many = await run(Design.compile(fill(rows, WALLS)));
    ok(`${name}: 4 or 16 more blinking lasers, shining on walls, change neither the answer nor how much is tried (${one.steps} steps)`, one.v[0] === want && one.steps > 0 && same2(one, few) && same2(one, many), [one, few, many]);
  }
  // the designer's lasers all take 14 beats, so these are given to the rules directly: 4, 6 and 8 beats, all back together after 24
  const def = { ...Design.compile(cube(OPEN)), map: ['#EE####', '#..####', '##.####', '#..####', '#.#####', '#..####', '##12###'], lasers: [[0, 1, 1, 1, 3, 0], [3, 2, 3, 1, 5, 0], [0, 3, 1, 1, 5, 0], [2, 4, 3, 4, 4, 6], [0, 5, 1, 1, 3, 0]].map(([x, y, dir, on, off, at]) => ({ x, y, dir, on, off, at })) };
  const v = await run(def); ok('lasers of 4, 6 and 8 beats: the way out is found, which it isn\'t if their cycle is taken to be shorter than it is', v.v[0] === 'yes', v);
}

// ---- verdicts
async function runVerdicts(ok) {
  const Rules = loadRules(), clean = cleaner(Rules), rest = () => new Promise(setImmediate);
  for (const [name, [rows, want]] of Object.entries(KNOWN)) {
    const def = Design.compile(typeof rows === 'string' ? Design.decode(rows).d : cube(rows)); Rules.setDesign(def); const said = [], v = await Design.check(Rules, Solver, Rules.DESIGN, { limit: 2.5e6, pause: rest, say: (o) => said.push(o.can) });
    ok(`${name}: ${JSON.stringify(want)}`, def && Object.entries(want).every(([k, x]) => same2(v[k], x)) && said.length && !said.some((c) => c !== v.can), [v, said]);
  }
  Rules.setDesign(Design.compile(cube(BOTH)));
  { const v = await Design.check(Rules, Solver, Rules.DESIGN, { limit: 40 }); ok('too few positions allowed: couldn\'t tell, never yes or no', v.can === 'unsure' && v.stuck === null && same2(v.solo, [null, null]), v); }
  { const v = await Design.check(Rules, Solver, 3, { limit: 2.5e6, pause: () => false }); ok('out of time on built-in level 4: nothing it hadn\'t finished is called a no', v.can !== 'no' && v.stuck === null && !v.solo.includes(false), v); }
  { const Q = loadRules(); Q.setDesign(Design.compile(cube(KNOWN['walled off'][0]))); const v = await Design.check(Q, Solver, Q.DESIGN, { limit: 300 }); ok('a walled-off cube it had no room to finish: couldn\'t tell, not no', v.can === 'unsure', v); }
  for (const n of [0, 1, 2]) { const v = await Design.check(Rules, Solver, n, { limit: 2.5e6, pause: rest }); ok(`built-in level ${n + 1}: can be finished, needs both, nobody gets stuck`, v.can === 'yes' && same2(v.solo, [false, false]) && v.stuck === false, v); }
  await runCycle(ok);
  await runTimed(ok);
  await runBlinking(ok, Rules, rest);
  const r = seeded(77), ri = (n) => Math.floor(r() * n), bad = [], tally = {}; let rests = 0;
  for (let g = 0; g < 90 && bad.length < 4; g++) {
    const d = madeUp(r), code = Design.encode(d), fail = (why, x) => bad.push([why, code, x]); Rules.setDesign(Design.compile(d)); const n = Rules.DESIGN, sure = !carried(Rules, n).length;
    const v = await Design.check(Rules, Solver, n, { limit: 100000, pause: rest }), full = await explore(Rules, n, [0, 1], 'real', false, { limit: 100000 }); tally[v.can] = (tally[v.can] || 0) + 1;
    for (let q = 0; q < 10 && bad.length < 4; q++) {
      const only = q < 6 ? -1 : q % 2, S = Rules.start(n), I = [{}, {}], f = 0.03 + 0.12 * r();
      for (let t = 0; t < 2000 && !S.won; t++) {
        for (const p of [0, 1]) if (r() < f && (only < 0 || only === p)) I[p] = { dir: r() < 0.15 ? null : ri(4), grab: r() < 0.3 };
        Rules.step(S, I); const c = clash(Rules, S), L = Rules.level(n); if (c) { fail(c, S); break; }
        if (!clean(JSON.parse(JSON.stringify({ ...S, events: undefined })), n)) { fail('the other device would refuse this', S); break; }
        if (only >= 0 && v.solo[only] === false && L.tile[S.players[only].y * L.w + S.players[only].x] === 'E') { fail('out alone after all', only); break; }
        if (!S.won && sure && !full.cut && atRest(Rules, S) && !waiting(Rules, S)) { rests++; if (!full.has(S)) { fail('at rest where the search never was', S); break; } }
      }
      if (S.won && v.can === 'no') fail('won after a no', S);
    }
    if (g % 30 === 29) say(`${g + 1} made-up cubes`);
  }
  ok(`90 made-up cubes (${JSON.stringify(tally)}) played at random: nothing the answers rule out ever happens (${rests} rests looked up)`, !bad.length && rests > 5000 && tally.yes > 10 && tally.no > 5, [tally, rests, bad]);
}

// ---- hands on the page
const make = (C) => C.ev('window.__cc.make'), raw = (C, key) => C.ev(`localStorage.getItem(${JSON.stringify(key)})`);
const spot = async (C, k, N) => { const [x, y, w] = await C.ev(`(() => { const r = document.getElementById('board').getBoundingClientRect(); return [r.x, r.y, r.width]; })()`), u = w / (N * 24 + 15); return [x + (14 + k % N * 24 + 12) * u, y + (14 + Math.floor(k / N) * 24 + 12) * u]; };
const finger = {                                             // the same three moves for a finger and for the mouse
  down: (C, x, y) => (C.touchy ? C.touch('touchStart', [[1, x, y]]) : C.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })),
  move: (C, x, y) => (C.touchy ? C.touch('touchMove', [[1, x, y]]) : C.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 })),
  up: (C, x, y) => (C.touchy ? C.touch('touchEnd', []) : C.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })),
};
async function drag(C, N, cells) { let at; for (const [i, k] of cells.entries()) { at = typeof k === 'number' ? await spot(C, k, N) : k; await finger[i ? 'move' : 'down'](C, ...at); } await finger.up(C, ...at); }
async function hold(C, i) {                                   // take piece i in hand
  const m = await make(C), t = m.kits.findIndex((of) => of.includes(i)), j = m.kits[t].indexOf(i);
  if (m.tool !== undefined && !m.kits[t].includes(m.piece)) await C.tap(`#tools [data-a=tool][data-i="${t}"]`); if (m.kits[t].length > 1 && (await make(C)).piece !== i) await C.tap(`#tools [data-a=kind][data-i="${j}"]`);
  if ((await make(C)).piece !== i) throw new Error('could not take piece ' + i + ': ' + JSON.stringify(await make(C)));
}
async function fresh(C, size) { await C.tap('#makeBtn'); await C.until('window.__cc.screen === "make"'); await C.tap('#makeIn [data-a=new]'); await C.tap(`#makeIn [data-a=size][data-i="${[7, 9, 11].indexOf(size)}"]`); if (!(await C.until('window.__cc.screen === "edit"'))) throw new Error('the squares did not come up'); }
// lay the whole cube out, piece by piece; runs of a painted piece in one stroke
async function layOut(C, rows) {
  const d = cube(rows), N = d.size;
  for (const kit of ['start1', 'start2', 'exit']) { const i = Design.find(kit); if ((Design.decode((await make(C)).code).d).cells.indexOf(i) !== d.cells.indexOf(i)) { await hold(C, i); await drag(C, N, [d.cells.indexOf(i)]); } }
  for (let i = 1; i < P.length; i++) {
    if (P[i].keep || !d.cells.includes(i)) continue; const at = d.cells.flatMap((c, k) => (c === i ? [k] : []));
    if (!P[i].brush) { for (const k of at) { await hold(C, i); await drag(C, N, [k]); } continue; }
    await hold(C, i); const runs = []; for (const k of at) { const last = runs.at(-1); if (last && last.at(-1) === k - 1 && k % N) last.push(k); else runs.push([k]); } for (const q of runs) await drag(C, N, q.length > 1 ? [q[0], q.at(-1)] : q);
  }
}
async function openCode(C, code, typed = false) {
  await C.tap('#makeIn [data-a=code]'); await C.until('document.getElementById("codeIn")'); await C.ev(`document.getElementById('codeIn').focus(), true`);
  if (typed) for (const c of code) await C.send('Input.dispatchKeyEvent', { type: 'char', text: c }); else await C.send('Input.insertText', { text: code }); await C.tap('#makeIn [data-a=opencode]');
}
async function firstWin(C) {                                  // real progress on a built-in cube, made by playing it
  await C.ev('window.__cc.manual(true), window.__cc.start(0), true');
  for (const [i, s] of (await planFor(0)).entries()) { if (!s) { await C.step(12); continue; } const K = [['KeyW', 'KeyD', 'KeyS', 'KeyA', 'Space'], ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Enter']][s.p]; if (s.grab) await C.key('down', K[4]); await C.key('down', K[s.dir]); await C.step(12); await C.key('up', K[s.dir]); if (s.grab) await C.key('up', K[4]); }
  await C.step(2); if (!(await C.until('window.__cc.screen === "done"'))) throw new Error('level 1 was not finished'); await C.ev('window.__cc.manual(false), true'); await C.tap('#levelsBtn'); return raw(C, SAVE);
}

// ---- edit
async function runEdit(ok, A, B, R) {
  for (const [C, how] of [[A, 'mouse'], [B, 'touch']]) {
    if (how === 'touch') { C.touchy = true; await C.size(1024, 768, true); } await C.open(R.url);
    ok(`${how}: nothing is written before anything is made`, await raw(C, KEY) === null, await raw(C, KEY)); await fresh(C, 11); await layOut(C, EVERY);
    const m = await make(C), got = Design.decode(m.code).d, want = cube(EVERY); ok(`${how}: a cube with every one of the ${P.length} pieces, laid out by hand, is just what was meant`, same2(got?.cells, want.cells), got && got.cells.flatMap((c, k) => (c === want.cells[k] ? [] : [[k, c, want.cells[k]]])));
    ok('  and it is saved already', JSON.parse(await raw(C, KEY)).list.length === 1 && JSON.parse(await raw(C, KEY)).list[0].c === m.code, await raw(C, KEY)); await C.shot(`edit-every-piece-${how}`);
    await C.tap('#tools [data-a=play]'); ok('  and Play starts it there and then', await C.until('window.__cc.screen === "play" && window.__cc.state.level === window.__cc.Rules.DESIGN') && same2(await C.ev('window.__cc.Rules.def(window.__cc.Rules.DESIGN).map'), Design.compile(want).map) && (await C.state()).blocks.length === 3 && (await C.state()).lifts.length === 4, await C.state());
    await C.until('!window.__cc.swooping'); await C.shot(`play-every-piece-${how}`); await C.ev('window.__cc.manual(true), window.__cc.step(300), window.__cc.manual(false), true'); say(`${how}: every piece`);

    // a wrong tap costs nothing
    await C.open(R.url); await fresh(C, 7); const code = async () => (await make(C)).code, c0 = await code(), cells = async () => Design.decode(await code()).d.cells, wall = 1, door = Design.find('door', 'a');
    await hold(C, wall); await drag(C, 7, [14, 20]); ok(`${how}: a quick drag paints every square on the way`, (await cells()).slice(14, 21).every((c) => c === wall), await cells());
    await drag(C, 7, [28, 30]); await C.tap('#tools [data-a=undo]'); ok('  undo takes back a whole stroke', (await cells())[28] === 0 && (await cells())[14] === wall, await cells()); await C.tap('#tools [data-a=undo]'); ok('  and another gets back to the start', await code() === c0, null);
    await C.tap('#tools [data-a=redo]'); await C.tap('#tools [data-a=redo]'); ok('  redo brings both back', (await cells())[28] === wall && (await cells())[14] === wall, await cells());
    const c1 = await code(); await hold(C, door); await drag(C, 7, [35, 36, 37]); ok('  a piece that is put down one at a time lands where the finger lifts, and only there', (await cells())[37] === door && (await cells())[35] === 0 && (await cells())[36] === 0, await cells());
    await C.tap('#tools [data-a=undo]'); const [x] = await spot(C, 35, 7); await drag(C, 7, [35, how === 'touch' ? [x, 2] : [2, 2]]); ok('  sliding off the squares puts nothing down', await code() === c1, null);
    await drag(C, 7, [2]); ok('  the way out can\'t be covered, and it says why', await code() === c1 && /can be moved/.test(await C.text('#tip')), await C.text('#tip')); await drag(C, 7, [44]); ok('  nor can a player', await code() === c1, null);
    await hold(C, 2); await drag(C, 7, [39]); await hold(C, 4); await drag(C, 7, [6]); const c = await cells(); ok('  a player moves instead of doubling, and the way out moves along its wall', c.filter((q) => q === 2).length === 1 && c[39] === 2 && c[5] === 4 && c[6] === 4 && c.filter((q) => q === 4).length === 2, c);
    await hold(C, Design.find('lift', 'b')); await drag(C, 7, [21]); ok('  after a platform its stop is next in hand, with the same shape', (await make(C)).piece === Design.find('stop', 'b') && /stops/.test(await C.text('#tip')), await make(C));
    await C.tap('#tools [data-a=play]'); ok('  half a pair: it says what is missing and doesn\'t start', await C.until('window.__cc.make.pop === "fix"') && /triangle platform needs its stop/.test(await C.text('#popIn')), await C.text('#popIn')); await C.shot(`edit-not-ready-${how}`); await C.tap('#popIn [data-a=close]');
    await drag(C, 7, [24]); ok('  the stop goes down and the holes between are made', (await cells())[24] === Design.find('stop', 'b') && (await cells())[22] === Design.find('hole') && (await cells())[23] === Design.find('hole'), await cells());
    if (how === 'touch') { const c2 = await code(), [a, b] = [await spot(C, 30, 7), await spot(C, 33, 7)]; await hold(C, 0); await C.touch('touchStart', [[1, ...a]]); await C.touch('touchStart', [[1, ...a], [2, ...b]]); await C.touch('touchEnd', []); ok('  a second finger takes the stroke back', await code() === c2, null); }
    else { const c2 = await code(); await C.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyZ', key: 'z', windowsVirtualKeyCode: 90, modifiers: 2 }); await C.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyZ', key: 'z', windowsVirtualKeyCode: 90, modifiers: 2 }); ok('  Ctrl+Z undoes too', await code() !== c2, null); }
    await hold(C, Design.find('block')); for (let k = 0; k < 13; k++) await drag(C, 7, [[7, 8, 9, 10, 11, 12, 13, 31, 32, 33, 34, 40, 41][k]]); ok('  twelve blocks is the most, and it says so', (await cells()).filter((q) => q === Design.find('block')).length === 12 && /most/.test(await C.text('#tip')), await C.text('#tip'));
  }
}

// ---- saves
async function runSaves(ok, A, B, R) {
  await A.open(R.url); const built = await firstWin(A); ok('level 1 is finished for real, and saved', JSON.parse(built).done[0] === true, built); const still = async (what) => ok(`  ${what}: the built-in progress is byte for byte the same`, await raw(A, SAVE) === built, [built, await raw(A, SAVE)]);
  const stored = async () => JSON.parse(await raw(A, KEY)), tiles = () => A.ev(`document.querySelectorAll('#makeIn [data-a=open]').length`);
  await fresh(A, 7); await layOut(A, BOTH); const code = (await make(A)).code; await A.tap('#tools [data-a=more]');
  await A.ev(`document.addEventListener('copy', () => { window.copied = String(document.activeElement.value ?? '').slice(document.activeElement.selectionStart, document.activeElement.selectionEnd); }), true`);
  await A.tap('#popIn [data-a=code]'); await A.shot('send'); const sent = await A.ev(`document.getElementById('codeOut').value`); await A.tap('#popIn [data-a=copy]'); ok('Send it shows this cube\'s code in groups of four, and Copy copies all of it', Design.tidy(sent) === code && /^(\S{4} )+\S{1,4}$/.test(sent) && await A.ev('window.copied') === sent && await A.text('#popIn [data-a=copy]') === 'Copied!', [sent, code, await A.ev('window.copied')]);
  B.touchy = true; await B.size(390, 844, true); await B.open(R.url); await B.tap('#makeBtn'); await openCode(B, sent.toLowerCase(), true); ok('  typed on another device it opens the same cube, and that is kept there', (await make(B)).code === code && JSON.parse(await raw(B, KEY)).list[0].c === code, await make(B)); await B.shot('opened-from-code');
  await A.tap('#popIn [data-a=close]'); await A.tap('#tools [data-a=more]'); await A.tap('#popIn [data-a=pic][data-i="3"]'); await A.tap('#popIn [data-a=hue][data-i="6"]'); await A.shot('more'); await A.tap('#popIn [data-a=close]');
  const badge = Design.decode((await make(A)).code).d; ok('a picture and a colour are its name', badge.pic === 3 && badge.hue === 6 && same2(badge.cells, cube(BOTH).cells), badge); await still('made');
  await A.open(R.url); await A.tap('#makeBtn'); ok('after a reload it is still there', await tiles() === 1, await tiles()); await A.tap('#makeIn [data-a=open]'); ok('  just as it was', (await make(A)).code === Design.encode(badge), await make(A));
  await hold(A, 1); await drag(A, 7, [36]); const c2 = (await make(A)).code; await A.press('Escape'); await A.open(R.url); await A.tap('#makeBtn'); await A.tap('#makeIn [data-a=open]'); ok('a change is saved without asking, over the same cube', (await make(A)).code === c2 && c2 !== code && (await stored()).list.length === 1, await stored()); await still('changed');
  await A.tap('#tools [data-a=home]'); await openCode(A, codeOf(OPEN)); ok('a second cube', (await stored()).list.length === 2, await stored()); await A.tap('#tools [data-a=home]'); await openCode(A, codeOf(OPEN)); ok('  the same code again is the same cube, not a third', (await stored()).list.length === 2, await stored());
  await A.tap('#tools [data-a=more]'); await A.tap('#popIn [data-a=delete]'); await A.shot('delete'); await A.tap('#popIn [data-a=close]'); ok('delete asks first', (await stored()).list.length === 2, null); await A.tap('#tools [data-a=more]'); await A.tap('#popIn [data-a=delete]'); await A.tap('#popIn [data-a=really]');
  ok('  and then takes away that cube and no other', (await stored()).list.length === 1 && (await stored()).list[0].c === c2 && await tiles() === 1, await stored()); await still('deleted');

  // other hands on the storage
  const put = async (v) => { await A.ev(`localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(typeof v === 'string' ? v : JSON.stringify(v))}), true`); await A.open(R.url); await A.tap('#makeBtn'); };
  const EVIL = '<img src=x onerror="window.pwned=1">', odd = [null, 7, { id: EVIL, c: codeOf(OPEN) }, { id: 'zz', c: EVIL }, { id: 'later', c: '2WHATEVER', more: 1 }], good = { id: 'abc', c: codeOf(BOTH) };
  await put({ v: 1, list: [odd[0], odd[1], good, odd[2], odd[3], odd[4]] }); ok('entries that can\'t be read don\'t hide the one that can; it says how many', await tiles() === 1 && /5 cubes here can't be opened/.test(await A.text('#makeIn')) && !(await A.ev(`!!window.pwned || !!document.querySelector('img')`)), await A.text('#makeIn'));
  await A.tap('#makeIn [data-a=open]'); await hold(A, 1); await drag(A, 7, [36]); const kept = (await stored()).list; ok('  saving next to them leaves them as they were', kept.length === 6 && same2(kept.filter((_, i) => i !== 2), odd) && kept[2].id === 'abc' && kept[2].c !== good.c, kept);
  await put('{"v":1,"list":[{"id":"a'); ok('storage broken off in the middle: an empty list, and the page works', await tiles() === 0, null); await openCode(A, codeOf(OPEN)); ok('  the broken text is set aside before anything is written over it', (await stored()).list.length === 1 && await raw(A, KEY + ':damaged') === '{"v":1,"list":[{"id":"a', await raw(A, KEY + ':damaged'));
  const later = JSON.stringify({ v: 2, list: [good], extra: 'x' }); await put(later); ok('storage from a newer game is shown', await tiles() === 1, null); await openCode(A, codeOf(OPEN)); ok('  but never written over: it says this cube isn\'t saved, and gives its code', await raw(A, KEY) === later && (await make(A)).pop === 'unsaved' && Design.tidy(await A.ev(`document.getElementById('codeOut').value`)) === codeOf(OPEN), [await raw(A, KEY), await make(A)]); await still('damaged and newer storage');

  // no room, and no storage at all
  const block = async (js) => (await A.send('Page.addScriptToEvaluateOnNewDocument', { source: js })).result.identifier; await A.ev(`localStorage.removeItem(${JSON.stringify(KEY)}), true`);
  let id = await block(`(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('${KEY}') && window.full !== false) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; })()`);
  await A.open(R.url); await fresh(A, 7); await hold(A, 1); await drag(A, 7, [22]); const cu = (await make(A)).code; ok('no room: it says so at once, with the code to copy', (await make(A)).pop === 'unsaved' && Design.tidy(await A.ev(`document.getElementById('codeOut').value`)) === cu, await make(A)); await A.shot('not-saved');
  await A.tap('#popIn [data-a=close]'); await drag(A, 7, [23]); ok('  it goes on without nagging', !(await make(A)).pop, null); const cv = (await make(A)).code; await A.tap('#tools [data-a=home]'); ok('  the cube is still in the list', await tiles() === 1, null); await A.tap('#makeIn [data-a=open]'); ok('  whole', (await make(A)).code === cv, null); await A.tap('#popIn [data-a=close]');
  await A.ev('window.full = false, true'); await drag(A, 7, [24]); ok('  and is saved with the next change once there is room', (await stored()).list?.[0]?.c === (await make(A)).code && (await make(A)).saved, await make(A)); await A.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: id }); await still('no room');
  id = await block(`Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } });`); await A.open(R.url); await fresh(A, 7); await hold(A, 1); await drag(A, 7, [22]); ok('no storage at all: it says so', (await make(A)).pop === 'unsaved', await make(A)); await A.tap('#popIn [data-a=close]'); await A.tap('#tools [data-a=play]'); ok('  and the cube can still be played', await A.until('window.__cc.screen === "play"'), null);
  await A.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: id }); await A.open(R.url); await still('blocked storage');
  await put({ v: 1, list: Array.from({ length: 40 }, (_, i) => ({ id: 'c' + i, c: Design.encode({ ...cube(i % 3 ? BOTH : OPEN), pic: i % 8, hue: i % 10 }) })) }); ok('40 cubes fit the list', await tiles() === 40, await tiles()); await A.shot('my-cubes-40'); await A.tap('#makeIn [data-a=new]'); ok('  and one more is refused kindly', /no room for more/.test(await A.text('#makeIn')) && (await stored()).list.length === 40, await A.text('#makeIn')); await still('a full list');
}

// ---- check: what the screen says
// The time limit, in the page's own Worker with the page's own sums (#436). The timing search comes after the search for a way out, which on a busy
// computer can use up a short limit by itself, and then nothing was asked of the timing (#447). So this goes in at the end of the Worker's source: its
// clock stands still until the timing search begins. It also counts the work, in the game's own steps, in the timing and after it, and sends that along
// with the last answer. Two runs of the same search take the same steps, however busy the computer is; their times can be far apart
const inWorker = () => {
  const real = performance.now.bind(performance), post = self.postMessage.bind(self), search = Solver.schedule, seen = { began: false, over: false, ms: 0, timing: 0, after: 0 }; let from = 0;
  performance.now = () => (seen.began ? real() - from : 0);
  for (const f of ['step', 'move', 'beam', 'start']) { const own = Rules[f]; Rules[f] = (...a) => { if (seen.began) seen[seen.over ? 'after' : 'timing']++; return own(...a); }; }
  const done = (x) => { if (!seen.over) { seen.ms = Math.round(performance.now()); seen.over = true; } return x; };
  Solver.schedule = (...a) => { if (!seen.began) { from = real(); seen.began = true; } const x = search(...a); return x?.then ? x.then(done) : done(x); };      // (it answered at once before #436)
  self.postMessage = (o) => post(o.done ? { ...o, seen } : o);
};
const WHOLE = 170000, SHORT = 100;                           // ms, from when the timing begins
async function runCheck(ok, A, B, R) {
  await A.open(R.url); await A.tap('#makeBtn');
  const says = { open: [/can be finished/, /each player can get out without help/, /never get stuck/], 'walled off': [/no way out/], 'a door each way': [/can be finished/, /It needs both of you/, /never get stuck/], 'only player 1 is shut in': [/Player 1 can't get out without help/, /Player 2 can/], 'a spring into a pit': [/might get stuck/], 'a lock without a key': [/no way out/, /one-dot lock has no key/], 'a laser that is always on': [/no way out/] };
  const ask = async () => { await A.tap('#tools [data-a=check]'); if (!(await A.until('window.__cc.make.verdict?.done', 180000))) throw new Error('no answer from Check'); return A.text('#popIn'); };
  for (const [name, res] of Object.entries(says)) {
    await openCode(A, codeOf(KNOWN[name][0])); const text = await ask(), m = await make(A);
    ok(`${name}: the screen says so`, res.every((q) => q.test(text)) && (m.verdict.can === 'yes') === /can be finished/.test(text), [text, m.verdict]); if (['walled off', 'a door each way'].includes(name)) await A.shot('verdict-' + name.replace(/ /g, '-'));
    if (name === 'walled off') { await A.tap('#popIn [data-a=play]'); ok('  and it can be played all the same', await A.until('window.__cc.screen === "play"'), null); await A.press('Escape'); await A.tap('#homeBtn'); } else await A.tap('#popIn [data-a=close]'); await A.tap('#tools [data-a=home]');
  }
  // a hard one: the page keeps running, the answer can be stopped, and a change throws it away. Built-in level 4 as it stands
  const L4 = loadRules().LEVELS[3]; await openCode(A, Design.encode(fromLevel(L4))); await A.ev(`window.frames_ = 0, (function f() { window.frames_++; requestAnimationFrame(f); })(), true`);
  await A.tap('#tools [data-a=check]'); await A.until('window.__cc.make.busy'); const f0 = await A.ev('window.frames_'); ok('a hard cube: the page goes on drawing while it looks', await A.until(`window.frames_ > ${f0} + 20 && window.__cc.make.busy`), [await A.ev('window.frames_'), f0]); await A.shot('verdict-looking');
  await A.tap('#popIn [data-a=stop]'); ok('  Stop stops it: couldn\'t tell, and no yes or no', !(await make(A)).busy && /Couldn't tell/.test(await A.text('#popIn')), await A.text('#popIn')); await A.shot('verdict-could-not-tell'); await A.tap('#popIn [data-a=close]');
  await A.tap('#tools [data-a=check]'); await A.until('window.__cc.make.busy'); await A.tap('#popIn [data-a=stop]'); await A.tap('#popIn [data-a=close]'); await hold(A, 1); await drag(A, 11 > 0 ? L4.map.length : 0, [L4.map.join('').indexOf('.')]); ok('  after a change there is no old answer left', (await make(A)).verdict === null, await make(A));
  await A.ev('window.__cc.checkLimits(500, 90000), true'); ok('too many positions: couldn\'t tell', /Couldn't tell/.test(await ask()) && (await make(A)).verdict.can === 'unsure', await make(A)); await A.tap('#popIn [data-a=close]');
  await A.ev('window.__cc.checkLimits(2.5e6, 0), true'); ok('out of time: couldn\'t tell', /Couldn't tell/.test(await ask()) && (await make(A)).verdict.can === 'unsure', await make(A)); await A.tap('#popIn [data-a=close]');
  await A.tap('#tools [data-a=home]'); await openCode(A, codeOf(SNAKE)); const lasts = async (ms) => { await A.ev(`window.__cc.checkLimits(2.5e6, ${ms}), true`); const text = await ask(), { can, seen } = (await make(A)).verdict; await A.tap('#popIn [data-a=close]'); return { can, text, ...seen }; };
  { await A.ev(`(() => { const Own = window.ownBlob = window.Blob; window.Blob = function (parts, o) { return new Own([...parts, ${JSON.stringify(`\n;(${inWorker})();`)}], o); }; })(), true`);
    const whole = await lasts(WHOLE), short = await lasts(SHORT); await A.ev('window.Blob = window.ownBlob, true'); say(`trying every timing: ${whole.timing} game steps in ${whole.ms} ms, and ${whole.after} after it; with a limit of ${SHORT} ms, ${short.timing} in ${short.ms} ms, and ${short.after} after it`);
    const why = !whole.began || !short.began ? 'the timing search never began' : whole.ms >= WHOLE ? 'even the long limit ran out' : whole.ms < 2 * SHORT || short.ms < SHORT ? 'the timing search is over too soon for the short limit to run out in the middle of it' : ''; if (why) throw new CantJudge(`the time limit in the middle of trying every timing: ${why}, so this can't judge: ${JSON.stringify([whole, short])}`);
    ok('out of time in the middle of trying every timing: it stops there, with less than half the work that trying them all takes, and doesn\'t go on with the rest of Check (#436)', /Couldn't tell/.test(short.text) && short.can === 'unsure' && short.timing < whole.timing / 2 && short.after <= whole.after / 2, [whole, short]); }
  await A.ev(`window.Worker = function () { const w = { postMessage() {}, terminate() {} }; setTimeout(() => w.onerror?.({ preventDefault() {} }), 300); return w; }, true`); ok('a Worker that dies half-way, out of memory say: couldn\'t tell, and it stops looking', /Couldn't tell/.test(await ask()) && !(await make(A)).busy, await A.text('#popIn')); await A.tap('#popIn [data-a=close]');
  await A.ev('window.Worker = function () { throw new Error("no"); }, true'); ok('a browser that won\'t start a Worker: couldn\'t tell', /Couldn't tell/.test(await ask()), await A.text('#popIn'));
}
// a built-in level as a designed cube
function fromLevel(D) {
  const N = D.map.length, cells = [...D.map.join('')].map((c) => P.findIndex((q) => q.c === c && !['lift', 'stop', 'laser'].includes(q.kit))), at = (x, y) => y * N + x, V = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (const z of D.lasers) cells[at(z.x, z.y)] = P.findIndex((q) => q.kit === 'laser' && q.dir === z.dir && q.beat === (!z.on ? 0 : z.at ? 2 : 1));
  for (const l of D.lifts ?? []) { cells[at(l.x, l.y)] = Design.find('lift', l.id); cells[at(l.x + V[l.dir][0] * l.n, l.y + V[l.dir][1] * l.n)] = Design.find('stop', l.id); }
  return { size: N, pic: 0, hue: 0, cells };
}

// ---- play on one screen
const V = [[0, -30], [30, 0], [0, 30], [-30, 0]], mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];
const steer = async (C, s, zone) => { const [x, y] = mid((await C.ev('window.__cc.pads'))[zone].stick); await C.touch('touchStart', [[1, x, y]]); await C.touch('touchMove', [[1, x + V[s.dir][0], y + V[s.dir][1]]]); };
async function runPlay(ok, A, B, R) {
  for (const [w, h] of [[844, 390], [390, 844]]) {
    const C = B; C.touchy = true; await C.size(w, h, true); await C.open(R.url); await fresh(C, 7); await layOut(C, BOTH); ok(`${w}x${h}: a cube laid out by finger is what was meant`, (await make(C)).code.slice(3, -4) === codeOf(BOTH).slice(3, -4), await make(C)); await C.shot(`edit-${w}x${h}`);
    await C.tap('#tools [data-a=check]'); await C.until('window.__cc.make.verdict?.done', 60000); await C.shot(`verdict-${w}x${h}`); await C.tap('#popIn [data-a=play]'); await C.until('window.__cc.screen === "play"'); await C.shot(`play-${w}x${h}`); await C.ev('window.__cc.manual(true), true'); const beats = await planOf(cube(BOTH));
    for (const s of beats) { if (s) await steer(C, s, s.p); await C.step(12); if (s) await C.touch('touchEnd', []); } await C.step(2);
    ok('  and by touch alone, on one screen, both get out', (await C.state()).won && await C.until('window.__cc.screen === "done"'), await C.state()); await C.shot(`done-${w}x${h}`);
    ok('  the way on from there: change it, play it again, or my cubes', await C.ev(`[...document.querySelectorAll('#done button')].filter((b) => b.getClientRects().length).map((b) => b.textContent).join()`) === 'Change it,Play it again,My cubes', await C.text('#done')); ok('  winning it is not written down as progress', !((await C.save()).done ?? []).some(Boolean), await C.save());
    await C.tap('#nextBtn'); ok('  Change it goes back to the squares', await C.until('window.__cc.screen === "edit"') && (await make(C)).code.slice(3, -4) === codeOf(BOTH).slice(3, -4), await make(C));
  }
  await A.open(R.url); await A.tap('#makeBtn'); await openCode(A, codeOf(KNOWN['a platform each way'][0]).toLowerCase(), true); await A.ev('window.__cc.manual(true), true'); await A.tap('#tools [data-a=play]'); await A.until('window.__cc.screen === "play"');
  await A.press('Escape'); ok('paused: go on, start again, sound, or change it', await A.ev(`[...document.querySelectorAll('#pause button')].filter((b) => b.getClientRects().length).map((b) => b.id).join()`) === 'resumeBtn,againBtn,soundBtn,homeBtn' && await A.text('#homeBtn') === 'Change it', await A.text('#pause')); await A.tap('#resumeBtn');
  const stray = await strayTips(A); ok('  a made cube has no items: tick by tick, playing and paused, no item key is ever shown', !(await A.state()).foes && !stray, stray); await A.press('Escape'); await A.tap('#againBtn');
  const K = [['KeyW', 'KeyD', 'KeyS', 'KeyA'], ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']]; for (const s of await planOf(cube(KNOWN['a platform each way'][0]))) { if (s) await A.key('down', K[s.p][s.dir]); await A.step(12); if (s) await A.key('up', K[s.p][s.dir]); } await A.step(2);
  ok('a cube from a typed code, with a platform, by keys: both get out', (await A.state()).won && await A.until('window.__cc.screen === "done"'), await A.state()); await A.tap('#replayBtn'); ok('  Play it again starts it again', await A.until('window.__cc.screen === "play" && !window.__cc.state.won'), null);
  { const D = loadRules(); D.setDesign(Design.compile(cube(KNOWN['a platform each way'][0]))); const want = await ask(D, D.start(D.DESIGN)), hint = async () => { await A.press('KeyH'); await A.until('!window.__cc.hint.want && !!window.__cc.hint.text', 90000); return A.ev('window.__cc.hint'); }; let h = await hint();
    ok('  the hint button works in a made cube too (#452): the next step from the start', h.leg && h.drawn && JSON.stringify([h.leg.p, h.leg.path]) === JSON.stringify([want.p, want.path]), [h, want]); await A.press('Escape'); await A.tap('#homeBtn'); await A.press('Escape');
    await openCode(A, codeOf(KNOWN['walled off'][0]), true); await A.tap('#tools [data-a=play]'); await A.until('window.__cc.screen === "play"'); h = await hint(); ok("  and in one that can't be finished it says there is no way out", !h.leg && /No way out/.test(h.text), h); }
  await A.press('Escape'); await A.tap('#homeBtn'); await A.press('Escape'); await A.press('Escape'); ok('  Escape goes back a page at a time, to the title', await A.ev('window.__cc.screen') === 'title', await A.ev('window.__cc.screen')); await A.ev('window.__cc.manual(false), true'); await A.press('Enter'); ok('  where Enter still starts level 1', await A.until('window.__cc.screen === "play" && window.__cc.state.level === 0'), null);
  await A.press('Escape'); await A.tap('#homeBtn'); await A.tap('#makeBtn'); const n = JSON.parse(await raw(A, KEY)).list.length, EVIL = '<img src=x onerror="window.pwned=1">';
  for (const [what, t] of [['hostile', EVIL], ['wrong', codeOf(OPEN).slice(0, -1) + '0'], ['empty', '']]) { await openCode(A, t); ok(`a ${what} code is refused in plain words, and nothing of it gets on the page`, /isn't right/.test(await A.text('#makeIn')) && !(await A.ev(`!!window.pwned || !!document.querySelector('img')`)) && JSON.parse(await raw(A, KEY)).list.length === n, await A.text('#makeIn')); await A.tap('#makeIn [data-a=home]'); }
}

// ---- on two devices
async function runTwo(ok, A, B, R) {
  const L = await lineTo(R), rows = BOTH, code = codeOf(rows, 5, 2), d = cube(rows, 5, 2), beats = await planOf(d), DESIGN = loadRules().DESIGN;
  await A.open(R.url); const built = await firstWin(A); await A.tap('#makeBtn'); await openCode(A, code); await A.tap('#tools [data-a=home]'); await A.tap('#makeIn [data-a=x]');
  await B.open(L.url); const pics = await host(A); await join(B, pics); await must('they did not meet', A.on('pick'), A, B); await must('they did not meet', B.on('pick'), A, B);
  ok('the one who picks sees their own cubes; the friend doesn\'t have any', await A.ev(`document.querySelectorAll('#twoIn [data-a=dz]').length`) === 1 && await B.ev(`document.querySelectorAll('#twoIn .cube').length`) === 0, null);
  for (const [w, h] of [[667, 375], [360, 740]]) { await A.size(w, h, true); const b = await A.ev(buttons('#two')), y = await A.ev(`(() => { const r = document.querySelector('#twoIn [data-a=play]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`); ok(`  at ${w}x${h}: Play is on screen, and every button is big enough and clear of the rest`, y && !b.bad.length, [y, b]); await A.shot(`two-pick-${w}x${h}`); } await A.size(1280, 800);
  await A.tap('#twoIn [data-a=dz]'); ok('picking it shows it to the friend', await B.until(`window.__cc.two.lv === ${DESIGN} && !!document.querySelector('#twoIn .cube')`), await B.two()); await A.shot('two-pick-leader'); await B.shot('two-pick-friend');
  // no room: the page says so and is drawn again with the button still on it. By key the focus stays there (#408); a mouse or a finger gets no ring.
  // The friend joins afresh each time, as nothing is drawn again when the page already says it
  const fill = `localStorage.setItem('${KEY}', JSON.stringify({ v: 1, list: Array.from({ length: 40 }, (_, i) => ({ id: 'full' + i, c: '${codeOf(OPEN)}' })) })), true`, KEEP = '#twoIn [data-a=keep]';
  for (const how of ['Enter', 'a mouse click', 'a tap']) {
    if (how !== 'Enter') { await B.size(1280, 800, B.touchy = how === 'a tap'); await B.open(L.url); await A.on('wait'); await join(B, pics); await must('they did not meet again', B.until(`!!document.querySelector('${KEEP}')`), A, B); }
    await B.ev(fill); await B.ev(`window.was = document.querySelector('${KEEP}'), true`); if (how === 'Enter') { await B.ev(`was.focus(), true`); await B.press('Enter'); } else await B.tap(KEEP);
    const told = await B.until(`/no room for more/.test(document.getElementById('twoIn').innerText) && !was.isConnected`); await sleep(150); const at = await B.ev(`[document.activeElement.dataset.a ?? document.activeElement.tagName, !!document.querySelector('#two button:focus-visible')].join()`);
    ok(`  a friend with no room for it is told so; after ${how} ${how === 'Enter' ? 'the focus stays on Keep this cube' : 'no focus ring shows'}`, told && (how === 'Enter' ? at === 'keep,true' : /false$/.test(at)), { told, at });
  }
  await B.size(1280, 800, B.touchy = false); await B.ev(`localStorage.removeItem('${KEY}'), true`);
  await B.tap('#twoIn [data-a=keep]'); ok('  who can keep it: that is how a cube moves over the home Wi-Fi', JSON.parse(await raw(B, KEY)).list[0].c === code && /Kept/.test(await B.text()), await raw(B, KEY));
  await A.ev('window.__cc.manual(true), true'); await B.ev('window.__cc.manual(true), true'); await A.tap('#twoIn [data-a=play]'); await must('it did not start', A.on('play'), A, B); await must('it did not start on the other', B.on('play'), A, B);
  ok('Play starts the same cube on both', same2(await B.ev(`window.__cc.Rules.def(${DESIGN}).map`), Design.compile(d).map), null); await A.shot('two-play-leader'); await B.shot('two-play-friend');
  const third = Math.floor(beats.length / 3), go = async (lead, follow, from, to) => play(lead, follow, [A, B], DESIGN, { from, to, beats, hands: byKeys }); let wrong = await go(A, B, 0, third); ok('  a third of the way, both in step', !wrong, wrong);
  const at = (S) => JSON.stringify(S.players.map((q) => [q.x, q.y])), P1 = at(await A.state()); L.cut(); ok('the friend\'s Wi-Fi drops out: both notice, and the cube is safe', await A.on('wait') && await B.on('back') && at(await A.state()) === P1, [await A.two(), await B.two()]);
  L.mend(); ok('  and it comes back by itself, to the same places', await A.on('play', 60000) && await B.on('play', 60000) && at(await B.state()) === P1, [await A.two(), await B.two()]); wrong = await go(A, B, third, 2 * third); ok('  another third', !wrong, wrong);
  const P2 = at(await B.state()); await A.open(R.url); ok('the leader\'s page is reloaded: the friend has the cube', await B.on('wait') && at(await B.state()) === P2, await B.two()); await join(A, pics); await must('the leader did not get back', A.on('play'), A, B); ok('  who gets it back from the friend, squares and all', await A.until(`window.__cc.state.level === ${DESIGN}`) && at(await A.state()) === P2 && (await B.two()).own && same2(await A.ev(`window.__cc.Rules.def(${DESIGN}).map`), Design.compile(d).map), [await A.two(), await B.two()]);
  await A.ev('window.__cc.manual(true), true'); wrong = await go(B, A, 2 * third); ok('  and they get out together', !wrong && await A.on('done') && await B.on('done'), wrong); await A.shot('two-done-friend');
  ok('  the built-in progress of both is as it was', await raw(A, SAVE) === built && !((await B.save()).done ?? []).some(Boolean), [built, await raw(A, SAVE), await B.save()]);
  await B.tap('#nextBtn'); await must('not back at picking', B.on('pick'), A, B); ok('  the one who leads can pick a built-in cube next', await (async () => { await B.tap('#twoIn .lv[data-i="0"]'); await B.tap('#twoIn [data-a=play]'); return A.until('window.__cc.state.level === 0 && window.__cc.screen === "play"'); })(), await A.two());
  ok('  the code only goes with a designed cube', !(await (async () => { B.sent.length = 0; for (let k = 0; k < 200 && !B.sent.some((m) => m.includes('"at":"play"')); k++) await sleep(50); return B.sent.some((m) => m.includes('"dz"')); })()) && B.sent.length > 0, B.sent.at(-1)?.slice(0, 200));

  // the longest message there can be: the longest code, and as many things to say where they are as fit
  await A.open(R.url); await B.open(R.url); const full = { ...cube(EVERY), pic: 7, hue: 9 }, F = [5, 6, 7, 8]; { let n = 3; for (let k = 11; k < 121; k++) if (full.cells[k] === 0) full.cells[k] = n < 12 && k % 2 ? (n++, 17) : F[k % 4]; } const long = Design.encode(full); if (!Design.compile(full)) throw new Error('the longest cube is not a cube');
  await A.tap('#makeBtn'); await openCode(A, long); await A.tap('#tools [data-a=home]'); await A.tap('#makeIn [data-a=x]'); const c2 = await host(A); await join(B, c2); await must('they did not meet', A.on('pick'), A, B); await A.tap('#twoIn .cube:last-child'); A.sent.length = 0; await A.tap('#twoIn [data-a=play]'); ok('the fullest cube plays on both', await B.on('play') && (await B.state()).blocks.length === 12 && (await B.state()).lifts.length === 4, await B.two());
  await A.until('window.__cc.state.tick > 100'); const most = Math.max(...A.sent.map((m) => m.length)); ok(`  its longest message is ${most} letters: under the server's 4096, with room for bigger numbers`, most < 3500 && most > 500, most);

  // a made-up friend who leads, with codes that aren't cubes
  const EVIL = '<img src=x onerror="window.pwned=1">', before = JSON.stringify({ done: [true], colours: [0, 1], sound: true }); await B.open(R.url); const V1 = JSON.parse(A.sent.find((m) => m.includes('"hi"')) ?? 'null')?.v ?? await (async () => { await A.open(R.url); const c = await host(A), w = await stand(R); w.put({ t: 'join', code: c }); await w.next('room'); const v = (await w.next('hi')).v; w.close(); return v; })();
  const h = await stand(R); h.put({ t: 'host' }); const room = await h.next('room'); await join(B, room.code); await h.next('hi'); h.put({ t: 'hi', g: 'cc', v: V1, id: 77, own: true, ep: 1, on: true }); const Rules = loadRules(); Rules.setDesign(Design.compile(d)); const T = Rules.start(DESIGN); let n = 0, run = 1; const st = (o = {}) => ({ t: 'st', n: ++n, id: 77, ep: 1, me: 0, col: [0, 1], run, at: 'play', lv: DESIGN, dz: code, stop: false, s: { ...T, level: undefined, events: undefined }, ...o });
  h.put(st()); ok('a made-up friend with a proper cube is believed', await B.until(`window.__cc.state.level === ${DESIGN} && window.__cc.screen === "play"`), await B.two()); const show = await B.ev(`JSON.stringify([window.__cc.Rules.def(${DESIGN}), { ...window.__cc.state, events: 0 }, window.__cc.two.run])`);
  const half = Design.encode(cube(['..EE...', '.......', '...t...', '.......', '.......', '.......', '..1.2..'])), other = codeOf(OPEN), bad = [null, undefined, 7, {}, [], [code], EVIL, '', code + EVIL, code.slice(0, -1), 'constructor', '9'.repeat(2500), half], cannot = { ...T, level: undefined, events: undefined, players: T.players.map((q, i) => (i ? q : { ...q, x: 9, y: 9 })) };
  // each is waited for until it is in the page and the page has gone on from it: too short a wait would find nothing wrong
  let late = 0; const putTo = async (w, ...all) => { const got = B.got + all.length; for (const m of all) w.put(m); for (let i = 0; i < 1500 && B.got < got; i++) await sleep(10); if (B.got < got) late++; await B.ev('new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))'); }, put = (...all) => putTo(h, ...all);
  for (const dz of bad) { run++; await put(st({ dz })); await put(st({ dz, at: 'pick', s: null })); } run++; await put(st({ dz: other, s: cannot })); const after = await B.ev(`JSON.stringify([window.__cc.Rules.def(${DESIGN}), { ...window.__cc.state, events: 0 }, window.__cc.two.run])`);
  ok(`${bad.length} codes that aren't cubes, sent in play and on the page for choosing, and a cube with players outside it, change nothing`, !late && after === show && !(await B.ev(`!!window.pwned || !!document.querySelector('img')`)), [late, show, after]); run++; h.put(st({ dz: other, at: 'pick', s: null })); ok('  and the next proper one is shown', await B.until(`window.__cc.two.screen === 'pick' && window.__cc.Rules.def(${DESIGN}).map[3] === '.......'`), await B.two()); h.close();

  // the same as the FIRST word of a cube (#435), when the friend has no code yet to tell it from. Each time a new made-up friend; again: on the page as it is, not a fresh one
  const slip = code.slice(0, -1) + (code.at(-1) === '0' ? '1' : '0'), show1 = async () => { const t = await B.two(); return JSON.stringify([t.sid, t.at, t.lv, t.run, t.friend?.n, t.screen, await B.ev('window.__cc.screen')]); };
  const meet = async (again) => { if (!again) await B.open(R.url); const w = await stand(R); w.put({ t: 'host' }); await join(B, (await w.next('room')).code); await w.next('hi'); w.put({ t: 'hi', g: 'cc', v: V1, id: 78, own: true, ep: 1, on: true }); await must('they did not meet', B.until('window.__cc.two.friend?.hi === true'), B); return w; };
  const quit = async (w) => { w.close(); await must('the friend did not notice', B.on('wait'), B); await B.tap('#twoIn [data-a=leave]'); await must('no title', B.until('window.__cc.screen === "title"'), B); };
  // sends each and says which were not refused: something moved, or the page threw
  const refused = async (w, all) => { const out = []; for (const [what, m] of all) { const was = await show1(), errs = B.errs.length; late = 0; run++; await putTo(w, st({ id: 78, ...m })); const is = await show1(); if (late || is !== was || B.errs.length > errs) out.push([what, late ? 'never came' : is, ...B.errs.slice(errs)]); } return out; };
  const taken = async (w) => { run++; w.put(st({ id: 78 })); return await B.until(`window.__cc.two.screen === 'play' && window.__cc.screen === 'play' && window.__cc.two.run === ${run}`) && same2(await B.ev(`window.__cc.Rules.def(${DESIGN}).map`), Design.compile(d).map); };
  const PICK = { at: 'pick', s: null }; let w, no;
  for (const [what, dz] of [['null for a code', null], ['no code at all', undefined]]) for (const [where, m] of [['on the page for choosing', PICK], ['in play', {}]]) {
    w = await meet(); no = await refused(w, [[what, { dz, ...m }]]); ok(`the first word of a cube has ${what}, ${where}: refused`, !no.length, no); ok('  and the proper one after it is taken', await taken(w), await B.two()); w.close();
  }
  w = await meet(); no = await refused(w, [...[...bad, slip].flatMap((dz) => [[String(dz).slice(0, 40), { dz }], [String(dz).slice(0, 40) + ' (choosing)', { dz, ...PICK }]]), ['players outside it', { s: cannot }]]);
  ok(`${bad.length + 1} codes that aren't cubes, before any that is, and a cube with players outside it: all refused`, !no.length && !(await B.ev(`!!window.pwned || !!document.querySelector('img')`)), no); ok('  and the proper one after them is taken', await taken(w), await B.two());
  // that friend goes, and on the same page another comes: the last cube is still in the rules, but it is not what this one means
  await quit(w); w = await meet(true); no = await refused(w, [['in play', { dz: null }], ['choosing', { dz: null, ...PICK }]]); ok('a new friend\'s first word has null for a code, after a cube with the last friend: refused, and the old cube isn\'t played instead', !no.length, no); ok('  and the proper one after it is taken', await taken(w), await B.two()); w.close();
  // a code with a built-in cube means nothing, and doesn't count as the first
  w = await meet(); run++; w.put(st({ id: 78, lv: 1, ...PICK })); ok('a proper code with a built-in cube: the built-in cube is shown, the code is not', await B.until(`window.__cc.two.screen === 'pick' && window.__cc.two.lv === 1 && window.__cc.state.level === 1`) && !(await B.ev(`window.__cc.Rules.has(${DESIGN})`)), await B.two());
  no = await refused(w, [['choosing', { dz: null, ...PICK }], ['in play', { dz: null }]]); ok('  null for a code after that: refused, and the built-in cube stays', !no.length && await B.ev('window.__cc.state.level') === 1, no); ok('  and the proper one after it is taken', await taken(w), await B.two()); w.close();
}

// ---- layout
const SIZES = [[667, 375], [740, 360], [844, 390], [360, 740], [390, 844], [1024, 768], [1180, 820], [820, 1180]];
const buttons = (root) => `(() => { const all = [...document.querySelectorAll('${root} button, ${root} textarea')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect()), scroller = document.querySelector('${root}').closest('.screen, #pop, #edit');
  return { n: all.length, bad: all.filter((r, i) => r.x < 0 || r.right > innerWidth || Math.min(r.width, r.height) < 43.9 || (!(scroller.scrollHeight > scroller.clientHeight + 1) && (r.y < 0 || r.bottom > innerHeight)) || all.slice(i + 1).some((q) => !(r.right <= q.x + 0.5 || q.right <= r.x + 0.5 || r.bottom <= q.y + 0.5 || q.bottom <= r.y + 0.5))).map((r) => [r.x, r.y, r.width, r.height].map(Math.round).join()), scrolls: scroller.scrollHeight > scroller.clientHeight + 1 }; })()`;
async function runLayout(ok, A, B, R) {
  for (const [w, h] of [...SIZES, [1280, 800]]) {
    const at = `${w}x${h}`, laptop = w === 1280; A.touchy = !laptop; await A.size(w, h, !laptop); await A.open(R.url); await A.ev('localStorage.clear(), true'); await A.open(R.url);
    const see = async (what, root, may = false) => { const b = await A.ev(buttons(root)); ok(`${at}: ${what}: ${b.n} buttons, all reachable, at least 44 px, none over another`, b.n > 0 && !b.bad.length && (may || !b.scrolls), b);
      const wide = await A.ev(`(() => { const p = document.querySelector('${root}'), n = p.querySelector(':scope > .in') ?? p, r = n.getBoundingClientRect(), t = p.querySelector('#codeOut'); return { over: [p.scrollWidth - p.clientWidth, Math.max(0, -Math.floor(r.left)), Math.max(0, Math.ceil(r.right) - innerWidth)], code: t ? t.scrollHeight - t.clientHeight : 0 }; })()`); ok(`${at}: ${what}: nothing runs off the side${what === 'send' ? ', and all of the code shows' : ''}`, wide.over.every((x) => x <= 0) && wide.code <= 0, wide); await A.shot(`layout-${at}-${what.replace(/ /g, '-')}`); };
    await see('title', '#title'); await A.tap('#makeBtn'); await see('empty list', '#make'); await A.tap('#makeIn [data-a=new]'); await see('how big', '#make'); await A.tap('#makeIn [data-a=home]'); await A.tap('#makeIn [data-a=paper]'); await see('paper', '#make'); await A.tap('#makeIn [data-a=home]'); await A.tap('#makeIn [data-a=code]'); await see('code', '#make'); await A.tap('#makeIn [data-a=home]');
    await openCode(A, codeOf(EVERY));
    for (const [t, what] of [[5, 'squares'], [8, 'lasers']]) { await A.tap(`#tools [data-a=tool][data-i="${t}"]`); await see(what, '#edit'); }
    const g = await A.ev(`(() => { const r = document.getElementById('board').getBoundingClientRect(), t = document.getElementById('tools').getBoundingClientRect(), tip = document.getElementById('tip'); return { r: [r.x, r.y, r.right, r.bottom], t: [t.x, t.y, t.right, t.bottom], tip: tip.scrollHeight <= tip.clientHeight + 1 }; })()`), px = (n) => (g.r[2] - g.r[0]) / (n * 24 + 15) * 24;
    ok(`${at}: the squares are clear of the tools and on screen; a square is ${px(7).toFixed(0)}, ${px(9).toFixed(0)} or ${px(11).toFixed(0)} px`, g.r[0] >= 0 && g.r[1] >= 0 && g.r[2] <= w && g.r[3] <= h && (g.r[2] <= g.t[0] || g.r[3] <= g.t[1]) && px(7) >= 44, g);
    let long = 0; for (let t = 0; t < (await make(A)).kits.length; t++) { await A.tap(`#tools [data-a=tool][data-i="${t}"]`); if (!(await A.ev(`(() => { const t = document.getElementById('tools').getBoundingClientRect(); return t.top >= 0 && t.bottom <= innerHeight && t.right <= innerWidth; })()`))) long++; } ok(`${at}: with every tool in hand the tools stay on screen`, !long, long);
    for (const [a, what] of [['more', 'more'], ['code', 'send'], ['close'], ['more'], ['delete', 'delete'], ['close']]) { await A.tap(['more'].includes(a) ? '#tools [data-a=more]' : `#popIn [data-a=${a}]`); if (what) await see(what, '#pop', true); }
    await A.tap('#tools [data-a=home]'); await openCode(A, codeOf(BOTH, 2, 3)); await A.tap('#tools [data-a=check]'); await A.until('window.__cc.make.verdict?.done', 60000); await see('answer', '#pop', true); await A.tap('#popIn [data-a=close]'); await A.tap('#tools [data-a=home]'); await see('list', '#make', true);
    say(at);
  }
  // a full list on phones: the finger scrolls it to the last cube, and that opens
  const list = Array.from({ length: 40 }, (_, i) => ({ id: 'c' + i, c: Design.encode({ ...cube(i % 2 ? BOTH : OPEN), pic: i % 8, hue: i % 10 }) }));
  for (const [w, h] of [[667, 375], [390, 844]]) {
    A.touchy = true; await A.size(w, h, true); await A.ev(`localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify({ v: 1, list }))}), true`); await A.open(R.url); await A.tap('#makeBtn'); const seen = `(() => { const r = document.querySelector('#makeIn .cube:last-child').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; })()`, first = await A.ev(seen);
    for (let k = 0; k < 40 && !(await A.ev(seen)); k++) { await A.touch('touchStart', [[1, w / 2, h - 40]]); for (let y = h - 60; y > 40; y -= 40) await A.touch('touchMove', [[1, w / 2, y]]); await A.touch('touchEnd', []); await sleep(60); }
    ok(`${w}x${h}: a full list scrolls under a finger to the last cube, without opening one on the way`, !first && await A.ev(seen) && await A.ev('window.__cc.screen') === 'make', [first, await A.ev('window.__cc.screen')]); await sleep(400); await A.tap('#makeIn .cube:last-child'); ok('  which opens', (await make(A)).code === list[39].c, await make(A));
  }
}

// ---- paper
async function runPaper(ok, A, B, R) {
  await A.open(R.url); await A.ev('window.printed = 0, window.print = () => { window.printed++; }, true'); await A.tap('#makeBtn'); await A.tap('#makeIn [data-a=paper]');
  const pdf = async (name) => { const r = await A.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: false }), b = Buffer.from(r.result.data, 'base64'), t = b.toString('latin1'); if (shots) fs.writeFileSync(path.join(shots, name + '.pdf'), b); const box = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/.exec(t); return { pages: (t.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, w: +box?.[1], h: +box?.[2] }; };
  const colours = `(() => { const bad = new Set(); for (const e of document.querySelectorAll('#sheet *')) for (const k of ['fill', 'stroke']) { const v = e.getAttribute(k); if (v && !/^(none|#000|#fff|#555|#aaa|#888)$/.test(v)) bad.add(v); } return [...bad]; })()`;
  const fits = async () => { await A.send('Emulation.setEmulatedMedia', { media: 'print' }); const v = await A.ev(`(() => { const s = document.getElementById('sheet'), r = s.getBoundingClientRect(), last = s.querySelector('.key').getBoundingClientRect(); return { over: [s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth], end: Math.round(r.bottom - last.bottom), shown: [...document.body.children].filter((e) => e.getClientRects().length).map((e) => e.id).join(), text: s.innerText }; })()`); await A.send('Emulation.setEmulatedMedia', { media: '' }); return v; };
  for (const [i, size] of [7, 9, 11].entries()) {
    await A.tap(`#makeIn [data-a=print][data-i="${i}"]`); ok(`an empty sheet, ${size} by ${size}: it asks the browser to print`, await A.until(`window.printed === ${i + 1}`), await A.ev('window.printed')); const p = await pdf(`paper-empty-${size}`), v = await fits();
    ok('  one US Letter page, with the sheet on it and nothing else', p.pages === 1 && p.w === 612 && p.h === 792 && v.over.every((x) => x <= 1) && v.end >= 0 && v.shown === 'sheet', [p, v]); ok('  letters and numbers for every row and column, black on white only', new RegExp(`${'ABCDEFGHIJK'[size - 1]}`).test(v.text) && await A.ev(`document.querySelectorAll('#sheet .top text').length`) === 2 * size && !(await A.ev(colours)).length, await A.ev(colours));
  }
  const names = await A.text('#sheet .key').catch(() => ''), pieces = await A.ev(`document.querySelectorAll('#sheet .key div').length`), icons = await A.ev(`[...document.querySelectorAll('#sheet .key .s svg')].map((s) => s.innerHTML)`); ok('  every tool is in the key, and no two pictures are the same', pieces === (await make(A)).kits.length - 1 && new Set(icons).size === icons.length && icons.length >= 25, [names, pieces, icons.length]);
  const bare = await A.ev(`[...document.querySelectorAll('#sheet .key .s svg')].filter((s) => s.children.length < 2).length`); ok('  and none is only an empty frame', icons.length > 0 && bare === 0, bare);
  await A.tap('#makeIn [data-a=home]'); await openCode(A, codeOf(EVERY)); await A.tap('#tools [data-a=more]'); await A.tap('#popIn [data-a=print]'); await A.until('window.printed === 4'); const p = await pdf('paper-every-piece'), v = await fits(), drawn = await A.ev(`document.querySelectorAll('#sheet .top svg > g').length`);
  ok('a finished cube prints on one page as well, every piece drawn, without colour', p.pages === 1 && v.over.every((x) => x <= 1) && v.shown === 'sheet' && drawn === cube(EVERY).cells.filter(Boolean).length && !(await A.ev(colours)).length, [p, v, drawn, await A.ev(colours)]);
  ok('  and the squares are still there afterwards', await A.ev('window.__cc.screen') === 'edit' && (await make(A)).code === codeOf(EVERY), await make(A));
}

async function main() {
  const all = [], unfinished = [], jobs = { codes: runCodes, verdicts: runVerdicts, edit: runEdit, saves: runSaves, check: runCheck, play: runPlay, two: runTwo, layout: runLayout, paper: runPaper };
  for (const run of runs) {
    if (!jobs[run]) { unfinished.push(run + ': unknown run'); continue; }
    const t0 = Date.now(), [out, ok] = checker(), dry = ['codes', 'verdicts'].includes(run); let timer; console.log(run);
    try {
      await Promise.race([(async () => {
        if (dry) return jobs[run](ok);
        const R = await startRelay(), [A, B] = await Promise.all([device('one'), device('two')]); await A.size(1280, 800); await B.size(1280, 800);
        await jobs[run](ok, A, B, R); ok(run + ': no page errors', !A.errs.length && !B.errs.length, [...A.errs, ...B.errs].slice(0, 6));
        const out_ = await Promise.all([A, B].map((C) => C.ev(`performance.getEntriesByType('resource').map((e) => new URL(e.name).host).filter((h) => !/^(127\\.0\\.0\\.1:\\d+|cdn\\.jsdelivr\\.net|fonts\\.(googleapis|gstatic)\\.com|)$/.test(h))`))); ok(run + ': nothing is asked for from anywhere new', !out_.flat().length, out_);
      })(), new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS / 60000} min: killed`)), RUN_TIMEOUT_MS); })]);
    } catch (e) { unfinished.push(run + ': ' + (e?.message || e)); console.log(`${run}: did not finish: ${e?.stack || e}`); }
    finally { clearTimeout(timer); await killAll(); }
    all.push(...out); const bad = out.filter((r) => !r.pass);
    console.log(`${run}: ${out.length - bad.length}/${out.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
    for (const r of out) if (r.pass) console.log('  ok   ' + r.name);
    for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1800));
  }
  const failed = all.filter((r) => !r.pass);
  console.log(`${page}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}
let code = 2;
try { code = await main(); } catch (e) { console.error('check failed: ' + (e?.stack || e)); } finally { await killAll(); }
process.exit(code);
