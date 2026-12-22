'use strict';
// ===========================================================================
// Input (Family Knockout's SCHEMES / readPad / pointer lock)
// ===========================================================================
const keys = new Set();
const keysPressed = new Set();
// up/down = throttle, left/right = turn the legs, camL/camR = swing the torso aim
// fire = use the current weapon; wpn = pick gun / punch / kick / electromagnet / rail gun (once unlocked)
// fix / parts = answer the prompt beside a downed robot (parts again = take the picks)
// bag = open or close the parts bag; mend = open or close the self-repair panel
// jump = spring legs (G2: once bought). C / L: no other key, panel, title, grid or garage uses them
const SCHEMES = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], camL: ['KeyQ'], camR: ['KeyE'], fire: ['Space'], wpn: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'], fix: ['KeyF'], parts: ['KeyG'], bag: ['KeyB'], mend: ['KeyR'], jump: ['KeyC'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], camL: ['Semicolon'], camR: ['Quote'], fire: ['ShiftRight'], wpn: ['Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'], fix: ['Period'], parts: ['Comma'], bag: ['Slash'], mend: ['KeyP'], jump: ['KeyL'] },
];
const SOLO_EXTRA = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], camL: [], camR: [], fire: ['Enter'], wpn: [], fix: [], parts: [], bag: [], mend: [], jump: [] };
const GAME_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Tab', 'Enter']);
addEventListener('keydown', (e) => {
  // #49: the maker is up: every key goes to it first (its name box is an input too, and Enter there must not confirm a robot's name)
  if (Maker.on && Title.on) { Maker.key(e); return; }
  // #129: the wave picker is up: its keys (arrows, Enter, Esc) go to it alone, so Enter doesn't also start a pilot
  if (WavePick.on && Title.on) { if (e.code !== 'Tab') WavePick.key(e); return; }
  // typing a robot's name: the keys spell the name and don't drive the mech
  if (e.target instanceof HTMLInputElement) { if (e.code === 'Enter' || e.code === 'Escape') FixUI.confirmName(); return; }
  // the garage is open: keys go to it (Esc / G close, ◀ ▶ pick a tab), not the game
  if (Garage.on) { if (Garage.key(e) !== 'native') e.preventDefault(); return; }
  // #167 slice 7: the two-player panel is open: its keys (1-8 pick a picture, Backspace, Esc), not the game's
  if (Two.on) { Two.key(e); return; }
  // the fact grid or the parent view is open: keys go to it (Esc closes, arrows move over the grid), not the game
  if (Progress.mode) { if (Progress.key(e) !== 'native') e.preventDefault(); return; }
  // the keypad is open: digits, Backspace, Enter and Escape go to it, not the mech (Digit1–5 pick weapons, Enter fires)
  if (FixUI.entry) {
    const d = /^(Digit|Numpad)([0-9])$/.exec(e.code);
    const k = d ? d[2] : e.code === 'Backspace' ? '⌫' : e.code === 'Enter' || e.code === 'NumpadEnter' ? '✔' : null;
    if (k || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) { if (k) FixUI.key(k); else FixUI.closeEntry(); } return; }
  }
  // the send-home panel is open: its keys (◀ ▶ / A D / Q E move, Enter / Space pick, Esc keeps the squad) go
  // to it alone, so they don't also turn, aim or fire the mech; the other keys still drive
  if (FixUI.mode === 'home' && FixUI.homeKeyDown(e)) { e.preventDefault(); return; }
  // P3-1: a board with puzzles: its keys (a card's cursor, the open puzzle's moves and answers, Esc back to the board)
  if (FixUI.mode === 'wires' && FixUI.puzKeyDown(e)) { e.preventDefault(); return; }
  if (e.code === 'Escape' && FixUI.mode) { FixUI.dismiss(); return; }
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (!e.repeat) keysPressed.add(e.code);
  keys.add(e.code);
  Sfx.unlock();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('pointerdown', () => Sfx.unlock());
const anyKey = (list) => list.some((k) => keys.has(k));

const mouse = { dx: 0, dy: 0, locked: false, down: false };
canvas.addEventListener('click', (e) => { if (e.pointerType === 'touch' || touch.state.touchMode) return; if (Game.state === 'play' && Game.humans.length === 1 && !mouse.locked && !FixUI.mode) canvas.requestPointerLock?.(); });
document.addEventListener('pointerlockchange', () => {
  mouse.locked = document.pointerLockElement === canvas;
  // a repair frees the mouse for dragging wires; that isn't a pause
  // (nor is the clear screen letting it go so its ▶ can be clicked)
  if (!mouse.locked && Game.state === 'play' && !FixUI.mode && !Waves.showing) setPause(true);
});
addEventListener('mousemove', (e) => { if (mouse.locked) { mouse.dx += e.movementX; mouse.dy += e.movementY; } });
addEventListener('mousedown', (e) => { if (mouse.locked && e.button === 0) mouse.down = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
// the wheel flicks through the weapons too
addEventListener('wheel', (e) => { if (mouse.locked && Game.humans[0]) cycleWeapon(Game.humans[0], e.deltaY > 0 ? 1 : -1); }, { passive: true });

const padPrev = [{}, {}, {}, {}];
const padConnected = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].some(Boolean);
function readPad(i) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const list = [...pads].filter(Boolean);
  const p = list[i]; if (!p) return null;
  const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  const b = (n) => !!(p.buttons[n] && p.buttons[n].pressed);
  const prev = padPrev[i];
  const cur = { start: b(9), back: b(8), up: b(12), down: b(13), left: b(14), right: b(15), a: b(0), b: b(1), x: b(2), y: b(3), lb: b(4), rb: b(5), lt: b(6) || (p.buttons[6] && p.buttons[6].value > 0.4), rt: b(7) || (p.buttons[7] && p.buttons[7].value > 0.4), stick: b(10) || b(11) };
  const out = {
    lx: dz(p.axes[0] || 0) + (cur.right ? 1 : 0) - (cur.left ? 1 : 0),
    ly: dz(p.axes[1] || 0) + (cur.down ? 1 : 0) - (cur.up ? 1 : 0),
    rx: dz(p.axes[2] || 0), ry: dz(p.axes[3] || 0),
    startP: cur.start && !prev.start, aP: cur.a && !prev.a, bP: cur.b && !prev.b, xP: cur.x && !prev.x, yP: cur.y && !prev.y, backP: cur.back && !prev.back,
    dpadX: (cur.right ? 1 : 0) - (cur.left ? 1 : 0), leftP: cur.left && !prev.left, rightP: cur.right && !prev.right,
    dpadY: (cur.down ? 1 : 0) - (cur.up ? 1 : 0), upP: cur.up && !prev.up, downP: cur.down && !prev.down,
    rt: cur.rt, ltP: cur.lt && !prev.lt, lbP: cur.lb && !prev.lb, rbP: cur.rb && !prev.rb,
    // G2's jump: a stick pressed in (L3 or R3), the only buttons nothing else uses
    stickP: cur.stick && !prev.stick,
  };
  padPrev[i] = cur;
  if (out.lx || out.ly || out.rx || out.ry || Object.values(cur).some(Boolean)) touch.padUsed();   // #94: a pad in use hides the touch controller
  return out;
}

// #94: the on-screen touch controller (the TouchPad block above, as in Family Knockout): player 1 only, read
// once per frame in gatherInput. Stick = throttle and leg turn, a drag on the right's empty space = torso aim,
// FIRE (held: the rail gun charges), WEAPON (a tap cycles; a long press opens the weapons row as a picker),
// JUMP (once spring legs are bought), FIX (beside a downed robot), MEND, and pause.
// It hides while a panel (the Quick Fix, keypad, picker, bag, mend, naming), the garage or the fact grid is open.
// #103: at most 4 buttons on the right, ever: FIRE and WEAPON always; JUMP with spring legs; and one slot shared by FIX
// (a downed robot in reach) and MEND (the mech hurt with a part in the bag that mends it), FIX first. FIX covers the
// parts too: leave its board without fixing and the parts choice opens. The bag lives in the pause menu.
const touch = TouchPad.create({
  buttons: [
    { id: 'fire', label: 'FIRE', icon: icon('smash') },
    { id: 'wpn', label: 'WEAPON', icon: icon('gun'), angle: 180 },
    { id: 'jump', label: 'JUMP', icon: icon('jump'), angle: 90, hidden: true },
    { id: 'fix', label: 'FIX', icon: icon('wrench'), angle: 135, hidden: true },
    { id: 'mend', label: 'MEND', icon: icon('energy'), angle: 135, hidden: true },   // (#103: FIX's slot, when FIX isn't there)
  ],
  pause: true, pauseIcon: icon('pause'),
  active: () => Game.state === 'play' && !!Game.pilot && !Game.paused && !Title.on && !Garage.on && !Progress.mode && !FixUI.mode && Game.humans.length > 0,
  before: $('hurt'), z: 'auto',   // under the HUD and the clear screen, so their buttons (weapon slots, ▶, 🔧) still take taps
});
const WPN_HOLD = 0.45;   // s: a WEAPON press this long opens the picker instead of cycling
function readTouch() {
  const t = touch.poll();
  return { lx: t.x, ly: t.y, fireH: !!t.held.fire, wpnH: !!t.held.wpn, jumpP: !!t.pressed.jump, fixP: !!t.pressed.fix,
    mendP: !!t.pressed.mend, pauseP: !!t.pressed.pause, lookDx: t.lookDx, lookDy: t.lookDy, looking: t.looking };
}
// #103: the mech is hurt in an area and the bag has the part that mends it (its own areas: a squadmate's wait for the panel)
const canMend = (m) => !!m && m.state !== 'down' && AREAS.some((a) => hurtIn(m, a) && partFor(a) && Game.bag[partFor(a)] > 0);
// the contextual buttons: JUMP once spring legs or jump jets are on (as the HUD's ⤴️), FIX while the prompt beside a downed robot is
// up (as the HUD's 🔧), MEND in FIX's slot when there's something to mend and a part to do it; WEAPON wears the current
// weapon's icon
function touchButtons(h) {
  const m = h.mech, pr = !!(m && !h.repair && promptRobot(h));
  touch.setVisible('jump', canJump(m));   // (#70: or the jets on their own)
  touch.setVisible('fix', pr); touch.setVisible('mend', !pr && canMend(m));
  touch.setIcon('wpn', icon(WEAPON[h.weapon]?.ic || 'gun'));
}
// the weapons row as a picker (a long press on WEAPON): big, in the middle of the screen; a tap on a slot picks it
const WpnPick = {
  get on() { return $('weapons').classList.contains('pick'); },
  set(on) { $('weapons').classList.toggle('pick', !!on); },
};
// a touch anywhere but the row closes the picker (the row's own taps pick, then close it)
addEventListener('pointerdown', (e) => { if (WpnPick.on && !e.target.closest?.('#weapons') && !e.target.closest?.('[data-tp="wpn"]')) WpnPick.set(false); }, true);

// The start screen is the title (pick a pilot) until a pilot is picked, then the pause screen (▶)
function setPause(on) {
  Game.paused = on;
  Two.paused(on);       // #167 slice 7
  if (on) Squad.sync();   // #58: the squad's damage saved on pause
  $('start').classList.toggle('on', on);
  Title.draw(); Waves.draw();
  if (on && document.pointerLockElement) document.exitPointerLock();
}

// ===========================================================================
// Title screen: ROBOT BATTLE, then "who's playing?" with a big tile per child
// (pickChild(), the same path as __rb.player(name)), then a big tile per pilot. A tap
// (or the d-pad / ◀ ▶ keys and A / Enter) picks one; picking a pilot starts the game:
// startGame(), the same path as __rb.start(pilot). On the pilot pick, the ◀ chip, Esc /
// Backspace or pad B goes back to who's playing. The sim already runs behind it, so
// the mech idles in the meadow.
// #49: who's playing has a tile per profile (in the order they were made), then Guest, then ➕ (the maker: Maker below;
// at PROFILE.max it shows 🔒 12/12 and a tap buzzes). The tiles wrap (4 a row, 3 on a phone) and scroll after 3 rows,
// keeping the cursor in view; ◀ ▶ ▲ ▼ (and A D W S, the d-pad) move it. kid = the cursor, a tile's place (CHILDREN's
// index; CHILDREN.length is ➕). It starts on the last player on this device (robotbattle.child), or on Guest when there's
// none or that profile is gone. Nothing is picked until the child confirms (a tap, Enter / Space, pad A or Start).
// ===========================================================================
const Title = {
  cur: 0, kid: null,
  get on() { return $('start').classList.contains('on'); },
  // the tiles: [ids in order], ➕ as '+'
  tiles() { return [...CHILDREN.map((C) => C.id), '+']; },
  build() {
    const last = pilotOf(store.get('pilot', '')); this.cur = last ? PILOTS.indexOf(last) : 0;
    if (this.kid == null) this.home();
    this.drawKids();
    $('pilots').innerHTML = PILOTS.map((P) => `<button class="pilot" data-p="${P.id}" aria-label="${P.name}" style="--c:${P.hex}"><img alt="" src="${pilotFace(P).toDataURL()}"><span>${P.name}</span></button>`).join('');
    this.draw();
  },
  // the cursor's starting place: the last player on this device, else Guest
  home() { const kid = childOf(store.get('child', '')); this.kid = CHILDREN.indexOf(kid || GUEST); return this.kid; },
  // (#49: the cursor stays on the same tile when tiles come in before it: keep = its id before the change)
  drawKids(keep) {
    const full = Profiles.full();
    if (keep != null && this.tiles().includes(keep)) this.kid = this.tiles().indexOf(keep);
    $('kids').innerHTML = CHILDREN.map((C) => `<button class="pilot kid" data-k="${C.id}" aria-label="${esc(C.name)}" style="--c:${C.hex}"><b class="face">${icon(C.ic)}</b><span>${esc(C.name)}</span></button>`).join('')
      + `<button class="pilot kid add${full ? ' full' : ''}" data-k="+" aria-label="${full ? `Full: ${PROFILE.max} of ${PROFILE.max}` : 'New player'}" style="--c:#ffffff">`
      + `<b class="face">${icon(full ? 'lock' : 'plus')}</b><span>${full ? `${PROFILE.max}/${PROFILE.max}` : ''}</span></button>`;
    this.kid = clamp(this.kid ?? 0, 0, CHILDREN.length);
  },
  draw() {
    const title = !Game.pilot, st = $('start'), C = Game.child;
    st.classList.toggle('title', title);
    st.classList.toggle('who', title && !C);
    st.classList.toggle('make', title && !C && Maker.on);
    [...$('kids').children].forEach((b, i) => b.classList.toggle('cur', i === this.kid));
    if (title && !C && !Maker.on) this.inView();
    [...$('pilots').children].forEach((b, i) => b.classList.toggle('cur', i === this.cur));
    const P = Game.pilot, who = $('who');
    if (P && who.dataset.p !== P.id) { who.dataset.p = P.id; who.style.setProperty('--c', P.hex); who.innerHTML = `<img alt="" src="${pilotFace(P).toDataURL()}"><span>${P.name}</span>`; }
    const kb = $('kidB');
    if (C && (kb.dataset.k !== C.id || kb.dataset.n !== C.name)) { kb.dataset.k = C.id; kb.dataset.n = C.name; kb.style.setProperty('--c', C.hex); kb.innerHTML = `<span class="back">${icon('back')}</span><b class="face">${icon(C.ic)}</b><span>${esc(C.name)}</span>`; }
    Progress.drawBadge();
    drawPauseMenu();
    WavePick.draw();   // #129: the wave chip (and the picker, while it's open)
    ModePick.draw();   // #132: the mode chip
    WorldPick.draw();  // #167: the world chip
    $('parentB').classList.toggle('on', this.on && !Maker.on);   // the parent button: title / pause screen only (#49: not over the maker)
  },
  // scroll the tiles so the cursor's tile shows whole
  inView() {
    const box = $('kids'), b = box.children[this.kid]; if (!b || box.scrollHeight <= box.clientHeight) return;
    const pad = 12, top = b.offsetTop - box.offsetTop, bot = top + b.offsetHeight;
    if (top - pad < box.scrollTop) box.scrollTop = Math.max(0, top - pad);
    else if (bot + pad > box.scrollTop + box.clientHeight) box.scrollTop = bot + pad - box.clientHeight;
  },
  // tiles a row, as laid out now (the CSS grid's columns)
  cols() { const n = getComputedStyle($('kids')).gridTemplateColumns.split(' ').filter((c) => c && c !== 'none').length; return n || (innerWidth <= 700 ? 3 : 4); },
  // move the cursor: dx along the tiles (wrapping), dy a row up or down (wrapping top to bottom); returns the new place
  move(dx, dy) {
    const n = CHILDREN.length + 1, c = this.cols();
    let k = this.kid;
    if (dx) k = (k + dx + n) % n;
    if (dy > 0) k = k + c < n ? k + c : Math.floor(k / c) < Math.floor((n - 1) / c) ? n - 1 : k % c;
    if (dy < 0) { if (k - c >= 0) k -= c; else { const last = Math.floor((n - 1) / c) * c + (k % c); k = last < n ? last : n - 1; } }
    if (k !== this.kid) { this.kid = k; this.draw(); if (!Game.manual) Sfx.click(); }
    return k;
  },
  // confirm the tile under the cursor: a child's tile picks them; ➕ opens the maker (buzzes when full). how: what did it
  // ('pad' shows the maker's letter board)
  activate(how) {
    if (this.kid < CHILDREN.length) { Sfx.unlock(); if (!Game.manual) Sfx.click(); return pickChild(CHILDREN[this.kid].id); }
    return Maker.open(how);
  },
  // pad Start on who's playing: picks the tile under the cursor (in the maker: saves); then the pilot
  start() { if (Maker.on) return Maker.save(); if (!Game.child) return this.activate('pad'); if (WavePick.on) return WavePick.choose(WavePick.cur); return startGame(PILOTS[this.cur].id); },   // (#129: in the wave picker it picks)
  // keys and pad on the title (not in manual mode: checks use __rb.player / __rb.start)
  input(pad) {
    if (Game.manual || !this.on || Progress.mode || Garage.on) return;
    if (Maker.on) { if (pad) Maker.pad(pad); return; }
    const kp = (...c) => c.some((k) => keysPressed.has(k));
    const d = (kp('ArrowRight', 'KeyD') || pad?.rightP ? 1 : 0) - (kp('ArrowLeft', 'KeyA') || pad?.leftP ? 1 : 0);
    if (!Game.pilot && !Game.child) {
      const dy = (kp('ArrowDown', 'KeyS') || pad?.downP ? 1 : 0) - (kp('ArrowUp', 'KeyW') || pad?.upP ? 1 : 0);
      if (d || dy) this.move(d, dy);
      if (kp('Enter', 'Space') || pad?.aP) this.activate(pad?.aP ? 'pad' : 'keys');
    } else if (!Game.pilot) {
      const n = PILOTS.length;
      if (kp('Escape', 'Backspace') || pad?.bP) { pickChild(null); Sfx.click(); return; }
      if ((kp('ArrowUp', 'KeyW') || pad?.upP) && WavePick.shown) { WavePick.open(); return; }   // #129: ▲ / the d-pad's up: the wave picker
      if (kp('ArrowDown', 'KeyS') || pad?.downP) { ModePick.cycle(); return; }                  // #132: ▼ / the d-pad's down: the next mode
      if (kp('KeyE') || pad?.xP) { WorldPick.toggle(); return; }                               // #167: E / pad X: waves or the endless world
      if (d) { this.cur = (this.cur + d + n) % n; this.draw(); Sfx.click(); }
      if (kp('Enter', 'Space') || pad?.aP) startGame(PILOTS[this.cur].id);
    } else if (kp('KeyT') || pad?.yP) Progress.openGrid('pause');      // ⭐ my facts
    else if (kp('KeyG') || pad?.xP) Garage.open('pause');             // 🔧 the garage
    // #275: the 2 Players and Battle buttons, from the keys and the pad too (only while their buttons show: in the world, and
    // together). P / pad Back: 2 Players; B / pad B: Battle on or off. (Not LB / RB or the digits: they pick weapons even paused.)
    // P opens it keyed (its cursor shows, as the arrows would), so Enter never picks a button the player can't see
    else if (kp('KeyP') && Two.may()) pauseTwo(true);
    else if (pad?.backP && Two.may()) pauseTwo();
    else if ((kp('KeyB') || pad?.bP) && Two.may() && Two.peer?.hi) pauseBattle();
    else if (kp('Enter') || pad?.aP) startPlay();
  },
};
// #49: the maker, from the ➕ tile: an icon (PROFILE.icons) and a colour (PROFILE.colors), with a live tile preview (it
// starts on an icon and a colour nobody has yet), and a name (Profiles.nameWhy's rules). The keyboard types the name (into
// its box, wherever the cursor is); touch uses the device's keyboard (a tap on the box); the pad gets an A–Z letter board.
// The cursor (keys and pad) moves over the box, the board, the icons, the colours and ✖ ✔ by where they are on screen
// (◀ ▶ ▲ ▼, the d-pad); an icon or colour is picked as the cursor lands on it. Enter: a letter types it, ✖ goes back, anything
// else saves; pad A: the same, but on an icon or colour it only picks it. Pad X deletes a letter, B goes back, Start saves. Esc goes back. ✔ saves the
// profile and goes on to the pilot pick (as that child: pickChild); a name that can't be one buzzes and says why.
// #161: and the ladder, LADDER_LOOK's two buttons: Start from the beginning (picked at first) or Quick check. A tap picks one;
// the cursor landing on one picks it, as on an icon; Enter there saves, pad A only picks.
const MAKER_WHY = { 'no name': ['tag', 'Type a name'], 'name taken': ['tag', 'That name is taken'], reserved: ['tag', 'Guest is taken'],
  'bad name': ['tag', 'Letters and numbers only'], full: ['lock', `${PROFILE.max} players is the most`] };
const Maker = {
  on: false, name: '', icon: null, color: null, ladder: PROFILE.ladder, why: null, at: 'name', board: false,
  init() {
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    $('mkBoard').innerHTML = L.map((c) => `<button data-mk="key:${c}" aria-label="${c}">${c}</button>`).join('') + `<button data-mk="key: " class="sp" aria-label="Space">${icon('space')}</button>`;
    $('mkIcons').innerHTML = PROFILE.icons.map((n) => `<button data-mk="icon:${n}" aria-label="${n}">${icon(n)}</button>`).join('');
    $('mkColors').innerHTML = PROFILE.colors.map((h) => `<button data-mk="color:${h}" aria-label="colour ${h}" style="--c:${h}"></button>`).join('');
    $('mkLad').innerHTML = Object.entries(LADDER_LOOK).map(([id, L]) => `<button data-mk="ladder:${id}" aria-label="${L.name}"><b class="mkLi">${icon(L.ic)}</b><span>${L.name}</span></button>`).join('');
    const m = $('maker');
    m.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-mk]'); if (!b) return;
      if (e.detail === 0 && !e.pointerType) return;   // the keys (Enter / Space on a focused button): Maker.key has it
      this.at = b.dataset.mk;
      if (this.at === 'name') { this.draw(); return; }
      this.activate();
      // (a mouse leaves the typing in the box; a tap doesn't, so the device's keyboard only comes up on a tap on the box)
      if (this.on && e.pointerType === 'mouse' && !this.at.startsWith('key:')) $('mkName').focus({ preventScroll: true });
    });
    m.addEventListener('focusin', (e) => { const b = e.target.closest('[data-mk]'); if (b && b.dataset.mk !== this.at) { this.at = b.dataset.mk; this.pickAt(); this.draw(); } });
    $('mkName').addEventListener('input', (e) => { this.setName(e.target.value); });
  },
  // what the hooks see: null when shut
  status() { return this.on ? { name: this.name, icon: this.icon, color: this.color, ladder: this.ladder, why: this.why, board: this.board, at: this.at } : null; },
  open(how) {
    if (Profiles.full()) { if (!Game.manual) Sfx.buzz(); const b = $('kids').lastElementChild; b?.classList.remove('shake'); void b?.offsetWidth; b?.classList.add('shake'); return { ok: false, why: 'full' }; }
    if (Game.pilot || Game.child) return { ok: false, why: 'not on who\'s playing' };
    const s = Profiles.suggest();
    Object.assign(this, { on: true, name: '', icon: s.icon, color: s.color, ladder: PROFILE.ladder, why: null, at: 'name', board: how === 'pad' || padConnected() });
    Title.kid = CHILDREN.length;
    $('mkName').value = '';
    $('maker').scrollTop = 0;
    Title.draw(); this.draw();
    if (how !== 'pad' && how !== 'touch') $('mkName').focus({ preventScroll: true });
    if (!Game.manual) { Sfx.unlock(); Sfx.click(); }
    return { ok: true, maker: this.status() };
  },
  close() {
    if (!this.on) return { ok: false, why: 'not open' };
    this.on = false; $('mkName').blur(); Title.kid = CHILDREN.length; Title.draw();
    if (!Game.manual) Sfx.click();
    return { ok: true };
  },
  setName(v) {
    const n = String(v ?? '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, PROFILE.nameMax);
    this.name = n; this.why = null;
    if ($('mkName').value !== n) $('mkName').value = n;
    this.draw();
    return n;
  },
  type(ch) { if (this.name.length >= PROFILE.nameMax) { if (!Game.manual) Sfx.buzz(); return this.name; } if (!Game.manual) Sfx.click(); return this.setName(this.name + ch); },
  del() { return this.setName(this.name.slice(0, -1)); },
  // the icon, colour or ladder under the cursor is the one picked
  pickAt() {
    const [k, v] = this.at.split(/:(.*)/s);
    if (k === 'icon') this.icon = v; else if (k === 'color') this.color = v; else if (k === 'ladder' && Object.hasOwn(LADDERS, v)) this.ladder = v;
  },
  activate() {
    const [k, v] = this.at.split(/:(.*)/s);
    if (k === 'key') return this.type(this.name === '' || this.name.endsWith(' ') ? v : v.toLowerCase());   // (Max, not MAX)
    if (k === 'back') return this.close();
    if (k === 'icon' || k === 'color' || k === 'ladder') { this.pickAt(); this.draw(); if (!Game.manual) Sfx.click(); return { ok: true }; }
    return this.save();
  },
  save() {
    if (!this.on) return { ok: false, why: 'not open' };
    const res = Profiles.add(this.name, this.icon, this.color, this.ladder);
    if (!res.ok) {
      this.why = res.why; this.draw();
      if (!Game.manual) Sfx.buzz();
      const el = $('mkPrev'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
      return res;
    }
    this.on = false; $('mkName').blur();
    Title.drawKids();
    pickChild(res.id);   // on to the pilot pick, as the new profile
    if (!Game.manual) Sfx.unlock();
    return res;
  },
  // the cursor's spots, on screen now (the board only when it shows)
  spots() { return [...$('maker').querySelectorAll('[data-mk]')].filter((el) => el.getClientRects().length); },
  // move the cursor to the nearest spot that way (dx, dy: -1, 0, 1); none that way: wrap to the far end of the row / column
  move(dx, dy) {
    const all = this.spots(), cur = all.find((el) => el.dataset.mk === this.at) || all[0]; if (!cur) return;
    const c = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, w: r.width }; };
    const p = c(cur), score = (q) => { const ax = (q.x - p.x) * dx + (q.y - p.y) * dy, off = dx ? Math.abs(q.y - p.y) : Math.abs(q.x - p.x); return ax > 4 ? ax + off * 3 : Infinity; };
    let best = null, bs = Infinity;
    for (const el of all) { if (el === cur) continue; const s = score(c(el)); if (s < bs) { bs = s; best = el; } }
    if (!best) {   // wrap: the farthest spot the other way in the same row (◀ ▶) or column (▲ ▼)
      let far = -Infinity;
      for (const el of all) { const q = c(el), same = dx ? Math.abs(q.y - p.y) < p.h / 2 : Math.abs(q.x - p.x) < Math.max(p.w, q.w) / 2; const back = -((q.x - p.x) * dx + (q.y - p.y) * dy); if (el !== cur && same && back > far) { far = back; best = el; } }
    }
    if (!best) return;
    this.at = best.dataset.mk; this.pickAt(); this.draw();
    if (document.activeElement && document.activeElement !== $('mkName') && $('maker').contains(document.activeElement)) best.focus({ preventScroll: true });
    if (!Game.manual) Sfx.click();
  },
  draw() {
    if (!this.on) return;
    const P = $('mkPrev'), shown = this.name.trim();
    P.style.setProperty('--c', this.color);
    P.innerHTML = `<b class="face">${icon(this.icon)}</b><span>${shown ? esc(shown) : '&nbsp;'}</span>`;
    $('maker').style.setProperty('--c', this.color);
    $('mkBoard').classList.toggle('on', this.board);
    for (const el of $('maker').querySelectorAll('[data-mk]')) {
      const k = el.dataset.mk;
      el.classList.toggle('cur', k === this.at);
      el.classList.toggle('on', k === 'icon:' + this.icon || k === 'color:' + this.color || k === 'ladder:' + this.ladder);
      if (k.startsWith('ladder:')) el.setAttribute('aria-pressed', String(k === 'ladder:' + this.ladder));
    }
    const w = this.why && MAKER_WHY[this.why];
    $('mkWhy').innerHTML = w ? `${icon('warn')}${icon(w[0])}<span>${w[1]}</span>` : '';
    $('mkWhy').classList.toggle('on', !!w);
    const el = this.spots().find((q) => q.dataset.mk === this.at), box = $('maker');
    if (el && box.scrollHeight > box.clientHeight) {
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.top < b.top + 8) box.scrollTop -= b.top + 8 - r.top; else if (r.bottom > b.bottom - 8) box.scrollTop += r.bottom - (b.bottom - 8);
    }
  },
  // the keys while the maker is up (every key comes here first: Enter must not confirm a robot's name)
  key(e) {
    const inBox = e.target === $('mkName'), c = e.code;
    if (c === 'Escape') { e.preventDefault(); if (!e.repeat) this.close(); return; }
    // (Enter: a letter types it, ✖ goes back, anything else saves, an icon, colour or ladder under the cursor included: it's picked)
    if (c === 'Enter' || c === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) { if (/^(icon|color|ladder):/.test(this.at)) this.save(); else this.activate(); } return; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[c];
    if (d) { if (inBox && this.at === 'name' && d[0]) return; e.preventDefault(); this.move(...d); return; }
    if (c === 'Tab' || inBox) return;   // typing in the box is the browser's (the input event tidies it)
    if (c === 'Backspace') { e.preventDefault(); this.del(); return; }
    if (e.key && e.key.length === 1 && /[\p{L}\p{N} ]/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); this.type(e.key.toUpperCase() === e.key || this.name ? e.key : e.key.toUpperCase()); }
  },
  // the pad while the maker is up (Start is gatherInput's: it saves)
  pad(pad) {
    if (!this.board) { this.board = true; this.draw(); }
    if (pad.bP) { this.close(); return; }
    if (pad.xP) { this.del(); return; }
    const dx = (pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), dy = (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0);
    if (dx || dy) this.move(dx, dy);
    if (pad.aP) this.activate();
  },
};
// #129 (a child's answers: a wave picker for the waves already cleared, saved children only, the squad and the bag kept): on
// the pilot pick, a saved child who has cleared a wave gets the wave chip (the wave the run starts at, 1 at first); a tap on
// it, ▲ / W or the d-pad's up opens a small grid of tiles, waves 1 to their best + 1, a boss wave's (Waves.boss) marked ⚔️.
// A tap on a tile picks it; the keys' arrows / WASD and the d-pad move a cursor (it starts on the pick, and doesn't wrap),
// Enter / Space or pad A (or Start) picks it, and Esc / Backspace, pad B, ✖ or a tap outside close it with the pick as it
// was. The pick is only the start: the run's first wave (firstWave) is Waves.spawn's as ever, so wave N's robots, boss,
// copier, satellite and Ninja crew are what wave N always brings, and nothing else (the squad, the bag) is touched. A pick is
// the child's own: it goes back to wave 1 when who's playing changes, and is clamped to their range when the run starts.
// Hidden for Guest, for nobody, for a child with nothing cleared and on a page opened with ?wave=N (the address picks).
const WavePick = {
  on: false, pick: 1, cur: 1, drawn: '',
  // the highest wave whoever is playing has cleared, as the picker reads it (0 on a ?wave=N page: the picker is hidden)
  best() { return WAVE_JUMP ? 0 : Facts.waveBest(); },
  top() { return Math.min(WAVES_MAX, this.best() + 1); },
  offer() { return Array.from({ length: this.top() }, (_, i) => i + 1); },
  get shown() { return !!Game.child && !Game.pilot && Title.on && !Maker.on && this.best() >= 1 && !WorldPick.on; },   // (#167: no waves in the world)
  // the wave the run starts at: the pick, if whoever is playing can start there (else wave 1)
  wave() { const n = this.pick; return Number.isInteger(n) && n >= 1 && n <= this.top() ? n : 1; },
  reset() { this.pick = 1; if (this.on) this.close(true); else this.draw(); },
  init() {
    $('waveB').addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0 && !e.pointerType) return; this.open(); });   // (a key's click: ▲ opens it)
    $('wavePickX').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    $('wavePick').addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail === 0 && !e.pointerType) return;   // (Enter / Space on a focused tile: WavePick.key has it)
      const t = e.target.closest('.wt');
      if (t) this.choose(+t.dataset.n); else if (!e.target.closest('.wpanel')) this.close();   // a tap outside the panel closes it
    });
  },
  open() {
    if (!this.shown) return { ok: false, why: Game.pilot ? 'playing' : !Game.child ? 'nobody playing' : 'nothing cleared' };
    this.on = true; this.cur = this.wave();
    this.draw();
    if (!Game.manual) { Sfx.unlock(); Sfx.click(); }
    return { ok: true, ...this.status() };
  },
  close(quiet) {
    if (!this.on) return { ok: false, why: 'not open' };
    this.on = false; this.draw();
    if (!Game.manual && !quiet) Sfx.click();
    return { ok: true, ...this.status() };
  },
  // pick wave n (one of offer()) to start at; the picker closes
  choose(n) {
    if (!(Number.isInteger(n) && n >= 1 && n <= this.top()) || !Game.child || Game.pilot) return { ok: false, why: 'not one of the waves', offer: this.offer() };
    this.pick = n; this.on = false; this.draw();
    if (!Game.manual) Sfx.click();
    return { ok: true, ...this.status() };
  },
  cols() { const n = getComputedStyle($('waveTiles')).gridTemplateColumns.split(' ').filter((c) => c && c !== 'none').length; return n || 5; },
  // the cursor: dx along the tiles, dy a row up or down (the last row may be short: down onto it lands on its last tile)
  move(dx, dy) {
    const top = this.top(), c = this.cols(); let k = this.cur;
    if (dx) k = clamp(k + dx, 1, top);
    if (dy > 0) k = k + c <= top ? k + c : Math.ceil(k / c) < Math.ceil(top / c) ? top : k;
    if (dy < 0 && k - c >= 1) k -= c;
    if (k !== this.cur) { this.cur = k; this.draw(); if (!Game.manual) Sfx.click(); }
    return k;
  },
  // the keys while it's open (every key comes here first, so Enter doesn't also start a pilot)
  key(e) {
    const c = e.code; e.preventDefault();
    if (e.repeat && !/^Arrow|^Key[WASD]$/.test(c)) return;
    const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[c];
    if (d) this.move(...d);
    else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') this.choose(this.cur);
    else if (c === 'Escape' || c === 'Backspace') this.close();
  },
  // the pad while it's open
  pad(pad) {
    if (!pad) return;
    if (pad.bP) { this.close(); return; }
    const dx = (pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), dy = (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0);
    if (dx || dy) this.move(dx, dy);
    if (pad.aP || pad.startP) this.choose(this.cur);
  },
  draw() {
    const show = this.shown; if (!show && this.on) this.on = false;
    const n = this.wave(), boss = Waves.boss(n), chip = $('waveB');
    chip.classList.toggle('on', show); chip.classList.toggle('boss', boss);
    $('waveBN').textContent = n; chip.setAttribute('aria-label', `Start wave: ${n}${boss ? ', a boss wave' : ''}`);
    $('wavePick').classList.toggle('on', this.on);
    if (!this.on) return;
    const top = this.top(), key = [top, n, this.cur].join();
    if (key !== this.drawn) {
      this.drawn = key;
      const T = $('waveTiles'); T.style.setProperty('--cols', Math.min(5, top));
      T.innerHTML = this.offer().map((w) => { const b = Waves.boss(w);
        return `<button class="wt${b ? ' boss' : ''}${w === n ? ' on' : ''}${w === this.cur ? ' cur' : ''}" data-n="${w}"${b ? ' data-boss="1"' : ''} aria-label="Wave ${w}${b ? ', a boss wave' : ''}">${b ? `<span class="wb">${icon('sword')}</span>` : ''}<b>${w}</b></button>`; }).join('');
    }
    this.inView();
  },
  // scroll the tiles so the cursor's tile shows whole
  inView() {
    const box = $('waveTiles'), t = box.querySelector('.wt.cur'); if (!t || box.scrollHeight <= box.clientHeight) return;
    const pad = 6, b = box.getBoundingClientRect(), r = t.getBoundingClientRect();
    if (r.top - pad < b.top) box.scrollTop -= b.top - r.top + pad; else if (r.bottom + pad > b.bottom) box.scrollTop += r.bottom + pad - b.bottom;
  },
  // what the hooks see: shown = the chip is up; tiles = the open grid read back ({ n, boss, on: the pick, cur })
  status() {
    const chip = $('waveB');
    return { shown: this.shown, on: this.on, best: this.best(), offer: this.offer(), boss: this.offer().filter((w) => Waves.boss(w)), pick: this.wave(), cur: this.on ? this.cur : null,
      chipN: chip.classList.contains('on') ? +$('waveBN').textContent : null, chipBoss: chip.classList.contains('boss'),
      tiles: this.on ? [...$('waveTiles').querySelectorAll('.wt')].map((t) => ({ n: +t.dataset.n, boss: !!t.dataset.boss && !!t.querySelector('.wb svg'), on: t.classList.contains('on'), cur: t.classList.contains('cur') })) : [] };
  },
};
// #132: the mode chip on the pilot pick: whoever is playing's mode (Facts.rec.mode, Normal for a new child; Guest's lasts
// until Guest is picked again or the page reloads). A tap on it, ▼ / S or the d-pad's down picks the next of MODES.order
// (Easy -> Normal -> Hard -> Easy) and saves it. Only before a run: once a pilot is picked the run keeps the mode it
// started with (Game.mode), the chip is gone and set() refuses
const ModePick = {
  drawn: null,
  pick() { return Game.child && Facts.rec ? modeOf(Facts.rec.mode) : 'normal'; },
  get shown() { return !!Game.child && !Game.pilot && Title.on && !Maker.on; },
  init() { $('modeB').addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0 && !e.pointerType) return; this.cycle(); }); },   // (a key's click: ▼ does it)
  set(m) {
    if (Game.pilot) return { ok: false, why: 'playing', ...this.status() };
    if (!Game.child) return { ok: false, why: 'nobody playing', ...this.status() };
    if (!Facts.setMode(m)) return { ok: false, why: 'easy, normal or hard', ...this.status() };
    this.draw();
    return { ok: true, ...this.status() };
  },
  cycle(d = 1) {
    const O = MODES.order, res = this.set(O[(O.indexOf(this.pick()) + d + O.length) % O.length]);
    if (res.ok && !Game.manual) { Sfx.unlock(); Sfx.click(); }
    return res;
  },
  draw() {
    const m = this.pick(), M = MODES[m], el = $('modeB');
    if (this.drawn !== m) {
      this.drawn = el.dataset.m = m; el.style.setProperty('--c', M.hex); el.setAttribute('aria-label', `Mode: ${M.name}`);
      [...el.querySelectorAll('.mbars i')].forEach((b, i) => b.classList.toggle('on', i < M.bars));
    }
  },
  // what the hooks see: pick = whoever is playing's mode; run = the run's (null before one); saved = as this device's storage
  // holds it (null: Guest, nobody, or no field)
  status() {
    const C = Game.child, sv = C && !C.guest ? store.get('facts.' + C.id, null) : null;
    return { pick: this.pick(), run: Game.mode, shown: this.shown, saved: sv?.mode ?? null, order: [...MODES.order] };
  },
};
// #167: the world chip on the pilot pick: Waves (the meadow, as ever) or the endless world. A tap on it, E or the pad's X
// swaps them. Only before a run (once a pilot is picked the run keeps it). Not saved: every page load starts on Waves
const WorldPick = {
  on: false, drawn: null,
  get shown() { return !!Game.child && !Game.pilot && Title.on && !Maker.on; },
  init() { $('worldB').addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0 && !e.pointerType) return; this.toggle(); }); },   // (a key's click: E does it)
  set(on) {
    if (Game.pilot) return { ok: false, why: 'playing', ...this.status() };
    this.on = !!on; if (this.on && WavePick.on) WavePick.close(true); else WavePick.draw();   // (the wave chip and picker go while the world is picked)
    this.draw();
    return { ok: true, ...this.status() };
  },
  toggle() { const res = this.set(!this.on); if (res.ok && !Game.manual) { Sfx.unlock(); Sfx.click(); } return res; },
  draw() {
    const k = this.on ? 'world' : 'waves', el = $('worldB');
    if (this.drawn !== k) { this.drawn = el.dataset.w = k; el.setAttribute('aria-label', this.on ? 'Play: the endless world' : 'Play: waves'); }
  },
  status() { return { on: this.on, shown: this.shown, run: !!Game.world }; },
};
// #129: the wave the run's first wave out is: ?wave=N's (#122), else the wave picker's pick (1 unless a saved child picked one)
function firstWave() { return WAVE_JUMP ? START_WAVE : WavePick.wave(); }
// Who's playing: load child `c`'s record (an id, a name or an index into CHILDREN) and go on to the
// pilot pick; null goes back to who's playing. The last child picked is remembered for next time
// (the tile is highlighted); Guest's record is never saved. Mid-game it swaps whose record is used.
function pickChild(c) {
  if (c == null) { if (Game.pilot) return { ok: false, why: 'playing' }; Game.child = null; WavePick.reset(); Title.draw(); return { ok: true, child: null }; }
  const C = childOf(c);
  if (!C) return { ok: false, why: 'no such child' };
  // #58: switching child swaps the whole squad: the last child's is saved to their record and leaves the meadow (their
  // squadbots are kept; their recruits, and Guest's whole squad, are gone), then this child's saved squad comes in
  // beside the mech
  const was = Game.child;
  if (was !== C) { if (was) Squad.sync(); Squad.clear(); }
  // (#50: a profile removed since this page read the list, say in another tab, isn't written back as the last player:
  // robotbattle.child naming nobody would make every backup of this device refused, "its last player is damaged")
  Facts.load(C); Game.child = C; if (C.guest || Profiles.saved(C.id)) store.set('child', C.id); Title.kid = CHILDREN.indexOf(C);
  applyUpgrades({ swap: true });   // G2: their upgrades on the mech (a fresh Guest has none); #68: the damage taken stays
  if (was !== C) { Squad.bring(); WavePick.reset(); }   // (#129: a wave pick is the child's own)
  Title.draw();
  return { ok: true, child: C.id };
}
// the Quick Fix setting for whoever is playing: 'math' or 'colour' (colour until someone's picked)
const wiringMode = () => (Game.child && Facts.rec ? Facts.rec.wiring : 'colour');
// (#134: the hook's way in, __rb.wiring(mode); a parent's is the parent view's switch. No child-facing control calls it)
function setWiring(mode) {
  if (!Facts.setWiring(mode)) return { ok: false, why: !Game.child ? 'nobody playing' : Game.child.guest ? 'guest keeps colour wiring' : 'math or colour' };
  Title.draw();
  return { ok: true, wiring: mode };
}
// Pick pilot `p` (an id, a name or an index) for player 0 and start: the title gives way to the game.
// (A check that calls __rb.start without __rb.player first plays as Guest, so it leaves no record.)
function startGame(p) {
  const P = pilotOf(p), h = Game.humans[0];
  if (!P || !h) return { ok: false, why: 'no such pilot' };
  if (!Game.child) pickChild('guest');
  if (!Game.pilot) Game.mode = ModePick.pick();   // #132: the run's mode, latched as it starts (it can't change mid-run)
  if (!Game.pilot && WorldPick.on) World.enter();  // #167: the endless world, picked on the pilot pick (for this run)
  Game.pilot = P; setPilot(h, P); store.set('pilot', P.id); Title.cur = PILOTS.indexOf(P);
  startPlay();
  return { ok: true, pilot: P.id };
}

