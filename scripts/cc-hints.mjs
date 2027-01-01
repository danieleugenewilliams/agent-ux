// Cube Cooperation (#452): somebody who does just what the hint button says. Used by cc-levels.mjs and cc-two.mjs; it is not a check by itself.
// It asks for a hint, does that one leg with the page's own Rules.step (waiting for lasers, and seeing to the enemies' timing, as a person would), and asks
// again from where it then is. It never looks at a way out of its own, so a hint that is wrong, goes round in circles or only fits the start can't win.
import { Hints, Solver, pause, atRest } from './cc-solver.mjs';
import { playBeat } from './cc-foes.mjs';

const DIRS = [0, 1, 2, 3], copy = (o) => JSON.parse(JSON.stringify(o));
export const spot = (S) => Hints.spot(S);
export const ask = (Rules, S, more = {}) => Hints.ask(Rules, Solver, S, { pause, ...more });
export const rest = (Rules, S) => { const R = copy(S); Rules.step(R, [{}, {}]); return atRest(Rules, R) && R.players.every((P) => !P.zap) && !R.oops ? R : null; };      // a square's last tick is the next beat's first

// does the leg H from S; gives back the beats it took, or a text that says what was wrong. S is left where it ends
export function doLeg(Rules, S, H) {
  const beats = [], act = (s) => { beats.push(s); playBeat(Rules, S, s); }, calm = () => { for (let w = 0; w < 120 && !S.won && !rest(Rules, S); w++) act(null); };
  const L = Rules.level(S.level), owner = new Set(L.ground), cell = (P) => P.y * L.w + P.x, { p } = H;
  calm(); if (S.won) return beats;
  if (H.what === 'stay') { for (let w = 0; w < 60 && S.players.some((P) => P.caught); w++) act(null); return S.players.some((P) => P.caught) ? 'staying there freed nobody' : beats; }
  if (H.what === 'cross' || H.what === 'free' || H.what === 'off') {
    // over enemy ground: any timing will do that gets there without being caught, and only the player who was named walks. The one with the item may use it
    const key = (T) => JSON.stringify([T.players.map((O) => [O.x, O.y, O.item, O.use, O.caught]), T.foes]), seen = new Set([key(S)]), q = [{ T: copy(S), up: null, s: null }], [x, y] = H.path[H.path.length - 1];
    for (let i = 0; i < q.length && i < 60000; i++) for (const s of [null, ...DIRS.map((dir) => ({ p, dir, grab: false })), ...(H.item === 1 || H.item === 2 ? [{ p: H.by, use: true }] : [])]) {
      const T = playBeat(Rules, copy(q[i].T), s), P = T.players[p]; if (P.caught) continue; const R = T.won ? T : rest(Rules, T); if (!R) continue;
      const there = P.x === x && P.y === y, done = there && (!H.keep || !!P.item); if (!done && H.what === 'cross' && !owner.has(cell(P)) && cell(P) !== cell(S.players[p])) continue;
      const id = key(T); if (seen.has(id)) continue; seen.add(id); q.push({ T, up: q[i], s });
      if (done) { const r = []; for (let N = q[q.length - 1]; N.up; N = N.up) r.unshift(N.s); for (const b of r) act(b); return beats; }
    }
    // (they can't get there, or off it, without being caught as well: then both are sent back, and that frees them too)
    if (H.what === 'free' || H.what === 'off') { for (const [u, v] of H.path.slice(1)) { const P = S.players[p]; if (P.caught) break; act({ p, dir: DIRS.find((d) => P.x + Rules.DX[d] === u && P.y + Rules.DY[d] === v) ?? null, grab: false }); } if (H.what === 'off') return beats; for (let w = 0; w < 60 && S.players.some((P) => P.caught); w++) act(null); if (!S.players.some((P) => P.caught)) return beats; }
    return `no timing gets player ${p + 1} over there: ${H.what} ${H.path}`;
  }
  for (const to of H.spots.slice(1)) {
    let done = false;
    for (let w = 0; w < 60 && !done; w++) {                // a press by that player that leads just there, with nobody hit. If there is none yet, wait for the lasers
      for (const grab of H.what === 'pull' ? [true] : [false]) for (const dir of DIRS) {
        if (done) break; const T = copy(S); let hit = false, more = 0; playBeat(Rules, T, { p, dir, grab }); const zap = (A) => A.players.some((P) => P.zap); hit ||= zap(T);
        for (; !T.won && !hit && !rest(Rules, T) && more < 60; more++) { playBeat(Rules, T, null); hit ||= zap(T); }
        if (!hit && spot(rest(Rules, T) ?? T) === to) { act({ p, dir, grab }); for (let m = 0; m < more; m++) act(null); done = true; }
      }
      if (!done) act(null);
    }
    if (!done) return `player ${p + 1} can't do that: ${H.what} ${JSON.stringify(H.path)}`;
    if (S.won) break;
  }
  return beats;
}

// from S to the win, doing only what the hints say. { won, legs, beats, ms: the longest answer } or { stuck }
export async function followHints(Rules, from, { max = 120, asked = ask, charts = [] } = {}) {
  const S = copy(from), legs = [], beats = []; let ms = 0;
  while (!S.won) {
    if (legs.length >= max) return { stuck: `not out after ${max} hints`, legs, beats, S };
    const t = performance.now(), was = JSON.stringify(S), H = await asked(Rules, S, { charts }); ms = Math.max(ms, performance.now() - t);
    if (JSON.stringify(S) !== was) return { stuck: 'asking changed the game', legs, beats, S };
    if (H.no) { if (H.no === 'won') { for (let w = 0; w < 60 && !S.won; w++) { beats.push(null); playBeat(Rules, S, null); } if (S.won) break; } return { stuck: `hint ${legs.length + 1} says ${H.no}`, legs, beats, S }; }
    legs.push(H); const r = doLeg(Rules, S, H); if (typeof r === 'string') return { stuck: `hint ${legs.length}: ${r}`, legs, beats, S }; beats.push(...r);
  }
  return { won: true, legs, beats, S, ms };
}

// n places somebody might be in the middle of: wandering about from the start with any presses at all, always the same ones
export function places(Rules, n, count, seed = 7) {
  const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32, out = [];
  for (let g = 0; g < count; g++) {
    const S = Rules.start(n), long = 40 + Math.floor(rnd() * 400); let p = 0, dir = 0;
    for (let b = 0; b < long && !S.won; b++) { if (rnd() < 0.15) p = 1 - p; if (rnd() < 0.5) dir = Math.floor(rnd() * 4); playBeat(Rules, S, rnd() < 0.1 ? { p, use: true } : { p, dir, grab: rnd() < 0.3 }); }
    if (S.won) g--; else out.push(S);
  }
  return out;
}
