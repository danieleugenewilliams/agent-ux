'use strict';
// ===========================================================================
// The meadow: rolling ground, wind-blown grass, rocks and trees
// ===========================================================================
// #167: the ground under a spot: the meadow's in waves, the endless world's (World.h) in the world
function groundH(x, z) { return Game.world ? World.h(x, z) : meadowH(x, z); }
// #167: how far from the middle anything may go: the meadow's rim in waves, no rim in the endless world
const rimR = () => Game.world ? Infinity : WORLD_R;
function meadowH(x, z) {
  const r = Math.hypot(x, z);
  const hills = 0.9 * Math.sin(x * 0.045) * Math.cos(z * 0.038) + 0.45 * Math.sin(x * 0.11 + z * 0.07) + 0.3 * Math.cos(z * 0.13 - x * 0.05);
  const rim = r > 90 ? Math.min(1, Math.pow((r - 90) / 35, 2)) * 12 : 0;   // the meadow rises into hills at the edge
  return hills * 0.8 + rim;
}
// { x, z, r, h, kind, prop } circles the mech can't walk through ('tree' | 'rock' | 'fence'); prop is
// the smashable it belongs to (Props). Smashing one takes its circles out of here.
const obstacles = [];

function makeSky() {
  const geo = new THREE.SphereGeometry(500, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#3f8cff') }, mid: { value: new THREE.Color('#9fd4ff') }, bot: { value: new THREE.Color('#e8f6ff') } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vp; void main(){ float h = normalize(vp).y; vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bot, min(1.0, -h * 4.0)); gl_FragColor = vec4(c, 1.0); }',
  });
  const sky = new THREE.Mesh(geo, m); sky.renderOrder = -1; scene.add(sky); return sky;
}

