// Cube Cooperation (#432): can a level with enemies always be finished? Used by cc-levels.mjs and cc-two.mjs; it is not a check by itself.
//
// An enemy moves on a clock and may react to the players, so "you can always wait for it" is never taken for granted here. The answer is put together
// from two searches, both of them complete, and both made of the page's own rules:
//  1. Every position. The page's search (cube-solver) finds every position the players, blocks, platforms, keys and gravity can be in, in any order and
//     with any timing. It lets both players be sent back from enemy ground at any moment, so being caught adds nothing it hasn't seen. What it can't say is
//     whether a step on to enemy ground works out. Those steps are taken out again here, and only come back as whole crossings:
//  2. Every crossing. cross() plays an enemy's own ground beat by beat (Rules.beat) from every state that enemy can be in, for everything the players
//     may be holding. A crossing counts only if it can be done without being caught whatever the enemy was doing when the player came to the edge.
// Then, from every position, with nothing known about what anybody holds:
//  - nobody on enemy ground: there is a way out made of sure steps and sure crossings
//  - somebody on enemy ground, not caught: they can walk off it by themselves (or they are caught on the way: next line)
//  - somebody caught: the friend can always come and free them, and both get off; or the friend is caught too, and both are sent back
// Everything enemies and items do happens on the beat, and a player is in each square they enter for exactly one beat however they time it, so
// what is found beat by beat holds for any timing.
import { Solver, Hints, pause, atRest } from './cc-solver.mjs';

const DIRS = [0, 1, 2, 3], cell = (L, o) => o.y * L.w + o.x, copy = (o) => JSON.parse(JSON.stringify(o));

// what a level with enemies must be like for all of this to hold
export function lintFoes(Rules, n) {
  const D = Rules.def(n), L = Rules.level(n), out = [], bad = (t) => out.push(t), T = (x, y) => (x >= 0 && y >= 0 && x < L.w && y < L.h ? D.map[y][x] : '#'), xy = (i) => [i % L.w, Math.floor(i / L.w)];
  const owner = new Map(); L.foes.forEach((F, k) => {
    for (const i of F.cells) {
      const [x, y] = xy(i); if (owner.has(i) && owner.get(i) !== k) bad(`two enemies share ${x},${y}`); owner.set(i, k);
      if (!'.:'.includes(T(x, y))) bad(`an enemy walks over "${T(x, y)}" at ${x},${y}`); if (T(x, y) === ':' && !F.chase) bad(`a patroller walks on a chaser's floor at ${x},${y}`);
      if (L.danger.has(i)) bad(`a laser reaches an enemy's ground at ${x},${y}`);
      for (const d of DIRS) { const a = T(x + Rules.DX[d], y + Rules.DY[d]), b = T(x + 2 * Rules.DX[d], y + 2 * Rules.DY[d]); if ('~jts_gKM'.includes(a)) bad(`"${a}" is next to an enemy's ground at ${x},${y}`); if (b === 'j') bad(`a spring can throw somebody on to an enemy's ground at ${x},${y}`); }
    }
    F.cells.forEach((i, q) => { const j = F.cells[q + 1] ?? (F.loop ? F.cells[0] : i), [a, b] = xy(i), [c, d] = xy(j); if (!F.chase && Math.abs(a - c) + Math.abs(b - d) !== (i === j ? 0 : 1)) bad(`patroller ${k} jumps at ${a},${b}`); });
    if (!F.chase && new Set(F.cells).size !== F.cells.length) bad(`patroller ${k} is on one square twice`);
  });
  for (const i of owner.keys()) for (const d of DIRS) { const j = i + Rules.DX[d] + Rules.DY[d] * L.w; if (owner.has(j) && Math.abs(i % L.w - j % L.w) <= 1 && owner.get(j) !== owner.get(i)) bad(`two enemies' grounds touch at ${xy(i)}`); }
  D.map.join('').split('').forEach((c, i) => { if (c === ':' && !owner.has(i)) bad(`chaser floor with no chaser at ${xy(i)}`); });
  if (L.lasers.some((z) => z.on)) bad('a laser blinks');
  if ((Object.keys(L.stands).length || L.bells.length) && !L.foes.length) bad('stands or bells but no enemies');
  return out;
}

