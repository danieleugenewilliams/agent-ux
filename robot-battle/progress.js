'use strict';
// ===========================================================================
// Progress (M4): the child's fact grid, the ⭐ badge, the table cheer and the
// parent view. All of it reads the tracker (Facts); the parent view's two buttons
// go through Facts.openStep and Facts.reset. The world is paused while the grid is
// open: opened from the HUD (the ⭐ badge, or T) it pauses, and ✖ / Esc / pad B
// goes straight back to the game; opened from the pause screen (its ⭐ button, T,
// or pad Y) it goes back to the pause screen. The parent view opens only from the
// title / pause screen, behind a ~2 s hold.
// ===========================================================================
// each stage's look: a colour AND a shape (○ ◐ ● ★), plus a pattern in the CSS (dashed, striped, solid, glowing)
const STAGE_LOOK = { new: { ic: 'new', name: 'New' }, learning: { ic: 'learning', name: 'Learning' }, known: { ic: 'known', name: 'Known' }, mastered: { ic: 'mastered', name: 'Mastered' } };
// hold: how long the parent button is held to open the view (ms); slowest / days: what the parent view lists;
// cheer: how long the table cheer stays up (ms)
const PARENT = { hold: 2000, slowest: 10, days: 14, cheer: 5000 };
// #134: the parent view's wiring switch, a button per Quick Fix setting
const PWIRE = [{ id: 'math', ic: 'math', name: 'Math' }, { id: 'colour', ic: 'colours', name: 'Colours' }];
// #142: the parent view's division switch, beside it
const PDIV = [{ id: 'on', ic: 'divide', name: 'On' }, { id: 'off', ic: 'cross', name: 'Off' }];
const TABLES = Array.from({ length: OPS['×'].hi - OPS['×'].lo + 1 }, (_, i) => OPS['×'].lo + i);
const secs = (ms) => (ms == null ? '—' : (ms / 1000).toFixed(1) + ' s');
const mins = (ms) => { const m = ms / 60000; return m === 0 ? '0' : m < 10 ? m.toFixed(1) : String(Math.round(m)); };
const stepName = (st) => (st.kind === 'check' ? 'quick check, 1–9' : st.kind === 'steady' ? 'slow facts until steady, 1–9' : st.tables.map((t) => '×' + t).join(' '));
// confetti over the screen (the clear screen and the table cheer)
function confetti(box, n = 60) {
  box.textContent = '';
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.style.left = (Math.random() * 100).toFixed(1) + 'vw'; c.style.background = GLOW_COLORS[i % GLOW_COLORS.length];
    c.style.animationDuration = (2.2 + Math.random() * 2).toFixed(2) + 's'; c.style.animationDelay = (Math.random() * 0.8).toFixed(2) + 's';
    box.append(c);
  }
}
// the grid as cells: a header row and column of factors (a table all Mastered glows gold), then a cell per
// a × b with its stage's class, glyph and data-s. o.sel = [a, b] picked (b × a is marked as its twin);
// o.cur = [a, b] the keyboard / gamepad cursor
// #142: o.op '÷' draws the division grid instead (divGridHTML)
function gridHTML(rec, o = {}) {
  if (o.op === '÷') return divGridHTML(rec, o);
  const pol = Facts.polished(rec), rows = Facts.grid(rec), done = new Set(TABLES.filter((t) => Facts.tableDone(rec, t)));
  const is = (p, a, b) => !!p && p[0] === a && p[1] === b;
  let h = '<i class="hd corner">×</i>' + TABLES.map((b) => `<i class="hd${done.has(b) ? ' done' : ''}">${b}</i>`).join('');
  rows.forEach((row, i) => {
    const a = TABLES[i];
    h += `<i class="hd${done.has(a) ? ' done' : ''}">${a}</i>` + row.map((s, j) => {
      const b = TABLES[j], cls = (is(o.sel, a, b) ? ' sel' : is(o.sel, b, a) ? ' twin' : '') + (is(o.cur, a, b) ? ' cur' : '');
      const p = pol.has(makeFact('×', a, b).key);   // #115: a ⭐ that needs a polish: a small ✨ on its corner
      return `<button class="cell s-${s}${cls}${p ? ' pol' : ''}" data-a="${a}" data-b="${b}" data-s="${s}"${p ? ' data-p="1"' : ''} aria-label="${a} × ${b}: ${STAGE_LOOK[s].name}${p ? ', needs a polish' : ''}">${icon(STAGE_LOOK[s].ic)}${p ? `<span class="polm">${icon('sparkle')}</span>` : ''}</button>`;
    }).join('');
  });
  return h;
}
// #142: the division grid, the same 10 × 10 shape as the × grid: a row per divisor (its header the divisor, the corner ÷),
// and in it that divisor's 9 facts in order (row 6: 6 ÷ 6, 12 ÷ 6 ... 54 ÷ 6). The column headers are left blank: they
// would be the answers, and the grid never shows an answer. A fact not open yet (its × partner isn't Known) is locked:
// a dim cell with a lock. Each cell has data-a / data-b (row, column: divisor, answer place), data-key and data-op.
function divGridHTML(rec, o = {}) {
  const pol = Facts.polished(rec, '÷'), is = (p, a, b) => !!p && p[0] === a && p[1] === b;
  let h = '<i class="hd corner">÷</i>' + TABLES.map(() => '<i class="hd"></i>').join('');
  for (const d of TABLES) {
    h += `<i class="hd">${d}</i>` + TABLES.map((q) => {
      const f = divFact(q, d), s = rec.facts[f.key]?.s ?? 'new', lock = !Facts.divOpenKey(f.key, rec), p = !lock && pol.has(f.key);
      const cls = (is(o.sel, d, q) ? ' sel' : '') + (is(o.cur, d, q) ? ' cur' : '') + (lock ? ' lock' : '') + (p ? ' pol' : '');
      return `<button class="cell s-${s}${cls}" data-a="${d}" data-b="${q}" data-op="÷" data-key="${f.key}" data-s="${s}"${lock ? ' data-lock="1"' : ''}${p ? ' data-p="1"' : ''} aria-label="${f.a} ÷ ${f.b}: ${lock ? 'locked' : STAGE_LOOK[s].name}${p ? ', needs a polish' : ''}">${icon(lock ? 'lock' : STAGE_LOOK[s].ic)}${p ? `<span class="polm">${icon('sparkle')}</span>` : ''}</button>`;
    }).join('');
  }
  return h;
}
// #142: the ×/÷ toggle over a grid: one button holding both signs, the grid showing lit; a press shows the other one
// (data-op: the op it switches to). where: 'grid' (the child's) or 'parent'
const opToggleHTML = (op, where) => `<button class="gopb" data-op="${op === '×' ? '÷' : '×'}" data-where="${where}" data-now="${op}" aria-label="${op === '×' ? 'Show the division facts' : 'Show the times facts'}">`
  + [['×', 'times'], ['÷', 'divide']].map(([o, ic]) => `<span class="gsg${op === o ? ' on' : ''}">${icon(ic)}</span>`).join('') + '</button>';
// the legend: each stage's cell, its name and how many of the goal's facts are at it (#142: op '÷': of the 81 ÷ facts,
// with the locked ones counted apart)
function legendHTML(rec, op = '×') {
  const cnt = Object.fromEntries(STAGES.map((s) => [s, 0]));
  if (op === '÷') DIV_FACTS.forEach((f) => cnt[rec.facts[f.key]?.s ?? 'new']++); else Facts.goal(rec).forEach((k) => cnt[rec.facts[k]?.s ?? 'new']++);
  const lk = op === '÷' ? DIV_FACTS.length - Facts.divOpen(rec).size : 0;
  if (op === '÷') cnt.new -= lk;   // (a locked fact is counted as locked, not New)
  const np = Facts.polished(rec, op).size;   // #115: and, while any ⭐ needs one, the polish mark and how many
  return STAGES.map((s) => `<span class="lg" data-s="${s}"><i class="cell s-${s}">${icon(STAGE_LOOK[s].ic)}</i>${STAGE_LOOK[s].name}<b>${cnt[s]}</b></span>`).join('')
    + (np ? `<span class="lg" data-p="1" aria-label="needs a polish: ${np}"><i class="cell s-mastered pol">${icon('mastered')}<span class="polm">${icon('sparkle')}</span></i>Polish<b>${np}</b></span>` : '')
    + (lk ? `<span class="lg" data-s="locked" aria-label="locked: ${lk}"><i class="cell s-new lock">${icon('lock')}</i>Locked<b>${lk}</b></span>` : '');
}
// #133: a fact's progress (Facts.progress) in words: the fast days still to come to ⭐
const toStarText = (p) => (p.toMastered === 0 ? `next right answer to ${icon('star')}` : p.toMastered === 3 ? `3 fast days to ${icon('star')}`
  : `${p.toMastered} more fast day${p.toMastered === 1 ? '' : 's'} to ${icon('star')}`);
