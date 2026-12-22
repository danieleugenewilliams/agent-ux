'use strict';
// ===========================================================================
// #167 slice 7: two players in the endless world, on two screens at home (Daniel's Q5: as Wild World's W3). The transport, the
// room (a code of 4 pictures), the panel, the friend's face and the arrow are Wild World's; the relay is the same one
// (scripts/ww-relay.mjs), which puts window.WW_RELAY in the page it serves. No relay (Pages, or the file opened): one calm line.
//   Only an icon and a colour ever leave this page (av), and (#311) the mech's look (lookOf: its shapes, upgrade levels, the
// advanced parts on it, finish, paint, the pilot's emblem icon and tiers, as it shows): no name, no record, no squadmate's name.
//   Each robot is run by ONE of the two pages (its owner: the one it came out on). On the other it's a puppet (r.net): drawn from
// the owner's `st` (30 a second), no brain; a hit on it is sent to the owner. A robot that meets its own double (both pages had
// that chunk) is the host's. Whoever does a thing keeps it: the finder the part, the fixer the squadmate, the taker the parts; a
// fix or a salvage asks the owner for the robot first (want / give). A page that pauses or is hidden hands its robots near the
// friend over. On a drop each page keeps every robot it can see as its own, and plays on alone.
//   st: where things are, unreliable. ev: what happened, one batch at a time, sent again till the friend's st acks it (ack).
// ===========================================================================
const TWO = { hz: 30, interp: 50, snap: 8, silent: 8000, reach: 200, robots: 30, shots: 6, frame: 3600, resend: 300, v: 1 };
// #167 slice 8: a Battle round's winner screen shows `show` s, then both mechs reboot with full energy
const BATTLE = { show: 4 };
const TWO_WHY = 'Two players works at home: ask a parent to start the game server';
const CODE_ICONS = ['rocket', 'gem', 'flame', 'bolt', 'star', 'moon', 'spider', 'trophy'];
const HomeTransport = {
  name: 'home',
  available() { return !!window.WW_RELAY && location.protocol === 'http:' && typeof WebSocket === 'function'; },
  connect(onMsg, onClose) {
    return new Promise((res, rej) => {
      let ws, opened = false;
      try { ws = new WebSocket('ws://' + location.host + '/ww'); } catch (e) { rej(e); return; }
      ws.onopen = () => { opened = true; res({ send: (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, close: () => { ws.onclose = null; try { ws.close(); } catch (e) {} } }); };
      ws.onmessage = (e) => { let m = null; try { m = JSON.parse(e.data); } catch (err) {} if (m && typeof m.t === 'string') onMsg(m); };
      ws.onerror = () => {};
      ws.onclose = () => { if (!opened) rej(new Error('closed')); else onClose(); };
    });
  },
};
const Net = {
  transport: HomeTransport, link: null, gen: 0, state: 'off', code: null, you: 0, sent: 0, got: 0, handlers: Object.create(null),
  available() { return this.transport.available(); },
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return fn; },
  emit(m) { if (typeof m?.t !== 'string' || !Object.hasOwn(this.handlers, m.t)) return; for (const fn of this.handlers[m.t]) fn(m); },   // (a type off the wire such as '__proto__' finds nothing)
  async open() {
    if (this.link) return this.link;
    const gen = ++this.gen; this.state = 'connecting';
    try {
      const link = await this.transport.connect((m) => { if (gen === this.gen) { this.got++; this.receive(m); } }, () => { if (gen === this.gen) this.lost(); });
      if (gen !== this.gen) { link.close(); return null; }
      this.link = link; return link;
    } catch (e) { if (gen === this.gen) { this.state = 'off'; this.emit({ t: 'fail' }); } return null; }
  },
  async host() { if (!this.available()) return false; const l = await this.open(); if (!l) return false; l.send({ t: 'host' }); return true; },
  async join(code) { if (!this.available()) return false; const l = await this.open(); if (!l) return false; l.send({ t: 'join', code }); return true; },
  send(m) { if (!this.link) return false; this.link.send(m); this.sent++; return true; },
  close() { this.gen++; const was = this.state; if (this.link) { this.link.send({ t: 'leave' }); this.link.close(); } this.link = null; this.state = 'off'; this.code = null; if (was !== 'off') this.emit({ t: 'closed' }); },
  lost(silent) { this.gen++; if (this.link) this.link.close(); this.link = null; const was = this.state; this.state = 'dropped'; this.code = null; this.emit({ t: 'lost', was, silent: !!silent }); },
  receive(m) {
    this.heardAt = performance.now();
    if (m.t === 'room') { this.code = Array.isArray(m.code) ? m.code.slice(0, 4) : null; this.you = m.you === 1 ? 1 : 0; this.state = m.peers > 1 ? 'together' : 'waiting'; }
    else if (m.t === 'peer-join') this.state = 'together';
    else if (m.t === 'peer-left') { if (this.state === 'together') this.state = 'waiting'; }
    else if (m.t === 'err') { this.gen++; if (this.link) this.link.close(); this.link = null; this.state = 'off'; this.code = null; }
    this.emit(m);
  },
};
// what comes off the wire is checked before it's used
const twN = (v, d = 0, lo = -1e6, hi = 1e6) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const twId = (v) => typeof v === 'string' && /^[01]:\d{1,9}$/.test(v);
const twKey = (v) => typeof v === 'string' && /^[-\w,:.]{1,48}$/.test(v);
// #298: a robot's own mark across drops (Two.from): the page it first came out on, digits only, then its id there
const twFrom = (v) => typeof v === 'string' && /^\d{9}\.\d{1,9}$/.test(v);
const twHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const r2 = (v) => Math.round(v * 100) / 100;

