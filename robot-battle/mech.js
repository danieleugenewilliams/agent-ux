'use strict';
// ===========================================================================
// The mech, built from parts: legs, torso, arms, cockpit
// ===========================================================================
const PAINT = { armour: '#ff8a1f', trim: '#ffd83d', frame: '#2d3446', dark: '#1a1f2c', glow: '#3ff0ff' };
function rbox(w, h, d, r, color, opts) { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat(color, opts)); m.castShadow = true; m.receiveShadow = true; return m; }
function cyl(rt, rb, h, color, opts, seg = 16) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, opts)); m.castShadow = true; return m; }
function ball(r, color, opts) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat(color, opts)); m.castShadow = true; return m; }
function capsule(r, len, color, opts) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat(color, opts)); m.castShadow = true; return m; }

// ---------------------------------------------------------------------------
// #42 (B3): the torso pieces. Each builds its torso into the torso group (on the turret ring, which swings to the aim) and
// returns { ringGlow, chest, back, cockpit, canopy, sock }. Every torso supplies the same sockets (sock), in the torso's own
// frame (x right, y up, z back; s = which side, the left one mirrored):
//   mount     the two shoulder mounts [x, y, z] (the arms hang from s × x)
//   cockpit / canopy   the pilot sits in the cockpit (setPilot) and the canopy lights in the pilot's colour; ringGlow too
//   badge     the back portrait badge's place [x, y, z];  decal  G3's two decal spots { x (s ×), y, z, size }
//   chest / flank      🛡️ plates { at, rx, size };  cell  🔋 the back cells' row { y, z, gap };  cable  🔌 the shoulder loops
//   jet       G4's jets { at, fy (the flame's y) };  core  G4's fusion core { at, ring (its ring's z) }
//   tram / backCable   B1's tier-4 extras: the hydraulic ram each side { at, rz } and the back's cable bundle (an offset)
// The back plate, stacks and vents carry userData.core (B1's core section), every other mesh is the torso's.
// ---------------------------------------------------------------------------
function turretRing(torso, paint, metal, r, gr) {
  const ring = cyl(r, r, 0.4, paint.dark, metal, 24); ring.position.y = -0.4; torso.add(ring);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.06, 8, 40), glowMat(paint.glow, 2)); ringGlow.rotation.x = Math.PI / 2; ringGlow.position.y = -0.4; torso.add(ringGlow);
  return ringGlow;
}
// (a stack each side, the core's, with a glowing vent on top: E = { x, y, z, h, r0, r1 } the stack, { vr, vy, vz } the vent)
function exhausts(torso, paint, metal, E) {
  for (const s of [-1, 1]) {
    const stack = cyl(E.r0, E.r1, E.h, paint.dark, metal, 12); stack.position.set(s * E.x, E.y, E.z); stack.rotation.x = 0.15; torso.add(stack);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(E.vr, E.vr, 0.05, 12), glowMat('#ff6a2a', 2.2)); vent.position.set(s * E.x, E.vy, E.vz); torso.add(vent);
    stack.userData.core = 'stack'; vent.userData.core = 'vent';
  }
}
function cockpitPod(torso, paint, metal, at, sc) {   // the cowl and its bubble canopy (the pilot sits inside, setPilot)
  const cockpit = new THREE.Group(); cockpit.position.set(...at); torso.add(cockpit);
  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat(paint.frame, metal));
  cowl.scale.set(...sc); cowl.castShadow = true; cockpit.add(cowl);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 16, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.2, Math.PI * 0.35),
    new THREE.MeshStandardMaterial({ color: '#0b2f3a', emissive: paint.glow, emissiveIntensity: 1.6, roughness: 0.1, metalness: 0.6 }));
  canopy.rotation.y = Math.PI; canopy.scale.set(1.15, 0.85, 1.25); canopy.position.y = 0.05; cockpit.add(canopy);
  return { cockpit, canopy };
}
function antennaOn(torso, x, y, z, ty) {   // (ty: the glowing tip's height)
  const antenna = cyl(0.03, 0.05, 1.4, '#c9ced8', { metalness: 0.9 }, 6); antenna.position.set(x, y, z); torso.add(antenna);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), glowMat('#ff3f6a', 3)); tip.position.set(x, ty, z); torso.add(tip);
}
const TORSO_KITS = {
  // 🟠 today's dome, as it always was (the same meshes, in the same order, at the same places)
  standard: {
    sock: { mount: [2.25, 1.0, -0.1], badge: [0, 0.95, 1.72], decal: { x: 1.0, y: 0.95, z: 1.725, size: 0.68 },
      chest: { at: [0, 0.3, -1.66], rx: -0.25, size: [2.2, 0.9, 0.3] }, flank: { at: [2.05, 0.65, 0.1], size: [0.26, 1.1, 1.7] },
      cell: { y: 2.1, z: 1.1, gap: 0.42 }, cable: { x: 1.45, y: 1.2, z: 0.5 }, jet: { at: [0.75, -0.2, 1.85], fy: -1.35 },
      core: { at: [0, 0.95, -1.78], ring: -1.74 }, tram: { at: [1.7, 0.4, -0.9], rz: 0.35 }, backCable: [0, 0, 0] },   // (#43: the ram on the dome's side; it stood 0.36 m off it)
    build(torso, paint, metal) {
      const ringGlow = turretRing(torso, paint, metal, 1.05, 1.08);
      const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat(paint.armour, { roughness: 0.45, metalness: 0.25 }));
      hull.scale.set(2.0, 1.25, 1.65); hull.position.y = 0.75; hull.castShadow = true; torso.add(hull);
      const chest = rbox(2.6, 1.3, 0.7, 0.3, paint.trim); chest.position.set(0, 0.35, -1.25); chest.rotation.x = -0.25; torso.add(chest);
      const back = rbox(2.8, 1.6, 1.1, 0.35, paint.frame, metal); back.position.set(0, 0.9, 1.15); torso.add(back);
      back.userData.core = 'back';   // B1: the back plate, stacks and vents are the core section (not the torso's)
      exhausts(torso, paint, metal, { x: 0.8, y: 1.9, z: 1.45, h: 1.6, r0: 0.22, r1: 0.28, vr: 0.16, vy: 2.7, vz: 1.57 });
      // Cockpit: a bubble canopy at the front with a glowing visor
      const { cockpit, canopy } = cockpitPod(torso, paint, metal, [0, 1.35, -1.0], [1.15, 0.8, 1.2]);
      antennaOn(torso, 0.9, 2.4, 0.9, 3.1);
      return { ringGlow, chest, back, cockpit, canopy, sock: this.sock };
    },
  },
  // 📦 boxy and armoured: a heavy box hull with bolted side armour, a wide chest plate, the shoulders set wide
  brute: {
    sock: { mount: [2.6, 1.1, -0.1], badge: [0, 1.0, 2.02], decal: { x: 1.05, y: 1.0, z: 2.025, size: 0.68 },
      chest: { at: [0, 0.45, -1.95], rx: -0.12, size: [2.4, 0.8, 0.3] }, flank: { at: [2.12, 0.75, 0.1], size: [0.26, 1.2, 1.9] },
      cell: { y: 2.3, z: 1.3, gap: 0.42 }, cable: { x: 1.75, y: 1.55, z: 0.5 }, jet: { at: [0.8, -0.1, 2.2], fy: -1.25 },
      core: { at: [0, 0.45, -2.08], ring: -2.04 }, tram: { at: [1.95, 0.3, -1.45], rz: 0.35 }, backCable: [0, 0.25, 0.3] },
    build(torso, paint, metal) {
      const ringGlow = turretRing(torso, paint, metal, 1.25, 1.28);
      const hull = rbox(3.5, 2.1, 3.0, 0.32, paint.armour); hull.position.y = 0.85; torso.add(hull);
      for (const s of [-1, 1]) { const side = rbox(0.35, 1.6, 2.4, 0.12, paint.armour); side.position.set(s * 1.85, 0.75, 0.1); torso.add(side); }
      const chest = rbox(2.8, 1.1, 0.6, 0.25, paint.trim); chest.position.set(0, 0.45, -1.55); chest.rotation.x = -0.12; torso.add(chest);
      const back = rbox(3.0, 1.7, 0.9, 0.3, paint.frame, metal); back.position.set(0, 1.0, 1.55); torso.add(back);
      back.userData.core = 'back';
      for (const s of [-1, 1]) { const bolt = rbox(0.5, 0.5, 0.2, 0.08, paint.trim); bolt.position.set(s * 1.0, 1.55, -1.52); torso.add(bolt); }   // rivet blocks above the chest
      exhausts(torso, paint, metal, { x: 1.0, y: 2.15, z: 1.75, h: 1.6, r0: 0.24, r1: 0.3, vr: 0.18, vy: 2.95, vz: 1.87 });
      const { cockpit, canopy } = cockpitPod(torso, paint, metal, [0, 1.92, -0.8], [1.2, 0.7, 1.15]);
      antennaOn(torso, 1.2, 2.9, 0.9, 3.6);
      return { ringGlow, chest, back, cockpit, canopy, sock: this.sock };
    },
  },
  // 🔺 sleek, like a drone: a low wedge hull to a point at the front, a ducted rotor each side at the back, a low canopy
  wedge: {
    sock: { mount: [2.1, 0.75, 0.1], badge: [0, 0.85, 1.77], decal: { x: 0.92, y: 0.85, z: 1.775, size: 0.5 },
      chest: { at: [0, 1.32, -1.25], rx: -1.45, size: [1.3, 1.0, 0.2] }, flank: { at: [1.6, 0.7, 0.4], size: [0.22, 0.7, 1.4] },
      cell: { y: 1.85, z: 1.45, gap: 0.36 }, cable: { x: 1.3, y: 1.0, z: 0.6 }, jet: { at: [0.65, 0.1, 1.95], fy: -1.05 },
      core: { at: [0, 1.5, -1.15], ring: -1.11 }, tram: { at: [1.25, 0.3, -0.5], rz: 0.35 }, backCable: [0, -0.1, 0] },   // (#43: the ram against the wedge's side; it stood 6 cm off)
    build(torso, paint, metal) {
      const ringGlow = turretRing(torso, paint, metal, 0.95, 0.98);
      const sh = new THREE.Shape(); sh.moveTo(0, 2.3); sh.lineTo(1.7, -0.9); sh.lineTo(1.2, -1.4); sh.lineTo(-1.2, -1.4); sh.lineTo(-1.7, -0.9); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2 }); geo.rotateX(-Math.PI / 2);
      const hull = new THREE.Mesh(geo, mat(paint.armour, { roughness: 0.45, metalness: 0.25 })); hull.position.y = 0.3; hull.castShadow = true; torso.add(hull);
      const chest = rbox(0.9, 0.3, 1.8, 0.12, paint.trim); chest.position.set(0, 1.2, -0.75); torso.add(chest);   // the spine stripe up the nose
      const back = rbox(2.4, 1.3, 0.6, 0.22, paint.frame, metal); back.position.set(0, 0.85, 1.45); torso.add(back);
      back.userData.core = 'back';
      for (const s of [-1, 1]) {   // a ducted rotor each side at the back
        const duct = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 24), mat(paint.dark, metal)); duct.rotation.x = Math.PI / 2; duct.position.set(s * 1.55, 0.9, 1.0); duct.castShadow = true; torso.add(duct);
        for (const a of [0, Math.PI / 2]) { const blade = rbox(1.0, 0.05, 0.16, 0.02, paint.trim); blade.position.set(s * 1.55, 0.9, 1.0); blade.rotation.y = a + 0.4; torso.add(blade); }
      }
      exhausts(torso, paint, metal, { x: 0.55, y: 1.6, z: 1.6, h: 1.0, r0: 0.18, r1: 0.23, vr: 0.13, vy: 2.1, vz: 1.68 });
      const { cockpit, canopy } = cockpitPod(torso, paint, metal, [0, 1.02, -0.45], [0.95, 0.6, 1.35]);
      antennaOn(torso, 0.7, 1.9, 1.0, 2.6);
      return { ringGlow, chest, back, cockpit, canopy, sock: this.sock };
    },
  },
};
// #42: the arm pieces. Each builds one arm into its shoulder (s = -1 the left, 1 the right) and returns { arm (pitches with
// the aim), fore (recoils and punches), flashes, muzzles, muzzleLight, pod }. Every arm set supplies the same sockets (sock):
//   the right arm's gun muzzles, their flashes and the muzzle light (the rail gun's charge glow uses it too); the left arm's
//   🧲 pod (and it's the arm that punches)
//   plate     🛡️ the shoulder plate { at (x is s ×), size };  decal  G3's spot on top of the shoulder { x, y, z, size }
//   cable     B1's tier-4 cable bundle down the arm [x (s ×), y, z]
//   ram       #71: 🐏 the ram plate on the outside of each forearm (in fore, so it punches and recoils with it): x = how far out
//             (s ×) by side [left, right], since the 🧲 pod and the gun housing differ; y, z its middle
//   recoil    how far the cannon arm kicks back (z) and up (pitch) on a round;  punch  how far the punch throws (pitch, reach)
//   gun / pod where its rounds start: the cannon's two barrels (side ± spread, out from the middle), the rail gun (side), the
//             🧲 pod (side, on the left), each y m over the feet, 0.5 m ahead of the middle (shotSock: moved with the torso's
//             shoulder mounts). The Cannon's are main's numbers: on the shoulder's line, so a point-blank shot still sweeps
const ARM_KITS = {
  // 🔫 today's twin cannon (right) and rocket pod (left), as they always were
  standard: {
    sock: { plate: { at: [0.25, 0.78, 0], size: [1.25, 0.3, 1.5] }, decal: { x: 0.2, y: 0.97, z: 0, size: 0.82 }, cable: [0.3, 0, 0],
      ram: { x: [0.69, 0.59], y: 0, z: -0.75 },
      recoil: { z: 0.55, pitch: 0.09 }, punch: { pitch: 1.45, reach: 0.9 }, gun: { side: 2.4, spread: 0.2, y: 4.4 }, pod: { side: 2.4, y: 4.4 } },
    build(shoulder, s, paint, metal) {
      const out = { flashes: [], muzzles: [], muzzleLight: null, pod: null };
      const joint = ball(0.7, paint.dark, metal); shoulder.add(joint);
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(paint.armour));
      pauldron.scale.set(1.1, 0.75, 1.25); pauldron.position.set(s * 0.2, 0.2, 0); pauldron.castShadow = true; shoulder.add(pauldron);
      const arm = out.arm = new THREE.Group(); arm.position.set(s * 0.35, -0.55, 0); shoulder.add(arm);
      const upper = capsule(0.32, 0.8, paint.frame, metal); upper.position.y = -0.4; arm.add(upper);
      const fore = out.fore = new THREE.Group(); fore.position.y = -1.0; arm.add(fore);
      fore.add(ball(0.38, paint.dark, metal));
      if (s > 0) {
        const housing = rbox(0.9, 0.9, 2.2, 0.25, paint.armour); housing.position.z = -0.8; fore.add(housing);
        for (const bx of [-0.2, 0.2]) {
          const barrel = cyl(0.13, 0.15, 1.6, '#3a4152', { metalness: 0.8, roughness: 0.3 }, 12); barrel.rotation.x = Math.PI / 2; barrel.position.set(bx, 0, -2.4); fore.add(barrel);
          const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 16), glowMat(paint.glow, 2.4)); muzzle.position.set(bx, 0, -3.2); fore.add(muzzle);
          out.flashes.push(MuzzleFx.build(fore, bx)); out.muzzles.push(muzzle);
        }
        // the flash's light: always in the scene at zero, so a shot never changes the light count
        out.muzzleLight = new THREE.PointLight('#ffc070', 0, 13, 2); out.muzzleLight.position.set(0, 0.2, -3.8); fore.add(out.muzzleLight);
      } else {
        const podBox = out.pod = rbox(1.1, 1.0, 1.9, 0.28, paint.armour); podBox.position.z = -0.7; fore.add(podBox);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12), glowMat('#ffd83d', 1.8));
          tube.rotation.x = Math.PI / 2; tube.position.set(-0.24 + c * 0.48, -0.2 + r * 0.4, -1.66); fore.add(tube);
        }
      }
      return out;
    },
  },
  // 🤜 big hydraulic arms: a heavy fist on each, a piston up each upper arm; the cannon rides on the right fist, the 🧲 pod
  // on the left
  fists: {
    sock: { plate: { at: [0.3, 1.0, 0], size: [1.45, 0.3, 1.7] }, decal: { x: 0.25, y: 1.19, z: 0, size: 0.9 }, cable: [0.42, 0, 0],
      ram: { x: [0.81, 0.81], y: -0.1, z: -0.95 },
      recoil: { z: 0.35, pitch: 0.06 }, punch: { pitch: 1.45, reach: 1.1 }, gun: { side: 2.7, spread: 0.25, y: 5.08 }, pod: { side: 2.7, y: 5.15 } },
    build(shoulder, s, paint, metal) {
      const out = { flashes: [], muzzles: [], muzzleLight: null, pod: null };
      const joint = ball(0.82, paint.dark, metal); shoulder.add(joint);
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(paint.armour));
      pauldron.scale.set(1.15, 0.8, 1.25); pauldron.position.set(s * 0.25, 0.25, 0); pauldron.castShadow = true; shoulder.add(pauldron);
      const arm = out.arm = new THREE.Group(); arm.position.set(s * 0.45, -0.6, 0); shoulder.add(arm);
      const upper = capsule(0.42, 0.8, paint.frame, metal); upper.position.y = -0.45; arm.add(upper);
      const piston = cyl(0.1, 0.1, 1.1, '#c9ced8', { metalness: 0.9, roughness: 0.2 }); piston.position.set(0, -0.5, 0.42); arm.add(piston);   // the hydraulic ram
      const fore = out.fore = new THREE.Group(); fore.position.y = -1.1; arm.add(fore);
      fore.add(ball(0.48, paint.dark, metal));
      const fist = rbox(1.35, 1.25, 1.5, 0.3, paint.armour); fist.position.z = -0.95; fore.add(fist);
      const knuckles = rbox(1.4, 0.4, 0.45, 0.15, paint.trim); knuckles.position.set(0, 0.25, -1.75); fore.add(knuckles);
      if (s > 0) {
        for (const bx of [-0.25, 0.25]) {
          const barrel = cyl(0.12, 0.14, 1.4, '#3a4152', { metalness: 0.8, roughness: 0.3 }, 12); barrel.rotation.x = Math.PI / 2; barrel.position.set(bx, 0.78, -1.3); fore.add(barrel);
          const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 16), glowMat(paint.glow, 2.4)); muzzle.position.set(bx, 0.78, -2.0); fore.add(muzzle);
          out.flashes.push(MuzzleFx.build(fore, bx, -2.1, 0.78)); out.muzzles.push(muzzle);
        }
        out.muzzleLight = new THREE.PointLight('#ffc070', 0, 13, 2); out.muzzleLight.position.set(0, 0.95, -2.6); fore.add(out.muzzleLight);
      } else {
        const podBox = out.pod = rbox(0.95, 0.55, 1.0, 0.18, paint.armour); podBox.position.set(0, 0.85, -0.9); fore.add(podBox);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12), glowMat('#ffd83d', 1.8));
          tube.rotation.x = Math.PI / 2; tube.position.set(-0.22 + c * 0.44, 0.73 + r * 0.25, -1.42); fore.add(tube);
        }
      }
      return out;
    },
  },
  // 🎯 long barrels, like the Sniper: slim arms, a long twin barrel with a scope on top on the right, a long 🧲 emitter on
  // the left
  barrels: {
    sock: { plate: { at: [0.2, 0.66, 0], size: [1.1, 0.26, 1.4] }, decal: { x: 0.18, y: 0.83, z: 0, size: 0.72 }, cable: [0.25, 0, 0],
      ram: { x: [0.61, 0.51], y: 0, z: -0.9 },
      recoil: { z: 0.75, pitch: 0.12 }, punch: { pitch: 1.45, reach: 0.8 }, gun: { side: 2.55, spread: 0.17, y: 4.5 }, pod: { side: 2.55, y: 4.5 } },
    build(shoulder, s, paint, metal) {
      const out = { flashes: [], muzzles: [], muzzleLight: null, pod: null };
      const joint = ball(0.62, paint.dark, metal); shoulder.add(joint);
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(paint.armour));
      pauldron.scale.set(1.05, 0.7, 1.2); pauldron.position.set(s * 0.18, 0.18, 0); pauldron.castShadow = true; shoulder.add(pauldron);
      const arm = out.arm = new THREE.Group(); arm.position.set(s * 0.3, -0.5, 0); shoulder.add(arm);
      const upper = capsule(0.28, 0.85, paint.frame, metal); upper.position.y = -0.42; arm.add(upper);
      const fore = out.fore = new THREE.Group(); fore.position.y = -1.0; arm.add(fore);
      fore.add(ball(0.34, paint.dark, metal));
      if (s > 0) {
        const housing = rbox(0.75, 0.75, 2.4, 0.22, paint.armour); housing.position.z = -0.9; fore.add(housing);
        const scope = cyl(0.16, 0.16, 1.4, paint.trim, metal, 14); scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.58, -1.2); fore.add(scope);
        for (const bx of [-0.17, 0.17]) {
          const barrel = cyl(0.1, 0.12, 3.0, '#3a4152', { metalness: 0.8, roughness: 0.3 }, 12); barrel.rotation.x = Math.PI / 2; barrel.position.set(bx, 0, -3.3); fore.add(barrel);
          const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 16), glowMat(paint.glow, 2.4)); muzzle.position.set(bx, 0, -4.8); fore.add(muzzle);
          out.flashes.push(MuzzleFx.build(fore, bx, -4.9)); out.muzzles.push(muzzle);
        }
        out.muzzleLight = new THREE.PointLight('#ffc070', 0, 13, 2); out.muzzleLight.position.set(0, 0.2, -5.4); fore.add(out.muzzleLight);
      } else {
        const podBox = out.pod = rbox(0.95, 0.9, 2.3, 0.25, paint.armour); podBox.position.z = -0.95; fore.add(podBox);
        for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12), glowMat('#ffd83d', 1.8));
          tube.rotation.x = Math.PI / 2; tube.position.set(-0.21 + c * 0.42, -0.18 + r * 0.36, -2.12); fore.add(tube);
        }
      }
      return out;
    },
  },
};
// #42: where player m's rounds start for torso tid and arm set aid: the arm set's sockets (its gun and pod), moved out and up
// as far as the torso's shoulder mounts are from the Dome's (so the Dome and Cannon are main's numbers exactly)
function shotSock(tid, aid) {
  const T = (TORSO_KITS[tid] || TORSO_KITS.standard).sock, A = (ARM_KITS[aid] || ARM_KITS.standard).sock, D = TORSO_KITS.standard.sock.mount;
  const dx = T.mount[0] - D[0], dy = T.mount[1] - D[1];
  return { gun: dx ? A.gun.side + dx : A.gun.side, spread: A.gun.spread, y: dy ? A.gun.y + dy : A.gun.y, pod: dx ? A.pod.side + dx : A.pod.side, podY: dy ? A.pod.y + dy : A.pod.y, fwd: 0.5 };
}

