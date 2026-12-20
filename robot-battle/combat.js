'use strict';
// ===========================================================================
// Sparks: hot points that bloom. Glitched robots spit them, and hits throw them.
// ===========================================================================
const SPARK_HOT = [5, 3.4, 1.1], SPARK_ZAP = [2.2, 3.8, 6], SPARK_MEND = [1.4, 5, 2.4], SPARK_RAIL = [4.2, 1.3, 3.2];
const Sparks = {
  N: 400, i: 0, list: [],
  init() {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 3); this.col = new Float32Array(this.N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.tex = new THREE.CanvasTexture(c);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, map: this.tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.points.frustumCulled = false; scene.add(this.points);
    for (let k = 0; k < this.N; k++) this.list.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 1, c: SPARK_HOT });
  },
  burst(x, y, z, n, c = SPARK_HOT, speed = 6) {
    for (let k = 0; k < n; k++) {
      const p = this.list[this.i = (this.i + 1) % this.N];
      const a = Math.random() * Math.PI * 2, u = 0.15 + Math.random() * 0.85;
      p.x = x; p.y = y; p.z = z; p.c = c;
      p.vx = Math.cos(a) * speed * u; p.vz = Math.sin(a) * speed * u; p.vy = speed * (0.3 + Math.random() * 0.9);
      p.t = 0; p.life = 0.25 + Math.random() * 0.45;
    }
  },
  // like burst, but thrown back along (bx, bz): off armour toward whoever shot it
  spray(x, y, z, n, c, speed, bx, bz) {
    for (let k = 0; k < n; k++) {
      const p = this.list[this.i = (this.i + 1) % this.N];
      const u = 0.3 + Math.random() * 0.7;
      p.x = x; p.y = y; p.z = z; p.c = c;
      p.vx = (bx * 0.8 + (Math.random() - 0.5) * 1.1) * speed * u; p.vz = (bz * 0.8 + (Math.random() - 0.5) * 1.1) * speed * u;
      p.vy = speed * (0.1 + Math.random() * 0.7);
      p.t = 0; p.life = 0.15 + Math.random() * 0.3;
    }
  },
  tick(dt) {
    for (const p of this.list) {
      if (p.t >= p.life) continue;
      p.t += dt; p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = groundH(p.x, p.z); if (p.y < gy) { p.y = gy; p.vy *= -0.35; p.vx *= 0.5; p.vz *= 0.5; }
    }
  },
  sync() {
    this.list.forEach((p, k) => {
      const f = p.t < p.life ? 1 - p.t / p.life : 0;
      this.pos[k * 3] = p.x; this.pos[k * 3 + 1] = f > 0 ? p.y : -999; this.pos[k * 3 + 2] = p.z;
      this.col[k * 3] = p.c[0] * f; this.col[k * 3 + 1] = p.c[1] * f; this.col[k * 3 + 2] = p.c[2] * f;
    });
    const g = this.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  },
};

