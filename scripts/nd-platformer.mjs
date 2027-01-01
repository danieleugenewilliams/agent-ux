#!/usr/bin/env node
// Neon Dash (#393): the Platformer level and the robot (Sprocket, the pogo robot).
//
// Node part (the game's own sim and solver, cut out of the page and run in node):
//   hold      - the robot's jump height grows with the hold, from a little hop on a tap up to a cap
//   levels    - the solver beats every level in the page, and no level's smallest timing window is under 100 ms (#396). A press
//               the solver can't time at all counts as 0. Ship steering has no window, so it isn't measured. A window is the
//               spread of press times, in 1/60 s decisions over the game's own 240 Hz steps, that survive the next 2.2 s.
//   platform  - Platformer's smallest window is at least 167 ms; a robot that only taps can't finish it (holding matters);
//               the menu demo's narrower search (the page's demoCap: 80 states a step, 160 with the robot) solves it too
//   kid       - a kid pilot survives each 8-beat section of Platformer at least 90% of the time (model below)
//   same      - against the base (default origin/main): every level the base has (at least four), matched by its place in the
//               list, has the same id, texts, end, coins, objects and portals, the same solver path and the same timing
//               windows, and Endless builds the same course for a few seeds. A level only this page has isn't compared. The
//               path and windows of a level with a ship are compared another way, as #396 changed what the solver finds
//               there: this page's run is replayed on the base's physics and on this page's, and every state must match.
//               (That covers the states the run passes through.)
// Browser part (the page served over http on 127.0.0.1; one headless Chrome per run: muted, never detached, killed with its
// profile deleted on every way out and killed if a run takes over 5 minutes):
//   next      - finishing Spider's Web shows NEXT LEVEL, and it starts Platformer
//   demo      - with Platformer picked, the menu demo solves it and plays it (Sprocket shows in THE FOUNDRY) to the finish
//   leak      - 30 restarts (the R key) of every level, a race and Endless leave the count of geometries on the GPU flat (#395)
// Endless part (#397: Endless has robot sections; `same`, above, compares its courses with a base from before that only up to
// their first robot portal):
//   courses   - on several seeds, 2000 beats each (past beat 1800, where the difficulty tops out): each portal cycle has a robot
//               section, it holds something a tap can't clear, and the solver plays the whole course, robot in each robot section and cube after
//               it. The solver gets no orbs, as their shields would carry it through a death; its run is then replayed on the
//               real course, orbs and all
//   windows   - the first and the last robot section of each seed, from the cube before it to the cube after it: no robot press
//               has a timing window under 100 ms
//   cube      - no cube jump a player has to make in Endless has under 100 ms to press it (#413): every pattern of the cube's
//               followed by every pattern, and every cube section of each seed. See requiredWindow: unlike `windows`, it
//               doesn't judge one run of the solver's, which may press a jump so late that the next one looks tight
//   portals   - in Chrome: a run through two full cycles of portals, restarted with the R key, draws every world, shows Sprocket
//               in THE FOUNDRY, and the counts of geometries, textures, programs, scene objects and JS heap don't pile up
//
// The kid pilot: for each jump, flip or teleport in the solver's run, the press lands around the middle of its timing window
// with a normal error (sd 30 ms, then 50 ms as a stress run). A robot jump that works at full height is held to the cap and
// let go up to 0.25 s late (a late reaction); otherwise the kid aims for the middle of the heights that work and misjudges it
// by up to +-0.9 blocks. After each action the solver flies on, so each action is judged on its own; a section's survival is
// the product of its actions'. The same model is run on First Steps and Crystal Flip to compare.
//
// Usage:
//   node scripts/nd-platformer.mjs                       # every part
//   node scripts/nd-platformer.mjs --part node|endless|browser   # one part
//   node scripts/nd-platformer.mjs --part endless --seeds 1,2   # Endless on other seeds
//   node scripts/nd-platformer.mjs path.html --base <git ref> --json
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const args = process.argv.slice(2);
let json = false, target = null, base = 'origin/main', seeds = null; const parts = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--part') parts.push(args[++i]);
  else if (args[i] === '--base') base = args[++i];
  else if (args[i] === '--seeds') seeds = args[++i].split(',').map(Number);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const doNode = !parts.length || parts.includes('node'), doBrowser = !parts.length || parts.includes('browser'), doEndless = !parts.length || parts.includes('endless');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'neon-dash.html'));
const all = [], unfinished = [];
const log = (...a) => { if (!json) console.log(...a); };
const check = (name, pass, got) => { all.push({ name, pass: !!pass, got: pass ? undefined : got }); log(`  ${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : '\n       ' + JSON.stringify(got)?.slice(0, 1500)}`); return !!pass; };

