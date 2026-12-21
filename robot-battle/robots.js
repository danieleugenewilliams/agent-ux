'use strict';

// ===========================================================================
// Glitched robots. Each one is a mech-shaped sim (newMech + a `spec`) driven
// by an ai() that writes the same input fields a player does. A glitched
// robot's glow flickers and it spits sparks; a beaten one powers down, then
// reboots if nobody deals with it.
// ===========================================================================
// I1: a world sprite's picture: icon `name` (an ICONS name; anything else throws) rasterised to a canvas (its SVG as a data
// URL -> an Image -> the canvas), one CanvasTexture per icon, cached. The texture is made at once and drawn when the image
// has loaded, so every icon a sprite can show (WORLD_ICONS) is loaded at boot (iconTex.preload), while no sprite shows yet;
// pending = icon images not loaded yet, blank = frames rendered with a sprite showing one of those
const WORLD_ICONS = ['sleep', 'warn', 'alert', 'bolt', 'home', 'wrench', 'search', 'kit', 'ring', 'flag', ...Object.values(PARTS).map((P) => P.ic)];
// I4: the one rasterise path. Icon `name`'s standalone SVG as an Image, loaded once and cached; img.ready resolves (to the
// image, or null if it failed) once it has loaded. iconTex, the emblem decal (decalTex) and the pilots' portraits
// (pilotFace) all draw from it, so no picture in the game is a font glyph
function iconImage(name) {
  const C = iconImage.cache ||= new Map();
  if (!C.has(name)) {
    if (!ICONS[name]) throw new Error('no such icon: ' + name);
    const img = new Image(); iconTex.pending++;
    img.ready = new Promise((res) => {
      img.onload = () => { iconTex.pending--; res(img); };
      img.onerror = () => { iconTex.pending--; console.error('icon failed to draw: ' + name); res(null); };
    });
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconFile(name, 256));
    C.set(name, img);
  }
  return C.get(name);
}
// is icon image img loaded (so it can be drawn now)?
const iconLoaded = (img) => img.complete && img.naturalWidth > 0;
function iconTex(name) {
  const C = iconTex.cache ||= new Map();
  if (!C.has(name)) {
    const img = iconImage(name);   // (throws on a name that isn't an icon)
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { icon: name, drawn: false };
    t.userData.ready = img.ready.then((ok) => { if (!ok) return; c.getContext('2d').drawImage(img, 10, 10, 108, 108); t.needsUpdate = true; t.userData.drawn = true; });
    C.set(name, t);
  }
  return C.get(name);
}
iconTex.pending = 0; iconTex.blank = 0;
iconTex.preload = () => Promise.all([...WORLD_ICONS.map((n) => iconTex(n).userData.ready), ...PILOTS.map((P) => iconImage(P.emblemIc).ready)]);   // (I4: and the pilots' emblems)

// The Charger: a low, four-legged battering ram with one wide visor eye.
function buildCharger(paint) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 }, steel = { metalness: 0.85, roughness: 0.25 };
  // its own materials: the glow flickers and the armour flashes per robot
  const armour = new THREE.MeshStandardMaterial({ color: paint.armour, roughness: 0.5, metalness: 0.3, emissive: '#ffffff', emissiveIntensity: 0 });
  const glow = new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: paint.glow, emissiveIntensity: 3, roughness: 0.3 });
  const own = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; return x; };
  const hull = own(new RoundedBoxGeometry(3.0, 1.7, 4.0, 3, 0.45), armour); hull.position.set(0, 2.35, 0.2); hull.rotation.x = -0.08; body.add(hull);
  const spine = rbox(1.2, 0.5, 3.4, 0.2, paint.frame, metal); spine.position.set(0, 3.3, 0.45); body.add(spine);
  // the ram: a steel bumper with two blunt prongs
  const ram = rbox(3.6, 1.5, 0.8, 0.3, paint.ram, steel); ram.position.set(0, 1.95, -2.15); body.add(ram);
  for (const s of [-1, 1]) { const prong = cyl(0.06, 0.4, 1.3, paint.ram, steel, 10); prong.rotation.x = -Math.PI / 2; prong.position.set(s * 1.15, 2.2, -3.0); body.add(prong); }
  for (const s of [-1, 1]) { const stripe = rbox(0.5, 0.18, 0.84, 0.06, paint.stripe); stripe.position.set(s * 0.9, 2.45, -2.15); body.add(stripe); }
  // head and visor eye
  const head = rbox(1.8, 1.0, 1.2, 0.3, paint.frame, metal); head.position.set(0, 3.05, -1.55); body.add(head);
  const eye = own(new RoundedBoxGeometry(1.4, 0.34, 0.2, 2, 0.08), glow); eye.position.set(0, 3.1, -2.17); body.add(eye);
  // glowing vents down the flanks and a core on the back
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const v = own(new THREE.BoxGeometry(0.08, 0.22, 0.6), glow); v.position.set(s * 1.52, 2.5, -0.6 + k * 0.85); body.add(v); }
  const core = own(new THREE.SphereGeometry(0.36, 14, 10), glow); core.position.set(0, 3.6, 1.45); body.add(core);
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 18), mat(paint.dark, metal)); cage.position.copy(core.position); cage.rotation.x = Math.PI / 2; body.add(cage);
  // four stubby piston legs, diagonal pairs in step
  const legs = [];
  for (const [lx, lz, ph] of [[-1.3, -1.2, 0], [1.3, -1.2, Math.PI], [-1.3, 1.5, Math.PI], [1.3, 1.5, 0]]) {
    const hip = new THREE.Group(); hip.position.set(lx, 1.9, lz); body.add(hip);
    hip.add(ball(0.45, paint.dark, metal));
    const leg = cyl(0.32, 0.42, 1.5, paint.frame, metal, 12); leg.position.y = -0.8; hip.add(leg);
    const hoof = cyl(0.55, 0.62, 0.35, paint.dark, metal, 12); hoof.position.y = -1.65; hip.add(hoof);
    legs.push({ hip, ph });
  }
  return { root, body, legs, glow, armour, ...robotHud(root, 5.1) };
}
// A robot's health bar and status icon, both billboards: the bar at height y, w wide,
// the icon 1.3 above it (scaled with the bar, so a drone's are small)
function robotHud(root, y, w = 3.0) {
  const sm = (o) => new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false, transparent: true, ...o }), s = w / 3;
  const back = new THREE.Sprite(sm({ color: '#14182a', opacity: 0.75 })); back.scale.set(w + 0.2 * s, 0.42 * s, 1); back.position.y = y; back.renderOrder = 5; root.add(back);
  const fill = new THREE.Sprite(sm({ color: '#3ee07a' })); fill.scale.set(w, 0.26 * s, 1); fill.position.y = y; fill.renderOrder = 6; root.add(fill);
  const icon = new THREE.Sprite(sm({ map: iconTex('alert') })); icon.scale.set(1.7 * Math.max(s, 0.75), 1.7 * Math.max(s, 0.75), 1); icon.position.y = y + 1.3 * Math.max(s, 0.75); icon.visible = false; root.add(icon);
  return { back, fill, icon, barY: y, barW: w, iconY: icon.position.y };
}
// Each glitched robot type and its own materials: the armour flashes when hit and the glow flickers
function robotMats(paint) {
  return {
    armour: new THREE.MeshStandardMaterial({ color: paint.armour, roughness: 0.5, metalness: 0.3, emissive: '#ffffff', emissiveIntensity: 0 }),
    glow: new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: paint.glow, emissiveIntensity: 3, roughness: 0.3 }),
  };
}
const ownMesh = (geo, m) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; return x; };

// The Sniper: tall and thin on two stilt legs, a long rifle and one big scope eye.
// Its head swings on its own (like the player's torso) to aim; a laser shows where.
function buildSniper(paint) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 }, steel = { metalness: 0.85, roughness: 0.25 };
  const { armour, glow } = robotMats(paint);
  const hips = rbox(1.8, 0.6, 1.0, 0.2, paint.frame, metal); hips.position.y = 4.3; body.add(hips);
  const legs = [];
  for (const [s, ph] of [[-1, 0], [1, Math.PI]]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.75, 4.2, 0); body.add(hip);
    hip.add(ball(0.32, paint.dark, metal));
    const thigh = cyl(0.16, 0.2, 2.2, paint.frame, metal, 10); thigh.position.y = -1.1; hip.add(thigh);
    const shin = cyl(0.13, 0.17, 2.0, paint.ram, steel, 10); shin.position.y = -3.0; hip.add(shin);
    const foot = rbox(0.6, 0.22, 1.0, 0.08, paint.dark, metal); foot.position.set(0, -4.05, -0.15); hip.add(foot);
    legs.push({ hip, ph });
  }
  // the head turns to aim: armour shell, scope eye, rifle and laser
  const head = new THREE.Group(); head.position.y = 4.9; body.add(head);
  const shell = ownMesh(new RoundedBoxGeometry(1.4, 1.5, 1.8, 3, 0.35), armour); shell.position.y = 0.55; head.add(shell);
  const scope = cyl(0.42, 0.42, 0.9, paint.dark, metal, 18); scope.rotation.x = Math.PI / 2; scope.position.set(0, 0.85, -0.95); head.add(scope);
  const lens = ownMesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 18), glow); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.85, -1.42); head.add(lens);
  const rifle = cyl(0.1, 0.13, 3.4, paint.ram, steel, 10); rifle.rotation.x = Math.PI / 2; rifle.position.set(0.85, 0.35, -1.4); head.add(rifle);
  const stock = rbox(0.4, 0.5, 1.2, 0.1, paint.stripe); stock.position.set(0.85, 0.3, 0.2); head.add(stock);
  for (const s of [-1, 1]) { const fin = ownMesh(new THREE.BoxGeometry(0.06, 0.5, 0.5), glow); fin.position.set(s * 0.72, 1.0, 0.3); head.add(fin); }
  const antenna = cyl(0.03, 0.04, 1.2, paint.ram, steel, 6); antenna.position.set(-0.45, 1.8, 0.5); head.add(antenna);
  // the aim laser: a thin beam out of the rifle, stretched to the target while it aims
  const laserMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.3, 0.6), toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false });
  const lgeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true); lgeo.translate(0, 0.5, 0); lgeo.rotateX(-Math.PI / 2);   // from 0 to -1 along z
  const laser = new THREE.Mesh(lgeo, laserMat); laser.position.set(0.85, 0.35, -3.1); laser.visible = false; head.add(laser);
  return { root, body, legs, glow, armour, head, laser, laserMat, ...robotHud(root, 8.0) };
}

// A drone: a small yellow-and-black flyer with four rotors and a glowing eye. Swarms of them.
function buildDrone(paint) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 };
  const { armour, glow } = robotMats(paint);
  const shell = ownMesh(new THREE.SphereGeometry(0.5, 16, 12), armour); shell.scale.set(1, 0.75, 1.15); body.add(shell);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.07, 6, 20), mat(paint.dark, metal)); band.rotation.x = Math.PI / 2; band.scale.set(1, 1.2, 1); body.add(band);
  const eye = ownMesh(new THREE.SphereGeometry(0.17, 12, 8), glow); eye.position.set(0, 0.05, -0.52); body.add(eye);
  // kept to a few meshes: a swarm is six of these, and every mesh is a draw call (twice with shadows)
  const rotors = [];
  const blade = new THREE.BoxGeometry(0.8, 0.03, 0.11);    // a two-bladed rotor
  for (const ry of [Math.PI / 4, -Math.PI / 4]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.7), mat(paint.dark, metal)); arm.position.y = 0.12; arm.rotation.y = ry; body.add(arm); }
  for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const rotor = new THREE.Mesh(blade, mat(paint.frame, metal)); rotor.position.set(ax * 0.6, 0.2, az * 0.6); rotor.rotation.y = ax * az; body.add(rotor);
    rotors.push(rotor);
  }
  return { root, body, legs: [], glow, armour, rotors, ...robotHud(root, 1.3, 1.6) };
}

// The Bouncer: a round body with one big eye on a coil spring. It jumps on you, and
// springs off other robots' heads on the way to build a combo.
function buildBouncer(paint) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 }, steel = { metalness: 0.85, roughness: 0.25 };
  const { armour, glow } = robotMats(paint);
  // the spring: a steel helix on a foot pad; it squashes and stretches with every jump
  const spring = new THREE.Group(); body.add(spring);
  const helix = new (class extends THREE.Curve { getPoint(t, o = new V3()) { const a = t * Math.PI * 2 * 4; return o.set(Math.cos(a) * 0.7, t * 1.5, Math.sin(a) * 0.7); } })();
  spring.add(ownMesh(new THREE.TubeGeometry(helix, 96, 0.11, 6), mat(paint.ram, steel)));
  const pad = cyl(0.9, 1.0, 0.25, paint.dark, metal, 18); pad.position.y = 0.05; body.add(pad);
  const top = new THREE.Group(); top.position.y = 1.5; body.add(top);   // rides on the spring's top (the pose moves it)
  const shell = ownMesh(new THREE.SphereGeometry(1.3, 24, 16), armour); shell.position.y = 1.25; top.add(shell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 30), mat(paint.dark, metal)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.0; top.add(rim);
  const eyeRing = cyl(0.62, 0.62, 0.3, paint.dark, metal, 20); eyeRing.rotation.x = Math.PI / 2; eyeRing.position.set(0, 1.45, -1.12); top.add(eyeRing);
  const eye = ownMesh(new THREE.SphereGeometry(0.48, 16, 12), glow); eye.scale.z = 0.5; eye.position.set(0, 1.45, -1.25); top.add(eye);
  for (const s of [-1, 1]) {
    const ear = cyl(0.05, 0.07, 0.9, paint.ram, steel, 6); ear.position.set(s * 0.6, 2.75, 0); ear.rotation.z = -s * 0.35; top.add(ear);
    const tip = ownMesh(new THREE.SphereGeometry(0.16, 10, 8), glow); tip.position.set(s * 0.77, 3.2, 0); top.add(tip);
  }
  return { root, body, legs: [], glow, armour, spring, top, ...robotHud(root, 5.0) };
}

// #120: a child's Ninja: green, a square head with two eyes and an antenna, thin arms out to small round hands, a blade
// sticking out of each side of its body, and box legs that end in pointed feet. Fast. Its kick leg swings on its hip.
function buildNinja(paint) {
  const mdl = modelRobot('ninja', paint); if (mdl) return mdl;   // #124: the boys' model, once it's in
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 }, steel = { metalness: 0.85, roughness: 0.25 };
  const { armour, glow } = robotMats(paint);
  const legs = [];
  for (const [s, ph] of [[-1, 0], [1, Math.PI]]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.5, 2.3, 0); body.add(hip);
    hip.add(ball(0.3, paint.dark, metal));
    const thigh = ownMesh(new RoundedBoxGeometry(0.5, 1.1, 0.5, 2, 0.1), armour); thigh.position.y = -0.6; hip.add(thigh);
    const shin = rbox(0.56, 0.75, 0.56, 0.1, paint.frame, metal); shin.position.y = -1.45; hip.add(shin);
    const foot = cyl(0.36, 0.01, 0.55, paint.armour, metal, 4); foot.position.y = -2.05; foot.rotation.y = Math.PI / 4; hip.add(foot);   // the pointed foot
    legs.push({ hip, ph });
  }
  const torso = ownMesh(new RoundedBoxGeometry(1.5, 1.35, 1.0, 3, 0.18), armour); torso.position.y = 3.0; body.add(torso);
  const belt = rbox(1.56, 0.22, 1.06, 0.08, paint.dark, metal); belt.position.y = 2.45; body.add(belt);
  // the side blades: flat steel triangles out of its sides, their edges glowing
  const blades = [];
  for (const s of [-1, 1]) {
    const b = cyl(0.42, 0.02, 1.5, paint.ram, steel, 3); b.scale.z = 0.22; b.rotation.z = s * Math.PI / 2; b.position.set(s * 1.45, 2.8, 0); body.add(b);
    blades.push(b);
  }
  // the arms: straight out from the shoulders, small round hands
  for (const s of [-1, 1]) {
    const arm = cyl(0.09, 0.09, 1.0, paint.frame, metal, 8); arm.rotation.z = Math.PI / 2; arm.position.set(s * 1.25, 3.45, 0); body.add(arm);
    const hand = ball(0.2, paint.armour, metal); hand.position.set(s * 1.8, 3.45, 0); body.add(hand);
  }
  const head = new THREE.Group(); head.position.y = 3.7; body.add(head);
  const shell = ownMesh(new RoundedBoxGeometry(1.3, 1.0, 1.0, 3, 0.16), armour); shell.position.y = 0.5; head.add(shell);
  for (const s of [-1, 1]) { const eye = ownMesh(new THREE.SphereGeometry(0.12, 10, 8), glow); eye.position.set(s * 0.28, 0.6, -0.5); head.add(eye); }
  const band = rbox(1.36, 0.16, 1.06, 0.06, paint.dark, metal); band.position.y = 0.85; head.add(band);
  const antenna = cyl(0.03, 0.04, 0.8, paint.ram, steel, 6); antenna.position.y = 1.4; head.add(antenna);
  const tip = ownMesh(new THREE.SphereGeometry(0.16, 10, 8), glow); tip.position.y = 1.85; head.add(tip);
  return { root, body, legs, glow, armour, head, blades, ...robotHud(root, 6.5) };
}
// #120: a minion: small and grey, a round head with one eye on a box body, an antenna, two stubby legs and no arms
function buildMinion(paint) {
  const mdl = modelRobot('minion', paint); if (mdl) return mdl;   // #124: the boys' Sprinter, once it's in
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 }, steel = { metalness: 0.85, roughness: 0.25 };
  const { armour, glow } = robotMats(paint);
  const legs = [];
  for (const [s, ph] of [[-1, 0], [1, Math.PI]]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.3, 1.1, 0); body.add(hip);
    const leg = rbox(0.34, 1.05, 0.38, 0.08, paint.frame, metal); leg.position.y = -0.55; hip.add(leg);
    legs.push({ hip, ph });
  }
  const torso = ownMesh(new RoundedBoxGeometry(0.95, 0.9, 0.7, 2, 0.12), armour); torso.position.y = 1.55; body.add(torso);
  const head = ownMesh(new THREE.SphereGeometry(0.4, 16, 12), armour); head.position.y = 2.35; body.add(head);
  const eye = ownMesh(new THREE.SphereGeometry(0.13, 10, 8), glow); eye.position.set(0, 2.38, -0.36); body.add(eye);
  const antenna = cyl(0.025, 0.03, 0.6, paint.ram, steel, 6); antenna.position.y = 3.0; body.add(antenna);
  const tip = ownMesh(new THREE.SphereGeometry(0.1, 8, 6), glow); tip.position.y = 3.32; body.add(tip);
  return { root, body, legs, glow, armour, ...robotHud(root, 3.9, 1.8) };
}
// #122: the Knight's axe: a long handle, a D-shaped blade on one side of its head and a spike on top (in the Knight's hand,
// and the same again for each axe it throws). Its handle runs along y, the blade's curve out along +x
function buildAxe(paint) {
  const g = new THREE.Group(), steel = { metalness: 0.85, roughness: 0.25 }, wood = { metalness: 0.2, roughness: 0.7 };
  const handle = cyl(0.13, 0.15, 3.4, paint.frame, wood, 10); handle.position.y = 0.9; g.add(handle);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 24, 1, false, 0, Math.PI), mat(paint.ram, steel));
  head.rotation.x = Math.PI / 2; head.rotation.z = Math.PI / 2; head.position.set(0.12, 2.15, 0); head.castShadow = true; g.add(head);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 24, Math.PI), mat('#ffffff', steel)); edge.rotation.z = -Math.PI / 2; edge.position.set(0.12, 2.15, 0); g.add(edge);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 8), mat(paint.ram, steel)); spike.position.y = 2.95; g.add(spike);
  const cap = cyl(0.2, 0.2, 0.3, paint.stripe, steel, 10); cap.position.y = -0.75; g.add(cap);
  return g;
}
// #122: a child's Knight (#117, page 3), much bigger than a Charger: a tall square helmet with two eyes behind its visor and an
// antenna, a boxy yellow body with a belt, its arms straight out to the sides (its sword in its left hand, its axe in its
// right) and two box legs with big boots. Its sword's edge glows as it winds up (edge); the axe in its hand (axe) hides
// while one it threw is out
function buildKnight(paint) {
  const mdl = modelRobot('knight', paint); if (mdl) return mdl;   // #124: a child's model, once it's in
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.55, roughness: 0.4 }, steel = { metalness: 0.85, roughness: 0.25 };
  const { armour, glow } = robotMats(paint);
  const edge = new THREE.MeshStandardMaterial({ color: '#e9eef8', metalness: 0.9, roughness: 0.2, emissive: '#fff2a8', emissiveIntensity: 0.15 });
  const g0 = glow.dispose.bind(glow); glow.dispose = () => { g0(); edge.dispose(); };   // (removeRobot frees the blade's own material too)
  const legs = [];
  for (const [s, ph] of [[-1, 0], [1, Math.PI]]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.95, 3.2, 0); body.add(hip);
    hip.add(ball(0.55, paint.dark, metal));
    const thigh = ownMesh(new RoundedBoxGeometry(1.0, 1.7, 1.1, 2, 0.16), armour); thigh.position.y = -0.95; hip.add(thigh);
    const shin = rbox(1.15, 1.2, 1.25, 0.14, paint.frame, metal); shin.position.y = -2.15; hip.add(shin);
    const boot = ownMesh(new RoundedBoxGeometry(1.4, 0.62, 1.9, 2, 0.24), armour); boot.position.set(0, -2.9, -0.25); hip.add(boot);
    legs.push({ hip, ph });
  }
  const skirt = rbox(2.7, 0.7, 1.7, 0.2, paint.frame, metal); skirt.position.y = 3.45; body.add(skirt);
  const torso = ownMesh(new RoundedBoxGeometry(3.4, 2.6, 2.0, 3, 0.3), armour); torso.position.y = 5.0; body.add(torso);
  const belt = rbox(3.5, 0.42, 2.1, 0.12, paint.dark, metal); belt.position.y = 3.85; body.add(belt);
  const buckle = rbox(0.6, 0.5, 0.2, 0.08, paint.stripe, steel); buckle.position.set(0, 3.85, -1.08); body.add(buckle);
  const plate = rbox(1.7, 1.5, 0.2, 0.12, paint.stripe, metal); plate.position.set(0, 5.15, -1.05); body.add(plate);
  const core = ownMesh(new THREE.SphereGeometry(0.28, 12, 8), glow); core.position.set(0, 5.15, -1.18); body.add(core);
  // the arms, straight out from the shoulders: each swings on its shoulder (arm.rotation: z raises or lowers it, y swings it
  // forward or back)
  const arms = {};
  for (const [s, k] of [[1, 'sword'], [-1, 'axe']]) {   // (as drawn, from the front: the axe on the right, the sword on the left)
    const arm = new THREE.Group(); arm.position.set(s * 1.85, 5.75, 0); body.add(arm);
    arm.add(ball(0.72, paint.armour, metal));
    const up = cyl(0.32, 0.32, 1.7, paint.frame, metal, 12); up.rotation.z = Math.PI / 2; up.position.x = s * 1.0; arm.add(up);
    const hand = ball(0.42, paint.dark, metal); hand.position.x = s * 1.95; arm.add(hand);
    const grip = new THREE.Group(); grip.position.x = s * 1.95; grip.rotation.x = -0.35; arm.add(grip);
    arms[k] = { arm, grip, s };
  }
  // the sword: a long blade up out of its fist, a crossguard, the grip and a pommel
  const S = arms.sword.grip;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.8, 0.12), edge); blade.position.y = 2.4; blade.castShadow = true; S.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 4), edge); tip.position.y = 4.6; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.35; S.add(tip);
  const guard = rbox(1.3, 0.24, 0.34, 0.08, paint.stripe, steel); guard.position.y = 0.45; S.add(guard);
  const pommel = ball(0.22, paint.stripe, steel); pommel.position.y = -0.5; S.add(pommel);
  // the axe, its handle in its fist, the blade outward
  const axe = buildAxe(paint); axe.position.y = -0.4; arms.axe.grip.add(axe);
  const head = new THREE.Group(); head.position.y = 6.3; body.add(head);
  const helm = ownMesh(new RoundedBoxGeometry(1.7, 2.0, 1.7, 3, 0.22), armour); helm.position.y = 1.0; head.add(helm);
  const visor = rbox(1.36, 0.42, 0.12, 0.06, paint.dark, metal); visor.position.set(0, 1.15, -0.86); head.add(visor);
  for (const s of [-1, 1]) { const eye = ownMesh(new THREE.SphereGeometry(0.14, 10, 8), glow); eye.position.set(s * 0.32, 1.15, -0.92); head.add(eye); }
  const antenna = cyl(0.05, 0.07, 1.1, paint.ram, steel, 6); antenna.position.y = 2.5; head.add(antenna);
  const atip = ownMesh(new THREE.SphereGeometry(0.22, 10, 8), glow); atip.position.y = 3.1; head.add(atip);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  body.scale.setScalar(KNIGHT.scale);                    // (built at a mech's size, then grown: KNIGHT.scale)
  return { root, body, legs, glow, armour, head, arms, edge, axe, ...robotHud(root, 10.4 * KNIGHT.scale, 5) };
}
// #141: the Centipede's rig, on its model or the one built in code: its joints start at their stance angles, which are its rest
// (gl.rest: so nothing eases in from 0, and a joint a pose leaves out is at rest); its two laser beams (thin red glowing
// cylinders, CENTIPEDE.laser.r m × its scale thick: they aren't in the .glb), hidden till it fires, on its root so they go
// straight ahead wherever its arms are; and its two lenses, where they leave from
function centRig(md, joints, lenses) {
  const S = MODEL_POSES.centipede.stance;
  md.gl.rest = S; md.gl.cur = Object.fromEntries(Object.keys(joints).map((n) => [n, [...(S[n] || Z3)]]));
  for (const n in joints) { const v = md.gl.cur[n]; joints[n].rotation.set(v[0] * DEG, v[1] * DEG, v[2] * DEG); }
  const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, -0.5);   // (unit long, out along −z)
  const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.1, 0.1), toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  md.beams = [0, 1].map(() => { const b = new THREE.Mesh(geo, bm); b.visible = false; md.root.add(b); return b; });
  md.lenses = lenses; md.iconY0 = md.iconY;
  const g0 = md.glow.dispose.bind(md.glow); md.glow.dispose = () => { g0(); bm.dispose(); };   // (removeRobot frees the beams' material too)
}
// #141: a child's Centipede built in code, for when its model isn't in (offline, a 404, file://): the model's own joints, by name
// and in their places (so the same poses drive it), each with a plain piece: an orange segment on each, a round head with
// glitch-red eyes, red antennae and two dark mandibles, red arms with a laser box at each elbow, the DIG scoop on its left
// wrist and the CRUNCH saw on its right, and a leg each side of every tail segment
function buildCentipede(paint) {
  const mdl = modelRobot('centipede', paint); if (mdl) return mdl;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const { armour, glow } = robotMats(paint), metal = { metalness: 0.45, roughness: 0.45 }, steel = { metalness: 0.85, roughness: 0.25 };
  const sph = new THREE.SphereGeometry(0.5, 14, 10), J = {}, lenses = [];
  const sc = new THREE.Group(), fit = new THREE.Group(); fit.rotation.y = Math.PI; fit.scale.setScalar(CENTIPEDE.scale); fit.add(sc); body.add(fit);
  const node = (n, parent, p) => { const g = new THREE.Group(); g.name = n; g.rotation.order = 'YZX'; g.position.set(p[0], p[1], p[2]); parent.add(g); J[n] = g; return g; };
  const put = (parent, m, p, s) => { m.position.set(p[0], p[1], p[2]); if (s) m.scale.set(s[0], s[1], s[2]); parent.add(m); return m; };
  const seg = (parent, s) => put(parent, ownMesh(sph, armour), Z3, s);
  const B = node('CE_Body', sc, [0, 0.45, 0]); seg(B, [0.64, 0.47, 0.43]);
  const N1 = node('CE_Neck_1', B, [0, 0.48, 0.08]); seg(N1, [0.6, 0.45, 0.41]);
  const N2 = node('CE_Neck_2', N1, [0, 0.48, 0.08]); seg(N2, [0.62, 0.46, 0.42]);
  const H = node('CE_Head', N2, [0, 0.62, 0.12]); seg(H, [1.05, 1, 1]);
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'L' : 'R';
    put(H, ownMesh(sph, glow), [s * 0.19, 0.14, 0.42], [0.26, 0.17, 0.12]);
    const ant = put(H, cyl(0.02, 0.02, 0.5, '#c01818', metal, 6), [s * 0.22, 0.68, 0]); ant.rotation.z = -s * 0.44;
    put(H, ball(0.08, '#e0283c', metal), [s * 0.32, 0.93, 0]);
    const mand = node('CE_Mandible_' + S, H, [s * 0.16, -0.2, 0.38]);
    const cone = new THREE.ConeGeometry(0.07, 0.5, 6); cone.rotateX(Math.PI / 2); cone.translate(0, 0, 0.25);
    put(mand, new THREE.Mesh(cone, mat('#1a0a06', metal)), Z3);
    const sh = node('CE_Shoulder_' + S, N2, [s * 0.38, 0.22, 0]);
    put(sh, rbox(0.62, 0.26, 0.3, 0.06, '#c01818', metal), [s * 0.3, 0, 0]);
    const el = node('CE_Elbow_' + S, sh, [s * 0.62, 0, 0]);
    put(el, rbox(0.34, 0.34, 0.42, 0.06, '#c01818', metal), Z3);
    put(el, cyl(0.055, 0.055, 0.25, '#1a1f2c', metal, 10), [0, 0, 0.3]).rotation.x = Math.PI / 2;
    put(el, ownMesh(sph, glow), [0, 0, 0.43], [0.15, 0.15, 0.06]);
    const lens = new THREE.Object3D(); lens.position.set(0, 0, 0.43); el.add(lens); lenses.push(lens);
    const wr = node('CE_Wrist_' + S, el, [0, -0.2, 0]);
    put(wr, cyl(0.035, 0.035, 0.6, '#c01818', metal, 8), [0, -0.3, 0]);
    if (S === 'L') put(wr, rbox(0.34, 0.3, 0.16, 0.05, '#c9ced8', steel), [0, -0.78, 0.08]);   // the DIG scoop
    else {                                                                                   // the CRUNCH saw and its teeth
      put(wr, rbox(0.08, 0.75, 0.05, 0.02, '#c9ced8', steel), [0, -0.65, 0]);
      for (let k = 0; k < 6; k++) for (const t of [-1, 1]) put(wr, rbox(0.1, 0.05, 0.03, 0.01, '#c9ced8', steel), [t * 0.08, -0.32 - 0.12 * k, 0]);
    }
  }
  let prev = B;
  for (let k = 1; k <= 8; k++) {
    const t = node('CE_Tail_' + k, prev, [0, k === 1 ? -0.03 : 0, -0.56]); seg(t, [0.61 - 0.03 * (k - 1), 0.413 - 0.019 * (k - 1), 0.6]);
    for (const s of [-1, 1]) put(node(`CE_Leg_${k}_${s < 0 ? 'L' : 'R'}`, t, [s * (0.465 - 0.015 * (k - 1)), -0.2, 0]), cyl(0.03, 0.03, 0.5, paint.frame, metal, 6), Z3);
    prev = t;
  }
  put(prev, cyl(0.12, 0.01, 0.4, paint.armour, metal, 8), [0, 0, -0.42]).rotation.x = -Math.PI / 2;
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const md = { root, body, legs: [], glow, armour, gl: { k: 'centipede', joints: J, cur: {} }, model: null, ...robotHud(root, ...MODELS.centipede.hud) };
  centRig(md, J, lenses);
  return md;
}
// #355: Razor's rig, on its model or the one built in code: its three saw discs (saws: the head's spins on its z, the side
// ones' on x), its two gun muzzles (where its rounds leave from), and its stomp's shockwave (a flat glowing ring on the
// ground, hidden till it stomps: it isn't in the .glb), on its root so it rings out round where it stands
function razorRig(md, saws, muzzles) {
  md.saws = saws; md.muzzles = muzzles;
  const geo = new THREE.RingGeometry(0.9, 1, 48, 1); geo.rotateX(-Math.PI / 2);
  const rm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.35, 0.2), toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  md.ring = new THREE.Mesh(geo, rm); md.ring.visible = false; md.ring.position.y = 0.35; md.root.add(md.ring);
  const g0 = md.glow.dispose.bind(md.glow); md.glow.dispose = () => { g0(); rm.dispose(); };   // (removeRobot frees the ring's material too)
}
// #355: Razor built in code, for when its model isn't in (offline, a 404, file://): the model's own joints, by name and in their
// places (so the same poses drive it), each with a plain piece: a jagged dark nine-sided body with its crest of red spikes,
// a steel saw disc on top with a glowing star hub and one on each side, two long arms up and out to red spiky guns, and four
// long steel blade legs out to their points
function buildRazor(paint) {
  const mdl = modelRobot('razor', paint); if (mdl) return mdl;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const { armour, glow } = robotMats(paint), metal = { metalness: 0.45, roughness: 0.45 }, steel = { metalness: 0.85, roughness: 0.25 };
  const J = {}, sc = new THREE.Group(), fit = new THREE.Group(); fit.rotation.y = Math.PI; fit.scale.setScalar(RAZOR.scale); fit.add(sc); body.add(fit);
  const node = (n, parent, p) => { const g = new THREE.Group(); g.name = n; g.rotation.order = 'YZX'; g.position.set(p[0], p[1], p[2]); parent.add(g); J[n] = g; return g; };
  // a bar from a to b (in its parent's space), r thick, tapering to rt at b
  const bar = (parent, a, b, r, rt, color, opts, seg = 6) => {
    const A = new V3(...a), d = new V3(...b).sub(A), L = d.length(), m = cyl(rt, r, L, color, opts, seg);
    m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); parent.add(m); return m;
  };
  const sawDisc = (n, parent, p, axis, R) => {
    const g = new THREE.Group(); g.name = n; g.position.set(...p); parent.add(g);
    const d = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.1, R + 0.1, 0.09, 14), mat(paint.ram, steel)); d.castShadow = true;
    if (axis === 'z') d.rotation.x = Math.PI / 2; else d.rotation.z = Math.PI / 2;
    g.add(d);
    for (let k = 0; k < 7; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.09), mat(paint.ram, steel)), a = k / 7 * Math.PI * 2;   // its raked teeth
      if (axis === 'z') { t.position.set(Math.cos(a) * (R + 0.12), Math.sin(a) * (R + 0.12), 0); t.rotation.z = a + 0.6; } else { t.position.set(0, Math.sin(a) * (R + 0.12), Math.cos(a) * (R + 0.12)); t.rotation.x = -a - 0.6; }
      g.add(t); }
    return g;
  };
  const B = node('RZ_Body', sc, [0, 2.4, 0]);
  const hull = ownMesh(new THREE.CylinderGeometry(0.76, 1.05, 1.3, 9), armour); hull.position.y = 0.05; B.add(hull);
  const belt = cyl(0.95, 0.95, 0.25, paint.stripe, metal, 9); belt.position.y = -0.55; B.add(belt);
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); bar(B, [c * 0.62, 0.6, s * 0.62], [c * 0.97, 1.05, s * 0.97], 0.16, 0.01, paint.stripe, metal, 4); }   // its jagged crest
  bar(B, [0, 0.6, 0], [0, 0.85, 0], 0.22, 0.18, paint.dark, metal);
  const saws = [sawDisc('RZ_Saw_Head', B, [0, 1.45, 0], 'z', 0.62), sawDisc('RZ_Saw_L', B, [1.22, 0.1, -0.05], 'x', 0.5), sawDisc('RZ_Saw_R', B, [-1.22, 0.1, -0.05], 'x', 0.5)];
  const hub = ownMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 5), glow); hub.rotation.x = Math.PI / 2; hub.position.set(0, 1.45, 0.1); B.add(hub);
  const muzzles = [];
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R';
    const sh = node('RZ_Shoulder_' + S, B, [s * 0.8, 0.55, 0]);
    bar(sh, [0, -0.15, 0], [s * 0.25, 0.2, 0], 0.3, 0.16, paint.stripe, metal, 5);
    bar(sh, [0, 0, 0], [s * 0.95, 0.8, 0.05], 0.17, 0.13, paint.frame, metal);
    const el = node('RZ_Elbow_' + S, sh, [s * 0.95, 0.8, 0.05]);
    el.add(ball(0.17, paint.dark, metal));
    bar(el, [0, 0, 0], [s * 0.6, 1.0, 0.1], 0.13, 0.11, paint.frame, metal);
    const gun = bar(el, [s * 0.6, 1.0, 0.1], [s * 1.0, 1.66, 0.17], 0.24, 0.2, paint.stripe, metal, 8);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 4), mat(paint.ram, steel)); sp.position.set(Math.cos(a) * 0.26, (k % 2) * 0.2 - 0.1, Math.sin(a) * 0.26); sp.rotation.z = -Math.cos(a) * 1.3; sp.rotation.x = Math.sin(a) * 1.3; gun.add(sp); }   // its spikes
    const mz = ownMesh(new THREE.SphereGeometry(0.1, 8, 6), glow); mz.position.set(s * 1.15, 1.92, 0.19); el.add(mz);
    const at = new THREE.Object3D(); at.position.copy(mz.position); el.add(at); muzzles.push(at);
  }
  for (const [S, sx, sz] of [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]]) {
    const hip = node('RZ_Hip_' + S, B, [sx * 0.55, -0.55, sz * 0.45]);
    bar(hip, [0, 0, 0], [sx * 0.8, 0.7, sz * 0.7], 0.17, 0.14, paint.frame, metal);
    bar(hip, [sx * 0.8, 0.7, sz * 0.7], [sx * 1.0, 1.2, sz * 0.85], 0.15, 0.01, paint.stripe, metal, 4);
    bar(hip, [sx * 0.8, 0.7, sz * 0.7], [sx * 1.3, -0.65, sz * 1.2], 0.22, 0.15, paint.ram, steel, 4);
    bar(hip, [sx * 1.3, -0.65, sz * 1.2], [sx * 1.5, -1.85, sz * 1.4], 0.15, 0.01, paint.ram, steel, 4);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const md = { root, body, legs: [], glow, armour, gl: { k: 'razor', joints: J, cur: {} }, model: null, ...robotHud(root, ...MODELS.razor.hud) };
  razorRig(md, saws, muzzles);
  return md;
}
// #123: the satellite (the boys' drawing, #117 page 1): a round body with its glitch-red eye and a dark band, two long
// solar-panel wings out either side on struts (each panel in cells, as drawn), a dish underneath with the glowing emitter
// its link beams leave from (ROBOT_TYPES.satellite.beamY), and an antenna. The wings tilt on their struts (wings)
function buildSatellite(paint) {
  const mdl = modelRobot('satellite', paint); if (mdl) return mdl;   // #124: the boys' model, once it's in
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const metal = { metalness: 0.6, roughness: 0.35 }, steel = { metalness: 0.85, roughness: 0.25 };
  const { armour, glow } = robotMats(paint);
  body.add(ownMesh(new THREE.SphereGeometry(1.3, 20, 14), armour));
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.13, 8, 28), mat(paint.dark, metal)); band.rotation.x = Math.PI / 2; body.add(band);
  const eye = ownMesh(new THREE.SphereGeometry(0.42, 14, 10), glow); eye.position.set(0, 0.15, -1.16); body.add(eye);
  const wings = [];
  for (const s of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.x = s * 1.3; body.add(wing);
    const strut = cyl(0.1, 0.1, 1.1, paint.frame, steel, 8); strut.rotation.z = Math.PI / 2; strut.position.x = s * 0.5; wing.add(strut);
    const panel = rbox(3.8, 0.12, 1.7, 0.05, paint.panel, { metalness: 0.4, roughness: 0.3 }); panel.position.x = s * 2.95; wing.add(panel);
    for (let k = 0; k <= 4; k++) { const rib = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 1.76), mat(paint.ram, steel)); rib.position.x = s * (1.05 + 0.95 * k); wing.add(rib); }
    const spar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 0.08), mat(paint.ram, steel)); spar.position.x = s * 2.95; wing.add(spar);
    wings.push(wing);
  }
  const dish = cyl(0.85, 0.35, 0.4, paint.ram, steel, 18); dish.position.y = -1.35; body.add(dish);
  const emit = ownMesh(new THREE.SphereGeometry(0.2, 10, 8), glow); emit.position.y = -1.6; body.add(emit);
  const antenna = cyl(0.05, 0.07, 1.2, paint.frame, steel, 6); antenna.position.y = 1.85; body.add(antenna);
  const atip = ownMesh(new THREE.SphereGeometry(0.16, 10, 8), glow); atip.position.y = 2.5; body.add(atip);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, body, legs: [], glow, armour, wings, ...robotHud(root, 3.4, 3.4) };
}