// ===========================================================================
// Bullets: tracer rounds from the right-arm cannon. Each tick a round sweeps
// the segment it travelled, so a fast round can't skip through a robot (or a
// tree). Drawn as a thin hot core in an amber sheath with a short streak.
// ===========================================================================
const UP = new V3(0, 1, 0);
const TRACER = { streak: 13, muzzle: 3.2 };   // streak length (m); the barrel's reach past the shoulder
// The same rounds carry a Sniper's shots ('snipe'): a glitched Sniper's rounds (foe) hit
// players' mechs and pass through robots; a squadmate Sniper's hit glitched robots.
// Each look has its own colours: amber for the cannon, red for a glitched Sniper, cyan for a squadmate.
const MECH_HIT = { y: 4.8, r: 2.8 };   // a player's mech as a target for robots' rounds
// #306 (Daniel: a jump dodges a punch or kick from the friend): in a Battle, a punch or kick misses the friend's mech once its
// feet are this many m higher than the attacker's (Axes.feet: their jumps), as a jump clears the Knight's axe and the
// Centipede's dig. The punch lands at the hull's middle (MECH_HIT.y up): it goes under the friend's hit ball (MECH_HIT, what
// the rounds and the lock aim at) once that ball has risen more than its radius. The kick lands on the legs, half that high
// (where its sparks go): it goes under the friend's feet once they're higher than that. So a level-1 spring jump (2.6 m)
// clears a kick at its top but not a punch, and a level-2 one (4.2 m) clears both
const BATTLE_CLEAR = { punch: MECH_HIT.r, kick: MECH_HIT.y * 0.5 };
const Bullets = {
  list: [], pool: [], looks: {},
  init() {
    // a unit tube from y = -1 (tail) to 0 (head), stretched along the flight
    const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); geo.translate(0, -0.5, 0);
    const look = (core, sheath) => ({
      core: new THREE.MeshBasicMaterial({ color: new THREE.Color(...core), toneMapped: false }),
      sheath: new THREE.MeshBasicMaterial({ color: new THREE.Color(...sheath), toneMapped: false, transparent: true, opacity: 0.5, depthWrite: false }),
    });
    this.looks = { gun: look([3.2, 2.7, 1.7], [1.9, 0.75, 0.12]), foe: look([3.4, 1.6, 2.0], [2.4, 0.15, 0.45]), ally: look([1.8, 3.2, 3.4], [0.2, 1.6, 2.0]), em: look([2.6, 3.4, 4.2], [0.35, 1.1, 3.6]) };
    for (let k = 0; k < 48; k++) {
      const g = new THREE.Group(), c = new THREE.Mesh(geo, this.looks.gun.core), sh = new THREE.Mesh(geo, this.looks.gun.sheath);
      c.scale.set(0.045, 1, 0.045); sh.scale.set(0.15, 1, 0.15); g.add(c, sh);
      g.visible = false; scene.add(g); this.pool.push(g);
    }
  },
  // kind: 'gun' (a player's cannon) | 'em' (a player's electromagnetic pulse) | 'snipe' (a Sniper's rifle);
  // dmg defaults to the kind's
  // range: how far it flies (its kind's range if left out; G3: a squadmate Sniper's boosted rifle reaches further)
  // speed: how fast it flies (its kind's if left out; #42: the Long barrels' rounds fly faster)
  fire(from, dir, owner, kind = 'gun', dmg, range, speed) {
    const W = WEAPON[kind] || ROBOT_HITS[kind], foe = !!owner?.type && owner.state === 'glitched', spd = speed ?? W.speed;
    // (#123: a round from a robot a satellite links hits harder: linkHit)
    this.list.push({ p: from.clone(), v: dir.clone().multiplyScalar(spd), d: 0, owner, kind, foe, spd, range: range ?? W.range, dmg: (dmg ?? W.dmg) * linkHit(owner), look: WEAPON[kind] ? kind : foe ? 'foe' : 'ally' });
    if (owner?.human) owner.lastShot = { kind, from: [r3(from.x), r3(from.y), r3(from.z)], speed: spd, range: range ?? W.range, tick: Game.ticks };   // (#42: for the hooks)
    Two.shot(kind, from, dir, owner, spd, range ?? W.range);
    if (this.list.length > this.pool.length) this.list.shift();
  },
  tick(dt) {
    const p0 = new V3(), seg = new V3(), c = new V3(), q = new V3();
    const sweep = (x, y, z, R, t0) => {   // how far along the segment it passes within R of (x, y, z), or null
      c.set(x, y, z);
      const t = clamp(c.clone().sub(p0).dot(seg) / seg.lengthSq(), 0, 1);
      q.copy(p0).addScaledVector(seg, t);
      return q.distanceTo(c) < R && t < t0 ? t : null;
    };
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k];
      p0.copy(b.p); b.p.addScaledVector(b.v, dt); b.d += b.spd * dt;
      seg.subVectors(b.p, p0);
      if (b.kind === 'em' && Game.ticks % 2 === 0) Sparks.burst(b.p.x, b.p.y, b.p.z, 2, SPARK_ZAP, 3);   // the pulse crackles as it flies
      let hit = null, best = 2, at = null;
      if (b.ghost) { /* the friend's: only to see */ }
      else if (b.foe) {
        for (const m of Game.mechs) {
          if (m.state === 'down' || Two.shielded(m)) continue;   // a powered-down mech is left alone (#167 slice 8: and a fighting one)
          const t = sweep(m.pos.x, m.pos.y + MECH_HIT.y, m.pos.z, MECH_HIT.r, best);
          if (t != null) { best = t; hit = m; at = q.clone(); }
        }
        for (const r of Game.squad) {                  // #59: and a squadmate in the way takes the round
          if (r.state !== 'ally') continue;
          const T = ROBOT_TYPES[r.type], t = sweep(r.pos.x, r.pos.y + T.hitY, r.pos.z, T.hitR, best);
          if (t != null) { best = t; hit = r; at = q.clone(); }
        }
        if (hit) { const dealt = shotMech(hit, b, at); if (b.owner?.clone) cloneNote(b.owner, b.kind, dealt); this.list.splice(k, 1); continue; }   // (#121: a clone's)
      } else {
        for (const r of Game.robots) {
          if (r.state === 'ally' || r === b.owner) continue;   // shots pass squadmates
          const T = ROBOT_TYPES[r.type];
          if (T.balls) { for (const [x, y, z, R] of T.balls(r)) { const t = sweep(x, y, z, R, best); if (t != null) { best = t; hit = r; at = q.clone(); } } continue; }   // #141: the Centipede's hit shape
          const t = sweep(r.pos.x, r.pos.y + T.hitY, r.pos.z, T.hitR, best);
          if (t != null) { best = t; hit = r; at = q.clone(); }
        }
        const f = Two.foe(b.owner);                    // #167 slice 8: in a Battle, the friend's mech too
        if (f) { const t = sweep(f.pos.x, f.pos.y + MECH_HIT.y, f.pos.z, MECH_HIT.r, best); if (t != null) { best = t; hit = f; at = q.clone(); } }
        if (hit === f && f) { Two.strike(f, b.dmg, b.kind, b.v.x, b.v.z, at); this.list.splice(k, 1); continue; }
        if (hit) { hitRobot(hit, b.dmg, b.kind, b.v.x, b.v.z, at); this.list.splice(k, 1); continue; }
      }
      // anything else in the way: the first of the ground or a tree / rock along the segment
      const land = this.landing(p0, seg);
      if (land) {
        // a player's round wears down the tree, rock or fence it lands in (Props)
        if (land.o && b.owner?.human && !b.ghost) Props.hit(land.o.prop, b.dmg, b.kind, b.v.x, b.v.z);
        if (b.kind === 'em') { Sparks.burst(land.p.x, land.p.y + 0.3, land.p.z, 14, SPARK_ZAP, 5); Impacts.flash(land.p, 1.2); }   // a pulse fizzles out
        else Impacts.at(land.kind, land.p, b.v);
        this.list.splice(k, 1); continue;
      }
      if (b.d > b.range) this.list.splice(k, 1);
    }
  },
  // Where the segment p0 -> p0 + seg first meets the ground or an obstacle (null = clear)
  landing(p0, seg) {
    let best = null;
    const g0 = p0.y - groundH(p0.x, p0.z), g1 = p0.y + seg.y - groundH(p0.x + seg.x, p0.z + seg.z);
    if (g1 < 0) best = { t: g0 > 0 ? g0 / (g0 - g1) : 0, kind: 'ground' };
    const a = seg.x * seg.x + seg.z * seg.z;
    if (a > 1e-9) for (const o of obstacles) {
      // the segment against the obstacle's circle, then a height check where it enters
      const fx = p0.x - o.x, fz = p0.z - o.z, bq = fx * seg.x + fz * seg.z, cq = fx * fx + fz * fz - o.r * o.r;
      const disc = bq * bq - a * cq; if (disc < 0) continue;
      const t = cq < 0 ? 0 : (-bq - Math.sqrt(disc)) / a;
      if (t < 0 || t > 1 || (best && t >= best.t)) continue;
      const x = p0.x + seg.x * t, z = p0.z + seg.z * t;
      if (p0.y + seg.y * t < groundH(x, z) + o.h) best = { t, kind: o.kind, o };
    }
    return best && { kind: best.kind, p: p0.clone().addScaledVector(seg, best.t), o: best.o ?? null };
  },
  sync() {
    const dir = new V3();
    this.pool.forEach((g, k) => {
      const b = this.list[k];
      // the streak trails the head but never reaches back inside the barrel
      const len = b ? Math.min(TRACER.streak, b.d - TRACER.muzzle) : 0;
      g.visible = len > 0.2; if (!g.visible) return;
      const L = this.looks[b.look], em = b.kind === 'em'; g.children[0].material = L.core; g.children[1].material = L.sheath;
      // a pulse is a short fat streak (the crackling ball is drawn over it by Pulses)
      g.children[0].scale.set(em ? 0.14 : 0.045, 1, em ? 0.14 : 0.045); g.children[1].scale.set(em ? 0.42 : 0.15, 1, em ? 0.42 : 0.15);
      g.position.copy(b.p); g.quaternion.setFromUnitVectors(UP, dir.copy(b.v).normalize()); g.scale.set(1, em ? Math.min(len, 3.5) : len, 1);
    });
  },
};

// ===========================================================================
// Muzzle flash: a hot star at the barrel that fired, a forward flame tongue in
// two crossed planes, and a light pulse. Built into the player's mech and shown
// for MUZZLE.flash seconds after each round.
// ===========================================================================
const MUZZLE = { flash: 0.06, light: 45, recoil: 0.11, camKick: 0.32 };
const MuzzleFx = {
  tex() {
    if (this.star) return;
    const mk = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    // a round hot core with four short spikes
    this.star = mk((g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,220,140,0.9)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      g.fillStyle = 'rgba(255,240,200,0.85)';
      for (let a = 0; a < 4; a++) { g.save(); g.translate(32, 32); g.rotate(a * Math.PI / 2 + 0.4); g.beginPath(); g.moveTo(-3, 0); g.lineTo(0, -31); g.lineTo(3, 0); g.fill(); g.restore(); }
    });
    // a flame tongue: wide and white at the barrel (bottom), thin and orange at the tip (top)
    this.cone = mk((g) => {
      const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(0.45, 'rgba(255,190,90,0.8)'); gr.addColorStop(1, 'rgba(255,110,20,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(14, 64); g.quadraticCurveTo(26, 20, 32, 0); g.quadraticCurveTo(38, 20, 50, 64); g.fill();
    });
  },
  build(fore, bx, z = -3.3, y = 0) {   // (#42: at each arm set's own muzzle, z ahead and y up in the forearm)
    this.tex();
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false };
    const g = new THREE.Group(); g.position.set(bx, y, z); g.visible = false; fore.add(g);
    // the star skips the depth test: from the chase camera the arm itself hides the barrel's tip,
    // so the flash has to glow past the player's own shoulder to be seen at all
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.star, color: new THREE.Color(2.4, 1.9, 1.2), ...add, depthTest: false })); g.add(star);
    const cm = new THREE.MeshBasicMaterial({ map: this.cone, color: new THREE.Color(2.2, 1.6, 0.9), side: THREE.DoubleSide, ...add });
    const plane = new THREE.PlaneGeometry(0.75, 1.9); plane.translate(0, 0.95, 0); plane.rotateX(-Math.PI / 2);   // pokes out along -z
    const tongues = [0, Math.PI / 2].map((rz) => { const t = new THREE.Mesh(plane, cm); t.rotation.z = rz; g.add(t); return t; });
    return { g, star, tongues };
  },
  // f: 1 the instant a round leaves, 0 once the flash is over
  show(fx, f) {
    fx.g.visible = f > 0; if (!(f > 0)) return;
    const s = 0.6 + 0.6 * f;
    fx.star.scale.setScalar(2.2 * s); fx.star.material.rotation = Math.random() * Math.PI;
    fx.tongues.forEach((t) => t.scale.set(s, 0.7 + 0.6 * f, s));
    fx.g.rotation.z = Math.random() * Math.PI;
  },
};

