#!/usr/bin/env node
// Cube Cooperation (#404): every level can be finished, needs both players, and plays by keyboard and by touch.
//
//   levels   - no browser. Buttons, blocks, lasers, keys and doors, ice, springs, teleporters, platforms and gravity are all used somewhere,
//              levels 1 to 5 are as they were, and each map is put together properly (see lint below). Any number of levels. For each level it
//              walks through every position the players can bring about, using the game's own rules (the page's cube-rules script):
//                together: the way out can be reached, and it can still be reached from every position the two of them can get into
//                          (so no level gets stuck for good), going by when each blinking laser is really on; one that stays on always hits.
//                alone:    with one player never touching the controls, the other can't even REACH the way out (winning also needs both
//                          on it). Lasers are harmless here, which only gives that player more freedom than the game does. What this
//                          shows: a friend has to move. It does not stop one person from working both sets of controls.
//                needed:   the level can't be won without each thing in it: if its block never moves, its blinking lasers never go off,
//                          its ice is wall, or its springs, teleporters, platforms or gravity switches do nothing.
//                random:   two players pressing anything at all, through the game's own step: nobody ever shares a square made for one or
//                          is over a hole without a platform, nothing is lost, and wherever things come to rest is a position the search knew.
//              The shortest way out gets longer from each level to the next (its number of moves; how hard it feels isn't measured), but for two levels (see OWN).
//   cases    - no browser. The awkward cases, one by one, on small made-up maps: a block pushed on to ice, a spring or a teleporter, a
//              landing square or a twin that's taken, letting go of a platform half-way, gravity turning over while somebody holds a block...
//              And enemies (#432): each item on each enemy, what stops a bubble, being caught, freed, both caught, and never slipping past.
//   hints    - no browser. Somebody who does only what the hint button says gets out of every level, from the start and from places they wandered off to. Where
//              there is no way out, or the search is stopped early, it says so (#452).
//   hint-button - the button and the H key on the real page: the next step from where the players are, in Chrome, on every level; three levels and Ice Friends to
//              the end doing just that; when it goes away; what it says when it has no answer; and frames going on while a long search does.
//   keys     - each level is played from start to finish in Chrome with real key presses for both players, no laser hits, on a clock the
//              script winds by hand; then levels 1 and 2 again in real time. Also a laser hit, menus by keyboard, restart, saved progress,
//              and the tips for the item keys, tick by tick.
//   focus    - the title screen with real key presses, mouse clicks and taps: after a level is chosen by key the focus is on Play, and after a colour it is
//              still on that colour. A key held down never starts a level. A mouse or a finger gets no focus ring, and nothing scrolls.
//   touch    - at 8 phone and tablet sizes: two fingers steer both players at once, lifting one leaves the other going, and no control
//              covers the floor, another control or the edge of the screen; every menu button is on screen and at least 44 px.
//   touch-play - each level is played to the end by touch alone, on phone and tablet sizes, both ways up. Prints each level as it finishes.
//   saves    - levels are finished on the pages as they were with 5, 10 and 15 levels (taken from git, so this needs the repo's history), then the new page
//              opens that same save: by name, nothing finished or open may be lost (#452). The other way round too, and broken saves, and a page with more levels.
// Nothing sets a win or moves a player except the game's own input. Emulated touch, not a real phone or tablet.
//
// Usage:
//   node scripts/cc-levels.mjs                    # everything (one to two hours, longer on a busy laptop)
//   node scripts/cc-levels.mjs --run keys         # one run (repeatable): levels | cases | hints | keys | hint-button | focus | touch | touch-play | saves
//   node scripts/cc-levels.mjs path.html --shots dir
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { useRulesOf, loadRules, explore, ARROWS, shortest, planFor, plans, atRest, carried, withLevels, oldPage, TEN, FIFTEEN, bodiesOf, clash, waiting, proofFor, tipsFor, strayTips } from './cc-solver.mjs';
import { prove, gameWith, winFrom, playBeat } from './cc-foes.mjs';
import { ask, spot, doLeg, followHints, wanders, stuckOnSlip } from './cc-hints.mjs';

// touch-play goes through every level at the pace of real touches, so it gets longer; it prints as it goes, so a slow one can be seen moving
const RUN_TIMEOUT_MS = { keys: 75, focus: 10, touch: 45, 'touch-play': 90, saves: 75, 'hint-button': 75 }, SAVE = 'cube-cooperation:v1';
const args = process.argv.slice(2), runs = []; let target = null, shots = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--run') runs.push(args[++i]);
  else if (args[i] === '--shots') fs.mkdirSync(shots = path.resolve(args[++i]), { recursive: true });
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
if (!runs.length) runs.push('levels', 'cases', 'hints', 'keys', 'hint-button', 'focus', 'touch', 'touch-play', 'saves');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'cube-cooperation.html'));

try { useRulesOf(page); } catch (e) { console.error(e.message); process.exit(2); }

const checker = () => { const out = []; return [out, (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; }]; };