// B2: the mech is built from designed pieces that plug together: a leg piece (LEG_KITS, by shape) hangs from the
// pelvis, the torso sits on the turret ring above it, and the arms hang from the torso. The pelvis (hub, hip bar,
// skirt) is the same on every shape, at the same height, so the torso, arms, camera, hit heights and the jump's
// feet-clear rule (#46, worked from the simulated jump, not the model) are the same on every shape too.
// #42: and the torso shape (TORSO_KITS) and the arm set (ARM_KITS) are pieces too, each supplying the same sockets
function buildMech(paint = PAINT, shape = 'walker', legN = null, torsoShape = 'standard', armShape = 'standard') {   // (#91: legN = 6 for the Spider Mk II's)
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);            // bobs with the gait
  const metal = { metalness: 0.55, roughness: 0.4 };
  // Pelvis: a heavy hub the legs hang from
  const pelvis = new THREE.Group(); pelvis.position.y = 4.2; body.add(pelvis);
  const hub = cyl(0.9, 1.1, 1.0, paint.frame, metal, 20); pelvis.add(hub);
  const hipBar = capsule(0.42, 2.6, paint.dark, metal); hipBar.rotation.z = Math.PI / 2; pelvis.add(hipBar);
  const skirt = rbox(2.2, 0.5, 1.6, 0.22, paint.armour); skirt.position.set(0, -0.35, 0); pelvis.add(skirt);

  const kit = LEG_KITS[shape] ? shape : 'walker', legSet = LEG_KITS[kit].build(pelvis, paint, metal, { six: kit === 'spider' && legN === 6 });
  const legs = legSet.legs;

  // Torso: sits on a turret ring so it can swing round on its own. #42: its shape's kit (TORSO_KITS) builds it, and supplies
  // the torso sockets (T.sock: the shoulder mounts, the cockpit, the badge, decal spots, the G2 / G4 / B1 pieces' places)
  const torso = new THREE.Group(); torso.position.y = 5.0; body.add(torso);
  const tk = TORSO_KITS[torsoShape] ? torsoShape : 'standard', T = TORSO_KITS[tk].build(torso, paint, metal);
  const { ringGlow, chest, back, cockpit, canopy } = T;

  // Arms: shoulder pods that pitch with the aim, on the torso's two shoulder mounts. #42: the arm set's kit (ARM_KITS) builds
  // each, supplying the arm sockets: the right arm's gun muzzles, flashes and muzzle light; the left arm's 🧲 pod (and its
  // punch); the shoulder plates' and decals' places; recoil
  const ak = ARM_KITS[armShape] ? armShape : 'standard', AK = ARM_KITS[ak];
  const arms = [], flashes = [], muzzles = []; let muzzleLight = null, pod = null;
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(s * T.sock.mount[0], T.sock.mount[1], T.sock.mount[2]); torso.add(shoulder);
    const A = AK.build(shoulder, s, paint, metal);
    flashes.push(...A.flashes); muzzles.push(...A.muzzles); if (A.muzzleLight) muzzleLight = A.muzzleLight; if (A.pod) pod = A.pod;
    arms.push({ s, shoulder, arm: A.arm, fore: A.fore });
  }
  root.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  // B2 paint roles, on every mesh: armour, trim, frame or dark by the colour it was built in, glow if it glows. G3 paint and
  // G4 finishes go by them (paint fills armour and trim, gold the frame and the dark parts too), so they fill any shape.
  const roleOf = { [paint.armour]: 'armour', [paint.trim]: 'trim', [paint.frame]: 'frame', [paint.dark]: 'dark' };
  root.traverse((o) => { if (o.isMesh && o.material.color) o.userData.role = o.material.emissive?.getHex() ? 'glow' : roleOf['#' + o.material.color.getHexString()] ?? 'metal'; });
  // Its own copy of every glowing material, so powering down darkens this mech only
  // (the glowMat() cache is shared). lights[i].k is the glow when it's running.
  const lights = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.material.emissive || !(o.material.emissiveIntensity > 0)) return;
    o.material = o.material.clone(); lights.push({ mat: o.material, k: o.material.emissiveIntensity });
  });
  // G3 paint roles: every mesh in the body colour that doesn't glow is 'body', in the trim colour 'trim' (see adoptPaint).
  // (Every standard material is in lights by now, glowing or not: a black emissive is what doesn't glow)
  root.traverse((o) => {
    if (!o.isMesh || !o.material.color || o.material.emissive?.getHex()) return;
    const hex = '#' + o.material.color.getHexString();
    if (hex === paint.armour) o.userData.paint = 'body'; else if (hex === paint.trim) o.userData.paint = 'trim';
  });
  // G3 decal sockets: flat spots on the sections the chase camera sees (each side of the pilot's badge on the back
  // plate, the top of each shoulder pauldron). [parent group, position, rotation, size]
  // (#42: each torso's and arm set's own spots, T.sock.decal and AK.sock.decal)
  const TD = T.sock.decal, AD = AK.sock.decal;
  const sockets = [
    ...[-1, 1].map((s) => [torso, [s * TD.x, TD.y, TD.z], [0, 0, 0], TD.size]),
    ...arms.map((A) => [A.shoulder, [A.s * AD.x, AD.y, AD.z], [-Math.PI / 2, 0, 0], AD.size]),
  ];
  const md = { root, body, pelvis, torso, legs, arms, flashes, muzzleLight, lights, cockpit, canopy, ringGlow, skirt, chest, back, sockets };
  // #42: the torso and arm shapes, their sockets, and the muzzles and the 🧲 pod (for look's world positions)
  md.torsoShape = tk; md.armShape = ak; md.tsock = T.sock; md.asock = AK.sock; md.muzzles = muzzles; md.pod = pod;
  // B2: the leg piece: its shape, the legs that carry the G2 pieces (each with its sockets), and anything its motion turns
  md.legShape = kit; md.sockLegs = legs.filter((L) => L.sock); md.treads = legSet.treads || null;
  md.legCount = legs.length;   // #91: 2 (walker, hopper, tracks), 4 (the Spider) or 6 (its Mk II)
  adoptPaint(md);
  return md;
}

// ---------------------------------------------------------------------------
// B2: the leg pieces. Each one builds its legs into the pelvis and moves them. A leg that carries the G2 pieces has
// `sock`, its named sockets, each { p: the group it's in, x, y, z } (plus: drum s = which way is out, the drum sits
// x + half its length that way; ram tip = the spikes' z; piston rx = its tilt; ry turns a plate, sc scales a piece):
//   drum ⚙️ the motor drum and its band     spring ➰ the coil      ram 🐏 the ram plate and spikes
//   plate 🛡️ the shin plates (armour 2+)     piston  B1's tier-4 exposed piston
// and armour / motor: the meshes 🛡️ and ⚙️ thicken; plateRef / limbRef: the ones G2's look reads back.
// Motion: walk(md, m, k) the gait (k = how hard it's going), tuck(md, t) the jump's tuck (t 0..1), bob(m, k) the body's
// bob, kick(md, e) the kick (e from -0.35 cocked, to 1 at the strike, back to 0), down(md, sl) the power-down pose (sl
// 0..1, on top of the body's sag), probe(md) a joint or two read back for the hooks (state().players[i].look.pose).
// Every shape stands its feet on the ground under the same pelvis, and collides as MECH.radius.
const TRACK = { a: 1.75, r: 0.75, w: 1.0, pitch: 0.39, y: -3.33, blade: -2.55 };   // tracks: run half-length, end radius, width, link pitch, unit and blade at rest
const LEG_KITS = {
  // 🦵 today's two legs, as they always were
  walker: {
    build(pelvis, paint, metal) {
      const legs = [];
      for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 1.75, 0, 0); pelvis.add(hip);
        const hipJoint = ball(0.62, paint.dark, metal); hip.add(hipJoint);
        const hipCap = cyl(0.7, 0.7, 0.35, paint.trim, metal, 18); hipCap.rotation.z = Math.PI / 2; hipCap.position.x = s * 0.45; hip.add(hipCap);
        // thigh: piston frame with an armour plate
        const thigh = capsule(0.42, 1.4, paint.frame, metal); thigh.position.y = -1.0; hip.add(thigh);
        const thighPlate = rbox(0.95, 1.6, 0.8, 0.25, paint.armour); thighPlate.position.set(s * 0.12, -0.95, -0.18); thighPlate.rotation.x = 0.08; hip.add(thighPlate);
        const knee = new THREE.Group(); knee.position.y = -2.0; hip.add(knee);
        knee.add(ball(0.5, paint.dark, metal));
        const kneePad = rbox(0.75, 0.75, 0.5, 0.2, paint.trim); kneePad.position.set(0, 0.05, -0.42); knee.add(kneePad);
        // shin: tapered, heavier at the bottom
        const shin = cyl(0.38, 0.55, 1.7, paint.frame, metal); shin.position.y = -1.0; knee.add(shin);
        const shinGuard = rbox(0.9, 1.5, 0.55, 0.22, paint.armour); shinGuard.position.set(0, -0.9, -0.3); knee.add(shinGuard);
        const piston = cyl(0.11, 0.11, 1.5, '#c9ced8', { metalness: 0.9, roughness: 0.2 }); piston.position.set(0, -0.9, 0.42); knee.add(piston);
        const ankle = new THREE.Group(); ankle.position.y = -1.95; knee.add(ankle);
        ankle.add(ball(0.42, paint.dark, metal));
        // foot: wide splayed toes and a heel spur, for a planted stance
        const foot = new THREE.Group(); foot.position.y = -0.3; ankle.add(foot);
        const sole = rbox(1.35, 0.4, 2.1, 0.18, paint.frame, metal); sole.position.set(0, -0.05, -0.3); foot.add(sole);
        for (const t of [-0.42, 0.42]) { const toe = rbox(0.5, 0.35, 0.9, 0.15, paint.armour); toe.position.set(t, -0.08, -1.3); toe.rotation.y = t * 0.3; foot.add(toe); }
        const heel = rbox(0.55, 0.35, 0.7, 0.15, paint.armour); heel.position.set(0, -0.08, 0.85); foot.add(heel);
        legs.push({ s, hip, knee, ankle, foot, thigh, thighPlate, shin, shinGuard, armour: [thighPlate, shinGuard], motor: [thigh, shin], plateRef: shinGuard, limbRef: shin,
          sock: { drum: { p: hip, s, x: 0.64, y: 0, z: 0 }, spring: { p: knee, x: 0, y: -1.0, z: 0.82 }, ram: { p: foot, x: 0, y: 0.02, z: -1.9, tip: -2.25 },
            plate: { p: knee, x: 0, y: -0.9, z: -0.78 }, piston: { p: hip, x: s * 0.48, y: -1.0, z: 0.42, rx: 0.06 } } });
      }
      return { legs };
    },
    walk(md, m, k) {
      for (const L of md.legs) {
        const p = m.phase + (L.s > 0 ? 0 : Math.PI);
        const swing = Math.sin(p), lift = Math.max(0, Math.cos(p));
        L.hip.rotation.x = swing * 0.42 * k - 0.12;
        L.knee.rotation.x = -(0.25 + lift * 0.85 * k);
        L.ankle.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x);
      }
    },
    // in the air the legs tuck up, the springs on the shins stretched out
    tuck(md, t) { for (const L of md.legs) { L.hip.rotation.x += 0.45 * t; L.knee.rotation.x -= 0.9 * t; L.ankle.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x); } },
    bob(m, k) { return -0.22 * k * Math.pow(Math.abs(Math.sin(m.phase)), 6) - 0.12; },
    // the right leg swings
    kick(md, e) {
      const L = md.legs.find((l) => l.s > 0);
      L.hip.rotation.x = e * 1.1; L.knee.rotation.x = -(0.25 + (1 - Math.max(0, e)) * 0.7); L.ankle.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x) * 0.5;
      md.body.rotation.x += Math.max(0, e) * 0.07;
    },
    down() {},   // the body's sag is its power-down pose
    probe(md) { const L = md.legs.find((l) => l.s > 0); return { hip: r3(L.hip.rotation.x), knee: r3(L.knee.rotation.x) }; },
  },
  // 🦘 bent-back legs: the knee out in front, the shin back to a high heel, a long foot bone down to the toes. Springy.
  hopper: {
    rest: { hip: 0.55, knee: -1.25, ankle: 0.85 },
    build(pelvis, paint, metal) {
      const legs = [];
      for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 1.75, 0, 0); pelvis.add(hip);
        hip.add(ball(0.6, paint.dark, metal));
        const hipCap = cyl(0.68, 0.68, 0.35, paint.trim, metal, 18); hipCap.rotation.z = Math.PI / 2; hipCap.position.x = s * 0.45; hip.add(hipCap);
        const thigh = capsule(0.4, 1.0, paint.frame, metal); thigh.position.y = -0.85; hip.add(thigh);
        const thighPlate = rbox(0.9, 1.3, 0.75, 0.24, paint.armour); thighPlate.position.set(s * 0.1, -0.8, -0.2); hip.add(thighPlate);
        const knee = new THREE.Group(); knee.position.y = -1.7; hip.add(knee);
        knee.add(ball(0.46, paint.dark, metal));
        const kneePad = rbox(0.7, 0.7, 0.5, 0.2, paint.trim); kneePad.position.set(0, 0.05, -0.4); knee.add(kneePad);
        const shin = cyl(0.36, 0.28, 1.5, paint.frame, metal); shin.position.y = -0.85; knee.add(shin);
        const shinGuard = rbox(0.8, 1.2, 0.5, 0.2, paint.armour); shinGuard.position.set(0, -0.8, -0.32); knee.add(shinGuard);
        const ankle = new THREE.Group(); ankle.position.y = -1.7; knee.add(ankle);
        ankle.add(ball(0.38, paint.dark, metal));
        const spur = rbox(0.36, 0.5, 0.6, 0.14, paint.trim); spur.position.set(0, 0.05, 0.42); spur.rotation.x = -0.4; ankle.add(spur);   // the heel spur, sticking back
        const meta = cyl(0.28, 0.24, 1.0, paint.frame, metal); meta.position.y = -0.55; ankle.add(meta);
        const foot = new THREE.Group(); foot.position.y = -1.1; ankle.add(foot);
        foot.add(ball(0.3, paint.dark, metal));
        const sole = rbox(1.1, 0.34, 1.6, 0.15, paint.frame, metal); sole.position.set(0, -0.12, -0.45); foot.add(sole);
        for (const t of [-0.36, 0.36]) { const toe = rbox(0.42, 0.3, 0.8, 0.13, paint.armour); toe.position.set(t, -0.14, -1.25); toe.rotation.y = t * 0.4; foot.add(toe); }
        legs.push({ s, hip, knee, ankle, foot, thigh, thighPlate, shin, shinGuard, meta, armour: [thighPlate, shinGuard], motor: [thigh, shin, meta], plateRef: shinGuard, limbRef: shin,
          sock: { drum: { p: hip, s, x: 0.64, y: 0, z: 0 }, spring: { p: knee, x: 0, y: -0.85, z: 0.5 }, ram: { p: foot, x: 0, y: -0.05, z: -1.65, tip: -2.0, sc: 0.85 },
            plate: { p: knee, x: 0, y: -0.8, z: -0.62 }, piston: { p: hip, x: s * 0.46, y: -0.85, z: 0.4, rx: 0.06 } } });
      }
      return { legs };
    },
    // the foot stays level whatever the leg above it does
    pose(L, hip, knee, ankle) { L.hip.rotation.x = hip; L.knee.rotation.x = knee; L.ankle.rotation.x = ankle; L.foot.rotation.x = -(hip + knee + ankle); },
    walk(md, m, k) {
      const R = this.rest;
      for (const L of md.legs) {
        const p = m.phase + (L.s > 0 ? 0 : Math.PI), swing = Math.sin(p), lift = Math.max(0, Math.cos(p));
        this.pose(L, R.hip + swing * 0.38 * k, R.knee - lift * 0.5 * k, R.ankle + lift * 0.45 * k);
      }
    },
    tuck(md, t) { for (const L of md.legs) this.pose(L, L.hip.rotation.x + 0.35 * t, L.knee.rotation.x - 0.6 * t, L.ankle.rotation.x + 0.5 * t); },
    bob(m, k) { return -0.26 * k * Math.pow(Math.abs(Math.sin(m.phase)), 2) - 0.12; },
    // the right leg kicks out straight, the heel spur leading
    kick(md, e) {
      const L = md.legs.find((l) => l.s > 0), R = this.rest, f = Math.max(0, e);
      this.pose(L, R.hip + e * 1.05, R.knee + f * 1.0, R.ankle - f * 0.6);
      md.body.rotation.x += f * 0.08;
    },
    // powered down it folds into a crouch
    down(md, sl) { for (const L of md.legs) this.pose(L, L.hip.rotation.x + 0.5 * sl, L.knee.rotation.x - 0.7 * sl, L.ankle.rotation.x + 0.5 * sl); },
    probe(md) { const L = md.legs.find((l) => l.s > 0); return { hip: r3(L.hip.rotation.x), knee: r3(L.knee.rotation.x) }; },
  },
  // 🕷️ four legs, the knees up high, the feet planted wide. The front pair carries the G2 pieces.
  // #91: the Mk II (opts.six) adds a middle pair, legs 4 (middle left) and 5 (middle right), after the first four so every
  // index into them stays as it was. Its front and back pairs splay a little further fore and aft to make room. The middle
  // pair carries the G2 pieces too. Each leg's beat: 4 legs step in diagonal pairs (FL + BR, then FR + BL), 6 in tripods
  // (FR + BR + ML, then FL + BL + MR: front and back on one side with the middle on the other).
  spider: {
    rest: { hip: 1.87, knee: -1.65 },
    L1: 2.1, L2: 4.5,   // #71: the thigh (hip to knee) and the shin (knee to foot), as built below
    build(pelvis, paint, metal, opts = {}) {
      const legs = [], six = !!opts.six, splay = six ? 0.78 : 0.62, fore = six ? 0.95 : 0.75;
      const at = [[1, -1], [1, 1], [-1, -1], [-1, 1], ...(six ? [[0, -1], [0, 1]] : [])];   // [f, s]: the front pair, the back pair, (the middle pair)
      for (const [f, s] of at) {
        const yaw = f === 0 ? (s > 0 ? 0 : Math.PI) : s > 0 ? f * splay : f * (Math.PI - splay);
        const base = new THREE.Group(); base.position.set(s * (f === 0 ? 1.4 : 1.25), -0.1, -f * fore); base.rotation.y = yaw; pelvis.add(base);   // the leg's frame: +x out along it
        const coxa = new THREE.Group(); base.add(coxa);                                   // turns the leg fore and aft
        coxa.add(ball(0.55, paint.dark, metal));
        const cap = cyl(0.6, 0.6, 0.3, paint.trim, metal, 18); cap.rotation.z = Math.PI / 2; cap.position.x = 0.32; coxa.add(cap);
        const hip = new THREE.Group(); hip.rotation.z = this.rest.hip; coxa.add(hip);       // lifts it
        const thigh = capsule(0.36, 1.4, paint.frame, metal); thigh.position.y = -1.05; hip.add(thigh);
        const thighPlate = rbox(0.3, 1.4, 0.8, 0.12, paint.armour); thighPlate.position.set(0.34, -1.0, 0); hip.add(thighPlate);
        const knee = new THREE.Group(); knee.position.y = -2.1; knee.rotation.z = this.rest.knee; hip.add(knee);
        knee.add(ball(0.46, paint.dark, metal));
        const kneePad = rbox(0.5, 0.7, 0.7, 0.18, paint.trim); kneePad.position.set(0.34, 0, 0); knee.add(kneePad);
        const shin = cyl(0.34, 0.2, 4.4, paint.frame, metal); shin.position.y = -2.25; knee.add(shin);
        const shinGuard = rbox(0.3, 1.8, 0.75, 0.12, paint.armour); shinGuard.position.set(0.3, -1.4, 0); knee.add(shinGuard);
        const foot = new THREE.Group(); foot.position.y = -4.5; knee.add(foot);           // kept upright and facing ahead (level)
        foot.add(ball(0.3, paint.dark, metal));
        const pad = rbox(0.9, 0.3, 0.9, 0.12, paint.frame, metal); pad.position.y = -0.12; foot.add(pad);
        const claw = rbox(0.35, 0.25, 0.5, 0.1, paint.armour); claw.position.set(0, -0.1, -0.55); foot.add(claw);
        // (#91: beat 0 or 1, which half of the stride it steps in: diagonal pairs on 4 legs, as ever; tripods on 6)
        const L = { s, f, yaw, base, coxa, hip, knee, foot, thigh, thighPlate, shin, shinGuard, armour: [thighPlate, shinGuard], motor: [thigh, shin], plateRef: shinGuard, limbRef: shin,
          name: LEGS6[legs.length], beat: six ? ((f === 0 ? -s : s) > 0 ? 0 : 1) : s * f > 0 ? 0 : 1 };
        if (f >= 0) L.sock = { drum: { p: coxa, s: 1, x: 0.5, y: 0, z: 0 }, spring: { p: knee, x: -0.38, y: -1.7, z: 0 }, ram: { p: foot, x: 0, y: 0.05, z: -0.7, tip: -1.0, sc: 0.6 },
          plate: { p: knee, x: 0, y: -2.6, z: s > 0 ? -0.3 : 0.3, ry: s > 0 ? 0 : Math.PI }, piston: { p: hip, x: 0, y: -1.0, z: (f ? -s : s) * 0.5, rx: 0 } };   // (#43: the piston on the thigh's open side: under it, and on the middle legs between the others, it was hidden)
        this.level(L); legs.push(L);
      }
      return { legs };
    },
    level(L) { L.foot.rotation.set(0, -(L.yaw + L.coxa.rotation.y), -(L.hip.rotation.z + L.knee.rotation.z), 'ZYX'); },
    // each beat's legs step together (diagonal pairs; #91: tripods on 6 legs); a leg swings forward as it lifts
    walk(md, m, k) {
      const R = this.rest;
      for (const L of md.legs) {
        const p = m.phase + (L.beat ? Math.PI : 0), swing = Math.sin(p), lift = Math.max(0, Math.cos(p));
        L.coxa.rotation.y = swing * 0.28 * k * L.s; L.hip.rotation.z = R.hip + lift * 0.3 * k; L.knee.rotation.z = R.knee - lift * 0.15 * k;
        this.level(L);
      }
    },
    tuck(md, t) { for (const L of md.legs) { L.hip.rotation.z += 0.25 * t; L.knee.rotation.z -= 0.35 * t; this.level(L); } },
    bob(m, k) { return -0.06 * k * Math.abs(Math.sin(m.phase * 2)) - 0.12; },
    // the front pair rear up and stab forward
    kick(md, e) {
      const R = this.rest, f = Math.max(0, e), up = Math.max(0, -e) / 0.35;
      for (const L of md.legs) if (L.f > 0) { L.coxa.rotation.y = L.s * f * 0.45; L.hip.rotation.z = R.hip + 0.5 * up + 0.35 * f; L.knee.rotation.z = R.knee + 0.45 * f; this.level(L); }
      md.body.rotation.x += f * 0.06;
    },
    // powered down its legs splay out flat
    down(md, sl) { for (const L of md.legs) { L.hip.rotation.z -= 0.35 * sl; L.knee.rotation.z += 0.2 * sl; this.level(L); } },
    probe(md) { const L = md.legs.find((l) => l.f > 0 && l.s > 0); return { hip: r3(L.hip.rotation.z), coxa: r3(L.coxa.rotation.y) }; },
    // #71: its feet never stand in a tree, rock, fence, robot or mech. The body still collides as MECH.radius (so the kick,
    // rams and reach are as ever); after the pose (gait, kick, tuck, power-down), each foot that would be inside something
    // (footBlockers: its circle, below its top, within SPIDER_FOOT.r of the foot's outline, footPrint: the pad, the claw out
    // ahead, and the 🐏 plate and spikes on a ram foot) is placed clear instead: the nearest clear
    // spot (shorter, or swung a little fore or aft round it), found by reach h out along the leg and swing f at the coxa, at
    // the same height in the pelvis's frame (so a planted foot stays planted), and the hip and knee set to reach it (2-bone
    // IK, the knee up as built). Drawn in close to the body there is nearly always a clear spot, since nothing comes within
    // MECH.radius of the body (if there isn't, the least-inside one is taken). A foot may also tuck up over what it's passing, in a jump or straddling
    // a fence just jumped (the body's over it then, so nowhere near is clear at ground height). md.feetFixed = the feet placed this frame
    place(md, m) {
      md.feetFixed = 0;
      const B = footBlockers(m, 7.5); if (!B.length) return;
      const v = new V3(), { L1, L2 } = this;
      footPrint(md);
      for (const L of md.legs) {
        const O = footOffsets(L, m.legHeading);
        L.base.updateWorldMatrix(true, false);
        const W = L.base.matrixWorld, t1 = L.hip.rotation.z, t2 = L.knee.rotation.z, f0 = L.coxa.rotation.y;
        const h0 = L1 * Math.sin(t1) + L2 * Math.sin(t1 + t2), y0 = -L1 * Math.cos(t1) - L2 * Math.cos(t1 + t2);
        const at = (h, f, dy = 0) => v.set(h * Math.cos(f), y0 + dy, -h * Math.sin(f)).applyMatrix4(W);
        if (footGapOf(at(h0, f0), B, O) > 0) continue;
        // [h, f, dy, how far that is from where the gait put it]. It may also tuck up (dy, as far as the leg reaches) over what
        // it's passing: in a jump (as readily as it steps short), or on the ground only when no spot at ground height is clear
        // (straddling a fence it has just jumped: the body's over it then)
        const reach = (h, dy) => { const D = Math.hypot(h, y0 + dy); return D > L2 - L1 + 0.05 && D < L1 + L2 - 0.05; };
        const spots = (dys, K = 6) => {
          const c = [];
          for (const dy of dys) for (let i = 0, n = Math.ceil(h0 / 0.25); i <= n; i++) { const h = Math.max(0, h0 - i * 0.25); if (reach(h, dy)) for (let k = -K; k <= K; k++) c.push([h, f0 + k * 0.1, dy, h0 - h + Math.abs(k) * 0.1 * Math.max(1, h) + dy]); }
          return c.sort((a, b) => a[3] - b[3]);
        };
        let pick = null, most = -Infinity;
        const lifts = [0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.8];
        // (last of all, a swing twice as far: a 🐏 foot's plate reaches 1.2 m ahead of the foot, so close in by the body isn't
        // always clear for it, and swung round it can be)
        for (const [set, K] of m.hop ? [[[0, ...lifts], 6], [[0, ...lifts], 12]] : [[[0], 6], [lifts, 6], [[0, ...lifts], 12]]) {
          for (const c of spots(set, K)) { const g = footGapOf(at(c[0], c[1], c[2]), B, O); if (g > SPIDER_FOOT.clear) { pick = c; most = Infinity; break; } if (g > most) { most = g; pick = c; } }
          if (most === Infinity) break;
        }
        if (!pick) continue;
        const [h, f, dy] = pick, y = y0 + dy, c2 = clamp((h * h + y * y - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1), k2 = -Math.acos(c2);
        L.coxa.rotation.y = f; L.knee.rotation.z = k2; L.hip.rotation.z = this.rest.hip + wrapAngle(Math.atan2(y, h) - Math.atan2(-L1 - L2 * Math.cos(k2), L2 * Math.sin(k2)) - this.rest.hip);   // (the turn nearest the rest pose's, so look.pose reads as the gait's)
        this.level(L); md.feetFixed++;
      }
    },
  },
  // 🚜 a track unit each side on a sprung strut: treads round a drive wheel (back), an idler (front) and road wheels, a
  // dozer blade on the front. ⚙️ goes on the drive wheel, ➰ is the suspension, 🐏 is the blade, 🛡️ the strut's plates.
  tracks: {
    build(pelvis, paint, metal) {
      const legs = [], wheels = [], T = TRACK, tex = treadTex().clone(); tex.needsUpdate = true;
      for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 1.75, 0, 0); pelvis.add(hip);
        hip.add(ball(0.62, paint.dark, metal));
        const hipCap = cyl(0.7, 0.7, 0.35, paint.trim, metal, 18); hipCap.rotation.z = Math.PI / 2; hipCap.position.x = s * 0.45; hip.add(hipCap);
        const strut = capsule(0.38, 1.9, paint.frame, metal); strut.position.y = -1.35; hip.add(strut);
        const strutPlate = rbox(0.85, 1.4, 0.7, 0.22, paint.armour); strutPlate.position.set(s * 0.1, -1.2, -0.22); hip.add(strutPlate);
        const unit = new THREE.Group(); unit.position.y = T.y; hip.add(unit);
        const beam = rbox(0.5, 0.55, 2 * T.a + 0.2, 0.15, paint.frame, metal); unit.add(beam);
        for (const [z, y, r] of [[T.a, 0, 0.62], [-T.a, 0, 0.62], [-0.95, -0.3, 0.45], [0, -0.3, 0.45], [0.95, -0.3, 0.45]]) {
          const g = new THREE.Group(); g.position.set(0, y, z); unit.add(g);
          const w = cyl(r, r, T.w * 0.9, paint.dark, metal, 18); w.rotation.z = Math.PI / 2; g.add(w);
          const hub = cyl(r * 0.45, r * 0.45, T.w * 0.92, paint.trim, metal, 6); hub.rotation.z = Math.PI / 2; g.add(hub);   // six-sided, so a turn shows
          const spoke = rbox(T.w * 0.94, r * 1.5, 0.16, 0.05, paint.frame, metal); g.add(spoke);
          wheels.push({ g, r });
        }
        const belt = new THREE.Mesh(beltGeo(T.a, T.r, T.w, T.pitch), new THREE.MeshStandardMaterial({ color: '#9aa1b2', map: tex, roughness: 0.75, metalness: 0.35, side: THREE.DoubleSide }));
        belt.castShadow = true; unit.add(belt);
        const skirt = rbox(0.22, 0.7, 2 * T.a + 0.3, 0.1, paint.armour); skirt.position.set(s * (T.w / 2 + 0.14), 0.45, 0); skirt.userData.grow = 'xy'; unit.add(skirt);
        const blade = new THREE.Group(); blade.position.set(0, -0.15, T.blade); unit.add(blade);
        const plow = rbox(1.35, 0.75, 0.25, 0.1, paint.trim, metal); plow.rotation.x = 0.15; blade.add(plow);
        const arm = rbox(0.2, 0.2, 0.9, 0.06, paint.frame, metal); arm.position.set(0, 0.05, 0.5); blade.add(arm);
        legs.push({ s, hip, strut, strutPlate, unit, blade, skirt, beam, armour: [strutPlate, skirt], motor: [strut, beam], plateRef: strutPlate, limbRef: strut,
          sock: { drum: { p: unit, s, x: T.w / 2, y: 0, z: T.a }, spring: { p: hip, x: 0, y: -1.5, z: 0.55 }, ram: { p: blade, x: 0, y: 0, z: -0.25, tip: -0.6 },
            plate: { p: hip, x: 0, y: -1.3, z: -0.62 }, piston: { p: hip, x: s * 0.45, y: -1.3, z: 0.42, rx: 0.06 } } });
      }
      return { legs, treads: { tex, wheels } };
    },
    // the treads turn: the links scroll round the belt (the bottom run still on the ground) and the wheels spin, as far
    // as the mech has rolled
    walk(md, m, k) {
      const d = m.phase * MECH.stride / Math.PI;
      if (md.treads) { md.treads.tex.offset.x = -d / TRACK.pitch; for (const W of md.treads.wheels) W.g.rotation.x = -d / W.r; }
      md.body.position.z = 0;
      for (const L of md.legs) { L.unit.position.y = TRACK.y; L.blade.position.z = TRACK.blade; }
    },
    tuck(md, t) { for (const L of md.legs) L.unit.position.y = TRACK.y - 0.45 * t; },   // the suspension lets the tracks hang
    bob(m, k) { return -0.12 + 0.015 * k * Math.sin(m.phase * 6); },                  // a rumble, not a step
    // the blade shoves: the whole mech lunges, the blades out ahead
    kick(md, e) {
      const f = Math.max(0, e);
      md.body.position.z = -0.7 * f + 0.25 * Math.max(0, -e);
      for (const L of md.legs) L.blade.position.z = TRACK.blade - 0.5 * f;
      md.body.rotation.x += f * 0.05;
    },
    // powered down the hull settles onto the tracks (they stay on the ground as the body sags)
    down(md, sl) { for (const L of md.legs) L.unit.position.y += 1.1 * sl; },
    probe(md) { const L = md.legs.find((l) => l.s > 0); return { unit: r3(L.unit.position.y), blade: r3(L.blade.position.z), lunge: r3(md.body.position.z) }; },
  },
};
// tracks: one belt round two wheels, as a strip of quads: the bottom run (front to back), round the back, the top run, round
// the front. u counts tread links along it (so the link texture repeats), v goes across.
function beltGeo(a, R, w, pitch) {
  const pts = [], arc = (cz, t0, t1) => { for (let i = 1; i <= 12; i++) { const t = t0 + (t1 - t0) * i / 12; pts.push([R * Math.sin(t), cz + R * Math.cos(t), Math.sin(t), Math.cos(t)]); } };
  pts.push([-R, -a, -1, 0]); pts.push([-R, a, -1, 0]);
  arc(a, -Math.PI / 2, Math.PI / 2);
  pts.push([R, -a, 1, 0]);
  arc(-a, Math.PI / 2, Math.PI * 1.5);
  const pos = [], nor = [], uv = [], idx = []; let u = 0;
  pts.forEach(([y, z, ny, nz], i) => {
    if (i) u += Math.hypot(y - pts[i - 1][0], z - pts[i - 1][1]) / pitch;
    for (const x of [-w / 2, w / 2]) { pos.push(x, y, z); nor.push(0, ny, nz); uv.push(u, x < 0 ? 0 : 1); }
    if (i) { const b = (i - 1) * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// a tread link: a steel plate with a raised grouser bar across it, drawn once (each mech's belt scrolls its own copy)
function treadTex() {
  if (treadTex.t) return treadTex.t;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#3a3f4c'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#6b7282'; g.fillRect(4, 6, 56, 52);
  g.fillStyle = '#c3c8d4'; g.fillRect(22, 4, 20, 56);
  g.fillStyle = '#20242e'; g.fillRect(0, 0, 3, 64); g.fillRect(61, 0, 3, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return (treadTex.t = t);
}
// a leg piece on its own (the body shop's cards): the pelvis and that shape's legs at rest, in the paint as built. Its
// materials are the shared mat() ones, never dressed; r = a radius that holds it, y = its middle
// (#91: id can be a build project that upgrades a shape, BUILD_UPS: 'mk2' is the Spider on its 6 legs; and 'spider6' too)
function legPiece(id) {
  const U = BUILD_UPS.find((q) => q.id === id) || (id === 'spider6' ? BUILD_UPS[0] : null), kit = U ? U.of : id;
  const g = new THREE.Group(), pelvis = new THREE.Group(); g.add(pelvis);
  const metal = { metalness: 0.55, roughness: 0.4 };
  pelvis.add(cyl(0.9, 1.1, 1.0, PAINT.frame, metal, 20));
  const bar = capsule(0.42, 2.6, PAINT.dark, metal); bar.rotation.z = Math.PI / 2; pelvis.add(bar);
  const skirt = rbox(2.2, 0.5, 1.6, 0.22, PAINT.armour); skirt.position.y = -0.35; pelvis.add(skirt);
  const K = LEG_KITS[kit], set = K.build(pelvis, PAINT, metal, { six: U?.legs === 6 });
  K.walk({ legs: set.legs, treads: set.treads || null, body: new THREE.Group() }, { phase: 0 }, 0);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), size = box.getSize(new V3()), mid = box.getCenter(new V3());
  pelvis.position.set(-mid.x, -mid.y, -mid.z);
  return { g, r: Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5, set, K };   // (#89: set and K, for the build frame's spots and its moving)
}
// #42: a torso on its own (the 🦿 cards and the build frame), the same way: the torso shape's kit on its turret ring, in the
// paint as built, centred. set.at = its anchors for the build's spots (BUILD_SPOTS: 'torso'); K.walk swings it once it's
// moving. No lights (a piece has none).
function torsoPiece(id) {
  const g = new THREE.Group(), torso = new THREE.Group(); g.add(torso);
  (TORSO_KITS[id] || TORSO_KITS.standard).build(torso, PAINT, { metalness: 0.55, roughness: 0.4 });
  return centrePiece(g, torso, { torso }, (md, m, k) => { torso.rotation.y = k ? Math.sin(m.phase * 0.3) * 0.6 : 0; });
}
// #42: an arm set on its own: both arms on a shoulder bar (a stand-in for the torso), closer together than on the mech so the
// piece is compact on a card and on the lift. set.at: 'L' / 'R' each forearm, 'Ls' / 'Rs' each shoulder; K.walk pitches them
// once it's moving
const ARMS_PIECE = { half: 1.6 };
function armsPiece(id) {
  const g = new THREE.Group(), base = new THREE.Group(); g.add(base);
  const metal = { metalness: 0.55, roughness: 0.4 }, AK = ARM_KITS[id] || ARM_KITS.standard, at = {}, arms = [], M = ARMS_PIECE.half;
  const bar = capsule(0.3, 2 * M, PAINT.dark, metal); bar.rotation.z = Math.PI / 2; base.add(bar);
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * M, 0, 0); base.add(sh);
    const A = AK.build(sh, s, PAINT, metal); at[s < 0 ? 'L' : 'R'] = A.fore; at[s < 0 ? 'Ls' : 'Rs'] = sh; arms.push([s, A.arm]);
  }
  return centrePiece(g, base, at, (md, m, k) => { for (const [s, arm] of arms) arm.rotation.x = k ? Math.sin(m.phase * 0.5 + (s > 0 ? 0 : Math.PI)) * 0.35 : 0; });
}
// (a piece's lights come off; it's centred on the origin; r = a radius that holds it)
function centrePiece(g, inner, at, walk) {
  const lights = []; g.traverse((o) => { if (o.isLight) lights.push(o); }); for (const L of lights) L.removeFromParent();
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), size = box.getSize(new V3()), mid = box.getCenter(new V3());
  inner.position.set(-mid.x, -mid.y, -mid.z);
  return { g, r: Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5, set: { legs: [], at }, K: { walk } };
}
// #42: a build project's piece: a leg shape's legs (or the Mk II's), a torso, or an arm set
function shapePiece(id) { const sec = secOfShape(id); return sec === 'torso' ? torsoPiece(id) : sec === 'arms' ? armsPiece(id) : legPiece(id); }

// G3 paint. Paint goes through materials, not meshes: a mech owns one copy of each material its painted meshes
// use (md.paintMats[role]: source material → its copy), and paintMech sets the role's colour on those copies.
// A mesh joins a role by its userData.paint tag ('body' | 'trim'); adoptPaint gives every tagged mesh not yet
// adopted this mech's copy. So a section model swapped in later (new legs, a new torso) only has to tag its
// meshes and call adoptPaint(md), then paintMech(md, …): the paint follows, whatever the geometry. The cached
// mat() materials are shared with robots, trophies and upgrade pieces, so they're never changed.
function adoptPaint(md) {
  md.paintMats ||= { body: new Map(), trim: new Map() };
  md.root.traverse((o) => {
    const role = o.isMesh && o.userData.paint, M = role && md.paintMats[role];
    if (!M || o.userData.painted) return;
    let c = M.get(o.material);
    if (!c) {
      c = o.material.clone(); M.set(o.material, c);
      for (const L of md.lights) if (L.mat === o.material) L.mat = c;   // still dims with the rest when it powers down
    }
    o.material = c; o.userData.painted = true;
  });
}
// I4: draw icon image img at (x, y), s px square, on canvas context g inside an ink outline w px thick: its silhouette in
// ink, stamped round a ring under it. The emblem decal and the pilots' portraits use it, so their emblem reads on any colour
function inkOutline(g, img, x, y, s, w) {
  const o = document.createElement('canvas'); o.width = o.height = s + 2 * w; const q = o.getContext('2d');
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; q.drawImage(img, w + Math.cos(a) * w, w + Math.sin(a) * w, s, s); }
  q.globalCompositeOperation = 'source-in'; q.fillStyle = ICON_INK; q.fillRect(0, 0, o.width, o.height);
  g.drawImage(o, x - w, y - w); g.drawImage(img, x, y, s, s);
}
// a decal's picture: drawn once per kind, trim colour and emblem, on a see-through square
function decalTex(kind, trim, emblem, body = trim) {
  decalTex.cache ||= new Map();
  const key = kind + trim + emblem + body; if (decalTex.cache.has(key)) return decalTex.cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.lineJoin = 'round'; g.strokeStyle = '#14182a';
  const star = (x, y, R) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.45 : R; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.lineWidth = 10; g.stroke(); g.fillStyle = trim; g.fill(); };
  if (kind === 'stars') { star(92, 96, 70); star(186, 168, 50); star(176, 52, 30); }
  else if (kind === 'flames') {
    // three tongues of flame licking up from the bottom, hot at the root and the trim colour at the tips
    const gr = g.createLinearGradient(0, 256, 0, 20); gr.addColorStop(0, '#ff3d1f'); gr.addColorStop(0.45, '#ff8a1f'); gr.addColorStop(1, trim);
    g.beginPath(); g.moveTo(14, 250);
    for (const [x, top, w] of [[60, 40, 48], [130, 12, 56], [200, 60, 46]]) { g.quadraticCurveTo(x - w, 160, x - 6, top); g.quadraticCurveTo(x + w * 0.2, 130, x + w * 0.9, 250 - (x === 200 ? 0 : 30)); }
    g.lineTo(244, 250); g.closePath(); g.lineWidth = 10; g.stroke(); g.fillStyle = gr; g.fill();
  } else if (kind === 'stripes') {
    // two racing stripes, corner to corner
    for (const o of [-46, 46]) { g.beginPath(); g.moveTo(-20 + o, 276); g.lineTo(40 + o, 276); g.lineTo(276 + o, 40); g.lineTo(276 + o, -20); g.closePath(); g.lineWidth = 10; g.stroke(); g.fillStyle = trim; g.fill(); }
  } else if (kind === 'emblem') {
    g.beginPath(); g.arc(128, 128, 116, 0, Math.PI * 2); g.fillStyle = body; g.fill(); g.lineWidth = 12; g.stroke();   // (#82: the body colour, for contrast with the emblem)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  // I2: the emblem is the pilot's emblem icon (emblem = an ICONS name), drawn from its SVG (no emoji glyph). I4: through
  // the one rasterise path (iconImage), now if it has loaded and otherwise once it has; and inside a thick ink outline, so
  // it reads on every body colour (a gold star on a yellow badge too, #83)
  if (kind === 'emblem') {
    const name = ICONS[emblem] ? emblem : 'star', img = iconImage(name);
    t.userData = { emblem: name, drawn: false };
    const draw = () => { inkOutline(g, img, 48, 48, 160, 9); t.needsUpdate = true; t.userData.drawn = true; };
    if (iconLoaded(img)) draw(); else img.ready.then((ok) => ok && draw());
  }
  decalTex.cache.set(key, t);
  return t;
}
// whoever is playing's paint on model md: body and trim colours on its own role materials, and the decal on its
// sockets (one see-through square each, pushed just off the surface). p = { body, trim, decal } (Garage.paintNow()).
function paintMech(md, p, pilot = Game.pilot) {
  if (!md?.paintMats) return null;
  // G4: the 👑 (finish 'gold') turns the whole mech gold over its paint. #72: a metal (finish = its id) plates the frame (the
  // dark joints, limbs and guns between the paint) and the trim in that metal, and the paint stays on the body panels; each
  // plated part is the metal's colour, fully metal and as smooth as that metal is, reflecting a room (advEnv) so it shines
  // instead of going dark. Off again for a child without one (each material keeps how it was built)
  const fin = md.finish ?? null, gold = fin === 'gold', MT = gold ? null : METALS.find((M) => M.id === fin) ?? null;
  for (const c of md.paintMats.body.values()) c.color.set(gold ? ADV.gold : p.body);
  for (const c of md.paintMats.trim.values()) c.color.set(gold ? ADV.goldTrim : MT ? MT.col : p.trim);
  for (const role of ['body', 'trim']) for (const c of md.paintMats[role].values()) {
    const b = c.userData.base ||= { metalness: c.metalness, roughness: c.roughness };
    const on = gold || (MT && role === 'trim'), env = on ? advEnv() : null;
    c.metalness = on ? (gold ? 0.8 : MT.metal) : b.metalness; c.roughness = on ? (gold ? 0.28 : MT.rough) : b.roughness; c.envMapIntensity = on ? 1.6 : 1;
    if (c.envMap !== env) { c.envMap = env; c.needsUpdate = true; }
  }
  // the frame, on this mech's own copies of those materials (made the first time it's needed; the cached mat() ones are
  // shared with robots and never changed)
  if (gold || MT || md.frameMats) {
    if (!md.frameMats) {
      md.frameMats = new Map();
      md.root.traverse((o) => {
        const M = o.isMesh && o.material;
        if (!M?.color || o.userData.painted || o.userData.upgrade || o.userData.decal || o.userData.bodyX || (M.emissive && M.emissive.getHex() && M.emissiveIntensity > 0 && !M.userData.tierGlow)) return;   // (B1: a tier-4 seam glow is still frame)
        if (![PAINT.frame, PAINT.dark].includes('#' + M.color.getHexString())) return;
        let c = md.frameMats.get(M);
        if (!c) {
          c = M.clone(); c.userData.base = { color: c.color.clone(), metalness: c.metalness, roughness: c.roughness }; md.frameMats.set(M, c);
          for (const L of md.lights) if (L.mat === M) L.mat = c;   // (still dims with the rest when it powers down)
        }
        o.material = c;
      });
    }
    for (const c of md.frameMats.values()) {
      const b = c.userData.base, env = gold || MT ? advEnv() : null;
      if (gold) { c.color.set(ADV.goldFrame); c.metalness = 0.8; c.roughness = 0.35; c.envMapIntensity = 1.6; }
      else if (MT) { c.color.set(MT.col); c.metalness = MT.metal; c.roughness = Math.max(0.12, MT.rough); c.envMapIntensity = 1.6; }
      else { c.color.copy(b.color); c.metalness = b.metalness; c.roughness = b.roughness; c.envMapIntensity = 1; }
      if (c.envMap !== env) { c.envMap = env; c.needsUpdate = true; }
    }
  }
  if (!md.decals) {
    const m = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0.05, roughness: 0.5, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
    md.decals = { mat: m, planes: md.sockets.map(([parent, pos, rot, size]) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m); q.position.set(...pos); q.rotation.set(...rot); q.renderOrder = 2; q.userData.decal = true; parent.add(q); return q; }) };
  }
  const D = md.decals, on = p.decal !== 'none';
  if (on) { const t = decalTex(p.decal, p.trim, pilot?.emblemIc ?? 'star', p.body); if (D.mat.map !== t) { D.mat.map = t; D.mat.needsUpdate = true; } }
  for (const q of D.planes) q.visible = on;
  md.paintNow = { ...p };
  if (md === Game.humans[0]?.mech?.model) Body.dress(md);   // B1: the realism tiers go on over the paint and finish
  return md.paintNow;
}
// G4: a soft studio room, prefiltered once, for the mirror finishes (and the trophy wall's chrome and gold) to reflect.
// Only their own materials use it: the meadow's lighting is untouched.
function advEnv() { return (advEnv.tex ||= new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture); }
// what paint model md wears, read back from the model: its role materials' colours (every copy), how many meshes
// wear each role, and the decal squares showing (and on what)
function paintLook(md) {
  if (!md?.paintMats) return null;
  const hexes = (role) => [...new Set([...md.paintMats[role].values()].map((c) => '#' + c.color.getHexString()))];
  const meshes = { body: 0, trim: 0 }; md.root.traverse((o) => { if (o.isMesh && o.userData.painted) meshes[o.userData.paint]++; });
  const shown = md.decals ? md.decals.planes.filter((q) => q.visible && q.parent) : [];
  const b0 = md.paintMats.body.values().next().value;   // G4: finish = 'gold' (#72: the 👑) | a metal's id | null, and the body's metal read back
  const t0 = md.paintMats.trim.values().next().value;   // #72: and the trim's (plated under a metal)
  return { body: hexes('body'), trim: hexes('trim'), meshes, decal: shown.length ? md.paintNow?.decal ?? null : 'none', decals: shown.length,
    decalOn: shown.map((q) => (q.parent === md.torso ? 'back' : 'shoulder')),
    finish: md.finish ?? null, metalness: b0 ? r3(b0.metalness) : null, roughness: b0 ? r3(b0.roughness) : null, mirror: !!b0?.envMap,
    trimMetal: t0 ? { metalness: r3(t0.metalness), roughness: r3(t0.roughness), mirror: !!t0.envMap } : null,
    frame: md.frameMats?.size ? [...new Set([...md.frameMats.values()].map((c) => '#' + c.color.getHexString()))] : null };   // G4: the frame's colours once gold has touched it
}