// Every robot type. Shared fields:
//  icon: its squad tag; health; hitY/hitR: the sphere rounds hit (hitY above r.pos);
//  top: how high its head is (a Bouncer can spring off it; null = not a springboard);
//  beamY: where a mending beam leaves it; spec: stands in for MECH; paint; build: its model;
//  ai: its glitched brain; ally: its brain as a squadmate (its squad job); pose: its animation;
//  parts: what it's built from (ids in PARTS); takeMax: parts a player may take (default REPAIR.takeMax);
//  notice: how close a player has to be before it stops roaming and comes for them;
//  tell: its glitch tell (named in state()); hot(r): about to attack (the ❗ and a faster flicker);
//  sparkBox: [width, depth, height, height range] it spits glitch sparks from.
// Optional: move(r, dt) moves it itself (returns true) instead of walking; tick(r, dt) after
// it walks (a drone holds its height); flicker(r, dt, hot) its own glitched glow; flies; swarm.
// #120: flash(r) its armour's own flash (a Ninja's tell); crew: the type that comes with it (spawn); noKit: it drops no kit.
const ROBOT_TYPES = {
  charger: {
    ic: 'charger', health: 100, hitY: 2.2, hitR: 2.5, top: 3.9, beamY: 3.6,
    spec: { topSpeed: 6.5, backSpeed: 5, accel: 4.5, brake: 8, boostSpeed: 17, boostAccel: 18, legTurn: 2.4, torsoTurn: 4, stride: 1.6, radius: 2.0 },
    paint: { armour: '#8a5cff', frame: '#2a2f40', dark: '#1a1f2c', ram: '#c9ced8', stripe: '#ffd83d', glow: '#ff2f5b' },
    build: buildCharger, ai: chargerAI, ally: allyCharger, pose: chargerPose,
    parts: ['armour', 'battery', 'motor', 'wiring', 'ram'],
    notice: 60,
    tell: 'jolt',        // its glow flickers and its body jolts when the glitch spikes
    hot: (r) => r.ai.mode === 'windup' || r.ai.mode === 'charge',
    sparkBox: [3, 4, 2, 1.6],
  },
  // Keeps its distance and shoots: backs off inside keep[0], closes in past keep[1].
  // A shot is `gun.aim` seconds of laser on the target, then one round.
  sniper: {
    ic: 'sniper', health: 70, hitY: 5.3, hitR: 1.8, top: 6.4, beamY: 5.6,
    spec: { topSpeed: 6.2, backSpeed: 2.5, accel: 3.2, brake: 6, legTurn: 2.2, torsoTurn: 3.0, stride: 2.8, radius: 1.5 },
    paint: { armour: '#2e9f86', frame: '#2a2f40', dark: '#1a1f2c', ram: '#c9ced8', stripe: '#ffd83d', glow: '#ff2f5b' },
    build: buildSniper, ai: sniperAI, ally: allySniper, pose: sniperPose, flicker: stutterGlow,
    parts: ['scope', 'armour', 'motor', 'wiring'],          // the 🔭 scope is the Sniper's alone
    notice: 75, keep: [36, 54],
    gun: { aim: 1.1, cool: 2.4, range: 75, allyAim: 0.5, allyCool: 1.8, allyRange: 70 },
    tell: 'stutter',     // its eye blinks in stuttering pairs and its aim laser shakes
    hot: (r) => r.ai.aimT > 0,
    sparkBox: [1.4, 1.8, 4.6, 1.6],
  },
  // Small flyers that come as a swarm of `swarm`. They circle a player at `orbit` metres and
  // take turns diving in to zap (at most two at once). The whole swarm drops one repair kit.
  drone: {
    ic: 'drone', health: 20, hitY: 0, hitR: 1.0, top: null, beamY: 0.2, flies: true, alt: 5.2, swarm: 6,
    spec: { topSpeed: 9, backSpeed: 4, accel: 9, brake: 10, legTurn: 3.6, torsoTurn: 6, stride: 50, radius: 0.7 },
    paint: { armour: '#ffd83d', frame: '#3a4152', dark: '#14182a', glow: '#ff2f5b' },
    build: buildDrone, ai: droneAI, ally: allyDrone, pose: dronePose, tick: droneFly,
    parts: ['rotor', 'battery', 'wiring'], takeMax: 1,     // a small robot: one part each
    notice: 45, orbit: 10, zapReach: 1.8, scout: 70, scoutMin: 15,
    tell: 'lurch',       // it drops and lurches in the air, and its rotors sputter
    hot: (r) => r.ai.mode === 'dive',
    sparkBox: [0.8, 0.8, -0.2, 0.5], sparkN: 0.4,
  },
  // Jumps on you; on the way it springs off other robots' heads, and each bounce adds to the stomp.
  // jump: reach (how far it jumps at a player), hop (how far between springboards), foot (landing slop),
  // crouch/land (seconds), wild (chance a glitched hop goes off at random), miss (how far off a glitched hop lands).
  bouncer: {
    ic: 'bouncer', health: 70, hitY: 2.6, hitR: 1.7, top: 4.1, beamY: 3.0,
    spec: { topSpeed: 4.5, backSpeed: 2, accel: 4, brake: 6, legTurn: 2.5, torsoTurn: 4, stride: 2.4, radius: 1.4 },
    paint: { armour: '#4f7dff', frame: '#2a2f40', dark: '#1a1f2c', ram: '#c9ced8', glow: '#ff2f5b' },
    build: buildBouncer, ai: bouncerAI, ally: allyBouncer, pose: bouncerPose, move: bouncerFly,
    parts: ['spring', 'motor', 'armour', 'battery'],
    notice: 45,
    jump: { reach: 22, hop: 13, foot: 1.6, crouch: 0.5, land: 0.7, wild: 0.15, miss: [0.6, 2.4], allyCool: 3 },
    tell: 'misbounce',   // it bounces off at random and lands in the wrong spot
    hot: (r) => r.ai.mode === 'crouch' || !!r.air,
    sparkBox: [2, 2, 2, 1.6],
  },
  // #120: fast and dodgy. Circles at NINJA.ninja.keep, then flashes (the tell), dashes in, kicks a combo and dashes away
  // (NINJA: its numbers). Its dashes move it itself (move: ninjaMove); squad job: the flanker (allyNinja). It comes with
  // its minions (spawn: a crew), from wave NINJA.from
  ninja: {
    ic: 'ninja', health: NINJA.ninja.health, hitY: 3.0, hitR: 1.6, top: 4.9, beamY: 3.4,
    spec: { topSpeed: NINJA.ninja.topSpeed, backSpeed: 4, accel: 10, brake: 14, boostSpeed: 14, boostAccel: 24, legTurn: 4.5, torsoTurn: 6, stride: 2.0, radius: 1.2 },
    paint: { armour: '#3fbf4f', frame: '#2a2f40', dark: '#1a1f2c', ram: '#c9ced8', glow: '#ff2f5b' },
    build: buildNinja, ai: ninjaAI, ally: allyNinja, pose: ninjaPose, move: ninjaMove, flicker: ninjaFlicker, flash: ninjaFlash,
    parts: ['jetboots', 'motor', 'armour', 'wiring'],     // the 🥷 jet boots are the Ninja's alone
    notice: NINJA.ninja.notice, crew: 'minion',
    tell: 'flash',       // before every dash it stops, its armour flashes white and its glow strobes (the ❗)
    hot: (r) => r.ai.mode === 'tell' || r.ai.mode === 'dash' || r.ai.mode === 'combo',
    sparkBox: [1.4, 1.0, 2.2, 2],
  },
  // #120: the Ninja's minions. Small, grey, slower and weaker: they walk with their Ninja and give a single kick
  minion: {
    ic: 'minion', health: NINJA.minion.health, hitY: 1.6, hitR: 1.0, top: 2.8, beamY: 1.8,
    spec: { topSpeed: NINJA.minion.topSpeed, backSpeed: 2, accel: 6, brake: 9, legTurn: 3.2, torsoTurn: 5, stride: 1.2, radius: 0.8 },
    paint: { armour: '#8d939e', frame: '#5b616d', dark: '#2a2f3a', ram: '#c9ced8', glow: '#ff2f5b' },
    build: buildMinion, ai: minionAI, ally: allyNinja, pose: minionPose,
    parts: ['motor', 'armour', 'wiring'], takeMax: 1, noKit: true,   // a small robot: one part each; it drops no repair kit
    notice: NINJA.minion.notice,
    tell: 'wobble',      // it wobbles side to side before it kicks
    hot: (r) => r.ai.mode === 'windup',
    sparkBox: [0.8, 0.6, 1.2, 1.2], sparkN: 0.5,
  },
  // #121: your clone, made by the copier from player 1's mech (spawnClone: its spec, health, damage and look are the
  // player's; these are only the defaults). Its brain uses the player's weapons (cloneAI, cloneTick). mechModel: it wears a
  // mech's model (buildClone; clonePose runs the mech's own sync). Fixed, it vanishes (vanish): noParts (its parts are only
  // its 🔍 puzzle's tiles: none can be taken), noKit, noSquad (it never takes a squad place, so it never asks who goes home)
  clone: {
    ic: 'clone', health: MECH_HEALTH * COPIER.clone.health, hitY: MECH_HIT.y, hitR: MECH_HIT.r, top: null, beamY: 5,
    spec: MECH, paint: PAINT,
    build: () => buildClone(spawnClone.of), ai: cloneAI, ally: allyAI, pose: clonePose, tick: cloneTick,
    parts: ['armour', 'motor', 'battery', 'wiring'],
    takeMax: 0, noParts: true, noKit: true, noSquad: true, vanish: true, mechModel: true,
    notice: Infinity,
    tell: 'windup',      // it stops and winds up before a punch or kick; its rail gun's barrels gather pink sparks as it charges
    hot: (r) => r.ai.mode === 'windup' || !!r.charge,
    sparkBox: [3, 3, 4, 3],
  },
  // #122: the Knight, the boss of the boss waves (KNIGHT: its numbers). Big and slow to turn; its sword up close and its axe
  // thrown along the ground at range (knightAI; the axes fly in Axes). boss: the boss bar shows it and a boss wave brings it;
  // its fix board is bigger (bossPlan) and fixed it gives its rare part (rare: the ⚔️ sword, never among the parts it can be
  // taken apart for) and the Knight trophy, and doesn't join the squad (noSquad: no name, nobody goes home: bossFixed).
  // weight / shockK / pushK: heavy (separate, shockRobot, hitRobot); downTime: it stays down longer than ROBOT.downTime
  knight: {
    ic: 'knight', health: KNIGHT.health, hitY: 4.8 * KNIGHT.scale, hitR: 3.4 * KNIGHT.scale, top: 8.3 * KNIGHT.scale, beamY: 6 * KNIGHT.scale,
    spec: { topSpeed: KNIGHT.topSpeed, backSpeed: 1.5, accel: 2.2, brake: 5, legTurn: KNIGHT.legTurn, torsoTurn: 1.2, stride: 3.2, radius: KNIGHT.radius },
    paint: { armour: '#f2b200', frame: '#3a3f52', dark: '#1a1f2c', ram: '#d7dce6', stripe: '#b0700c', glow: '#ff2f5b' },
    build: buildKnight, ai: knightAI, ally: allyAI, pose: knightPose, tick: knightTick,
    parts: ['armour', 'motor', 'battery', 'wiring'], rare: KNIGHT.part,
    boss: true, noSquad: true, name: KNIGHT.name, cfg: KNIGHT,   // (#141: cfg, its config: its board for bossPlan)
    notice: KNIGHT.notice, downTime: KNIGHT.downTime, weight: KNIGHT.weight, shockK: KNIGHT.shockK, pushK: KNIGHT.pushK,
    tell: 'raise',       // it stops and raises its sword (the blade glowing) or its axe before every blow
    hot: (r) => r.ai.mode === 'windup',
    sparkBox: [4, 2.6, 6, 4],
  },
  // #141: a child's Centipede, the second boss (CENTIPEDE: its numbers). Long and low, rearing up at the front; LASER at range,
  // CRUNCH up close and DIG under the ground (centipedeAI; each move runs on its own clock in centStep, the dig's tunnel in
  // move). balls: its hit shape (centBalls), a ball on its head, neck and front and one on each tail segment, so a shot at its
  // tail lands. Beaten like the Knight (Q4 A): its bigger board (bossPlan, cfg.board), its rare part (the 🪚 saw) and its
  // trophy, and it doesn't join the squad. flash: its armour pulses red through every wind-up, with the ❗ (hot)
  centipede: {
    ic: 'centipede', health: CENTIPEDE.health, hitY: CENTIPEDE.hit.neck[1] * CENTIPEDE.scale, hitR: CENTIPEDE.hit.neck[2] * CENTIPEDE.scale, top: 2.6 * CENTIPEDE.scale, beamY: 1.6 * CENTIPEDE.scale,
    spec: { topSpeed: CENTIPEDE.topSpeed, backSpeed: 1.5, accel: 2.4, brake: 5, legTurn: CENTIPEDE.legTurn, torsoTurn: 1.2, stride: 0.9 * 2.2 * CENTIPEDE.scale / 2, radius: CENTIPEDE.radius },
    paint: { armour: '#ff7a1a', frame: '#7a2a08', dark: '#1a0a06', ram: '#c9ced8', stripe: '#e0283c', glow: '#ff2f5b' },
    build: buildCentipede, ai: centipedeAI, ally: allyAI, pose: centipedePose, tick: centipedeTick, move: centipedeMove, balls: centBalls,
    parts: ['armour', 'motor', 'battery', 'wiring'], rare: CENTIPEDE.part,
    boss: true, noSquad: true, name: CENTIPEDE.name, cfg: CENTIPEDE,
    notice: CENTIPEDE.notice, downTime: CENTIPEDE.downTime, weight: CENTIPEDE.weight, shockK: CENTIPEDE.shockK, pushK: CENTIPEDE.pushK,
    tell: 'rear',        // it stops and rears up (its armour pulsing red) before every move
    hot: (r) => r.ai.mode === 'windup' || !!r.mv,
    flash: (r) => (r.state === 'glitched' && r.ai.mode === 'windup' ? 0.35 + 0.3 * Math.sin(r.t * 24) : 0),
    sparkBox: [3, 6, 0.5, 4],
  },
  // #355: Razor, the third boss (RAZOR: its numbers; one of the boys' drawings). Tall on its four blade legs; SMASH up close,
  // STOMP's shockwave far round it and SHOOT at range (razorAI; the stomp's ring runs in tick). Beaten like the Knight and the
  // Centipede: its bigger board (bossPlan, cfg.board), its rare part (the 💿 saw blade) and its trophy, and it doesn't join the
  // squad. flash: its armour pulses red through every wind-up, with the ❗ (hot)
  razor: {
    ic: 'razor', health: RAZOR.health, hitY: 2.6 * RAZOR.scale, hitR: 1.5 * RAZOR.scale, top: 5.8 * RAZOR.scale, beamY: 2.4 * RAZOR.scale,
    spec: { topSpeed: RAZOR.topSpeed, backSpeed: 1.5, accel: 2.2, brake: 5, legTurn: RAZOR.legTurn, torsoTurn: 1.2, stride: 2.4 * RAZOR.scale, radius: RAZOR.radius },
    paint: { armour: '#3a3f4c', frame: '#2a2e38', dark: '#0d0f14', ram: '#c9ced8', stripe: '#8c0a14', glow: '#ff2f5b' },
    build: buildRazor, ai: razorAI, ally: allyAI, pose: razorPose, tick: razorTick,
    parts: ['armour', 'motor', 'battery', 'wiring'], rare: RAZOR.part,
    boss: true, noSquad: true, name: RAZOR.name, cfg: RAZOR,
    notice: RAZOR.notice, downTime: RAZOR.downTime, weight: RAZOR.weight, shockK: RAZOR.shockK, pushK: RAZOR.pushK,
    tell: 'raise',       // it stops and raises its blades, its guns or its arms (its armour pulsing red) before every move
    hot: (r) => r.ai.mode === 'windup',
    flash: (r) => (r.state === 'glitched' && r.ai.mode === 'windup' ? 0.35 + 0.3 * Math.sin(r.t * 24) : 0),
    sparkBox: [4, 3, 2.4 * RAZOR.scale, 3],
  },
  // #123: the satellite (SATELLITE: its numbers). It floats high (flies: no ground robot's ram, stomp, kick or sword reaches it as a
  // squadmate; high: out of a punch's or kick's reach while it's up, and the cannon's lock-on aims up at it) and never attacks:
  // it hangs back over its robots and links them (Satellites: the beams, the shields, the harder hits). Fixed, it's the booster:
  // it links its squadmates instead (its job: link range, paid in its own part, the 🔆 solar panel)
  satellite: {
    ic: 'satellite', health: SATELLITE.health, hitY: 0, hitR: 2.4, top: null, beamY: -1.6, flies: true, high: true, alt: SATELLITE.alt,
    spec: { topSpeed: SATELLITE.topSpeed, backSpeed: 2, accel: 2.5, brake: 4, legTurn: 1.4, torsoTurn: 2, stride: 50, radius: 1.6 },
    paint: { armour: '#e8ecf4', frame: '#3a4152', dark: '#1a1f2c', ram: '#c9ced8', panel: '#2f6fe0', glow: '#ff2f5b' },
    build: buildSatellite, ai: satelliteAI, ally: allyAI, pose: satellitePose, tick: satelliteTick,
    parts: ['solar', 'battery', 'wiring'],     // the 🔆 solar panel is the satellite's alone
    notice: SATELLITE.link.range,
    tell: 'beam',        // it doesn't attack: its tell is its beams, and the shields on what they reach
    hot: () => false,
    sparkBox: [2.4, 2.4, -0.8, 1.6],
  },
};
const takeMaxOf = (r) => ROBOT_TYPES[r.type].takeMax ?? REPAIR.takeMax;