// ---- levels
const FIRST_FIVE = [22, 34, 48, 52, 86];                  // levels 1 to 5 take as many moves as they always did (#407)
// The moves go up from level to level, but for these two (#452): Ice Friends is a gentle one that teaches ice, and Slip and Slide has fewer moves than the levels next to it, but
// the two change over more often than on any other. [level, moves, change-overs]
const OWN = { 'Ice Friends': [6, 32, 7], 'Slip and Slide': [10, 95, 25] }, SLIP = 'EE...#..... .....#j.... ##C#.##.... ..~~~~####. ..#~~#~~~#. k.~#~#~~~#. ..~~~~#~~A. ..~~~~#~~#. ###K###...# ........j.c .1.2..~~~~a';
const FEATURES = [                                         // what a level can be made of, and a cut that takes it away
  ['if the block never moves', (D) => /o/.test(D.map.join('')), (D) => { D.map = D.map.map((r) => r.replace(/o/g, '#')); }],
  ['if the blinking lasers never go off', (D) => D.lasers.some((z) => z.on), (D) => { for (const z of D.lasers) delete z.on; }],
  ['if the ice is wall', (D) => /~/.test(D.map.join('')), (D) => { D.map = D.map.map((r) => r.replace(/~/g, '#')); }],
  ['if the springs are floor', (D) => /j/.test(D.map.join('')), (D) => { D.map = D.map.map((r) => r.replace(/j/g, '.')); }],
  ['if the teleporters are floor', (D) => /[ts]/.test(D.map.join('')), (D) => { D.map = D.map.map((r) => r.replace(/[ts]/g, '.')); }],
  ['if the platforms never move', (D) => D.lifts?.length, (D) => { D.lifts = []; }],
  ['if gravity never turns over', (D) => /g/.test(D.map.join('')), (D) => { D.map = D.map.map((r) => r.replace(/g/g, '.')); }],
];
// what's wrong with how a level is put together; [] when nothing is
function lint(Rules, n) {
  const D = Rules.LEVELS[n], all = D.map.join(''), L = Rules.level(n), bad = [], count = (c) => all.split(c).length - 1, tracks = new Map();
  if (!D.map.every((r) => r.length === D.map.length)) bad.push('not square');
  if (/[^.#12EokmKMa-dA-D~tsj_vg^345:h]/.test(all)) bad.push('a letter nobody knows');
  if (count('1') !== 1 || count('2') !== 1 || count('E') < 2) bad.push('starts or way out');
  for (const c of 'ts') if (count(c) !== 0 && count(c) !== 2) bad.push(`teleporter ${c} has no twin`);
  for (const [k, K] of ['kK', 'mM']) if (count(k) !== (count(K) ? 1 : 0)) bad.push(`key ${k}`);
  for (const id of 'abcd') { const used = count(id.toUpperCase()) + (D.lifts || []).filter((l) => l.id === id).length; if (!count(id) !== !used) bad.push(`button ${id} and what it works`); }
  if (/[v^]/.test(all) !== /g/.test(all)) bad.push('pillars and gravity switches');
  if (/_/.test(all) && !D.lifts?.length) bad.push('holes and no platform');
  for (const l of D.lifts || []) for (let i = 0; i <= l.n; i++) { const x = l.x + Rules.DX[l.dir] * i, y = l.y + Rules.DY[l.dir] * i, at = `${x},${y}`; if (D.map[y]?.[x] !== '_') bad.push(`platform ${l.id} leaves its hole at ${at}`); if (tracks.has(at)) bad.push(`platforms cross at ${at}`); tracks.set(at, l.id); }
  // on level 6 and from level 12 on nothing small is right behind a wall or a door, where it would be half hidden (some of the older ones have that)
  if (n === 5 || n > 10) D.map.forEach((row, y) => row.split('').forEach((c, x) => { if (/[a-dkmtsjvg^345h]/.test(c) && /[#A-DKM]/.test(D.map[y + 1]?.[x] ?? '.')) bad.push(`"${c}" at ${x},${y} is half hidden behind a wall`); }));
  // a laser never reaches a square where somebody might be moving by themselves, or be put down by something that moves them
  for (const i of carried(Rules, n)) bad.push(`a laser at ${i % L.w},${Math.floor(i / L.w)}, where somebody may be carried`);
  return bad;
}
// two players pressing anything at all
function randomPlay(Rules, n, found, games = 60, ticks = 3000) {
  let seed = 11 + n; const r = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32, wrong = [], met = {}; let rests = 0, total = 0;
  for (let g = 0; g < games && wrong.length < 3; g++) {
    const S = Rules.start(n), I = [{}, {}], f = 0.02 + 0.1 * r(), blocks = S.blocks.length; let taken = 0, opened = 0;
    for (let t = 0; t < ticks && !S.won && wrong.length < 3; t++, total++) {
      for (const p of [0, 1]) if (r() < f) I[p] = { dir: r() < 0.15 ? null : Math.floor(r() * 4), grab: r() < 0.3, use: !!S.foes && r() < 0.3 };
      Rules.step(S, I);
      for (const e of S.events) if (['caught', 'freed', 'both', 'shot', 'bump'].includes(e.t)) met[e.t] = (met[e.t] || 0) + 1;
      const c = clash(Rules, S); if (c) wrong.push({ g, t, c, S: JSON.stringify(S) });
      if (S.blocks.length !== blocks || S.taken.length < taken || S.opened.length < opened) wrong.push({ g, t, c: 'lost something' }); taken = S.taken.length; opened = S.opened.length;
      if (!S.won && atRest(Rules, S) && !waiting(Rules, S)) { rests++; if (!found.has(S)) wrong.push({ g, t, c: 'at rest where the search never was', S: JSON.stringify(S) }); }
    }
  }
  return { wrong, rests, total, met };
}

async function runLevels() {
  const [out, ok] = checker(), Rules = loadRules(), all = Rules.LEVELS.map((L) => L.map.join('')), has = (re) => all.some((m) => re.test(m));
  ok('there are at least 16 levels', Rules.LEVELS.length >= 16, Rules.LEVELS.length);
  ok('buttons and their doors, blocks, lasers, and keys and locks are all used', has(/a/) && has(/A/) && has(/o/) && has(/k/) && has(/K/) && Rules.LEVELS.some((L) => L.lasers.length), all);
  ok('ice, springs, teleporters, platforms and gravity switches are all used', has(/~/) && has(/j/) && has(/t/) && has(/g/) && Rules.LEVELS.some((L) => L.lifts?.length), all);
  const foes = Rules.LEVELS.flatMap((L) => L.foes || []);
  ok('all three items, a patroller and a chaser are used in levels 12 to 16, and in none before', ['3', '4', '5'].every((c) => all.some((m) => m.includes(c))) && foes.some((f) => f.chase) && foes.some((f) => f.go) && !all.slice(0, 11).some((m) => /[345:h]/.test(m)) && !Rules.LEVELS.slice(0, 11).some((L) => L.foes) && Rules.LEVELS.slice(11, 16).every((L) => L.foes), foes);
  ok('ice comes first in level 6, and springs in level 10', all.findIndex((m) => m.includes('~')) === 5 && all.findIndex((m) => m.includes('j')) === 9, null);
  ok('Slip and Slide is just as it always was', Rules.LEVELS.find((L) => L.name === 'Slip and Slide')?.map.join(' ') === SLIP, null);
  { // ... on Ice Friends somebody has to be stopped by a friend: if friends don't stop a slide, nobody gets out
    const text = fs.readFileSync(page, 'utf8'), cut = (w) => text.split(`<script id="${w}">`)[1].split('</script>')[0], rules = cut('cube-rules'), loose = rules.replace('!taken(S, x, y, o)', 'true');
    const n = Rules.LEVELS.findIndex((L) => L.name === 'Ice Friends'), won = async (src) => { const q = vm.runInNewContext(src + cut('cube-solver') + ';({ Rules, Solver })', {}), r = await q.Solver.explore(q.Rules, n, [0, 1], 'real'); return [r.size, r.won >= 0]; };
    const as = await won(rules), without = await won(loose); ok("Ice Friends can't be won if a friend doesn't stop a slide", loose !== rules && as[1] && !without[1], { as, without }); }
  const needed = new Set(); let before = 0, most = 0, others = 0;
  for (const [n, D] of Rules.LEVELS.entries()) {
    const name = `level ${n + 1} "${D.name}"`, wrong = lint(Rules, n);
    ok(`${name}: the map is put together properly`, !wrong.length, wrong);
    for (const p of [0, 1]) { const r = await explore(Rules, n, [p], 'harmless'); ok(`${name}: player ${p + 1} alone can't reach the way out (${r.size} positions)`, !r.exit[p] && r.won < 0, r.exit); }
    const { plan } = await shortest(n);
    ok(`${name}: together they get out, in ${plan?.length} moves at best, changing over ${plan?.filter((s, i, a) => i && a[i - 1].p !== s.p).length} times`, plan, 'no way out');
    if (FIRST_FIVE[n]) ok(`${name}: as many moves as it always took`, plan?.length === FIRST_FIVE[n], plan?.length);
    const own = OWN[D.name], overs = plan?.filter((s, i, a) => i && a[i - 1].p !== s.p).length;
    if (own) { ok(`${name}: level ${own[0]}, in ${own[1]} moves, changing over ${own[2]} times`, n + 1 === own[0] && plan?.length === own[1] && overs === own[2], [n + 1, plan?.length, overs]); most = D.name === 'Slip and Slide' ? overs : most; }
    else if (n) { ok(`${name}: longer than the one before (${before} moves)`, plan?.length > before, plan?.length); before = plan?.length ?? before; } else before = plan?.length ?? 0;
    if (!own) others = Math.max(others, overs);
    if (D.foes) { await foeLevel(n, name, D, ok, needed); continue; }
    const full = await explore(Rules, n, [0, 1], 'real'), { dead, doubt } = await full.ends(), bad = [...dead, ...doubt];
    ok(`${name}: the way out can still be reached from all ${full.size} positions they can get into`, full.won >= 0 && bad.length === 0, { stuck: dead.length, maybe: doubt.length, such_as: bad.slice(0, 3).map(full.show) });
    const rp = randomPlay(Rules, n, full); ok(`${name}: ${rp.total} ticks of random play keep everybody apart, and come to rest (${rp.rests} times) only where the search has been`, !rp.wrong.length && rp.rests > 1000, rp);
    await without(n, name, D, ok);
  }
  ok(`no other level changes over as often as Slip and Slide (${most} times, the next ${others})`, most > others, [most, others]);
  ok('each of the three items is needed in at least one level', needed.size === 3, [...needed]);
  return out;
}
async function without(n, name, D, ok) {
  for (const [what, used, cut] of FEATURES) if (used(D)) { const r = await explore(loadRules((Ls) => cut(Ls[n])), n, [0, 1], 'real', true); ok(`${name}: can't be won ${what}`, !r.plan, r.plan?.map((s) => s.p + 1 + ARROWS[s.dir]).join(' ')); }
}
// a level with enemies. What is shown, and how, is at the top of cc-foes.mjs. All of it is searched to the end except the lines that say "random"
async function foeLevel(n, name, D, ok, needed) {
  const Rules = loadRules(), P = await proofFor(n);
  ok(`${name}: from all ${P.quiet} positions with nobody on enemy ground there is a sure way out, whatever the enemies are doing and with nothing known about who holds what; and whoever is caught (${P.caughtAt} positions) can always be freed`, !P.problems.length, P.problems);
  if (P.problems.length) return;
  const plan = await planFor(n); ok(`${name}: played with the enemies moving, that way out takes ${plan?.length} beats (${plan?.filter((s) => s?.use).length} shots)`, plan, 'no way out');
  const rp = randomPlay(Rules, n, P.X); ok(`${name}: ${rp.total} ticks of random play, with items (${Object.entries(rp.met).map((e) => e.join(' ')).join(', ')}), keep everybody apart, and come to rest (${rp.rests} times) only where the search has been`, !rp.wrong.length && rp.rests > 1000, rp);
  // random: from 90 states that random play really gets into, somebody who wants to win still can. 30 of them start at the beginning, 60 somewhere along the way out
  { const kinds = { holding: 0, 'enemy trapped': 0, caught: 0 }, bad = [], way = [Rules.start(n)]; for (const s of plan || []) way.push(playBeat(Rules, JSON.parse(JSON.stringify(way[way.length - 1])), s)); let k = 0;
    for (; k < 90; k++) { const { S } = k < 30 ? wander(Rules, n, 40 + 46 * k, 1000 + k) : wander(Rules, n, 8 + k % 13 * 4, 1000 + k, way[Math.floor((k - 30) / 60 * (way.length - 1))]); if (S.won) continue; if (S.players.some((P) => P.item)) kinds.holding++; if (S.foes.some((F) => F.how)) kinds['enemy trapped']++; if (S.players.some((P) => P.caught)) kinds.caught++; const w = winFrom(Rules, n, P, S); if (w.stuck) bad.push([k, w.stuck]); }
    ok(`${name}: from ${k} random moments of random play (${Object.entries(kinds).map((e) => e.join(' ')).join(', ')}) both players still get out, played on with the enemies moving`, !bad.length && Object.values(kinds).every((c) => c), { kinds, bad: bad.slice(0, 5) }); }
  await without(n, name, D, ok);
  const sure = async (cut) => { const R = loadRules((Ls) => cut(Ls[n])), Q = await prove(R, n); return !!Q.good?.[Q.X.find(R.start(n)) * 16 + Q.norm(Q.X.find(R.start(n)), 0, 0)]; };
  const NAMES = { 3: 'bubble blasters', 4: 'freeze balls', 5: 'shields' }, kinds = [...new Set(D.map.join('').match(/[345]/g))];
  ok(`${name}: with no items there is no sure way out unless somebody lets themselves be caught`, !await sure((Q) => { Q.map = Q.map.map((r) => r.replace(/[345]/g, '.')); }), null);
  for (const k of kinds) if (!await sure((Q) => { Q.map = Q.map.map((r) => r.replaceAll(k, '.')); })) { needed.add(k); ok(`${name}: ... and none without the ${NAMES[k]}`, true); }
  for (const [k, F] of Rules.level(n).foes.entries()) { const R = loadRules((Ls) => { Ls[n].foes = Ls[n].foes.filter((_, q) => q !== k); Ls[n].map = Ls[n].map.map((r, y) => r.split('').map((c, x) => (F.cells.includes(y * r.length + x) ? '#' : c)).join('')); }); const w = await explore(R, n, [0, 1], 'real', true); ok(`${name}: the way out leads over the ${F.chase ? "chaser's floor" : "patroller's path"}`, !w.plan, w.plan?.length); }
}

// so many beats of random presses, with items used now and then
function wander(Rules, n, beats, seed, from = Rules.start(n)) {
  const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32, S = JSON.parse(JSON.stringify(from));
  for (let b = 0; b < beats && !S.won; b++) playBeat(Rules, S, rnd() < 0.15 ? null : { p: rnd() < 0.5 ? 0 : 1, ...(rnd() < 0.1 ? { use: true } : { dir: Math.floor(rnd() * 4), grab: false }) });
  return { S };
}

// ---- hints (#452): somebody who knows nothing and does only what the hints say gets out, wherever they start from. No browser
const MID = 12, short = (H) => JSON.stringify(H && [H.no, H.p, H.what, H.over, H.path, H.item, H.by, H.keep, H.again]);
const STUCK = { name: 'Stuck', hint: '', lasers: [], map: ['1o#EE', '..#..', '2.A..', '#####', '#a###'] };                   // no way out from the start
async function runHints() {
  const [out, ok] = checker(), Rules = loadRules();
  for (const [n, D] of Rules.LEVELS.entries()) {
    const charts = [], bad = []; let worst = 0, long = 0, first = 0;
    for (const [k, from] of [Rules.start(n), ...wanders(Rules, n, MID).map((w) => w.S)].entries()) { const r = await followHints(Rules, from, { charts }); if (!r.won) bad.push([k, r.stuck, where(from)]); worst = Math.max(worst, r.ms ?? 0); long = Math.max(long, r.legs.length); if (!k) first = r.legs.length; }
    ok(`level ${n + 1} "${D.name}": doing only what the hints say gets both out, from the start (${first} hints) and from ${MID} places somebody wandered off to (at most ${long}); the slowest answer took ${Math.round(worst)} ms`, !bad.length, bad);
  }
  const n = Rules.LEVELS.findIndex((L) => L.name === 'Slip and Slide'), { S } = await stuckOnSlip(Rules, n), legs = (await followHints(Rules, S)).legs, green = Rules.level(n).tile.indexOf('c'), w = Rules.level(n).w, two = legs?.findIndex((l) => l.p === 1);
  ok('Slip and Slide with player 2 already on the way out: player 1 goes back to the green button first, and then player 2 leaves the way out', two > 0 && String(legs[two - 1].path.at(-1)) === `${green % w},${Math.floor(green / w)}` && String(legs[two].path[0]) === '1,0', legs?.slice(0, 4).map(short));
  const none = loadRules((Ls) => Ls.push(STUCK)); ok('where there is no way out it says so', (await ask(none, none.start(none.LEVELS.length - 1))).no === 'dead', null);
  for (const n of [1, 6, 12]) { const H = await ask(Rules, Rules.start(n), { limit: 1, pause: () => false }); ok(`level ${n + 1}: a search that is stopped early says it isn't sure, and not that there is no way out`, H.no === 'unsure', H); }
  return out;
}

// ---- cases: small made-up maps, through the game's own step
async function runCases() {
  const [out, ok] = checker();
  const make = (map, lifts = [], lasers = [], foes = undefined) => {
    const w = Math.max(...map.map((r) => r.length)), Rules = loadRules((Ls) => { Ls.length = 0; Ls.push({ name: 'x', hint: '', map: [...map.map((r) => r.padEnd(w, '#')), 'EE'.padStart(w, '#')], lifts, lasers, ...(foes && { foes }) }); });
    const G = { Rules, S: Rules.start(0), seen: [], bad: null };
    G.tick = (I = [{}, {}]) => { Rules.step(G.S, I); G.seen.push(...G.S.events.map((e) => e.t)); G.bad ??= clash(Rules, G.S); return G; };
    G.wait = (n) => { for (let i = 0; i < n; i++) G.tick(); return G; };
    G.rest = () => { for (let i = 0; i < 900; i++) { G.tick(); if (atRest(Rules, G.S) && !waiting(Rules, G.S)) return G; } G.bad ??= 'never at rest'; return G; };
    G.go = (p, keys, grab) => { for (const k of keys) { G.tick([0, 1].map((q) => (q === p ? { dir: ARROWS.indexOf(k), grab } : {}))); G.rest(); } return G; };
    G.press = (p, k, grab) => G.tick([0, 1].map((q) => (q === p ? { dir: ARROWS.indexOf(k), grab } : {})));
    G.at = () => bodiesOf(G.S).map((o) => `${o.x},${o.y}`).join(' ');
    return G;
  };
  const is = (name, G, want, more = true) => ok(name, !G.bad && G.at() === want && more, { at: G.at(), want, bad: G.bad, seen: G.seen.join(), S: JSON.stringify(G.S) });
  let G;
  // ice
  is('a player on ice slides until something stops them', make(['1.~~~#', '2']).go(0, '>>'), '4,0 0,1');
  is('a player slides off the end of the ice and stops on the floor', make(['1~~~..', '2']).go(0, '>'), '4,0 0,1');
  is('a friend standing on the way stops a slide', make(['1~~~2.']).go(0, '>'), '3,0 4,0');
  is('two players sliding at each other stop in squares of their own', make(['1~~~~2']).press(0, '>').press(1, '<').rest(), '2,0 3,0');
  is('a block pushed on to ice slides on until something stops it', make(['1o~~~#', '2']).go(0, '>'), '1,0 0,1 4,0');
  is('a sliding block stops short of a player', make(['1o~~~2']).go(0, '>'), '1,0 5,0 4,0');
  is('a sliding block never goes on to the way out', make(['1o~~E', '2']).go(0, '>'), '1,0 0,1 3,0');
  is('pulling a block back over ice takes one square at a time', make(['~~~1o', '2']).go(0, '<', true), '3,0 0,1 4,0'.replace('3,0', '2,0').replace('4,0', '3,0'));
  // teleporters
  is('a teleporter takes a player to its twin, once', make(['1t#t.', '2']).go(0, '>'), '3,0 0,1');
  is('a block pushed into a teleporter comes out of the twin', make(['1ot#t.', '2']).go(0, '>'), '1,0 0,1 4,0');
  G = make(['1ot#t.', '..2']).go(1, '^'); ok('a player who is on the far end...', G.at() === '0,0 2,1 1,0' || G.at() === '0,0 4,0 1,0', G.at());
  G.go(0, '>'); is('a block pushed in while the far end is taken waits', G, '1,0 4,0 2,0'); G.go(1, '>'); is('... and goes as soon as it is free', G, '1,0 5,0 4,0');
  G = make(['1t#t.', '.2']).go(1, '^').go(0, '>'); is('a player who steps in while the far end is taken waits', G, '1,0 3,0'); is('... and can just walk away', G.go(0, 'v'), '1,1 3,0');
  is('... or goes when the friend moves off', make(['1t#t.', '.2']).go(1, '^').go(0, '>').go(1, '>'), '3,0 4,0');
  is('two players stepping into both ends at once are never in one square', make(['1t#t2']).press(0, '>').press(1, '<').rest(), '1,0 3,0');
  is('pulling a block backwards into a teleporter sends the player and leaves the block', make(['t#t1o', '2']).go(0, '<', true), '0,0 0,1 3,0');
  // springs
  is('a spring throws a player over a wall', make(['1j#.', '2']).go(0, '>'), '3,0 0,1');
  is('... over a hole, a shut door, a friend or a block', ['_', 'A'].reduce((q, t) => (q.at() === '3,0 0,1' && !q.bad ? make([`1j${t}..`, '2'], t === '_' ? [{ id: 'a', x: 2, y: 0, dir: 1, n: 0 }] : []).go(0, '>') : q), make(['1j#.', '2']).go(0, '>')), '3,0 0,1', make(['1j2.']).go(0, '>').at() === '3,0 2,0' && make(['1jo.', '2']).go(0, '>').at() === '3,0 0,1 2,0');
  is('nobody is thrown when the landing square is a wall', make(['1j.#', '2']).go(0, '>'), '1,0 0,1');
  G = make(['1j#2']).go(0, '>'); is('... or has a friend on it: they wait on the spring', G, '1,0 3,0');
  G = make(['1j#2.']).go(0, '>').go(1, '>').go(0, '<>'); is('... and off and on again throws them once it is free', G, '3,0 4,0');
  is('... or has a block on it', make(['1j#o', '2']).go(0, '>'), '1,0 0,1 3,0');
  is('a block pushed on to a spring is thrown too', make(['1oj#.', '2']).go(0, '>'), '1,0 0,1 4,0');
  is('... but never on to the way out', make(['1oj#E', '2']).go(0, '>'), '1,0 0,1 2,0');
  is('pulling a block back over a spring throws nobody', make(['.#j1o', '2']).go(0, '<', true), '2,0 0,1 3,0');
  is('landing on ice slides on', make(['1j#~~~.', '2']).go(0, '>'), '6,0 0,1');
  is('landing on a teleporter goes through it', make(['1j#t#t', '2']).go(0, '>'), '5,0 0,1');
  is('landing on another spring throws again', make(['1j#j#.', '2']).go(0, '>'), '5,0 0,1');
  G = make(['1j#gv', '2']).go(0, '>'); is('landing on a gravity switch turns gravity over', G, '3,0 0,1', G.S.up);
  const ferry = [{ id: 'a', x: 3, y: 0, dir: 1, n: 2 }];
  is('landing on a waiting platform is a landing', make(['1j#___.', '2.a...'], ferry).go(0, '>'), '3,0 0,1');
  is('... no platform there, no throw', make(['1j#___.', '2a....'], ferry).go(1, '>').go(0, '>'), '1,0 1,1');
  G = make(['1g.j#.', '2v^']).go(0, '>'); is('a spring works the same when gravity is flipped', G.go(0, '>>'), '5,0 0,1', G.S.up);
  G = make(['1j...', '2'], [], [{ x: 2, y: -1, dir: 2 }]).go(0, '>'); is('somebody a spring has thrown goes over a laser', G, '3,0 0,1', !G.seen.includes('zap'));
  // platforms
  const F = [{ id: 'a', x: 1, y: 0, dir: 1, n: 3 }], fmap = ['1____.', '2a....'];
  G = make(fmap, F).go(0, '>').go(1, '>'); is('a platform carries whoever stands on it to the other side', G, '4,0 1,1'); is('... where they walk off', G.go(0, '>'), '5,0 1,1');
  G = make(fmap, F).go(0, '>').press(1, '>').wait(22); const far = G.S.players[0].x; G.press(1, '<').rest(); is('letting go half-way brings the platform and its rider back', G, '1,0 0,1', far > 1 && far < 4);
  G = make(fmap, F).go(1, '>').go(0, '>'); is('nobody walks into the hole while the platform is away', G, '0,0 1,1');
  G = make(fmap, F).press(1, '>').press(0, '>').rest(); is('a platform never sets off from under somebody stepping on', G, G.S.players[0].x === 0 ? '0,0 1,1' : '4,0 1,1');
  is('a block rides a platform by itself', make(['1o____', '.2a...'], [{ id: 'a', x: 2, y: 0, dir: 1, n: 3 }]).go(0, '>').go(1, '>'), '1,0 2,1 5,0');
  G = make(['1____o#', '2a....#'], F).go(0, '>').go(1, '>').go(0, '>'); is('a block where the platform stops: the rider stays on', G, '4,0 1,1 5,0'); is('... and rides back', G.go(1, '<'), '1,0 0,1 5,0');
  G = make(['#o....', '#____.', '.1a...', '2.....'], [{ id: 'a', x: 1, y: 1, dir: 1, n: 3 }]).go(0, '^'); G.press(1, '^', false).rest();
  for (const k of '>>') { G.press(1, k); for (let i = 0; i < 11; i++) G.tick([{ grab: true }, {}]); } G.rest(); is('a rider holding a block lets go of it and is carried off', G, `${G.S.players[0].x},1 ${G.S.players[1].x},2 1,0`, G.S.players[0].x === 4 || G.S.players[1].x !== 2);
  // gravity
  G = make(['1gv^.', '2']); const v0 = [G.Rules.isOpen(G.S, 2, 0), G.Rules.isOpen(G.S, 3, 0)]; G.go(0, '>'); ok('a gravity switch swaps which pillars stand', v0.join() === 'false,true' && G.Rules.isOpen(G.S, 2, 0) && !G.Rules.isOpen(G.S, 3, 0) && G.S.up, v0);
  G = make(['1o..', '2g.v']); G.press(0, '>').press(1, '>').rest(); is('gravity turns over while a block is being pushed: nothing changes square', G, '1,0 1,1 2,0', G.S.up);
  G = make(['.1o', '2gv']); const hold = [{ grab: true }, {}]; G.tick(hold); G.tick([{ grab: true }, { dir: 1 }]); for (let i = 0; i < 80; i++) G.tick(hold); is('gravity turns over while somebody holds a block: they still hold it', G, '1,0 1,1 2,0', G.S.players[0].grip && G.S.up);
  G.tick([{ grab: true, dir: 3 }, {}]); G.rest(); is('... and can go on pulling it', G, '0,0 1,1 1,0');
  G = make(['1____.', '#o#..#', '2.ag.v'], F).go(0, '>'); G.go(1, '>'); G.press(1, '>').wait(13); G.press(1, '>').wait(14); const mid = G.S.turn > 0 && G.S.players[0].x; G.rest(); is('gravity turns over with somebody on a platform: they stay on it', G, '1,0 3,2 1,1', G.S.up && mid >= 1);
  G = make(['1.^.', '2g.v']).go(0, '>>').go(1, '>'); is('a pillar rising under somebody lifts them on top', G, '2,0 1,1', !G.Rules.isOpen(G.S, 2, 0)); G.go(1, '>^'); is('... nobody else can come in', G, '2,0 2,1'); is('... and they can hop off', G.go(0, '>'), '3,0 2,1');
  G = make(['1g', '2g', 'v.']); G.tick([{ dir: 1 }, { dir: 1 }]).rest(); is('two players reaching switches together turn it over once', G, '1,0 1,1', G.S.up && G.seen.filter((e) => e === 'flip').length === 1);
  is('pulling a block back over a switch turns gravity over', make(['.g1o', '2v']).go(0, '<', true), '1,0 0,1 2,0');
  // enemies and items (#432). now: where enemy k is and what holds it; beats(n): so many beats with nobody pressing; use: press the item button
  const foe = (map, foes, more = {}) => { const G = make(map, more.lifts, more.lasers, foes), w = () => G.Rules.level(0).w; G.now = (k = 0) => `${G.S.foes[k].i % w()},${Math.floor(G.S.foes[k].i / w())}${['', ' bubble', ' ice', ' dizzy'][G.S.foes[k].how]}`;
    G.beats = (n) => G.wait(12 * n); G.use = (p) => { G.tick([0, 1].map((q) => ({ use: q === p }))); return G.wait(11); }; G.step1 = (p, k) => { G.press(p, k); return G.wait(11); }; G.walk = (p, keys) => { for (const k of keys) G.step1(p, k); return G; }; G.has = (p, item) => { G.S.players[p].item = item; return G; }; return G; };
  const P0 = { x: 1, y: 2, go: '>>' }, lane = ['1....2', '######', '#...##', '######'];
  G = foe(lane, [P0]); const walked = []; for (let i = 0; i < 9; i++) { walked.push(G.now()[0]); G.beats(1); } ok('a patroller walks its path and back, two beats to a square', walked.join('') === '122332211' || walked.join('') === '112233221', walked.join(''));
  G = foe(['1....2', '######', '#..###', '#..###'], [{ x: 1, y: 2, go: '>v<^', loop: true }]); const round = []; for (let i = 0; i < 9; i++) { round.push(G.now()); G.beats(1); } ok('... or round and round', new Set(round).size === 4 && round[0] === round[8] && !round.some((q, i) => i && Math.abs(q[0] - round[i - 1][0]) + Math.abs(q[2] - round[i - 1][2]) > 1), round);
  const den = ['1.:::.2']; const C0 = { x: 3, y: 0, chase: true };
  G = foe(den, [C0]).walk(0, '>'); ok('a chaser stays at home while nobody is on its floor', G.now() === '3,0', G.now()); G.has(0, 0).walk(0, '>'); G.beats(3); ok('... and comes for whoever steps on it', G.S.players[0].caught && G.now() === '2,0', [G.now(), G.S.players[0]]);
  G.walk(1, '<'); G.beats(14); ok('... goes home when nobody else is there, and never leaves its floor', G.now() === '3,0' || G.now() === '4,0', G.now());
  G = foe(['.:::::.', '.:::::.', '1.....2'], [{ x: 3, y: 0, chase: true }]).walk(0, '^>').walk(1, '^^').walk(1, '<'); G.beats(1); const near = G.now(); G.beats(6); ok('a chaser goes after the nearest player', G.S.players[1].caught !== G.S.players[0].caught, [near, G.S.players]);
  // each item on each enemy
  for (const [who, map, f] of [['patroller', ['1....2', '......'], { x: 2, y: 0, go: '>' }], ['chaser', ['1.::.2', '......'], { x: 2, y: 0, chase: true }]]) for (const [item, what, how] of [[1, 'bubble', ' bubble'], [2, 'freeze ball', ' ice']]) {
    G = foe(map, [f]).has(0, item).use(0); ok(`a ${what} stops a ${who}, and is used up`, G.now().endsWith(how) && G.S.players[0].item === 0, [G.now(), G.S.players[0]]);
    const at = G.now(); G.walk(0, '>>>>'); ok('... they can walk right through it', !G.S.players[0].caught && G.S.players[0].x === 4 && G.now() === at, [G.now(), G.S.players[0]]);
    G.beats(G.Rules.HELD[item]); ok('... and it gets going again after a while', !G.S.foes[0].how, G.now());
  }
  for (const [who, map, f] of [['patroller', ['1....2'], { x: 2, y: 0, go: '>' }], ['chaser', ['1.::.2'], { x: 2, y: 0, chase: true }]]) {
    G = foe(map, [f]).has(0, 3).walk(0, '>>>>'); ok(`a shield turns a ${who} away: it is dizzy, the shield is gone, nobody is caught`, !G.S.players[0].caught && G.S.players[0].x === 4 && G.S.players[0].item === 0 && G.seen.includes('bump') && G.now().endsWith('dizzy'), [G.now(), G.S.players[0], G.seen.join()]);
    G.beats(G.Rules.HELD[3]); ok('... and it gets going again after a while', !G.S.foes[0].how, G.now());
  }
  const shot = (map, item, more) => { const G = foe(map, [{ x: 4, y: 0, go: '' }], more).has(0, item).use(0); return [G.S.foes[0].how > 0, G.S.players[0].item, G.seen.includes('miss')].join(); }, hit = 'true,0,false', missed = (item) => `false,${item},true`;
  ok('a bubble flies any distance in a straight line, and over a hole', shot(['1....#', '2.....'], 1) === hit && shot(['1.__.#', '2.a...'], 1, { lifts: [{ id: 'a', x: 2, y: 0, dir: 1, n: 1 }] }) === hit, null);
  ok('... but not through a wall, a block or a shut door, or round a corner; then it is kept', ['#', 'o', 'A'].every((t) => shot([`1.${t}..#`, '2..a..'], 1) === missed(1)) && shot(['......', '1..2..'], 1) === missed(1), null);
  ok('a freeze ball reaches three squares away, over a wall too', shot(['.1#..#', '2.....'], 2) === hit && shot(['...#..', '..1#2.'], 2) === hit && shot(['...#..', '...1.2'], 2) === hit, null);
  ok('... no further; then it is kept', shot(['1....#', '2.....'], 2) === missed(2) && shot(['...#..', '.1.#2.'], 2) === missed(2), null);
  G = foe(['13.4.5', '2.....', '######', '#..###'], [{ x: 1, y: 3, go: '>' }]).walk(0, '>'); const held = [G.S.players[0].item]; G.beats(1); held[0] = G.S.players[0].item; for (const k of ['>>', '>>']) { G.walk(0, k); G.beats(1); held.push(G.S.players[0].item); } ok('a stand puts its item in your hand, in place of the one before', held.join() === '1,2,3', held);
  G.walk(0, '<<'); G.beats(1); G.walk(1, '^>'); ok('... and never runs out: both can take one', G.S.players[0].item === 2, G.S.players.map((P) => P.item)); G.walk(1, '>>'); G.beats(1); ok('... the friend from the same stand', G.S.players.map((P) => P.item).join() === '2,2', G.S.players.map((P) => P.item));
  // caught, freed, both caught
  G = foe(['1....2', '......'], [{ x: 2, y: 0, go: '' }]).walk(0, '>>'); G.beats(1); ok('a player who meets an enemy is caught', G.S.players[0].caught && G.at() === '2,0 5,0', { ...G.S.players[0] });
  G.has(0, 1).walk(0, '<^v>').use(0); ok('... and stuck: no step and no item works', G.S.players[0].caught && G.at() === '2,0 5,0' && G.S.players[0].item === 1, G.S.players[0]);
  G.beats(200); ok('... however long it takes', G.S.players[0].caught, null); G.walk(1, 'v<<<'); G.beats(1); const soon = G.S.players[0].caught; G.beats(4); ok('a friend who stands beside them for a moment frees them', soon && !G.S.players[0].caught && G.seen.includes('freed'), G.S.players);
  G.walk(0, 'v'); ok('... and they can walk off without being caught again at once', !G.S.players[0].caught && G.S.players[0].y === 1, G.S.players[0]);
  G = foe(['1.....', '######', 'h....2'], [{ x: 2, y: 0, go: '' }]).walk(0, '>>'); G.beats(1); G.walk(1, '<<<<'); G.beats(6); const wait4 = G.S.players[0].caught; G.walk(1, '<'); G.beats(4); ok('a friend who stands on a rescue bell frees them from anywhere; one who stands next to it does not', wait4 && !G.S.players[0].caught && G.at().endsWith('0,2'), [wait4, G.S.players]);
  G = foe(['1....2', '......'], [{ x: 2, y: 0, go: '>' }]).walk(0, '>>'); for (let i = 0; i < 9 && !G.S.players[0].caught; i++) G.beats(1); G.walk(1, '<<'); for (let i = 0; i < 9 && !G.S.players[1].caught && !G.seen.includes('both'); i++) G.beats(1);
  G.beats(12); ok('when both are caught, both go back to the last safe square they stood on', G.seen.includes('both') && !G.S.players.some((P) => P.caught) && G.at() === '1,0 4,0', [G.at(), G.seen.join()]);
  G = foe(['1....2', 'o.....'], [{ x: 2, y: 0, go: '>' }]).walk(0, '>>'); for (let i = 0; i < 9 && !G.S.players[0].caught; i++) G.beats(1); G.walk(1, '<<'); for (let i = 0; i < 9 && !G.S.players[1].caught; i++) G.beats(1);
  Object.assign(G.S.blocks[0], { x: 1, y: 0, px: 1, py: 0 }); G.beats(12); ok('... and if a block is there by now, to a free square next to it that no enemy walks over', G.seen.includes('both') && G.S.players[0].x === 1 && G.S.players[0].y === 1, [G.at(), G.seen.join()]);
  // the clock
  const slips = []; for (let late = 0; late < 48; late++) { G = foe(['1.....2'], [{ x: 2, y: 0, go: '>>' }]).wait(late); for (let t = 0; t < 90; t++) G.tick([{ dir: 1 }, {}]); if (!G.S.players[0].caught) slips.push(late); }
  ok('nobody slips past an enemy in a narrow passage, at whatever tick they set off', !slips.length, slips);
  G = foe(['1.....2', '######.', '#...###'], [{ x: 1, y: 2, go: '>>' }]); G.beats(1); const b4 = JSON.stringify(G.S.foes[0]); G.S.foes[0].how = 1; G.S.foes[0].left = 5; G.S.foes[0].to = G.S.foes[0].i; G.S.foes[0].w = 0; const path = []; for (let i = 0; i < 24; i++) { path.push(+G.now()[0]); G.beats(1); }
  ok('a patroller stopped half-way in a step goes on along its path without missing a square', path.every((x, i) => !i || Math.abs(x - path[i - 1]) <= 1) && path.includes(1) && path.includes(3), [b4, path]);
  G = foe(['1g..2v', '######', '#...##'], [{ x: 1, y: 2, go: '>>' }]); G.press(0, '>'); for (let i = 0; i < 40 && !G.S.turn; i++) G.tick(); const still = JSON.stringify(G.S.foes); G.wait(30); ok('while the room turns over the enemies stand still too', G.S.turn > 0 && JSON.stringify(G.S.foes) === still, [G.S.turn, still, G.S.foes]); G.wait(60); ok('... and go on afterwards', JSON.stringify(G.S.foes) !== still, null);
  is('a block is never pushed on to enemy ground', foe(['1o...', '2....'], [{ x: 2, y: 0, go: '>' }]).walk(0, '>'), '0,0 0,1 1,0');
  is('... or pulled on to it', foe(['..1o.', '2....'], [{ x: 2, y: 0, go: '' }]).has(0, 3).go(0, '<', true), '2,0 0,1 3,0');
  return out;
}

// ---- the server: the page at /cube-cooperation.html, nothing else from the disk
let server = null, base = null, served = null;            // served: other text for the page, for the saves run
async function serve() {
  server = http.createServer((req, res) => {
    if (new URL(req.url, 'http://x').pathname !== '/cube-cooperation.html') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); res.end(served ?? fs.readFileSync(page));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
}
const closeServer = () => { try { server?.closeAllConnections?.(); server?.close(); } catch {} server = null; };

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const b of [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')]) {
    if (!fs.existsSync(b)) continue;
    for (const d of fs.readdirSync(b).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) {
        const p = path.join(b, d, sub); if (fs.existsSync(p)) return p;
      }
    }
  }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  throw new Error('no Chrome found: set CHROME=/path/to/chrome');
}
const chromeBin = findChrome();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let shared = null;
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-levels-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });   // not detached: it dies with us
  chrome.on('error', () => {});
  const S = { chrome, prof, exited: false, ws: null, cleaned: false };
  chrome.on('exit', () => { S.exited = true; });
  shared = S;
  return S;
}
function killSync(S) {
  if (!S || S.cleaned) return; S.cleaned = true;
  try { S.ws?.close(); } catch {}
  try { S.chrome.kill('SIGKILL'); } catch {}
  try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {}
}
async function kill(S) {
  if (!S || S.cleaned) return;
  try { S.chrome.kill('SIGKILL'); } catch {}
  for (let i = 0; i < 50 && !S.exited; i++) await sleep(20);
  killSync(S);
}
process.on('exit', () => { killSync(shared); closeServer(); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { kill(shared).finally(() => { closeServer(); process.exit(code); }); });
const HARD_TIMEOUT_MS = 180 * 60 * 1000;
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => { closeServer(); process.exit(2); }); }, HARD_TIMEOUT_MS).unref();

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(), errs = [];
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error('page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  const C = { send, ev, errs };
  C.size = (width, height, touch) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: !!touch }).then(() => send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: 5 }));
  C.open = async () => {
    await send('Page.navigate', { url: base + 'cube-cooperation.html' });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__cc && window.__cc.screen === "title"').catch(() => false)) return; }
    throw new Error('page did not load window.__cc to the title');
  };
  C.until = async (expr, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await ev(expr)) return true; await sleep(30); } return false; };
  C.key = (type, code, more = {}) => { const key = { Space: ' ', Enter: 'Enter', Escape: 'Escape' }[code] ?? code.replace(/^Key/, '').replace(/^Slash$/, '/').replace(/^Period$/, '.').replace(/^Backslash$/, '\\'), vk = { Space: 32, Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Period: 190, Backslash: 220 }[code] ?? code.charCodeAt(3);
    return send('Input.dispatchKeyEvent', { type: type === 'up' ? 'keyUp' : 'keyDown', code, key, windowsVirtualKeyCode: vk, ...(type === 'down' && code === 'Enter' ? { text: '\r' } : type === 'down' && code === 'Space' ? { text: ' ' } : {}), ...more }); };
  C.press = async (code) => { await C.key('down', code); await C.key('up', code); };
  C.touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  C.tap = async (sel) => { const b = await ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await C.touch('touchStart', [[9, ...b]]); await C.touch('touchEnd', []); };
  C.shot = async (name) => { if (!shots) return; await C.until('!window.__cc.swooping'); await sleep(150); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  C.state = () => ev('window.__cc.state');
  C.step = (n) => ev(`window.__cc.step(${n}), true`);
  return C;
}
const KEYS = [['KeyW', 'KeyD', 'KeyS', 'KeyA', 'Space', 'KeyQ'], ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Enter', 'Period']];
const things = (S) => JSON.stringify([bodiesOf(S).map((o) => [o.x, o.y, o.m, o.how]), S.lifts, S.up, S.turn, S.taken, S.opened, S.tick, S.foes && [S.foes, S.oops, S.players.map((P) => [P.item, P.use, P.caught, P.help, P.grace])]]);
const hit = (C) => async (s) => { if (s.use) return C.key('down', KEYS[s.p][5]); if (s.grab) await C.key('down', KEYS[s.p][4]); await C.key('down', KEYS[s.p][s.dir]); };
const lift = (C) => async (s) => { if (s.use) return C.key('up', KEYS[s.p][5]); await C.key('up', KEYS[s.p][s.dir]); if (s.grab) await C.key('up', KEYS[s.p][4]); };
const where = (S) => S.players.map((P) => [P.x, P.y]).join(' | ');

// play a level's way out, one beat at a time. act(s) presses, then(s) lets go. Returns what went wrong, or null.
// Nobody may be sent back on a way out. In a game that is `given`, where both are caught on purpose, they must be just when the rules say so
async function play(C, n, act, then, shotAt, look = things, given = null) {
  const beats = given ?? await planFor(n); if (!beats) return 'no way out was found';
  const mirror = loadRules(), M = mirror.start(n);
  for (let i = 0; i < beats.length; i++) {
    const s = beats[i];
    if (s) await act(s); await C.step(12); if (s) await then(s, beats.slice(i + 1).find((q) => q && q.p === s.p));
    for (let t = 0; t < 12; t++) mirror.step(M, [0, 1].map((p) => (s && s.p === p ? (s.use ? { use: !t } : { dir: t ? null : s.dir, grab: s.grab }) : {})));
    const S = await C.state();
    if (look(S) !== look(M) || S.players.some((P, p) => (given ? P.zap !== M.players[p].zap : P.zap))) return { beat: i, step: s, page: S, expected: M };
    if (shotAt && i === Math.floor(beats.length * shotAt.at)) await C.shot(shotAt.name);
  }
  await C.step(2); const S = await C.state(); return S.won || given && !M.won ? null : { won: false, S };
}

// ---- keys
async function runKeys(C) {
  const [out, ok] = checker(), N = loadRules().LEVELS.length, FRESH = '1'.padEnd(N, '0');
  await C.size(1280, 800); await C.open(); { const b = await C.ev(titleButtons); ok(`1280x800: with ${N} levels every title button is on screen, at least 44 px, and clear of the others`, b.fits, b.all); }
  const others = { 'fk-test': '{"a":1}', 'rb.save.test': 'keep me', 'ww:test': '[1,2,3]' };
  await C.ev(`(() => { const o = ${JSON.stringify(others)}; for (const k in o) localStorage.setItem(k, o[k]); return true; })()`);
  await C.open(); await C.shot('desk-title');
  ok('at first only level 1 can be picked', await C.ev(`[...document.querySelectorAll('.lv')].map((b) => +!b.disabled).join('')`) === FRESH, null);
  await C.ev('window.__cc.manual(true), true'); await C.press('Enter');
  ok('Enter on the title starts level 1', await C.ev('window.__cc.screen === "play" && window.__cc.state.level === 0'), await C.ev('window.__cc.screen'));
  for (let n = 0; n < N; n++) {
    await C.shot(`desk-level-${n + 1}`);
    let tip = null, shown = null;
    const wrong = await play(C, n, async (s) => { if (s.grab && !tip) { tip = await C.ev(`[0, 1].map((p) => document.getElementById('tip' + p).classList.contains('on'))`); const near = await C.ev(`window.__cc.state.players.map((q) => window.__cc.state.blocks.some((b) => Math.abs(b.x - q.x) + Math.abs(b.y - q.y) === 1))`); tip = { p: s.p, tip, near }; if (shots) await new Promise((r) => setTimeout(r, 300)); await C.shot(`desk-tip-${n + 1}`); } if (s.use && !shown) { shown = await C.ev(`(() => { const b = document.getElementById('tipu${s.p}'); return b.classList.contains('on') && getComputedStyle(b).display !== 'none'; })()`) ? 'yes' : 'no'; await C.shot(`desk-use-${n + 1}`); } await hit(C)(s); }, lift(C), { at: 0.6, name: `desk-level-${n + 1}-mid` });
    ok(`level ${n + 1}: both players get out with real key presses (${plans[n]?.length} beats, no laser hits)`, !wrong, wrong);
    if (wrong) { await C.ev(`window.__cc.start(${Math.min(N - 1, n + 1)}), true`); continue; }
    if (plans[n].some((s) => s?.grab)) ok(`level ${n + 1}: beside a block, that player's grab key is shown, and the friend's only if they are beside one too`, tip?.tip[tip.p] === true && tip.tip[1 - tip.p] === tip.near[1 - tip.p], tip);
    if (plans[n].some((s) => s?.use)) ok(`level ${n + 1}: the key for using an item is shown to the player who holds one`, shown === 'yes', shown);
    ok(`level ${n + 1}: the "got out" screen comes up`, await C.until('window.__cc.screen === "done"'), await C.ev('window.__cc.screen')); if (n === 0 || n === N - 1) await C.shot(`desk-done-${n + 1}`);
    if (n < N - 1) { await C.press('Enter'); ok(`Enter goes on to level ${n + 2}`, await C.ev(`window.__cc.screen === "play" && window.__cc.state.level === ${n + 1}`), await C.ev('window.__cc.state')); }
  }
  const keys = await C.ev('Object.fromEntries(Object.entries(localStorage))');
  ok(`progress is saved under ${SAVE} and nothing else is touched`, Object.keys(keys).length === 4 && Object.entries(others).every(([k, v]) => keys[k] === v) && JSON.parse(keys[SAVE] ?? '{}').done?.every(Boolean), keys);
  await C.open(); ok('after a reload all the levels can be picked and have their star', await C.ev(`document.querySelectorAll('.lv:not(:disabled) svg').length`) === N, null);
  await C.ev(`localStorage.setItem('${SAVE}', '{"done":7,"colours":[3,3]}'), true`); await C.open();
  ok('a damaged save still opens, as a new game', await C.ev(`[...document.querySelectorAll('.lv')].map((b) => +!b.disabled).join('')`) === FRESH, null);

  // a laser hit: walk player 2 into level 4's steady beam while player 1 holds the door
  await C.ev('window.__cc.manual(true), window.__cc.start(3), true');
  const hold = async (code, squares) => { await C.key('down', code); await C.step(12 * squares - 6); await C.key('up', code); await C.step(8); };
  await hold('KeyW', 1); await hold('ArrowUp', 3); await hold('ArrowRight', 2); await hold('ArrowUp', 6); let S = await C.state();
  const by = S.players[1]; await C.key('down', 'ArrowUp'); let zapped = false; for (let i = 0; i < 14 && !zapped; i++) { await C.step(1); zapped = (await C.state()).players[1].zap > 0; } await C.key('up', 'ArrowUp'); await C.shot('desk-zap');
  await C.step(60); S = await C.state();
  ok(`a laser hit sends the player back one square (${by.x},${by.y}) and the game goes on`, by.y === 1 && zapped && S.players[1].x === by.x && S.players[1].y === by.y && !S.players[1].zap, S.players);
  await C.press('Escape'); await C.shot('desk-pause'); const t0 = (await C.state()).tick; await C.step(30);
  ok('Escape pauses: the game stands still', await C.ev('window.__cc.screen') === 'pause' && (await C.state()).tick === t0, null);
  await C.ev(`document.getElementById('againBtn').click(), true`); S = await C.state();
  ok('Restart level puts everybody back at the start', S.tick === 0 && where(S) === where(loadRules().start(3)) && await C.ev('window.__cc.screen') === 'play', S);

  // both players' keys at the same moment
  await C.ev('window.__cc.start(0), true'); await C.key('down', 'KeyW'); await C.key('down', 'ArrowUp'); await C.step(20); await C.key('up', 'KeyW'); await C.step(12); await C.key('up', 'ArrowUp'); await C.step(12); S = await C.state();
  ok('both players walk at once, and one letting go leaves the other walking', S.players[0].y === 5 && S.players[1].y === 4, where(S));

  // a quick press made while something else is moving that player counts once they have come to rest. On small floors made for it
  const SMALL = [
    ['a slide', { map: ['1~~~..', '......', 'E2....'] }, [], [0, 1], [0, 2]],
    ['a teleporter', { map: ['1t....', '......', '...t..', 'E2....'] }, [], [0, 1], [0, 1]],
    ['a throw by a spring', { map: ['1j#...', '......', 'E2....'] }, [], [0, 1], [0, 2]],
    ['a platform ride', { map: ['1__...', '#.....', 'E2a...'], lifts: [{ id: 'a', x: 1, y: 0, dir: 1, n: 1 }] }, [[0, 1]], [1, 1], [0, 1]],
    ['gravity turning over', { map: ['1g....', '......', 'E2....'] }, [], [0, 1], [0, 2]]];
  const text = fs.readFileSync(page, 'utf8'), at = text.indexOf('  // ---- the parts of a level that never change');
  served = text.slice(0, at) + `  LEVELS.push(...${JSON.stringify(SMALL.map(([name, D]) => ({ name, hint: '', lasers: [], ...D })))});\n` + text.slice(at); await C.open();
  for (const [i, [what, , before, go, then]] of SMALL.entries()) {
    const quick = async ([p, d]) => C.press(KEYS[p][d]), spot = async () => { const S = await C.state(); return JSON.stringify([where(S), S.lifts, S.up, S.turn]); };
    const begin = async () => { await C.ev(`window.__cc.manual(true), window.__cc.start(${N + i}), true`); for (const b of before) { await quick(b); await C.step(120); } await quick(go); };
    await begin(); await C.step(200); const one = await spot(); await quick(then); await C.step(200); const two = await spot();
    await begin(); let busy = false; for (let t = 0; t < 40 && !busy; t++) { await C.step(1); const S = await C.state(), P = S.players[then[0]]; busy = S.turn > 0 || (P.m > 0 && P.how > 0); } await C.step(3); await quick(then); await C.step(200); const got = await spot();
    ok(`a quick press in the middle of ${what} isn't lost: it counts as soon as that is over`, busy && one !== two && got === two, { busy, one, two, got });
  }
  served = null; await C.open();

  // one screen: each player caught and freed, then both caught at once, and every time the cube is still finished
  const foeLevels = loadRules().LEVELS.flatMap((D, n) => (D.foes ? [n] : []));
  for (const [what, name, want] of [...[0, 1].map((p) => [`player ${p + 1} is caught and the friend frees them`, `caught-${p + 1}`, (S) => S.players[p].caught && !S.players[1 - p].caught]), ['both are caught, and both go back to safe squares', 'caught-both', (S) => S.players.every((P) => P.caught)]]) {
    let game = null, n = -1; for (n of foeLevels) if ((game = gameWith(loadRules(), n, await proofFor(n), want, 2, 7))) break;
    if (!ok(`there is a game on one screen where ${what}`, game, null)) continue;
    await C.ev(`window.__cc.manual(true), window.__cc.start(${n}), true`); let wrong = await play(C, n, hit(C), lift(C), null, things, game.beats.slice(0, game.at + 1)); const S0 = await C.state(), stuck = S0.players.map((P) => P.caught); await C.shot(`desk-${name}`);
    const says = await C.until(`/^Stuck!/.test(document.getElementById('hint').textContent) && document.getElementById('hint').classList.contains('on')`, 1500);
    // the whole game again from the start, in one go
    await C.ev(`window.__cc.start(${n}), true`); wrong ??= await play(C, n, hit(C), lift(C), null, things, game.beats);
    ok(`level ${n + 1} with real keys: ${what}, and both get out`, !wrong && want(S0) && await C.until('window.__cc.screen === "done"'), wrong ?? { stuck });
    if (name !== 'caught-both') ok(`  while they are stuck, the hint says how to free them`, says, await C.ev(`document.getElementById('hint').textContent`));
  }

  // the tips for the item keys: never where there are no items, and where there are, just while somebody holds one they can use
  for (const n of [0, 4, 5, 10]) { await C.ev(`window.__cc.manual(true), window.__cc.start(${n}), true`); const stray = await strayTips(C); ok(`level ${n + 1} has no items: tick by tick, playing and paused, no item key is ever shown`, !loadRules().LEVELS[n].foes && !stray, stray); }
  for (const p of [0, 1]) {
    let n = -1, beats = null; const { BUBBLE, ICE } = loadRules(), holds = (P) => !P.caught && (P.item === BUBBLE || P.item === ICE);
    for (n of foeLevels) {
      const plan = await planFor(n), R = loadRules(), M = R.start(n); let i = 0;
      for (; i < plan.length && !holds(M.players[p]); i++) for (let t = 0; t < 12; t++) R.step(M, [0, 1].map((q) => (plan[i]?.p === q ? (plan[i].use ? { use: !t } : { dir: t ? null : plan[i].dir, grab: plan[i].grab }) : {})));
      if (holds(M.players[p]) && !M.won) { beats = plan.slice(0, i); break; }
    }
    if (!ok(`there is a level where player ${p + 1} picks up an item to use`, beats, null)) continue;
    await C.ev(`window.__cc.manual(true), window.__cc.start(${n}), true`); const before = await C.ev(tipsFor(9)); await C.ev(`window.__cc.start(${n}), true`); const wrong = await play(C, n, hit(C), lift(C), null, things, beats);
    const held = (await C.state()).players.map((P) => +holds(P)).join(''), seen = await C.ev(tipsFor(9)), after = (await C.state()).players.map((P) => +holds(P)).join('');
    await C.press('Escape'); const paused = await C.ev(tipsFor(3)); await C.ev(`document.getElementById('resumeBtn').click(), true`); const back = await C.ev(tipsFor(3)), end = (await C.state()).players.map((P) => +holds(P)).join('');
    ok(`level ${n + 1}: once player ${p + 1} holds an item its key is shown on every tick, but not before, nor while paused`, !wrong && before.every((t) => t === '00') && held[p] === '1' && held === after && held === end && [...seen, ...back].every((t) => t === held) && paused.every((t) => t === '00'), wrong ?? { before, held, seen, after, paused, back, end });
  }

  // in real time: no winding the clock by hand
  for (const n of [0, 1]) {
    await C.ev(`window.__cc.manual(false), window.__cc.start(${n}), true`); let lost = null;
    for (const s of (await planFor(n)).filter(Boolean)) {
      const P = (await C.state()).players[s.p], x = P.x + [0, 1, 0, -1][s.dir], y = P.y + [-1, 0, 1, 0][s.dir];
      if (s.grab) await C.key('down', KEYS[s.p][4]); await C.press(KEYS[s.p][s.dir]);
      const there = await C.until(`(() => { const P = window.__cc.state.players[${s.p}]; return P.x === ${x} && P.y === ${y} && P.m === 0; })()`, 15000); if (s.grab) await C.key('up', KEYS[s.p][4]);
      if (!there) { lost = { s, S: await C.state() }; break; }
    }
    ok(`level ${n + 1} in real time: both players get out`, !lost && await C.until('window.__cc.screen === "done"', 15000), lost);
  }
  return out;
}

// ---- focus (#408)
// ---- hint-button (#452): the button and the H key on the real page, with real presses
const lastHint = 'window.__cc.hint', said = `document.getElementById('hint').classList.contains('on') ? document.getElementById('hint').textContent : ''`;
async function runHintButton(C) {
  const [out, ok] = checker(), Rules = loadRules(), N = Rules.LEVELS.length, kept = () => C.ev('JSON.stringify(Object.entries(localStorage))');
  const answer = async () => { await C.until('!window.__cc.hint.want && !!window.__cc.hint.text', 90000); return C.ev(lastHint); }, hint = async () => { await C.press('KeyH'); return answer(); };
  const settle = async () => { for (let i = 0; i < 40; i++) { const S = await C.state(); if (S.won || (atRest(Rules, S) && S.players.every((P) => !P.zap))) return S; await C.step(1); } return C.state(); };
  await C.size(1280, 800); await C.open(); await C.ev('window.__cc.manual(true), true');
  const slow = [], text = fs.readFileSync(page, 'utf8'), add = text.indexOf('  // ---- the parts of a level that never change');
  for (let n = 0; n < N; n++) {
    const wrong = [];
    for (const [k, beats] of [[], wanders(Rules, n, 1, 21 + n, 120, true)[0].beats].entries()) {
      await C.ev(`window.__cc.start(${n}), true`); const lost = beats.length && await play(C, n, hit(C), lift(C), null, things, beats); if (lost) { wrong.push(['the way there', lost]); continue; }
      const S = await settle(), before = await kept(), h = await hint(), want = await ask(Rules, S); slow.push(h.took);
      if (!h.leg || short(h.leg) !== short(want)) wrong.push([k, 'not the next step from here', h.leg, want, h.text]);
      if (!h.drawn || !h.text || await C.ev(said) !== h.text) wrong.push([k, 'not shown', h]);
      if (h.leg && !h.text.includes(`Player ${h.leg.p + 1}`)) wrong.push([k, 'does not say who', h.text]);
      if (things(await C.state()) !== things(S) || await kept() !== before) wrong.push([k, 'asking changed the game or the save']);
      if (!k) await C.shot(`hint-level-${n + 1}`);
    }
    ok(`level ${n + 1}: H shows the next step from the start, and another from where they have wandered off to; nobody is moved and nothing saved`, !wrong.length, wrong);
  }
  console.log(`  ... the answers took ${Math.round(Math.max(...slow))} ms at most, ${Math.round(slow.reduce((a, b) => a + b) / slow.length)} on average`);

  // to the end, doing nothing but what the page says, with real keys
  for (const name of ['Hold the Door', 'Ice Friends', 'Slip and Slide', 'Bubble Trouble']) {
    const n = Rules.LEVELS.findIndex((L) => L.name === name), M = Rules.start(n); await C.ev(`window.__cc.start(${n}), true`); let stuck = null, hints = 0, left = null;
    while (!M.won && !stuck && hints < 80) {
      const h = await hint(); hints++; if (!h.leg) { stuck = h; break; }
      const beats = doLeg(Rules, JSON.parse(JSON.stringify(M)), h.leg); if (typeof beats === 'string') { stuck = beats; break; }
      for (const s of beats) { if (s) await hit(C)(s); await C.step(12); if (s) await lift(C)(s); playBeat(Rules, M, s); }
      for (let t = 0; t < 60 && !M.won && !atRest(Rules, M); t++) { Rules.step(M, [{}, {}]); await C.step(1); }
      if (things(await C.state()) !== things(M)) stuck = { page: await C.state(), M };
      if (!M.won && !await C.until('!window.__cc.hint.leg', 1500) && !['stay'].includes(h.leg.what)) left ??= h;
    }
    ok(`level ${n + 1} "${name}": doing just what the page says, with real keys, gets both out (${hints} hints), and each hint goes away once it is done`, !stuck && M.won && !left && await C.until('window.__cc.screen === "done"'), stuck ?? left);
  }

  // the place somebody really got stuck at
  { const n = Rules.LEVELS.findIndex((L) => L.name === 'Slip and Slide'), { beats } = await stuckOnSlip(Rules, n); await C.ev(`window.__cc.start(${n}), true`); const lost = await play(C, n, hit(C), lift(C), null, things, beats), h = await hint(); await C.shot('hint-stuck-on-slip');
    ok('Slip and Slide with player 2 already on the way out: the hint is for player 1', !lost && h.leg?.p === 0, lost || h); }

  // it goes, or is made again, when they move
  const walk = async (p, d) => { await C.press(KEYS[p][d]); await C.step(12); await C.step(2); };
  await C.ev('window.__cc.start(0), true'); let h = await hint(); const free = (S, p) => [0, 1, 2, 3].filter((d) => { const T = JSON.parse(JSON.stringify(S)); playBeat(Rules, T, { p, dir: d, grab: false }); return spot(T) !== spot(S); });
  let S = await C.state(); await walk(1 - h.leg.p, free(S, 1 - h.leg.p)[0]); ok('when the friend walks off instead, the hint goes', await C.until(`!window.__cc.hint.leg && !(${said})`, 3000), await C.ev(lastHint));
  await C.ev('window.__cc.start(0), true'); h = await hint(); S = await C.state(); const along = h.leg.path, dirOf = ([a, b], [c, d]) => [0, 1, 2, 3].find((q) => a + Rules.DX[q] === c && b + Rules.DY[q] === d);
  await walk(h.leg.p, dirOf(along[0], along[1])); const on = (await C.until('window.__cc.hint.at === 1', 3000), await C.ev(lastHint)); ok('on the way there it stays, and the dots get fewer', on.leg && on.at === 1 && on.drawn, on);
  await C.ev('window.__cc.start(0), true'); h = await hint(); const off = free(S, h.leg.p).find((q) => q !== dirOf(along[0], along[1])); await walk(h.leg.p, off); await sleep(300); const re = await answer(); S = await C.state();
  ok('when that player walks another way, it is made again from there', re.leg && short(re.leg) === short(await ask(Rules, S)) && String(re.leg.path[re.at]) === `${S.players[re.leg.p].x},${S.players[re.leg.p].y}`, re);
  for (const [what, act] of [['pausing', async () => { await C.press('Escape'); await C.press('Escape'); }], ['restarting the level', () => C.ev('window.__cc.start(0), true')], ['another level', () => C.ev('window.__cc.start(3), true')]]) { await C.ev('window.__cc.start(0), true'); await hint(); await act(); const g = await C.ev(lastHint); ok(`${what} takes the hint away`, !g.leg && !g.drawn && !g.text && !g.want, g); }
  await C.ev('window.__cc.start(0), true'); await C.press('Escape'); await C.press('KeyH'); await sleep(200); ok('H does nothing while the game is paused', await C.ev('!window.__cc.hint.live && window.__cc.screen === "pause"'), null);
  await C.ev('window.__cc.start(0), true'); { const b = await C.ev(`(() => { const r = document.getElementById('hintBtn').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); for (const type of ['mousePressed', 'mouseReleased']) await C.send('Input.dispatchMouseEvent', { type, ...b, button: 'left', clickCount: 1 }); }
  const byClick = await answer(); await C.press('Space'); await C.press('Enter'); await sleep(200); const then = await C.ev(lastHint); ok('a click on the button does the same as H, and the button does not keep the focus: Space and Enter ask for nothing more', !!byClick.leg && !then.want && await C.ev('document.activeElement === document.body'), then);

  // no answer: it says so, and what to do. (Without the known ways out, or it has the answer at once.)
  served = text.replace(/const ROUTES = \{/, 'const ROUTES = {}, OLD_ROUTES = {'); await C.open(); await C.ev('window.__cc.manual(true), true');
  for (const [n, what, limit] of [[1, 'the search gives up', 'window.__cc.hintLimits(1, 1)'], [7, 'the search runs out of time', 'window.__cc.hintLimits(1.5e6, 1)']]) {
    await C.ev(`window.__cc.start(${n}), ${limit}, true`); h = await hint(); if (n === 7) await C.shot('hint-unsure'); ok(`level ${n + 1}: when ${what} it says it can't work it out, and to restart the level`, !h.leg && !h.drawn && /can't work/.test(h.text) && /Restart level/.test(h.text), h); }
  served = text.slice(0, add) + `  LEVELS.push(${JSON.stringify(STUCK)});\n` + text.slice(add); await C.open(); await C.ev(`window.__cc.manual(true), window.__cc.start(${N}), true`); h = await hint(); await C.shot('hint-dead');
  ok('where there is no way out it says just that, and to restart the level', !h.leg && /No way out from here/.test(h.text) && /Restart level/.test(h.text), h);
  served = text.replaceAll('new Worker(url)', "new Worker('no-such-file.js')"); await C.open(); await C.ev('window.__cc.manual(true), window.__cc.start(0), true'); h = await hint(); ok("if the search can't even start, it says so", served !== text && !h.leg && /can't work/.test(h.text), h); C.errs.splice(0, C.errs.length, ...C.errs.filter((e) => !/no-such-file/.test(e)));

  // the game goes on while it thinks, with the page's own thread slowed down 4 times. The search here is the real one over and over until its time is up: a single one can be over
  // within the 4 s that are measured. The same keys are pressed with and without a search, and it must be on from the key press to the end
  const end = text.indexOf('</script>', text.indexOf('<script id="cube-hints">')); served = text.slice(0, end) + '\n{ const once = Hints.ask; Hints.ask = async (R, Z, S, o) => { let a; do a = await once(R, Z, S, { ...o, charts: [] }); while (o.pause()); return a; }; }\n' + text.slice(end);
  served = served.replace(/const ROUTES = \{/, 'const ROUTES = {}, OLD_ROUTES = {'); await C.open(); await C.ev('window.__cc.manual(false), window.__cc.start(3), window.__cc.hintLimits(1.5e6, 40000), true'); await C.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const frames = (ms) => C.ev(`new Promise((done) => { const t0 = performance.now(), k0 = window.__cc.state.tick, rows = []; let n = 0, last = t0, gap = 0, seen = 0, lost = 0; const f = () => { const t = performance.now(), { tick, players: [{ y }] } = window.__cc.state, want = window.__cc.hint.want; gap = Math.max(gap, t - last); last = t; n++; if (want) seen ||= Math.round(t - t0); else if (seen) lost ||= Math.round(t - t0); if (rows.at(-1)?.[1] !== y) rows.push([Math.round(t - t0), y]); t - t0 < ${ms} ? requestAnimationFrame(f) : done({ n, gap: Math.round(gap), ticks: tick - k0, rows, seen, lost }); }; requestAnimationFrame(f); })`);
  const walked = async (ask) => { const going = frames(4000); await sleep(200); if (ask) await C.press('KeyH'); for (const k of ['KeyW', 'KeyS', 'KeyW', 'KeyS']) { await C.press(k); await sleep(700); } return going; }, rows = (r) => r.rows.map((q) => q[1]).join(' ');
  await frames(1500); const idle = await walked(false), busy = await walked(true), during = busy.seen > 0 && !busy.lost;
  ok(`while a long search goes on (level 4 without its known way out) the game goes on: ${busy.n} frames and ${busy.ticks} ticks in 4 s and no gap over ${busy.gap} ms, against ${idle.n}, ${idle.ticks} and ${idle.gap} ms without a search`, during && busy.n > idle.n / 4 && busy.gap < Math.max(400, idle.gap * 3) && busy.ticks > idle.ticks / 2, { idle, busy });
  ok('... and a player walks just as without one, step by step', during && idle.rows.length === 5 && rows(busy) === rows(idle), { idle, busy });
  await C.press('KeyH'); ok('... and ask again meanwhile, with one search at a time', await C.ev('window.__cc.hint.want && window.__cc.hint.workers === 1'), await C.ev(lastHint));
  await C.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await C.press('Escape'); ok('... and pausing stops it', await C.ev('!window.__cc.hint.want && window.__cc.hint.workers === 0'), await C.ev(lastHint));
  served = null; return out;
}

async function runFocus(C) {
  const [out, ok] = checker(), N = loadRules().LEVELS.length, seed = JSON.stringify({ done: Array(N).fill(true), colours: [0, 1], sound: false });
  const fresh = async (w = 1280, h = 800, touch = false) => { await C.size(w, h, touch); await C.open(); await C.ev(`localStorage.setItem('${SAVE}', ${JSON.stringify(seed)}), true`); await C.open(); await C.ev('window.__cc.manual(true), true'); };
  // what has the focus, whether a ring shows, and how far anything has scrolled
  const now = () => C.ev(`(() => { const a = document.activeElement, t = document.getElementById('title'); return { on: a.id || (a.closest('#levels') ? 'level ' + a.dataset.n : a.closest('#who') ? 'colour ' + a.dataset.p + ' ' + a.dataset.i : a.tagName), ring: a.matches(':focus-visible') && a !== document.body, typing: a.matches('input, textarea, [contenteditable]'), scroll: [t.scrollTop, t.scrollLeft, scrollX, scrollY].join(), screen: window.__cc.screen, picked: +document.querySelector('#levels .on').dataset.n, colours: [0, 1].map((p) => +document.querySelector('#who .on[data-p="' + p + '"]').dataset.i).join() }; })()`);
  const tabTo = async (sel) => { for (let i = 0; i < 60; i++) { if (await C.ev(`document.activeElement.matches(${JSON.stringify(sel)})`)) return true; await C.press('Tab'); } return false; };
  const colour = (p, i) => `#who [data-p="${p}"][data-i="${i}"]`, level = (n) => `#levels [data-n="${n}"]`;

  for (const [key, n] of [['Enter', 2], ['Space', 1]]) {
    await fresh(); const there = await tabTo(level(n)); await C.press(key); let at = await now();
    ok(`${key} on level ${n + 1} chooses it, and the focus goes to Play, with its ring`, there && at.screen === 'title' && at.picked === n && at.on === 'playBtn' && at.ring && at.scroll === '0,0,0,0', { there, ...at }); await C.shot(`focus-level-${key}`);
    await C.press(key); const S = await C.state(); at = await C.ev('window.__cc.screen'); ok(`  and ${key} again starts level ${n + 1}`, at === 'play' && S.level === n, { at, level: S.level });
  }
  await fresh(); await tabTo(level(2)); await C.key('down', 'Enter'); for (let i = 0; i < 8; i++) await C.key('down', 'Enter', { autoRepeat: true }); let at = await now(); await C.key('up', 'Enter');
  ok('Enter held down on a level chooses it and no more: it does not start', at.screen === 'title' && at.picked === 2, at);

  for (const [key, p, i] of [['Enter', 0, 3], ['Space', 1, 4]]) {
    await fresh(); const there = await tabTo(colour(p, i)); await C.press(key); at = await now(); const want = [0, 1]; want[p] = i;
    ok(`${key} on a colour for player ${p + 1} chooses it, and the focus stays on it, with its ring`, there && at.colours === want.join() && at.on === `colour ${p} ${i}` && at.ring && at.scroll === '0,0,0,0', { there, ...at }); await C.shot(`focus-colour-${p + 1}`);
    await C.size(1000, 700); await sleep(300); at = await now(); ok('  and a change of window size leaves it there', at.on === `colour ${p} ${i}`, at);
    await C.press('Tab'); at = await now(); ok('  and Tab goes on from there', at.on === `colour ${p} ${i + 1}`, at);
  }

  // the sound button on the pause menu goes through the same redraw, but is not itself made again
  await fresh(); await C.press('Enter'); await C.press('Escape'); await tabTo('#soundBtn'); await C.press('Enter'); at = await C.ev('[document.activeElement.id, document.activeElement.textContent].join()'); ok('Enter on the sound button leaves the focus on it', at === 'soundBtn,Sound is on', at);

  // by mouse and by finger, on a small screen too, where the title could scroll. From the start, and with the keyboard's focus already on the very button that is pressed
  const click = async (sel) => { const b = await C.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); for (const type of ['mousePressed', 'mouseReleased']) await C.send('Input.dispatchMouseEvent', { type, x: b[0], y: b[1], button: 'left', clickCount: 1 }); };
  for (const [what, w, h, touch] of [['a mouse', 1280, 800, false], ['a finger', 844, 390, true], ['a finger', 360, 640, true]]) for (const tabbed of [false, true]) for (const [name, sel, did] of [['level 3', level(2), (a) => a.picked === 2], ['a colour', colour(0, 3), (a) => a.colours === '3,1']]) {
    await fresh(w, h, touch); if (tabbed) await tabTo(sel); const was = await now(); await (touch ? C.tap(sel) : click(sel)); await C.until(`document.querySelector(${JSON.stringify(sel)}).matches('.on')`); await sleep(150); at = await now();
    ok(`${what} at ${w}x${h} on ${name}${tabbed ? ', reached with Tab first' : ''}: it is chosen, with no focus ring, no scrolling and no keyboard`, did(at) && at.screen === 'title' && !at.ring && !at.typing && at.on === 'BODY' && at.scroll === was.scroll, { was, at });
  }
  return out;
}

// ---- touch
const SIZES = [[667, 375], [740, 360], [844, 390], [360, 740], [390, 844], [1024, 768], [1180, 820], [820, 1180]];
async function runTouch(C) {
  const [out, ok] = checker(), mid = (b) => [b.x + b.w / 2, b.y + b.h / 2], apart = (a, b) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
  for (const [w, h] of SIZES) {
    const at = `${w}x${h}`; await C.size(w, h, true); await C.open(); await C.shot(`touch-${at}-title`);
    const fits = await C.ev(`[...document.querySelectorAll('#title button')].every((b) => { const r = b.getBoundingClientRect(); return r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && Math.min(r.width, r.height) >= 44; })`);
    ok(`${at}: every title button is on screen and at least 44 px`, fits, await C.ev(`[...document.querySelectorAll('#title button')].map((b) => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); })`));
    await C.ev('window.__cc.manual(true), true'); await C.tap('#playBtn');
    if (!ok(`${at}: a tap on Play starts level 1`, await C.until('window.__cc.screen === "play"', 2000), null)) continue;
    const p = await C.ev('window.__cc.pads'), [ax, ay] = mid(p[0].stick), [bx, by] = mid(p[1].stick);
    // Player 1 down, player 2 up, at the same time; then player 1 lifts and player 2 keeps going
    await C.touch('touchStart', [[1, ax, ay]]); await C.touch('touchStart', [[1, ax, ay], [2, bx, by]]); await C.touch('touchMove', [[1, ax - 30, ay], [2, bx, by - 30]]);
    await C.step(20); const S1 = await C.state(); await C.touch('touchEnd', [[1, ax - 30, ay]]); await C.step(24); const S2 = await C.state(); await C.touch('touchEnd', []); await C.step(14); const S3 = await C.state(); await C.step(24); const S4 = await C.state();
    ok(`${at}: two fingers steer both players at once`, S1.players[0].x === 1 && S1.players[0].y === 7 && S1.players[1].x === 5 && S1.players[1].y === 5, where(S1));
    ok(`${at}: one finger lifting leaves the other player going, then both stop`, S2.players[0].x === S1.players[0].x && S2.players[1].y < S1.players[1].y && where(S3) === where(S4), [S1, S2, S3, S4].map(where));
    for (let n = 0; n < loadRules().LEVELS.length; n++) {
      await C.ev(`window.__cc.start(${n}), true`); await C.shot(`touch-${at}-level-${n + 1}`);
      const g = await C.ev(`(() => { const r = document.getElementById('pauseBtn').getBoundingClientRect(); const q = document.getElementById('hint').getBoundingClientRect(), b = document.getElementById('hintBtn').getBoundingClientRect(); return { ask: { x: b.x, y: b.y, w: b.width, h: b.height }, f: window.__cc.floor, pads: window.__cc.pads, hint: { x: q.x, y: q.y, w: q.width, h: q.height }, pause: { x: r.x, y: r.y, w: r.width, h: r.height } }; })()`), F = { x: g.f.x0, y: g.f.y0, w: g.f.x1 - g.f.x0, h: g.f.y1 - g.f.y0 }, inside = (b) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
      const bits = [F, g.pads[0].zone, g.pads[1].zone, g.pause, g.hint, g.ask], clash = []; bits.forEach((a, i) => { if (!inside(a)) clash.push(['off screen', i, a]); bits.slice(i + 1).forEach((b, j) => { if (!apart(a, b)) clash.push([i, i + 1 + j, a, b]); }); });
      ok(`${at}: level ${n + 1}: the controls cover neither the room (a square is ${(F.w / loadRules().level(n).w).toFixed(0)} px) nor each other`, !clash.length && Math.min(g.pause.w, g.pause.h, g.ask.w, g.ask.h) >= 44 && F.w > 250, clash.length ? clash : { F, pause: g.pause });
    }
    // the hint button by touch, and the longest things it can say: on screen, over nothing but the top of the page
    await C.ev('window.__cc.manual(true), window.__cc.start(5), true'); await C.tap('#hintBtn'); const told = await C.until('!!window.__cc.hint.leg && window.__cc.hint.drawn', 30000); await C.shot(`touch-${at}-hint`);
    ok(`${at}: a tap on the hint button shows the next step`, told, await C.ev('window.__cc.hint'));
    const long = await C.ev(`(() => { const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, el = document.getElementById('hint'), out = []; for (const text of window.__cc.hintTexts) { window.__cc.hintSay(text); out.push({ text, box: r(el), pause: r(document.getElementById('pauseBtn')), ask: r(document.getElementById('hintBtn')), f: window.__cc.floor, pads: window.__cc.pads.map((z) => z.zone) }); } return out; })()`);
    await C.ev('window.__cc.hintSay(window.__cc.hintTexts.reduce((a, b) => (b.length > a.length ? b : a))), true'); await sleep(500); await C.shot(`touch-${at}-long`);
    const over = long.filter((q) => [q.pause, q.ask, ...q.pads, { x: q.f.x0, y: q.f.y0, w: q.f.x1 - q.f.x0, h: q.f.y1 - q.f.y0 }].some((b) => !apart(q.box, b)) || q.box.x < 0 || q.box.y < 0 || q.box.x + q.box.w > w);
    ok(`${at}: its longest texts cover neither the room, the sticks nor the buttons`, long.length > 4 && !over.length, over.slice(0, 2)); await C.ev('window.__cc.start(0), true');
    // four buttons and two sticks at once: a small room where each player has picked something up and stands beside a block
    const text = fs.readFileSync(page, 'utf8'), cut = text.indexOf('  // ---- the parts of a level that never change');
    served = text.slice(0, cut) + `  LEVELS.push(${JSON.stringify({ name: 'Four buttons', hint: '', lasers: [], map: ['3o.o4..', '1...2..', '.......', '......E'], foes: [{ x: 0, y: 2, go: '>>>>' }] })});\n` + text.slice(cut);
    await C.open(); await C.ev(`window.__cc.manual(true), window.__cc.start(${loadRules().LEVELS.length}), true`);
    { const q = await C.ev('window.__cc.pads'), c = q.map((z) => mid(z.stick)), up = c.map(([x, y], i) => [i + 1, x, y - 30]); await C.touch('touchStart', c.map(([x, y], i) => [i + 1, x, y])); await C.touch('touchMove', up); await C.step(12); await C.touch('touchEnd', []); await C.step(12); await C.shot(`touch-${at}-four`);
      const g = await C.ev(`(() => { const r = document.getElementById('pauseBtn').getBoundingClientRect(); return { f: window.__cc.floor, pads: window.__cc.pads, pause: { x: r.x, y: r.y, w: r.width, h: r.height } }; })()`), F = { x: g.f.x0, y: g.f.y0, w: g.f.x1 - g.f.x0, h: g.f.y1 - g.f.y0 };
      const four = g.pads.flatMap((z) => [z.grab, z.use]), all = [...four, ...g.pads.map((z) => z.stick), g.pause, F], clash = []; if (four.every(Boolean)) all.forEach((a, i) => all.slice(i + 1).forEach((b, j) => { if (!apart(a, b)) clash.push([i, i + 1 + j, a, b]); }));
      ok(`${at}: each player holding an item beside a block has GRAB and the item's button: four in all, on screen, at least 44 px, clear of the sticks, the room and each other`, four.every((b) => b && b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h && Math.min(b.w, b.h) >= 44) && !clash.length, { four, clash, S: (await C.state()).players });
      let used = [false, false]; for (const p of [0, 1]) { for (let i = 0; i < 60 && !used[p]; i++) { const S = await C.state(); if (four[p * 2 + 1] && S.players[p].item) { const F = S.foes[0], P = S.players[p], can = !F.how && (p ? Math.abs(F.i % 7 - P.x) + Math.abs(Math.floor(F.i / 7) - P.y) <= 2 : F.i % 7 === 0 && F.to === F.i); if (can && S.tick % 12 === 0) { await C.touch('touchStart', [[7, ...mid(four[p * 2 + 1])]]); await C.step(2); await C.touch('touchEnd', []); used[p] = !(await C.state()).players[p].item; } } await C.step(12 - (await C.state()).tick % 12); } }
      ok(`${at}: a tap on each item button traps the enemy with it`, used.every(Boolean), { used, S: await C.state() }); }
    served = null; await C.open(); await C.ev('window.__cc.manual(true), window.__cc.start(0), true');
    await C.tap('#pauseBtn'); ok(`${at}: a tap on pause opens the menu, with every button on screen`, await C.ev(`window.__cc.screen === 'pause' && ((all) => all.map((b) => b.id).join() === 'resumeBtn,againBtn,soundBtn,homeBtn' && all.every((b) => { const r = b.getBoundingClientRect(); return r.y >= 0 && r.x >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.height >= 44; }))([...document.querySelectorAll('#pause button')].filter((b) => b.getClientRects().length))`), null); await C.shot(`touch-${at}-pause`);
  }
  return out;
}

async function runTouchPlay(C) {
  const [out, ok] = checker(), mid = (b) => [b.x + b.w / 2, b.y + b.h / 2], V = [[0, -30], [30, 0], [0, 30], [-30, 0]];
  // each level to the end by touch: phones for some, tablets for others, both ways up
  const sizes = [[844, 390], [390, 844], [1024, 768], [667, 375], [820, 1180]];
  for (let n = 0; n < loadRules().LEVELS.length; n++) {
    const [w, h] = sizes[n % sizes.length], t0 = Date.now();
    await C.size(w, h, true); await C.open(); await C.ev(`window.__cc.manual(true), window.__cc.start(${n}), true`);
    const held = [false, false];
    let seen = null;
    const wrong = await play(C, n, async (s) => {
      if (s.use) { const u = (await C.ev('window.__cc.pads'))[s.p].use; if (!u) return; if (!seen) { seen = u; await C.shot(`touch-use-level-${n + 1}`); } await C.touch('touchStart', [[6, ...mid(u)]]); return; }
      if (s.grab && !held[s.p]) { const g = (await C.ev('window.__cc.pads'))[s.p].grab; if (!g) return; await C.touch('touchStart', [[5, ...mid(g)]]); await C.touch('touchEnd', []); held[s.p] = true; if (shots) await C.shot(`touch-grab-level-${n + 1}`); }
      const [x, y] = mid((await C.ev('window.__cc.pads'))[s.p].stick); await C.touch('touchStart', [[1, x, y]]); await C.touch('touchMove', [[1, x + V[s.dir][0], y + V[s.dir][1]]]);
    }, async (s, next) => {
      await C.touch('touchEnd', []); if (s.use) return;
      if (held[s.p] && !next?.grab) { const g = (await C.ev('window.__cc.pads'))[s.p].grab; if (g) { await C.touch('touchStart', [[5, ...mid(g)]]); await C.touch('touchEnd', []); } held[s.p] = false; }
    });
    ok(`level ${n + 1} by touch alone at ${w}x${h}: both players get out`, !wrong, wrong); console.log(`  ... level ${n + 1} at ${w}x${h}: ${wrong ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  return out;
}

// ---- saves: made by playing the page as it was before #429, never written by hand
const starred = `[...document.querySelectorAll('.lv')].map((b) => (b.disabled ? '-' : b.querySelector('svg') ? '*' : 'o')).join('')`, chosen = `[...document.querySelectorAll('.lv')].findIndex((b) => b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on'))`;
async function runSaves(C) {
  const [out, ok] = checker(), N = loadRules().LEVELS.length;
  await C.size(1280, 800);
  const names = loadRules().LEVELS.map((L) => L.name), at = (name) => names.indexOf(name), save = () => C.ev(`localStorage.getItem('${SAVE}')`);
  // what each level on the title looks like, by its name: '*' finished, 'o' open, '-' shut
  const stars = async () => Object.fromEntries(await C.ev(`[...document.querySelectorAll('.lv')].map((b) => [b.getAttribute('aria-label').replace(/^Level \\d+: /, ''), b.disabled ? '-' : b.querySelector('svg') ? '*' : 'o'])`));
  const old = async (rev, k) => { served = oldPage(rev); await C.open(); const have = Object.keys(await stars()); ok(`the page as it was with ${k} levels`, have.length === k, have); return have; };
  const through = async (have, list) => { for (const name of list) { await C.ev(`window.__cc.manual(true), window.__cc.start(${have.indexOf(name)}), true`); const wrong = await play(C, at(name), hit(C), lift(C), null, where); if (!ok(`the old page: "${name}" finished with real keys`, !wrong && await C.until('window.__cc.screen === "done"'), wrong)) return; } };
  // from the page that is open now to this one: nothing that was finished or open is lost, by name; then what the picker shows and has chosen, in its own order
  const over = async (what, want, next) => {
    const kept = await save(); await C.open(); const was = await stars(); served = null; await C.open(); const now = await stars(), row = await C.ev(starred);
    const lost = Object.keys(was).filter((k) => was[k] === '*' && now[k] !== '*' || was[k] === 'o' && now[k] === '-');
    ok(`${what}: every finished level is still finished and every open one still open, each under its own name`, !lost.length, { lost, was, now });
    ok(`${what}: the picker shows ${want} with level ${next + 1} chosen`, row === want && await C.ev(chosen) === next, [kept, row, await C.ev(chosen)]);
    ok(`${what}: opening it changes nothing in the save`, await save() === kept, [kept, await save()]);
  };
  const clean = () => C.ev(`localStorage.removeItem('${SAVE}'), true`), five = names.slice(0, 5);
  // the page with five levels, then the one with ten, then the one with fifteen, each going on with the save of the one before
  let have = await old(undefined, 5); await through(have, five.slice(0, 2)); await over('levels 1 and 2 finished on the page with five levels', '**o-------------', 2);
  have = await old(undefined, 5); await through(have, five.slice(2)); await over('all five finished on the page with five levels', '*****o---o------', 5);
  await C.shot('save-old'); await C.ev('window.__cc.manual(true), true'); await C.press('Enter'); ok('Enter starts level 6', await C.ev('window.__cc.screen === "play" && window.__cc.state.level === 5'), await C.ev('window.__cc.state.level'));
  have = await old(TEN, 10); await through(have, have.slice(5)); await over('all ten finished on the page with ten levels', '*****o*****o----', 5); await C.shot('save-ten');
  have = await old(FIFTEEN, 15); await through(have, have.slice(10)); await over('all fifteen finished on the page with fifteen levels', '*****o**********', 5); await C.shot('save-fifteen');
  // that save, used: the new level finished, and the save written twice more
  const finish = async (name) => { await C.ev(`window.__cc.manual(true), window.__cc.start(${at(name)}), true`); const wrong = await play(C, at(name), hit(C), lift(C)); ok(`"${name}" finished with real keys on top of the old save`, !wrong && await C.until('window.__cc.screen === "done"'), wrong); };
  await finish('Ice Friends'); await C.open(); ok('then all sixteen are finished', await C.ev(starred) === '*'.repeat(N), await C.ev(starred)); const all = await save();
  await finish('Hold the Door'); ok('writing it again changes nothing', await save() === all, [all, await save()]);
  // a page from before, still in the browser's cache, writes the same save: the one thing it can lose is the star of the level it doesn't know
  have = await old(FIFTEEN, 15); ok('the old page shows that save with all its own levels finished', Object.values(await stars()).every((q) => q === '*'), await stars()); await through(have, ['Hold the Door']); await over('after the old page has written over the new save', '*****o**********', 5);
  await finish('Ice Friends'); await C.open();
  served = withLevels(fs.readFileSync(page, 'utf8'), Math.max(15, N + 1)); await C.open(); ok('a level added at the end later on opens next', await C.ev(starred) === '*'.repeat(N) + 'o', await C.ev(starred));
  // only some finished on the page with fifteen levels: what was open there, stays open
  for (const [list, want, next] of [[['Slip and Slide'], 'o-----o--*o-----', 0], [['Upside Down'], 'o-------*oo-----', 0], [['Grand Tour'], 'o---------*o----', 0]]) {
    served = null; await C.open(); await clean(); have = await old(FIFTEEN, 15); await through(have, list); await over(`only ${list} finished on the page with fifteen levels`, want, next);
    await finish('Ice Friends'); await C.open(); const row = await C.ev(starred); ok('... and after the next level is finished here too, and the save written', row === [...want].map((c, n) => (n === 5 ? '*' : n === 6 && c === '-' ? 'o' : c)).join(''), [want, row]);
  }
  await clean(); await C.open(); await finish('Hold the Door'); await C.open(); ok('a new game opens level 2 after level 1, and no more', await C.ev(starred) === '*o'.padEnd(N, '-'), [await save(), await C.ev(starred)]);
  // broken and partial saves
  for (const [what, text, want] of [['not JSON', '{"done":[true', 'o'], ['nothing', 'null', 'o'], ['a list', '[true,true]', 'o'], ['done is a word', '{"done":"yes","keep":"yes"}', 'o'], ['done is short', '{"done":[true,true]}', '**o'], ['done holds other things', '{"done":[1,"true",null,true]}', 'o--*o'],
    ['keep is no list', '{"done":[true],"keep":7}', '*o'], ['keep holds other things', '{"done":[true],"keep":[1.5,-1,"5",null]}', '*o'], ['keep holds places nobody knows', '{"done":[true],"keep":[0,1,99]}', '*o'], ['keep is there and done is not', '{"keep":[5]}', 'o--------o'], ['a very long done', JSON.stringify({ done: Array(400).fill(true) }), '*'.repeat(N)]]) {
    await C.ev(`localStorage.setItem('${SAVE}', ${JSON.stringify(text)}), true`); await C.open(); const row = await C.ev(starred); await C.ev(`document.getElementById('playBtn').click(), true`);
    ok(`a broken save (${what}) opens with what can be read of it, and plays`, row === want.padEnd(N, '-') && await C.ev('window.__cc.screen') === 'play', row); }
  await clean(); await C.open();
  const more = Math.max(15, N + 1); served = withLevels(fs.readFileSync(page, 'utf8'), more); await C.open();
  for (const [w, h] of [...SIZES, [1280, 800]]) { await C.size(w, h, w !== 1280); await C.open(); const b = await C.ev(titleButtons); ok(`${w}x${h}: with ${more} levels every title button is on screen, at least 44 px, and clear of the others`, b.fits, b.all); await C.shot(`more-levels-${w}x${h}`); }
  served = null; return out;
}
const titleButtons = `(() => { const all = [...document.querySelectorAll('#title button')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect()); return { all: all.map((r) => [r.x, r.y, r.width, r.height].map(Math.round).join()),
  fits: all.every((r, i) => r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && Math.min(r.width, r.height) >= 44 && all.slice(i + 1).every((q) => r.right <= q.x + 0.5 || q.right <= r.x + 0.5 || r.bottom <= q.y + 0.5 || q.bottom <= r.y + 0.5)) }; })()`;

async function main() {
  const all = [], unfinished = [];
  const NODE = ['levels', 'cases', 'hints']; if (runs.some((r) => !NODE.includes(r))) await serve();
  for (const run of runs) {
    const job = { levels: runLevels, cases: runCases, hints: runHints, 'hint-button': runHintButton, saves: runSaves, keys: runKeys, focus: runFocus, touch: runTouch, 'touch-play': runTouchPlay }[run]; if (!job) { unfinished.push(run + ': unknown run'); continue; }
    const t0 = Date.now(); let timer, S = null;
    try {
      let res;
      if (NODE.includes(run)) res = await job();
      else {
        if (run !== 'focus' && run !== 'hint-button') for (let n = 0; n < loadRules().LEVELS.length; n++) await planFor(n);          // found before Chrome starts, so its time limit is only for playing
        S = launch(); const C = await connect(S);
        res = await Promise.race([job(C), new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS[run]} min: killed`)), RUN_TIMEOUT_MS[run] * 60000); })]);
        res.push({ name: run + ': no page errors', pass: C.errs.length === 0, got: C.errs.length ? C.errs.slice(0, 10) : undefined });
      }
      all.push(...res); const bad = res.filter((r) => !r.pass);
      console.log(`${run}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
      for (const r of res) if (r.pass) console.log('  ok   ' + r.name);
      for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1500));
    } catch (e) { unfinished.push(run + ': ' + (e?.message || e)); console.log(`${run}: did not finish: ${e?.stack || e}`); }
    finally { clearTimeout(timer); if (S) await kill(S); }
  }
  const failed = all.filter((r) => !r.pass);
  console.log(`${page}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}

let code = 2;
try { code = await main(); }
catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await kill(shared); closeServer(); }
process.exit(code);