// ===========================================================================
// B1 body shop: realism tiers. Each of the mech's four sections has a tier, 0–4:
//   tier = upgrade points + mastery bonus, capped at 4
//   upgrade points (0–3) = 3 × the G2 levels bought in that section ÷ the levels possible there, rounded down
//   mastery bonus (0–2, every section) = +1 with G4's 🚀 jump jets (18 Mastered), +2 with its 🛡️ shield emitter (36).
//     Counted from the kept unlocks, so a fact slipping back never lowers a tier; Guest earns none.
// What each tier adds (each keeps everything below it):
//   0 Toy           the mech as built: no maps, no reflections
//   1 Metal         reflections (G4's room map, advEnv), a brushed roughness map on the frame, panel seams in a normal map
//   2 Bolted        bolt and rivet heads along the plate edges, a stencilled part number and hazard chevrons (normal and
//                   roughness maps), and clear-coat on the paint (its materials become MeshPhysicalMaterial)
//   3 Worn          edge wear (chips on paint, dull scuffs on chrome and gold), grime in the seams (an ao map), stronger
//                   reflections
//   4 Battle-ready  glowing seams and status lights in the section's part colour (paint) and heat glowing up the
//                   exhaust stacks (core), and small extras (pistons, cable bundles). Steady: they join md.lights, so a
//                   power-down darkens them with the rest
// Only player 0's mech, and only its own materials: its body meshes each wear their own copy since buildMech, and an
// upgrade piece (which wears the shared mat() cache) gets this mech's own copy from tier 1. The maps are canvases drawn
// once in grey (they never tint colour), cached by section, tier and quality, and shared by every mech that uses them.
// A mesh's section is where it sits (so the 🐏 ram plates on the feet are legs). Body tiers aren't saved: they're worked
// out from the saved upgrades and unlocks.
const BODY_SECTIONS = [
  { id: 'legs', ic: 'legs', name: 'Legs', ups: ['motor', 'spring'], hex: PARTS.motor.hex },
  { id: 'torso', ic: 'torso', name: 'Torso', ups: ['armour'], hex: PARTS.armour.hex },
  { id: 'arms', ic: 'arm', name: 'Arms', ups: ['ram'], hex: PARTS.ram.hex },
  { id: 'core', ic: 'core', name: 'Core', ups: ['battery', 'wiring'], hex: PARTS.battery.hex },   // (I2: its own icon; fusion has the core in rings)
];
// names: the tiers' names; env: reflection strength by tier (1 = as built, no map); fin: chrome / gold's 1.6, times this
// by tier; normal: the normal map's strength; cc / ccRough: the paint's clear-coat; seam / heat: the tier-4 glows;
// size: map size (px) by quality; bonus: the G4 unlocks that raise every section, and by how much
const BODY = { names: ['Toy', 'Metal', 'Bolted', 'Worn', 'Battle-ready'], max: 4, points: 3, env: [1, 0.35, 0.45, 0.65, 0.65], fin: [1, 1, 1.1, 1.25, 1.25],
  normal: [1, 0.55, 0.75, 0.9, 0.9], cc: 0.45, ccRough: 0.2, seam: 1.6, heat: 1.8, size: { full: 512, lite: 256 }, bonus: [['shield', 2], ['jets', 1]],
  hazard: '#ffc21a', ink: '#14161c', stencilMetal: 0.15,   // #71: the stencils' colours: hazard yellow and black chevrons; on a mirror finish the stencil is paint (this metalness)
  flip: 1500, cheer: 3400 };   // #43: the garage's tier-up: the old look shows for flip ms (the lift is up by then), then the new one; the banner stays cheer ms in all
// each section's panels: where its seams cross the plate (fractions of the square), its seed and its stencil
const BODY_PANEL = { legs: { v: [0.5], h: [0.62], seed: 11, code: 'RB-L2' }, torso: { v: [0.34, 0.66], h: [0.5], seed: 23, code: 'RB-T4' },
  arms: { v: [], h: [0.4, 0.75], seed: 37, code: 'RB-A2' }, core: { v: [0.2, 0.4, 0.6, 0.8], h: [], seed: 53, code: 'RB-C5' } };