// ===========================================================================
// Impacts: what a round leaves behind, pooled and stepped in tick() so a long
// burst never makes new objects. Sparks, a flash and steel flakes on a robot;
// dirt puffs and clods on the ground; chips off rocks and trees. Spent casings
// tumble out of the cannon, bounce, and shrink away.
// ===========================================================================
const Impacts = {
  CHIPS: 160, CASINGS: 48, PUFFS: 32, FLASHES: 16,
  ci: 0, ki: 0, pi: 0, fi: 0,
  init() {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const inst = (geo, mtl, n) => { const im = new THREE.InstancedMesh(geo, mtl, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let k = 0; k < n; k++) im.setMatrixAt(k, zero); im.frustumCulled = false; im.castShadow = true; scene.add(im); return im; };
    // chips: little flat-shaded shards, each with its own colour (dirt, stone, wood, steel)
    this.chipMesh = inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.1, flatShading: true }), this.CHIPS);
    this.chips = []; const white = new THREE.Color('#ffffff');
    for (let k = 0; k < this.CHIPS; k++) { this.chips.push({ t: 9, life: 1, p: new V3(), v: new V3(), r: new THREE.Euler(), w: new V3(), s: 0.1, rest: false }); this.chipMesh.setColorAt(k, white); }
    // casings: brass tubes
    this.caseMesh = inst(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 8), new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.9, roughness: 0.3 }), this.CASINGS);
    this.casings = [];
    for (let k = 0; k < this.CASINGS; k++) this.casings.push({ t: 9, life: 2.4, p: new V3(), v: new V3(), r: new THREE.Euler(), w: new V3(), rest: false });
    // puffs: soft dirt clouds (Dust's texture); flashes: brief hot blooms where a round lands
    this.puffs = []; this.flashes = [];
    for (let k = 0; k < this.PUFFS; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: Dust.tex, color: '#8a6a45', transparent: true, depthWrite: false, opacity: 0 }));
      sp.visible = false; scene.add(sp); this.puffs.push({ sp, t: 9, life: 0.8, p: new V3(), v: new V3(), k: 1 });
    }
    for (let k = 0; k < this.FLASHES; k++) {
      // no depth test: it's a flare of light on the plating, so a ram or a bumper can't swallow it
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: Sparks.tex, color: new THREE.Color(2.6, 1.9, 1.0), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.visible = false; scene.add(sp); this.flashes.push({ sp, t: 9, life: 0.07, p: new V3(), k: 1 });
    }
  },
  // kind: 'robot' | 'ground' | 'rock' | 'tree'; v is the round's velocity; r the robot it hit
  at(kind, p, v, r) {
    const L = Math.hypot(v.x, v.z) || 1, bx = -v.x / L, bz = -v.z / L;   // back toward the shooter
    if (kind === 'robot') {
      // p is the round's closest pass to the robot's middle; walk back out to its plating, on the shooter's side
      const T = ROBOT_TYPES[r.type], cx = p.x - r.pos.x, cz = p.z - r.pos.z, side = cx * bz - cz * bx;
      const out = Math.sqrt(Math.max(0, T.hitR * T.hitR - side * side)) * 0.95, back = out - (cx * bx + cz * bz);
      p = p.clone(); if (!T.balls) { p.x += bx * back; p.z += bz * back; }   // (#141: a ball of the Centipede's: p is on it already)
      Sparks.spray(p.x, p.y, p.z, 12, SPARK_HOT, 9, bx, bz);
      this.flash(p, 1.7);
      this.chip(p, 2, ['#c9ced8', '#3a4152'], 4, bx, bz, 0.08);
      return;
    }
    const k = loud(p);
    if (kind === 'ground') {
      this.puff(p, 3, 1.5); this.chip(p, 6, ['#6b4a2b', '#4f7d32', '#7d5a36'], 6, bx, bz, 0.14);
      if (k > 0) Sfx.dirt(k);
    } else if (kind === 'rock') {
      this.flash(p, 0.8); this.puff(p, 1, 0.6);
      this.chip(p, 6, ['#8a8f99', '#a3a39a', '#6c707a'], 6, bx, bz, 0.11);
      Sparks.spray(p.x, p.y, p.z, 4, SPARK_HOT, 6, bx, bz);
      if (k > 0) Sfx.chip(k);
    } else {
      this.chip(p, 6, ['#7a5232', '#a07444', '#c9a273'], 5, bx, bz, 0.1);
      if (k > 0) Sfx.chip(0.8 * k);
    }
  },
  chip(p, n, cols, speed, bx, bz, size) {
    const c = new THREE.Color();
    for (let j = 0; j < n; j++) {
      const i = this.ci = (this.ci + 1) % this.CHIPS, q = this.chips[i];
      q.p.copy(p); q.t = 0; q.rest = false; q.life = 0.7 + Math.random() * 0.6; q.s = size * (0.6 + Math.random() * 0.8);
      q.v.set(bx * speed * (0.3 + Math.random()) + (Math.random() - 0.5) * speed, speed * (0.4 + Math.random() * 0.8), bz * speed * (0.3 + Math.random()) + (Math.random() - 0.5) * speed);
      q.r.set(Math.random() * 6, Math.random() * 6, 0); q.w.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0);
      this.chipMesh.setColorAt(i, c.set(cols[j % cols.length]));
    }
    this.chipMesh.instanceColor.needsUpdate = true;
  },
  puff(p, n, k) {
    for (let j = 0; j < n; j++) {
      const q = this.puffs[this.pi = (this.pi + 1) % this.PUFFS];
      q.t = 0; q.k = k; q.life = 0.6 + Math.random() * 0.4;
      q.p.set(p.x + (Math.random() - 0.5) * 0.6, p.y + 0.5, p.z + (Math.random() - 0.5) * 0.6);   // up out of the grass
      q.v.set((Math.random() - 0.5) * 1.2, 1.2 + Math.random(), (Math.random() - 0.5) * 1.2);
    }
  },
  flash(p, k) { const q = this.flashes[this.fi = (this.fi + 1) % this.FLASHES]; q.t = 0; q.k = k; q.p.copy(p); },
  // a spent casing flicks out of the cannon's right side, up and back
  eject(from, rx, rz, fx, fz) {
    const q = this.casings[this.ki = (this.ki + 1) % this.CASINGS];
    q.t = 0; q.rest = false; q.life = 2 + Math.random() * 0.8;
    q.p.set(from.x + rx * 0.5 + fx * 1.4, from.y - 0.9, from.z + rz * 0.5 + fz * 1.4);
    const out = 3.5 + Math.random() * 2, back = -1 - Math.random() * 1.5;
    q.v.set(rx * out + fx * back, 4 + Math.random() * 2.5, rz * out + fz * back);
    q.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); q.w.set(8 + Math.random() * 14, (Math.random() - 0.5) * 10, 6 + Math.random() * 10);
  },
  // chips and casings: gravity, a bounce or two, then they settle
  fall(q, dt, bounce) {
    q.v.y -= 18 * dt; q.p.addScaledVector(q.v, dt);
    q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt;
    const gy = groundH(q.p.x, q.p.z) + 0.05;
    if (q.p.y < gy) {
      q.p.y = gy; q.v.y = Math.abs(q.v.y) * bounce; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.5);
      if (q.v.y < 0.6) { q.v.set(0, 0, 0); q.w.set(0, 0, 0); q.rest = true; }
    }
  },
  tick(dt) {
    for (const q of this.chips) if (q.t < q.life) { q.t += dt; if (!q.rest) this.fall(q, dt, 0.3); }
    for (const q of this.casings) if (q.t < q.life) { q.t += dt; if (!q.rest) this.fall(q, dt, 0.45); }
    for (const q of this.puffs) if (q.t < q.life) { q.t += dt; q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(Math.exp(-2 * dt)); }
    for (const q of this.flashes) if (q.t < q.life) q.t += dt;
  },
  sync() {
    const o = this.o || (this.o = new THREE.Object3D());
    const put = (im, q, k, s) => { o.position.copy(q.p); o.rotation.copy(q.r); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(k, o.matrix); };
    this.chips.forEach((q, k) => put(this.chipMesh, q, k, q.t < q.life ? q.s * Math.min(1, (q.life - q.t) * 4) : 0));   // shrink away at the end
    this.casings.forEach((q, k) => put(this.caseMesh, q, k, q.t < q.life ? Math.min(1, (q.life - q.t) * 2.5) : 0));
    this.chipMesh.instanceMatrix.needsUpdate = true; this.caseMesh.instanceMatrix.needsUpdate = true;
    for (const q of this.puffs) {
      const u = q.t / q.life; q.sp.visible = u < 1; if (u >= 1) continue;
      const sc = (0.7 + u * 2.2) * q.k; q.sp.position.copy(q.p); q.sp.scale.set(sc, sc * 0.8, 1); q.sp.material.opacity = 0.9 * (1 - u * u);
    }
    for (const q of this.flashes) {
      const u = q.t / q.life; q.sp.visible = u < 1; if (u >= 1) continue;
      const sc = q.k * (1 - 0.5 * u); q.sp.position.copy(q.p); q.sp.scale.set(sc, sc, 1); q.sp.material.opacity = 1 - u;
    }
  },
  live() {
    const n = (a) => a.filter((q) => q.t < q.life).length;
    return { chips: n(this.chips), casings: n(this.casings), puffs: n(this.puffs), flashes: n(this.flashes) };
  },
};