function spawnPlayer(i, x, z, heading) {
  const m = newMech(x, z, heading);
  m.model = buildMech(); scene.add(m.model.root);
  // a 💤 over the mech while it's powered down (⚠️ just before it reboots), like a robot's
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false, transparent: true, map: iconTex('sleep') }));
  icon.scale.set(2.4, 2.4, 1); icon.visible = false; icon.renderOrder = 7; m.model.root.add(icon); m.model.icon = icon;
  // heals: health mended this tick, by source; healPop: mended but not yet shown on the HUD;
  // beam: the squadmate mending this mech right now
  const h = { idx: i, rig: new CamRig(i), mech: m, ci: { camX: 0, camY: 0 }, weapon: 'gun', repair: null,
    heals: { parts: 0, ally: 0, kit: 0, reboot: 0 }, healPop: { parts: 0, ally: 0, kit: 0, reboot: 0 }, beam: null, beamSnd: 0 };
  h.rig.yaw = heading; m.human = h;
  // #70: m.feet counts what the gait and landings did with their sound: thud = footfall thuds, land = landing thuds, roll =
  // tracks' footfalls (no thud: the rolling loop plays instead, Sfx.setRoll), air = footfalls in mid-air (silent)
  m.feet = { thud: 0, land: 0, roll: 0, air: 0 };
  m.onFootfall = (mm) => {
    // #70 (#67 item 15): a foot only lands on the ground: in a jump the walk cycle runs on in silence (no thud, no shake,
    // no dust); the landing thuds (onLand)
    if (mm.hop) { mm.feet.air++; return; }
    const k = 0.4 + 0.6 * Math.min(1, Math.abs(mm.speed) / MECH.topSpeed);
    // B2: tracks roll rather than stamp: a light shake and a little dust, no thud (#70: their rolling loop is the sound)
    if (mm.model?.legShape === 'tracks') { mm.feet.roll++; h.rig.kick(0.1 * k); Dust.puff(mm, 0.5 * k); return; }
    // #167 slice 5: clambering up a steep slope: a grip on the rock (a scrape and a clank) with the thud, and more dust
    if ((mm.climb || 0) > 0.5) { mm.feet.climb = (mm.feet.climb || 0) + 1; h.rig.kick(0.3 + 0.3 * k); mm.feet.thud++; if (!Game.manual) { Sfx.thud(0.8 * k); Sfx.clamber(); } Dust.puff(mm, 1); return; }
    h.rig.kick(0.35 + 0.45 * k); mm.feet.thud++;
    if (!Game.manual) { Sfx.thud(k); Sfx.servo(); }
    Dust.puff(mm, k);
  };
  // G2 spring legs: landing a jump thuds harder the higher it went, a puff under each foot
  m.onLand = (mm, peak) => {
    const k = clamp(0.5 + peak / 6, 0.5, 1.2);
    h.rig.kick(0.6 * k); mm.feet.land++;
    if (!Game.manual) Sfx.thud(Math.min(1, k));
    for (const f of [0, 1]) { mm.fallFoot = f; Dust.puff(mm, k); }
  };
  Game.humans.push(h); Game.mechs.push(m);
  return h;
}

// Dust puffs where a foot lands
const Dust = {
  list: [],
  init() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(210,190,150,0.8)'); gr.addColorStop(1, 'rgba(210,190,150,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s); this.list.push({ s, t: 9 });
    }
  },
  puff(m, k) {
    // Even footfall index = right leg (s = +1) landing going forward; going backward the
    // index steps down, so the same mapping picks the left leg. The landing foot is ahead
    // of the hips walking forward and behind them walking backward.
    const side = m.fallFoot ? -1 : 1, h = m.legHeading, ahead = m.speed < 0 ? -1.2 : 1.2;
    const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    const x = m.pos.x + rx * side * 1.75 + fx * ahead, z = m.pos.z + rz * side * 1.75 + fz * ahead;
    for (let n = 0; n < 3; n++) {
      const d = this.list.find((q) => q.t > 1) || this.list[0];
      d.t = 0; d.k = k; d.x = x + (Math.random() - 0.5) * 1.2; d.z = z + (Math.random() - 0.5) * 1.2; d.y = groundH(x, z) + 0.3;
      d.s.visible = true;
    }
  },
  update(dt) {
    for (const d of this.list) {
      if (d.t > 1) { d.s.visible = false; continue; }
      d.t += dt * 1.1;
      const sc = (1.2 + d.t * 3) * (0.6 + d.k * 0.6);
      d.s.position.set(d.x, d.y + d.t * 0.8, d.z); d.s.scale.set(sc, sc * 0.6, 1);
      d.s.material.opacity = 0.7 * (1 - d.t);
    }
  },
};

// How loud something at `p` should be for player 0 (0 = out of earshot)
function near(p) { const h = Game.humans[0]; if (!h) return 0; return clamp(1 - Math.hypot(p.x - h.mech.pos.x, p.z - h.mech.pos.z) / 60, 0, 1); }
const loud = (p) => (Game.manual ? 0 : near(p));