export async function prove(Rules, n, { log = null } = {}) {
  const L = Rules.level(n), N = L.w * L.h, problems = lintFoes(Rules, n); if (problems.length) return { problems };
  const { X, m, owner, at, hurt, on, A, B, out, into, items, memo, states, local, calm, good, via, norm } = await Hints.chart(Rules, Solver, n, { log, pause });
  let quiet = 0; const lost = []; for (let i = 0; i < m; i++) if (calm(i)) { quiet++; if (!good[i * 16 + norm(i, 0, 0)]) lost.push(i); }
  if (lost.length) problems.push(`${lost.length} of ${quiet} quiet positions have no sure way out, such as ${X.show(lost[0])}`);

  // ---- somebody on enemy ground. walk[p][i]: how many steps player p needs to get off it by themselves (0: they are not on it)
  const walk = [0, 1].map((p) => {
    const d = new Int16Array(m).fill(-1), q = []; for (let i = 0; i < m; i++) if (X.isRest(i) && on(p, i) < 0) { d[i] = 0; q.push(i); }
    for (const w of q) into(w, (e) => { const u = A[e]; if (d[u] < 0 && at[1 - p][u] === at[1 - p][w]) { d[u] = d[w] + 1; q.push(u); } }); return d;
  });
  // can the friend, coming from square c off that ground, free a player caught at g? One who can stand beside them, or on a rescue bell, and still be off all enemy ground surely can.
  // Anybody else has to go in: played out from every state of the enemy, for all they may both hold, with some wait that works
  const beside = (a, b) => Math.abs(a % L.w - b % L.w) + Math.abs(Math.floor(a / L.w) - Math.floor(b / L.w)) <= 1, rescued = new Map();
  const route = (k, a, ends) => { const seen = new Map([[a, null]]), q = [a]; for (const c of q) { if (ends(c)) { const r = []; for (let x = c; x !== a; x = seen.get(x)) r.unshift(x); return r; } for (const d of DIRS) { const j = c + Rules.DX[d] + Rules.DY[d] * L.w; if (L.foes[k].cells.includes(j) && beside(c, j) && !seen.has(j)) { seen.set(j, c); q.push(j); } } } return null; };
  function goIn(k, g, c) {
    const id = k + ',' + g + ',' + c; if (rescued.has(id)) return rescued.get(id);
    const way = route(k, c, (x) => beside(x, g) && x !== c), out1 = way && route(k, g, (x) => beside(x, c)); let ok = !!way && !!out1;
    const S0 = Rules.start(n), last = way?.[way.length - 1], home = way && route(k, last, (x) => beside(x, c));
    const run = (F, iq, ip, wait) => {
      const S = copy(S0), [P, Q] = S.players, put = (o, i) => { o.x = o.px = i % L.w; o.y = o.py = Math.floor(i / L.w); }; put(P, g); put(Q, c); P.caught = true; P.item = ip; Q.item = iq; S.foes.forEach((G, q) => { if (q !== k) { G.how = 1; G.left = 9999; } }); S.foes[k] = { ...F };
      const go = way.slice(); let pOut = null, qOut = null;
      for (let t = 0; t < 200; t++) {
        Rules.beat(S); if (S.events.some((e) => e.t === 'both')) return true;
        if (P.caught && Q.caught) continue;
        if (!P.caught && !pOut) { pOut = [...out1, c]; qOut = [...home, c]; go.length = 0; }
        if (P.caught && pOut) return false;              // freed, and caught again before getting off
        if (t < wait) continue;
        if (pOut) { if (pOut.length) put(P, pOut.shift()); if (!Q.caught && qOut.length) put(Q, qOut.shift()); if (Q.caught) return false; if (!pOut.length && !qOut.length) return true; }
        else if (go.length && !Q.caught) put(Q, go.shift());
      }
      return false;
    };
    if (ok) ok = states[k].every((F) => items.every((iq) => items.every((ip) => { for (let w = 0; w < 80; w++) if (run(F, iq, ip, w)) return true; return false; })));
    rescued.set(id, ok); return ok;
  }
  let caughtAt = 0; const stuck = [[], []], noWalk = [[], []];
  for (const p of [0, 1]) {
    const ok = new Uint8Array(m), q = [];
    for (let i = 0; i < m; i++) if (X.isRest(i) && on(p, i) >= 0) {
      caughtAt++; if (walk[p][i] < 0 && !hurt[i]) noWalk[p].push(i);
      const g = at[p][i], c = at[1 - p][i]; if (owner[c] >= 0 || hurt[i]) continue;
      if (((beside(g, c) || L.bells.includes(c)) && walk[p][i] > 0 && walk[p][i] < Rules.GRACE) || (walk[p][i] > 0 && DIRS.some((d) => { const j = c + Rules.DX[d] + Rules.DY[d] * L.w; return beside(c, j) && owner[j] === on(p, i); }) && canStep(i, 1 - p, on(p, i)) && goIn(on(p, i), g, c))) { ok[i] = 1; q.push(i); }
    }
    while (q.length) { const w = q.pop(); into(w, (e) => { const u = A[e]; if (!ok[u] && at[p][u] === at[p][w]) { ok[u] = 1; q.push(u); } }); }
    for (let i = 0; i < m; i++) if (X.isRest(i) && on(p, i) >= 0 && !hurt[i] && !ok[i]) stuck[p].push(i);
  }
  function canStep(i, q, k) { let r = false; out(i, (e) => { if (at[1 - q][B[e]] === at[1 - q][i] && on(q, B[e]) === k) r = true; }); return r; }
  for (const p of [0, 1]) {
    if (noWalk[p].length) problems.push(`player ${p + 1} can't walk off enemy ground from ${noWalk[p].length} positions, such as ${X.show(noWalk[p][0])}`);
    if (stuck[p].length) problems.push(`nobody can free player ${p + 1} in ${stuck[p].length} positions, such as ${X.show(stuck[p][0])}`);
  }
  return { problems, X, L, size: m, rest: X.rest, quiet, caughtAt, crossings: memo.size, rescues: rescued.size, good, via, norm, local, at, lost, stuck, A, B, out };
}

