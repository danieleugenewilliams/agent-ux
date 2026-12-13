'use strict';
// ===========================================================================
// I1: the icon set. Every icon in the game is drawn here as inline SVG on a 24×24 grid, in one style: a rounded 2-unit
// outline in the game's ink, a flat fill in the thing's colour (metal parts: a two-stop metal gradient, lit from the top
// left like the mech), and one white highlight band on the lit edge. One hidden <svg> sprite holds a <symbol> per icon
// (Icons.mount puts it in the page); icon(name) draws one with <use>, and iconTex(name) rasterises one for a world sprite.
// ICONS[name] = [word (its aria-label), emoji aliases (input only: lookups accept them, nothing renders them), markup].
// ===========================================================================
const ICON_INK = '#14182a';
// (the drawing helpers stay inside: only the set, its gradients and their markup come out)
const { ICONS, ICON_GRADS, ICON_DEFS } = (() => {
const INK = ICON_INK;
// the fills: a metal or colour gradient (lit top left), by name: url(#rbg-<name>)
const ICON_GRADS = {
  steel: ['#f4f7fb', '#8b95aa'], dark: ['#9aa4b8', '#4a5368'], gold: ['#ffe98a', '#f0a000'], red: ['#ff8a96', '#e0283c'],
  orange: ['#ffc07a', '#e8670a'], green: ['#9af5b9', '#1fb85a'], blue: ['#9cc8ff', '#2f6fe0'], purple: ['#c3a8ff', '#6a3fe6'],
  pink: ['#ffa8cf', '#e23d86'], yellow: ['#fff09a', '#f2b90c'], cyan: ['#b4fbff', '#1cc8e0'], teal: ['#7fe0c8', '#1f8a72'],
  wire: ['#a8dcff', '#2f8fd0'], violet: ['#d9cbff', '#8a6cf0'], iron: ['#c4c8cf', '#5c616b'], carbon: ['#545b6c', '#14161c'],   // (#72: the metals)
  lime: ['#e6ff9e', '#6fb514'],   // (#120: the Ninja's green and its jet boots)
};
const ICON_DEFS = Object.entries(ICON_GRADS).map(([k, [a, b]]) => `<linearGradient id="rbg-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('');
// markup helpers: a filled, outlined shape; the same without an outline (n); a highlight band; a thick line with an
// outline (ln: an ink stroke 4 wider under the colour, so its edge matches a shape's outline)
const G = (k) => `url(#rbg-${k})`;
const pa = (d, f, x = '') => `<path d="${d}" fill="${f}"${x}/>`;
const pn = (d, f) => pa(d, f, ' stroke="none"');
const ci = (cx, cy, r, f, x = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"${x}/>`;
const cn = (cx, cy, r, f) => ci(cx, cy, r, f, ' stroke="none"');
const re = (x, y, w, h, rx, f, xx = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${xx}/>`;
const rn = (x, y, w, h, rx, f) => re(x, y, w, h, rx, f, ' stroke="none"');
const hl = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.6"/>`;
// (a line's colour is solid: a gradient on a straight line's zero-width box would draw nothing; the mid of the gradient)
const solid = (c) => { const m = /^url\(#rbg-(\w+)\)$/.exec(c); if (!m) return c; const [a, b] = ICON_GRADS[m[1]].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  return '#' + a.map((v, i) => Math.round(v * 0.4 + b[i] * 0.6).toString(16).padStart(2, '0')).join(''); };
const ln = (d, c, w = 2.6, cap = 'round') => `<path d="${d}" fill="none" stroke-width="${w + 4}" stroke-linecap="${cap}"/><path d="${d}" fill="none" stroke="${solid(c)}" stroke-width="${w}" stroke-linecap="${cap}"/>`;
const rot = (a, s, cx = 12, cy = 12) => `<g transform="rotate(${a} ${cx} ${cy})">${s}</g>`;
const f1 = (v) => +v.toFixed(2);
// a star of n points (outer R, inner r) round (cx, cy), the first point straight up
const starD = (cx, cy, R, r, n = 5, a0 = -90) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const a = (a0 + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; return f1(cx + Math.cos(a) * q) + ' ' + f1(cy + Math.sin(a) * q); }).join(' L') + ' Z';
// a gear of n teeth: outer R, root r
const gearD = (cx, cy, R, r, n) => { const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, w = Math.PI / n;
  for (const [da, q] of [[-w * 0.95, r], [-w * 0.45, R], [w * 0.45, R], [w * 0.95, r]]) pts.push(f1(cx + Math.cos(a + da) * q) + ' ' + f1(cy + Math.sin(a + da) * q)); }
  return 'M' + pts.join(' L') + ' Z'; };
// #82: digits as stroke paths (an icon has no font glyphs): [digit, cx, cy] each, 3.4 wide and 5.4 tall
const digitsD = (list) => list.map(([n, x, y]) => {
  const X = (d) => f1(x + d), Y = (d) => f1(y + d);
  return ({ 1: `M${X(-1.3)} ${Y(-1.5)} L${X(0.3)} ${Y(-2.7)} L${X(0.3)} ${Y(2.7)}`,
    2: `M${X(-1.6)} ${Y(-1.3)} C${X(-1.5)} ${Y(-3.3)} ${X(1.7)} ${Y(-3.3)} ${X(1.7)} ${Y(-1.2)} C${X(1.7)} ${Y(0.2)} ${X(-1.6)} ${Y(1.2)} ${X(-1.7)} ${Y(2.7)} L${X(1.8)} ${Y(2.7)}`,
    3: `M${X(-1.6)} ${Y(-2.7)} L${X(1.6)} ${Y(-2.7)} L${X(-0.2)} ${Y(-0.5)} C${X(2.3)} ${Y(-0.6)} ${X(2.3)} ${Y(2.8)} ${X(-0.1)} ${Y(2.8)} C${X(-0.9)} ${Y(2.8)} ${X(-1.5)} ${Y(2.4)} ${X(-1.8)} ${Y(1.9)}`,
    4: `M${X(0.9)} ${Y(2.7)} L${X(0.9)} ${Y(-2.7)} L${X(-1.8)} ${Y(1.1)} L${X(1.9)} ${Y(1.1)}` })[n];
}).join(' ');
// the shared pieces
const HEART = 'M12 20.6 C6.2 16.8 2.6 13.4 2.6 8.9 C2.6 5.8 4.9 3.6 7.6 3.6 C9.5 3.6 11.1 4.6 12 6.3 C12.9 4.6 14.5 3.6 16.4 3.6 C19.1 3.6 21.4 5.8 21.4 8.9 C21.4 13.4 17.8 16.8 12 20.6 Z';
const SHIELD = 'M12 2.6 L20.4 5.4 L20.4 11.4 C20.4 16.4 16.8 19.7 12 21.4 C7.2 19.7 3.6 16.4 3.6 11.4 L3.6 5.4 Z';
const BOLT = 'M13.8 2.4 L4.6 13.6 L10.8 13.6 L9.4 21.6 L19.4 9.6 L13.2 9.6 Z';
const STAR = starD(12, 12.8, 10, 4.3);
const battery = (lv, c) => re(6, 4.6, 12, 17, 2.6, G('steel')) + re(9.4, 2.2, 5.2, 2.4, 0.8, G('dark')) + rn(8.4, 21.6 - 2.4 - lv, 7.2, lv, 1, c) + hl('M8 7.4 L8 12');
const flame = (c1, c2) => pa('M12 2.4 C13.2 6.6 18.6 8.6 18.6 14.6 C18.6 18.6 15.6 21.6 12 21.6 C8.4 21.6 5.4 18.6 5.4 14.6 C5.4 11.4 7.4 9.6 8.4 8 C9 10.4 9.9 11.4 10.9 12 C10.9 8.6 10.9 5.6 12 2.4 Z', c1)
  + pn('M12 12.6 C13.6 14.6 15.5 15.6 15.5 17.6 C15.5 19.6 14 20.4 12 20.4 C10 20.4 8.5 19.6 8.5 17.6 C8.5 16 10.1 15 12 12.6 Z', c2);
// a pair of mech legs mid-stride (🦿, the Walker, 🔍's limp: x = a crack drawn over it)
const legs2 = (x) => re(6.4, 2.4, 11.2, 4.6, 1.8, G('dark')) + ln('M9.4 6.6 L7.4 12.2 L6.8 17.6 M14.6 6.6 L16.6 12.2 L17.2 17.6', G('steel'), 3.6)
  + re(2.4, 17.2, 7.8, 4.2, 1.4, G('dark')) + re(13.8, 17.2, 7.8, 4.2, 1.4, G('dark')) + ci(7.4, 12.2, 2.2, G('orange')) + ci(16.6, 12.2, 2.2, G('orange')) + x;
// the UI symbols (✔ ✖ ▶ ...) draw in the svg's CSS color: white (.ic), so they read on a coloured button and a dark
// panel alike, and ink on a light one (#85)
const UI = 'currentColor';
const ICONS = {
  // ---- the HUD and the world's sprites ----
  energy: ['energy', ['❤️', '❤'], pa(HEART, G('red')) + hl('M5.2 9 C5.2 7.2 6.4 6 8 6')],
  wrench: ['wrench', ['🔧'], rot(45, pa('M9.8 1.6 L9.8 5.4 L14.2 5.4 L14.2 1.6 A6 6 0 0 1 14.6 11.4 L14.6 20.2 A2.6 2.6 0 0 1 9.4 20.2 L9.4 11.4 A6 6 0 0 1 9.8 1.6 Z', G('steel')) + cn(12, 18.6, 1.1, INK) + hl('M10.9 12.4 L10.9 16'))],
  jump: ['jump', ['⤴️', '⤴'], ln('M3.6 17.6 L9.4 17.6 Q15.4 17.6 15.4 11.6 L15.4 9.6', G('cyan'), 3.4, 'butt') + pa('M10 10.2 L15.4 3.2 L20.8 10.2 Z', G('cyan')) + pn('M13.7 9 L17.1 9 L17.1 11.8 L13.7 11.8 Z', '#5fe3f2')],
  legs: ['legs', ['🦿'], legs2('')],
  star: ['star', ['⭐', '★'], pa(STAR, G('gold')) + hl('M9.2 10.2 L10.8 10.1 L12 6.6')],
  goldstar: ['gold star', ['🌟'], pa(starD(11, 13.4, 8.8, 3.8), G('gold')) + hl('M8.6 11.2 L10 11.1 L11 8.2') + pa(starD(19.4, 4.6, 3.4, 1.2, 4), '#fff6c2')],
  wave: ['wave', ['🌊'], pa('M2.6 17.4 C5.2 17.4 6.4 15.2 7.2 12.8 C8.6 8.6 11.6 5.4 15.6 5.4 C18.6 5.4 20.8 7.4 20.8 10.2 C19 9 16.4 9.2 15.2 11.2 C14.2 13 15.2 15.2 17.6 15.4 C19.2 15.5 20.6 14.8 21.4 13.8 L21.4 21.4 L2.6 21.4 Z', G('blue')) + hl('M9.4 12 C10.4 9.4 12.4 7.6 15 7.4')],
  boot: ['kick', ['🦶'], pa('M7.6 2.6 L13.4 2.6 L13.4 12 L7.6 12 Z', G('steel')) + pa('M2.6 19.8 L2.6 16.4 Q2.6 13.2 6.4 13.2 L14.6 13.2 Q21.4 13.6 21.4 18.6 L21.4 19.8 Z', G('steel'))
    + pa('M2.6 19.4 L21.4 19.4 L21.4 21.4 L2.6 21.4 Z', G('dark')) + ci(10.5, 12.4, 2.6, G('orange')) + hl('M9.4 4.6 L9.4 9') + hl('M5 16.4 L8 15.6')],
  aim: ['aim', ['🎯'], ci(12, 12, 9.4, G('red')) + cn(12, 12, 6.2, '#fff') + cn(12, 12, 3.2, '#ff4d5e') + ln('M12 1.6 L12 6.6 M12 17.4 L12 22.4 M1.6 12 L6.6 12 M17.4 12 L22.4 12', '#fff', 1.4, 'butt')],
  bolt: ['bolt', ['🔩'], rot(40, pa('M9.4 10 L14.6 10 L14.6 19.4 Q14.6 20.8 12 20.8 Q9.4 20.8 9.4 19.4 Z', G('steel')) + `<path d="M9.4 13.6 L14.6 12.6 M9.4 17 L14.6 16" fill="none"/>`
    + pa('M4.8 6 L8 4 L16 4 L19.2 6 L19.2 8.6 Q19.2 10.4 17.4 10.4 L6.6 10.4 Q4.8 10.4 4.8 8.6 Z', G('steel')) + hl('M7.6 6.4 L16.4 6.4'))],
  world: ['world', [], pa('M1.6 20.6 L8.6 8.4 L11.6 12.6 L15.4 5.4 L22.4 20.6 Z', G('steel')) + pa('M12.9 10.4 L15.4 5.4 L18.2 11.4 L16.6 10.4 L15.2 12 L14 10.6 Z', '#ffffff') + pa('M6.6 11.8 L8.6 8.4 L10.3 10.8 L9 10.4 L7.8 11.6 Z', '#ffffff') + hl('M9.6 16.6 L12.4 12.8')],
  // #167 slice 5: a summit: a snowy mountain with a flag on its top
  summit: ['summit', [], pa('M1.6 21.4 L9.6 9.6 L12.4 13 L15.2 8.8 L22.4 21.4 Z', G('steel')) + pa('M12.9 11.6 L15.2 8.8 L17.6 12.8 L16.2 12 L15 13.2 L13.9 12.2 Z', '#ffffff') + ln('M15.2 8.8 L15.2 1.8', '#e8ecf2', 1.2, 'butt') + pa('M15.6 2 L21.4 3.6 L15.6 5.4 Z', G('red'))],
  // #167 slice 3: a boxing / battle ring (the boys' page 1): its corner posts, three ropes and the canvas floor
  ring: ['ring', [], re(1.6, 17, 20.8, 4.6, 1.4, G('blue')) + re(2, 4, 2.8, 14.4, 1.2, G('red')) + re(19.2, 4, 2.8, 14.4, 1.2, G('blue')) + ln('M4.8 7.4 L19.2 7.4 M4.8 10.6 L19.2 10.6 M4.8 13.8 L19.2 13.8', '#ffffff', 1.3, 'butt')],
  search: ['search', ['🔍'], ln('M15.6 15.6 L20.4 20.4', G('orange'), 3.4) + ci(10, 10, 7.6, G('steel')) + ci(10, 10, 4.8, '#bff3ff') + hl('M7.4 8.6 C7.8 7.6 8.6 7 9.6 6.8')],
  bag: ['bag', ['🎒'], ln('M8.8 6.4 L8.8 5 Q8.8 2.6 12 2.6 Q15.2 2.6 15.2 5 L15.2 6.4', G('dark'), 1.6) + re(4.6, 6, 14.8, 15.4, 4, G('blue')) + re(7.4, 13.4, 9.2, 6, 2, '#2f62c8') + re(10.4, 11.2, 3.2, 3.6, 0.8, G('steel')) + hl('M6.8 9 L6.8 13')],
  family: ['parents', ['👪'], ci(16.4, 6.6, 3.2, G('pink')) + pa('M11.2 21.4 L11.2 15.8 Q11.2 11.4 16.4 11.4 Q21.6 11.4 21.6 15.8 L21.6 21.4 Z', G('pink')) + ci(7.6, 6.6, 3.2, G('blue')) + pa('M2.4 21.4 L2.4 15.8 Q2.4 11.4 7.6 11.4 Q12.8 11.4 12.8 15.8 L12.8 21.4 Z', G('blue')) + hl('M4.6 14.6 L4.6 18')],
  lock: ['locked', ['🔒'], ln('M7.6 10.4 L7.6 7.6 Q7.6 3.2 12 3.2 Q16.4 3.2 16.4 7.6 L16.4 10.4', G('steel'), 2.4, 'butt') + re(4.4, 10, 15.2, 11.4, 2.6, G('gold')) + cn(12, 14.6, 1.7, INK) + rn(11.2, 15, 1.6, 3.6, 0.6, INK) + hl('M6.6 12.4 L6.6 18')],
  home: ['home', ['🏠'], pa('M5.2 10 L18.8 10 L18.8 21.4 L5.2 21.4 Z', '#eef1f7') + re(10, 14.4, 4, 7, 1, '#3a4157') + pa('M2.4 11.6 L12 3 L21.6 11.6 Z', G('orange')) + hl('M6 9.8 L11.6 5')],
  // #58: a recruit (a squadmate that hasn't earned its saved place yet): a rank chevron, gold, on its squad chip
  recruit: ['recruit', [], pa('M2.6 9.6 L12 3.2 L21.4 9.6 L21.4 14.6 L12 8.2 L2.6 14.6 Z', G('gold')) + pa('M5.6 17.2 L12 12.8 L18.4 17.2 L18.4 21 L12 16.6 L5.6 21 Z', G('orange')) + hl('M4.6 10.4 L11 6')],
  sleep: ['sleeping', ['💤'], pa('M2.8 10.2 L13 10.2 L13 12.8 L7.6 18.6 L13 18.6 L13 21.2 L2.8 21.2 L2.8 18.6 L8.2 12.8 L2.8 12.8 Z', G('cyan')) + pa('M14.4 2.8 L21.2 2.8 L21.2 4.8 L17.4 8.9 L21.2 8.9 L21.2 10.9 L14.4 10.9 L14.4 8.9 L18.2 4.8 L14.4 4.8 Z', G('cyan'))],
  warn: ['warning', ['⚠️', '⚠'], pa('M12 2.8 L21.8 20.6 L2.2 20.6 Z', G('yellow')) + rn(10.9, 8.4, 2.2, 6.6, 1.1, INK) + cn(12, 17.4, 1.3, INK)],
  robot: ['robot', ['🤖'], ln('M12 3.4 L12 5.6', G('dark'), 1.4) + ci(12, 2.8, 1.5, G('red')) + re(1.8, 10, 2.6, 5.4, 1, G('dark')) + re(19.6, 10, 2.6, 5.4, 1, G('dark')) + re(4, 5.6, 16, 14.4, 4, G('steel'))
    + rn(6.6, 9, 10.8, 5, 2.5, INK) + cn(9.6, 11.5, 1.5, '#3ff0ff') + cn(14.4, 11.5, 1.5, '#3ff0ff') + rn(9, 16.2, 6, 1.6, 0.8, '#4a5368') + hl('M6 9 L6 13.4')],
  alert: ['alert', ['❗', '❕'], pa('M9.2 2.8 L14.8 2.8 L13.6 15 L10.4 15 Z', G('red')) + ci(12, 19.2, 2.4, G('red'))],
  kit: ['repair kit', ['🧰'], ln('M8.2 7.4 L8.2 4.6 L15.8 4.6 L15.8 7.4', G('dark'), 1.6) + re(2.4, 7, 19.2, 14, 2.4, G('red')) + `<path d="M2.4 12.4 L21.6 12.4" fill="none"/>` + re(10, 10.6, 4, 3.8, 0.8, G('steel')) + hl('M4.6 9.4 L19.4 9.4')],
  // ---- weapons ----
  gun: ['cannon', ['🔫'], re(10.4, 8.6, 10.4, 5.6, 1.2, G('dark')) + re(19, 7.4, 3, 8, 1, G('orange')) + re(2.4, 6.4, 10, 10.2, 2.6, G('steel')) + pa('M4.4 16 L9.6 16 L8.6 21.4 L4.4 21.4 Z', G('dark')) + rn(4.4, 10.4, 6, 2, 0.6, '#ff8a1f') + hl('M4.6 8.6 L10 8.6')],
  punch: ['punch', ['👊'], re(6, 17, 12, 4.6, 1.2, G('orange')) + re(3.6, 4.4, 16.8, 13.4, 3.6, G('steel')) + `<path d="M7.8 4.8 L7.8 10.4 M12 4.8 L12 10.4 M16.2 4.8 L16.2 10.4" fill="none"/>`
    + pa('M3.6 11.2 L13 11.2 Q15 11.2 15 13.2 Q15 15.2 13 15.2 L4.4 15.2', G('steel')) + hl('M5.6 6.6 L5.6 9')],
  em: ['magnet', ['🧲'], ln('M7 5.6 L7 12 A5 5 0 0 0 17 12 L17 5.6', G('red'), 4.4, 'butt') + re(4.2, 2.6, 5.6, 4.4, 1, G('steel')) + re(14.2, 2.6, 5.6, 4.4, 1, G('steel')) + hl('M5.2 9 L5.2 12.2')],
  rail: ['rail gun', ['☄️', '☄'], ln('M2.8 14.4 L10.6 9.6 M3.4 20.6 L12.4 11.6 M9.6 21.2 L14.4 13.4', G('pink'), 2.2) + ci(15.8, 8.2, 5.2, G('pink')) + cn(15.8, 8.2, 2.4, '#fff')],
  // ---- parts (metal, with the part's colour as the accent) ----
  armour: ['armour', ['🛡️', '🛡'], pa(SHIELD, G('steel')) + pn('M12 5.6 L17.6 7.5 L17.6 11.5 C17.6 15 15.2 17.3 12 18.5 C8.8 17.3 6.4 15 6.4 11.5 L6.4 7.5 Z', G('purple')) + hl('M5.4 7 L5.4 11.6')],
  battery: ['battery', ['🔋'], battery(10.4, G('green'))],
  motor: ['motor', ['⚙️', '⚙'], pa(gearD(12, 12, 10.2, 7.6, 8), G('steel')) + ci(12, 12, 4, G('orange')) + cn(12, 12, 1.5, INK) + hl('M6.2 9.4 C6.8 7.8 8 6.6 9.6 6.1')],
  wiring: ['wiring', ['🔌'], ln('M12 15.6 Q12 20.4 17 20.4 L21.4 20.4', G('wire'), 2.4) + re(8.2, 2.2, 2.4, 4.6, 0.8, G('steel')) + re(13.4, 2.2, 2.4, 4.6, 0.8, G('steel')) + pa('M5.8 6.4 L18.2 6.4 L18.2 11 Q18.2 15.6 13.8 15.6 L10.2 15.6 Q5.8 15.6 5.8 11 Z', G('wire')) + hl('M7.8 8.6 L7.8 11')],
  // I2: redrawn as the part itself (the shelf's piece): a heavy plate on its piston, two spikes forward
  ram: ['ram', ['🐏'], ln('M2.6 12 L8 12', G('dark'), 3.4, 'butt') + re(1.6, 8.2, 2.8, 7.6, 1, G('dark')) + pa('M15.6 3.8 L23 7.8 L15.6 11.8 Z', G('yellow')) + pa('M15.6 12.2 L23 16.2 L15.6 20.2 Z', G('yellow'))
    + re(7, 2.6, 9.6, 18.8, 2.6, G('steel')) + cn(9.6, 5.6, 1.1, INK) + cn(9.6, 18.4, 1.1, INK) + cn(14, 5.6, 1.1, INK) + cn(14, 18.4, 1.1, INK) + hl('M9.2 8.6 L9.2 15.4')],
  scope: ['scope', ['🔭'], rot(-30, re(2.4, 9.8, 4, 4.4, 1, G('dark')) + re(5.6, 8.6, 11.6, 6.8, 1.6, G('pink')) + re(16.4, 6.6, 5.4, 10.8, 1.6, G('steel')) + rn(9.6, 8.6, 1.4, 6.8, 0, '#a82464') + hl('M7.6 10.4 L15 10.4'))],
  rotor: ['rotor', ['🌀'], [0, 120, 240].map((a) => rot(a, pa('M12 12 C9.4 9.2 9.4 4.4 12.4 2.4 C15.2 4.6 14.6 9.2 12 12 Z', G('yellow')))).join('') + ci(12, 12, 2.8, G('steel'))],
  spring: ['spring', ['➰'], ln('M6.2 5.4 L17.8 7.6 L6.2 9.8 L17.8 12 L6.2 14.2 L17.8 16.4 L6.2 18.6', G('violet'), 2.6) + re(4.4, 2.2, 15.2, 3, 1, G('steel')) + re(4.4, 19, 15.2, 3, 1, G('steel'))],
  // #120: the Ninja's jet boot: a green boot with a pointed toe, the jet nozzle at its heel and its flame
  jetboots: ['jet boots', ['🥷'], pn('M1.2 14.8 L4 16.4 L1.2 18 Z', '#ffb02e') + re(3.2, 13.8, 3.6, 5.2, 1, G('dark')) + re(8, 2.6, 6.6, 10.8, 1.6, G('lime'))
    + pa('M6.4 12.2 L15.4 12.2 L22.6 19.2 L22.6 20 L6.4 20 Z', G('lime')) + re(6.4, 19.4, 16.2, 2, 0.8, G('dark')) + hl('M10 4.6 L10 10.4')],
  // #122: the Knight's sword (its rare part, and the boss wave's mark on the wave chip): a steel blade, a gold crossguard
  // and pommel, a dark grip, on the slant
  sword: ['sword', ['⚔️'], rot(45, pa('M10.6 15 L10.6 4.6 L12 1.6 L13.4 4.6 L13.4 15 Z', G('steel')) + re(6.2, 14.4, 11.6, 2.8, 1, G('gold')) + re(10.7, 17.2, 2.6, 3.6, 0.6, G('dark'))
    + ci(12, 21.6, 1.7, G('gold')) + hl('M12 4.4 L12 13'))],
  // #123: the satellite's solar panel: a blue panel of cells in a steel frame, on the slant, with its stub
  solar: ['solar panel', ['🔆'], rot(-20, re(2.6, 6.4, 18.8, 11.2, 1.2, G('blue')) + '<path d="M7.3 6.8 L7.3 17.2 M12 6.8 L12 17.2 M16.7 6.8 L16.7 17.2 M3 12 L21 12" fill="none" stroke="#173c86" stroke-width="0.9"/>' + hl('M4.4 8.2 L6 8.2'))
    + re(10.4, 18.2, 3.2, 3.8, 0.8, G('steel'))],
  // #141: the Centipede's saw (its rare part): a steel blade with its teeth along the bottom and an orange grip, on the slant
  saw: ['saw', ['🪚'], rot(-30, pa('M2.2 8.6 L16.4 8.6 L16.4 15 L2.2 12.6 Z', G('steel')) + '<path d="M2.6 12.6 L3.6 14.4 L4.8 13 L5.8 14.8 L7 13.4 L8 15.2 L9.2 13.8 L10.2 15.6 L11.4 14.2 L12.4 16 L13.6 14.6 L14.6 16.2" fill="none" stroke="#14182a" stroke-width="1"/>'
    + re(15.6, 6.4, 6.6, 11, 2.6, G('orange')) + rn(17.6, 9.4, 2.6, 5, 1.3, '#14182a') + hl('M3.8 10 L14.8 10'))],
  // #355: Razor's saw blade (its rare part): a round steel disc of raked teeth round a red hub
  blade: ['saw blade', ['💿'], pa(starD(12, 12, 10.6, 7.6, 14), G('steel')) + ci(12, 12, 3.6, G('red')) + cn(12, 12, 1.3, INK) + hl('M6.6 8.6 C7.4 7.2 8.6 6.2 10 5.8')],
  // ---- robot types: each one's own silhouette, in its armour colour ----
  charger: ['Charger', ['🐏'], re(3.6, 17, 3.4, 4.4, 1, G('dark')) + re(17, 17, 3.4, 4.4, 1, G('dark')) + re(2.4, 6.4, 19.2, 11.6, 3.4, G('purple')) + rn(5.4, 9.2, 13.2, 3.6, 1.8, INK) + rn(7, 10.2, 10, 1.6, 0.8, '#ff2f5b')
    + re(7.2, 14.6, 9.6, 4.6, 1, G('steel')) + hl('M4.6 9 L4.6 13')],
  sniper: ['Sniper', ['🔭'], re(15.6, 5.2, 6.6, 3.4, 1, G('steel')) + ln('M10.4 17.4 L9.8 21 M13.6 17.4 L14.2 21', G('dark'), 1.4) + re(9, 11, 6, 6.8, 1.4, G('teal')) + re(6.4, 2.4, 11, 9.4, 2.6, G('teal'))
    + cn(11.4, 7.1, 2.9, INK) + cn(11.4, 7.1, 1.3, '#ff2f5b') + hl('M8.4 4.6 L8.4 8')],
  drone: ['drone', ['🐝'], ln('M4.6 9.4 L19.4 9.4 M4.6 9.4 L4.6 6.6 M19.4 9.4 L19.4 6.6', G('dark'), 1.4) + `<ellipse cx="4.6" cy="5.6" rx="3.4" ry="1.3" fill="${G('steel')}"/><ellipse cx="19.4" cy="5.6" rx="3.4" ry="1.3" fill="${G('steel')}"/>`
    + ci(12, 14.4, 6.6, G('yellow')) + cn(12, 14.4, 2.6, INK) + cn(12, 14.4, 1.2, '#ff2f5b') + hl('M7.6 12.4 C8 11 9 10 10.2 9.6')],
  bouncer: ['Bouncer', ['🦘'], ln('M8.4 12.8 L15.6 14.2 L8.4 15.6 L15.6 17 L8.4 18.4', G('steel'), 1.8) + re(5.4, 18.8, 13.2, 2.8, 1, G('dark')) + re(4.4, 2.4, 15.2, 10.6, 3.4, G('blue'))
    + rn(7, 5.4, 10, 3.6, 1.8, INK) + cn(10, 7.2, 1, '#ff2f5b') + cn(14, 7.2, 1, '#ff2f5b') + hl('M6.6 5 L6.6 9')],
  // #120: a child's Ninja: a green square head with two eyes, its antenna, side blades and pointed feet
  ninja: ['Ninja', [], ln('M12 3.4 L12 5.4', G('dark'), 1.2) + ci(12, 2.6, 1.5, G('lime')) + pa('M1.4 13.4 L7.4 11.4 L7.4 15.2 Z', G('steel')) + pa('M22.6 13.4 L16.6 11.4 L16.6 15.2 Z', G('steel'))
    + pa('M7.6 16 L10.8 16 L10.8 19.4 L9.2 22.2 L7.6 19.4 Z', G('lime')) + pa('M13.2 16 L16.4 16 L16.4 19.4 L14.8 22.2 L13.2 19.4 Z', G('lime'))
    + re(6.8, 10.6, 10.4, 6, 1.6, G('lime')) + re(6.2, 5.2, 11.6, 6.2, 1.8, G('lime')) + cn(9.8, 8.3, 1.2, '#ff2f5b') + cn(14.2, 8.3, 1.2, '#ff2f5b') + hl('M8 7 L8 9.8')],
  // #120: a minion: small and grey, a round head on a box body, its antenna, no arms
  minion: ['minion', [], ln('M12 2.8 L12 5', G('dark'), 1.2) + ci(12, 2.4, 1.3, G('steel')) + re(8, 16.6, 3, 4.8, 0.8, G('dark')) + re(13, 16.6, 3, 4.8, 0.8, G('dark'))
    + re(6.6, 10.6, 10.8, 6.6, 1.8, G('iron')) + ci(12, 8.4, 3.8, G('iron')) + cn(12, 8.4, 1.3, '#ff2f5b') + hl('M8.8 12.6 L8.8 15.2')],
  // #121: your clone: the mech's chest in its orange, its steel shoulders, a dark visor with two glitch-red eyes, and a
  // glitch tear (a red and a cyan bar) across it
  // #122: a child's Knight: a tall yellow helmet with its antenna and a dark visor (two glitch-red eyes), on broad yellow shoulders
  // #141: a child's Centipede: its round orange head (a glitch-red eye, dark mandibles, red antennae) reared up over its
  // segments trailing down to the right, each on its legs
  centipede: ['Centipede', [], ln('M9.8 4 L8 1 M12.2 4.8 L15 2', G('red'), 1) + ln('M12.6 17.6 L11.6 20.4 M16.4 19.4 L16 22 M19.8 20.6 L20.6 22.8', G('dark'), 1)
    + ci(19.8, 18.4, 2.6, G('orange')) + ci(15.8, 16.4, 3, G('orange')) + ci(11.6, 13.6, 3.4, G('orange')) + ln('M3.6 10.4 Q1.4 12 2.6 14.4', '#14182a', 1.2)
    + ci(8.4, 8.6, 4.8, G('orange')) + cn(6.6, 7.4, 1.4, '#ff2f5b') + hl('M6 5.8 C6.6 5 7.4 4.6 8.2 4.4')],
  // #355: Razor (one of the boys' drawings): a jagged dark body with a glitch-red eye, a spinning saw on top like a head, two long
  // arms up and out to its red spiky guns, and long pointed blade legs
  razor: ['Razor', [], ln('M9.4 16 L4 22.4 M14.6 16 L20 22.4', G('steel'), 1.4) + ln('M8.4 11.6 L3.6 4.6 M15.6 11.6 L20.4 4.6', G('carbon'), 1.4)
    + pa(starD(3.4, 4, 2.2, 1.2, 6), G('red')) + pa(starD(20.6, 4, 2.2, 1.2, 6), G('red')) + pa(starD(12, 13.4, 6.6, 4.6, 9), G('carbon'))
    + pa(starD(12, 5.4, 3.8, 2.7, 10), G('steel')) + cn(12, 5.4, 1.1, '#ff2f5b') + cn(12, 13.6, 1.5, '#ff2f5b') + hl('M8.4 11.4 L9.4 9.8')],
  knight: ['Knight', [], ln('M12 1.8 L12 4.2', G('dark'), 1.2) + ci(12, 1.8, 1.3, G('gold')) + re(2.4, 14.2, 19.2, 8, 2.4, G('yellow')) + rn(2.4, 18.6, 19.2, 1.8, 0, '#b8860b')
    + re(6.8, 4, 10.4, 10.4, 1.8, G('yellow')) + rn(8.2, 7.6, 7.6, 2.8, 1.2, INK) + cn(10.2, 9, 0.9, '#ff2f5b') + cn(13.8, 9, 0.9, '#ff2f5b') + hl('M4.6 16.4 L4.6 18') + hl('M8.4 5.8 L8.4 6.8')],
  // #123: the satellite (the PDF on #117, page 1): a round body with a glitch-red eye between two long solar-panel wings
  satellite: ['satellite', ['🛰️', '🛰'], re(0.8, 9, 7, 6, 0.8, G('blue')) + re(16.2, 9, 7, 6, 0.8, G('blue')) + '<path d="M3.2 9.4 L3.2 14.6 M5.6 9.4 L5.6 14.6 M18.4 9.4 L18.4 14.6 M20.8 9.4 L20.8 14.6" fill="none" stroke="#173c86" stroke-width="0.8"/>'
    + ln('M7.8 12 L16.2 12', G('dark'), 1.2) + ci(12, 12, 4.6, G('steel')) + cn(12, 12, 1.6, '#ff2f5b') + ln('M12 16.6 L12 19', G('dark'), 1) + pa('M8.8 21.8 Q12 18.6 15.2 21.8 Z', G('steel')) + hl('M9.2 10.6 C9.6 9.6 10.4 8.9 11.2 8.6')],
  clone: ['clone', [], re(1.6, 4.6, 5.4, 6.6, 2.2, G('steel')) + re(17, 4.6, 5.4, 6.6, 2.2, G('steel')) + pa('M4.8 5.6 L19.2 5.6 L17.2 20.4 L6.8 20.4 Z', G('orange'))
    + rn(7.6, 8.4, 8.8, 4, 2, INK) + cn(10, 10.4, 1.3, '#ff2f5b') + cn(14, 10.4, 1.3, '#ff2f5b') + rn(1.2, 15.4, 6.4, 1.6, 0.5, '#ff2f5b') + rn(16.2, 17.6, 6.4, 1.6, 0.5, '#3ff0ff') + hl('M7.2 7.8 L8.2 14')],
  // ---- the mech's areas, body sections and leg shapes ----
  // I2: the torso is a chest plate in armour purple with steel shoulders (no face: that's the squad's robot)
  torso: ['torso', [], re(8.6, 2.2, 6.8, 3.6, 1.2, G('dark')) + re(1.6, 4.6, 5.4, 6.6, 2.2, G('steel')) + re(17, 4.6, 5.4, 6.6, 2.2, G('steel')) + pa('M4.8 5.6 L19.2 5.6 L17.2 20.4 L6.8 20.4 Z', G('purple'))
    + re(9.4, 8, 5.2, 4.6, 1.2, G('steel')) + `<path d="M9 15.6 L15 15.6 M9.6 18 L14.4 18" fill="none"/>` + hl('M7.2 7.8 L8.2 14.6')],
  power: ['power', ['⚡'], pa(BOLT, G('yellow')) + hl('M12.8 4.6 L7.4 11.4')],
  wire: ['wires', ['〰️', '〰'], ln('M3.2 12 C5.4 5.6 8.2 5.6 9.6 12 C11 18.4 13.8 18.4 15.2 12 C16.4 6.6 18.6 5.8 20.8 8.4', G('wire'), 2.8) + ci(3.2, 15, 1.8, G('orange')) + ci(20.8, 9, 1.8, G('orange'))],
  // I2: redrawn: a mech arm flexed, shoulder pad to fist
  arm: ['arms', ['💪'], ln('M6.6 8.4 L6.6 16.4', G('steel'), 4.6) + ln('M7.6 16.6 L15 10.4', G('steel'), 4.6) + re(2, 2.4, 9, 6.6, 2.4, G('orange')) + ci(6.8, 17.2, 2.9, G('dark'))
    + re(12.6, 2.2, 9.4, 9, 3, G('steel')) + `<path d="M15.8 2.4 L15.8 5.6 M18.8 2.4 L18.8 5.6" fill="none"/>` + cn(6.8, 17.2, 1, INK) + hl('M4.2 4.4 L8.6 4.4')],
  // #42: the torso and arm shapes' cards. 📦 Brute: a boxy armoured torso, side plates bolted on, a small cockpit on top
  brute: ['Brute', ['📦'], re(1.6, 7.4, 3.6, 11, 1.2, G('steel')) + re(18.8, 7.4, 3.6, 11, 1.2, G('steel')) + re(4, 5.6, 16, 15, 2.4, G('purple'))
    + re(8.4, 2, 7.2, 4.4, 1.4, G('dark')) + rn(9.8, 3.4, 4.4, 1.6, 0.8, '#3ff0ff') + rn(6.4, 15.6, 11.2, 2.6, 1, '#ffd83d')
    + cn(6.8, 8.6, 1, INK) + cn(17.2, 8.6, 1, INK) + cn(6.8, 12.6, 1, INK) + cn(17.2, 12.6, 1, INK) + hl('M6.4 7.8 L6.4 13.6')],
  // 🔺 Wedge: a sleek drone wedge from above, pointed ahead, a ducted rotor at each back corner
  wedge: ['Wedge', ['🔺'], pa('M12 2.2 L19.6 18.2 L4.4 18.2 Z', G('yellow')) + ci(4.6, 18.4, 3.4, G('dark')) + ci(19.4, 18.4, 3.4, G('dark'))
    + ln('M2.6 18.4 L6.6 18.4 M17.4 18.4 L21.4 18.4', G('steel'), 1.2) + re(10.4, 9, 3.2, 6, 1.4, G('cyan')) + hl('M11 5.4 L7.6 13')],
  // 🤜 Heavy fists: a big hydraulic fist, its piston on top
  fists: ['Heavy fists', ['🤜'], ln('M2.6 6.4 L9.4 6.4', G('steel'), 2) + re(1.6, 9.6, 6, 7, 1.6, G('dark')) + re(6.4, 5.8, 15, 14, 4, G('orange'))
    + `<path d="M11.4 6 L11.4 10.6 M15.4 6 L15.4 10.6 M19.2 6.6 L19.2 10.6" fill="none"/>` + rn(7.6, 13.4, 12.6, 3, 1.2, '#ffd83d') + hl('M8.6 8 L8.6 13')],
  // 🎯 Long barrels: a long twin barrel with a scope on top, like the Sniper's rifle
  barrels: ['Long barrels', [], rot(-24, re(9.4, 10.2, 14, 2.4, 1, G('dark')) + re(9.4, 13.2, 14, 2.4, 1, G('dark')) + re(1.4, 9.4, 9.6, 7.4, 2.2, G('orange'))
    + re(4, 5, 8.6, 3.2, 1.4, G('pink')) + rn(1.4, 16.4, 3.6, 4.4, 1, '#4a5368') + hl('M3 10.8 L9.4 10.8'))],
  mech: ['mech', ['🦾'], re(6.6, 13.2, 3.8, 7, 1, G('dark')) + re(13.6, 13.2, 3.8, 7, 1, G('dark')) + re(5, 19.4, 6.2, 2.4, 1, G('steel')) + re(12.8, 19.4, 6.2, 2.4, 1, G('steel')) + re(1.8, 7.2, 3.4, 6.8, 1.2, G('steel')) + re(18.8, 7.2, 3.4, 6.8, 1.2, G('steel'))
    + pa('M4.8 6.4 L19.2 6.4 L17.6 14 L6.4 14 Z', G('orange')) + re(8.4, 1.8, 7.2, 4.8, 1.4, G('steel')) + rn(9.8, 3.4, 4.4, 1.6, 0.8, '#3ff0ff') + hl('M7 8.4 L8 12')],
  // I2: the Walker walks: two mech footprints, one ahead of the other (the front-on pair of legs is 🦿's)
  walker: ['Walker', ['🦵'], rot(-12, re(2.4, 12.2, 7.2, 9.4, 2.6, G('steel')) + re(2.0, 9, 2.2, 3.6, 1.1, G('dark')) + re(4.9, 8.4, 2.2, 3.6, 1.1, G('dark')) + re(7.800000000000001, 9, 2.2, 3.6, 1.1, G('dark')) + `<path d="M4.0 16.4 L8.0 16.4" fill="none"/>` + hl('M4 13.2 L4 15.6'), 6, 16) + rot(-12, re(14, 4.800000000000001, 7.2, 9.4, 2.6, G('steel')) + re(13.6, 1.6, 2.2, 3.6, 1.1, G('dark')) + re(16.5, 1.0, 2.2, 3.6, 1.1, G('dark')) + re(19.4, 1.6, 2.2, 3.6, 1.1, G('dark')) + `<path d="M15.6 9.0 L19.6 9.0" fill="none"/>` + hl('M15.6 5.8 L15.6 8.2'), 17.6, 8.6)],
  hopper: ['Hopper', ['🦘'], re(9.6, 2.2, 11, 4.6, 1.8, G('dark')) + ln('M17.6 6.6 L12.6 11.8 L16.6 17.4', G('steel'), 3.4) + ci(12.6, 11.8, 2.2, G('violet')) + re(13.4, 17.2, 8.2, 4.2, 1.4, G('dark'))
    + ln('M12.4 6.6 L7.4 11.8 L11.4 17.4', G('steel'), 3.4) + ci(7.4, 11.8, 2.2, G('violet')) + re(8.2, 17.2, 8.2, 4.2, 1.4, G('dark'))],
  spider: ['Spider', ['🕷️', '🕷'], ln('M9.4 9.6 L5.6 4.4 L2.6 10.6 M14.6 9.6 L18.4 4.4 L21.4 10.6 M9.4 14 L5.4 15.6 L3.2 21.2 M14.6 14 L18.6 15.6 L20.8 21.2', G('steel'), 2)
    + ci(5.6, 4.4, 1.6, G('orange')) + ci(18.4, 4.4, 1.6, G('orange')) + ci(5.4, 15.6, 1.6, G('orange')) + ci(18.6, 15.6, 1.6, G('orange')) + re(7.4, 7.6, 9.2, 8.6, 3, G('steel')) + rn(9.4, 10.2, 5.2, 2.2, 1.1, INK) + hl('M9 9.6 L9 13.4')],
  tracks: ['Tracks', ['🚜'], pa('M5 10.6 L7.2 4.6 L16.8 4.6 L19 10.6 Z', G('orange')) + re(2, 10, 20, 11.2, 5.6, G('dark')) + ci(7.4, 15.6, 2.6, G('steel')) + ci(12, 15.6, 2.6, G('steel')) + ci(16.6, 15.6, 2.6, G('steel')) + hl('M8.4 6.8 L15.6 6.8')],
  // ---- G2 / G3 / G4 effects and advanced parts ----
  speed: ['speed', ['💨'], ln('M3 6.6 L14.4 6.6 M7.4 12 L21 12 M3 17.4 L12.6 17.4', G('cyan'), 2.8)],
  timer: ['recharge', ['⏱️', '⏱'], re(10.2, 1.8, 3.6, 3.2, 0.8, G('orange')) + ci(12, 13.4, 8.2, G('steel')) + ci(12, 13.4, 5.6, '#fff') + pn('M12 13.4 L12 7.8 A5.6 5.6 0 0 1 17.6 13.4 Z', '#3ee07a') + `<path d="M12 13.4 L12 9.4" fill="none"/>` + cn(12, 13.4, 1.3, INK)],
  sparkle: ['chrome', ['✨'], pa('M10 3 Q11 12 18 13 Q11 14 10 22 Q9 14 2 13 Q9 12 10 3 Z', G('steel')) + pa('M18 2.2 Q18.5 5.6 21.8 6.2 Q18.5 6.8 18 10.2 Q17.5 6.8 14.2 6.2 Q17.5 5.6 18 2.2 Z', '#fff')],
  rocket: ['jets', ['🚀'], rot(45, pa('M12 2.2 C15.6 4.8 16.2 9 16.2 14.4 L7.8 14.4 C7.8 9 8.4 4.8 12 2.2 Z', G('steel')) + pa('M7.8 10.6 L4.8 16.2 L7.8 15.4 Z', G('red')) + pa('M16.2 10.6 L19.2 16.2 L16.2 15.4 Z', G('red'))
    + pa('M9.4 15.2 L12 21.8 L14.6 15.2 Z', G('orange')) + ci(12, 8.6, 1.9, G('cyan')) + hl('M10 6 L9.6 11'))],
  shield: ['shield', [], pa('M2.8 17 A9.2 9.2 0 0 1 21.2 17 Z', G('cyan')) + re(7.6, 16.6, 8.8, 4.8, 1.4, G('steel')) + hl('M5.6 13.4 A6.4 6.4 0 0 1 10.6 8.4') + cn(12, 19, 1.2, '#3ff0ff')],
  bubble: ['bubble', ['🫧'], ci(12, 12, 9, G('cyan')) + hl('M6.6 10.4 A5.8 5.8 0 0 1 10.4 6.6') + cn(15.6, 15.4, 1.4, '#fff')],
  // #72: the plating metals (✨ chrome is sparkle): a gold ingot, an iron one rusting at its corner, a steel one with its
  // brushed grain, and a Carbon Alloy plate (a dark hex, its seams glowing cyan)
  goldbar: ['gold', [], pa('M2.8 18.6 L6.4 9 L17.6 9 L21.2 18.6 Z', G('gold')) + pa('M6.4 9 L8.6 5.4 L15.4 5.4 L17.6 9 Z', G('yellow')) + hl('M7.8 10.8 L5.6 16.6')],
  ironbar: ['iron', [], pa('M2.8 18.6 L6.4 9 L17.6 9 L21.2 18.6 Z', G('iron')) + pa('M6.4 9 L8.6 5.4 L15.4 5.4 L17.6 9 Z', G('steel'))
    + cn(16.4, 15.6, 1.9, '#a8501f') + cn(19, 17, 1.1, '#a8501f') + cn(14.2, 17.4, 0.9, '#c46a2c') + hl('M7.8 10.8 L5.6 16.6')],
  steelbar: ['steel', [], pa('M2.8 18.6 L6.4 9 L17.6 9 L21.2 18.6 Z', G('steel')) + pa('M6.4 9 L8.6 5.4 L15.4 5.4 L17.6 9 Z', G('steel'))
    + '<path d="M8.6 12.2 L17.6 12.2 M7.6 14.6 L18.4 14.6 M6.8 17 L19.2 17" fill="none" stroke="#5c616b" stroke-opacity=".55" stroke-width="0.8"/>' + hl('M7.8 10.8 L5.6 16.6')],
  carbon: ['carbon alloy', [], pa('M12 2.6 L20.2 7.3 L20.2 16.7 L12 21.4 L3.8 16.7 L3.8 7.3 Z', G('carbon'))
    + '<path d="M12 2.6 L12 21.4 M3.8 7.3 L20.2 16.7 M20.2 7.3 L3.8 16.7" fill="none" stroke="#3ff0ff" stroke-opacity=".85" stroke-width="1.1"/>' + cn(12, 12, 1.8, '#b4fbff')],
  crown: ['gold', ['👑'], pa('M2.6 7.6 L7.4 12 L12 4 L16.6 12 L21.4 7.6 L19.4 18.4 L4.6 18.4 Z', G('gold')) + re(4.4, 17.4, 15.2, 3.8, 1, G('gold')) + cn(12, 12.4, 1.5, '#ff4d5e') + hl('M5.6 11.4 L6.6 16')],
  smash: ['smash', ['💥'], pa(starD(12, 12, 10.6, 5, 8, -90), G('orange')) + pn(starD(12, 12, 6, 3, 8, -67.5), '#ffe066')],
  // I2: redrawn: a dish tipped up on its post, its feed horn, and the signal going out
  radar: ['scout', ['📡'], re(4, 19.2, 11.2, 2.6, 1, G('dark')) + ln('M9.6 14.6 L9.6 19.2', G('dark'), 1.6) + rot(-35, pa('M1.8 11.8 A8.2 5.6 0 0 0 18.2 11.8 Z', G('steel')) + ln('M10 11.8 L10 6.2', G('dark'), 1.2) + ci(10, 5.4, 1.7, G('red')) + hl('M4 13.4 Q7 15.8 10.6 15.8'), 10, 12)
    + ln('M15.6 3.4 A4.4 4.4 0 0 1 20 7.8 M15.4 0.4 A7.4 7.4 0 0 1 23 8', G('cyan'), 1.4)],
  link: ['chain', ['🔗'], rot(-45, ln('M7.8 8.8 L10.6 8.8 A3.2 3.2 0 0 1 10.6 15.2 L7.8 15.2 A3.2 3.2 0 0 1 7.8 8.8 Z', G('steel'), 2) + ln('M13.4 8.8 L16.2 8.8 A3.2 3.2 0 0 1 16.2 15.2 L13.4 15.2 A3.2 3.2 0 0 1 13.4 8.8 Z', G('steel'), 2))],
  // ---- I2: the garage's own ----
  // the 🤖 Squad tab: three robots together (one robot is a squadmate's own type; the torso is a chest plate)
  squad: ['squad', [], re(1.4, 4.6, 9.2, 8.2, 2.6, G('purple')) + rn(3.2, 7, 5.6, 2.2, 1.1, INK) + cn(6, 8.1, 0.9, '#ff2f5b') + re(13.4, 4.6, 9.2, 8.2, 2.6, G('teal')) + rn(15.2, 7, 5.6, 2.2, 1.1, INK) + cn(18, 8.1, 0.9, '#ff2f5b')
    + ln('M12 6.6 L12 9', G('dark'), 1.2) + ci(12, 5.6, 1.4, G('red')) + re(5.4, 9, 13.2, 12.6, 3.4, G('steel')) + rn(7.4, 13.2, 9.2, 4, 2, INK) + cn(10.2, 15.2, 1.2, '#3ff0ff') + cn(13.8, 15.2, 1.2, '#3ff0ff') + hl('M7.6 11.2 L11 11.2')],
  // the 🦿 Body tab: a mech in its sections' colours (torso armour purple, arms steel, legs motor orange, core battery green)
  frame: ['body', [], re(9.4, 1.6, 5.2, 3.6, 1.2, G('dark')) + re(1.8, 5.4, 3.8, 9, 1.6, G('steel')) + re(18.4, 5.4, 3.8, 9, 1.6, G('steel')) + re(7.4, 14.2, 3.6, 5.8, 1, G('orange')) + re(13, 14.2, 3.6, 5.8, 1, G('orange'))
    + re(5.8, 19.4, 5.8, 2.6, 1, G('dark')) + re(12.4, 19.4, 5.8, 2.6, 1, G('dark')) + pa('M6.4 5.2 L17.6 5.2 L16.4 14.6 L7.6 14.6 Z', G('purple')) + ci(12, 9.6, 2.4, G('green')) + hl('M8.4 7 L9 12.6')],
  // the 🦿 core section (power cells and wiring): a reactor housing round a charged cell
  core: ['core', [], pa('M12 2.2 L20.6 7.1 L20.6 16.9 L12 21.8 L3.4 16.9 L3.4 7.1 Z', G('steel')) + ci(12, 12, 5.4, G('green')) + pn('M13 8.4 L9.6 12.8 L12 12.8 L11.2 15.8 L14.6 11.4 L12.2 11.4 Z', '#fff') + hl('M5.6 8.6 L5.6 14.6')],
  // G4's fusion core: a glowing core in its two rings (the shelf's piece; ⚡ is the core section's no more)
  fusion: ['fusion core', [], rot(-32, ln('M1.6 12 A10.4 4.2 0 1 0 22.4 12 A10.4 4.2 0 1 0 1.6 12 Z', G('steel'), 1.6)) + rot(32, ln('M1.6 12 A10.4 4.2 0 1 0 22.4 12 A10.4 4.2 0 1 0 1.6 12 Z', G('steel'), 1.6))
    + ci(12, 12, 5.2, G('cyan')) + cn(10.4, 10.4, 1.6, '#fff')],
  // the 🎨 rows: the body colour (a roller) and the trim colour (a fine brush)
  roller: ['body colour', [], ln('M18.6 6.2 L21 6.2 L21 11.6 L12 11.6 L12 14.4', G('steel'), 1.6) + re(2.6, 2.8, 16, 6.8, 2.6, G('orange')) + re(10, 14, 4, 8, 1.6, G('dark')) + hl('M5 5 L16 5')],
  brush: ['trim colour', [], rot(40, re(10.2, 1.4, 3.6, 10.4, 1.6, G('dark')) + re(9.4, 11.4, 5.2, 3.4, 0.8, G('steel')) + pa('M9.4 14.8 L14.6 14.8 L14.6 17.8 Q12 23.4 9.4 17.8 Z', G('yellow')) + hl('M11.4 3.4 L11.4 9'), 12, 12)],
  // the leg cards' trade-offs: how fast it gets going (a dial), and the knock-back it takes (a hit and the shove)
  accel: ['speeding up', [], re(2.2, 16.4, 19.6, 4.6, 1.4, G('dark')) + pa('M2.6 17 A9.4 9.4 0 0 1 21.4 17 Z', G('steel')) + `<path d="M5.8 16 A6.4 6.4 0 0 1 8.2 11.2" fill="none" stroke="#3ee07a" stroke-width="2.2"/><path d="M15.8 11.2 A6.4 6.4 0 0 1 18.2 16" fill="none" stroke="#ff4d5e" stroke-width="2.2"/>`
    + ln('M12 17 L16.4 10.8', '#ff8a1f', 1.4) + cn(12, 17, 1.7, INK) + hl('M5 13.4 C5.6 11.6 6.8 10 8.4 9')],
  knock: ['knock-back', [], pa(starD(6.6, 12, 5.6, 2.6, 7), G('orange')) + pa('M10.6 9.2 L15.4 9.2 L15.4 5.2 L22 12 L15.4 18.8 L15.4 14.8 L10.6 14.8 Z', G('steel')) + hl('M12 11.2 L15 11.2')],
  // ---- paint: decals ----
  none: ['no decal', ['🚫'], ln('M12 3.6 A8.4 8.4 0 1 1 11.99 3.6 Z M6.1 17.9 L17.9 6.1', G('red'), 2.8)],
  flame: ['flames', ['🔥'], flame(G('orange'), '#ffe066')],
  flag: ['stripes', ['🏁'], re(2.6, 2.4, 2.4, 19.2, 1, G('steel')) + pa('M5 3.4 L21 3.4 L21 14 L5 14 Z', '#fff') + [[5, 3.4], [13, 3.4], [9, 8.7], [17, 8.7]].map(([x, y]) => rn(x, y, 4, 5.3, 0, INK)).join('') + pa('M5 3.4 L21 3.4 L21 14 L5 14 Z', 'none')],
  emblem: ["pilot's emblem", [], pa(SHIELD, G('orange')) + pn(starD(12, 11.6, 5.4, 2.3), '#fff') + hl('M5.4 7 L5.4 11.6')],
  // ---- Quick Fix puzzles, 🧠's tiles, 🔍's symptoms ----
  brain: ['controller', ['🧠'], pa('M12 4.4 C10.4 2.6 6.6 3 6 5.6 C3.4 5.8 2.4 8.6 3.4 10.4 C2 12 2.4 15 4.6 15.8 C4.8 18.6 7.8 19.8 9.8 18.4 C10.6 19.8 11.6 20 12 19.6 C12.4 20 13.4 19.8 14.2 18.4 C16.2 19.8 19.2 18.6 19.4 15.8 C21.6 15 22 12 20.6 10.4 C21.6 8.6 20.6 5.8 18 5.6 C17.4 3 13.6 2.6 12 4.4 Z', G('pink'))
    + `<path d="M12 4.6 L12 19.4 M7.4 9.6 Q9.4 10.4 9.4 12.6 M16.6 9.6 Q14.6 10.4 14.6 12.6" fill="none"/>` + hl('M5 8.6 C5.4 7.4 6.4 6.8 7.6 6.8')],
  eye: ['sensor', ['👁️', '👁'], pa('M2.2 12 Q12 2.4 21.8 12 Q12 21.6 2.2 12 Z', '#fff') + ci(12, 12, 4.4, G('cyan')) + cn(12, 12, 1.9, INK) + cn(13.4, 10.6, 0.9, '#fff')],
  // I2: a leg buckled at a cracked, sparking knee, its foot tipped (not the walker's stride, not 🦿's pair)
  limp: ['limping', [], ln('M7.2 3.6 L15 9.6 L7.6 15.6', G('steel'), 4) + ci(7.2, 3.6, 2.6, G('dark')) + rot(-14, pa('M3 21.6 L3 19.6 Q3 16.8 6.2 16.8 L11.6 16.8 Q16.6 17 17.4 21.6 Z', G('dark')), 10, 19)
    + ci(15, 9.6, 2.6, '#ff4d5e') + ln('M9.6 11.4 L11.6 12.6 L10.2 13.8', '#ff4d5e', 1.2) + pa(starD(19.4, 5.4, 3.6, 1.4, 6), G('yellow'))],
  holes: ['holes', ['🕳️', '🕳'], re(2.6, 3.6, 18.8, 16.8, 3, G('steel')) + ci(8, 9, 2.3, INK) + ci(15.8, 8.2, 1.8, INK) + ci(11.6, 15, 2.6, INK) + hl('M4.8 6 L4.8 12')],
  drained: ['drained', ['🪫'], battery(3.2, '#ff4d5e')],
  // ---- pilot emblems and the children's own icons ----
  gem: ['gem', ['💎'], pa('M7 4 L17 4 L21.6 9.6 L12 21.2 L2.4 9.6 Z', G('cyan')) + pn('M7 4 L9.6 9.6 L12 4 Z M14.4 9.6 L17 4 L12 4 Z', '#e6feff') + pn('M2.4 9.6 L21.6 9.6 L12 21.2 Z', '#1cc8e0') + pa('M7 4 L17 4 L21.6 9.6 L12 21.2 L2.4 9.6 Z', 'none')],
  swirl: ['swirl', [], ln((() => { let d = ''; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 3.6, r = 1 + t * 8.2; d += (i ? ' L' : 'M') + f1(12 + Math.cos(a) * r) + ' ' + f1(12 + Math.sin(a) * r); } return d; })(), G('green'), 2.6)],
  moon: ['moon', ['🌙'], pa('M14.4 2.8 A9.6 9.6 0 1 0 21.4 16.2 A7.6 7.6 0 0 1 14.4 2.8 Z', G('yellow')) + hl('M6 9 C6.6 7 8 5.4 9.8 4.6')],
  bow: ['bow', ['🏹'], ln('M5.2 3.2 Q15.6 4.4 20.8 18.8', G('orange'), 2.2) + `<path d="M5.2 3.2 L20.8 18.8" fill="none"/>` + ln('M3.4 20.6 L16.4 7.6', G('steel'), 1.4) + pa('M14.2 5.2 L19.4 4.6 L18.8 9.8 Z', G('steel')) + pa('M2.4 18.4 L5.6 18.4 L5.6 21.6 Z', G('red'))],
  sun: ['sun', ['☀️', '☀'], ln([0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = a * Math.PI / 180; return `M${f1(12 + Math.cos(r) * 7.6)} ${f1(12 + Math.sin(r) * 7.6)} L${f1(12 + Math.cos(r) * 9.6)} ${f1(12 + Math.sin(r) * 9.6)}`; }).join(' '), G('yellow'), 1.8) + ci(12, 12, 5.4, G('yellow')) + hl('M9.2 10.2 C9.6 9.4 10.2 8.8 11 8.6')],
  smile: ['guest', ['🙂'], ci(12, 12, 9.4, G('yellow')) + cn(8.8, 9.8, 1.4, INK) + cn(15.2, 9.8, 1.4, INK) + `<path d="M7.8 14 Q12 18.2 16.2 14" fill="none"/>` + hl('M5.4 9.6 C5.8 7.6 7.2 5.8 9.2 5')],
  // ---- the garage and the math overlays ----
  trophy: ['trophies', ['🏆'], ln('M6.4 5.6 L3.6 5.6 Q3.6 10.6 7.2 11.2 M17.6 5.6 L20.4 5.6 Q20.4 10.6 16.8 11.2', G('gold'), 1.6) + re(10.6, 14, 2.8, 4.4, 0, G('gold')) + re(6.6, 17.8, 10.8, 3.6, 1, G('dark'))
    + pa('M6 3 L18 3 L18 8.8 C18 12.6 15.4 15 12 15 C8.6 15 6 12.6 6 8.8 Z', G('gold')) + hl('M8.2 5.4 L8.2 9')],
  paint: ['paint', ['🎨'], pa('M12 2.6 C6.4 2.6 2.4 6.6 2.4 11.8 C2.4 17.4 6.6 21.4 11.6 21.4 C13.4 21.4 14.2 20.4 13.6 19 C13 17.6 13.8 16.2 15.6 16.2 L17.8 16.2 C20.2 16.2 21.6 14.6 21.6 12 C21.6 6.6 17.4 2.6 12 2.6 Z', G('steel'))
    + cn(7.2, 9.6, 1.9, '#ff4d5e') + cn(11.4, 6.6, 1.9, '#ffd83d') + cn(16.2, 7.6, 1.9, '#4f9dff') + cn(7.2, 14.6, 1.9, '#3ee07a')],
  // (#82: a number tile, 1 2 over 3 4, drawn as strokes: the white × it was read as close)
  math: ['math wiring', ['🔢'], re(2.6, 2.6, 18.8, 18.8, 4, G('blue')) + `<path d="${digitsD([[1, 8.3, 8.2], [2, 15.7, 8.2], [3, 8.3, 15.9], [4, 15.7, 15.9]])}" fill="none" stroke="#fff" stroke-width="1.7"/>`],
  colours: ['colour wiring', ['🌈'], ln('M3.4 19 A8.6 8.6 0 0 1 20.6 19', '#ff4d5e', 2.2, 'butt') + `<path d="M7.6 19 A4.4 4.4 0 0 1 16.4 19" fill="none" stroke="#4f9dff" stroke-width="2.2"/><path d="M5.5 19 A6.5 6.5 0 0 1 18.5 19" fill="none" stroke="#ffd83d" stroke-width="2.2"/>`],
  // #142: the grid's ×/÷ toggle and the parent view's division switch: a tile with the sign drawn as strokes
  times: ['times facts', [], re(2.6, 2.6, 18.8, 18.8, 4, G('orange')) + `<path d="M8 8 L16 16 M16 8 L8 16" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`],
  divide: ['division facts', ['➗'], re(2.6, 2.6, 18.8, 18.8, 4, G('purple')) + `<path d="M6.8 12 L17.2 12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>` + cn(12, 7.4, 1.8, '#fff') + cn(12, 16.6, 1.8, '#fff')],
  question: ['what?', ['❓', '❔'], ln('M8 8.2 Q8 3.6 12 3.6 Q16 3.6 16 7.6 Q16 10.2 13.4 11.4 Q12 12.2 12 14.6', G('red'), 3) + ci(12, 19.2, 2.2, G('red'))],
  // stage of a fact: ○ new, ◐ learning, ● known, ★ mastered
  new: ['new', ['○'], ln('M12 4 A8 8 0 1 1 11.99 4 Z', '#e8ecf4', 2)],
  learning: ['learning', ['◐'], ci(12, 12, 8.6, '#e8ecf4') + pn('M12 3.4 A8.6 8.6 0 0 0 12 20.6 Z', G('cyan')) + ci(12, 12, 8.6, 'none')],
  known: ['known', ['●'], ci(12, 12, 8.6, G('cyan')) + hl('M6.8 10 C7.4 8.2 8.8 7 10.4 6.6')],
  mastered: ['mastered', [], pa(STAR, G('gold')) + hl('M9.2 10.2 L10.8 10.1 L12 6.6')],
  // ---- UI symbols: white, so they read on a coloured button and a dark panel ----
  check: ['yes', ['✔', '✔️', '✅'], ln('M4.4 12.6 L9.6 17.6 L19.6 6.4', UI, 3.2)],
  cross: ['no', ['✖', '✖️', '❌'], ln('M6 6 L18 18 M18 6 L6 18', UI, 3.2)],
  // #167 slice 7: the two-player panel's: two mech heads, HOST (a mast calling out), JOIN (an arrow in at a door), LEAVE (out of it)
  two: ['2 players', [], re(1.6, 5, 9.6, 8.4, 2, G('cyan')) + re(3.4, 7.4, 6, 2.4, 1, INK) + re(3, 14.6, 6.8, 5.4, 1.4, G('steel')) + re(12.8, 5, 9.6, 8.4, 2, G('orange')) + re(14.6, 7.4, 6, 2.4, 1, INK) + re(14.2, 14.6, 6.8, 5.4, 1.4, G('steel'))],
  host: ['host', [], ln('M12 11 L12 21.4 M8 21.4 L16 21.4', UI, 2.8) + cn(12, 9, 2.4, UI) + ln('M7.4 13.4 A6.4 6.4 0 0 1 7.4 4.6 M16.6 4.6 A6.4 6.4 0 0 1 16.6 13.4 M4.2 16.4 A10.6 10.6 0 0 1 4.2 1.8 M19.8 1.8 A10.6 10.6 0 0 1 19.8 16.4', UI, 2.2)],
  join: ['join', [], ln('M12.4 3.4 L20.4 3.4 L20.4 20.6 L12.4 20.6 M2.6 12 L14.6 12 M10 7 L15 12 L10 17', UI, 2.8)],
  leave: ['leave', [], ln('M11.6 3.4 L3.6 3.4 L3.6 20.6 L11.6 20.6 M9.4 12 L21.4 12 M16.8 7 L21.8 12 L16.8 17', UI, 2.8)],
  play: ['go', ['▶', '▶️'], pa('M7 3.6 L20.4 12 L7 20.4 Z', UI)],
  back: ['back', ['◀', '◀️'], pa('M17 3.6 L3.6 12 L17 20.4 Z', UI)],
  pause: ['pause', ['⏸', '⏸️'], re(5.2, 3.6, 5, 16.8, 1.4, UI) + re(13.8, 3.6, 5, 16.8, 1.4, UI)],   // #94: the touch controller's pause
  // #103: the touch pause menu's Sound row: a speaker with its sound waves, or crossed out
  sound: ['sound on', ['🔊'], pa('M3.4 9 L7.4 9 L12.4 4.4 L12.4 19.6 L7.4 15 L3.4 15 Z', UI) + ln('M15.6 9.2 Q17.4 12 15.6 14.8 M18.2 6.6 Q21.6 12 18.2 17.4', UI, 2)],
  mute: ['sound off', ['🔇'], pa('M3.4 9 L7.4 9 L12.4 4.4 L12.4 19.6 L7.4 15 L3.4 15 Z', UI) + ln('M15.6 9.4 L20.8 14.6 M20.8 9.4 L15.6 14.6', UI, 2.4)],
  up: ['up', ['▲'], pa('M12 4.4 L20.6 18.6 L3.4 18.6 Z', UI)],
  down: ['down', ['▼', '⬇', '⬇️'], pa('M12 19.6 L20.6 5.4 L3.4 5.4 Z', UI)],
  arrow: ['to', ['➜', '→'], ln('M3.4 12 L13.4 12', UI, 3.2, 'butt') + pa('M12.6 5 L21 12 L12.6 19 Z', UI)],
  erase: ['delete', ['⌫'], pa('M8.4 4.6 L21.4 4.6 L21.4 19.4 L8.4 19.4 L2.4 12 Z', UI) + `<path d="M11.6 9 L17.6 15 M17.6 9 L11.6 15" fill="none" style="stroke: var(--ic-cut, ${INK})"/>`],
  plus: ['add', ['➕'], ln('M12 4.6 L12 19.4 M4.6 12 L19.4 12', UI, 3.2)],
  enter: ['enter', ['↵'], ln('M19 4 L19 13 L9 13', UI, 2.8) + pa('M10 7.4 L3.6 13 L10 18.6 Z', UI)],
  skip: ['skip', ['⏭', '⏭️'], pa('M3 5 L11.6 12 L3 19 Z', UI) + pa('M10.6 5 L19.2 12 L10.6 19 Z', UI) + re(18.6, 5, 2.6, 14, 0.8, UI)],
  upgrade: ['upgrade', ['⬆️', '⬆'], pa('M12 2.6 L20.8 11.6 L15.4 11.6 L15.4 21.4 L8.6 21.4 L8.6 11.6 L3.2 11.6 Z', G('green')) + hl('M10.4 13.6 L10.4 19.4')],
  // ---- odds and ends the later slices swap in ----
  bin: ['scrap', ['🗑️', '🗑'], re(9.4, 2.2, 5.2, 2.6, 0.8, G('dark')) + re(3.4, 4.4, 17.2, 3.4, 1.2, G('steel')) + pa('M5.2 7.8 L18.8 7.8 L17.4 21.4 L6.6 21.4 Z', G('steel')) + `<path d="M9.4 10.6 L9.8 18.4 M14.6 10.6 L14.2 18.4" fill="none"/>`],
  cut: ['cut', ['✂️', '✂'], ln('M8 9.6 L19.6 3.2 M8 14.4 L19.6 20.8', G('steel'), 1.8) + ci(5.4, 7.4, 3, G('red')) + ci(5.4, 16.6, 3, G('red')) + cn(5.4, 7.4, 1.1, INK) + cn(5.4, 16.6, 1.1, INK)],
  pad: ['gamepad', ['🎮'], pa('M6.4 6.2 L17.6 6.2 C20.6 6.2 22 9.4 22 13.4 C22 17.4 20.4 19.2 18.6 19.2 C16.8 19.2 16.2 16.8 14.6 16.8 L9.4 16.8 C7.8 16.8 7.2 19.2 5.4 19.2 C3.6 19.2 2 17.4 2 13.4 C2 9.4 3.4 6.2 6.4 6.2 Z', G('dark'))
    + `<path d="M7.4 9.6 L7.4 14 M5.2 11.8 L9.6 11.8" fill="none" stroke-width="1.8" stroke="#eef1f7"/>` + cn(15.6, 10.6, 1.3, '#3ee07a') + cn(18, 13, 1.3, '#ff4d5e')],
  mouse: ['mouse', ['🖱️', '🖱'], re(5.6, 2.4, 12.8, 19.2, 6.4, G('steel')) + `<path d="M5.8 10 L18.2 10 M12 2.6 L12 10" fill="none"/>` + rn(11.2, 4.4, 1.6, 3.4, 0.8, '#ff8a1f')],
  tap: ['tap', ['👆'], pa('M6 11 L18.6 11 Q20.4 11 20.4 13 L20.4 16.8 Q20.4 21.6 15.4 21.6 L10.6 21.6 Q6 21.6 6 17 Z', '#f4f7fb') + `<path d="M14.4 11.2 L14.4 14 M17.4 11.2 L17.4 14" fill="none"/>` + re(8.4, 2, 4.6, 13.4, 2.3, '#f4f7fb') + hl('M10 4.4 L10 8')],
  party: ['party', ['🎉'], pa('M2.8 21.2 L8 9 L15 16 Z', G('orange')) + rn(15, 3, 2, 3.4, 0.6, '#ff4d5e') + cn(19.6, 9, 1.6, '#4f9dff') + rn(11, 4.6, 2, 3, 0.6, '#3ee07a') + cn(19, 16.4, 1.5, '#ffd83d') + ln('M13 11 Q16.6 7.2 20.6 5.4', '#ff5fa2', 1.2)],
  dice: ['random', ['🎲'], re(3, 3, 18, 18, 4, '#f4f7fb') + [[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => cn(x, y, 1.6, INK)).join('')],
  tag: ['name', ['🏷️', '🏷'], pa('M2.8 4 Q2.8 2.8 4 2.8 L11.6 2.8 L21.2 12.4 L12.4 21.2 L2.8 11.6 Z', G('yellow')) + ci(7.6, 7.6, 1.8, INK) + hl('M5 10.4 L10.8 16.2')],
  swap: ['swap', ['🔄'], ln('M5 10 A7.4 7.4 0 0 1 17.6 7', G('cyan'), 2.4, 'butt') + pa('M15.4 3.2 L21 7.4 L15 10 Z', G('cyan')) + ln('M19 14 A7.4 7.4 0 0 1 6.4 17', G('cyan'), 2.4, 'butt') + pa('M8.6 20.8 L3 16.6 L9 14 Z', G('cyan'))],
  // I4: the space bar (the title's key hint): a long key cap, steel, with its lit edge
  space: ['space', ['␣'], re(2.2, 8.4, 19.6, 7.6, 2.6, G('steel')) + hl('M4.8 10.8 L19.2 10.8')],
  stick: ['stick', ['🕹️', '🕹'], re(3, 16, 18, 5.6, 1.6, G('dark')) + ln('M12 16 L12 9', G('steel'), 1.8) + ci(12, 6.4, 4, G('red')) + hl('M10.2 5.4 C10.4 4.6 11 4.1 11.8 4')],
};
return { ICONS, ICON_GRADS, ICON_DEFS };
})();
// the word for each icon, and every emoji alias -> its icon name (input only)
const ICON_ALIAS = {};
for (const [n, [, al]] of Object.entries(ICONS)) for (const a of al) ICON_ALIAS[a] ??= n;
const iconSvg = (n) => `<g stroke="${ICON_INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${ICONS[n][2]}</g>`;
// dev = the game opened from a file or localhost (where a missing icon throws, so a check catches it); otherwise a
// missing one draws as ❓'s icon (never an emoji)
const ICON_DEV = /^(file:|http:\/\/(localhost|127\.))/.test(location.href) || /[?&]dev\b/.test(location.search);
// #122 (Dad's playtest addition): start at any wave. ?wave=N in the page's address (as ?dev is) makes the first wave out wave N
// (1 to 99; anything else is wave 1), so waves 5 and 10 can be played without waves 1–4 first. It's read from the address
// only, never saved: a reload without it starts at wave 1 again (or at the wave picker's pick, #129). A jump ahead counts for
// nothing it didn't play: only what wave N itself earns is saved, as playing it would, and (#129) no wave it reaches is
// recorded as cleared
const START_WAVE = (() => { const m = /[?&]wave=(\d{1,2})(?!\d)/.exec(location.search), n = m ? Number(m[1]) : 1; return n >= 1 && n <= 99 ? n : 1; })();
// #129: a page opened with any ?wave= records no wave cleared, whatever wave it lands on (so a jump can't unlock the wave
// picker), and the picker stays hidden: the address picks the wave
const WAVE_JUMP = /[?&]wave=/.test(location.search);
// <svg class="ic"> drawing icon `name` from the sprite. opts: label (its aria-label; the icon's word otherwise), cls (more classes)
function icon(name, opts = {}) {
  if (!ICONS[name]) { if (ICON_DEV) throw new Error('no such icon: ' + name); name = 'question'; }
  const label = String(opts.label ?? ICONS[name][0]).replace(/"/g, '&quot;');
  return `<svg class="ic${opts.cls ? ' ' + opts.cls : ''}" data-icon="${name}" role="img" aria-label="${label}"><use href="#i-${name}"/></svg>`;
}
// a string with icons in it as {name}s (a table's fxIc, e.g. '{energy}+25'), drawn: the text escaped, each {name} an icon()
const icText = (str) => String(str).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\{(\w+)\}/g, (_, n) => icon(n));
// I2: icText backwards, for the hooks: an element's text with each icon in it as {name} (null for no element)
const icRead = (el) => { if (!el) return null; let out = ''; for (const nd of el.childNodes) out += nd.nodeType === 3 ? nd.data : nd.nodeType !== 1 ? '' : nd.matches('svg.ic') ? `{${nd.dataset.icon}}` : icRead(nd); return out; };
// one icon as a standalone SVG (its own gradients, a fixed size): for a canvas
const iconFile = (n, px = 128, ui = '#fff') => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 24 24" color="${ui}"><defs>${ICON_DEFS}</defs>${iconSvg(n)}</svg>`;

const ICON_CSS = ['check', 'up', 'down'];
// an icon as a CSS url() of its standalone SVG (cached), for a mask or a background. ui: the UI symbols' colour
const iconURL = (n, ui = '#fff') => ((iconURL.c ||= {})[n + ui] ||= `url('data:image/svg+xml,${encodeURIComponent(iconFile(n, 48, ui)).replace(/'/g, '%27')}')`);
// the sprite (one hidden <svg>: the gradients and a <symbol> per icon), and every [data-ic] placeholder in the page drawn.
// Hidden by size, not display: none, which would stop its gradients painting where they're used.
const Icons = {
  mount() {
    if (!$('iconSprite')) document.body.insertAdjacentHTML('afterbegin', `<svg id="iconSprite" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${ICON_DEFS}</defs>`
      + Object.keys(ICONS).map((n) => `<symbol id="i-${n}" viewBox="0 0 24 24">${iconSvg(n)}</symbol>`).join('') + '</svg>');
    for (const el of document.querySelectorAll('[data-ic]')) el.outerHTML = icon(el.dataset.ic, el.dataset.label ? { label: el.dataset.label } : {});
    // I3: the icons CSS draws in ::before / ::after (the ✔ on a picked tile and a done slot, the dial's ▲ ▼) as data URLs
    // of the same SVG, in --ic-<name> on :root. In ink (#85): the ✔ sits on a green disc, and a mask ignores the colour
    for (const n of ICON_CSS) document.documentElement.style.setProperty('--ic-' + n, iconURL(n, ICON_INK));
  },
  // the contact sheet: every icon at 16, 24 and 48 px, on the dark HUD, on a light panel, and (parts) on its own colour.
  // Toggles; returns whether it's open and how many icons it shows
  sheet(on) {
    let el = $('iconSheet'); on ??= !el;
    if (!on) { el?.remove(); return { open: false }; }
    if (el) return { open: true, icons: Object.keys(ICONS).length };
    const names = Object.keys(ICONS), cell = (n) => `<div class="isc"><span class="isz">${icon(n, { cls: 's16' })}${icon(n, { cls: 's24' })}${icon(n, { cls: 's48' })}</span><small>${n}</small></div>`;
    const own = Object.entries(PARTS).map(([id, P]) => `<div class="isc"><span class="isz own" style="background:${P.hex}">${icon(P.ic, { cls: 's48' })}</span><small>${id}</small></div>`).join('');
    document.body.insertAdjacentHTML('beforeend', `<div id="iconSheet"><div class="ish dark"><h3>Robot Battle icons: ${names.length}, on the HUD</h3>${names.map(cell).join('')}</div>`
      + `<div class="ish light"><h3>on a light panel</h3>${names.map(cell).join('')}</div><div class="ish dark"><h3>parts on their own colour (the bag's tiles)</h3>${own}</div></div>`);
    $('iconSheet').addEventListener('click', () => this.sheet(false));
    return { open: true, icons: names.length };
  },
};