function spawnRobot(type, x, z) {
  const T = ROBOT_TYPES[type]; if (!T) return null;
  const p = Game.humans[0]?.mech, heading = p ? Math.atan2(-(p.pos.x - x), -(p.pos.z - z)) : 0;
  const r = newMech(x, z, heading);
  Object.assign(r, {
    id: Game.nextId++, type, spec: T.spec, health: T.health, maxHealth: T.health, state: 'glitched',
    t: 0, downT: 0, downs: 0, reboots: 0, glow: 3, glowMode: 'flicker', flickT: 0, sparkT: Math.random() * 0.5, hitFlash: 0,
    hits: { gun: 0, punch: 0, kick: 0, em: 0, rail: 0 },
    // how it's being beaten: damage since it last booted by weapon, electromagnetic shock (0..ROBOT.shockMax),
    // and once it's down, what beat it ('em' = shut down by shock, else the last hit's weapon) and its faults
    harm: {}, shock: 0, beatenBy: null, faults: null,
    ai: { think: Math.random() * 0.05, mode: 'stalk', t: 0.6, alert: 0 },
    wires: makeWires(REPAIR.wires), wrongWires: 0, repairBy: null, name: null, leader: null,
    board: null,                   // P3-1: its fix board once it's down in a wave (fixPlan; null at wave 0)
    parts: T.parts.slice(),        // the parts still on it, offered when it's taken apart
    lift: 0,                       // height above the ground (a drone's flight, a Bouncer dropping)
    swarm: null,                   // a drone's swarm id
    // a Bouncer: its hop in progress, bounces in this chain, the last finished chain, its best, all of them,
    // how far its last hop landed from where it meant to, hops gone off at random, stomps landed
    air: null, bounces: 0, lastChain: 0, bestChain: 0, totalBounces: 0, miss: 0, wild: 0, stomps: 0,
    lurches: 0,                    // a drone's glitch lurches
  });
  r.model = T.build(T.paint); scene.add(r.model.root);
  setGlowColor(r, GLOW_COLORS[Math.floor(Math.random() * GLOW_COLORS.length)]);
  Game.robots.push(r);
  return r;
}
// A robot's glow colour (its own material, so only it changes) and glowK, which scales its glow
// level so every colour peaks at the same brightness (GLOW_LUM): r.glow means the same in any colour.
function setGlowColor(r, hex) {
  const c = new THREE.Color(hex), lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;   // linear
  r.glowColor = hex; r.glowK = clamp(GLOW_LUM / lum, 0.55, 2.5);
  r.model.glow.emissive.copy(c);
}
// Drop robots into the meadow: spawn('sniper', x, z). A swarm type (drones) comes as a
// whole swarm in a ring round (x, z) and returns the list; any other type returns the robot.
let nextSwarm = 1;
// #120: a Ninja comes as a crew: the Ninja at (x, z) and n of its minions (minionsFor the wave) round it, returned as a
// list, the Ninja first. Each minion knows its Ninja (r.crew = the Ninja's id; the Ninja's r.crew = its own)
const minionsFor = (wave) => (wave >= NINJA.more ? NINJA.minions[1] : NINJA.minions[0]);
function spawn(type, x, z, n) {
  const T = ROBOT_TYPES[type]; if (!T) return null;
  if (T.vanish) return spawnClone(Game.humans[0], x, z);   // #121: a clone of player 1, as the copier makes one
  if (T.crew) {
    const lead = spawnRobot(type, x, z), out = [lead], k = Number.isInteger(n) && n >= 0 ? n : minionsFor(Game.wave);
    lead.crew = lead.id;
    for (let i = 0; i < k; i++) {
      const a = lead.legHeading + Math.PI + (i - (k - 1) / 2) * 0.9, q = spawnRobot(T.crew, x - Math.sin(a) * 4, z - Math.cos(a) * 4);
      q.crew = lead.id; out.push(q);
    }
    return out;
  }
  if (!T.swarm) { const r = spawnRobot(type, x, z); if (T.flies && r) { r.lift = T.alt; r.pos.y += T.alt; } return r; }   // (#123: a satellite starts up high)
  const sw = { id: nextSwarm++, n: T.swarm, wp: null, wpUntil: 0, seen: -1e9, kit: false };
  Game.swarms[sw.id] = sw;
  const out = [];
  for (let i = 0; i < T.swarm; i++) {
    const a = i / T.swarm * Math.PI * 2, r = spawnRobot(type, x + Math.cos(a) * 3, z + Math.sin(a) * 3);
    r.swarm = sw.id; r.orbitA = a; r.lift = T.alt; r.pos.y += T.alt;
    out.push(r);
  }
  return out;
}

function nearestPlayer(r) {
  let best = null, bd = Infinity;
  for (const h of Game.humans) {
    if (h.mech.state === 'down' || Two.shielded(h.mech)) continue;      // a powered-down mech isn't a target (#167 slice 8: nor a fighting one)
    const d = Math.hypot(h.mech.pos.x - r.pos.x, h.mech.pos.z - r.pos.z); if (d < bd) { bd = d; best = h.mech; }
  }
  // #167 slice 7: or the friend's (not while their page is paused)
  const f = Two.peer?.m; if (f && f.state !== 'down' && !f.away && !Two.shielded(f) && flatDist(f, r) < bd) best = f;
  return best;
}
// #59: what a glitched robot goes for: the nearest running player's mech or running squadmate. A Charger or a Bouncer
// can't reach a drone in the air (ground: true leaves flying squadmates out). With no squad it's nearestPlayer.
function nearestFoe(r, ground = false) {
  let best = nearestPlayer(r), bd = best ? Math.hypot(best.pos.x - r.pos.x, best.pos.z - r.pos.z) : Infinity;
  for (const q of Game.squad) {
    if (q.state !== 'ally' || (ground && ROBOT_TYPES[q.type].flies)) continue;
    const d = Math.hypot(q.pos.x - r.pos.x, q.pos.z - r.pos.z); if (d < bd) { bd = d; best = q; }
  }
  return best;
}

// The Charger's brain. It thinks at 20 Hz and only writes input fields:
// stalk (close in, or back off for a run-up) -> windup (stop, paw, glare)
// -> charge (boost straight at you) -> recover (shake it off) -> stalk.
// Bend a heading error round trees and rocks in the next 10 m (closer than `dist`)
// (and round any extra `bodies`, e.g. a squadmate's leader: { x, z, r })
// (walls false: not round the towers' wall circles: World.round's way already keeps clear of them)
function avoid(r, err, dist, bodies = [], walls = true) {
  const h = r.legHeading, fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  for (const o of bodies.length ? obstacles.concat(bodies) : obstacles) {
    if (!walls && o.wall) continue;
    const ox = o.x - r.pos.x, oz = o.z - r.pos.z, along = ox * fx + oz * fz, lat = ox * rx + oz * rz;
    if (along > 0 && along < 10 && along < dist && Math.abs(lat) < o.r + r.spec.radius + 1) err += lat > 0 ? 0.9 : -0.9;
  }
  return err;
}

// Head for (x, z), bending round trees and rocks: `pace` throttle when facing it, slow while
// turning, and easing off inside `slowR` metres (0 = no easing). Returns how far it is.
function steer(r, x, z, pace = 1, slowR = 0, walls = true) {
  const dx = x - r.pos.x, dz = z - r.pos.z, dist = Math.hypot(dx, dz);
  const err = avoid(r, wrapAngle(Math.atan2(-dx, -dz) - r.legHeading), dist, [], walls);
  r.input.throttle = Math.abs(err) > 1.2 ? 0.2 * pace : slowR ? pace * clamp(dist / slowR, 0.15, 1) : pace;
  r.input.turn = clamp(-err * 2.5, -1, 1);
  return dist;
}
// A glitched robot comes for the nearest running player inside its type's `notice` range,
// or for anyone at all for ROBOT.alert seconds after it's been hit. Otherwise it roams.
function engaged(r, tgt) { return !!tgt && (flatDist(r, tgt) < ROBOT_TYPES[r.type].notice || r.ai.alert > 0); }
const meadowSpot = (rMax = 92) => { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * rMax; return { x: Math.cos(a) * d, z: Math.sin(a) * d }; };
// #167: the wave a beaten robot's fix board is set for: the wave in waves; in the endless world, wave 1's board shape
// (#193: its facts' band steps up with the level instead, World.band in powerDown)
const fixWave = () => Game.world ? 1 : Game.wave;
// #167: where a roaming robot heads next: anywhere in the meadow in waves; in the endless world, near its own home (World.roamSpot)
const roamSpot = (home) => Game.world ? World.roamSpot(home) : meadowSpot();
// Roaming: amble to a random spot in the meadow, then pick another (giving up on one after 25 s)
function roam(r, dt, pace = 0.45) {
  const ai = r.ai;
  ai.wpT = (ai.wpT || 0) - dt;
  const out = Game.world && World.wayOut(r.pos.x, r.pos.z, r.spec.radius);   // #217: one inside a tower heads out of its door first
  if (out) { ai.wp = out; ai.wpT = 25; }
  else if (!ai.wp || ai.wpT <= 0 || Math.hypot(ai.wp.x - r.pos.x, ai.wp.z - r.pos.z) < 6) { ai.wp = roamSpot(r.home); ai.wpT = 25; }
  steer(r, ai.wp.x, ai.wp.z, pace);
  r.input.boost = false; r.input.aimYaw = r.legHeading;
  ai.mode = 'roam';
}

function chargerAI(r, dt) {
  const ai = r.ai, inp = r.input, S = r.spec, tgt = nearestFoe(r, true);
  inp.boost = false;
  if (!engaged(r, tgt)) { roam(r, dt); return; }
  if (ai.mode === 'roam') { ai.mode = 'stalk'; ai.t = 0.6; }
  const dx = tgt.pos.x - r.pos.x, dz = tgt.pos.z - r.pos.z, dist = Math.hypot(dx, dz);
  const want = Math.atan2(-dx, -dz);
  let err = wrapAngle(want - r.legHeading);
  ai.t -= dt;
  // steer round trees and rocks ahead (not during a charge: it commits)
  if (ai.mode !== 'charge') err = avoid(r, err, dist);
  if (ai.mode === 'stalk') {
    inp.throttle = dist < 12 ? -0.7 : Math.abs(err) < 1 ? 1 : 0.3;
    if (ai.t <= 0 && dist > 10 && dist < 28 && Math.abs(err) < 0.2) { ai.mode = 'windup'; ai.t = 0.75; const k = loud(r.pos); if (k > 0) Sfx.snort(k); }
  } else if (ai.mode === 'windup') {
    inp.throttle = 0;
    if (ai.t <= 0) { ai.mode = 'charge'; ai.t = 2.2; }
  } else if (ai.mode === 'charge') {
    inp.throttle = 1; inp.boost = true;
    err = clamp(err, -0.3, 0.3);                       // it barely homes once it's going
    if (ai.t <= 0) { ai.mode = 'recover'; ai.t = 1.2; }
  } else if (ai.mode === 'recover') {
    inp.throttle = 0;
    if (ai.t <= 0) { ai.mode = 'stalk'; ai.t = 0.8; }
  }
  inp.turn = clamp(-err * 2.5, -1, 1);                 // positive turn swings the heading down
  inp.aimYaw = r.legHeading;
}

// G3 squad job: ramming. A squadmate Charger follows like any squadmate; when a glitched robot on the ground is
// within ALLY_RAM.reach of it (and within ALLY_RAM.lead of its leader) it paws the ground (windup), then charges it,
// homing as it goes. allyRams() lands the hit on contact: ramDamage(r), and its job boost adds SQUAD_UP.ram a level.
// It never rams a player or a squadmate.
const ramDamage = (r) => Math.round(ROBOT_HITS.ram.allyDmg * (1 + SQUAD_UP.ram * jobLv(r)));
const rammable = (q) => q.state === 'glitched' && !ROBOT_TYPES[q.type].flies && !q.air;
function allyCharger(r, dt) {
  const ai = r.ai, inp = r.input, lead = r.leader?.mech;
  ai.ramCool = (ai.ramCool || 0) - dt;
  const tgt = ai.ramAt && Game.robots.includes(ai.ramAt) && rammable(ai.ramAt) ? ai.ramAt : null;
  if (ai.mode === 'windup' || ai.mode === 'charge') {
    if (!tgt) { ai.mode = 'recover'; ai.t = ALLY_RAM.recover; }
    else {
      ai.t -= dt;
      const err = wrapAngle(Math.atan2(-(tgt.pos.x - r.pos.x), -(tgt.pos.z - r.pos.z)) - r.legHeading);
      inp.turn = clamp(-err * 2.5, -1, 1); inp.aimYaw = r.legHeading;
      if (ai.mode === 'windup') { inp.throttle = 0; inp.boost = false; if (ai.t <= 0) { ai.mode = 'charge'; ai.t = ALLY_RAM.charge; } }
      else { inp.throttle = 1; inp.boost = true; if (ai.t <= 0) { ai.mode = 'recover'; ai.t = ALLY_RAM.recover; } }
      return;
    }
  }
  if (ai.mode === 'recover') {
    inp.throttle = 0; inp.boost = false; ai.t -= dt;
    if (ai.t > 0) return;
    ai.mode = 'follow'; ai.ramAt = null; ai.ramCool = ALLY_RAM.cool;
  }
  if (ai.ramCool <= 0 && lead && lead.state !== 'down') {
    let best = null, bd = ALLY_RAM.reach;
    for (const q of Game.robots) if (rammable(q) && flatDist(q, lead) < ALLY_RAM.lead) { const d = flatDist(q, r); if (d < bd) { bd = d; best = q; } }
    if (best) {
      ai.mode = 'windup'; ai.t = ALLY_RAM.windup; ai.ramAt = best; inp.throttle = 0; inp.boost = false;
      const k = loud(r.pos); if (k > 0) Sfx.snort(k);
      return;
    }
  }
  allyAI(r, dt);
}
// A charging squadmate Charger that reaches its glitched target rams it (checked each tick, like rams(), with a
// reach past the bodies' separation)
function allyRams() {
  for (const r of Game.squad) {
    const q = r.ai.ramAt;
    if (r.type !== 'charger' || r.ai.mode !== 'charge' || r.speed < ALLY_RAM.minSpeed || !q || !Game.robots.includes(q) || !rammable(q)) continue;
    const dx = q.pos.x - r.pos.x, dz = q.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d > q.spec.radius + r.spec.radius + 0.6) continue;
    const dmg = ramDamage(r) * linkHit(r);                // (#123: × a satellite's link)
    hitRobot(q, dmg, 'ram', dx, dz, new V3(q.pos.x - dx / d * q.spec.radius, q.pos.y + ROBOT_TYPES[q.type].hitY, q.pos.z - dz / d * q.spec.radius));
    r.rams = (r.rams || 0) + 1; r.lastRam = dmg;
    r.push.x -= dx / d * 6; r.push.z -= dz / d * 6; r.speed = 0;     // it bounces off
    r.ai.mode = 'recover'; r.ai.t = ALLY_RAM.recover;
    if (!Game.manual) Sfx.ram();
  }
}

// ---------------------------------------------------------------------------
// The Sniper. Keeps its distance: inside keep[0] it turns and walks away (sliding
// along the rim if it's backed up against the hills), past keep[1] it closes in,
// between the two it stands. Its head tracks the target the whole time, so it
// can aim back over its shoulder while it walks off.
// ---------------------------------------------------------------------------
function sniperAI(r, dt) {
  const ai = r.ai, inp = r.input, T = ROBOT_TYPES.sniper, tgt = nearestFoe(r);
  inp.boost = false;
  ai.gunT = (ai.gunT || 0) - dt;
  if (!engaged(r, tgt)) { ai.aimT = 0; roam(r, dt); return; }
  const dx = tgt.pos.x - r.pos.x, dz = tgt.pos.z - r.pos.z, dist = Math.hypot(dx, dz);
  if (dist < T.keep[0]) {
    let ax = -dx / dist, az = -dz / dist;
    const R = Math.hypot(r.pos.x, r.pos.z);
    if (R > 80 && !Game.world) {
      // backed up against the rim: run round it (the way that's more "away"), edging back in
      const ox = r.pos.x / R, oz = r.pos.z / R, s = (-oz * ax + ox * az) >= 0 ? 1 : -1;
      ax = -oz * s - ox * 0.35; az = ox * s - oz * 0.35;
    }
    ai.mode = 'flee';
    steer(r, r.pos.x + ax * 20, r.pos.z + az * 20, 1);
  } else if (dist > T.keep[1]) { ai.mode = 'close'; steer(r, tgt.pos.x, tgt.pos.z, 0.6); }
  else { ai.mode = 'hold'; inp.throttle = 0; inp.turn = clamp(-wrapAngle(Math.atan2(-dx, -dz) - r.legHeading) * 2.5, -1, 1); }
  sniperGun(r, tgt, false, dt);
}
// Where a round should go to hit a body: a robot's middle, or a mech's
function aimPoint(b) { return new V3(b.pos.x, b.pos.y + (b.type ? ROBOT_TYPES[b.type].hitY : MECH_HIT.y), b.pos.z); }
// The rifle: the head swings to the target; a shot is a laser aim (gun.aim seconds), then one
// round once the head is on target. Glitched, the round goes a little wide (the stutter).
function sniperGun(r, tgt, ally, dt) {
  const ai = r.ai, G = ROBOT_TYPES.sniper.gun, inp = r.input, tp = aimPoint(tgt);
  const dist = Math.hypot(tp.x - r.pos.x, tp.z - r.pos.z);
  inp.aimYaw = Math.atan2(-(tp.x - r.pos.x), -(tp.z - r.pos.z));
  ai.aimAt = tgt;
  if (ai.aimT > 0) {
    ai.aimT -= dt;
    if (ai.aimT <= 0) {
      if (Math.abs(wrapAngle(r.torsoYaw - inp.aimYaw)) < 0.25) { sniperShoot(r, tp, ally); ai.gunT = ally ? G.allyCool : G.cool; }
      else ai.aimT = 0.15;                               // still swinging round: hold the aim a moment longer
    }
  } else if (ai.gunT <= 0 && dist < (ally ? sniperRange(r) : G.range)) {
    ai.aimT = ally ? G.allyAim : G.aim;
    const k = loud(r.pos); if (k > 0) Sfx.aimWhine(k);
  }
}
function sniperShoot(r, tp, ally) {
  const yaw = r.torsoYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const from = new V3(r.pos.x + rx * 0.85 + fx * 3.2, r.pos.y + 5.25, r.pos.z + rz * 0.85 + fz * 3.2);
  const dir = tp.clone().sub(from).normalize();
  if (!ally) { dir.applyAxisAngle(UP, (Math.random() - 0.5) * 0.05); dir.y += (Math.random() - 0.5) * 0.02; dir.normalize(); }
  // a squadmate's round flies at least past its (boosted) range, so a target it aims at is one it can reach
  Bullets.fire(from, dir, r, 'snipe', ally ? ROBOT_HITS.snipe.allyDmg : undefined, ally ? Math.max(ROBOT_HITS.snipe.range, sniperRange(r) + 15) : undefined);
  r.shots = (r.shots || 0) + 1;
  Sparks.burst(from.x, from.y, from.z, 6, ally ? SPARK_ZAP : SPARK_HOT, 4);
  const k = loud(r.pos); if (k > 0) Sfx.snipe(k);
}
// Squad job: hits from far away. Follows like any squadmate, and picks off the nearest
// glitched robot within gun.allyRange with its rifle (a quick cyan laser, then a round).
// G3: its job boost reaches SQUAD_UP.range further a level
const sniperRange = (r) => ROBOT_TYPES.sniper.gun.allyRange * (1 + SQUAD_UP.range * jobLv(r));
function allySniper(r, dt) {
  allyAI(r, dt);
  let best = null, bd = sniperRange(r);
  r.ai.gunT = (r.ai.gunT || 0) - dt;
  for (const q of Game.robots) if (q.state === 'glitched') { const d = flatDist(q, r); if (d < bd) { bd = d; best = q; } }
  if (!best) { r.ai.aimT = 0; return; }
  sniperGun(r, best, true, dt);
}

// ---------------------------------------------------------------------------
// The drone swarm. Roaming, each drone flies to its own place round the swarm's
// waypoint. Once any drone spots a player (or is hit) the whole swarm wakes: they
// circle the player and take turns diving in to zap, two at most at once.
// ---------------------------------------------------------------------------
function droneAI(r, dt) {
  const ai = r.ai, inp = r.input, T = ROBOT_TYPES.drone, sw = Game.swarms[r.swarm], tgt = nearestFoe(r);
  inp.boost = false; inp.aimYaw = r.legHeading;
  if (engaged(r, tgt)) sw.seen = Game.ticks;
  const mates = Game.robots.filter((q) => q.swarm === r.swarm && q.state === 'glitched');
  if (!tgt || Game.ticks - sw.seen > 4 * SIM_HZ) {
    let cx = 0, cz = 0; for (const q of mates) { cx += q.pos.x; cz += q.pos.z; } cx /= mates.length; cz /= mates.length;
    if (!sw.wp || Math.hypot(sw.wp.x - cx, sw.wp.z - cz) < 8 || Game.ticks > sw.wpUntil) { sw.wp = roamSpot(r.home); sw.wpUntil = Game.ticks + 25 * SIM_HZ; }
    ai.mode = 'roam';
    const out = Game.world && World.wayOut(r.pos.x, r.pos.z, r.spec.radius);   // #217: out of a tower's door first
    if (out) steer(r, out.x, out.z, 0.5); else steer(r, sw.wp.x + Math.cos(r.orbitA) * 4, sw.wp.z + Math.sin(r.orbitA) * 4, 0.5, 4);
    return;
  }
  ai.diveT = (ai.diveT ?? 1 + Math.random() * 3) - dt;
  if (ai.mode === 'dive') {
    ai.t -= dt;
    const d = steer(r, tgt.pos.x, tgt.pos.z, 1);
    if (d < (tgt.type ? tgt.spec.radius : MECH.radius) + T.zapReach) { droneZap(r, tgt); ai.mode = 'orbit'; ai.diveT = 2.5 + Math.random() * 3.5; }
    else if (ai.t <= 0) { ai.mode = 'orbit'; ai.diveT = 1.5; }
    return;
  }
  ai.mode = 'orbit';
  const a = r.orbitA + r.t * 0.6;
  steer(r, tgt.pos.x + Math.cos(a) * T.orbit, tgt.pos.z + Math.sin(a) * T.orbit, 1, 5);
  if (ai.diveT <= 0 && mates.filter((q) => q.ai.mode === 'dive').length < 2) { ai.mode = 'dive'; ai.t = 4; }
}
// A zap: a little damage in the power and wiring of a mech (#59: or a squadmate)
function droneZap(r, m) {
  hurtMech(m, ROBOT_HITS.zap.dmg * linkHit(r), 'zap');   // (#123: × a satellite's link)
  r.zaps = (r.zaps || 0) + 1;
  Sparks.burst(m.pos.x, bodyTop(m), m.pos.z, 14, SPARK_ZAP, 6);
  Sparks.burst(r.pos.x, r.pos.y, r.pos.z, 6, SPARK_ZAP, 3);
  if (!Game.manual) Sfx.droneZap(1);
}
// Each tick, after it moves: hold its height (a little lower diving, higher as a squadmate),
// drop out of the air when it's beaten. The glitch tell: every second or two it lurches,
// dropping a metre or more and skidding sideways, and its rotors sputter.
function droneFly(r, dt) {
  const T = ROBOT_TYPES.drone;
  if (r.state === 'down') { r.lift = Math.max(0.35, r.lift - 9 * dt); r.sputter = 0; return; }
  const want = r.state === 'ally' ? T.alt + 1 : r.ai.mode === 'dive' ? T.alt - 1 : T.alt;
  if (r.state === 'glitched') {
    r.lurchT = (r.lurchT ?? Math.random() * 2) - dt;
    if (r.lurchT <= 0) {
      r.lurchT = 0.6 + Math.random() * 2.2; r.lift -= 1 + Math.random() * 1.3; r.lurches++; r.sputter = 0.35;
      const a = Math.random() * Math.PI * 2; r.push.x += Math.cos(a) * 3; r.push.z += Math.sin(a) * 3;
    }
  }
  r.sputter = Math.max(0, (r.sputter || 0) - dt);
  r.lift = Math.max(0.6, damp(r.lift, want + Math.sin(r.t * 2.3 + r.id) * 0.25, 3, dt));
}
// Squad job: scouting. A squadmate drone flies off to the nearest hidden part or repair kit within
// `scout` metres of its leader (but past scoutMin: one right beside you needs no finding) that nobody
// has spotted yet, marks it with a beacon (its icon high over it: the part's, or 🧰), then comes back.
// ai.scout is the thing it's off to (a Hidden.list or Kits.list entry; their .kind says which).
const scoutable = (k) => (k.kind === 'kit' ? Kits.list.includes(k) : !k.found);
// G3: its job boost scouts SQUAD_UP.scout further a level
const scoutRange = (r) => ROBOT_TYPES.drone.scout * (1 + SQUAD_UP.scout * jobLv(r));
function allyDrone(r, dt) {
  const ai = r.ai, T = ROBOT_TYPES.drone, lead = r.leader?.mech, far = scoutRange(r);
  ai.scoutT = (ai.scoutT || 0) - dt;
  if (ai.mode === 'scout') {
    const k = ai.scout;
    if (!k || !scoutable(k) || !lead || Math.hypot(k.x - lead.pos.x, k.z - lead.pos.z) > far + 20) { ai.mode = 'follow'; ai.scout = null; ai.scoutT = 2; }
    else {
      const d = steer(r, k.x, k.z, 1, 6);
      r.input.boost = false; r.input.aimYaw = r.legHeading;
      if (d < 3) {
        if (!k.spotted) { k.spotted = true; k.by = r.id; if (!Game.manual) Sfx.scout(); }
        ai.hover = (ai.hover || 0) + dt;
        if (ai.hover > 1.5) { ai.mode = 'follow'; ai.scout = null; ai.scoutT = 3; }
      }
      return;
    }
  }
  if (ai.scoutT <= 0 && lead && lead.state !== 'down') {
    const claimed = new Set(Game.squad.map((q) => q.ai.scout).filter(Boolean));
    let best = null, bd = far;
    for (const k of [...Hidden.list.filter(scoutable), ...Kits.list]) { if (k.spotted || claimed.has(k)) continue; const d = Math.hypot(k.x - lead.pos.x, k.z - lead.pos.z); if (d < bd && d > T.scoutMin) { bd = d; best = k; } }
    if (best) { ai.mode = 'scout'; ai.scout = best; ai.hover = 0; return; }
    ai.scoutT = 1;
  }
  allyAI(r, dt);
}