// ---- somebody who wants to win, against the enemies as they really are. From S (or the start) to the end, with the page's own Rules.step: one entry a beat,
// null, { p, dir, grab } or { p, use: true }. It looks at where things are before every press, so it also gets out of whatever it is put into: it
// frees a caught friend and walks off enemy ground first. P is what prove() gave back. { beats, S } or { stuck: why, beats, S }
export function winFrom(Rules, n, P, from = null, max = 3000) {
  const { X, L, via, norm, at, B, out } = P, beats = [], owner = new Map(); let S = copy(from ?? Rules.start(n)); L.foes.forEach((F, k) => F.cells.forEach((i) => owner.set(i, k)));
  const beat = (T, s) => { for (let t = 0; t < Rules.MOVE; t++) Rules.step(T, [0, 1].map((p) => (s?.p === p ? (s.use ? { use: !t } : { dir: t ? null : s.dir, grab: s.grab }) : {}))); return T; };
  const rest = (T) => { const R = copy(T); Rules.step(R, [{}, {}]); return atRest(Rules, R) && R.players.every((O) => !O.zap) && !R.oops ? R : null; };       // a square's last tick is the next beat's first
  const place = (R) => (R ? X.find(R) : -1), act = (s) => { beats.push(s); beat(S, s); };
  const step = (to, only) => {                             // the press that leads to position `to`, or null
    let best = null; for (const p of only ?? [0, 1]) for (const grab of [false, true]) for (const dir of DIRS) { const T = beat(copy(S), { p, dir, grab }); let w = 0; while (w < 60 && !T.won && !rest(T)) { beat(T, null); w++; } if ((!best || w < best.w) && (T.won ? X.wins.includes(X.find(T)) && X.find(T) === to : place(rest(T)) === to)) best = { w, s: { p, dir, grab } }; }
    return best?.s ?? null;
  };
  // the nearest way out that fits: who holds something may always act as if they didn't. Every step is then to a smaller `far`, so this can't go round in circles
  const next = (i, [a, b]) => { let best = null; for (const u of new Set([a, 0])) for (const v of new Set([b, 0])) { const w = via.get(i * 16 + norm(i, u, v)); if (w && (!best || w.far < best.far)) best = w; } return best; };
  const has = (i, T, w) => { const [a, b] = T.players.map((O) => O.item); return [w.a, w.b].every((v, p) => !v || v === (L.stands[at[p][i]] || (p ? b : a))); };
  const cross = (w, p) => { const to = w.to;                              // over enemy ground without being caught, playing on from the enemy's real place
    const key = (T) => JSON.stringify([T.players.map((O) => [O.x, O.y, O.item, O.use]), T.foes]), seen = new Set([key(S)]), q = [{ T: S, up: null, s: null }];
    for (let i = 0; i < q.length && i < 60000; i++) for (const s of [null, ...DIRS.map((dir) => ({ p, dir, grab: false })), { p, use: true }, { p: 1 - p, use: true }]) {
      const O = q[i].T.players[s ? s.p : 0]; if (s?.use && O.item !== Rules.BUBBLE && O.item !== Rules.ICE) continue;
      const T = beat(copy(q[i].T), s), me = cell(L, T.players[p]), R = T.players.some((o) => o.caught) ? null : rest(T); if (!R || R.players.some((o) => o.caught)) continue;
      const done = place(R) === to && has(to, T, w); if (!done && !(owner.has(me) || me === cell(L, S.players[p]))) continue;
      const id = key(T); if (seen.has(id)) continue; seen.add(id); q.push({ T, up: q[i], s });
      if (done) { const r = []; for (let N = q[q.length - 1]; N.up; N = N.up) r.unshift(N.s); return r; }
    }
    return null;
  };
  // the first step of the shortest way for one player alone to a position that is `end`
  const alone = (i, p, end) => { const seen = new Map([[i, -1]]), q = [i]; for (const u of q) { if (u !== i && end(u)) { let v = u; while (seen.get(v) !== i) v = seen.get(v); return v; } out(u, (e) => { const v = B[e]; if (!seen.has(v) && at[1 - p][v] === at[1 - p][i]) { seen.set(v, u); q.push(v); } }); } return -1; };
  while (!S.won && beats.length < max) {
    const R = rest(S); if (!R) { act(null); continue; } if (R.won) { act(null); break; }
    if (R.players.some((o, p) => o.caught !== S.players[p].caught)) { act(null); continue; }           // just caught, or just freed
    const i = place(R); if (i < 0) return { stuck: 'a position the search never saw', beats, S };
    const caught = S.players.findIndex((o) => o.caught), onIt = R.players.findIndex((o) => !o.caught && owner.has(cell(L, o)));
    if (caught >= 0) {
      const q = 1 - caught, g = at[caught][i], near = (u) => L.bells.includes(at[q][u]) || Math.abs(at[q][u] % L.w - g % L.w) + Math.abs(Math.floor(at[q][u] / L.w) - Math.floor(g / L.w)) <= 1;
      if (S.players[q].caught || near(i)) { act(null); continue; }
      const to = alone(i, q, near); if (to < 0) return { stuck: 'nobody can come and free them', beats, S }; // (no press gets there: they would be caught on the way. Then both are caught and sent back, which frees them too)
      act(step(to, [q]) ?? { p: q, dir: DIRS.find((d) => at[q][to] === at[q][i] + Rules.DX[d] + Rules.DY[d] * L.w) ?? null, grab: false }); continue;
    }
    if (onIt >= 0) { const to = alone(i, onIt, (u) => !owner.has(at[onIt][u])); if (to < 0) return { stuck: "they can't walk off", beats, S }; act(step(to, [onIt])); continue; }
    const go = next(i, R.players.map((O) => O.item)); if (!go) return { stuck: 'no way on from ' + X.show(i), beats, S };
    if (go.p === undefined) { const s = step(go.to); if (!s) return { stuck: 'no press leads on', beats, S }; act(s); continue; }
    const way = cross(go, go.p); if (!way) return { stuck: 'the crossing did not work', beats, S }; for (const s of way) act(s);
  }
  return S.won ? { beats, S } : { stuck: 'too long', beats, S };
}

