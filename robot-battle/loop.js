'use strict';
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