// ---------------------------------------------------------------------------
// The Bouncer. On the ground it walks in little hops toward you, crouches (❗), and
// jumps. Its plan: spring off any robots on the way (each one a bounce, so the chain
// grows), then land on your mech's head. A stomp hurts more for every bounce before
// it. It springs off you to the ground, and the chain ends when it touches down.
// Glitched, a hop can fly off at random (`wild`) and the rest land off target (`miss`).
// ---------------------------------------------------------------------------
// The springboards on the way to `goal` (nearest first, each nearer the goal), up to `max`;
// pick(q) says which robots count. The first may be up to jump.reach away, then jump.hop.
function bouncePlan(r, goal, pick, max) {
  const J = ROBOT_TYPES.bouncer.jump, plan = [], used = new Set([r]);
  let cx = r.pos.x, cz = r.pos.z;
  for (let k = 0; k < max; k++) {
    let best = null, bd = k ? J.hop : J.reach;
    const dg = goal ? Math.hypot(goal.pos.x - cx, goal.pos.z - cz) : 0;
    for (const q of Game.robots) {
      if (used.has(q) || q.air || ROBOT_TYPES[q.type].top == null || !pick(q)) continue;
      const d = Math.hypot(q.pos.x - cx, q.pos.z - cz);
      if (d < bd && (!goal || Math.hypot(goal.pos.x - q.pos.x, goal.pos.z - q.pos.z) < dg + 2)) { bd = d; best = q; }
    }
    if (!best) break;
    plan.push({ body: best }); used.add(best); cx = best.pos.x; cz = best.pos.z;
  }
  return plan;
}
// The end of a glitched chain: the nearest player's head (#59: or a squadmate's) if it's in reach, else a random spot
function bounceFinish(r) {
  const m = nearestFoe(r, true);
  if (m && flatDist(r, m) < ROBOT_TYPES.bouncer.jump.reach + 6) return { body: m };
  const a = Math.random() * Math.PI * 2; return { x: r.pos.x + Math.cos(a) * 8, z: r.pos.z + Math.sin(a) * 8 };
}
// The end of a squadmate's chain: back to its place beside its leader
function bounceHome(r) {
  const lead = r.leader?.mech || Game.humans[0]?.mech; if (!lead) return { x: r.pos.x, z: r.pos.z };
  const [sx, sb] = SQUAD_SLOTS[r.ai.slot % SQUAD_SLOTS.length], h = lead.legHeading;
  return { x: lead.pos.x + Math.cos(h) * sx + Math.sin(h) * sb, z: lead.pos.z - Math.sin(h) * sx + Math.cos(h) * sb };
}
// Landing height on a body: a robot's head, a mech's head, or the ground
function landY(body, p) { return !body ? groundH(p.x, p.z) : body.type ? body.pos.y + ROBOT_TYPES[body.type].top : body.pos.y + 7.8; }
// Start a hop toward target ({ body } or { x, z }); plan is the targets after it
function hop(r, target, plan) {
  const J = ROBOT_TYPES.bouncer.jump, from = r.pos.clone();
  let x = target.body ? target.body.pos.x : target.x, z = target.body ? target.body.pos.z : target.z, off = { x: 0, z: 0 };
  r.miss = 0;
  if (r.state === 'glitched') {
    const a = Math.random() * Math.PI * 2;
    if (Math.random() < J.wild) {
      // it bounces off at random: somewhere 5-13 m away, and the rest of the plan is lost
      const d = 5 + Math.random() * 8, wx = from.x + Math.cos(a) * d, wz = from.z + Math.sin(a) * d;
      r.miss = Math.hypot(wx - x, wz - z); x = wx; z = wz; target = { x, z }; plan = []; r.wild++;
    } else {
      const d = J.miss[0] + Math.random() * (J.miss[1] - J.miss[0]);
      off = { x: Math.cos(a) * d, z: Math.sin(a) * d }; r.miss = d;
    }
  }
  // never off the edge of the meadow
  const R = Math.hypot(x + off.x, z + off.z), lim = rimR() - 4;
  if (R > lim) { const k = lim / R; off.x = (x + off.x) * k - x; off.z = (z + off.z) * k - z; }
  const to = new V3(x + off.x, 0, z + off.z); to.y = landY(target.body, to);
  // #236: never down inside a tower it isn't in: it stops at the wall, on the ground there (the chain ends)
  // (#271: nor into a checkpoint's safe zone: it comes down at its edge)
  // (#305: nor through a tower's wall circles on the way: it comes down short of the first one it would go into)
  const st0 = Game.world && (World.hopStop(from.x, from.z, to.x, to.z, r.spec.radius) || World.cpHopStop(r, from.x, from.z, to.x, to.z));
  const stop = Game.world && (World.hopWalls(from.x, from.z, st0 || to, r.spec.radius) || st0);
  if (stop) { to.x = stop.x; to.z = stop.z; to.y = landY(null, to); off = { x: 0, z: 0 }; target = { x: to.x, z: to.z }; plan = []; r.hopStops = (r.hopStops || 0) + 1; }
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  r.air = { from, to, off, body: target.body || null, plan, u: 0, dur: clamp(0.5 + dist / 18, 0.55, 1.3), h: 3 + dist * 0.18, stopped: !!stop };   // (#244: bounceLand)
  if (dist > 0.1) r.legHeading = r.torsoYaw = Math.atan2(-(to.x - from.x), -(to.z - from.z));
  r.speed = 0; r.ai.mode = 'air'; r.ai.door = null;
  const k = loud(r.pos); if (k > 0) Sfx.boing(k, r.bounces);
}
// Each tick of a hop: along the arc (following a robot it's aiming for), then land
function bouncerFly(r, dt) {
  const A = r.air; if (!A) return false;
  A.u += dt / A.dur;
  if (A.body?.type && Game.robots.includes(A.body)) {
    const x = A.body.pos.x + A.off.x, z = A.body.pos.z + A.off.z, stop = Game.world && (World.hopStop(A.from.x, A.from.z, x, z, r.spec.radius) || World.cpHopStop(r, A.from.x, A.from.z, x, z) || World.hopWalls(A.from.x, A.from.z, { x, z }, r.spec.radius));
    // (#236: one it's following into a tower: it lets it go and comes down where it was heading, its way there clear)
    if (stop) { A.to.y = landY(null, A.to); A.body = null; A.plan = []; A.stopped = true; r.hopStops = (r.hopStops || 0) + 1; }
    else { A.to.x = x; A.to.z = z; A.to.y = landY(A.body, A.to); }
  }
  const u = Math.min(A.u, 1);
  r.pos.lerpVectors(A.from, A.to, u); r.pos.y += A.h * 4 * u * (1 - u);
  if (A.u >= 1) bounceLand(r);
  return true;
}
function bounceLand(r) {
  const A = r.air, J = ROBOT_TYPES.bouncer.jump; r.air = null;
  const under = (b, rad) => Math.hypot(b.pos.x - r.pos.x, b.pos.z - r.pos.z) < rad + J.foot;
  // #236 (A1): a player inside a tower is safe: one coming down on the doorstep doesn't stomp them through the doorway
  const sheltered = (b) => { const t = Game.world && World.inTower(b.pos.x, b.pos.z, 0); return !!t && World.inTower(r.pos.x, r.pos.z, 0) !== t; };
  // the hop off a stomped mech always comes down on the ground (A.last): the stomp ended the chain,
  // so landing on a robot or a mech there is no new bounce and no second stomp
  // a running player's mech under a glitched Bouncer: a stomp
  // (#59: or a running squadmate on the ground under it: a stomp too)
  const m = r.state === 'glitched' && !A.last ? Game.mechs.find((q) => q.state !== 'down' && under(q, MECH.radius) && !sheltered(q))
    || Game.squad.find((q) => q.state === 'ally' && !q.air && !ROBOT_TYPES[q.type].flies && under(q, q.spec.radius)) : null;
  if (m) return bounceStomp(r, m, A);
  // another robot: spring off its head (#244: not after a hop stopped at a tower's wall: that chain is over. Robots crowding
  // the door under it sprang it on at its foe inside, stopped at the same wall again, up to 22 bounces in place)
  const q = A.last || A.stopped ? null : Game.robots.find((o) => o !== r && !o.air && ROBOT_TYPES[o.type].top != null && under(o, o.spec.radius));
  if (q) return bounceOff(r, q, A);
  // the ground: the chain is over (aimed at a head that moved away, it drops the rest of the way)
  r.lift = Math.max(0, A.to.y - groundH(r.pos.x, r.pos.z));
  r.lastChain = r.bounces; r.speed = 0;
  r.ai.mode = 'land'; r.ai.t = J.land;
  Sparks.burst(r.pos.x, groundH(r.pos.x, r.pos.z) + 0.3, r.pos.z, 10, SPARK_HOT, 4);
  const k = loud(r.pos); if (k > 0) Sfx.thud(0.5 * k);
}
function bounceOff(r, q, A) {
  r.bounces++; r.totalBounces++; r.bestChain = Math.max(r.bestChain, r.bounces);
  if (r.state === 'ally' && q.state === 'glitched') {
    const S = ROBOT_HITS.stomp;
    hitRobot(q, (S.allyDmg + S.combo * (r.bounces - 1)) * linkHit(r), 'stomp', q.pos.x - A.from.x, q.pos.z - A.from.z, new V3(q.pos.x, q.pos.y + ROBOT_TYPES[q.type].top, q.pos.z));   // (#123: × its link)
  } else Sparks.burst(r.pos.x, r.pos.y, r.pos.z, 16, SPARK_ZAP, 6);
  // on to the next target in the plan that's still there, else the finish
  let next = null;
  while (A.plan.length && !next) { const t = A.plan.shift(); if (Game.robots.includes(t.body) || Game.mechs.includes(t.body)) next = t; }
  hop(r, next || (r.state === 'glitched' ? bounceFinish(r) : bounceHome(r)), A.plan);
}
function bounceStomp(r, m, A) {
  const S = ROBOT_HITS.stomp, dmg = (S.dmg + S.combo * Math.min(r.bounces, 4)) * linkHit(r);   // (#123: × a satellite's link)
  hurtMech(m, dmg, 'stomp'); r.stomps++; r.lastStomp = dmg;
  Sparks.burst(m.pos.x, landY(m, m.pos), m.pos.z, 30, SPARK_HOT, 8);
  if (!Game.manual) Sfx.whack(1);
  // it springs off the mech's head to the ground beyond
  const a = Math.atan2(m.pos.z - A.from.z, m.pos.x - A.from.x) + (Math.random() - 0.5);
  hop(r, { x: m.pos.x + Math.cos(a) * 9, z: m.pos.z + Math.sin(a) * 9 }, []); r.air.last = true;
}
function bouncerAI(r, dt) {
  const ai = r.ai, inp = r.input, J = ROBOT_TYPES.bouncer.jump;
  inp.boost = false; inp.aimYaw = r.legHeading;
  if (r.air) { inp.throttle = inp.turn = 0; return; }
  ai.t -= dt;
  if (ai.mode === 'land' || ai.mode === 'crouch') {
    inp.throttle = inp.turn = 0;
    if (ai.t > 0) return;
    if (ai.mode === 'crouch') {
      r.bounces = 0;
      const plan = bouncePlan(r, nearestFoe(r, true), () => true, 3);
      hop(r, plan.shift() || bounceFinish(r), plan);
      return;
    }
    ai.mode = 'stalk'; ai.t = 0.6 + Math.random() * 0.8;
  }
  const tgt = nearestFoe(r, true);
  if (!engaged(r, tgt)) { roam(r, dt); return; }
  if (ai.mode !== 'stalk') ai.mode = 'stalk';
  // #231: a tower in the way (its foe not in it): round it by a corner first, no hop over it, and not in at its door
  // (#236: put back at a tower's door, off the doorstep before that; and a hop at a foe in reach is fine from either when
  // the straight line to them keeps out of the towers: one beside a wall, its foe round the corner, stood there)
  const off = Game.world && World.offDoor(r, tgt, dt), via = Game.world && !off && World.round(r, tgt);
  if (off || via) {
    if (via) steer(r, via.x, via.z, 1, 0, false);   // (round's corner, not bent off the tower's wall circles: that held one facing a wall)
    if (ai.t <= 0 && flatDist(r, tgt) < J.reach && !World.hopStop(r.pos.x, r.pos.z, tgt.pos.x, tgt.pos.z, r.spec.radius)) { ai.mode = 'crouch'; ai.t = J.crouch; inp.throttle = inp.turn = 0; }
    return;
  }
  const dist = steer(r, tgt.pos.x, tgt.pos.z, 1);
  if (dist < 12) inp.throttle = 0;
  if (ai.t <= 0 && dist < J.reach) { ai.mode = 'crouch'; ai.t = J.crouch; inp.throttle = inp.turn = 0; }
}
// G3: how many robots a squadmate Bouncer's chain springs off: 4, and its job boost adds SQUAD_UP.chain a level
const bounceChain = (r) => 4 + SQUAD_UP.chain * jobLv(r);
// Squad job: bouncing from enemy to enemy. When a glitched robot comes within jump.reach
// (and near its leader) it crouches and springs from one glitched robot's head to the
// next, each stomp harder than the last, then hops back to its place.
function allyBouncer(r, dt) {
  const ai = r.ai, J = ROBOT_TYPES.bouncer.jump, inp = r.input, lead = r.leader?.mech;
  inp.boost = false;
  if (r.air) { inp.throttle = inp.turn = 0; return; }
  ai.cool = (ai.cool || 0) - dt;
  if (ai.mode === 'land' || ai.mode === 'crouch') {
    inp.throttle = inp.turn = 0; ai.t -= dt;
    if (ai.t > 0) return;
    if (ai.mode === 'crouch') {
      r.bounces = 0;
      const plan = bouncePlan(r, null, (q) => q.state === 'glitched', bounceChain(r));
      if (plan.length) { hop(r, plan.shift(), plan); return; }
    }
    ai.mode = 'follow';
  }
  if (ai.cool <= 0 && lead && Game.robots.some((q) => q.state === 'glitched' && !q.air && ROBOT_TYPES[q.type].top != null && flatDist(q, r) < J.reach && flatDist(q, lead) < 35)) {
    ai.mode = 'crouch'; ai.t = 0.35; ai.cool = J.allyCool; inp.throttle = inp.turn = 0;
    return;
  }
  allyAI(r, dt);
}

// ---------------------------------------------------------------------------
// #120 The Ninja (Q1 A). Glitched, it circles its target NINJA.ninja.keep metres off; then it stops and flashes (the
// tell, NINJA.tell.in s), dashes in (ninjaMove), kicks a combo (NINJA.kick), flashes again (NINJA.tell.out s) and dashes
// away, and circles for NINJA.ninja.cool s before the next. A dash only ever starts at the end of a tell (ninjaDash is
// called from nowhere else), so the flash comes before every dash. r.nj counts it all for the hooks: tells, dashIn,
// dashOut, combos, tries (kicks thrown), kicks (landed), dealt (damage landed), misses, log (the last 24 { what, t }).
// ---------------------------------------------------------------------------
// a body a glitched Ninja or minion can still kick: a running player's mech, or a running squadmate
const kickable = (b) => !!b && (b.type ? b.state === 'ally' && Game.squad.includes(b) && !ROBOT_TYPES[b.type].flies : b.state !== 'down' && Game.mechs.includes(b));
const bodyR = (b) => (b.type ? b.spec.radius : MECH.radius);
// how near a kick lands from: the two bodies' radii plus `extra` (more than separate() leaves between them)
const kickReach = (r, b, extra = NINJA.ninja.reach) => r.spec.radius + bodyR(b) + extra;
function ninjaNote(r, what) {
  const N = r.nj ||= { tells: 0, dashIn: 0, dashOut: 0, combos: 0, tries: 0, kicks: 0, dealt: 0, misses: 0, log: [] };
  if (what) { N.log.push({ what, t: r3(r.t) }); if (N.log.length > 24) N.log.shift(); }
  return N;
}
// turn to face body b (writes the turn, as a player's stick does)
function faceTo(r, b) { r.input.turn = clamp(-wrapAngle(Math.atan2(-(b.pos.x - r.pos.x), -(b.pos.z - r.pos.z)) - r.legHeading) * 2.5, -1, 1); }
// the tell: it stops and flashes for NINJA.tell[next] s, then dashes `next` ('in' at tgt, or 'out' away from it)
function ninjaTell(r, next, tgt) {
  const ai = r.ai;
  ai.mode = 'tell'; ai.next = next; ai.at = tgt; ai.t = NINJA.tell[next];
  r.input.throttle = 0; r.input.boost = false;
  ninjaNote(r, 'tell').tells++;
  const k = loud(r.pos); if (k > 0) { Sfx.tone(1400, 0.1, 'triangle', 0.06 * k, 2600); Sfx.tone(1400, 0.1, 'triangle', 0.05 * k, 2600, 0.12); }
}
// the end of a tell: the dash itself (ninjaMove moves it). 'in': straight at the target (homing a little); with the
// target gone it circles again instead. 'out': straight away from where the target is (or the way it faces)
function ninjaDash(r, dir, tgt) {
  const ai = r.ai, N = ninjaNote(r);
  if (dir === 'in' && !kickable(tgt)) { ai.mode = 'stalk'; ai.t = NINJA.ninja.cool * 0.5; return; }
  const from = tgt || null;
  if (dir === 'out' && from) r.legHeading = Math.atan2(from.pos.x - r.pos.x, from.pos.z - r.pos.z);   // (forward is (-sin, -cos): away from it)
  if (dir === 'in') r.legHeading = Math.atan2(-(tgt.pos.x - r.pos.x), -(tgt.pos.z - r.pos.z));
  r.torsoYaw = r.legHeading; r.turnVel = 0;
  r.dash = { dir, t: dir === 'in' ? NINJA.dash.inT : NINJA.dash.outT, at: dir === 'in' ? tgt : null, from: { x: r3(r.pos.x), z: r3(r.pos.z) } };
  ai.mode = 'dash';
  if (dir === 'in') N.dashIn++; else N.dashOut++;
  ninjaNote(r, dir === 'in' ? 'dashIn' : 'dashOut');
  const k = loud(r.pos); if (k > 0) Sfx.noise(0.22, 0.14 * k, 2400, 0, 0.8, 'highpass');
}
// each tick of a dash: NINJA.dash.speed along its heading (a dash in homes on its target a little), sliding round trees
// and rocks and kept inside the meadow. A dash in that reaches kick range starts the combo; one that runs out recovers
function ninjaMove(r, dt) {
  const D = r.dash; if (!D) return false;
  if (r.state !== 'glitched') { r.dash = null; return false; }
  if (D.at && kickable(D.at)) r.legHeading = turnToward(r.legHeading, Math.atan2(-(D.at.pos.x - r.pos.x), -(D.at.pos.z - r.pos.z)), 3 * dt);
  const h = r.legHeading, v = NINJA.dash.speed;
  r.pos.x += -Math.sin(h) * v * dt; r.pos.z += -Math.cos(h) * v * dt;
  for (const o of obstacles) {
    const dx = r.pos.x - o.x, dz = r.pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + r.spec.radius;
    if (d < min && d > 1e-6) { r.pos.x = o.x + dx / d * min; r.pos.z = o.z + dz / d * min; }
  }
  const R = Math.hypot(r.pos.x, r.pos.z); if (R > rimR()) { r.pos.x *= WORLD_R / R; r.pos.z *= WORLD_R / R; }
  r.pos.y = groundH(r.pos.x, r.pos.z); r.lift = 0;
  r.speed = v; r.torsoYaw = h; r.phase += (v * dt / r.spec.stride) * Math.PI;
  D.t -= dt;
  const ai = r.ai, N = ninjaNote(r);
  if (D.dir === 'in' && kickable(D.at) && flatDist(r, D.at) < kickReach(r, D.at) - 0.3) {
    r.dash = null; r.speed = 0;
    ai.mode = 'combo'; ai.at = D.at; ai.k = 0; ai.kt = NINJA.kick.first;
    N.combos++; ninjaNote(r, 'combo');
  } else if (D.t <= 0) {
    r.dash = null; r.speed = D.dir === 'in' ? 2 : 4;
    if (D.dir === 'in') { ai.mode = 'recover'; ai.t = NINJA.ninja.recover; N.misses++; ninjaNote(r, 'missed'); }
    else { ai.mode = 'stalk'; ai.t = NINJA.ninja.cool; ai.spin = Math.random() < 0.5 ? 1 : -1; }
  }
  return true;
}
// one kick of the combo (or a minion's kick): dmg on body b if it's still in reach (extra past the radii), knocked back
// by push (a combo's last kick only, so the ones before it can land)
function robotKick(r, b, dmg, extra, push = 0) {
  const N = ninjaNote(r, 'kick'); N.tries++;
  r.kickT = 0.22;   // (the pose's kick)
  if (!kickable(b) || flatDist(r, b) > kickReach(r, b, extra)) { N.misses++; return 0; }
  const dealt = hurtMech(b, dmg * linkHit(r), 'nkick');  // (#123: × a satellite's link)
  N.kicks++; N.dealt = r3(N.dealt + dealt);
  const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1, kb = (b.fx?.push ?? 1) * push;
  b.push.x += dx / d * kb; b.push.z += dz / d * kb;
  Sparks.burst(b.pos.x - dx / d * bodyR(b), r.pos.y + 1.5, b.pos.z - dz / d * bodyR(b), 16, SPARK_HOT, 6);
  if (!Game.manual) Sfx.whack(0.6);
  return dealt;
}
function ninjaAI(r, dt) {
  const ai = r.ai, inp = r.input, C = NINJA.ninja;
  inp.boost = false; inp.aimYaw = r.legHeading;
  if (r.dash) { inp.throttle = inp.turn = 0; return; }   // mid-dash: ninjaMove has it
  ai.t = (ai.t ?? 0) - dt;
  if (ai.mode === 'tell') {
    inp.throttle = 0;
    if (ai.next === 'in' && kickable(ai.at)) faceTo(r, ai.at); else inp.turn = 0;
    if (ai.t <= 0) ninjaDash(r, ai.next, ai.at);
    return;
  }
  if (ai.mode === 'combo') {
    // it keeps in reach (a step in when its target slides off) and faces it
    const on = kickable(ai.at);
    inp.throttle = on && flatDist(r, ai.at) > kickReach(r, ai.at) - 0.5 ? 0.7 : 0;
    if (on) faceTo(r, ai.at); else inp.turn = 0;
    ai.kt -= dt;
    if (ai.kt <= 0) {
      if (ai.k < NINJA.kick.hits) { robotKick(r, ai.at, NINJA.kick.dmg, NINJA.ninja.reach, ai.k === NINJA.kick.hits - 1 ? NINJA.kick.push : 0); ai.k++; ai.kt = NINJA.kick.gap; }
      else ninjaTell(r, 'out', ai.at);
    }
    return;
  }
  if (ai.mode === 'recover' || ai.mode === 'dash') {
    inp.throttle = inp.turn = 0;
    if (ai.t > 0) return;
    ai.mode = 'stalk'; ai.t = C.cool;
  }
  const tgt = nearestFoe(r, true);
  if (!engaged(r, tgt)) { roam(r, dt, 0.5); return; }
  if (ai.mode === 'roam') { ai.mode = 'stalk'; ai.t = Math.min(ai.t, 0.8); }
  ai.mode = 'stalk'; ai.spin ||= 1;
  // circle the target at keep: head for a spot on that ring a little round from where it is now
  const a = Math.atan2(r.pos.z - tgt.pos.z, r.pos.x - tgt.pos.x) + 0.6 * ai.spin;
  const dist = flatDist(r, tgt);
  steer(r, tgt.pos.x + Math.cos(a) * C.keep, tgt.pos.z + Math.sin(a) * C.keep, 1, 3);
  if (ai.t <= 0 && dist < C.keep + 10 && dist > kickReach(r, tgt) + 1) ninjaTell(r, 'in', tgt);
}
// A glitched minion: it walks with its Ninja (in step behind it), and once it or its Ninja is on someone it walks up,
// winds up (NINJA.minion.windup s: it wobbles, the ❗) and kicks once (NINJA.minion.dmg), then waits NINJA.minion.cool s
function minionAI(r, dt) {
  const ai = r.ai, inp = r.input, M = NINJA.minion;
  inp.boost = false; inp.aimYaw = r.legHeading;
  ai.t = (ai.t ?? 0) - dt; ai.cool = (ai.cool || 0) - dt;
  if (ai.mode === 'windup') {
    inp.throttle = 0;
    if (kickable(ai.at)) faceTo(r, ai.at); else inp.turn = 0;
    if (ai.t > 0) return;
    robotKick(r, ai.at, M.dmg, M.reach + 0.4, M.push); ai.mode = 'stalk'; ai.cool = M.cool;
    return;
  }
  if (ai.mode === 'recover') { inp.throttle = inp.turn = 0; if (ai.t > 0) return; ai.mode = 'stalk'; }
  const boss = r.crew != null ? Game.robots.find((q) => q.id === r.crew && q !== r && q.state === 'glitched') : null;
  const tgt = nearestFoe(r, true), on = engaged(r, tgt) || (!!boss && !!tgt && boss.ai.mode !== 'roam' && flatDist(r, tgt) < 90);
  if (!on) {
    if (!boss) { roam(r, dt); return; }
    // in step behind its Ninja
    const h = boss.legHeading, k = (r.id % 3) - 1;
    steer(r, boss.pos.x + Math.sin(h) * M.follow + Math.cos(h) * k * 2.5, boss.pos.z + Math.cos(h) * M.follow - Math.sin(h) * k * 2.5, 1, 3);
    ai.mode = 'tag';
    return;
  }
  ai.mode = 'stalk';
  const dist = steer(r, tgt.pos.x, tgt.pos.z, 1), reach = kickReach(r, tgt, M.reach);
  if (dist < reach) inp.throttle = 0;
  if (ai.cool <= 0 && dist < reach + 0.4) { ai.mode = 'windup'; ai.t = M.windup; ai.at = tgt; inp.throttle = 0; }
}
// The Ninja's glitch tell: its glow strobes hard while it tells (the same random colour, never another), else the
// ordinary glitch flicker
function ninjaFlicker(r, dt, hot) {
  if (r.ai.mode === 'tell') { r.glow = Math.floor(r.t * 18) % 2 ? 7.5 : 0.3; return; }
  glitchFlicker(r, dt, hot);
}
// ...and its armour flashes white while it tells (syncRobotModel: the armour's emissive, as a hit's flash)
function ninjaFlash(r) { return r.state === 'glitched' && r.ai.mode === 'tell' ? (Math.floor(r.t * 18) % 2 ? 1.2 : 0.35) : 0; }
// #120 squad job (Q3 A): the flanker. A fixed Ninja follows like any squadmate; when a glitched robot on the ground is
// within NINJA.flank.lead of its leader (and NINJA.flank.reach of it) it runs round behind that robot (the far side from
// the leader) and kicks it NINJA.flank.hits times, then comes back. A fixed minion does the same with NINJA.flank.mini.
// flankDmg: a kick's damage × its job boost (SQUAD_UP.kick a level). r.fl counts runs, kicks, behind (kicks landed from
// behind the robot, as the leader sees it), dealt, whiffs (kicks out of reach), gaveUp (runs that ran out of time), last { dmg, behind }
const flankable = (q) => q.state === 'glitched' && !ROBOT_TYPES[q.type].flies && !q.air;
const flankDmg = (r) => r3((r.type === 'minion' ? NINJA.flank.mini.allyDmg : NINJA.flank.allyDmg) * (1 + SQUAD_UP.kick * jobLv(r)));
const flankNote = (r) => (r.fl ||= { runs: 0, kicks: 0, behind: 0, dealt: 0, whiffs: 0, gaveUp: 0, last: null });
function flankKick(r, q, lead) {
  const F = flankNote(r);
  r.kickT = 0.22;
  if (flatDist(r, q) > kickReach(r, q) + 0.6) { F.whiffs++; return 0; }
  const dmg = flankDmg(r) * linkHit(r), ax = r.pos.x - q.pos.x, az = r.pos.z - q.pos.z, lx = lead.pos.x - q.pos.x, lz = lead.pos.z - q.pos.z, behind = ax * lx + az * lz < 0;   // (#123: × its link)
  hitRobot(q, dmg, 'flank', q.pos.x - r.pos.x, q.pos.z - r.pos.z, new V3(q.pos.x, q.pos.y + ROBOT_TYPES[q.type].hitY, q.pos.z));
  F.kicks++; F.dealt = r3(F.dealt + dmg); if (behind) F.behind++; F.last = { dmg, behind };
  return dmg;
}
function allyNinja(r, dt) {
  const ai = r.ai, inp = r.input, F = NINJA.flank, lead = r.leader?.mech, hits = r.type === 'minion' ? F.mini.hits : F.hits;
  ai.flankCool = (ai.flankCool || 0) - dt;
  if (ai.mode === 'flank' || ai.mode === 'fkick') {
    // (a run goes on while its robot is up and glitched: a Bouncer mid-hop comes down again, so it waits for it)
    const q = ai.flankAt && Game.robots.includes(ai.flankAt) && ai.flankAt.state === 'glitched' ? ai.flankAt : null;
    if (!q || !lead || lead.state === 'down') { ai.mode = 'follow'; ai.flankAt = null; ai.flankCool = F.cool; }
    else {
      ai.t -= dt; inp.aimYaw = r.legHeading;
      if (ai.mode === 'flank') {
        // the spot behind it: past its far side from the leader; bend round the robot itself on the way
        // (each squad slot a little round from straight behind, so two flankers don't want the same spot)
        const a0 = Math.atan2(q.pos.z - lead.pos.z, q.pos.x - lead.pos.x) + ((ai.slot ?? 0) - 1) * 0.5, bx = Math.cos(a0), bz = Math.sin(a0), off = q.spec.radius + r.spec.radius + F.behind;
        const dx = q.pos.x + bx * off - r.pos.x, dz = q.pos.z + bz * off - r.pos.z, d = Math.hypot(dx, dz);
        const err = avoid(r, wrapAngle(Math.atan2(-dx, -dz) - r.legHeading), d, [{ x: q.pos.x, z: q.pos.z, r: q.spec.radius + 0.6 }]);
        inp.throttle = Math.abs(err) > 1.2 ? 0.3 : clamp(d / 4, 0.3, 1); inp.turn = clamp(-err * 2.5, -1, 1); inp.boost = d > 8 && Math.abs(err) < 0.5;
        // there (or already in kick reach on its far side): the kicks
        const ax = r.pos.x - q.pos.x, az = r.pos.z - q.pos.z, round = ax * bx + az * bz > 0;
        if (d < 1.2 || (round && flatDist(r, q) < kickReach(r, q) + 0.2)) { ai.mode = 'fkick'; ai.k = 0; ai.kt = 0.1; inp.throttle = 0; inp.boost = false; }
        else if (ai.t <= 0) { ai.mode = 'follow'; ai.flankAt = null; ai.flankCool = F.cool; flankNote(r).gaveUp++; }
        return;
      }
      // (a step in if it slid off; gone off well out of reach, a Bouncer's hop: after it again, round behind)
      if (flatDist(r, q) > kickReach(r, q) + 2.5) { ai.mode = 'flank'; ai.t = Math.max(ai.t, 2); return; }
      inp.throttle = flatDist(r, q) > kickReach(r, q) - 0.3 ? 0.5 : 0; inp.boost = false; faceTo(r, q);
      ai.kt -= dt;
      if (ai.kt <= 0) {
        if (q.air) ai.kt = 0.1;                          // (over its head: kick once it lands)
        else if (ai.k < hits) { flankKick(r, q, lead); ai.k++; ai.kt = F.gap; }
        else { ai.mode = 'follow'; ai.flankAt = null; ai.flankCool = F.cool; }
      }
      if (ai.mode === 'fkick') return;
    }
  }
  if (ai.flankCool <= 0 && lead && lead.state !== 'down') {
    let best = null, bd = Infinity;
    for (const q of Game.robots) if (flankable(q) && flatDist(q, lead) < F.lead && flatDist(q, r) < F.reach) { const d = flatDist(q, lead); if (d < bd) { bd = d; best = q; } }
    if (best) {
      ai.mode = 'flank'; ai.flankAt = best; ai.t = r.type === 'minion' ? F.mini.give : F.give;
      flankNote(r).runs++;
      return;
    }
    ai.flankCool = 0.5;   // nothing to flank: look again in a moment
  }
  allyAI(r, dt);
}

