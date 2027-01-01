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
  const own = /<script id="cube-hints">([\s\S]*?)<\/script>/.exec(fs.readFileSync(page, 'utf8'))?.[1]; if (own) Hints = vm.runInNewContext(part('cube-solver') + own + ';Hints', {});      // the hints are what is checked, so they are the page's own
}
export function loadRules(edit) { const R = vm.runInNewContext(source + ';Rules', {}); edit?.(R.LEVELS); return R; }

// The search itself lives in the page (its cube-solver script), as the level designer (#430) uses it too. It always comes from the page as it
// is now, even when the rules are those of another copy.
const now = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../cube-cooperation.html'), 'utf8'), part = (id) => new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`).exec(now)[1];
export const { Solver, Design } = vm.runInNewContext(part('cube-solver') + part('cube-design') + ';({ Solver, Design })', {});
export let Hints = vm.runInNewContext(part('cube-solver') + part('cube-hints') + ';Hints', {});
export const pause = () => new Promise(setImmediate);                 // so Ctrl+C and the time limits still work
export const explore = (Rules, n, who, lasers, avoid = false, more = {}) => Solver.explore(Rules, n, who, lasers, avoid, { pause, ...more });
export const { atRest, schedule, carried } = Solver;
export const ARROWS = '^>v<';
export const best = [], plans = [];
export const shortest = async (n) => (best[n] ??= await explore(loadRules(), n, [0, 1], 'real', true));
// a level with enemies (#432) needs more than the shortest way: see cc-foes.mjs
const proofs = [];
export const proofFor = async (n) => (proofs[n] ??= await (await import('./cc-foes.mjs')).prove(loadRules(), n));
export async function planFor(n) { if (!(n in plans) && loadRules().LEVELS[n].foes) { const F = await import('./cc-foes.mjs'), R = loadRules(), w = F.winFrom(R, n, await proofFor(n)); plans[n] = w.stuck ? null : w.beats; }
  if (!(n in plans)) { const { plan } = await shortest(n); plans[n] = plan && await schedule(loadRules(), n, plan); } return plans[n]; }
// the page's text with more levels, the last ones over again, so that nothing about it can count on how many there are
export function withLevels(text, k) {
  const at = text.indexOf('  // ---- the parts of a level that never change'); if (at < 0) throw new Error('no place for more levels');
  return text.slice(0, at) + `  for (let i = 0; LEVELS.length < ${k}; i++) LEVELS.push(LEVELS[i]);\n` + text.slice(at);
}
// the page as it was with its first five levels (#423), or its first ten (TEN, #434): for saves and devices that still have it
export const TEN = '22d5478', FIFTEEN = '085a760';                   // ... and with fifteen, before Ice Friends came in as level 6 (#452)
export const oldPage = (at = 'dcdb9f6') => execFileSync('git', ['-C', path.dirname(fileURLToPath(import.meta.url)), 'show', `${at}:../cube-cooperation.html`], { maxBuffer: 1 << 26 });

export const bodiesOf = (S) => [...S.players, ...S.blocks];
// is anybody where they can't be? Players may share ordinary floor, as they always could; everything else has a square to itself
export function clash(Rules, S) {
  const L = Rules.level(S.level), all = bodiesOf(S), c = (o) => o.y * L.w + o.x;
  for (let i = 0; i < all.length; i++) {
    const t = L.tile[c(all[i])];
    if (t === undefined || t === '#' || (t === '_' && !S.lifts.some((l, k) => Rules.liftCell(S, k) === c(all[i])))) return `body ${i} is on ${t}`;
    for (let j = i + 1; j < all.length; j++) if (c(all[i]) === c(all[j]) && (i > 1 || j > 1 || Rules.single(t))) return `bodies ${i} and ${j} are in one square`;
  }
  return null;
}
export const waiting = (Rules, S) => { const T = JSON.parse(JSON.stringify(S)); Rules.carry(T); return bodiesOf(T).some((o) => o.m) || T.lifts.some((l) => l.m); };   // a teleporter that's just about to go

// The tips for the item keys (Q and .), read by the page itself after every single tick for n ticks: '00' neither shows, '10' player 1's does.
// One tick at a time on purpose: a tip that goes on and off every tick looks right to anything that steps an even number (#432)
export const tipsFor = (n) => `(() => { const now = () => [0, 1].map((p) => +document.getElementById('tipu' + p).classList.contains('on')).join(''), seen = [now()]; for (let i = 0; i < ${n}; i++) { window.__cc.step(1); seen.push(now()); } return seen; })()`;
// where nobody can hold anything: playing, then paused twice, an odd number of ticks apart. Returns every reading that wasn't '00', by where it was
export async function strayTips(C) {
  const seen = { play: await C.ev(tipsFor(30)) };
  for (const at of ['paused', 'paused again']) { await C.press('Escape'); if (await C.ev('window.__cc.screen') !== 'pause') return 'it did not pause'; seen[at] = await C.ev(tipsFor(3)); await C.ev(`document.getElementById('resumeBtn').click(), true`); seen['after ' + at] = await C.ev(tipsFor(1)); }
  const stray = Object.entries(seen).filter(([, a]) => a.some((t) => t !== '00')).map(([k, a]) => k + ': ' + a.join(' ')); return stray.length ? stray : null;
}