// ===========================================================================
// Repair kits 🧰: red toolboxes with a white cross, tucked beside trees round the
// meadow (seeded, so they're in the same places every visit), plus one dropped by
// each robot the first time it's beaten. Walking onto one mends HEAL.kit at once
// and uses it up. A mech already at full health leaves it where it is.
// ===========================================================================
const Kits = {
  list: [], nextId: 1,
  init() {
    const box = new RoundedBoxGeometry(1.5, 0.95, 1.0, 3, 0.16), bar = new THREE.BoxGeometry(0.18, 0.5, 0.06), handle = new THREE.TorusGeometry(0.32, 0.07, 6, 16, Math.PI);
    const ring = new THREE.TorusGeometry(1.25, 0.07, 6, 32);
    this.geo = { box, bar, handle, ring };
    seed = 515;
    const trees = obstacles.filter((o) => o.kind === 'tree' && Math.hypot(o.x, o.z) > 30 && Math.hypot(o.x, o.z) < 100);
    for (let t = 0; t < 200 && this.list.length < HEAL.kits; t++) {
      const o = trees[Math.floor(srand() * trees.length)], a = srange(0, Math.PI * 2), d = o.r + 2.6;
      const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
      if (obstacles.some((q) => q !== o && Math.hypot(q.x - x, q.z - z) < q.r + 2)) continue;
      if (this.list.some((k) => Math.hypot(k.x - x, k.z - z) < 40)) continue;
      this.add(x, z, 'meadow');
    }
  },
  add(x, z, from) {
    const g = new THREE.Group(), G = this.geo;
    const crate = new THREE.Mesh(G.box, mat('#e8323f', { roughness: 0.45, metalness: 0.2 })); crate.position.y = 0.6; crate.castShadow = true; g.add(crate);
    const white = mat('#ffffff', { roughness: 0.4 });
    for (const sz of [-1, 1]) for (const rz of [0, Math.PI / 2]) { const b = new THREE.Mesh(G.bar, white); b.position.set(0, 0.6, sz * 0.51); b.rotation.z = rz; g.add(b); }
    const hd = new THREE.Mesh(G.handle, mat('#2d3446', { metalness: 0.6, roughness: 0.4 })); hd.position.y = 1.07; g.add(hd);
    const rg = new THREE.Mesh(G.ring, glowMat('#3ee07a', 2.2)); rg.rotation.x = Math.PI / 2; rg.position.y = 0.12; g.add(rg);
    // the beacon a scouting squadmate drone leaves: a tall light and a 🧰 high over the kit
    const { beam: beacon, mark } = Beacon.add(g, '#3ee07a', 'kit');
    g.position.set(x, groundH(x, z), z); g.scale.setScalar(1.4); scene.add(g);
    const k = { id: this.nextId++, kind: 'kit', x, z, from, g, beacon, mark, t: Math.random() * 6, spotted: false };
    this.list.push(k);
    return k;
  },
  // a beaten robot drops its kit beside it, on its right
  // (#191: in the endless world it mends by the level the robot came out at, as a chunk's kit there does)
  drop(r, quiet = false) {
    const h = r.legHeading, k = this.add(r.pos.x + Math.cos(h) * 4, r.pos.z - Math.sin(h) * 4, 'robot');
    if (Game.world) {
      k.level = r.wlevel || World.level(r.pos.x, r.pos.z); k.mend = Math.round(HEAL.kit * World.tough(k.level));
      // #206: it belongs to the chunk it lies in (or, if that one isn't loaded, the loaded chunk nearest it: a robot can be
      // beaten out past the loaded chunks before the sweep takes it), and goes when that chunk unloads. Not one of the
      // chunk's seeded kits (ch.kits), so it doesn't come back when the chunk loads again.
      const C = WORLD.chunk, cx = Math.floor(k.x / C), cz = Math.floor(k.z / C);
      let ch = World.chunks.get(World.key(cx, cz)), bd = Infinity;
      if (!ch) for (const c of World.chunks.values()) { const d = Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)); if (d < bd) { bd = d; ch = c; } }
      if (ch) (ch.drops ||= []).push(k);
    }
    if (Two.peer && !quiet) { k.nid = `${Net.you}:${k.id}`; Two.did('kit', { n: k.nid, x: r2(k.x), z: r2(k.z), l: k.level || 1 }); }
    return k;
  },
  // player h walks onto a kit: mend it and use the kit up. Returns what it mended
  // (0 = nothing here, or nothing to mend, and the kit stays).
  check(h) {
    const m = h.mech; if (m.state === 'down' || m.health >= m.maxHealth) return 0;
    const k = this.list.find((q) => Math.hypot(q.x - m.pos.x, q.z - m.pos.z) < HEAL.kitReach); if (!k) return 0;
    const got = healMech(m, k.mend ?? HEAL.kit, 'kit');   // (#191: a world kit's own mend; the meadow's HEAL.kit)
    this.list.splice(this.list.indexOf(k), 1); scene.remove(k.g);
    if (k.nid || k.wkey) Two.did('kitgone', { n: k.nid || null, k: k.wkey || null });
    Sparks.burst(k.x, groundH(k.x, k.z) + 1.2, k.z, 40, SPARK_MEND, 8);
    if (!Game.manual) Sfx.kit();
    return got;
  },
  sync(dt) {
    for (const k of this.list) {
      k.t += dt; k.g.children[0].position.y = 0.6 + Math.sin(k.t * 2.4) * 0.12; k.g.rotation.y = k.t * 0.7;
      Beacon.show(k, k.spotted, k.t);
    }
  },
};
// The beacon a scouting squadmate drone leaves over what it found (a kit, a hidden part): a tall
// light in `hex` and `icon` high over it. Added to group g, hidden until Beacon.show turns it on.
const Beacon = {
  // top: the mark's height (local units)
  add(g, hex, icon, top = 9) {
    this.geo = this.geo || new THREE.CylinderGeometry(0.04, 0.04, 12, 6, 1, true);
    const beam = new THREE.Mesh(this.geo, glowMat(hex, 1.1)); beam.position.y = 6; beam.visible = false; g.add(beam);
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(icon), depthWrite: false, toneMapped: false, transparent: true })); mark.scale.set(1.3, 1.3, 1); mark.position.y = top; mark.visible = false; g.add(mark);
    mark.userData.top = top;
    return { beam, mark };
  },
  // q has .beacon and .mark; the mark bobs on t
  show(q, on, t) { q.beacon.visible = q.mark.visible = on; if (on) q.mark.position.y = q.mark.userData.top + Math.sin(t * 3) * 0.3; },
};

// ===========================================================================
// Hidden parts 🔍: a typed part (HIDDEN.kinds) lying half-hidden in the grass in a
// small rusty crate, at seeded spots a mech can stand on. A glint now and then is
// the only clue, until a squadmate drone scouts one: then a beacon in the part's
// colour and its icon stand over it. Walking over it puts the part in the bag once
// (found), whatever the mech's health; it's gone from the meadow after that.
// ===========================================================================
const SPARK_GLINT = [4, 3.7, 2.4];
const Hidden = {
  list: [], nextId: 1,
  init() {
    seed = 8080;
    for (let t = 0; t < 600 && this.list.length < HIDDEN.n; t++) {
      const a = srange(0, Math.PI * 2), r = Math.sqrt(srange(30 * 30, 96 * 96)), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + MECH.radius + 0.5)) continue;   // a mech can stand right on it
      if (Kits.list.some((k) => Math.hypot(k.x - x, k.z - z) < 12)) continue;
      if (this.list.some((q) => Math.hypot(q.x - x, q.z - z) < 30)) continue;                       // spread round the meadow
      this.add(x, z, HIDDEN.kinds[this.list.length % HIDDEN.kinds.length]);
    }
  },
  add(x, z, part) {
    const P = PARTS[part], g = new THREE.Group();
    this.geo = this.geo || { box: new RoundedBoxGeometry(0.9, 0.55, 0.7, 2, 0.1), band: new THREE.BoxGeometry(0.94, 0.12, 0.74) };
    const crate = new THREE.Mesh(this.geo.box, mat('#6b5a4a', { roughness: 0.8, metalness: 0.4 })); crate.position.y = 0.12; crate.rotation.set(0.12, Math.random() * 3, 0.2); crate.castShadow = true; g.add(crate);
    const band = new THREE.Mesh(this.geo.band, glowMat(P.hex, 0.5)); band.position.y = 0.12; band.rotation.copy(crate.rotation); g.add(band);
    // bigger than a kit's (a part is small and down in the grass), and the mark at the beam's top, over a hovering drone's name
    const { beam: beacon, mark } = Beacon.add(g, P.hex, P.ic, 13);
    beacon.scale.set(2.5, 1, 2.5); mark.scale.set(2.6, 2.6, 1);
    g.position.set(x, groundH(x, z), z); scene.add(g);
    const q = { id: this.nextId++, kind: 'part', part, x, z, g, beacon, mark, t: Math.random() * 6, glintT: Math.random() * 3, found: false, spotted: false, by: null };
    this.list.push(q);
    return q;
  },
  // player h walks over a hidden part: it goes in the bag (once). Returns the part id, or null.
  check(h) {
    const m = h.mech; if (m.state === 'down') return null;
    const q = this.list.find((k) => !k.found && Math.hypot(k.x - m.pos.x, k.z - m.pos.z) < HIDDEN.reach); if (!q) return null;
    if (q.wkey && h.idx === 0 && Two.askPart(q)) return null;   // #167 slice 7: two players: the joiner asks the host's page first, so one part never goes in both bags
    return this.take(q, h);
  },
  take(q, h) {
    q.found = true; q.foundBy = h.idx; scene.remove(q.g);
    if (q.wkey) { World.take(q.wkey); if (Two.peer && Net.you === 0) Two.hostTook.add(q.wkey); Two.did('part', { k: q.wkey }); }   // #189: a world part: kept in the record (Garage.collect saves it), never back
    Game.bag[q.part] = (Game.bag[q.part] || 0) + 1; Garage.collect(q.part, 'meadow');
    if (h.idx === 0) updateHud.partPop = (updateHud.partPop || []).concat(q.part);   // +1 and its icon drop out of the 🔩 count
    const y = groundH(q.x, q.z) + 1;
    Sparks.burst(q.x, y, q.z, 36, SPARK_GLINT, 7); Impacts.flash(new V3(q.x, y, q.z), 2.5);
    if (!Game.manual) Sfx.find();
    return q.part;
  },
  // a glint every few seconds, so a sharp eye can spot one in the grass
  tick(dt) {
    for (const q of this.list) {
      if (q.found) continue;
      q.glintT -= dt;
      if (q.glintT <= 0) { q.glintT = 2.2 + Math.random() * 1.6; const y = groundH(q.x, q.z) + 0.7; Sparks.burst(q.x, y, q.z, 3, SPARK_GLINT, 1.5); Impacts.flash(new V3(q.x, y, q.z), 0.9); }
    }
  },
  sync(dt) { for (const q of this.list) if (!q.found) { q.t += dt; Beacon.show(q, q.spotted, q.t); } },
};

// Next / previous unlocked weapon (wheel, pad LB / RB)
function cycleWeapon(h, d) {
  const n = WEAPONS.length; let i = WEAPONS.indexOf(h.weapon);
  for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (Game.unlocked.has(WEAPONS[i])) break; }
  h.weapon = WEAPONS[i];
  if (!Game.manual) Sfx.click();
}
// Pick weapon w (keys, a tap on its slot): refused, with a buzz, while it's locked
function selectWeapon(h, w) {
  if (!h || !WEAPON[w]) return false;
  if (!Game.unlocked.has(w)) { if (!Game.manual) Sfx.buzz(); return false; }
  h.weapon = w; if (!Game.manual) Sfx.click();
  return true;
}

function gatherInput(dt) {
  const solo = Game.humans.length === 1;
  const tp = readTouch(), tpOn = touch.state.showing;   // #94: touch drives player 1
  for (const h of Game.humans) {
    const sc = SCHEMES[h.idx];
    const k = (n) => anyKey(sc[n]) || (solo && anyKey(SOLO_EXTRA[n]));
    const pad = readPad(h.idx);
    const tpad = h.idx === 0 && tpOn ? tp : null;
    if (h.idx === 0) touchButtons(h);
    if (!tpad) h.tpWpn = null;   // (a WEAPON press cut off by a panel or the pause neither cycles nor opens the picker)
    // the garage is open: player 0's pad works it; nobody drives, and no Start un-pauses the world under it
    if (Garage.on) { if (h.idx === 0) Garage.pad(pad); if (h.mech) { h.mech.input.throttle = h.mech.input.turn = 0; h.mech.input.attack = false; } continue; }
    // the fact grid or the parent view is open: player 0's pad works it, and the mech stands still
    if (h.idx === 0 && Progress.mode) { Progress.pad(pad); if (h.mech) { h.mech.input.throttle = h.mech.input.turn = 0; h.mech.input.attack = false; } continue; }
    // #167 slice 7: the two-player panel is open: player 0's pad works it
    if (h.idx === 0 && Two.on) { Two.pad(pad); if (h.mech) { h.mech.input.throttle = h.mech.input.turn = 0; h.mech.input.attack = false; } continue; }
    // #129: the wave picker is up: player 0's pad works it (its A picks a wave, not a pilot; Start picks too)
    if (h.idx === 0 && WavePick.on && Title.on && !Game.manual) { WavePick.pad(pad); if (h.mech) { h.mech.input.throttle = h.mech.input.turn = 0; h.mech.input.attack = false; } continue; }
    // Start pauses and carries on; on the title it picks the highlighted child, then the highlighted pilot.
    // The title's own keys and pad (◀ ▶, A, B) go to Title.input, and while it's up (outside manual mode)
    // the mech isn't driven.
    if (pad && pad.startP) {
      if (!Game.pilot && h.idx === 0 && !Game.manual) Title.start();   // (#49: in the maker it saves; on ➕ it opens the maker)
      else setPause(!Game.paused);
    }
    if (tpad && tpad.pauseP && !Game.paused) setPause(true);   // #94: the controller's pause (it only shows in play)
    const titleUp = h.idx === 0 && Title.on && !Game.manual;
    if (titleUp) Title.input(pad);
    sc.wpn.forEach((code, w) => { if (keysPressed.has(code)) selectWeapon(h, WEAPONS[w]); });
    if (pad && (pad.lbP || pad.rbP)) cycleWeapon(h, pad.rbP ? 1 : -1);
    // #94: WEAPON on the controller: a tap cycles to the next unlocked weapon (on letting go), a long press opens
    // (or closes) the picker instead. Timed in sim time, so __rb.step can drive it.
    if (tpad) {
      if (tpad.wpnH) { h.tpWpn ??= { t: 0, long: false }; h.tpWpn.t += dt; if (h.tpWpn.t >= WPN_HOLD && !h.tpWpn.long) { h.tpWpn.long = true; WpnPick.set(!WpnPick.on); if (!Game.manual) Sfx.click(); } }
      else if (h.tpWpn) { if (!h.tpWpn.long) { cycleWeapon(h, 1); WpnPick.set(false); } h.tpWpn = null; }
    }
    const picking = h.repair?.kind === 'parts', mending = h.idx === 0 && FixUI.mode === 'mend';
    const wiring = h.idx === 0 && FixUI.mode === 'wires', asking = h.repair?.kind === 'home';
    let turn = (k('right') ? 1 : 0) - (k('left') ? 1 : 0), thr = (k('up') ? 1 : 0) - (k('down') ? 1 : 0);
    // in the picker, the mend panel and the send-home panel the d-pad moves between tiles (◀ ▶), and in
    // the Quick Fix between plugs and ports (▲ ▼); the stick still steers
    if (pad) { turn += pad.lx - (picking || mending || asking || (wiring && (FixUI.entry || FixUI.puz)) ? pad.dpadX : 0); thr -= pad.ly - (wiring ? pad.dpadY : 0); }
    if (tpad) { turn += tpad.lx; thr -= tpad.ly; }   // #94: the touch stick, like a pad's left stick
    let padB = false;   // B was used by a panel this frame (so it doesn't also open the bag)
    h.ci.camX = (k('camR') ? 1 : 0) - (k('camL') ? 1 : 0) + (pad ? pad.rx : 0);
    h.ci.camY = pad ? -pad.ry : 0;
    h.rig.yaw = wrapAngle(h.rig.yaw - h.ci.camX * 1.8 * dt);
    h.rig.pitch = clamp(h.rig.pitch + h.ci.camY * 1.0 * dt, -0.35, 0.5);
    if (solo && mouse.locked) { h.rig.yaw = wrapAngle(h.rig.yaw - mouse.dx * 0.0025); h.rig.pitch = clamp(h.rig.pitch - mouse.dy * 0.002, -0.35, 0.5); }
    // #94: a drag on the right's empty space swings the torso (Family Knockout's camera-drag rates; up aims up, as the mouse)
    if (tpad && (tpad.lookDx || tpad.lookDy)) { h.rig.yaw = wrapAngle(h.rig.yaw - tpad.lookDx * 0.006); h.rig.pitch = clamp(h.rig.pitch - tpad.lookDy * 0.004, -0.35, 0.5); }
    const m = h.mech; if (!m) continue;
    m.input.weapon = h.weapon;
    if (Game.paused || titleUp) { m.input.throttle = m.input.turn = 0; m.input.attack = false; continue; }
    // ⭐ my facts: T opens the grid (and pauses) when no panel is up
    if (h.idx === 0 && keysPressed.has('KeyT') && !FixUI.mode && Progress.openGrid('hud')) continue;
    // the clear screen's 🔧: G or pad X opens the garage (no enemy is down to fix or take apart once it's cleared).
    // #59: beside a powered-down squadmate (its clock runs on through the clear) they're the prompt's 🔧 / 🔩, as mid-wave
    if (h.idx === 0 && Waves.showing && (keysPressed.has('KeyG') || (pad && pad.xP)) && !(!h.repair && promptRobot(h)) && Garage.open('clear').ok) continue;
    // the clear screen's ▶: Enter (which isn't also a shot) or pad A (not while the 🔧 panel, which uses A, is open)
    if (h.idx === 0 && Waves.showing && (keysPressed.has('Enter') || (pad && pad.aP && FixUI.mode !== 'mend'))) { keys.delete('Enter'); nextWave(); }
    // powered down: nothing moves, aims or fires until it reboots
    if (m.state === 'down') { m.input.throttle = m.input.turn = 0; m.input.attack = false; m.input.aimYaw = h.rig.yaw = m.torsoYaw; m.input.aimPitch = m.aimPitch; continue; }
    m.input.throttle = clamp(thr, -1, 1); m.input.turn = clamp(turn, -1, 1);
    m.input.attack = k('fire') || (solo && mouse.locked && mouse.down) || !!(pad && pad.rt) || !!(tpad && tpad.fireH);
    m.input.aimYaw = h.rig.yaw; m.input.aimPitch = h.rig.pitch;
    // G2 spring legs: jump (C, L, or a stick pressed in), not while fixing a robot or naming one
    if ((sc.jump.some((c) => keysPressed.has(c)) || (pad && pad.stickP) || (tpad && tpad.jumpP)) && !h.repair && !(h.idx === 0 && ['wires', 'parts', 'home', 'name'].includes(FixUI.mode))) jumpMech(h);
    // the prompt beside a downed robot: 🔧 fix or 🔩 take parts
    const pr = !h.repair && promptRobot(h);
    if (pr) {
      if (sc.fix.some((c) => keysPressed.has(c)) || (pad && pad.xP)) chooseFor(h, pr, 'fix');
      else if (tpad && tpad.fixP) { if (chooseFor(h, pr, 'fix').ok && h.idx === 0 && !Game.squad.includes(pr) && !ROBOT_TYPES[pr.type].noParts) FixUI.thenParts = pr; }   // (#121: a clone has no parts choice)   // #103: left unfixed, the parts choice opens (not for a downed squadmate's rescue: ✖ just closes, as on main)
      else if (sc.parts.some((c) => keysPressed.has(c)) || (pad && pad.yP)) chooseFor(h, pr, 'parts');
    } else if (asking && pad) {
      // who goes home: d-pad ◀ ▶ moves between squadmates, A sends that one home, B backs out
      const rp = h.repair, n = Game.squad.length;
      if (n && (pad.leftP || pad.rightP)) { rp.cur = (rp.cur + (pad.rightP ? 1 : -1) + n) % n; if (h.idx === 0) FixUI.homeWarn = null; }
      if (pad.aP && n) { if (h.idx === 0) FixUI.pickHome(h, Game.squad[rp.cur % n]); else chooseHome(h, Game.squad[rp.cur % n]); }
      else if (pad.bP) { padB = true; cancelRepair(h); if (h.idx === 0) FixUI.relock(); }
      if (h.idx === 0 && FixUI.mode === 'home') FixUI.drawHome();
    } else if (wiring && pad) {
      // the Quick Fix: d-pad ▲ ▼ moves, A picks up a plug (or patches a burnt one) then A on a port
      // plugs it in; B puts the plug back down, or backs out
      if (FixUI.puz) { padB = pad.bP; FixUI.padPuzzle(pad); }   // P3-1: an open puzzle: d-pad, A, B back to the board
      else if (FixUI.entry) { padB = pad.bP; FixUI.padEntry(pad); }
      else if (pad.bP) { padB = true; if (FixUI.sel >= 0) { FixUI.sel = -1; FixUI.pad = 'plug'; FixUI.draw(); } else FixUI.dismiss(); }
      else FixUI.padWires(pad);
    } else if (picking) {
      // the parts picker: d-pad ◀ ▶ moves, A picks, Y (or the 🔩 key) takes them, B backs out
      const rp = h.repair, n = rp.r.parts.length;
      if (pad && (pad.leftP || pad.rightP)) rp.cur = (rp.cur + (pad.rightP ? 1 : -1) + n) % n;
      if (pad && pad.aP) FixUI.pick(h, rp.r.parts[rp.cur]);
      if (sc.parts.some((c) => keysPressed.has(c)) || (pad && pad.yP)) FixUI.takePicks(h);
      else if (pad && pad.bP) { cancelRepair(h); if (h.idx === 0) FixUI.relock(); }
      if (h.idx === 0) FixUI.drawPicker();
    }
    // fix my mech: 🔧 key or pad LT opens and closes it; in it, d-pad ◀ ▶ moves, A uses a part, B backs out
    if (h.idx === 0 && !picking && (sc.mend.some((c) => keysPressed.has(c)) || (pad && pad.ltP) || (tpad && tpad.mendP))) FixUI.toggleMend();
    else if (mending && pad) {
      const n = FixUI.mendIds().length;
      if (n && (pad.leftP || pad.rightP)) FixUI.mendCur = (FixUI.mendCur + (pad.rightP ? 1 : -1) + n) % n;
      if (pad.aP && n) FixUI.useMend(h, FixUI.mendIds()[FixUI.mendCur % n]);
      if (pad.bP) FixUI.dismiss();
    }
    if (h.idx === 0 && FixUI.mode === 'mend') FixUI.drawMend();
    // the parts bag: 🎒 key or pad Back (or B when no panel is open)
    if (h.idx === 0 && !picking && !mending && !asking && !wiring && (sc.bag.some((c) => keysPressed.has(c)) || (pad && (pad.backP || (pad.bP && !padB && FixUI.mode !== 'wires'))))) FixUI.toggleBag();
  }
  mouse.dx = mouse.dy = 0;
  keysPressed.clear();
}

function tick(dt) {
  if (Game.state !== 'play' || Game.paused) return;
  Game.ticks++;
  if (Adv.pending) Adv.flush();   // G4: an unlock's toast held while a fix panel was up
  if (TierToast.pending) TierToast.flush();   // #43: a tier-up's toast held for a fix panel or the unlock toast
  Meadow.time.value += dt;
  // Robots think at 20 Hz (Family Knockout's bot loop), writing their input.
  // Glitched ones run their type's brain; squadmates their type's squad job (each built on allyAI).
  for (const r of Game.robots) {
    if (r.net || r.state === 'down' || r.ringWait || ringHeld(r)) continue;   // (#167 slice 3: a ring's champion stands still till its fight starts; #230: and a won one's while its ring is away)
    r.ai.think -= dt;
    if (r.ai.think <= 0) { const T = ROBOT_TYPES[r.type]; r.ai.think = 0.05; r.ai.alert = Math.max(0, (r.ai.alert || 0) - 0.05); if (r.state === 'ally') T.ally(r, 0.05); else if (!(Game.world && (World.cpLeave(r) || World.leave(r)))) T.ai(r, 0.05); }   // (#271: out of a checkpoint's safe zone, by a tower's door first when it's in one; #217: out of a tower. cpLeave goes first (fourth review): with player 1 at the post, leave() walked a robot in a tower in the zone at the door every think, cpLeave never ran, and cpKeep, not seeing cpLeave's door way, put it back nearly every frame)
  }
  // a repair holds only while the player stays by the robot
  for (const h of Game.humans) { const rp = h.repair; if (rp && (rp.r.state !== 'down' || flatDist(rp.r, h.mech) > REPAIR.keepRange)) cancelRepair(h); }
  for (const h of Game.humans) for (const s in h.heals) h.heals[s] = 0;     // heals are counted per tick
  for (const m of Game.mechs) {
    // a powered-down mech's controls do nothing, whatever is held
    if (m.state === 'down') { m.input.throttle = m.input.turn = 0; m.input.attack = false; m.input.boost = false; m.input.aimYaw = m.torsoYaw; m.input.aimPitch = m.aimPitch; }
    if (m.peer) { Two.mechTick(m, dt); continue; }       // #167 slice 7: the friend's mech is drawn from what their page sends
    mechTick(m, dt); combatTick(m, dt);
  }
  for (const r of [...Game.robots]) robotTick(r, dt);   // (a copy: #59 a squadmate can be destroyed in its tick)
  Satellites.tick();                                     // #123: who each satellite links now (before the rounds land)
  Bullets.tick(dt);
  Copier.tick(dt);                                       // #121 (after the rounds have moved: its shield stops them)
  Axes.tick(dt);                                         // #122: the Knight's axes along the ground
  rams();
  allyRams();
  separate(dt);
  for (const h of Game.humans) playerTick(h, dt);
  Two.battleTick(dt);                                    // #167 slice 8
  Sparks.tick(dt);
  Impacts.tick(dt);
  RailFx.tick(dt);
  Props.tick(dt);
  Hidden.tick(dt);
  if (Game.world) World.tick(dt);                        // #167: chunks in and out, robots swept
  Game.hurtFlash = Math.max(0, Game.hurtFlash - dt * 2.5);
  Waves.check();
}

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