// #71: the coloured stencils' shader change (Body.stencilOn): the map is a mask (Body.stencil), mixed over the paint's colour
// instead of multiplying it: red = hazard yellow, green = black, blue = the trim colour (each material's own uniforms), and
// where it's on, the metal is paint's (rbMetal), so a chrome or gold mirror still shows it. this = the material.
// #72: and iron's rust: where the roughness map's blue is dark (Body.rough's rust kind), rust's colour (rbRust) over it, while
// rbRustK is 1 (iron's plating from tier 3; a frame material with no stencil wears this shader for it too)
function stencilCompile(sh) {
  Object.assign(sh.uniforms, Body.stU.get(this));
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 rbTrim;\nuniform vec3 rbHazard;\nuniform vec3 rbInk;\nuniform float rbMetal;\nuniform vec3 rbRust;\nuniform float rbRustK;')
    .replace('#include <map_fragment>', `float rbMask = 0.0;
#ifdef USE_MAP
  vec4 rbSt = texture2D( map, vMapUv );
  diffuseColor.rgb = mix( diffuseColor.rgb, rbInk, rbSt.g );
  diffuseColor.rgb = mix( diffuseColor.rgb, rbHazard, rbSt.r );
  diffuseColor.rgb = mix( diffuseColor.rgb, rbTrim, rbSt.b );
  rbMask = clamp( rbSt.r + rbSt.g + rbSt.b, 0.0, 1.0 );
#endif
#ifdef USE_ROUGHNESSMAP
  diffuseColor.rgb = mix( diffuseColor.rgb, rbRust, ( 1.0 - texture2D( roughnessMap, vRoughnessMapUv ).b ) * rbRustK );
#endif`)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix( metalnessFactor, rbMetal, rbMask );');
}
function stencilKey() { return 'rb-stencil'; }
const Body = {
  mode: 'auto', q: null, preview: null, hold: null, cache: new Map(), made: 0, twin: new WeakMap(), src: new WeakMap(), stU: new WeakMap(),
  // ---- the rule
  points(g = Garage.rec()) {
    const lv = upLevels(g), max = Object.fromEntries(UPGRADES.map((U) => [U.id, U.max]));
    return Object.fromEntries(BODY_SECTIONS.map((S) => [S.id, Math.floor(BODY.points * S.ups.reduce((t, id) => t + lv[id], 0) / S.ups.reduce((t, id) => t + max[id], 0))]));
  },
  bonus(g = Garage.rec()) { const un = Array.isArray(g.unlocks) ? g.unlocks : []; return BODY.bonus.find(([id]) => un.includes(id))?.[1] ?? 0; },
  // #43: the tiers the rule gives garage record g (what's been earned), whatever the mech shows
  rule(g = Garage.rec()) {
    const p = this.points(g), b = this.bonus(g);
    return Object.fromEntries(BODY_SECTIONS.map((S) => [S.id, Math.min(BODY.max, p[S.id] + b)]));
  },
  // the tiers on the mech now: the rule's, or every section at previewTier's n. #43: a section with a tier-up not yet played
  // in the garage keeps its old look (the tier it rose from) till the garage plays it, so the flip happens on the lift and no
  // map is made while playing; hold = the old tiers the garage's flip shows for a moment before it lets go
  tiers() {
    const T = this.rule(), q = Shapes.rec().tierUps;
    return Object.fromEntries(BODY_SECTIONS.map((S) => {
      if (this.preview != null) return [S.id, this.preview];
      if (this.hold?.[S.id] != null) return [S.id, this.hold[S.id]];
      const u = q.find((x) => !x.played && x.sec === S.id);
      return [S.id, u ? Math.min(u.from, T[S.id]) : T[S.id]];
    }));
  },
  // ---- #43: tier-ups. After anything that can raise a tier (a purchase, a milestone), the rule's tiers are compared with the
  // ones last seen (saved per child in rec.garage.body.tierSeen): each section that rose queues one tier-up { sec, from, to,
  // why }. In play a toast shows it straight away (TierToast); the garage plays it on the lift the next time it opens (or
  // at once, if it's open), and then it's marked played and saved, so a reload never replays it. A tier that falls (a backup
  // restored) just moves tierSeen down. Guest's record is never saved, so Guest's last only for the session.
  tierCheck(why) {
    const b = Shapes.rec(), T = this.rule(), seen = b.tierSeen, ups = [];
    let changed = false;
    for (const S of BODY_SECTIONS) {
      const t = T[S.id], s = seen[S.id];
      if (t > s) ups.push({ sec: S.id, from: s, to: t, why, played: false });
      if (t !== s) { seen[S.id] = t; changed = true; }
    }
    if (!changed) return [];
    b.tierUps.push(...ups); Facts.save();
    if (ups.length) { if (Garage.on) Garage.tierPlay(); else TierToast.show(ups, why !== 'buy'); }   // (a milestone's own toast goes first; at a load, the first tick in play)
    return ups;
  },
  // what lifts each section's tier next (the rule in the 🦿 rows' hints): levels = how many more upgrade levels in that
  // section (any of ups, its upgrades not yet maxed) raise its points by one (null once its points are at 3); facts = the next
  // milestone that raises the mastery bonus (🚀 jets at 18 gives +1, then 🛡️ shield at 36 makes it +2), with how many are
  // left (null for Guest, who earns none, and once the shield's in); star = tier 4, nothing more to lift
  next() {
    const g = Garage.rec(), lv = upLevels(g), max = Object.fromEntries(UPGRADES.map((U) => [U.id, U.max])), T = this.rule(g), p = this.points(g), b = this.bonus(g);
    const guest = !Facts.rec || !Game.child || !!Game.child.guest, un = Array.isArray(g.unlocks) ? g.unlocks : [];
    const nx = guest ? null : BODY.bonus.filter(([id, k]) => k > b && !un.includes(id)).map(([id]) => advOf(id)).sort((x, y) => x.at - y.at)[0] ?? null;
    const mastered = nx ? Facts.mastery()?.mastered ?? 0 : 0;
    return Object.fromEntries(BODY_SECTIONS.map((S) => {
      const t = T[S.id];
      if (t >= BODY.max) return [S.id, { tier: t, star: true, levels: null, ups: null, facts: null, factsLeft: null, milestone: null }];
      const L = S.ups.reduce((n, id) => n + lv[id], 0), M = S.ups.reduce((n, id) => n + max[id], 0);
      const levels = p[S.id] < BODY.points ? Math.ceil((p[S.id] + 1) * M / BODY.points) - L : null;
      return [S.id, { tier: t, star: false, levels, ups: levels ? S.ups.filter((id) => lv[id] < max[id]) : null,
        facts: nx ? nx.at : null, factsLeft: nx ? Math.max(0, nx.at - mastered) : null, milestone: nx ? nx.id : null }];
    }));
  },
  // ---- quality: 'auto' picks lite on a coarse pointer or a screen under 900 px wide (once, so turning a phone round
  // doesn't redraw every map), 'full' or 'lite' otherwise
  quality() {
    if (this.q) return this.q;
    let coarse = false; try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) {}
    return (this.q = this.mode !== 'auto' ? this.mode : coarse || innerWidth < 900 ? 'lite' : 'full');
  },
  setQuality(q) {
    if (!['full', 'lite', 'auto'].includes(q)) return { ok: false, why: "'full', 'lite' or 'auto'" };
    this.mode = q; this.q = null; this.refresh();
    return { ok: true, mode: this.mode, quality: this.quality() };
  },
  // setup and screenshots only (never saved): every section at tier n, or null for the rule's tiers again
  setPreview(n) {
    if (n != null && !(Number.isInteger(n) && n >= 0 && n <= BODY.max)) return { ok: false, why: 'a tier 0–4, or null' };
    this.preview = n ?? null; this.refresh();
    return { ok: true, preview: this.preview, tiers: this.tiers() };
  },
  // put the tiers on player 0's mech again (and on the lift's copy, if the garage is open)
  refresh() {
    const md = Game.humans[0]?.mech?.model; if (md) this.dress(md);
    if (Garage.on) { Garage.dress(); Garage.draw(); }
  },
  // ---- the maps. tex() makes each once per quality (made counts them)
  tex(key, draw) {
    const k = key + ':' + this.quality(); if (this.cache.has(k)) return this.cache.get(k);
    const S = BODY.size[this.quality()], c = document.createElement('canvas'); c.width = c.height = S;
    const t = draw(c, S, S / 256); this.made++; this.cache.set(k, t);
    return t;
  },
  rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); },
  // the height of a section's plate (grey; lighter = raised): seams from tier 1, bolts, stencil and chevrons from 2, wear
  // from 3 (chips, or scratches on a mirror finish)
  height(g, S, u, sec, lv, scratch) {
    const P = BODY_PANEL[sec], e = 7 * u, line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 3 * u;
    g.strokeRect(e, e, S - 2 * e, S - 2 * e);
    for (const x of P.v) line(x * S, e, x * S, S - e);
    for (const y of P.h) line(e, y * S, S - e, y * S);
    if (lv >= 2) {
      const bolt = (x, y) => { const r = 4.5 * u, gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r); gr.addColorStop(0, '#f0f0f0'); gr.addColorStop(1, '#909090'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
      const b = 16 * u;
      for (let x = b; x <= S - b + 1; x += 24 * u) { bolt(x, b); bolt(x, S - b); }
      for (let y = b + 24 * u; y < S - b; y += 24 * u) { bolt(b, y); bolt(S - b, y); }
      for (const x of P.v) for (let y = b + 12 * u; y < S - b; y += 36 * u) { bolt(x * S - 9 * u, y); bolt(x * S + 9 * u, y); }
      // the stencilled part number (raised a little) and a band of hazard chevrons along the bottom
      g.fillStyle = '#a8a8a8'; g.font = `900 ${22 * u}px sans-serif`; g.textBaseline = 'top'; g.fillText(P.code, 26 * u, 26 * u);
      g.fillStyle = '#9c9c9c'; this.chevrons(g, S, u);
    }
    if (lv >= 3) {
      const w = this.rnd(P.seed * 7);
      if (scratch) { g.strokeStyle = '#6e6e6e'; g.lineWidth = 1.2 * u; for (let i = 0; i < 26; i++) { const x = w() * S, y = w() * S, a = w() * Math.PI, L = (10 + w() * 40) * u; line(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); } }
      else {
        g.fillStyle = '#585858';
        for (let i = 0; i < 34; i++) {
          const [x, y] = this.edgeSpot(w, S, u), r = (2 + w() * 6) * u;
          g.beginPath(); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, rr = r * (0.6 + w() * 0.6); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill();
        }
      }
    }
  },
  chevrons(g, S, u) { for (let x = 24 * u; x < S - 40 * u; x += 28 * u) { g.beginPath(); g.moveTo(x, S - 26 * u); g.lineTo(x + 14 * u, S - 26 * u); g.lineTo(x + 28 * u, S - 46 * u); g.lineTo(x + 14 * u, S - 46 * u); g.closePath(); g.fill(); } },
  // a spot for a chip: mostly near a plate edge (where paint wears first), sometimes anywhere
  edgeSpot(w, S, u) {
    if (w() > 0.7) return [w() * S, w() * S];
    const side = Math.floor(w() * 4), t = w() * S, d = 9 * u + w() * 18 * u;
    return [[t, S - d, t, d][side], [d, t, S - d, t][side]];
  },
  // a section's normal map at level lv (1–3), from its height
  normal(sec, lv, scratch) {
    return this.tex(`n:${sec}:${lv}${lv >= 3 && scratch ? 's' : ''}`, (c, S, u) => {
      const h = document.createElement('canvas'); h.width = h.height = S; const hg = h.getContext('2d', { willReadFrequently: true });
      this.height(hg, S, u, sec, lv, scratch);
      const d = hg.getImageData(0, 0, S, S).data, g = c.getContext('2d'), out = g.createImageData(S, S), o = out.data, k = 3.2 / u;
      const H = (x, y) => d[((clamp(y, 0, S - 1) * S) + clamp(x, 0, S - 1)) * 4] / 255;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const nx = -(H(x + 1, y) - H(x - 1, y)) * k, ny = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(nx, ny, 1), i = (y * S + x) * 4;
        o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
      }
      g.putImageData(out, 0, 0);
      const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
    });
  },
  // a section's roughness (green) and grime (red, read as an ao map) in one map, for kind 'frame' (brushed, from tier
  // 1), 'paint' (the stencil glossy from tier 2, chips to shiny bare metal from 3) or 'chrome' (chrome and gold: the
  // stencil from 2, dull scuffs from 3). null where that kind has none yet
  // #72: and a metal's plating from tier 3, worn its own way: kind 'p-<wear>' on a painted (trim) part, 'f-<wear>' on the
  // frame, wear = scuff (chrome: dull scuffs), scratch (gold: fine scratches), rust (iron: rough rust patches at the edges,
  // dark in the blue channel, which the stencil shader turns rust-coloured), brushed (steel: brushed grain and long
  // scratches) or chip (carbon: glossy chips, where chipGlow glows). Blue is 255 (no rust) everywhere else
  rough(sec, t, kind) {
    const wear = /^[pf]-/.test(kind) ? kind.slice(2) : null, frame = kind === 'frame' || kind.startsWith('f-');
    const lv = t >= 3 ? 3 : frame ? (t >= 1 ? 1 : 0) : t >= 2 ? 2 : 0;
    if (!lv) return null;
    return this.tex(`r:${sec}:${kind}:${lv}`, (c, S, u) => {
      const P = BODY_PANEL[sec], w = this.rnd(P.seed * 13 + lv), e = 7 * u;
      const layer = () => { const q = document.createElement('canvas'); q.width = q.height = S; return q.getContext('2d', { willReadFrequently: true }); };
      const rg = layer(), ag = layer(), bg = layer(), line = (g, x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      rg.fillStyle = frame ? '#cdcdcd' : (kind === 'chrome' || wear === 'scuff') && lv >= 3 ? '#b4b4b4' : wear === 'brushed' ? '#d4d4d4' : '#ffffff'; rg.fillRect(0, 0, S, S);
      if (frame || wear === 'brushed') for (let y = 0; y < S; y += 1.5 * u) { const v = 170 + Math.floor(w() * 70); rg.strokeStyle = `rgb(${v},${v},${v})`; rg.lineWidth = u; line(rg, 0, y, S, y + (w() - 0.5) * 4 * u); }
      if (!frame) {
        rg.fillStyle = '#969696'; rg.font = `900 ${22 * u}px sans-serif`; rg.textBaseline = 'top'; rg.fillText(P.code, 26 * u, 26 * u);
        this.chevrons(rg, S, u);
      }
      ag.fillStyle = '#ffffff'; ag.fillRect(0, 0, S, S);
      bg.fillStyle = '#ffffff'; bg.fillRect(0, 0, S, S);
      if (lv >= 3) {
        const ws = this.rnd(P.seed * 17 + 5);   // (#72: the metals' wear spots, the same ones chipGlow lights)
        if (kind === 'paint') { rg.fillStyle = '#3c3c3c'; for (let i = 0; i < 34; i++) { const [x, y] = this.edgeSpot(w, S, u); rg.beginPath(); rg.arc(x, y, (2 + w() * 6) * u, 0, Math.PI * 2); rg.fill(); } }
        else if (wear === 'scratch') { rg.strokeStyle = '#ffffff'; rg.lineWidth = 0.8 * u; for (let i = 0; i < 90; i++) { const x = ws() * S, y = ws() * S, a = ws() * Math.PI, L = (20 + ws() * 60) * u; line(rg, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); } }
        else if (wear === 'brushed') { rg.strokeStyle = '#ffffff'; rg.lineWidth = 1.2 * u; for (let i = 0; i < 14; i++) { const x = ws() * S, y = ws() * S, a = (ws() - 0.5) * 0.6, L = (60 + ws() * 120) * u; line(rg, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); } }
        else if (wear === 'rust') {
          rg.fillStyle = '#ffffff'; bg.fillStyle = '#000000'; bg.filter = `blur(${2 * u}px)`;
          for (let i = 0; i < 46; i++) { const [x, y] = this.edgeSpot(ws, S, u), r = (4 + ws() * 9) * u; for (const g of [rg, bg]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } }
          bg.filter = 'none';
        }
        else if (wear === 'chip') { rg.fillStyle = '#4a4a4a'; for (let i = 0; i < 34; i++) { const [x, y] = this.edgeSpot(ws, S, u), r = (2 + ws() * 5) * u; rg.beginPath(); rg.arc(x, y, r, 0, Math.PI * 2); rg.fill(); } }
        else { rg.strokeStyle = '#ffffff'; rg.lineWidth = 1.5 * u; for (let i = 0; i < 40; i++) { const x = w() * S, y = w() * S, a = w() * Math.PI, L = (8 + w() * 36) * u; line(rg, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); } }
        // grime: dark in the seams and creeping up from the bottom
        ag.strokeStyle = '#6c6c6c'; ag.lineWidth = 7 * u; ag.filter = `blur(${3 * u}px)`;
        ag.strokeRect(e, e, S - 2 * e, S - 2 * e); for (const x of P.v) line(ag, x * S, 0, x * S, S); for (const y of P.h) line(ag, 0, y * S, S, y * S);
        ag.filter = 'none';
        const gr = ag.createLinearGradient(0, S, 0, S * 0.7); gr.addColorStop(0, 'rgba(90,90,90,0.8)'); gr.addColorStop(1, 'rgba(90,90,90,0)'); ag.fillStyle = gr; ag.fillRect(0, S * 0.7, S, S * 0.3);
      }
      const r = rg.getImageData(0, 0, S, S).data, a = ag.getImageData(0, 0, S, S).data, b = bg.getImageData(0, 0, S, S).data, g = c.getContext('2d'), out = g.createImageData(S, S), o = out.data;
      for (let i = 0; i < o.length; i += 4) { o[i] = a[i]; o[i + 1] = r[i]; o[i + 2] = b[i]; o[i + 3] = 255; }
      g.putImageData(out, 0, 0);
      return new THREE.CanvasTexture(c);
    });
  },
  // #72: Carbon Alloy's glow on its plated frame, from tier 3: the seams (as mask's) and its chips (rough's chip spots), white
  // where it glows, in the section's own map
  chipGlow(sec) {
    return this.tex(`g:${sec}`, (c, S, u) => {
      const P = BODY_PANEL[sec], g = c.getContext('2d'), e = 7 * u, ws = this.rnd(P.seed * 17 + 5), line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.strokeRect(e, e, S - 2 * e, S - 2 * e);
      for (const x of P.v) line(x * S, e, x * S, S - e);
      for (const y of P.h) line(e, y * S, S - e, y * S);
      g.fillStyle = '#fff'; for (let i = 0; i < 34; i++) { const [x, y] = this.edgeSpot(ws, S, u), r = (2 + ws() * 5) * u; g.beginPath(); g.arc(x, y, r * 0.75, 0, Math.PI * 2); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    });
  },
  // #71: a section's coloured stencil, from tier 2 (lv 2; lv 3 = worn: chipped where the paint chips). A mask, not colours,
  // so it's cached by section and tier like the grey maps and a repaint makes no new map: red = hazard yellow (the
  // chevrons), green = black (the band behind them), blue = the number (in the paint's trim colour). stencilCompile mixes
  // them over the paint, so they show in their own colours on any paint and finish
  stencil(sec, lv) {
    return this.tex(`c:${sec}:${lv}`, (c, S, u) => {
      const P = BODY_PANEL[sec], g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      let x1 = 24 * u; for (let x = 24 * u; x < S - 40 * u; x += 28 * u) x1 = x + 28 * u;
      g.fillStyle = '#00ff00'; g.fillRect(24 * u, S - 46 * u, x1 - 24 * u, 20 * u);
      g.fillStyle = '#ff0000'; this.chevrons(g, S, u);
      g.fillStyle = '#0000ff'; g.font = `900 ${22 * u}px sans-serif`; g.textBaseline = 'top'; g.fillText(P.code, 26 * u, 26 * u);
      if (lv >= 3) {   // the paint's chips (rough's, the same spots) take the stencil off too
        const w = this.rnd(P.seed * 13 + 3); g.fillStyle = '#000';
        for (let i = 0; i < 34; i++) { const [x, y] = this.edgeSpot(w, S, u); g.beginPath(); g.arc(x, y, (2 + w() * 6) * u, 0, Math.PI * 2); g.fill(); }
      }
      const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.userData.stencil = true; return t;
    });
  },
  // #71: the stencil on painted material M: its map is the mask (stencil()), and stencilCompile (one shader for all, by its
  // cache key) mixes it over the colour instead of multiplying; trim = the number's colour, this material's own uniform
  stencilOn(M, trim, rust = 0) {
    let U = this.stU.get(M);
    if (!U) { U = { rbTrim: { value: new THREE.Color() }, rbHazard: { value: new THREE.Color(BODY.hazard) }, rbInk: { value: new THREE.Color(BODY.ink) }, rbMetal: { value: BODY.stencilMetal },
      rbRust: { value: new THREE.Color(METAL.rust) }, rbRustK: { value: 0 } }; this.stU.set(M, U); }
    U.rbTrim.value.set(trim); U.rbRustK.value = rust;   // (#72: iron's rust, 0 or 1)
    if (M.onBeforeCompile !== stencilCompile) { M.onBeforeCompile = stencilCompile; M.customProgramCacheKey = stencilKey; M.needsUpdate = true; }
  },
  // the tier-4 glow masks (white glows, black doesn't): a section's seams and three status lights, or a stack's heat
  mask(sec) {
    return this.tex(`m:${sec}`, (c, S, u) => {
      const P = BODY_PANEL[sec], g = c.getContext('2d'), e = 7 * u, line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      g.strokeStyle = '#fff'; g.lineWidth = 2 * u; g.strokeRect(e, e, S - 2 * e, S - 2 * e);
      for (const x of P.v) line(x * S, e, x * S, S - e);
      for (const y of P.h) line(e, y * S, S - e, y * S);
      g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(S - 30 * u - i * 16 * u, 30 * u, 5 * u, 0, Math.PI * 2); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    });
  },
  heat() {
    return this.tex('m:heat', (c, S) => {
      const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, S);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#555'); gr.addColorStop(0.75, '#000'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    });
  },
  // where mesh o sits: 'legs' | 'torso' | 'arms' | 'core', or null (on the root: the shield bubble)
  secOf(md, o) {
    if (o.userData.sec !== undefined) return o.userData.sec;
    let s = null;
    if (o.userData.core || ['cell', 'cable', 'jet', 'flame'].includes(o.userData.upgrade)) s = 'core';
    else for (let q = o; q && q !== md.root; q = q.parent) {
      if (md.arms.some((A) => A.shoulder === q)) { s = 'arms'; break; }
      if (q === md.pelvis) { s = 'legs'; break; }
      if (q === md.torso) { s = 'torso'; break; }
    }
    return (o.userData.sec = s);
  },
  // a painted mesh's material as MeshPhysicalMaterial (clear-coat, tier 2+) or back to the very MeshStandardMaterial it
  // had (below 2). The swap carries over what paint, finish and power-down set, and moves the mech's references to it
  // (its paint roles and lights), so paint still recolours it and a power-down still darkens it
  paintClass(md, o, phys) {
    const M = o.material; if (!!M.isMeshPhysicalMaterial === phys) return M;
    let N = this.twin.get(M);
    if (!N) { N = phys ? new THREE.MeshPhysicalMaterial() : new THREE.MeshStandardMaterial(); this.twin.set(M, N); this.twin.set(N, M); }
    N.color.copy(M.color); N.roughness = M.roughness; N.metalness = M.metalness; N.emissive.copy(M.emissive); N.emissiveIntensity = M.emissiveIntensity;
    N.envMap = M.envMap; N.envMapIntensity = M.envMapIntensity; N.userData = { ...M.userData }; N.needsUpdate = true;
    if (!phys) { N.normalMap = N.roughnessMap = N.aoMap = N.emissiveMap = null; N.normalScale.setScalar(1); }
    o.material = N;
    for (const R of Object.values(md.paintMats)) for (const [k, v] of R) if (v === M) R.set(k, N);
    for (const L of md.lights) if (L.mat === M) L.mat = N;
    return N;
  },
  // the tiers on model md (player 0's): every section's materials as its tier says, the tier-4 lights and extras.
  // #311: or the tiers T the friend's mech m shows (Two.lookOn), on its model here
  dress(md, T = this.tiers(), m = Game.humans[0]?.mech) {
    if (!md?.paintMats) return null;
    const fin = md.finish ?? null, glowNow = m?.glow ?? 1;
    md.lights = md.lights.filter((L) => !L.tier);
    for (const x of md.tierX || []) x.removeFromParent();
    md.tierX = []; md.pieceMats ||= new Map();
    // #72: what's plated: under the 👑 (finish 'gold') the whole mech, gold; under a metal its frame and trim. W = how the
    // plating wears from tier 3 (the 👑 as gold does)
    const crown = fin === 'gold', MT = crown ? null : METALS.find((q) => q.id === fin) ?? null, W = crown ? 'scratch' : MT?.wear ?? null;
    const gilt = (crown || MT) && md.frameMats ? new Set(md.frameMats.values()) : null;
    const set = (M, k, v) => { if (M[k] !== v) { M[k] = v; M.needsUpdate = true; } };
    const meshes = []; md.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const sec = this.secOf(md, o); if (!sec || o.userData.decal || o.userData.bodyX) continue;
      let M = o.material; if (!M?.isMeshStandardMaterial || M.transparent) continue;
      const t = T[sec], painted = !!o.userData.painted;
      if (!painted && M.emissive.getHex() && !M.userData.tierGlow) continue;   // its own glow (a visor, a vent, a cell): as built
      // an upgrade piece wears the shared mat() cache: as built at tier 0, this mech's own copy (one per section) above.
      // (#71: a painted one, a ram plate, already wears this mech's paint copy, so it's dressed as the paint is)
      if (o.userData.upgrade && !painted) {
        const src = this.src.get(o) ?? M;
        if (!t) { if (o.material !== src) o.material = src; continue; }
        this.src.set(o, src);
        const k = src.uuid + sec; let c = md.pieceMats.get(k);
        if (!c) { c = src.clone(); md.pieceMats.set(k, c); }
        o.material = M = c;
      }
      if (painted) M = this.paintClass(md, o, t >= 2);
      const finOn = painted ? crown || (!!MT && o.userData.paint === 'trim') : !!gilt?.has(M);
      const kind = painted ? (finOn ? (t >= 3 ? 'p-' + W : 'chrome') : 'paint') : finOn && t >= 3 ? 'f-' + W : 'frame';
      const rust = finOn && W === 'rust' && t >= 3 ? 1 : 0;   // (#72: iron's rust, in the stencil shader)
      set(M, 'envMap', t || finOn ? advEnv() : null);
      M.envMapIntensity = finOn ? 1.6 * BODY.fin[t] : t ? BODY.env[t] : 1;
      set(M, 'normalMap', t ? this.normal(sec, Math.min(t, 3), finOn && ['scuff', 'scratch', 'brushed'].includes(W)) : null);
      M.normalScale.setScalar(t ? BODY.normal[t] : 1);
      const rm = this.rough(sec, t, kind);
      M.userData.wearKind = rm ? kind : null; M.userData.plated = finOn;   // (#72: read back by plating())
      set(M, 'roughnessMap', rm); set(M, 'aoMap', t >= 3 ? rm : null);
      // #71: from tier 2 the stencils in colour on the paint (and under a finish): the number in the trim colour, or on a
      // trim-painted part (where trim wouldn't show: the chest plate, knee pads, ram plates) in black ink (Dad's call on #110:
      // option C); gold's own trim under gold. The ink is this material's uniform, not in the map, so the map's cache key
      // (section and tier) still holds and a repaint makes no new map
      if (painted && t >= 2) {
        const pn = md.paintNow || Garage.paintNow(), gold = fin === 'gold', onTrim = o.userData.paint === 'trim';
        set(M, 'map', this.stencil(sec, Math.min(t, 3)));
        this.stencilOn(M, onTrim ? BODY.ink : gold ? ADV.goldTrim : pn.trim, rust);
      } else {
        if (M.map?.userData?.stencil) set(M, 'map', null);
        if (rust) this.stencilOn(M, BODY.ink, 1); else if (this.stU.get(M)) this.stU.get(M).rbRustK.value = 0;   // (#72: a frame part's rust)
      }
      if (M.isMeshPhysicalMaterial) { M.clearcoat = BODY.cc; M.clearcoatRoughness = BODY.ccRough; }
      // tier 4: the paint's seams and status lights glow in the section's colour; heat glows up the exhaust stacks
      const glow = t === 4 && (painted || ['back', 'stack'].includes(o.userData.core)) ? (o.userData.core === 'stack' ? 'heat' : 'seam') : null;
      // #72: Carbon Alloy's plated frame glows faintly cyan in its seams from tier 1, and in its chips too from tier 3 (wear:
      // a light like the tier's, dimmed by a power-down, not one of the section's tier-4 glows)
      const cg = !glow && !painted && finOn && MT?.glow && t >= 1;
      if (glow) {
        const k = glow === 'heat' ? BODY.heat : BODY.seam, S = BODY_SECTIONS.find((q) => q.id === sec);
        M.userData.tierGlow = glow; M.emissive.set(glow === 'heat' ? '#ff6a2a' : S.hex); set(M, 'emissiveMap', glow === 'heat' ? this.heat() : this.mask(sec));
        M.emissiveIntensity = k * glowNow; md.lights.push({ mat: M, k, tier: true, sec });
      } else if (cg) {
        const k = t >= 3 ? METAL.chip : METAL.seam;
        M.userData.tierGlow = 'carbon'; M.emissive.set(MT.glow); set(M, 'emissiveMap', t >= 3 ? this.chipGlow(sec) : this.mask(sec));
        M.emissiveIntensity = k * glowNow; md.lights.push({ mat: M, k, tier: true, sec, wear: true });
      } else if (M.userData.tierGlow) {
        delete M.userData.tierGlow; M.emissive.set(0); set(M, 'emissiveMap', null); M.emissiveIntensity = glowNow;
      }
    }
    // tier 4's extras: an exposed piston up each thigh, a cable bundle down each arm, a hydraulic ram each side of the
    // torso, a bundle across the back
    const X = this.extras(), put = (sec, parent, geo, m, x, y, z, rx = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; o.receiveShadow = true;
      o.userData.bodyX = sec; o.userData.sec = sec; parent.add(o); md.tierX.push(o); return o;
    };
    if (Object.values(T).includes(4)) {
      md.xMats ||= { steel: new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.9, roughness: 0.25 }), cable: new THREE.MeshStandardMaterial({ color: '#232838', metalness: 0.2, roughness: 0.6 }) };
      for (const m of Object.values(md.xMats)) set(m, 'envMap', advEnv());
    }
    // (B2: each leg shape's piston socket. #43: moved out from the thigh's middle by as much as 🦵 motors have thickened the
    // thigh (its radius × the growth), which otherwise swallowed it at motor 3; a leg with no thigh capsule stays put)
    const mk = 0.16 * (md.up?.lv?.motor || 0);
    if (T.legs === 4) for (const L of md.sockLegs) {
      const P = L.sock.piston, r = L.thigh?.geometry?.parameters?.radius ?? 0, d = Math.hypot(P.x, P.z), f = d ? (d + r * mk) / d : 1;
      put('legs', P.p, X.piston, md.xMats.steel, P.x * f, P.y, P.z * f, P.rx);
    }
    // (#42: in the arm set's and the torso's own sockets)
    const AC = md.asock.cable, TR = md.tsock.tram, BC = md.tsock.backCable;
    if (T.arms === 4) for (const A of md.arms) put('arms', A.arm, X.armCable, md.xMats.cable, A.s * AC[0], AC[1], AC[2]);
    if (T.torso === 4) for (const s of [-1, 1]) put('torso', md.torso, X.ram, md.xMats.steel, s * TR.at[0], TR.at[1], TR.at[2], 0, s * TR.rz);
    if (T.core === 4) put('core', md.torso, X.backCable, md.xMats.cable, ...BC);
    md.tierNow = { tiers: T, quality: this.quality() };
    return T;
  },
  // the extras' geometry, made once and shared
  extras() {
    if (this.xGeo) return this.xGeo;
    const tube = (pts, r, n) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p))), n, r, 6);
    return (this.xGeo = {
      piston: new THREE.CylinderGeometry(0.09, 0.09, 1.5, 10),
      armCable: tube([[0, -0.05, 0.3], [0.12, -0.45, 0.4], [0.08, -0.85, 0.32], [0, -1.05, 0.15]], 0.1, 20),
      ram: new THREE.CylinderGeometry(0.11, 0.13, 1.3, 10),
      backCable: tube([[-1.1, 1.65, 1.5], [-0.5, 1.75, 1.78], [0.5, 1.75, 1.78], [1.1, 1.65, 1.5]], 0.11, 24),
    });
  },
  // ---- what the mech shows, read back from its materials: per section, whether every dressed material has a normal map,
  // every frame one a roughness map, ao and reflections; the paint's (or, where the section has none, the frame's)
  // reflection strength, clear-coat and colour; how many tier-4 glows it has and how many are lit now; its extras
  look(md) {
    if (!md?.paintMats) return null;
    const out = Object.fromEntries(BODY_SECTIONS.map((S) => [S.id, { mats: [], paint: null, frame: null }]));
    md.root.traverse((o) => {
      if (!o.isMesh || o.userData.decal || o.userData.bodyX) return;
      const sec = this.secOf(md, o), M = o.material; if (!sec || !M?.isMeshStandardMaterial || M.transparent) return;
      if (!o.userData.painted && M.emissive.getHex() && !M.userData.tierGlow) return;
      const B = out[sec]; B.mats.push({ M, painted: !!o.userData.painted });
      if (o.userData.paint === 'body' && !B.paint) B.paint = M; else if (!o.userData.painted && !o.userData.upgrade && !B.frame) B.frame = M;
    });
    return Object.fromEntries(BODY_SECTIONS.map((S) => {
      const B = out[S.id], rep = B.paint || B.frame, all = (f) => B.mats.length > 0 && B.mats.every(f), lights = md.lights.filter((L) => L.tier && !L.wear && L.sec === S.id);
      return [S.id, { normalMap: all((x) => !!x.M.normalMap), roughnessMap: all((x) => x.painted || !!x.M.roughnessMap), paintRough: B.paint ? !!B.paint.roughnessMap : null, aoMap: all((x) => !!x.M.aoMap),
        envMap: all((x) => !!x.M.envMap), envMapIntensity: rep ? r3(rep.envMapIntensity) : null, clearcoat: B.paint ? (B.paint.isMeshPhysicalMaterial ? r3(B.paint.clearcoat) : 0) : null,
        physical: B.paint ? !!B.paint.isMeshPhysicalMaterial : null, lit: lights.filter((L) => L.mat.emissiveIntensity > 0.1).length, glows: lights.length,
        color: rep ? '#' + rep.color.getHexString() : null, frame: B.frame ? '#' + B.frame.color.getHexString() : null,
        size: rep?.normalMap?.image?.width ?? null, extras: (md.tierX || []).filter((o) => o.userData.bodyX === S.id && o.parent).length, meshes: B.mats.length,
        // #71: the coloured stencils: how many painted materials wear one (of painted), and the paint's (its map's size, and
        // the number's colour; null where it has none)
        stencils: B.mats.filter((x) => x.painted && x.M.map?.userData?.stencil).length, paintedMats: B.mats.filter((x) => x.painted).length,
        stencil: B.paint?.map?.userData?.stencil ? { size: B.paint.map.image.width, trim: '#' + this.stU.get(B.paint).rbTrim.value.getHexString(), shader: B.paint.onBeforeCompile === stencilCompile } : null }];
    }));
  },
  // what model md costs to draw: one call per visible mesh (per material group), and its triangles
  cost(md) {
    let calls = 0, triangles = 0;
    const walk = (o) => {
      if (!o.visible) return;
      if (o.isMesh) { const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; calls += Array.isArray(o.material) ? g.groups.length : 1; triangles += Math.round(n / 3); }
      for (const c of o.children) walk(c);
    };
    if (md) walk(md.root);
    return { calls, triangles };
  },
  status(md = Game.humans[0]?.mech?.model) {
    const T = this.tiers();
    return { tiers: T, rule: this.rule(), hold: this.hold ? { ...this.hold } : null, points: this.points(), bonus: this.bonus(), names:Object.fromEntries(Object.entries(T).map(([k, t]) => [k, BODY.names[t]])),
      quality: this.quality(), mode: this.mode, preview: this.preview, size: BODY.size[this.quality()], mats: this.look(md), cost: this.cost(md), plating: this.plating(md) };
  },
  // #72: the plating as the mech shows it, read back from its materials: finish (as paintLook's), and per section the plated
  // materials (plated), the wear maps on them (kinds: 'p-<wear>' / 'f-<wear>' from tier 3, 'chrome' / 'frame' below), how
  // many wear iron's rust (rust) and how many glow in Carbon Alloy's seams or chips now (glow: lit, of glows)
  plating(md = Game.humans[0]?.mech?.model) {
    if (!md?.paintMats) return null;
    const out = Object.fromEntries(BODY_SECTIONS.map((S) => [S.id, { plated: 0, kinds: new Set(), rust: 0, glows: 0, lit: 0 }]));
    md.root.traverse((o) => {
      const M = o.isMesh && o.material; if (!M?.isMeshStandardMaterial || o.userData.decal || o.userData.bodyX) return;
      const B = out[this.secOf(md, o)]; if (!B || !M.userData.plated) return;
      B.plated++; if (M.userData.wearKind) B.kinds.add(M.userData.wearKind);
      if (this.stU.get(M)?.rbRustK.value) B.rust++;
    });
    for (const L of md.lights) if (L.wear && out[L.sec]) { out[L.sec].glows++; if (L.mat.emissiveIntensity > 0.1) out[L.sec].lit++; }
    return { finish: md.finish ?? null, sections: Object.fromEntries(Object.entries(out).map(([k, B]) => [k, { ...B, kinds: [...B.kinds].sort() }])) };
  },
};