// ---------------------------------------------------------------------------
// #121 The clone (Q5, Q6 B). The copier's scan makes it from player 1's mech as it is at the scan's end: a model of the
// same legs, torso, arms and upgrades in the same paint and finish (buildClone), with glitch-red eyes and nobody in the
// cockpit; the same walk (its spec), jump, recharge and arm-set sockets. COPIER.clone.health × the player's max energy, and
// COPIER.clone.dmg × the player's damage with each weapon it had (r.clone.dmg). Its brain (cloneAI) circles and fires the
// cannon in bursts, the 🧲 pulse and the rail gun (if the player had them), rushes in to punch or kick with the leg shape's
// own kick, and jumps if the player can. Its attacks (cloneTick) land on players and squadmates through hurtMech, keyed
// cgun / cem / crail / cpunch / ckick (ROBOT_HITS). Beaten and fixed it powers down and vanishes (cloneFixed): no part, no
// kit, no squad place; it counts as fixed.
// ---------------------------------------------------------------------------
// what mech m's weapon w does to a robot (a kick and a punch as meleeStrike works them out)
const playerDmg = (m, w) => (w === 'kick' ? kickDmg(m) : w === 'punch' ? punchDmg(m) : WEAPON[w].dmg);
function buildClone(p) {
  const pm = p.model, C = COPIER.clone;
  const md = buildMech(PAINT, pm.legShape, pm.legCount === 6 ? 6 : null, pm.torsoShape, pm.armShape);
  dressUpgrades(md, p.upg || {}, p.adv || {});
  md.finish = pm.finish ?? null;
  paintMech(md, pm.paintNow || Garage.paintNow());
  // glitch-red eyes: two on the canopy's face, the canopy and the turret ring glowing red with them (they flicker, the
  // glitch); no pilot
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: C.eyes, emissiveIntensity: 3, roughness: 0.3 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), eyeMat); e.position.set(s * 0.34, 0.36, -0.95); e.scale.z = 0.6; e.userData.eye = true; md.cockpit.add(e); }
  md.lights.push({ mat: eyeMat, k: 3.5 });
  for (const M of [md.canopy.material, md.ringGlow.material]) M.emissive.set(C.eyes);
  md.canopy.material.color.set('#2a0610');
  md.eyes = md.lights.filter((L) => L.mat === eyeMat || L.mat === md.canopy.material || L.mat === md.ringGlow.material);
  // the robot pipeline's glow (its glitch flicker) drives the eyes; its armour flash, the body paint
  const body = [...md.paintMats.body.values()];
  for (const c of body) { c.emissive.set('#ffffff'); c.emissiveIntensity = 0; }
  md.glow = { emissive: { copy: (c) => { for (const L of md.eyes) L.mat.emissive.copy(c); } }, dispose() { eyeMat.dispose(); },
    set emissiveIntensity(v) { for (const L of md.eyes) L.mat.emissiveIntensity = L.k * v / 3; } };
  md.armour = { dispose() {}, set emissiveIntensity(v) { for (const c of body) c.emissiveIntensity = v * 0.6; } };
  return Object.assign(md, robotHud(md.root, 9.6, 4));
}
// a clone of player h's mech, at (x, z), facing it. Returns the robot
function spawnClone(h, x, z) {
  const p = h?.mech; if (!p) return null;
  const C = COPIER.clone;
  spawnClone.of = p; const r = spawnRobot('clone', x, z); spawnClone.of = null;
  r.spec = { ...(p.spec || MECH), radius: MECH.radius };
  r.fx = { ...(p.fx || shapeFx('walker')) }; r.tfx = p.tfx ? { ...p.tfx } : undefined; r.afx = p.afx ? JSON.parse(JSON.stringify(p.afx)) : undefined;
  r.shot = p.shot ? { ...p.shot } : undefined; r.upg = { ...(p.upg || {}) }; r.adv = { ...(p.adv || {}) };
  r.health = r.maxHealth = p.maxHealth * C.health;
  const weapons = WEAPONS.filter((w) => Game.unlocked.has(w)), md = r.model;
  const lv = r.upg.spring || 0, jump = lv ? UPGRADE.jump[lv] * (r.fx.jump ?? 1) : r.adv.jets ? jetHeight(r) : 0;
  r.clone = { of: h.idx, wave: Game.wave, ofMax: p.maxHealth, weapons, jump: r3(jump),
    ofDmg: Object.fromEntries(weapons.map((w) => [w, r3(playerDmg(p, w))])), dmg: Object.fromEntries(weapons.map((w) => [w, r3(playerDmg(p, w) * C.dmg)])),
    legs: md.legShape, legCount: md.legCount, torso: md.torsoShape, arms: md.armShape, finish: md.finish ?? null,
    fired: { gun: 0, em: 0, rail: 0, punch: 0, kick: 0, jump: 0 }, hits: 0, dealt: 0, last: null, log: [] };
  setGlowColor(r, C.eyes);
  r.legHeading = r.torsoYaw = Math.atan2(-(p.pos.x - x), -(p.pos.z - z));
  r.input.aimYaw = r.legHeading;
  r.cool = 0; r.slump = 0; r.printT = 0; r.barrel = 0;
  r.ai = { think: 0, mode: 'boot', t: C.boot, gunT: 1, emT: 2, railT: 3, meleeT: 2.5, jumpT: C.jumpCool, burst: 0, alert: 0, at: null };
  return r;
}
// note a clone's attack (what: a weapon fired, or a hit key that landed with `dealt`)
function cloneNote(r, what, dealt) {
  const K = r.clone;
  if (dealt === undefined) K.fired[what]++;
  else { K.hits++; K.dealt = r3(K.dealt + dealt); K.last = { how: what, dmg: r3(dealt) }; }
  K.log.push({ what, dealt: dealt === undefined ? null : r3(dealt), t: r3(r.t) }); if (K.log.length > 24) K.log.shift();
}
// a body a clone's rounds can still hit: a running player's mech or a running squadmate (a flying one too)
const cloneFoe = (b) => !!b && (b.type ? b.state === 'ally' && Game.squad.includes(b) : b.state !== 'down' && Game.mechs.includes(b));
// one round of a burst from its cannon (the barrels it has), at its target's middle, a little wide
function cloneShoot(r) {
  const tgt = r.ai.at; if (!cloneFoe(tgt)) { r.ai.burst = 0; return; }
  r.barrel ^= 1;
  const S = r.shot ?? { gun: 2.4, spread: 0.2, y: 4.4 }, A = r.afx, sp = COPIER.clone.spread;
  const { from } = gunPose(r, S.gun + (r.barrel ? S.spread : -S.spread), S.y), dir = aimPoint(tgt).sub(from).normalize();
  dir.x += (Math.random() - 0.5) * 2 * sp; dir.y += (Math.random() - 0.5) * sp; dir.z += (Math.random() - 0.5) * 2 * sp; dir.normalize();
  Bullets.fire(from, dir, r, 'cgun', r.clone.dmg.gun, WEAPON.gun.range * (A?.gunRange ?? 1), WEAPON.gun.speed * (A?.roundSpeed ?? 1));
  r.flash = MUZZLE.flash; r.recoil = 1; cloneNote(r, 'gun');
  const k = loud(r.pos); if (k > 0) Sfx.ping(0.5 * k);
}
// its 🧲 pulse, from the arm set's pod
function clonePulse(r, tgt) {
  const { from } = gunPose(r, -(r.shot?.pod ?? 2.4), r.shot?.podY ?? 4.4), dir = aimPoint(tgt).sub(from).normalize();
  Bullets.fire(from, dir, r, 'cem', r.clone.dmg.em, WEAPON.em.range, WEAPON.em.speed);
  Sparks.burst(from.x + dir.x * 2.4, from.y + dir.y * 2.4, from.z + dir.z * 2.4, 10, SPARK_ZAP, 4);
  r.cool = WEAPON.em.cool; r.coolW = 'em'; cloneNote(r, 'em');
  const k = loud(r.pos); if (k > 0) Sfx.emHit(0.5 * k);
}
// the rail gun: its charge starts, aimed where the target is now (the shot goes there, so moving off dodges it)
function cloneCharge(r, at) {
  const { from } = gunPose(r);
  r.charge = { t: 0, dir: at.clone().sub(from).normalize() }; r.cool = WEAPON.rail.charge + WEAPON.rail.cool; r.coolW = 'rail';
  const k = loud(r.pos); if (k > 0) Sfx.tone(180, WEAPON.rail.charge, 'sine', 0.1 * k, 2400);
}
function cloneRail(r, ch) {
  const W = WEAPON.rail, { from } = gunPose(r), dir = ch.dir, land = railLanding(from, dir, W.range);
  const end = land ? land.p : from.clone().addScaledVector(dir, W.range), len = from.distanceTo(end), hit = [];
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!cloneFoe(b)) continue;
    const c = aimPoint(b), t = c.clone().sub(from).dot(dir);
    if (t < 0 || t > len || from.clone().addScaledVector(dir, t).distanceTo(c) > (b.type ? ROBOT_TYPES[b.type].hitR : MECH_HIT.r)) continue;
    const dealt = hurtMech(b, r.clone.dmg.rail * linkHit(r), 'crail'), kb = (b.fx?.push ?? 1) * ROBOT_HITS.crail.push;   // (#123: × a satellite's link)
    b.push.x += dir.x * kb; b.push.z += dir.z * kb;
    hit.push(b.type ? b.id : 'p' + b.human?.idx); cloneNote(r, 'crail', dealt);
  }
  RailFx.fire(from.clone().addScaledVector(dir, 3.2), end);
  r.lastRail = { hits: hit, len: r3(len) };
  r.flash = MUZZLE.flash * 2; r.recoil = 1; cloneNote(r, 'rail');
  const k = loud(r.pos); if (k > 0) Sfx.rail();
}
// a punch or kick lands (at the weapon's strike): on every running mech or ground squadmate in reach and in its arc (a kick
// where the legs face, a punch where the torso does), as meleeStrike reaches a robot
function cloneStrike(r, w) {
  const W = WEAPON[w], how = 'c' + w, face = w === 'kick' ? r.legHeading : r.torsoYaw;
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!kickable(b)) continue;
    const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d > r.spec.radius + bodyR(b) + W.reach || Math.abs(wrapAngle(Math.atan2(-dx, -dz) - face)) > W.arc) continue;
    const dealt = hurtMech(b, r.clone.dmg[w] * linkHit(r), how), kb = (b.fx?.push ?? 1) * ROBOT_HITS[how].push * (w === 'punch' ? r.afx?.punchPush ?? 1 : 1);   // (#123: × its link)
    b.push.x += dx / d * kb; b.push.z += dz / d * kb;
    Sparks.burst(b.pos.x - dx / d * bodyR(b), r.pos.y + (w === 'kick' ? 2 : 4.5), b.pos.z - dz / d * bodyR(b), 18, SPARK_HOT, 9);
    if (!Game.manual) Sfx.whack(0.7);
    cloneNote(r, how, dealt);
  }
}
// a jump, as the player's spring legs (or jump jets) send it
function cloneJump(r) {
  const H = r.clone.jump; if (!(H > 0) || r.hop) return false;
  r.hop = { y: 0, v: Math.sqrt(2 * UPGRADE.gravity * H), peak: 0 };
  if (!r.upg.spring) r.jetT = ADV.flame;
  cloneNote(r, 'jump');
  return true;
}
// each tick (after it walks): its weapons (cooldown, the swing, the rail's charge, the burst under way) and its print-in clock
function cloneTick(r, dt) {
  r.lift = 0; r.printT = (r.printT ?? 0) + dt;
  if (r.state === 'down') { r.swing = null; r.charge = null; r.ai.burst = 0; return; }
  r.cool = Math.max(0, (r.cool || 0) - dt * rechargeOf(r, r.coolW));
  r.flash = Math.max(0, (r.flash || 0) - dt); r.recoil = Math.max(0, (r.recoil || 0) - dt / MUZZLE.recoil);
  const sw = r.swing;
  if (sw) { const W = WEAPON[sw.w]; sw.t += dt; if (!sw.struck && sw.t >= W.strike) { sw.struck = true; cloneStrike(r, sw.w); } if (sw.t >= W.dur) r.swing = null; }
  const ch = r.charge;
  if (ch) {
    ch.t += dt;
    if (Game.ticks % 3 === 0) { const g = gunPose(r), q = g.from.clone().addScaledVector(g.f, 3.4); Sparks.burst(q.x, q.y, q.z, 2, SPARK_RAIL, 1 + 3 * ch.t / WEAPON.rail.charge); }
    if (ch.t >= WEAPON.rail.charge) { r.charge = null; cloneRail(r, ch); }
  }
  if (r.ai.burst > 0 && r.cool <= 0 && !r.swing && !r.charge) { cloneShoot(r); r.ai.burst--; r.cool = WEAPON.gun.cool; r.coolW = 'gun'; }
}
// its glitched brain (20 Hz). boot: still while it's printed. stalk: circles its target COPIER.clone.keep m off, firing what
// it has when it's ready and facing it. rush: walks in to punch or kick (whichever the player has), winds up (the ❗) and
// strikes. A jump now and then if the player can jump.
function cloneAI(r, dt) {
  const ai = r.ai, inp = r.input, C = COPIER.clone, K = r.clone, has = (w) => K.weapons.includes(w);
  inp.boost = false; inp.attack = false;
  ai.t = (ai.t ?? 0) - dt; for (const k of ['gunT', 'emT', 'railT', 'meleeT', 'jumpT']) ai[k] -= dt;
  if (ai.mode === 'boot' || (ai.mode === 'recover' && ai.t > 0)) { inp.throttle = inp.turn = 0; if (ai.t <= 0) ai.mode = 'stalk'; return; }
  const tgt = nearestFoe(r);
  if (!tgt) { inp.throttle = inp.turn = 0; ai.mode = 'stalk'; ai.at = null; ai.burst = 0; return; }
  ai.at = tgt;
  const tp = aimPoint(tgt), dist = flatDist(r, tgt), busy = !!(r.swing || r.charge || ai.burst > 0);
  inp.aimYaw = Math.atan2(-(tp.x - r.pos.x), -(tp.z - r.pos.z));
  inp.aimPitch = clamp(Math.atan2(tp.y - (r.pos.y + (r.shot?.y ?? 4.4)), Math.max(1, dist)), -0.35, 0.5);
  if (ai.mode === 'windup') {
    inp.throttle = 0;
    if (ai.w === 'kick' && kickable(tgt)) faceTo(r, tgt); else inp.turn = 0;
    if (ai.t <= 0) { r.swing = { w: ai.w, t: 0, struck: false }; r.cool = WEAPON[ai.w].cool; r.coolW = ai.w; cloneNote(r, ai.w); ai.mode = 'stalk'; ai.meleeT = C.meleeCool; if (!Game.manual && loud(r.pos) > 0) Sfx.swing(); }
    return;
  }
  if (ai.mode === 'rush') {
    if (!kickable(tgt) || ai.t <= 0) { ai.mode = 'stalk'; ai.meleeT = C.meleeCool * 0.5; return; }
    steer(r, tgt.pos.x, tgt.pos.z, 1);
    const w = ai.w, face = w === 'kick' ? r.legHeading : r.torsoYaw;
    const off = Math.abs(wrapAngle(Math.atan2(-(tgt.pos.x - r.pos.x), -(tgt.pos.z - r.pos.z)) - face));
    if (dist < r.spec.radius + bodyR(tgt) + WEAPON[w].reach - 0.4) { inp.throttle = 0; if (!busy && off < 0.5) { ai.mode = 'windup'; ai.t = C.windup; } }
    return;
  }
  ai.mode = 'stalk'; ai.spin ||= Math.random() < 0.5 ? 1 : -1;
  const a = Math.atan2(r.pos.z - tgt.pos.z, r.pos.x - tgt.pos.x) + 0.5 * ai.spin;
  steer(r, tgt.pos.x + Math.cos(a) * C.keep, tgt.pos.z + Math.sin(a) * C.keep, 0.9, 4);
  if (K.jump > 0 && ai.jumpT <= 0 && !r.hop) { cloneJump(r); ai.jumpT = C.jumpCool + Math.random() * C.jumpVar; }
  if (busy || r.cool > 0) return;
  const facing = Math.abs(wrapAngle(r.torsoYaw - inp.aimYaw)) < 0.2, melee = ['kick', 'punch'].filter(has);
  if (melee.length && ai.meleeT <= 0 && kickable(tgt) && dist < C.keep * 2) { ai.mode = 'rush'; ai.w = melee[Math.floor(Math.random() * melee.length)]; ai.t = C.rushT; return; }
  if (!facing) return;
  if (has('rail') && ai.railT <= 0 && dist < C.railRange) { cloneCharge(r, tp); ai.railT = C.railCool; return; }
  if (has('em') && ai.emT <= 0 && dist < C.emRange) { clonePulse(r, tgt); ai.emT = C.emCool; return; }
  if (has('gun') && ai.gunT <= 0 && dist < WEAPON.gun.range * (r.afx?.gunRange ?? 1) * C.gunRange) { ai.burst = WEAPON.gun.burst; ai.gunT = C.gunRest; }
}
// its look each frame: the mech's own (its leg piece's walk, the torso on its aim, the arms, the swing, recoil and flash,
// slumping when it's down), with its lights at a player's level; the eyes take the glitch flicker after (syncRobotModel).
// While it's printed it grows up out of the beam
function clonePose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.slump = approach(r.slump || 0, down ? 1 : 0, dt * 1.6);
  const g = r.glow; r.glow = down ? 0.03 : 1; syncMechModel(r); r.glow = g;
  md.root.scale.y = clamp((r.printT ?? 1) / COPIER.print, 0.05, 1);
}
// Q6 B: fixed, it powers down for good and vanishes in a column of sparks. No part, no kit, no squad place, no name; the fix
// still counts (the wave's 🔧, its ⭐, and a fast repair's 🌟)
function cloneFixed(h, r) {
  const fast = fastRepair(r.wires); if (fast) Game.waveStats.fast++;
  for (let y = 0; y < 9; y += 1.5) Sparks.burst(r.pos.x, r.pos.y + y, r.pos.z, 12, y % 3 ? SPARK_ZAP : SPARK_HOT, 4);
  Impacts.flash(new V3(r.pos.x, r.pos.y + 4, r.pos.z), 4);
  Copier.fixed.push({ id: r.id, wave: Game.wave, fast, by: h.idx });
  removeRobot(r);
  if (!Game.manual) { Sfx.fixed(); Sfx.home(); }
  if (h.idx === 0) FixUI.close();
  Game.waveStats.fixed++; Waves.check();
}