function render(dt) {
  // I1: a frame drawn with a sprite showing an icon not drawn yet (never: the boot preloads them before one can show)
  if (iconTex.pending) { let b = 0; scene.traverseVisible((o) => { if (o.isSprite && o.material.map?.userData?.drawn === false) b = 1; }); iconTex.blank += b; }
  const W = innerWidth, H = innerHeight;
  Two.frame(dt);                                         // #167 slice 7
  for (const m of Game.mechs) syncMechModel(m);
  for (const r of Game.robots) syncRobotModel(r, dt);
  Copier.sync(dt);
  Axes.sync();                                           // #122
  Satellites.sync();                                     // #123: the link beams and the shields
  Bullets.sync();
  Pulses.sync();
  RailFx.sync();
  Sparks.sync();
  Impacts.sync();
  Kits.sync(dt);
  Hidden.sync(dt);
  Props.sync();
  Beams.sync();
  Dust.update(dt);
  // #70: 🚜 Tracks' rolling sound follows the sim's roll; silent while paused, in the garage or on the title
  if (Sfx.ctx) { const m0 = Game.humans[0]?.mech; Sfx.setRoll(!Game.manual && !Game.paused && !Garage.on && !Title.on && m0 ? m0.roll || 0 : 0); }
  if (Garage.on) { Garage.render(dt); updateHud(); return; }   // the bay instead of the meadow (the world is paused)
  const h = Game.humans[0]; if (!h) return;
  h.rig.farT = touch.state.touchMode && H > W ? 1 : 0;   // #103: upright on a touch screen, the camera pulls back
  h.rig.update(dt, h.mech);
  const c = h.rig.cam; c.aspect = W / H; c.updateProjectionMatrix();
  // keep the sun's shadow box on the player
  const s = Meadow.sun, p = h.mech.pos;
  s.position.set(p.x + 30, p.y + 55, p.z + 18); s.target.position.copy(p); s.target.updateMatrixWorld();
  Meadow.sky.position.copy(c.position);
  if (Game.world) World.sync();                          // #167: towers and caves in the way go see-through
  renderPass.camera = c;
  composer.render(dt);
  Two.view(c);                                           // #167 slice 7: the friend's face or arrow
  if (!Game.manual && Sfx.ctx) Sfx.setHum(Math.min(1, Math.abs(h.mech.speed) / MECH.topSpeed));
  updateHud();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (!Game.manual) {
    gatherInput(dt);
    if (!Game.paused) { Game.acc += dt; let n = 0; while (Game.acc >= DT && n < MAX_STEPS) { tick(DT); Game.acc -= DT; n++; } if (n >= MAX_STEPS) Game.acc = 0; }
    else Game.acc = 0;
    render(dt);
  }
  requestAnimationFrame(frame);
}

function startPlay() {
  Sfx.unlock(); Sfx.click();
  setPause(false);
  // the first start (a pilot picked on the title screen) brings out wave 1; resuming from pause never
  // spawns again, even with the meadow empty (manual mode waits for __rb.nextWave())
  // (#122: wave START_WAVE, 1 unless the page has ?wave=N; #129: or the wave picker's pick: firstWave)
  if (Game.wave === 0 && Game.humans[0] && !Game.manual && !Game.world) Waves.spawn(firstWave());   // (#167: the endless world has no waves)
  // (a pad's A or a hook isn't a user gesture, so the lock can be refused: the mouse just isn't captured yet)
  if (Game.humans.length === 1 && !touch.state.touchMode) canvas.requestPointerLock?.()?.catch?.(() => {});   // (#94: never on a touch screen)
}
$('go').addEventListener('click', (e) => { e.stopPropagation(); startPlay(); });
// #103: the touch pause menu. Each row acts on its click, which comes after the touch has ended, so the panel it opens
// can't take the same tap. Bag opens over the menu (the world stays paused) and its ✖ comes back to it; Garage opens the
// garage on its 🦾 Mech tab and Trophies on its 🏆 Trophies tab; Facts is the ⭐ grid; Sound turns all sound off or on.
function drawPauseMenu() {
  const two = Two.may(); $('tmTwo').classList.toggle('off', !two); $('tpMenu').classList.toggle('seven', two); $('twoB').classList.toggle('on', two);   // #167 slice 7
  const bt = two && !!Two.peer?.hi; $('tmBattle').classList.toggle('off', !bt); $('battleB').classList.toggle('on', bt);   // #167 slice 8: Battle, while together
  for (const id of ['tmBattle', 'battleB']) $(id).setAttribute('aria-pressed', String(Two.battle));
  $('tmBagN').textContent = Game.parts;
  $('tmFacts').classList.toggle('off', !$('gridB').classList.contains('on')); $('tmFactsN').textContent = $('gridN').textContent;
  $('tmFoundN').textContent = foundText();
  const k = Sfx.muted ? 'mute' : 'sound', el = $('tmSound').querySelector('.snd');
  if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = icon(k); }
  $('tmSound').classList.toggle('muted', Sfx.muted); $('tmSound').setAttribute('aria-pressed', String(!Sfx.muted));
}
$('tmGo').addEventListener('click', (e) => { e.stopPropagation(); startPlay(); });
$('tmBag').addEventListener('click', (e) => { e.stopPropagation(); if (Game.paused && Game.pilot && !FixUI.mode) FixUI.toggleBag(); });
$('tmGarage').addEventListener('click', (e) => { e.stopPropagation(); Sfx.unlock(); if (Garage.open('pause').ok) Garage.setTab('mech'); });
$('tmFacts').addEventListener('click', (e) => { e.stopPropagation(); Progress.openGrid('pause'); });
$('tmTrophies').addEventListener('click', (e) => { e.stopPropagation(); Sfx.unlock(); if (Garage.open('pause').ok) Garage.setTab('trophies'); });
// #167 slice 7: 2 Players; slice 8: Battle on or off (#275: a tap or click, P / B, or the pad's Back / B on the pause screen)
function pauseTwo(keyed = false) { Sfx.unlock(); Sfx.click(); Two.open(keyed); }   // keyed: from P (taps, clicks and the pad: not)
function pauseBattle() { Sfx.unlock(); Sfx.click(); Two.setBattle(!Two.battle); drawPauseMenu(); }
for (const id of ['twoB', 'tmTwo']) $(id).addEventListener('click', (e) => { e.stopPropagation(); pauseTwo(); });
for (const id of ['battleB', 'tmBattle']) $(id).addEventListener('click', (e) => { e.stopPropagation(); pauseBattle(); });
$('tmSound').addEventListener('click', (e) => { e.stopPropagation(); Sfx.setMuted(!Sfx.muted); Sfx.unlock(); Sfx.click(); drawPauseMenu(); });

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


// ===========================================================================
// Waves. The meadow is cleared when no glitched or powered-down robot is left
// in it: each one fixed (a squadmate, which doesn't count) or taken apart. A
// powered-down robot isn't beaten: it reboots if nobody deals with it. A
// powered-down squadmate doesn't hold up the clear (#59, #76): its rescue clock
// runs on through the clear screen and into the next wave. Wave 0
// (the title, or manual mode before __rb.nextWave()) never clears, so the clear
// screen can't come up before wave 1 is out. The clear screen celebrates over the
// running world (stars, 🔧 fixed, 🔩 taken apart, 🔍 found this wave); its ▶
// (Enter, pad A, or __rb.nextWave()) brings the next wave in from the meadow's
// edge. The squad, bag, weapons, health, pilot, broken props and found parts carry on.
// ===========================================================================
const Waves = {
  party: 0,                                       // the wave whose clear has been celebrated
  // #129: the wave out now came out in play (spawn, from the first wave out or the one before it), so its clear counts toward
  // the waves cleared (Facts.clearedWave); __rb.waveTo, which sets the number without a wave, turns it off
  counts: false,
  // the robot types in wave n (a drone is a whole swarm) and how much tougher its robots are
  // #120: from wave NINJA.from a Ninja and its minions (one entry, 'ninja': a crew) take the last extra robot's place
  // #122: a boss wave (Waves.boss) is the same plus its boss ('knight', last); with BOSS_WAVE.extras off, a boss wave's list
  // is WAVE.base and the boss (the extras, and the Ninja crew in their place, stay on every other wave)
  // #132: in mode m (the run's, else whoever is playing's pick: Waves.mode): a wave MODES[m].waves writes out is that list
  // ('boss': the wave's boss); otherwise Normal's rules with MODES[m].extras × the extras (rounded down), the Ninja crew from
  // MODES[m].ninja (Normal: NINJA.from). Normal and Hard are exactly as before
  list(n, m = this.mode()) {
    const M = MODES[modeOf(m)], F = M.waves[n];
    if (F) return F.map((t) => (t === 'boss' ? this.bossOf(n) : t)).filter(Boolean);
    if (n <= 1) return ['charger', 'sniper', 'drone', 'bouncer'];
    const x = Math.floor(Math.min(n - 1, WAVE.extraMax) * M.extras);
    let L = WAVE.base.concat(Array.from({ length: x }, (_, i) => WAVE.extras[i % WAVE.extras.length]));
    if (n >= (M.ninja ?? NINJA.from) && x > 0) L[L.length - 1] = 'ninja';
    const boss = this.bossOf(n);
    if (boss) { if (!BOSS_WAVE.extras) L = WAVE.base.slice(); L.push(boss); }
    return L;
  },
  // #132: the mode the waves follow: the run's (latched when the pilot is picked), else whoever is playing's pick
  mode() { return modeOf(Game.mode ?? ModePick.pick()); },
  // #132: is wave n written out in mode m (MODES[m].waves)? Then it brings only what's listed: no copier, no satellite
  fixed(n, m = this.mode()) { return !!MODES[modeOf(m)].waves[n]; },
  // #122 (Q9 A): is wave n a boss wave? Every BOSS_WAVE.every waves (5, 10, 15 …). Its boss: the Knight (the first boss; later
  // bosses can take later boss waves here)
  // #141 (Q1 A): the Knight and the Centipede in turn. #355 (Daniel's decision B): three in turn, the Knight on 5, 20, 35 …,
  // the Centipede on 10, 25, 40 …, Razor on 15, 30, 45 …, in every mode (a mode's written-out 'boss' is this too: Easy's wave
  // 5 is the Knight)
  boss(n) { const E = BOSS_WAVE.every; return Number.isInteger(n) && n >= E && n % E === 0; },
  bossOf(n) { return this.boss(n) ? ['knight', 'centipede', 'razor'][(n / BOSS_WAVE.every - 1) % 3] : null; },   // #355: three in turn
  // #141: the first boss wave boss `type` comes on (null: none up to wave 99)
  firstOf(type) { for (let n = BOSS_WAVE.every; n <= 99; n += BOSS_WAVE.every) if (this.bossOf(n) === type) return n; return null; },
  // #123 (Q11): does wave n bring a satellite? Every wave from SATELLITE.from (5), boss waves too while BOSS_WAVE.satellite is on.
  // The one place it's asked (it isn't in list(n): it comes beside the wave's robots, like the copier)
  // (#132: in mode m: from MODES[m].satellite, Normal's SATELLITE.from; never on a wave the mode writes out)
  satellite(n, m = this.mode()) { const M = MODES[modeOf(m)]; return Number.isInteger(n) && n >= (M.satellite ?? SATELLITE.from) && !this.fixed(n, m) && (!this.boss(n) || BOSS_WAVE.satellite); },
  tough(n) { return n <= 1 ? 1 : Math.min(WAVE.toughMax, 1 + WAVE.tough * (n - 1)); },
  // #121 (Q7): does wave n get a copier? Every COPIER.wave.every waves from COPIER.wave.from (4, 6, 8, 10 …), boss waves too.
  // The one place it's asked (N3's BOSS_WAVE.copier switch goes here)
  // (#122: a boss wave keeps its copier only with BOSS_WAVE.copier on)
  // (#132: in mode m: not before MODES[m].copier, nor on a wave the mode writes out; Normal's cadence otherwise)
  copier(n, m = this.mode()) { const W = COPIER.wave, M = MODES[modeOf(m)]; return n >= W.from && n >= (M.copier ?? W.from) && !this.fixed(n, m) && (n - W.from) % W.every === 0 && (!this.boss(n) || BOSS_WAVE.copier); },
  // #132: × every glitched robot's health in mode m's waves (Hard 1.25), on top of tough(n)
  health(m = this.mode()) { return MODES[modeOf(m)].health; },
  spawn(n) {
    const p = Game.humans[0]?.mech; if (!p) return [];
    const before = new Set(Game.robots);
    Game.wave = n; Game.cleared = false; this.counts = true;
    Axes.clear();                                 // #122: a Knight's axes still out from the last wave drop
    if (p.adv?.shield) p.shield = ADV.shield;     // G4: the shield emitter is back to full each wave
    Object.assign(Game.waveStats, { fixed: 0, taken: 0, found0: Hidden.list.filter((q) => q.found).length, downs0: p.downs, robots: 0, fast: 0 });
    const hp = this.health();                     // #132: the mode's × health (1 in Easy and Normal, so they're untouched)
    if (n === 1) {
      const at = (a, d) => [p.pos.x - Math.sin(p.legHeading + a) * d, p.pos.z - Math.cos(p.legHeading + a) * d];
      if (!this.fixed(1)) {
        // as it always was: a Charger out of the trees ahead; a Sniper, a drone swarm and a Bouncer
        // already roaming the meadow further out
        spawnRobot('charger', ...at(0, 45));
        spawn('sniper', ...at(1.9, 85)); spawn('drone', ...at(-2.0, 75)); spawn('bouncer', ...at(Math.PI, 65));
      } else {
        // #132: a mode's own wave 1 (Easy: the drone swarm alone): each of its robots where wave 1 always puts that type
        const spot = { charger: [0, 45], sniper: [1.9, 85], drone: [-2.0, 75], bouncer: [Math.PI, 65] };
        this.list(1).forEach((t, i) => spawn(t, ...at(...(spot[t] || [i * 1.3, 70]))));
      }
      if (hp !== 1) for (const r of Game.robots) if (!before.has(r)) r.health = r.maxHealth = Math.round(r.maxHealth * hp);
    } else {
      // spread along the edge on the far side of the meadow, each heading for a spot well inside it
      // (#132: each robot's health × the mode's too: Hard's 1.25)
      const types = this.list(n), k = this.tough(n) * hp, R = Math.hypot(p.pos.x, p.pos.z);
      const base = R > 10 ? Math.atan2(-p.pos.z, -p.pos.x) : Math.random() * Math.PI * 2;
      types.forEach((type, i) => {
        const a = base + ((i + 0.5) / types.length - 0.5) * WAVE.arc, at = this.edgeSpot(a, p);
        const out = spawn(type, at.x, at.z), list = [].concat(out);
        for (const r of list) r.health = r.maxHealth = Math.round(r.maxHealth * k);
        const d = lerp(WAVE.inner[0], WAVE.inner[1], Math.random()), wp = { x: Math.cos(a) * d, z: Math.sin(a) * d };
        const sw = Array.isArray(out) ? Game.swarms[out[0].swarm] : null;
        if (sw) { sw.wp = wp; sw.wpUntil = Game.ticks + 25 * SIM_HZ; }
        else for (const r of list) { r.ai.wp = wp; r.ai.wpT = 25; }   // (#120: a Ninja's crew heads for one spot)
      });
    }
    const fresh = Game.robots.filter((r) => !before.has(r));
    Game.waveStats.robots = fresh.length;
    // #123: a satellite wave's one satellite (none while one is still out), toughened with the wave, beside the wave's boss if it
    // has one (so wave 5's links to the Knight from the start), else beside its first robot on the ground; 8 m further out
    if (this.satellite(n) && !Game.robots.some((r) => ROBOT_TYPES[r.type].high && !Game.squad.includes(r))) {
      const at = fresh.find((r) => ROBOT_TYPES[r.type].boss) || fresh.find((r) => !ROBOT_TYPES[r.type].flies);
      let x, z;
      if (at) { const dx = at.pos.x - p.pos.x, dz = at.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1; x = at.pos.x + dx / d * 8; z = at.pos.z + dz / d * 8; }
      else ({ x, z } = this.edgeSpot(Math.random() * Math.PI * 2, p));
      const s = spawn('satellite', x, z);
      s.health = s.maxHealth = Math.round(s.maxHealth * this.tough(n) * hp);   // (#132: × the mode's health)
      if (at) { s.ai.wp = { ...(at.ai.wp || { x: at.pos.x, z: at.pos.z }) }; s.ai.wpT = 25; }
      fresh.push(s); Game.waveStats.robots = fresh.length;
    }
    if (this.copier(n)) Copier.launch();          // #121: the copier comes COPIER.arrive s in (its clone counts in robots then)
    updateHud.newWave = true;                     // the 🌊 badge pulses
    this.draw();
    return fresh;
  },
  // a spot on the meadow's edge near angle a, clear of trees and rocks and not on top of the player
  edgeSpot(a, p) {
    for (let t = 0; t < 30; t++) {
      const aa = a + (t ? (Math.random() - 0.5) * 0.7 : 0), d = WAVE.edge + (t ? (Math.random() - 0.5) * 6 : 0);
      const x = Math.cos(aa) * d, z = Math.sin(aa) * d;
      if (Math.hypot(x - p.pos.x, z - p.pos.z) < WAVE.keepOff) continue;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 3)) continue;
      return { x, z };
    }
    return { x: Math.cos(a) * WAVE.edge, z: Math.sin(a) * WAVE.edge };
  },
  // cleared: a wave is out and nothing but squadmates is left in it (#59: running or powered down)
  check() {
    const was = Game.cleared;
    Game.cleared = Game.wave >= 1 && !Copier.pending() && !Game.robots.some((r) => r.state !== 'ally' && !Game.squad.includes(r));   // (#121: nor a copier still to make its clone)
    if (Game.cleared !== was) this.draw();
    if (Game.cleared) Squad.earn(!was);           // #58: recruits from an earlier wave earn their place; the wave's end is saved
    return Game.cleared;
  },
  stats() {
    const S = Game.waveStats, m = Game.humans[0]?.mech, found = Hidden.list.filter((q) => q.found).length;
    const downs = m ? m.downs - S.downs0 : 0;
    return { fixed: S.fixed, taken: S.taken, found: found - S.found0, robots: S.robots, left: Game.robots.filter((r) => r.state !== 'ally' && !Game.squad.includes(r)).length, downs,
      stars: Game.cleared ? 1 + (S.fixed > 0 ? 1 : 0) + (downs === 0 ? 1 : 0) : 0,
      // fast = fast math repairs this wave (gold robots); bonus = the 🌟 they earn, on top of the 3 stars
      fast: S.fast, bonus: Game.cleared && S.fast > 0 ? 1 : 0 };
  },
  // up over the meadow once it's cleared, but not over the title / pause screen or a panel that needs
  // the middle of the screen (naming, wiring, picking parts, who goes home); the bag and 🔧 can be open
  get showing() { return Game.cleared && !Title.on && !['name', 'wires', 'parts', 'home'].includes(FixUI.mode); },
  draw() {
    const on = this.showing, el = $('clear');
    if (on !== el.classList.contains('on')) el.classList.toggle('on', on);
    if (on) {
      const s = this.stats();
      $('clearFixed').textContent = s.fixed; $('clearTaken').textContent = s.taken; $('clearFound').textContent = s.found;
      [...$('clearStars').children].forEach((st, i) => { if (st.classList.contains('bonus')) st.classList.toggle('on', !!s.bonus); else st.classList.toggle('off', i >= s.stars); });
      // (#129: the moment the clear's ⭐s show is the moment the wave counts as cleared: whoever is playing's best is latched)
      if (this.party !== Game.wave) { this.party = Game.wave; if (this.counts) Facts.clearedWave(Game.wave); this.celebrate(); }
    }
    // #167 slice 2: in the endless world the chip shows player 1's level (World.lvl) by the world's mountain, and from the level
    // bosses come on (WORLD.harder.boss.from) the ⚔️, edged gold, as a boss wave's
    const wv = $('waveHud'), lv = Game.world ? World.lvl : 0, n = Game.world ? lv : Game.wave;
    wv.classList.toggle('on', n > 0); $('waveN').textContent = n;
    wv.classList.toggle('lvl', !!Game.world);
    if (wv.getAttribute('aria-label') !== (Game.world ? 'Level' : 'Wave')) wv.setAttribute('aria-label', Game.world ? 'Level' : 'Wave');
    wv.classList.toggle('boss', Game.world ? lv >= WORLD.harder.boss.from : Game.wave > 0 && this.boss(Game.wave));   // #122: a boss wave's chip: the ⚔️ for the 🌊, edged gold
    wv.classList.toggle('w2', n >= 10);                   // (#122: two digits: on a narrow touch screen it slims, clear of the health bar)
    if (updateHud.newWave) { wv.classList.remove('new'); void wv.offsetWidth; wv.classList.add('new'); updateHud.newWave = false; }
  },
  // confetti over the screen, fireworks of sparks round the mech, a fanfare; and the mouse is let go,
  // so the ▶ can be clicked (that isn't a pause: the world keeps running)
  celebrate() {
    confetti($('confetti'), 60);
    const m = Game.humans[0]?.mech;
    if (m) [SPARK_HOT, SPARK_ZAP, SPARK_MEND, SPARK_GLINT, SPARK_RAIL].forEach((c, i) => Sparks.burst(m.pos.x + Math.cos(i * 1.3) * 5, m.pos.y + 9 + i, m.pos.z + Math.sin(i * 1.3) * 5, 30, c, 9));
    if (!Game.manual) { Sfx.cleared(); if (document.pointerLockElement) document.exitPointerLock(); }
  },
};
// The clear screen's ▶: the next wave rolls in. Refused before the meadow is cleared; from wave 0
// (manual mode, where start() doesn't spawn) it brings out wave 1.
function nextWave() {
  if (!Game.humans[0]) return { ok: false, why: 'no player' };
  if (Game.world) return { ok: false, why: 'world' };   // (#167: the endless world has no waves)
  if (Game.wave > 0 && !Game.cleared) return { ok: false, why: 'not cleared', wave: Game.wave };
  const fresh = Waves.spawn(Game.wave === 0 ? firstWave() : Game.wave + 1);   // (#122: from wave 0, START_WAVE; #129: or the picker's pick)
  if (!Game.manual) { Sfx.unlock(); Sfx.waveIn(); }
  if (!FixUI.mode) FixUI.relock();
  return { ok: true, wave: Game.wave, robots: fresh.length };
}
$('nextB').addEventListener('click', (e) => { e.stopPropagation(); if (Waves.showing) nextWave(); });
$('pilots').addEventListener('click', (e) => { const b = e.target.closest('.pilot'); if (b) { e.stopPropagation(); startGame(b.dataset.p); } });
// (#49: a click from the keys, Enter / Space on a focused tile, is Title.input's; a tile that gets focus takes the cursor)
$('kids').addEventListener('click', (e) => {
  const b = e.target.closest('.kid'); if (!b) return;
  e.stopPropagation();
  if (e.detail === 0 && !e.pointerType) return;
  Title.kid = [...$('kids').children].indexOf(b); Title.draw();
  Title.activate(e.pointerType === 'touch' ? 'touch' : 'mouse');
});
$('kids').addEventListener('focusin', (e) => { const b = e.target.closest('.kid'); if (b && !Game.child) { const i = [...$('kids').children].indexOf(b); if (i !== Title.kid) { Title.kid = i; Title.draw(); } } });
// ◀ on the pilot pick: back to who's playing (on the pause screen the chip only shows who it is)
$('kidB').addEventListener('click', (e) => { e.stopPropagation(); if (!Game.pilot) { Sfx.click(); pickChild(null); } });