// ===========================================================================
// Pulses: the electromagnetic round's look. Each 'em' round in Bullets gets a
// ball of forked blue-white lightning that swaps its fork pattern, spin and size
// every frame (the crackle), over the short fat streak Bullets draws.
// ===========================================================================
const Pulses = {
  N: 10, list: [], tex: [],
  init() {
    for (let v = 0; v < 3; v++) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 60); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(160,220,255,.9)'); gr.addColorStop(0.5, 'rgba(60,140,255,.25)'); gr.addColorStop(1, 'rgba(40,90,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(220,245,255,.95)'; g.lineWidth = 3; g.lineJoin = 'round'; seed = 31 + v * 17;
      for (let a = 0; a < 6; a++) {      // forks of lightning out from the middle
        let x = 64, y = 64, ang = a / 6 * Math.PI * 2 + srange(-0.4, 0.4);
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 5; s++) { ang += srange(-0.8, 0.8); x += Math.cos(ang) * 11; y += Math.sin(ang) * 11; g.lineTo(x, y); }
        g.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.tex.push(t);
    }
    for (let k = 0; k < this.N; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex[0], color: new THREE.Color(0.7, 1.4, 3.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.visible = false; scene.add(sp); this.list.push(sp);
    }
  },
  sync() {
    const em = Bullets.list.filter((b) => b.kind === 'em');
    this.list.forEach((sp, k) => {
      const b = em[k]; sp.visible = !!b && b.d > 2; if (!sp.visible) return;
      sp.material.map = this.tex[Math.floor(Math.random() * 3)]; sp.material.rotation = Math.random() * Math.PI * 2;
      const s = 2.4 + Math.random() * 1.0; sp.scale.set(s, s, 1); sp.position.copy(b.p);
    });
  },
};

// ===========================================================================
// RailFx: a rail-gun shot's trace. A straight pink-white beam from the barrel
// to where the shot ended, that flares wide and fades over `life` seconds.
// ===========================================================================
const RailFx = {
  list: [], life: 0.45,
  init() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); geo.translate(0, 0.5, 0);   // a unit tube from y = 0 to 1
    for (let k = 0; k < 3; k++) {
      const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3, 3.8), toneMapped: false, transparent: true, depthWrite: false });
      const sheath = new THREE.MeshBasicMaterial({ color: new THREE.Color(...SPARK_RAIL), toneMapped: false, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
      const g = new THREE.Group(), c = new THREE.Mesh(geo, core), sh = new THREE.Mesh(geo, sheath); g.add(c, sh); g.visible = false; scene.add(g);
      this.list.push({ g, c, sh, t: 9 });
    }
  },
  fire(a, b) {
    Two.shot('railfx', a, b);
    const q = this.list.find((x) => x.t >= this.life) || this.list[0], d = new V3().subVectors(b, a), len = d.length();
    q.t = 0; q.g.position.copy(a); q.g.quaternion.setFromUnitVectors(UP, d.normalize()); q.len = len;
    // a crackle of sparks every few metres along the trace
    for (let s = 3; s < len; s += 4) { const p = a.clone().addScaledVector(d, s); Sparks.burst(p.x, p.y, p.z, 1, SPARK_RAIL, 2.5); }
  },
  tick(dt) { for (const q of this.list) if (q.t < this.life) q.t += dt; },
  sync() {
    for (const q of this.list) {
      const u = q.t / this.life; q.g.visible = u < 1; if (u >= 1) continue;
      q.g.scale.set(1, q.len, 1);
      q.c.scale.set(0.09 * (1 - u), 1, 0.09 * (1 - u)); q.c.material.opacity = 1 - u;
      const w = 0.25 + u * 0.9; q.sh.scale.set(w, 1, w); q.sh.material.opacity = 0.55 * (1 - u) * (1 - u);
    }
  },
  live() { return this.list.filter((q) => q.t < this.life).length; },
};