// ============================================================== node part
// The sim and solver: from `const BPM` to `const lerp`, and from `class Level` to the Rendering banner.
function loadGame(html, name) {
  const a = html.indexOf('const BPM'), b = html.indexOf('\n', html.indexOf('const lerp', a));
  const c = html.indexOf('class Level'), d = html.lastIndexOf('// =====', html.indexOf('// Rendering', c));
  if (a < 0 || b < 0 || c < 0 || d < 0) throw new Error('could not find the sim and solver in ' + name);
  const dc = html.match(/\nconst demoCap = .*\n/);   // the menu demo's search size (the page's own line; none before #393)
  const src = html.slice(a, b) + '\n' + html.slice(c, d) + (dc ? dc[0] : '\nconst demoCap = () => 80;\n') + `
;globalThis.__G = { demoCap, TPB, SIM_HZ, DT, JUMP_H, MODES, LEVELS, Level, Endless, SPEED, newSim, simKey, advance, search, searchGen, solve, STEPS_PER_DECISION,
  robot: typeof ROBOT_V === 'undefined' ? null : { ROBOT_V, ROBOT_HOP_H, ROBOT_BOOST_T, ROBOT_MAX_H } };`;
  const ctx = vm.createContext({ performance, Math, Map, Set, JSON, console });
  vm.runInContext(src, ctx, { filename: name });
  return ctx.__G;
}
function replay(g, lv, p) {
  const st = [g.newSim(lv)]; st[0].ev = null;
  for (let i = 0; i < p.length; i++) st.push(g.advance(st[i], p[i], lv));
  return st;
}
const dec = g => g.STEPS_PER_DECISION * g.DT;
function holdTable(g, maxH = 14) {
  const lv = new g.Level('t', 't', '', ''); lv.portal(0, 'robot'); lv.finish(200);
  const out = [];
  for (let h = 1; h <= maxH; h++) {
    let s = g.newSim(lv); s.ev = null; s = g.advance(s, false, lv);
    const y0 = s.y; let top = s.y;
    for (let i = 0; i < 400; i++) { s = g.advance(s, i < h, lv); top = Math.max(top, s.y); if (i >= h && s.ground) break; }
    out.push({ h, ms: Math.round(h * dec(g) * 1000), rise: +(top - y0).toFixed(2) });
  }
  return out;
}
// a search where the robot may only tap: one decision held, never longer
function tapOnly(g, lv, cap = 500) {
  let front = [g.newSim(lv)]; front[0].ev = null; let far = 0;
  while (front.length) {
    const next = new Map();
    for (const s of front) for (const c of [false, true]) {
      if (c && s.mode === 4 && s.hold) continue;
      const n = g.advance(s, c, lv); if (n.dead) continue; if (n.done) return { ok: true, far: n.x };
      const k = g.simKey(n); if (!next.has(k)) next.set(k, n);
    }
    front = [...next.values()]; if (front.length) far = Math.max(far, front[0].x);
    if (front.length > cap) { front.sort((u, v) => u.y - v.y); const st = front.length / cap; front = Array.from({ length: cap }, (_, i) => front[Math.floor(i * st)]); }
  }
  return { ok: false, far };
}
function normCdf(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
function kidPilot(g, lv, p, windows, st, { sdMs = 30, react = 0.25, misjudge = 0.9 } = {}) {
  const D = dec(g), H = Math.round(1.6 * g.SIM_HZ), BOOST_D = g.robot ? Math.ceil(g.robot.ROBOT_BOOST_T / D) : 0;
  const acts = []; let wi = 0, prev = -1;
  for (let j = 0; j < p.length; j++) {
    if (st[j + 1].jumps === st[j].jumps) continue;
    const m = st[j].mode;
    const a = m === 4 ? Math.min(j, Math.max(prev + 1 + BOOST_D, j - 20)) : Math.max(prev + 1, j - 20); prev = j;
    if (m === 1) continue;
    const w = windows[wi++], beat = +(st[j].x / g.TPB).toFixed(2);
    if (!w || !w.ms) { acts.push({ beat, mode: g.MODES[m], p: 0 }); continue; }
    const c = (w.early + w.late) / 2, sd = sdMs / 1000 / D, pd = new Map();
    for (let d = Math.floor(c - 4 * sd); d <= Math.ceil(c + 4 * sd); d++) pd.set(d, normCdf((d + 0.5 - c) / sd) - normCdf((d - 0.5 - c) / sd));
    const memo = new Map();
    const run = (d, h) => {
      const key = d + ',' + h; if (memo.has(key)) return memo.get(key);
      const k = j + d; let r = false;
      if (k >= a && k < p.length) {
        let s = st[a], dead = false;
        for (let i = a; i < k && !dead; i++) { s = g.advance(s, false, lv); dead = s.dead; }
        if (!dead) {
          const before = s.jumps;
          if (m === 4) {
            for (let i = 0; i < h && !dead; i++) { s = g.advance(s, true, lv); dead = s.dead; }
            if (!dead && s.jumps > before) { s = g.advance(s, false, lv); r = !s.dead && (s.done || g.search(lv, s, s.step + H, 200).ok); }
          } else {
            s = g.advance(s, true, lv);
            if (!s.dead && s.jumps === before) s = g.advance(s, false, lv);
            r = !s.dead && s.jumps > before && g.search(lv, s, s.step + H, 60).ok;
          }
        }
      }
      memo.set(key, r); return r;
    };
    let pr = 0, intent = 'press';
    if (m === 4) {
      const dc = Math.round(c), okH = [], hp = new Map();
      for (let h = 1; h <= BOOST_D + 2; h++) if (run(dc, h)) okH.push(h);
      if (okH.includes(BOOST_D + 2)) {
        intent = 'full'; const n = Math.round(react / D); for (let i = 0; i <= n; i++) hp.set(BOOST_D + i, 1 / (n + 1));
      } else if (okH.length) {
        const { ROBOT_V, ROBOT_HOP_H, ROBOT_BOOST_T } = g.robot, rise = h => ROBOT_HOP_H + ROBOT_V * Math.min(h * D, ROBOT_BOOST_T);
        const mid = (rise(okH[0]) + rise(okH[okH.length - 1])) / 2; intent = 'aim ' + mid.toFixed(1);
        const N = 36; for (let i = 0; i < N; i++) { const want = mid - misjudge + 2 * misjudge * (i + 0.5) / N, h = Math.max(1, Math.round((want - ROBOT_HOP_H) / ROBOT_V / D)); hp.set(h, (hp.get(h) || 0) + 1 / N); }
      } else intent = 'none';
      for (const [d, q] of pd) for (const [h, r] of hp) if (q * r > 1e-4) pr += q * r * (run(d, h) ? 1 : 0);
    } else for (const [d, q] of pd) if (q > 1e-4) pr += q * (run(d, 1) ? 1 : 0);
    acts.push({ beat, mode: g.MODES[m], p: +pr.toFixed(3), intent });
  }
  const sec = new Map();
  for (const x of acts) { const k = Math.floor(x.beat / 8) * 8; sec.set(k, (sec.get(k) ?? 1) * x.p); }
  return { acts, sections: [...sec].map(([b, q]) => ({ beats: `${b}-${b + 8}`, p: +q.toFixed(3) })) };
}
const MIN_WINDOW_MS = 100;   // Daniel's floor for every level (#396)
const minWin = w => { const v = w.filter(x => x.mode !== 'ship'); return v.length ? Math.min(...v.map(x => x.ms)) : null; };

async function nodePart() {
  log('node: the sim and solver');
  const t0 = Date.now();
  const g = loadGame(fs.readFileSync(page, 'utf8'), page);
  const R = g.robot;
  if (!check('the page has the robot constants', !!R, null)) return;
  // hold
  const tab = holdTable(g);
  log('    hold (ms -> rise, blocks): ' + tab.map(r => `${r.ms}->${r.rise}`).join('  '));
  const rises = tab.map(r => r.rise), cap = Math.ceil(R.ROBOT_BOOST_T / dec(g));
  check(`a tap is a little hop (${rises[0]} blocks, under the cube's ${g.JUMP_H}); a full hold tops out at ${Math.max(...rises)} blocks (cap at ${tab[cap - 1].ms} ms)`,
    rises[0] > 1 && rises[0] < g.JUMP_H && Math.max(...rises) > 3.4 && Math.max(...rises) < 3.8, tab);
  check('the height grows with the hold, then stops growing at the cap', rises.every((r, i) => i === 0 || r >= rises[i - 1]) && rises[cap] === rises[tab.length - 1] && rises[cap - 2] < rises[cap - 1], rises);
  // levels
  const ids = g.LEVELS.map(l => l.id);
  check(`Platformer is the fifth level, after Spider's Web: ${ids.join(', ')}`, ids[3] === 'web' && ids[4] === 'platformer' && g.LEVELS[4].name === 'Platformer', ids);
  const sol = {};
  for (const lv of g.LEVELS) {
    const r = sol[lv.id] = g.solve(lv, { windows: true });
    const w = r.windows || [], mn = minWin(w), at = w.filter(x => x.mode !== 'ship' && x.ms === mn).map(x => `beat ${x.beat} ${x.mode}`);
    check(`the solver beats ${lv.name}: smallest window ${mn} ms (${at.slice(0, 3).join(', ')}${at.length > 3 ? ', ...' : ''}); ${w.length} actions; ${(r.ms / 1000).toFixed(0)} s`, r.ok && r.far >= lv.end, { far: r.far, end: lv.end });
    check(`${lv.name}: no timing window under ${MIN_WINDOW_MS} ms (smallest ${mn} ms)`, mn !== null && mn >= MIN_WINDOW_MS, w.filter(x => x.mode !== 'ship' && !(x.ms >= MIN_WINDOW_MS)));
  }
  // platform
  const P = g.LEVELS[4], pw = sol.platformer.windows || [];
  log('    Platformer windows: ' + pw.map(x => `${x.beat}${x.mode[0]}:${x.ms}`).join(' '));
  check(`Platformer's smallest window is at least 167 ms (${minWin(pw)} ms; robot jumps ${Math.min(...pw.filter(x => x.mode === 'robot').map(x => x.ms))} ms and up)`, minWin(pw) >= 167, pw);
  check(`Platformer has robot jumps (${pw.filter(x => x.mode === 'robot').length}) and cube jumps (${pw.filter(x => x.mode === 'cube').length})`, pw.filter(x => x.mode === 'robot').length >= 6 && pw.some(x => x.mode === 'cube'), pw);
  const st = replay(g, P, sol.platformer.path);
  const longest = (() => { let best = 0, run = 0; for (let i = 0; i < st.length - 1; i++) { if (st[i].mode === 4 && sol.platformer.path[i]) best = Math.max(best, ++run); else run = 0; } return best; })();
  check(`the solver's run holds a robot jump ${Math.round(longest * dec(g) * 1000)} ms at the longest (more than a tap)`, longest >= 6, longest);
  const tap = tapOnly(g, P);
  check(`a robot that only taps can't finish Platformer (it gets to beat ${(tap.far / g.TPB).toFixed(1)} of ${P.end / g.TPB})`, !tap.ok, tap);
  check(`the menu demo's search keeps 80 states a step on the first four levels, as before`, g.LEVELS.slice(0, 4).every(l => g.demoCap(l) === 80), g.LEVELS.map(l => g.demoCap(l)));
  let demo; const dcap = g.demoCap(P); { const s0 = g.newSim(P); s0.ev = null; const it = g.searchGen(P, s0, Infinity, dcap); let r; while (!(r = it.next()).done); demo = r.value; }
  check(`the menu demo's search (${dcap} states a step) solves Platformer (${demo.path.length} decisions)`, demo.ok, { far: demo.far });
  // kid
  for (const sdMs of [30, 50]) {
    for (const id of ['steps', 'crystal', 'platformer']) {
      const lv = g.LEVELS.find(l => l.id === id), r = sol[id], k = kidPilot(g, lv, r.path, r.windows, replay(g, lv, r.path), { sdMs });
      const worst = Math.min(...k.sections.map(x => x.p));
      const line = `kid pilot (press sd ${sdMs} ms) on ${lv.name}: worst section ${worst} (${k.sections.map(x => `${x.beats}:${x.p}`).join(' ')})`;
      if (id === 'platformer' && sdMs === 30) {
        check(line + '; at least 0.9 in every section', worst >= 0.9, k.acts.filter(a => a.p < 0.97));
        log('    robot holds: ' + k.acts.filter(a => a.mode === 'robot').map(a => `${a.beat}:${a.intent}:${a.p}`).join(' '));
      } else log('    (compare) ' + line);
    }
  }
  // same
  let old = null;
  try { old = execFileSync('git', ['-C', repo, 'show', base + ':neon-dash.html'], { encoding: 'utf8', maxBuffer: 1 << 26 }); } catch (e) { check(`read neon-dash.html at ${base}`, false, String(e.message).slice(0, 200)); }
  if (old) {
    const g0 = loadGame(old, base + ':neon-dash.html');
    check(`${base} has at least the first four levels`, g0.LEVELS.length >= 4, g0.LEVELS.map(l => l.id));
    const strip = l => JSON.stringify({ id: l.id, name: l.name, diff: l.diff, desc: l.desc, end: l.end, coins: l.coins, objs: l.objs, portals: l.portals });
    for (let i = 0; i < g0.LEVELS.length; i++) {
      const a = g0.LEVELS[i], b = g.LEVELS[i];
      check(`${a.name}: the same level as ${base}`, strip(a) === strip(b), a.id + ' vs ' + b.id);
      const r1 = sol[b.id];
      if (a.portals.some(p => g0.MODES[p.m] === 'ship')) {
        const s0 = replay(g0, a, r1.path), s1 = replay(g, b, r1.path), at = s0.findIndex((s, k) => JSON.stringify(s) !== JSON.stringify(s1[k]));
        check(`${a.name}: this page's run replays the same, state by state, on ${base}'s physics (${r1.path.length} decisions)`, r1.ok && at < 0,
          { solved: r1.ok, firstDifference: at < 0 ? null : { decision: at, beat: +(s1[at].x / g.TPB).toFixed(2), base: s0[at], now: s1[at] } });
        continue;
      }
      const r0 = g0.solve(a, { windows: true });
      check(`${a.name}: the same solver path and timing windows as ${base}`, JSON.stringify(r0.path) === JSON.stringify(r1.path) && JSON.stringify(r0.windows) === JSON.stringify(r1.windows), { base: r0.windows?.length, now: r1.windows?.length });
    }
    for (const seed of [1, 42, 393, 123456789]) {
      const e0 = new g0.Endless(seed), e1 = new g.Endless(seed); e0.ensure(3000); e1.ensure(3000);
      // a base from before #397 has no robot in Endless: there the courses part at the first robot portal
      const isRobot = p => g.MODES[p.m] === 'robot', to = e0.portals.some(isRobot) ? Infinity : e1.portals.find(isRobot)?.x ?? Infinity, upTo = e => JSON.stringify(e.objs.filter(o => o.x < to));
      check(`Endless seed ${seed}: the same course as ${base}${to < Infinity ? ` up to its first robot portal, at beat ${to / g.TPB}` : ''} (${e1.objs.filter(o => o.x < to).length} objects)`, upTo(e0) === upTo(e1), null);
    }
  }
  log(`  node part: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// ============================================================== endless part
const E_SEEDS = seeds ?? [1, 42, 393, 2024, 123456789], E_BEATS = 2000, E_MIN_MS = 100, E_PORTAL_SEED = 42;
const stepAt = (g, beat) => Math.ceil(beat * g.TPB / g.SPEED * g.SIM_HZ);
// An Endless course with its orbs left out (the obstacles and the random draws stay the same).
function noOrbs(g, seed, beats) { const e = new g.Endless(seed); e.orb = () => null; e.ensure(beats * g.TPB); return e; }
const robotSections = (g, e, beats) => e.portals.flatMap((p, i) => g.MODES[p.m] === 'robot' && p.x < beats * g.TPB ? [{ from: p.x / g.TPB, next: e.portals[i + 1], to: e.portals[i + 1]?.x / g.TPB }] : []);
// Solve a course in legs that end a beat past each portal into or out of the robot: the robot's holds need a wider search.
function solveCourse(g, e, beats) {
  const cuts = []; for (const s of robotSections(g, e, beats)) cuts.push([s.from + 1, 160], [s.to + 1, 500]);
  const legs = [...cuts.filter(c => c[0] < beats), [beats, cuts.find(c => c[0] >= beats)?.[1] ?? 160]];
  let s = g.newSim(e), out = []; s.ev = null;
  for (const [to, cap] of legs) {
    const r = g.search(e, s, stepAt(g, to), cap); if (!r.ok) return { ok: false, path: out, beat: +(r.far / g.TPB).toFixed(1) };
    for (const c of r.path) { s = g.advance(s, c, e); out.push(c); }
  }
  return { ok: true, path: out, beat: +(s.x / g.TPB).toFixed(1) };
}
// One robot section as a level of its own: from after the last obstacle that starts over 6 beats before it, to 8 beats past it.
function sectionLevel(g, e, sec) {
  const a = Math.floor(sec.from) - 6, x0 = a * g.TPB, x1 = (sec.to + 8) * g.TPB, lv = new g.Level('section', `robot section at beat ${sec.from}`, '', '');
  for (const o of e.objs) {
    if (o.x < x0 + 2 || o.x >= x1 || o.t === 'coin') continue;
    if (o.t === 'portal') lv.portal((o.x - x0) / g.TPB, g.MODES[o.m]); else lv.add({ ...o, x: o.x - x0 });
  }
  return { lv: lv.finish(sec.to + 8 - a), from: sec.from - a, to: sec.to - a };
}
// Two robot patterns back to back at full difficulty (d = 1), picked by their draw in robotChunk, as a level of their own.
const PATTERNS = { hops: 0.1, tower: 0.3, wide: 0.5, stairs: 0.7, pit: 0.8, beam: 0.95 };
function pairLevel(g, A, B) {
  const e = new g.Endless(1); let b = 9; e.robotN = 5; e.portal(6, 'robot');
  for (const k of [A, B]) { let first = true; e.r = () => first ? (first = false, PATTERNS[k]) : 0.99; b += e.robotChunk(b, 1); }   // (0.99: no coins)
  e.portal(b + 1, 'cube'); e.run(b + 4, 's.'); e.finish(b + 10); e.endless = false; return e;
}
// The smallest timing window a player needs in a stretch of cube, in ms (333 at most, and 0 if it can't be passed): the largest T
// for which someone who taps anywhere in spans T long still gets through. From each state the player waits, or picks T
// decisions in a row to tap in, each of which must jump and leave a state that T still gets through. So a jump nobody needs
// costs nothing, and a jump can't look wide by needing a perfect one before it. A tap is one decision long and counts up to
// 90 ms before landing, as in the game. Nothing is rounded or dropped: every state the cube can be in is kept.
const TOP_W = 20;
function requiredWindow(g, lv, fromBeat, toBeat) {
  const end = toBeat * g.TPB, DEAD = { dead: true }, s0 = g.newSim(lv); s0.ev = null;
  while (s0.x < fromBeat * g.TPB) { for (let i = 0; i < g.STEPS_PER_DECISION; i++) s0.x += g.SPEED * g.DT; s0.step += g.STEPS_PER_DECISION; }   // on the floor, in step with a real run
  s0.pi = lv.portals.filter(p => p.x <= s0.x).length;
  const key = s => `${s.y}|${s.vy}|${+s.ground}${+s.hold}|${s.buf > 0 ? s.buf.toFixed(4) : 0}|${s.padCd > 0 ? s.padCd.toFixed(4) : 0}`;
  const layers = [[{ s: s0 }]];
  for (let L = layers[0]; L.length && L[0].s.x < end; layers.push(L)) {
    const next = new Map(), go = (s, held) => {
      const n = g.advance(s, held, lv); if (n.dead) return [DEAD, false];
      const k = key(n); let c = next.get(k); if (!c) next.set(k, c = { s: n }); return [c, n.jumps > s.jumps];
    };
    for (const q of L) { [q.wait, q.waitJ] = go(q.s, false); if (!q.s.hold) [q.tap, q.tapJ] = go(q.s, true); }
    L = [...next.values()];
  }
  for (const q of layers.pop()) q.w = TOP_W;
  const tapped = q => {   // what a tap here is good for: 0 if it dies or never jumps
    if (q.tap.dead) return 0;
    let j = q.tapJ; for (let r = q.tap; !j && !r.dead && r.wait && r.s.buf > 0; r = r.wait) j = r.waitJ;
    return j ? q.tap.w : 0;
  };
  for (let L; (L = layers.pop());) for (const q of L) {
    q.w = q.wait.dead ? 0 : q.wait.w;
    for (let T = 1, least = TOP_W, r = q; T <= TOP_W && !r.dead && r.tap; T++, r = r.wait) { least = Math.min(least, tapped(r)); if (least < T) break; q.w = Math.max(q.w, T); }
    if (q.s === s0) return Math.round(q.w * dec(g) * 1000);
  }
}
// Every cube pattern Endless draws at any difficulty, taken from the page's own chunk(): its objects from beat 0, and its length.
function cubePatterns(g) {
  const found = new Map();
  for (const b of [100, 300, 600, 1000, 1800]) for (let pick = 0.005; pick < 1; pick += 0.01) {
    const e = new g.Endless(1); let first = true; e.cursor = b; e.nextOrange = e.nextGreen = Infinity; e.r = () => first ? (first = false, pick) : 0.99; e.chunk();
    const objs = e.objs.filter(o => o.t !== 'coin').map(o => ({ ...o, x: o.x - b * g.TPB })), len = e.cursor - b, k = JSON.stringify([len, objs]);
    const n = t => objs.filter(o => o.t === t).length, name = [[n('spike'), 'spike'], [n('block'), 'block'], [n('pad'), 'pad']].filter(x => x[0]).map(x => x.join(' ')).join(' + ') + ` in ${len} beats`;
    if (!found.has(k)) found.set(k, { name, len, objs });
  }
  return [...found.values()];
}
// Cube patterns back to back as a level of their own, and the smallest window they need.
function patternsWindow(g, list, at = 8) {
  const lv = new g.Level('cube', 'cube patterns', '', ''); let b = at;
  for (const p of list) { for (const o of p.objs) lv.add({ ...o, x: o.x + b * g.TPB }); b += p.len; }
  lv.portal(b + 1, 'ship'); return requiredWindow(g, lv, at - 1.5, b + 1);
}
// The cube's sections in an Endless course: from when it is back on the floor after a portal (or the start) to the next portal.
const cubeSections = (g, e, beats) => [{ x: 0, m: 0 }, ...e.portals].flatMap((p, i) => g.MODES[p.m] === 'cube' && e.portals[i] && e.portals[i].x < beats * g.TPB ? [{ from: p.x / g.TPB + 1.5, to: e.portals[i].x / g.TPB }] : []);
function cubeChecks(g) {
  // A window can be a decision narrower at another start, as a beat isn't a whole number of decisions (13 beats are): a pair
  // within two decisions of the floor is tried from all 13.
  const pairWindow = (a, b) => { let ms = patternsWindow(g, [a, b]); if (ms < E_MIN_MS + 35) for (let k = 1; k < 13; k++) ms = Math.min(ms, patternsWindow(g, [a, b], 8 + k)); return ms; };
  const t0 = Date.now(), P = cubePatterns(g), pairs = P.flatMap(a => P.map(b => ({ name: `${a.name}, then ${b.name}`, ms: pairWindow(a, b) }))), least = Math.min(...pairs.map(p => p.ms));
  check(`the cube's ${P.length} patterns, each followed by each (${pairs.length} pairs): smallest window a player needs ${least} ms (${pairs.find(p => p.ms === least).name}), at least ${E_MIN_MS}`, P.length >= 9 && least >= E_MIN_MS, { patterns: P.map(p => p.name), tight: pairs.filter(p => p.ms < E_MIN_MS) });
  const row = { len: 2, objs: [0.5, 1.5, 2.5].map(x => ({ t: 'spike', x, y: 0, f: false, w: 1 })) }, tight = patternsWindow(g, [row]);
  check(`the same measure finds a row of three spikes too tight (${tight} ms)`, tight > 0 && tight < E_MIN_MS, tight);
  for (const seed of E_SEEDS) {
    const e = noOrbs(g, seed, E_BEATS + 200), secs = cubeSections(g, e, E_BEATS).map(q => ({ ...q, ms: requiredWindow(g, e, q.from, q.to) })), mn = Math.min(...secs.map(q => q.ms));
    check(`seed ${seed}: ${secs.length} cube sections, smallest window a player needs ${mn} ms (the section at beat ${secs.find(q => q.ms === mn)?.from}), at least ${E_MIN_MS}`, secs.length >= 20 && mn >= E_MIN_MS, secs.filter(q => q.ms < E_MIN_MS));
  }
  log(`    cube checks: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
let portalPath = null;   // for the browser: a run through two cycles of portals
function endlessPart() {
  log('endless: robot sections');
  const t0 = Date.now(), g = loadGame(fs.readFileSync(page, 'utf8'), page), smallest = [];
  for (const seed of E_SEEDS) {
    const e = noOrbs(g, seed, E_BEATS + 200), secs = robotSections(g, e, E_BEATS), modes = e.portals.filter(p => p.x < E_BEATS * g.TPB).map(p => g.MODES[p.m]);
    const others = modes.filter(m => m !== 'cube' && m !== 'robot').length;
    if (!check(`seed ${seed}: ${secs.length} robot sections in ${E_BEATS} beats (${modes.length} portals), the first at beat ${secs[0]?.from}, one for every three of the other worlds`,
      secs.length >= 5 && Math.abs(others / 3 - secs.length) <= 1, modes)) continue;
    check(`seed ${seed}: every robot section is followed by a cube portal, ${Math.min(...secs.map(s => s.to - s.from))}-${Math.max(...secs.map(s => s.to - s.from))} beats on`,
      secs.every(s => s.next && g.MODES[s.next.m] === 'cube' && s.to - s.from >= 20 && s.to - s.from <= 48), secs);
    const r = solveCourse(g, e, E_BEATS);
    // the same presses on the real course
    const real = new g.Endless(seed); let s = g.newSim(real); s.ev = null; const seen = new Map(), wrong = [];
    for (const c of r.path) {
      real.ensure(s.x); s = g.advance(s, c, real); if (s.dead) break;
      const b = s.x / g.TPB, want = g.MODES[real.modeAt(s.x)], m = g.MODES[s.mode]; if (m !== want) wrong.push([+b.toFixed(1), m, want]);
      if (m === 'robot') { const k = secs.findIndex(q => b >= q.from && b < q.to); seen.set(k, (seen.get(k) || 0) + 1); }
    }
    const entered = secs.filter((q, i) => seen.get(i)).length, inside = secs.filter(q => q.from < E_BEATS).length;
    check(`seed ${seed}: the solver plays ${E_BEATS} beats with no orbs (beat ${r.beat}), and the same run survives the real course; ${entered} of ${inside} robot sections played as the robot and left as the cube`,
      r.ok && !s.dead && !wrong.length && entered === inside && !seen.has(-1), { ...r, path: r.path.length, dead: s.dead, wrong: wrong.slice(0, 5) });
    const full = secs.filter(q => q.to + 8 < E_BEATS);
    const tapped = full.filter(q => tapOnly(g, sectionLevel(g, e, q).lv, 160).ok);
    check(`seed ${seed}: a robot that only taps can't get through any of its ${full.length} full robot sections`, full.length && !tapped.length, tapped.map(q => q.from));
    for (const q of [full[0], full[full.length - 1]]) {
      const { lv, from } = sectionLevel(g, e, q), w = g.solve(lv, { windows: true });
      const rw = (w.windows || []).filter(x => x.mode === 'robot'), mn = rw.length ? Math.min(...rw.map(x => x.ms)) : null, at = rw.find(x => x.ms === mn);
      if (mn !== null) smallest.push(mn);
      check(`seed ${seed}, the robot section at beat ${q.from}: ${rw.length} presses, smallest window ${mn} ms (beat ${at && +(at.beat - from + q.from).toFixed(2)}), at least ${E_MIN_MS}`, w.ok && mn !== null && mn >= E_MIN_MS, { ok: w.ok, far: w.far, rw });
    }
  }
  // the pit ends on the tallest tower, and a jump off its top lands late: whatever comes next must leave room for it
  if (typeof g.Endless.prototype.robotChunk === 'function') for (const k of Object.keys(PATTERNS)) {
    const w = g.solve(pairLevel(g, 'pit', k), { windows: true }), ms = (w.windows || []).filter(x => x.mode === 'robot').map(x => x.ms), mn = ms.length ? Math.min(...ms) : null;
    check(`the pit, then ${k}, at full difficulty: smallest window ${mn} ms, at least ${E_MIN_MS}`, w.ok && mn !== null && mn >= E_MIN_MS, w.windows);
  }
  log(`    smallest robot window ${Math.min(...smallest)} ms`);
  cubeChecks(g);
  const e = noOrbs(g, E_PORTAL_SEED, 700), secs = robotSections(g, e, 700);
  if (secs.length >= 2) { const r = solveCourse(g, e, secs[1].to + 4); if (r.ok) portalPath = { seed: E_PORTAL_SEED, path: r.path, portals: e.portals.filter(p => p.x <= secs[1].to * g.TPB).map(p => p.x), modes: e.portals.filter(p => p.x <= secs[1].to * g.TPB).map(p => p.m), half: e.portals.findIndex(p => p.x === secs[0].next.x) }; }
  check(`a run through two cycles of portals for the browser (${portalPath?.portals.length} portals, seed ${E_PORTAL_SEED})`, !!portalPath, secs);
  log(`  endless part: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// ============================================================== browser part
let server = null, baseUrl = null;
async function serve() {
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = u === '/neon-dash.html' ? page : path.join(repo, path.normalize(u).replace(/^(\.\.[/\\])+/, ''));
    if (!f.startsWith(repo) && f !== page) f = null;
    let body = null; try { body = f && fs.readFileSync(f); } catch { body = null; }
    if (!body) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let shared = null;
function launch(bin) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'nd-platformer-'));
  const chrome = spawn(bin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,720', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });   // not detached: it dies with us
  chrome.on('error', () => {});
  const S = shared = { chrome, prof, exited: false, ws: null, cleaned: false, bin };
  chrome.on('exit', () => { S.exited = true; });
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
const HARD_TIMEOUT_MS = 60 * 60 * 1000;   // node and endless take about 20 minutes each on a busy machine
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => { closeServer(); process.exit(2); }); }, HARD_TIMEOUT_MS).unref();

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + S.bin + ')');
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
  C.open = async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl + 'neon-dash.html' });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__nd && window.__nd.Game.state === "menu"').catch(() => false)) return; }
    throw new Error('page did not load window.__nd to the menu');
  };
  return C;
}

// next: finish Spider's Web, press NEXT LEVEL, land in Platformer
async function runNext(C) {
  await C.open();
  let r = await C.ev(`(() => { const N = window.__nd; N.manual(true); N.Game.sel = 3; N.autoplay(3);
    const lv = N.Game.run.lv; N.goto(lv.end); return { id: lv.id, st: N.state().players[0] }; })()`);
  check(`the solver plays Spider's Web to the finish (${r.id}, done ${r.st.done}, dead ${r.st.dead})`, r.id === 'web' && r.st.done && !r.st.dead, r);
  r = await C.ev(`(() => { const N = window.__nd; let n = 0; while (N.Game.state !== 'results' && n < 600) { N.update(1 / 60); n++; }
    const b = document.querySelector('#results [data-act=next]'); return { state: N.Game.state, frames: n, next: !!b, label: b && b.textContent }; })()`);
  check(`the results screen shows NEXT LEVEL (state ${r.state} after ${r.frames} frames)`, r.state === 'results' && r.next && r.label === 'NEXT LEVEL', r);
  r = await C.ev(`(() => { const N = window.__nd; document.querySelector('#results [data-act=next]').click(); N.step(5);
    return { state: N.Game.state, sel: N.Game.sel, id: N.Game.run && N.Game.run.lv.id, name: N.Game.run && N.Game.run.lv.name, kind: N.Game.run && N.Game.run.kind }; })()`);
  check(`NEXT LEVEL starts ${r.name} (level ${r.sel}, ${r.kind}, state ${r.state})`, r.id === 'platformer' && r.name === 'Platformer' && r.sel === 4 && r.kind === 'level' && r.state === 'play', r);
  // and a played run through the robot section renders: Sprocket shows, the world turns to THE FOUNDRY
  r = await C.ev(`(() => { const N = window.__nd; N.autoplay(4); N.goto(27 * 4); N.frames(30);
    const p = N.Game.players[0], v = N.Game.views[0]; return { mode: N.state().players[0].mode, world: v.world, name: N.WORLDS[v.world].name, robot: p.vis.robot.visible, cube: p.vis.cube.visible, w: v.w.map(x => +x.toFixed(2)) }; })()`);
  check(`after the orange portal: robot mode, ${r.name}, Sprocket shows (world weights ${r.w.join(',')})`, r.mode === 'robot' && r.world === 4 && r.name === 'THE FOUNDRY' && r.robot && !r.cube, r);
}
// demo: the menu demo solves and plays Platformer
async function runDemo(C) {
  await C.open();
  let r = await C.ev(`(async () => { const N = window.__nd; N.manual(true); N.Game.sel = 4; N.menu(); const t0 = performance.now(); let n = 0;
    while (N.solveSlice() && performance.now() - t0 < 120000) { n++; if (n % 50 === 0) await new Promise(r => setTimeout(r, 0)); }
    const run = N.Game.run; return { state: N.Game.state, solving: !!N.Game.solving, has: !!N.Game.demoPaths.platformer, len: (N.Game.demoPaths.platformer || []).length, kind: run && run.kind, id: run && run.lv.id, idle: run && !!run.idle, ms: Math.round(performance.now() - t0) }; })()`);
  check(`the menu demo solves Platformer (${r.len} decisions in ${(r.ms / 1000).toFixed(1)} s) and plays it (${r.kind} ${r.id}, idle ${r.idle})`, r.state === 'menu' && !r.solving && r.has && r.kind === 'demo' && r.id === 'platformer' && !r.idle, r);
  r = await C.ev(`(() => { const N = window.__nd; const lv = N.Game.run.lv; let robot = false, modes = new Set(); for (let i = 0; i < 1000; i++) { N.step(24); const p = N.Game.players[0]; if (!p) break; modes.add(N.state().players[0].mode); if (p.sim.mode === 4) { N.frames(1); robot = robot || p.vis.robot.visible; } if (p.sim.done || p.sim.dead) break; }
    const s = N.state().players[0]; return { done: s.done, dead: s.dead, x: s.x, end: lv.end, modes: [...modes], robot }; })()`);
  check(`the demo plays Platformer to the finish (x ${r.x} of ${r.end}; modes ${r.modes.join(', ')}; Sprocket shown ${r.robot})`, r.done && !r.dead && r.modes.includes('robot') && r.robot, r);
}
// leak: play, restart with R, 30 times over; the geometries three.js holds must not pile up. Each run is played by the menu
// demo's path and drawn at the start, past every portal and near the end, so every mode's shape reaches the GPU. (Endless has
// no path: its player is drawn in each mode where it starts.) A level's first restart brings in the saved ghost, a second
// player shape with its own spider legs: the slack of 2. The scenery and the level's pickups are shared by every run but only
// reach the GPU when the camera first sees them, so they are all drawn once before the counting starts. A small window, since only the counts matter.
const RESTARTS = 30, SLACK = 2;
async function runLeak(C) {
  await C.open();
  await C.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 180, deviceScaleFactor: 1, mobile: false });
  const jobs = await C.ev(`(() => { const N = window.__nd; N.manual(true); return [...N.LEVELS.map((l, i) => ({ kind: 'level', level: i, id: l.id, name: l.name })), { kind: 'race', level: N.LEVELS.findIndex(l => l.id === 'platformer'), name: 'a Platformer race' }, { kind: 'endless', name: 'Endless' }]; })()`);
  if (jobs.some((j) => j.level === -1)) { check('the leak run needs a level with the id "platformer" to race, and the page has none', false, jobs.filter((j) => j.kind === 'level').map((j) => j.id)); return; }
  for (const j of jobs) {
    const r = await C.ev(`(async () => { const N = window.__nd, G = N.Game, j = ${JSON.stringify(j)}, geos = [], modes = new Set(); let path = null, bad = null, ghost = false;
      if (j.kind !== 'endless') { N.autoplay(j.level); path = G.run.autoPath; }
      N.start(j.kind, { level: j.level, seed: 1 }); N.render();   // (a player's unused shapes hide on its first draw)
      const mine = new Set(), all = [], g0 = N.renderer.info.memory.geometries; G.players[0].vis.g.parent.traverse(o => { if (G.players.some(p => p.vis.g === o) || mine.has(o.parent)) mine.add(o); else if (o.parent) all.push([o, o.visible]); });
      for (const [o] of all) { o.visible = true; o.frustumCulled = false; } N.renderer.render(G.players[0].vis.g.parent, G.views[0].cam); for (const [o, v] of all) o.visible = v;
      const scenery = N.renderer.info.memory.geometries - g0;
      for (let i = 0; i <= ${RESTARTS}; i++) {
        if (i) { G.run.autoPath = null; /* as a played run: it saves its ghost */ const was = G.run; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' })); if (G.run === was || G.run.kind !== j.kind) { bad = 'R did not restart run ' + i; break; } }
        const run = G.run, lv = run.lv; run.autoPath = path; const draw = () => { N.render(); modes.add(G.players[0].sim.mode); if (run.ghostVis && run.ghostVis.g.visible) ghost = true; };
        draw();
        if (j.kind === 'endless') for (let m = 0; m < 5; m++) { G.players[0].sim.mode = m; draw(); }
        else for (const x of [...lv.portals.map(p => p.x + 2), lv.end - 8]) { N.goto(x); if (G.players.some(q => q.sim.dead)) bad = 'died in run ' + i; draw(); }
        geos.push(N.renderer.info.memory.geometries);
        await new Promise(r => setTimeout(r, 0));
      }
      return { geos, scenery, modes: [...modes].sort(), bad, ghost, programs: N.renderer.info.programs.length }; })()`);
    const first = r.geos[0], last = r.geos[r.geos.length - 1];
    check(`${j.name}: ${RESTARTS} restarts take the geometries from ${first} to ${last} (highest ${Math.max(...r.geos)}; ${r.scenery} of scenery first; modes drawn ${r.modes.join(',')}; ghost ${r.ghost}; ${r.programs} programs)`,
      !r.bad && r.geos.length === RESTARTS + 1 && r.ghost === (j.kind === 'level') && Math.max(...r.geos) - first <= SLACK, r);
  }
}

// portals: Endless played through two cycles of portals by the solver's run, then restarted with R and played again. (R draws a
// new random seed: Math.random is pinned during the key press so the same course comes back.) Everything is counted after
// each portal: the second cycle and the later runs may add no more than the few shapes (SLACK) that are drawn late.
const PORTAL_RUNS = 6;
async function runPortals(C) {
  await C.open(); await C.send('HeapProfiler.enable');
  await C.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 180, deviceScaleFactor: 1, mobile: false });
  await C.ev(`(() => { const N = window.__nd, P = window.__P = ${JSON.stringify(portalPath)}; N.manual(true); N.start('endless', { seed: P.seed }); })()`);
  const runs = [];
  for (let i = 0; i < PORTAL_RUNS; i++) {
    const r = await C.ev(`(async () => { const N = window.__nd, G = N.Game, P = window.__P, I = N.renderer.info, out = []; let bad = null;
      if (${i}) { const was = G.run, rnd = Math.random; Math.random = () => (P.seed + 0.5) / 1e9; try { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' })); } finally { Math.random = rnd; } if (G.run === was || G.run.kind !== 'endless') bad = 'R did not restart Endless'; }
      G.run.autoPath = P.path; const scene = G.players[0].vis.g.parent;
      for (let k = 0; k < P.portals.length; k++) {
        const x = P.portals[k]; N.goto(x - 6); N.frames(2); N.goto(x + 2); N.frames(20);
        const p = G.players[0], v = G.views[0]; if (p.sim.dead) { bad = 'died before portal ' + k; break; }
        if (G.run.lv.portals[k].x !== x) { bad = 'another course'; break; }
        const vis = [p.vis.cube, p.vis.ship, p.vis.ball, p.vis.spider, p.vis.robot].map(o => o.visible);
        out.push({ mode: p.sim.mode, world: v.world, shown: vis.indexOf(true), one: vis.filter(Boolean).length === 1, geos: I.memory.geometries, tex: I.memory.textures, prog: I.programs.length, kids: scene.children.length });
        if (k % 4 === 3) await new Promise(r => setTimeout(r, 0));
      }
      return { bad, out }; })()`);
    await C.send('HeapProfiler.collectGarbage');
    const m = await C.send('Runtime.getHeapUsage'); r.heap = +(m.result.usedSize / 1048576).toFixed(2); runs.push(r);
  }
  const bad = runs.map(r => r.bad).filter(Boolean), one = runs[0].out, n = portalPath.portals.length;
  check(`${PORTAL_RUNS} Endless runs go through all ${n} portals, the right player and world after each (modes ${one.map(o => o.mode).join('')})`,
    !bad.length && runs.every(r => r.out.length === n && r.out.every((o, k) => o.mode === portalPath.modes[k] && o.world === o.mode && o.shown === o.mode && o.one)), { bad, one });
  if (bad.length) return;
  const h = portalPath.half, max = (a, k) => Math.max(...a.map(o => o[k]));
  for (const [k, name] of [['geos', 'geometries'], ['tex', 'textures'], ['prog', 'programs']]) {
    const c1 = max(one.slice(0, h + 1), k), c2 = max(one.slice(h + 1), k), later = runs.slice(1).map(r => max(r.out, k));
    check(`${name}: ${c1} at most in the first cycle of portals, ${c2} in the second; the ${PORTAL_RUNS - 1} runs after it ${later.join(', ')}`, c2 <= c1 + SLACK && Math.max(...later) <= c2 + SLACK, runs.map(r => r.out.map(o => o[k])));
  }
  const kids = runs.map(r => r.out[n - 1].kids);
  check(`objects in the scene at the last portal, run by run: ${kids.join(', ')}`, Math.max(...kids) - kids[0] <= SLACK, runs.map(r => r.out.map(o => o.kids)));
  log(`    JS heap after each run, garbage collected: ${runs.map(r => r.heap).join(', ')} MB`);
}