// ===========================================================================
// Test hooks: the Chrome test tab gets no animation frames, so checks drive
// the game with __rb.manual(true), __rb.step(n) and __rb.render().
// ===========================================================================
const r3 = (v) => Math.round(v * 1000) / 1000;
function boardState(r) {
  const B = r.board, W = r.wires, M = !!W.facts;
  const slots = W.plugs.map((ci, i) => ({ kind: M ? 'math' : 'colour', type: M ? W.facts[i].key : WIRE_COLORS[ci].color, plug: i, done: W.link[i] >= 0 }));
  for (let k = 0; k < B.n; k++) slots.push({ kind: 'puzzle', type: B.puzzles?.[k]?.type ?? null, puzzle: k, done: !!B.puzzles?.[k]?.done });
  return { wave: B.wave, band: B.band, math: W.plugs.length, slots, ports: W.ports.length, shown: M ? W.ports.filter((_, j) => !portHidden(W, j)).length : W.ports.length,
    decoys: W.decoys ? [...W.decoys] : [], target: B.target, burnt: B.burnt,
    puzzles: B.puzzles ? B.puzzles.map((q) => ({ ...q, choices: [...q.choices], ...(Array.isArray(q.answer) ? { answer: [...q.answer] } : {}) })) : null, done: boardDone(r) };
}
function robotState(r) {
  const p0 = Game.humans[0]?.mech, wc = (ci) => (ci >= DECOY ? { color: null, shape: null, decoy: true } : { color: WIRE_COLORS[ci].color, shape: WIRE_COLORS[ci].shape });
  return {
    id: r.id, type: r.type, name: r.name, x: r3(r.pos.x), z: r3(r.pos.z),
    health: r.health, maxHealth: r.maxHealth,
    // #123: linkBy = the satellite linking it now (its shield and harder hits; null: none); a satellite: linked = the ids it links,
    // at = what it hangs over (glitched)
    linkBy: r.linkBy ?? null, satellite: ROBOT_TYPES[r.type].high ? { linked: [...(r.linked || [])], at: r.ai.at ?? null } : null,
    state: r.state,                                   // 'glitched' | 'down' | 'ally'
    mode: r.ai.mode,                                  // roam | off; Charger stalk | windup | charge | recover; Sniper flee | close | hold;
                                                      // drone orbit | dive; Bouncer stalk | crouch | air | land; squad follow | idle (drone scout)
                                                      // #120: Ninja stalk | tell | dash | combo | recover; minion tag | stalk | windup | recover;
                                                      // a squadmate Ninja or minion flank | fkick
    // flicker (glitched) | off | blink (about to reboot) | steady (ally); color: its random glow colour;
    // level is the same in any colour (it's drawn at level × k, so every colour is as bright)
    glow: { mode: r.glowMode, level: r3(r.glow), color: r.glowColor, k: r3(r.glowK) },
    rebootIn: r.state === 'down' ? r3(r.downT) : null, downs: r.downs, reboots: r.reboots,
    repairing: !!r.repairBy,                          // its reboot clock holds while true
    // plugs[i] belongs in the port with the same colour; link[i] = the port it's in (-1 = loose)
    // burnt[i]: plug i is charred and needs patching first (patch()); scrub[i]: taps left to strip it clean
    // math wiring (set when its Quick Fix opens; colour wiring leaves them null): math = it's a math board;
    // facts[i] = plug i's fact { a, b, key, answer, stage, text as shown }; answers[j] = what port j shows
    // (null while it's a typed plug's ❓); show = the plug showing its right answer after a miss (-1 = none);
    // log = this try's answers { plug, key, value, right, fast, ms }; fast = it's a fast repair so far
    wires: { plugs: r.wires.plugs.map(wc), ports: r.wires.ports.map(wc), link: [...r.wires.link], burnt: [...r.wires.burnt], scrub: [...r.wires.scrub],
      math: !!r.wires.facts,
      // typed[i]: plug i is answered by typing (🔢: a Learning / Known / Mastered fact, or burnt) and isn't in yet
      typed: r.wires.plugs.map((_, i) => typedPlug(r.wires, i)),
      facts: r.wires.facts ? r.wires.facts.map((f) => ({ op: f.op, a: f.a, b: f.b, key: f.key, answer: f.answer, stage: f.stage, text: factText(f) })) : null,   // (#142: op '×' | '÷')
      answers: r.wires.facts ? r.wires.ports.map((_, j) => (portHidden(r.wires, j) ? null : portAnswer(r.wires, j))) : null,
      show: r.wires.show && r.wires.show.until > performance.now() ? r.wires.show.plug : -1,
      log: (r.wires.log || []).map((e) => ({ ...e })), fast: fastRepair(r.wires) },
    wrongWires: r.wrongWires,
    // P3-1: its fix board (from wave 1; null at wave 0 and until it's down): band; slots in order, the wires (kind
    // 'math' | 'colour', type = the fact's key or the wire's colour, plug) then the puzzles (kind 'puzzle', type 'break'
    // 🔥 | 'part' 🔍, puzzle = its index for puzzle()); ports = answer ports on the board (decoys included), shown =
    // the answers showing (not ❓); puzzles (dealt when the fix first opens, null before): type, choices (segment
    // indexes | part ids), answer, wrong taps, done, cut ('charred' | 'loose', 🔥), symptom (🔍); target (ms)
    board: r.board ? boardState(r) : null,
    gold: !!r.gold,                                   // fixed by a fast math repair: gold glow, more health
    // how it was beaten and what that left to repair (null until it's been downed; cleared when it reboots):
    // by: 'em' (shut down by shock) or the last hit's weapon; wires and burnt as dealt; burntLeft still charred;
    // total = wires + burnt (the faults to deal with); wear (FAULTS); health it went down with
    faults: r.faults ? { ...r.faults, burntLeft: r.wires.burnt.filter(Boolean).length, total: r.faults.wires + r.faults.burnt } : null,
    harm: Object.fromEntries(Object.entries(r.harm).map(([w, d]) => [w, r3(d)])),   // damage since it last booted, by weapon
    shock: r3(r.shock),                               // electromagnetic shock, 0..ROBOT.shockMax (shuts it down at max)
    hits: { ...r.hits },                              // real weapon hits only (damage() doesn't count)
    parts: r.state === 'down' ? [...r.parts] : null,  // part ids it can be taken apart for (ids in PARTS); null unless down
    takeMax: takeMaxOf(r),                            // how many of them a player may take
    speed: r3(r.speed), dist: p0 ? r3(flatDist(r, p0)) : null,
    y: r3(r.pos.y), lift: r3(r.lift),                 // height, and height above the ground (a drone's flight)
    tell: ROBOT_TYPES[r.type].tell,                   // its glitch tell: jolt | stutter | lurch | misbounce (#120: flash | wobble)
    hot: r.state === 'glitched' && ROBOT_TYPES[r.type].hot(r),   // about to attack (the ❗)
    swarm: r.swarm,                                   // a drone's swarm id (null for anything else)
    alert: r3(r.ai.alert || 0),                       // seconds left hunting whoever hit it, however far
    // a Bouncer: bounces off robots in the chain now (or the last one), the last finished chain,
    // its best and all of them; in the air; how far its last hop landed from its target; wild hops; stomps
    bounces: r.type === 'bouncer' ? r.bounces : null,
    bounce: r.type === 'bouncer' ? { now: r.bounces, last: r.lastChain, best: r.bestChain, total: r.totalBounces, air: !!r.air, miss: r3(r.miss), wild: r.wild, stomps: r.stomps } : null,
    sniper: r.type === 'sniper' ? { aiming: r.ai.aimT > 0, shots: r.shots || 0 } : null,
    // scout: the id of the hidden part or kit a squadmate drone is off to mark; scoutKind: 'part' | 'kit'
    drone: r.type === 'drone' ? { lurches: r.lurches, zaps: r.zaps || 0, scout: r.ai.scout?.id ?? null, scoutKind: r.ai.scout?.kind ?? null } : null,
    // #120: a Ninja or a minion. crew = its Ninja's id (a Ninja's own); dash = the dash it's in ({ dir 'in' | 'out', t left,
    // from }); next = where the tell it's in leads ('in' | 'out'); flash = its armour's tell flash now; the counts (ninjaNote):
    // tells, dashIn, dashOut, combos, tries (kicks thrown), kicks (landed), dealt, misses, log (the last 24 { what, t });
    // flank (a squadmate's job): runs, kicks, behind (landed from behind), dealt, whiffs, last { dmg, behind }; flankAt = its target
    ninja: r.type === 'ninja' || r.type === 'minion' ? { crew: r.crew ?? null, dash: r.dash ? { dir: r.dash.dir, t: r3(r.dash.t), from: { ...r.dash.from } } : null,
      next: r.ai.mode === 'tell' ? r.ai.next : null, flash: r3(ROBOT_TYPES[r.type].flash?.(r) ?? 0),
      ...JSON.parse(JSON.stringify(r.nj || { tells: 0, dashIn: 0, dashOut: 0, combos: 0, tries: 0, kicks: 0, dealt: 0, misses: 0, log: [] })),
      flank: r.fl ? JSON.parse(JSON.stringify(r.fl)) : null, flankAt: r.ai.flankAt?.id ?? null } : null,
    // #121: a clone. of = the player it copies; ofMax / ofDmg = that player's max energy and damage by weapon at the scan;
    // dmg = its own (× COPIER.clone.dmg); weapons = what it fires; jump = how high it jumps (0: it can't); its look: legs,
    // legCount, torso, arms, finish, paint (paintLook: its paint read back off the model), eyes (the eye glows' colours),
    // pilot (false: nobody in the cockpit), printed (its height, 0..1, as it's printed); fired (by weapon), hits, dealt,
    // last { how, dmg } (its last hit), log; lastRail; burst = rounds left in the burst under way; swing / charging now
    // #122: a Knight: its counts (knightNote: swipes, swordHits, swordMisses, throws, dealt, last, log), w = the blow it's
    // winding up ('sword' | 'axe'), windup = s left of it, axeOut = s till the axe in its hand is back (0: it's there),
    // swordIn = player 1 in its sword's reach and arc now, edge = its sword's glow, boss = the boss bar shows it
    knight: r.type === 'knight' ? { ...JSON.parse(JSON.stringify(r.kn || { swipes: 0, swordHits: 0, swordMisses: 0, throws: 0, dealt: 0, last: null, log: [] })),   // (#141: the Knight's only)
      w: r.ai.mode === 'windup' ? r.ai.w : null, windup: r.ai.mode === 'windup' ? r3(r.ai.t) : null, axeOut: r3(r.axeOut || 0), axeInHand: !!r.model.axe?.visible,
      swordIn: p0 ? inSword(r, p0) : null, reach: p0 ? r3(swordReach(r, p0)) : null, edge: r3(r.model.edge?.emissiveIntensity ?? 0), boss: bossUp() === r } : null,
    // #141: the Centipede: its counts (centNote: lasers, crunches, digs, hits and misses by move, immune, dealt, last, log), w = the
    // move it's winding up, windup = s left of it, mv = the move under way (w, t s into it; a dig's pt = its timeline clock, ph =
    // scoop | tunnel | pop, spot = where it comes up, went = m tunnelled, trail = dirt puffs left), under = underground (Q2 A:
    // nothing hits it), balls = its hit shape now ([x, y, z, r]), beams = its laser beams showing (beamLen m), crunchIn = player 1
    // in CRUNCH's reach and arc, model = the model it wears (null: built in code), joints, boss = the boss bar shows it
    centipede: r.type === 'centipede' ? { ...JSON.parse(JSON.stringify(r.cn || centNote0())), w: r.ai.mode === 'windup' ? r.ai.w : null, windup: r.ai.mode === 'windup' ? r3(r.ai.t) : null,
      mv: r.mv ? { w: r.mv.w, t: r3(r.mv.t), pt: r3(r.mv.pt), ph: r.mv.ph, spot: r.mv.spot ? { x: r3(r.mv.spot.x), z: r3(r.mv.spot.z) } : null, went: r3(r.mv.went), trail: r.mv.trail } : null,
      under: !!r.under, balls: hitBalls(r).map((b) => b.map(r3)), beams: !!r.model.beams?.[0]?.visible, beamLen: r.model.beams?.[0]?.visible ? r3(r.model.beams[0].scale.z) : null,
      crunchIn: p0 ? inCrunch(r, p0) : null, model: r.model.model || null, joints: Object.keys(r.model.gl?.joints || {}).length, bodyShown: !!r.model.body.visible, boss: bossUp() === r } : null,
    // #355: Razor: its counts (razorNote: stomps, shots, smashes, hits and misses by move, cleared, launched, dealt, last, log),
    // w = the move it's winding up, windup = s left of it, stompT = s left of its stomp's ring (ring = how far out it is now),
    // shootT / smashT = its recoil and swing clocks, smashIn = player 1 in SMASH's reach and arc, saws = its saws' spin (rad,
    // the head saw's), sawCount, muzzles = its guns' muzzles found, model = the model it wears (null: built in code), joints,
    // boss = the boss bar shows it
    razor: r.type === 'razor' ? { ...JSON.parse(JSON.stringify(r.rz || razorNote0())), w: r.ai.mode === 'windup' ? r.ai.w : null, windup: r.ai.mode === 'windup' ? r3(r.ai.t) : null,
      stompT: r3(r.stompT || 0), ring: r.stompT > 0 ? r3(RAZOR.stomp.reach - r.stompT * RAZOR.stomp.speed) : null, ringShown: !!r.model.ring?.visible, shootT: r3(r.shootT || 0), smashT: r3(r.smashT || 0),
      smashIn: p0 ? inSmash(r, p0) : null, saws: r3(r.model.saws?.[0]?.rotation.z ?? 0), sawCount: (r.model.saws || []).filter(Boolean).length, muzzles: (r.model.muzzles || []).filter(Boolean).length,
      model: r.model.model || null, joints: Object.keys(r.model.gl?.joints || {}).length, boss: bossUp() === r } : null,
    clone: r.clone ? { ...JSON.parse(JSON.stringify(r.clone)), paint: paintLook(r.model), eyes: [...new Set(r.model.eyes.map((L) => '#' + L.mat.emissive.getHexString()))],
      pilot: !!r.model.pilot, printed: r3(r.model.root.scale.y), pieces: upgradeLook(r.model)?.kinds ?? null, lastRail: r.lastRail ?? null, burst: r.ai.burst || 0, swing: r.swing?.w ?? null, charging: !!r.charge,
      spec: { topSpeed: r3(r.spec.topSpeed), legTurn: r3(r.spec.legTurn), radius: r.spec.radius } } : null,
  };
}
window.__rb = {
  // #167 slice 7: two players
  two: Two, net: Net,
  twoStatus: () => Two.status(),
  twoPage: { open: () => Two.open(), host: () => Two.host(), joinPage: () => Two.joinPage(), tap: (i) => Two.tapKey(i), del: () => Two.del(), leave: () => Two.leave() },
  Game, THREE, renderer, composer, MECH, Sfx, obstacles, ROBOT_TYPES, PARTS, PILOTS, Props, Hidden, CHILDREN, Facts, FACT, LADDERS, Progress, PARENT, Kits, Garage, ADVANCED, ADV, Adv, METALS, METAL, metalsOf, TierToast, Body, BODY, BODY_SECTIONS, Shapes, LEG_SHAPES, LEG_KITS, Builds, BUILDS, BUILD, BUILD_SPOTS, BUILD_TURN, BUILD_JOBS, BUILD_UPS, SPIDER_MK2, LEGS6,
  BODY_SHAPES, TORSO_SHAPES, ARM_SHAPES, TORSO_KITS, ARM_KITS, WEAPON, SEAMS, shotSock,   // (#42)
  ICONS, icon, icText,
  CAM_FAR,   // (#103)
  makeFact, factOf, divFact, partnerOf, DIV_FACTS,   // (#142)
  NINJA, WAVE,   // (#120)
  COPIER, Copier, Waves, Bullets,   // (#121)
  CENTIPEDE, hitBalls, bossPlan,   // (#141)
  RAZOR, razorLaunch,   // (#355)
  BOSS_WAVE, KNIGHT, Axes, Bosses, START_WAVE,   // (#122: BOSS_WAVE is read when each wave comes out, so a switch set here counts from the next)
  SATELLITE, Satellites,   // (#123)
  MODELS, MODEL_POSES, Models,   // (#124)
  // #124: the models' loads: { status: per model 'loading' | 'ready' | 'failed' | 'skipped', info: per model ready { tris,
  // meshes (after the merge), parts (meshes in the file) }, wearing: per robot in the meadow, the model it wears (null: built
  // in code) }; wait: true waits for every load to end first
  async models(wait = false) {
    if (wait) await Models.load();
    return { status: { ...Models.status }, info: JSON.parse(JSON.stringify(Models.info)), wearing: Game.robots.map((r) => ({ id: r.id, type: r.type, model: r.model.model || null })),
      copiers: Copier.list.filter((c) => c.md).map((c) => ({ id: c.id, model: c.md.model })) };
  },
  // #123: which of waves 1..n bring a satellite (Waves.satellite)
  satelliteWaves(n = 20, mode) { return Array.from({ length: n }, (_, i) => i + 1).filter((w) => Waves.satellite(w, mode)); },   // (#132: in mode, else the run's)
  // #122: which of waves 1..n are boss waves (Waves.boss), and the robot types each brings (Waves.list)
  bossWaves(n = 20, mode) { return Array.from({ length: n }, (_, i) => i + 1).filter((w) => Waves.boss(w) && Waves.list(w, mode).includes(Waves.bossOf(w))); },
  waveList(n, mode) { return Waves.list(n, mode); },   // (#132: in mode, else the run's or whoever is playing's)
  // #122: the Knight `id` uses its sword or its axe now, as its brain would at the end of a wind-up ('sword': the swipe lands
  // now on whatever is in reach and arc; 'axe': an axe leaves its hand toward player 1, or where it faces with face = true).
  // 'windup-sword' | 'windup-axe' start the wind-up instead (its brain throws or swipes when it ends). Returns its state
  knightAttack(id, w, face = false) {
    const r = Game.robots.find((q) => q.id === id && ROBOT_TYPES[q.type].boss), p = Game.humans[0]?.mech; if (!r || r.state !== 'glitched') return null;
    if (w === 'sword') knightSwipe(r);
    else if (w === 'axe') knightThrow(r, face || !p ? null : { x: p.pos.x, z: p.pos.z });
    else if (w === 'windup-sword' || w === 'windup-axe') knightWindup(r, w.slice(7));
    else return null;
    return robotState(r);
  },
  // #141: the Centipede `id` starts move w now, as its brain would at the end of a wind-up ('laser' | 'crunch' | 'dig'; a dig
  // comes up at `at` ({ x, z }) if given, else where its target stands as it goes under), or 'windup-laser' | 'windup-crunch'
  // | 'windup-dig' starts the wind-up instead (the move follows when it ends). Its target: the nearest (nearestFoe). Returns its state
  centipedeAttack(id, w, at) {
    const r = Game.robots.find((q) => q.id === id && q.type === 'centipede'); if (!r || r.state !== 'glitched') return null;
    const m = /^windup-(laser|crunch|dig)$/.exec(w || '');
    if (m) { r.mv = null; r.under = false; centWindup(r, m[1], nearestFoe(r, true)); }
    else if (['laser', 'crunch', 'dig'].includes(w)) { r.ai.foe = nearestFoe(r, true); centStart(r, w); if (w === 'dig' && at) r.mv.spot = { x: at.x, z: at.z }; }
    else return null;
    return robotState(r);
  },
  // #355: Razor `id` lands move w now, as its brain would at the end of a wind-up ('stomp' | 'shoot' | 'smash'), or
  // 'windup-stomp' | 'windup-shoot' | 'windup-smash' starts the wind-up instead (the move follows when it ends). Its target:
  // the nearest (nearestFoe). Returns its state
  razorAttack(id, w) {
    const r = Game.robots.find((q) => q.id === id && q.type === 'razor'); if (!r || r.state !== 'glitched') return null;
    const m = /^windup-(stomp|shoot|smash)$/.exec(w || ''), tgt = nearestFoe(r, true);
    if (m) razorWindup(r, m[1], tgt);
    else if (w === 'stomp') razorStomp(r);
    else if (w === 'shoot') { r.ai.foe = tgt; razorShoot(r); }
    else if (w === 'smash') razorSmash(r);
    else return null;
    return robotState(r);
  },
  // #121: send a copier now (or in `wait` s), as a copier wave does; returns its state (Copier.state)
  copier(wait = 0) { return Copier.state(Copier.launch(wait)); },
  // #121: which of waves 1..n get a copier (Waves.copier)
  copierWaves(n = 20, mode) { return Array.from({ length: n }, (_, i) => i + 1).filter((w) => Waves.copier(w, mode)); },   // (#132: in mode)
  // #121: clone `id` uses weapon w on player 1 now, as its brain would ('gun': one round | 'em' | 'rail': its charge starts |
  // 'punch' | 'kick': the swing starts, landing at the weapon's strike), whether or not the player had it. Returns its state
  cloneAttack(id, w) {
    const r = Game.robots.find((q) => q.id === id && q.clone), p = Game.humans[0]?.mech; if (!r || !p || r.state !== 'glitched') return null;
    r.ai.at = p; if (r.clone.dmg[w] == null) r.clone.dmg[w] = r3(playerDmg(p, w) * COPIER.clone.dmg);
    if (w === 'gun') cloneShoot(r); else if (w === 'em') clonePulse(r, p); else if (w === 'rail') cloneCharge(r, aimPoint(p));
    else if (w === 'punch' || w === 'kick') { r.swing = { w, t: 0, struck: false }; cloneNote(r, w); } else return null;
    return robotState(r);
  },
  Profiles, PROFILE, Title, Maker, Backup,   // (#49)
  ladderId, ladderSteps, LADDER_LOOK,   // (#161)
  WavePick, WAVE_JUMP,   // (#129)
  MODES, ModePick,       // (#132)
  // #132: the mode chip: no argument: its state (ModePick.status: pick, run, shown, saved); 'next': the next mode, as a tap
  // does; 'easy' | 'normal' | 'hard': that one (refused mid-run: { ok: false, why: 'playing' })
  mode(m) { return m == null ? ModePick.status() : m === 'next' ? ModePick.cycle() : ModePick.set(m); },
  // #167: the endless world. world(): its state (World.status); world(true | false | 'toggle'): the world chip, before a run
  // (refused mid-run); worldAt(x, z): the place at a spot; worldGo(x, z): player 1 there, the chunks round it loaded at once
  World, WORLD, PLACES, WorldPick,
  world(on) { if (on == null) return World.status(); const r = on === 'toggle' ? WorldPick.toggle() : WorldPick.set(!!on); return { ...r, ...World.status() }; },
  worldAt(x, z) { return { place: World.place(x, z), h: r3(World.h(x, z)), cave: !!World.inCave(x, z), level: World.level(x, z), tough: r3(World.tough(World.level(x, z))) }; },   // (#167 slice 2: level, tough)
  // #167 slice 2: the boss chunks (World.bossAt) in a square of chunks out to rad m: [{ cx, cz, type, level }]
  worldRings(rad) { const C = WORLD.chunk, n = Math.ceil(rad / C), out = []; for (let cx = -n; cx < n; cx++) for (let cz = -n; cz < n; cz++) { const g = World.ringAt(cx, cz); if (g) out.push({ cx, cz, x: r3(g.x), z: r3(g.z), level: g.level, pay: g.pay.slice() }); } return out; },   // #167 slice 3
  // #167 slice 5: the summits (World.summitAt) in a square of chunks out to rad m: [{ cx, cz, x, z, y, place, level }]
  worldSummits(rad) { const C = WORLD.chunk, n = Math.ceil(rad / C), out = []; for (let cx = -n; cx < n; cx++) for (let cz = -n; cz < n; cz++) { const t = World.summitAt(cx, cz); if (t) out.push({ cx, cz, x: t.x, z: t.z, y: r3(t.y), place: t.place, level: t.level }); } return out; },
  // #167 slice 6: the caves (World.cave) in a square of chunks out to rad m: [{ cx, cz, x, z (the door), bx, bz (as far back as a mech gets) }]
  worldCaves(rad) { const C = WORLD.chunk, n = Math.ceil(rad / C), out = []; for (let cx = -n; cx < n; cx++) for (let cz = -n; cz < n; cz++) { const c = World.cave(cx, cz); if (c) { const [bx, bz] = World.toWorld(c, 0, -(WORLD.cave.back - MECH.radius)); out.push({ cx, cz, x: r3(c.x), z: r3(c.z), bx: r3(bx), bz: r3(bz) }); } } return out; },
  // #197: the parts each chunk has on the ground (World.partsAt) in a square of chunks out to rad m: [{ cx, cz, level, base, extra, n, chance }]
  worldParts(rad) { const C = WORLD.chunk, n = Math.ceil(rad / C), out = []; for (let cx = -n; cx < n; cx++) for (let cz = -n; cz < n; cz++) out.push({ cx, cz, ...World.partsAt(cx, cz) }); return out; },
  // #191: the kits each chunk has (World.kitsAt) in a square of chunks out to rad m: [{ cx, cz, n, level, chance }]
  worldKits(rad) { const C = WORLD.chunk, n = Math.ceil(rad / C), out = []; for (let cx = -n; cx < n; cx++) for (let cz = -n; cz < n; cz++) out.push({ cx, cz, ...World.kitsAt(cx, cz) }); return out; },
  worldBosses(rad) { const C = WORLD.chunk, n = Math.ceil(rad / C), out = []; for (let cx = -n; cx < n; cx++) for (let cz = -n; cz < n; cz++) { const b = World.bossAt(cx, cz); if (b) out.push({ cx, cz, ...b }); } return out; },
  worldGo(x, z) {
    if (!Game.world) return { ok: false, why: 'not in the world' };
    const h = Game.humans[0], m = h.mech; m.pos.set(x, 0, z); World.update(true); m.pos.y = groundH(x, z); m.speed = 0; m.turnVel = 0; m.push.set(0, 0, 0); h.rig.snap = true;
    return { ok: true, ...World.status() };
  },
  // #167 slice 4: the loaded towers (World.towerState), nearest player 1 first; worldTowers(n): the nearest n
  worldTowers(n = Infinity) {
    const p = Game.humans[0]?.mech.pos || { x: 0, z: 0 }, all = [...World.chunks.values()].flatMap((ch) => ch.towers);
    all.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    return all.slice(0, n).map((t) => World.towerState(t));
  },
  // #129: the waves child (whoever is playing if left out) has cleared and can start at: { child, best (0: none; always 0 for
  // Guest), offer: the picker's waves (1..best + 1; only 1 on a ?wave=N page), boss: those that are boss waves, pick: the wave
  // a run would start at now (firstWave), jumped: the page has ?wave=N, saved: best as this device's storage holds it }
  waves(child) {
    const C = child == null ? Game.child : childOf(child), best = C ? Facts.waveBest(C) : 0, top = Math.min(WAVES_MAX, (WAVE_JUMP ? 0 : best) + 1);
    const offer = Array.from({ length: top }, (_, i) => i + 1), sv = C && !C.guest ? store.get('facts.' + C.id, null) : null;
    return { child: C?.id ?? null, best, offer, boss: offer.filter((w) => Waves.boss(w)), pick: firstWave(), jumped: WAVE_JUMP, saved: sv ? waveBest(sv) : null };
  },
  // #129: the wave picker, as the chip and its tiles work it: 'open' (as a tap on the chip), 'close' (✖), 'pick' (v: a wave of
  // its offer, as a tap on its tile: closes it), 'move' (v: [dx, dy], as the arrows), 'state'. Returns WavePick.status()
  wavePick(what = 'state', v) {
    const A = { open: () => WavePick.open(), close: () => WavePick.close(), pick: () => WavePick.choose(Number(v)), move: () => WavePick.move(...(v || [0, 0])), state: () => null }[what];
    if (!A) return { ok: false, why: 'no such action' };
    const res = A();
    return { ...(res && typeof res === 'object' ? res : {}), ...WavePick.status() };
  },
  manual(on = true) { Game.manual = on; Game.acc = 0; return on; },
  // #70: the sounds as played: thud = Sfx.thud calls so far (every source: footfalls, landings, props, robots; none in manual
  // mode, which plays no sound), roll = the level 🚜 Tracks' rolling loop was last set to (0 = silent), rolling, and with audio
  // up (ctx) the loop's gain now (null before it's first made)
  sounds() { return { ctx: !!Sfx.ctx, thud: Sfx.calls.thud, roll: r3(Sfx.roll), rolling: Sfx.roll > 0, rollGain: Sfx.rollNodes ? r3(Sfx.rollNodes.g.gain.value) : null }; },
  // #94: the on-screen touch controller: { showing, touchMode, x, y (the stick, -1..1), held: [buttons held],
  // looking (a finger aiming), shown: [buttons on screen], picker (the weapon picker open) }
  // #103: menu (the touch pause menu is up), muted (its Sound row is off)
  get touch() { return { ...touch.state, picker: WpnPick.on, menu: getComputedStyle($('tpMenu')).display !== 'none' && Title.on, muted: Sfx.muted }; },
  // ---- I1: the icon set ----
  // every icon's name (the sprite's symbols); iconOf(emoji) = the icon an emoji alias stands for (null if none)
  icons() { return Object.keys(ICONS); },
  iconOf(e) { return ICON_ALIAS[e] ?? null; },
  // the contact sheet over everything: every icon at 16, 24 and 48 px, on dark and on light, and the parts on their own
  // colour. Toggles (or on = true / false); a click on it closes it
  iconSheet(on) { return Icons.sheet(on); },
  // the icon names every data table uses (fx strings' {names} too), the world sprites' (world), and missing = any of
  // them with no icon, unused = icons no table names (the HUD's and later slices' own)
  iconUses() {
    const fx = (s) => (String(s ?? '').match(/\{(\w+)\}/g) || []).map((x) => x.slice(1, -1)), V = (o) => Object.values(o);
    const u = {
      WEAPON: V(WEAPON).map((W) => W.ic), PARTS: V(PARTS).map((P) => P.ic), AREA_IC: V(AREA_IC), HEAL_IC: V(HEAL_IC), UPGRADES: UPGRADES.flatMap((U) => fx(U.fxIc)),
      ADVANCED: ADVANCED.flatMap((A) => [A.ic, ...fx(A.fxIc)]), METALS: METALS.map((M) => M.ic), LEG_SHAPES: LEG_SHAPES.map((S) => S.ic), BODY_SHAPES: V(BODY_SHAPES).flat().map((S) => S.ic),
      SQUAD_JOB: V(SQUAD_JOB).flatMap((J) => fx(J.fxIc)), DECALS: DECALS.map((D) => D.ic), PUZZLES: V(PUZZLES).map((P) => P.ic), CHAIN: V(CHAIN.tiles).map((T) => T.ic),
      SYMPTOMS: V(SYMPTOMS).map((S) => S.ic), emblems: PILOTS.map((P) => P.emblemIc), CHILDREN: CHILDREN.map((C) => C.ic), BODY_SECTIONS: BODY_SECTIONS.map((S) => S.ic),
      ROBOT_TYPES: V(ROBOT_TYPES).map((T) => T.ic), STAGE_LOOK: V(STAGE_LOOK).map((S) => S.ic), GARAGE_TABS: GARAGE_TABS.map((T) => T.ic),
      sourceIc: ['meadow', ...Object.keys(ROBOT_TYPES), 'nowhere'].map(sourceIc), world: WORLD_ICONS.slice(),
    };
    const all = new Set(V(u).flat());
    return { uses: u, missing: [...all].filter((n) => !ICONS[n]), unused: Object.keys(ICONS).filter((n) => !all.has(n)) };
  },
  // the world sprites' textures: made (icon names, one texture each), pending = not drawn yet, blank = frames rendered
  // with a sprite showing an icon not drawn yet (0), drawn = how many are drawn
  // I4: images = the icons loaded through iconImage (the one rasterise path); emblems = the emblem decals made (each one's
  // icon, and whether it's drawn) and each pilot portrait's emblem (all from SVG: there's no emoji font in the file)
  iconTextures() { const C = iconTex.cache || new Map(); return { made: [...C.keys()], drawn: [...C.values()].filter((t) => t.userData.drawn).length, pending: iconTex.pending, blank: iconTex.blank,
    images: [...(iconImage.cache || new Map()).keys()],
    emblems: { decals: [...(decalTex.cache || new Map()).values()].filter((t) => t.userData?.emblem).map((t) => ({ ...t.userData })), faces: Object.fromEntries([...(pilotFace.cache || new Map())].map(([id, c]) => [id, { ...c.emblem }])) } }; },
  // how many pictographic characters (emoji, and ✔ ✖ ⌫ ➜ ▶ ◀ ▲ ▼ ○ ◐ ● ★) show under selector (the whole page by default):
  // in the visible text and in CSS ::before / ::after content. list = true gives each one ({ ch, in }) instead of the count
  emojiLeft(sel = 'body', list = false) {
    const re = /\p{Extended_Pictographic}|[✔✖⌫➜▶◀▲▼○◐●★]/gu, found = [];
    const tag = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
    for (const root of document.querySelectorAll(sel)) for (const el of [root, ...root.querySelectorAll('*')]) {
      if (el.closest('#iconSprite, script, style, title')) continue;
      if (!(el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length)) continue;
      for (const nd of el.childNodes) if (nd.nodeType === 3) for (const m of nd.data.matchAll(re)) found.push({ ch: m[0], in: tag(el) });
      for (const ps of ['::before', '::after']) { const c = getComputedStyle(el, ps).content; if (c && c !== 'none' && c !== 'normal') for (const m of c.matchAll(re)) found.push({ ch: m[0], in: tag(el) + ps }); }
    }
    return list ? found : found.length;
  },
  // pick player 0's pilot (an id or a name from PILOTS, any case, or an index) and start, as a tap on
  // their tile does: the title goes, and (outside manual mode) the robots come out. Again mid-game it
  // swaps the pilot and carries on.
  start(pilot) { const res = startGame(pilot); return { ...res, state: Game.state, paused: Game.paused, title: this.state().title, pilot: this.state().pilot }; },
  // ---- math (M1): who's playing and the fact tracker ----
  // pick who's playing (an id such as 'p_k3x9q2', a name, 'guest', any case, or an index), as a tap on their tile does:
  // loads their record and goes on to the pilot pick; null goes back to who's playing (title only)
  player(name) { const res = pickChild(name); return { ...res, title: this.state().title, wiring: wiringMode(), facts: Facts.summary() }; },
  // #49: the profiles, in tile order (Guest and ➕ aren't profiles): [{ id, name, icon, hex, ladder, wiring, created }]
  profiles() { return Profiles.list(); },
  // #49: make a profile, as the maker's ✔ does but without picking it: { ok, id } or { ok: false, why: 'full' | 'name taken' |
  // 'no name' | 'reserved' | 'bad name' | 'no such icon' | 'no such color' }. icon / color: a name / hex from the maker's sets
  // (or an index into them); left out, the maker's suggestion (one nobody has yet). #161: ladder 'start' (left out) or 'check'
  addProfile(name, icon, color, ladder) { const was = Title.tiles()[Title.kid], res = Profiles.add(name, icon, color, ladder); if (res.ok) { Title.drawKids(was); Title.draw(); } return res; },
  // #161: a profile's ladder, as the parent view's switch sets it (without opening the view): { ok, id, ladder, changed }
  setLadder(child, ladder) { return Profiles.setLadder(childOf(child)?.id ?? child, ladder); },
  // #49: the maker: 'open' (as ➕ does; refused when full), 'close' (✖), 'save' (✔), 'name' (v = the name as typed), 'type' (v = a
  // letter, as the pad's board types it), 'del', 'icon' / 'color' (v = one of the sets), #161: 'ladder' (v = 'start' | 'check').
  // Returns state().who
  maker(what, v) {
    const A = { open: () => (Title.kid = CHILDREN.length, Title.activate('hook')), close: () => Maker.close(), save: () => Maker.save(), name: () => Maker.setName(v), type: () => Maker.type(v), del: () => Maker.del(),
      ladder: () => { if (Maker.on && Object.hasOwn(LADDERS, v ?? '')) { Maker.ladder = v; Maker.draw(); } },   // (#161: 'start' | 'check')
      icon: () => { if (Maker.on && PROFILE.icons.includes(v)) { Maker.icon = v; Maker.draw(); } }, color: () => { if (Maker.on && Profiles.colorOf(v)) { Maker.color = Profiles.colorOf(v); Maker.draw(); } } }[what];
    if (!A) return { ok: false, why: 'no such action' };
    const res = A();
    return { res, who: this.state().who };
  },
  // the current child's record (a copy), with summary: the ladder, stage counts of the open facts, in play
  facts() { return Facts.rec ? { ...JSON.parse(JSON.stringify(Facts.rec)), summary: Facts.summary() } : null; },
  // record an answer: value given for a × b in ms milliseconds (op defaults to '×'; a fact object works too:
  // answer({ op: '×', a: 7, b: 8 }, 56, 1800))
  answer(a, b, value, ms, op = '×') {
    const res = typeof a === 'object' ? Facts.answer(a, b, value) : Facts.answer({ op, a, b }, value, ms);
    return { ...res, fact: res.key ? { ...Facts.rec.facts[res.key] } : null };
  },
  // the next fact to ask: { op, a, b, key, answer, stage, why: miss | review | familiar | new | check | practice | extra | rest
  // | warm | stretch }; opts.exclude = facts already on the board, opts.ops = ops the asking UI can show, opts.band = the
  // wave's band ('warm' | 'mix' | 'stretch', P3-1); no options picks as before
  nextFact(opts) { return Facts.next(opts); },
  // ---- P3-1: the fix ramp ----
  // the board a robot beaten by `how` (a weapon, or 'em' for a 🧲 shutdown) with `burnt` burnt wires would get in wave
  // `wave`: { band, math, puzzles: [types in slot order], slots, target (ms) }. Pure: changes nothing. Wave 0: no ramp.
  plan(wave, how, burnt = 0) { return fixPlan(wave, how, burnt); },
  // setup only: set the wave number without spawning anything (robots downed from now get that wave's board)
  // (#129: a wave set this way didn't come out in play, so its clear never counts toward the waves cleared)
  waveTo(n) { Game.wave = Math.max(0, Math.floor(Number(n) || 0)); Waves.counts = false; Waves.check(); Waves.draw(); return { wave: Game.wave, cleared: Game.cleared }; },
  // answer puzzle `slot` (an index into state().robots[i].board.puzzles, the same as its slot's `puzzle`) of robot id's open
  // fix, as a tap does: a segment index for 🔥, a part id for 🔍. 'ok' | 'wrong' | 'done' (already solved) | 'not fixing' |
  // 'no such slot'. Through the open puzzle when it's up on screen.
  // #48: 🧠 takes a tile id (one tap: 'next' while the chain isn't done) or an array of tile ids in tap order (taps until
  // one isn't 'next', and returns that result).
  puzzle(id, slot, answer) {
    const r = Game.robots.find((q) => q.id === id); if (!r) return 'not fixing';
    const tap = (a) => (FixUI.mode === 'wires' && FixUI.r === r ? FixUI.answerPuzzle(slot, a) : solvePuzzle(Game.humans[0], r, slot, a));
    let res;
    if (Array.isArray(answer)) { for (const a of answer) { res = tap(a); if (res !== 'next') break; } res ??= 'empty'; } else res = tap(answer);
    if (FixUI.mode === 'wires' && FixUI.r === r && !FixUI.puz) FixUI.renderWires();
    return res;
  },
  // a parent opens steps early, up to step n
  openStep(n) { const res = Facts.openStep(n); return { ...res, facts: Facts.summary() }; },
  // move the tracker's clock by ms (to cross days); clock() just reads it. Not saved: a reload is back to now.
  clock(ms = 0) { Facts.offset += Number(ms) || 0; return { offset: Facts.offset, now: Facts.now(), day: Facts.day(), date: Facts.date() }; },
  // ---- progress (M4) ----
  // child's 9×9 grid (whoever is playing if left out): rows[a-1][b-1] = a × b's stage, the counts over the 45,
  // mastery, tables all Mastered and the ones that have cheered; dom = the stages the open grid's cells show
  // for that child (the child's grid, or the parent view on that child's tab), read back from data-s
  // #142: op '÷': the division grid instead: rows[d-1][q-1] = q·d ÷ d's stage ('locked' while it isn't open), counts
  // (Facts.divCounts), polish (the ÷ keys), division (on / off), and dom: what the open ÷ grid's cells show ('locked' for a
  // locked one), with labels (each cell's aria-label) and heads (the header texts: the divisors only, never an answer)
  grid(child, op = '×') {
    const C = child == null ? Game.child : childOf(child); if (!C) return null;
    if (op === '÷') {
      const rec = Facts.peek(C), shows = (Progress.mode === 'grid' && C === Game.child && Progress.op === '÷') || (Progress.mode === 'parent' && Progress.tab === C.id && Progress.pop === '÷');
      const box = shows ? (Progress.mode === 'grid' ? $('gridCells') : $('pBody').querySelector('.fgrid')) : null;
      let dom = null, labels = null, heads = null;
      if (box) {
        dom = TABLES.map(() => []); labels = [];
        box.querySelectorAll('.cell').forEach((el) => { dom[+el.dataset.a - 1][+el.dataset.b - 1] = el.dataset.lock ? 'locked' : el.dataset.s; labels.push(el.getAttribute('aria-label')); });
        heads = [...box.querySelectorAll('.hd')].map((el) => el.textContent);
      }
      const rows = TABLES.map((d) => TABLES.map((q) => { const k = divFact(q, d).key; return Facts.divOpenKey(k, rec) ? rec.facts[k]?.s ?? 'new' : 'locked'; }));
      return { child: C.id, op: '÷', division: Facts.divOn(rec, C), rows, counts: Facts.divCounts(rec), polish: [...Facts.polished(rec, '÷')], ui: Progress.mode, dom, labels, heads };
    }
    const rec = Facts.peek(C), cnt = Object.fromEntries(STAGES.map((s) => [s, 0]));
    Facts.goal(rec).forEach((k) => cnt[rec.facts[k]?.s ?? 'new']++);
    // (#142: only while the × grid is the one showing)
    const box = Progress.mode === 'grid' && C === Game.child && Progress.op === '×' ? $('gridCells') : Progress.mode === 'parent' && Progress.tab === C.id && Progress.pop === '×' ? $('pBody').querySelector('.fgrid') : null;
    let dom = null, domPolish = null;
    if (box) { dom = TABLES.map(() => []); domPolish = []; box.querySelectorAll('.cell').forEach((el) => { dom[+el.dataset.a - 1][+el.dataset.b - 1] = el.dataset.s; if (el.dataset.p && el.querySelector('.polm')) domPolish.push(`${el.dataset.a}x${el.dataset.b}`); }); }
    // #115: polish = the keys of the ⭐ facts that need a polish; domPolish = the cells showing the mark ('axb', both twins)
    return { child: C.id, rows: Facts.grid(rec), counts: cnt, polish: [...Facts.polished(rec, '×')], domPolish, mastery: Facts.mastery(C), tables: TABLES.filter((t) => Facts.tableDone(rec, t)), cheered: Object.keys(rec.cheered || {}).map(Number), ui: Progress.mode, dom };
  },
  // open (true) or close (false) the child's grid, as the ⭐ badge (playing) or the pause screen's ⭐ does
  showGrid(on = true) { const ok = on ? Progress.openGrid() : Progress.close(); return { ok, ui: Progress.mode, from: Progress.from, paused: Game.paused, title: this.state().title }; },
  // tap cell a × b in the open grid: the fact and its typical time
  tapCell(a, b) { return Progress.tapCell(a, b); },
  // #133: fact a × b's progress for child (whoever is playing if left out; another child's saved record is only read):
  // Facts.progress, what the grid's tap info and the parent view show. null for no such fact or child
  // (#142: op '÷': fact a ÷ b, e.g. progress(54, 6, 'p_k3x9q2', '÷'); open = it's open: its × partner is Known, or it's been answered)
  progress(a, b, child, op = '×') {
    const f = makeFact(op, a, b), C = child == null ? Game.child : childOf(child), r = C && Facts.peek(C);
    return f && r ? { op: f.op, fact: factStr(f), key: f.key, ...(f.op === '÷' ? { open: Facts.divOpenKey(f.key, r) } : {}), ...Facts.progressOf(f.key, r) } : null;
  },
  // #142: division for whoever is playing: division() reads it; division(true | false) sets it (a test's way, as wiring();
  // refused for Guest, who never has it). { ok, division, open (÷ facts open), counts }
  division(on) {
    const ok = on == null ? !!Facts.rec : Facts.setDivision(on);
    return { ok, division: Facts.divOn(), open: Facts.rec ? Facts.divOpen().size : 0, counts: Facts.rec ? Facts.divCounts() : null };
  },
  // #142: the grid showing (the child's, or the parent view's) to '×' or '÷' (left out: the other one), as its toggle does
  gridOp(op) { return { ...Progress.setOp(op, Progress.mode), op: Progress.mode === 'parent' ? Progress.pop : Progress.op, ui: Progress.mode }; },
  // #142: the next Quick Fix wire's fact, as a board picks it (Facts.pickWire: a ÷ fact at most 1 wire in 3); gap = the
  // wires since the last ÷ one. opts as nextFact's; reset: true starts the count again (as picking a child does)
  nextWire(opts = {}) { if (opts.reset) Facts.divGap = 2; const f = Facts.pickWire({ ops: ['×'], ...opts }); return f && { ...f, gap: Facts.divGap }; },
  // mastered facts out of the goal for a child (whoever is playing if left out): { child, mastered, goal, polish (#115: how
  // many of the mastered need a polish) }.
  // The garage (#31) reads Facts.mastery, the same accessor.
  mastered(child) { return Facts.mastery(child); },
  // open (true, optionally on a child's tab) or close (false) the parent view, skipping the hold (a hook);
  // returns what it shows for each child
  parent(open, child) {
    if (open === true) Progress.openParent(child); else if (open === false && Progress.mode === 'parent') Progress.close();
    // (#50: chips = the profiles shown as chips, read off the open view (from the list when it's shut); remove = the profile
    // 🗑️ Remove is asking about; empty = no profiles, and the view says so)
    const shown = Progress.mode === 'parent', K = Progress.kids();
    const chips = shown ? [...$('pTabs').querySelectorAll('.ptab')].map((b) => { const C = childOf(b.dataset.k); return { id: b.dataset.k, name: C?.name, icon: C?.ic, hex: C?.hex, on: b.classList.contains('on') }; })
      : K.map((C) => ({ id: C.id, name: C.name, icon: C.ic, hex: C.hex, on: false }));
    return { open: shown, tab: Progress.tab, confirm: Progress.confirm, remove: Progress.rm, empty: !K.length, chips, children: K.map((C) => Progress.data(C)) };
  },
  // press a button in the open parent view: 'tab' | 'step' | 'reset' | 'confirm' | 'cancel', on child (the tab shown if left out)
  // (#50: | 'remove' (asks) | 'confirmRemove' (removes the profile and its record, once asked about it))
  // (#134: | 'wiring' with v = 'math' | 'colour' (left out: the other one): the child's Quick Fix setting, saved)
  // (#161: | 'ladder' with v = 'start' | 'check' (left out: the other one): the child's ladder, every fact kept)
  parentDo(what, child, v) { const res = Progress.act(what, child, v); return { ...res, view: this.parent() }; },
  // ---- storage D1 (#69): back up and restore ----
  // the backup of this device as an object, the same as the file ⬇ Back up downloads: { app, format, exported, device, data }
  backup() { return Backup.now(); },
  // restore a backup (the object, or a file's text). choice: 'best' | 'device' | 'backup' for every child, or
  // { p_k3x9q2: …, p_7fw2ab: … } (a child left out: 'best'). No choice = a preview: the summary, and nothing is written.
  // Returns { ok, why?, preview?, summary: { kids: [{ child, choice, inBackup, write, device, backup, result, lower }],
  // settings, skipped, meta, writes } } (summary null when the file is refused)
  restore(obj, choice) { const res = Backup.restore(obj, choice); if (Progress.mode === 'parent') Progress.drawParent(); return res; },
  // the pure parts, for D4 and the checks: validate(text or object), merge(device record, backup record), count(record)
  backupLib: { validate: (o) => Backup.validate(o), merge: (a, b) => Backup.merge(a, b), count: (r) => Backup.count(r), make: (raw, meta) => Backup.make(raw, meta) },
  // the parent view's backup section, as its buttons do: 'backup' (download) | 'restore' (opens the file picker) | 'choose'
  // (k = 'child:choice') | 'confirm' | 'cancel'; load(text, name) stands in for picking a file. Returns the view
  backupDo(what, k) { const res = what === 'load' ? BackupUI.load(...k) : BackupUI.act(what, k); return { res: res?.backup ? { ...res, backup: undefined } : res, view: BackupUI.view() }; },
  backupView() { return BackupUI.view(); },
  // the table cheer: what's showing now, and the tables that have cheered for whoever is playing
  cheer() { return { showing: Progress.cheering ? { ...Progress.cheering, tables: [...Progress.cheering.tables] } : null, on: $('cheer').classList.contains('on'), cheered: Facts.rec ? { ...(Facts.rec.cheered || {}) } : null }; },
  // ---- the garage (G1) ----
  // open (true: from the pause screen or the clear screen, whichever is up) or close (false) the garage, as its 🔧
  // and ✖ do; tab picks a tab ('trophies' | 'mech' | 'squad' | 'paint', or 0–3). Returns what happened (ok, why)
  // and the garage's state: on, from, tab, paused, each part type's trophy count / found / sources, and dom = what
  // the open wall shows, read back from the page (and what the 3D drew in each box)
  garage(open, tab) {
    let res = {};
    if (open === true) res = Garage.open(); else if (open === false) res = Garage.close();
    if (tab != null && (open !== false)) res = { ...res, tabRes: Garage.setTab(tab) };
    return { ...res, ...Garage.status(), title: this.state().title, clearScreen: Waves.showing };
  },
  // ---- G2: mech upgrades ----
  // buy the next level of an upgrade, as its ⬆️ in the 🦾 tab does (the garage needn't be open): 'armour' | 'motor' |
  // 'battery' | 'wiring' | 'spring' | 'ram' | (#120) 'jetboots' (or 'plating', 'legs', 'cells', 'harness', 'springs', 'kick',
  // 'boots', a part icon...).
  // Spends 2 of its part from the bag; refused (why: 'not enough parts' | 'maxed' | 'no such upgrade') with nothing spent.
  // Returns what happened, the levels, the bag, and player 0's mech after it (state().players[0])
  upgrade(name) {
    const res = Garage.buy(name), st = this.state();
    return { ...res, upgrades: st.upgrades, bag: st.bag, player: st.players[0] };
  },
  // ---- G3: squad upgrades and paint ----
  // buy the next level of a squadmate's upgrade, as its ⬆️ in the 🤖 tab does (the garage needn't be open): id = the
  // squadmate's id; name = 'plating' | 'job' (or 'armour' / 🛡️ for plating, 'boost' or the robot's own part, e.g.
  // 'scope' / 🔭, for the job boost). Spends 2 of its part from the bag; refused (why: 'no such squadmate' |
  // 'no such upgrade' | 'maxed' | 'not enough parts') with nothing spent. Returns what happened, the bag, and that
  // squadmate as state().squad shows it (upgrades, energy, effects)
  squadUpgrade(id, name) {
    const res = Garage.squadBuy(id, name), st = this.state();
    return { ...res, bag: st.bag, mate: st.squad.find((q) => q.id === id) ?? null };
  },
  // paint player 0's mech, as the 🎨 tab does (free; the garage needn't be open): body and trim = a PALETTE colour (its
  // hex or index), decal = 'none' | 'stars' | 'flames' | 'stripes' | 'emblem' (or its index). Left out (undefined or
  // null) keeps what's on. Saved to whoever is playing's record (never Guest's). Refused (why: 'not a palette colour' |
  // 'no such decal') with nothing changed. Returns the paint and players[0].paint (read back from the meadow model)
  paint(body, trim, decal) {
    const res = Garage.setPaint({ body, trim, decal });
    return { ...res, now: Garage.paintNow(), look: paintLook(Game.humans[0]?.mech?.model), palette: PALETTE.slice(), decals: DECALS.map((D) => D.id) };
  },
  // ---- G4: advanced parts ----
  // the advanced parts of whoever is playing ({ unlocks, mastered, goal, next, fresh, cheer, toast, parts }, as state().unlocks),
  // or of child (any child's saved record, read without loading it: { child, unlocks, fresh, mastered }). They come only from
  // mastery: drive it with answer() and clock(). Nothing here unlocks anything, so a record saved before G4 that's already
  // past a milestone reads e.g. mastered 12, unlocks [] until that child is picked (loading latches it).
  unlocks(child) {
    if (child == null) return Garage.advStatus();
    const C = childOf(child); if (!C) return null;
    const r = Facts.peek(C), fr = r.garage.fresh;   // (#70: shapeFresh = the body shapes built and waiting for the garage's cheer)
    return { child: C.id, unlocks: r.garage.unlocks.slice(), fresh: fr.filter((id) => advOf(id)), shapeFresh: fr.filter((id) => !advOf(id)), mastered: Facts.mastery(C).mastered,
      metals: metalsOf(r.garage) };   // (#72: earned, best, shown, picked, bonus, crown, as saved)
  },
  // ---- #72: the plating metals ----
  // show metal id on player 0's mech, as a tap on its swatch in 🎨 does (free; the garage needn't be open): 'chrome' |
  // 'goldplate' (or 'gold', its name) | 'iron' | 'steel' | 'carbon', or 'best' / null for whichever is best. Left out
  // (undefined), just reads. Refused (why: 'no such metal' | 'not earned') with nothing changed. The energy never changes with
  // it: it's the best metal's. Returns the metals (Garage.metalStatus), and the mech's energy, finish and plating as shown
  plating(id) {
    const res = id === undefined ? { ok: true } : Garage.setPlating(id), m = Game.humans[0]?.mech;
    return { ...res, metals: Garage.metalStatus(), maxHealth: m?.maxHealth ?? null, paint: paintLook(m?.model), plating: Body.plating(m?.model) };
  },
  // switch the 👑 on (true) or off (false), as its switch in 🎨 does; left out, the other way round. Refused ('not earned')
  // before 45 Mastered. Returns as plating() does, and squadGlow = each squadmate's glow colour now
  crown(on) {
    const res = Garage.setCrown(on), m = Game.humans[0]?.mech;
    return { ...res, metals: Garage.metalStatus(), maxHealth: m?.maxHealth ?? null, paint: paintLook(m?.model), squadGlow: Game.squad.map((r) => r.glowColor) };
  },
  // ---- B1: the body shop's realism tiers ----
  // the map quality: 'full' (512 px maps), 'lite' (256 px) or 'auto' (lite on a coarse pointer or a screen under 900 px
  // wide); left out, just reads it. Returns the mode, the quality it gives and player 0's body (state().players[0].body)
  quality(q) { const res = q == null ? { ok: true, mode: Body.mode, quality: Body.quality() } : Body.setQuality(q); return { ...res, body: this.state().players[0]?.body ?? null }; },
  // setup and screenshots only, never saved: every section at tier n (0–4), or null for the tiers the rule gives
  previewTier(n) { const res = Body.setPreview(n); return { ...res, body: this.state().players[0]?.body ?? null }; },
  // ---- B2: the body shop's shapes ----
  // equip shape (an id, icon or name: 'walker' | 'hopper' | 'spider' | 'tracks' for the legs; #42: 'standard' (or 'dome') |
  // 'brute' | 'wedge' for the torso, 'standard' (or 'cannon') | 'fists' | 'barrels' for the arms) on section ('legs' |
  // 'torso' | 'arms'), as a tap on its card in the 🦿 tab does (free; the garage needn't be open). Refused with nothing
  // changed: why 'no such shape', or 'locked' (with part and its build's brief; the legs' have / need too). Left out, just reads.
  // Returns what happened, state().body (equipped, unlocked, offer) and player 0's effects and look after it
  body(section, shape) {
    const res = section == null ? { ok: true } : Shapes.equip(section, shape), st = this.state(), p = st.players[0];
    return { ...res, body: st.body, effects: p?.effects ?? null, look: p?.look ?? null, maxHealth: p?.maxHealth ?? null };
  },
  // #91: switch the Spider between 4 and 6 legs (n = 4 | 6; left out, the other one), as the Spider card's Mk II switch does
  // (the garage needn't be open). Refused with nothing changed: 'not built' (no Mk II yet) or 'no such legs'. Returns what
  // happened and the same as body(): state().body (its mk2: open, built, on, legs), player 0's effects, look and maxHealth
  spiderLegs(n) {
    const res = Shapes.setLegs(n), st = this.state(), p = st.players[0];
    return { ...res, body: st.body, effects: p?.effects ?? null, look: p?.look ?? null, maxHealth: p?.maxHealth ?? null };
  },
  // ---- #89: build projects ----
  // shape's build ('hopper' | 'spider' | 'tracks', or its icon or name): its recipe (each step's kind, parts or job, done,
  // current), the parts in so far and needed in all, the step it's on, soon (no recipe: false for all three since #90),
  // built, the bag, the job board now (job, with each plug's `want` and the job's idea: Builds.jobState), open (its blueprint
  // open in the garage), look = what the lift's frame shows (ghost and filled spots, as 'part:k'; wired; moving; jobs done
  // of how many) and saved = what's in the record. open: true opens its blueprint in the garage (the garage must be open),
  // false shuts it. #91: 'mk2' is the Spider Mk II's build (of: 'spider'; locked: 'spider first' till the Spider's built)
  build(shape, open) {
    let res = { ok: true };
    if (open === true) res = Garage.openBuild(shape); else if (open === false) res = Garage.closeBuild();
    return { ...res, ...Builds.status(shape), garage: Garage.on ? Garage.status().dom.build : null };
  },
  // put n (1 if left out) of part into shape's build, the same path as a drag onto its glowing spot: spent from the bag at
  // once and saved. Refused with nothing spent: 'coming soon' | 'built' | 'job first' | 'not needed' | 'too many' |
  // 'not enough parts' | 'no such part' | 'no such shape' | (#91) 'spider first'
  buildPut(shape, part, n = 1) {
    const res = Builds.put(shape, part, n);
    return { ...res, build: Builds.status(shape), bag: { ...Game.bag } };
  },
  // run shape's current job: answers = [plug, port] links, in order (left out: the right ones, every round, so the job is
  // done); 'wrong' = one wrong link (nothing spent, the job stays; its miss shows the job's idea: 'over' / 'under',
  // 'stall' / 'slow', 'slip' / 'jam', 'tip-side' / 'tip-end', 'over' / 'uneven', or 'wrong'). Stops at the job's end.
  // Refused: 'parts first' (its parts aren't all in), 'built', 'coming soon', 'no job'. Returns each link's result and the
  // build after. #102: a link may be [plug, port, ms]: in math wiring its fact is answered in ms (left out: timed as a tap
  // is); each result's fact = what the facts tracker recorded (null in colour wiring)
  buildJob(shape, answers) {
    const S = buildProjOf(shape), J0 = S && Builds.jobFor(S.id);   // (#91: or 'mk2')
    if (!J0) return { ok: false, why: Builds.noJob(shape), build: Builds.status(shape) };
    const step = J0.step, results = [];
    const todo = answers === 'wrong' ? [Builds.wrong(S.id)] : Array.isArray(answers) ? answers.slice() : null;
    for (let t = 0; t < 20; t++) {
      if (Builds.stepOf(S.id) !== step) break;
      const a = todo ? todo.shift() : Builds.answer(S.id); if (!a) break;
      results.push(Builds.link(S.id, a[0], a[1], a[2]));
    }
    return { ok: results.length > 0 && results.every((r) => r.ok), results, stepDone: Builds.stepOf(S.id) > step, build: Builds.status(S.id), bag: { ...Game.bag } };
  },
  // player i's mech jumps, as C / L / a stick pressed in do (refused without spring legs, powered down, or in the air;
  // G4: in the air with jump jets, once more: jet: true)
  jump(i = 0) { return { ...jumpMech(Game.humans[i]), player: this.state().players[i] ?? null }; },
  // #71: player i's Spider feet against everything they may not stand in (footBlockers: every blocking tree, rock and fence
  // circle, every robot on the ground, every other mech), read from the model's own matrices after it's posed for the sim
  // as it stands now (syncMechModel, as a frame draws it, so step() alone is enough). Per foot: name, where (x, y, z), gap
  // (m from its edge to the nearest thing it's below the top of; 0 or less = inside it) and inside ([kind:id] it's in).
  // inside = feet inside something (0 always), minGap, fixed = feet placed clear this frame, body = the body's own gap to the
  // nearest obstacle circle (MECH.radius; 0 = touching it). null on any other leg shape
  spiderFeet(i = 0) {
    const m = Game.humans[i]?.mech, md = m?.model; if (md?.legShape !== 'spider') return null;
    syncMechModel(m); md.root.updateMatrixWorld(true);
    const B = footBlockers(m), v = new V3(); footPrint(md);
    const feet = md.legs.map((L) => {
      L.foot.getWorldPosition(v); const O = footOffsets(L, m.legHeading);
      const inside = B.filter((b) => footGapOf(v, [b], O) <= 0).map((b) => b.kind + ':' + b.id);
      return { name: L.name, x: r3(v.x), y: r3(v.y), z: r3(v.z), gap: r3(footGapOf(v, B, O)), inside };
    });
    const body = Math.min(Infinity, ...obstacles.map((o) => Math.hypot(m.pos.x - o.x, m.pos.z - o.z) - o.r - MECH.radius));
    return { feet, inside: feet.filter((f) => f.inside.length).length, minGap: Math.min(...feet.map((f) => f.gap)), fixed: md.feetFixed || 0, body: r3(body), legs: md.legs.length };
  },
  // #71: the 🐏 ram plates on player 0's mech, read back from the model: each plate's kind ('ram' on a foot, 'armram' on an
  // arm), section and tier (as Body.secOf and the tiers say), colour, finish (metalness, roughness, envMap), and its B1 maps
  // (normal, roughness, stencil) and clear-coat; plus the spikes (level 2) and the paint and finish on now
  ramLook() {
    const md = Game.humans[0]?.mech?.model; if (!md?.up) return null;
    const T = Body.tiers(), live = md.up.meshes.filter((o) => o.parent);
    const plates = live.filter((o) => ['ram', 'armram'].includes(o.userData.upgrade)).map((o) => {
      const M = o.material, sec = Body.secOf(md, o);
      return { kind: o.userData.upgrade, sec, tier: T[sec], painted: !!o.userData.painted, color: '#' + M.color.getHexString(), metalness: r3(M.metalness), roughness: r3(M.roughness),
        envMap: !!M.envMap, normalMap: !!M.normalMap, roughnessMap: !!M.roughnessMap, physical: !!M.isMeshPhysicalMaterial, clearcoat: M.isMeshPhysicalMaterial ? r3(M.clearcoat) : 0,
        stencil: !!M.map?.userData?.stencil, inPaint: [...md.paintMats.trim.values()].includes(M) };
    });
    return { plates, arms: plates.filter((q) => q.kind === 'armram').length, feet: plates.filter((q) => q.kind === 'ram').length,
      spikes: { arms: live.filter((o) => o.userData.upgrade === 'armspike').length, feet: live.filter((o) => o.userData.upgrade === 'spike').length },
      legs: md.legShape, armShape: md.armShape, paint: md.paintNow ? { ...md.paintNow } : null, finish: md.finish ?? null };
  },
  // the Quick Fix setting for whoever is playing: 'math' or 'colour' (#134: a test's way to set it; refused for Guest, who keeps
  // colour. A parent's is the parent view's switch, parentDo('wiring', child, mode); no child-facing control sets it)
  wiring(mode) { return mode == null ? { wiring: wiringMode() } : setWiring(mode); },
  step(n = 60) { for (let i = 0; i < n; i++) { gatherInput(DT); tick(DT); } return this.state(); },
  render(dt = 1 / 60) { render(dt); return true; },
  // hold a key code down (or release it): hold('KeyW', true)
  hold(code, on = true) { if (on) { keys.add(code); keysPressed.add(code); } else keys.delete(code); return [...keys]; },
  // point player i's torso (and camera) at a world yaw/pitch. As a setup hook it
  // snaps the torso there; mouse and stick aim swing it at MECH.torsoTurn.
  aim(i, yaw, pitch = 0) {
    const h = Game.humans[i]; if (!h) return null;
    if (h.mech.state === 'down') return { ...this.state().players[i], refused: 'powered down' };   // a powered-down mech can't aim
    h.rig.yaw = wrapAngle(yaw); h.rig.pitch = clamp(pitch, -0.35, 0.5);
    const m = h.mech; m.input.aimYaw = h.rig.yaw; m.input.aimPitch = h.rig.pitch; m.torsoYaw = h.rig.yaw; m.aimPitch = h.rig.pitch;
    return this.state().players[i];
  },
  // drop a robot into the meadow: spawn('charger' | 'sniper' | 'bouncer' | 'minion', x, z) returns its state;
  // spawn('drone', x, z) drops a whole swarm round (x, z) and returns the list of their states
  // #121: spawn('clone', x, z) drops a clone of player 1 as it is now (as the copier's scan makes one) and returns its state
  // #120: spawn('ninja', x, z, n) drops a Ninja with n minions (left out: as many as the wave out now brings, minionsFor)
  // and returns the list of their states, the Ninja first
  // #167 slice 8: who robot id goes for now (nearestFoe): 'me' (player 1's mech), 'friend' (the friend's), 'squad', or null
  target(id) { const r = Game.robots.find((q) => q.id === id); if (!r) return undefined; const t = nearestFoe(r); return !t ? null : t === Game.humans[0]?.mech ? 'me' : t === Two.peer?.m ? 'friend' : t.type ? 'squad' : 'other'; },
  spawn(type, x, z, n) {
    const out = spawn(type, x, z, n); if (!out) return null;
    const st = this.state().robots, of = (r) => st.find((q) => q.id === r.id);
    return Array.isArray(out) ? out.map(of) : of(out);
  },
  // player i uses a weapon now ('gun' | 'punch' | 'kick'), through the same attack
  // code as the keys. Bullets fly and swings land over the next steps.
  // 'em' fires a pulse; 'rail' starts its charge (the shot leaves WEAPON.rail.charge seconds later)
  // and is refused while it's locked, as the keys are.
  fire(i, weapon) {
    const h = Game.humans[i]; if (!h || !WEAPON[weapon]) return null;
    if (!Game.unlocked.has(weapon)) return { ...this.state().players[i], refused: 'locked' };
    h.weapon = weapon; const m = h.mech; m.input.weapon = weapon;
    m.cool = 0; m.swing = null; m.charge = null;
    startAttack(m, weapon);
    return this.state().players[i];
  },
  // move player i (setup)
  // (a running mech that lands on a repair kit picks it up straight away, as walking onto it would)
  teleport(i, x, z) {
    const h = Game.humans[i]; if (!h) return null;
    const m = h.mech; m.pos.set(x, groundH(x, z), z); m.speed = 0; m.turnVel = 0; m.push.set(0, 0, 0); h.rig.snap = true;
    const kit = Kits.check(h), found = Hidden.check(h);
    return { ...this.state().players[i], kit: r3(kit), found };
  },
  // setup only: hurt player i without a robot (how: 'hit' lands on the hull, 'ram' on hull and legs)
  hurt(i, amount, how = 'hit') {
    const h = Game.humans[i]; if (!h) return null;
    hurtMech(h.mech, amount, how);
    return this.state().players[i];
  },
  // self-repair: player i spends parts from the bag on its own mech, picks = part ids,
  // e.g. ['armour'] (🛡️ mends the hull) or ['armour', 'motor']. The same path as tapping a
  // part in the 🔧 panel. Refused (nothing spent, nothing mended) when a part isn't in the
  // bag, fixes nothing, or its area isn't damaged, or the mech is powered down.
  repair(i, picks) {
    const h = Game.humans[i]; if (!h) return null;
    const res = repairSelf(h, picks);
    return { ...res, player: this.state().players[i], bag: { ...Game.bag }, parts: Game.parts };
  },
  // open or close the 🔧 mend panel (as its button does); returns whether it's open
  // #142 (checks): back out of player 0's open Quick Fix or parts pick, as pad B does (the robot stays down, its clock runs on)
  leaveFix() { const h = Game.humans[0]; const was = !!h?.repair; if (h?.repair) cancelRepair(h); if (FixUI.mode) FixUI.close(); return { ok: true, was }; },
  mend() { return FixUI.toggleMend(); },
  // setup only: hurt a robot without a weapon hit (doesn't count as a hit)
  // #59 setup only: hurt squadmate id the way an enemy's hit does (how: a HIT_AREAS key: 'hit', 'ram', 'snipe', 'zap', 'stomp')
  hurtMate(id, amount, how = 'hit') {
    const r = Game.squad.find((q) => q.id === id); if (!r) return null;
    hurtMech(r, amount, how);
    return this.state().squad.find((q) => q.id === id) ?? null;
  },
  // #59: player i spends parts from the bag on squadmate id (picks = part ids), the same path as tapping its row in
  // the 🔧 panel. Refused like repair(), and while the squadmate is powered down (that needs its Quick Fix)
  repairMate(id, picks, i = 0) {
    const h = Game.humans[i]; if (!h) return null;
    const res = repairSelf(h, picks, Game.squad.find((q) => q.id === id) ?? null);
    return { ...res, mate: this.state().squad.find((q) => q.id === id) ?? null, bag: { ...Game.bag }, parts: Game.parts };
  },
  // #59: tap a row in the open 🔧 panel, as a click does: 'armour' for your mech, 'armour@<id>' for a squadmate
  mendTap(key) { return FixUI.useMend(Game.humans[0], key); },
  damage(id, amount, weapon = 'setup') {
    const r = Game.robots.find((q) => q.id === id); if (!r) return null;
    hurtRobot(r, amount, weapon);
    return this.state().robots.find((q) => q.id === id);
  },
  // deal with a downed robot as player 0 (who must be within REPAIR.promptRange):
  // 'fix' opens its Quick Fix (name is optional; a random one is used if left out).
  // 'parts' with picks (a list of part ids from state().robots[i].parts, at most
  // REPAIR.takeMax) takes those into the bag and scraps the robot; without picks it
  // opens the parts picker, the same as the prompt's 🔩. Same path as keys and buttons.
  choose(id, choice, name, picks) {
    const r = Game.robots.find((q) => q.id === id);
    const res = r ? chooseFor(Game.humans[0], r, choice, name, picks) : { ok: false, why: 'no robot' };
    return { ...res, robot: r && Game.robots.includes(r) ? robotState(r) : null, squad: this.state().squad, parts: Game.parts, bag: { ...Game.bag } };
  },
  // patch a burnt plug in the open Quick Fix (as a tap on it does): 'new' (a 🔌 from the bag swapped it),
  // 'scrub' (one tap of FAULTS.scrub done), 'clean' (stripped clean), 'not burnt', 'not fixing'
  patch(id, plug) {
    const r = Game.robots.find((q) => q.id === id); if (!r) return null;
    const result = patchWire(Game.humans[0], r, plug);
    if (FixUI.mode === 'wires' && FixUI.r === r) { if (result === 'type') FixUI.openEntry(plug); else FixUI.renderWires(); }
    return { result, robot: robotState(r), bag: { ...Game.bag }, parts: Game.parts };
  },
  // While the send-home panel is up (a 4th fix), pick squadmate id to go home, as a tap on its tile
  // does: the Quick Fix opens, and it leaves once that fix is done. (G3: a squadmate with upgrades warns on the
  // first pick, why: 'upgrades'; picking it again sends it.) With no panel up, squadmate id
  // goes home straight away.
  sendHome(id) {
    const h = Game.humans[0], r = Game.squad.find((q) => q.id === id);
    let res;
    if (h?.repair?.kind === 'home') res = FixUI.pickHome(h, r);   // G3: an upgraded squadmate warns first (a second call sends it)
    else res = r ? { ok: sendHome(r), home: id, now: true } : { ok: false, why: 'not in squad' };
    return { ...res, squad: this.state().squad, ui: FixUI.mode, repair: this.state().repair };
  },
  // #58: the saved squad for whoever is playing, as this device's storage holds it: { child, squad: [{ id, type, name,
  // gold, glow, upg, health, damage, down, at, wave }], gone: [{ id, how, at }], raw: the record's own fields }; null for
  // Guest (never saved) or nobody
  squadSave() { return Squad.saved(); },
  // the clear screen's ▶: bring in the next wave. Refused until the meadow is cleared; from wave 0
  // (manual mode, where start() spawns nothing) it brings out wave 1, the opening spawn.
  nextWave() { const res = nextWave(); return { ...res, cleared: Game.cleared, clear: Waves.stats(), robots: this.state().robots.length }; },
  // pick player 0's weapon as a key or a tap on its slot does (refused while it's locked)
  weapon(w) { const h = Game.humans[0]; const ok = selectWeapon(h, w); return { ok, weapon: h?.weapon, unlocked: WEAPONS.filter((x) => Game.unlocked.has(x)) }; },
  // tap a part in the open picker (as a click would): 'on' | 'off' | 'full' | ...
  pick(id) { return { result: FixUI.pick(Game.humans[0], id), picks: Game.humans[0].repair?.picks?.slice() ?? null }; },
  // open or close the parts bag (as the 🎒 button does); returns whether it's open
  bag() { return FixUI.toggleBag(); },
  // plug wires in: pairs = [[plug, port], ...] (indexes into state().robots[i].wires).
  // Each goes through the same connectWire as a drag: right colour stays in, wrong
  // colour springs out. The last right wire fixes the robot.
  // Math wiring: each pair answers plug a's fact with port b's answer (recorded, as a drag is), timed as a
  // drag would be unless ms is given (then every pair took ms). 'typed' = plug a is typed (🔢: tap it and type
  // its answer); 'hidden' = port b is a typed plug's ❓.
  wire(id, pairs = [], ms) {
    const r = Game.robots.find((q) => q.id === id); if (!r) return null;
    const results = pairs.map(([a, b]) => connectWire(Game.humans[0], r, a, b, ms));
    if (FixUI.mode === 'wires' && FixUI.r === r) FixUI.renderWires(); else FixUI.draw();
    return { results, robot: robotState(r), squad: this.state().squad, parts: Game.parts, bag: { ...Game.bag } };
  },
  // Math wiring: type value for typed plug `plug` (state().robots[i].wires.typed, or a burnt one), as tapping
  // it and keying the digits then ✔ does (through the open keypad when the Quick Fix is up). 'ok' = right (it
  // snaps into its port), 'wrong' = a miss (it stays loose and its right answer shows), 'not typed', 'taken',
  // 'not math', 'not fixing'. ms as for wire().
  type(id, plug, value, ms) {
    const r = Game.robots.find((q) => q.id === id); if (!r) return null;
    let result;
    if (FixUI.mode === 'wires' && FixUI.r === r && typedPlug(r.wires, plug)) {
      if (FixUI.entry?.plug !== plug) FixUI.openEntry(plug);
      FixUI.entry.value = String(value ?? ''); FixUI.entry.lock = false;
      result = FixUI.submit(ms);
    } else result = typeAnswer(Game.humans[0], r, plug, value, ms);
    return { result, robot: Game.robots.includes(r) ? robotState(r) : null, entry: this.state().entry, squad: this.state().squad };
  },
  // tap plug `plug` in the open Quick Fix, as a click on it does: a burnt one is patched ('new' | 'scrub' |
  // 'clean' | 'type'), a typed one opens the keypad ('keypad'), any other is picked up ('sel')
  tap(plug) {
    const W = FixUI.mode === 'wires' && FixUI.r?.wires; if (!W) return { result: 'not fixing' };
    if (!(plug >= 0 && plug < W.plugs.length)) return { result: 'no such wire' };
    let result;
    if (W.burnt[plug]) result = FixUI.patch(plug);
    else if (typedPlug(W, plug)) result = FixUI.openEntry(plug) ? 'keypad' : 'refused';
    else if (W.link[plug] >= 0) result = 'taken';
    else { FixUI.sel = plug; FixUI.draw(); result = 'sel'; }
    return { result, entry: this.state().entry };
  },
  // press a key on the open keypad, as a tap on it does: '0'–'9', '⌫' or '✔'. Returns what key() did (the
  // value so far, 'empty', or ✔'s 'ok' / 'wrong') and the keypad and robot after it.
  key(k) {
    const r = FixUI.r, result = FixUI.key(k);
    return { result, entry: this.state().entry, robot: r && Game.robots.includes(r) ? robotState(r) : null };
  },
  state() {
    const p0 = Game.humans[0]?.mech, h0 = Game.humans[0];
    return {
      state: Game.state, paused: Game.paused, ticks: Game.ticks, hz: SIM_HZ,
      players: Game.humans.map((h) => {
        const m = h.mech;
        return {
          x: r3(m.pos.x), y: r3(m.pos.y), z: r3(m.pos.z),
          legHeading: r3(m.legHeading),                        // world yaw the legs face; forward = (-sin, -cos)
          torsoAim: { yaw: r3(m.torsoYaw), pitch: r3(m.aimPitch) },
          torsoOffset: r3(wrapAngle(m.torsoYaw - m.legHeading)), // torso relative to legs
          speed: r3(m.speed), topSpeed: r3((m.spec || MECH).topSpeed), footfalls: m.footfalls,   // topSpeed: with G2's leg motors
          health: r3(m.health), maxHealth: m.maxHealth, weapon: h.weapon, hitsTaken: m.hitsTaken,
          gun: { flash: r3(m.flash || 0), recoil: r3(m.recoil || 0), burst: m.burstN || 0, cool: r3(m.cool) },   // muzzle flash time left, arm recoil 0..1, rounds into this burst
          railCharge: m.charge ? r3(m.charge.t / WEAPON.rail.charge) : null,   // 0..1 while the rail gun charges
          state: m.state,                                      // 'up' | 'down' (powered down at 0 hearts)
          rebootIn: m.state === 'down' ? r3(m.downT) : null, downs: m.downs, reboots: m.reboots, glow: r3(m.glow),
          input: { throttle: m.input.throttle, turn: m.input.turn, attack: m.input.attack },
          damage: Object.fromEntries(AREAS.map((a) => [a, r3(m.damage[a])])),   // health missing, by area
          // what the 🔧 panel offers: each damaged area, the part that fixes it, and how many the bag has
          needs: AREAS.filter((a) => hurtIn(m, a)).map((a) => ({ area: a, part: partFor(a) ?? null, have: Game.bag[partFor(a)] || 0 })),
          heal: Object.fromEntries(Object.entries(h.heals).map(([s, v]) => [s, r3(v)])),   // health mended this tick, by source
          beam: h.beam ? h.beam.id : null,                     // the squadmate mending this mech now
          pilot: h.pilot?.name ?? null,                        // who's in the cockpit
          // G2: the upgrade levels on this mech, what they do now, and the upgrade pieces on its model (upgradeLook).
          // recharge: how fast weapon cooldowns run down (1 = as built); mend: what one part mends in self-repair;
          // kick: the kick's damage; jump: how high a jump goes (0 = can't); air: in a jump now, y = how high above
          // the ground, peak = this jump's highest so far, last = the last landed jump's height, jumps = landed,
          // over = the smashables this jump has passed over whole (ids; kept after landing until the mech is clear of them)
          upgrades: { ...upLevels({ upgrades: m.upg }) },
          effects: { maxHealth: m.maxHealth, topSpeed: r3((m.spec || MECH).topSpeed), recharge: r3(rechargeOf(m)), mend: mendPer(m),
            kick: r3(kickDmg(m)), jump: r3((m.upg?.spring || 0) ? UPGRADE.jump[m.upg.spring] * (m.fx?.jump ?? 1) : m.adv?.jets ? jetHeight(m) : 0),
            jetJump: m.adv?.jets ? r3(jetHeight(m)) : 0,   // #70: how high the jets lift it (their own jump, or the mid-air one), × the shape's jump
            // B2: the leg shape's: legTurn and accel (rad/s and m/s², as the legs turn and speed up now), push = × knock-back taken,
            // walkDamage = × what walking into a prop does to it, turnSlow, and the shape's own multipliers (energy added)
            legTurn: r3((m.spec || MECH).legTurn), accel: r3((m.spec || MECH).accel), turnSlow: (m.spec || MECH).turnSlow ?? 0.3, push: m.fx?.push ?? 1, walkDamage: m.fx?.walkDamage ?? 1,
            shape: { legs: m.model?.legShape ?? 'walker', energy: m.fx?.energy ?? 0, speed: m.fx?.topSpeed ?? 1, jump: m.fx?.jump ?? 1, kick: m.fx?.kick ?? 1 },
            // #42: the torso's and the arm set's: torsoTurn (rad/s the torso swings to the aim now), punch (its damage), punchPush
            // (the knock-back it gives), gunRange (m: the cannon's range and lock-on reach), roundSpeed (m/s its rounds fly),
            // rechargeBy (how fast each weapon's cooldown runs down, 1 = as built: recharge × the arm set's); and the shapes' own
            // multipliers (torso: energy added; arms: recharge by weapon)
            torsoTurn: r3((m.spec || MECH).torsoTurn), punch: r3(punchDmg(m)), punchPush: r3(WEAPON.punch.push * (m.afx?.punchPush ?? 1)),
            gunRange: r3(WEAPON.gun.range * (m.afx?.gunRange ?? 1)), roundSpeed: r3(WEAPON.gun.speed * (m.afx?.roundSpeed ?? 1)),
            rechargeBy: Object.fromEntries(WEAPONS.map((w) => [w, r3(rechargeOf(m, w))])),
            torso: { shape: m.model?.torsoShape ?? 'standard', ...(m.tfx || torsoFx('standard')) }, arms: { shape: m.model?.armShape ?? 'standard', ...(m.afx || armFx('standard')) } },
          jump: { air: !!m.hop, y: r3(m.hop ? m.hop.y : 0), peak: r3(m.hop ? m.hop.peak : 0), last: r3(m.hopPeak), jumps: m.jumps, over: m.over ? [...m.over].map((p) => p.id) : [],
            jet: !!m.hop?.jet, jetJumps: m.jetJumps || 0, flame: r3(m.jetT || 0) },   // G4: jet = this jump's mid-air jet jump is used; jetJumps = all of them; flame = burn left (s)
          // #70: what the gait did with its sound so far (thud / land / roll / air: Sfx.thud footfalls, landing thuds, tracks'
          // silent footfalls, footfalls in mid-air that stayed silent), and roll = how hard 🚜 Tracks roll now (0 = stopped / in the air)
          feet: m.feet ? { ...m.feet } : null, roll: r3(m.roll || 0),
          // G4: the advanced parts on this mech (id: on), shield = hits it will still block this wave, blocked = hits blocked
          // so far, and what the model shows: the jets (and their flames lit now), the core, the bubble
          adv: { ...(m.adv || {}) }, shield: m.shield || 0, blocked: m.blocked || 0,
          metal: m.metal ? JSON.parse(JSON.stringify(m.metal)) : null,   // #72: the metals on this mech (metalsOf): earned, best, shown, bonus, crown
          advLook: m.model ? { jets: m.model.flames?.length || 0, flames: m.model.flames?.filter((f) => f.visible).length || 0, core: !!m.model.core?.parent, bubble: !!m.model.bubble?.visible } : null,
          look: upgradeLook(m.model) && { ...upgradeLook(m.model), ...shapeLook(m.model, m) },   // (#42: and the torso and arms, shapeLook)
          lastShot: m.lastShot ? { ...m.lastShot } : null,   // #42: the last round, rail shot or 🧲 round this mech fired: where it started, how fast, how far
          // G3: the paint on this mech, read back from its model: body / trim = the colours on its role materials, meshes
          // = how many wear each, decal = the one showing ('none' if none), decals = how many squares show it, and where
          paint: paintLook(m.model),
          // B1 (player 0): tiers by section, upgrade points, mastery bonus, the tiers' names, quality (mode 'auto' | 'full' |
          // 'lite', and the map size it gives), previewTier's override, and the model read back: mats per section
          // (Body.look) and cost = its draw calls and triangles
          body: h.idx === 0 ? Body.status(m.model) : null,
        };
      }),
      robots: Game.robots.map(robotState),
      // #121: the copiers in the meadow or on their way (Copier.state: phase wait | in | scan | print | out, over = how far it
      // is from over player 1's mech, alt = how high over it, beam, scanned s, blocked = rounds its shield stopped, clone = the
      // clone's id), every copier sent (made: { id, wave, clone }), clones fixed (fixed: { id, wave, fast, by }), pending
      copiers: Copier.list.map((c) => Copier.state(c)), copierMade: Copier.made.map((c) => ({ ...c })), clonesFixed: Copier.fixed.map((c) => ({ ...c })), copierPending: Copier.pending(),
      // #122: bossWave = this wave is a boss wave; boss = the boss up now (the boss bar's: id, type, name, health, maxHealth,
      // state) and the bar as drawn (bar: shown, fill %, name, down); axes = the Knight's axes in flight (Axes.state), axesDone =
      // the last 12 ended ({ id, by, how: hit | tree | far | gone, went, hit }); bossesWon = each boss fixed ({ id, type, wave,
      // fast, by, part, trophy: new; #195: won in the world, world: true, level, dist in place of wave }); startWave = START_WAVE (?wave=N)
      bossWave: Waves.boss(Game.wave), startWave: START_WAVE,
      boss: (() => { const b = bossUp(), el = $('bossBar'), on = !!el.offsetParent && getComputedStyle(el).display !== 'none';
        return { up: b ? { id: b.id, type: b.type, name: ROBOT_TYPES[b.type].name, health: r3(b.health), maxHealth: b.maxHealth, state: b.state } : null,
          bar: { shown: on, fill: parseFloat($('bossFill').style.width) || 0, name: $('bossName').textContent, down: el.classList.contains('down'), style: el.classList.contains('cent') ? 'segments' : el.classList.contains('razor') ? 'saws' : 'sword',   // (#141: its style; #364: Razor's)
            shield: el.classList.contains('shield'), shieldIcon: getComputedStyle($('bossShield')).display !== 'none' && !!$('bossShield').querySelector('svg.ic') },   // (#123: its shield)
          squadHidden: getComputedStyle($('squad')).display === 'none' }; })(),
      // #123: every satellite link now ({ sat, to, type, ally }: Satellites.state); satelliteWave = this wave brings a satellite
      links: Satellites.state(), satelliteWave: Waves.satellite(Game.wave),
      axes: Axes.list.map((a) => Axes.state(a)), axesDone: Axes.done.map((a) => ({ ...a })), bossesWon: Bosses.won.map((b) => ({ ...b })),
      // G3: type, health / maxHealth, its garage upgrades (plating, job) and what they do (effects: maxHealth, job =
      // { what: ram | range | scout | chain, value }), its mode, and rams = squadmate Charger rams landed (lastRam = the last's damage)
      squad: Game.squad.map((r) => ({ id: r.id, name: r.name, state: r.state, x: r3(r.pos.x), z: r3(r.pos.z), dist: p0 ? r3(flatDist(r, p0)) : null,
        type: r.type, health: r.health, maxHealth: r.maxHealth, upgrades: { plating: r.upg?.plating || 0, job: r.upg?.job || 0 }, effects: squadEffects(r), mode: r.ai.mode, rams: r.rams || 0, lastRam: r.lastRam ?? null,
        linkBy: r.linkBy ?? null, linked: ROBOT_TYPES[r.type].high ? [...(r.linked || [])] : null, y: r3(r.pos.y), lift: r3(r.lift),   // #123: linked by your satellite; a satellite's own links and height
        flank: r.fl ? JSON.parse(JSON.stringify(r.fl)) : null, flankAt: r.ai.flankAt?.id ?? null,   // #120: a flanker's job (allyNinja): runs, kicks, behind, dealt, last
        // #59: its damage by area, hits taken as a squadmate, powered down (down) with its rescue clock (rescueIn, s),
        // times powered down and rescued, the areas worth a part (needs, as players' needs), and its chip as drawn
        damage: Object.fromEntries(AREAS.map((a) => [a, r3(r.damage[a])])), hitsTaken: r.hitsTaken, down: r.state === 'down', rescueIn: r.state === 'down' ? r3(r.downT) : null,
        downs: r.mateDowns || 0, rescues: r.rescues || 0,
        // #58: uid = its own id, kept in the save (id is this session's); saved = a squadbot (in the save), recruit = not yet
        // (it earns its place when a wave after recruitWave clears with it running)
        uid: r.uid ?? null, saved: !!r.saved, recruit: !r.saved, recruitWave: r.recruitWave ?? null,
        needs: r.state === 'ally' ? AREAS.filter((a) => hurtIn(r, a)).map((a) => ({ area: a, part: partFor(a) ?? null, have: Game.bag[partFor(a)] || 0 })) : [],
        chip: (() => { const c = $('squad').children[Game.squad.indexOf(r)]; return c ? { bar: parseFloat(c.querySelector('.mhp b')?.style.width) || 0, down: c.classList.contains('down'), icon: c.querySelector('b svg')?.dataset.icon ?? null, recruit: !!c.querySelector('.rcr svg[data-icon="recruit"]') } : null; })() })),
      lost: Game.lost.map((q) => ({ ...q, upgrades: { ...q.upgrades } })),   // #59: squadmates destroyed this session ({ id, name, type, how: 'time' | 'parts', wave, upgrades })
      parts: Game.parts,                                  // total parts collected (the HUD's 🔩)
      bag: { ...Game.bag },                               // parts collected, by kind: { armour: 2, ram: 1 }
      takeMax: REPAIR.takeMax,
      kits: Kits.list.map((k) => ({ id: k.id, x: r3(k.x), z: r3(k.z), from: k.from, spotted: k.spotted, mend: k.mend ?? HEAL.kit, wkey: k.wkey ?? null })),   // repair kits lying in the meadow ('meadow' | 'robot' | #191 'world'; mend: what it mends); spotted = a squadmate drone has marked it
      swarms: Object.values(Game.swarms).map((sw) => ({ id: sw.id, n: sw.n, drones: Game.robots.filter((r) => r.swarm === sw.id).map((r) => r.id), kit: sw.kit })),   // kit: its one kit has dropped
      rules: { heal: { ...HEAL }, player: { ...PLAYER } },
      prompt: h0 && !h0.repair ? promptRobot(h0)?.id ?? null : null,   // the downed robot the prompt is beside
      // kind 'home' = asking who goes home; home = the squadmate picked to go when this fix is done
      repair: h0?.repair ? { id: h0.repair.r.id, kind: h0.repair.kind, name: h0.repair.name ?? null, picks: h0.repair.picks ? [...h0.repair.picks] : null, home: h0.repair.home?.id ?? null } : null,
      ui: FixUI.mode,                                     // null | 'wires' | 'name' | 'parts' | 'bag' | 'mend' | 'home'
      // math wiring: a typed plug's keypad while it's open (plug, the digits typed, lock = a miss showing,
      // pos = the gamepad dial's digit: 0 tens, 1 ones; dial = the dial is drawn, a gamepad being connected)
      entry: FixUI.entry ? { plug: FixUI.entry.plug, value: FixUI.entry.value, lock: FixUI.entry.lock, pos: FixUI.entry.pos, dial: $('entV').classList.contains('dial') } : null,
      bullets: Bullets.list.length,
      // each live round: speed (m/s) and how far it has flown
      shots: Bullets.list.map((b) => ({ speed: r3(b.v.length()), d: r3(b.d), x: r3(b.p.x), y: r3(b.p.y), z: r3(b.p.z) })),
      gunSpeed: WEAPON.gun.speed,
      // every weapon in slot order, and the ones a player can pick now (the rail gun once a 🔭 is taken)
      weapons: WEAPONS.slice(), unlocked: WEAPONS.filter((w) => Game.unlocked.has(w)),
      lastRail: Game.lastRail ? { ...Game.lastRail, hits: [...Game.lastRail.hits] } : null,   // the last rail-gun shot: robots it passed through
      squadMax: REPAIR.squadMax,
      // P3-1: the last fix (board open to reboot): ms, math wires, puzzles (and their types, wrong taps), wiring, wave, band,
      // target; fixes = every fix this session; puzzle = the puzzle open in the Quick Fix ({ slot, type, cur } or null);
      // pace = the wave bands; seen = when each puzzle type was last dealt, for whoever is playing (an order)
      lastFix: Game.lastFix ? { ...Game.lastFix, types: [...Game.lastFix.types] } : null, fixes: Game.fixes.map((f) => ({ ...f, types: [...f.types] })),
      puzzle: FixUI.puz ? { slot: FixUI.puz.k, type: FixUI.puzzleOpen()?.type ?? null, cur: FixUI.puz.cur, step: FixUI.puzzleOpen()?.step ?? null } : null,
      pace: PACE.map((b) => ({ ...b, sizes: { ...b.sizes } })), seen: { ...puzzleSeen().seen },
      // #48: the puzzle types whose first-time hint this child has had (Guest's: this page only); hint = the hint playing now
      hints: Object.keys(puzzleHints()), hint: FixUI.hint ? { type: FixUI.hint.type, on: !!FixUI.hint.el.isConnected } : null,
      faultRules: { ...FAULTS, weight: { ...FAULTS.weight } },
      pulses: Bullets.list.filter((b) => b.kind === 'em').length, railFx: RailFx.live(),
      fx: { ...Impacts.live(), sparks: Sparks.list.filter((p) => p.t < p.life).length },
      // the pilot picked on the title screen (null until then); title: the title / pause screen is up
      pilot: Game.pilot ? { id: Game.pilot.id, name: Game.pilot.name, color: Game.pilot.hex } : null,
      // 'who' = who's playing, 'title' = the pilot pick, 'pause'; null while playing
      title: Title.on ? (Game.pilot ? 'pause' : Game.child ? 'title' : 'who') : null,
      // who's playing (null until picked), their Quick Fix setting, and math = it's math wiring
      child: Game.child ? { id: Game.child.id, name: Game.child.name, color: Game.child.hex, guest: !!Game.child.guest } : null,
      children: CHILDREN.map((C) => C.name),
      // #49: who's playing: the tiles' ids in order (profiles, 'guest', then '+' for ➕), the cursor's tile (cur: its id; at: its place),
      // the maker (null, or { name, icon, color, why, board: the pad's letter board shows, at: the maker's cursor }), full = 12 profiles,
      // rows = tiles a row as laid out, scroll = the tiles' { top, height, view } (view: the height that shows)
      who: { tiles: Title.tiles(), cur: Title.tiles()[Title.kid] ?? null, at: Title.kid, maker: Maker.status(), full: Profiles.full(), rows: Title.cols(),
        scroll: { top: $('kids').scrollTop, height: $('kids').scrollHeight, view: $('kids').clientHeight } },
      wiring: wiringMode(), math: wiringMode() === 'math',
      factStep: Facts.rec ? Facts.rec.step : null,
      // M4: the open overlay (null | 'grid' | 'parent'), where the grid was opened from ('hud' | 'pause'), the ⭐ badge's
      // text (null when it's hidden: Guest), the parent view's tab and confirm, the parent button being held, the cheer up now
      progress: { ui: Progress.mode, from: Progress.from, badge: $('masteryB').classList.contains('on') ? $('masteryN').textContent : null,
        tab: Progress.mode === 'parent' ? Progress.tab : null, confirm: Progress.confirm, op: Progress.mode === 'grid' ? Progress.op : Progress.mode === 'parent' ? Progress.pop : null, holding: !!Progress.holdT, cheer: Progress.cheering ? [...Progress.cheering.tables] : null },
      pilots: PILOTS.map((P) => P.name),
      // hidden parts in the meadow: found = in the bag now (gone from the meadow); spotted = a squadmate drone marked it (by = its id)
      hidden: Hidden.list.map((q) => ({ id: q.id, part: q.part, x: r3(q.x), z: r3(q.z), found: q.found, spotted: q.spotted, by: q.by })),
      hiddenFound: Hidden.list.filter((q) => q.found).length,
      // every smashable: 'tree' | 'rock' | 'fence' (a fence section); broken for good once hp is 0 (by = what broke it, 'walk' = walked into, 'stomp' = a jump came down on it)
      props: Props.list.map((p) => ({ id: p.id, kind: p.kind, x: r3(p.x), z: r3(p.z), hp: r3(p.hp), maxHp: p.maxHp, broken: p.broken, by: p.by, blocking: p.obs.some((o) => obstacles.includes(o)) })),
      propsBroken: Props.list.filter((p) => p.broken).length,
      // waves: the wave out now (0 before the first); cleared = no glitched or powered-down robot left in it;
      // clear = this wave's counts (fixed, taken apart, hidden parts found, robots it brought, left to beat,
      // player power-downs, stars once cleared); clearScreen = the clear screen is up
      world: Game.world ? World.status() : null,   // #167
      wave: Game.wave, cleared: Game.cleared, clear: Waves.stats(), clearScreen: Waves.showing,
      // #129: whoever is playing's best wave cleared, and the wave picker (WavePick.status)
      waveBest: Facts.waveBest(), wavePick: WavePick.status(),
      mode: ModePick.status(),   // #132: the mode chip and the run's mode
      // G1: the garage (on, from 'pause' | 'clear', tab, paused, trophies by part: { count, found, from }, dom = the wall read back)
      // G2: garage.upgrades = whoever is playing's upgrade levels (saved in their record), garage.offer = what each next level needs
      garage: Garage.status(),
      unlocks: Garage.advStatus(),                        // G4: whoever is playing's advanced parts (Garage.advStatus)
      textures: Body.made,                                // B1: the canvas textures made for the body's maps so far
      // B2: whoever is playing's body shop: equipped { legs, torso, arms }, unlocked (shape ids latched), offer = per leg shape
      // { unlocked, have (its part's lifetime count), need, part }
      body: Shapes.status(),
      upgrades: Garage.levels(),                          // G2: whoever is playing's upgrade levels, by id
      upgradeRules: { ...UPGRADE, jump: [...UPGRADE.jump], list: UPGRADES.map((U) => ({ id: U.id, name: U.name, max: U.max, part: U.id })) },
      waveRules: { ...WAVE, next: Waves.list(Game.wave + 1), nextTough: r3(Waves.tough(Game.wave + 1)) },
    };
  },
};