// #133: the child's grid: what a fact takes next, icons first and counts a kid reads at a glance, never the answer:
//   [⚡⚡○ fast days 2/3 ➜ ★] (pips: what the next stage takes; ✔ for right in a row), "1 more fast day to ⭐" (all the
//   way), and today: ✔ counted (come back tomorrow) | ✖ a miss today (tomorrow) | ⚡ under 3 s today counts (a New fact,
//   which climbs on right answers in a row any day, is never told to wait for tomorrow)
function gridProgHTML(p) {
  if (!p) return '';
  const N = p.need;
  if (!N) return `<span class="gprog"><span class="gl gneed">${icon('star')} Mastered!</span></span>`;
  if (N.kind === 'polish') return `<span class="gprog"><span class="gl gneed" data-kind="polish" data-have="0" data-want="1">${icon('sparkle')} 1 fast answer to shine</span></span>`;
  const pip = N.kind === 'streak' ? 'check' : 'power', n = Math.max(N.want, N.have);
  const pips = Array.from({ length: n }, (_, i) => (i < N.have ? icon(pip) : '<i class="pip0"></i>')).join('');
  const lab = N.kind === 'streak' ? `in a row ${N.have}/${N.want}` : N.kind === 'check' ? 'fast once' : `fast days ${N.have}/${N.want}`;
  // (a New fact climbs on right answers in a row, any day: it is never told to wait for tomorrow)
  const day = N.kind === 'streak' ? { counted: `today ${icon('check')} a fast day`, blocked: `today ${icon('cross')} a miss — keep going`, open: `today ${icon('power')} under 3 s counts` }[p.today]
    : { counted: `today ${icon('check')} — come back tomorrow`, blocked: `today ${icon('cross')} — try again tomorrow`, open: `today ${icon('power')} under 3 s counts` }[p.today];
  return `<span class="gprog"><span class="gl gneed" data-kind="${N.kind}" data-have="${N.have}" data-want="${N.want}"><span class="pips">${pips}</span><small>${lab}</small>${icon('arrow')}<i class="cell s-${p.next}">${icon(STAGE_LOOK[p.next].ic)}</i></span>`
    + `<span class="gl gstar">${toStarText(p)}</span><span class="gl gday" data-today="${p.today}">${day}</span></span>`;
}
// #133: the parent view: the same, in a line of words
function parentProgHTML(p) {
  if (!p) return '';
  const N = p.need, nm = (s) => STAGE_LOOK[s].name;
  const day = { counted: `today ${icon('check')} fast day counted`, blocked: `today ${icon('cross')} missed: fast days count again tomorrow`, open: 'no fast day today yet' }[p.today];
  const t = !N ? `${icon('star')} Mastered for good`
    : N.kind === 'polish' ? `${icon('sparkle')} needs a polish: 1 answer under 3 s`
    : (N.kind === 'streak' ? `right in a row ${N.have}/${N.want} → ${nm(p.next)}` : N.kind === 'check' ? `quick check: 1 answer under 3 s → ${nm(p.next)}` : `fast days ${N.have}/${N.want} → ${nm(p.next)}`)
      + ` · ${toStarText(p)} · ${day}`;
  return `<small class="pprog"${N ? ` data-kind="${N.kind}" data-have="${N.have}" data-want="${N.want}"` : ''}${N && N.kind !== 'polish' ? ` data-today="${p.today}"` : ''}>${t}</small>`;
}
const Progress = {
  // (#50: rm = the profile 🗑️ Remove is asking about, null when it isn't; kept apart from Reset's confirm, so one
  // button's ✔ can never do the other's)
  // (#142: op = the child's grid's facts, '×' or '÷'; pop = the parent view's. Each opens on ×)
  mode: null, from: null, sel: null, cur: null, tab: null, psel: null, confirm: false, rm: null, holdT: null, cheering: null, cheerT: null, badgeKey: null, op: '×', pop: '×',
  init() {
    $('masteryB').addEventListener('click', (e) => { e.stopPropagation(); this.openGrid('hud'); });
    $('gridB').addEventListener('click', (e) => { e.stopPropagation(); this.openGrid('pause'); });
    $('gridX').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    $('gridCells').addEventListener('click', (e) => { const c = e.target.closest('.cell'); if (c) { e.stopPropagation(); this.pick(+c.dataset.a, +c.dataset.b); } });
    // #142: the ×/÷ toggle (the child's grid and the parent view)
    for (const id of ['gridOp', 'pBody']) $(id).addEventListener('click', (e) => { const b = e.target.closest('.gopb'); if (b) { e.stopPropagation(); this.setOp(b.dataset.op, b.dataset.where, true); } });
    // the backdrop: a click outside a panel does nothing (it never reaches the pause screen underneath)
    for (const id of ['grid', 'parent']) $(id).addEventListener('click', (e) => e.stopPropagation());
    // the parent button: held for PARENT.hold it opens the view; letting go, sliding off or a cancel stops it
    const pb = $('parentB');
    pb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.holdStart(); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) pb.addEventListener(ev, () => this.holdStop());
    pb.addEventListener('contextmenu', (e) => e.preventDefault());
    pb.addEventListener('click', (e) => e.stopPropagation());
    // the keyboard: hold Enter or Space on the focused button (kept away from the title's own Enter)
    pb.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.holdStart(); } });
    pb.addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.stopPropagation(); this.holdStop(); } });
    pb.addEventListener('blur', () => this.holdStop());
    $('parentX').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    $('pTabs').addEventListener('click', (e) => { const b = e.target.closest('.ptab'); if (b) this.act('tab', b.dataset.k); });
    $('pBody').addEventListener('click', (e) => {
      if (e.target.closest('.gopb')) return;   // (#142: the toggle, above)
      const c = e.target.closest('.cell'); if (c && c.dataset.a) { this.psel = [+c.dataset.a, +c.dataset.b]; this.drawParent(); return; }
      // #69: back up / restore (in the tap itself: Safari keeps a download, and opens a file picker, only from a tap)
      const k = e.target.closest('[data-bk]'); if (k) { BackupUI.act(k.dataset.bk); return; }
      const b = e.target.closest('[data-act]'); if (b) this.act(b.dataset.act, this.tab, b.dataset.w);   // (#134: the wiring button's mode)
    });
    $('pConfirm').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) this.act(b.dataset.act, this.tab); });
    Facts.onCheer = (tables, C) => this.cheer(tables, C);
  },
  // ---- the child's grid
  canGrid() { return !!Game.child && !Game.child.guest && !!Facts.rec; },
  // open the grid from 'hud' (pauses the game; closing carries on) or 'pause' (the pause screen is up)
  openGrid(from = Title.on ? 'pause' : 'hud') {
    if (this.mode || Garage.on || !this.canGrid()) return false;
    if (from === 'hud') { if (FixUI.mode || Title.on) return false; setPause(true); }
    else if (!Title.on || !Game.pilot) return false;
    this.mode = 'grid'; this.from = from; this.sel = null; this.cur = null; this.op = '×';
    $('grid').classList.add('on'); this.drawGrid();
    if (!Game.manual) Sfx.click();
    return true;
  },
  // #142: switch the grid (where 'grid', the child's) or the parent view's grid ('parent') to op '×' or '÷' (left out: the other
  // one). The child's grid has ÷ only while division is on for them. The fact picked is let go. focus: a tap or key on
  // the toggle did it (the keyboard's focus goes back to the button pressed)
  canDiv() { return Facts.divOn(); },
  setOp(op, where = this.mode, focus = false) {
    if (!this.mode || where !== this.mode) return { ok: false, why: 'not open' };
    const cur = where === 'grid' ? this.op : this.pop, o = op ?? (cur === '×' ? '÷' : '×');
    if (!['×', '÷'].includes(o)) return { ok: false, why: 'times or division' };
    if (where === 'grid' && o === '÷' && !this.canDiv()) return { ok: false, why: 'division is off' };
    if (where === 'grid') { this.op = o; this.sel = this.cur = null; this.drawGrid(); } else { this.pop = o; this.psel = null; this.drawParent(); }
    if (focus) (where === 'grid' ? $('gridOp') : $('pBody')).querySelector('.gopb')?.focus({ preventScroll: true });
    if (!Game.manual) Sfx.click();
    return { ok: true, op: o };
  },
  drawGrid() {
    if (this.mode !== 'grid') return;
    if (this.op === '÷' && !this.canDiv()) this.op = '×';
    const rec = Facts.rec, C = Game.child, ms = Facts.mastery(), div = this.op === '÷';
    const face = $('gridFace'); face.innerHTML = icon(C.ic); face.style.setProperty('--c', C.hex);
    // (#142: the ÷ grid counts its own ⭐s, out of 81)
    $('gridCount').textContent = div ? `${Facts.divCounts(rec).mastered}/${DIV_FACTS.length}` : `${ms.mastered}/${ms.goal}`;
    $('gridOp').innerHTML = this.canDiv() ? opToggleHTML(this.op, 'grid') : '';
    $('grid').classList.toggle('div', div);
    $('gridCells').innerHTML = gridHTML(rec, { sel: this.sel, cur: this.cur, op: this.op });
    $('gridLegend').innerHTML = legendHTML(rec, this.op);
    if (div) { $('gridInfo').innerHTML = this.divInfo(rec, this.sel); return; }
    // the fact picked and its typical time. No answer: the grid can be opened mid-repair, and it mustn't be a
    // times table to copy a typed plug's answer from (the parent view shows answers)
    const p = this.sel, f = p && makeFact('×', p[0], p[1]), e = f && rec.facts[f.key], s = f ? Facts.stage(f.key) : null, pol = s === 'mastered' && !!e?.polish;
    // #133: and its progress (gridProgHTML: counts, never the answer)
    $('gridInfo').innerHTML = !p ? `<span class="dim">${icon('tap')} ${icon('timer')}</span>`
      : `<i class="cell s-${s}${pol ? ' pol' : ''}">${icon(STAGE_LOOK[s].ic)}${pol ? `<span class="polm">${icon('sparkle')}</span>` : ''}</i><span>${p[0]} × ${p[1]}</span><span>${icon('timer')} ${secs(Facts.typical(e))}</span>`
        + gridProgHTML(Facts.progressOf(f.key, rec));
  },
  // #142: the ÷ grid's tap info for the cell at [d, q] (row: the divisor; place in the row): the fact, its cell and typical
  // time and its progress, as the × grid's; a locked one says what opens it, without naming its × partner (that would give
  // the answer away). Never the answer
  divInfo(rec, p) {
    if (!p) return `<span class="dim">${icon('tap')} ${icon('timer')}</span>`;
    const f = divFact(p[1], p[0]), e = rec.facts[f.key], s = e?.s ?? 'new', pol = s === 'mastered' && !!e?.polish;
    if (!Facts.divOpenKey(f.key, rec)) return `<i class="cell s-new lock">${icon('lock')}</i><span>${f.a} ÷ ${f.b}</span><span class="gprog"><span class="gl gdlock">opens when its ${icon("times")} is ${icon("known")}</span></span>`;
    return `<i class="cell s-${s}${pol ? ' pol' : ''}">${icon(STAGE_LOOK[s].ic)}${pol ? `<span class="polm">${icon('sparkle')}</span>` : ''}</i><span>${f.a} ÷ ${f.b}</span><span>${icon('timer')} ${secs(Facts.typical(e))}</span>`
      + gridProgHTML(Facts.progressOf(f.key, rec));
  },
  // pick the cell at row a, column b of the grid showing (a click on it): on the ÷ grid, row a is the divisor
  pick(a, b) {
    if (this.mode !== 'grid' || !TABLES.includes(a) || !TABLES.includes(b)) return null;
    if (this.op === '÷') { const f = divFact(b, a); return this.tapCell(f.a, f.b); }
    return this.tapCell(a, b);
  },
  // tap a cell (as a click on it does): pick that fact. (#142: on the ÷ grid, a ÷ b: 54, 6 for 54 ÷ 6)
  tapCell(a, b) {
    if (this.mode === 'grid' && this.op === '÷') {
      const f = makeFact('÷', a, b); if (!f) return null;
      this.sel = [f.b, f.answer]; this.drawGrid(); if (!Game.manual) Sfx.click();
      const e = Facts.rec.facts[f.key];
      return { op: '÷', fact: `${f.a} ÷ ${f.b}`, key: f.key, open: Facts.divOpenKey(f.key), stage: Facts.stage(f.key), polish: Facts.polished().has(f.key), typical: Facts.typical(e), info: icRead($('gridInfo')),
        progress: Facts.progressOf(f.key) };
    }
    const f = makeFact('×', a, b);
    if (this.mode !== 'grid' || !f) return null;
    this.sel = [a, b]; this.drawGrid(); if (!Game.manual) Sfx.click();
    return { op: '×', fact: `${a} × ${b}`, key: f.key, stage: Facts.stage(f.key), polish: Facts.polished().has(f.key), typical: Facts.typical(Facts.rec.facts[f.key]), info: icRead($('gridInfo')),
      progress: Facts.progressOf(f.key) };   // (#133: what the info's progress lines show)
  },
  // the keyboard's arrows / the d-pad move a cursor over the cells, picking each fact as it lands
  move(dx, dy) {
    const [a, b] = this.cur || this.sel || [1, 1], n = TABLES.length;
    this.cur = this.sel = [((a - 1 + dy + n) % n) + 1, ((b - 1 + dx + n) % n) + 1];
    this.drawGrid();
  },
  // close whichever is open. The grid opened from the HUD goes straight back to the game.
  close() {
    const m = this.mode, from = this.from; if (!m) return false;
    this.holdStop();
    this.mode = this.from = null; this.confirm = false; this.rm = null; this.psel = null; this.op = this.pop = '×'; BackupUI.reset();
    $('grid').classList.remove('on'); $('parent').classList.remove('on'); $('pConfirm').classList.remove('on'); $('parentPanel').classList.remove('locked');
    if (m === 'grid' && from === 'hud') startPlay(); else Title.draw();
    if (!Game.manual) Sfx.click();
    return true;
  },
  // a key while one is open goes to it and nowhere else (Enter isn't the pause screen's ▶, arrows don't
  // drive). Returns 'native' for the keys the browser should still handle: Tab, and Enter / Space on a
  // focused parent-view button (so it clicks)
  key(e) {
    if (e.code === 'Tab' || ((this.mode === 'parent' || e.target?.closest?.('.gopb')) && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space'))) return 'native';
    if (this.mode === 'parent' && BackupUI.open) { BackupUI.key(e); return 'used'; }   // #69: the restore summary has the keys
    if (e.code === 'Escape') { if (this.confirm || this.rm) this.act('cancel', this.tab); else this.close(); return 'used'; }
    // #142: X (or /) flips the grid showing between × and ÷ (the child's: while division is on for them)
    if ((e.code === 'KeyX' || e.code === 'Slash') && !e.repeat && !this.confirm && !this.rm) { this.setOp(null, this.mode); return 'used'; }
    // #50: ◀ ▶ (and A D) move along the profile chips, wrapping
    if (this.mode === 'parent' && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) { this.stepTab(e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : -1, true); return 'used'; }
    if (this.mode === 'grid') {
      if (e.code === 'KeyT') { if (!e.repeat) this.close(); return 'used'; }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[e.code];
      if (d) this.move(...d);
    }
    return 'used';
  },
  // the gamepad while one is open: the d-pad moves over the grid; B (or Y, or Start) closes; in the reset
  // confirm B keeps the child
  pad(pad) {
    if (!pad) return;
    if (this.mode === 'parent' && BackupUI.open) { BackupUI.pad(pad); return; }   // #69: the restore summary has the pad
    if (this.mode === 'grid' && (pad.upP || pad.downP || pad.leftP || pad.rightP)) this.move((pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0));
    // #50: the d-pad's ◀ ▶ (or LB / RB) move along the profile chips
    if (this.mode === 'parent' && (pad.leftP || pad.rightP || pad.lbP || pad.rbP)) this.stepTab(pad.rightP || pad.rbP ? 1 : -1);
    if (pad.xP && !this.confirm && !this.rm) this.setOp(null, this.mode);   // #142: X flips the grid between × and ÷
    if (pad.bP || pad.startP || (this.mode === 'grid' && pad.yP)) { if (this.confirm || this.rm) this.act('cancel', this.tab); else this.close(); }
  },
  // the ⭐ badge on the HUD and its twin on the pause screen: mastered out of the goal (nothing for Guest)
  drawBadge() {
    const ms = this.canGrid() ? Facts.mastery() : null, txt = ms ? `${ms.mastered}/${ms.goal}` : '';
    if (txt === this.badgeKey) return; this.badgeKey = txt;
    $('masteryB').classList.toggle('on', !!ms); $('masteryN').textContent = txt;
    $('gridB').classList.toggle('on', !!ms); $('gridN').textContent = txt;
  },
  // ---- the table cheer: tables (e.g. [7]) just all Mastered for child C. A banner with the table's nine
  // facts popping in as gold stars, confetti, sparks round the mech and a fanfare. It stays up PARENT.cheer ms
  // and doesn't block play.
  // #102: while the garage is open (a build job's answer) it waits, and plays when the garage closes (cheerFlush)
  cheer(tables, C) {
    if (Garage.on) { const h = this.cheerHeld; this.cheerHeld = { tables: [...new Set([...(h && h.child === (C?.id ?? null) ? h.tables : []), ...tables])], child: C?.id ?? null, C }; return null; }
    const prev = this.cheering && this.cheering.child === C?.id ? this.cheering.tables : [];
    const all = [...new Set([...prev, ...tables])];
    this.cheering = { tables: all, child: C?.id ?? null, at: Facts.now() };
    $('cheerBanner').innerHTML = `<div class="head"><span>${icon('trophy')}</span><span class="rb-title">${all.map((t) => '×' + t).join(' ')}</span><span>${icon('party')}</span></div>`
      + all.map(() => `<div class="row">${TABLES.map((n, i) => `<i class="cell s-mastered" style="animation-delay:${(0.25 + i * 0.09).toFixed(2)}s">${icon('mastered')}</i>`).join('')}</div>`).join('');
    const el = $('cheer'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    confetti($('cheerConfetti'), 80);
    const m = Game.humans[0]?.mech;
    if (m) for (let i = 0; i < 4; i++) Sparks.burst(m.pos.x + Math.cos(i * 1.6) * 4, m.pos.y + 10 + i, m.pos.z + Math.sin(i * 1.6) * 4, 30, SPARK_GLINT, 9);
    if (!Game.manual) { Sfx.unlock(); Sfx.table(); }
    clearTimeout(this.cheerT);
    this.cheerT = setTimeout(() => { this.cheering = null; $('cheer').classList.remove('on'); }, PARENT.cheer);
    this.drawBadge(); if (this.mode === 'grid') this.drawGrid();
  },
  // #102: play the table cheer held while the garage was open (its tables, or null if there was none)
  cheerFlush() {
    const h = this.cheerHeld; if (!h || Garage.on) return null;
    this.cheerHeld = null; this.cheer(h.tables, h.C); return h.tables;
  },
  // ---- the parent view
  holdStart() {
    if (this.mode || this.holdT || !Title.on || Garage.on) return false;
    $('parentB').classList.add('holding');
    this.holdT = setTimeout(() => { this.holdT = null; $('parentB').classList.remove('holding'); this.openParent(); }, PARENT.hold);
    return true;
  },
  holdStop() { if (this.holdT) { clearTimeout(this.holdT); this.holdT = null; } $('parentB').classList.remove('holding'); },
  kids() { return CHILDREN.filter((C) => !C.guest); },
  // #50: the next (d = 1) or last (-1) profile's chip, wrapping; not while a confirm or the restore summary is up. focus:
  // the keyboard did it (the chip takes focus, so Enter / Tab go on from there). The chip is scrolled into view
  stepTab(d, focus) {
    const K = this.kids(); if (this.mode !== 'parent' || this.confirm || this.rm || BackupUI.open || !K.length) return null;
    const i = K.findIndex((C) => C.id === this.tab), C = K[((i < 0 ? 0 : i + d) + K.length) % K.length];
    this.act('tab', C.id);
    const b = $('pTabs').querySelector('.ptab.on');
    if (b) { if (focus) b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
    return C.id;
  },
  // open the parent view on whoever is playing (or the first child); outside the title / pause screen it pauses first
  // (#50: with no profiles at all, it says so: tab is null)
  openParent(c) {
    if (Garage.on) return false;
    if (this.mode === 'grid') this.close();
    if (this.mode) return false;
    if (!Title.on) setPause(true);
    const C = childOf(c), K = C && !C.guest ? C : Game.child && !Game.child.guest ? Game.child : this.kids()[0];
    this.mode = 'parent'; this.tab = K?.id ?? null; this.psel = null; this.confirm = false; this.rm = null; this.pop = '×';
    $('parent').classList.add('on'); $('parentPanel').scrollTop = 0; this.drawParent();
    if (!Game.manual) Sfx.click();
    return true;
  },
  // what the parent view shows for child c, straight from the record (nothing is written)
  data(c) {
    const C = childOf(c); if (!C || C.guest) return null;
    const rec = Facts.peek(C), steps = ladderSteps(rec.ladder), days = Facts.days(rec, PARENT.days), td = days[days.length - 1];
    return {
      id: C.id, name: C.name, mastery: Facts.mastery(C), step: rec.step, steps: steps.length, stepName: stepName(steps[rec.step - 1]),
      next: rec.step < steps.length ? { step: rec.step + 1, name: stepName(steps[rec.step]) } : null,
      slowest: Facts.slowest(rec, PARENT.slowest).map((q) => ({ fact: `${q.a} × ${q.b}`, key: q.key, stage: q.s, ms: q.ms, n: q.n, right: q.right, progress: Facts.progressOf(q.key, rec) })),   // (#133)
      days: days.map((d) => ({ date: d.date, ms: Math.round(d.ms), min: +(d.ms / 60000).toFixed(2) })),
      todayMs: Math.round(td.ms), today: +(td.ms / 60000).toFixed(2),
      fixMs: (() => { const f = Facts.fixDays(rec, PARENT.days); return { today: f[f.length - 1].median, days: f }; })(),   // #48: median fix times
      grid: Facts.grid(rec), cheered: Object.keys(rec.cheered || {}).map(Number), polish: [...Facts.polished(rec)],   // #115: the ⭐ facts that need a polish
      wiring: rec.wiring,   // #134: their Quick Fix setting ('math' or 'colour'), the parent's switch
      track: ladderId(rec.ladder),   // #161: their ladder, 'start' or 'check' (whatever id the record saved it under), the parent's switch
      // #142: division: on or off (the parent's switch); div = the ÷ facts: counts (open, stages of the 81, mastered,
      // polish), grid (rows[d-1][q-1] = q·d ÷ d's stage, or 'locked' while it isn't open) and the 10 slowest
      division: Facts.divOn(rec, C),
      div: { ...Facts.divCounts(rec), grid: TABLES.map((d) => TABLES.map((q) => { const k = divFact(q, d).key; return Facts.divOpenKey(k, rec) ? rec.facts[k]?.s ?? 'new' : 'locked'; })),
        slowest: Facts.slowest(rec, PARENT.slowest, '÷').map((q) => ({ fact: `${q.a} ÷ ${q.b}`, key: q.key, stage: q.s, ms: q.ms, n: q.n, right: q.right, progress: Facts.progressOf(q.key, rec) })) },
    };
  },
  // minutes a day for the last two weeks as a small bar chart (hand-drawn SVG); today's bar is blue, marked with a dot (I4: a
  // circle, not a ● glyph)
  chartSVG(days) {
    const W = 280, H = 114, top = 16, base = 96, bw = 14, step = W / days.length, max = Math.max(5 * 60e3, ...days.map((d) => d.ms));
    const WD = 'SMTWTFS';
    let g = `<line x1="0" y1="${base + 0.5}" x2="${W}" y2="${base + 0.5}" stroke="rgba(255,255,255,.35)"/>`;
    days.forEach((d, i) => {
      const x = i * step + (step - bw) / 2, h = d.ms ? Math.max(2, (d.ms / max) * (base - top)) : 0, today = i === days.length - 1;
      g += `<rect class="bar${today ? ' today' : ''}" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="3" data-date="${d.date}" data-ms="${Math.round(d.ms)}"><title>${d.date}: ${mins(d.ms)} min</title></rect>`;
      if (d.ms) g += `<text x="${(x + bw / 2).toFixed(1)}" y="${(base - h - 4).toFixed(1)}">${mins(d.ms)}</text>`;
      g += today ? `<circle class="todayDot" cx="${(x + bw / 2).toFixed(1)}" cy="${base + 9.5}" r="3.4"/>` : `<text class="dim" x="${(x + bw / 2).toFixed(1)}" y="${base + 13}">${WD[d.wd]}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutes practised a day, last ${days.length} days">${g}</svg>`;
  },
  drawParent() {
    if (this.mode !== 'parent') return;
    if (this.tab != null && !this.kids().some((C) => C.id === this.tab)) this.tab = this.kids()[0]?.id ?? null;   // (#50: theirs was removed)
    $('pTabs').parentElement.classList.toggle('many', this.kids().length > 3);
    $('pTabs').innerHTML = this.kids().map((C) => `<button class="chip ptab${C.id === this.tab ? ' on' : ''}" data-k="${C.id}" aria-label="${esc(C.name)}" aria-pressed="${C.id === this.tab}" style="--c:${C.hex}"><b class="face">${icon(C.ic)}</b><span>${esc(C.name)}</span></button>`).join('');
    // #224: a save failed (storage full): say so at the top, plainly, with what to do
    const warn = store.unsaved.size ? `<p class="pwarn" id="pSaveWarn" role="alert">${icon('warn')}<span>Progress isn't saving: this device's storage is full or turned off. Make a backup below.</span></p>` : '';
    // #50: no profiles yet: say so, and where to make one (the backup section stays: a restore can bring players back)
    if (this.tab == null) {
      this.confirm = false; this.rm = null; $('pConfirm').classList.remove('on');
      $('pBody').innerHTML = warn + `<div class="pnone" id="pNone"><span class="big">${icon('smile')}</span><b>No players yet</b><span class="hint">Tap ${icon('plus', { label: 'new player' })} on the title to make one.</span></div>` + BackupUI.html();
      BackupUI.draw(); return;
    }
    const D = this.data(this.tab), rec = Facts.peek(this.tab), div = this.pop === '÷';
    // (#142: on the ÷ grid, psel is [divisor, answer place]; the fact is written without its answer)
    const p = this.psel, f = p && (div ? divFact(p[1], p[0]) : makeFact('×', p[0], p[1])), e = f && rec.facts[f.key], s = f ? rec.facts[f.key]?.s ?? 'new' : null;
    const info = !p ? '<span class="dim">Tap a fact for its time</span>'
      : div && !Facts.divOpenKey(f.key, rec) ? `<i class="cell s-new lock">${icon('lock')}</i><span>${f.a} ÷ ${f.b}</span><small>Locked · opens once its ${icon('times')} partner is Known</small>`
      : `<i class="cell s-${s}">${icon(STAGE_LOOK[s].ic)}</i><span>${div ? `${f.a} ÷ ${f.b}` : `${p[0]} × ${p[1]} = ${f.answer}`}</span><small>${STAGE_LOOK[s].name} · typical ${secs(Facts.typical(e))} · ${e ? `${e.right}/${e.n} right` : 'not asked yet'}</small>`
        + parentProgHTML(Facts.progressOf(f.key, rec));   // #133: what it takes next, and today
    // #133: the rules in a line, so a parent can explain a fact's progress (Facts.answer; these don't change)
    const key = `<p class="pkey">${icon('new')}${icon('arrow')}${icon('learning')} 2 right in a row · ${icon('learning')}${icon('arrow')}${icon('known')} right under 3 s on 2 days · ${icon('known')}${icon('arrow')}${icon('star')} on 3 days.`
      + ` A day counts once. A miss stops that day counting and drops a stage (a ${icon('star')} keeps its star and needs a polish: 1 answer under 3 s).`
      + (div ? ` ${icon('divide')} facts follow the same rules; each opens once its ${icon('times')} partner is Known, and at most 1 Quick Fix wire in 3 is a ${icon('divide')} fact.` : '') + '</p>';   // (#142)
    const SL = div ? D.div.slowest : D.slowest;
    const slow = SL.length ? SL.map((q) => `<li data-key="${q.key}"><i class="cell s-${q.stage}">${icon(STAGE_LOOK[q.stage].ic)}</i>${q.fact}<span class="t">${secs(q.ms)}</span></li>`).join('') : '<li class="none">No answers yet</li>';
    $('pBody').innerHTML = warn + `<div class="psum"><span>${icon('star')} Mastered <b>${D.mastery.mastered}/${D.mastery.goal}</b></span>`
      + `<span class="pdiv">${icon('divide')} ${icon('star')} <b>${D.div.mastered}/${D.div.goal}</b> · ${D.div.open} open${D.division ? '' : ' · off'}</span>`   // #142
      + `<span>Step <b>${D.step}/${D.steps}</b>: ${D.stepName}</span><span>Today <b>${mins(D.todayMs)} min</b></span>`
      + `<span class="pfix" title="Today's median fix time (board open to reboot), ${D.fixMs.days[D.fixMs.days.length - 1].n} fixes">${icon('wrench')}${icon('timer')} <b>${secs(D.fixMs.today)}</b> median fix</span></div>`
      + `<div class="pcols"><div class="pgrid"><div class="pgop">${opToggleHTML(this.pop, 'parent')}</div><div class="fgrid">${gridHTML(rec, { sel: p, op: this.pop })}</div><div class="ginfo">${info}</div><div class="legend">${legendHTML(rec, this.pop)}</div>${key}</div>`
      + `<div class="pstats"><div><h3>10 slowest ${div ? `${icon('divide')} ` : ''}facts (typical time)</h3><ol class="pslow">${slow}</ol></div>`
      + `<div class="pchart"><h3>Minutes a day, last ${PARENT.days} days · today ${mins(D.todayMs)}</h3>${this.chartSVG(Facts.days(rec, PARENT.days))}</div>`
      // #134: the child's Quick Fix wiring, math or colours: only here (a child can't turn the math off)
      + `<div class="psets"><div class="pset" role="group" aria-label="Quick Fix wiring for ${esc(D.name)}"><h3>Quick Fix wiring</h3><div class="pseg">`
      + PWIRE.map((W) => `<button class="pbtn pw${D.wiring === W.id ? ' on' : ''}" data-act="wiring" data-w="${W.id}" aria-pressed="${D.wiring === W.id}">${icon(W.ic)}<span>${W.name}</span></button>`).join('')
      + `</div><p>${D.wiring === 'math' ? 'Each wire is a times fact.' : 'Colours only: no facts are practised.'}</p></div>`
      // #142: division, beside it: on or off for this child
      + `<div class="pset" role="group" aria-label="Division for ${esc(D.name)}"><h3>Division</h3><div class="pseg">`
      + PDIV.map((W) => `<button class="pbtn pw${(D.division ? 'on' : 'off') === W.id ? ' on' : ''}" data-act="division" data-w="${W.id}" aria-pressed="${(D.division ? 'on' : 'off') === W.id}">${icon(W.ic)}<span>${W.name}</span></button>`).join('')
      + `</div><p>${D.division ? 'Each ÷ fact opens once its × fact is Known.' : 'Times facts only.'}</p></div>`
      // #161: the ladder, start from the beginning or a quick check (the only way to the quick check for a profile already made)
      + `<div class="pset plad" role="group" aria-label="Where ${esc(D.name)} starts"><h3>Where to start</h3><div class="pseg">`
      + Object.entries(LADDER_LOOK).map(([id, L]) => `<button class="pbtn pw${D.track === id ? ' on' : ''}" data-act="ladder" data-w="${id}" aria-pressed="${D.track === id}" aria-label="${L.name}">${icon(L.ic)}<span>${L.name}</span></button>`).join('')
      + `</div><p>${LADDER_LOOK[D.track]?.hint ?? ''} Changing it keeps every fact's progress.</p></div></div>`
      + `<div class="pact">${D.next ? `<button class="pbtn step" data-act="step">${icon('skip')} Open step ${D.next.step}: ${D.next.name}</button>` : `<button class="pbtn step off" data-act="step" disabled>${icon('check')} Every step is open</button>`}</div>`
      // (#50: 🗑️ Reset and 🗑️ Remove side by side, on a row of their own)
      + `<div class="pact pdanger"><button class="pbtn reset" data-act="reset">${icon('bin')} Reset ${esc(D.name)}</button><button class="pbtn remove" data-act="remove">${icon('bin')} Remove ${esc(D.name)}</button></div></div></div>`
      + BackupUI.html();   // #69: back up and restore (every child, not just this tab's)
    const cf = $('pConfirm'); cf.classList.toggle('on', this.confirm || !!this.rm); $('parentPanel').classList.toggle('locked', this.confirm || !!this.rm);
    // #50: 🗑️ Remove asks first, as Reset does: their icon and name, their ⭐ count, and that it can't be undone
    if (this.rm) cf.innerHTML = `<span class="big">${icon('bin')}${icon(childOf(this.rm).ic)}</span><span>Remove <b>${esc(D.name)}</b> from this device? Their player and all their progress go (${icon('star')} ${D.mastery.mastered}/${D.mastery.goal}, step ${D.step}, their garage and squad). This can't be undone.</span>`
      + `<div class="pact"><button class="pbtn keep" data-act="cancel">${icon('cross')} Keep</button><button class="pbtn remove" data-act="confirmRemove">${icon('bin')} Remove ${esc(D.name)}</button></div>`;
    else if (this.confirm) cf.innerHTML = `<span class="big">${icon('bin')}${icon(childOf(this.tab).ic)}</span><span>Reset <b>${D.name}</b>? Every fact goes back to New (${icon('star')} ${D.mastery.mastered}/${D.mastery.goal}, step ${D.step}), with the minutes and the cheers. This can't be undone.</span>`
      + `<div class="pact"><button class="pbtn keep" data-act="cancel">${icon('cross')} Keep</button><button class="pbtn reset" data-act="confirm">${icon('bin')} Reset ${D.name}</button></div>`;
    BackupUI.draw();   // #69: the restore summary over it, when it's up
  },
  // the parent view's buttons (and __rb.parentDo): 'tab' (show child c), 'step' (open their next step),
  // 'reset' (ask), 'confirm' (reset them, once asked), 'cancel' (don't: Reset's or Remove's),
  // #50: 'remove' (ask), 'confirmRemove' (remove them, once asked about them: Profiles.remove),
  // #134: 'wiring' (their Quick Fix setting to v, 'math' or 'colour'; left out: the other one). It's saved in their record (the live
  // one if they're playing), so the next Quick Fix uses it; the keyboard's focus stays on the button pressed
  act(what, c, v) {
    if (this.mode !== 'parent') return { ok: false, why: 'parent view closed' };
    if (what === 'cancel' && c == null && this.tab == null) { this.confirm = false; this.rm = null; this.drawParent(); return { ok: true }; }
    const C = childOf(c ?? this.tab); if (!C || C.guest) return { ok: false, why: 'no such child' };
    let res = { ok: true }, refocus = null;
    if (what === 'tab') { this.tab = C.id; this.psel = null; this.confirm = false; this.rm = null; }
    else if (what === 'step') res = Facts.as(C, () => (Facts.rec.step < Facts.steps.length ? Facts.openStep(Facts.rec.step + 1) : { ok: false, why: 'every step is open' }));
    else if (what === 'reset') { this.tab = C.id; this.confirm = true; this.rm = null; $('parentPanel').scrollTop = 0; }
    else if (what === 'remove') { this.tab = C.id; this.rm = C.id; this.confirm = false; $('parentPanel').scrollTop = 0; }
    else if (what === 'cancel') { this.confirm = false; this.rm = null; }
    else if (what === 'wiring') {
      const m = v ?? (Facts.peek(C).wiring === 'math' ? 'colour' : 'math');
      res = Facts.as(C, () => Facts.setWiring(m)) ? { ok: true, wiring: m } : { ok: false, why: 'math or colour' };
      if (res.ok) refocus = ['wiring', m];
    }
    // #161: 'ladder' (v = 'start' | 'check'; left out: the other one): their profile's ladder and their record's (Profiles.setLadder)
    else if (what === 'ladder') {
      const l = v ?? (ladderId(Facts.peek(C).ladder) === 'check' ? 'start' : 'check');
      res = Profiles.setLadder(C.id, l);
      if (res.ok) refocus = ['ladder', l];
    }
    // #142: 'division' (v = 'on' | 'off', or true | false; left out: the other one), saved in their record as wiring is
    else if (what === 'division') {
      const on = v == null ? !Facts.divOn(Facts.peek(C), C) : v === true || v === 'on' ? true : v === false || v === 'off' ? false : null;
      res = on != null && Facts.as(C, () => Facts.setDivision(on)) ? { ok: true, division: on } : { ok: false, why: 'on or off' };
      if (res.ok) refocus = ['division', on ? 'on' : 'off'];
    }
    else if (what === 'confirm') { if (!this.confirm || this.rm || C.id !== this.tab) return { ok: false, why: 'not asked' }; res = Facts.reset(C); this.confirm = false; this.psel = null; }
    else if (what === 'confirmRemove') {
      if (!this.rm || this.confirm || C.id !== this.rm || C.id !== this.tab) return { ok: false, why: 'not asked' };
      const K = this.kids(), i = K.indexOf(C), was = Title.tiles()[Title.kid];
      res = Profiles.remove(C.id); this.rm = null; this.psel = null;
      if (res.ok) {
        const left = this.kids();
        this.tab = (left[i] || left[i - 1] || left[0])?.id ?? null;   // the next chip along (the last one's: the one before)
        Title.drawKids(was === C.id || res.wasLast ? GUEST.id : was);
      }
    }
    else return { ok: false, why: 'no such button' };
    if (!Game.manual) Sfx.click();
    this.drawParent(); this.drawBadge(); Title.draw();
    if (refocus) $('pBody').querySelector(`[data-act="${refocus[0]}"][data-w="${refocus[1]}"]`)?.focus({ preventScroll: true });
    return res;
  },
};

// #69: back up and restore, in the parent view (so behind its hold). ⬇ Back up downloads every child's progress as
// robot-battle-backup-<date>.json; ⬆ Restore picks a file, checks it (Backup.validate) and shows, per child, what this
// device has, what the backup has and what the choice makes of them: keep this device / use the backup / keep the best
// (the default). Nothing is written until ✔ Restore. A file that can't be used says why and changes nothing.
// Keys: Tab / Enter on the buttons; in the summary ↑ ↓ pick a child, ← → their choice, Enter restores, Esc cancels.
// Pad: the same on the d-pad, A restores (OK on a refused file), B cancels. Picking the file needs a tap or a key: no
// browser opens a file chooser from a gamepad.
const RESTORE_CHOICE = [
  { id: 'device', ic: 'home', name: 'Keep this device' },
  { id: 'backup', ic: 'up', name: 'Use backup' },
  { id: 'best', ic: 'star', name: 'Keep the best' },
];
// the summary's rows: a count from Backup.count, its icon and its word
const RESTORE_ROWS = [
  { k: 'mastered', ic: 'mastered', name: 'Mastered' }, { k: 'known', ic: 'known', name: 'Known' }, { k: 'answered', ic: 'check', name: 'Facts tried' },
  { k: 'step', ic: 'arrow', name: 'Step' }, { k: 'parts', ic: 'bolt', name: 'Parts found' }, { k: 'upgrades', ic: 'upgrade', name: 'Upgrades' },
  { k: 'unlocks', ic: 'sparkle', name: 'Unlocks' }, { k: 'shapes', ic: 'legs', name: 'Leg shapes' }, { k: 'minutes', ic: 'timer', name: 'Minutes' },
  { k: 'squad', ic: 'squad', name: 'Squadbots' },   // #58
];
const BackupUI = {
  open: false, text: null, name: null, why: null, sum: null, choices: {}, cur: 0, msg: null, last: null,
  init() {
    $('pFile').addEventListener('change', (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) this.pick(f); });
    $('pRestore').addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('[data-bk]'); if (b) this.act(b.dataset.bk, b.dataset.k); });
  },
  // the buttons: 'backup' (download), 'restore' (pick a file), 'choose' (k = 'child:choice'), 'confirm', 'cancel'
  act(what, k) {
    if (Progress.mode !== 'parent') return { ok: false, why: 'parent view closed' };
    if (!Game.manual) Sfx.click();
    if (what === 'backup') return this.download();
    if (what === 'restore') { $('pFile').click(); return { ok: true, picking: true }; }
    if (what === 'choose') { const [id, c] = String(k).split(':'); return this.choose(id, c); }
    if (what === 'confirm') return this.confirm();
    if (what === 'cancel') { this.reset(); Progress.drawParent(); return { ok: true }; }
    return { ok: false, why: 'no such button' };
  },
  // ⬇ Back up: made and downloaded inside the tap (a Blob link with the download attribute: Safari on iPhone and iPad
  // saves it to Files, desktop browsers to Downloads). The link's URL is let go a minute later, not straight away.
  download() {
    const obj = Backup.now(), text = JSON.stringify(obj, null, 1), name = Backup.fileName();
    const kids = Object.keys(obj.data).filter((k) => Backup.kidOf(k)).map((k) => Backup.kidOf(k).id);
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60e3);
      this.msg = { ok: true, text: kids.length ? `Saved ${name}: ${andList(kids.map((id) => childOf(id)?.name ?? id))}.` : `Saved ${name}. Nobody has progress on this device yet.` };
    } catch (e) { this.msg = { ok: false, text: "This browser wouldn't save the file." }; }
    this.last = { name, bytes: text.length, kids };
    Progress.drawParent();
    return { ok: this.msg.ok, name, bytes: text.length, kids, backup: obj };
  },
  // a file picked: read it (a little past the size limit, so a huge one is refused, not loaded) and show the summary
  pick(file) {
    const part = file.slice(0, BACKUP.maxBytes + 1);
    const read = part.text ? part.text() : new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsText(part); });
    return read.then((t) => this.load(t, file.name), () => this.load(null, file.name));
  },
  // open the summary for a backup's text (null: it couldn't be read). A preview: nothing is written
  load(text, name = 'backup') {
    if (Progress.mode !== 'parent') return { ok: false, why: 'parent view closed' };
    this.open = true; this.text = text; this.name = String(name); this.choices = {}; this.cur = 0; this.msg = null;
    const p = text == null ? { ok: false, why: "it couldn't be read" } : Backup.restore(text);
    this.why = p.ok ? null : p.why; this.sum = p.ok ? p.summary : null;
    Progress.confirm = false; Progress.rm = null; $('parentPanel').scrollTop = 0;   // (the summary covers the panel from its top)
    Progress.drawParent();
    return { ok: p.ok, why: this.why, summary: this.sum };
  },
  // the children the summary asks about (the ones in the backup)
  asked() { return this.sum ? this.sum.kids.filter((q) => q.inBackup) : []; },
  choose(id, c) {
    if (!this.open || !this.sum || !RESTORE_CHOICE.some((q) => q.id === c) || !this.asked().some((q) => q.child === id)) return { ok: false, why: 'no such choice' };
    this.choices[id] = c;
    const p = Backup.restore(this.text, this.choices, false);   // the summary again, for the new choice (still nothing written)
    if (p.ok) this.sum = p.summary;
    this.cur = this.asked().findIndex((q) => q.child === id);
    Progress.drawParent();
    return { ok: true, choices: { ...this.choices } };
  },
  // ✔ Restore: the only write. A file refused, or storage that won't take it, leaves the summary up and says why
  confirm() {
    if (!this.open || !this.sum) return { ok: false, why: this.why || 'nothing to restore' };
    const choices = Object.fromEntries(this.asked().map((q) => [q.child, this.choices[q.child] ?? 'best']));
    const res = Backup.restore(this.text, choices, true);
    if (!res.ok) { this.why = res.why; this.sum = null; Progress.drawParent(); return res; }
    const done = res.summary.kids.filter((q) => q.inBackup);
    this.reset();
    this.msg = { ok: true, text: `Restored from ${res.summary.meta.exported ? res.summary.meta.exported.slice(0, 10) : 'the backup'}: ` + done.map((q) => `${q.name} (${RESTORE_CHOICE.find((c) => c.id === q.choice).name.toLowerCase()})`).join(', ') + '.' };
    Progress.drawParent(); Progress.drawBadge(); Title.draw();
    return res;
  },
  reset() { this.open = false; this.text = this.sum = this.why = null; this.choices = {}; this.cur = 0; this.msg = null; },
  // the section at the foot of the parent view
  html() {
    const m = this.msg;
    return `<div class="pbak" id="pBak"><h3>Backup</h3><div class="pact"><button class="pbtn bak" data-bk="backup">${icon('down', { label: 'download' })} Back up</button>`
      + `<button class="pbtn bak" data-bk="restore">${icon('up', { label: 'load' })} Restore</button></div>`
      + `<p>${Progress.kids().length ? `Saves ${this.kidNames()}'s progress to a file, or loads one back.` : 'Nobody to save yet: Restore loads players back from a file.'} Guest's is never saved.</p>`
      + `<div class="pbakmsg${m && !m.ok ? ' bad' : ''}" id="pBakMsg">${m ? icon(m.ok ? 'check' : 'warn') + `<span>${esc(m.text)}</span>` : ''}</div></div>`;
  },
  kidNames() { return andList(Progress.kids().map((C) => C.name)); },
  // the summary over the parent view (or why the file can't be used)
  draw() {
    const el = $('pRestore'); if (!el) return;
    el.classList.toggle('on', this.open); $('pBody').inert = this.open; $('parentPanel').classList.toggle('locked', this.open || Progress.confirm || !!Progress.rm);
    if (!this.open) { el.textContent = ''; return; }
    if (!this.sum) {
      el.innerHTML = `<h3>${icon('warn')}<span>That file can't be restored</span></h3><div class="meta">${esc(this.name)}</div>`
        + `<div class="why">Because ${esc(this.why)}.</div><div>Nothing was changed.</div>`
        + `<div class="pact"><button class="pbtn keep" data-bk="cancel">${icon('check', { label: 'OK' })} OK</button></div>`;
      return;
    }
    const S = this.sum, at = S.meta.exported ? new Date(S.meta.exported) : null;
    const when = at && !isNaN(at) ? at.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'an unknown time';
    let h = `<h3>${icon('up')}<span>Restore ${esc(this.name)}</span></h3><div class="meta">Made ${esc(when)}${S.meta.device ? ' on ' + esc(S.meta.device) : ''}. Nothing changes until you tap Restore.</div>`;
    const asked = this.asked();
    for (const q of S.kids) {
      const C = childOf(q.child) || { id: q.child, name: q.name, ic: q.ic, hex: q.hex }, k = asked.indexOf(q);   // (#49: or a player the backup brings)
      h += `<div class="rkid${k === this.cur && asked.length > 1 ? ' cur' : ''}" style="--c:${C.hex}" data-child="${C.id}"><div class="who">${q.newProfile ? icon('plus', { label: 'new player' }) : ''}${icon(C.ic)}<b>${esc(C.name)}</b>${q.renamed ? `<small>(${esc(q.renamed)} here)</small>` : ''}</div>`;
      if (!q.inBackup) { h += `<div class="note">Not in this backup: ${C.name}'s progress here stays as it is.</div></div>`; continue; }
      h += `<div class="rtab"><span></span><span class="h">This device</span><span class="h">Backup</span><span class="h">After</span>`;
      for (const R of RESTORE_ROWS) {
        const d = q.device?.[R.k], b = q.backup?.[R.k], z = q.result?.[R.k];
        h += `<span class="lb">${icon(R.ic)}${R.name}</span><span class="n">${d ?? '–'}</span><span class="n">${b ?? '–'}</span><span class="n res${q.lower.includes(R.k) ? ' lower' : ''}" data-k="${R.k}">${z ?? '–'}</span>`;
      }
      h += `</div><div class="rchoice">` + RESTORE_CHOICE.map((c) => `<button data-bk="choose" data-k="${C.id}:${c.id}" aria-pressed="${q.choice === c.id}">${icon(c.ic)}${c.name}</button>`).join('') + '</div>';
      if (q.lower.length) h += `<div class="warn">${icon('warn')} This lowers ${C.name}'s ${q.lower.map((k) => RESTORE_ROWS.find((R) => R.k === k)?.name.toLowerCase() ?? k).join(', ')}.</div>`;
      h += '</div>';
    }
    h += `<div class="pact"><button class="pbtn keep" data-bk="cancel">${icon('cross', { label: 'cancel' })} Cancel</button><button class="pbtn go" data-bk="confirm">${icon('check', { label: 'restore' })} Restore</button></div>`;
    el.innerHTML = h;
  },
  // keys while the summary is up (Tab, and Enter / Space on a focused button, stay the browser's)
  key(e) {
    if (e.code === 'Escape') { this.act('cancel'); return; }
    if (e.repeat) return;
    if (e.code === 'Enter') { this.act(this.sum ? 'confirm' : 'cancel'); return; }
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (d) this.nudge(...d);
  },
  pad(pad) {
    if (pad.bP || pad.startP) { this.act('cancel'); return; }
    if (pad.aP) { this.act(this.sum ? 'confirm' : 'cancel'); return; }
    if (pad.upP || pad.downP || pad.leftP || pad.rightP) this.nudge((pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0));
  },
  // ↑ ↓ move between the children; ← → change that child's choice
  nudge(dx, dy) {
    const asked = this.asked(); if (!asked.length) return;
    if (dy) { this.cur = (this.cur + dy + asked.length) % asked.length; Progress.drawParent(); }
    if (dx) { const q = asked[this.cur], i = RESTORE_CHOICE.findIndex((c) => c.id === q.choice); this.choose(q.child, RESTORE_CHOICE[(i + dx + RESTORE_CHOICE.length) % RESTORE_CHOICE.length].id); }
    $('pRestore').querySelector('.rkid.cur, .rkid')?.scrollIntoView?.({ block: 'nearest' });
  },
  // what's showing (for __rb.backupView)
  view() {
    const el = $('pRestore');
    return {
      open: this.open, name: this.name, why: this.why, choices: this.sum ? Object.fromEntries(this.asked().map((q) => [q.child, q.choice])) : null, cur: this.cur,
      summary: this.sum, msg: this.msg, last: this.last, shown: el.classList.contains('on'), text: this.open ? el.innerText : null,
      after: this.sum ? Object.fromEntries([...el.querySelectorAll('.rkid[data-child]')].map((k) => [k.dataset.child, Object.fromEntries([...k.querySelectorAll('.res[data-k]')].map((n) => [n.dataset.k, n.textContent]))])) : null,
    };
  },
};
// #49: names in a sentence: 'Max and Sam', 'Ada, Max and Sam'
const andList = (n) => (n.length > 2 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n.join(' and '));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// HUD: speed bars and legs-vs-torso compass
const SPEED_BARS = 8;
function buildHud() {
  const el = $('speed');
  for (let i = 0; i < SPEED_BARS; i++) { const b = document.createElement('i'); b.style.height = (14 + i * 5) + 'px'; el.appendChild(b); }
  // one slot per weapon, keys 1-5; a locked one wears a 🔒, the rail gun a ring that fills as it charges
  WEAPONS.forEach((w, i) => { const d = document.createElement('button'); d.className = 'wpn'; d.dataset.w = w; d.setAttribute('aria-label', w); d.innerHTML = `${icon(WEAPON[w].ic)}<small>${i + 1}</small>${WEAPON[w].locked ? `<span class="lk">${icon('lock')}</span>` : ''}${w === 'rail' ? '<span class="chg"></span>' : ''}`; $('weapons').appendChild(d); });
}
// #122: the boss in the meadow, if one is up (not yet fixed, taken apart or gone): the boss bar shows it
// (#167 slice 2: in the endless world, only a boss within WORLD.harder.bar m of player 1: a far one in a loaded chunk doesn't keep it up)
const bossUp = () => { const p = Game.world && Game.humans[0]?.mech.pos; return Game.robots.find((r) => ROBOT_TYPES[r.type].boss && r.state !== 'ally' && !r.ringWait && (!p || Math.hypot(r.pos.x - p.x, r.pos.z - p.z) <= WORLD.harder.bar)) || null; };
function updateHud() {
  const h = Game.humans[0]; if (!h) return;
  const m = h.mech, f = Math.abs(m.speed) / MECH.topSpeed, on = Math.round(f * SPEED_BARS);
  [...$('speed').querySelectorAll('i')].forEach((b, i) => { b.classList.toggle('on', i < on); b.classList.toggle('max', on >= SPEED_BARS); });
  const hp = m.health / m.maxHealth, fill = $('hpFill'), col = hp > 0.5 ? 'var(--green)' : hp > 0.25 ? 'var(--yellow)' : '#ff4d5e';
  fill.style.width = (hp * 100) + '%'; fill.style.background = col; fill.style.boxShadow = `0 0 10px ${col}`;
  for (const d of $('weapons').children) {
    const w = d.dataset.w, open = Game.unlocked.has(w);
    d.classList.toggle('on', w === h.weapon); d.classList.toggle('lock', !open);
    const lk = d.querySelector('.lk'); if (lk) lk.style.display = open ? 'none' : '';
    if (updateHud.newWpn === w) { d.classList.add('new'); updateHud.newWpn = null; }
    const ch = d.querySelector('.chg'); if (ch) ch.style.setProperty('--p', m.charge ? clamp(m.charge.t / WEAPON.rail.charge, 0, 1).toFixed(3) : 0);
  }
  $('hurt').style.opacity = Game.hurtFlash.toFixed(3);
  // compass is camera-up: torso is always up-ish, legs show their offset
  const camYaw = m.torsoYaw;
  $('cLegs').style.transform = `rotate(${-(m.legHeading - camYaw)}rad)`;
  $('cTorso').style.transform = `rotate(${-(m.torsoYaw - camYaw)}rad)`;
  // the pilot: their helmet portrait and name, in their colour, beside the hearts
  const P = h.pilot, pk = P ? P.id : '';
  if (pk !== updateHud.pilotKey) {
    updateHud.pilotKey = pk; const el = $('pilotHud'); el.classList.toggle('on', !!P);
    if (P) { el.style.setProperty('--c', P.hex); $('pilotFace').src = pilotFace(P).toDataURL(); $('pilotName').textContent = P.name; }
  }
  // parts count (and the bag, if it's open), hidden parts found, and squad name tags
  $('partsN').textContent = Game.parts;
  $('foundN').textContent = foundText();
  // a hidden part just picked up: +1 and its icon drop out of the 🔩 count
  for (const id of updateHud.partPop || []) {
    const pop = document.createElement('span'); pop.className = 'pop'; pop.innerHTML = `+1 ${icon(PARTS[id].ic)}`;
    pop.addEventListener('animationend', () => pop.remove()); $('partsBox').append(pop);
    while ($('partsBox').querySelectorAll('.pop').length > 4) $('partsBox').querySelector('.pop').remove();
  }
  updateHud.partPop = null;
  FixUI.drawBag();
  Progress.drawBadge();  // ⭐ mastered / goal (nothing for Guest)
  Waves.draw();          // the 🌊 wave number, and the clear screen
  // each squadmate's tag is edged in its glow colour, to match it in the meadow
  // (the squadmate picked to go home wears a 🏠 until the new robot's fix is done)
  // #59: under the name, its energy bar. Powered down, the tag goes dark with a sleep icon, a warning one as its
  // rescue clock runs out
  const downIc = (r) => (r.state !== 'down' ? null : r.downT > ROBOT.warnTime ? 'sleep' : 'warn');
  const goHome = h.repair?.home, sk = Game.squad.map((r) => r.id + ':' + r.name + ':' + (downIc(r) ?? '') + ':' + (r.saved ? 's' : 'r')).join('|') + '/' + (goHome?.id ?? '');
  if (sk !== updateHud.squadKey) {
    updateHud.squadKey = sk; const el = $('squad'); el.textContent = '';
    for (const r of Game.squad) {
      const dn = downIc(r);
      const d = document.createElement('div'); d.className = 'mate' + (r === goHome ? ' home' : '') + (r.gold ? ' gold' : '') + (dn ? ' down' : '');
      if (r !== goHome) { d.style.borderColor = r.glowColor; d.style.boxShadow = dn ? 'none' : `0 0 10px ${r.glowColor}`; }
      const b = document.createElement('b'); b.innerHTML = icon(r === goHome ? 'home' : dn || ROBOT_TYPES[r.type].ic); d.append(b, r.name);
      if (r.gold && r !== goHome) d.insertAdjacentHTML('beforeend', icon('goldstar'));   // 🌟 after the name
      if (!r.saved && r !== goHome) d.insertAdjacentHTML('beforeend', `<i class="rcr">${icon('recruit')}</i>`);   // #58: a recruit's chevron, on its corner
      d.insertAdjacentHTML('beforeend', '<i class="mhp"><b></b></i>');
      el.append(d);
    }
  }
  // #122: the boss bar: up while a boss is in the meadow (glitched, or powered down till it's fixed, taken apart or reboots),
  // beside the squad chips (#365: never in their place); its name, and its health as the blade's gold (dimmed while it's down, red-edged as it winds up)
  const boss = bossUp(), bb = $('bossBar'), rt = bb.parentElement;
  if (rt.classList.contains('boss-on') !== !!boss) { rt.classList.toggle('boss-on', !!boss); updateHud.squadKey = null; }
  if (boss) {
    const T = ROBOT_TYPES[boss.type], f = clamp(boss.health / boss.maxHealth, 0, 1);
    if ($('bossName').textContent !== T.name) { $('bossName').textContent = T.name; bb.setAttribute('aria-label', T.name); }
    bb.classList.toggle('cent', boss.type === 'centipede');   // #141: the Centipede's own bar, in segments
    bb.classList.toggle('razor', boss.type === 'razor');      // #364: Razor's own bar: a spinning saw and a blade leg's point, red cuts
    $('bossFill').style.width = (f * 100).toFixed(1) + '%';
    bb.classList.toggle('down', boss.state === 'down'); bb.classList.toggle('hot', boss.state === 'glitched' && T.hot(boss));
    bb.classList.toggle('shield', !!boss.linkBy);         // #123: a satellite's link: the boss's shield shows on the bar
  }
  Game.squad.forEach((r, k) => {   // (#59: the bars follow every hit and mend without redrawing the tags)
    const f = clamp(r.health / r.maxHealth, 0, 1), bar = $('squad').children[k]?.querySelector('.mhp b'); if (!bar) return;
    bar.style.width = (f * 100).toFixed(1) + '%'; bar.style.background = f > 0.5 ? 'var(--green)' : f > 0.25 ? 'var(--yellow)' : '#ff4d5e';
  });
  // the prompt sits beside the downed robot on screen
  const pr = !h.repair && !Game.paused && promptRobot(h), pe = $('prompt');
  let shown = false;
  if (pr) {
    const v = new V3(pr.pos.x, pr.pos.y + 3, pr.pos.z).project(h.rig.cam);
    if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) {
      shown = true;
      let x = clamp((v.x * 0.5 + 0.5) * innerWidth + 70, 10, innerWidth - 190), y = clamp((-v.y * 0.5 + 0.5) * innerHeight, 60, innerHeight - 60);
      // #103: on a touch screen (just the 🔧, as a marker: FIX is the button) it stays under the top row and above the thumbs
      // (between the thumbs it may come down to the bottom; over the stick's or the buttons' corner it stays above them)
      if (touch.state.touchMode) {
        const u = innerWidth >= 700 && innerHeight >= 700 ? 1.3 : 1, top = Math.max($('health').getBoundingClientRect().bottom, $('squad').getBoundingClientRect().bottom, $('bossBar').getBoundingClientRect().bottom) + 36;   // (#122: under the boss bar too)
        x = clamp(x - 40, 10, innerWidth - 70);
        const mid = x > 175 * u && x + 56 < innerWidth - 260 * u;
        y = clamp(y, top, Math.max(top, mid ? innerHeight - 70 : innerHeight - 260 * u - 40));
      }
      pe.style.left = x + 'px'; pe.style.top = y + 'px';
    }
  }
  pe.classList.toggle('on', shown);
  $('pFix').classList.toggle('full', Game.squad.length >= REPAIR.squadMax && !Game.squad.includes(pr) && !(pr && ROBOT_TYPES[pr.type].noSquad));   // still works: it asks who goes home 🏠 (#59: not for a downed squadmate: that fix is a rescue; #121: nor a clone)
  $('pParts').style.display = pr && ROBOT_TYPES[pr.type].noParts ? 'none' : '';   // #121: a clone drops no part: just the 🔧
  // getting hearts back: the 🔧 button pulses when the bag has a part for a damaged area,
  // each heal floats up from the bar as +N with its source's icon, and the bar flashes
  const ids = FixUI.mendIds().map((k) => k.split('@')[0]), down = m.state === 'down';   // (#59: squadmates' areas too)
  $('mendBtn').classList.toggle('off', down || !ids.length);
  $('mendBtn').classList.toggle('ready', !down && ids.some((id) => Game.bag[id] > 0));
  $('jumpBtn').classList.toggle('on', canJump(m)); $('jumpBtn').classList.toggle('air', (!!m.hop && !(m.adv?.jets && !m.hop.jet)) || down);   // (G4: lit in the air while the jets' jump is left; #70: or the jets on their own)
  // #94: the touch controller's MEND pulses and its JUMP dims as the HUD's 🔧 and ⤴️ do (they hide while it shows)
  touch.el('mend').classList.toggle('ready', $('mendBtn').classList.contains('ready')); touch.el('mend').classList.toggle('dim', $('mendBtn').classList.contains('off'));
  touch.el('jump').classList.toggle('dim', $('jumpBtn').classList.contains('air'));
  if (WpnPick.on && !touch.state.showing) WpnPick.set(false);   // a panel or the pause closes the weapon picker
  const hb = $('health'), now = performance.now();
  for (const src in h.healPop) {
    const v = h.healPop[src];
    if (v < (src === 'ally' ? 5 : 1) && !(v > 0 && m.health >= m.maxHealth)) continue;   // a squadmate's trickle shows every 5
    h.healPop[src] = 0; if (Math.round(v) < 1) continue;
    const pop = document.createElement('span'); pop.className = 'pop'; pop.innerHTML = `+${Math.round(v)} ${icon(HEAL_IC[src])}`;
    pop.addEventListener('animationend', () => pop.remove());
    hb.append(pop); updateHud.healAt = now;
    while (hb.querySelectorAll('.pop').length > 6) hb.querySelector('.pop').remove();   // no pile-up if animations never run
  }
  hb.classList.toggle('heal', now - (updateHud.healAt || -1e9) < 450 || !!h.beam);
  // powered down: the world greys out and a ring fills until the reboot (🤖 when a squadmate is mending it)
  document.body.classList.toggle('off', down);
  if (down) {
    const ov = $('downOv');
    ov.style.setProperty('--p', clamp(1 - Math.min(m.downT / PLAYER.downTime, 1 - m.health / (m.maxHealth * PLAYER.wakeHealth)), 0, 1).toFixed(3));
    const di = m.downT > PLAYER.warnTime ? 'sleep' : 'warn', de = $('downIco');   // 💤, then ⚠️ just before the reboot (redrawn only when it changes)
    if (de.dataset.k !== di) { de.dataset.k = di; de.innerHTML = icon(di); }
    ov.classList.toggle('beam', !!h.beam);
  }
}

