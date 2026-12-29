// Cube Cooperation (#404): finds the way out of each level with the page's own rules. Shared by cc-levels.mjs and cc-two.mjs; it is
// not a check by itself. Call useRulesOf(page) first.
import fs from 'node:fs';
import vm from 'node:vm';

// ---- the rules, taken from the page itself. edit(LEVELS) may change this copy's levels before they are used
let source = null;
export function useRulesOf(page) {
  source = /<script id="cube-rules">([\s\S]*?)<\/script>/.exec(fs.readFileSync(page, 'utf8'))?.[1];
  if (!source) throw new Error('no <script id="cube-rules"> in ' + page);
}
export function loadRules(edit) { const R = vm.runInNewContext(source + ';Rules', {}); edit?.(R.LEVELS); return R; }

// ---- the search: every position the players can bring about, found with the game's own Rules.move, arrive and sendBack
// who: the players that may move. lasers 'harmless': a beam never has to stop anybody, so this allows more than the real game does;
// 'real': a beam that never blinks always hits, and a blinking one may hit or may be waited out. avoid: only moves without a hit,
// nobody left standing in a blinking beam while the friend moves, and stop at the first way to win.
export async function explore(Rules, n, who, lasers, avoid = false) {
  const L = Rules.level(n), N = L.w * L.h, ids = L.keys.map((k) => k.id), nb = L.blocks.length, danger = Uint8Array.from({ length: N }, (_, i) => +L.danger.has(i));
  const xy = (o, i) => { o.x = o.px = i % L.w; o.y = o.py = Math.floor(i / L.w); o.m = 0; };
  const S = Rules.start(n);
  const enc = (T) => {
    let k = 0; const c = (o) => o.y * L.w + o.x;
    for (const P of T.players) k = (k * N + c(P)) * N + (danger[c(P)] ? P.safe : 0);
    for (const b of T.blocks) k = k * N + c(b);
    for (const id of ids) k = k * 4 + (T.taken.includes(id) ? 1 : 0) + (T.opened.includes(id) ? 2 : 0);
    return k;
  };
  const dec = (k) => {
    S.taken = []; S.opened = []; S.events = [];
    for (let i = ids.length - 1; i >= 0; i--) { const f = k % 4; k = (k - f) / 4; if (f & 1) S.taken.push(ids[i]); if (f & 2) S.opened.push(ids[i]); }
    for (let i = nb - 1; i >= 0; i--) { const c = k % N; k = (k - c) / N; xy(S.blocks[i], c); }
    for (let p = 1; p >= 0; p--) { const s = k % N; k = (k - s) / N; const c = k % N; k = (k - c) / N; const P = S.players[p]; xy(P, c); P.safe = danger[c] ? s : c; P.zap = 0; }
  };
  const still = (o) => { o.px = o.x; o.py = o.y; o.m = 0; }, settle = () => { still(S.players[0]); still(S.players[1]); for (const b of S.blocks) still(b); };
  const first = enc(S), index = new Map([[first, 0]]), keys = [first], from = [-1], how = [null];
  const edges = { a: new Int32Array(1 << 20), n: 0, push(i, j) { if (this.n + 2 > this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = i; this.a[this.n++] = j; } };                     // [from, to] pairs, only the ones that need no laser hit from a blinking beam
  const exit = [false, false]; let won = -1;
  const wins = [], none = new Set();
  const hits = (steadyOnly) => { const out = new Set(); for (const z of L.lasers) if (!steadyOnly || !z.on) for (const c of Rules.beam(S, z)) out.add(c); return out; };
  for (let i = 0; i < keys.length; i++) {
    if (i % 20000 === 19999) await new Promise(setImmediate);      // so Ctrl+C and the time limits still work
    dec(keys[i]);
    S.players.forEach((P, p) => { if (L.tile[P.y * L.w + P.x] === 'E') exit[p] = true; });
    if (Rules.home(S)) { wins.push(i); if (won < 0) won = i; if (avoid) break; }
    let dirty = false;
    const add = (step, sure) => {
      const k = enc(S); let j = index.get(k);
      if (j === undefined) { j = keys.length; index.set(k, j); keys.push(k); from.push(i); how.push(step); }
      if (sure) edges.push(i, j);
    };
    for (const p of who) for (let dir = 0; dir < 4; dir++) for (const grab of [false, true]) {
      if (dirty) { dec(keys[i]); dirty = false; }
      // pulling needs to face the block first: turning to it is walking into it, so try the pull from the side the block is on
      if (grab) { S.players[p].dir = (dir + 2) % 4; if (!nb || !Rules.blockAt(S, S.players[p].x - Rules.DX[dir], S.players[p].y - Rules.DY[dir])) continue; }
      const a = S.players[p].x, b = S.players[p].y, op = S.opened.length;
      const moved = Rules.move(S, p, dir, grab);
      if (!moved && S.opened.length === op) continue;
      dirty = true;
      settle();
      const step = { p, dir, grab, from: [a, b] };
      const before = enc(S);
      if (lasers === 'harmless') { Rules.arrive(S, p); add(step, true); }
      else {
        // beams that never blink hit at once; a player walking out of or into one is sent back
        const at = (P) => P.y * L.w + P.x, near = danger[b * L.w + a] || S.players.some((P) => danger[at(P)]);
        const now = near ? hits(true) : none; let hit = false;
        S.players.forEach((P, q) => { if (now.has(at(P)) || (q === p && now.has(b * L.w + a))) { Rules.sendBack(S, q); hit = true; } });
        settle(); if (avoid && danger[at(S.players[1 - p])] && hits(false).has(at(S.players[1 - p]))) continue;
        if (hit) { if (!avoid) add({ ...step, zap: true }, true); continue; }
        Rules.arrive(S, p); add(step, true);
      }
      // a blinking beam (or, when harmless, any beam) may also catch either player
      if (avoid) continue;
      dec(before); if (!S.players.some((P) => danger[P.y * L.w + P.x])) continue;
      const k = before, any = hits(false);
      for (const q of [0, 1]) if (any.has(S.players[q].y * L.w + S.players[q].x)) { dec(k); Rules.sendBack(S, q); settle(); add({ ...step, zap: true }, false); }
    }
  }
  const path = (i) => { const out = []; for (; from[i] >= 0; i = from[i]) out.unshift(how[i]); return out; };
  // every position from which the way out can still be reached, walking the sure edges backwards
  const stuck = () => {
    const m = keys.length, head = new Int32Array(m).fill(-1), next = new Int32Array(edges.n / 2), src = new Int32Array(edges.n / 2);
    for (let e = 0; e < next.length; e++) { src[e] = edges.a[2 * e]; next[e] = head[edges.a[2 * e + 1]]; head[edges.a[2 * e + 1]] = e; }
    const good = new Uint8Array(m), q = [...wins]; for (const w of wins) good[w] = 1;
    for (let i = 0; i < q.length; i++) for (let e = head[q[i]]; e >= 0; e = next[e]) if (!good[src[e]]) { good[src[e]] = 1; q.push(src[e]); }
    const bad = []; for (let i = 0; i < m; i++) if (!good[i]) bad.push(i);
    return bad;
  };
  const show = (i) => { dec(keys[i]); return JSON.stringify({ p: S.players.map((P) => [P.x, P.y]), b: S.blocks.map((b) => [b.x, b.y]), taken: S.taken, opened: S.opened }); };
  return { size: keys.length, exit, won, plan: won >= 0 ? path(won) : null, stuck, show, path };
}

// ---- a way out, as one input per beat (one square's worth of ticks), with waits put in so that no blinking laser hits anybody
export const ARROWS = '^>v<';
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
      const T = clone(W); if (!beat(T, plan[i])) { const rest = go(T, i + 1); if (rest) return [...Array(w).fill(null), plan[i], ...rest]; }
      if (beat(W, null)) return null;
    }
    return null;
  };
  return go(Rules.start(n), 0);
}
export const best = [], plans = [];
export const shortest = async (n) => (best[n] ??= await explore(loadRules(), n, [0, 1], 'real', true));
export async function planFor(n) { if (!(n in plans)) { const { plan } = await shortest(n); plans[n] = plan && schedule(loadRules(), n, plan); } return plans[n]; }