async function browserPart(list) {
  await serve();
  const bin = findChrome();
  for (const [name, fn] of list) {
    log(`browser: ${name}`);
    const S = launch(bin); const t0 = Date.now(); let timer;
    try {
      const C = await connect(S);
      await Promise.race([fn(C), new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS / 60000} min: killed`)), RUN_TIMEOUT_MS); })]);
      check(`${name}: no page errors`, C.errs.length === 0, C.errs.slice(0, 10));
      log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) { unfinished.push(name + ': ' + (e?.message || e)); log(`  ${name} did not finish: ${e?.message || e}`); }
    finally { clearTimeout(timer); await kill(S); }
  }
  closeServer();
}

let code = 2;
try {
  if (doNode) await nodePart();
  if (doEndless) { endlessPart(); if (portalPath) await browserPart([['portals', runPortals]]); }
  if (doBrowser) await browserPart([['next', runNext], ['demo', runDemo], ['leak', runLeak]]);
  const failed = all.filter((r) => !r.pass);
  if (json) console.log(JSON.stringify({ page, base, checks: all, failed: failed.length, unfinished }, null, 1));
  else console.log(`${page}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  code = unfinished.length ? 2 : failed.length ? 1 : 0;
} catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await kill(shared); closeServer(); }
process.exit(code);