const Meadow = {
  time: { value: 0 },
  build() {
    this.sky = makeSky();
    const hemi = new THREE.HemisphereLight('#dff1ff', '#5d8a3a', 1.25); scene.add(hemi); this.hemi = hemi;   // (#167 slice 6: kept, so a cave can darken it)
    const sun = new THREE.DirectionalLight('#fff3d6', 2.6);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 160;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    scene.add(sun); scene.add(sun.target); this.sun = sun;

    // Ground
    const g = new THREE.PlaneGeometry(260, 260, 160, 160); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = [];
    const cA = new THREE.Color('#5fae3c'), cB = new THREE.Color('#86c94a'), cC = new THREE.Color('#7a6a3c'), tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = groundH(x, z); p.setY(i, y);
      const n = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.cos(z * 0.17) * 2);
      tmp.copy(cA).lerp(cB, n); if (y > 4) tmp.lerp(cC, clamp((y - 4) / 8, 0, 0.6));
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    ground.receiveShadow = true; scene.add(ground); this.ground = ground;   // (#167: kept, so the endless world can put the meadow away)

    this.buildGrass();
    this.buildFlowers();
    seed = 4242;
    for (let i = 0; i < 70; i++) { const [x, z] = this.spot(30, 108); this.addTree(x, z, srange(0.8, 1.35)); }
    for (let i = 0; i < 55; i++) { const [x, z] = this.spot(26, 105); this.addRock(x, z, srange(0.6, 2.4)); }
    for (let i = 0; i < 14; i++) { const a = srange(0, Math.PI * 2), r = srange(8, 24); this.addRock(Math.cos(a) * r, Math.sin(a) * r, srange(0.25, 0.5), true); }
  },
  // A random spot in a ring, away from the spawn clearing and other obstacles
  spot(r0, r1) {
    for (let t = 0; t < 40; t++) {
      const a = srange(0, Math.PI * 2), r = Math.sqrt(srange(r0 * r0, r1 * r1));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 4)) return [x, z];
    }
    return [srange(-r1, r1), srange(-r1, r1)];
  },
  buildGrass() {
    const blade = new THREE.BufferGeometry();
    // a tapered, slightly bent blade: 5 verts
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, 0, 0, 0.07, 0, 0, -0.045, 0.45, 0.03, 0.045, 0.45, 0.03, 0, 0.9, 0.1], 3));
    blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]); blade.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    const time = this.time;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ip = instanceMatrix[3];
        float w = sin(uTime * 1.6 + ip.x * 0.18 + ip.z * 0.12) * 0.5 + sin(uTime * 3.1 + ip.x * 0.7) * 0.15;
        transformed.x += w * position.y * position.y * 0.35;
        transformed.z += w * position.y * position.y * 0.18;`);
    };
    const N = 45000;
    const im = new THREE.InstancedMesh(blade, m, N);
    const o = new THREE.Object3D(), c = new THREE.Color();
    seed = 99;
    for (let i = 0; i < N; i++) {
      const a = srange(0, Math.PI * 2), r = Math.sqrt(srand()) * 100;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      o.position.set(x, groundH(x, z) - 0.02, z); o.rotation.set(0, srange(0, Math.PI), 0);
      const s = srange(0.6, 1.5); o.scale.set(s, s * srange(0.8, 1.4), s); o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      c.setHSL(srange(0.22, 0.3), srange(0.5, 0.7), srange(0.3, 0.45)); im.setColorAt(i, c);
    }
    im.frustumCulled = false; scene.add(im); this.grass = im;
  },
  buildFlowers() {
    const geo = new THREE.IcosahedronGeometry(0.12, 0);
    const N = 900, im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), N);
    const o = new THREE.Object3D(), c = new THREE.Color(), hues = ['#ffffff', '#ffd83d', '#ff5fa2', '#9f7bff', '#ff8a1f'];
    seed = 7;
    for (let i = 0; i < N; i++) {
      const a = srange(0, Math.PI * 2), r = Math.sqrt(srand()) * 95, x = Math.cos(a) * r, z = Math.sin(a) * r;
      o.position.set(x, groundH(x, z) + srange(0.35, 0.6), z); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, c.set(hues[Math.floor(srand() * hues.length)]));
    }
    scene.add(im); this.flowers = im;
  },
  // A tree: a stump, and on a pivot at the stump's top the rest of the trunk and the leaves, which
  // topple over when it's smashed (Props). The same random draws as ever, so the meadow doesn't move.
  addTree(x, z, s) {
    const t = new THREE.Group(); t.position.set(x, groundH(x, z) - 0.2, z);
    const bark = mat('#7a5232', { roughness: 0.9, metalness: 0 });
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.544 * s, 0.6 * s, 1.0 * s, 7), bark); stump.position.y = 0.5 * s; stump.castShadow = true; t.add(stump);
    const top = new THREE.Group(); top.position.y = 1.0 * s; t.add(top);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.544 * s, 3.5 * s, 7), bark); trunk.position.y = 1.75 * s; trunk.castShadow = true; top.add(trunk);
    const greens = ['#2f8f3a', '#3fa548', '#4db84f'];
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry((2.6 - k * 0.55) * s, 1), mat(greens[k], { roughness: 0.85, metalness: 0, flatShading: true }));
      f.position.set(srange(-0.4, 0.4) * s, (3.6 + k * 1.5) * s, srange(-0.4, 0.4) * s); f.rotation.set(srand(), srand(), srand());
      f.castShadow = true; top.add(f);
    }
    scene.add(t); Props.add('tree', x, z, [{ x, z, r: 0.8 * s, h: 5 }], { root: t, top, s });
  },
  addRock(x, z, s, small = false) {
    const geo = new THREE.DodecahedronGeometry(1, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.78 + 0.35 * Math.abs(Math.sin(p.getX(i) * 3.1 + p.getY(i) * 5.3 + p.getZ(i) * 2.7 + x)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const r = new THREE.Mesh(geo, mat(srand() < 0.5 ? '#8a8f99' : '#a3a39a', { roughness: 0.95, metalness: 0, flatShading: true }));
    r.scale.setScalar(s); r.rotation.y = srange(0, 6); r.position.set(x, groundH(x, z) + s * 0.25, z);
    r.castShadow = true; r.receiveShadow = true; scene.add(r);
    if (small) (this.pebbles ||= []).push(r);
    if (!small) Props.add('rock', x, z, [{ x, z, r: s * 0.95, h: s * 1.1 }], { root: r, s, col: r.material.color.getStyle() });
  },
  // Fences: straight runs of FENCE.len-metre sections, each its own smashable (two posts and two
  // rails, blocking as two circles), so smashing one opens a gap. Built after the trees, rocks and
  // kits on their own seed, so nothing that was already in the meadow moves; a section that would
  // land on something is left out. Runs: [angle, distance from the middle, sections, twist].
  buildFences() {
    seed = 2468;
    const runs = [[-0.75, 34, 4, 0.2], [0.9, 48, 5, -0.3], [2.4, 40, 4, 0.4], [-2.2, 58, 5, 0.1], [1.9, 76, 4, -0.2], [-1.35, 82, 3, 0.5], [0.15, 66, 4, 0.3]];
    for (const [a, d, n, tw] of runs) {
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d, yaw = a + Math.PI / 2 + tw;   // across the radius, give or take
      const ux = Math.cos(yaw), uz = Math.sin(yaw);
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * FENCE.len, x = cx + ux * o, z = cz + uz * o;
        // clear if nothing sits on the section's own line (a tree right beside it is fine)
        const off = (px, pz) => { const t = clamp((px - x) * ux + (pz - z) * uz, -FENCE.len / 2, FENCE.len / 2); return Math.hypot(px - x - ux * t, pz - z - uz * t); };
        const free = obstacles.every((q) => q.kind === 'fence' || off(q.x, q.z) > q.r + 0.6) && Kits.list.every((k) => off(k.x, k.z) > 2.5);
        if (free) this.addFence(x, z, ux, uz);
      }
    }
  },
  addFence(x, z, ux, uz) {
    const g = new THREE.Group(), L = FENCE.len, post = mat('#8a5a32', { roughness: 0.9, metalness: 0 }), rail = mat('#c08a52', { roughness: 0.85, metalness: 0 });
    g.position.set(x, groundH(x, z), z); g.rotation.order = 'YXZ'; g.rotation.y = Math.atan2(-uz, ux);   // local x runs along the fence (and a shake leans it about that)
    const posts = [], rails = [];
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(FENCE.geo.post, post); p.position.set(s * (L / 2 - 0.2), 0.85, 0); p.rotation.y = srange(-0.2, 0.2); p.castShadow = true; g.add(p); posts.push(p);
    }
    for (const y of [0.7, 1.3]) { const r = new THREE.Mesh(FENCE.geo.rail, rail); r.position.set(0, y, FENCE.railZ); r.rotation.z = srange(-0.03, 0.03); r.castShadow = true; g.add(r); rails.push(r); }
    scene.add(g);
    const c = (k) => ({ x: x + ux * k, z: z + uz * k, r: 1.05, h: 1.7 });
    Props.add('fence', x, z, [c(-1), c(1)], { root: g, posts, rails, foot: { ux, uz, ...FENCE.foot } });
  },
};
const FENCE = { len: 4, railZ: 0.14, geo: { post: new THREE.BoxGeometry(0.24, 1.7, 0.24), rail: new THREE.BoxGeometry(3.9, 0.2, 0.09) } };
// #46: a section's real footprint, from the parts above, for a jump (walking still meets its two 1.05 m circles):
// half its length along the run, and how far it reaches either side of its line (n0 behind, n1 in front, where the
// rails sit). A post's half-width is taken at its 0.2 rad twist, so it's about 0.3 m deep
FENCE.foot = (() => { const P = FENCE.geo.post.parameters, R = FENCE.geo.rail.parameters, ph = P.depth / 2 * (Math.cos(0.2) + Math.sin(0.2));
  return { half: Math.max(FENCE.len / 2 - 0.2 + ph, R.width / 2), n0: -ph, n1: Math.max(ph, FENCE.railZ + R.depth / 2) }; })();

// ===========================================================================
// Props: everything in the meadow that can be smashed (trees, big rocks, fence
// sections). hit() wears one down; at 0 it breaks for good: its circles leave
// `obstacles`, a tree topples over (Props.tick, so it's simulated and testable),
// a rock crumbles to rubble, a fence's posts snap and its rails drop.
// ===========================================================================
const Props = {
  list: [], nextId: 1,
  add(kind, x, z, circles, look) {
    const p = { id: this.nextId++, kind, x, z, hp: PROP[kind].hp, maxHp: PROP[kind].hp, broken: false, by: null, hits: 0, obs: [], wob: 0, fall: null, ...look };
    for (const c of circles) { const o = { ...c, kind, prop: p }; p.obs.push(o); obstacles.push(o); }
    this.list.push(p);
    return p;
  },
  // p takes `dmg` from weapon w ('walk' = a mech leaning on it) travelling along (dx, dz).
  // Returns true if that broke it.
  hit(p, dmg, w, dx, dz) {
    if (!p || p.broken) return false;
    const d = dmg * (PROP.weapon[w] ?? 1); if (!(d > 0)) return false;
    p.hp = Math.max(0, p.hp - d); p.hits++; p.wob = Math.min(1, p.wob + (w === 'walk' ? 0.08 : 0.5));
    if (p.hp > 0) return false;
    this.smash(p, w, dx, dz);
    return true;
  },
  smash(p, w, dx, dz) {
    p.broken = true; p.by = w; p.hp = 0;
    if (Game.world && p.wkey) { if (Two.quiet) World.broken.add(p.wkey); else { World.smashed(p.wkey); Two.did('smash', { k: p.wkey, x: r2(dx), z: r2(dz) }); } }   // #198: a world prop: kept in a saved child's record, never back
    for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
    const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, y = groundH(p.x, p.z), at = new V3(p.x, y + 1.2, p.z), k = loud(at);
    if (p.kind === 'tree') {
      // it tips over away from whatever hit it
      p.fall = { t: 0, axis: new V3(uz, 0, -ux), landed: false };
      Impacts.chip(new V3(p.x, y + 1.1 * p.s, p.z), 14, ['#7a5232', '#a07444', '#c9a273'], 7, -ux, -uz, 0.16);
      Impacts.chip(new V3(p.x, y + 4.5 * p.s, p.z), 18, ['#2f8f3a', '#3fa548', '#4db84f'], 5, ux, uz, 0.2);
      if (k > 0) Sfx.crack(k);
    } else if (p.kind === 'rock') {
      // the rock crumbles into a ring of rubble that a mech walks over
      p.root.visible = false;
      const g = new THREE.Group(), m = mat(p.col, { roughness: 0.95, metalness: 0, flatShading: true });
      Props.rubble = Props.rubble || new THREE.DodecahedronGeometry(1, 0);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + Math.random() * 0.6, d = p.s * (0.35 + Math.random() * 0.6), s = p.s * (0.22 + Math.random() * 0.18);
        const c = new THREE.Mesh(Props.rubble, m); c.scale.set(s, s * 0.6, s); c.rotation.set(Math.random() * 3, Math.random() * 3, 0);
        const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d; c.position.set(cx, groundH(cx, cz) + s * 0.3, cz); c.castShadow = true; c.receiveShadow = true; g.add(c);
      }
      scene.add(g); p.debris = g;
      Impacts.chip(at, 22, ['#8a8f99', '#a3a39a', '#6c707a'], 8, -ux, -uz, 0.2); Impacts.puff(at, 6, 2.2);
      Sparks.spray(at.x, at.y, at.z, 10, SPARK_HOT, 7, -ux, -uz);
      if (k > 0) Sfx.crumble(k);
    } else {
      // the posts snap to splintered stubs and the rails drop flat into the grass
      for (const q of p.posts) { q.scale.y = 0.35; q.position.y = 0.3; q.rotation.set(Math.random() * 0.5 - 0.25, q.rotation.y, Math.random() * 0.5 - 0.25); }
      p.rails.forEach((q, i) => { q.position.set((Math.random() - 0.5) * 0.8, 0.12 + i * 0.1, 0.6 + i * 0.9); q.rotation.set(Math.PI / 2 * 0.15, (Math.random() - 0.5) * 0.7, 0); });
      Impacts.chip(at, 18, ['#8a5a32', '#c08a52', '#e0b07a'], 7, ux, uz, 0.15); Impacts.puff(at, 3, 1.4);
      if (k > 0) Sfx.splinter(k);
    }
  },
  // the simulated part: a toppling tree's fall, and the shake of a prop being hit
  tick(dt) {
    for (const p of this.list) {
      p.wob = Math.max(0, p.wob - dt * 3);
      const f = p.fall; if (!f || f.landed) continue;
      f.t += dt;
      if (f.t >= 1.1) {
        f.landed = true;
        const k = loud(p); if (k > 0) Sfx.thud(0.8 * k);
        const ax = f.axis, lx = p.x - ax.z * 5 * p.s, lz = p.z + ax.x * 5 * p.s;    // where the leaves land
        Impacts.puff(new V3(lx, groundH(lx, lz), lz), 6, 2.4);
        for (const h of Game.humans) if (Math.hypot(h.mech.pos.x - p.x, h.mech.pos.z - p.z) < 25) h.rig.kick(0.5);
      }
    }
  },
  // the drawn part: the fall's angle (eases in, like falling) and the shake
  sync() {
    for (const p of this.list) {
      if (p.kind === 'tree') {
        if (p.fall) p.top.quaternion.setFromAxisAngle(p.fall.axis, 1.45 * Math.min(1, (p.fall.t / 1.1) ** 2));
        else p.top.rotation.set(Math.sin(Game.ticks * 0.9) * p.wob * 0.06, 0, Math.cos(Game.ticks * 1.1) * p.wob * 0.06);
      } else if (p.kind === 'fence' && !p.broken) p.root.rotation.x = Math.sin(Game.ticks * 1.3) * p.wob * 0.08;
    }
  },
};
// A player's mech leaning on props as it walks (from mechTick): damage by how fast it's pushing in
function pushProps(m, touched, dt) {
  const fx = -Math.sin(m.legHeading), fz = -Math.cos(m.legHeading);
  for (const [o, dx, dz, d] of touched) {
    const into = -(fx * m.speed * dx + fz * m.speed * dz) / d;     // speed toward the obstacle
    if (into < PROP.walkMin) continue;
    if (Props.hit(o.prop, PROP[o.kind].walk * into / MECH.topSpeed * dt * (m.fx?.walkDamage ?? 1), 'walk', -dx, -dz)) m.human?.rig.kick(o.kind === 'fence' ? 0.4 : 0.8);
  }
}
// #46: a player's jump and a smashable its body is within walking reach of (from mechTick, once a tick per smashable,
// so both circles of a fence get the same answer). Heights are the mech's own: its feet are J.y above the ground
// under it (the soles sit at m.pos.y standing) and the jump tops out at its own peak, so other legs with other jumps
// follow the same rule. The object's top is its height above the ground under it. In the air what counts is the
// object's real footprint (footGap: a fence section's posts and rails, not its blocking circles) against the
// mech's centre; on the ground it's walking reach, as ever.
//   null    as walking into it: on the ground and not passed, or a jump whose peak can't get the feet over its top
//   'air'   in a jump that can clear it, not over it yet: no push and no damage, but not passed either. Landing still
//           inside its walking reach crushes it (mechTick)
//   'over'  passed whole: the feet were above its top over its footprint (kept in m.over until the mech is clear of
//           its walking reach), and in the air now
//   'held'  passed whole and on the ground now: never closer than before this tick's step, walking damage if pushing in
//   'stomp' the jump comes down into its footprint with the feet below its top: crushed
//   'bump'  the jump rises into its footprint with the feet below its top: held where it was and hit as walking
function jumpPass(m, J, gy, p) {
  const passed = !!m.over?.has(p);
  if (!J) return passed ? 'held' : null;
  const top = groundH(p.x, p.z) + p.obs[0].h, peak = J.v > 0 ? J.y + J.v * J.v / (2 * UPGRADE.gravity) : J.peak;
  if (gy + peak < top) return null;
  if (footGap(p, m.pos.x, m.pos.z) > 0) return passed ? 'over' : 'air';
  if (gy + J.y >= top) { (m.over ||= new Set()).add(p); return 'over'; }
  return J.v < 0 ? 'stomp' : 'bump';
}
// #71: what the Spider's feet may not stand in, near mech m (centre within reach + its radius): every blocking circle in
// obstacles (a tree, rock, fence circle; top = its height over the ground under its prop, as jumpPass reads it: a fence
// section is built level at its middle's height), every robot on the ground (its radius,
// no top; not a flier or one mid-hop), every other mech. SPIDER_FOOT: r, a margin round the foot's own outline (footPrint:
// its pad, its claw, and on a 🐏 foot the ram plate and spikes) and its sole (how far under the foot's middle it stands)
const SPIDER_FOOT = { r: 0.05, sole: 0.3, clear: 0.05 };   // (clear: a foot it places stands at least this far off)
function footBlockers(m, reach = Infinity) {
  const B = [], x = m.pos.x, z = m.pos.z, near = (q, r) => Math.hypot(q.x - x, q.z - z) - r < reach;
  for (const o of obstacles) if (near(o, o.r)) { const p = o.prop || o; B.push({ x: o.x, z: o.z, r: o.r, top: groundH(p.x, p.z) + o.h, kind: o.kind, id: o.prop?.id ?? null }); }
  // (#121: r !== m, a Spider clone's own body isn't in its way)
  for (const r of Game.robots) if (r !== m && !r.air && !ROBOT_TYPES[r.type].flies && near(r.pos, r.spec.radius)) B.push({ x: r.pos.x, z: r.pos.z, r: r.spec.radius, top: Infinity, kind: 'robot', id: r.id });
  for (const q of Game.mechs) if (q !== m && near(q.pos, MECH.radius)) B.push({ x: q.pos.x, z: q.pos.z, r: MECH.radius, top: Infinity, kind: 'mech', id: null });
  return B;
}
// #71 review: each Spider foot's outline on the ground, read off the model (every piece in the foot: the pad, the claw that
// reaches 0.8 m ahead, and on a 🐏 foot its plate and spikes), as [x, z] round the foot's middle in its own (level) frame:
// the outermost of its pieces' points (a hull, thinned to a few corners: what's cut off is under 2 cm, inside SPIDER_FOOT.r).
// Made again whenever the upgrade pieces are (md.up)
function footPrint(md) {
  if (md.footPrintOf === md.up && md.legs[0]?.print) return;
  const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), v = new V3();
  for (const L of md.legs) {
    L.foot.updateWorldMatrix(true, true); inv.copy(L.foot.matrixWorld).invert();
    const pts = [];
    L.foot.traverse((o) => {
      if (!o.isMesh) return;
      const P = o.geometry.attributes.position; rel.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(rel); pts.push([v.x, v.z]); }
    });
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
    for (const p of pts) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const H = [...lo.slice(0, -1), ...hi.slice(0, -1)];
    for (;;) {   // drop the corner that sticks out least, while that's under 2 cm
      let k = -1, least = 0.02;
      if (H.length > 3) H.forEach((p, i) => { const a = H[(i + H.length - 1) % H.length], b = H[(i + 1) % H.length], d = cross(a, b, p) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); if (Math.abs(d) < least) { least = Math.abs(d); k = i; } });
      if (k < 0) break; H.splice(k, 1);
    }
    L.print = H;
  }
  md.footPrintOf = md.up;
}
// foot L's outline as world offsets from its middle, with the mech facing yaw (the foot is kept level: it faces as the body)
function footOffsets(L, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const O = (L.print || [[0, 0]]).map(([x, z]) => [x * c + z * s, -x * s + z * c]);
  O.ext = Math.max(...O.map(([x, z]) => Math.hypot(x, z)));   // (how far it reaches from the middle: a blocker further off than that is skipped)
  return O;
}
// how far a foot at p (its middle, world; O = its outline's offsets, footOffsets: a convex polygon, or one point) is clear of
// blockers B (m; 0 or less = inside one): its outline's edge to the nearest circle whose top is above its sole
function footGapOf(p, B, O = [[0, 0]]) {
  let g = Infinity;
  for (const b of B) {
    if (p.y - SPIDER_FOOT.sole >= b.top) continue;
    const x = b.x - p.x, z = b.z - p.z; if (Math.hypot(x, z) - (O.ext ?? 0) - b.r - SPIDER_FOOT.r >= g) continue;
    let d = Infinity, inside = O.length > 2;
    for (let i = 0; i < O.length; i++) {
      const [ax, az] = O[i], [bx, bz] = O[(i + 1) % O.length], ex = bx - ax, ez = bz - az, ll = ex * ex + ez * ez;
      const t = ll ? clamp(((x - ax) * ex + (z - az) * ez) / ll, 0, 1) : 0;
      d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
      if (ex * (z - az) - ez * (x - ax) < 0) inside = false;   // (the hull runs anticlockwise in x, z: inside is to the left of every edge)
    }
    g = Math.min(g, (inside ? -d : d) - b.r - SPIDER_FOOT.r);
  }
  return g;
}
// how far (x, z) is outside smashable p's real footprint (0 = over it): a fence section's box, else its circles
function footGap(p, x, z) {
  const F = p.foot;
  if (!F) return Math.min(...p.obs.map((o) => Math.hypot(x - o.x, z - o.z) - o.r));
  const dx = x - p.x, dz = z - p.z, a = Math.abs(dx * F.ux + dz * F.uz) - F.half, n = -dx * F.uz + dz * F.ux;
  return Math.hypot(Math.max(0, a), n < F.n0 ? F.n0 - n : n > F.n1 ? n - F.n1 : 0);
}

