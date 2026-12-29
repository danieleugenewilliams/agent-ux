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