// ---------------------------------------------------------------------------
// #121 The copier (Q4 B, Q7): a saucer, not a robot (it's never in Game.robots, so nothing aims at it, fights it or
// fixes it). On a copier wave (Waves.copier) it comes COPIER.arrive s after the wave: in from the meadow's edge to over
// player 1's mech (with more than one player, it scans player 1 only), scans it with a beam for COPIER.scan s, moves
// COPIER.drop m off and prints the clone there, then flies off out of the meadow and is gone. Its shield stops every
// round and pulse that reaches it the whole time (blocked counts them), so it can't be stopped or shot down. The wave
// can't clear until its clone is out (pending).
// phase: wait → in → scan → print → out
// ---------------------------------------------------------------------------
function buildSaucer() {
  const root = new THREE.Group();
  const M = Models.ready.copier ? modelSaucer(root) : codeSaucer(root), { body, spin, lamps } = M;
  // the scan beam: a cone of red light down from the emitter (unit tall, stretched to the ground) and a ring that sweeps up
  // and down the mech in it
  const cone = new THREE.CylinderGeometry(1.0, 4.2, 1, 32, 1, true); cone.translate(0, -0.5, 0);
  const beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.25, 0.6), transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
  beam.position.y = -0.45; beam.visible = false; root.add(beam);
  const sweep = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.09, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.6, 1.2), transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }));
  sweep.rotation.x = Math.PI / 2; sweep.visible = false; root.add(sweep);
  // its shield: a bubble that only shows as it stops a shot
  const shield = new THREE.Mesh(new THREE.SphereGeometry(COPIER.shield, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 3.2), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  shield.visible = false; root.add(shield);
  root.traverse((o) => { if (o.isMesh && o.userData.role !== 'glass') o.castShadow = o !== beam && o !== sweep && o !== shield; });
  scene.add(root);
  return { root, body, spin, lamps, beam, sweep, shield, model: M.model || null };
}
// #124: the boys' copier: its blue saucer, see-through dome, eyes and antenna (their glow its own: each copy's materials
// its own, Copier.remove frees them), and its ring of ten lights, each its own material so they can chase (Copier.sync)
function modelSaucer(root) {
  const lamps = [], own = (m) => m.clone();
  const { body } = Models.make('copier', { body: modelArmour(), glow: own, glass: own, lamp: (s) => { const m = s.clone(); m.emissiveIntensity = 2; return m; } });
  root.add(body);
  for (let i = 0; i < 10; i++) { const p = body.getObjectByName('CP_Light' + i); if (p) lamps.push(p.children[0].material); }
  return { body, spin: new THREE.Group(), lamps, model: 'copier' };
}
// the copier as built in code (before #124, and whenever its model isn't in)
function codeSaucer(root) {
  const metal = { metalness: 0.75, roughness: 0.3 }, own = (o) => { o.material = o.material.clone(); return o; };
  const body = new THREE.Group(); root.add(body);
  body.add(own(cyl(3.3, 2.2, 0.75, '#9aa1ad', metal, 36)));
  const top = own(cyl(2.2, 3.3, 0.45, '#c9ced8', metal, 36)); top.position.y = 0.6; body.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.24, 8, 48), new THREE.MeshStandardMaterial({ color: '#2a2f40', ...metal })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.38; body.add(rim);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a0a14', emissive: '#ff2f5b', emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.5 }));
  dome.position.y = 0.8; body.add(dome);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: '#ff2f5b', emissiveIntensity: 3 })); eye.position.y = 1.5; body.add(eye);
  // the ring of lights round the rim (they chase while it flies, all on while it scans) and the emitter underneath
  const spin = new THREE.Group(); body.add(spin);
  const lamps = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, m = new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: '#ff2f5b', emissiveIntensity: 2 });
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), m); l.position.set(Math.cos(a) * 3.0, 0.1, Math.sin(a) * 3.0); spin.add(l); lamps.push(m);
  }
  const emitter = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.16, 8, 32), new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: '#ff2f5b', emissiveIntensity: 2.6 }));
  emitter.rotation.x = Math.PI / 2; emitter.position.y = -0.42; body.add(emitter);
  return { body, spin, lamps };
}
const Copier = {
  list: [], nextId: 1, fixed: [], made: [],   // fixed: clones fixed (cloneFixed); made: every copier launched, with its clone
  launch(wait = COPIER.arrive) {
    const c = { id: this.nextId++, wave: Game.wave, phase: 'wait', t: wait, pos: new V3(), scanned: 0, blocked: 0, flash: 0, clone: null, drop: null, md: null };
    this.list.push(c); this.made.push({ id: c.id, wave: c.wave, clone: null });
    return c;
  },
  // a copier is still to make its clone (the wave can't clear yet)
  pending() { return this.list.some((c) => c.phase === 'wait' || c.phase === 'in' || c.phase === 'scan'); },
  remove(c) {
    const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1);
    if (c.md) { scene.remove(c.md.root); c.md.root.traverse((o) => { if (o.isMesh) { if (!o.geometry.userData.shared) o.geometry.dispose(); o.material.dispose(); } }); c.md = null; }   // (#124: a model's geometry is shared; its materials are its own)
  },
  // where the clone walks out: COPIER.drop m from the mech, ahead of it if that's clear (else round it), inside the meadow.
  // #222: if no spot round it is clear of everything, the first one round it that is only inside the meadow and clear of
  // the towers (props and robots allowed); failing that, the mech's own spot, or (#233) COPIER.out m out past the door of
  // the tower it's in (not wayOut's first stop, which is inside the tower when the mech isn't lined up with the door).
  // Never inside a tower
  dropSpot(p) {
    for (const all of [true, false]) for (let t = 0; t < 24; t++) {
      const a = p.legHeading + (t ? (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.35 : 0), x = p.pos.x - Math.sin(a) * COPIER.drop, z = p.pos.z - Math.cos(a) * COPIER.drop;
      if (Math.hypot(x, z) > rimR() - 8) continue;
      if (Game.world && World.inTower(x, z, -4)) continue;   // (#194: no clone printed inside a tower)
      if (all && obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + MECH.radius + 1)) continue;
      if (all && Game.robots.some((r) => !ROBOT_TYPES[r.type].flies && Math.hypot(r.pos.x - x, r.pos.z - z) < r.spec.radius + MECH.radius + 1)) continue;
      return { x: r3(x), z: r3(z) };
    }
    const t = Game.world && World.inTower(p.pos.x, p.pos.z, 0), ob = t && t.w / 2 + COPIER.out;
    return t ? { x: r3(t.x + t.nx * ob), z: r3(t.z + t.nz * ob) } : { x: r3(p.pos.x), z: r3(p.pos.z) };
  },
  // #222: how high it has to be over (x, z) to clear a city tower there (its roof, sign and all), or -Infinity
  roofY(x, z) { const t = Game.world && World.inTower(x, z, -(COPIER.shield + 1)); return t ? t.top + COPIER.roof : -Infinity; },
  // #222: fly toward (x, y, z) as fly does, kept over the towers: the highest roofY under it now and along the flat line
  // to (x, z) for the next COPIER.ahead m (every 2 m). Lower than that, it climbs straight up first; otherwise it flies on
  // toward (x, at least that high, z), so it never drops below a roof it is over. Returns the flat distance left
  go(c, x, y, z, dt, k = 1) {
    let need = -Infinity;
    if (Game.world) {
      const dx = x - c.pos.x, dz = z - c.pos.z, L = Math.hypot(dx, dz), n = Math.ceil(Math.min(L, COPIER.ahead) / 2);
      need = this.roofY(c.pos.x, c.pos.z);
      for (let i = 1; i <= n; i++) { const s = Math.min(L, i * 2) / (L || 1); need = Math.max(need, this.roofY(c.pos.x + dx * s, c.pos.z + dz * s)); }
    }
    if (c.pos.y < need - 0.01) { this.fly(c, c.pos.x, need, c.pos.z, dt, k); return Math.hypot(x - c.pos.x, z - c.pos.z); }
    return this.fly(c, x, Math.max(y, need), z, dt, k);
  },
  // fly toward (x, y, z) at most COPIER.speed × k m/s; returns the flat distance left
  fly(c, x, y, z, dt, k = 1) {
    const d = new V3(x - c.pos.x, y - c.pos.y, z - c.pos.z), L = d.length(), step = COPIER.speed * k * dt;
    if (L <= step) c.pos.set(x, y, z); else c.pos.addScaledVector(d, step / L);
    return Math.hypot(x - c.pos.x, z - c.pos.z);
  },
  tick(dt) {
    for (const c of [...this.list]) {
      const h = Game.humans[0], p = h?.mech;
      if (!p) { this.remove(c); continue; }
      c.t -= dt; c.flash = Math.max(0, c.flash - dt * 3);
      if (c.phase === 'wait') {
        if (c.t > 0) continue;
        // in from the meadow's edge, off to one side of the player (from the middle side if the player is near the edge)
        const R = Math.hypot(p.pos.x, p.pos.z), a = (R > 10 ? Math.atan2(-p.pos.z, -p.pos.x) : Math.random() * Math.PI * 2) + (Math.random() - 0.5);
        // (#194: in the endless world, from WAVE.edge m off player 1, wherever they are, not the start's edge)
        const ox = Game.world ? p.pos.x : 0, oz = Game.world ? p.pos.z : 0, a2 = Game.world ? Math.random() * Math.PI * 2 : a, sx = ox + Math.cos(a2) * WAVE.edge, sz = oz + Math.sin(a2) * WAVE.edge;
        c.pos.set(sx, Math.max(groundH(sx, sz) + COPIER.fly, this.roofY(sx, sz)), sz);   // (#222: over a tower if it starts over one)
        c.phase = 'in'; c.md = buildSaucer();
        if (!Game.manual) Sfx.tone(300, 1.2, 'sine', 0.06, 900);
      }
      const over = (x, z) => groundH(x, z) + COPIER.alt;
      if (c.phase === 'in') {
        if (this.go(c, p.pos.x, over(p.pos.x, p.pos.z), p.pos.z, dt) < 0.8) { c.phase = 'scan'; c.t = COPIER.scan; if (!Game.manual) Sfx.tone(520, COPIER.scan, 'sine', 0.05, 1400); }
      } else if (c.phase === 'scan') {
        this.go(c, p.pos.x, over(p.pos.x, p.pos.z), p.pos.z, dt, 1.5);   // it keeps over the mech as it moves
        c.scanned += dt;
        if (c.t <= 0) {
          c.drop = this.dropSpot(p);
          const r = spawnClone(h, c.drop.x, c.drop.z);
          const hp = Waves.health(); if (hp !== 1) r.health = r.maxHealth = r.maxHealth * hp;   // #132: Hard's clone is 25% tougher too
          c.clone = r.id; this.made.find((q) => q.id === c.id).clone = r.id;
          if (Game.wave >= 1) Game.waveStats.robots++;
          c.phase = 'print'; c.t = COPIER.print;
          Sparks.burst(c.drop.x, groundH(c.drop.x, c.drop.z) + 2, c.drop.z, 50, SPARK_ZAP, 8);
          const k = loud(r.pos); if (k > 0) Sfx.reboot(k);
        }
      } else if (c.phase === 'print') {
        this.go(c, c.drop.x, over(c.drop.x, c.drop.z), c.drop.z, dt, 1.5);
        if (c.t <= 0) { c.phase = 'out'; const a = Math.atan2(c.pos.z, c.pos.x), o = Game.world ? Math.hypot(c.pos.x, c.pos.z) : 0; c.away = { x: Math.cos(a) * (WORLD_R + 60 + o), z: Math.sin(a) * (WORLD_R + 60 + o) }; }
      } else if (c.phase === 'out') {
        if (this.go(c, c.away.x, c.pos.y + 1, c.away.z, dt, 1.3) < 1) { this.remove(c); continue; }
      }
      // the shield: every round or pulse (a player's or a squadmate's) whose last step came within COPIER.shield of it stops
      // there, with a crackle and a flash of the bubble. Nothing ever reaches the saucer
      for (let k = Bullets.list.length - 1; k >= 0; k--) {
        const b = Bullets.list[k]; if (b.foe) continue;
        const a = b.p.clone().addScaledVector(b.v, -dt), s = b.p.clone().sub(a), u = clamp(c.pos.clone().sub(a).dot(s) / (s.lengthSq() || 1), 0, 1), q = a.addScaledVector(s, u);
        if (q.distanceTo(c.pos) > COPIER.shield) continue;
        Bullets.list.splice(k, 1); c.blocked++; c.flash = 1;
        Sparks.burst(q.x, q.y, q.z, 10, SPARK_ZAP, 5);
        const kk = loud(c.pos); if (kk > 0) Sfx.tone(980, 0.1, 'triangle', 0.06 * kk, 1480);
      }
    }
  },
  sync(dt) {
    for (const c of this.list) {
      const M = c.md; if (!M) continue;
      M.root.position.copy(c.pos);
      M.body.rotation.y += dt * (c.phase === 'scan' ? 0.6 : 2.2); M.body.rotation.z = Math.sin(Game.ticks / 40) * 0.05;
      const scan = c.phase === 'scan' || c.phase === 'print';
      M.lamps.forEach((m, i) => { m.emissiveIntensity = scan ? 3 : (Math.floor(Game.ticks / 4) % 10 === i ? 4 : 0.6); });
      M.beam.visible = M.sweep.visible = scan;
      if (scan) {
        const g = groundH(c.pos.x, c.pos.z), len = Math.max(1, c.pos.y - 0.45 - g);
        M.beam.scale.set(1, len, 1); M.beam.material.opacity = 0.18 + 0.08 * Math.sin(Game.ticks / 3);
        const u = 0.5 + 0.5 * Math.sin(Game.ticks / 9), y = 0.3 + u * 7.7;   // the sweep runs up and down the mech (0.3 m to 8 m up)
        M.sweep.position.y = g + y - c.pos.y; const w = 0.3 + 0.7 * clamp(1 - y / (len + 0.45), 0, 1); M.sweep.scale.set(w, w, 1);
      }
      M.shield.visible = c.flash > 0; M.shield.material.opacity = 0.35 * c.flash;
    }
  },
  // for the hooks
  state(c) {
    const p = Game.humans[0]?.mech, up = c.phase !== 'wait';
    return { id: c.id, wave: c.wave, level: c.level ?? null, phase: c.phase, t: r3(c.t), x: r3(c.pos.x), y: r3(c.pos.y), z: r3(c.pos.z), over: p && up ? r3(Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z)) : null,
      alt: p && up ? r3(c.pos.y - p.pos.y) : null, scanned: r3(c.scanned), beam: c.phase === 'scan' || c.phase === 'print', blocked: c.blocked, clone: c.clone, drop: c.drop ? { ...c.drop } : null };
  },
};

// ---------------------------------------------------------------------------
// #122 The Knight (Q8 A). Glitched, it walks at its target, turning slowly (KNIGHT.legTurn: circling it works). Up close,
// within the sword's reach and arc, it stops and raises its sword (windup, KNIGHT.sword.windup s: the ❗ and the blade
// glowing; it doesn't turn while it does), then swipes (knightSwipe): every running mech or ground squadmate still in reach
// and arc takes KNIGHT.sword.dmg. At range it raises its axe (windup, KNIGHT.axe.windup s) and throws it straight ahead along
// the ground (Axes.throw), where a jump clears it. r.kn counts it all for the hooks: swipes, swordHits (bodies hit),
// swordMisses (swipes that hit nothing), throws, dealt, last, log (the last 24 { what, t })
// ---------------------------------------------------------------------------
function knightNote(r, what) {
  const N = r.kn ||= { swipes: 0, swordHits: 0, swordMisses: 0, throws: 0, dealt: 0, last: null, log: [] };
  if (what) { N.log.push({ what, t: r3(r.t) }); if (N.log.length > 24) N.log.shift(); }
  return N;
}
// how near the sword reaches body b from (its edge past both bodies' radii), and whether b is in its reach and arc now
const swordReach = (r, b) => r.spec.radius + bodyR(b) + KNIGHT.sword.reach;
function inSword(r, b) {
  const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z;
  return Math.hypot(dx, dz) <= swordReach(r, b) && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - r.legHeading)) <= KNIGHT.sword.arc;
}
// the swipe lands: on every running mech or ground squadmate in reach and arc. Returns how many it hit
function knightSwipe(r) {
  const K = KNIGHT.sword, N = knightNote(r, 'swipe');
  N.swipes++; r.swipeT = K.swing;
  const hit = [];
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!kickable(b) || !inSword(r, b)) continue;
    const dealt = hurtMech(b, K.dmg * linkHit(r), 'sword'), dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1, kb = (b.fx?.push ?? 1) * K.push;   // (#123: × a satellite's link)
    b.push.x += dx / d * kb; b.push.z += dz / d * kb;
    Sparks.burst(b.pos.x - dx / d * bodyR(b), r.pos.y + 4, b.pos.z - dz / d * bodyR(b), 24, SPARK_HOT, 10);
    N.dealt = r3(N.dealt + dealt); hit.push(b.type ? b.id : 'p' + b.human?.idx);
  }
  if (hit.length) N.swordHits += hit.length; else N.swordMisses++;
  N.last = { what: 'sword', hit };
  const k = loud(r.pos); if (k > 0) { Sfx.swing(); if (hit.length) Sfx.whack(k); }
  return hit.length;
}
// the throw: an axe leaves its hand along where it faces (or toward `at`, a point: the hooks), and the one in its hand is gone
// until KNIGHT.axe.back s later
function knightThrow(r, at) {
  const N = knightNote(r, 'throw'); N.throws++;
  const h = at ? Math.atan2(-(at.x - r.pos.x), -(at.z - r.pos.z)) : r.legHeading;
  r.axeOut = KNIGHT.axe.back; r.throwT = 0.3;
  const a = Axes.throw(r, h); N.last = { what: 'axe', axe: a.id };
  const k = loud(r.pos); if (k > 0) Sfx.swing();
  return a;
}
// the wind-up before either blow: it stops; w 'sword' | 'axe'
function knightWindup(r, w) {
  const ai = r.ai; ai.mode = 'windup'; ai.w = w; ai.t = KNIGHT[w].windup;
  r.input.throttle = r.input.turn = 0;
  knightNote(r, w === 'sword' ? 'raise' : 'aim');
  const k = loud(r.pos); if (k > 0) Sfx.snort(k);
}
function knightAI(r, dt) {
  const ai = r.ai, inp = r.input, K = KNIGHT;
  inp.boost = false; inp.aimYaw = r.legHeading;
  ai.t = (ai.t ?? 0) - dt; ai.swordT = (ai.swordT ?? 0) - dt; ai.axeT = (ai.axeT ?? 1.5) - dt;
  if (ai.mode === 'windup') {
    inp.throttle = inp.turn = 0;                         // committed: it doesn't turn as it winds up, so stepping round it dodges
    if (ai.t > 0) return;
    if (ai.w === 'axe') { knightThrow(r); ai.axeT = K.axe.cool; ai.t = 0.6; } else { knightSwipe(r); ai.swordT = K.sword.cool; ai.t = 0.7; }
    ai.mode = 'recover';
    return;
  }
  if (ai.mode === 'recover') { inp.throttle = inp.turn = 0; if (ai.t > 0) return; ai.mode = 'stalk'; }
  const tgt = nearestFoe(r, true);
  if (!engaged(r, tgt)) { roam(r, dt, 0.5); return; }
  ai.mode = 'stalk';
  const dx = tgt.pos.x - r.pos.x, dz = tgt.pos.z - r.pos.z, dist = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - r.legHeading));
  steer(r, tgt.pos.x, tgt.pos.z, 1);
  if (dist < swordReach(r, tgt) - 0.6) inp.throttle = 0;   // close enough: it only turns (slowly) to face its target
  if (ai.swordT <= 0 && dist <= swordReach(r, tgt) && off <= K.sword.arc * 0.7) knightWindup(r, 'sword');
  else if (ai.axeT <= 0 && !(r.axeOut > 0) && dist >= K.axe.min && dist <= K.axe.max && off <= K.axe.aim) knightWindup(r, 'axe');
}
// each tick after it walks: it stays on the ground; the axe in its hand grows back; the swipe's and throw's swing clocks
function knightTick(r, dt) {
  r.lift = Math.max(0, r.lift - 14 * dt);
  r.axeOut = Math.max(0, (r.axeOut || 0) - dt); r.swipeT = Math.max(0, (r.swipeT || 0) - dt); r.throwT = Math.max(0, (r.throwT || 0) - dt);
}
// its look: the arm with the sword rises and pulls back as it winds up, then sweeps across in front (swipeT); the axe arm
// rises over its shoulder, then snaps forward (throwT) and its hand is empty till the axe grows back; it leans back into a
// wind-up and slumps when it's down; the sword's edge glows while it winds up
function knightPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair', ai = r.ai, wind = mode === 'windup' ? clamp(1 - ai.t / KNIGHT[ai.w].windup, 0, 1) : 0;
  if (md.gl) knightJoints(r, md, dt, mode, down, wind);   // #124: the model's joints
  else knightArms(r, md, dt, mode, down, wind);
  md.axe.visible = !(r.axeOut > 0);
  md.edge.emissiveIntensity = mode === 'windup' && ai.w === 'sword' ? 0.6 + 2.4 * wind : 0.15;
  md.body.position.y = damp(md.body.position.y, down ? -1.4 : 0, 6, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.25 : mode === 'windup' ? 0.1 * wind : 0, 8, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.3 : 0, 6, dt);
}
// the arms built in code: each swings on its shoulder
function knightArms(r, md, dt, mode, down, wind) {
  const ai = r.ai, S = md.arms.sword, A = md.arms.axe;
  // raise (up +) and forward (+) for each arm: resting a little lowered
  let sr = -0.5, sf = 0, ar = -0.5, af = 0;
  if (down) { sr = ar = -1.1; }
  else if (mode === 'windup' && ai.w === 'sword') { sr = -0.5 + 1.7 * wind; sf = -0.8 * wind; }
  else if (r.swipeT > 0) { const u = 1 - r.swipeT / KNIGHT.sword.swing; sr = 1.2 - 1.6 * u; sf = -0.8 + 2.3 * u; }
  if (!down && mode === 'windup' && ai.w === 'axe') { ar = -0.5 + 2.0 * wind; af = -0.7 * wind; }
  else if (!down && r.throwT > 0) { const u = 1 - r.throwT / 0.3; ar = 1.5 - 1.6 * u; af = -0.7 + 1.8 * u; }
  const fast = r.swipeT > 0 || r.throwT > 0 ? 40 : 10;
  S.arm.rotation.z = damp(S.arm.rotation.z, S.s * sr, fast, dt); S.arm.rotation.y = damp(S.arm.rotation.y, S.s * sf, fast, dt);
  A.arm.rotation.z = damp(A.arm.rotation.z, A.s * ar, fast, dt); A.arm.rotation.y = damp(A.arm.rotation.y, A.s * af, fast, dt);
}
// #124: a child's model. It marches (its gait.walk). Every wind-up is the same big tell, as the code-built one's: the
// weapon raised overhead, CHOP's raise key (its sword arm), or the same on its other arm for the axe (mirrored), reached
// by 80% of the wind-up and held. Its swipes are SLICE and CHOP in turn (the 1st, 3rd … a SLICE), swung from the raise to
// the move's hit key over the swing (swipeT); the throw swings from the axe's raise to STAB's lunge (throwT: the axe is
// where the spear was, in its left hand). Down, it's in its stance (its body slumps as built)
function knightJoints(r, md, dt, mode, down, wind) {
  const P = MODEL_POSES.knight, ai = r.ai, n = r.kn?.swipes || 0, T = P.tl;
  const up = tlAt(T.CHOP, T.CHOP.keys[1][0]), hit = (M) => tlAt(M, M.hit);
  let tgt, k = 10;
  if (down) tgt = P.stance;
  else if (mode === 'windup') { tgt = pmix(P.stance, ai.w === 'axe' ? pmirror(up) : up, Math.min(1, wind / 0.8)); k = 14; }
  else if (r.swipeT > 0) { tgt = pmix(up, hit(n % 2 ? T.SLICE : T.CHOP), 1 - r.swipeT / KNIGHT.sword.swing); k = 40; }
  else if (r.throwT > 0) { tgt = pmix(pmirror(up), hit(T.STAB), 1 - r.throwT / 0.3); k = 40; }
  else tgt = modelGait(r, P);
  modelPose(md, tgt, k, dt);
}

