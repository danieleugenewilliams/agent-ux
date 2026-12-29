'use strict';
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