// G2: each upgrade shows on the mech, in its part's colour, more of it at each level:
//   armour  thicker plates (the thigh, shin and skirt plates grow) and a violet plate bolted on per level
//           (the chest, both shins, both shoulders, both flanks)
//   motor   bigger legs (thighs and shins grow) and an orange motor drum on each hip, bigger each level
//   battery a glowing green cell on top of the back per level
//   wiring  a blue cable loop over each shoulder per level
//   spring  a coil spring behind each shin (level 2: longer and thicker)
//   ram     a ram plate on each foot's toes (level 2: bigger, with yellow spikes)
// G4, the advanced parts (adv = { id: unlocked }):
//   jets   a jet nozzle each side of the back, with a flame under each that shows while a mid-air jump burns
//   fusion a glowing core in the chest, in a ring, pulsing
//   shield a see-through bubble round the whole mech while it has hits left to block (md.bubble)
//   (chrome and gold are the finish on the paint: paintMech)
// Built afresh each time: the old pieces come off and the grown meshes go back to their base scale first.
function dressUpgrades(md, lv, adv = {}) {
  if (!md) return null;
  if (md.up) { for (const o of md.up.meshes) o.removeFromParent(); md.lights = md.lights.filter((L) => !md.up.lights.includes(L)); }
  const up = md.up = { meshes: [], lights: [], lv: { ...lv } };
  // (B2: sock = the socket a piece sits in, read back by upgradeLook; a socket's sc scales its piece)
  const put = (kind, parent, o, x = 0, y = 0, z = 0, sock = null) => { o.position.set(x, y, z); o.userData.upgrade = kind; o.userData.socket = sock; parent.add(o); up.meshes.push(o); return o; };
  const at = (kind, name, L, o, dx = 0, dz = 0) => { const P = L.sock[name]; if (P.sc) o.scale.setScalar(P.sc); return put(kind, P.p, o, P.x + dx * (P.sc || 1), P.y, P.z + dz * (P.sc || 1), name); };
  const glow = (hex, k) => { const g = glowMat(hex, k).clone(); up.lights.push({ mat: g, k }); return g; };
  const hex = (id) => PARTS[id].hex, metal = { metalness: 0.55, roughness: 0.4 };
  // (B2: a long plate tagged grow 'xy' thickens across x and grows in y instead, so it doesn't stretch along its length)
  const grow = (o, sx, sz = sx) => { const B = o.userData.base ||= o.scale.clone(); if (o.userData.grow === 'xy') o.scale.set(B.x * sz, B.y * sx, B.z); else o.scale.set(B.x * sx, B.y, B.z * sz); };
  const a = lv.armour || 0, mo = lv.motor || 0, b = lv.battery || 0, w = lv.wiring || 0, sp = lv.spring || 0, ra = lv.ram || 0;
  // B2: whatever the leg shape, its own armour plates and limbs thicken, and the pieces go in its legs' sockets
  // (md.sockLegs: both legs, the front pair on the spider, each track)
  for (const L of md.legs) {
    for (const o of L.armour) grow(o, 1 + 0.1 * a, 1 + 0.2 * a);
    for (const o of L.motor) grow(o, 1 + 0.16 * mo);
  }
  grow(md.skirt, 1 + 0.06 * a, 1 + 0.12 * a);
  // 🛡️ plates bolted on, one set per level (#42: in the torso's and the arm set's own sockets, md.tsock / md.asock)
  const TS = md.tsock, AS = md.asock, C = TS.chest, F = TS.flank, P = AS.plate;
  if (a >= 1) put('plate', md.torso, rbox(...C.size, 0.12, hex('armour'), metal), ...C.at, 'chest').rotation.x = C.rx;
  for (const s of [-1, 1]) {
    // (#91: on every socket leg on this side: one a side on the walker, hopper and tracks, and the Spider's front pair, as
    // before; the Mk II's middle pair too)
    if (a >= 2) for (const L of md.sockLegs.filter((q) => q.s === s)) at('plate', 'plate', L, rbox(0.8, 1.1, 0.24, 0.1, hex('armour'), metal)).rotation.y = L.sock.plate.ry || 0;
    const A = md.arms.find((q) => q.s === s);
    if (a >= 3 && A) put('plate', A.shoulder, rbox(...P.size, 0.12, hex('armour'), metal), s * P.at[0], P.at[1], P.at[2], 'shoulder');
    if (a >= 4) put('plate', md.torso, rbox(...F.size, 0.1, hex('armour'), metal), s * F.at[0], F.at[1], F.at[2], 'flank');
  }
  // ⚙️ a motor drum in each drum socket (the hips; the tracks' drive wheels), with a glowing band
  if (mo) for (const L of md.sockLegs) {
    const r = 0.5 + 0.1 * mo, len = 0.28 + 0.1 * mo, D = L.sock.drum, x = D.s * (D.x + len / 2);
    put('drum', D.p, cyl(r, r, len, hex('motor'), metal, 20), x, D.y, D.z, 'drum').rotation.z = Math.PI / 2;
    put('band', D.p, new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 24), glow(hex('motor'), 1.6)), x, D.y, D.z, 'drum').rotation.y = Math.PI / 2;
  }
  // 🔋 glowing cells on top of the back, between the exhaust stacks
  for (let i = 0; i < b; i++) put('cell', md.torso, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.8, 14), glow(hex('battery'), 2.2)), (i - (b - 1) / 2) * TS.cell.gap, TS.cell.y, TS.cell.z);
  // 🔌 cable loops over the shoulders
  for (let i = 0; i < w; i++) for (const s of [-1, 1]) {
    put('cable', md.torso, new THREE.Mesh(new THREE.TorusGeometry(0.85 - i * 0.2, 0.08 + 0.02 * i, 8, 24, Math.PI), glow(hex('wiring'), 0.8)), s * (TS.cable.x - i * 0.3), TS.cable.y, TS.cable.z).rotation.y = Math.PI / 2;
  }
  // ➰ a coil spring in each spring socket (behind the shins; the tracks' suspension)
  if (sp) for (const L of md.sockLegs) {
    const h = 1.2 + 0.35 * sp, pts = [];
    for (let i = 0; i <= 80; i++) { const t = i / 80, q = t * Math.PI * (8 + 2 * sp); pts.push(new V3(Math.cos(q) * 0.24, (t - 0.5) * h, Math.sin(q) * 0.24)); }
    at('spring', 'spring', L, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.05 + 0.02 * sp, 6), mat(hex('spring'), metal)));
  }
  // 🐏 a ram plate in each ram socket (the toes; the spider's front feet; the tracks' blades). #71: and one on the outside of
  // each forearm (kind 'armram', its spikes 'armspike', in the arm set's own socket md.asock.ram), so the feet's counts read as
  // before. Every plate is painted (the trim role) and takes the finish, and each section's plates share one source material
  // of this model's own (md.ramSrc: made once, kept through every rebuild), so the feet's (legs) and the arms' (arms) each
  // get their own painted copy and wear their own section's tier
  const ramMat = (sec) => ((md.ramSrc ||= {})[sec] ||= new THREE.MeshStandardMaterial({ color: hex('ram'), metalness: 0.8, roughness: 0.25 }));
  const painted = (o, sec) => { o.material = ramMat(sec); o.userData.paint = 'trim'; return o; };
  if (ra) for (const A of md.arms) {
    const R = md.asock.ram, x = A.s * R.x[A.s < 0 ? 0 : 1];
    put('armram', A.fore, painted(rbox(0.22, 0.5 + 0.15 * ra, 1.3 + 0.25 * ra, 0.08, hex('ram')), 'arms'), x, R.y, R.z, 'arm');
    if (ra >= 2) for (const z of [-0.4, 0.4]) put('armspike', A.fore, new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 10), mat('#ffd83d')), x + A.s * 0.36, R.y, R.z + z, 'arm').rotation.z = -A.s * Math.PI / 2;
  }
  if (ra) for (const L of md.sockLegs) {
    painted(at('ram', 'ram', L, rbox(1.3 + 0.25 * ra, 0.5 + 0.15 * ra, 0.3, 0.1, hex('ram'), { metalness: 0.8, roughness: 0.25 })), 'legs');
    if (ra >= 2) for (const x of [-0.4, 0.4]) { const R = L.sock.ram, sc = R.sc || 1, o = put('spike', R.p, new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 10), mat('#ffd83d')), R.x + x * sc, R.y, R.tip, 'ram'); o.rotation.x = -Math.PI / 2; if (R.sc) o.scale.setScalar(sc); }
  }
  // 🥷 (#120) jet boots: a nozzle at each heel (in the foot the ram socket is on, behind the toe), longer at level 2, with a
  // glowing ring round its mouth (kind 'boot', socket 'heel')
  const jb = lv.jetboots || 0;
  if (jb) for (const L of md.sockLegs) {
    const R = L.sock.ram, sc = R.sc || 1, z = R.z * -0.45, len = (0.4 + 0.2 * jb) * sc;
    put('boot', R.p, cyl(0.2 * sc, 0.28 * sc, len, '#2a2f40', metal, 14), R.x, R.y + 0.35 * sc, z, 'heel').rotation.x = Math.PI / 2;
    put('boot', R.p, new THREE.Mesh(new THREE.TorusGeometry(0.27 * sc, 0.06 * sc, 6, 18), glow(hex('jetboots'), 2.2)), R.x, R.y + 0.35 * sc, z + len / 2, 'heel');
  }
  // 🚀 jet nozzles on the back, a flame under each (shown while the second jump burns)
  md.flames = [];
  if (adv.jets) for (const s of [-1, 1]) {
    const J = TS.jet;
    put('jet', md.torso, cyl(0.26, 0.36, 0.7, '#3a4157', metal, 16), s * J.at[0], J.at[1], J.at[2]);
    const f = put('flame', md.torso, new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.6, 14), glow(ADVANCED[1].hex, 3)), s * J.at[0], J.fy, J.at[2]);
    f.rotation.x = Math.PI; f.visible = false; md.flames.push(f);
  }
  // ⚡ the fusion core in the chest
  md.core = null;
  if (adv.fusion) {
    const K = TS.core;
    md.core = put('core', md.torso, new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), glow(ADVANCED[2].hex, 3.2)), ...K.at);
    put('ring', md.torso, new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 8, 28), mat('#b9c0cf', metal)), K.at[0], K.at[1], K.ring);
  }
  // 🛡️ the shield bubble (no shadow; syncMechModel shows it while hits are left, brighter as it blocks one)
  md.bubble = null;
  if (adv.shield) {
    md.bubble = put('bubble', md.root, new THREE.Mesh(new THREE.SphereGeometry(5.4, 32, 20),
      new THREE.MeshBasicMaterial({ color: ADVANCED[3].hex, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending })), 0, 4.2, 0);
  }
  for (const o of up.meshes) o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } });
  if (md.bubble) { md.bubble.castShadow = false; md.bubble.receiveShadow = false; }
  md.lights.push(...up.lights);
  if (md.paintMats) adoptPaint(md);   // #71: the ram plates join the paint (paintMech then colours them, and the finish)
  return up;
}
// what the upgrade pieces on model md are, read back from the model: how many of each kind are on it
// (plate, drum, band, cell, cable, spring, ram, spike), the grown scales, and the glowing pieces it lights
// #42: the torso and arm shapes on model md, read back from the model as it stands now (its matrices updated first): the
// shapes; the decal spots (each one's world position, on the torso or a shoulder, shown or not); the world position of each
// muzzle, each muzzle flash, the muzzle light, the 🧲 pod, the badge and the cockpit; and for player m, where each weapon's
// rounds would start now (gunPose at the arm set's sockets: the cannon's two barrels, the rail gun, the 🧲 pod)
function shapeLook(md, m) {
  if (!md?.tsock) return null;
  md.root.updateMatrixWorld(true);
  const v = new V3(), wp = (o) => { o.getWorldPosition(v); return [r3(v.x), r3(v.y), r3(v.z)]; }, xyz = (g) => [r3(g.from.x), r3(g.from.y), r3(g.from.z)];
  const planes = md.decals?.planes ?? [];
  const S = m?.shot;
  return { torsoShape: md.torsoShape, armShape: md.armShape,
    decalSpots: planes.length ? planes.map((q) => ({ on: q.parent === md.torso ? 'torso' : 'shoulder', at: wp(q), shown: q.visible })) : md.sockets.map(([parent, pos]) => ({ on: parent === md.torso ? 'torso' : 'shoulder', at: null, shown: false, local: pos })),
    muzzles: md.muzzles.map(wp), flashes: md.flashes.map((f) => wp(f.g)), muzzleLight: md.muzzleLight ? wp(md.muzzleLight) : null, pod: md.pod ? wp(md.pod) : null,
    badge: md.pilot ? wp(md.pilot.badge) : null, cockpit: wp(md.cockpit),
    shots: m && S ? { gun: [xyz(gunPose(m, S.gun - S.spread, S.y)), xyz(gunPose(m, S.gun + S.spread, S.y))], rail: xyz(gunPose(m, S.gun, S.y)), em: xyz(gunPose(m, -S.pod, S.podY)) } : null };
}
function upgradeLook(md) {
  if (!md?.up) return null;
  const kinds = {}; for (const o of md.up.meshes) if (o.parent) kinds[o.userData.upgrade] = (kinds[o.userData.upgrade] || 0) + 1;
  const L0 = md.sockLegs[0];
  // B2: the leg shape, each piece kind's sockets (the leg sockets: drum, spring, ram, plate; or where on the body: chest,
  // shoulder, flank, torso for the rest), how many pieces sit in each leg socket, and the legs' pose now (syncMechModel)
  const sockets = {}, inSocket = {};
  for (const o of md.up.meshes) if (o.parent) {
    const k = o.userData.upgrade, s = o.userData.socket || (k === 'bubble' ? 'root' : 'torso');
    (sockets[k] ||= []).includes(s) || sockets[k].push(s);
    if (['drum', 'spring', 'ram', 'plate'].includes(o.userData.socket)) inSocket[s] = (inSocket[s] || 0) + 1;
  }
  return { pieces: md.up.meshes.filter((o) => o.parent).length, kinds, plateDepth: r3(L0.plateRef.scale.z), legWidth: r3(L0.limbRef.scale.x),
    lit: md.lights.filter((L) => md.up.lights.includes(L)).length, legs: md.legShape, sockets, inSocket, pose: md.pose ? { ...md.pose } : null,
    legCount: md.legCount, sockLegs: md.sockLegs.length, feet: feetLook(md) };   // (#91)
}
// #91: the Spider's feet as the model has them now, for the hooks' gait checks: each foot's height (m) over the pelvis's
// lowest foot, read from the model's own matrices in the pelvis's frame (so the body's bob and sway don't count), and which
// are planted (within 5 cm of the lowest) or up. null on a shape without the Spider's feet.
function feetLook(md) {
  if (md?.legShape !== 'spider') return null;
  const pel = md.legs[0].base.parent, v = new V3(); pel.updateMatrixWorld(true);
  const inv = pel.matrixWorld.clone().invert(), y = md.legs.map((L) => v.setFromMatrixPosition(L.foot.matrixWorld).applyMatrix4(inv).y), lo = Math.min(...y);
  const h = Object.fromEntries(md.legs.map((L, i) => [L.name, r3(y[i] - lo)]));
  return { h, planted: md.legs.filter((L) => h[L.name] < 0.05).map((L) => L.name), up: md.legs.filter((L) => h[L.name] >= 0.05).map((L) => L.name) };
}
// G2: whoever is playing's upgrades on player 0's mech: energy (a rise in maxHealth is a rise in health too, so
// buying 🛡️ on a full mech fills it to the new top; a powered-down mech stays at 0), top speed (its own spec),
// and the look. m.upg = the levels the weapons, the kick, self-repair and the jump read.
// G4: and whoever is playing's advanced parts: m.adv = { id: unlocked } (the jets, the fusion core, the shield, the 👑; #72: the
// plating metals in m.metal, the best one's energy), the finish (md.finish), and the squad's gold glow. The shield fills when it's first on for this child.
// B2: and whoever is playing's leg shape: the model is rebuilt with it if it's not on already (swapModel), and its trade-off
// (m.fx, shapeFx) goes into the stats: energy added after the armour cap, and top speed, acceleration and leg turn in the
// mech's own spec (the base mech × the shape × the motors). The kick, the jump, walking damage and knock-back read m.fx.
// A leg swap (opts.swap, from Shapes.equip) keeps the damage taken: the areas stay as they are and health is max minus
// it, never below 1 (so a round trip gives back the same health, and a swap never powers the mech down). On a smaller
// shape near 0 the areas can then hold more than max − health; hurtIn and repairSelf only offer what health has room for.
// #68: a child switch (pickChild) does the same, so switching to a child with less energy and back doesn't heal the mech.
function applyUpgrades(opts = {}) {
  const h = Game.humans[0], m = h?.mech; if (!m) return null;
  const shape = Shapes.rec().legs, legN = Shapes.legCount();   // (#91: and the Spider's legs, 4 or 6)
  const tsh = Shapes.rec().torso, ash = Shapes.rec().arms;      // (#42: and the torso and arm shapes)
  if (m.model.legShape !== shape || (shape === 'spider' && m.model.legCount !== legN) || m.model.torsoShape !== tsh || m.model.armShape !== ash) swapModel(h, shape, legN, tsh, ash);
  const fx = m.fx = shapeFx(shape, shape === 'spider' && legN === 6);
  // #42: the torso's and the arm set's trade-offs (m.tfx, m.afx), and where the arm set's rounds start (m.shot)
  const tfx = m.tfx = torsoFx(tsh), afx = m.afx = armFx(ash); m.shot = shotSock(tsh, ash);
  const lv = m.upg = upLevels(Garage.rec());
  const adv = m.adv = Object.fromEntries(ADVANCED.map((A) => [A.id, Garage.has(A.id)]));
  const who = Game.child?.id ?? null;
  if (!adv.shield) { m.shield = 0; m.shieldFor = null; } else if (m.shieldFor !== who) { m.shield = ADV.shield; m.shieldFor = who; }
  // #72: the plating's energy is the best metal earned's, whichever one is shown (m.metal: earned, best, shown, bonus, crown)
  const mt = m.metal = metalsOf(Garage.rec());
  const max = MECH_HEALTH + UPGRADE.energy * lv.armour + mt.bonus + fx.energy + tfx.energy, d = max - m.maxHealth;   // (#42: the torso's energy too)
  if (d) {
    m.maxHealth = max;
    if (m.state === 'down') m.damage.hull = Math.max(0, m.damage.hull + d);
    else if (opts.swap) m.health = Math.max(1, max - AREAS.reduce((t, k) => t + m.damage[k], 0));
    else {
      m.health = clamp(m.health + d, 1, max);
      // a fall in energy here takes it from the areas, so health is still max minus the damage (a child switch keeps them: opts.swap)
      let over = AREAS.reduce((t, k) => t + m.damage[k], 0) - (max - m.health);
      for (const k of AREAS) { const cut = Math.min(m.damage[k], Math.max(0, over)); m.damage[k] -= cut; over -= cut; }
    }
  }
  // (#42: the torso's top speed and torso swing too)
  // (#120: and the 🥷 jet boots' top speed, NINJA.boots.speed a level; at level 0 the spec is as it was)
  m.spec = lv.motor || lv.jetboots || shape !== 'walker' || tsh !== 'standard' ? { ...MECH, topSpeed: MECH.topSpeed * (1 + UPGRADE.speed * lv.motor) * (1 + NINJA.boots.speed * lv.jetboots) * fx.topSpeed * tfx.topSpeed, accel: MECH.accel * fx.accel,
    legTurn: MECH.legTurn * fx.legTurn, turnSlow: fx.turnSlow, torsoTurn: MECH.torsoTurn * tfx.torsoTurn } : undefined;
  dressUpgrades(m.model, lv, adv);
  // (#72: the finish is 'gold' while the 👑 is on (the whole mech gold, as G4's was), else the metal shown, or null)
  m.model.finish = mt.crown.on ? 'gold' : mt.shown;
  paintMech(m.model, Garage.paintNow());   // G3: and their paint (G4: in its finish)
  squadGlow();
  return lv;
}
// B2: put leg shape `shape` on player h's mech: a whole new model (buildMech), so the paint, finish, tiers, lights and decals
// are all made afresh for it by applyUpgrades. The 💤 sprite and the pilot move over; the old model's own geometry is freed.
function swapModel(h, shape, legN = null, torsoShape = 'standard', armShape = 'standard') {   // (#42: and the torso and arms)
  const m = h.mech, old = m.model, md = buildMech(PAINT, shape, legN, torsoShape, armShape);
  scene.remove(old.root); scene.add(md.root);
  if (old.icon) { md.root.add(old.icon); md.icon = old.icon; }
  m.model = md;
  if (h.pilot) setPilot(h, h.pilot);
  const keep = new Set(Object.values(Body.xGeo || {})); md.root.traverse((o) => { if (o.geometry) keep.add(o.geometry); });
  old.root.traverse((o) => { if (o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
  if (old.treads) old.treads.tex.dispose();
  old.pilot?.badge.material.map?.dispose();   // (its portrait: the new model's pilot has its own)
  syncMechModel(m);
  return md;
}
// B2: the body shop. Whoever is playing's shapes (rec.garage.body: equipped legs / torso / arms, and the shapes unlocked),
// what unlocking each needs, and equipping one (the 🦿 tab's cards, keys and pad, and __rb.body()). Swapping is free.
const Shapes = {
  rec() { return bodyRec(Garage.rec()); },
  // the trophy wall's lifetime count of shape S's part
  have(S) { return S.part ? Garage.rec().trophies[S.part]?.n || 0 : 0; },
  open(S) { return !S.part || this.rec().unlocked.includes(S.id); },
  // (#89: have / need are the old trophy-count rule's, kept for the one-time latch; build = how far its build project has got)
  offer() { return Object.fromEntries(LEG_SHAPES.map((S) => [S.id, { unlocked: this.open(S), have: this.have(S), need: S.need, part: S.part, build: S.part ? Builds.brief(S.id) : null }])); },
  // #42: the torso's or the arms' shapes the same way (no trophy count: built only)
  offerOf(sec) { return sec === 'legs' ? this.offer() : Object.fromEntries(BODY_SHAPES[sec].map((S) => [S.id, { unlocked: this.open(S), part: S.part, build: S.part ? Builds.brief(S.id) : null }])); },
  // #89: builds = whoever is playing's build projects as saved ({ [shape]: { parts, step } }), trophyLatch = the one-time latch done
  // #91: mk2 = the Spider Mk II: open (its blueprint shows: the Spider is built), built, on (the Spider wears 6 legs; it
  // counts whichever legs are equipped), legs (4 or 6, as saved) and its build's brief
  // #42: torso / arms = those sections' offers (offerOf)
  // #43: tierUps = the tier-ups queued (not yet played in the garage) and played (the last 20), seen = the tiers last checked,
  // playing = the ones the lift is playing now, toast = the in-play toast as shown (TierToast.dom); next = each section's
  // next-tier need (Body.next)
  tierStatus() { const b = this.rec();
    return { queued: b.tierUps.filter((u) => !u.played).map((u) => ({ ...u })), played: b.tierUps.filter((u) => u.played).map((u) => ({ ...u })), seen: { ...b.tierSeen },
      playing: Garage.tcheer ? Garage.tcheer.map((u) => ({ ...u })) : null, flipped: Garage.tflipped, toast: TierToast.dom() }; },
  // #70: fresh = shapes built with the garage shut (only the hooks can), waiting for its cheer (in garage.fresh)
  status() { const b = this.rec(); return { fresh: (Garage.rec().fresh ?? []).filter((id) => b.unlocked.includes(id)),
    tierUps: this.tierStatus(), next: Body.next(), equipped: { legs: b.legs, torso: b.torso, arms: b.arms }, unlocked: b.unlocked.slice(), offer: this.offer(), torso: this.offerOf('torso'), arms: this.offerOf('arms'), builds: JSON.parse(JSON.stringify(b.builds)), trophyLatch: !!b.trophyLatch,
    mk2: { open: this.open(legShapeOf('spider')), built: upBuilt(b, 'mk2'), on: b.spiderLegs === 6, legs: b.spiderLegs, wearing: b.legs === 'spider' ? b.spiderLegs : null, build: Builds.brief('mk2') } }; },
  // #91: how many legs the Spider wears (4, or 6 once its Mk II is built and switched on)
  legCount() { return this.rec().spiderLegs; },
  // #91: switch the Spider between 4 and 6 legs (n = 4 | 6; left out, the other one): the card's toggle, keys, pad and
  // __rb.spiderLegs. Saved per child at once. If the Spider's on, the model swaps (the damage taken kept, as a leg swap).
  // Refused with nothing changed: 'not built' (no Mk II yet), 'no such legs'.
  setLegs(n) {
    const b = this.rec(), want = n == null ? (b.spiderLegs === 6 ? 4 : 6) : Number(n);
    let res = null;
    if (want !== 4 && want !== 6) res = { ok: false, why: 'no such legs', legs: n };
    else if (!upBuilt(b, 'mk2')) res = { ok: false, why: 'not built', legs: want, build: Builds.brief('mk2') };
    if (res) { if (!Game.manual) Sfx.buzz(); Garage.flash(null, 'bad', '.lcard[data-shape="spider"] .lmk2'); return res; }
    const was = b.spiderLegs; b.spiderLegs = want; Facts.save();
    if (b.legs === 'spider') applyUpgrades({ swap: true });
    if (Garage.on) { Garage.dress(); Garage.draw(); Garage.flash(null, 'got', '.lcard[data-shape="spider"]'); }
    if (!Game.manual && was !== want) { Sfx.mendParts(); Sfx.tone(want === 6 ? 523 : 392, 0.12, 'square', 0.06, want === 6 ? 1046 : 784, 0.25); }
    return { ok: true, legs: want, was, wearing: b.legs === 'spider' };
  },
  // put shape `shape` (an id, icon or name) on section `section` ('legs' | 'torso' | 'arms'). Refused, with nothing changed:
  // why 'no such shape' (or section), or 'locked' with what unlocking it needs (have / need of its part)
  // #42: the torso and arms too (by id, icon, name or alias: 'dome', 'cannon'); a torso or arm shape not built yet is 'locked'
  // with its build's brief, as a leg shape is
  equip(section, shape) {
    const list = BODY_SHAPES[section];
    const S = list ? shapeOf(section, shape) : null;
    let res = null;
    if (!list || !S) res = { ok: false, why: 'no such shape', section, shape };
    else if (!this.open(S)) res = { ok: false, why: 'locked', section, shape: S.id, part: S.part, ...(section === 'legs' ? { have: this.have(S), need: S.need } : {}), build: Builds.brief(S.id) };
    if (res) {
      if (!Game.manual) Sfx.buzz();
      if (S) Garage.flash(null, 'bad', `.lcard[data-sec="${section}"][data-shape="${S.id}"]`);
      return res;
    }
    const b = this.rec(), was = b[section];
    b[section] = S.id; Facts.save();
    applyUpgrades({ swap: true });   // (#42: a torso swap keeps the damage taken too, as a leg swap does; arms don't change energy)
    if (Garage.on) { Garage.dress(); Garage.draw(); Garage.flash(null, 'got', `.lcard[data-sec="${section}"][data-shape="${S.id}"]`); }
    if (!Game.manual && was !== S.id) { Sfx.mendParts(); Sfx.tone(392, 0.12, 'square', 0.06, 784, 0.25); }
    return { ok: true, section, shape: S.id, was };
  },
};
// #89: the body shop's build projects (BUILDS). Whoever is playing's builds live in rec.garage.body.builds (bodyRec keeps
// them sane); Guest's are in Guest's record, which is never saved, so they last only for the session. Parts go in one at a
// time onto the frame's spots, in order (spot k of a part is filled once more than k of it are in, so the next one in is
// always spot `in`: the one that glows): from the bag, spent at once and saved. A job is a board of plugs and ports
// (Builds.job), kept here so it works with the garage shut (the hooks); a wrong link buzzes, shows what went wrong, and costs
// nothing. The garage's 🦿 tab draws all of it (Garage.drawBuild) and the lift shows the frame filling in (Garage.frameOf).
const Builds = {
  job: null,      // the job board open now: { shape, step, who, job, mode, round, rounds, boards, tries, miss, log }
  // shape id's build as saved ({ parts, step }); made (with ||=) only for a shape with a recipe, and only when write is set
  rec(id, write = false) {
    const b = Shapes.rec();
    if (write && buildOf(id)) return (b.builds[id] ||= { parts: {}, step: 0 });
    return b.builds[id] ?? { parts: {}, step: 0 };
  },
  // (#91: an upgrade project, the Mk II, is built once its last step's done; a leg shape once it's unlocked)
  built(id) { const S = buildProjOf(id); return !!S && (S.of ? upBuilt(Shapes.rec(), S.id) : Shapes.open(S)); },
  // #91: why a project can't be started yet: an upgrade needs the shape it upgrades built first ('spider first'); null if it can
  locked(id) { const S = buildProjOf(id); return S?.of && !this.built(S.of) ? S.of + ' first' : null; },
  // the step the build is on (an index into its recipe; its length once all are done)
  stepOf(id) { const R = buildOf(id); return R ? (this.built(id) ? R.length : this.rec(id).step) : 0; },
  // what a card needs: soon = no recipe (none since #90, when the Tracks and Spider got theirs; kept as a guard), built,
  // parts in / needed in all, steps done / how many
  brief(id) {
    const R = buildOf(id), B = this.rec(id), built = this.built(id);
    if (!R) return { soon: true, built, parts: {}, need: {}, step: 0, steps: 0 };
    const need = buildNeed(id), parts = Object.fromEntries(Object.keys(need).map((p) => [p, built ? need[p] : B.parts[p] || 0]));
    return { soon: false, built, parts, need, step: this.stepOf(id), steps: R.length };
  },
  // the hooks' view: the recipe, the parts in so far, every step (kind, its parts or job, done, current), the bag, the job board
  status(id) {
    const S = buildProjOf(id); if (!isProj(S)) return { ok: false, why: 'no such shape', shape: id };
    const R = buildOf(S.id) || [], br = this.brief(S.id), k = br.step;
    return { ok: true, shape: S.id, soon: br.soon, built: br.built, step: k, steps: R.length, parts: br.parts, need: br.need,
      recipe: R.map((st, i) => ({ kind: st.kind, parts: st.parts ? { ...st.parts } : undefined, job: st.job, done: i < k, current: i === k && !br.built })),
      current: R[k] && !br.built ? { kind: R[k].kind, job: R[k].job, index: k } : null, of: S.of ?? null, locked: this.locked(S.id),
      bag: { ...Game.bag }, job: this.job && this.job.shape === S.id ? this.jobState() : null, open: Garage.on && Garage.bp === S.id,
      look: this.look(S.id), saved: JSON.parse(JSON.stringify(Shapes.rec().builds[S.id] ?? null)) };
  },
  // what the lift's frame shows for shape id, from the build's state (the same rule the 3D and the spots use): per part, which
  // spots are filled and which are ghost; wired once its first job is done; moving once its last is (and through the cheer);
  // jobs = [done, how many] (#90: the Spider has 3)
  look(id) {
    const R = buildOf(id); if (!R) return null;
    const br = this.brief(id), spots = Garage.spotList(id), filled = [], ghost = [];
    for (const sp of spots) (sp.k < (br.parts[sp.part] || 0) ? filled : ghost).push(sp.part + ':' + sp.k);
    const jobs = R.map((st, i) => (st.kind === 'job' ? i : -1)).filter((i) => i >= 0);
    return { ghost, filled, spots: spots.length, wired: jobs.length > 0 && br.step > jobs[0], moving: br.step >= R.length, done: br.built,
      jobs: [jobs.filter((i) => i < br.step).length, jobs.length] };
  },
  // why shape id's build can't take n of part now (null if it can)
  refuse(id, part, n) {
    const S = buildProjOf(id), R = S && buildOf(S.id);
    if (!isProj(S)) return { why: 'no such shape' };
    if (!R) return { why: 'coming soon' };
    if (this.built(S.id)) return { why: 'built' };
    if (this.locked(S.id)) return { why: this.locked(S.id) };
    const k = this.stepOf(S.id), st = R[k];
    if (st.kind !== 'parts') return { why: 'job first', job: st.job };
    if (!PARTS[part]) return { why: 'no such part', part };
    const need = buildNeed(S.id, k)[part] || 0, have = this.rec(S.id).parts[part] || 0;
    if (!need || have >= need) return { why: 'not needed', part, in: have, need };
    if (have + n > need) return { why: 'too many', part, in: have, need, n };
    if ((Game.bag[part] || 0) < n) return { why: 'not enough parts', part, bag: Game.bag[part] || 0, n };
    return null;
  },
  // put n of part into shape id's build (a drop on its glowing spot, a key / pad pick, or __rb.buildPut): spent from the bag at
  // once, saved, never given back. When the step's parts are all in, the build moves on to its next step.
  put(id, part, n = 1) {
    const S = buildProjOf(id); n = Math.max(1, Math.floor(Number(n) || 1));
    const P = PARTS[part] ? part : Object.keys(PARTS).find((k) => PARTS[k].icon === part || PARTS[k].ic === part) ?? part;
    const no = this.refuse(id, P, n);
    if (no) { if (!Game.manual) Sfx.buzz(); Garage.flash(null, 'bad', `.bpart[data-part="${P}"]`); return { ok: false, shape: S?.id ?? id, ...no }; }
    const B = this.rec(S.id, true);
    Game.bag[P] -= n; if (!Game.bag[P]) delete Game.bag[P];
    B.parts[P] = (B.parts[P] || 0) + n;
    const k = B.step, need = buildNeed(S.id, k), full = Object.entries(need).every(([p, v]) => (B.parts[p] || 0) >= v);
    if (full) B.step = k + 1;
    Facts.save();
    if (!Game.manual) { Sfx.noise(0.05, 0.3, 1400, 0, 2); Sfx.tone(180, 0.1, 'square', 0.08, 120); if (full) Sfx.mendParts(); }   // a clank
    const done = B.step >= buildOf(S.id).length;
    if (Garage.on) {
      if (Garage.bpick === P && (B.parts[P] >= (need[P] || 0) || !Game.bag[P])) Garage.bpick = null;
      if (full) { Garage.bpick = null; Garage.bcur = 0; Garage.bsel = -1; }
      Garage.draw(); Garage.flash(null, 'got', `.bpart[data-part="${P}"]`);
    }
    if (done) this.finish(S.id);
    return { ok: true, shape: S.id, part: P, n, in: B.parts[P], need: need[P], left: Game.bag[P] || 0, step: B.step, next: done ? null : buildOf(S.id)[B.step].kind, built: done };
  },
  // ---- jobs. A board is a set of plugs and ports; each plug with want >= 0 must be linked to that port (a plug with want -1
  // is a wrong choice: a spring that misses the pad). mode = the child's Quick Fix setting: in math wiring a plug shows a
  // fact and a port its answer; in colour wiring both show a wire's colour and shape. Rounds come one after another.
  // BUILD_JOBS deals each job's boards and says what a wrong link does (#90).
  // the job for shape id's current step, made fresh if there's none for it (or it's someone else's, or another step's)
  jobFor(id) {
    const S = buildProjOf(id), R = S && buildOf(S.id); if (!R || this.built(S.id) || this.locked(S.id)) return null;
    const k = this.stepOf(S.id), st = R[k]; if (st?.kind !== 'job') return null;
    const who = Game.child?.id ?? null, mode = wiringMode(), J = this.job;
    if (J && J.shape === S.id && J.step === k && J.who === who && J.mode === mode) return J;
    // (#91: ctx.step = the recipe's step, which tells a job about the Mk II's legs: legwire's legs, gait's tripod, balance's motors)
    const JD = BUILD_JOBS[st.job], rounds = JD.rounds, ctx = { step: st }, boards = [];
    for (let r = 0; r < rounds; r++) boards.push(JD.deal(mode, r, ctx));
    // (#102: last = when the board was last free to answer: made, last answered, or back in view; the answer clock)
    return (this.job = { shape: S.id, step: k, who, job: st.job, ic: st.ic, mode, round: 0, rounds, boards, tries: 0, miss: null, log: [], last: Facts.now(), view: null });
  },
  // why there's no job for shape id now
  noJob(id) {
    const S = buildProjOf(id), R = S && buildOf(S.id);
    if (!isProj(S)) return 'no such shape';
    if (!R) return 'coming soon';
    if (this.built(S.id)) return 'built';
    if (this.locked(S.id)) return this.locked(S.id);
    return R[this.stepOf(S.id)]?.kind === 'parts' ? 'parts first' : 'no job';
  },
  // link plug i to port j on the job's board now. Right: it goes in (clank); when every plug that's wanted is in, the round
  // is done, and after the last round the job's step is done (saved). Wrong: a buzz and the miss shown (BUILD_JOBS' miss:
  // e.g. the spring went 'over' or 'under' the pad, the gear 'stall's or is 'slow', or the plug and port don't match):
  // nothing is spent, try again.
  // #102: in math wiring every link answers the plug's fact, as a Quick Fix wire does (Facts.answer: it lands in the
  // child's record and today's practice, and moves the fact's stage). Timed from when the board was last free to answer
  // (J.last; ms overrides it, for tests). A table cheer or an unlock's toast it brings is held while the garage is open.
  link(id, i, j, ms) {
    const J = this.jobFor(id); if (!J) return { ok: false, why: this.noJob(id) };
    const Bd = J.boards[J.round], p = Bd.plugs[i], q = Bd.ports[j];
    if (!p || !q) return { ok: false, why: 'no such plug or port', plug: i, port: j };
    if (Bd.links[i] >= 0) return { ok: false, why: 'in already', plug: i };
    J.tries++;
    const fact = J.mode === 'math' && p.fact ? this.answerFact(J, Bd, i, j, ms) : null;
    if (p.want !== j) {
      J.miss = { plug: i, port: j, how: BUILD_JOBS[J.job].miss(p, q, Bd, j) };
      J.log.push({ round: J.round, plug: i, port: j, right: false, ...(fact ? { key: fact.key, value: fact.value, ms: fact.ms } : {}) });
      if (!Game.manual) Sfx.buzz();
      if (Garage.on) { Garage.bsel = -1; Garage.draw(); Garage.flash(null, 'bad', `.bplug[data-plug="${i}"]`); }
      return { ok: false, why: 'wrong', miss: J.miss.how, plug: i, port: j, round: J.round, fact };
    }
    Bd.links[i] = j; J.miss = null; J.log.push({ round: J.round, plug: i, port: j, right: true, ...(fact ? { key: fact.key, value: fact.value, ms: fact.ms } : {}) });
    const roundDone = Bd.plugs.every((pl, k) => pl.want < 0 || Bd.links[k] >= 0);
    let stepDone = false;
    if (roundDone) {
      if (J.round + 1 < J.rounds) J.round++;
      else { stepDone = true; this.rec(J.shape, true).step = J.step + 1; Facts.save(); this.job = null; }
    }
    if (!Game.manual) { Sfx.noise(0.05, 0.3, 1400, 0, 2); Sfx.tone(523, 0.1, 'square', 0.06, 784, 0.2); if (stepDone) Sfx.mendParts(); }
    const built = stepDone && this.rec(J.shape).step >= buildOf(J.shape).length;
    if (Garage.on) { Garage.bcur = 0; Garage.bsel = -1; Garage.draw(); }
    if (built) this.finish(J.shape);
    return { ok: true, plug: i, port: j, roundDone, round: J.round, stepDone, step: this.stepOf(J.shape), built, fact };
  },
  // #102: record plug i's fact as answered by linking it to port j: the value the link says it is. Right: its answer. Wrong:
  // the port's answer (a decoy's, or the tripod's first answer not linked yet), or for a battery the load still to go on it
  // (never the plug's, or the link would be right). Returns what Facts.answer said (null with nobody playing).
  answerFact(J, Bd, i, j, ms) {
    const p = Bd.plugs[i], q = Bd.ports[j], now = Facts.now(), t = ms ?? Math.max(0, now - (J.last ?? now));
    J.last = now;
    let value = p.fact.answer;
    if (p.want !== j) {
      if (q.target != null) value = q.target - BUILD_JOBS.balance.sum(Bd, j);
      else if (Array.isArray(q.answer)) value = q.answer.find((a) => !Bd.plugs.some((pl, k) => Bd.links[k] === j && pl.fact?.answer === a)) ?? q.answer[0];
      else value = q.answer;
      if (value === p.fact.answer) value = null;   // (can't happen: a safety net, so a wrong link is never a right answer)
    }
    const res = Facts.rec ? Facts.answer(p.fact, value, t) : null;
    return res && { key: res.key, value, right: res.right, from: res.from, to: res.to, ms: Math.round(t), cheer: res.cheer, unlocked: res.unlocked };
  },
  // the right link for the board now's next wanted plug, as [plug, port] (the hooks' default answer)
  answer(id) {
    const J = this.jobFor(id); if (!J) return null;
    const Bd = J.boards[J.round], i = Bd.plugs.findIndex((p, k) => p.want >= 0 && Bd.links[k] < 0);
    return i >= 0 ? [i, Bd.plugs[i].want] : null;
  },
  // a wrong link on the board now (a plug and a port that don't go together, one that shows the job's idea when the job
  // says which: BUILD_JOBS' wrong), for tests
  wrong(id) {
    const J = this.jobFor(id); if (!J) return null;
    const Bd = J.boards[J.round], pick = BUILD_JOBS[J.job].wrong?.(Bd);
    if (pick) return pick;
    for (let i = 0; i < Bd.plugs.length; i++) if (Bd.links[i] < 0) for (let j = 0; j < Bd.ports.length; j++) if (Bd.plugs[i].want !== j) return [i, j];
    return null;
  },
  // the job board as the hooks see it (want included, so a test can answer right or wrong), with each job's idea (#90):
  // stiff = the level of the 3 to pick from (a spring's stiffness, a gear's strength, a tensioner's turns), and per job
  // strength / speed (gear), turns (tension), leg ('FL' 'FR' 'BL' 'BR'), load (a leg motor's draw); a port's height (the
  // pad's height, the test's load, the tread's sag), leg (the one already stepping), target and load (a battery's)
  jobState() {
    const J = this.job; if (!J) return null;
    const Bd = J.boards[J.round], JD = BUILD_JOBS[J.job];
    return { shape: J.shape, step: J.step, job: J.job, mode: J.mode, round: J.round, rounds: J.rounds, tries: J.tries, miss: J.miss?.how ?? null,
      plugs: Bd.plugs.map((p, i) => ({ what: p.what, stiff: p.stiff ?? null, side: p.side ?? null, leg: LEGS6[p.leg] ?? null, load: p.load ?? null, ...(JD.idea?.(p) ?? {}),
        fact: p.fact ? factText(p.fact) : null, colour: p.fact ? null : WIRE_COLORS[p.col]?.color ?? null, want: p.want, in: Bd.links[i] >= 0, port: Bd.links[i] })),
      ports: Bd.ports.map((q, j) => ({ what: q.what, height: q.height ?? null, side: q.side ?? null, leg: LEGS6[q.leg] ?? null, ...(JD.ideaPort?.(q, j, Bd) ?? {}),
        answer: q.answer ?? null, colour: q.answer != null ? null : Array.isArray(q.col) ? q.col.map((c) => WIRE_COLORS[c].color) : WIRE_COLORS[q.col]?.color ?? null })) };   // (#91: the tripod's, two)
  },
  // the last step is done: the shape unlocks (saved straight away) and goes on, with a cheer and a sparkle. The lift keeps
  // the frame, now moving, through the cheer; then the blueprint shuts and the lift shows the mech on its new legs.
  // #91: an upgrade project (the Mk II) unlocks nothing new: its last step done is what built means; it switches its shape
  // onto the new legs (6) and puts that shape on
  // #70 (#67 item 14): a shape newly unlocked gets the garage's cheer once: cheerBuild now if the garage is open (the real
  // path: builds are done in the garage), otherwise (the hooks only) it waits in garage.fresh (saved) for the next time the
  // garage opens. No in-play toast (Dad, PR #109: the build cheer is the one cheer). The Mk II unlocks no shape
  finish(id) {
    const b = Shapes.rec(), U = BUILD_UPS.find((q) => q.id === id), g = Garage.rec();
    const isNew = !U && !b.unlocked.includes(id);
    if (U) b.spiderLegs = U.legs;
    else if (isNew) { b.unlocked.push(id); if (!Garage.on) (g.fresh ||= []).push(id); }
    bodyRec(g);
    // #72: the last leg shape built can be what Carbon Alloy was waiting for (the 👑 already in): latched now (Facts.latch,
    // so it's in garage.fresh). Its cheer is the garage's, after the build's (cheerBuildStop plays what's fresh); with the
    // garage shut (the hooks only) it's the in-play toast, as a milestone's is
    const got = isNew && legShapeOf(id) ? Facts.latch() : [];
    Facts.save();
    if (Garage.on) Garage.cheerBuild(id);
    Shapes.equip(U ? 'legs' : secOfShape(id) ?? 'legs', U ? U.of : id);   // (#42: a torso or arm shape goes on its own section)
    if (got.length) { if (Garage.on) applyUpgrades(); else Adv.unlocked(got); }
    return true;
  },
};
// n multiplication facts for a job board in math wiring, each with a different answer: the tracker picks them from the
// child's open steps (as a Quick Fix board does), any 2–9 fact if it has none left. #102: every link on the board answers
// a plug's fact and is recorded (Builds.link), as a Quick Fix wire is. have = answers already on the board (none of the
// new facts has one of them).
function jobFacts(n, have = []) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const taken = new Set([...have, ...out.map((f) => f.answer)]), clash = [];
    for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (taken.has(a * b)) clash.push(makeFact('×', a, b).key);
    let f = Facts.rec ? Facts.next({ exclude: clash, ops: ['×'] }) : null;
    if (!f || taken.has(f.answer)) {
      const free = []; for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) if (!taken.has(a * b)) free.push(makeFact('×', a, b));
      f = free[Math.floor(Math.random() * free.length)];
    }
    out.push({ op: '×', a: f.a, b: f.b, key: f.key, answer: f.answer, flip: Math.random() < 0.5 });
  }
  return out;
}
// #90: each build job's board. deal(mode, round, ctx) deals one round's board ({ plugs, ports, links }; ctx carries between
// rounds); rounds = how many; miss(plug, port, board, j) = what a wrong link shows (the job's idea); wrong(board) = a wrong
// link that shows it, for the hooks (left out: any plug and port that don't go together); idea / ideaPort = the idea for
// jobState. A plug with want -1 is never right.
const LEGS4 = LEGS6.slice(0, 4);   // the Spider's legs, as LEG_KITS.spider builds them: front left, front right, back left, back right
const legSide = (l) => (l % 2 ? 1 : -1);   // (#91: the Mk II's middle legs too: 4 is left, 5 right)
const legEnd = (l) => (l < 2 ? 1 : l < 4 ? -1 : 0);   // #91: front 1, back -1, middle 0
// three plugs at levels 1, 2, 3 (soft to stiff, weak to strong, few turns to many) and one test at one of their levels
// (never the same level twice in a row): only the plug at the test's level is right. In math wiring (#102) the test shows
// the right one's answer, and the plugs show only their facts, in a shuffled order, the facts given to the levels at
// random: the picture shows the test (the pad's height, the load, the sag ...) but not which plug matches it, so only the
// facts tell.
function levelBoard(mode, ctx, what, port, extra = {}) {
  let lv; do lv = Math.floor(Math.random() * 3); while (lv === ctx.last); ctx.last = lv;
  const facts = mode === 'math' ? shuffle(jobFacts(3)) : null, cols = shuffle([0, 1, 2, 3]).slice(0, 3);   // (#102: the tracker's order says nothing)
  const plugs = [0, 1, 2].map((i) => ({ what, stiff: i + 1, want: i === lv ? 0 : -1, fact: facts?.[i] ?? null, col: cols[i] }));
  return { plugs: facts ? shuffle(plugs) : plugs,
    ports: [{ what: port, height: lv + 1, answer: facts ? facts[lv].answer : null, col: cols[lv], ...extra }], links: [-1, -1, -1] };
}
// n plugs each wired to its own port (of = whose port it is): shuffled so no port sits straight across from its own plug;
// in math wiring a decoy answer too. #102: in math wiring the ports are shuffled with no such rule, so where a port sits
// says nothing at all about whose it is (not straight across would say it isn't that plug's): only the answers tell.
function wireBoard(mode, n, plug, port) {
  const facts = mode === 'math' ? jobFacts(n) : null, cols = shuffle([0, 1, 2, 3]).slice(0, n);
  const ports = Array.from({ length: n }, (_, i) => ({ ...port(i), of: i, answer: facts ? facts[i].answer : null, col: cols[i] }));
  if (facts) { const used = new Set(facts.map((f) => f.answer)); let d = facts[0].answer + facts[0].a; while (used.has(d)) d++; ports.push({ ...port(-1), of: -1, answer: d, col: null }); }
  let order = shuffle(ports.map((_, j) => j));
  for (let t = 0; !facts && t < 30 && order.some((j, pos) => pos < n && j === pos); t++) order = shuffle(order);
  const P = order.map((j) => ports[j]);
  return { plugs: Array.from({ length: n }, (_, i) => ({ ...plug(i), want: P.findIndex((q) => q.of === i), fact: facts?.[i] ?? null, col: cols[i] })), ports: P, links: Array(n).fill(-1) };
}
const BUILD_JOBS = {
  // Hopper: the spring that lands the jump on the pad (stiffer jumps higher)
  stiffness: { rounds: BUILD.rounds, deal: (mode, r, ctx) => levelBoard(mode, ctx, 'spring', 'pad'), miss: (p, q) => (p.stiff > q.height ? 'over' : 'under') },
  // Hopper: each leg's spring to its motor
  mount: { rounds: 1, deal: (mode) => wireBoard(mode, 2, (i) => ({ what: 'spring', side: i ? 1 : -1 }), (i) => ({ what: 'motor', side: i < 0 ? 0 : i ? 1 : -1 })), miss: () => 'wrong' },
  // Tracks: the gear for a pushing test. A gear's strength is its level (low gear = 3, strong and slow; high gear = 1, fast
  // and weak) and the test's load the height: the fastest gear still strong enough is the one as strong as the load. Too
  // high a gear 'stall's against it, too low a gear is 'slow'.
  gear: { rounds: BUILD.rounds, deal: (mode, r, ctx) => levelBoard(mode, ctx, 'gear', 'load'), miss: (p, q) => (p.stiff < q.height ? 'stall' : 'slow'),
    idea: (p) => ({ strength: p.stiff, speed: 4 - p.stiff, gear: ['high', 'mid', 'low'][p.stiff - 1] }), ideaPort: (q) => ({ load: q.height }) },
  // Tracks: tension each tread (round 1 the left, round 2 the right) by as many turns as it sags: too few and it 'slip's,
  // too many and it 'jam's
  tension: { rounds: BUILD.rounds, deal: (mode, r, ctx) => levelBoard(mode, ctx, 'tensioner', 'tread', { side: r ? 1 : -1 }), miss: (p, q) => (p.stiff < q.height ? 'slip' : 'jam'),
    idea: (p) => ({ turns: p.stiff }), ideaPort: (q) => ({ sag: q.height }) },
  // Spider: each leg's motor to the controller. #91: the Mk II's step says which legs' motors (ctx.step.legs): its two new
  // legs' 4 motors, each leg's hip motor and then its knee motor
  legwire: { rounds: 1,
    deal: (mode, r, ctx) => { const L = ctx?.step?.legs || [0, 1, 2, 3], two = L.length > new Set(L).size;
      return wireBoard(mode, L.length, (i) => ({ what: 'leg', leg: L[i], joint: two ? (i < L.length / 2 ? 'hip' : 'knee') : null }), () => ({ what: 'controller' })); },
    miss: () => 'wrong', idea: (p) => (p.joint ? { joint: p.joint } : {}) },
  // Spider: one leg is stepping (the port); which leg steps with it so it never tips over? Its diagonal partner (FL with BR,
  // FR with BL: 3 - leg). The same side tips it sideways ('tip-side'), the same end forward or back ('tip-end'). Round 2
  // asks about the other pair.
  // #91: the Mk II (ctx.step.tripod) walks in tripods, the gait real six-legged robots and insects use: front and back on one
  // side with the middle on the other (FR + BR + ML, FL + BL + MR). One leg is stepping; which two step with it? Both are
  // right (two plugs to the one port). A leg on the same side tips it sideways, the one across at the same end (or the
  // other middle) tips it forward or back, and the far corner is 'pair': the 4-legged Spider's diagonal, not a tripod.
  // Round 2 asks about the other tripod. In colour wiring both partners wear the port's colour (4 colours, 5 legs).
  gait: { rounds: BUILD.rounds,
    tripods: [[1, 3, 4], [0, 2, 5]],
    deal(mode, r, ctx) {
      if (ctx?.step?.tripod) return BUILD_JOBS.gait.tripod(mode, r, ctx);
      const pair = r === 0 ? Math.floor(Math.random() * 2) : 1 - ctx.pair; ctx.pair = pair;   // pair 0 = FL + BR, 1 = FR + BL
      const given = Math.random() < 0.5 ? pair : 3 - pair, partner = 3 - given, others = shuffle([0, 1, 2, 3].filter((l) => l !== given));
      const facts = mode === 'math' ? jobFacts(3) : null, cols = shuffle([0, 1, 2, 3]).slice(0, 3), k = others.indexOf(partner);
      return { plugs: others.map((l, i) => ({ what: 'leg', leg: l, want: l === partner ? 0 : -1, fact: facts?.[i] ?? null, col: cols[i] })),
        ports: [{ what: 'beat', leg: given, answer: facts ? facts[k].answer : null, col: cols[k] }], links: [-1, -1, -1] };
    },
    tripod(mode, r, ctx) {
      const t = r === 0 ? Math.floor(Math.random() * 2) : 1 - ctx.pair; ctx.pair = t;   // tripod 0 = FR + BR + ML, 1 = FL + BL + MR
      const T = BUILD_JOBS.gait.tripods[t], given = T[Math.floor(Math.random() * 3)], others = shuffle([0, 1, 2, 3, 4, 5].filter((l) => l !== given));
      const facts = mode === 'math' ? jobFacts(5) : null, cols = shuffle([0, 1, 2, 3]);
      let w = 1; const plugs = others.map((l, i) => { const right = T.includes(l); return { what: 'leg', leg: l, want: right ? 0 : -1, fact: facts?.[i] ?? null, col: right ? cols[0] : cols[w++] }; });
      const right = others.map((l, i) => (T.includes(l) ? i : -1)).filter((i) => i >= 0);
      return { plugs, ports: [{ what: 'beat', leg: given, tripod: true, answer: facts ? right.map((i) => facts[i].answer) : null, col: cols[0] }], links: others.map(() => -1) };
    },
    miss: (p, q) => (legSide(p.leg) === legSide(q.leg) ? 'tip-side' : q.tripod && legEnd(p.leg) !== legEnd(q.leg) ? 'pair' : 'tip-end') },
  // Spider: the 4 leg motors' loads shared between 2 batteries so each carries half. The heaviest is on battery 1 already;
  // loads a < b < c < d with a + d = b + c, so the lightest joins it and the middle two go on battery 2 (the only way). Too
  // much on a battery is 'over'; anything else that can't come out even is 'uneven'. In math wiring (#102) each load is a
  // fact's answer (math, below); in colour wiring they're dots to count (up to 6).
  // #91: the Mk II's 6 leg motors (ctx.step.motors): loads 1–6 dots (colour, at most 10 a battery; #102: facts in math), repeats
  // allowed, dealt only where there's exactly one way to share them with the heaviest pinned on battery 1 (counting which
  // motors, so two equal loads never swap), with at least one more on battery 1 and two on battery 2. Pinned and wanted by
  // motor, not by load.
  // #102: in math wiring every motor's load is a fact's answer (BUILD_JOBS.balance.math), so each load is worked out. Any
  // motor can be the pinned one, and each battery carries a base load too (a part it powers), shown only in its meter.
  balance: { rounds: 1,
    deal(mode, r, ctx) {
      const n = ctx?.step?.motors || 4;
      if (mode === 'math') return BUILD_JOBS.balance.math(n);
      if (n !== 4) return BUILD_JOBS.balance.six(mode);
      const max = mode === 'math' ? 9 : 6, sets = [];
      for (let a = 1; a <= max; a++) for (let b = a + 1; b <= max; b++) for (let c = b + 1; c <= max; c++) { const d = b + c - a; if (d > c && d <= max) sets.push([a, b, c, d]); }
      const [a, b, c, d] = sets[Math.floor(Math.random() * sets.length)], loads = shuffle([a, b, c, d]), half = a + d;
      const plugs = loads.map((n, l) => ({ what: 'motor', leg: l, load: n, want: n === a || n === d ? 0 : 1, fact: null, col: null }));
      const links = loads.map((n) => (n === d ? 0 : -1));
      return { plugs, ports: [0, 1].map((k) => ({ what: 'battery', of: k, target: half })), links };
    },
    six(mode) {
      const max = mode === 'math' ? 9 : 6, all = (BUILD_JOBS.balance.sets6 ||= {})[max] ||= (() => {
        const out = [], bits = (m) => [0, 1, 2, 3, 4].filter((i) => (m >> i) & 1).length;
        const rec = (lo, cur) => {
          if (cur.length === 6) {
            const tot = cur.reduce((a, b) => a + b, 0), half = tot / 2; if (tot % 2 || (mode !== 'math' && half > 10)) return;
            let n = 0, sol = 0;
            for (let m = 0; m < 32; m++) if (cur[5] + cur.slice(0, 5).reduce((a, v, i) => a + ((m >> i) & 1 ? v : 0), 0) === half) { n++; sol = m; }
            if (n === 1 && bits(sol) >= 1 && 5 - bits(sol) >= 2) out.push({ loads: cur.slice(), on1: sol, half });
            return;
          }
          for (let v = lo; v <= max; v++) rec(v, [...cur, v]);
        };
        rec(1, []); return out;
      })();
      const S = all[Math.floor(Math.random() * all.length)], at = shuffle([0, 1, 2, 3, 4, 5]);   // at[l] = which of the set's loads leg l's motor draws
      const plugs = at.map((k, l) => ({ what: 'motor', leg: l, load: S.loads[k], want: k === 5 || (S.on1 >> k) & 1 ? 0 : 1, fact: null, col: null }));
      return { plugs, ports: [0, 1].map((k) => ({ what: 'battery', of: k, target: S.half })), links: at.map((k) => (k === 5 ? 0 : -1)) };
    },
    // #102: math wiring's board for n motors (4 or 6): each motor's load is a fact's answer, all different, all n facts from
    // the tracker (jobFacts). Dad's call (#107, tighten): nothing on the board but the facts' answers may say which motors go
    // with the pinned one, so a child who guesses sizes from the facts (4 × 9 looks big) does no better than chance:
    //   - the pinned motor is any of them, not the heaviest;
    //   - which others join it on battery 1 is picked at random: how many first (1 to n - 3, so battery 2 gets 2 or more),
    //     then which, among every way that's allowed;
    //   - each battery then gets a base load (what else it powers: the core on battery 1, the radar on battery 2; the
    //     Brute's gun at the front and its core at the back) that makes the two halves equal. It's in the meter's number
    //     only, so the meter shows what's on it now and the half (e.g. 39/60), and the gap is the answer to find.
    // A set of facts and a pin is kept only if every allowed pick would be the only way to fill battery 1 (no other set of
    // motors adds up to the same), and every pick's half is at most CAP (n: 99 for 4 motors, 150 for 6). So the pick
    // stays a fair draw whatever the facts are: a set that would have to skip a pick is dealt again, never the pick.
    // If no pin fits, one of the tracker's facts is swapped for another (up to 20 times), then any 2–9 facts.
    math(n) {
      const CAP = n === 4 ? 99 : 150, pick = (l) => l[Math.floor(Math.random() * l.length)];
      // the allowed picks for loads L with motor pin pinned, by how many join it: lists of motor indexes; null if one
      // isn't the only way or is over CAP
      const picks = (L, pin) => {
        const c = L.map((_, i) => i).filter((i) => i !== pin), k = c.length, tot = L.reduce((s, v) => s + v, 0), seen = new Map(), by = [];
        const sum = (m) => c.reduce((s, i, b) => s + ((m >> b) & 1 ? L[i] : 0), 0), size = (m) => c.filter((_, b) => (m >> b) & 1).length;
        for (let m = 0; m < 1 << k; m++) { const s = sum(m); seen.set(s, (seen.get(s) || 0) + 1); }
        for (let m = 1; m < 1 << k; m++) {
          const z = size(m); if (z < 1 || k - z < 2) continue;
          const s1 = L[pin] + sum(m); if (seen.get(sum(m)) > 1 || Math.max(s1, tot - s1) + 6 > CAP) return null;
          (by[z] ||= []).push(c.filter((_, b) => (m >> b) & 1));
        }
        return by.filter(Boolean);
      };
      const fit = (fs) => { const L = fs.map((f) => f.answer); for (const pin of shuffle(L.map((_, i) => i))) { const P = picks(L, pin); if (P) return { pin, P }; } return null; };
      let fs = jobFacts(n), got = fit(fs);
      for (let t = 0; !got && t < 20; t++) { fs.splice(Math.floor(Math.random() * fs.length), 1); fs.push(...jobFacts(1, fs.map((q) => q.answer))); got = fit(fs); }
      while (!got) {   // nothing fits the tracker's facts: any 2–9 facts, all different answers
        const any = new Map(); for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) any.set(a * b, makeFact('×', a, b));
        fs = shuffle([...any.values()]).slice(0, n).map((g) => ({ op: '×', a: g.a, b: g.b, key: g.key, answer: g.answer, flip: Math.random() < 0.5 })); got = fit(fs);
      }
      fs = fs.slice(); const order = shuffle(fs.map((_, k) => k)), on1 = pick(pick(got.P)), L = fs.map((f) => f.answer), tot = L.reduce((s, v) => s + v, 0);
      const s1 = L[got.pin] + on1.reduce((s, i) => s + L[i], 0), s2 = tot - s1, lo = 1 + Math.floor(Math.random() * 6);
      const base = s1 < s2 ? [lo + s2 - s1, lo] : [lo, lo + s1 - s2], half = s1 + base[0];
      // order[l] = which fact leg l's motor draws
      const plugs = order.map((k, l) => ({ what: 'motor', leg: l, load: L[k], want: k === got.pin || on1.includes(k) ? 0 : 1, fact: fs[k], col: null }));
      return { plugs, ports: [0, 1].map((k) => ({ what: 'battery', of: k, target: half, base: base[k] })), links: order.map((k) => (k === got.pin ? 0 : -1)) };
    },
    miss: (p, q, Bd, j) => (BUILD_JOBS.balance.sum(Bd, j) + p.load > q.target ? 'over' : 'uneven'),
    wrong: (Bd) => { const i = Bd.plugs.findIndex((p, k) => Bd.links[k] < 0 && p.want === 1); return i >= 0 ? [i, 0] : null; },   // (a middle one on battery 1: over)
    sum: (Bd, j) => (Bd.ports[j]?.base ?? 0) + Bd.plugs.reduce((s, p, k) => s + (Bd.links[k] === j ? p.load : 0), 0),   // (#102: and its base load, in math)
    ideaPort: (q, j, Bd) => ({ target: q.target, load: BUILD_JOBS.balance.sum(Bd, j) }) },
  // #42 Long barrels: line up the sights. Three scopes, each sighting along a line at its height (1–3); the target is at one
  // height. The right scope is the one on the target's line, so the barrel and the scope point along one line to it.
  sights: { rounds: BUILD.rounds, deal: (mode, r, ctx) => levelBoard(mode, ctx, 'scope', 'target'), miss: (p, q) => (p.stiff > q.height ? 'high' : 'low'),
    idea: (p) => ({ line: p.stiff }), ideaPort: (q) => ({ line: q.height }) },
  // #42 Heavy fists: hydraulic pressure. A bigger piston (1–3) pushes harder but moves slower; the load needs so much push.
  // The right piston is the smallest strong enough (as fast as it can be): smaller is 'weak', bigger is 'slow'.
  pressure: { rounds: BUILD.rounds, deal: (mode, r, ctx) => levelBoard(mode, ctx, 'piston', 'load'), miss: (p, q) => (p.stiff < q.height ? 'weak' : 'slow'),
    idea: (p) => ({ size: p.stiff, push: p.stiff, speed: 4 - p.stiff }), ideaPort: (q) => ({ load: q.height }) },
  // #42 Heavy fists: wire each fist's two valves (its push valve and its return valve; left, then right) to the pump
  valves: { rounds: 1, deal: (mode) => wireBoard(mode, 4, (i) => ({ what: 'valve', side: i % 2 ? 1 : -1, valve: i < 2 ? 'push' : 'return' }), () => ({ what: 'pump' })),
    miss: () => 'wrong', idea: (p) => ({ valve: p.valve }) },
  // #42 Wedge: pair the rotors. One rotor spins one way (spin 1 clockwise, -1 the other way) at a speed (1–3); of three, the
  // right one spins the other way at the same speed, so the two twists cancel and the torso holds still. One spins the same
  // way ('twist': both twist the torso round); one spins the other way but not as fast ('drift': it still turns, slowly).
  // In math wiring the spinning rotor shows the right one's answer; in colour wiring the right one wears its colour.
  rotors: { rounds: BUILD.rounds,
    deal(mode, r, ctx) {
      let v; do v = 1 + Math.floor(Math.random() * 3); while (v === ctx.last); ctx.last = v;
      const d = r === 0 ? (Math.random() < 0.5 ? 1 : -1) : -ctx.dir; ctx.dir = d;
      const v2 = [1, 2, 3].filter((x) => x !== v)[Math.floor(Math.random() * 2)];
      const kinds = shuffle([{ spin: -d, speed: v, want: 0 }, { spin: d, speed: v, want: -1 }, { spin: -d, speed: v2, want: -1 }]);
      const facts = mode === 'math' ? jobFacts(3) : null, cols = shuffle([0, 1, 2, 3]).slice(0, 3), k = kinds.findIndex((p) => p.want === 0);
      return { plugs: kinds.map((p, i) => ({ what: 'rotor', ...p, fact: facts?.[i] ?? null, col: cols[i] })),
        ports: [{ what: 'spin', spin: d, speed: v, answer: facts ? facts[k].answer : null, col: cols[k] }], links: [-1, -1, -1] };
    },
    miss: (p, q) => (p.spin === q.spin ? 'twist' : 'drift'), wrong: (Bd) => { const i = Bd.plugs.findIndex((p) => p.spin === Bd.ports[0].spin); return i >= 0 ? [i, 0] : null; },
    idea: (p) => ({ spin: p.spin, speed: p.speed }), ideaPort: (q) => ({ spin: q.spin, speed: q.speed }) },
  // #42 Wedge: trim for a level hover. The drone leans to one side by so much (1–3; round 1 the left, round 2 the right);
  // the right trim weight (1–3) on the other side is as heavy as the lean: too heavy tips it 'over', too light leaves it 'under'
  trim: { rounds: BUILD.rounds, deal: (mode, r, ctx) => levelBoard(mode, ctx, 'trim', 'tilt', { side: r ? 1 : -1 }), miss: (p, q) => (p.stiff > q.height ? 'over' : 'under'),
    idea: (p) => ({ weight: p.stiff }), ideaPort: (q) => ({ lean: q.height }) },
  // #42 Brute: spread the armour's weight. Four plates' weights shared between the front and the back so each end carries
  // half and the centre of mass sits over the legs: the balance job's board, with plates for motors and the ends for
  // batteries (the heaviest is on the front already; #102, in math wiring any plate is, and the front carries the gun and
  // the back the core, as the batteries carry the core and the radar)
  spread: { rounds: 1,
    deal(mode) { const Bd = BUILD_JOBS.balance.deal(mode, 0, {}); for (const p of Bd.plugs) { p.what = 'plate'; p.plate = p.leg; delete p.leg; } for (const q of Bd.ports) q.what = 'end'; return Bd; },
    miss: (p, q, Bd, j) => BUILD_JOBS.balance.miss(p, q, Bd, j), wrong: (Bd) => BUILD_JOBS.balance.wrong(Bd),
    idea: (p) => ({ plate: p.plate }), ideaPort: (q, j, Bd) => ({ end: j ? 'back' : 'front', ...BUILD_JOBS.balance.ideaPort(q, j, Bd) }) },
  // #42 Brute: weld the plates in order. A plate's four seams (0 top, 1 right, 2 bottom, 3 left); one is welded. Weld the
  // one across from it next, so the heat pulls both sides the same: a seam beside it 'warp's the plate. Round 2 asks about
  // the other pair (top and bottom, or left and right).
  weld: { rounds: BUILD.rounds,
    deal(mode, r, ctx) {
      const pair = r === 0 ? Math.floor(Math.random() * 2) : 1 - ctx.pair; ctx.pair = pair;
      const given = pair + (Math.random() < 0.5 ? 0 : 2), opp = (given + 2) % 4, others = shuffle([0, 1, 2, 3].filter((x) => x !== given));
      const facts = mode === 'math' ? jobFacts(3) : null, cols = shuffle([0, 1, 2, 3]).slice(0, 3), k = others.indexOf(opp);
      return { plugs: others.map((x, i) => ({ what: 'seam', seam: x, want: x === opp ? 0 : -1, fact: facts?.[i] ?? null, col: cols[i] })),
        ports: [{ what: 'welded', seam: given, answer: facts ? facts[k].answer : null, col: cols[k] }], links: [-1, -1, -1] };
    },
    miss: () => 'warp', idea: (p) => ({ seam: SEAMS[p.seam] }), ideaPort: (q) => ({ seam: SEAMS[q.seam] }) },
};
const SEAMS = ['top', 'right', 'bottom', 'left'];   // (#42: a plate's seams, in order round it)
// what mech m's kick does: the base kick × the 🐏 ram plate's levels × the leg shape (the tracks' blade shove does the same)
// (#120: the 🥷 jet boots' levels add NINJA.boots.kick each, beside the ram plate's)
const kickDmg = (m) => WEAPON.kick.dmg * (1 + UPGRADE.kick * (m?.upg?.ram || 0) + NINJA.boots.kick * (m?.upg?.jetboots || 0)) * (m?.fx?.kick ?? 1);
// #42: what mech m's punch does: the base punch × the arm set's (Heavy fists hit harder, Long barrels softer)
const punchDmg = (m) => (m?.afx && m.afx.punch !== 1 ? WEAPON.punch.dmg * m.afx.punch : WEAPON.punch.dmg);
// G4 gold plating: every squadmate glows gold while whoever is playing has it; otherwise its own colour again (kept in
// r.ownGlow). Only the glow colour: a squadmate's r.gold (a fast fix, with its extra energy) is its own and untouched.
// #72: the 👑's glow, while it's switched on
function squadGlow() {
  const gold = !!Game.humans[0]?.mech?.metal?.crown?.on;
  for (const r of Game.squad) {
    r.ownGlow ??= r.glowColor;
    const want = gold ? ADV.gold : r.ownGlow;
    if (r.glowColor !== want) setGlowColor(r, want);
  }
}
// G2 power cells and G4's fusion core: how fast mech m's weapon cooldowns run down (1 = as built)
// #42: w = the weapon whose cooldown it is: × the arm set's recharge for it (the Heavy fists' cannon and 🧲 pod, 10% slower)
const rechargeOf = (m, w) => { const r = 1 + UPGRADE.recharge * (m?.upg?.battery || 0) + (m?.adv?.fusion ? ADV.recharge : 0), k = w && m?.afx?.recharge?.[w]; return k && k !== 1 ? r * k : r; };
// G2 spring legs: player h's mech jumps (C, L, a stick pressed in, or __rb.jump). Refused with neither spring legs nor
// G4's jump jets, powered down, or already in the air (and the jets' jump used)
// #70: how high mech m's jets lift it (m): ADV.jet × the leg shape's jump (#67 item 12: a Hopper's go higher, Tracks' lower)
const jetHeight = (m) => ADV.jet * (m?.fx?.jump ?? 1);
// #70: whether mech m can jump at all: spring legs, or the jets on their own (#67 item 2)
const canJump = (m) => (m?.upg?.spring || 0) > 0 || !!m?.adv?.jets;
// the burst of a jet jump: the flames under the jets light, sparks, and the roar
function jetBurst(m) {
  m.jetT = ADV.flame; m.jetJumps = (m.jetJumps || 0) + 1;
  Sparks.burst(m.pos.x, m.pos.y + 1.5, m.pos.z, 36, SPARK_HOT, 7);
  if (!Game.manual) { Sfx.noise(0.45, 0.22, 900, 0, 0.8); Sfx.tone(220, 0.35, 'sawtooth', 0.08, 660); }
}
function jumpMech(h) {
  const m = h?.mech; if (!m) return { ok: false, why: 'no player' };
  const lv = m.upg?.spring || 0, jets = !!m.adv?.jets;
  if (!lv && !jets) return { ok: false, why: 'no spring legs' };
  if (m.state === 'down') return { ok: false, why: 'powered down' };
  // G4 jump jets: one more jump in mid-air, rising jetHeight m from wherever it fires (the same jump goes on: its peak,
  // and what it has passed over, carry on), with a flame burst under the jets
  if (m.hop && jets && !m.hop.jet) {
    const H = jetHeight(m);
    m.hop.v = Math.sqrt(2 * UPGRADE.gravity * H); m.hop.jet = true; jetBurst(m);
    return { ok: true, level: lv, jet: true, height: r3(m.hop.y + H) };
  }
  if (m.hop) return { ok: false, why: m.hop.jet ? 'jets used' : 'in the air' };
  // #70: jets with no spring legs: one jet-powered jump off the ground (its jet used: no second one in the air)
  if (!lv) {
    const H = jetHeight(m);
    m.hop = { y: 0, v: Math.sqrt(2 * UPGRADE.gravity * H), peak: 0, jet: true }; jetBurst(m);
    return { ok: true, level: 0, jet: true, height: r3(H) };
  }
  const H = UPGRADE.jump[lv] * (m.fx?.jump ?? 1);   // (B2: × the leg shape's jump)
  m.hop = { y: 0, v: Math.sqrt(2 * UPGRADE.gravity * H), peak: 0 };
  if (!Game.manual) { Sfx.tone(160, 0.3, 'sine', 0.22, 520); Sfx.tone(320, 0.18, 'triangle', 0.08, 900, 0.03); }
  return { ok: true, level: lv, height: H };
}