// ---------------------------------------------------------------------------
// #141 a child's Centipede (Q3 A: the coordinator's three moves). Glitched, it crawls at its target, turning slowly
// (CENTIPEDE.legTurn). It picks a move by how far off its target is: CRUNCH within its reach and arc, DIG from dig.min to
// dig.max off when the laser can't reach (or is cooling), LASER from laser.min to its reach while it faces its target. Each
// starts with a wind-up (centWindup: it stops and won't turn, rears up, the ❗, its armour pulsing red), then runs on its own
// clock every tick (r.mv: centStep; the dig's tunnel moves it in centipedeMove). r.cn counts it all for the hooks: lasers,
// crunches, digs (moves started), hits and misses by move, immune (hits it shrugged off underground), dealt, last { what,
// hit }, log (the last 24 { what, t })
// ---------------------------------------------------------------------------
const centNote0 = () => ({ lasers: 0, crunches: 0, digs: 0, hits: { laser: 0, crunch: 0, dig: 0 }, misses: { laser: 0, crunch: 0, dig: 0 }, immune: 0, dealt: 0, last: null, log: [] });
function centNote(r, what) {
  const N = r.cn ||= centNote0();
  if (what) { N.log.push({ what, t: r3(r.t) }); if (N.log.length > 24) N.log.shift(); }
  return N;
}
// its tail's wave now, as its walk has it (degrees about y for Tail_1..8; none while a move is under way or it stands still):
// its look (the poses) and its hit shape both follow it
function centTail(r) {
  const k = r.mv || r.state !== 'glitched' ? 0 : clamp(Math.abs(r.speed) / r.spec.topSpeed * 3, 0, 1);
  if (k < 0.02) return [0, 0, 0, 0, 0, 0, 0, 0];
  const S = MODEL_POSES.centipede.walk, x = ((r.phase / (Math.PI * 2)) % 1 + 1) % 1 * S.length, i = Math.floor(x), f = x - i, a = S[i], b = S[(i + 1) % S.length];
  return Array.from({ length: 8 }, (_, j) => { const n = 'CE_Tail_' + (j + 1); return (a[n][1] + (b[n][1] - a[n][1]) * f) * k; });
}
// its hit shape (CENTIPEDE.hit, × its scale): [x, y, z, radius] for its head, neck and front, then each tail segment along its
// tail's wave; none while it's underground (Q2 A). Worked out once a tick (and again if it's moved since)
function centBalls(r) {
  if (r.under) return [];
  const c0 = r.ballsAt;
  if (c0 && c0[0] === Game.ticks && c0[1] === r.pos.x && c0[2] === r.pos.z && c0[3] === r.legHeading && c0[4] === r.pos.y) return r.balls;
  const H = CENTIPEDE.hit, s = CENTIPEDE.scale, h = r.legHeading, c = Math.cos(h), sn = Math.sin(h);
  // (lx, lz: on the robot, its forward is −z; turned by its heading, as its model is)
  const at = (lx, ly, lz, R) => [r.pos.x + (lx * c + lz * sn) * s, r.pos.y + ly * s, r.pos.z + (-lx * sn + lz * c) * s, R * s];
  const out = [at(0, H.head[1], -H.head[0], H.head[2]), at(0, H.neck[1], -H.neck[0], H.neck[2]), at(0, H.body[1], -H.body[0], H.body[2])];
  const tail = centTail(r); let x = 0, z = 0, a = 0;
  for (let i = 0; i < 8; i++) { if (i) a += tail[i - 1] * DEG; x += Math.sin(a) * H.seg; z += Math.cos(a) * H.seg; out.push(at(x, H.tailY, z, H.tail[i])); }
  r.balls = out; r.ballsAt = [Game.ticks, r.pos.x, r.pos.z, r.legHeading, r.pos.y];
  return out;
}
// the balls rounds and blows land on, for robot r: [x, y, z, radius] each. Most robots are one ball (hitY up, hitR round); a
// type with `balls` (the Centipede) has its own
function hitBalls(r) { const T = ROBOT_TYPES[r.type]; return T.balls ? T.balls(r) : [[r.pos.x, r.pos.y + T.hitY, r.pos.z, T.hitR]]; }
// the dig's lift (m, in the model's metres) at t s of a timeline: its keys' lifts, between them
function tlLift(T, t) {
  const K = T.keys; if (t <= K[0][0]) return K[0][2];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return K[i - 1][2] + (K[i][2] - K[i - 1][2]) * (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]);
  return K[K.length - 1][2];
}
const crunchReach = (r, b) => r.spec.radius + bodyR(b) + CENTIPEDE.crunch.reach;
function inCrunch(r, b, k = 1) {
  const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z;
  return Math.hypot(dx, dz) <= crunchReach(r, b) && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - r.legHeading)) <= CENTIPEDE.crunch.arc * k;
}
// the wind-up before move w ('laser' | 'crunch' | 'dig') at tgt: it stops, and doesn't turn till the move is done
function centWindup(r, w, tgt) {
  const ai = r.ai; ai.mode = 'windup'; ai.w = w; ai.t = CENTIPEDE[w].windup; ai.foe = tgt || null;
  r.input.throttle = r.input.turn = 0;
  centNote(r, 'ready ' + w);
  const k = loud(r.pos); if (k > 0) Sfx.snort(k);
}
// move w starts now, on its own clock (centStep)
function centStart(r, w) {
  const N = centNote(r, w); N[{ laser: 'lasers', crunch: 'crunches', dig: 'digs' }[w]]++;
  r.mv = { w, t: 0, pt: 0, hit: false, ph: w === 'dig' ? 'scoop' : null, puffs: 0, trailT: 0, trail: 0, went: 0, spot: null, len: CENTIPEDE.laser.reach };
  r.ai.mode = w; r.input.throttle = r.input.turn = 0;
  const k = loud(r.pos); if (k > 0) { if (w === 'laser') Sfx.tone(1500, 0.4, 'sawtooth', 0.05 * k, 260); else Sfx.swing(); }
}
function centEnd(r) {
  const w = r.mv.w; r.ai[w + 'T'] = CENTIPEDE[w].cool;
  r.mv = null; r.under = false; r.ai.mode = 'recover'; r.ai.t = 0.5;
}
// dirt thrown up at (x, z): puffs and clods (the dig's scoop, its trail and its pop)
function centDirt(x, z, k) {
  const p = new V3(x, groundH(x, z), z);
  Impacts.puff(p, Math.max(1, Math.round(2 * k)), 1.2 * k); Impacts.chip(p, Math.max(1, Math.round(2 * k)), ['#6b4a2b', '#4f7d32', '#7d5a36'], 4 * k, 0, 0, 0.16);
}
// the move under way, a tick on (dt s): its hit lands at its time; the dig scoops, goes under (Q2 A: r.under, nothing can
// hit it), tunnels (centipedeMove), pops up and lands its hit, its lift following the timeline's
function centStep(r, dt) {
  const M = r.mv, C = CENTIPEDE;
  M.t += dt;
  if (M.w === 'laser') { if (!M.hit && M.t >= C.laser.at) { M.hit = true; centLaser(r); } if (M.t >= C.laser.dur) centEnd(r); return; }
  if (M.w === 'crunch') { if (!M.hit && M.t >= C.crunch.at) { M.hit = true; centCrunch(r); } if (M.t >= C.crunch.dur) centEnd(r); return; }
  const D = MODEL_POSES.centipede.tl.DIG;
  if (M.ph === 'scoop') {
    M.pt = M.t;
    if (!M.puffs && M.pt >= 0.35) { M.puffs = 1; centDirt(r.pos.x, r.pos.z, 2); }
    if (M.pt >= 0.5) { M.pt = 0.5; M.ph = 'tunnel'; r.under = true; M.spot ||= centSpot(r); centNote(r, 'under'); }
  } else if (M.ph === 'pop') {
    M.pt += dt;
    if (M.puffs < 2 && M.pt >= 1.12) { M.puffs = 2; centDirt(r.pos.x, r.pos.z, 3); }
    if (!M.hit && M.pt >= D.hit) { M.hit = true; centDig(r); }
    if (M.pt >= D.dur) { r.lift = 0; centEnd(r); return; }
  }
  r.lift = tlLift(D, M.pt) * C.scale;
}
// where the dig comes up: where its target stands now (the moment it goes under), no further than dig.max, inside the meadow
function centSpot(r) {
  const f = r.ai.foe, b = f && (Game.mechs.includes(f) || Game.squad.includes(f)) && kickable(f) ? f : nearestFoe(r, true);
  if (!b) return { x: r.pos.x, z: r.pos.z };
  let dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z; const d = Math.hypot(dx, dz), K = CENTIPEDE.dig.max;
  if (d > K) { dx *= K / d; dz *= K / d; }
  let x = r.pos.x + dx, z = r.pos.z + dz; const o = Math.hypot(x, z), M = rimR() - 6; if (o > M) { x *= M / o; z *= M / o; }
  return { x, z };
}
// the dig's tunnel: under the ground straight to its spot at dig.speed m/s, a moving dirt trail over it, then it pops up.
// (Every other tick of a move it stands, so it walks as any robot does: this returns false)
function centipedeMove(r, dt) {
  if (!r.mv || r.state !== 'glitched') return false;
  centStep(r, dt);
  const M = r.mv; if (!M || M.ph !== 'tunnel') return false;
  const K = CENTIPEDE.dig, dx = M.spot.x - r.pos.x, dz = M.spot.z - r.pos.z, d = Math.hypot(dx, dz), step = K.speed * dt;
  if (d > 0.05) r.legHeading = r.torsoYaw = Math.atan2(-dx, -dz);
  if (d <= step) { r.pos.x = M.spot.x; r.pos.z = M.spot.z; M.went += d; M.ph = 'pop'; M.pt = MODEL_POSES.centipede.tl.DIG.keys[3][0]; r.under = false; centNote(r, 'pop'); }
  else { r.pos.x += dx / d * step; r.pos.z += dz / d * step; M.went += step; }
  r.speed = 0;
  M.trailT -= dt;
  if (M.trailT <= 0) { M.trailT = K.trail; M.trail++; centDirt(r.pos.x, r.pos.z, 1.6); if (M.trail % 4 === 1) { const k = loud(r.pos); if (k > 0) Sfx.dirt(k); } }
  r.pos.y = groundH(r.pos.x, r.pos.z) + r.lift;
  return true;
}
// each tick it walks (no move under way): it settles back to the ground. A move stops if it's powered down
function centipedeTick(r, dt) {
  if (r.mv && r.state !== 'glitched') { r.mv = null; r.under = false; }
  if (!r.mv) r.lift = approach(r.lift, 0, 14 * dt);
}
// LASER's hit: the first running mech or ground squadmate along its beams (its near edge within laser.reach of its front, and
// within laser.wide of the beam to the side), unless a tree or a rock is in front of it. Returns how many it hit
function centLaser(r) {
  const L = CENTIPEDE.laser, N = centNote(r, 'beam'), fx = -Math.sin(r.legHeading), fz = -Math.cos(r.legHeading), M = r.mv;
  let best = null, bt = Infinity, wall = Infinity;
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!kickable(b)) continue;
    const px = b.pos.x - r.pos.x, pz = b.pos.z - r.pos.z, along = px * fx + pz * fz, R = bodyR(b);
    if (along <= 0 || along - R > L.reach || Math.abs(px * fz - pz * fx) > R + L.wide) continue;
    if (along < bt) { bt = along; best = b; }
  }
  for (const o of obstacles) {
    const px = o.x - r.pos.x, pz = o.z - r.pos.z, along = px * fx + pz * fz;
    if (along > 0 && along - o.r < L.reach && Math.abs(px * fz - pz * fx) < o.r) wall = Math.min(wall, along - o.r);
  }
  if (best && wall < bt - bodyR(best)) best = null;
  if (best) {
    const R = bodyR(best), dealt = hurtMech(best, L.dmg * linkHit(r), 'laser'), kb = (best.fx?.push ?? 1) * L.push;   // (#123: × a satellite's link)
    best.push.x += fx * kb; best.push.z += fz * kb;
    Sparks.burst(best.pos.x - fx * R, r.pos.y + 1.6 * CENTIPEDE.scale, best.pos.z - fz * R, 22, SPARK_HOT, 9);
    N.hits.laser++; N.dealt = r3(N.dealt + dealt); if (M) M.len = Math.max(2, bt - R);
  } else { N.misses.laser++; if (M) M.len = Math.min(L.reach, wall); }
  N.last = { what: 'laser', hit: best ? [best.type ? best.id : 'p' + best.human?.idx] : [] };
  return best ? 1 : 0;
}
// CRUNCH's hit: every running mech or ground squadmate in its reach and arc. Returns how many it hit
function centCrunch(r) {
  const K = CENTIPEDE.crunch, N = centNote(r, 'bite'), hit = [];
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!kickable(b) || !inCrunch(r, b)) continue;
    const dealt = hurtMech(b, K.dmg * linkHit(r), 'crunch'), dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1, kb = (b.fx?.push ?? 1) * K.push;   // (#123: × a satellite's link)
    b.push.x += dx / d * kb; b.push.z += dz / d * kb;
    Sparks.burst(b.pos.x - dx / d * bodyR(b), r.pos.y + 2 * CENTIPEDE.scale, b.pos.z - dz / d * bodyR(b), 24, SPARK_HOT, 10);
    N.dealt = r3(N.dealt + dealt); hit.push(b.type ? b.id : 'p' + b.human?.idx);
  }
  if (hit.length) N.hits.crunch += hit.length; else N.misses.crunch++;
  N.last = { what: 'crunch', hit };
  const k = loud(r.pos); if (k > 0 && hit.length) Sfx.whack(k);
  return hit.length;
}
// DIG's hit, as it pops up: every running mech or ground squadmate within dig.reach of where it came up (to the body's edge)
// whose feet are under dig.feet (a mech in a jump is clear). Returns how many it hit
function centDig(r) {
  const K = CENTIPEDE.dig, N = centNote(r, 'spin'), hit = [];
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!kickable(b) || Axes.feet(b) >= K.feet) continue;
    const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz);
    if (d - bodyR(b) > K.reach) continue;
    const dealt = hurtMech(b, K.dmg * linkHit(r), 'dig'), kb = (b.fx?.push ?? 1) * K.push, u = d || 1;   // (#123: × a satellite's link)
    b.push.x += (d ? dx / u : -Math.sin(r.legHeading)) * kb; b.push.z += (d ? dz / u : -Math.cos(r.legHeading)) * kb;
    Sparks.burst(b.pos.x, r.pos.y + 1.5, b.pos.z, 26, SPARK_HOT, 10);
    N.dealt = r3(N.dealt + dealt); hit.push(b.type ? b.id : 'p' + b.human?.idx);
  }
  if (hit.length) N.hits.dig += hit.length; else N.misses.dig++;
  N.last = { what: 'dig', hit };
  const k = loud(r.pos); if (k > 0) Sfx.whack(k);
  return hit.length;
}
function centipedeAI(r, dt) {
  const ai = r.ai, inp = r.input, C = CENTIPEDE;
  inp.boost = false; inp.aimYaw = r.legHeading;
  ai.t = (ai.t ?? 0) - dt; ai.laserT = (ai.laserT ?? 1.5) - dt; ai.crunchT = (ai.crunchT ?? 0) - dt; ai.digT = (ai.digT ?? 3) - dt;
  if (r.mv) { inp.throttle = inp.turn = 0; return; }       // a move under way runs on its own clock (centStep)
  if (ai.mode === 'windup') {
    inp.throttle = inp.turn = 0;                         // committed: it doesn't turn as it winds up, so stepping aside dodges
    if (ai.t <= 0) centStart(r, ai.w);
    return;
  }
  if (ai.mode === 'recover') { inp.throttle = inp.turn = 0; if (ai.t > 0) return; ai.mode = 'stalk'; }
  const tgt = nearestFoe(r, true);
  if (!engaged(r, tgt)) { roam(r, dt, 0.5); return; }
  ai.mode = 'stalk';
  const dx = tgt.pos.x - r.pos.x, dz = tgt.pos.z - r.pos.z, dist = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - r.legHeading));
  const laserIn = dist >= C.laser.min && dist - bodyR(tgt) <= C.laser.reach;
  steer(r, tgt.pos.x, tgt.pos.z, 1);
  if (dist < crunchReach(r, tgt) - 0.6) inp.throttle = 0;   // close enough: it only turns (slowly) to face its target
  if (ai.crunchT <= 0 && inCrunch(r, tgt, 0.7)) centWindup(r, 'crunch', tgt);
  else if (ai.digT <= 0 && dist >= C.dig.min && dist <= C.dig.max && (!laserIn || ai.laserT > 0)) centWindup(r, 'dig', tgt);
  else if (ai.laserT <= 0 && laserIn && off <= C.laser.aim) centWindup(r, 'laser', tgt);
}
// its look, on its model or the one built in code (the same joints): its walk (a tail wave, a leg ripple, a head bob); each
// wind-up its move's ready pose (LASER: it rears back; CRUNCH: the saw drawn back, buzzing, its mandibles open; DIG: it
// scoops at the ground), reached by 80% of it; each move its timeline (CRUNCH with the mandibles' bite and the saw's buzz,
// DIG's scoop till it's under); down, it curls up (CURL UP) and sinks a little. Its beams while LASER fires; its body hidden
// deep underground, its HUD bar and ❗ kept at the ground over it (over the dirt trail)
const CENT_FX = { saw: (t) => 10 + 25 * Math.sin(t * 45), scoop: (t) => 60 + 30 * Math.sin(t * 30) };
function centReady(w) {
  const T = MODEL_POSES.centipede.tl;
  if (w === 'laser') return { ...tlAt(T.LASER, 0.1), CE_Neck_1: [-15, 0, 0] };
  if (w === 'crunch') { const p = tlAt(T.CRUNCH, 0.15), b = 35; return { ...p, CE_Mandible_L: [12, -b, 0], CE_Mandible_R: [12, b, 0] }; }
  return tlAt(T.DIG, 0.3);
}
function centBite(p, t) {
  const B = MODEL_POSES.centipede.bite; let y = B[B.length - 1][1];
  for (let i = 1; i < B.length; i++) if (t <= B[i][0]) { const [t0, a] = B[i - 1], [t1, b] = B[i]; y = a + (b - a) * (t - t0) / (t1 - t0); break; }
  const L = p.CE_Mandible_L, R = p.CE_Mandible_R;
  return { ...p, CE_Mandible_L: [L[0], y, L[2]], CE_Mandible_R: [R[0], -y, R[2]] };
}
function centipedePose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair', P = MODEL_POSES.centipede, T = P.tl, ai = r.ai, C = CENTIPEDE, M = r.state === 'glitched' ? r.mv : null;
  const wr = (p, n, x) => ({ ...p, [n]: [x, p[n][1], p[n][2]] });
  let tgt, k = 10;
  if (down) { tgt = P.curl; k = 6; }
  else if (M) {
    k = 30;
    if (M.w === 'laser') tgt = tlAt(T.LASER, M.t);
    else if (M.w === 'crunch') tgt = wr(centBite(tlAt(T.CRUNCH, M.t), M.t), 'CE_Wrist_R', CENT_FX.saw(M.t));
    else { tgt = tlAt(T.DIG, M.pt); if (M.pt < 0.5) tgt = wr(tgt, 'CE_Wrist_L', CENT_FX.scoop(M.pt)); }
  } else if (mode === 'windup' && C[ai.w]) {
    tgt = pmix(P.stance, centReady(ai.w), Math.min(1, clamp(1 - ai.t / C[ai.w].windup, 0, 1) / 0.8)); k = 14;
    if (ai.w === 'crunch') tgt = wr(tgt, 'CE_Wrist_R', CENT_FX.saw(r.t)); else if (ai.w === 'dig') tgt = wr(tgt, 'CE_Wrist_L', CENT_FX.scoop(r.t));
  } else tgt = modelGait(r, P);
  modelPose(md, tgt, k, dt);
  // LASER's beams: from each lens straight ahead, growing to full length in 0.06 s, flickering in width
  const B = md.beams, on = !!(M && M.w === 'laser' && M.t >= C.laser.beam[0] && M.t <= C.laser.beam[1]);
  if (B) {
    B[0].visible = B[1].visible = on;
    if (on) {
      md.root.updateMatrixWorld(true);
      const len = (M.hit ? M.len : C.laser.reach) * clamp((M.t - C.laser.beam[0]) / 0.06, 0, 1);
      for (let i = 0; i < 2; i++) {
        const p = md.lenses[i].getWorldPosition(new V3()); md.root.worldToLocal(p);
        const w = C.laser.r * C.scale * (1 + 0.35 * Math.sin(r.t * 70 + i * 2));
        B[i].position.copy(p); B[i].scale.set(w, w, Math.max(0.1, len + p.z));
      }
    }
  }
  md.body.visible = r.lift > -2.2 * C.scale;
  const up = Math.max(0, -r.lift);
  md.back.position.y = md.fill.position.y = md.barY + up; md.iconY = md.iconY0 + up;
  md.body.position.y = damp(md.body.position.y, down ? -0.25 * C.scale : 0, 6, dt);
}

// ---------------------------------------------------------------------------
// #355 Razor (one of the boys' drawings: its three moves). Glitched, it stalks its target on its blade legs, turning slowly
// (RAZOR.legTurn). It picks a move by how far off its target is: SMASH within its reach and arc, STOMP within stomp.max (its
// shockwave rings out to stomp.reach), SHOOT from shoot.min off while it faces its target. Each starts with a wind-up
// (razorWindup: it stops and won't turn, the ❗, its armour pulsing red and its saws spinning faster), then lands at the end
// of it (the stomp's ring then runs on its own clock in razorTick). r.rz counts it all for the hooks: stomps, shots (rounds
// fired), smashes, hits and misses by move (stomp: bodies its ring hit, and stomps that hit nothing), cleared (bodies a jump
// carried over the ring), launched (players a smash threw up), dealt, last { what, hit }, log (the last 24 { what, t })
// ---------------------------------------------------------------------------
const razorNote0 = () => ({ stomps: 0, shots: 0, smashes: 0, hits: { stomp: 0, smash: 0 }, misses: { stomp: 0, smash: 0 }, cleared: 0, launched: 0, dealt: 0, last: null, log: [] });
function razorNote(r, what) {
  const N = r.rz ||= razorNote0();
  if (what) { N.log.push({ what, t: r3(r.t) }); if (N.log.length > 24) N.log.shift(); }
  return N;
}
const smashReach = (r, b) => r.spec.radius + bodyR(b) + RAZOR.smash.reach;
function inSmash(r, b, k = 1) {
  const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z;
  return Math.hypot(dx, dz) <= smashReach(r, b) && Math.abs(wrapAngle(Math.atan2(-dx, -dz) - r.legHeading)) <= RAZOR.smash.arc * k;
}
// the wind-up before move w ('stomp' | 'shoot' | 'smash') at tgt: it stops, and doesn't turn till the move lands
function razorWindup(r, w, tgt) {
  const ai = r.ai; ai.mode = 'windup'; ai.w = w; ai.t = RAZOR[w].windup; ai.foe = tgt || null;
  r.input.throttle = r.input.turn = 0;
  razorNote(r, 'ready ' + w);
  const k = loud(r.pos); if (k > 0) Sfx.snort(k);
}
// STOMP lands: its front blades slam down and the shockwave starts ringing out (razorRing, each tick, as it grows)
function razorStomp(r) {
  const K = RAZOR.stomp, N = razorNote(r, 'stomp'); N.stomps++;
  r.stompT = K.reach / K.speed; r.ring = { done: new Set(), hit: [] };
  for (let a = 0; a < 8; a++) Impacts.puff(new V3(r.pos.x - Math.sin(a) * 4, groundH(r.pos.x, r.pos.z), r.pos.z - Math.cos(a) * 4), 2, 2);
  const k = loud(r.pos); if (k > 0) { Sfx.whack(k); Sfx.noise(0.5, 0.25 * k, 500, 0, 0.6); }
}
// the shockwave, a tick on: its edge is stompT's way out (stomp.speed m/s); each running mech or ground squadmate it reaches
// (to the body's edge) is hit once as it passes, unless its feet are over stomp.feet (a jump clears it). A body that comes in
// behind the ring (more than stomp.band m inside its edge) is past it. When it's out at stomp.reach it's done
function razorRing(r, dt) {
  const K = RAZOR.stomp, Rg = r.ring; if (!Rg) return;
  r.stompT = Math.max(0, r.stompT - dt);
  const R = K.reach - r.stompT * K.speed, N = razorNote(r);
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (Rg.done.has(b) || !kickable(b)) continue;
    const dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz), e = d - bodyR(b);
    if (e > R) continue;
    Rg.done.add(b);
    if (e < R - K.band - K.speed * dt) continue;          // already inside the ring as it began to count it: it passed
    if (Axes.feet(b) >= K.feet) { N.cleared++; razorNote(r, 'cleared'); continue; }
    const dealt = hurtMech(b, K.dmg * linkHit(r), 'rstomp'), kb = (b.fx?.push ?? 1) * K.push, u = d || 1;   // (#123: × a satellite's link)
    b.push.x += (d ? dx / u : -Math.sin(r.legHeading)) * kb; b.push.z += (d ? dz / u : -Math.cos(r.legHeading)) * kb;
    Sparks.burst(b.pos.x, b.pos.y + 1, b.pos.z, 22, SPARK_HOT, 9);
    N.dealt = r3(N.dealt + dealt); Rg.hit.push(b.type ? b.id : 'p' + b.human?.idx); N.hits.stomp++;
  }
  if (r.stompT <= 0) {
    if (!Rg.hit.length) N.misses.stomp++;
    N.last = { what: 'stomp', hit: Rg.hit }; r.ring = null;
  }
}
// SHOOT lands: each gun fires a round (ROBOT_HITS.rshot, shoot.dmg) from its muzzle at its target's middle (or straight ahead,
// level, with none). Returns the rounds fired
function razorShoot(r) {
  const K = RAZOR.shoot, N = razorNote(r, 'shoot'), md = r.model, f = r.ai.foe, h = r.legHeading;
  const b = f && (Game.mechs.includes(f) || Game.squad.includes(f)) && kickable(f) ? f : nearestFoe(r, true);
  md.root.updateMatrixWorld(true);
  let n = 0;
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, mz = md.muzzles?.[i];
    const from = mz ? mz.getWorldPosition(new V3()) : new V3(r.pos.x - Math.cos(h) * s * 3, r.pos.y + 8, r.pos.z + Math.sin(h) * s * 3);
    const to = b ? aimPoint(b) : new V3(from.x - Math.sin(h) * 50, from.y, from.z - Math.cos(h) * 50);
    Bullets.fire(from, to.sub(from).normalize(), r, 'rshot', K.dmg);
    Sparks.burst(from.x, from.y, from.z, 10, SPARK_HOT, 6); n++;
  }
  N.shots += n; N.last = { what: 'shoot', hit: [] };
  r.shootT = K.recoil;
  const k = loud(r.pos); if (k > 0) { Sfx.snipe(k); Sfx.snipe(k); }
  return n;
}
// a player's mech thrown up into the air by a SMASH: RAZOR.smash.launch m up (higher still if it was already rising), on
// the same hop a jump uses, so it lands as a jump does (#355: hurtMech, on the page whose mech it is)
function razorLaunch(m) {
  const H = RAZOR.smash.launch, g = UPGRADE.gravity;
  if (m.hop) { if (m.hop.y < H) m.hop.v = Math.max(m.hop.v, Math.sqrt(2 * g * (H - m.hop.y))); }
  else m.hop = { y: 0, v: Math.sqrt(2 * g * H), peak: 0 };
  m.hop.launched = true; m.launched = (m.launched || 0) + 1;
  Sparks.burst(m.pos.x, m.pos.y + 1, m.pos.z, 18, SPARK_HOT, 7);
}
// SMASH lands: every running mech or ground squadmate in its reach and arc takes smash.dmg and is pushed back; a player's mech
// is thrown up into the air too (razorLaunch, from hurtMech). Returns how many it hit
function razorSmash(r) {
  const K = RAZOR.smash, N = razorNote(r, 'smash'), hit = [];
  N.smashes++; r.smashT = K.swing;
  for (const b of [...Game.mechs, ...Game.squad]) {
    if (!kickable(b) || !inSmash(r, b)) continue;
    const up = !b.type ? b.launched || 0 : 0;
    const dealt = hurtMech(b, K.dmg * linkHit(r), 'rsmash'), dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1, kb = (b.fx?.push ?? 1) * K.push;   // (#123: × a satellite's link)
    b.push.x += dx / d * kb; b.push.z += dz / d * kb;
    if (!b.type && (b.launched || 0) > up) N.launched++;
    Sparks.burst(b.pos.x - dx / d * bodyR(b), r.pos.y + 2, b.pos.z - dz / d * bodyR(b), 26, SPARK_HOT, 10);
    N.dealt = r3(N.dealt + dealt); hit.push(b.type ? b.id : 'p' + b.human?.idx);
  }
  if (hit.length) N.hits.smash += hit.length; else N.misses.smash++;
  N.last = { what: 'smash', hit };
  const k = loud(r.pos); if (k > 0) { Sfx.swing(); Sfx.whack(k); }
  return hit.length;
}
function razorAI(r, dt) {
  const ai = r.ai, inp = r.input, K = RAZOR;
  inp.boost = false; inp.aimYaw = r.legHeading;
  ai.t = (ai.t ?? 0) - dt; ai.stompT = (ai.stompT ?? 2) - dt; ai.shootT = (ai.shootT ?? 1.5) - dt; ai.smashT = (ai.smashT ?? 0) - dt;
  if (ai.mode === 'windup') {
    inp.throttle = inp.turn = 0;                         // committed: it doesn't turn as it winds up, so stepping aside dodges
    if (ai.t > 0) return;
    if (ai.w === 'stomp') { razorStomp(r); ai.stompT = K.stomp.cool; ai.t = 0.8; }
    else if (ai.w === 'shoot') { razorShoot(r); ai.shootT = K.shoot.cool; ai.t = 0.6; }
    else { razorSmash(r); ai.smashT = K.smash.cool; ai.t = 0.7; }
    ai.mode = 'recover';
    return;
  }
  if (ai.mode === 'recover') { inp.throttle = inp.turn = 0; if (ai.t > 0) return; ai.mode = 'stalk'; }
  const tgt = nearestFoe(r, true);
  if (!engaged(r, tgt)) { roam(r, dt, 0.5); return; }
  ai.mode = 'stalk';
  const dx = tgt.pos.x - r.pos.x, dz = tgt.pos.z - r.pos.z, dist = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - r.legHeading));
  steer(r, tgt.pos.x, tgt.pos.z, 1);
  if (dist < smashReach(r, tgt) - 0.6) inp.throttle = 0;   // close enough: it only turns (slowly) to face its target
  if (ai.smashT <= 0 && inSmash(r, tgt, 0.7)) razorWindup(r, 'smash', tgt);
  else if (ai.stompT <= 0 && !r.ring && dist <= K.stomp.max) razorWindup(r, 'stomp', tgt);
  else if (ai.shootT <= 0 && dist >= K.shoot.min && off <= K.shoot.aim) razorWindup(r, 'shoot', tgt);
}
// each tick after it walks: it stays on the ground; its stomp's ring rings out; the shot's recoil and the smash's swing clocks
function razorTick(r, dt) {
  r.lift = Math.max(0, r.lift - 14 * dt);
  if (r.ring) { if (r.state === 'glitched') razorRing(r, dt); else { r.ring = null; r.stompT = 0; } }
  r.shootT = Math.max(0, (r.shootT || 0) - dt); r.smashT = Math.max(0, (r.smashT || 0) - dt);
}
// its look, on its model or the one built in code (the same joints): its walk (diagonal pairs of blade legs stepping, its
// arms swaying); each wind-up its move's ready pose (STOMP: its front blades raised, leaning back; SHOOT: both guns swung down
// to aim ahead; SMASH: both arms up over its head), reached by 80% of it; then the move's hit pose (STOMP: the blades slammed
// down; SHOOT: the guns kicking back; SMASH: the arms smashed down in front); down, its legs splay and it sinks, its arms
// drooping. Its saws always spin (faster through a wind-up, slowing to a stop when it's down); the stomp's ring on the ground
function razorPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair', P = MODEL_POSES.razor, ai = r.ai, K = RAZOR;
  let tgt, k = 10;
  if (down) { tgt = P.down; k = 6; }
  else if (mode === 'windup' && K[ai.w]) { tgt = pmix(P.stance, P.ready[ai.w], Math.min(1, clamp(1 - ai.t / K[ai.w].windup, 0, 1) / 0.8)); k = 14; }
  else if (r.smashT > 0) { tgt = pmix(P.ready.smash, P.hit.smash, Math.min(1, clamp(1 - r.smashT / K.smash.swing, 0, 1) * 1.6)); k = 40; }
  else if (r.shootT > 0) { tgt = pmix(P.hit.shoot, P.ready.shoot, clamp(1 - r.shootT / K.shoot.recoil, 0, 1)); k = 40; }
  else if (r.stompT > K.stomp.reach / K.stomp.speed - 0.4) { tgt = P.hit.stomp; k = 40; }
  else tgt = modelGait(r, P);
  modelPose(md, tgt, k, dt);
  const spin = down ? 0 : mode === 'windup' ? 26 : 12;
  md.sawSpin = damp(md.sawSpin ?? 12, spin, down ? 1.2 : 4, dt);
  if (md.saws) { const a = md.sawSpin * dt; if (md.saws[0]) md.saws[0].rotation.z += a; if (md.saws[1]) md.saws[1].rotation.x += a; if (md.saws[2]) md.saws[2].rotation.x -= a; }
  if (md.ring) {
    const on = r.stompT > 0 && !down, R = on ? Math.max(0.5, K.reach - r.stompT * K.speed) : 1;
    md.ring.visible = on;
    if (on) { md.ring.scale.set(R, 1, R); md.ring.material.opacity = 0.85 * clamp(r.stompT / 0.5, 0.2, 1); md.ring.rotation.y = -r.legHeading; }
  }
  md.body.position.y = damp(md.body.position.y, down ? -0.45 * K.scale : 0, 6, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.12 : 0, 6, dt);
}