const Two = {
  on: false, page: 'off', entry: [], msg: '', calm: false, peer: null, quiet: false, cur: 0, pulseT: 0, closeT: 0, toastT: 0,
  met: false,            // this page was in the room first, or has been put beside the one that was
  mates: new Map(),      // the friend's squadmates, only drawn here: their id -> robot (in no list of the game's)
  dirty: false, stopped: false, wants: new Map(),
  battle: false,         // #167 slice 8: this player has Battle on (the friend's is peer.battle, from their st)
  round: null,           // a Battle round just ended: { t: s of the winner screen left, won: this player won, both: both went down }
  bhitting: false,       // a Battle hit is being taken (the one hit a fighting mech takes)
  dealt: 0,              // (for the hooks: Battle damage this page sent)
  partAsks: new Map(),   // a world part the joiner stands on: its key -> when the host's page was asked for it
  hostTook: new Set(),   // the host's page: world parts its own players took while together this time (the only ones the joiner is told no)
  // #298: this page's mark, made once a load (digits only: no word in it). A robot is marked with it and its id the first time
  // it's told to the friend (r.twFrom), and keeps the mark through a drop and on the friend's page, so the copy a drop leaves
  // and its original are known as one robot when the two join again
  tag: String(100000000 + Math.floor(Math.random() * 900000000)),
  // #256: a world part can land in both bags (a duplicate, never a loss) whenever a page shows a part the friend already took:
  // 1. The host takes it in the ~8 s before a silent drop is noticed. The joiner never hears 'part' and can take it after the
  //    drop, alone (askPart stops asking once peer is null) or together again (parted() clears hostTook, so a rejoin's ask is a yes).
  // 2. Either page reloads (or plays another day). The friend's parts are kept only in this session's World.taken, not the
  //    record, so they show again and that page's player can take them.
  // ---- the panel ----
  may() { return !!(Game.world && Game.pilot); },
  open(keyed = false) {
    if (!this.may()) return false;
    this.on = true; this.msg = ''; this.calm = false; this.cur = 1; this.keyed = !!keyed;
    if (Net.state === 'off' || Net.state === 'dropped') this.page = 'off';
    if (!Net.available() && Net.state === 'off') { this.msg = TWO_WHY; this.calm = true; }
    this.draw(); return true;
  },
  close() { this.on = false; this.draw(); },
  async host() {
    if (!Net.available()) { this.msg = TWO_WHY; this.calm = true; this.draw(); return false; }
    if (Net.state !== 'off' && Net.state !== 'dropped') return false;
    this.page = 'connecting'; this.msg = ''; this.draw();
    return Net.host();
  },
  joinPage() {
    if (!Net.available()) { this.msg = TWO_WHY; this.calm = true; this.draw(); return false; }
    this.page = 'join'; this.entry = []; this.msg = ''; this.cur = 0; this.draw(); return true;
  },
  async join(code) {
    if (!Net.available()) { this.msg = TWO_WHY; this.calm = true; this.draw(); return false; }
    if (Net.state !== 'off' && Net.state !== 'dropped') return false;
    this.page = 'connecting'; this.msg = ''; this.draw();
    return Net.join(code);
  },
  tapKey(i) { if (this.page !== 'join' || this.entry.length >= 4) return; this.entry.push(i); this.msg = ''; this.draw(); if (this.entry.length === 4) this.join(this.entry.slice()); },
  del() { if (this.page === 'join' && this.entry.length) { this.entry.pop(); this.draw(); } },
  leave() { Net.close(); },
  back() { if (this.page === 'join') { this.page = 'off'; this.msg = ''; this.cur = 0; this.draw(); } else this.close(); },
  act(a, i) {
    if (!Game.manual) Sfx.click();
    if (a === 'host') this.host(); else if (a === 'join') this.joinPage(); else if (a === 'key') this.tapKey(i); else if (a === 'del') this.del();
    else if (a === 'leave') this.leave(); else if (a === 'x') this.back();
  },
  key(e) {
    e.preventDefault?.(); keysPressed.clear();
    const d = /^(?:Digit|Numpad)([1-8])$/.exec(e.code || '');
    if (d && this.page === 'join') this.tapKey(+d[1] - 1);
    else if (e.code === 'Backspace') this.del();
    else if (e.code === 'Escape') this.back();
    else if (/^Arrow(Left|Up)$/.test(e.code)) this.step(-1);
    else if (/^Arrow(Right|Down)$/.test(e.code)) this.step(1);
    else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) this.press();
  },
  btns() { return [...$('twPanel').querySelectorAll('button')]; },
  step(d) { const n = this.btns().length; this.keyed = true; if (n) { this.cur = (this.cur + d + n) % n; this.draw(); } },
  press() { const b = this.btns()[this.cur]; if (b) this.act(b.dataset.a, +b.dataset.i); },
  pad(p) {
    if (!p) return;
    if (p.upP || p.leftP) this.step(-1); if (p.downP || p.rightP) this.step(1);
    if (p.aP) this.press(); else if (p.bP) this.back();
  },
  face(av) { return `<span class="tw-face" style="--c:${av.color}">${icon(av.icon)}</span>`; },
  draw() {
    const el = $('two'); el.classList.toggle('on', this.on); if (!this.on) return;
    const b = (a, ic, t, cls = '') => `<button class="tw-big ${cls}" data-a="${a}">${icon(ic)}<span>${t}</span></button>`;
    const msg = `<div class="tw-msg${this.calm ? ' calm' : ''}">${esc(this.msg)}</div>`;
    const code = (Net.code || []).map((n) => `<span>${icon(CODE_ICONS[n] || 'star')}</span>`).join('');
    const P = this.page;
    const body = P === 'connecting' ? `<div class="tw-note">Finding the game...</div><div class="tw-row">${b('leave', 'cross', 'CANCEL', 'slim')}</div>`
      : P === 'wait' ? `<div class="tw-note">Your friend taps JOIN, then these pictures:</div><div class="tw-code">${code}</div><div class="tw-note small">Waiting for your friend...</div>${msg}<div class="tw-row">${b('leave', 'leave', 'LEAVE', 'slim')}</div>`
      : P === 'join' ? `<div class="tw-code">${[0, 1, 2, 3].map((i) => `<span class="tw-slot${this.entry[i] != null ? ' full' : ''}">${this.entry[i] != null ? icon(CODE_ICONS[this.entry[i]]) : ''}</span>`).join('')}</div>${msg}<div class="tw-keys">`
        + CODE_ICONS.map((n, i) => `<button class="tw-key" data-a="key" data-i="${i}" aria-label="${n}">${icon(n)}</button>`).join('') + `<button class="tw-key del" data-a="del" aria-label="Delete">${icon('erase')}</button></div>`
      : P === 'together' ? `<div class="tw-with">${this.peer ? this.face(this.peer.av) : ''}<span>Playing together!</span></div>${msg}<div class="tw-row">${b('leave', 'leave', 'LEAVE', 'slim')}</div>`
      : `<div class="tw-row">${b('host', 'host', 'HOST')}${b('join', 'join', 'JOIN', 'join')}</div>${msg}`;
    $('twPanel').innerHTML = `<div class="tw-head"><h2>${icon('two')}<span>2 players</span></h2><button class="tw-x" data-a="x" aria-label="${P === 'join' ? 'Back' : 'Close'}">${icon('cross')}</button></div>${body}`;
    const L = this.btns(); this.cur = Math.min(this.cur, Math.max(0, L.length - 1)); if (this.keyed || padConnected()) L[this.cur]?.classList.add('cur');
  },
  toast(a, b2, av) {
    const el = $('twToast'); clearTimeout(this.toastT);
    el.innerHTML = `<span class="tf2">${this.face(av || this.peer?.av || this.av())}</span><span>${esc(a)}${b2 ? `<small>${esc(b2)}</small>` : ''}</span>`;
    el.classList.add('on'); this.toastT = setTimeout(() => el.classList.remove('on'), 4500); cpPlace();   // (#271)
  },
  // ---- together, and parting ----
  av() { const C = Game.child || GUEST; return { icon: Object.hasOwn(ICONS, C.ic) ? C.ic : 'smile', color: twHex(C.hex) ? C.hex : '#c9d2e3' }; },
  cleanAv(a) { return { icon: typeof a?.icon === 'string' && Object.hasOwn(ICONS, a.icon) ? a.icon : 'smile', color: twHex(a?.color) ? a.color : '#c9d2e3' }; },
  together() {
    this.parted('');
    this.page = 'together'; this.msg = '';
    this.peer = { av: this.cleanAv(null), hi: false, snaps: [], m: null, robots: new Map(), known: new Set(), seen: 0, paused: false, health: 1,
      q: [], fly: null, seq: 0, inSeq: 0, shots: [], hurts: new Map(), hurtMe: [], shotsIn: 0, battle: false };
    const m = Game.humans[0].mech; this.lookSent = null;   // (#311: the look goes to this friend in the first pulse)
    Net.send({ t: 'hi', g: 'rb', v: TWO.v, world: 'rb' + WORLD.seed, seed: WORLD.seed, av: this.av(), x: r2(m.pos.x), z: r2(m.pos.z) });
    this.stopped = this.isStopped();
    this.pulseT = setInterval(() => this.pulse(), 1000 / TWO.hz);
    this.draw();
    this.closeT = setTimeout(() => { if (this.on) { this.close(); if (this.page === 'together' && Title.on && Game.paused) startPlay(); } }, 1200);
  },
  parted(why) {
    clearInterval(this.pulseT); clearTimeout(this.closeT); this.pulseT = this.closeT = 0;
    const P = this.peer; this.peer = null; this.stopped = false; this.wants.clear(); this.partAsks.clear(); this.hostTook.clear();
    this.battle = false; this.battleEnd();               // #167 slice 8: no friend, no Battle (a round on ends now, with its reboot)
    if (P) {
      // every glitched robot of the friend's that's here is this page's now; their mech and their squad go.
      // #268 (Dad's B): a beaten one stays only on the page it belongs to, fix open or not (#252 had only the ones mid-fix), so it
      // goes from here. A drop never makes two of one, a rejoin finds just the one, and a fix the friend opened just before the
      // drop is theirs even if word of it never got here. (One the line drops in the middle of handing over: on neither page.)
      const downKeys = [];
      for (const r of [...P.robots.values()]) { if (r.state === 'down') { if (r.wkey && !r.ring) downKeys.push(r.wkey); P.robots.delete(r.nid); this.drop(r); } else this.adopt(r, P, true); }
      // #298: a world robot beaten on the friend's page (theirs, so it went from here just now) doesn't come out here again when
      // its chunk loads again: its key is gone here for this session (as the friend's fix is, EV.gone; nothing saved). After
      // the glitched ones are this page's, so the rest of its group still glitched here is kept (sweep's "what's left doesn't
      // come back whole"). A ring's champion needs nothing: its ring is won here too once it went down (ringTick)
      for (const k of downKeys) World.gone.add(k);
      for (const r of Game.robots) r.nid = r.twTwin = null, r.twHeld = r.twGave = false;   // (#308)
      for (const k of Kits.list) k.nid = null;
      for (const r of this.mates.values()) freeModel(r.model);
      this.mates.clear();
      if (P.m) { const i = Game.mechs.indexOf(P.m); if (i >= 0) Game.mechs.splice(i, 1); this.freeMech(P.m); }
      for (const r of Game.robots) if (r.ai && r.ai.at === P.m) r.ai.at = null;
    }
    for (const k of ['peerTag', 'peerArrow']) $(k).classList.remove('on');
    if (why === 'left') { this.page = 'wait'; this.toast('Your friend left', 'Keep exploring! They can join again with the same pictures.', P?.av); }
    else if (why === 'lost') { this.page = 'off'; this.met = false; this.toast('The two player game stopped', 'Keep playing on your own. Nothing is lost!', P?.av); }
    else if (why) { this.page = 'off'; this.met = false; }
    this.draw();
  },
  freeMech(m) { this.freeModel(m.model); },
  // (#311: keep = geometry the model it's swapped for uses too; the tier-4 extras' (Body.xGeo) are every mech's, never freed)
  freeModel(md, keep = new Set()) {
    scene.remove(md.root);
    for (const g of Object.values(Body.xGeo || {})) keep.add(g);
    const seen = new Set();
    md.root.traverse((o) => { if (o.isMesh && !o.geometry.userData.shared && !keep.has(o.geometry)) o.geometry.dispose(); else if (o.isSprite && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); } });
    if (md.treads) md.treads.tex.dispose();
    md.pilot?.badge.material.map?.dispose();
  },
  isStopped() { return Game.paused || document.hidden; },
  paused() { if (this.peer) this.pulse(); },
  onHi(m) {
    const P = this.peer; if (!P) return;
    if (m.g !== 'rb' || m.v !== TWO.v || m.seed !== WORLD.seed) { Net.close(); this.msg = 'Your friend is in a different world. Open the same page on both.'; this.calm = true; this.draw(); this.toast('Your friend is in a different world', 'Open the same page on both.'); return; }
    const first = !P.hi; P.hi = true; P.av = this.cleanAv(m.av);
    if (first) {
      this.makeMech(twN(m.x), twN(m.z));
      // #268: not with a fix, a parts pick or a send-home open here: beside() would close it, so this player stays at the robot,
      // the board still open, and finds the friend by the arrow. Meant for a first join as much as for a line that dropped mid-fix
      // and came back: a board is never shut just to move a player. (The two can then be further apart than TWO.reach, so neither
      // sees the other's robots until they walk together.)
      if (!this.met && !Game.humans[0].repair) this.beside(twN(m.x), twN(m.z));
      this.met = true;
      this.toast('Your friend is here!', 'Find their face, or follow the arrow.', P.av);
    }
    this.draw(); this.battleDraw();   // (#167 slice 8: the Battle tile shows while together)
  },
  // the joiner starts beside the host: the first clear spot round them (inside the same cave or tower, or outside as they are)
  // (#263: the cave by its chunk, cx and cz, not the same object: World.caves clears itself now and then and makes it anew,
  // and a clear partway through these lookups would turn every spot after it down and leave the joiner outside)
  beside(x, z) {
    const h = Game.humans[0], m = h.mech, at = (a, b) => { const c = World.inCave(a, b); return [c ? c.cx + ',' + c.cz : null, World.inTower(a, b, 0)?.key ?? null]; };
    const [cv, tw] = at(x, z); let spot = [x + 5, z];
    m.pos.x = x; m.pos.z = z; World.update(true);
    out: for (const d of [5, 7, 4, 10]) for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, [c2, t2] = at(px, pz);
      if (c2 !== cv || t2 !== tw || obstacles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + MECH.radius + 0.4)) continue;
      spot = [px, pz]; break out;
    }
    cancelRepair(h);
    m.pos.set(spot[0], 0, spot[1]); m.pos.y = groundH(m.pos.x, m.pos.z); m.hop = null; m.speed = 0; m.push.set(0, 0, 0);
    for (const r of Game.squad) { r.pos.x = m.pos.x + (Math.random() - 0.5) * 6; r.pos.z = m.pos.z + 5 + Math.random() * 3; r.pos.y = groundH(r.pos.x, r.pos.z) + (r.lift || 0); }
    World.update(true); if (h.rig) h.rig.snap = true;
  },
  // the friend's mech, their icon on its back: the stock walker in their colour till their look comes (#311: EV.look, lookOn)
  makeMech(x, z) {
    const P = this.peer; if (P.m) return;
    const m = newMech(x, z, 0);
    Object.assign(m, { peer: true, fx: shapeFx('walker'), upg: {}, adv: {}, feet: { thud: 0, land: 0, roll: 0, air: 0 }, onFootfall() {}, onLand() {} });
    this.lookOn(m, P.look || null);
    P.m = m; Game.mechs.push(m);
  },
  // #311: this player's mech's look, all the friend's page needs to draw it as it is here, read off the model (so a tier-up the
  // garage hasn't played yet matches too): s = the leg shape, the Spider's legs (4 or 6), the torso and arm shapes; u = the
  // upgrade levels (UPGRADES order); a = the advanced parts on it; f = the finish; p = the paint [body, trim, decal, emblem]
  // (the emblem: the pilot's emblem ICON, as the emblem decal draws it here (paintMech): a picture, never the pilot's id or
  // name); t = the realism tiers shown (BODY_SECTIONS order). Sent (EV.look) when the friend comes and whenever it changes (pulse)
  lookOf() {
    const m = Game.humans[0].mech, md = m.model, lv = md.up?.lv || {}, p = md.paintNow || Garage.paintNow(), T = md.tierNow?.tiers || {};
    const em = (Game.pilot || Game.humans[0].pilot)?.emblemIc ?? 'star';
    return { s: [md.legShape, md.legCount === 6 ? 6 : 4, md.torsoShape, md.armShape], u: UPGRADES.map((U) => lv[U.id] || 0),
      a: ADVANCED.filter((A) => m.adv?.[A.id]).map((A) => A.id), f: md.finish ?? null, p: [p.body, p.trim, p.decal, em], t: BODY_SECTIONS.map((S) => T[S.id] || 0) };
  },
  // a look off the wire, checked: each piece one the game has (else as built), or null if it isn't a look at all. em: one of
  // the pilots' emblem icons, else the friend's own icon
  cleanLook(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.s) || !Array.isArray(o.u) || !Array.isArray(o.p)) return null;
    const sh = (sec, v) => (BODY_SHAPES[sec].find((S) => S.id === v) || BODY_SHAPES[sec][0]).id, legs = sh('legs', o.s[0]);
    const body = paintColour(o.p[0]), trim = paintColour(o.p[1]), D = typeof o.p[2] === 'string' ? decalOf(o.p[2]) : null;
    return { legs, n: legs === 'spider' && o.s[1] === 6 ? 6 : 4, torso: sh('torso', o.s[2]), arms: sh('arms', o.s[3]),
      lv: upLevels({ upgrades: Object.fromEntries(UPGRADES.map((U, i) => [U.id, o.u[i]])) }),
      adv: Object.fromEntries(ADVANCED.map((A) => [A.id, Array.isArray(o.a) && o.a.includes(A.id)])),
      f: o.f === 'gold' || METALS.some((M) => M.id === o.f) ? o.f : null,
      p: body && trim && D ? { body, trim, decal: D.id } : { body: PAINT.armour, trim: PAINT.trim, decal: 'none' },
      em: typeof o.p[3] === 'string' && PILOTS.some((P) => P.emblemIc === o.p[3]) ? o.p[3] : this.peer?.av.icon ?? 'smile',
      t: Object.fromEntries(BODY_SECTIONS.map((S, i) => [S.id, Array.isArray(o.t) ? clamp(Math.floor(twN(o.t[i])), 0, BODY.max) : 0])) };
  },
  // #311: the friend's mech m drawn as their look L (cleanLook; null: the stock walker in their colour), on a model made afresh
  // as the clone's is (buildClone): the shapes, the upgrade pieces, the finish, the paint, then the tiers. The 💤 sprite moves
  // over and the old model's own geometry goes (as swapModel). Only the look: m's energy and hits are their page's, as before
  lookOn(m, L) {
    const P = this.peer, av = P.av, old = m.model;
    const md = L ? buildMech(PAINT, L.legs, L.n === 6 ? 6 : null, L.torso, L.arms) : buildMech({ ...PAINT, armour: av.color });
    if (L) { dressUpgrades(md, L.lv, L.adv); md.finish = L.f; }
    if (old?.icon) { md.root.add(old.icon); md.icon = old.icon; }
    else {
      const ic = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false, transparent: true, map: iconTex('sleep') }));
      ic.scale.set(2.4, 2.4, 1); ic.visible = false; ic.renderOrder = 7; md.root.add(ic); md.icon = ic;
    }
    if (old) { const keep = new Set(); md.root.traverse((o) => { if (o.geometry) keep.add(o.geometry); }); this.freeModel(old, keep); }
    m.model = md; scene.add(md.root);
    // (the pilot before the paint: setPilot paints a model that has its decals with this page's own paint). Its emblem is the
    // friend's pilot's (L.em), so the emblem decal and the badge on its back are the ones on the friend's own screen
    const em = L?.em ?? av.icon, pilot = { id: 'friend-' + av.icon + av.color + '-' + em, name: ' ', hex: av.color, emblemIc: em };
    setPilot({ mech: m }, pilot);
    if (L) { paintMech(md, L.p, pilot); Body.dress(md, L.t, m); }
    P.look = L;
    syncMechModel(m);
    return md;
  },
  // ---- sending ----
  // st, 30 a second (paused too: a paused friend stands still, and is left alone)
  pulse() {
    const P = this.peer; if (!P || Net.state !== 'together') return;
    const stop = this.isStopped(), m = Game.humans[0].mech;
    if (stop && !this.stopped && P.hi && !P.paused) this.giveNear();
    this.stopped = stop;
    // #311: the look, when it changes. #331: at the front of the line, and any older one not yet sent goes: a look is all the
    // friend needs to draw the mech, so it needn't wait behind the robots handed over as this page paused (the garage opening:
    // giveNear, a batch or more of 'give'), and an older look sent after it would draw the old build again
    { const lk = this.lookOf(), k = JSON.stringify(lk); if (k !== this.lookSent) { this.lookSent = k; P.q = P.q.filter((o) => o.e !== 'look'); P.q.unshift({ e: 'look', lk }); } }
    this.flush();
    const s = { t: 'st', k: P.inSeq, m: [m.pos.x, m.pos.y, m.pos.z, m.legHeading, m.torsoYaw, m.aimPitch, m.speed, m.phase % (Math.PI * 200)].map(r2), h: [Math.round(m.health), m.maxHealth], p: stop ? 1 : 0, d: m.state === 'down' ? r2(Math.max(0.01, m.downT)) : 0 };
    if (m.hop) s.j = r2(m.hop.y);
    if (m.swing) s.w = [m.swing.w, r2(m.swing.t)];
    if (m.charge) s.c = r2(m.charge.t);
    if (m.shield > 0) s.sh = 1;
    if (this.battle) s.b = 1;                            // #167 slice 8
    if (P.shots.length) s.s = P.shots.splice(0, TWO.shots);
    P.shots.length = 0;
    if (P.hi && P.m) {
      const q = P.m.pos, near = (r, R) => Math.hypot(r.pos.x - q.x, r.pos.z - q.z) < R;
      s.q = Game.squad.filter((r) => near(r, TWO.reach)).map((r) => [r.id, r.type, twHex(r.glowColor) ? r.glowColor : '#39e6ff', ...this.pose(r)]);
      const list = Game.robots.filter((r) => !r.net && r.state !== 'ally' && !Game.squad.includes(r) && near(r, P.known.has(r.nid) ? TWO.reach + 25 : TWO.reach))
        .sort((a, b) => flatDist(a, P.m) - flatDist(b, P.m)).slice(0, TWO.robots);
      let room = TWO.frame - JSON.stringify(s).length; s.r = [];
      const known = new Set();
      for (const r of list) {
        const a = [this.nid(r), ...this.pose(r)], n = JSON.stringify(a).length + 1; if (n > room) break;
        room -= n; s.r.push(a); known.add(r.nid);
        if (!P.known.has(r.nid)) this.say({ e: 'new', ...this.stat(r) });
      }
      P.known = known;
    }
    Net.send(s);
  },
  nid(r) { return (r.nid ||= `${Net.you}:${r.id}`); },
  // #298: robot r's mark across drops (see tag)
  from(r) { return (r.twFrom ||= `${this.tag}.${r.id}`); },
  // a robot's pose: numbers, then what its own animation needs
  pose(r) {
    const ai = r.ai || {}, x = {};
    if (r.air) x.a = r2(r.air.u || 0); for (const k of ['kickT', 'swipeT', 'throwT', 'axeOut', 'printT', 'sputter', 'stompT', 'shootT', 'smashT']) if (r[k] > 0) x[k] = r2(r[k]);
    if (r.under) x.u = 1; if (r.ringWait) x.g = 1; if (r.shock > 0) x.s = r2(r.shock); if (r.charge) x.c = 1;
    if (ai.w && typeof ai.w === 'string') x.w = ai.w;
    if (ai.aimT > 0 && ai.aimAt?.pos) { const c = aimPoint(ai.aimAt); x.at = [r2(ai.aimT), r2(c.x), r2(c.y), r2(c.z)]; }
    if (r.nj?.tries) x.n = r.nj.tries % 2; if (r.kn?.swipes) x.n = r.kn.swipes % 2;
    if (r.mv) x.mv = [r.mv.w, r2(r.mv.t || 0), r2(r.mv.pt || 0), r.mv.hit ? 1 : 0, r2(r.mv.len || 0)];
    if (r.repairBy?.repair) x.f = r.repairBy.repair.kind;
    const a = [r2(r.pos.x), r2(r.pos.y), r2(r.pos.z), r2(r.legHeading), r2(r.torsoYaw), r2(r.aimPitch || 0), r2(r.speed), r2(r.phase % (Math.PI * 200)), r2(r.lift || 0),
      r.state === 'down' ? 1 : 0, Math.round(r.health), String(ai.mode || 'stalk'), r2(twN(ai.t)), r2(twN(r.downT))];
    if (Object.keys(x).length) a.push(x);
    return a;
  },
  // what a robot is, said once as it comes into the friend's sight
  stat(r) {
    const s = { n: this.nid(r), u: this.from(r), y: r.type, k: r.wkey || null, H: r.maxHealth, l: r.wlevel || 1, g: r.glowColor, p: this.pose(r), z: r.downs, hm: r.home ? [r2(r.home.x), r2(r.home.z)] : null };
    if (r.swarm != null) s.s = r.swarm;
    if (r.crew != null) { const L = Game.robots.find((q) => q.id === r.crew); if (L) s.c = this.nid(L); }
    if (r.ring) s.rg = r.ring;
    if (Array.isArray(r.parts)) s.ps = r.parts;
    if (r.state === 'down') { s.hr = Object.fromEntries(Object.entries(r.harm).map(([a, b]) => [a, r2(b)])); s.by = r.beatenBy; s.lh = r.lastHitBy ?? null; }
    if (r.clone) s.cl = { of: 0, fired: 0 };
    // #308: the host's robots under this one's chunk key, each [nid, mark], so the joiner's page can tell which of them the
    // host still has (a robot paired with one it no longer has can pair again: Two.puppet)
    if (Net.you === 0 && r.wkey && !r.ring) s.kl = Game.robots.filter((q) => q.wkey === r.wkey && !q.net).slice(0, 8).map((q) => [this.nid(q), this.from(q)]);
    return s;
  },
  say(o) { if (this.peer) this.peer.q.push(o); },
  // the reliable line: one batch in flight; the next goes when the friend's st has acked it
  flush() {
    const P = this.peer, now = performance.now(); if (!P) return;
    if (P.m && P.hurtMe.length) { for (const h of P.hurtMe) this.say({ e: 'me', a: r2(h.a), w: h.w, x: r2(clamp(P.m.push.x, -60, 60)), z: r2(clamp(P.m.push.z, -60, 60)) }), P.m.push.set(0, 0, 0); P.hurtMe.length = 0; }
    for (const [n, h] of P.hurts) { if (h.a || h.s) this.say({ e: 'hurt', n, a: r2(h.a), s: r2(h.s), w: h.w, x: r2(h.x), z: r2(h.z) }); } P.hurts.clear();
    if (P.fly) { if (now - P.fly.at > TWO.resend) { P.fly.at = now; Net.send(P.fly.m); } return; }
    if (!P.q.length || now - (P.evAt || 0) < 80) return;
    const list = []; let n = 60;
    while (P.q.length) { const L = JSON.stringify(P.q[0]).length + 1; if (list.length && n + L > 3500) break; n += L; list.push(P.q.shift()); }
    P.fly = { at: now, m: { t: 'ev', n: ++P.seq, l: list } }; P.evAt = now; Net.send(P.fly.m);
  },
  // ---- receiving ----
  onSt(m) {
    const P = this.peer; if (!P || !P.hi || !P.m) return;
    const now = performance.now(), dt = P.stAt ? Math.min(250, now - P.stAt) : 0; P.stAt = now; P.clock = (P.clock || 0) + dt;
    if (P.fly && m.k === P.fly.m.n) P.fly = null;
    if (Array.isArray(m.m) && m.m.length === 8 && m.m.every((v) => Number.isFinite(v))) { P.snaps.push({ at: now, v: m.m.map((v) => clamp(v, -1e6, 1e6)) }); if (P.snaps.length > 30) P.snaps.shift(); }
    const b = P.m;
    if (Array.isArray(m.h)) { b.maxHealth = twN(m.h[1], 150, 1, 1e4); b.health = twN(m.h[0], b.maxHealth, 0, b.maxHealth); }
    P.paused = m.p === 1; b.away = P.paused;
    const bt = m.b === 1; if (bt !== P.battle) { P.battle = bt; this.battleSaid(bt); }   // #167 slice 8
    b.state = twN(m.d) > 0 ? 'down' : 'up'; b.downT = twN(m.d);
    P.hop = twN(m.j, 0, 0, 60);
    b.swing = Array.isArray(m.w) && typeof m.w[0] === 'string' && Object.hasOwn(WEAPON, m.w[0]) && WEAPON[m.w[0]].dur ? Object.assign(b.swing || {}, { w: m.w[0], t: twN(m.w[1], 0, 0, 5), hit: true }) : null;
    b.charge = null; b.shield = m.sh === 1 ? 1 : 0;   // (#311: its 🛡️ bubble shows while theirs has hits left; a hit on it is still their page's)
    if (Array.isArray(m.s)) for (const s of m.s.slice(0, TWO.shots)) this.ghost(s);
    if (Array.isArray(m.r)) for (const a of m.r.slice(0, TWO.robots)) if (Array.isArray(a) && twId(a[0])) { const r = P.robots.get(a[0]); if (r) this.take(r, a.slice(1), now); }
    for (const [n, r] of P.robots) if (P.clock - r.net.seen > 1000) this.drop(r);
    if (Array.isArray(m.q)) this.matesIn(m.q.slice(0, 6), now);
    this.dirty = true;
  },
  onEv(m) {
    const P = this.peer; if (!P || !P.hi || !Number.isInteger(m.n) || m.n !== P.inSeq + 1 || !Array.isArray(m.l)) return;
    P.inSeq = m.n;
    for (const o of m.l.slice(0, 200)) { if (!o || typeof o.e !== 'string' || !Object.hasOwn(this.EV, o.e)) continue; if (!this.peer) return; this.EV[o.e].call(this, o, P); }
  },
  EV: {
    new(o, P) { if (twId(o.n)) this.puppet(o, P); },
    // #311: the friend's mech's look (lookOf), when they came and each time it changed: their mech here is made anew with it
    look(o, P) {
      const L = this.cleanLook(o.lk); if (!L || !P.m) return;
      const k = JSON.stringify(L); if (k === P.lookKey) return;
      P.lookKey = k; this.lookOn(P.m, L);
    },
    hurt(o, P) {
      const r = this.mine(o.n); if (!r || r.state !== 'glitched') return;
      const w = typeof o.w === 'string' && (Object.hasOwn(WEAPON, o.w) || Object.hasOwn(ROBOT_HITS, o.w)) ? o.w : 'gun';
      r.push.x += twN(o.x, 0, -40, 40); r.push.z += twN(o.z, 0, -40, 40); r.hits[w] = (r.hits[w] || 0) + 1; r.hitFlash = Math.min(1, r.hitFlash + 0.3);
      const a = twN(o.a, 0, 0, 2000), s = twN(o.s, 0, 0, 1000);
      if (a > 0) hurtRobot(r, a, w); if (s > 0) shockRobot(r, s);
    },
    me(o) {
      if (this.isStopped()) return;
      const m = Game.humans[0].mech; if (m.state === 'down') return;
      m.push.x += twN(o.x, 0, -60, 60); m.push.z += twN(o.z, 0, -60, 60);
      hurtMech(m, twN(o.a, 0, 0, 500), typeof o.w === 'string' && Object.hasOwn(HIT_AREAS, o.w) ? o.w : 'hit');
    },
    // #167 slice 8: the friend's own weapon hit this player's mech in a Battle (only while both have it on, as this page sees it)
    bhit(o) {
      const m = Game.humans[0].mech; if (!this.fight() || this.isStopped() || m.state === 'down') return;
      m.push.x += twN(o.x, 0, -60, 60); m.push.z += twN(o.z, 0, -60, 60);
      const w = typeof o.w === 'string' && Object.hasOwn(WEAPON, o.w) ? o.w : 'gun';
      this.bhitting = true; try { hurtMech(m, twN(o.a, 0, 0, 500), BATTLE_AREAS[w] || 'hit'); } finally { this.bhitting = false; }
      if (m.state === 'down') this.ko();
    },
    // the friend's mech went down to this player's hits: the round is over
    ko() {
      if (!this.peer || !this.battle) return;
      if (this.round && !this.round.won) { this.round.both = true; this.winScreen(); return; }   // (both went down at once)
      if (this.round) return;
      this.round = { t: BATTLE.show, won: true, both: false }; this.winScreen();
      if (!Game.manual) Sfx.fixed();
    },
    // the friend wants to fix it, or take its parts: theirs, if it's down and nobody here is at it
    want(o) {
      const r = this.mine(o.n);
      if (r && r.state === 'down' && !r.repairBy && !Game.squad.includes(r)) this.give(r, 'want');
      else this.say({ e: 'no', n: String(o.n).slice(0, 14), y: r?.repairBy ? 1 : 0 });
    },
    give(o, P) {
      if (!twId(o.n)) return;
      let r = P.robots.get(o.n);
      if (!r) r = this.puppet(o, P); else this.fill(r, o);
      if (r) this.adopt(r, P);
      if (!r) { this.say({ e: 'back', n: o.n }); return; }   // #308: this page won't have it (it keeps its own of it): it goes back
      const h = Game.humans[0], W = this.wants.get(o.n); this.wants.delete(o.n);
      if (W && !this.isStopped()) chooseFor(h, r, W.choice, W.name, W.picks);
    },
    no(o) { if (this.wants.delete(o.n) && o.y === 1) this.toast('Your friend is fixing that one'); },
    // #308: a robot this page handed over (give) that the friend's page said no to: it's this page's own again, and isn't
    // handed over again this time together (a pause or the sweep would only send it back and forth)
    back(o, P) {
      const r = twId(o.n) && P.robots.get(o.n); if (!r || !r.net || !r.twGave) return;
      const { board, wires, faults } = r; this.adopt(r, P); r.twHeld = true;
      if (r.state === 'down' && wires) Object.assign(r, { board, wires, faults });   // (its board as it was: adopt deals a new one)
    },
    // #298: the host's page has this robot already (a copy a drop left there): this page's goes, unless it's one it keeps
    dup(o) {
      if (Net.you !== 1) return;
      const r = this.mine(o.n); if (!r || this.keeps(r)) return;
      this.peer.known.delete(r.nid); this.unlist(r); this.away(r);
    },
    // fixed or taken apart by the friend: gone here too, for this session (nothing goes in this child's record)
    gone(o, P) {
      if (twKey(o.k)) { World.gone.add(o.k); }
      const r = twId(o.n) && P.robots.get(o.n); if (!r) return;
      Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 45, SPARK_ZAP, 9); const k = loud(r.pos); if (k > 0) Sfx.fixed();
      this.drop(r);
    },
    part(o) {
      if (!twKey(o.k)) return; World.taken.add(o.k); this.partAsks.delete(o.k);
      const q = Hidden.list.find((c) => c.wkey === o.k && !c.found); if (!q) return;
      q.found = true; q.foundBy = 'friend'; scene.remove(q.g); Sparks.burst(q.x, groundH(q.x, q.z) + 1, q.z, 24, SPARK_GLINT, 6);
    },
    // a world part: the host's page settles who has it (the joiner asks; the host's own steps take it at once).
    // No only when the host's own player took it while together this time. Anything else is the joiner's: a chunk this
    // page hasn't loaded (far apart), a part in this child's saved record only (each sees their own world for those),
    // or one already given that the joiner asks again for (the answer was lost, or a rejoin came first).
    wantpart(o) {
      if (Net.you !== 0 || !twKey(o.k)) return;
      if (this.hostTook.has(o.k)) { this.say({ e: 'nopart', k: o.k }); return; }
      World.taken.add(o.k);
      const q = Hidden.list.find((c) => c.wkey === o.k && !c.found);
      if (q) { q.found = true; q.foundBy = 'friend'; scene.remove(q.g); Sparks.burst(q.x, groundH(q.x, q.z) + 1, q.z, 24, SPARK_GLINT, 6); }
      this.say({ e: 'givepart', k: o.k });
    },
    givepart(o) {
      if (!twKey(o.k) || !this.partAsks.delete(o.k)) return;
      const q = Hidden.list.find((c) => c.wkey === o.k && !c.found); if (q) Hidden.take(q, Game.humans[0]);
    },
    nopart(o) {
      if (!twKey(o.k)) return; this.partAsks.delete(o.k);
      const q = Hidden.list.find((c) => c.wkey === o.k && !c.found); if (q) { World.taken.add(o.k); q.found = true; q.foundBy = 'friend'; scene.remove(q.g); }
    },
    kit(o) {
      if (!twId(o.n) || Kits.list.some((k) => k.nid === o.n)) return;
      const k = Kits.drop({ pos: { x: twN(o.x) - 4, z: twN(o.z) }, legHeading: 0, wlevel: twN(o.l, 1, 1, 500) | 0 }, true); k.nid = o.n;
    },
    kitgone(o) {
      const k = Kits.list.find((c) => (twId(o.n) && c.nid === o.n) || (twKey(o.k) && c.wkey === o.k)); if (!k) return;
      Kits.list.splice(Kits.list.indexOf(k), 1); scene.remove(k.g); Sparks.burst(k.x, groundH(k.x, k.z) + 1.2, k.z, 24, SPARK_MEND, 7);
    },
    smash(o) {
      if (!twKey(o.k)) return; World.broken.add(o.k);
      const p = Props.list.find((q) => q.wkey === o.k && !q.broken); if (!p) return;
      this.quiet = true; try { Props.smash(p, 'gun', twN(o.x, 1, -1e3, 1e3), twN(o.z, 0, -1e3, 1e3)); } finally { this.quiet = false; }
    },
    summit(o) {
      if (!twKey(o.k)) return; const sm = World.summits.get(o.k);
      this.quiet = true; try { if (sm && !sm.up) World.summitUp(sm); else World.summitsUp.add(o.k); } finally { this.quiet = false; }
    },
  },
  // the joiner, together, stands on world part q: ask the host's page (true: not this page's yet)
  askPart(q) {
    if (!this.peer?.hi || Net.you !== 1 || Net.state !== 'together') return false;
    const now = performance.now(), at = this.partAsks.get(q.wkey);
    if (at == null || now - at > 3000) { this.partAsks.set(q.wkey, now); this.say({ e: 'wantpart', k: q.wkey }); }
    return true;
  },
  mine(n) { return twId(n) ? Game.robots.find((r) => r.nid === n && !r.net) || null : null; },
  // ---- the friend's robots here ----
  puppet(o, P) {
    let r = P.robots.get(o.n);
    if (r) { this.fill(r, o); return r; }
    if (typeof o.y !== 'string' || !Object.hasOwn(ROBOT_TYPES, o.y) || !P.m) return null;
    if (P.robots.size >= 64 || this.mine(o.n)) return null;
    // both pages have this chunk's robots: the host's stay. #308 (Dad's L): robot by robot. The joiner's untouched ones go for
    // the host's, but one this page keeps (beaten, being fixed, a squadmate: Two.keeps, as #298's copies below) stays, and the
    // host's copy of that robot isn't drawn here, so none shows twice. A copy a drop left (the host's mark) is #298's, below;
    // one this page brought out on its own pairs with one host robot of its type under that key, and keeps that pair (twTwin:
    // the host tells of a robot again each time it comes back in reach)
    if (twKey(o.k)) {
      const own = Game.robots.filter((q) => q.wkey === o.k && !q.net && q.state !== 'ally' && !Game.squad.includes(q)), pre = o.n[0];
      if (pre === '1' && own.some((q) => this.nid(q)[0] === '0')) return null;
      if (pre === '0') {
        // what the host has under this key (kl, each [nid, mark]; a page without it: as if it has them all). A pair whose host
        // robot is gone (swept, its chunk gone, brought out again under a new nid) is let go, so this page's robot can pair again;
        // and a copy a drop left whose host original is gone (replaced while apart) can pair too: else it showed twice
        const kl = Array.isArray(o.kl) ? o.kl.slice(0, 8).filter((e) => Array.isArray(e) && twId(e[0])) : null;
        const has = (n) => !kl || kl.some((e) => e[0] === n), hasMark = (u) => !kl || kl.some((e) => e[1] === u);
        for (const q of Game.robots) if (q.twTwin && !q.net && q.wkey === o.k && q.twTwin !== o.n && !has(q.twTwin)) q.twTwin = null;
        // the joiner's untouched ones go for the host's. One still paired (twTwin) stays though it isn't kept any more (beaten,
        // it rebooted): its host robot isn't drawn here, so taking it would leave that robot shown nowhere on this page. It goes
        // only when its pair goes (just above), and till then each page keeps its own copy of that robot (Dad's decision on M, #308)
        for (const q of own) if (this.nid(q)[0] === '1' && !this.keeps(q) && !q.twTwin) { this.unlist(q); this.away(q); }
        const mineOnly = (q) => !q.twFrom || q.twFrom.startsWith(this.tag + '.') || !hasMark(q.twFrom);
        const twin = Game.robots.find((q) => q.twTwin === o.n && !q.net) || Game.robots.find((q) => !q.net && !q.twTwin && q.wkey === o.k && q.type === o.y
          && this.keeps(q) && mineOnly(q) && this.nid(q)[0] === '1');
        if (twin) { twin.twTwin = o.n; return null; }
      }
    }
    // #298: this page has its own copy of the robot already (one a drop left, by its mark): the host's stays, as for a chunk's
    // robots above. The host's page says no to the joiner's ('dup', so the joiner's copy goes); the joiner's page lets its
    // copy go for the host's. A copy beaten, being fixed or in the squad is never taken away: then each page keeps its own
    if (twFrom(o.u)) {
      const q = Game.robots.find((c) => !c.net && c.twFrom === o.u);
      if (q && Net.you === 0) { this.say({ e: 'dup', n: o.n }); return null; }
      // (#308: a kept one is paired with the host's copy, so it isn't paired with another host robot as well; one paired with
      // another already leaves this one drawn, so no host robot is hidden twice)
      if (q && !this.keeps(q)) { this.unlist(q); this.away(q); } else if (q && (!q.twTwin || q.twTwin === o.n)) { q.twTwin = o.n; return null; }
    }
    const p = Array.isArray(o.p) ? o.p : [], x = twN(p[0]), z = twN(p[2]);
    r = o.y === 'clone' ? spawnClone({ mech: P.m, idx: 0 }, x, z) : spawnRobot(o.y, x, z); if (!r) return null;
    r.net = { snaps: [], seen: P.clock || 0, aim: null }; r.nid = o.n; P.robots.set(o.n, r);
    this.fill(r, o);
    if (Number.isInteger(o.s)) {
      const map = (P.swarms ||= new Map()); let id = map.get(o.s);
      if (id == null || !Game.swarms[id]) { id = nextSwarm++; map.set(o.s, id); Game.swarms[id] = { id, n: 1, wp: null, wpUntil: 0, seen: -1e9, kit: r.downs > 0 }; }
      r.swarm = id; r.orbitA = Math.random() * 6;
    }
    if (twId(o.c)) { r.crewNid = o.c; for (const q of Game.robots) if (q.crewNid) { const L = Game.robots.find((c) => c.nid === q.crewNid); q.crew = L ? L.id : q.id; } }
    if (r.ring) { const g = World.rings.get(r.ring); if (g && g.state !== 'won') g.champ = r; }
    const pos = [x, twN(p[1], groundH(x, z)), z]; r.pos.set(...pos);
    return r;
  },
  fill(r, o) {
    if (twKey(o.k)) r.wkey = o.k;
    if (twFrom(o.u)) r.twFrom = o.u;
    r.maxHealth = twN(o.H, r.maxHealth, 1, 1e5); r.wlevel = twN(o.l, 1, 1, 1000) | 0; r.downs = twN(o.z, 0, 0, 1000) | 0;
    if (twHex(o.g) && o.g !== r.glowColor) setGlowColor(r, o.g);
    if (Array.isArray(o.hm)) r.home = { x: twN(o.hm[0]), z: twN(o.hm[1]) };
    if (twKey(o.rg)) r.ring = o.rg;
    if (Array.isArray(o.ps)) r.parts = o.ps.filter((id) => typeof id === 'string' && Object.hasOwn(PARTS, id) && ROBOT_TYPES[r.type].parts.includes(id)).slice(0, 12);
    r.harm = {}; if (isObj(o.hr)) for (const [k, v] of Object.entries(o.hr).slice(0, 16)) if (/^\w{1,10}$/.test(k)) r.harm[k] = twN(v, 0, 0, 1e5);
    const how = (w) => (w === 'em' || (typeof w === 'string' && (Object.hasOwn(WEAPON, w) || Object.hasOwn(ROBOT_HITS, w))) ? w : null);
    r.beatenBy = how(o.by); r.lastHitBy = how(o.lh);
    if (Array.isArray(o.p) && r.net) { const s = r.net.seen; this.take(r, o.p, performance.now()); r.net.seen = Math.max(s, this.peer?.clock || 0); }
  },
  take(r, a, now) {
    if (!r.net || a.length < 14 || !a.slice(0, 11).every((v) => Number.isFinite(v))) return;
    const N = r.net, T = ROBOT_TYPES[r.type], X = isObj(a[14]) ? a[14] : {}, was = r.state;
    N.seen = this.peer?.clock || 0;
    N.snaps.push({ at: now, v: a.slice(0, 9).map((v) => clamp(v, -1e6, 1e6)) }); if (N.snaps.length > 30) N.snaps.shift();
    r.health = clamp(a[10], 0, r.maxHealth);
    const ally = N.ally;
    r.state = a[9] === 1 ? 'down' : ally ? 'ally' : 'glitched';
    r.downT = twN(a[13], 0, 0, 1e4);
    let mode = typeof a[11] === 'string' && /^[a-zA-Z]{1,10}$/.test(a[11]) ? a[11] : 'stalk';
    const cfg = r.type === 'knight' ? KNIGHT : r.type === 'centipede' ? CENTIPEDE : r.type === 'razor' ? RAZOR : null;
    if (cfg) {
      const ok = typeof X.w === 'string' && /^(sword|axe|laser|crunch|dig|stomp|shoot|smash)$/.test(X.w) && Object.hasOwn(cfg, X.w) && cfg[X.w].windup > 0;
      if (ok) r.ai.w = X.w; else if (mode === 'windup') mode = 'stalk';
    }
    r.ai.mode = mode; r.ai.t = twN(a[12], 0, 0, 1000);
    r.air = X.a != null ? { u: twN(X.a, 0, 0, 1) } : null;
    for (const k of ['kickT', 'swipeT', 'throwT', 'axeOut', 'printT', 'sputter', 'stompT', 'shootT', 'smashT']) r[k] = twN(X[k], 0, 0, 60);
    r.under = X.u === 1; r.ringWait = X.g === 1; r.shock = twN(X.s, 0, 0, 1e4); r.charge = null;
    if (X.n === 0 || X.n === 1) { if (r.type === 'knight') (r.kn ||= { swipes: 0 }).swipes = X.n; else if (r.type === 'ninja') (r.nj ||= { tries: 0 }).tries = X.n; }
    if (Array.isArray(X.at)) { const p = new V3(twN(X.at[1]), twN(X.at[2]), twN(X.at[3])); r.ai.aimT = twN(X.at[0], 0, 0, 60); r.ai.aimAt = { pos: p.setY(p.y - aimPoint({ pos: new V3() }).y) }; } else { r.ai.aimT = 0; r.ai.aimAt = null; }
    r.mv = r.type === 'centipede' && Array.isArray(X.mv) && /^(laser|crunch|dig)$/.test(X.mv[0]) ? { w: X.mv[0], t: twN(X.mv[1], 0, 0, 60), pt: twN(X.mv[2], 0, 0, 60), hit: X.mv[3] === 1, len: twN(X.mv[4], 0, 0, 200), ph: null } : null;
    r.repairBy = r.state === 'down' && ['fix', 'parts', 'home'].includes(X.f) ? (r.repairBy || { friend: true, repair: { kind: X.f, r } }) : null;
    if (was === 'glitched' && r.state === 'down') {
      r.downs = Math.max(1, r.downs); r.shock = 0;
      Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 40, SPARK_HOT, 10); const k = loud(r.pos); if (k > 0) Sfx.powerDown(k);
    } else if (was === 'down' && r.state === 'glitched') { Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 30, SPARK_ZAP, 8); const k = loud(r.pos); if (k > 0) Sfx.reboot(k); }
  },
  // between the two snaps round `interp` ms ago (a jump past `snap` m is taken at once)
  lerpSnap(S, jump = TWO.snap) {
    if (!S.length) return null;
    const rt = performance.now() - TWO.interp; let i = S.length - 1; while (i > 0 && S[i].at > rt) i--;
    const A = S[i], B = S[Math.min(i + 1, S.length - 1)]; let t = B.at > A.at ? clamp((rt - A.at) / (B.at - A.at), 0, 1) : 1;
    if (Math.hypot(B.v[0] - A.v[0], B.v[2] - A.v[2]) > jump) t = 1;
    return B.v.map((v, k) => (k === 3 || k === 4 ? A.v[k] + wrapAngle(v - A.v[k]) * t : k === 7 ? (Math.abs(v - A.v[k]) > 20 ? v : lerp(A.v[k], v, t)) : lerp(A.v[k], v, t)));
  },
  puppetPose(r) {
    const v = this.lerpSnap(r.net.snaps); if (!v) return;
    r.pos.set(v[0], v[1], v[2]); r.legHeading = v[3]; r.torsoYaw = v[4]; r.aimPitch = v[5]; r.speed = v[6]; r.phase = v[7]; r.lift = v[8];
  },
  puppetTick(r, dt) {
    r.t += dt; this.puppetPose(r);
    if (r.push.x || r.push.z) r.push.set(0, 0, 0);
    r.input.throttle = r.input.turn = 0; r.input.attack = r.input.boost = false;
    robotGlow(r, dt);
    r.sparkT -= dt; if (r.sparkT <= 0) { r.sparkT = 0.3 + Math.random(); if (r.state === 'glitched' && !r.under) Sparks.burst(r.pos.x, r.pos.y + ROBOT_TYPES[r.type].hitY, r.pos.z, 4, SPARK_HOT, 5); }
    r.hitFlash = Math.max(0, r.hitFlash - dt * 6); r.flash = Math.max(0, (r.flash || 0) - dt); r.recoil = Math.max(0, (r.recoil || 0) - dt / MUZZLE.recoil);
  },
  mechTick(m, dt) {
    const P = this.peer; if (!P) return;
    const was = m.legHeading, v = this.lerpSnap(P.snaps); if (v) { m.pos.set(v[0], v[1], v[2]); m.legHeading = v[3]; m.torsoYaw = v[4]; m.aimPitch = v[5]; m.speed = v[6]; m.phase = v[7]; }
    m.turnVel = damp(m.turnVel, clamp(wrapAngle(m.legHeading - was) / Math.max(dt, 1e-3), -2, 2), 10, dt);
    m.hop = P.hop > 0 ? { y: P.hop, v: 0, peak: P.hop } : null;
    m.flash = Math.max(0, (m.flash || 0) - dt); m.recoil = Math.max(0, (m.recoil || 0) - dt / MUZZLE.recoil);
    m.glow = m.state === 'down' ? (m.downT > PLAYER.warnTime ? 0.03 : Math.sin(Game.ticks * DT * 12) > 0.3 ? 1 : 0.03) : 1;
    m.slump = approach(m.slump, m.state === 'down' ? 1 : 0, dt * 1.6);
  },
  matesIn(list, now) {
    const keep = new Set();
    for (const a of list) {
      if (!Array.isArray(a) || !Number.isInteger(a[0]) || typeof a[1] !== 'string' || !Object.hasOwn(ROBOT_TYPES, a[1]) || a[1] === 'clone' || keep.has(a[0])) continue;
      let r = this.mates.get(a[0]);
      if (r && r.type !== a[1]) { freeModel(r.model); r = null; }
      if (!r) { r = spawnRobot(a[1], twN(a[3]), twN(a[5])); Game.robots.splice(Game.robots.indexOf(r), 1); r.net = { snaps: [], seen: 0, ally: true }; r.state = 'ally'; this.mates.set(a[0], r); if (twHex(a[2])) setGlowColor(r, a[2]); }
      keep.add(a[0]); this.take(r, a.slice(3), now);
    }
    for (const [k, r] of this.mates) if (!keep.has(k)) { freeModel(r.model); this.mates.delete(k); }
  },
  // a puppet goes from this page (out of the friend's sight of it, or fixed)
  drop(r) {
    this.peer?.robots.delete(r.nid); this.away(r);
    const g = World.rings.get(r.ring); if (g && g.state !== 'won' && !g.champ) World.ringChamp(g);   // (its fight starts again, as when a chunk comes back)
  },
  away(r) {
    const by = Game.humans.find((h) => h.repair?.r === r); if (by) cancelRepair(by);
    r.net = null; removeRobot(r);
    for (const g of World.rings.values()) if (g.champ === r) g.champ = null;
  },
  // its key out of World.live without marking it gone
  unlist(r) { const L = World.live.get(r.wkey); if (!L) return; const i = L.indexOf(r); if (i >= 0) L.splice(i, 1); if (!L.length) World.live.delete(r.wkey); },
  // hand robot r to the friend: it's a puppet here from now on
  give(r, why) {
    const P = this.peer; if (!P || r.net) return;
    if (r.repairBy) cancelRepair(r.repairBy);
    this.say({ e: 'give', ...this.stat(r) });
    this.unlist(r); P.known.delete(r.nid); r.twGave = true;
    r.net = { snaps: [], seen: (P.clock || 0) + 2500 }; P.robots.set(r.nid, r);
    this.take(r, this.pose(r), performance.now()); r.net.seen = (P.clock || 0) + 2500;
  },
  // a fix or a take-apart open here on r: it stays this page's, even while this page is paused or asleep (the board waits)
  fixingHere(r) { return Game.humans.some((h) => h.repair?.r === r); },
  // #298: a copy this page never lets go for the friend's: beaten, being fixed, or a squadmate
  keeps(r) { return r.state !== 'glitched' || !!r.repairBy || this.fixingHere(r) || Game.squad.includes(r); },
  giveNear() {
    const P = this.peer; if (!P?.m || P.paused) return;
    for (const r of [...Game.robots]) if (!r.net && !r.twHeld && r.state !== 'ally' && !Game.squad.includes(r) && !this.fixingHere(r) && flatDist(r, P.m) < TWO.reach) this.give(r);
  },
  // World's sweep or a ring's chunk going: r is far from here, but not from the friend: theirs (true)
  hand(r) { const P = this.peer; if (!P?.m || r.net || r.twHeld || this.fixingHere(r) || P.paused || flatDist(r, P.m) > TWO.reach) return false; this.give(r); return true; },
  // a puppet is this page's own from now on
  adopt(r, P, parting = false) {
    if (!r.net) return;
    P.robots.delete(r.nid); r.net = null; r.repairBy = null; r.crewNid = null; r.twGave = false;
    if (parting && r.wkey && World.gone.has(r.wkey) && !r.ring && !World.live.has(r.wkey) && r.state === 'glitched') { this.away(r); return; }
    r.air = null; r.mv = null; r.dash = null; r.under = false; r.charge = null; r.ai.aimT = 0; r.ai.aimAt = null; r.push.set(0, 0, 0);
    r.ai.think = 0; r.ai.alert = 0; r.ai.t = 0.6; r.ai.mode = r.state === 'down' ? 'off' : 'recover';
    r.pos.y = groundH(r.pos.x, r.pos.z) + Math.max(0, r.lift || 0); r.lift = Math.max(0, r.lift || 0);
    if (r.state === 'down') { r.shock = 0; dealBoard(r, r.beatenBy === 'em'); r.downT = Math.max(r.downT, 3); }
    if (r.wkey && !r.ring) { const L = World.live.get(r.wkey); if (L) { if (!L.includes(r)) L.push(r); } else { const N = [r]; if (ROBOT_TYPES[r.type].boss) N.boss = r.type; World.live.set(r.wkey, N); } }
    if (r.ring) { const g = World.rings.get(r.ring); if (g) g.champ = r; }
  },
  // ---- #167 slice 8: Battle ----
  // Opt-in on both pages (Dad's 1 b): hits land only while both have it on. A knockdown by the friend ends the round: the "I win!"
  // screen on both, then both mechs reboot with full energy, at their checkpoints if they've reached one, else where they stand
  // (2 b). Nothing is lost and nothing is saved (3 a). Robots leave both fighting mechs alone and squadmates stay out (4 b). The
  // FIRE button and the weapon in hand hit the friend's mech too (5 a), each mech as built (6 a): the hitter's page works out the
  // hit with its own weapons and upgrades, and the friend's page takes it off their energy as any hit is (shield, areas).
  armed() { const P = this.peer; return !!(this.battle && P?.hi && P.m && P.battle); },
  fight() { return this.armed() && !this.round && !this.peer.paused; },
  // a fighting mech: robots leave it alone, and only a Battle hit hurts it
  shielded(m) { return !!m && this.armed() && (m === this.peer.m || m === Game.humans[0]?.mech); },
  // the friend's mech, as a target for this player's mech m's hits (null when it isn't one)
  foe(m) { return m?.human && m === Game.humans[0]?.mech && this.fight() && this.peer.m.state !== 'down' ? this.peer.m : null; },
  setBattle(on) {
    on = !!on; if (on && !this.peer?.hi) return false;
    if (on === this.battle) return true;
    this.battle = on; if (!on) this.battleEnd();
    if (this.peer) { const both = this.armed(); this.toast(on ? (both ? 'Battle on!' : 'Battle is on for you') : 'Battle off', on ? (both ? 'FIRE hits your friend\'s mech now. Robots leave you both alone.' : 'It starts when your friend turns it on too.') : '', this.av()); this.pulse(); }
    this.battleDraw(); return true;
  },
  battleSaid(on) {
    if (on) this.toast(this.battle ? 'Battle on!' : 'Your friend wants to battle!', this.battle ? 'FIRE hits your friend\'s mech now. Robots leave you both alone.' : 'Turn on Battle in the pause menu to fight.');
    else if (this.battle) this.toast('Your friend turned Battle off');
    this.battleDraw();
  },
  // this player's weapon hit the friend's mech m: sparks here, the hit to the friend's page (their energy is theirs)
  strike(m, dmg, w, dx, dz, at) {
    const P = this.peer; if (!P || !(dmg > 0)) return;
    const L = Math.hypot(dx, dz) || 1, pk = (WEAPON[w]?.push || 0) * 0.5;
    if (at) { if (w === 'em') { Sparks.burst(at.x, at.y, at.z, 22, SPARK_ZAP, 7); Impacts.flash(at, 1.4); } else { Sparks.burst(at.x, at.y, at.z, 18, SPARK_HOT, 9); Impacts.flash(at, 1.6); } }
    const k = loud(m.pos); if (k > 0) (w === 'gun' || w === 'rail' ? Sfx.ping(k) : Sfx.whack(k));
    this.say({ e: 'bhit', a: r2(Math.min(dmg, 500)), w, x: r2(clamp(dx / L * pk, -60, 60)), z: r2(clamp(dz / L * pk, -60, 60)) });
    this.dealt += dmg;
  },
  // this player's mech went down to the friend's hits: the round is over, the friend won
  ko() {
    if (this.round) { if (this.round.won) { this.round.both = true; this.winScreen(); } return; }
    this.round = { t: BATTLE.show, won: false, both: false }; this.say({ e: 'ko' }); this.winScreen();
  },
  winScreen() {
    const R = this.round, el = $('battleWin'); if (!R) { el.classList.remove('on'); return; }
    const me = this.av(), fr = this.peer?.av || me;
    el.innerHTML = R.both ? `<div class="bw-face two">${this.face(me)}${this.face(fr)}</div><b>Both down!</b><small>Rebooting with full energy...</small>`
      : `<div class="bw-face">${this.face(R.won ? me : fr)}</div><b>I win!</b><small>${R.won ? 'You won the battle!' : 'Your friend won this one!'} Rebooting with full energy...</small>`;
    el.classList.add('on');
  },
  // each tick: the winner screen runs out, then this player's mech reboots
  battleTick(dt) { const R = this.round; if (!R) return; R.t -= dt; if (R.t <= 0) this.battleEnd(); },
  battleEnd() {
    if (!this.round) { this.battleDraw(); return; }
    this.round = null; $('battleWin').classList.remove('on');
    const h = Game.humans[0]; if (h) battleReboot(h.mech);
    this.battleDraw();
  },
  battleDraw() {
    const el = $('battleTag'), live = this.armed();
    el.classList.toggle('on', this.battle); el.classList.toggle('live', live);
    if (this.battle) el.innerHTML = `${icon('sword')}<span>BATTLE</span>${live ? '' : '<small>waiting for your friend</small>'}`;
    for (const id of ['tmBattle', 'battleB']) $(id).setAttribute('aria-pressed', String(this.battle));
    if (typeof drawPauseMenu === 'function' && Game.paused) drawPauseMenu();
  },
  // ---- the hooks in the game ----
  // a hit on a puppet goes to its owner
  hitPuppet(r, a, w, s = 0) {
    const P = this.peer; if (!P) return; let h = P.hurts.get(r.nid); if (!h) P.hurts.set(r.nid, h = { a: 0, s: 0, x: 0, z: 0, w });
    h.a += Math.max(0, a); h.s += s; h.x += r.push.x; h.z += r.push.z; if (a > 0) h.w = w; r.push.set(0, 0, 0);
  },
  // a robot of this page's hits the friend's mech: their page takes it off their energy
  hurtPeer(m, amount, how) { const P = this.peer; if (!P || P.paused || m.state === 'down') { m.push.set(0, 0, 0); return 0; } P.hurtMe.push({ a: amount, w: how }); if (P.hurtMe.length > 40) P.hurtMe.shift(); return amount; },
  want(h, r, choice, name, picks) {
    this.wants.set(r.nid, { choice, name, picks, at: performance.now() }); this.say({ e: 'want', n: r.nid }); return { ok: false, why: 'asked' };
  },
  fixed(r) { if (this.peer && !Game.squad.includes(r)) this.say({ e: 'gone', n: this.nid(r), k: r.ring ? null : r.wkey || null }); },
  did(e, o) { if (this.peer && !this.quiet) this.say({ e, ...o }); },
  shot(kind, a, b, owner, spd, range) {
    const P = this.peer; if (!P || this.quiet || P.shots.length >= TWO.shots) return;
    P.shots.push([kind, ...[a.x, a.y, a.z, b.x, b.y, b.z].map((v) => Math.round(v * 1000) / 1000), owner?.human ? 'p' : owner?.type && owner.nid ? owner.nid : 0, owner?.type && owner.state === 'glitched' ? 1 : 0, Math.round(spd || 0), Math.round(range || 0)]);
  },
  // the friend's shots, only to see
  ghost(s) {
    if (!Array.isArray(s) || !s.slice(1, 7).every((v) => Number.isFinite(v) && Math.abs(v) < 1e6)) return;
    const P = this.peer, a = new V3(s[1], s[2], s[3]), b = new V3(s[4], s[5], s[6]), from = s[7] === 'p' ? P.m : twId(s[7]) ? P.robots.get(s[7]) : null, k = s[0];
    if (Game.paused) return;
    this.quiet = true;
    try {
      if (k === 'railfx') RailFx.fire(a, b);
      else if (k === 'axe') { if (from?.type === 'knight') Axes.throw(from, Math.atan2(-b.x, -b.z)).ghost = true; }
      else if (typeof k === 'string' && (Object.hasOwn(WEAPON, k) || Object.hasOwn(ROBOT_HITS, k)) && b.length() > 0.1) {
        Bullets.fire(a, b.normalize(), from, k, 0, twN(s[10], 60, 1, 400), twN(s[9], 60, 5, 400));
        const q = Bullets.list[Bullets.list.length - 1]; if (q) { q.ghost = true; q.foe = s[8] === 1; q.look = WEAPON[k] ? k : q.foe ? 'foe' : 'ally';  }
        const L = loud(a); if (L > 0) Sfx.ping(0.35 * L);
      }
      if (from) { from.flash = MUZZLE.flash; from.recoil = 1; from.barrel = (from.barrel || 0) ^ 1; }
    } finally { this.quiet = false; }
    P.shotsIn++;
  },
  // each frame: a line gone quiet is dropped; the friend's squad moves (and, while paused here, nothing else)
  frame(dt) {
    const P = this.peer, now = performance.now(); if (!P) return;
    if (Net.state === 'together' && now - (Net.heardAt || now) > TWO.silent) { Net.lost(true); return; }
    if (P.m && Game.paused) this.mechTick(P.m, dt);
    for (const r of this.mates.values()) { this.puppetTick(r, dt); syncRobotModel(r, dt); }
    for (const [n, W] of this.wants) if (now - W.at > 4000) this.wants.delete(n);
  },
  // the friend's face over their mech, or an arrow at the edge pointing to them
  view(cam) {
    const tag = $('peerTag'), arr = $('peerArrow'), P = this.peer;
    if (!P?.m || !P.hi) { tag.classList.remove('on'); arr.classList.remove('on'); return; }
    if (P.faced !== P.av) { P.faced = P.av; tag.innerHTML = arr.querySelector('.fc').innerHTML = this.face(P.av); }
    const W = innerWidth, H = innerHeight, v = P.m.pos.clone(); v.y += 8.2; cam.updateMatrixWorld(); v.project(cam);
    const behind = v.z > 1, sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
    if (!behind && sx > 24 && sx < W - 24 && sy > 24 && sy < H - 24) {
      tag.style.transform = `translate(${sx}px,${sy}px)`; tag.classList.add('on'); arr.classList.remove('on'); P.shown = { on: 'tag', x: sx, y: sy }; return;
    }
    let dx = sx - W / 2, dy = sy - H / 2; if (behind) { dx = -dx; dy = -dy; } if (!dx && !dy) dy = 1;
    const l = 42, rr = W - 42, t = Math.min(H / 2, 84);
    const place = (b) => { const k = Math.min(dx > 0 ? (rr - W / 2) / dx : dx < 0 ? (l - W / 2) / dx : Infinity, dy > 0 ? (b - H / 2) / dy : dy < 0 ? (t - H / 2) / dy : Infinity); return [clamp(W / 2 + dx * Math.abs(k), l, rr), clamp(H / 2 + dy * Math.abs(k), t, b)]; };
    let [ax, ay] = place(Math.max(t + 1, H - 42));
    if (touch.state.touchMode && ay > H - 196 && (ax < 200 || ax > W - 240)) [ax, ay] = place(Math.max(t + 1, H - 196));
    else if (!touch.state.touchMode && ay > H - 120 && Math.abs(ax - W / 2) < 230) [ax, ay] = place(Math.max(t + 1, H - 126));   // (clear of the weapons)
    arr.style.transform = `translate(${ax}px,${ay}px)`; arr.querySelector('.pt').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    arr.classList.add('on'); tag.classList.remove('on'); P.shown = { on: 'arrow', x: ax, y: ay };
  },
  // for the hooks
  status() {
    const P = this.peer, m = P?.m;
    return { on: this.on, page: this.page, msg: this.msg, calm: this.calm, entry: this.entry.slice(), net: Net.state, code: Net.code, you: Net.you, available: Net.available(), sent: Net.sent, got: Net.got,
      peer: P ? { av: P.av, hi: P.hi, paused: P.paused, shown: P.shown || null, shotsIn: P.shotsIn, queue: P.q.length + (P.fly ? 1 : 0), m: m ? { x: r3(m.pos.x), y: r3(m.pos.y), z: r3(m.pos.z), health: m.health, max: m.maxHealth, state: m.state, heading: r3(m.legHeading), swing: m.swing?.w ?? null } : null,
        puppets: [...P.robots.values()].map((r) => ({ nid: r.nid, id: r.id, type: r.type, state: r.state, health: r3(r.health), x: r3(r.pos.x), z: r3(r.pos.z), key: r.wkey ?? null, fixing: !!r.repairBy, mode: r.ai.mode })) } : null,
      own: Game.robots.filter((r) => !r.net).map((r) => ({ nid: r.nid ?? null, id: r.id, type: r.type, state: r.state, health: r3(r.health), x: r3(r.pos.x), z: r3(r.pos.z), key: r.wkey ?? null })),
      mates: [...this.mates.values()].map((r) => ({ type: r.type, x: r3(r.pos.x), z: r3(r.pos.z), name: r.name, state: r.state })), mechs: Game.mechs.length,
      battle: { me: this.battle, friend: !!P?.battle, friendPaused: !!P?.paused, stopped: this.isStopped(), armed: this.armed(), fight: this.fight(), round: this.round ? { ...this.round, t: r3(this.round.t) } : null, dealt: r3(this.dealt), badge: $('battleTag').classList.contains('on'), live: $('battleTag').classList.contains('live'), screen: $('battleWin').classList.contains('on') ? $('battleWin').textContent : null } };
  },
};
Net.on('room', (m) => { Two.met = !(m.peers > 1); if (Net.state === 'together') Two.together(); else { Two.page = 'wait'; Two.draw(); } });
Net.on('peer-join', () => Two.together());
Net.on('peer-left', () => Two.parted('left'));
Net.on('lost', (m) => { const was = m.was; Two.parted(was === 'together' ? 'lost' : 'off'); if (was !== 'together') { Two.msg = 'The game server stopped.'; Two.calm = false; Two.draw(); } });
Net.on('closed', () => Two.parted('off'));
Net.on('fail', () => { Two.page = 'off'; Two.msg = 'Could not reach the game server. Is it still running?'; Two.calm = false; Two.draw(); });
Net.on('err', (m) => {
  const W = { full: 'That game has two players already', nocode: 'No game has those pictures. Try again!', busy: 'The game server is busy. Try again soon.' };
  Two.page = m.why === 'busy' ? 'off' : 'join'; Two.entry = []; Two.msg = typeof m.why === 'string' && Object.hasOwn(W, m.why) ? W[m.why] : W.busy; Two.calm = false; Two.draw();
});
Net.on('hi', (m) => Two.onHi(m));
Net.on('st', (m) => Two.onSt(m));
Net.on('ev', (m) => Two.onEv(m));
$('two').addEventListener('click', (e) => { e.stopPropagation(); const b = e.target.closest('button'); if (b) { Sfx.unlock(); Two.act(b.dataset.a, +b.dataset.i); } });
document.addEventListener('visibilitychange', () => Two.paused());
addEventListener('pagehide', () => { if (Net.link) Net.close(); });