// A pilot's helmet portrait: a helmet in their colour, their initial glowing on the visor and
// their emblem underneath. One canvas per pilot, used on the title screen, the HUD and the mech.
function pilotFace(P) {
  pilotFace.cache = pilotFace.cache || new Map();
  if (pilotFace.cache.has(P.id)) return pilotFace.cache.get(P.id);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#14182a'; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  const gr = g.createRadialGradient(96, 80, 10, 128, 128, 118); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, P.hex); gr.addColorStop(1, P.hex);
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 116, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(20,24,42,.28)'; g.fillRect(122, 14, 12, 70);                          // a crest down the helmet
  g.fillStyle = '#14182a'; g.beginPath(); g.roundRect(34, 86, 188, 92, 40); g.fill();        // the visor
  g.fillStyle = 'rgba(160,240,255,.22)'; g.beginPath(); g.roundRect(46, 94, 70, 20, 10); g.fill();
  g.font = '900 84px "Titan One", "Asap", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = P.hex; g.shadowBlur = 18; g.fillStyle = P.hex; g.fillText(P.name[0], 128, 136); g.shadowBlur = 0;
  // I4: the emblem is the pilot's emblem icon, from its SVG through iconImage (no emoji font). If it hasn't loaded yet the
  // portrait goes without, and every portrait is drawn again once it has (pilotFace.refresh)
  const img = iconImage(P.emblemIc); c.emblem = { icon: P.emblemIc, drawn: iconLoaded(img) };
  if (c.emblem.drawn) inkOutline(g, img, 100, 186, 56, 4);
  else if (!(pilotFace.wait ||= new Set()).has(P.emblemIc)) { pilotFace.wait.add(P.emblemIc); img.ready.then(() => { pilotFace.wait.delete(P.emblemIc); pilotFace.refresh(); }); }
  pilotFace.cache.set(P.id, c);
  return c;
}
// draw every portrait again (the title's tiles, the pause screen's, the HUD's and the one on the mech's back): once the web
// font has loaded (the initials) and once an emblem's icon has (I4)
pilotFace.refresh = () => { pilotFace.cache?.clear(); Title.build(); $('who').dataset.p = ''; Title.draw(); if (Game.pilot) setPilot(Game.humans[0], Game.pilot); updateHud.pilotKey = null; };
// Put pilot P in player h's mech: a helmeted pilot in the cockpit, the canopy and the turret ring
// lit in their colour (the mech's own cloned materials), and their portrait on the back of the torso,
// where the chase camera sees it.
function setPilot(h, P) {
  h.pilot = P;
  const md = h.mech.model, col = new THREE.Color(P.hex);
  if (!md.pilot) {
    const fig = new THREE.Group(); fig.position.set(0, 0.32, 0.12); md.cockpit.add(fig);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 })); helmet.position.y = 0.3; helmet.castShadow = true; fig.add(helmet);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.43, 18, 8, Math.PI * 0.65, Math.PI * 0.7, Math.PI * 0.35, Math.PI * 0.25), new THREE.MeshStandardMaterial({ color: '#0b1020', emissive: '#ffffff', emissiveIntensity: 0.6, roughness: 0.1 })); visor.position.y = 0.3; fig.add(visor);
    const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.5, 4, 8), new THREE.MeshStandardMaterial({ roughness: 0.6 })); shoulders.rotation.z = Math.PI / 2; shoulders.position.y = -0.18; fig.add(shoulders);
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
    badge.position.set(...md.tsock.badge); md.torso.add(badge);                               // on the back armour, facing the camera (#42: the torso's own place)
    md.lights.push({ mat: visor.material, k: visor.material.emissiveIntensity });             // so it goes dark when the mech powers down
    md.pilot = { fig, helmet, visor, shoulders, badge };
  }
  const p = md.pilot;
  p.helmet.material.color.copy(col); p.shoulders.material.color.copy(col).multiplyScalar(0.55); p.visor.material.emissive.copy(col);
  p.badge.material.map?.dispose(); p.badge.material.map = new THREE.CanvasTexture(pilotFace(P)); p.badge.material.map.colorSpace = THREE.SRGBColorSpace; p.badge.material.needsUpdate = true;
  md.canopy.material.emissive.copy(col); md.ringGlow.material.emissive.copy(col);
  if (md.decals) paintMech(md, Garage.paintNow(), P);   // G3: the emblem decal is the pilot's
}