// #122 The Knight's axes in flight. Each goes straight along the ground from where it was thrown (KNIGHT.axe.speed m/s,
// KNIGHT.axe.y m up, spinning) and hits the first running mech or ground squadmate it reaches whose feet are lower than
// KNIGHT.axe.h (a mech in a jump over it, or a Bouncer squadmate mid-hop, is clear; a flying squadmate is never hit). The
// segment it moved this tick is tested, so a fast axe can't skip a body. A tree or a rock stops it; after KNIGHT.axe.range m
// it drops. Not an obstacle and not a robot: nothing aims at it and nothing walks round it. It ends: 'hit' | 'tree' | 'far'
// | 'gone' (cleared: a new wave) (done keeps the last 12 for the hooks)
const Axes = {
  list: [], nextId: 1, done: [],
  throw(r, h) {
    const K = KNIGHT.axe, dx = -Math.sin(h), dz = -Math.cos(h), off = r.spec.radius + 1.2;
    const x = r.pos.x + dx * off, z = r.pos.z + dz * off;
    const a = { id: this.nextId++, by: r.id, dx, dz, x, z, y: groundH(x, z) + K.y, went: 0, spin: 0, md: null, k: linkHit(r) };   // (#123: k: × a satellite's link as it left the hand)
    a.md = buildAxe(ROBOT_TYPES.knight.paint); scene.add(a.md);
    Two.shot('axe', r.pos, new V3(dx, 0, dz), r);
    this.list.push(a);
    return a;
  },
  // how high body b's feet are over the ground now (a mech in a jump; a squadmate mid-hop is out of reach)
  feet(b) { return b.type ? (b.air ? Infinity : b.lift || 0) : b.hop ? b.hop.y : 0; },
  end(a, how, b) {
    const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1);
    if (a.md) { scene.remove(a.md); a.md.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); a.md = null; }
    this.done.push({ id: a.id, by: a.by, how, went: r3(a.went), hit: b ? (b.type ? b.id : 'p' + b.human?.idx) : null }); if (this.done.length > 12) this.done.shift();
    if (how !== 'gone') Sparks.burst(a.x, a.y, a.z, how === 'hit' ? 26 : 12, SPARK_HOT, how === 'hit' ? 9 : 5);
  },
  tick(dt) {
    const K = KNIGHT.axe;
    for (const a of [...this.list]) {
      const step = K.speed * dt, x1 = a.x + a.dx * step, z1 = a.z + a.dz * step;
      // the first body along this tick's segment (nearest the start), its feet under the axe's top
      let best = null, bt = Infinity;
      for (const b of a.ghost ? [] : [...Game.mechs, ...Game.squad]) {
        if (!kickable(b) || this.feet(b) >= K.h) continue;
        const px = b.pos.x - a.x, pz = b.pos.z - a.z, t = clamp(px * a.dx + pz * a.dz, 0, step), qx = a.x + a.dx * t - b.pos.x, qz = a.z + a.dz * t - b.pos.z;
        if (Math.hypot(qx, qz) <= bodyR(b) + K.r && t < bt) { bt = t; best = b; }
      }
      a.x = x1; a.z = z1; a.went += step; a.spin += dt * 16;
      a.y = groundH(a.x, a.z) + K.y;
      if (best) {
        const dealt = hurtMech(best, K.dmg * a.k, 'axe'), kb = (best.fx?.push ?? 1) * K.push;
        best.push.x += a.dx * kb; best.push.z += a.dz * kb;
        const r = Game.robots.find((q) => q.id === a.by); if (r) { const N = knightNote(r, 'axeHit'); N.dealt = r3(N.dealt + dealt); }
        if (!Game.manual) Sfx.whack(1);
        this.end(a, 'hit', best); continue;
      }
      if (obstacles.some((o) => Math.hypot(o.x - a.x, o.z - a.z) < o.r + K.r)) { this.end(a, 'tree'); continue; }
      if (a.went >= K.range || Math.hypot(a.x, a.z) > rimR()) this.end(a, 'far');
    }
  },
  clear() { for (const a of [...this.list]) this.end(a, 'gone'); },
  sync() {
    for (const a of this.list) {
      if (!a.md) continue;
      // flat, its handle across the throw, spinning end over end round its middle
      a.md.position.set(a.x, a.y, a.z);
      a.md.rotation.set(0, Math.atan2(a.dx, a.dz), 0); a.md.rotateX(a.spin); a.md.translateY(-0.9);
    }
  },
  // (up: its height over the ground; top: how high its top is, which a body's feet must clear)
  state(a) { return { id: a.id, by: a.by, x: r3(a.x), z: r3(a.z), y: r3(a.y), up: r3(a.y - groundH(a.x, a.z)), dir: [r3(a.dx), r3(a.dz)], went: r3(a.went), top: KNIGHT.axe.h }; },
};
// P3-1 for the Knight: the wave's board (fixPlan) with KNIGHT.board.math more math wires (at most the WIRE_COLORS) and
// KNIGHT.board.puzzles more puzzle cards (puzzleTypes deals each type once: 2 at most, a 🧲 board 3), the target time grown
// with the slots. Wave 0 (a Knight dropped in by hand) gets its first boss wave's board. of: the wave's own board's counts
// (#141: per boss `type`: its own cfg.board, and wave 0 gets that boss's first boss wave's board: the Centipede's is wave 10)
function bossPlan(wave, how, type = 'knight') {
  const T = ROBOT_TYPES[type]?.boss ? ROBOT_TYPES[type] : ROBOT_TYPES.knight, K = T.cfg.board, em = how === 'em';
  const w = Math.max(Math.floor(Number(wave) || 0), Waves.firstOf(type) ?? BOSS_WAVE.every), P = fixPlan(w, how);
  const math = Math.min(WIRE_COLORS.length, P.math + K.math), n = Math.min(em ? 3 : 2, P.puzzles.length + K.puzzles);
  const puzzles = puzzleTypes(n, false, em), slots = math + puzzles.length;
  return { ...P, math, puzzles, slots, target: Math.round(P.target * slots / P.slots), boss: true, of: { math: P.math, puzzles: P.puzzles.length, slots: P.slots, target: P.target } };
}
// Q10 A: fixed, the Knight gives its rare part (into the bag, on the 🏆 wall) and the Knight trophy (latched), and doesn't
// join the squad: it vanishes in a column of gold sparks. It counts as fixed (the wave's 🔧, its ⭐, and a fast repair's 🌟).
// Bosses.won keeps each for the hooks
const Bosses = { won: [] };
// #195: where boss r was won, for its trophy and its Bosses.won entry. In the waves: { wave } (0 for a Knight dropped in by
// hand). In the endless world, which has no waves: { world: true, level, dist }, level = the world level it came out at
// (r.wlevel, what its toughness was set by; a ring champion's is its ring's) and dist = how far from the start it was fixed,
// in whole metres (where it stood at the fix). Left out (a hook latching a trophy with no robot): where player 1 is
function bossWhere(r) {
  if (!Game.world) return { wave: Game.wave };
  const p = r?.pos || Game.humans[0]?.mech?.pos || { x: 0, z: 0 };
  return { world: true, level: r?.wlevel || World.level(p.x, p.z), dist: Math.round(Math.hypot(p.x, p.z)) };
}
function bossFixed(h, r) {
  const T = ROBOT_TYPES[r.type], fast = fastRepair(r.wires); if (fast) Game.waveStats.fast++;
  const part = T.rare;
  Game.bag[part] = (Game.bag[part] || 0) + 1; Garage.collect(part, r.type);
  (updateHud.partPop ||= []).push(part);                // its +1 ⚔️ drops out of the 🔩 count
  const trophy = Garage.latchBoss(r.type, r);
  Bosses.won.push({ id: r.id, type: r.type, ...bossWhere(r), fast, by: h.idx, part, trophy });   // (#195: the world's level and distance, not wave 0)
  for (let y = 0; y < 12; y += 1.5) Sparks.burst(r.pos.x, r.pos.y + y, r.pos.z, 16, SPARK_GLINT, 5);
  Impacts.flash(new V3(r.pos.x, r.pos.y + 5, r.pos.z), 6);
  removeRobot(r);
  if (!Game.manual) { Sfx.fixed(); Sfx.cleared(); }
  if (h.idx === 0) FixUI.close();
  Game.waveStats.fixed++; Waves.check();
}

// ---------------------------------------------------------------------------
// #123 The satellite (Q11). Glitched, it never attacks: it floats SATELLITE.alt m up over the robots it boosts (the boss if one
// is up, else the middle of the glitched robots nearest it), hanging back at least SATELLITE.keep m from the nearest player, and
// Satellites links them. Beaten, it drops out of the sky onto a wing, to be fixed or taken apart like any robot. Fixed, it
// follows in its squad slot (allyAI) at SATELLITE.allyAlt m and links its squadmates.
// ---------------------------------------------------------------------------
function satelliteAI(r, dt) {
  const S = SATELLITE, inp = r.input, ai = r.ai;
  inp.boost = false; inp.aimYaw = r.legHeading;
  let mine = Game.robots.filter((q) => q.state === 'glitched' && !ROBOT_TYPES[q.type].high);
  if (Game.world && r.wkey) { const own = mine.filter((q) => q.wkey === r.wkey); if (own.length) mine = own; }   // (#167 slice 2: a world satellite stays with its own group)
  let at = mine.find((q) => ROBOT_TYPES[q.type].boss) || null;
  if (!at && mine.length) at = mine.reduce((b, q) => (flatDist(q, r) < flatDist(b, r) ? q : b));
  if (!at) { ai.mode = 'roam'; ai.at = null; roam(r, dt, 0.5); return; }
  let ax = at.pos.x, az = at.pos.z;
  if (!ROBOT_TYPES[at.type].boss) {                       // over the middle of that one's group (within link range of it)
    const g = mine.filter((q) => flatDist(q, at) < S.link.range);
    ax = g.reduce((a, q) => a + q.pos.x, 0) / g.length; az = g.reduce((a, q) => a + q.pos.z, 0) / g.length;
  }
  const p = nearestPlayer(r);
  if (p) {                                                // hung back: never nearer the player than keep
    let ux = ax - p.pos.x, uz = az - p.pos.z, d = Math.hypot(ux, uz);
    if (d < S.keep) {
      if (d < 0.5) { ux = r.pos.x - p.pos.x; uz = r.pos.z - p.pos.z; d = Math.hypot(ux, uz) || 1; }
      ax = p.pos.x + ux / d * S.keep; az = p.pos.z + uz / d * S.keep;
    }
  }
  ai.mode = 'hover'; ai.at = at.id;
  steer(r, ax, az, 1, 6);
}
// each tick after it moves: it holds its height (bobbing a little), lower as a squadmate; beaten, it drops onto a wing
function satelliteTick(r, dt) {
  if (r.state === 'down') { r.lift = Math.max(1.7, r.lift - 8 * dt); return; }
  r.lift = damp(r.lift, (r.state === 'ally' ? SATELLITE.allyAlt : SATELLITE.alt) + Math.sin(r.t * 1.3 + r.id) * 0.3, 1.2, dt);
}
// its look: it rocks gently and leans into its drift, its wings turning slowly on their struts; down, it lies tipped on a wing
function satellitePose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.35 : Math.sin(r.t * 0.9 + r.id) * 0.06, 4, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.12 : -clamp(r.speed / r.spec.topSpeed, -1, 1) * 0.12, 4, dt);
  for (const w of md.wings) w.rotation.x = damp(w.rotation.x, down ? 0 : Math.sin(r.t * 0.5) * 0.25, 3, dt);
}
// The links (Satellites.tick, every tick, before anything else hits): each running satellite links up to SATELLITE.link.max
// robots within its range (flatDist, nearest first, a boss first of all): a glitched one its glitched robots, a squadmate one
// its running squadmates. A robot takes one link (the first satellite's). r.linkBy = the satellite's id (null: unlinked).
// linkHit(r): × what r's hits do (a linked robot's or squadmate's); linkTake(r): × what a hit on r does (its shield)
const linkRange = (r) => (r.state === 'ally' ? SATELLITE.link.range * (1 + SQUAD_UP.link * jobLv(r)) : SATELLITE.link.range);
const linkHit = (r) => (r?.linkBy ? SATELLITE.link.dmg : 1);
const linkTake = (r) => (r?.linkBy ? SATELLITE.link.take : 1);
const Satellites = {
  links: [], beams: [], bubbles: [], looks: null,
  tick() {
    for (const r of Game.robots) r.linkBy = null;
    this.links.length = 0;
    for (const s of Game.robots) {
      if (!ROBOT_TYPES[s.type].high) continue;
      const ally = s.state === 'ally', R = linkRange(s);
      if (!ally && s.state !== 'glitched') { s.linked = []; continue; }
      const boss = (q) => (ROBOT_TYPES[q.type].boss ? 1 : 0);
      const L = Game.robots.filter((q) => q !== s && !q.linkBy && !ROBOT_TYPES[q.type].high && (ally ? q.state === 'ally' && Game.squad.includes(q) : q.state === 'glitched') && flatDist(q, s) <= R)
        .sort((a, b) => boss(b) - boss(a) || flatDist(a, s) - flatDist(b, s)).slice(0, SATELLITE.link.max);
      for (const q of L) { q.linkBy = s.id; this.links.push({ s, q, ally }); }
      s.linked = L.map((q) => q.id);
    }
  },
  init() {
    const beam = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); beam.translate(0, 0.5, 0);   // a unit tube from y = 0 to 1
    const look = (core, glow) => ({
      core: new THREE.MeshBasicMaterial({ color: new THREE.Color(...core), toneMapped: false }),
      sheath: new THREE.MeshBasicMaterial({ color: new THREE.Color(...glow), toneMapped: false, transparent: true, opacity: 0.4, depthWrite: false }),
      bubble: new THREE.MeshBasicMaterial({ color: new THREE.Color(...glow), toneMapped: false, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }),
    });
    // glitched: a hot magenta; a squadmate's: the squad's cyan
    this.looks = { foe: look([3.4, 1.2, 3.0], [1.9, 0.12, 1.5]), ally: look([1.6, 3.4, 3.4], [0.2, 1.4, 1.8]) };
    this.geo = { beam, bubble: new THREE.SphereGeometry(1, 20, 14) };
  },
  // the beams and the shield bubbles drawn where the links are now (pooled: never parented to a robot's model)
  sync() {
    if (!this.looks) this.init();
    const a = new V3(), b = new V3(), d = new V3(), pulse = 0.5 + 0.5 * Math.sin(Game.ticks * 0.25);
    this.links.forEach((L, i) => {
      const B = this.beams[i] || (this.beams[i] = (() => { const g = new THREE.Group(), c = new THREE.Mesh(this.geo.beam), sh = new THREE.Mesh(this.geo.beam); c.scale.set(0.07, 1, 0.07); g.add(c, sh); scene.add(g); return { g, c, sh }; })());
      const U = this.bubbles[i] || (this.bubbles[i] = (() => { const m = new THREE.Mesh(this.geo.bubble); m.renderOrder = 4; scene.add(m); return m; })());
      const K = this.looks[L.ally ? 'ally' : 'foe'], T = ROBOT_TYPES[L.q.type], S = ROBOT_TYPES[L.s.type];
      B.c.material = K.core; B.sh.material = K.sheath; U.material = K.bubble;
      a.set(L.s.pos.x, L.s.pos.y + S.beamY, L.s.pos.z); b.set(L.q.pos.x, L.q.pos.y + T.hitY, L.q.pos.z);
      d.subVectors(b, a); const len = d.length();
      B.g.visible = true; B.g.position.copy(a); B.g.quaternion.setFromUnitVectors(UP, d.normalize()); B.g.scale.set(1, len, 1);
      const w = 0.16 + 0.06 * pulse; B.sh.scale.set(w, 1, w);
      U.visible = true; U.position.copy(b); U.scale.setScalar(T.hitR * 1.25 + 0.15 * pulse);
    });
    for (let i = this.links.length; i < this.beams.length; i++) { this.beams[i].g.visible = false; this.bubbles[i].visible = false; }
  },
  // for the hooks: every link now ({ sat, to, type, ally })
  state() { return this.links.map((L) => ({ sat: L.s.id, to: L.q.id, type: L.q.type, ally: L.ally })); },
};

// how: 'em' when electromagnetic shock shut it down (its health is left as it was); otherwise it was
// beaten to 0. Either way how it was beaten sets the faults its Quick Fix has to deal with.
function powerDown(r, how) {
  r.state = 'down'; r.downT = ROBOT_TYPES[r.type].downTime ?? ROBOT.downTime; r.downs++; r.ai.mode = 'off'; r.ai.aimT = 0;   // (#122: a Knight's longer)
  r.beatenBy = how === 'em' ? 'em' : r.lastHitBy ?? null;
  dealBoard(r, how === 'em');
  r.shock = 0;
  r.input.throttle = r.input.turn = 0; r.input.boost = false;
  r.dash = null;                                         // #120: beaten mid-dash: it stops where it is
  // beaten mid-hop: it drops out of the air
  if (r.air) { r.lift = Math.max(0, r.pos.y - groundH(r.pos.x, r.pos.z)); r.air = null; }
  // the first time it's beaten it drops a repair kit; a drone swarm drops one between
  // them, when the last of its drones is beaten for the first time
  if (r.downs === 1) {
    const sw = Game.swarms[r.swarm];
    if (!sw) { if (!ROBOT_TYPES[r.type].noKit) Kits.drop(r); }   // (#120: a minion drops none)
    else if (!sw.kit && Game.robots.every((q) => q.swarm !== r.swarm || q.downs > 0)) { sw.kit = true; Kits.drop(r); }
  }
  const k = loud(r.pos);
  if (how === 'em') { Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 50, SPARK_ZAP, 9); if (k > 0) Sfx.emDown(k); }
  else { Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 40, SPARK_HOT, 10); if (k > 0) Sfx.powerDown(k); }
}
// a downed robot's faults and its board (#167 slice 7: dealt afresh for a robot the friend's page handed over)
function dealBoard(r, em) {
  r.faults = faultsOf(r, em);
  // P3-1: from wave 1 the wave sets the board (fixPlan): its math wires, none burnt (a burnt wire is 🔥's charred
  // segment instead); the puzzles are dealt when the fix first opens. Wave 0 keeps the fault-driven board.
  // (#122: a Knight's board is bigger, bossPlan: from any wave, wave 0 too)
  const fw = fixWave(), P = ROBOT_TYPES[r.type].boss ? bossPlan(fw, r.beatenBy, r.type) : fw >= 1 ? fixPlan(fw, r.beatenBy) : null;   // (#141: the boss's own)
  // #193: in the endless world a roaming robot's facts follow the level it came out at (World.band); the board stays wave 1's
  const band = P && Game.world && !ROBOT_TYPES[r.type].boss ? World.band(r.wlevel || World.level(r.pos.x, r.pos.z)) : P?.band;
  r.board = P && { wave: fw, band, math: P.math, n: P.puzzles.length, target: P.target, burnt: r.faults.burnt, em: r.beatenBy === 'em', sizes: { ...P.sizes }, puzzles: null, boss: !!P.boss };
  r.wires = P ? makeWires(P.math, 0) : makeWires(r.faults.wires, r.faults.burnt);
}
// The faults a downed robot leaves, from how it was beaten (FAULTS): wires to connect and burnt plugs
function faultsOf(r, em) {
  let wear = 0;
  for (const [w, d] of Object.entries(r.harm)) wear += d * (FAULTS.weight[w] ?? 1) / r.maxHealth;
  if (em) wear *= FAULTS.em;
  const wires = clamp(1 + Math.round(wear * 2), 1, WIRE_COLORS.length);
  const burnt = Math.min(wires, wear >= FAULTS.burnt[1] ? 2 : wear >= FAULTS.burnt[0] ? 1 : 0);
  return { wires, burnt, wear: Math.round(wear * 1000) / 1000, by: r.beatenBy, health: r.health };
}
// ---- P3-1: the fix ramp. The board a robot beaten by `how` (a weapon, or 'em' for a 🧲 shutdown) with `burnt`
// burnt wires gets in wave `wave`: its band, math wires, puzzle types (in slot order), slot count and target time.
// Pure: it reads which puzzle this child saw least recently and changes nothing. Wave 0 has no ramp (null counts:
// the board is the fault-driven one of before).
function fixPlan(wave, how, burnt = 0) {
  wave = Math.floor(Number(wave) || 0);
  if (wave < 1) return { band: null, math: null, puzzles: [], slots: null, target: null, sizes: null, wave: 0 };
  const B = PACE.filter((b) => wave >= b.from).pop();
  let math = B.math, n = B.puzzles;
  if (how === 'em') { if (n >= 2) n--; else math--; }   // a 🧲 shutdown: one slot fewer
  math = Math.max(1, math); n = Math.max(1, n);
  const puzzles = puzzleTypes(n, burnt > 0, how === 'em');
  return { band: B.band, math, puzzles, slots: math + puzzles.length, target: B.target, sizes: { ...B.sizes }, wave };
}
// when each puzzle type was last seen, for whoever is playing (kept in their record; Guest's lasts while Guest
// plays); with nobody picked (manual checks), for this page. seq orders them: a board dealt in the same ms still counts.
const Puzzles = { loose: { seq: 0, seen: {} } };
const puzzleSeen = () => (Facts.rec ? (Facts.rec.puzzles ||= { seq: 0, seen: {} }) : Puzzles.loose);
// the n puzzle types for a board, least recently seen first (never seen = first); a tie goes to 🔥 if wires burnt,
// else 🔍. No type twice. A 🧲 board's (em) first slot is 🧠, and its other slots follow the same rule over 🔥 and 🔍
// (with today's PACE every 🧲 board has one puzzle, so that is 🧠 alone).
function puzzleTypes(n, burnt, em = false) {
  const S = puzzleSeen().seen, first = burnt ? 'break' : 'part';
  const lru = ['break', 'part'].sort((x, y) => (S[x] ?? -1) - (S[y] ?? -1) || (x === first ? -1 : y === first ? 1 : 0));
  return (em ? ['chain', ...lru] : lru).slice(0, n);
}
// #48: the first-time hints, by puzzle type: { type: when its hint played }. In the child's record (added with ||=, so
// valid() and v are untouched); Guest's and nobody's last for this page only (a reload is a new session).
Puzzles.guestHints = {}; Puzzles.looseHints = {};
const puzzleHints = (write = false) => (Facts.child?.guest ? Puzzles.guestHints : Facts.rec ? (write ? (Facts.rec.hints ||= {}) : Facts.rec.hints || {}) : Puzzles.looseHints);   // a read never adds the key
// deal a board's puzzles, the first time its fix opens (so a robot taken apart instead never counts as seen)
function dealPuzzles(r) {
  const B = r.board; if (!B || B.puzzles) return;
  const S = puzzleSeen(), Z = B.sizes || {};
  B.puzzles = puzzleTypes(B.n, B.burnt > 0, !!B.em).map((type) => {
    S.seen[type] = ++S.seq;
    if (type === 'break') {
      const n = Z.break || PUZZLES.break.segs, choices = Array.from({ length: n }, (_, i) => i);
      return { type, size: n, choices, answer: Math.floor(Math.random() * n), cut: B.burnt > 0 ? 'charred' : 'loose', done: false, wrong: 0, hinted: false };
    }
    if (type === 'chain') {
      // 🧠: the three tiles of the chain (and the 🛡️ decoy at size 4), shuffled, never already in order
      const tiles = (Z.chain || PUZZLES.chain.tiles) > CHAIN.order.length ? [...CHAIN.order, CHAIN.decoy] : CHAIN.order.slice();
      let choices = shuffle(tiles.slice());
      for (let t = 0; t < 10 && CHAIN.order.every((id, i) => choices[i] === id); t++) choices = shuffle(choices);
      return { type, size: choices.length, choices, answer: CHAIN.order.slice(), step: 0, done: false, wrong: 0, hinted: false };
    }
    // 🔍: the right part is the first of the symptom's parts the robot has; the other tiles are its other parts
    // (not the symptom's fallback part while there are enough others, so only one tile reads as right). A robot with
    // too few parts for the size (a drone has 3; wave 5 asks 4) gets a part it doesn't have, never one of the symptom's.
    const sym = symptomOf(r.beatenBy), want = SYMPTOMS[sym].parts, answer = want.find((id) => r.parts.includes(id)) || r.parts[0];
    const size = Z.part || PUZZLES.part.tiles;
    let rest = r.parts.filter((id) => id !== answer);
    const clear = rest.filter((id) => !want.includes(id));
    if (clear.length >= size - 1) rest = clear;
    rest = shuffle(rest.slice()).slice(0, size - 1);
    if (rest.length < size - 1) rest.push(...shuffle(Object.keys(PARTS).filter((id) => PARTS[id].fixes && !want.includes(id) && !r.parts.includes(id))).slice(0, size - 1 - rest.length));
    const choices = shuffle([answer, ...rest]);
    return { type, size: choices.length, symptom: sym, choices, answer, done: false, wrong: 0, hinted: false };
  });
  Facts.save();
}
// every slot on the board is done: every wire in, and (from wave 1) every puzzle solved
const boardDone = (r) => r.wires.link.every((p) => p >= 0) && (!r.board || (!!r.board.puzzles && r.board.puzzles.every((q) => q.done)));
// Answer puzzle k of robot r's open fix, as a tap does: a segment index (🔥), a part id (🔍) or one tile id (🧠).
// Right: the slot is done, and it counts as the board's previous answer (W.last), so the next fact is timed from here;
// the last slot fixes the robot. 🧠 takes three right taps in order: one that isn't the last is 'next' (the chain
// lights one arrow further). Wrong: a buzz and nothing else lost (no fact record, no gold); 🧠's chain starts again.
// 'ok' | 'next' | 'wrong' | 'done' (solved already) | 'not fixing' | 'no such slot'.
function solvePuzzle(h, r, k, answer) {
  if (!h?.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  const P = r.board?.puzzles?.[k]; if (!P) return 'no such slot';
  if (P.done) return 'done';
  if (P.type === 'chain' ? answer !== P.answer[P.step] : P.type === 'break' ? Number(answer) !== P.answer : answer !== P.answer) {
    P.wrong++; if (P.type === 'chain') P.step = 0;
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 8, SPARK_ZAP, 4);
    if (!Game.manual) Sfx.buzz();
    return 'wrong';
  }
  if (P.type === 'chain' && ++P.step < P.answer.length) {
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 6, SPARK_MEND, 3);
    if (!Game.manual) Sfx.tone(440 + 160 * P.step, 0.1, 'triangle', 0.14, 660 + 160 * P.step);
    return 'next';
  }
  P.done = true; r.wires.last = Facts.now();
  Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 16, SPARK_MEND, 5);
  if (!Game.manual) Sfx.mendParts();
  if (boardDone(r)) fixRobot(h, r);
  return 'ok';
}
function reboot(r) {
  r.wires.link.fill(-1);
  r.harm = {}; r.shock = 0; r.faults = null; r.beatenBy = null; r.board = null;   // a fresh start: the next beating sets new faults
  r.state = 'glitched'; r.health = Math.round(r.maxHealth * ROBOT.rebootHealth); r.reboots++;
  r.ai.mode = 'recover'; r.ai.t = 1.2; r.flickT = 0;
  Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 30, SPARK_ZAP, 8);
  const k = loud(r.pos); if (k > 0) Sfx.reboot(k);
}

