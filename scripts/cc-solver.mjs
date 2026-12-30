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

// The search itself lives in the page (its cube-solver script), as the level designer (#430) uses it too. It always comes from the page as it
// is now, even when the rules are those of another copy.
const now = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../cube-cooperation.html'), 'utf8'), part = (id) => new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`).exec(now)[1];
export const { Solver, Design } = vm.runInNewContext(part('cube-solver') + part('cube-design') + ';({ Solver, Design })', {});
const pause = () => new Promise(setImmediate);                 // so Ctrl+C and the time limits still work
export const explore = (Rules, n, who, lasers, avoid = false, more = {}) => Solver.explore(Rules, n, who, lasers, avoid, { pause, ...more });
export const { atRest, schedule, carried } = Solver;
export const ARROWS = '^>v<';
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