// ===========================================================================
// Boot
// ===========================================================================
Icons.mount();            // I1: the icon sprite, and the page's icon placeholders drawn
Meadow.build();
Dust.init();
Sparks.init();
Bullets.init();
Impacts.init();
Pulses.init();
RailFx.init();
Kits.init();
Meadow.buildFences();     // after the kits, on their own seed, so nothing already in the meadow moves
Hidden.init();
Beams.init();
spawnPlayer(0, 0, 0, 0);
buildHud();
FixUI.init();
Progress.init();
BackupUI.init();
Garage.init();
Maker.init();             // #49: the profile maker's board, icons and colours
WavePick.init();          // #129: the wave chip and the wave picker
ModePick.init();          // #132: the mode chip
WorldPick.init();         // #167: the world chip
applyUpgrades();          // G2: nobody picked yet, so a bare mech (levels all 0)
onResize();
Title.build();
// the portraits' initials use the web font: draw them again once it has loaded
document.fonts?.ready.then(() => pilotFace.refresh());
Game.state = 'play';
setPause(true);           // waits on the title screen for a pilot; hooks can still step
Game.paused = false;      // ...but the sim runs, so the mech idles in the meadow
iconTex.preload();         // I1: every world icon drawn now, long before a sprite can show one (iconTex.blank counts any that did)
Models.load();             // #124: the boys' models, in the background while the title shows (nothing waits on them)
$('loading').remove();
requestAnimationFrame(frame);