// one beat with the page's own rules
export const playBeat = (Rules, S, s) => { for (let t = 0; t < Rules.MOVE; t++) Rules.step(S, [0, 1].map((p) => (s?.p === p ? (s.use ? { use: !t } : { dir: t ? null : s.dir, grab: s.grab }) : {}))); return S; };
// a game in which want(S) comes true at the end of a beat, from the start to the win: the way out as winFrom plays it, then (if it doesn't happen there) somebody
// wandering off it at random; once it has happened nobody presses for `hold` beats, and from there winFrom goes on to the end. { beats, at } or null
export function gameWith(Rules, n, P, want, hold = 5, seed = 3) {
  const way = winFrom(Rules, n, P); if (way.stuck) return null; const S = Rules.start(n), on = [copy(S)]; let begin = null;
  const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
  for (const [i, s] of way.beats.entries()) { playBeat(Rules, S, s); if (S.won) break; on.push(copy(S)); if (want(S)) { begin = way.beats.slice(0, i + 1); break; } }
  for (let g = 0; g < 4000 && !begin; g++) {
    const k = Math.floor(rnd() * on.length), T = copy(on[k]), more = [];
    for (let b = 0; b < 40 && !T.won; b++) { let s = { p: rnd() < 0.5 ? 0 : 1, dir: Math.floor(rnd() * 4), grab: false }; const U = copy(T); Rules.step(U, [0, 1].map((p) => (p === s.p ? { dir: s.dir } : {})));
      if (rnd() < 0.2 || !atRest(Rules, T) || !U.events.some((e) => e.t === 'act' && e.p === s.p)) s = null; more.push(s);      // only presses that do something at once: the page keeps the others for later
      playBeat(Rules, T, s); if (want(T)) { begin = [...way.beats.slice(0, k), ...more]; break; } }
  }
  if (!begin) return null; const T = Rules.start(n), beats = [...begin, ...Array(hold).fill(null)]; for (const s of beats) playBeat(Rules, T, s);
  const end = winFrom(Rules, n, P, T); return end.stuck ? null : { beats: [...beats, ...end.beats], at: begin.length };
}
