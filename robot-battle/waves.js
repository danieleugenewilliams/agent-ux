'use strict';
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

