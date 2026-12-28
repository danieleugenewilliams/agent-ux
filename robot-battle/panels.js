'use strict';
// ===========================================================================
// Quick Fix, naming, parts picker and parts bag panels (player 0). Drag a plug
// onto the port with the same colour and shape, or tap a plug then tap its port.
// In the picker, tap up to two parts and ✔. The world keeps running behind every
// panel; only the mouse is freed from pointer lock.
// ===========================================================================
const ENTRY_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✔'];
const FixUI = {
  mode: null, r: null, sel: -1, drag: null,
  init() {
    const board = $('board');
    board.addEventListener('pointerdown', (e) => {
      const plug = e.target.closest('.plug'), port = e.target.closest('.port');
      if (plug && plug.classList.contains('burnt')) { e.preventDefault(); this.patch(+plug.dataset.plug); return; }   // a tap patches a burnt plug
      if (plug && plug.classList.contains('typed')) { e.preventDefault(); this.sel = -1; this.openEntry(+plug.dataset.plug); return; }   // a tap opens the keypad
      if (plug && !plug.classList.contains('done')) {
        e.preventDefault();
        this.drag = { plug: +plug.dataset.plug, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
        board.setPointerCapture(e.pointerId); this.draw();
      } else if (port && this.sel >= 0) { const i = this.sel; this.sel = -1; this.tryWire(i, +port.dataset.port); }
    });
    board.addEventListener('pointermove', (e) => { if (this.drag) { this.drag.x = e.clientX; this.drag.y = e.clientY; this.draw(); } });
    board.addEventListener('pointerup', (e) => {
      const d = this.drag; if (!d) return; this.drag = null;
      const j = this.portAt(e.clientX, e.clientY);
      if (j >= 0) { this.sel = -1; this.tryWire(d.plug, j); }
      else if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 10) { this.sel = this.sel === d.plug ? -1 : d.plug; this.draw(); }   // a tap picks the plug up
      else this.draw();
    });
    board.addEventListener('pointercancel', () => { this.drag = null; this.draw(); });
    $('fixX').addEventListener('click', () => this.dismiss());
    // P3-1: a tap on a puzzle card opens it; in an open puzzle a tap on a segment (🔥) or a part tile (🔍) answers it
    $('fixSlots').addEventListener('click', (e) => { const c = e.target.closest('.card'); if (c) { e.stopPropagation(); this.openPuzzle(+c.dataset.k); } });
    $('puz').addEventListener('pointerdown', (e) => {
      const t = e.target.closest('[data-a]'); if (!t || !this.puz) return;
      e.preventDefault(); this.puzKb = false;
      const P = this.puzzleOpen(); if (P) this.answerPuzzle(this.puz.k, P.type === 'break' ? +t.dataset.a : t.dataset.a);
    });
    // the keypad for a typed plug: 1–9, ⌫ 0 ✔ (the keyboard's digits, Backspace and Enter work too)
    // (I3: ⌫ and ✔ stay the keys' values, data-k; they're drawn as the erase and check icons)
    $('entKeys').innerHTML = ENTRY_KEYS.map((k) => `<button data-k="${k}" class="${k === '✔' ? 'ok' : k === '⌫' ? 'del' : ''}" aria-label="${k === '⌫' ? 'Delete' : k === '✔' ? 'OK' : k}">${k === '⌫' ? icon('erase') : k === '✔' ? icon('check') : k}</button>`).join('');
    $('entKeys').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); this.key(b.dataset.k); } });
    $('nameOk').addEventListener('click', () => this.confirmName());
    $('nameDice').addEventListener('click', () => { if (this.r) { setRobotName(this.r, randomName()); $('nameIn').value = this.r.name; } if (!Game.manual) Sfx.click(); });
    $('pFix').addEventListener('click', (e) => { e.stopPropagation(); this.fromPrompt('fix'); });
    $('pParts').addEventListener('click', (e) => { e.stopPropagation(); this.fromPrompt('parts'); });
    $('pickTiles').addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t) this.pick(Game.humans[0], t.dataset.part); });
    $('pickOk').addEventListener('click', () => this.takePicks(Game.humans[0]));
    $('pickX').addEventListener('click', () => this.dismiss());
    $('bagBtn').addEventListener('click', (e) => { e.stopPropagation(); this.toggleBag(); });
    $('bagX').addEventListener('click', () => this.dismiss());
    $('mendBtn').addEventListener('click', (e) => { e.stopPropagation(); this.toggleMend(); });
    $('jumpBtn').addEventListener('click', (e) => { e.stopPropagation(); const h = Game.humans[0]; if (!Game.paused && !h?.repair && !['wires', 'parts', 'home', 'name'].includes(this.mode)) jumpMech(h); });   // as C: not while fixing, taking parts, sending home or naming
    $('mendX').addEventListener('click', () => this.dismiss());
    $('mendTiles').addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t) this.useMend(Game.humans[0], t.dataset.part); });
    $('homeTiles').addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t) this.pickHome(Game.humans[0], Game.squad.find((q) => q.id === +t.dataset.id)); });
    $('homeX').addEventListener('click', () => this.dismiss());
    // the weapon slots on the HUD: a tap picks one (a locked one buzzes)
    $('weapons').addEventListener('click', (e) => { const b = e.target.closest('.wpn'); if (b) { e.stopPropagation(); if (selectWeapon(Game.humans[0], b.dataset.w)) WpnPick.set(false); } });   // (#94: picking one closes the touch picker)
  },
  fromPrompt(choice) { const h = Game.humans[0], r = h && promptRobot(h); if (r) chooseFor(h, r, choice); },
  icon(ci, fill, stroke) { return `<svg viewBox="0 0 40 40"><g fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round">${SHAPE_SVG[WIRE_COLORS[ci].shape]}</g></svg>`; },
  show(id) { for (const p of ['fix', 'namer', 'picker', 'bag', 'mend', 'home']) $(p).classList.toggle('on', id === p); },
  // a round part tile: its icon on its colour
  // a part that unlocks a weapon wears that weapon's icon (the 🔭 scope: ☄️)
  tile(id, cls = '') { const P = PARTS[id], u = P.unlocks && WEAPON[P.unlocks] ? `<span class="unl">${icon(WEAPON[P.unlocks].ic)}</span>` : ''; return `<button class="tile ${cls}" data-part="${id}" aria-label="${id}" style="background:${P.hex}">${icon(P.ic, { label: id })}${u}</button>`; },
  openWires(r) {
    this.mode = 'wires'; this.r = r; this.sel = -1; this.drag = null; this.pad = 'plug'; this.cur = 0;   // mode first, so freeing the mouse isn't a pause
    this.puz = null; this.cardCur = Math.max(0, r.board?.puzzles?.findIndex((q) => !q.done) ?? 0); this.cardKb = false; this.puzKb = false; $('fix').classList.remove('puzzling');
    // beside the 🔧🤖: what beat it (🧲 = shut down by the electromagnet, so there's little to fix)
    $('fixHow').innerHTML = r.beatenBy && WEAPON[r.beatenBy] ? icon(WEAPON[r.beatenBy].ic) : '';
    this.show('fix'); this.renderWires();
    if (document.pointerLockElement) document.exitPointerLock();
  },
  // the plugs and ports. A burnt plug is charred, with a badge: 🔌 (the bag has a new wire) or ✂️ and the taps left
  // Math wiring: each plug shows its fact beside a small colour shape (its cable), and each port only its
  // answer (no colour, no shape) until its wire is in. A typed plug (a familiar fact, or a burnt plug with
  // no 🔌 in the bag) wears a 🔢 badge and a dashed white rim, and its port shows ❓ until it's answered:
  // tap it and type. A burnt plug with a 🔌 in the bag wears the 🔌. A plug just answered wrong shows its right answer.
  renderWires() {
    const W = this.r.wires, C = WIRE_COLORS, M = !!W.facts, show = W.show && W.show.until > performance.now() ? W.show.plug : -1;
    $('board').classList.toggle('math', M);
    $('plugs').innerHTML = W.plugs.map((ci, i) => {
      const typed = typedPlug(W, i) && !W.burnt[i];
      const b = W.burnt[i] ? `<b class="fixb">${Game.bag.wiring > 0 ? icon(PARTS.wiring.ic) : M ? icon('math') : icon('cut') + '<i>' + W.scrub[i] + '</i>'}</b>` : typed ? `<b class="fixb">${icon('math')}</b>` : '';
      const face = M ? this.icon(ci, '#fff', '#14182a') + `<span class="fact">${factText(W.facts[i])}</span>` : this.icon(ci, '#fff', '#14182a');
      const rv = M && i === show ? `<span class="reveal">= ${W.facts[i].answer}</span>` : '';
      return `<div class="plug${W.burnt[i] ? ' burnt' : typed ? ' typed' : ''}" data-plug="${i}" data-color="${C[ci].color}" style="background:${C[ci].hex}">${face}${b}${rv}</div>`;
    }).join('');
    $('ports').innerHTML = W.ports.map((ci, j) => (M
      ? `<div class="port" data-port="${j}" style="--wc:${C[ci]?.hex ?? '#fff'}">${portHidden(W, j) ? `<span class="ans hide">${icon('question')}</span>` : `<span class="ans">${portAnswer(W, j)}</span>`}</div>`
      : `<div class="port" data-port="${j}" data-color="${C[ci].color}" style="border-color:${C[ci].hex};color:${C[ci].hex}">${this.icon(ci, C[ci].hex, 'none')}</div>`)).join('');
    this.renderSlots();
    this.draw();
  },
  // ---- P3-1: the board's slots (from wave 1): a chip per wire, in its cable's colour and shape, and a card per puzzle
  renderSlots() {
    const B = this.r?.board, el = $('fixSlots');
    $('fix').classList.toggle('ramp', !!B);
    if (!B?.puzzles) { el.innerHTML = ''; return; }
    const W = this.r.wires;
    el.innerHTML = W.plugs.map((ci, i) => `<span class="wchip" data-plug="${i}" style="background:${WIRE_COLORS[ci].hex}">${this.icon(ci, '#fff', '#14182a')}</span>`).join('')
      + B.puzzles.map((P, k) => `<button class="card" data-k="${k}" aria-label="${PUZZLES[P.type].name}">${icon(PUZZLES[P.type].ic, { label: PUZZLES[P.type].name })}</button>`).join('');
  },
  // the puzzle open now (null on the board)
  puzzleOpen() { return (this.puz && this.r?.board?.puzzles?.[this.puz.k]) || null; },
  // open puzzle card k of the board (a solved one stays shut). Keys held from the board let go, so they don't carry on.
  openPuzzle(k) {
    const P = this.mode === 'wires' && !this.entry && this.r?.board?.puzzles?.[k];
    if (!P || P.done) { if (P && !Game.manual) Sfx.buzz(); return false; }
    this.puz = { k, cur: 0, lock: false, hint: -1, miss: null, solved: false, tw: null }; this.cardCur = k; this.sel = -1; this.drag = null;
    for (const c of this.puzCodes()) keys.delete(c);
    $('fix').classList.add('puzzling');
    if (!Game.manual) Sfx.click();
    this.drawPuzzle(); this.draw();
    // #48: the first time this child meets this type, a hand taps the right answer once (PUZZLE.hint); it never blocks
    // a tap, and a tap stops it
    const H = puzzleHints(true);
    if (!H[P.type]) { H[P.type] = Facts.now(); P.hinted = true; Facts.save(); this.playHint(P); }
    return true;
  },
  // the first-time hint: a 👆 over the panel (pointer-events none, so every tap goes through) that taps the answer: the
  // break, the part, or 🧠's three tiles in order
  playHint(P) {
    this.stopHint();
    const box = $('puz'), at = (a) => box.querySelector(`[data-a="${a}"]`)?.getBoundingClientRect();
    const pts = (P.type === 'chain' ? P.answer : [P.answer]).map(at).filter((b) => b && b.width);
    if (!pts.length) return;
    const el = document.createElement('div'); el.className = 'hand'; el.innerHTML = icon('tap'); el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el); this.hint = { el, type: P.type, until: performance.now() + PUZZLE.hint };
    const xy = (b) => `translate(${Math.round(b.left + b.width / 2)}px, ${Math.round(b.top + b.height / 2)}px)`;
    const f = [{ transform: xy(pts[0]) + ' translate(-30%, 40%) scale(1)', opacity: 0, offset: 0 }], step = 1 / pts.length;
    pts.forEach((b, i) => {
      const o = i * step;
      f.push({ transform: xy(b) + ' translate(-30%, 40%) scale(1)', opacity: 1, offset: o + step * 0.35 });
      f.push({ transform: xy(b) + ' translate(-30%, 15%) scale(.82)', opacity: 1, offset: o + step * 0.6 });
      f.push({ transform: xy(b) + ' translate(-30%, 40%) scale(1)', opacity: 1, offset: o + step * 0.85 });
    });
    f.push({ transform: xy(pts[pts.length - 1]) + ' translate(-30%, 60%) scale(1)', opacity: 0, offset: 1 });
    const H = this.hint;
    try { el.animate(f, { duration: PUZZLE.hint, easing: 'ease-in-out', fill: 'forwards' }); } catch (e) { /* no Web Animations: no hand (it starts hidden) */ }
    H.timer = setTimeout(() => { if (this.hint === H) this.stopHint(); }, PUZZLE.hint);
  },
  stopHint() { const H = this.hint; if (!H) return; this.hint = null; clearTimeout(H.timer); H.el.remove(); },
  closePuzzle() {
    if (!this.puz) return;
    this.stopHint();
    this.puz = null; $('fix').classList.remove('puzzling'); $('puz').innerHTML = '';
    const B = this.r?.board; if (B?.puzzles) { const n = B.puzzles.findIndex((q) => !q.done); if (n >= 0) this.cardCur = n; }
    if (this.mode === 'wires') this.renderWires();
  },
  // the open puzzle: the loop (🔥) or the robot, its symptom and the part tiles (🔍). The cursor (keys, pad) is drawn
  // once keys or a pad are used; after a wrong tap the right answer glows for PUZZLE.glow
  drawPuzzle() {
    const P = this.puzzleOpen(), el = $('puz'); if (!P) { el.innerHTML = ''; return; }
    const Z = this.puz, cur = (padConnected() || this.puzKb) && !Z.solved ? Z.cur : -1;
    if (P.type === 'break') {
      // corners of the loop; the segments run along the top (battery side first), then back along the bottom: 4 are
      // 0, 1 on top and 2, 3 below; 5 are 3 on top, 2 below; 6 are 3 and 3 (#48: the size grows with the wave)
      const L = 46, R = 334, T = 34, Bm = 166, pts = this.loopPts(P.choices.length, L, R, T, Bm);
      const seg = (i) => {
        const [x1, y1, x2, y2] = pts[i], cls = `seg${i === cur ? ' cur' : ''}${i === Z.hint ? ' hint' : ''}${i === Z.miss ? ' miss' : ''}`;
        const hit = `<line class="hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
        if (i !== P.answer || P.done) return `<g class="${cls}" data-a="${i}">${hit}<line class="w" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/></g>`;
        // the break: a gap in the middle; charred (black ends and a scorch) or loose (the two ends pulled apart)
        const mx = (x1 + x2) / 2, dir = Math.sign(x2 - x1), g = 16, up = P.cut === 'loose' ? (y1 < 100 ? 18 : -18) : 0, cut = P.cut === 'charred' ? ' cut' : '';
        const a = `<line class="w${cut}" x1="${x1}" y1="${y1}" x2="${mx - dir * g}" y2="${y1 + up}"/>`, b = `<line class="w${cut}" x1="${mx + dir * g}" y1="${y2 + up}" x2="${x2}" y2="${y2}"/>`;
        const mark = P.cut === 'charred' ? `<ellipse class="char" cx="${mx}" cy="${y1}" rx="26" ry="12"/><circle class="spark" cx="${mx - 6}" cy="${y1 - 4}" r="4"/><circle class="spark" cx="${mx + 8}" cy="${y1 + 3}" r="3"/>`
          : `<circle class="spark" cx="${mx - dir * g}" cy="${y1 + up}" r="5"/><circle class="spark" cx="${mx + dir * g}" cy="${y2 + up}" r="5"/>`;
        return `<g class="${cls}" data-a="${i}">${hit}${a}${b}${mark}</g>`;
      };
      el.innerHTML = `<svg class="loop${P.done ? ' lit' : ''}" viewBox="0 0 380 200" role="img" aria-label="${PUZZLES.break.name}">`
        + `<path class="lead" d="M${L},74 V${T} M${L},126 V${Bm} M${R},74 V${T} M${R},126 V${Bm}"/>`
        + pts.map((_, i) => seg(i)).join('')
        + this.loopPart('battery', L) + this.loopPart('motor', R, ' motor') + '</svg>';
    } else if (P.type === 'chain') {
      // 🧠: the chain's three sockets, each filled as it is tapped right, with an arrow lighting after it, into the robot;
      // its eye, then head, then legs twitch as the arrows reach them. Below, the shuffled tiles (a used one dims).
      const n = P.answer.length, st = P.done ? n : P.step, tw = Z.tw && Z.tw.until > performance.now() ? Z.tw.step : 0;
      const sock = (i) => `<span class="sock${i < st ? ' on' : ''}" style="${i < st ? `background:${CHAIN.tiles[P.answer[i]].hex}` : ''}">${i < st ? icon(CHAIN.tiles[P.answer[i]].ic) : ''}</span>`;
      const arr = (i) => `<b class="arr${i < st ? ' on' : ''}">${icon('arrow')}</b>`;
      const bot = `<svg class="bot${P.done ? ' on' : ''}" viewBox="0 0 80 100" role="img" aria-label="robot">`
        + `<g class="head${st >= 2 ? ' lit' : ''}${tw === 2 ? ' tw' : ''}"><rect x="14" y="6" width="52" height="36" rx="10"/><g class="eye${st >= 1 ? ' lit' : ''}${tw === 1 ? ' tw' : ''}"><circle cx="40" cy="24" r="10"/><circle class="pupil" cx="40" cy="24" r="4"/></g></g>`
        + `<rect class="body" x="20" y="46" width="40" height="28" rx="6"/>`
        + `<g class="legs${st >= 3 ? ' lit' : ''}${tw === 3 ? ' tw' : ''}"><rect x="24" y="76" width="10" height="20" rx="4"/><rect x="46" y="76" width="10" height="20" rx="4"/></g></svg>`;
      el.innerHTML = `<div class="chain" role="img" aria-label="${PUZZLES.chain.name}">${CHAIN.order.map((_, i) => sock(i) + arr(i)).join('')}${bot}</div>`
        + `<div class="tiles">${P.choices.map((id, i) => {
          const C = CHAIN.tiles[id], used = !P.done && P.answer.indexOf(id) >= 0 && P.answer.indexOf(id) < st;
          const cls = `tile${i === cur ? ' cur' : ''}${id === Z.hint ? ' hint' : ''}${id === Z.miss ? ' miss' : ''}${used || P.done ? ' used' : ''}`;
          return `<button class="${cls}" data-a="${id}" aria-label="${id}" style="background:${C.hex}">${icon(C.ic, { label: id })}</button>`;
        }).join('')}</div>`;
      if (tw) { const t = Z.tw; setTimeout(() => { if (this.puz === Z && Z.tw === t) { Z.tw = null; this.drawPuzzle(); } }, t.until - performance.now() + 20); }
    } else {
      const T = ROBOT_TYPES[this.r.type];
      el.innerHTML = `<div class="sym"><span>${icon(T.ic)}</span><span class="badge${P.done ? ' ok' : ''}">${icon(P.done ? 'check' : SYMPTOMS[P.symptom].ic)}</span></div>`
        + `<div class="tiles">${P.choices.map((id, i) => this.tile(id, `${i === cur ? 'cur' : ''}${id === Z.hint ? ' hint' : ''}${id === Z.miss ? ' miss' : ''}${P.done && id === P.answer ? ' on' : ''}`).replace('data-part=', `data-a="${id}" data-part=`)).join('')}</div>`;
    }
  },
  // I3: the loop's 🔋 and ⚙️, drawn from the sprite (they were 52 px <text>): centred on (x, 100), 62 units square, as an
  // icon in text is drawn a fifth bigger than its em. The motor's spin turns it about its own centre (transform-box)
  loopPart(n, x, cls = '') { return `<use class="part${cls}" data-icon="${n}" href="#i-${n}" x="${x - 31}" y="69" width="62" height="62"/>`; },
  // 🔥's segments for a loop of n: [x1, y1, x2, y2] each, the top row left to right from the battery, then the bottom
  // row right to left back to it (the top gets the extra one when n is odd)
  loopPts(n, L, R, T, Bm) {
    const top = Math.ceil(n / 2), bot = n - top, out = [];
    for (let i = 0; i < top; i++) out.push([L + ((R - L) * i) / top, T, L + ((R - L) * (i + 1)) / top, T]);
    for (let i = 0; i < bot; i++) out.push([R - ((R - L) * i) / bot, Bm, R - ((R - L) * (i + 1)) / bot, Bm]);
    return out.map((q) => q.map((v) => Math.round(v * 1000) / 1000));
  },
  // answer the open puzzle (or puzzle k through the hook): right shows it solved for PUZZLE.done, then the board
  // (unless that was the last slot: the robot is fixed and the panel goes); wrong buzzes, shakes and makes the right
  // answer glow for PUZZLE.glow, and the child tries again
  answerPuzzle(k, answer) {
    const r = this.r, Z = this.puz;
    const res = solvePuzzle(Game.humans[0], r, k, answer);
    if (!Z || Z.k !== k || this.mode !== 'wires') return res;
    const P = r.board.puzzles[k];
    if (res !== 'done') this.stopHint();
    if (res === 'next') { Z.hint = -1; Z.miss = null; Z.tw = { step: P.step, until: performance.now() + 450 }; this.drawPuzzle(); return res; }
    if (res === 'wrong') {
      Z.miss = P.type === 'break' ? Number(answer) : answer; Z.hint = P.type === 'chain' ? P.answer[0] : P.answer;
      Z.tw = null;                                         // 🧠: the chain is reset, so the last right tap's twitch stops
      const b = $('puz'); b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad');
      const t = performance.now(); Z.t = t;
      setTimeout(() => { if (this.puz === Z && Z.t === t) { Z.hint = -1; Z.miss = null; this.drawPuzzle(); } }, PUZZLE.glow);
      this.drawPuzzle();
    } else if (res === 'ok') {
      Z.lock = true; Z.solved = true; Z.hint = -1; Z.miss = null;
      if (P.type === 'chain') Z.tw = { step: P.answer.length, until: performance.now() + 450 };
      this.drawPuzzle(); this.renderSlots(); this.draw();
      setTimeout(() => { if (this.puz === Z) this.closePuzzle(); }, PUZZLE.done);
    }
    return res;
  },
  // move the open puzzle's cursor: 🔥's segments sit two along the top (0, 1) and two along the bottom (3, 2), so
  // ◀ ▶ cross the loop and ▲ ▼ go top to bottom; 🔍's tiles are a row
  puzMove(dx, dy) {
    const P = this.puzzleOpen(), Z = this.puz; if (!P || Z.lock) return;
    if (P.type === 'break') {
      // ◀ ▶ move along the segment's row (wrapping), ▲ ▼ jump to the other row's nearest segment (4: as before, a 2 × 2)
      const pts = this.loopPts(P.choices.length, 0, 1, 0, 1), mid = (i) => (pts[i][0] + pts[i][2]) / 2;
      const rowOf = (low) => pts.map((q, i) => i).filter((i) => (pts[i][1] === 1) === low).sort((a, b) => mid(a) - mid(b));
      const low = pts[Z.cur][1] === 1;
      if (dx) { const R = rowOf(low), j = R.indexOf(Z.cur); Z.cur = R[(j + dx + R.length) % R.length]; }
      if (dy) { const R = rowOf(!low), m = mid(Z.cur); Z.cur = R.reduce((b, i) => (Math.abs(mid(i) - m) < Math.abs(mid(b) - m) - 1e-9 ? i : b), R[0]); }
    } else { const n = P.choices.length; Z.cur = (Z.cur + (dx || dy) + n) % n; }
    if (!Game.manual) Sfx.click();
    this.drawPuzzle();
  },
  // the gamepad in an open puzzle: the d-pad moves, A answers, B goes back to the board
  padPuzzle(pad) {
    const P = this.puzzleOpen(); if (!P) return;
    if (pad.bP) { this.closePuzzle(); return; }
    if (pad.aP) { this.answerPuzzle(this.puz.k, P.choices[this.puz.cur]); return; }
    const dx = (pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), dy = (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0);
    if (dx || dy) this.puzMove(dx, dy);
  },
  // the keyboard on a board with puzzles. In an open puzzle: arrows (solo) or WASD move, Enter / Space answer, Esc goes
  // back to the board. On the board: ◀ ▶ (solo), A D or Q E move between the puzzle cards and Enter / Space open one
  // (Esc still leaves the fix; W S and ▲ ▼ still drive). Returns true when the key was the board's, so it goes nowhere
  // else (not a shot or a turn); the arrows are player 1's in two-player, so only solo uses them here.
  puzCodes() { return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'Enter', 'NumpadEnter', ...(Game.humans.length === 1 ? ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] : [])]; },
  puzKeyDown(e) {
    const B = this.r?.board;
    if (this.mode !== 'wires' || this.entry || !B?.puzzles) return false;
    const codes = this.puzCodes(), c = e.code;
    const dx = ['ArrowRight', 'KeyD', 'KeyE'].includes(c) ? 1 : ['ArrowLeft', 'KeyA', 'KeyQ'].includes(c) ? -1 : 0;
    const dy = ['ArrowDown', 'KeyS'].includes(c) ? 1 : ['ArrowUp', 'KeyW'].includes(c) ? -1 : 0;
    const go = ['Space', 'Enter', 'NumpadEnter'].includes(c);
    if (this.puz) {
      if (c === 'Escape') { if (!e.repeat) this.closePuzzle(); return true; }
      if (!codes.includes(c)) return false;
      if (e.repeat) return true;
      this.puzKb = true;
      const P = this.puzzleOpen();
      if (go && P) this.answerPuzzle(this.puz.k, P.choices[this.puz.cur]);
      else if (dx || dy) this.puzMove(dx, dy);
      else this.drawPuzzle();
      return true;
    }
    if (!codes.includes(c) || dy) return false;          // ▲ ▼ / W S on the board aren't the board's: they still drive
    if (e.repeat) return true;
    const n = B.puzzles.length;
    this.cardKb = true;
    if (dx) { this.cardCur = (this.cardCur + dx + n) % n; if (!Game.manual) Sfx.click(); this.draw(); }
    else if (go) this.openPuzzle(this.cardCur % n);
    return true;
  },

  patch(i) {
    const res = patchWire(Game.humans[0], this.r, i);
    if (res === 'type') { this.openEntry(i); return res; }   // math wiring, no 🔌: type the plug's fact
    if (this.mode === 'wires') this.renderWires();
    return res;
  },
  // ---- the keypad for a typed plug (math wiring): a Learning / Known / Mastered fact, or a burnt plug.
  // entry = { plug, value (the digits, at most 2: 81 is the biggest answer), pos (the gamepad dial's digit:
  // 0 = tens, 1 = ones), lock (a wrong answer showing) } while it's open. Three ways in, one value:
  // the on-screen keys (tap / click), the keyboard (digits, Backspace, Enter, Escape) and the gamepad
  // dial (▲ ▼ turns the digit under the cursor, ◀ ▶ moves between the two digits, A = ✔, B = back).
  entry: null,
  openEntry(i) {
    const W = this.r?.wires; if (!W?.facts || this.mode !== 'wires' || !typedPlug(W, i)) return false;
    this.entry = { plug: i, value: '', pos: 0, lock: false };
    $('fix').classList.add('typing'); $('entQ').textContent = factText(W.facts[i]);
    this.drawEntry();
    return true;
  },
  closeEntry() { this.entry = null; $('fix').classList.remove('typing'); if (this.mode === 'wires') this.renderWires(); },
  // the two digits the dial shows ('7' is tens 0, ones 7)
  dialDigits(v) { return v.padStart(2, '0').split('').map(Number); },
  // the answer box: the digits typed; with a gamepad, the dial's two digits, the one it's on marked ▲ ▼
  drawEntry(mark) {
    const E = this.entry; if (!E) return;
    const v = $('entV'), dial = padConnected() && !E.lock;
    v.classList.toggle('dial', dial);
    if (dial) v.innerHTML = this.dialDigits(E.value).map((d, k) => `<i class="dg${k === E.pos ? ' cur' : ''}${k === 0 && !d ? ' lead' : ''}">${d}</i>`).join('');
    else v.textContent = E.value || ' ';
    v.classList.toggle('bad', mark === 'bad'); v.classList.toggle('good', mark === 'good');
  },
  // a key: a digit (two at most; a leading 0 is ignored), ⌫, or ✔ (answers it)
  key(k) {
    const E = this.entry; if (!E || E.lock) return null;
    k = String(k);
    if (/^[0-9]$/.test(k)) { if (E.value.length < 2 && !(k === '0' && !E.value)) E.value += k; if (!Game.manual) Sfx.click(); this.drawEntry(); return E.value; }
    if (k === '⌫') { E.value = E.value.slice(0, -1); this.drawEntry(); return E.value; }
    if (k !== '✔') return null;
    if (!E.value) { if (!Game.manual) Sfx.buzz(); return 'empty'; }
    return this.submit();
  },
  // the dial: turn the digit at pos by d (wrapping 9 -> 0), or move pos by m. A leading 0 drops out of
  // the value (tens 0, ones 7 is '7'; both 0 is nothing typed yet).
  dial(d = 0, m = 0) {
    const E = this.entry; if (!E || E.lock) return null;
    if (m) E.pos = clamp(E.pos + m, 0, 1);
    if (d) {
      const g = this.dialDigits(E.value); g[E.pos] = (g[E.pos] + d + 10) % 10;
      E.value = String(g[0] * 10 + g[1]); if (E.value === '0') E.value = '';
      if (!Game.manual) Sfx.click();
    }
    this.drawEntry();
    return { value: E.value, pos: E.pos };
  },
  submit(ms) {
    const E = this.entry, r = this.r; if (!E || !r) return null;
    const res = typeAnswer(Game.humans[0], r, E.plug, E.value, ms);
    if (res === 'wrong') {
      // as a wrong wire: the right answer shows in the box (and on the plug) for MATHFIX.show, then the
      // board comes back with the plug still loose; the tracker has the miss and brings the fact back
      E.lock = true; E.value = String(r.wires.facts[E.plug].answer); this.drawEntry('bad');
      const e0 = E; setTimeout(() => { if (this.entry === e0) this.closeEntry(); }, MATHFIX.show);
    } else if (res === 'ok') { if (this.mode === 'wires') this.closeEntry(); else { this.entry = null; $('fix').classList.remove('typing'); } }
    return res;
  },
  // the gamepad in the keypad: the number dial. B goes back to the board.
  padEntry(pad) {
    const E = this.entry; if (!E) return;
    if (pad.bP) { this.closeEntry(); return; }
    if (pad.aP) { this.key('✔'); return; }
    if (pad.upP || pad.downP || pad.leftP || pad.rightP) this.dial((pad.upP ? 1 : 0) - (pad.downP ? 1 : 0), (pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0));
  },
  // the Quick Fix on a gamepad: ▲ ▼ moves over the plugs (or, holding one, the ports); A picks up,
  // patches a burnt plug, opens the keypad on a typed one, or plugs in
  padWires(pad) {
    const W = this.r?.wires; if (!W) return;
    const cards = this.r.board?.puzzles?.length || 0;   // P3-1: the puzzle cards come after the plugs
    const n = this.pad === 'port' ? W.ports.length : W.plugs.length + cards;
    if (pad.upP || pad.downP) { this.cur = (this.cur + (pad.downP ? 1 : -1) + n) % n; this.draw(); }
    if (!pad.aP) return;
    if (this.pad === 'port') { const i = this.sel, j = this.cur; this.sel = -1; this.pad = 'plug'; this.cur = Math.max(0, i); this.tryWire(i, j); return; }
    if (this.cur >= W.plugs.length) { this.openPuzzle(this.cur - W.plugs.length); return; }
    const i = this.cur % W.plugs.length;
    if (W.burnt[i]) { this.patch(i); return; }
    if (W.link[i] >= 0) return;
    if (typedPlug(W, i)) { this.openEntry(i); return; }
    this.sel = i; this.pad = 'port'; this.cur = 0; this.draw();
  },
  // squad full: every squadmate as a tile; tap the one that goes home. The new robot is shown in the top.
  openHome(r) {
    this.mode = 'home'; this.r = r; this.homeKey = null; this.homeWarn = null; this.homeKb = false;   // mode first, so freeing the mouse isn't a pause
    for (const c of this.homeCodes()) keys.delete(c);   // a picker key held from before (A turning, Space firing) lets go now
    mouse.down = false;
    $('homeNew').innerHTML = `${icon('question')}  ${icon('plus')}${icon(ROBOT_TYPES[r.type].ic)}`;
    this.show('home'); this.drawHome();
    if (document.pointerLockElement) document.exitPointerLock();
  },
  drawHome() {
    if (this.mode !== 'home') return;
    const rp = Game.humans[0]?.repair, pad = padConnected(), cur = rp?.cur ?? 0;
    const show = pad || this.homeKb;   // the cursor shows once a pad is in or a picker key has been pressed
    const key = JSON.stringify([Game.squad.map((q) => q.id + q.name + JSON.stringify(q.upg || {})), show && cur, this.homeWarn]); if (key === this.homeKey) return; this.homeKey = key;
    $('homeTiles').innerHTML = Game.squad.map((q, i) => { const n = (q.upg?.plating || 0) + (q.upg?.job || 0), warn = this.homeWarn === q.id;
      return `<div class="homeTile"><button class="tile mate${show && i === cur % Game.squad.length ? ' cur' : ''}${warn ? ' warn' : ''}" data-id="${q.id}" data-up="${n}" aria-label="${q.name}${n ? ': has upgrades' : ''}">${icon(ROBOT_TYPES[q.type].ic, { label: q.name })}${n ? `<span class="wb">${icon('warn')}</span>` : ''}</button><span>${q.name}</span>`
        + `${n ? `<span class="hup">${icon('upgrade')}${'<i></i>'.repeat(n)}</span>` : ''}</div>`; }).join('');
    $('homeWarn').classList.toggle('on', this.homeWarn != null);
  },
  // G3: pick who goes home, as a tap on their tile does. A squadmate with upgrades isn't sent on the first pick: that
  // warns (its tile turns red, ⚠️ 🏠 ➜ ⬆️✖ shows) and only a second pick of the same one sends it. Mouse / touch, the
  // pad's A and __rb.sendHome all come here.
  pickHome(h, mate) {
    if (!mate || !Game.squad.includes(mate)) return chooseHome(h, mate);
    const n = (mate.upg?.plating || 0) + (mate.upg?.job || 0);
    if (n && this.homeWarn !== mate.id && h?.repair?.kind === 'home') {
      this.homeWarn = mate.id; this.drawHome();
      if (!Game.manual) Sfx.buzz();
      return { ok: false, why: 'upgrades', warn: mate.id, upgrades: { ...mate.upg } };
    }
    this.homeWarn = null;
    return chooseHome(h, mate);
  },
  // #45: the keyboard in the send-home panel, as the garage tabs: ◀ ▶ (A D, Q E) move between squadmates, Enter /
  // Space pick the one the cursor is on (an upgraded one warns first, as with the pad and a tap, and moving away
  // clears the warning), Esc keeps the squad. The arrows are player 1's in two-player, so only solo uses them here.
  // Returns true when the key was the panel's (it goes nowhere else); false lets it through to the game.
  homeCodes() { return ['KeyA', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'Enter', 'NumpadEnter', ...(Game.humans.length === 1 ? ['ArrowLeft', 'ArrowRight'] : [])]; },
  homeKeyDown(e) {
    const h = Game.humans[0], rp = h?.repair;
    if (this.mode !== 'home' || !rp || rp.kind !== 'home') return false;
    if (e.code === 'Escape') { if (!e.repeat) this.dismiss(); return true; }
    if (!this.homeCodes().includes(e.code)) return false;
    if (e.repeat) return true;
    const n = Game.squad.length; if (!n) return true;
    const d = ['ArrowLeft', 'KeyA', 'KeyQ'].includes(e.code) ? -1 : ['ArrowRight', 'KeyD', 'KeyE'].includes(e.code) ? 1 : 0;
    this.homeKb = true;
    if (d) { rp.cur = ((rp.cur ?? 0) + d + n) % n; this.homeWarn = null; if (!Game.manual) Sfx.click(); this.drawHome(); return true; }
    // Enter / Space on a tile that has focus (after a click) picks that one
    const t = e.target instanceof Element && e.target.closest('#homeTiles .mate');
    if (t) { const i = Game.squad.findIndex((q) => q.id === +t.dataset.id); if (i >= 0) rp.cur = i; }
    this.pickHome(h, Game.squad[(rp.cur ?? 0) % n]);
    if (this.mode === 'home') this.drawHome();
    return true;
  },
  openName(r) {
    this.r = r; this.mode = 'name'; this.drag = null;
    $('nameIn').value = r.name;      // a random name is already there: ✔ keeps it
    this.show('namer');
  },
  // the parts picker: every part still on the robot, two empty slots that fill as you pick
  openPicker(r) {
    this.r = r; this.mode = 'parts';
    $('pickTiles').innerHTML = r.parts.map((id) => this.tile(id)).join('');
    this.show('picker'); this.drawPicker();
    if (document.pointerLockElement) document.exitPointerLock();
  },
  drawPicker() {
    const h = Game.humans[0], rp = h?.repair;
    if (this.mode !== 'parts' || !rp || rp.kind !== 'parts') return;
    const full = rp.picks.length >= takeMaxOf(rp.r), pad = padConnected();
    [...$('pickTiles').children].forEach((t, i) => {
      const on = rp.picks.includes(t.dataset.part);
      t.classList.toggle('on', on); t.classList.toggle('dim', full && !on); t.classList.toggle('cur', pad && i === rp.cur);
    });
    let slots = '';
    for (let i = 0; i < takeMaxOf(rp.r); i++) { const id = rp.picks[i]; slots += id ? `<div class="slot full" style="background:${PARTS[id].hex}">${icon(PARTS[id].ic)}</div>` : '<div class="slot"></div>'; }
    $('slots').innerHTML = slots;
    $('pickOk').classList.toggle('off', !rp.picks.length);
  },
  pick(h, id) {
    const res = pickPart(h, id);
    if (res === 'full' && h.idx === 0) { const b = $('pickTiles'); b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); }
    if (h.idx === 0) this.drawPicker();
    return res;
  },
  takePicks(h) {
    const rp = h.repair; if (!rp || rp.kind !== 'parts') return { ok: false, why: 'not taking' };
    const res = takeParts(h, rp.r, rp.picks.slice());
    if (!res.ok) { if (!Game.manual) Sfx.buzz(); return res; }
    if (h.idx === 0) this.relock();
    return res;
  },
  // the parts bag: open it when no other panel is up, close it if it is open
  toggleBag() {
    if (this.mode === 'bag') { this.close(); this.relock(); }
    else if (!this.mode) {
      this.mode = 'bag'; this.bagKey = null;
      this.show('bag'); this.drawBag();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    if (!Game.manual) Sfx.click();
    return this.mode === 'bag';
  },
  drawBag() {
    if (this.mode !== 'bag') return;
    const key = JSON.stringify(Game.bag); if (key === this.bagKey) return; this.bagKey = key;
    const have = Object.keys(PARTS).filter((id) => Game.bag[id] > 0);
    $('bagTiles').innerHTML = have.length ? have.map((id) => this.tile(id, 'have').replace('</button>', `<b class="n">×${Game.bag[id]}</b></button>`)).join('') : `<div class="empty">${icon('bag')}</div>`;
    $('bagN').textContent = Game.parts;
  },
  // fix my mech: open it when no other panel is up (and the mech is running), close it if it's open
  toggleMend() {
    const m = Game.humans[0]?.mech;
    if (this.mode === 'mend') { this.close(); this.relock(); }
    else if (!this.mode && m && m.state !== 'down') {
      this.mode = 'mend'; this.mendKey = null; this.mendCur = 0;   // mode first, so freeing the mouse isn't a pause
      this.show('mend'); this.drawMend();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    if (!Game.manual) Sfx.click();
    return this.mode === 'mend';
  },
  // the part ids the mend panel offers: one per damaged area, the part that fixes it. #59: then each running
  // squadmate's damaged areas, as 'part@id' (the same parts mend a squadmate: repairSelf with a mate)
  mendIds() {
    const m = Game.humans[0]?.mech; if (!m) return [];
    const mine = AREAS.filter((a) => hurtIn(m, a) && partFor(a)).map(partFor);
    const mates = Game.squad.filter((r) => r.state === 'ally').flatMap((r) => AREAS.filter((a) => hurtIn(r, a) && partFor(a)).map((a) => partFor(a) + '@' + r.id));
    return mine.concat(mates);
  },
  // each damaged area: its icon, how hurt it is, and the part that fixes it with how many the bag has
  // (#59: a squadmate's areas carry its robot icon and are edged in its glow colour)
  drawMend() {
    if (this.mode !== 'mend') return;
    const m = Game.humans[0].mech, pad = padConnected(), ids = this.mendIds();
    const mates = Game.squad.filter((r) => r.state === 'ally').map((r) => [r.id, AREAS.map((a) => Math.round(r.damage[a]))]);
    const key = JSON.stringify([AREAS.map((a) => Math.round(m.damage[a])), Math.round(m.maxHealth - m.health), Game.bag, pad && this.mendCur, ...(mates.length ? [mates] : [])]); if (key === this.mendKey) return; this.mendKey = key;
    if (!ids.length) { $('mendTiles').innerHTML = `<div class="empty">${icon('energy')}${icon('check')}</div>`; return; }
    $('mendTiles').innerHTML = ids.map((key, i) => {
      const [id, who] = key.split('@'), b = who ? Game.squad.find((r) => r.id === +who) : m;
      const a = PARTS[id].fixes, n = Game.bag[id] || 0, f = clamp(b.damage[a] / b.maxHealth, 0, 1);
      const tag = who ? `<span class="who" style="border-color:${b.glowColor}">${icon(ROBOT_TYPES[b.type].ic)}</span>` : '';
      return `<div class="need${who ? ' mate' : ''}" data-area="${a}"${who ? ` data-who="${who}"` : ''}>${tag}<span class="area">${icon(AREA_IC[a])}</span><div class="dmg"><b style="width:${(f * 100).toFixed(1)}%"></b></div>`
        + this.tile(id, (n ? '' : 'dim') + (pad && i === this.mendCur % ids.length ? ' cur' : '')).replace('</button>', `<b class="n${n ? '' : ' zero'}">×${n}</b></button>`).replace(`data-part="${id}"`, `data-part="${key}"`) + '</div>';
    }).join('');
    if (pad && mates.length) $('mendTiles').querySelector('.tile.cur')?.scrollIntoView?.({ block: 'nearest' });   // (#59: a long list scrolls to the pad's pick)
  },
  // tap a part in the mend panel: use one on its area, or buzz and shake if the bag hasn't got it
  // (#59: 'part@id' uses it on that squadmate)
  useMend(h, key) {
    const [id, who] = String(key).split('@');
    const res = who ? repairSelf(h, [id], Game.squad.find((r) => r.id === +who) || null) : repairSelf(h, [id]);
    if (!res.ok) { if (!Game.manual) Sfx.buzz(); const b = $('mendTiles'); b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); }
    this.drawMend();
    return res;
  },
  close() { this.thenParts = null; this.stopHint(); this.mode = null; this.r = null; this.drag = null; this.sel = -1; this.entry = null; this.puz = null; $('fix').classList.remove('typing', 'puzzling'); this.show(null); $('nameIn').blur(); Adv.flush(); TierToast.flush(); },   // (G4: a toast held for the board)
  // (from a pad button or a hook there is no user gesture, so the browser can refuse the lock: the mouse just isn't captured yet)
  relock() { if (Game.humans.length === 1 && Game.state === 'play' && !Game.paused && !Game.manual && !touch.state.touchMode) canvas.requestPointerLock?.()?.catch?.(() => {}); },
  // ✖ / Escape: leave the wiring or the picker (the robot's clock runs again and
  // nothing is taken), close the bag, or keep the name
  dismiss() {
    if (this.mode === 'name') { this.confirmName(); return; }
    if (this.puz) { this.closePuzzle(); return; }        // ✖ / Escape in a puzzle: back to the board (P3-1)
    if (this.entry) { this.closeEntry(); return; }       // ✖ / Escape while typing: back to the board
    const h = Game.humans[0], then = (this.mode === 'wires' || this.mode === 'home') && touch.state.touchMode ? this.thenParts : null;
    if (this.mode === 'wires' || this.mode === 'parts' || this.mode === 'home') cancelRepair(h);
    this.close();
    // #103: the touch FIX covers fix or parts: its board (or the send-home ask) left unfixed opens the robot's parts choice
    if (then && then.state === 'down' && chooseFor(h, then, 'parts').ok) return;
    this.relock();
  },
  confirmName() {
    if (this.mode !== 'name') return;
    const v = $('nameIn').value.trim().slice(0, 12);
    if (v && this.r && v !== this.r.name) setRobotName(this.r, v);
    if (this.r?.saved) Squad.sync();                     // #190: a world squadbot is saved already: its name as typed
    if (!Game.manual) Sfx.click();
    this.close(); this.relock();
  },
  tryWire(i, j) {
    const res = connectWire(Game.humans[0], this.r, i, j);
    if (res === 'wrong' || res === 'burnt' || res === 'hidden') { const b = $('board'); b.classList.remove('bad'); void b.offsetWidth; b.classList.add('bad'); }
    if (res === 'wrong' && this.r?.wires.facts) this.renderWires(); else this.draw();   // math: the plug shows its right answer
    return res;
  },
  centre(el, box) { const q = el.getBoundingClientRect(); return [q.left + q.width / 2 - box.left, q.top + q.height / 2 - box.top]; },
  portAt(x, y) {
    let best = -1, bd = 60;   // generous: a drop near the port counts
    $('ports').querySelectorAll('.port').forEach((el) => { const q = el.getBoundingClientRect(), d = Math.hypot(x - (q.left + q.width / 2), y - (q.top + q.height / 2)); if (d < bd) { bd = d; best = +el.dataset.port; } });
    return best;
  },
  // wires already in, and the one being dragged, as fat cable curves
  draw() {
    if (this.mode !== 'wires' || !this.r) return;
    const W = this.r.wires, box = $('board').getBoundingClientRect();
    const plugs = $('plugs').children, ports = $('ports').children;
    const cable = (a, b, hex) => {
      const dx = Math.max(40, (b[0] - a[0]) * 0.45), d = `M${a[0]},${a[1]} C${a[0] + dx},${a[1]} ${b[0] - dx},${b[1]} ${b[0]},${b[1]}`;
      return `<path d="${d}" stroke="#14182a" stroke-width="18" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${hex}" stroke-width="10" fill="none" stroke-linecap="round"/>`;
    };
    let svg = '';
    W.link.forEach((j, i) => {
      plugs[i].classList.toggle('done', j >= 0); plugs[i].classList.toggle('sel', i === this.sel);
      if (j >= 0) svg += cable(this.centre(plugs[i], box), this.centre(ports[j], box), WIRE_COLORS[W.plugs[i]].hex);
    });
    const fastPlug = new Set((W.log || []).filter((e) => e.right && e.fast).map((e) => e.plug));
    [...ports].forEach((el, j) => { const i = W.link.indexOf(j); el.classList.toggle('done', i >= 0); el.classList.toggle('fast', i >= 0 && !!W.facts && fastPlug.has(i)); });
    // P3-1: the slots: a wire's chip is ✔ once it's in, a card once its puzzle is solved (the open one is ringed)
    const chips = $('fixSlots').querySelectorAll('.wchip'), cards = [...$('fixSlots').querySelectorAll('.card')], PZ = this.r.board?.puzzles;
    chips.forEach((el) => el.classList.toggle('done', W.link[+el.dataset.plug] >= 0));
    cards.forEach((el, k) => { el.classList.toggle('done', !!PZ?.[k]?.done); el.classList.toggle('open', this.puz?.k === k); });
    // the gamepad's cursor, on a plug or a puzzle card (the cards come after the plugs) or, holding a plug, on a port;
    // the keyboard's, on a puzzle card
    const pc = padConnected() ? (this.pad === 'port' ? ports : [...plugs, ...cards])[this.cur] : null;
    for (const el of [...plugs, ...ports]) el.classList.toggle('cur', el === pc);
    cards.forEach((el, k) => el.classList.toggle('cur', !this.puz && (el === pc || (this.cardKb && k === this.cardCur))));
    if (this.drag) svg += cable(this.centre(plugs[this.drag.plug], box), [this.drag.x - box.left, this.drag.y - box.top], WIRE_COLORS[W.plugs[this.drag.plug]].hex);
    $('wireSvg').innerHTML = svg;
  },
};

