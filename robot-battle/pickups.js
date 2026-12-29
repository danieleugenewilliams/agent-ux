'use strict';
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