// ===========================================================================
// Combat: one attack path for every weapon. Players reach it through `input`
// (and __rb.fire); hits land in hitRobot / hurtMech.
// ===========================================================================
function startAttack(m, w) {
  const W = WEAPON[w]; if (!W || m.state === 'down') return false;   // a powered-down mech can't fire
  if (!Game.unlocked.has(w)) return false;                          // a locked weapon can't fire
  m.cool = W.cool; m.coolW = w;   // (#42: whose cooldown it is, for its recharge)
  if (w === 'gun') {
    shoot(m);
    // held fire comes in bursts: after `burst` rounds the cannon rests
    m.burstN = (m.burstN || 0) + 1;
    if (m.burstN >= W.burst) { m.cool = W.rest; m.burstN = 0; }
  }
  else if (w === 'em') emPulse(m);
  // the rail gun charges first (combatTick fires it), and rests after
  else if (w === 'rail') { m.charge = { t: 0 }; m.cool = W.charge + W.cool; if (!Game.manual) Sfx.railCharge(); }
  else { m.swing = { w, t: 0, struck: false }; if (!Game.manual) Sfx.swing(); }
  return true;
}
function combatTick(m, dt) {
  // G2 power cells: the cooldown runs down 10% faster a level
  m.cool = Math.max(0, m.cool - dt * rechargeOf(m, m.coolW));   // (G4: and the fusion core's 20%; #42: and the arm set's, for that weapon)
  m.flash = Math.max(0, (m.flash || 0) - dt);
  m.recoil = Math.max(0, (m.recoil || 0) - dt / MUZZLE.recoil);
  m.upT = Math.max(0, (m.upT || 0) - dt); if (!m.upT) m.upPitch = 0;   // (#123: the arm's swing up at a satellite eases off)
  // letting go mid-burst still owes that burst's share of the rest, so tapping isn't faster than holding
  if (!m.input.attack && m.burstN) { const G = WEAPON.gun; m.cool += G.rest * m.burstN / G.burst; m.burstN = 0; }
  const sw = m.swing;
  if (sw) {
    const W = WEAPON[sw.w]; sw.t += dt;
    if (!sw.struck && sw.t >= W.strike) { sw.struck = true; meleeStrike(m, sw.w); }
    if (sw.t >= W.dur) m.swing = null;
  }
  // the rail gun charging: pink sparks gather at the cannon's barrels, then it fires
  const ch = m.charge;
  if (ch) {
    ch.t += dt;
    if (Game.ticks % 3 === 0) { const g = gunPose(m), p = g.from.clone().addScaledVector(g.f, 3.4); Sparks.burst(p.x, p.y, p.z, 2, SPARK_RAIL, 1 + 3 * ch.t / WEAPON.rail.charge); }
    if (ch.t >= WEAPON.rail.charge) { m.charge = null; railShot(m); }
  }
  if (m.input.attack && m.cool <= 0 && !m.swing && !m.charge) startAttack(m, m.input.weapon);
}
// The cannon's shoulder, facing and side vectors (side: + right arm, - left arm). #42: y = how high (each arm set's sockets,
// m.shot: shotSock; the Cannon's are 2.4 out and 4.4 up, as ever)
function gunPose(m, side = m.shot?.gun ?? 2.4, y = m.shot?.y ?? 4.4) {
  const yaw = m.torsoYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const from = new V3(m.pos.x + rx * side + fx * 0.5, m.pos.y + y, m.pos.z + rz * side + fz * 0.5);
  return { from, f: new V3(fx, 0, fz), rx, rz, fx, fz, yaw };
}
// Where a shot from `from` goes: along the torso aim, locked onto a glitched robot close to
// it (within AIM_ASSIST and `range`): kids get to hit what they point at.
// #123: a high flyer (the satellite: ROBOT_TYPES[type].high) is weighed on its own: the lock goes up to it when nothing on the
// ground or at drone height is in the cone, or when the aim is tipped up (SATELLITE.lockPitch), so with one floating over its
// robots the lock onto them is as it was. m.lockHigh: the high one the last lock went to (null: none), for the cannon arm's aim
function aimDir(m, from, range, props = true) {
  const yaw = m.torsoYaw, cp = Math.cos(m.aimPitch), dir = new V3(-Math.sin(yaw) * cp, Math.sin(m.aimPitch), -Math.cos(yaw) * cp);
  let best = AIM_ASSIST, hb = AIM_ASSIST, high = null;
  for (const r of Game.robots) {
    if (r.state !== 'glitched' || r.under) continue;   // (#141: nothing locks on to the Centipede underground)
    const T = ROBOT_TYPES[r.type], c = new V3(r.pos.x, r.pos.y + T.hitY, r.pos.z);
    // #141: a long body (the Centipede's balls): the lock goes to the ball nearest the aim, so aiming at its tail hits its tail
    if (T.balls) { let bo = Infinity; for (const [x, y, z] of T.balls(r)) { const o = Math.abs(wrapAngle(Math.atan2(-(x - m.pos.x), -(z - m.pos.z)) - yaw)); if (o < bo) { bo = o; c.set(x, y, z); } } }
    const dx = c.x - m.pos.x, dz = c.z - m.pos.z;
    const off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw));
    if (T.high) { if (off < hb && Math.hypot(dx, dz) < range) { hb = off; high = c; m.lockHighId = r.id; } continue; }
    if (off < best && Math.hypot(dx, dz) < range) { best = off; dir.subVectors(c, from).normalize(); }
  }
  // #281: in a Battle, the friend's mech locks on as a robot does (its hull's middle, where its hits are taken: MECH_HIT). With
  // no lock the shot flies parallel to the torso aim from the arm, 2.4 m to the side, so a friend under the reticle was missed
  const f = Two.foe(m);
  if (f) {
    const c = new V3(f.pos.x, f.pos.y + MECH_HIT.y, f.pos.z), dx = c.x - m.pos.x, dz = c.z - m.pos.z, off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw));
    if (off < best && Math.hypot(dx, dz) < range) { best = off; dir.subVectors(c, from).normalize(); }
  }
  m.lockHigh = null;
  if (high && (best === AIM_ASSIST || m.aimPitch >= SATELLITE.lockPitch)) { best = hb; dir.subVectors(high, from).normalize(); m.lockHigh = m.lockHighId; }
  // no robot to lock onto: a tree, rock or fence straight ahead of the mech (under the reticle) gets
  // the shot instead, since the cannon sits off to one side and would fly past it (not the left-arm
  // electromagnet: it does nothing to a prop, so it keeps its line past one)
  if (best === AIM_ASSIST && props) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let near = Math.min(range, 30);                 // close by only: past that the shot goes where it's aimed
    for (const o of obstacles) {
      if (!o.prop) continue;
      const ox = o.x - m.pos.x, oz = o.z - m.pos.z, along = ox * fx + oz * fz;
      if (along <= 0 || along >= near || Math.abs(ox * fz - oz * fx) > o.r + 0.3) continue;
      near = along; dir.set(o.x, groundH(o.x, o.z) + Math.min(o.h * 0.6, 3.5), o.z).sub(from).normalize();
    }
  }
  return dir;
}
// The cannon sits on the right arm. The shot starts at the shoulder (so a
// point-blank shot still sweeps through a robot in its face).
// #42: from the arm set's barrel that fired (m.shot), as far (and its lock-on as far) and as fast as the arm set sends it
function shoot(m) {
  m.barrel = (m.barrel || 0) ^ 1;
  const S = m.shot ?? { gun: 2.4, spread: 0.2, y: 4.4 }, A = m.afx, range = A && A.gunRange !== 1 ? WEAPON.gun.range * A.gunRange : WEAPON.gun.range;
  const { from, rx, rz, fx, fz } = gunPose(m, S.gun + (m.barrel ? S.spread : -S.spread), S.y);
  const dir = aimDir(m, from, range);
  Bullets.fire(from, dir, m, 'gun', undefined, range, A && A.roundSpeed !== 1 ? WEAPON.gun.speed * A.roundSpeed : undefined);
  if (m.lockHigh != null) { m.upPitch = Math.min(1.2, Math.asin(clamp(dir.y, -1, 1))); m.upT = 0.45; }   // #123: the cannon arm swings up at it
  m.flash = MUZZLE.flash; m.recoil = 1;
  Impacts.eject(from, rx, rz, fx, fz);
  m.human?.rig.recoil(MUZZLE.camKick); m.human?.rig.kick(0.1);
  if (!Game.manual) Sfx.shot();
}
// The electromagnetic pulse leaves the left-arm pod: a crackling ball (Bullets 'em', drawn by Pulses)
function emPulse(m) {
  const { from } = gunPose(m, -(m.shot?.pod ?? 2.4), m.shot?.podY ?? 4.4), dir = aimDir(m, from, WEAPON.em.range, false);   // (#42: the arm set's 🧲 pod)
  Bullets.fire(from, dir, m, 'em');
  const p = from.clone().addScaledVector(dir, 2.4); Sparks.burst(p.x, p.y, p.z, 10, SPARK_ZAP, 4);
  m.human?.rig.kick(0.12);
  if (!Game.manual) Sfx.emPulse();
}
// Where a rail shot ends: marched a metre at a time (one long segment would only check the
// ground at its far end). A rock or a tree stops it; the ground only once the line is more
// than `skim` metres under it, so a shot down at a low robot skims the bumps of the meadow.
function railLanding(from, dir, range, skim = 1) {
  const p = from.clone(), step = dir.clone();
  for (let d = 0; d < range; d++) {
    const hit = Bullets.landing(p, step);
    if (hit && hit.kind !== 'ground') return hit;
    p.add(step);
    if (p.y < groundH(p.x, p.z) - skim) return { kind: 'ground', p: p.clone() };
  }
  return null;
}
// The rail gun: one straight line from the cannon. It passes through every robot along it
// (squadmates excepted) and stops at the ground, a rock or a tree, or at its range.
function railShot(m) {
  const W = WEAPON.rail, { from } = gunPose(m), dir = aimDir(m, from, W.range);
  const land = railLanding(from, dir, W.range);
  const end = land ? land.p : from.clone().addScaledVector(dir, W.range), len = from.distanceTo(end);
  const hits = [], c = new V3();
  for (const r of Game.robots) {
    if (r.state === 'ally') continue;
    const T = ROBOT_TYPES[r.type];
    if (T.balls) {   // #141: the Centipede's hit shape: where the line first passes one of its balls
      let first = null;
      for (const [x, y, z, R] of T.balls(r)) { c.set(x, y, z); const t = c.clone().sub(from).dot(dir); if (t < 0 || t > len) continue; const at = from.clone().addScaledVector(dir, t); if (at.distanceTo(c) <= R && (!first || t < first.t)) first = { r, t, at }; }
      if (first) hits.push(first);
      continue;
    }
    c.set(r.pos.x, r.pos.y + T.hitY, r.pos.z);
    const t = c.clone().sub(from).dot(dir);
    if (t < 0 || t > len) continue;
    const at = from.clone().addScaledVector(dir, t);
    if (at.distanceTo(c) > T.hitR) continue;
    hits.push({ r, t, at });
  }
  const f = Two.foe(m);   // #167 slice 8: in a Battle, the line passes through the friend's mech too
  if (f) { c.set(f.pos.x, f.pos.y + MECH_HIT.y, f.pos.z); const t = c.clone().sub(from).dot(dir), at = from.clone().addScaledVector(dir, t); if (t >= 0 && t <= len && at.distanceTo(c) <= MECH_HIT.r) Two.strike(f, W.dmg, 'rail', dir.x, dir.z, at); }
  hits.sort((a, b) => a.t - b.t);
  for (const q of hits) hitRobot(q.r, W.dmg, 'rail', dir.x, dir.z, q.at);
  if (land) Impacts.at(land.kind, land.p, dir);
  if (land?.o && m.human) Props.hit(land.o.prop, W.dmg, 'rail', dir.x, dir.z);   // the prop that stopped it takes the shot
  RailFx.fire(from.clone().addScaledVector(dir, 3.2), end);
  Game.lastRail = { hits: hits.map((q) => q.r.id), len: Math.round(len * 10) / 10, end: land ? land.kind : 'range' };
  if (m.human) m.lastShot = { kind: 'rail', from: [r3(from.x), r3(from.y), r3(from.z)], speed: null, range: W.range, tick: Game.ticks };   // (#42: for the hooks)
  m.flash = MUZZLE.flash * 2; m.recoil = 1;
  m.human?.rig.recoil(1); m.human?.rig.kick(0.6);
  if (!Game.manual) Sfx.rail();
}
function meleeStrike(m, w) {
  const W = WEAPON[w], face = w === 'kick' ? m.legHeading : m.torsoYaw;
  // G2 ram plate: the kick does 25% more a level (robots and props alike)
  const dmg = w === 'kick' ? kickDmg(m) : w === 'punch' ? punchDmg(m) : W.dmg;   // (B2: × the leg shape's kick; #42: × the arm set's punch)
  const push = w === 'punch' && m.afx && m.afx.punchPush !== 1 ? m.afx.punchPush : undefined;
  let any = false;
  for (const r of Game.robots) {
    if (r.state === 'ally') continue;
    const T = ROBOT_TYPES[r.type];
    if (T.balls) {   // #141: the Centipede: the ball of its hit shape nearest the mech, if one is in reach and the arc
      let best = null;
      for (const [x, y, z, R] of T.balls(r)) { const dx = x - m.pos.x, dz = z - m.pos.z, d = Math.hypot(dx, dz) || 1; if (d > MECH.radius + R + W.reach || Math.abs(wrapAngle(Math.atan2(-dx, -dz) - face)) > W.arc) continue; if (!best || d - R < best.e) best = { e: d - R, dx, dz, d, x, y, z, R }; }
      if (best) { hitRobot(r, dmg, w, best.dx, best.dz, new V3(best.x - best.dx / best.d * best.R, best.y, best.z - best.dz / best.d * best.R), push); any = true; }
      continue;
    }
    const dx = r.pos.x - m.pos.x, dz = r.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1;
    if (T.high && r.lift > SATELLITE.reach) continue;   // #123: a satellite up in the sky is out of a punch's or kick's reach
    if (d > MECH.radius + r.spec.radius + W.reach) continue;
    if (Math.abs(wrapAngle(Math.atan2(-dx, -dz) - face)) > W.arc) continue;
    const at = new V3(r.pos.x - dx / d * r.spec.radius, r.pos.y + T.hitY * (w === 'kick' ? 0.6 : 1.1), r.pos.z - dz / d * r.spec.radius);
    hitRobot(r, dmg, w, dx, dz, at, push); any = true;
  }
  const f = Two.foe(m);   // #167 slice 8: in a Battle, the friend's mech in reach and in the arc
  if (f) {
    const dx = f.pos.x - m.pos.x, dz = f.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1;
    const up = Axes.feet(f) - Axes.feet(m);   // #306: the friend high enough in a jump is clear of it
    if (d <= MECH.radius * 2 + W.reach && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - face)) <= W.arc && !(up >= BATTLE_CLEAR[w])) { Two.strike(f, dmg, w, dx, dz, new V3(f.pos.x - dx / d * MECH.radius, f.pos.y + MECH_HIT.y * (w === 'kick' ? 0.5 : 1), f.pos.z - dz / d * MECH.radius)); any = true; }
  }
  // and any tree, rock or fence within reach and in the arc (a prop counts once, however many circles it has)
  for (const p of Props.list) {
    if (p.broken) continue;
    for (const o of p.obs) {
      const dx = o.x - m.pos.x, dz = o.z - m.pos.z, d = Math.hypot(dx, dz) || 1;
      if (d - o.r > MECH.radius + W.reach) continue;
      if (Math.abs(wrapAngle(Math.atan2(-dx, -dz) - face)) > W.arc + Math.atan2(o.r, d)) continue;
      const at = new V3(o.x - dx / d * o.r, groundH(o.x, o.z) + Math.min(o.h * 0.6, w === 'kick' ? 1.2 : 3), o.z - dz / d * o.r);
      Impacts.at(o.kind, at, new V3(dx, 0, dz)); Impacts.flash(at, 1.2);
      if (!Game.manual) Sfx.whack(0.6);
      Props.hit(p, dmg, w, dx, dz); any = true;
      break;
    }
  }
  if (any) m.human?.rig.kick(w === 'kick' ? 0.8 : 0.5);
}
// A real hit from a weapon: counts it, knocks the robot back, throws sparks, then hurts it
// w is a WEAPON key, or a ROBOT_HITS key when a squadmate lands it ('snipe', 'stomp').
// An electromagnetic hit also loads shock; enough shock shuts the robot down (shockRobot).
// (#42: pushK × its knock-back: the Heavy fists' punch)
function hitRobot(r, dmg, w, dx, dz, at, pushK) {
  if (r.under) { centNote(r).immune++; return; }   // #141 (Q2 A): the Centipede underground can't be hit
  const W = WEAPON[w] || ROBOT_HITS[w], L = Math.hypot(dx, dz) || 1, round = w === 'gun' || w === 'snipe' || w === 'rail', P = (pushK ? W.push * pushK : W.push) * (ROBOT_TYPES[r.type].pushK ?? 1);   // (#122: a Knight is heavy)
  r.hits[w] = (r.hits[w] || 0) + 1;
  r.push.x += dx / L * P; r.push.z += dz / L * P;
  r.lastPush = P;   // (#42: for the hooks)
  dmg *= linkTake(r);   // #123: a satellite's shield takes a share of every hit (the 🧲's shock is untouched)
  // a round only warms the armour a little, so a burst can't wash out the glitch flicker
  r.hitFlash = round || w === 'em' ? Math.min(0.45, r.hitFlash + 0.2) : 1;
  const k = loud(r.pos);
  if (w === 'em') {
    Sparks.burst(at.x, at.y, at.z, 22, SPARK_ZAP, 7); Impacts.flash(at, 1.4);
    if (k > 0) Sfx.emHit(k);
    hurtRobot(r, dmg, w);
    shockRobot(r, W.shock);
    return;
  }
  if (round) Impacts.at('robot', at, new V3(dx, 0, dz), r);
  else Sparks.burst(at.x, at.y, at.z, 18, SPARK_HOT, 9);
  if (k > 0) (round ? Sfx.ping(k) : Sfx.whack(k));
  hurtRobot(r, dmg, w);
}
// r.harm: the damage it has taken since it last booted, by weapon (sets its faults when it goes down)
function hurtRobot(r, amount, w) {
  if (r.state === 'down') return false;
  if (r.net) { Two.hitPuppet(r, amount, w); return true; }   // #167 slice 7: the friend's page runs it
  if (r.under) { centNote(r).immune++; return false; }   // #141 (Q2 A): nor hurt
  if (r.state === 'ally') { hurtMech(r, amount, w); return true; }   // #59: a squadmate takes it in its damage areas
  const dealt = Math.min(Math.max(0, amount), r.health);
  r.health = Math.max(0, r.health - amount); r.lastHitBy = w;
  r.harm[w] = (r.harm[w] || 0) + dealt;
  r.ai.alert = ROBOT.alert;                     // a hit wakes a roaming robot
  if (r.health <= 0) powerDown(r);
  return true;
}
// Electromagnetic shock: loads up with each pulse and drains away (robotTick). At
// ROBOT.shockMax a glitched robot's electronics cut out and it powers down mostly intact.
function shockRobot(r, amount) {
  if (r.state !== 'glitched' || r.under) return false;   // (#141: nor shocked underground)
  if (r.net) { Two.hitPuppet(r, 0, 'em', amount); return true; }   // #167 slice 7
  r.shock = Math.min(ROBOT.shockMax, r.shock + amount * (ROBOT_TYPES[r.type].shockK ?? 1));   // (#122: a Knight's is a fraction)
  if (r.shock < ROBOT.shockMax) return false;
  powerDown(r, 'em');
  return true;
}
// A glitched Sniper's round reaches a player's mech (#59: or a squadmate): sparks off the plating, then the hit
function shotMech(m, b, at) {
  const L = Math.hypot(b.v.x, b.v.z) || 1, bx = -b.v.x / L, bz = -b.v.z / L;
  Sparks.spray(at.x, at.y, at.z, 14, SPARK_HOT, 9, bx, bz);
  Impacts.flash(at, 2);
  Impacts.chip(at, 3, ['#ff8a1f', '#2d3446'], 4, bx, bz, 0.1);
  const kb = m.fx?.push ?? 1;   // (B2: × the leg shape's knock-back)
  m.push.x -= bx * ROBOT_HITS[b.kind].push * kb; m.push.z -= bz * ROBOT_HITS[b.kind].push * kb;
  if (!Game.manual) Sfx.ping(1);
  return hurtMech(m, b.dmg, b.kind);
}
// A player's mech takes a hit. `how` (a HIT_AREAS key) shares the damage out over
// the areas it lands in: a plain hit hurts the hull, a ram the hull and the legs.
// A powered-down mech takes no more. At 0 it powers down.
// #59: a squadmate (m.type set) is hurt the same way, in the same areas, and flashes as it's hit; at 0 it powers
// down too (mateDown). Only a running squadmate ('ally') can be hurt here.
function hurtMech(m, amount, how = 'hit') {
  if (m.state === 'down' || (m.type && m.state !== 'ally')) return 0;
  if (!m.type && !Two.bhitting && Two.shielded(m)) { m.push.set(0, 0, 0); return 0; }   // #167 slice 8: a fighting mech takes only Battle hits
  if (m.peer) return Two.hurtPeer(m, amount, how);       // #167 slice 7: the friend's page takes it off their energy
  if (m.type) amount *= linkTake(m);                      // #123: a squadmate linked by your satellite: its shield
  // G4 shield emitter: the bubble takes the hit whole while it has hits left (ADV.shield a wave), then it's gone till the next wave
  if (m.shield > 0 && amount > 0) {
    m.shield--; m.blocked = (m.blocked || 0) + 1; m.shieldHit = 0.4;
    Sparks.burst(m.pos.x, m.pos.y + 4, m.pos.z, 28, SPARK_ZAP, 8);
    if (m.human) m.human.rig.kick(0.4);
    if (!Game.manual) { Sfx.tone(980, 0.12, 'triangle', 0.1, 1480); Sfx.noise(0.15, 0.08, 6000, 0, 2, 'highpass'); }
    return 0;
  }
  const dealt = Math.min(amount, m.health), split = Object.entries(HIT_AREAS[how] || HIT_AREAS.hit);
  let left = dealt;
  split.forEach(([a, w], i) => { const d = i === split.length - 1 ? left : Math.min(left, Math.round(dealt * w)); m.damage[a] += d; left -= d; });
  m.health = Math.max(0, m.health - dealt); m.hitsTaken++;
  if (m.human) { Game.hurtFlash = 1; m.human.rig.kick(1.2); }
  if (m.type) { m.hitFlash = 1; m.lastHitBy = how; m.harm[how] = (m.harm[how] || 0) + dealt; }   // (its harm sets the fix board's faults)
  if (how === 'rsmash' && !m.type && m.health > 0) razorLaunch(m);   // #355: Razor's smash throws a player's mech up
  if (m.health <= 0) (m.type ? mateDown(m) : powerDownMech(m));
  return dealt;
}
// #59: an enemy's hit on a squadmate's (or a mech's) head height, for its sparks
const bodyTop = (b) => b.pos.y + (b.type ? ROBOT_TYPES[b.type].hitY : 5);
// #59: a squadmate at 0 powers down where it stands (the same board a beaten robot leaves), and its rescue clock starts
function mateDown(r) {
  powerDown(r);
  r.downT = MATE_DOWN.time; r.mateDowns = (r.mateDowns || 0) + 1;
  Waves.check();
  if (r.saved) Squad.sync();                             // #58: saved down, so a reload now can't dodge its rescue clock
}
// #59: rescued. Its Quick Fix is done: back in its place in the squad with MATE_DOWN.rescue of its energy (mended across
// its damage areas), keeping its name, upgrades and gold
function rescueMate(r) {
  r.state = 'ally'; r.harm = {}; r.shock = 0; r.faults = null; r.beatenBy = null; r.board = null;
  healMech(r, Math.round(r.maxHealth * MATE_DOWN.rescue) - r.health, 'reboot');
  r.ai = { think: 0, mode: 'follow', slot: Game.squad.indexOf(r) };
  r.input.throttle = r.input.turn = 0; r.input.boost = false; r.input.attack = false;
  r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow;
  r.rescues = (r.rescues || 0) + 1;
  Sparks.burst(r.pos.x, r.pos.y + 3.5, r.pos.z, 50, SPARK_ZAP, 9);
  if (!Game.manual) Sfx.fixed();
  Waves.check();
  if (r.saved) Squad.sync();                             // #58: up again in the save
}
// #59: a squadmate is destroyed, gone for good: its rescue clock ran out (how 'time') or its parts were taken
// ('parts'). It leaves the squad and the meadow, the ones left close up their places, and Game.lost keeps a note.
// The only other way a squadmate leaves the squad is sendHome (sent home to make room: not destroyed, but gone too).
function destroyMate(r, how) {
  if (!Game.squad.includes(r)) return false;
  Game.lost.push({ id: r.id, uid: r.uid ?? null, saved: !!r.saved, name: r.name, type: r.type, how, wave: Game.wave, upgrades: { plating: r.upg?.plating || 0, job: r.upg?.job || 0 } });
  if (r.repairBy) cancelRepair(r.repairBy);
  Game.squad.splice(Game.squad.indexOf(r), 1);
  Game.squad.forEach((q, k) => { q.ai.slot = k; });
  // a player still being asked who goes home has room now: no one goes, and the new robot's wiring opens (as chooseHome)
  for (const h of Game.humans) {
    const rp = h.repair; if (rp?.kind !== 'home' || Game.squad.length >= REPAIR.squadMax) continue;
    rp.kind = 'fix'; rp.home = null; startBoard(rp.r);
    if (h.idx === 0) { FixUI.homeWarn = null; FixUI.openWires(rp.r); }
  }
  if (how === 'time') {
    Sparks.burst(r.pos.x, r.pos.y + 2.5, r.pos.z, 45, SPARK_HOT, 8);
    Impacts.chip(new V3(r.pos.x, r.pos.y + 2, r.pos.z), 10, [r.glowColor, '#2d3446'], 7, 0, 0, 0.25);
    removeRobot(r);
    if (!Game.manual) Sfx.salvage();
    Waves.check();
  }
  Squad.gone(r, how);                                    // #58: and out of the saved squad straight away, for good
  return true;
}
// Mend up to `amount` health from source `src` ('parts' | 'ally' | 'kit' | 'reboot').
// With an `area` only that area is mended; without one every damaged area is mended
// in proportion to its damage. Health never goes above max. Returns what it mended.
function healMech(m, amount, src, area) {
  let gave = Math.min(amount, m.maxHealth - m.health);
  if (area) gave = Math.min(gave, m.damage[area]);
  if (!(gave > 0)) return 0;
  if (area) m.damage[area] = Math.max(0, m.damage[area] - gave);
  else {
    const tot = AREAS.reduce((t, a) => t + m.damage[a], 0);
    if (tot > 0) for (const a of AREAS) m.damage[a] = Math.max(0, m.damage[a] - gave * m.damage[a] / tot);
  }
  m.health = Math.min(m.maxHealth, m.health + gave);
  const h = m.human; if (h) { h.heals[src] += gave; h.healPop[src] += gave; }
  return gave;
}
// what one part mends on mech m (G2: the wiring harness adds UPGRADE.mend a level)
const mendPer = (m) => HEAL.part + UPGRADE.mend * (m?.upg?.wiring || 0);
// The areas with damage worth a part (a sliver left by a squadmate's mending isn't), while health has room for it
// (B2: after a leg swap a smaller shape can be at full health with damage still in the areas; it's mended on a bigger one)
const hurtIn = (m, a) => m.damage[a] >= 0.5 && m.maxHealth - m.health >= 0.5;
const partFor = (area) => Object.keys(PARTS).find((id) => PARTS[id].fixes === area);
// 0 hearts: the mech powers down like a robot. Its lights go out, its controls do
// nothing, any repair it was doing is dropped and glitched robots leave it be.
// At 0 the areas hold exactly max: damage a leg swap or a child switch (#68) carried past max is let go here, or the
// reboot would mend only part of it and the next swap or switch would read the rest as lost health.
function powerDownMech(m) {
  let over = AREAS.reduce((t, k) => t + m.damage[k], 0) - m.maxHealth;
  for (const k of AREAS) { const cut = Math.min(m.damage[k], Math.max(0, over)); m.damage[k] -= cut; over -= cut; }
  m.state = 'down'; m.downT = PLAYER.downTime; m.downs++;
  m.input.throttle = m.input.turn = 0; m.input.attack = false; m.swing = null; m.burstN = 0; m.charge = null;
  const h = m.human;
  if (h) { cancelRepair(h); if (h.idx === 0 && FixUI.mode) FixUI.close(); }
  Sparks.burst(m.pos.x, m.pos.y + 5, m.pos.z, 50, SPARK_HOT, 10);
  if (!Game.manual) Sfx.powerDown(1);
}
function rebootMech(m) {
  m.state = 'up'; m.reboots++; m.downT = 0;
  healMech(m, Math.round(m.maxHealth * PLAYER.rebootHealth) - m.health, 'reboot');
  if (Game.world && m.human?.checkpoint) World.cpBack(m.human);   // #255: in the world, back at the last checkpoint reached
  if (m.human) m.human.rig.yaw = m.torsoYaw;    // the aim picks up where the torso is
  Sparks.burst(m.pos.x, m.pos.y + 5, m.pos.z, 40, SPARK_ZAP, 9);
  if (!Game.manual) Sfx.reboot(1);
}
// #167 slice 8: a Battle round is over: the mech reboots with full energy, at its last checkpoint if it has reached one, else
// where it stands (down or not: both mechs reboot). Nothing is saved.
function battleReboot(m) {
  const was = m.state === 'down';
  m.state = 'up'; m.downT = 0; if (was) m.reboots++;
  healMech(m, m.maxHealth - m.health, 'reboot');
  if (Game.world && m.human?.checkpoint) World.cpBack(m.human);
  if (m.human) m.human.rig.yaw = m.torsoYaw;
  Sparks.burst(m.pos.x, m.pos.y + 5, m.pos.z, 40, SPARK_ZAP, 9);
  if (!Game.manual) Sfx.reboot(1);
}
// Self-repair: spend parts from the bag on the player's own mech. Each part mends up
// to HEAL.part in the area its `fixes` names (G2: UPGRADE.mend more a wiring-harness level).
// Every check runs before anything changes, so a refusal leaves health and the bag as they were.
// #59: with `mate`, the same parts mend that squadmate's areas instead (the player does the mending, so the mech's
// wiring harness counts). A powered-down squadmate needs its Quick Fix (a rescue) first: refused here.
function repairSelf(h, picks, mate) {
  const me = h?.mech; if (!me) return { ok: false, why: 'no player' };
  if (me.state === 'down') return { ok: false, why: 'powered down' };
  if (mate !== undefined && !Game.squad.includes(mate)) return { ok: false, why: 'not in squad' };
  if (mate && mate.state !== 'ally') return { ok: false, why: 'mate powered down' };
  const m = mate || me;
  if (!Array.isArray(picks) || !picks.length) return { ok: false, why: 'pick a part' };
  const need = { ...m.damage }, left = { ...Game.bag }, mend = {}, per = mendPer(me);
  let room = m.maxHealth - m.health;   // (B2: no part is spent past full health, which a leg swap can leave short of the areas)
  for (const id of picks) {
    const P = PARTS[id];
    if (!P) return { ok: false, why: 'no such part', part: id };
    if (!(left[id] > 0)) return { ok: false, why: 'not in bag', part: id };
    if (!P.fixes) return { ok: false, why: 'fixes nothing', part: id };
    if (!(need[P.fixes] >= 0.5) || !(room >= 0.5)) return { ok: false, why: 'not damaged', part: id, area: P.fixes };
    const amt = Math.min(per, need[P.fixes], room);
    need[P.fixes] -= amt; room -= amt; left[id]--; mend[P.fixes] = (mend[P.fixes] || 0) + amt;
  }
  for (const id of picks) { Game.bag[id]--; if (!Game.bag[id]) delete Game.bag[id]; }
  let mended = 0;
  for (const [a, amt] of Object.entries(mend)) mended += healMech(m, amt, 'parts', a);
  Sparks.burst(m.pos.x, bodyTop(m), m.pos.z, 30, SPARK_MEND, 7);
  if (!Game.manual) Sfx.mendParts();
  if (m.saved) Squad.sync();                             // #58: a squadbot's mending saved
  return { ok: true, used: picks.slice(), mended: Math.round(mended * 1000) / 1000 };
}