// Simulation state for one mech. Players and robots write the same `input`
// fields; a robot also carries a `spec` that stands in for MECH.
function newMech(x, z, heading) {
  return {
    health: MECH_HEALTH, maxHealth: MECH_HEALTH, hitsTaken: 0,
    state: 'up', downT: 0, downs: 0, reboots: 0,   // a player's mech: 'up' | 'down' (robots set their own state)
    damage: { hull: 0, legs: 0, power: 0, wiring: 0 },   // health missing, by area (AREAS)
    glow: 1, slump: 0,        // lights 0..1 (dark when down, blinking before a reboot); slump 0..1 as it sags
    push: new V3(),           // knockback velocity, fades out
    cool: 0, swing: null,     // weapon cooldown and the melee swing in progress
    pos: new V3(x, groundH(x, z), z),
    legHeading: heading,      // where the legs face and walk
    torsoYaw: heading,        // where the torso faces (world yaw)
    aimPitch: 0,
    speed: 0,                 // signed, along legHeading
    turnVel: 0,
    phase: 0, footfalls: 0, lastFall: 0, fallFoot: 0,
    hop: null, jumps: 0, hopPeak: 0,   // G2 spring legs (a player's): the jump in the air { y, v, peak }, jumps landed, the last one's height
    input: { throttle: 0, turn: 0, aimYaw: heading, aimPitch: 0, weapon: 'gun', attack: false, boost: false },
    model: null,
  };
}

