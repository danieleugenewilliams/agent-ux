// Cube Cooperation (#404): finds the way out of each level with the page's own rules. Shared by cc-levels.mjs and cc-two.mjs; it is
// not a check by itself. Call useRulesOf(page) first.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ---- the rules, taken from the page itself. edit(LEVELS) may change this copy's levels before they are used
let source = null;
export function useRulesOf(page) {
  source = /<script id="cube-rules">([\s\S]*?)<\/script>/.exec(fs.readFileSync(page, 'utf8'))?.[1];
  if (!source) throw new Error('no <script id="cube-rules"> in ' + page);
}
export function loadRules(edit) { const R = vm.runInNewContext(source + ';Rules', {}); edit?.(R.LEVELS); return R; }

// ---- the search: every position the players can bring about, found with the game's own Rules.move, land, carry, arrive and sendBack
// who: the players that may move. lasers 'harmless': a beam never has to stop anybody, so this allows more than the real game does;
// 'real': a beam that never blinks always hits, and a blinking one may hit or may be waited out. avoid: only moves without a hit,
// nobody left standing in a blinking beam while the friend moves, and stop at the first way to win.
//
// Ice and platforms (#429) keep things moving after a key press. So there are two kinds of position: at rest, and on the move.
//  - A press with everything at rest runs on, square by square in the game's own order, until all is at rest again. The way out and the
//    'no dead ends' answer use only these, so what they promise never needs anybody to be quick.
//  - The friend may also press while something is still moving. So from every position on the move, whatever is moving may finish its square
//    in any order, and any player who is free may press in between. That covers every timing there can be (and some there can't), and
//    whatever comes to rest from it has to have a way out too.
// A plain step, a teleport, a spring's throw and the room turning over have nothing half-way that a friend could change, so those are finished at once.
export async function explore(Rules, n, who, lasers, avoid = false) {
  const L = Rules.level(n), N = L.w * L.h, ids = L.keys.map((k) => k.id), nb = L.blocks.length, danger = Uint8Array.from({ length: N }, (_, i) => +L.danger.has(i));
  const nl = L.lifts.length, flips = L.tile.includes('g'), waits = Object.keys(L.twin).length > 0, SLIDE = 1, WAIT = 2;
  if (N ** (4 + nb) * 4 ** ids.length * (flips ? 2 : 1) * (waits ? 2 ** (2 + nb) : 1) > Number.MAX_SAFE_INTEGER) throw new Error('level ' + (n + 1) + ' has too many positions to number');
  const xy = (o, i) => { o.x = o.px = i % L.w; o.y = o.py = Math.floor(i / L.w); o.m = 0; o.how = 0; };
  const S = Rules.start(n), bodies = [...S.players, ...S.blocks], at = (o) => o.y * L.w + o.x;
  const enc = (T) => {
    let k = 0; const c = (o) => o.y * L.w + o.x;
    for (const P of T.players) k = (k * N + c(P)) * N + (danger[c(P)] ? P.safe : 0);
    for (const b of T.blocks) k = k * N + c(b);
    for (const id of ids) k = k * 4 + (T.taken.includes(id) ? 1 : 0) + (T.opened.includes(id) ? 2 : 0);
    if (flips) k = k * 2 + (T.up ? 1 : 0);
    if (waits) for (const o of [...T.players, ...T.blocks]) k = k * 2 + (o.how === WAIT ? 1 : 0);
    return k;
  };
  const moving = () => { for (const o of bodies) if (o.m > 0) return true; for (const l of S.lifts) if (l.m > 0) return true; return false; };
  const way = (o) => Rules.DX.findIndex((dx, d) => o.px + dx === o.x && o.py + Rules.DY[d] === o.y);
  const key = () => { const k = enc(S); return moving() ? k + ':' + bodies.map((o) => (o.m ? o.how * 4 + way(o) : '')).join() + ':' + S.lifts.map((l) => l.i + (l.m ? (l.i > l.from ? '+' : '-') : '')).join() : k; };
  const dec = (id) => {
    let k = id, on = null; if (typeof id === 'string') { on = id.split(':'); k = +on[0]; }
    S.taken = []; S.opened = []; S.events = []; S.turn = 0;
    let wait = 0; if (waits) { const w = 2 ** (2 + nb); wait = k % w; k = (k - wait) / w; }
    if (flips) { S.up = k % 2 === 1; k = (k - k % 2) / 2; }
    for (let i = ids.length - 1; i >= 0; i--) { const f = k % 4; k = (k - f) / 4; if (f & 1) S.taken.push(ids[i]); if (f & 2) S.opened.push(ids[i]); }
    for (let i = nb - 1; i >= 0; i--) { const c = k % N; k = (k - c) / N; xy(S.blocks[i], c); }
    for (let p = 1; p >= 0; p--) { const s = k % N; k = (k - s) / N; const c = k % N; k = (k - c) / N; const P = S.players[p]; xy(P, c); P.safe = danger[c] ? s : c; P.zap = 0; }
    if (wait) bodies.forEach((o, i) => { if (wait >> (bodies.length - 1 - i) & 1) o.how = WAIT; });
    if (on) {
      on[1].split(',').forEach((q, i) => { if (q === '') return; const o = bodies[i], d = q % 4; o.how = (q - d) / 4; o.m = 1; o.px = o.x - Rules.DX[d]; o.py = o.y - Rules.DY[d]; });
      if (nl) on[2].split(',').forEach((q, i) => { const l = S.lifts[i]; l.i = parseInt(q); l.m = /[+-]$/.test(q) ? 1 : 0; l.from = l.i - (q.endsWith('+') ? 1 : q.endsWith('-') ? -1 : 0); });
    } else if (nl) S.lifts.forEach((l, i) => { l.m = 0; l.i = l.from = Rules.pressed(S, L.lifts[i].id) ? L.lifts[i].n : 0; });      // at rest, a platform is where its button says
  };
  // ---- the game's own steps, a square at a time. A laser's square is never one where something moves by itself or comes to rest after it
  // (cc-levels.mjs checks the levels for it), so nothing is ever hit while it moves by itself.
  const stop = (o) => { o.m = 0; const p = S.players.indexOf(o); if (p >= 0) Rules.arrive(S, p); Rules.land(S, o); S.turn = 0; o.px = o.m ? o.px : o.x; o.py = o.m ? o.py : o.y; };
  const plain = !nl && !waits && !flips && !L.tile.includes('~') && !L.tile.includes('j');              // levels 1 to 5: nothing ever moves by itself
  const quick = () => {
    if (plain) { S.players.forEach((P, p) => { if (P.m > 0) { P.m = 0; P.px = P.x; P.py = P.y; Rules.arrive(S, p); } }); for (const b of S.blocks) { b.m = 0; b.px = b.x; b.py = b.y; } return; }
    for (let go = true; go;) { go = false; for (const o of [...S.blocks, ...S.players]) if (o.m > 0 && o.how !== SLIDE && !(nl && S.lifts.some((l, k) => l.m > 0 && Rules.liftCell(S, k) === at(o)))) { stop(o); go = true; } if (nl || waits) Rules.carry(S); if (waits && bodies.some((o) => o.m > 0 && o.how === 3)) go = true; }
  };
  const lift = (k) => { const c = Rules.liftCell(S, k); S.lifts[k].m = 0; for (const o of bodies) if (o.m > 0 && at(o) === c) stop(o); };
  const settle = () => {                                  // nobody presses anything until all is at rest
    quick();
    for (let t = 0; moving(); t++) {
      if (t > 4 * N) throw new Error('something never comes to rest: ' + key());
      const slides = [...S.blocks, ...S.players].filter((o) => o.m > 0 && o.how === SLIDE), up = S.lifts.map((l, k) => k).filter((k) => S.lifts[k].m > 0);
      for (const o of slides) stop(o); quick(); for (const k of up) lift(k); quick();
    }
  };
  const first = key(), index = new Map([[first, 0]]), keys = [first], from = [-1], how = [null];
  const edges = { a: new Int32Array(1 << 20), n: 0, push(i, j) { if (this.n + 2 > this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = i; this.a[this.n++] = j; } };                     // [from, to] pairs, only the ones that need no laser hit from a blinking beam
  const exit = [false, false]; let won = -1, rest = 0;
  const wins = [], none = new Set();
  const hits = (steadyOnly) => { const out = new Set(); for (const z of L.lasers) if (!steadyOnly || !z.on) for (const c of Rules.beam(S, z)) out.add(c); return out; };
  for (let i = 0; i < keys.length; i++) {
    if (i % 20000 === 19999) await new Promise(setImmediate);      // so Ctrl+C and the time limits still work
    dec(keys[i]);
    S.players.forEach((P, p) => { if (L.tile[at(P)] === 'E') exit[p] = true; });
    const still = typeof keys[i] === 'number'; if (still) rest++;
    if (still && Rules.home(S)) { wins.push(i); if (won < 0) won = i; if (avoid) break; }
    let dirty = false;
    const add = (step, sure) => {
      const k = key(); let j = index.get(k);
      if (j === undefined) { j = keys.length; index.set(k, j); keys.push(k); from.push(i); how.push(step); }
      if (sure) edges.push(i, j);
    };
    const back = () => { if (dirty) { dec(keys[i]); dirty = false; } };
    if (!still) {
      // on the move: anything may be the next to finish its square
      const on = bodies.map((o, q) => (o.m > 0 && o.how === SLIDE ? q : -1)).filter((q) => q >= 0), up = S.lifts.map((l, k) => (l.m > 0 ? k : -1)).filter((k) => k >= 0);
      for (const q of on) { back(); dirty = true; stop(bodies[q]); quick(); add(null, false); }
      for (const k of up) { back(); dirty = true; lift(k); quick(); add(null, false); }
      back(); dirty = true; settle(); add(null, true);
    }
    for (const p of who) for (let dir = 0; dir < 4; dir++) for (const grab of [false, true]) {
      back();
      if (S.players[p].m > 0) continue;
      // pulling needs to face the block first: turning to it is walking into it, so try the pull from the side the block is on
      if (grab) { S.players[p].dir = (dir + 2) % 4; if (!nb || !Rules.blockAt(S, S.players[p].x - Rules.DX[dir], S.players[p].y - Rules.DY[dir])) continue; }
      const a = S.players[p].x, b = S.players[p].y, op = S.opened.length;
      const moved = Rules.move(S, p, dir, grab);
      if (!moved && S.opened.length === op) continue;
      dirty = true;
      const step = { p, dir, grab, from: [a, b] };
      // beams that never blink hit at once; a player walking out of or into one is sent back
      const strike = (q) => { const P = S.players[q]; Rules.sendBack(S, q); P.zap = 0; P.px = P.x; P.py = P.y; };
      const near = danger[b * L.w + a] || S.players.some((P) => danger[at(P)]);
      let hit = false;
      if (near && lasers !== 'harmless') { const now = hits(true); S.players.map((P, q) => now.has(at(P)) || (q === p && now.has(b * L.w + a))).forEach((h, q) => { if (h) { strike(q); hit = true; } }); }
      const any = near && !hit && !avoid && S.players.some((P) => danger[at(P)]) ? hits(false) : none, caught = [0, 1].filter((q) => any.has(at(S.players[q])));
      quick();
      if (moving()) { if (!avoid) add(hit ? { ...step, zap: true } : step, false); settle(); }        // the friend may press before it has all stopped
      if (avoid && danger[at(S.players[1 - p])] && hits(false).has(at(S.players[1 - p]))) continue;
      if (hit) { if (!avoid) add({ ...step, zap: true }, still); continue; }
      add(step, still);
      // a blinking beam (or, when harmless, any beam) may also catch either player on the way there
      for (const q of caught) {
        dec(keys[i]); if (grab) S.players[p].dir = (dir + 2) % 4;
        Rules.move(S, p, dir, grab); strike(q); quick();
        if (moving()) { add({ ...step, zap: true }, false); settle(); } add({ ...step, zap: true }, false);
      }
    }
  }
  const path = (i) => { const out = []; for (; from[i] >= 0; i = from[i]) if (how[i]) out.unshift(how[i]); return out; };
  // every position from which the way out can still be reached, walking the sure edges backwards
  const stuck = () => {
    const m = keys.length, head = new Int32Array(m).fill(-1), next = new Int32Array(edges.n / 2), src = new Int32Array(edges.n / 2);
    for (let e = 0; e < next.length; e++) { src[e] = edges.a[2 * e]; next[e] = head[edges.a[2 * e + 1]]; head[edges.a[2 * e + 1]] = e; }
    const good = new Uint8Array(m), q = [...wins]; for (const w of wins) good[w] = 1;
    for (let i = 0; i < q.length; i++) for (let e = head[q[i]]; e >= 0; e = next[e]) if (!good[src[e]]) { good[src[e]] = 1; q.push(src[e]); }
    const bad = []; for (let i = 0; i < m; i++) if (!good[i]) bad.push(i);
    return bad;
  };
  const show = (i) => { dec(keys[i]); return JSON.stringify({ p: S.players.map((P) => [P.x, P.y]), b: S.blocks.map((b) => [b.x, b.y]), taken: S.taken, opened: S.opened, ...(flips && { up: S.up }), ...(moving() && { moving: keys[i] }) }); };
  return { size: keys.length, rest, exit, won, plan: won >= 0 ? path(won) : null, stuck, show, path, has: (T) => index.has(enc(T)) };
}

// ---- a way out, as one input per beat (one square's worth of ticks), with waits put in so that no blinking laser hits anybody, and so
// that nobody presses anything before all that slides, rides, flies or turns over has come to rest
export const ARROWS = '^>v<';
export function atRest(Rules, S) {
  const L = Rules.level(S.level);
  return !S.turn && [...S.players, ...S.blocks].every((o) => o.m === 0) && S.lifts.every((l, k) => l.m === 0 && l.i === (Rules.pressed(S, L.lifts[k].id) ? L.lifts[k].n : 0));
}
function schedule(Rules, n, plan) {
  const clone = (S) => JSON.parse(JSON.stringify(S));
  const beat = (S, s) => { let hit = false; for (let t = 0; t < Rules.MOVE; t++) { Rules.step(S, [0, 1].map((p) => (s && s.p === p ? { dir: t ? null : s.dir, grab: s.grab } : {}))); hit ||= S.events.some((e) => e.t === 'zap'); } return hit; };
  // the same step at the same point of the lasers' cycle always goes the same way, so each is only tried once
  const cycle = Rules.level(n).lasers.reduce((c, z) => (z.on ? c * (z.on + z.off) : c), 1), failed = new Set();
  const go = (S, i) => {
    if (i === plan.length) return [];
    const id = i * cycle + (S.tick / Rules.MOVE) % cycle; if (failed.has(id)) return null; failed.add(id);
    const W = clone(S);
    for (let w = 0; w < 30; w++) {
      const T = clone(W); let hit = beat(T, plan[i]), more = 0;
      // a square's last tick is the next beat's first, so after a plain step everybody is at rest one tick from now
      const busy = () => { const R = clone(T); Rules.step(R, [{}, {}]); return !atRest(Rules, R); };
      for (; !hit && busy(); more++) { if (more > 60) return null; hit = beat(T, null); }
      if (!hit) { const rest = go(T, i + 1); if (rest) return [...Array(w).fill(null), plan[i], ...Array(more).fill(null), ...rest]; }
      if (beat(W, null)) return null;
    }
    return null;
  };
  return go(Rules.start(n), 0);
}
export const best = [], plans = [];
export const shortest = async (n) => (best[n] ??= await explore(loadRules(), n, [0, 1], 'real', true));
export async function planFor(n) { if (!(n in plans)) { const { plan } = await shortest(n); plans[n] = plan && schedule(loadRules(), n, plan); } return plans[n]; }
// the page's text with more levels, the last ones over again, so that nothing about it can count on how many there are
export function withLevels(text, k) {
  const at = text.indexOf('  // ---- the parts of a level that never change'); if (at < 0) throw new Error('no place for more levels');
  return text.slice(0, at) + `  for (let i = 0; LEVELS.length < ${k}; i++) LEVELS.push(LEVELS[i]);\n` + text.slice(at);
}
// the page as it was with its first five levels (#423): for saves and devices that still have it
export const oldPage = () => execFileSync('git', ['-C', path.dirname(fileURLToPath(import.meta.url)), 'show', 'dcdb9f6:../cube-cooperation.html'], { maxBuffer: 1 << 26 });
