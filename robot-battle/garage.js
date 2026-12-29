'use strict';
// ===========================================================================
// The garage (G1). A bay with the player's mech on a lift, five tabs and the trophy
// wall. It opens from the 🔧 on the pause screen and on the clear screen (G or pad X
// there too); the world is paused while it's open, and ✖, Esc, G, pad B (or Start)
// closes it: back to the pause screen, or from the clear screen straight back to the
// running meadow. 🏆 Trophies, 🦾 Mech (G2: upgrades bought with parts from the bag), 🤖 Squad
// (G3: each squadmate's own upgrades), 🎨 Paint (G3: free colours and a decal) and 🦿 Body (B1: each section's realism tier; B2: the leg shapes, picked and equipped there). G4: the trophy wall's advanced shelf, and a cheer for new unlocks. The 3D (the lift, a piece per part type) is drawn by the game's
// own renderer into each box's rectangle while the garage is open, under a see-through
// HTML layer that carries the counts, the icons and the buttons.
// ===========================================================================
// G3: the 🎨 tab's rows, top to bottom (#72: and the plating metal, and the 👑's switch)
const PAINT_ROWS = ['body', 'trim', 'decal', 'plating', 'crown'];
const GARAGE_TABS = [
  { id: 'trophies', icon: '🏆', ic: 'trophy', name: 'Trophies' },
  { id: 'mech', icon: '🦾', ic: 'mech', name: 'Mech' },
  { id: 'squad', icon: '🤖', ic: 'squad', name: 'Squad' },   // I2: its own icon (three robots), not the torso's or a squadmate's
  { id: 'paint', icon: '🎨', ic: 'paint', name: 'Paint' },
  { id: 'body', icon: '🦿', ic: 'frame', name: 'Body' },   // B1: each section's realism tier; B2: the leg shapes to pick (I2: a mech in its sections' colours, not the legs section's icon)
];
const GARAGE = { bg: '#1b2034', lift: 1.2, spin: 0.45, pieceSpin: 0.7, ghost: '#0b0e18', rim: '#6f7a9c' };
// where a trophy came from, as an icon: the robot type's own, or 🔍 for a part hidden in the meadow
const sourceIc = (src) => (src === 'meadow' ? 'search' : ROBOT_TYPES[src]?.ic ?? 'question');
const Garage = {
  on: false, from: null, tab: 'trophies', loose: blankGarage(), t: 0, liftT: 0, drawn: {}, scene: null, cur: 0,   // cur: the 🦾 card picked by keys / pad
  cheering: null, cheerT: null,   // G4: the advanced parts the garage is cheering now
  lcur: 0,            // B2: the 🦿 leg card picked by keys / pad
  scur: 0, prow: 0,   // G3: the 🤖 button picked (squadmate × upgrade, in reading order) and the 🎨 row picked (0 body, 1 trim, 2 decal)
  // #89: the blueprint open in the 🦿 tab (a shape id, or null for the cards); the part picked to put in (keys, pad or a tap);
  // the keys / pad cursor on the build (a part chip, or on a job a plug, then a port); the plug picked on a job (-1 none);
  // a drag going on (pointer); the shape being cheered as built; frames = each shape's frame for the lift, made once
  bp: null, bpick: null, bcur: 0, bsel: -1, drag: null, bcheer: null, bcheerT: null, frames: {}, spotXY: {},
  jobShown: null, jobWas: null,   // #102: the job whose board the last draw showed (and the one before it)
  tcheer: null, tflipT: null, tierT: null, tflipped: false,   // #43: the tier-ups the lift is playing now ({ sec, from, to }), its timers, flipped yet
  // whoever is playing's garage (their record's; before anyone is picked, a loose one for this session)
  rec() { return Facts.rec ? fillGarage(Facts.rec).garage : this.loose; },
  // a part went into the bag: count it on the wall, with where it came from (a robot type or 'meadow')
  collect(part, from) {
    if (!PARTS[part]) return;
    const t = this.rec().trophies[part] ||= { n: 0, from: {} };
    t.n++; t.from[from] = (t.from[from] || 0) + 1;
    bodyRec(this.rec());   // (#89: trophy counts no longer unlock shapes: they're built)
    Facts.save();
    if (this.on) this.draw();
  },
  // every part type: how many found, found or not, and how many from each source
  trophies() {
    const g = this.rec();
    return Object.fromEntries(Object.keys(PARTS).map((id) => { const t = g.trophies[id], n = t?.n || 0; return [id, { count: n, found: n > 0, from: { ...(t?.from || {}) } }]; }));
  },
  // robot types built with part id (the hint on an outline: who to hunt)
  carriers(id) { return Object.keys(ROBOT_TYPES).filter((t) => !ROBOT_TYPES[t].noParts && (ROBOT_TYPES[t].parts.includes(id) || ROBOT_TYPES[t].rare === id)); },   // (#121: never a clone; #122: a boss's rare part)
  // #122: latch boss `type`'s trophy (a Knight fixed) in the record's garage: bosses[type] = { at, wave }, set with ||= and
  // never lowered or taken away. Returns whether it's new. #195: r = the boss robot; won in the endless world, the trophy is
  // { at, world: true, level, dist } (bossWhere) in place of wave 0
  latchBoss(type, r) {
    const g = this.rec(), B = (g.bosses ||= {}), fresh = !B[type];
    B[type] ||= { at: Facts.now(), ...bossWhere(r) };
    Facts.save();
    if (this.on) this.draw();
    return fresh;
  },
  // the boss trophies held: { type: { at, wave } }, or #195 { at, world: true, level, dist } for one won in the world
  bosses() { const B = this.rec().bosses; return B && typeof B === 'object' ? JSON.parse(JSON.stringify(B)) : {}; },
  // open from 'pause' (the pause screen is up) or 'clear' (the clear screen is up: this pauses the world).
  // Left out: whichever of the two is up.
  open(from) {
    if (this.on) return { ok: false, why: 'open' };
    if (Progress.mode) return { ok: false, why: 'facts open' };
    from ??= Title.on ? 'pause' : Waves.showing ? 'clear' : null;
    if (from === 'pause') {
      if (!Title.on || !Game.pilot) return { ok: false, why: 'not paused' };
      if (['wires', 'parts', 'home', 'name'].includes(FixUI.mode)) return { ok: false, why: 'repairing' };
    } else if (from === 'clear') {
      if (!Waves.showing) return { ok: false, why: 'not cleared' };
    } else return { ok: false, why: 'pause or clear screen only' };
    if (FixUI.mode === 'bag' || FixUI.mode === 'mend') FixUI.close();
    Progress.holdStop();
    if (from === 'clear') setPause(true);
    this.on = true; this.from = from; this.tab = 'trophies'; this.liftT = 0; this.drawn = {}; this.cur = 0; this.scur = 0; this.prow = 0;
    this.bp = null; this.bpick = null; this.bcur = 0; this.bsel = -1; this.jobShown = null;   // #89: the cards first
    this.lcur = Math.max(0, this.legOpts().indexOf(Shapes.rec().legs));   // B2: the 🦿 pick starts on the legs on now
    $('gWall').scrollTop = 0;   // (#42: the 🦿 wall scrolls; it opens at the top)
    document.body.classList.add('garage'); $('garage').classList.add('on');
    this.build(); this.dress();
    Adv.toastStop(); TierToast.drop();   // (#43: the garage plays the tier-ups the toast showed)
    const cheer = this.cheerNew();   // G4: parts earned since it last opened get their cheer now
    const tierUps = this.tierPlay();   // #43: and tier-ups queued since, on the lift (after G4's cheer, if there's one)
    this.draw();
    if (!Game.manual) { Sfx.click(); Sfx.tone(70, 1.1, 'sawtooth', 0.07, 150); Sfx.tone(1200, 0.08, 'square', 0.05, null, 1.1); }
    return { ok: true, from, cheer, tierUps };
  },
  // close: back to the pause screen, or from the clear screen back into the running meadow (the mouse
  // stays free, so the clear screen's ▶ can still be clicked)
  close() {
    if (!this.on) return { ok: false, why: 'closed' };
    const from = this.from;
    this.on = false; this.from = null; this.jobShown = null;
    if (this.tcheer) this.tierStop();   // #43 (it's played: the new look stays)
    if (this.cheering) this.cheerStop();
    if (this.bcheer) this.cheerBuildStop();
    this.dragEnd(); this.bp = null; this.bpick = null;   // #89
    document.body.classList.remove('garage'); $('garage').classList.remove('on');
    if (from === 'clear') setPause(false); else Title.draw();
    if (!Game.manual) Sfx.click();
    // #102: a table cheer or an unlock's toast that a job's answer brought, held while the garage was open, plays now
    const held = { cheer: Progress.cheerFlush(), toast: Adv.flush() };
    return { ok: true, to: from, held };
  },
  setTab(t) {
    const T = GARAGE_TABS.find((x) => x.id === t || x.icon === t) || GARAGE_TABS[t];
    if (!T) return { ok: false, why: 'no such tab' };
    if (this.tab !== T.id) { this.dragEnd(); this.tab = T.id; this.drawn = {}; $('gWall').scrollTop = 0; this.lreveal = T.id === 'body'; this.draw(); if (!Game.manual) Sfx.click(); }   // (#42: the 🦿 wall scrolls: a tab starts at its top)
    return { ok: true, tab: T.id, locked: !!T.locked };
  },
  step(d) { const i = GARAGE_TABS.findIndex((x) => x.id === this.tab), n = GARAGE_TABS.length; return this.setTab(GARAGE_TABS[(i + d + n) % n].id); },
  // keys while it's open go to it alone: Esc / G close, ◀ ▶ (A D, Q E) or 1–5 pick a tab; on 🦾, ▲ ▼ (W S) move
  // (B2: on 🦿, ▲ ▼ move between the leg shapes and Enter / Space equips the one picked; #42: there, ▲ ▼ go between the
  // legs', torso's and arms' rows and ◀ ▶ (A D) along a row, so only Q E and 1–5 pick a tab)
  // between the upgrades and Enter / Space buys the one picked. Tab, and Enter / Space on a focused button, stay
  // the browser's (so they click)
  key(e) {
    if (e.code === 'Tab' || (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space'))) return 'native';
    if (e.repeat) return 'used';
    const picks = this.tab !== 'trophies';   // (the 🏆 wall has nothing to pick; B2: on 🦿, the leg shapes)
    const rows = this.tab === 'body' && !this.bp;   // #42: the 🦿 cards are three rows: ▲ ▼ (W S) go between them, ◀ ▶ (A D) along one; Q E still pick a tab
    if (rows && ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(e.code)) this.moveRow(e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1);
    else if (rows && ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(e.code)) this.move(e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 1);
    else if (picks && ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(e.code)) this.move(e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1);
    else if (picks && (e.code === 'Enter' || e.code === 'Space')) this.act();
    else if (e.code === 'Escape' && this.tab === 'body' && this.bp) this.back();   // #89: Esc backs out of a blueprint a step at a time
    else if (e.code === 'Escape' || e.code === 'KeyG') this.close();
    else if (['ArrowLeft', 'KeyA', 'KeyQ'].includes(e.code)) this.step(-1);
    else if (['ArrowRight', 'KeyD', 'KeyE'].includes(e.code)) this.step(1);
    else { const d = /^Digit([1-5])$/.exec(e.code); if (d) this.setTab(+d[1] - 1); }
    return 'used';
  },
  // the gamepad: ◀ ▶ or LB / RB pick a tab; on 🦾 / 🤖, ▲ ▼ move between the upgrades and A buys; on 🦿 (B2), ▲ ▼ move
  // between the leg shapes and A equips (#42: ▲ ▼ between the rows, ◀ ▶ along one, LB / RB for a tab); on 🎨, ▲ ▼ pick
  // a row and A puts on its next colour or decal; B, X or Start closes
  pad(pad) {
    if (!pad) return;
    // #42: on the 🦿 cards ▲ ▼ go between the three rows and ◀ ▶ along one (LB / RB still pick a tab)
    if (this.tab === 'body' && !this.bp && (pad.leftP || pad.rightP || pad.upP || pad.downP)) {
      if (pad.upP || pad.downP) this.moveRow(pad.downP ? 1 : -1); else this.move(pad.rightP ? 1 : -1);
      if (pad.lbP) this.step(-1); else if (pad.rbP) this.step(1);
      if (pad.aP && this.tab === 'body') this.act();
    } else {
      if (pad.leftP || pad.lbP) this.step(-1); else if (pad.rightP || pad.rbP) this.step(1);
      if (this.tab !== 'trophies') { if (pad.upP || pad.downP) this.move(pad.downP ? 1 : -1); if (pad.aP) this.act(); }
    }
    if (pad.bP && this.tab === 'body' && this.bp) this.back();   // #89: B backs out of a blueprint a step at a time
    else if (pad.bP || pad.xP || pad.startP) this.close();
  },
  // move the pick d on (reading order, round the end): the 🦾 card, the 🤖 button, the 🎨 row or (B2) the 🦿 leg card
  move(d) {
    const wrap = (i, n) => (n ? (i + d + n) % n : 0);
    let out;
    if (this.tab === 'squad') { const o = this.squadOptions(); this.scur = wrap(this.scur, o.length); out = o[this.scur] ? o[this.scur].id + ':' + o[this.scur].up : null; }
    else if (this.tab === 'paint') { this.prow = wrap(this.prow, PAINT_ROWS.length); out = PAINT_ROWS[this.prow]; }
    else if (this.tab === 'body' && this.bp) { const o = this.buildOptions(); this.bcur = wrap(this.bcur, o.length); out = o[this.bcur] ?? null; }   // #89: a part chip, a plug or a port
    else if (this.tab === 'body') {   // B2: the leg card picked (#91: or the Spider's Mk II chip; #42: or a torso or arms card, along its own row)
      const o = this.bodyOpts(), row = this.bodyRows()[this.bodyAt().r], i = row.indexOf(o[this.lcur]);
      out = row[wrap(Math.max(0, i), row.length)]; this.lcur = Math.max(0, o.indexOf(out)); this.lreveal = true;
    }
    else { this.cur = wrap(this.cur, UPGRADES.length); out = UPGRADES[this.cur].id; }
    this.draw(); if (!Game.manual) Sfx.click();
    return out;
  },
  // Enter / Space / pad A on the open tab: buy the 🦾 or 🤖 pick, put on the 🎨 row's next colour / decal, or (B2) equip the
  // 🦿 leg shape picked
  act() {
    if (this.tab === 'mech') return this.buy(UPGRADES[this.cur].id);
    if (this.tab === 'body' && this.bp) return this.buildAct();   // #89: pick the part, then put it in its glowing spot; or a plug, then a port
    if (this.tab === 'body') return this.cardTap(this.bodyOpts()[this.lcur]);   // B2: equip the leg card picked (#89: or open its blueprint; #91: or the Mk II chip; #42: or a torso or arms card)
    if (this.tab === 'squad') { const o = this.squadOptions()[this.scur]; return o ? this.squadBuy(o.id, o.up) : { ok: false, why: 'no squad' }; }
    if (this.tab === 'paint') {
      const p = this.paintNow(), row = PAINT_ROWS[this.prow];
      // #72: the plating row puts on the next metal earned (round the end); the 👑's row switches it
      if (row === 'plating') { const M = metalsOf(this.rec()), i = M.earned.indexOf(M.shown); return this.setPlating(M.earned.length ? M.earned[(i + 1) % M.earned.length] : METALS[0].id); }
      if (row === 'crown') return this.setCrown();
      const next = row === 'decal' ? DECALS[(DECALS.findIndex((D) => D.id === p.decal) + 1) % DECALS.length].id : PALETTE[(PALETTE.indexOf(p[row]) + 1) % PALETTE.length];
      return this.setPaint({ [row]: next });
    }
    return null;
  },
  // ---- #89: build projects in the 🦿 tab. A tap (or Enter / pad A) on a card: a built shape goes on; a blueprint opens on
  // the lift (#90: every leg shape has a recipe; one without would buzz and shake, 'coming soon', as a guard)
  // #91: 'mk2' is the Spider card's Mk II chip: its blueprint until it's built, then the switch between 4 and 6 legs
  // #42: 'torso:<id>' / 'arms:<id>' are the torso's and the arms' cards: a built (or free) one goes on, a blueprint opens
  cardTap(id) {
    if (id === 'mk2') return Builds.built('mk2') ? Shapes.setLegs() : this.openBuild('mk2');
    const sk = /^(torso|arms):(.+)$/.exec(String(id ?? ''));
    if (sk) { const T = shapeOf(sk[1], sk[2]); if (!T) return { ok: false, why: 'no such shape' }; return Shapes.open(T) ? Shapes.equip(sk[1], T.id) : this.openBuild(T.id); }
    const S = legShapeOf(id); if (!S) return { ok: false, why: 'no such shape' };
    if (Shapes.open(S)) return Shapes.equip('legs', S.id);
    return this.openBuild(S.id);
  },
  // #91: what the keys / pad step through on the 🦿 cards, in reading order: each leg shape, and once the Spider is built its
  // Mk II chip just after it
  legOpts() { return LEG_SHAPES.flatMap((S) => (S.id === 'spider' && Shapes.open(S) ? [S.id, 'mk2'] : [S.id])); },
  // #42: everything the keys / pad step through on the 🦿 cards: the legs (legOpts, at the same places as ever), then the
  // torso's cards ('torso:<id>') and the arms' ('arms:<id>'). The cards row shows the section of the one picked (bodySec)
  bodyOpts() { return [...this.legOpts(), ...TORSO_SHAPES.map((S) => 'torso:' + S.id), ...ARM_SHAPES.map((S) => 'arms:' + S.id)]; },
  optKey(sec, id) { return sec === 'legs' ? id : sec + ':' + id; },
  // #42: the 🦿 cards as rows (legs with the Mk II chip, torso, arms), and the row and column of the pick (the Mk II chip is
  // in the Spider's column)
  bodyRows() { return [this.legOpts(), TORSO_SHAPES.map((S) => 'torso:' + S.id), ARM_SHAPES.map((S) => 'arms:' + S.id)]; },
  bodyAt() {
    const o = this.bodyOpts()[this.lcur] ?? '', r = Math.max(0, this.bodyRows().findIndex((R) => R.includes(o)));
    return { r, c: r ? this.bodyRows()[r].indexOf(o) : Math.max(0, LEG_SHAPES.findIndex((S) => S.id === (o === 'mk2' ? 'spider' : o))) };
  },
  // ▲ ▼ on the 🦿 cards: the pick goes to the row above or below (round the end), in the same column (or the row's last card)
  moveRow(d) {
    const { r, c } = this.bodyAt(), rows = this.bodyRows(), r2 = (r + d + rows.length) % rows.length;
    const out = r2 ? rows[r2][Math.min(c, rows[r2].length - 1)] : LEG_SHAPES[Math.min(c, LEG_SHAPES.length - 1)].id;
    this.lcur = Math.max(0, this.bodyOpts().indexOf(out)); this.lreveal = true;
    this.draw(); if (!Game.manual) Sfx.click();
    return out;
  },
  // scroll the 🦿 wall just enough to show the row of the card the keys / pad picked (the wall scrolls when the rows and
  // the tiers don't all fit)
  reveal() {
    const W = $('gWall'), c = W.querySelector('.lcard.cur, .lcard:has(.lmk2.cur)')?.closest('.lrow'); if (!c) return;
    const w = W.getBoundingClientRect(), b = c.getBoundingClientRect(), pad = 8;
    if (b.top < w.top + pad) W.scrollTop -= w.top + pad - b.top;
    else if (b.bottom > w.bottom - pad) W.scrollTop += Math.min(b.bottom - w.bottom + pad, b.top - w.top - pad);
  },
  bodySec() { const o = this.bodyOpts()[this.lcur] ?? ''; return o.startsWith('torso:') ? 'torso' : o.startsWith('arms:') ? 'arms' : 'legs'; },
  // #42: go to section sec's row: the pick goes to the shape it has on, scrolled into view
  showSec(sec) {
    if (!BODY_SHAPES[sec]) return { ok: false, why: 'no such section' };
    this.lcur = Math.max(0, this.bodyOpts().indexOf(this.optKey(sec, Shapes.rec()[sec]))); this.lreveal = true;
    this.draw(); if (!Game.manual) Sfx.click();
    return { ok: true, section: sec };
  },
  // open shape id's blueprint: its frame stands on the lift as a dark ghost, its parts and steps on the wall
  openBuild(id) {
    const S = buildProjOf(id);   // (#91: or the Mk II, once the Spider is built)
    if (!isProj(S)) return { ok: false, why: 'no such shape' };
    const no = !buildOf(S.id) ? 'coming soon' : Builds.built(S.id) ? 'built' : Builds.locked(S.id);
    if (no) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', S.of ? `.lcard[data-shape="${S.of}"]` : `.lcard[data-shape="${S.id}"]`); return { ok: false, why: no, shape: S.id }; }   // (#42: ids are unique across sections)
    if (!this.on) return { ok: false, why: 'closed' };
    if (this.tab !== 'body') this.setTab('body');
    this.lcur = Math.max(0, this.bodyOpts().indexOf(S.of ? S.id : this.optKey(secOfShape(S.id) ?? 'legs', S.id)));   // (#42: a torso or arms card too)
    this.bp = S.id; this.bpick = null; this.bcur = 0; this.bsel = -1; this.dragEnd();
    this.draw();
    if (!Game.manual) { Sfx.click(); Sfx.tone(220, 0.25, 'triangle', 0.05, 330); }
    return { ok: true, shape: S.id };
  },
  closeBuild() {
    if (!this.bp) return { ok: false, why: 'no blueprint open' };
    const was = this.bp; this.dragEnd(); this.bp = null; this.bpick = null; this.bsel = -1; this.lreveal = true;   // (#42: back on the cards, its card in view)
    if (this.bcheer) this.cheerBuildStop(); else { this.dress(); this.draw(); this.tierPlay(); }   // (#43: a tier-up waiting for the lift)
    if (!Game.manual) Sfx.click();
    return { ok: true, was };
  },
  // Esc / pad B / ◀ on a blueprint: drop the plug or part picked, or else shut the blueprint
  back() {
    if (this.bsel >= 0) { this.bsel = -1; this.bcur = 0; this.draw(); return { ok: true, dropped: 'plug' }; }
    if (this.bpick) { this.bpick = null; this.draw(); return { ok: true, dropped: 'part' }; }
    return this.closeBuild();
  },
  // what the keys / pad step through on the open blueprint: its part chips (parts step), or on a job its plugs not yet in,
  // then (one picked) its ports
  buildOptions() {
    const id = this.bp, R = buildOf(id); if (!R || Builds.built(id)) return [];
    const st = R[Builds.stepOf(id)]; if (!st) return [];   // (its last step just done: the cheer's on its way)
    if (st.kind === 'parts') return Object.keys(st.parts).map((p) => 'part:' + p);
    const J = Builds.jobFor(id), Bd = J.boards[J.round];
    return this.bsel >= 0 ? Bd.ports.map((_, j) => 'port:' + j) : Bd.plugs.map((_, i) => i).filter((i) => Bd.links[i] < 0).map((i) => 'plug:' + i);
  },
  buildAct() {
    const o = this.buildOptions()[this.bcur]; if (!o) return null;
    const [kind, v] = o.split(':');
    if (kind === 'part') return this.bpick === v ? this.putAt(v, this.nextSpot(v)) : this.pickPart(v);
    if (kind === 'plug') return this.pickPlug(+v);
    if (kind === 'port') { const i = this.bsel; this.bsel = -1; this.bcur = 0; return Builds.link(this.bp, i, +v); }
    return null;
  },
  // pick part p up to put in (its next spot glows): refused with a buzz while it can't go in (none in the bag, or all in)
  pickPart(p) {
    const no = Builds.refuse(this.bp, p, 1);
    if (no) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', `.bpart[data-part="${p}"]`); return { ok: false, ...no }; }
    this.bpick = this.bpick === p ? null : p;
    const o = this.buildOptions().indexOf('part:' + p); if (o >= 0) this.bcur = o;
    this.draw(); if (!Game.manual) Sfx.click();
    return { ok: true, picked: this.bpick };
  },
  pickPlug(i) {
    const J = Builds.jobFor(this.bp); if (!J || J.boards[J.round].links[i] >= 0) return { ok: false, why: 'no such plug' };
    this.bsel = this.bsel === i ? -1 : i; this.bcur = 0;
    this.draw(); if (!Game.manual) Sfx.click();
    return { ok: true, plug: this.bsel };
  },
  // the spot part p goes in next on the open blueprint (spot k = how many of p are in), or -1 if none
  nextSpot(p) { const id = this.bp, B = Builds.rec(id), need = buildNeed(id, Builds.stepOf(id))[p] || 0, k = B.parts[p] || 0; return k < need ? k : -1; },
  // part p put on spot k: only its glowing spot (the next one) takes it; any other springs it back with a buzz
  putAt(p, k) {
    if (k < 0 || k !== this.nextSpot(p)) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', `.bspot[data-part="${p}"][data-k="${k}"]`); return { ok: false, why: 'wrong spot', part: p, k }; }
    return Builds.put(this.bp, p, 1);
  },
  // shape id's spots, in the order they fill: per part of its recipe, k = 0, 1, ... (BUILD_SPOTS says where each one is)
  spotList(id) { return Object.entries(buildNeed(id)).flatMap(([part, n]) => Array.from({ length: n }, (_, k) => ({ part, k }))); },
  // the cheer for a build finished: the shape's icon in a banner with confetti, the frame on the lift sparkling and moving;
  // then the blueprint shuts and the lift shows the mech on its new legs
  cheerBuild(id) {
    const S = buildProjOf(id); this.bcheer = id; this.dragEnd(); this.bpick = null; this.bsel = -1;
    $('gCheer').innerHTML = `<div class="gch build"><span class="big">${icon(S.ic)}</span><b>${icon('party')} ${icon('check')}</b></div><div class="confetti" id="gConfetti"></div>`;
    const el = $('gCheer'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    confetti($('gConfetti'), 70);
    const L = $('gLift'); L.classList.remove('sparkle'); void L.offsetWidth; L.classList.add('sparkle');
    if (!Game.manual) { Sfx.unlock(); Sfx.table(); }
    clearTimeout(this.bcheerT);
    this.bcheerT = setTimeout(() => this.cheerBuildStop(), BUILD.cheer);
    this.draw();
    return id;
  },
  cheerBuildStop() {
    clearTimeout(this.bcheerT); const id = this.bcheer; this.bcheer = null;
    $('gCheer').classList.remove('on'); $('gLift').classList.remove('sparkle');
    if (this.bp === id) { this.bp = null; this.lreveal = true; }   // (#42: back on the cards, the new card in view)
    // (#43: a tier-up waiting for the lift. #72: a metal the build earned, Carbon Alloy, cheers first; the tier-up after it)
    if (this.on) { this.dress(); this.draw(); if (!((this.rec().fresh || []).some((f) => advOf(f)) && this.cheerNew())) this.tierPlay(); }
  },
  // ---- dragging (mouse and touch): a part chip onto its glowing spot on the lift, or a plug onto a port. The picture that
  // follows the pointer lives outside the wall (a redraw doesn't lose it); a drop anywhere else springs it back. A tap
  // (hardly moved) picks it instead, for tap-then-tap.
  dragStart(e, kind, v, el) {
    this.dragEnd();
    const d = this.drag = { kind, v, x0: e.clientX, y0: e.clientY, id: e.pointerId, type: e.pointerType, moved: false, was: this.bpick };
    const g = $('gDrag'); g.innerHTML = el.querySelector('.bpi, .bpf')?.innerHTML ?? ''; g.style.setProperty('--pc', el.style.getPropertyValue('--pc') || '#fff');
    g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px'; g.className = 'on';
    if (kind === 'part') { this.bpick = v; this.draw(); }
    return d;
  },
  dragMove(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) d.moved = true;
    const g = $('gDrag'); g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px';
  },
  dragDrop(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return null;
    this.drag = null;
    const g = $('gDrag'), hit = document.elementFromPoint(e.clientX, e.clientY);
    let res;
    if (d.kind === 'part') {
      const sp = hit?.closest?.('.bspot');
      if (sp && sp.dataset.part === d.v) res = this.putAt(d.v, +sp.dataset.k);
      else if (sp) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', `.bspot[data-part="${sp.dataset.part}"][data-k="${sp.dataset.k}"]`); res = { ok: false, why: 'wrong spot', part: d.v, spot: sp.dataset.part + ':' + sp.dataset.k }; }
      else if (!d.moved) { this.bpick = d.was === d.v ? null : d.v; this.draw(); if (!Game.manual) Sfx.click(); res = { ok: true, picked: this.bpick, tap: true }; }
      else res = { ok: false, why: 'dropped' };
      if (!res.ok) { this.bpick = d.was; this.draw(); }
    } else {
      const po = hit?.closest?.('.bport');
      if (po) { this.bsel = -1; res = Builds.link(this.bp, d.v, +po.dataset.port); }
      else if (!d.moved) res = this.pickPlug(d.v);
      else res = { ok: false, why: 'dropped' };
    }
    if (res.ok) g.className = '';
    else { g.style.left = d.x0 + 'px'; g.style.top = d.y0 + 'px'; g.className = 'on back'; setTimeout(() => { if (!this.drag) g.className = ''; }, 280); }   // springs back
    return res;
  },
  dragEnd() { this.drag = null; const g = $('gDrag'); if (g) g.className = ''; },
  // the open blueprint on the wall: ◀, the shape, its steps as pips (✔ once done); then the parts step's chips (each part's
  // icon, in / needed, the bag's count) with how to put them in, or the job's board
  drawBuild() {
    const id = this.bp, S = buildProjOf(id), R = buildOf(id), k = Builds.stepOf(id), br = Builds.brief(id), done = br.built;
    const pips = R.map((st, i) => `<i class="${i < k ? 'on' : ''}${i === k && !done ? ' cur' : ''}" data-k="${i}" aria-label="step ${i + 1}${i < k ? ': done' : ''}">${icon(i < k ? 'check' : st.kind === 'parts' ? 'bolt' : st.ic)}</i>`).join('');
    const head = `<div class="bhead"><button class="bback" aria-label="Back to the shapes">${icon('back')}</button><span class="bic">${icon(S.ic)}</span><b class="bname">${S.name}</b><span class="bsteps">${pips}</span></div>`;
    const st = R[k], opts = this.buildOptions(), cur = opts[this.bcur] ?? null, pad = padConnected();
    if (done || !st) return head + `<div class="bdone">${icon('party')}${icon(S.ic)}${icon('check')}</div>`;
    if (st.kind === 'parts') {
      const need = buildNeed(id, k);
      const chips = Object.keys(st.parts).map((p) => {
        const n = br.parts[p] || 0, v = need[p], bag = Game.bag[p] || 0, full = n >= v, P = PARTS[p];
        return `<button class="bpart${this.bpick === p ? ' pick' : ''}${cur === 'part:' + p ? ' cur' : ''}${full ? ' full' : ''}${!full && !bag ? ' empty' : ''}" data-part="${p}" style="--pc:${P.hex}" aria-label="${p}: ${n} of ${v} in, ${bag} in the bag">`
          + `<span class="bpi">${icon(P.ic)}</span><b class="bin">${n}/${v}</b><span class="bbag${bag ? '' : ' short'}">${icon('bag')}${bag}</span>${full ? `<span class="bok">${icon('check')}</span>` : ''}</button>`;
      }).join('');
      const how = pad ? `${icon('pad')}${icon(PARTS[st.parts && Object.keys(st.parts)[0]].ic)}${icon('arrow')}${icon('frame')}` : `${icon('tap')}${icon('arrow')}${icon('frame')}`;
      return head + `<div class="btray">${chips}</div><div class="bhint">${how}</div>`;
    }
    // a job: its plugs on the left (springs, gears, tensioners, legs, leg motors), its ports on the right (the test pad, the
    // pushing test, a tread, the motors, the controller, the leg already stepping, the batteries)
    const J = Builds.jobFor(id), Bd = J.boards[J.round], M = J.mode === 'math';
    // #102: the board coming (back) into view starts its answer clock, so time spent away from it isn't thinking time
    if (this.jobWas !== J) J.last = Facts.now();
    this.jobShown = J;
    // a plug's or port's tag: in math wiring a plug's fact or a port's answer; in colour wiring its wire's colour and shape
    const shp = (c, fill) => `<span class="wsh" style="--wc:${WIRE_COLORS[c].hex}">${FixUI.icon(c, fill, '#14182a')}</span>`;
    const face = (p) => (p.fact ? `<span class="fact">${factText(p.fact)}</span>` : p.col != null ? shp(p.col, '#fff') : '');
    // (#90) level bars (1–3 lit); the Spider's 4 legs seen from above, front at the top (lit: this leg; ok: the one stepping);
    // a load as a number (math wiring) or dots (colour wiring); a pole of 3 levels, one lit (at) or lit up to it (stack)
    const bars = (n, cls = 'stiff') => `<span class="${cls}">${[1, 2, 3].map((s) => `<i class="${s <= n ? 'on' : ''}"></i>`).join('')}</span>`;
    // (#91: on the Mk II, its 6 legs: front, middle and back rows; ls = more than one leg lit, a tripod)
    const six = BUILD_UPS.some((U) => U.id === J.shape && U.legs === 6);
    const legs = (l, cls = 'on') => `<span class="${six ? 'lg4 lg6' : 'lg4'}">${(six ? [0, 1, 4, 5, 2, 3] : [0, 1, 2, 3]).map((k) => `<i class="${k === l || (Array.isArray(l) && l.includes(k)) ? cls : ''}"></i>`).join('')}</span>`;
    const load = (n) => (M ? `<b class="ld">${n}</b>` : `<span class="ldp">${'<i></i>'.repeat(n)}</span>`);
    const pole = (h, stack) => `<span class="bpole">${[3, 2, 1].map((k) => `<i class="${(stack ? k <= h : k === h) ? 'at' : ''}"></i>`).join('')}</span>`;
    const MISS_IC = { over: 'up', under: 'down', stall: 'down', slow: 'timer', slip: 'down', jam: 'up', 'tip-side': 'warn', 'tip-end': 'warn',
      high: 'up', low: 'down', weak: 'down', twist: 'swap', drift: 'swap', warp: 'warn' };   // (#42's jobs)
    // (#42) a rotor's spin (the turn arrows, flipped for the other way) and a plate's four seams as a square, one side lit
    const spin = (d) => `<span class="bpf spin${d < 0 ? ' ccw' : ''}">${icon('rotor')}${icon('swap')}</span>`;
    const seam = (k, cls = 'on') => `<span class="sq4 ${cls}" data-s="${k}"></span>`;
    // #102: in math wiring a plug shows only its fact (and what it is: a spring, a gear, a rotor ...), never its idea (its
    // level, the leg it is, its spin, its seam, its load): the port shows the test, and only the facts say which plug
    // matches it. What a plug is wired from stays (the Hopper's left or right spring, the Spider leg whose motor it is,
    // a fist's valve, the leg motor on a battery), as that never says which port. H = hidden in math wiring.
    const H = M;
    const PLUG = {
      spring: (p, i) => [PARTS.spring.hex, `spring ${i + 1}${p.stiff && !H ? ', stiffness ' + p.stiff : ''}`,`<span class="bpf">${icon(p.side ? (p.side < 0 ? 'back' : 'play') : 'spring')}${p.side ? icon('spring') : ''}</span>${p.stiff && !H ? bars(p.stiff) : ''}`],
      gear: (p) => (H ? [PARTS.motor.hex, 'gear', `<span class="bpf">${icon('motor')}</span>`] : [PARTS.motor.hex, `${['high', 'middle', 'low'][p.stiff - 1]} gear: strength ${p.stiff}, speed ${4 - p.stiff}`,
        `<span class="bpf gsz" style="--g:${p.stiff}">${icon('motor')}</span><span class="gbars"><span class="gbar">${icon('smash')}${bars(p.stiff)}</span><span class="gbar">${icon('speed')}${bars(4 - p.stiff, 'stiff fast')}</span></span>`]),
      tensioner: (p) => [PARTS.wiring.hex, H ? 'tensioner' : `tensioner, ${p.stiff} turns`, `<span class="bpf">${icon('wrench')}</span>${H ? '' : bars(p.stiff)}`],
      leg: (p) => (H && J.job === 'gait' ? ['#ffd83d', 'a leg', `<span class="bpf">${icon('walker')}</span>`]
        : [J.job === 'legwire' ? PARTS.motor.hex : '#ffd83d', `${LEGS6[p.leg]} leg${p.joint ? ' ' + p.joint + ' motor' : ''}`, `${J.job === 'legwire' ? `<span class="bpf">${icon('motor')}</span>` : ''}${legs(p.leg)}`]),
      motor: (p) => [PARTS.motor.hex, `${LEGS6[p.leg]} leg motor${H ? '' : ', load ' + p.load}`, `<span class="bpf">${icon('motor')}</span>${legs(p.leg)}${H ? '' : load(p.load)}`],
      // #42: the torso and arm shapes' jobs
      scope: (p, i) => [PARTS.scope.hex, H ? `scope ${i + 1}` : `scope ${i + 1}, sighting at height ${p.stiff}`, `<span class="bpf">${icon('scope')}</span>${H ? '' : bars(p.stiff)}`],
      piston: (p) => (H ? ['#c9ced8', 'piston', `<span class="bpf">${icon('punch')}</span>`] : ['#c9ced8', `piston size ${p.stiff}: push ${p.stiff}, speed ${4 - p.stiff}`,
        `<span class="bpf gsz" style="--g:${p.stiff}">${icon('punch')}</span><span class="gbars"><span class="gbar">${icon('knock')}${bars(p.stiff)}</span><span class="gbar">${icon('speed')}${bars(4 - p.stiff, 'stiff fast')}</span></span>`]),
      valve: (p) => [PARTS.wiring.hex, `${p.side < 0 ? 'left' : 'right'} fist's ${p.valve} valve`, `<span class="bpf">${icon(p.side < 0 ? 'back' : 'play')}${icon(p.valve === 'push' ? 'punch' : 'swap')}</span>`],
      rotor: (p) => [PARTS.rotor.hex, H ? 'rotor' : `rotor spinning ${p.spin > 0 ? 'clockwise' : 'anticlockwise'}, speed ${p.speed}`, H ? `<span class="bpf">${icon('rotor')}</span>` : `${spin(p.spin)}${bars(p.speed)}`],
      trim: (p) => ['#c9ced8', H ? 'trim weight' : `trim weight ${p.stiff}`, `<span class="bpf">${icon('armour')}</span>${H ? '' : bars(p.stiff)}`],
      plate: (p) => [PARTS.armour.hex, `armour plate ${p.plate + 1}${H ? '' : ', weight ' + p.load}`, `<span class="bpf">${icon('armour')}</span>${H ? '' : load(p.load)}`],
      seam: (p) => ['#ff6a2a', H ? 'a seam' : `the ${SEAMS[p.seam]} seam`, `<span class="bpf">${icon('flame')}</span>${H ? '' : seam(p.seam)}`],
    };
    const plugs = Bd.plugs.map((p, i) => {
      const inn = Bd.links[i] >= 0, [hex, what, inner] = PLUG[p.what](p, i);
      const miss = J.miss && J.miss.plug === i ? `<span class="bmiss">${icon(MISS_IC[J.miss.how] || 'cross')}</span>` : '';
      const leg = p.leg != null && !(H && J.job === 'gait'), ld = p.load != null && !H;   // (#102: not the gait's leg, nor a load, in math wiring)
      return `<button class="bplug${inn ? ' in' : ''}${this.bsel === i ? ' pick' : ''}${cur === 'plug:' + i ? ' cur' : ''}" data-plug="${i}"${leg ? ` data-leg="${LEGS6[p.leg]}"` : ''}${ld ? ` data-load="${p.load}"` : ''} style="--pc:${hex}" aria-label="${what}">`
        + `${inner}${face(p)}${miss}${inn ? `<span class="bok">${icon('check')}</span>` : ''}</button>`;
    }).join('');
    const ports = Bd.ports.map((q, j) => {
      // (#91: the tripod's port takes two legs, so it shows both answers, or both colours)
      const tag = q.answer != null ? [].concat(q.answer).map((a) => `<span class="ans">${a}</span>`).join('') : q.col != null ? [].concat(q.col).map((c) => shp(c, WIRE_COLORS[c].hex)).join('') : '';
      const linked = Bd.links.some((l) => l === j), c = cur === 'port:' + j ? ' cur' : '';
      if (q.what === 'pad') return `<button class="bport pad${c}" data-port="${j}" style="--h:${q.height}" aria-label="the test pad, height ${q.height}">${pole(q.height)}<span class="bpad">${icon('aim')}${tag}</span></button>`;
      if (q.what === 'load') return `<button class="bport pad load${c}" data-port="${j}" style="--h:${q.height}" aria-label="the pushing test, load ${q.height}">${pole(q.height, true)}<span class="bpad">${icon('ram')}${tag}</span></button>`;
      if (q.what === 'tread') return `<button class="bport pad tread${c}" data-port="${j}" style="--h:${q.height}" aria-label="the ${q.side < 0 ? 'left' : 'right'} tread, sagging ${q.height}">${pole(q.height)}<span class="bpad"><span class="bpf">${icon(q.side < 0 ? 'back' : 'play')}${icon('tracks')}</span>${tag}</span></button>`;
      if (q.what === 'beat') return `<button class="bport pad beat${c}" data-port="${j}" data-leg="${LEGS6[q.leg]}" aria-label="the ${LEGS6[q.leg]} leg is stepping: which ${q.tripod ? 'two step' : 'steps'} with it?"><span class="bpad">${legs(q.leg, 'ok')}${icon('walker')}${tag}</span></button>`;
      // #42: the target's height, the spinning rotor, the drone leaning, the seam welded already
      if (q.what === 'target') return `<button class="bport pad target${c}" data-port="${j}" style="--h:${q.height}" aria-label="the target, height ${q.height}">${pole(q.height)}<span class="bpad">${icon('aim')}${tag}</span></button>`;
      if (q.what === 'spin') return `<button class="bport pad spin${c}" data-port="${j}" data-spin="${q.spin}" aria-label="a rotor spinning ${q.spin > 0 ? 'clockwise' : 'anticlockwise'} at speed ${q.speed}: which one pairs with it?"><span class="bpad">${spin(q.spin)}${bars(q.speed)}${tag}</span></button>`;
      if (q.what === 'tilt') return `<button class="bport pad tilt${c}" data-port="${j}" style="--h:${q.height}" aria-label="the drone leans ${q.side < 0 ? 'left' : 'right'} by ${q.height}">${pole(q.height)}<span class="bpad"><span class="bpf">${icon(q.side < 0 ? 'back' : 'play')}${icon('drone')}</span>${tag}</span></button>`;
      if (q.what === 'welded') return `<button class="bport pad weld${c}" data-port="${j}" data-seam="${SEAMS[q.seam]}" aria-label="the ${SEAMS[q.seam]} seam is welded: which one next?"><span class="bpad">${seam(q.seam, 'ok')}${icon('flame')}${tag}</span></button>`;
      if (q.what === 'battery' || q.what === 'end') {   // (#42: or an end of the Brute, front or back, carrying its plates' weight)
        const sum = BUILD_JOBS.balance.sum(Bd, j), full = sum === q.target, meter = M ? `<b class="ld">${sum}/${q.target}</b>` : `<span class="ldp meter">${Array.from({ length: q.target }, (_, k) => `<i class="${k < sum ? 'on' : ''}"></i>`).join('')}</span>`;
        const end = q.what === 'end', what = end ? (j ? 'the back' : 'the front') : `battery ${j + 1}`;
        // (#102, math: the part it carries besides the motors / plates, its base load, counted in the meter; the same part
        // on that battery or end every time)
        const [bic, bname] = end ? (j ? ['core', 'the core'] : ['gun', 'the gun']) : j ? ['radar', 'the radar'] : ['core', 'the core'];
        const based = q.base != null, also = based ? `, ${bname} on it too` : '', chip = based ? `<span class="bbase">${icon(bic, { label: bname })}</span>` : '';
        return `<button class="bport batt${full ? ' in' : ''}${c}" data-port="${j}" data-sum="${sum}" data-target="${q.target}" style="--pc:${end ? PARTS.armour.hex : PARTS.battery.hex}" aria-label="${what}: ${sum} of ${q.target}${also}"><span class="bpf">${icon(end ? (j ? 'down' : 'up') : 'battery')}${chip}</span>${meter}</button>`;
      }
      const [ic, hex, name] = q.what === 'controller' ? ['brain', '#ff7ad9', 'controller socket'] : q.what === 'pump' ? ['power', PARTS.wiring.hex, 'pump socket'] : ['motor', PARTS.motor.hex, 'motor'];
      return `<button class="bport${linked ? ' in' : ''}${c}" data-port="${j}" style="--pc:${hex}" aria-label="${name} ${j + 1}"><span class="bpf">${icon(ic)}</span>${tag}</button>`;
    }).join('');
    const rounds = J.rounds > 1 ? `<span class="bround">${Array.from({ length: J.rounds }, (_, r) => `<i class="${r < J.round ? 'on' : ''}"></i>`).join('')}</span>` : '';
    return head + `<div class="bjob ${J.job}${M ? ' math' : ''}" data-job="${J.job}"><div class="bjt">${icon(st.ic)}${rounds}</div><div class="bplugs">${plugs}</div><div class="bwire">${icon('arrow')}</div><div class="bports">${ports}</div></div>`;
  },
  // the glowing spots over the lift's frame: one per part to put in (shown only on a parts step), each at its 3D spot's place
  // on screen (render() moves them); next = the one that part goes in now, glow = it's that part being put in now
  drawSpots() {
    const el = $('gSpots'), id = this.bp;
    if (!this.on || this.tab !== 'body' || !id || !buildOf(id)) { el.innerHTML = ''; return; }
    const R = buildOf(id), k = Builds.stepOf(id), st = R[k];
    if (!st || st.kind !== 'parts' || Builds.built(id)) { el.innerHTML = ''; return; }
    const br = Builds.brief(id), need = buildNeed(id, k), held = this.drag?.kind === 'part' ? this.drag.v : this.bpick;
    el.innerHTML = this.spotList(id).filter((sp) => need[sp.part] > sp.k).map((sp) => {
      const n = br.parts[sp.part] || 0, inn = sp.k < n, next = sp.k === n, xy = this.spotXY[sp.part + ':' + sp.k];
      return `<button class="bspot${inn ? ' in' : ''}${next ? ' next' : ''}${next && held === sp.part ? ' glow' : ''}" data-part="${sp.part}" data-k="${sp.k}" style="--pc:${PARTS[sp.part].hex}${xy ? `;left:${xy[0]}px;top:${xy[1]}px` : ';visibility:hidden'}" aria-label="${sp.part} spot ${sp.k + 1}${inn ? ': in' : ''}">${icon(inn ? 'check' : PARTS[sp.part].ic)}</button>`;
    }).join('');
  },
  // ---- the 3D frame on the lift: the shape's legs (legPiece) as a dark ghost (each mesh dark in a lighter rim), a small part
  // piece at each spot (ghost till that part's in), and each frame mesh tied to its nearest spot, so it fills in solid as
  // the part beside it goes in. Wired (its first job done): a glow round each spot. Moving (all done): the legs walk.
  frameOf(id) {
    if (this.frames[id]) return this.frames[id];
    const { g, set, K } = shapePiece(id), root = new THREE.Group(); root.add(g); root.updateMatrixWorld(true);   // (#42: or a torso, or an arm set)
    const ghost = new THREE.MeshStandardMaterial({ color: GARAGE.ghost, roughness: 0.9, metalness: 0 }), rimMat = new THREE.MeshBasicMaterial({ color: GARAGE.rim, side: THREE.BackSide });
    const frameMeshes = []; g.traverse((o) => { if (o.isMesh) frameMeshes.push(o); });
    const at = BUILD_SPOTS[id] || {}, halo = new THREE.MeshBasicMaterial({ color: '#3ff0ff', transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
    const spots = this.spotList(id).map((sp) => {
      const A = at[sp.part]?.[sp.k] || [0, 'hip'], holder = new THREE.Group();
      if (typeof A[0] === 'string') { const [name, x = 0, y = 0, z = 0] = A; holder.position.set(x, y, z); (set.at[name] || g).add(holder); }   // (#42: [anchor, x, y, z] on a torso or an arm set)
      else {
        const [leg, joint, x = 0.95, y = 0, z = 0] = A;
        const L = set.legs[leg % set.legs.length], parent = L[joint] || L.hip;
        // (out to the side: away from the middle; a Spider leg's frame is already turned to point out, so its x is as given)
        holder.position.set(L.yaw != null ? x : L.s * x, y, z); parent.add(holder);
      }
      holder.scale.setScalar(0.42);
      const lit = partPiece(sp.part), out = lit.clone(true), ms = []; out.traverse((o) => { if (o.isMesh) ms.push(o); });
      for (const o of ms) { o.material = ghost; const sh = new THREE.Mesh(o.geometry, rimMat); sh.scale.setScalar(1.09); o.add(sh); }
      const glow = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), halo); glow.visible = false;
      holder.add(lit, out, glow);
      return { ...sp, holder, lit, out, glow };
    });
    root.updateMatrixWorld(true);
    const wp = spots.map((s) => s.holder.getWorldPosition(new V3())), meshes = [];
    // (#91: an upgrade's frame, the Mk II's, is a shape that's built already: only its new legs (after the Spider's own 4)
    // are ghost and fill in; the rest stays solid, spot -1)
    const U = BUILD_UPS.find((q) => q.id === id), fresh = new Set();
    if (U) for (const L of set.legs.slice(4)) L.base.traverse((o) => fresh.add(o));
    for (const o of frameMeshes) {
      if (U && !fresh.has(o)) { meshes.push({ o, lit: o.material, rim: null, spot: -1 }); continue; }
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
      let best = 0, bd = Infinity; wp.forEach((p, i) => { const d = p.distanceTo(c); if (d < bd) { bd = d; best = i; } });
      const rim = new THREE.Mesh(o.geometry, rimMat); rim.scale.setScalar(1.06); o.add(rim);
      meshes.push({ o, lit: o.material, rim, spot: best });
    }
    const box = new THREE.Box3().setFromObject(g), size = box.getSize(new V3());
    // (nearly from the front: both legs' spots in view, one above another; #90: the Tracks and Spider turned further, so
    // the spots on their back wheels and back legs aren't hidden behind the front ones)
    root.position.y = -box.min.y; root.rotation.y = Math.PI - (BUILD_TURN[id] ?? 0.25);
    const F = this.frames[id] = { id, root, set, K, spots, meshes, ghost, y: size.y / 2, r: Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5 + 0.2 };
    root.visible = false; this.lift.add(root);
    return F;
  },
  // move the spots over the lift to where frame F's 3D spots are on screen now (kept in spotXY, so a redraw puts them back)
  placeSpots(F) {
    const el = $('gLift'), b = el.getBoundingClientRect(), v = new V3();
    for (const s of F.spots) {
      s.holder.getWorldPosition(v).project(this.cam);
      this.spotXY[s.part + ':' + s.k] = [Math.round((v.x + 1) / 2 * b.width - el.clientLeft), Math.round((1 - v.y) / 2 * b.height - el.clientTop)];
    }
    for (const sp of $('gSpots').children) {
      const xy = this.spotXY[sp.dataset.part + ':' + sp.dataset.k]; if (!xy) continue;
      sp.style.left = xy[0] + 'px'; sp.style.top = xy[1] + 'px'; sp.style.visibility = '';
    }
  },
  // dress frame F for the build's state now (the look's rule), and pose its legs (walking once it's moving)
  dressFrame(F) {
    const lk = Builds.look(F.id), filled = new Set(lk.filled), fsp = F.spots.map((s) => filled.has(s.part + ':' + s.k));
    for (const s of F.spots) { const f = filled.has(s.part + ':' + s.k); s.lit.visible = f; s.out.visible = !f; s.glow.visible = lk.wired && f; }
    let lit = 0;
    for (const m of F.meshes) { const f = lk.moving || m.spot < 0 || fsp[m.spot]; m.o.material = f ? m.lit : F.ghost; if (m.rim) m.rim.visible = !f; if (f) lit++; }
    const md = { legs: F.set.legs, treads: F.set.treads || null, body: new THREE.Group() };
    if (lk.moving) F.K.walk(md, { phase: this.t * 5 }, 1); else F.K.walk(md, { phase: 0 }, 0);
    return { ghost: lk.ghost, filled: lk.filled, meshes: { lit, ghost: F.meshes.length - lit }, wired: lk.wired, moving: lk.moving };
  },
  // ---- G4: advanced parts. Whoever is playing's (ids, ADVANCED order; none before anyone is picked, none for Guest)
  unlocks() { return this.rec().unlocks?.slice() ?? []; },
  has(id) { return !!this.rec().unlocks?.includes(id); },
  // the trophy wall's advanced shelf, and the hooks': per part whether it's unlocked and its milestone; mastered so far;
  // next = the next part to earn and its milestone (null once all five are in); fresh = earned, not yet cheered;
  // cheer = the parts the garage is cheering now; toast = the parts the in-play toast shows now (toastPending = held till the
  // open fix panel closes)
  advStatus() {
    const ms = Game.child && !Game.child.guest ? Facts.mastery() : null, un = this.unlocks(), n = ms?.mastered ?? 0;
    const nx = ADVANCED.find((A) => !un.includes(A.id));
    return { unlocks: un, mastered: n, goal: ms?.goal ?? null, guest: !!Game.child?.guest,
      next: nx ? { id: nx.id, at: nx.at, left: Math.max(0, nx.at - n) } : null, fresh: (this.rec().fresh ?? []).filter((id) => advOf(id)),   // (#70: shapes' are in Shapes.status().fresh)
      cheer: this.cheering ? this.cheering.slice() : null, toast: Adv.toastIds ? Adv.toastIds.slice() : null, toastPending: Adv.pending ? Adv.pending.slice() : null,
      parts: ADVANCED.map((A) => ({ id: A.id, icon: A.ic, at: A.at, got: un.includes(A.id) })),   // (I2: icon = its icon's name)
      metals: this.metalStatus() };
  },
  // #72: the plating metals: earned (ids, METALS order), best, shown, picked (null = the best), bonus = the energy past the
  // armour cap (the best's), crown = the 👑 { got, on }; per metal its milestone, energy and whether it's earned; next = the
  // next metal to earn (its milestone, how many facts are left, and for Carbon Alloy the leg shapes still to build)
  metalStatus() {
    const g = this.rec(), M = metalsOf(g), guest = !!Game.child?.guest, n = Game.child && !guest ? Facts.mastery()?.mastered ?? 0 : 0;
    const nx = METALS.find((q) => !M.earned.includes(q.id)), legs = LEG_SHAPES.filter((S) => S.part && !g.body?.unlocked?.includes(S.id)).map((S) => S.id);
    return { ...M, metals: METALS.map((q) => ({ id: q.id, icon: q.ic, at: q.at, energy: q.energy, got: M.earned.includes(q.id), shapes: !!q.shapes })),
      next: nx && !guest ? { id: nx.id, at: nx.at, left: Math.max(0, nx.at - n), legs: nx.shapes ? legs : [] } : null };
  },
  // #72: show metal id (an id, name or icon name; null or 'best' = whichever is best, from now on) as the plating, as a tap on
  // its swatch in 🎨 does. Free, saved, on the mech straight away. Energy doesn't change: it's always the best metal's.
  // Refused with nothing changed: 'no such metal', or 'not earned'
  setPlating(id) {
    const g = this.rec(), M = id == null || id === 'best' ? null : metalOf(id);
    if (id != null && id !== 'best' && !M) return { ok: false, why: 'no such metal', metal: id, metals: METALS.map((q) => q.id) };
    if (M && !metalsOf(g).earned.includes(M.id)) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', `.metal[data-v="${M.id}"]`); return { ok: false, why: 'not earned', metal: M.id, at: M.at };  }
    g.metal = M?.id ?? null; Facts.save();
    applyUpgrades();
    if (this.on) { this.dress(); this.draw(); }
    if (!Game.manual) Sfx.tone(880, 0.07, 'triangle', 0.06, 1320);
    return { ok: true, ...metalsOf(g) };
  },
  // #72: switch the 👑 on or off (on left out: the other way round), as its switch in 🎨 does. Free, saved. Refused, 'not
  // earned', before 45 facts are Mastered
  setCrown(on) {
    const g = this.rec(), M = metalsOf(g);
    if (!M.crown.got) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', '.crownsw'); return { ok: false, why: 'not earned', at: advOf('gold').at }; }
    const want = on == null ? !M.crown.on : !!on;
    if (want) delete g.crown; else g.crown = false;
    Facts.save(); applyUpgrades();
    if (this.on) { this.dress(); this.draw(); }
    if (!Game.manual) Sfx.tone(want ? 988 : 660, 0.08, 'triangle', 0.06, want ? 1480 : 440);
    return { ok: true, ...metalsOf(g) };
  },
  // the cheer for parts earned since the garage last opened (garage.fresh): a banner of them over the bay with confetti
  // and a fanfare, their shelf slots glowing. Played once: fresh is emptied and saved. #70: and the body shapes built while
  // the garage was shut (one built in the garage has its own cheer then, cheerBuild, so it never waits here)
  cheerNew() {
    const g = this.rec(), ids = (g.fresh || []).slice(); if (!ids.length) return null;
    g.fresh = []; Facts.save();
    this.cheering = ids;
    const U = ids.map(unlockOf).filter(Boolean), A = U.filter((u) => u.at != null).pop();   // (#70: shapes built with the garage shut too)
    $('gCheer').innerHTML = `<div class="gch"><span class="big">${U.map((u) => icon(u.ic)).join('')}</span><b>${icon('party')} ${A ? `${icon('star')}${A.at}` : icon('check')}</b></div><div class="confetti" id="gConfetti"></div>`;
    const el = $('gCheer'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    confetti($('gConfetti'), 70);
    if (!Game.manual) { Sfx.unlock(); Sfx.table(); }
    clearTimeout(this.cheerT);
    this.cheerT = setTimeout(() => this.cheerStop(), ADV.cheer);
    return ids;
  },
  cheerStop() { clearTimeout(this.cheerT); this.cheering = null; $('gCheer').classList.remove('on'); if (this.on && this.tab === 'trophies') this.draw(); if (this.on) this.tierPlay(); },   // (#43: a tier-up waiting for it plays next)
  // ---- #43: the tier-ups queued since the garage last played them: a banner across the lift (each section's icon and its new
  // pips), a fanfare, and a sparkle where each section is on the lift while it shows its old look for BODY.flip ms; then it
  // flips to the new look with a second sparkle. Played once: they're marked played and saved as it starts, so closing the
  // garage or reloading never plays them again. Waits while the lift shows something else (a blueprint's frame, a build's or
  // G4's cheer): closing the blueprint, or that cheer ending, plays it.
  tierPlay() {
    if (!this.on || this.bp || this.bcheer || this.cheering || this.tcheer) return null;
    const q = Shapes.rec().tierUps.filter((u) => !u.played); if (!q.length) return null;
    const ups = TierToast.merge(q); for (const u of q) u.played = true; Facts.save();
    this.tcheer = ups; this.tflipped = false; Body.hold = Object.fromEntries(ups.map((u) => [u.sec, u.from])); Body.refresh();
    const pips = (u, k) => `<i class="${k < u.from ? 'on' : k < u.to ? 'on new' : ''}"></i>`;
    const sp = (u) => `<span class="tsp" data-sec="${u.sec}" style="--pc:${BODY_SECTIONS.find((q) => q.id === u.sec).hex};visibility:hidden">${Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4;
      return `<i style="--dx:${Math.round(Math.cos(a) * 52)}px;--dy:${Math.round(Math.sin(a) * 52)}px;animation-delay:${(k * 0.11).toFixed(2)}s"></i>`; }).join('')}</span>`;
    $('gTier').innerHTML = `<div class="tban">${ups.map((u) => { const S = BODY_SECTIONS.find((q) => q.id === u.sec);
      return `<span class="tu" data-sec="${u.sec}" data-from="${u.from}" data-tier="${u.to}" style="--pc:${S.hex}">${icon(S.ic)}<span class="tp">${Array.from({ length: BODY.max }, (_, k) => pips(u, k)).join('')}</span></span>`; }).join('')}</div>${ups.map(sp).join('')}`;
    const el = $('gTier'); el.classList.remove('on', 'flipped'); void el.offsetWidth; el.classList.add('on');
    if (!Game.manual) { Sfx.unlock(); Sfx.tone(392, 0.14, 'triangle', 0.07, 523); Sfx.tone(523, 0.14, 'triangle', 0.07, 659, 0.14); }
    clearTimeout(this.tflipT); clearTimeout(this.tierT);
    this.tflipT = setTimeout(() => this.tierFlip(), BODY.flip);
    return ups.map((u) => ({ ...u }));
  },
  // the flip: the hold lets go, so the mech (and its copy on the lift) wears its new tiers
  tierFlip() {
    clearTimeout(this.tflipT); if (!this.tcheer || this.tflipped) return null;
    this.tflipped = true; Body.hold = null; Body.refresh(); $('gTier').classList.add('flipped');
    const L = $('gLift'); L.classList.remove('sparkle'); void L.offsetWidth; L.classList.add('sparkle');
    if (!Game.manual) { Sfx.table(); }
    clearTimeout(this.tierT); this.tierT = setTimeout(() => this.tierStop(), Math.max(0, BODY.cheer - BODY.flip));
    return Body.tiers();
  },
  tierStop() {
    clearTimeout(this.tflipT); clearTimeout(this.tierT);
    const was = this.tcheer; this.tcheer = null; this.tflipped = false;
    if (Body.hold) { Body.hold = null; Body.refresh(); }
    $('gTier').classList.remove('on', 'flipped'); $('gTier').innerHTML = ''; if (!this.bcheer) $('gLift').classList.remove('sparkle');
    if (this.on) this.tierPlay();   // (a tier-up bought while this one played waited for it: it plays next, not at the next open)
    return was;
  },
  // put each playing section's sparkle where that section is on the lift's mech now (its meshes' box, projected)
  placeTier() {
    const el = $('gLift'), b = el.getBoundingClientRect(), box = new THREE.Box3(), mb = new THREE.Box3(), v = new V3();
    for (const sp of $('gTier').querySelectorAll('.tsp')) {
      box.makeEmpty(); const sec = sp.dataset.sec;
      this.mech?.traverse((o) => { if (o.isMesh && o.visible && o.userData.sec === sec) box.union(mb.setFromObject(o)); });
      if (box.isEmpty()) { sp.style.visibility = 'hidden'; continue; }
      box.getCenter(v).project(this.cam);
      sp.style.left = Math.round((v.x + 1) / 2 * b.width - el.clientLeft) + 'px'; sp.style.top = Math.round((1 - v.y) / 2 * b.height - el.clientTop) + 'px'; sp.style.visibility = '';
    }
  },
  // ---- G2: upgrades. Levels, and what buying the next level of each needs
  levels() { return upLevels(this.rec()); },
  offer() {
    const lv = this.levels();
    return Object.fromEntries(UPGRADES.map((U) => { const have = Game.bag[U.id] || 0, max = lv[U.id] >= U.max;
      return [U.id, { level: lv[U.id], max: U.max, part: U.id, cost: UPGRADE.cost, have, maxed: max, can: !max && have >= UPGRADE.cost }]; }));
  },
  // buy the next level of upgrade name (an id, an alias, its name or its part's icon): spends UPGRADE.cost of its
  // part from the bag, saves it to whoever is playing's record and puts it on the mech. Refused (nothing spent)
  // when it's maxed or the bag is short; a refusal buzzes and shakes the card. The 🦾 buttons, keys and pad
  // and __rb.upgrade() all come here; it doesn't need the garage open.
  buy(name) {
    const U = upgradeOf(name);
    if (!U) return { ok: false, why: 'no such upgrade' };
    const g = this.rec(), lv = upLevels(g)[U.id], have = Game.bag[U.id] || 0;
    let res;
    if (lv >= U.max) res = { ok: false, why: 'maxed', id: U.id, level: lv };
    else if (have < UPGRADE.cost) res = { ok: false, why: 'not enough parts', id: U.id, level: lv, have, need: UPGRADE.cost };
    if (res) {
      if (!Game.manual) Sfx.buzz();
      this.flash(U.id, 'bad');
      return res;
    }
    Game.bag[U.id] = have - UPGRADE.cost; if (!Game.bag[U.id]) delete Game.bag[U.id];
    g.upgrades[U.id] = lv + 1;
    Facts.save();
    const tierUps = Body.tierCheck('buy');   // #43: before the mech is dressed, so a tier-up in play keeps its old look till the garage
    applyUpgrades();
    if (this.on) { this.dress(); this.cur = UPGRADES.indexOf(U); this.draw(); this.flash(U.id, 'got'); }
    if (!Game.manual) { Sfx.mendParts(); Sfx.tone(523, 0.12, 'square', 0.06, 784, 0.32); }
    return { ok: true, id: U.id, level: lv + 1, spent: UPGRADE.cost, left: Game.bag[U.id] || 0, tierUps };
  },
  // a card's shake (refused) or glow (bought); sel picks the element (a 🦾 card by default)
  flash(id, cls, sel = `.ucard[data-up="${id}"]`) {
    const el = this.on && $('garage').querySelector(sel); if (!el) return;   // (#89: the lift's spots too)
    el.classList.remove('bad', 'got'); void el.offsetWidth; el.classList.add(cls);
  },
  // ---- G3: squad upgrades. Every squadmate's two, in reading order (squadmate, then plating / job): what the
  // 🤖 tab's buttons are, and what ▲ ▼ step through
  squadOptions() { return Game.squad.flatMap((r) => SQUAD_UPS.map((U) => ({ id: r.id, up: U.id }))); },
  squadOffer(r) {
    return Object.fromEntries(SQUAD_UPS.map((U) => { const part = squadPart(r, U.id), lv = r.upg?.[U.id] || 0, have = Game.bag[part] || 0, max = lv >= SQUAD_UP.max;
      return [U.id, { level: lv, max: SQUAD_UP.max, part, cost: SQUAD_UP.cost, have, maxed: max, can: !max && have >= SQUAD_UP.cost }]; }));
  },
  // buy the next level of upgrade name ('plating' | 'job', or an alias: 'armour', 'boost', the part's id or icon) for
  // squadmate id (a squad robot's id, or the robot itself): spends SQUAD_UP.cost of its part from the bag and puts it
  // on that squadmate. Plating raises its energy (and its health by the same, as 🛡️ does on the mech); the job boost
  // makes its squad job stronger. Refused with nothing spent: 'no such squadmate' | 'no such upgrade' | 'maxed' |
  // 'not enough parts'. The 🤖 buttons, keys and pad and __rb.squadUpgrade() all come here.
  squadBuy(id, name) {
    const r = Game.squad.find((q) => q === id || q.id === id);
    if (!r) return { ok: false, why: 'no such squadmate' };
    // a part (its id or icon) names the upgrade it pays for: 🛡️ plating, this robot's own part its job boost
    const P = Object.keys(PARTS).find((k) => k === name || PARTS[k].icon === name);
    const U = P ? (P === 'armour' ? SQUAD_UPS[0] : P === SQUAD_JOB[r.type].part ? SQUAD_UPS[1] : null) : squadUpOf(name);
    if (!U) return { ok: false, why: 'no such upgrade' };
    r.upg ||= { plating: 0, job: 0 };
    const part = squadPart(r, U.id), lv = r.upg[U.id] || 0, have = Game.bag[part] || 0;
    let res;
    if (lv >= SQUAD_UP.max) res = { ok: false, why: 'maxed', id: r.id, up: U.id, level: lv };
    else if (have < SQUAD_UP.cost) res = { ok: false, why: 'not enough parts', id: r.id, up: U.id, level: lv, part, have, need: SQUAD_UP.cost };
    if (res) {
      if (!Game.manual) Sfx.buzz();
      this.flash(null, 'bad', `.sbuy[data-id="${r.id}"][data-up="${U.id}"]`);
      return res;
    }
    Game.bag[part] = have - SQUAD_UP.cost; if (!Game.bag[part]) delete Game.bag[part];
    r.upg[U.id] = lv + 1;
    // (#59: a powered-down squadmate stays at 0: the new energy goes on as hull damage, so its areas still add up to max)
    if (U.id === 'plating') { const max = squadEnergy(r), d = max - r.maxHealth; r.maxHealth = max; if (r.state === 'down') r.damage.hull += d; else r.health = clamp(r.health + d, 1, max); }
    if (this.on) { const i = this.squadOptions().findIndex((o) => o.id === r.id && o.up === U.id); if (i >= 0) this.scur = i; this.draw(); this.flash(null, 'got', `.scard[data-id="${r.id}"]`); }
    if (!Game.manual) { Sfx.mendParts(); Sfx.tone(523, 0.12, 'square', 0.06, 784, 0.32); }
    if (r.saved) Squad.sync();   // #58: a squadbot's upgrade saved
    return { ok: true, id: r.id, up: U.id, level: lv + 1, part, spent: SQUAD_UP.cost, left: Game.bag[part] || 0, effects: squadEffects(r) };
  },
  // ---- G3: paint. Whoever is playing's paint (the mech as built when they've none)
  paintNow() { const p = this.rec().paint; return p ? { ...p } : { body: PAINT.armour, trim: PAINT.trim, decal: 'none' }; },
  // change any of body / trim (palette colours: a hex from PALETTE or its index) and decal (an id, icon or index);
  // a value left out stays. Free, saved to whoever is playing's record, on the mech straight away. An unknown value
  // is refused and nothing changes.
  setPaint(o = {}) {
    const p = this.paintNow(), next = { ...p };
    for (const k of ['body', 'trim']) if (o[k] != null) { const c = paintColour(o[k]); if (!c) return { ok: false, why: 'not a palette colour', [k]: o[k], palette: PALETTE.slice() }; next[k] = c; }
    if (o.decal != null) { const D = decalOf(o.decal); if (!D) return { ok: false, why: 'no such decal', decal: o.decal, decals: DECALS.map((x) => x.id) }; next.decal = D.id; }
    this.rec().paint = next; Facts.save();
    const m = Game.humans[0]?.mech; if (m) paintMech(m.model, next);
    if (this.on) { this.dress(); this.draw(); }
    if (!Game.manual) Sfx.tone(880, 0.07, 'triangle', 0.06, 1320);
    return { ok: true, paint: { ...next } };
  },
  // ---- the HTML layer: tabs, the wall (or the 🔒), who's on the lift
  draw() {
    if (!this.on) return;
    this.jobWas = this.jobShown; this.jobShown = null;   // (#102: was the job's board in view before this draw)
    $('gTabs').innerHTML = GARAGE_TABS.map((T) => `<button class="gtab${T.id === this.tab ? ' on' : ''}${T.locked ? ' locked' : ''}" data-t="${T.id}" aria-label="${T.name}${T.locked ? ': coming soon' : ''}">${icon(T.ic)}<small>${T.name}</small>${T.locked ? `<i class="lk">${icon('lock')}</i>` : ''}</button>`).join('');
    const T = GARAGE_TABS.find((x) => x.id === this.tab);
    for (const c of ['trophies', 'mech', 'squad', 'paint', 'body']) $('gWall').classList.toggle(c, T.id === c);
    $('gWall').classList.toggle('build', T.id === 'body' && !!this.bp);   // #89: a blueprint open on the 🦿 tab
    if (T.locked) $('gWall').innerHTML = `<div class="glock" data-tab="${T.id}"><span class="big">${icon('lock')}</span><span class="ti">${icon(T.ic)}</span><b>coming soon</b></div>`;
    else if (T.id === 'mech') {
      // a card per upgrade: the part (3D), what a level does, pips, cost × part, the bag's count, the buy button
      const of = this.offer(), pad = padConnected();
      $('gWall').innerHTML = UPGRADES.map((U, i) => {
        const o = of[U.id], P = PARTS[U.id];
        const pips = Array.from({ length: U.max }, (_, k) => `<i class="${k < o.level ? 'on' : ''}"></i>`).join('');
        const btn = o.maxed ? `<button class="ubuy max" data-up="${U.id}" aria-label="${U.name}: all done">${icon('star')}</button>`
          : `<button class="ubuy${o.can ? '' : ' off'}" data-up="${U.id}" aria-label="Buy ${U.name}${o.can ? '' : ': need ' + o.cost + ' ' + U.id}">${icon('upgrade')}</button>`;
        const key = U.id === 'spring' && o.level ? `<span class="ukey">${pad ? icon('stick') + icon('down', { cls: 'dk' }) : 'C'}</span>` : '';   // the jump: C, or a stick pressed in
        return `<div class="ucard${i === this.cur ? ' cur' : ''}" data-up="${U.id}" data-level="${o.level}" data-can="${o.can ? 1 : 0}" data-maxed="${o.maxed ? 1 : 0}" style="--pc:${P.hex}" aria-label="${U.name}: level ${o.level} of ${U.max}">`
          + `<div class="tv"></div><b class="ufx">${icText(U.fxIc)}</b><span class="pips">${pips}</span>`
          + `<div class="ubot"><span class="ucost">${o.maxed ? '' : o.cost + '×' + icon(P.ic)}</span><span class="uhave${o.can || o.maxed ? '' : ' short'}">${icon('bag')}${o.have}</span>${key}${btn}</div></div>`;
      }).join('');
    } else if (T.id === 'squad') {
      // G3: a card per squadmate: its icon, name (in its glow colour) and energy; a row per upgrade (the part and
      // what a level does, pips, cost × part, the bag's count, ⬆️); and once it has any, 🏠 ➜ ⬆️✖ (sent home, they go)
      const opts = this.squadOptions(); this.scur = opts.length ? Math.min(this.scur, opts.length - 1) : 0;
      $('gWall').innerHTML = !Game.squad.length ? `<div class="glock sempty"><span class="big">${icon('squad')}</span><b>${icon('wrench')} ${icon('arrow')} ${icon('robot')}</b></div>`
        : Game.squad.map((r) => {
          const of = this.squadOffer(r), J = SQUAD_JOB[r.type], any = SQUAD_UPS.some((U) => of[U.id].level > 0);
          const rows = SQUAD_UPS.map((U) => {
            const o = of[U.id], P = PARTS[o.part], cur = opts[this.scur]?.id === r.id && opts[this.scur]?.up === U.id;
            const pips = Array.from({ length: o.max }, (_, k) => `<i class="${k < o.level ? 'on' : ''}"></i>`).join('');
            const fx = U.id === 'plating' ? '{energy}+25%' : J.fxIc;
            const btn = o.maxed ? `<button class="ubuy sbuy max" data-id="${r.id}" data-up="${U.id}" aria-label="${r.name} ${U.name}: all done">${icon('star')}</button>`
              : `<button class="ubuy sbuy${o.can ? '' : ' off'}" data-id="${r.id}" data-up="${U.id}" aria-label="Buy ${U.name} for ${r.name}${o.can ? '' : ': need ' + o.cost + ' ' + o.part}">${icon('upgrade')}</button>`;
            return `<div class="srow${cur ? ' cur' : ''}" data-id="${r.id}" data-up="${U.id}" data-level="${o.level}" style="--pc:${P.hex}" aria-label="${U.name}: level ${o.level} of ${o.max}">`
              + `<span class="spart">${icon(P.ic)}</span><b class="ufx">${icText(fx)}</b><span class="pips">${pips}</span>`
              + `<span class="ucost">${o.maxed ? '' : o.cost + '×' + icon(P.ic)}</span><span class="uhave${o.can || o.maxed ? '' : ' short'}">${icon('bag')}${o.have}</span>${btn}</div>`;
          }).join('');
          const dn = r.state === 'down';   // #59: powered down, its rescue clock running (it can be down on the clear screen)
          // I2: its energy now as a bar under its name (the HUD tag's: green, yellow under half, red under a quarter; empty while down)
          const f = dn ? 0 : clamp(r.health / r.maxHealth, 0, 1), bar = f > 0.5 ? 'var(--green)' : f > 0.25 ? 'var(--yellow)' : '#ff4d5e';
          return `<div class="scard${dn ? ' down' : ''}" data-id="${r.id}" style="--gc:${r.glowColor || ALLY.color}"><div class="shead" data-bar="${(f * 100).toFixed(1)}" style="--f:${(f * 100).toFixed(1)}%;--bc:${bar}"><span class="sic">${icon(ROBOT_TYPES[r.type].ic)}</span><b class="sname">${r.name}</b>`
            + (dn ? `<span class="sdown" aria-label="Powered down">${icon(r.downT > ROBOT.warnTime ? 'sleep' : 'warn')}</span>` : '')
            + `${any ? `<span class="swarn" aria-label="Sent home, its upgrades are lost">${icon('home')}${icon('arrow')}${icon('upgrade')}${icon('cross')}</span>` : ''}<span class="shp">${icon('energy')}${Math.round(dn ? 0 : r.health)} / ${r.maxHealth}</span>`
            + `</div>${rows}</div>`;
        }).join('');
    } else if (T.id === 'paint') {
      // G3: three rows: 🤖 body colour, ✨ trim colour, 🏷️ decal (each decal drawn as it will look, in the trim colour)
      const p = this.paintNow();
      const row = (i, id, ic, name, inner) => `<div class="prow${i === this.prow ? ' cur' : ''}" data-row="${id}"><span class="plab">${icon(ic)}<small>${name}</small></span><div class="psw">${inner}</div></div>`;
      const sw = (id) => PALETTE.map((c, k) => `<button class="swatch${p[id] === c ? ' on' : ''}" data-row="${id}" data-v="${k}" style="--sc:${c}" aria-label="${id} colour ${k + 1}"></button>`).join('');
      // I2: each decal's swatch is its icon (the mech on the lift shows it in the trim colour)
      // (#82: tinted in the trim colour, as a preview; no decal stays as drawn)
      const dec = DECALS.map((D) => { const t = D.id !== 'none';
        return `<button class="decal${p.decal === D.id ? ' on' : ''}${t ? ' tint' : ''}" data-row="decal" data-v="${D.id}" aria-label="${D.name}" style="--tc:${p.trim}">${icon(D.ic)}${t ? `<i class="dtint" style="--m:${iconURL(D.ic)}"></i>` : ''}</button>`; }).join('');
      // (I2: body is a roller and trim a brush: 🤖 is the squad's and ✨ chrome's)
      // #72: the plating row: a swatch per metal in its own colour and icon (the one shown ringed; one not earned yet dark, with
      // 🔒 and its milestone, ⭐N), then the energy the best one gives ({energy}+N); and the 👑's switch (🔒 ⭐45 till earned)
      const MS = this.metalStatus();
      const met = METALS.map((M) => { const got = MS.earned.includes(M.id);
        return `<button class="metal${got ? '' : ' locked'}${MS.shown === M.id ? ' on' : ''}" data-row="plating" data-v="${M.id}" style="--mc:${M.col}" aria-label="${M.name}${got ? '' : `: ${M.at} facts mastered${M.shapes ? ' and every leg shape' : ''}`}">${icon(M.ic)}`
          + `${got ? '' : `<i class="mlk">${icon('lock')}</i><b class="mat">${icon('star')}${M.at}</b>`}</button>`; }).join('')
        + `<b class="pbonus" aria-label="energy plus ${MS.bonus}">${icText(`{energy}+${MS.bonus}`)}</b>`;
      const C = MS.crown, crw = `<button class="crownsw${C.got ? '' : ' locked'}${C.on ? ' on' : ''}" data-row="crown" role="switch" aria-checked="${C.on}" aria-label="Gold crown${C.got ? (C.on ? ': on' : ': off') : ': 45 facts mastered'}">`
        + `${icon('crown')}${C.got ? `<span class="ctog"><i class="${C.on ? '' : 'on'}">${icon('cross')}</i><i class="${C.on ? 'on' : ''}">${icon('check')}</i></span>` : `<i class="mlk">${icon('lock')}</i><b class="mat">${icon('star')}${advOf('gold').at}</b>`}</button>`;
      $('gWall').innerHTML = row(0, 'body', 'roller', 'Body', sw('body')) + row(1, 'trim', 'brush', 'Trim', sw('trim')) + row(2, 'decal', 'tag', 'Decal', dec)
        + row(3, 'plating', 'sparkle', 'Plating', met) + row(4, 'crown', 'crown', 'Crown', crw);
    } else if (T.id === 'body' && this.bp) {
      $('gWall').innerHTML = this.drawBuild();   // #89: the open blueprint
    } else if (T.id === 'body') {
      // B1: a row per section: its icon, its tier as 0–4 pips (lit by upgrades in its part colour, by mastery in yellow),
      // the tier's name, and what raises it (its upgrades' part icons, and 🔢 for facts mastered, with the bonus it gives)
      const B = Body.status();
      // B2: first the legs row: a card per leg shape, its piece in 3D, its trade-off as icons (green better, red worse),
      // ✔ on the one equipped, and a 🔒 with how far its part count has got until it's unlocked. A tap equips it.
      // #42: then a row each for the torso's and the arms' shapes, stacked under the legs', each with its section's icon at
      // its left (lit while the keys / pad pick is in that row); their cards are the legs' kind of card
      const L = Shapes.status(), pick = this.bodyOpts()[this.lcur], psec = this.bodySec();
      const lock = (br) => `<span class="lbp">${Object.keys(br.need).map((p) => `<i class="${br.parts[p] >= br.need[p] ? 'full' : ''}">${icon(PARTS[p].ic)}<b>${br.parts[p]}/${br.need[p]}</b></i>`).join('')}</span>`
        + `<span class="lpips">${Array.from({ length: br.steps }, (_, k) => `<i class="${k < br.step ? 'on' : ''}"></i>`).join('')}</span>`;
      const chips = (list) => list.map(([ic, up, t]) => `<i class="${up ? 'up' : 'dn'}">${icon(ic)}<b>${t}</b></i>`).join('');
      const secCards = (sec) => BODY_SHAPES[sec].map((S) => {
        const o = L[sec][S.id], on = L.equipped[sec] === S.id, br = o.build, key = sec + ':' + S.id;
        return `<button class="lcard${on ? ' on' : ''}${pick === key ? ' cur' : ''}${o.unlocked ? '' : ' locked bp'}" data-sec="${sec}" data-shape="${S.id}" style="--pc:${S.part ? PARTS[S.part].hex : '#ffd83d'}"`
          + ` aria-label="${S.name}${o.unlocked ? (on ? ': on' : '') : `: blueprint, ${br.step} of ${br.steps} steps done`}"><div class="tv"></div><span class="lic">${icon(S.ic)}</span>`
          + `${on ? `<span class="lon">${icon('check')}</span>` : ''}${o.unlocked ? '' : lock(br)}<span class="lfx">${chips(this.secFx(sec, S))}</span></button>`;
      }).join('');
      const legCards = LEG_SHAPES.map((S) => {
        const o = L.offer[S.id], on = L.equipped.legs === S.id;
        // (#91: the Spider on 6 legs shows the Mk II's trade-off on top of its own)
        const six = S.id === 'spider' && L.mk2.on, fx = this.legFx(six ? { ...S, energy: (S.energy || 0) + SPIDER_MK2.energy, accel: r3((S.accel ?? 1) * SPIDER_MK2.accel) } : S)
          .map(([ic, up, t]) => `<i class="${up ? 'up' : 'dn'}">${icon(ic)}<b>${t}</b></i>`).join('');
        // #91: once the Spider is built its card carries the Mk II chip: the Mk II's blueprint (dashed, its steps as pips) till
        // it's built, then the switch between 4 and 6 legs (the one on lit)
        const M = L.mk2, mb = M.build, mk2 = S.id !== 'spider' || !o.unlocked ? ''
          : M.built ? `<span class="lmk2 tog${pick === 'mk2' ? ' cur' : ''}" role="switch" aria-checked="${M.on}" aria-label="Spider legs: ${M.legs}, switch to ${M.on ? 4 : 6}"><i class="${M.on ? '' : 'on'}">4</i><i class="${M.on ? 'on' : ''}">6</i></span>`
          : `<span class="lmk2 bp${pick === 'mk2' ? ' cur' : ''}" role="button" aria-label="Spider Mk II blueprint, 6 legs: ${mb.step} of ${mb.steps} steps done">${icon('spider')}<b>6</b><span class="mpips">${Array.from({ length: mb.steps }, (_, k) => `<i class="${k < mb.step ? 'on' : ''}"></i>`).join('')}</span></span>`;
        // #89: a shape not built yet is a blueprint: its parts (icon, in / needed) and its steps as pips (lit once done)
        // (#90: every leg shape has its recipe now, so none shows "soon" any more)
        const br = o.build;
        const lock = o.unlocked ? ''
          : `<span class="lbp">${Object.keys(br.need).map((p) => `<i class="${br.parts[p] >= br.need[p] ? 'full' : ''}">${icon(PARTS[p].ic)}<b>${br.parts[p]}/${br.need[p]}</b></i>`).join('')}</span>`
            + `<span class="lpips">${Array.from({ length: br.steps }, (_, k) => `<i class="${k < br.step ? 'on' : ''}"></i>`).join('')}</span>`;
        return `<button class="lcard${on ? ' on' : ''}${pick === S.id ? ' cur' : ''}${o.unlocked ? '' : ' locked bp'}" data-sec="legs" data-shape="${S.id}"${six ? ' data-legs="6"' : ''} style="--pc:${S.part ? PARTS[S.part].hex : '#ffd83d'}"`
          + ` aria-label="${S.name}${six ? ' Mk II' : ''}${o.unlocked ? (on ? ': on' : '') : `: blueprint, ${br.step} of ${br.steps} steps done`}"><div class="tv"></div><span class="lic">${icon(S.ic)}</span>`
          + `${on ? `<span class="lon">${icon('check')}</span>` : ''}${lock}${mk2}<span class="lfx">${fx}</span></button>`;
      }).join('');
      // (every row has the legs' four columns, so a torso or arms card is a leg card's size and ▲ ▼ keep to a column)
      const rows = ['legs', 'torso', 'arms'].map((k) => { const Q = BODY_SECTIONS.find((q) => q.id === k);
        return `<div class="lrow" data-sec="${k}" style="--n:${LEG_SHAPES.length}"><div class="llab${k === psec ? ' on' : ''}" style="--pc:${Q.hex}" role="img" aria-label="${Q.name}">${icon(Q.ic)}<small>${Q.name}</small></div>`
          + `${k === 'legs' ? legCards : secCards(k)}</div>`; }).join('');
      // #43: each row's hint is what lifts it next: + how many more upgrade levels, with the parts that give them, and / or the
      // facts milestone (🔢 18) that raises every section; ⭐ at tier 4 (Body.next)
      const NX = Body.next();
      $('gWall').innerHTML = rows + BODY_SECTIONS.map((S) => {
        const t = B.tiers[S.id], up = B.preview != null ? t : Math.min(B.points[S.id], t);   // (a previewTier forces the tier: no mastery pips)
        const pips = Array.from({ length: BODY.max }, (_, k) => `<i class="${k < up ? 'on' : k < t ? 'on bonus' : ''}"></i>`).join('');
        const n = NX[S.id], parts = [];
        if (n.levels) parts.push(`<span class="bup" aria-label="${n.levels} more ${n.ups.join(' or ')} level${n.levels > 1 ? 's' : ''}"><b>+${n.levels}</b>${n.ups.map((id) => icon(PARTS[id].ic)).join('')}</span>`);
        if (n.facts) parts.push(`<span class="bfacts" aria-label="${n.facts} facts mastered"><b>${n.facts}</b>${icon('math')}</span>`);
        // (Guest earns no facts milestones: a section whose upgrades are all in shows 🔒, nothing more lifts it for Guest)
        const hint = n.star ? `<span class="bstar" aria-label="top tier">${icon('star')}</span>` : parts.length ? parts.join('<i class="bor">/</i>') : `<span class="block" aria-label="nothing more lifts it">${icon('lock')}</span>`;
        return `<div class="brow" data-sec="${S.id}" data-tier="${t}" data-levels="${n.levels ?? ''}" data-facts="${n.facts ?? ''}" data-star="${n.star ? 1 : 0}" style="--pc:${S.hex}" aria-label="${S.name}: tier ${t} of ${BODY.max}, ${BODY.names[t]}">`
          + `<span class="plab">${icon(S.ic)}<small>${S.name}</small></span><span class="pips">${pips}</span><b class="bname">${BODY.names[t]}</b>`
          + `<span class="braise">${hint}</span></div>`;
      }).join('');
    } else {
      const tr = this.trophies(), bossesHeld = this.bosses();
      $('gWall').innerHTML = Object.keys(PARTS).map((id) => {
        const P = PARTS[id], t = tr[id];
        const icons = (t.found ? Object.entries(t.from).sort((a, b) => b[1] - a[1]).map(([s]) => sourceIc(s)) : this.carriers(id).map(sourceIc)).map((n) => icon(n));
        // #122: a boss's rare part wears its trophy once the boss is beaten and fixed (the 🏆 on a gold disc, top right)
        const boss = Object.keys(ROBOT_TYPES).find((k) => ROBOT_TYPES[k].rare === id), won = boss && bossesHeld[boss] ? boss : '';
        return `<div class="tslot ${t.found ? 'got' : 'none'}${won ? ' won' : ''}" data-part="${id}" data-found="${t.found ? 1 : 0}" data-n="${t.count}" data-boss="${won}" style="--pc:${P.hex}" aria-label="${id}: ${t.found ? t.count : 'not found yet'}${won ? ', trophy' : ''}">`
          + `<div class="tv"></div><span class="tf">${icons.join('')}</span>${won ? `<span class="tboss">${icon('trophy')}</span>` : ''}<b class="tn">${t.found ? '×' + t.count : icon('question')}</b></div>`;
      }).join('') + this.advShelf();
    }
    const P = Game.pilot, C = Game.child, who = $('gWho');
    who.style.setProperty('--c', P?.hex || '#fff'); who.innerHTML = (C ? icon(C.ic) : '') + (P?.name ?? '');   // (I2: the child's icon, not their emoji)
    this.drawSpots();   // #89: the glowing spots over the frame on the lift (none unless a blueprint is on a parts step)
    if (this.lreveal && T.id === 'body' && !this.bp) this.reveal();   // #42: the keys / pad pick (or the card just built) in view
    this.lreveal = false;
  },
  // B2: a leg shape's trade-off against the walker, as [icon name, better?, how much]: energy, speed (top speed), accel (how
  // fast it gets going, I2), swap (leg turn), jump, boot (kick), smash (walking damage) and knock (the knock-back it takes,
  // I2: less is better)
  // #42: a torso's or an arm set's the same way: energy, swap (torso swing), speed (top speed); punch (its damage), knock
  // (its knock-back: more is better here), aim (the cannon's range), gun (its rounds' speed), timer (the cannon's and the 🧲
  // pod's recharge)
  secFx(sec, S) {
    if (sec === 'legs') return this.legFx(S);
    const out = [], pct = (v) => (v > 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%', times = (v) => '×' + v;
    if (S.energy) out.push(['energy', S.energy > 0, (S.energy > 0 ? '+' : '−') + Math.abs(S.energy)]);
    for (const [k, ic, f] of [['torsoTurn', 'swap', times], ['topSpeed', 'speed', pct], ['punch', 'punch', pct], ['punchPush', 'knock', times], ['gunRange', 'aim', pct], ['roundSpeed', 'gun', pct]])
      if (S[k] != null && S[k] !== 1) out.push([ic, S[k] > 1, f(S[k])]);
    const rc = Object.values(S.recharge || {}).find((v) => v !== 1);
    if (rc) out.push(['timer', rc > 1, pct(rc)]);
    return out;
  },
  legFx(S) {
    const out = [], pct = (v) => (v > 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%', times = (v) => '×' + v;
    if (S.energy) out.push(['energy', S.energy > 0, (S.energy > 0 ? '+' : '−') + Math.abs(S.energy)]);
    for (const [k, ic, f] of [['topSpeed', 'speed', pct], ['accel', 'accel', pct], ['legTurn', 'swap', times], ['jump', 'jump', pct], ['kick', 'boot', pct], ['walkDamage', 'smash', times], ['push', 'knock', times]])
      if (S[k] != null && S[k] !== 1) out.push([ic, k === 'push' ? S[k] < 1 : S[k] > 1, f(S[k])]);
    return out;
  },
  // G4: the advanced shelf under the trophies: a slot per advanced part, lit once unlocked (its icon and what it does),
  // an outline till then with its milestone (⭐9, "9 facts mastered"); the next one to earn shows how far there is to go
  advShelf() {
    const A = this.advStatus(), cheer = this.cheering || [];
    return `<div class="ashelf">${A.parts.map((p) => {
      const D = advOf(p.id), next = A.next?.id === p.id && !A.guest;
      const foot = p.got ? `<b class="afx">${icText(D.fxIc)}</b>`
        : `<b class="amile">${icon('star')}${p.at}</b><small class="awords">${p.at} facts mastered</small>${next ? `<span class="abar"><i style="width:${Math.round(100 * Math.min(1, A.mastered / p.at))}%"></i></span>` : ''}`;
      return `<div class="aslot ${p.got ? 'got' : 'none'}${next ? ' next' : ''}${cheer.includes(p.id) ? ' new' : ''}" data-adv="${p.id}" data-got="${p.got ? 1 : 0}" data-at="${p.at}" style="--pc:${D.hex}" aria-label="${D.name}: ${p.got ? 'unlocked' : p.at + ' facts mastered'}">`
        + `<div class="tv"></div><span class="aic">${icon(D.ic)}</span>${foot}</div>`;
    }).join('')}</div>`;
  },
  // what the open wall shows, read back from the page: per part, found, the count and icons shown, and what
  // the 3D drew in its box last frame ('piece' or 'outline'); lock = the 🔒 tab showing instead.
  // I2: every field read from the page gives icon names, not emoji: a field that is only an icon is its name, a count is a
  // number, and a field mixing icons and text reads as the tables' fxIc strings do, each icon a {name} (icRead)
  dom() {
    if (!this.on) return null;
    const W = $('gWall'), lock = W.querySelector('.glock');
    const ic = (el) => el?.querySelector('svg.ic')?.dataset.icon ?? null, num = (el) => (el ? +(el.textContent.match(/-?\d+/)?.[0] ?? NaN) : null);
    const slots = Object.fromEntries([...W.querySelectorAll('.tslot')].map((el) => { const tn = el.querySelector('.tn');
      return [el.dataset.part, { found: el.dataset.found === '1', n: +el.dataset.n, count: ic(tn) ?? num(tn), icons: [...el.querySelectorAll('.tf svg.ic')].map((s) => s.dataset.icon), drawn: this.drawn[el.dataset.part] ?? null,
        boss: el.dataset.boss || null, trophyIcon: ic(el.querySelector('.tboss')) }]; }));   // (#122: the boss trophy it wears)
    // G2: the 🦾 cards as shown: level (pips lit), cost, bag count, the button's state ('buy' | 'off' greyed | 'max'),
    // picked = the keys / pad pick, drawn = the 3D piece in its box last frame
    const cards = Object.fromEntries([...W.querySelectorAll('.ucard')].map((el) => { const b = el.querySelector('.ubuy');
      return [el.dataset.up, { pips: el.querySelectorAll('.pips i.on').length, of: el.querySelectorAll('.pips i').length, cost: icRead(el.querySelector('.ucost')), have: num(el.querySelector('.uhave')),
        short: el.querySelector('.uhave').classList.contains('short'), button: b.classList.contains('max') ? 'max' : b.classList.contains('off') ? 'off' : 'buy', buttonIcon: ic(b), fx: icRead(el.querySelector('.ufx')),
        key: el.querySelector('.ukey') ? icRead(el.querySelector('.ukey')) : null, picked: el.classList.contains('cur'), drawn: this.drawn['up:' + el.dataset.up] ?? null }]; }));
    // G3: the 🤖 cards as shown (per squadmate: name, energy shown, the 🏠 warning, and per upgrade the same as a 🦾
    // card's), and the 🎨 rows (the colour / decal lit in each, how many swatches, the row picked)
    const rowOf = (el) => { const b = el.querySelector('.ubuy'); return { pips: el.querySelectorAll('.pips i.on').length, of: el.querySelectorAll('.pips i').length, fx: icRead(el.querySelector('.ufx')), part: ic(el.querySelector('.spart')),
      cost: icRead(el.querySelector('.ucost')), have: num(el.querySelector('.uhave')), short: el.querySelector('.uhave').classList.contains('short'),
      button: b.classList.contains('max') ? 'max' : b.classList.contains('off') ? 'off' : 'buy', buttonIcon: ic(b), picked: el.classList.contains('cur') }; };
    // (#59 / I2: bar = its energy bar's fill, 0–100; downIcon = 'sleep' | 'warn' while it's powered down)
    const squad = [...W.querySelectorAll('.scard')].map((el) => ({ id: +el.dataset.id, icon: ic(el.querySelector('.sic')), name: el.querySelector('.sname').textContent, hp: num(el.querySelector('.shp')), hpMax: +(el.querySelector('.shp').textContent.match(/\/\s*(\d+)/)?.[1] ?? NaN), hpIcon: ic(el.querySelector('.shp')),
      bar: +el.querySelector('.shead').dataset.bar, down: el.classList.contains('down'), downIcon: ic(el.querySelector('.sdown')),
      warn: el.querySelector('.swarn') ? icRead(el.querySelector('.swarn')) : null, rows: Object.fromEntries([...el.querySelectorAll('.srow')].map((r) => [r.dataset.up, rowOf(r)])) }));
    const prows = [...W.querySelectorAll('.prow')];
    // (I2: icon = the row's own icon; icons = each decal swatch's icon, which were pictures (imgs) on main)
    // (#72: the plating row: on = the metal shown, n = its swatches, icons = each one's icon, locked = the ones not earned (with
    // their milestones, mile), bonus = the energy shown; the crown row: on = the switch on, locked, its icon)
    const paint = prows.length ? Object.fromEntries(prows.map((el) => { const row = el.dataset.row, on = el.querySelector(row === 'crown' ? '.crownsw.on' : '.on');
      if (row === 'plating') return [row, { on: on?.dataset.v ?? null, n: el.querySelectorAll('.metal').length, picked: el.classList.contains('cur'), icon: ic(el.querySelector('.plab')),
        icons: [...el.querySelectorAll('.metal > svg.ic')].map((s) => s.dataset.icon), locked: [...el.querySelectorAll('.metal.locked')].map((b) => b.dataset.v),
        mile: Object.fromEntries([...el.querySelectorAll('.metal.locked')].map((b) => [b.dataset.v, icRead(b.querySelector('.mat'))])), bonus: icRead(el.querySelector('.pbonus')) }];
      if (row === 'crown') { const b = el.querySelector('.crownsw'); return [row, { on: !!on, locked: b.classList.contains('locked'), picked: el.classList.contains('cur'), icon: ic(el.querySelector('.plab')), mile: b.querySelector('.mat') ? icRead(b.querySelector('.mat')) : null }]; }
      return [row, { on: on ? (row === 'decal' ? on.dataset.v : PALETTE[+on.dataset.v]) : null, n: el.querySelectorAll('.swatch, .decal').length, picked: el.classList.contains('cur'),
        icon: ic(el.querySelector('.plab')), icons: [...el.querySelectorAll('.decal svg.ic')].map((s) => s.dataset.icon) }]; })) : null;
    // G4: the advanced shelf as shown: per part, unlocked, the milestone and words shown on an outline (null once lit),
    // what it does (lit), next = the one to earn next (its progress bar's fill), new = glowing for the cheer, drawn = the 3D
    const advanced = Object.fromEntries([...W.querySelectorAll('.aslot')].map((el) => [el.dataset.adv, { got: el.dataset.got === '1', at: +el.dataset.at,
      mile: el.querySelector('.amile') ? icRead(el.querySelector('.amile')) : null, words: el.querySelector('.awords')?.textContent ?? null, fx: el.querySelector('.afx') ? icRead(el.querySelector('.afx')) : null,
      icon: ic(el.querySelector('.aic')), next: el.classList.contains('next'), bar: el.querySelector('.abar i')?.style.width ?? null, new: el.classList.contains('new'), drawn: this.drawn['adv:' + el.dataset.adv] ?? null }]));
    // B1: the 🦿 rows as shown: tier (pips lit), how many pips, how many lit by mastery, the name and the raising icons
    const brows = [...W.querySelectorAll('.brow')];
    // #43: hint = the row's next-tier hint as shown: levels (the + number) and the part icons beside it, facts (the milestone's
    // number) and its icon, star (⭐ at tier 4), and the whole of it as text (raise, as before)
    const hintOf = (el) => { const up = el.querySelector('.bup'), fa = el.querySelector('.bfacts');
      return { levels: up ? num(up.querySelector('b')) : null, ups: up ? [...up.querySelectorAll('svg.ic')].map((x) => x.dataset.icon) : null, facts: fa ? num(fa.querySelector('b')) : null, factsIcon: ic(fa),
        star: !!el.querySelector('.bstar'), lock: !!el.querySelector('.block'), text: icRead(el.querySelector('.braise')) }; };
    let body = brows.length ? Object.fromEntries(brows.map((el) => [el.dataset.sec, { tier: +el.dataset.tier, pips: el.querySelectorAll('.pips i.on').length, of: el.querySelectorAll('.pips i').length,
      bonus: el.querySelectorAll('.pips i.bonus').length, name: el.querySelector('.bname').textContent, icon: ic(el.querySelector('.plab')), raise: icRead(el.querySelector('.braise')), hint: hintOf(el) }])) : null;
    // B2: the 🦿 leg cards as shown: equipped (✔), locked and the 🔒's progress, picked by keys / pad, the trade-off chips
    // (up / dn and their text), and drawn = the 3D piece in its box last frame ('piece', 'outline' while locked)
    // (#42: the legs' cards only: the torso's and the arms' are in torso / arms, below)
    const lcards = [...W.querySelectorAll('.lrow[data-sec="legs"] .lcard')];
    const legs = lcards.length ? Object.fromEntries(lcards.map((el) => [el.dataset.shape, { on: el.classList.contains('on'), tick: !!el.querySelector('.lon'), tickIcon: ic(el.querySelector('.lon')), locked: el.classList.contains('locked'),
      lock: el.querySelector('.llock') ? icRead(el.querySelector('.llock')) : null, picked: el.classList.contains('cur'), icon: ic(el.querySelector('.lic')),
      fx: [...el.querySelectorAll('.lfx i')].map((i) => i.className + ' ' + icRead(i)), drawn: this.drawn['legs:' + el.dataset.shape] ?? null,
      // #89: a blueprint card: its parts as shown ('{spring}0/4{motor}0/2...'), its step pips (lit, of); soon is false since #90
      blueprint: el.classList.contains('bp'), soon: el.classList.contains('soon'), parts: el.querySelector('.lbp') ? icRead(el.querySelector('.lbp')) : null,
      pips: el.querySelector('.lpips') ? [el.querySelectorAll('.lpips i.on').length, el.querySelectorAll('.lpips i').length] : null,
      // #91: the Spider's Mk II chip as shown: 'blueprint' (its pips lit, of) or 'switch' (legs = the one lit), picked by keys / pad
      legs: el.dataset.legs ? +el.dataset.legs : null, mk2: (() => { const m = el.querySelector('.lmk2'); if (!m) return null;
        return { kind: m.classList.contains('tog') ? 'switch' : 'blueprint', legs: m.classList.contains('tog') ? +(m.querySelector('i.on')?.textContent ?? 0) : null,
          pips: m.querySelector('.mpips') ? [m.querySelectorAll('.mpips i.on').length, m.querySelectorAll('.mpips i').length] : null, picked: m.classList.contains('cur'), icon: ic(m) }; })() }])) : null;
    // #89: the open blueprint as shown: its steps (lit, of, the current one), the part chips (in / needed and the bag's count
    // as shown, picked, the keys / pad cursor, full, none in the bag), the spots over the lift (in, next, glowing, where on the
    // lift box, shown), the job's plugs and ports (their tags, in, picked, cursor, the miss shown) and frame = what the 3D drew
    const bw = W.classList.contains('build'), num2 = (el) => (el ? (el.textContent.match(/(\d+)\/(\d+)/) || []).slice(1).map(Number) : null);
    const build = !bw ? null : { shape: this.bp, steps: [W.querySelectorAll('.bsteps i.on').length, W.querySelectorAll('.bsteps i').length], step: +(W.querySelector('.bsteps i.cur')?.dataset.k ?? -1),
      stepIcons: [...W.querySelectorAll('.bsteps i')].map((i) => ic(i)), done: !!W.querySelector('.bdone'), hint: W.querySelector('.bhint') ? icRead(W.querySelector('.bhint')) : null,
      parts: Object.fromEntries([...W.querySelectorAll('.bpart')].map((el) => { const [n, v] = num2(el.querySelector('.bin')); return [el.dataset.part, { in: n, need: v, bag: num(el.querySelector('.bbag')), picked: el.classList.contains('pick'),
        cur: el.classList.contains('cur'), full: el.classList.contains('full'), empty: el.classList.contains('empty') }]; })),
      spots: [...$('gSpots').children].map((el) => ({ spot: el.dataset.part + ':' + el.dataset.k, in: el.classList.contains('in'), next: el.classList.contains('next'), glow: el.classList.contains('glow'),
        x: parseFloat(el.style.left) || null, y: parseFloat(el.style.top) || null, shown: el.style.visibility !== 'hidden' })),
      job: W.querySelector('.bjob') ? { job: W.querySelector('.bjob').dataset.job, math: W.querySelector('.bjob').classList.contains('math'),
        plugs: [...W.querySelectorAll('.bplug')].map((el) => ({ tag: el.querySelector('.fact')?.textContent ?? el.querySelector('.wsh')?.style.getPropertyValue('--wc') ?? null, stiff: el.querySelectorAll('.stiff:not(.fast) i.on').length || null,
          in: el.classList.contains('in'), picked: el.classList.contains('pick'), cur: el.classList.contains('cur'), miss: ic(el.querySelector('.bmiss')),
          leg: el.dataset.leg ?? null, load: el.dataset.load != null ? +el.dataset.load : null })),   // (#90: a Spider leg as shown, a leg motor's load)
        ports: [...W.querySelectorAll('.bport')].map((el) => ({ tag: el.querySelector('.ans')?.textContent ?? el.querySelector('.wsh')?.style.getPropertyValue('--wc') ?? null, pad: el.classList.contains('pad'), height: el.style.getPropertyValue('--h') ? +el.style.getPropertyValue('--h') : null,
          in: el.classList.contains('in'), cur: el.classList.contains('cur'), leg: el.dataset.leg ?? null,   // (#90: the leg stepping; a battery's load and half)
          tags: [...el.querySelectorAll('.ans')].map((a) => a.textContent), lit: [...el.querySelectorAll('.lg4 i')].map((i) => i.className).join(','),   // (#91: the tripod's two answers; its legs as drawn)
          load: el.dataset.sum != null ? +el.dataset.sum : null, target: el.dataset.target != null ? +el.dataset.target : null })) } : null,
      frame: this.drawn.frame ?? null };
    // #42: the torso's and the arms' rows of cards as shown (all three rows show at once), each card as a leg card reads
    // (on, tick, locked, picked, icon, fx chips, drawn, blueprint, parts, pips); rows = the rows top to bottom (section, its
    // icon, lit = the keys / pad pick is in it, its cards in order, seen = all of it inside the wall now, which scrolls);
    // section = the row the pick is in
    const secCards = (k) => { const els = [...W.querySelectorAll(`.lrow[data-sec="${k}"] .lcard`)]; return els.length ? Object.fromEntries(els.map((el) => [el.dataset.shape, { on: el.classList.contains('on'), tick: !!el.querySelector('.lon'),
      locked: el.classList.contains('locked'), picked: el.classList.contains('cur'), icon: ic(el.querySelector('.lic')), fx: [...el.querySelectorAll('.lfx i')].map((i) => i.className + ' ' + icRead(i)),
      drawn: this.drawn[k + ':' + el.dataset.shape] ?? null, blueprint: el.classList.contains('bp'), parts: el.querySelector('.lbp') ? icRead(el.querySelector('.lbp')) : null,
      pips: el.querySelector('.lpips') ? [el.querySelectorAll('.lpips i.on').length, el.querySelectorAll('.lpips i').length] : null }])) : null; };
    const lrows = [...W.querySelectorAll('.lrow')], wr = W.getBoundingClientRect();
    const rows = lrows.length ? lrows.map((el) => { const b = el.getBoundingClientRect(), l = el.querySelector('.llab');
      return { sec: el.dataset.sec, icon: ic(l), on: l.classList.contains('on'), cards: [...el.querySelectorAll('.lcard')].map((c) => c.dataset.shape), seen: b.top >= wr.top - 1 && b.bottom <= wr.bottom + 1 }; }) : null;
    const section = lrows.length ? this.bodySec() : null;
    // #43: the 🦿 tab in one place, alongside the section rows above: cards = every card (legs, torso, arms) as read above,
    // keyed 'legs:<id>' / 'torso:<id>' / 'arms:<id>'; lift = what the lift shows ('mech', or 'frame': an open blueprint's
    // shape as a dark ghost, filling in), the shape on it, its ghost / lit meshes and the blueprint's 🔒 progress (steps lit,
    // of; parts in / needed); tierUp = the lift's tier-up banner as shown (each section's icon, its new tier, pips lit and
    // new) and whether it has flipped to the new look yet
    if (this.tab === 'body') {
      body ||= {};   // (an open blueprint: no section rows, but its cards and the lift)
      const cards = {}; for (const k of ['legs', 'torso', 'arms']) { const c = k === 'legs' ? legs : secCards(k); for (const [id, v] of Object.entries(c || {})) cards[k + ':' + id] = v; }
      const fr = this.drawn.frame, eq = Shapes.rec(), bpb = this.bp ? Builds.brief(this.bp) : null;
      body.cards = cards;
      body.lift = { shows: this.drawn.lift ?? null, shape: this.bp ?? { legs: eq.legs + (eq.legs === 'spider' ? ':' + eq.spiderLegs : ''), torso: eq.torso, arms: eq.arms },
        ghost: fr ? fr.meshes.ghost : 0, lit: fr ? fr.meshes.lit : null, progress: bpb ? { steps: [bpb.step, bpb.steps], parts: Object.fromEntries(Object.keys(bpb.need).map((p) => [p, [bpb.parts[p], bpb.need[p]]])) } : null };
    }
    const tb = $('gTier');
    const tierUp = tb.classList.contains('on') ? { flipped: tb.classList.contains('flipped'), sections: [...tb.querySelectorAll('.tban .tu')].map((t) => ({ sec: t.dataset.sec, from: +t.dataset.from, tier: +t.dataset.tier,
        icon: ic(t), pips: t.querySelectorAll('.tp i.on').length, fresh: t.querySelectorAll('.tp i.new').length })), sparkles: [...tb.querySelectorAll('.tsp')].filter((x) => x.style.visibility !== 'hidden').map((x) => x.dataset.sec) } : null;
    if (body) body.tierUp = tierUp;
    const ch = $('gCheer'), em = W.querySelector('.sempty');
    return { tab: this.tab, body, tierUp, legs, torso: secCards('torso'), arms: secCards('arms'), section, rows, scroll: lrows.length ? { top: Math.round(W.scrollTop), max: W.scrollHeight - W.clientHeight } : null, build, lock: lock ? { tab: lock.dataset.tab, text: icRead(lock) } : null, slots, cards, squad, advanced, cheer: ch.classList.contains('on') ? icRead(ch.querySelector('.gch')) : null,
      empty: !!em, emptyText: em ? icRead(em) : null, paint, lift: this.drawn.lift ?? null, who: icRead($('gWho')),
      // (I2: each tab as { id, icon, on, locked }; it was 'id', 'id*' for the open one, with a 🔒 after a locked one)
      tabs: [...$('gTabs').children].map((b) => ({ id: b.dataset.t, icon: ic(b), on: b.classList.contains('on'), locked: b.classList.contains('locked') })) };
  },
  status() {
    const tr = this.trophies();
    return { on: this.on, from: this.from, tab: this.tab, tabs: GARAGE_TABS.map((T) => ({ id: T.id, locked: !!T.locked })), paused: Game.paused,
      trophies: tr, found: Object.values(tr).filter((t) => t.found).length, types: Object.keys(PARTS).length, bosses: this.bosses(),   // (#122: the boss trophies)
      // G2: upgrade levels, and per upgrade what buying its next level needs (cost, have in the bag, can, maxed)
      upgrades: this.levels(), offer: this.offer(), cur: UPGRADES[this.cur].id,
      // G3: per squadmate its upgrades, what the next level of each needs, and what they do; the 🤖 pick; paint
      squad: Game.squad.map((r) => ({ id: r.id, type: r.type, name: r.name, upgrades: { plating: r.upg?.plating || 0, job: r.upg?.job || 0 }, offer: this.squadOffer(r), effects: squadEffects(r) })),
      scur: this.squadOptions()[this.scur] ?? null, paint: this.paintNow(), prow: PAINT_ROWS[this.prow], plating: this.metalStatus(),   // (#72: the metals)
      // #89: the blueprint open in the 🦿 tab (null: the cards), the part picked, the plug picked (-1 none), the build being cheered
      blueprint: { open: this.bp, pick: this.bpick, plug: this.bsel, cur: this.bp ? this.buildOptions()[this.bcur] ?? null : null, cheer: this.bcheer, drag: this.drag ? { kind: this.drag.kind, v: this.drag.v } : null },
      // #42: the 🦿 card the keys / pad have picked ('walker' ... 'mk2', 'torso:<id>', 'arms:<id>') and the section showing
      bodyPick: this.bodyOpts()[this.lcur] ?? null, bodySec: this.bodySec(),
      advanced: this.advStatus(), dom: this.dom() };   // G4: the advanced parts (advStatus)
  },
  // ---- the 3D: one scene, built once: lights, the lift (with a copy of the player's mech on it, made on
  // each open so it wears the current pilot and colours), and a lit piece and a dark outline per part type
  build() {
    if (this.scene) return;
    const S = this.scene = new THREE.Scene();
    S.add(new THREE.HemisphereLight('#d6e6ff', '#2a2433', 1.5));
    const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(4, 9, 7); S.add(key);
    const rim = new THREE.DirectionalLight('#3ff0ff', 1.4); rim.position.set(-6, 4, -5); S.add(rim);
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    // the lift: a round platform with a hazard-striped rim on a piston
    const L = this.lift = new THREE.Group(); S.add(L);
    const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
    g.fillStyle = '#ffd83d'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#14182a';
    for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, 32); g.fill(); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = 6;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.7, 48), [new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), mat('#3a4157', { metalness: 0.6, roughness: 0.45 }), mat('#3a4157')]);
    deck.position.y = -0.35; L.add(deck);
    const piston = cyl(0.8, 0.8, 14, '#9aa3b8', { metalness: 0.8, roughness: 0.25 }, 24); piston.position.y = -7.7; L.add(piston);
    this.mechAt = new THREE.Group(); L.add(this.mechAt);
    // the pieces: each lit, and as a dark outline (a near-black piece in a lighter rim) for a type never found
    this.pieces = {};
    const ghost = new THREE.MeshStandardMaterial({ color: GARAGE.ghost, roughness: 0.9, metalness: 0 });
    const rimMat = new THREE.MeshBasicMaterial({ color: GARAGE.rim, side: THREE.BackSide });
    for (const id of Object.keys(PARTS)) {
      const lit = partPiece(id), out = lit.clone(true);
      const meshes = []; out.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) { o.material = ghost; const sh = new THREE.Mesh(o.geometry, rimMat); sh.scale.setScalar(1.09); o.add(sh); }
      const holder = new THREE.Group(); holder.add(lit, out); holder.visible = false; S.add(holder);
      this.pieces[id] = { holder, lit, out };
    }
    // G4: the advanced parts the same way (lit once unlocked, an outline till then), keyed 'adv:<id>'
    for (const A of ADVANCED) {
      const lit = advPiece(A.id), out = lit.clone(true);
      const meshes = []; out.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) { o.material = ghost; const sh = new THREE.Mesh(o.geometry, rimMat); sh.scale.setScalar(1.09); o.add(sh); }
      const holder = new THREE.Group(); holder.add(lit, out); holder.visible = false; S.add(holder);
      this.pieces['adv:' + A.id] = { holder, lit, out };
    }
    // B2: each leg shape's piece for the 🦿 cards, the same way (lit once unlocked, an outline till then), keyed 'legs:<id>'
    // (#42: and each torso's and arm set's, keyed 'torso:<id>' / 'arms:<id>')
    for (const S of [...LEG_SHAPES, { id: 'spider6' }, ...TORSO_SHAPES.map((T) => ({ id: T.id, sec: 'torso' })), ...ARM_SHAPES.map((T) => ({ id: T.id, sec: 'arms' }))]) {   // (#91: and the Spider on its Mk II's 6 legs, for its card once switched on)
      const { g: lit, r } = S.sec === 'torso' ? torsoPiece(S.id) : S.sec === 'arms' ? armsPiece(S.id) : legPiece(S.id), out = lit.clone(true);
      const meshes = []; out.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) { o.material = ghost; const sh = new THREE.Mesh(o.geometry, rimMat); sh.scale.setScalar(1.06); o.add(sh); }
      const holder = new THREE.Group(); holder.add(lit, out); holder.visible = false; this.scene.add(holder);
      this.pieces[(S.sec || 'legs') + ':' + S.id] = { holder, lit, out, r };
    }
  },
  // put a copy of the player's mech on the lift, as it looks now (pilot, colours)
  dress() {
    if (this.mech) { this.mechAt.remove(this.mech); this.mech = null; }
    const md = Game.humans[0]?.mech?.model, src = md?.root; if (!src) return;
    // (G4: the shield bubble stays off the lift copy: it would size the framing to the bubble, not the mech)
    const bub = md.bubble?.visible; if (md.bubble) md.bubble.visible = false;
    const m = this.mech = src.clone(true); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.visible = true;
    if (md.bubble) md.bubble.visible = bub;
    // measured on its own (not where the lift happens to be), then centred on the lift: the model's own
    // origin is between its feet, not under its middle
    m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new V3()), mid = box.getCenter(new V3());
    m.position.set(-mid.x, 0, -mid.z); this.mechAt.add(m);
    this.mechBox = { y: mid.y, r: Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5 + 0.4 };
  },
  // draw the scene into element el's box, the camera framing a ball of radius rad round (0, y, 0). false if it's off screen
  // (#42: or outside clip, a box it's cut to: the 🦿 wall, which scrolls, so a card half scrolled out draws only its inside part)
  view(el, y, rad, lookDown = 0.12, clip = null) {
    const R = renderer, H = innerHeight, b = el.getBoundingClientRect();
    if (b.width < 4 || b.height < 4 || b.bottom <= 0 || b.top >= H) return false;
    const x = b.left, yy = H - b.bottom, cam = this.cam;
    R.setViewport(x, yy, b.width, b.height);
    if (clip) {
      const t = Math.max(b.top, clip.top), bt = Math.min(b.bottom, clip.bottom), l = Math.max(b.left, clip.left), r = Math.min(b.right, clip.right);
      if (bt - t < 1 || r - l < 1) return false;
      R.setScissor(l, H - bt, r - l, bt - t);
    } else R.setScissor(x, yy, b.width, b.height);
    cam.aspect = b.width / b.height;
    const d = rad / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.min(1, cam.aspect);
    cam.position.set(0, y + d * lookDown, d); cam.lookAt(0, y, 0); cam.near = d / 20; cam.far = d * 4; cam.updateProjectionMatrix();
    R.render(this.scene, cam);
    return true;
  },
  render(dt) {
    this.t += dt; this.liftT = Math.min(1, this.liftT + dt / GARAGE.lift);
    const R = renderer, W = innerWidth, H = innerHeight, keep = R.getClearColor(new THREE.Color()), keepA = R.getClearAlpha();
    R.setRenderTarget(null); R.setScissorTest(false); R.setViewport(0, 0, W, H); R.setClearColor(GARAGE.bg, 1); R.clear();
    R.autoClear = false; R.setScissorTest(true);
    try {
      // the lift rises into the bay as it opens, the mech slowly turning on it
      const e = 1 - Math.pow(1 - this.liftT, 3);
      this.lift.visible = true; Object.values(this.pieces).forEach((p) => (p.holder.visible = false));
      this.lift.position.y = -9 * (1 - e); this.mechAt.rotation.y = 0.6 + this.t * GARAGE.spin;
      const mb = this.mechBox || { y: 4, r: 6 };
      // #89: an open blueprint puts its frame on the lift instead of the mech (filled in as far as the build has got), with
      // the glowing spots laid over it where each 3D spot falls on screen
      const F = this.tab === 'body' && this.bp && buildOf(this.bp) ? this.frameOf(this.bp) : null;
      for (const k in this.frames) this.frames[k].root.visible = false;
      if (F) {
        this.mechAt.visible = false; F.root.visible = true;
        const fl = this.dressFrame(F), ok = this.view($('gLift'), F.y, F.r, 0.18);
        this.drawn.lift = ok ? 'frame' : null; this.drawn.frame = ok ? fl : null;
        if (ok) this.placeSpots(F);
        F.root.visible = false; this.mechAt.visible = true;
      } else {
        this.drawn.frame = null;
        this.drawn.lift = this.mech && this.view($('gLift'), mb.y, mb.r, 0.18) ? 'mech' : null;
        if (this.tcheer && this.drawn.lift) this.placeTier();   // #43
      }
      this.lift.visible = false;
      if (this.tab === 'trophies') {
        const tr = this.trophies();
        for (const el of $('gWall').querySelectorAll('.tslot')) {
          const id = el.dataset.part, p = this.pieces[id]; if (!p) continue;
          const found = tr[id].found;
          p.holder.visible = true; p.lit.visible = found; p.out.visible = !found;
          p.holder.rotation.set(0.18, this.t * GARAGE.pieceSpin + id.length, 0);
          this.drawn[id] = this.view(el.querySelector('.tv'), 0.25, 1.2, 0.3) ? (found ? 'piece' : 'outline') : null;
          p.holder.visible = false;
        }
        // G4: the advanced shelf
        for (const el of $('gWall').querySelectorAll('.aslot')) {
          const id = el.dataset.adv, p = this.pieces['adv:' + id]; if (!p) continue;
          const got = el.dataset.got === '1';
          p.holder.visible = true; p.lit.visible = got; p.out.visible = !got;
          p.holder.rotation.set(0.18, this.t * GARAGE.pieceSpin + id.length, 0);
          this.drawn['adv:' + id] = this.view(el.querySelector('.tv'), 0, 1.2, 0.3) ? (got ? 'piece' : 'outline') : null;
          p.holder.visible = false;
        }
      } else if (this.tab === 'mech') {
        // G2: each card's part, lit and turning
        for (const el of $('gWall').querySelectorAll('.ucard')) {
          const id = el.dataset.up, p = this.pieces[id]; if (!p) continue;
          p.holder.visible = true; p.lit.visible = true; p.out.visible = false;
          p.holder.rotation.set(0.18, this.t * GARAGE.pieceSpin + id.length, 0);
          this.drawn['up:' + id] = this.view(el.querySelector('.tv'), 0, 1.15, 0.3) ? 'piece' : null;
          p.holder.visible = false;
        }
      } else if (this.tab === 'body') {
        // B2: each leg card's shape, turning (an outline while it's locked) (#42: and the torso's and arms' rows, cut to the
        // wall's inside, which scrolls)
        const wb = $('gWall'), wr = wb.getBoundingClientRect();
        const clip = { left: wr.left + wb.clientLeft, top: wr.top + wb.clientTop, right: wr.left + wb.clientLeft + wb.clientWidth, bottom: wr.top + wb.clientTop + wb.clientHeight };
        for (const el of $('gWall').querySelectorAll('.lcard')) {
          const id = el.dataset.shape, sec = el.dataset.sec || 'legs', six = el.dataset.legs === '6', p = this.pieces[sec + ':' + (six ? 'spider6' : id)]; if (!p) continue;   // (#91; #42: or a torso's or an arm set's)
          const got = !el.classList.contains('locked');
          p.holder.visible = true; p.lit.visible = got; p.out.visible = !got;
          p.holder.rotation.set(0.12, 0.7 + this.t * GARAGE.pieceSpin, 0);
          this.drawn[sec + ':' + id] = this.view(el.querySelector('.tv'), 0, p.r, 0.2, clip) ? (got ? (six ? 'piece6' : 'piece') : 'outline') : null;
          p.holder.visible = false;
        }
      }
    } finally {
      R.setScissorTest(false); R.setViewport(0, 0, W, H); R.autoClear = true; R.setClearColor(keep, keepA);
    }
  },
  init() {
    Facts.onUnlock = (ids) => Adv.unlocked(ids);   // G4: a milestone reached in play
    $('garageX').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    $('gTabs').addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('.gtab'); if (b) this.setTab(b.dataset.t); });
    // G2: a 🦾 card's ⬆️ buys; a tap anywhere else on a card picks it
    $('gWall').addEventListener('click', (e) => {
      const b = e.target.closest('.ubuy'), c = e.target.closest('.ucard');
      // G3: a 🤖 ⬆️ buys for its squadmate (a tap elsewhere on its row picks it); a 🎨 swatch or decal puts it on
      const sr = e.target.closest('.srow'), pv = e.target.closest('.swatch, .decal'), pr = e.target.closest('.prow');
      if (b && b.classList.contains('sbuy')) { e.stopPropagation(); if (!b.classList.contains('max')) this.squadBuy(+b.dataset.id, b.dataset.up); return; }
      if (sr) { e.stopPropagation(); const i = this.squadOptions().findIndex((o) => o.id === +sr.dataset.id && o.up === sr.dataset.up); if (i >= 0) { this.scur = i; this.draw(); } return; }
      if (pv) { e.stopPropagation(); const row = pv.dataset.row; this.prow = PAINT_ROWS.indexOf(row); this.setPaint({ [row]: row === 'decal' ? pv.dataset.v : +pv.dataset.v }); return; }
      // #72: a metal's swatch shows it (a locked one shakes); the 👑's switch switches it
      const pm = e.target.closest('.metal, .crownsw');
      if (pm) { e.stopPropagation(); this.prow = PAINT_ROWS.indexOf(pm.dataset.row); if (pm.dataset.row === 'crown') this.setCrown(); else this.setPlating(pm.dataset.v); return; }
      if (pr) { e.stopPropagation(); this.prow = PAINT_ROWS.indexOf(pr.dataset.row); this.draw(); return; }
      // #89: on a blueprint, ◀ goes back to the cards; a part chip, plug or port tapped with the keys (Enter on a focused
      // button: a pointer's tap comes through pointerup); a tap on a motor (port) with a plug picked links them. (A click with
      // detail 0 isn't always the keys: Chrome's touch emulation sends a tap's click with detail 0 and pointerType 'touch',
      // and taken as the keys it put the part in on the same tap that picked it. Keys = no click count and no pointer.)
      const keyed = e.detail === 0 && !e.pointerType;
      const bb = e.target.closest('.bback'), bpt = e.target.closest('.bpart'), bpl = e.target.closest('.bplug'), bpo = e.target.closest('.bport');
      if (bb) { e.stopPropagation(); this.closeBuild(); return; }
      if (bpt) { e.stopPropagation(); if (keyed) { if (this.bpick === bpt.dataset.part) this.putAt(this.bpick, this.nextSpot(this.bpick)); else this.pickPart(bpt.dataset.part); } return; }
      if (bpl) { e.stopPropagation(); if (keyed) this.pickPlug(+bpl.dataset.plug); return; }
      if (bpo) { e.stopPropagation(); if (this.bsel >= 0) { const i = this.bsel; this.bsel = -1; Builds.link(this.bp, i, +bpo.dataset.port); } else { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', '.bplug:not(.in)'); } return; }
      // B2: a 🦿 leg card equips its shape (#89: a blueprint's opens it)
      // #91: the Spider's Mk II chip (inside its card, so it's looked for first): its blueprint, or the 4 / 6 legs switch
      const mk = e.target.closest('.lmk2');
      if (mk) { e.stopPropagation(); this.lcur = Math.max(0, this.legOpts().indexOf('mk2')); this.draw(); this.cardTap('mk2'); return; }
      // #42: a torso or arms card is keyed by its section
      const lc = e.target.closest('.lcard');
      if (lc) { e.stopPropagation(); const key = this.optKey(lc.dataset.sec || 'legs', lc.dataset.shape); this.lcur = Math.max(0, this.bodyOpts().indexOf(key)); this.draw(); this.cardTap(key); return; }
      if (b) { e.stopPropagation(); if (!b.classList.contains('max')) this.buy(b.dataset.up); }
      else if (c) { e.stopPropagation(); this.cur = Math.max(0, UPGRADES.findIndex((U) => U.id === c.dataset.up)); this.draw(); }
    });
    // #89: dragging a part chip onto the frame, or a plug onto a port (mouse and touch: pointer events, followed on the window
    // so a redraw of the wall mid-drag can't lose it); a tap on a spot puts the picked part in it (only its glowing one takes it)
    $('gWall').addEventListener('pointerdown', (e) => {
      if (!this.bp || this.bcheer || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const bpt = e.target.closest('.bpart:not(.full)'), bpl = e.target.closest('.bplug:not(.in)');
      // (a part with none in the bag is refused as the keys refuse it, a buzz and a shake, instead of picked up with its spot glowing)
      if (bpt) { e.preventDefault(); if (bpt.classList.contains('empty')) this.pickPart(bpt.dataset.part); else this.dragStart(e, 'part', bpt.dataset.part, bpt); }
      else if (bpl) { e.preventDefault(); this.dragStart(e, 'plug', +bpl.dataset.plug, bpl); }
    });
    addEventListener('pointermove', (e) => { if (this.drag) this.dragMove(e); });
    addEventListener('pointerup', (e) => { if (this.drag) this.dragDrop(e); });
    addEventListener('pointercancel', (e) => { if (this.drag && e.pointerId === this.drag.id) { this.dragEnd(); this.bpick = null; this.draw(); } });
    $('gSpots').addEventListener('click', (e) => {
      const sp = e.target.closest('.bspot'); if (!sp) return;
      e.stopPropagation();
      if (!this.bpick) { if (sp.classList.contains('next')) this.pickPart(sp.dataset.part); return; }   // (no part picked: a tap on a part's spot picks that part)
      if (sp.dataset.part !== this.bpick) { if (!Game.manual) Sfx.buzz(); this.flash(null, 'bad', `.bspot[data-part="${sp.dataset.part}"][data-k="${sp.dataset.k}"]`); return; }
      this.putAt(this.bpick, +sp.dataset.k);
    });
    $('garage').addEventListener('click', (e) => e.stopPropagation());
    $('garageB').addEventListener('click', (e) => { e.stopPropagation(); Sfx.unlock(); this.open('pause'); });
    $('garageC').addEventListener('click', (e) => { e.stopPropagation(); Sfx.unlock(); this.open('clear'); });
  },
};
// A part type as a small 3D piece for its shelf, about 2 m across, centred on the origin, in its PARTS colour
function partPiece(id) {
  const P = PARTS[id], g = new THREE.Group(), steel = '#b9c0cf', metal = { metalness: 0.6, roughness: 0.35 };
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  if (id === 'armour') {
    add(rbox(1.7, 1.25, 0.3, 0.12, P.hex, metal)).rotation.z = 0.08;
    for (const [x, y] of [[-0.62, 0.42], [0.62, 0.42], [-0.62, -0.42], [0.62, -0.42]]) add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(steel, metal)), x, y, 0.17);
    add(rbox(1.1, 0.16, 0.12, 0.05, '#ffd83d'), 0, 0, 0.17);
  } else if (id === 'battery') {
    add(cyl(0.48, 0.48, 1.35, P.hex, metal, 24));
    add(cyl(0.5, 0.5, 0.18, '#1a1f2c', {}, 24), 0, 0.3, 0);
    add(cyl(0.16, 0.16, 0.22, steel, metal, 12), 0, 0.78, 0);
    add(rbox(0.16, 0.5, 0.06, 0.02, '#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), 0, -0.15, 0.48).rotation.z = 0.5;
  } else if (id === 'motor') {
    const gear = new THREE.Group(); g.add(gear); gear.rotation.x = Math.PI / 2;
    gear.add(cyl(0.68, 0.68, 0.34, P.hex, metal, 28));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, t = rbox(0.26, 0.3, 0.26, 0.04, P.hex, metal); t.position.set(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78); t.rotation.y = -a; gear.add(t); }
    gear.add(cyl(0.22, 0.22, 0.6, steel, metal, 16));
  } else if (id === 'wiring') {
    const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 5; pts.push(new V3(Math.cos(a) * 0.55, (t - 0.5) * 1.2, Math.sin(a) * 0.55)); }
    add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.1, 8), mat(P.hex, { roughness: 0.5 })));
    add(rbox(0.32, 0.3, 0.32, 0.05, '#1a1f2c'), 0.55, 0.72, 0); add(rbox(0.1, 0.16, 0.06, 0.02, steel, metal), 0.5, 0.94, 0); add(rbox(0.1, 0.16, 0.06, 0.02, steel, metal), 0.62, 0.94, 0);
  } else if (id === 'ram') {
    add(rbox(1.0, 0.9, 0.9, 0.18, P.hex, metal), 0.35, 0, 0);
    add(cyl(0.18, 0.18, 1.0, '#2a2f40', metal, 12), -0.6, 0, 0).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 12), mat('#ffd83d')), 0.6, s * 0.42, 0).rotation.z = -Math.PI / 2 - s * 0.5;
  } else if (id === 'scope') {
    add(cyl(0.24, 0.3, 1.6, P.hex, metal, 20)).rotation.z = Math.PI / 2;
    add(new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.07, 10, 24), mat('#1a1f2c')), 0.8, 0, 0).rotation.y = Math.PI / 2;
    add(new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), glowMat('#3ff0ff', 1.6)), 0.82, 0, 0).rotation.y = Math.PI / 2;
    add(rbox(0.5, 0.22, 0.2, 0.05, '#1a1f2c'), 0, -0.36, 0);
  } else if (id === 'rotor') {
    add(cyl(0.2, 0.2, 0.3, '#3a4152', metal, 16));
    for (let i = 0; i < 3; i++) { const bl = rbox(1.0, 0.06, 0.26, 0.03, P.hex, metal), a = (i / 3) * Math.PI * 2; bl.position.set(Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55); bl.rotation.y = -a; bl.rotation.x = 0.25; g.add(bl); }
    g.rotation.x = 0.5;
  } else if (id === 'spring') {
    const pts = []; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 12; pts.push(new V3(Math.cos(a) * 0.45, (t - 0.5) * 1.5, Math.sin(a) * 0.45)); }
    add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.08, 8), mat(P.hex, metal)));
    add(cyl(0.55, 0.55, 0.08, steel, metal, 24), 0, -0.78, 0); add(cyl(0.55, 0.55, 0.08, steel, metal, 24), 0, 0.78, 0);
  } else if (id === 'jetboots') {
    // #120: a green boot (the Ninja's foot): its shaft, the foot with a pointed toe on a dark sole, and a jet nozzle at the
    // heel, its mouth glowing
    add(rbox(0.6, 1.0, 0.62, 0.12, P.hex, metal), -0.35, 0.4, 0);
    add(rbox(1.1, 0.5, 0.66, 0.14, P.hex, metal), 0.05, -0.3, 0);
    add(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.7, 4), mat(P.hex, metal)), 0.92, -0.32, 0).rotation.z = -Math.PI / 2;
    add(rbox(1.75, 0.14, 0.72, 0.05, '#2a2f40', metal), 0.25, -0.6, 0);
    add(cyl(0.18, 0.26, 0.45, '#3a4157', metal, 14), -0.8, -0.2, 0).rotation.z = Math.PI / 2;
    add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 20), glowMat('#ffb02e', 2.2)), -1.03, -0.2, 0).rotation.y = Math.PI / 2;
    add(rbox(0.64, 0.12, 0.66, 0.04, '#2a2f40', metal), -0.35, 0.82, 0);
  } else if (id === 'sword') {
    // #122: the Knight's sword, on the slant: a long steel blade with its point, the gold crossguard, a dark grip, a gold pommel
    const s = new THREE.Group(); g.add(s); s.rotation.z = -Math.PI / 4;
    const add2 = (m, x, y) => { m.position.set(x, y, 0); s.add(m); return m; };
    add2(rbox(0.36, 2.1, 0.16, 0.05, steel, metal), 0, 0.62);
    add2(new THREE.Mesh(new THREE.ConeGeometry(0.255, 0.42, 4), mat(steel, metal)), 0, 1.88).rotation.y = Math.PI / 4;
    add2(rbox(0.9, 0.16, 0.22, 0.05, P.hex, metal), 0, -0.48);
    add2(cyl(0.08, 0.08, 0.42, '#3a3f52', metal, 10), 0, -0.77);
    add2(new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), mat(P.hex, metal)), 0, -1.04);
  } else if (id === 'solar') {
    // #123: the satellite's solar panel, on the slant: a blue panel of cells in a steel frame, with its strut
    const s = new THREE.Group(); g.add(s); s.rotation.set(0.5, 0, 0.25);
    s.add(rbox(2.0, 0.1, 1.2, 0.04, P.hex, { metalness: 0.4, roughness: 0.3 }));
    for (let k = 0; k <= 4; k++) { const rib = rbox(0.06, 0.14, 1.24, 0.02, steel, metal); rib.position.x = -1 + k * 0.5; s.add(rib); }
    const spar = rbox(2.04, 0.14, 0.06, 0.02, steel, metal); s.add(spar);
    const strut = cyl(0.07, 0.07, 0.7, steel, metal, 8); strut.rotation.z = Math.PI / 2; strut.position.x = -1.3; s.add(strut);
  } else if (id === 'saw') {
    // #141: the Centipede's saw, on the slant: a long steel blade with its teeth along one edge, on an orange grip
    const s = new THREE.Group(); g.add(s); s.rotation.z = Math.PI / 6;
    const blade = rbox(2.0, 0.55, 0.08, 0.03, steel, metal); blade.position.x = -0.2; s.add(blade);
    for (let k = 0; k < 9; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), mat(steel, metal)); t.rotation.z = Math.PI; t.position.set(-1.1 + k * 0.22, -0.36, 0); s.add(t); }
    const grip = rbox(0.6, 0.75, 0.22, 0.12, P.hex, { metalness: 0.2, roughness: 0.5 }); grip.position.x = 1.05; s.add(grip);
    const hole = rbox(0.24, 0.36, 0.26, 0.08, '#1a1f2c', metal); hole.position.set(1.1, 0.05, 0); s.add(hole);
  } else if (id === 'blade') {
    // #355: one of Razor's saw blades, on the slant: a steel disc with its raked teeth round the rim and a red star hub
    const s = new THREE.Group(); g.add(s); s.rotation.set(Math.PI / 2 - 0.5, 0, 0.3);
    s.add(cyl(0.9, 0.9, 0.08, steel, metal, 28));
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, t = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), mat(steel, metal)); t.position.set(Math.cos(a) * 0.98, 0, Math.sin(a) * 0.98); t.rotation.set(0, -a, -Math.PI / 2 + 0.5); s.add(t); }
    const hub = cyl(0.3, 0.3, 0.14, P.hex, metal, 5); s.add(hub);
  }
  return g;
}
// G4: an advanced part as a small 3D piece for the trophy wall's advanced shelf, about 2 m across, centred on the origin:
// ✨ a mirror plate, 🚀 a pair of jet nozzles with flames, ⚡ a glowing core in a ring, 🛡️ an emitter in its bubble, 👑 a crown
function advPiece(id) {
  const g = new THREE.Group(), A = advOf(id), steel = '#b9c0cf', metal = { metalness: 0.6, roughness: 0.35 };
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  const mirror = (hex, rough) => new THREE.MeshStandardMaterial({ color: hex, metalness: 0.9, roughness: rough, envMap: advEnv(), envMapIntensity: 2 });
  const lamp = (hex, o = {}) => new THREE.MeshBasicMaterial({ color: hex, toneMapped: false, ...o });   // a glow that reads in the bay (no bloom there)
  if (id === 'chrome') {
    add(new THREE.Mesh(new RoundedBoxGeometry(1.7, 1.25, 0.3, 3, 0.12), mirror('#ffffff', 0.05))).rotation.z = 0.08;
    add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), mirror('#ffffff', 0.04)), 0.45, 0.3, 0.2);
  } else if (id === 'jets') {
    for (const s of [-1, 1]) {
      add(cyl(0.3, 0.42, 0.9, '#3a4157', metal, 18), s * 0.45, 0.35, 0);
      add(new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.0, 14), lamp(A.hex)), s * 0.45, -0.6, 0).rotation.x = Math.PI;
    }
    add(rbox(1.4, 0.24, 0.5, 0.06, steel, metal), 0, 0.85, 0);
  } else if (id === 'fusion') {
    add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), lamp(A.hex)));
    add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.1, 10, 32), mat(steel, metal))).rotation.x = 1.2;
    add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.1, 10, 32), mat(steel, metal))).rotation.y = 1.2;
  } else if (id === 'shield') {
    add(cyl(0.5, 0.6, 0.3, '#3a4157', metal, 20), 0, -0.6, 0);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), lamp(A.hex)), 0, -0.35, 0);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 18), lamp(A.hex, { transparent: true, opacity: 0.3, depthWrite: false })), 0, 0.05, 0);
  } else if (id === 'gold') {
    const gold = mirror(ADV.gold, 0.2);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.7, 0.55, 28, 1, true), gold), 0, -0.25, 0).material.side = THREE.DoubleSide;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.6, 10), gold), Math.cos(a) * 0.74, 0.3, Math.sin(a) * 0.74);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), lamp('#ff4d5e')), Math.cos(a) * 0.76, 0.66, Math.sin(a) * 0.76); }
  }
  return g;
}
// G4: the in-play toast when a fact's answer reaches a milestone: the part's icon and name, its milestone, and 🔧 (it's
// waiting in the garage). Up for ADV.toast ms; the garage opening takes it down. The unlock is on the mech straight away.
// A milestone is crossed by answering a fact on a Quick Fix board, so while a board (or any fix panel) is open the toast
// waits (pending) and shows once it closes, so it never covers a plug, the keypad or a puzzle.
const Adv = {
  toastIds: null, toastT: null, pending: null,
  unlocked(ids) {
    Body.tierCheck('facts');   // #43: 🚀 jets and 🛡️ shield raise every section's tier (checked before the mech is dressed)
    applyUpgrades();   // its effect is on from now (chrome's energy, the jets, the core, the shield, gold)
    this.toast(ids);
  },
  // show what's pending, once no fix panel is up (FixUI.close and the sim tick call this)
  flush() { if (this.pending && !FixUI.mode && !Garage.on) { const ids = this.pending; this.pending = null; return this.toast(ids); } return null; },
  // (#102: while the garage is open, a build job's answer can reach a milestone too: its toast waits for the garage to close)
  toast(ids) {
    if (FixUI.mode || Garage.on) { this.pending = [...new Set([...(this.pending || []), ...ids])]; return null; }
    const last = advOf(ids[ids.length - 1]);
    this.toastIds = ids.slice();
    $('advToast').innerHTML = `<span class="ti">${ids.map((id) => icon(advOf(id).ic)).join('')}</span><span class="tw"><b>${ids.map((id) => advOf(id).name).join(' · ')}</b><small>${icon('star')}${last.at} ${icon('arrow')} ${icon('wrench')}</small></span>`;
    const el = $('advToast'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    const m = Game.humans[0]?.mech;
    if (m) Sparks.burst(m.pos.x, m.pos.y + 9, m.pos.z, 40, SPARK_GLINT, 8);
    if (!Game.manual) { Sfx.unlock(); Sfx.find(); }
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.toastStop(), ADV.toast);
    return this.toastIds;
  },
  toastStop() { clearTimeout(this.toastT); this.toastIds = null; this.pending = null; $('advToast').classList.remove('on'); },
};
// #43: the in-play toast for a tier-up: each section that rose, its icon in its part colour and its new tier as pips (the new
// ones glowing), then ➜ 🔧 (the garage plays the flip). It shows straight away, in the unlock toast's place (high and
// centred, clear of the thumbs and the touch buttons), and never with another toast up: while a fix panel is open, or the
// unlock toast is up (a milestone brings both), it waits (pending) and the sim tick shows it after. Not while the garage is
// open: the garage plays the tier-up itself.
const TierToast = {
  ups: null, t: null, pending: null,
  // ups: tier-ups ({ sec, from, to }); wait: hold it for the next tick even if nothing's up (a milestone's toast comes next)
  show(ups, wait = false) {
    this.pending = this.merge([...(this.pending || []), ...ups]);
    return wait ? null : this.flush();
  },
  // a section that rose twice shows once, from its first old tier to its last new one, in BODY_SECTIONS order
  merge(ups) {
    const by = {};
    for (const u of ups) { const o = by[u.sec]; by[u.sec] = o ? { sec: u.sec, from: Math.min(o.from, u.from), to: Math.max(o.to, u.to) } : { sec: u.sec, from: u.from, to: u.to }; }
    return BODY_SECTIONS.filter((S) => by[S.id]).map((S) => by[S.id]);
  },
  flush() {
    if (!this.pending || FixUI.mode || Garage.on || Adv.toastIds || Adv.pending) return null;
    const ups = this.pending; this.pending = null;
    if (this.ups) ups.unshift(...this.ups);   // (one still up: it shows them all)
    this.ups = this.merge(ups);
    $('tierToast').innerHTML = this.ups.map((u) => { const S = BODY_SECTIONS.find((q) => q.id === u.sec);
      return `<span class="tu" data-sec="${u.sec}" data-tier="${u.to}" style="--pc:${S.hex}"><span class="ti">${icon(S.ic)}</span><span class="tp">${Array.from({ length: BODY.max }, (_, k) => `<i class="${k < u.from ? 'on' : k < u.to ? 'on new' : ''}"></i>`).join('')}</span></span>`; }).join('')
      + `<span class="tg">${icon('arrow')}${icon('wrench')}</span>`;
    const el = $('tierToast'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    if (!Game.manual) { Sfx.tone(523, 0.1, 'triangle', 0.06, 784); Sfx.tone(784, 0.16, 'triangle', 0.06, 1046, 0.1); }
    clearTimeout(this.t);
    this.t = setTimeout(() => this.stop(), ADV.toast);
    return this.ups;
  },
  stop() { clearTimeout(this.t); this.ups = null; $('tierToast').classList.remove('on'); },
  // the garage opening plays every tier-up queued, so a toast up or waiting goes
  drop() { this.pending = null; this.stop(); },
  // the toast as shown: per section its icon, tier and pips lit / new, and the trailing icons; pending = waiting to show
  dom() {
    const el = $('tierToast'); if (!el.classList.contains('on')) return { on: false, pending: this.pending ? this.pending.map((u) => ({ ...u })) : null };
    const r = el.getBoundingClientRect();
    return { on: true, box: [r.left, r.top, r.right, r.bottom].map(Math.round), pending: this.pending ? this.pending.map((u) => ({ ...u })) : null,
      sections: [...el.querySelectorAll('.tu')].map((t) => ({ sec: t.dataset.sec, tier: +t.dataset.tier, icon: t.querySelector('.ti svg.ic')?.dataset.icon ?? null, pips: t.querySelectorAll('.tp i.on').length, fresh: t.querySelectorAll('.tp i.new').length, of: t.querySelectorAll('.tp i').length })),
      tail: icRead(el.querySelector('.tg')) };
  },
};