function mechTick(m, dt) {
  const inp = m.input, S = m.spec || MECH;
  // Throttle: ease toward the target speed. Heavy: slow to gain, quicker to shed.
  // A robot with a boostSpeed (the Charger) can surge past its top speed.
  const boost = inp.boost && S.boostSpeed;
  const target = inp.throttle >= 0 ? inp.throttle * (boost ? S.boostSpeed : S.topSpeed) : inp.throttle * S.backSpeed;
  const speeding = Math.abs(target) > Math.abs(m.speed) && target * m.speed >= 0;
  m.speed = approach(m.speed, target, (speeding ? (boost ? S.boostAccel : S.accel) : S.brake) * dt);
  m.speed = clamp(m.speed, -S.backSpeed, S.boostSpeed || S.topSpeed);
  // Legs turn slowly, a little slower at speed
  const turnRate = S.legTurn * Math.max(0.2, 1 - (S.turnSlow ?? 0.3) * Math.abs(m.speed) / S.topSpeed);   // (B2: the spider's don't slow)
  m.turnVel = approach(m.turnVel, -inp.turn * turnRate, turnRate * 3 * dt);
  m.legHeading = wrapAngle(m.legHeading + m.turnVel * dt);
  // Torso swings toward the aim on its own turret ring
  m.torsoYaw = turnToward(m.torsoYaw, inp.aimYaw, S.torsoTurn * dt);
  m.aimPitch = approach(m.aimPitch, clamp(inp.aimPitch, -0.35, 0.5), 1.5 * dt);
  // Walk
  const fx = -Math.sin(m.legHeading), fz = -Math.cos(m.legHeading), x0 = m.pos.x, z0 = m.pos.z;   // (#46: where it stood)
  const ck = m.human && Game.world ? climbTick(m, fx, fz, dt) : 1;   // #167 slice 5: a player's mech up and down the world's slopes
  m.pos.x += fx * m.speed * ck * dt; m.pos.z += fz * m.speed * ck * dt;
  // Knockback from rams and kicks slides the mech and fades out
  m.pos.x += m.push.x * dt; m.pos.z += m.push.z * dt; m.push.multiplyScalar(Math.exp(-3.5 * dt));
  let touched = null;    // the props a player's mech is leaning on (smashed after the loop: it changes `obstacles`)
  // #46: props a jump comes down on; the props the mech's body is within walking reach of this tick; the ones a
  // clearable jump is beside but not over yet (crushed if it lands there); each prop's jumpPass answer this tick
  let stomped = null, near = null, beside = null, pass = null;
  const J0 = m.human ? m.hop : null, gy = J0 && groundH(m.pos.x, m.pos.z);
  for (const o of obstacles) {
    const dx = m.pos.x - o.x, dz = m.pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + S.radius;
    if (d < min && d > 1e-6) {
      const p = m.human && o.prop;
      if (p) {
        (near ||= new Set()).add(p);
        let k = (pass ||= new Map()).get(p); if (k === undefined) pass.set(p, k = jumpPass(m, J0, gy, p));
        if (k === 'over') continue;
        if (k === 'air') { (beside ||= new Set()).add(p); continue; }
        if (k === 'stomp') { (stomped ||= new Set()).add(p); continue; }
        if (k === 'bump') { m.pos.x = x0; m.pos.z = z0; (touched ||= []).push([o, dx, dz, d]); continue; }
        if (k === 'held') {
          const d0 = Math.hypot(x0 - o.x, z0 - o.z);
          if (d < d0) { m.pos.x = o.x + dx / d * d0; m.pos.z = o.z + dz / d * d0; (touched ||= []).push([o, dx, dz, d]); }
          continue;
        }
      }
      m.pos.x = o.x + dx / d * min; m.pos.z = o.z + dz / d * min;
      if (p) (touched ||= []).push([o, dx, dz, d]);
    }
  }
  if (m.over) for (const p of m.over) if (!near?.has(p)) m.over.delete(p);   // clear of its walking reach now
  if (touched) pushProps(m, touched, dt);
  const r = Math.hypot(m.pos.x, m.pos.z);
  if (r > rimR()) { m.pos.x *= WORLD_R / r; m.pos.z *= WORLD_R / r; }
  m.pos.y = groundH(m.pos.x, m.pos.z);
  // G2 spring legs: a player's jump rises off the ground and drops back under gravity
  const J = m.hop;
  if (J) {
    J.y += J.v * dt - 0.5 * UPGRADE.gravity * dt * dt; J.v -= UPGRADE.gravity * dt; J.peak = Math.max(J.peak, J.y);   // exact under constant gravity
    if (J.y <= 0) {
      m.hop = null; m.hopPeak = J.peak; if (!J.launched) m.jumps++; m.onLand?.(m, J.peak);   // (#355: a smash's throw isn't a jump)
      if (beside) for (const p of beside) if (!m.over?.has(p)) (stomped ||= new Set()).add(p);   // #46: landed in its reach: came down into it
    } else m.pos.y += J.y;
  }
  if (m.jetT) m.jetT = Math.max(0, m.jetT - dt);             // G4: the jets' flame burst burning down
  if (m.shieldHit) m.shieldHit = Math.max(0, m.shieldHit - dt);   // G4: the bubble's flash from a blocked hit
  if (stomped) for (const p of stomped) if (Props.hit(p, p.hp, 'stomp', -Math.sin(m.legHeading), -Math.cos(m.legHeading))) m.human.rig.kick(0.8);
  // Gait: a footfall every stride, at the front of each leg's swing
  const prevPhase = m.phase;
  m.phase += (m.speed * dt / S.stride) * Math.PI;
  if (Math.abs(m.speed) < 0.05 && Math.abs(m.turnVel) > 0.05) m.phase += Math.abs(m.turnVel) * dt * 1.6;  // shuffle when turning on the spot
  const fallIdx = (ph) => Math.floor((ph - Math.PI / 2) / Math.PI);
  if (fallIdx(m.phase) !== fallIdx(prevPhase)) { m.footfalls++; m.lastFall = 0; m.fallFoot = fallIdx(m.phase) & 1; m.onFootfall?.(m); }
  m.lastFall += dt;
  // #70: a player's 🚜 Tracks roll (0..1, for their rolling sound: render plays it): with its speed, on the ground, powered up
  if (m.human) m.roll = m.model?.legShape === 'tracks' && !m.hop && m.state !== 'down' && Math.abs(m.speed) > 0.05 ? clamp(Math.abs(m.speed) / MECH.topSpeed, 0.05, 1) : 0;
}

// #167 slice 5: a player's mech on the endless world's slopes (WORLD.climb). The grade along the way it's going: uphill it
// slows (never below climb.floor, so it always gets up), downhill it goes a little faster, and up a steep one it clambers
// (m.climb eases 0..1: syncMechModel leans it in, its footfall is the clamber). In the air (a jump) it isn't on the slope:
// nothing changes. Returns × the walk this tick. (The meadow, the waves and every robot never come here.)
function climbTick(m, fx, fz, dt) {
  const C = WORLD.climb, dir = m.speed < 0 ? -1 : 1, s = C.span, x = m.pos.x, z = m.pos.z;
  const g = (World.h(x + fx * dir * s, z + fz * dir * s) - World.h(x - fx * dir * s, z - fz * dir * s)) / (2 * s);
  const moving = Math.abs(m.speed) > 0.05, air = !!m.hop;
  const k = air || !moving ? 1 : g > 0 ? Math.max(C.floor, 1 / (1 + C.up * g)) : Math.min(C.fast, 1 - C.down * g);
  m.grade = moving ? g : 0; m.climbK = k;
  m.climb = approach(m.climb || 0, !air && moving && g > C.steep ? 1 : 0, C.ease * dt);
  return k;
}

function syncMechModel(m) {
  const md = m.model; if (!md) return;
  md.root.position.copy(m.pos);
  md.root.rotation.y = m.legHeading;
  const k = clamp(Math.abs(m.speed) / MECH.topSpeed + Math.abs(m.turnVel) * 0.6, 0, 1);
  // B2: the leg piece moves itself: its gait, and in the air (G2 spring legs) its tuck
  const K = LEG_KITS[md.legShape] || LEG_KITS.walker;
  K.walk(md, m, k);
  if (m.hop) K.tuck(md, clamp(m.hop.y / 1.2, 0, 1));
  const bob = K.bob(m, k);
  md.body.position.y = bob;
  md.body.rotation.z = Math.sin(m.phase) * 0.025 * k;           // weight shifts side to side
  md.body.rotation.x = -m.speed / MECH.topSpeed * 0.04 - (m.climb || 0) * 0.32;   // lean into the walk (#167 slice 5: and into a climb)
  md.torso.rotation.y = wrapAngle(m.torsoYaw - m.legHeading);
  for (const A of md.arms) { A.arm.rotation.x = m.aimPitch; A.fore.position.z = 0; }   // arms pitch with the aim
  // Powered down: the lights go out, the body sags, the torso tips forward and the arms hang
  for (const L of md.lights) L.mat.emissiveIntensity = L.k * m.glow;
  // G4: the jets' flame (while a mid-air jump burns), the fusion core's pulse, the shield bubble (while it has hits left)
  if (md.flames) for (const f of md.flames) { const t = (m.jetT || 0) / ADV.flame; f.visible = t > 0; f.scale.set(0.7 + 0.3 * t, 0.4 + 0.9 * t, 0.7 + 0.3 * t); }
  if (md.core) md.core.scale.setScalar(1 + 0.12 * Math.sin(Game.ticks / 7) * (m.state === 'down' ? 0 : 1));
  if (md.bubble) { md.bubble.visible = m.shield > 0 || m.shieldHit > 0; md.bubble.material.opacity = 0.04 + 0.02 * (m.shield || 0) + 0.4 * (m.shieldHit || 0); }
  const sl = m.slump;
  md.body.position.y -= sl * 1.1; md.torso.rotation.x = -0.22 * sl;   // (the arms hang at the end, after recoil and swings)
  if (sl > 0) K.down(md, sl);                                          // B2: and the leg piece's own power-down pose
  if (md.icon) {
    const icon = m.state === 'down' ? (m.downT > PLAYER.warnTime ? 'sleep' : 'warn') : null;
    md.icon.visible = !!icon;
    if (icon) { md.icon.material.map = iconTex(icon); md.icon.position.y = 10.2 + Math.sin(Game.ticks / 10) * 0.2; }
  }
  // The cannon arm kicks back and up on each round; the flash sits on the barrel that fired
  const R = md.arms.find((a) => a.s > 0), rc = m.recoil || 0, RC = md.asock.recoil;   // (#42: as far as the arm set kicks)
  R.fore.position.z = rc * RC.z; R.arm.rotation.x = Math.max(m.aimPitch, m.upPitch || 0) + rc * RC.pitch;   // (#123: up at a satellite it's locked onto)
  const fl = m.flash > 0 ? m.flash / MUZZLE.flash : 0;
  md.flashes.forEach((f, k) => MuzzleFx.show(f, k === (m.barrel ? 1 : 0) ? fl : 0));
  if (md.muzzleLight) md.muzzleLight.intensity = fl * MUZZLE.light + (m.charge ? 12 * m.charge.t / WEAPON.rail.charge : 0);   // the rail gun glows as it charges
  // Melee: cock back until the strike, snap out, then ease home.
  // Punch throws the left (rocket-pod) arm; kick swings the right leg.
  const sw = m.swing;
  if (sw) {
    const W = WEAPON[sw.w];
    const e = sw.t < W.strike ? -0.35 * (sw.t / W.strike) : 1 - Math.pow(clamp((sw.t - W.strike) / (W.dur - W.strike), 0, 1), 2);
    if (sw.w === 'punch') {
      const A = md.arms.find((a) => a.s < 0), PU = md.asock.punch;   // (#42: as far as the arm set throws it)
      A.arm.rotation.x = m.aimPitch + e * PU.pitch; A.fore.position.z = -Math.max(0, e) * PU.reach;
      md.torso.rotation.y += e * 0.18;
    } else K.kick(md, e);   // B2: the leg piece's kick (the tracks' blade shove)
  }
  if (sl > 0) for (const A of md.arms) A.arm.rotation.x -= 0.7 * sl;
  K.place?.(md, m);   // #71: the Spider's feet placed clear of whatever they'd stand in
  // B2: the pose the legs are in now, read back for the hooks (look.pose)
  md.pose = { mode: m.state === 'down' ? 'down' : sw?.w === 'kick' ? 'kick' : m.hop ? 'air' : 'walk', ...K.probe(md) };
}

// #167 slice 5: the camera on the endless world's mountains. Coming down one, the slope behind the mech can rise between
// the camera and the mech: the camera lifts till the line from it to the mech clears the ground. Going up one, the point
// it looks at (10 m ahead at the mech's height) can be inside the hill: it lifts to stay over the ground there, so the
// view looks up the slope, not into it. (Only in the world: the meadow's camera is as it was.)
// Returns how far the camera has to lift (m); look is lifted in place.
function camSlope(cp, tg, look) {
  let y = cp.y;
  for (const t of [0.2, 0.4, 0.6, 0.8]) {
    const x = lerp(cp.x, tg.x, t), z = lerp(cp.z, tg.z, t), need = groundH(x, z) + 1.2;
    if (lerp(y, tg.y, t) < need) y = (need - tg.y * t) / (1 - t);
  }
  const gl = groundH(look.x, look.z) + 3; if (look.y < gl) look.y = gl;
  return y - cp.y;
}

