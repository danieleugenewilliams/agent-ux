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

// ===========================================================================
// Camera rig (Family Knockout's CamRig, aimed by the torso)
// ===========================================================================
// #103: upright on a touch screen: the camera's distance × (1 + dist), its elevation + el (rad), its look point raised look m
const CAM_FAR = { dist: 0.8, el: 0.18, look: 0.5 };
class CamRig {
  constructor(i) { this.i = i; this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1200); this.yaw = 0; this.pitch = 0; this.dist = 15; this.target = new V3(); this.shake = 0; this.rec = 0; this.snap = true; this.t = 0; this.far = 0; this.farT = 0; }
  kick(k) { this.shake = Math.min(1.2, this.shake + k); }
  // a gun's kick: the view jolts back and up, then settles (shake is for thuds)
  recoil(k) { this.rec = Math.min(1, this.rec + k); }
  update(dt, m) {
    if (!m) return;
    this.t += dt;
    const k = this.snap ? 1 : 1 - Math.exp(-10 * dt), snapped = this.snap;
    this.target.x = lerp(this.target.x, m.pos.x, k); this.target.z = lerp(this.target.z, m.pos.z, k);
    this.target.y = lerp(this.target.y, m.pos.y + 6.2, this.snap ? 1 : 1 - Math.exp(-5 * dt));
    // #103: a phone or tablet held upright (farT = 1): the camera eases back and up, so the mech sits lower and smaller
    // and the meadow ahead shows; it eases in again on its side (far = 0 adds nothing: desktop is as it was)
    this.far += (this.farT - this.far) * (this.snap ? 1 : 1 - Math.exp(-4 * dt));
    this.snap = false;
    const F = this.far, dist = this.dist * (1 + CAM_FAR.dist * F);
    const yaw = m.torsoYaw, el = clamp(0.32 - m.aimPitch * 0.8, 0.02, 0.85) + CAM_FAR.el * F, c = this.cam;
    const cp = Math.cos(el);
    c.position.set(this.target.x + Math.sin(yaw) * cp * dist, this.target.y + Math.sin(el) * dist, this.target.z + Math.cos(yaw) * cp * dist);
    const g = groundH(c.position.x, c.position.z) + 1.5; if (c.position.y < g) c.position.y = g;
    const look = new V3(this.target.x - Math.sin(yaw) * 10, this.target.y + Math.tan(m.aimPitch) * 10 + CAM_FAR.look * F, this.target.z - Math.cos(yaw) * 10);
    if (Game.world) {   // #167 slice 5: on the world's slopes: lifted at once as far as it needs, let down again gently
      // #167 slice 6: in a cave the camera is kept under the roof (so the roof stays solid, and no open sky shows in the dark),
      // coming on by how far in the mech is alone, over WORLD.dark.under m: nothing switches as the camera crosses the door or a wall
      const cv = World.inCave(m.pos.x, m.pos.z), low = cv ? cv.y - 1 + WORLD.cave.roof - 0.6 : 0;
      if (cv && c.position.y > low) c.position.y = Math.max(lerp(c.position.y, low, wSmooth(clamp(World.depthAt(m.pos.x, m.pos.z) * (WORLD.cave.back - MECH.radius) / WORLD.dark.under, 0, 1))), Math.min(c.position.y, groundH(c.position.x, c.position.z) + 1.5));
      const dy = camSlope(c.position, this.target, look);
      this.slope = dy >= (this.slope || 0) || snapped ? dy : lerp(this.slope, dy, 1 - Math.exp(-3 * dt));
      c.position.y += this.slope;
    }
    (this.steady ||= new V3()).copy(c.position);   // #247: where the camera is before the shake and the kick (World.sync judges the cave roof from here)
    if (this.shake > 0.001) {
      const s = this.shake * this.shake * 0.35, t = this.t * 40;
      c.position.y += Math.sin(t * 1.3) * s; c.position.x += Math.sin(t * 0.9 + 1) * s * 0.6;
      look.y += Math.sin(t * 1.7 + 2) * s * 0.5;
    }
    this.shake *= Math.exp(-6 * dt);
    if (this.rec > 0.001) { c.position.x += Math.sin(yaw) * this.rec * 0.45; c.position.z += Math.cos(yaw) * this.rec * 0.45; c.position.y += this.rec * 0.12; look.y += this.rec * 0.75; }
    this.rec *= Math.exp(-14 * dt);
    c.lookAt(look);
  }
}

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

// ===========================================================================
// #124 (#117 N5): the boys' Blender models (MODELS). Models.load fetches each .glb in the background with GLTFLoader (from
// the import map, imported only then, so a page that can't reach it still runs) and Models.prep readies it once: the
// meshes on each joint merged into one body mesh (each part's colour kept as vertex colours, so a robot's armour flashes
// all over as one material) plus one glow mesh (every part that glowed in Blender: eyes, cores, antenna tips), and the
// `keep` meshes left whole. Every robot made from it shares that geometry (geometry.userData.shared: removeRobot and
// Copier.remove leave it alone) and gets its own materials: the body (armour), the glow (its glitch colour, setGlowColor),
// and per type the Knight's blade (edge), the copier's dome and lights. Models.status: per model 'loading' | 'ready' |
// 'failed' | 'skipped' (file://: the game's own look); Models.done resolves once every load has ended either way.
// ===========================================================================
const MODEL_POSES = {knight:{stance:{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]},walk:[{J_Shoulder_L:[0,0,70],J_Shoulder_R:[0,0,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[-21.21,0,0],J_Knee_L:[28.28,0,0],J_Hip_R:[21.21,0,0],J_Shoulder_L:[0,17.68,70],J_Shoulder_R:[0,17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[-30,0,0],J_Knee_L:[40,0,0],J_Hip_R:[30,0,0],J_Shoulder_L:[0,25,70],J_Shoulder_R:[0,25,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[-21.21,0,0],J_Knee_L:[28.28,0,0],J_Hip_R:[21.21,0,0],J_Shoulder_L:[0,17.68,70],J_Shoulder_R:[0,17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Shoulder_L:[0,0,70],J_Shoulder_R:[0,0,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[21.21,0,0],J_Hip_R:[-21.21,0,0],J_Knee_R:[28.28,0,0],J_Shoulder_L:[0,-17.68,70],J_Shoulder_R:[0,-17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[30,0,0],J_Hip_R:[-30,0,0],J_Knee_R:[40,0,0],J_Shoulder_L:[0,-25,70],J_Shoulder_R:[0,-25,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]},{J_Hip_L:[21.21,0,0],J_Hip_R:[-21.21,0,0],J_Knee_R:[28.28,0,0],J_Shoulder_L:[0,-17.68,70],J_Shoulder_R:[0,-17.68,-70],J_Elbow_L:[0,20,0],J_Elbow_R:[0,-20,0]}],tl:{SLICE:{hit:0.45,keys:[[0,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}],[0.25,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,45,-15],J_Elbow_R:[0,-20,0],J_Wrist_R:[0,40,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[0,20,0]}],[0.45,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-85,-15],J_Elbow_R:[0,-15,0],J_Wrist_R:[0,40,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[0,-25,0]}],[0.85,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}]]},CHOP:{hit:0.48,keys:[[0,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}],[0.3,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-20,60],J_Elbow_R:[0,-30,0],J_Wrist_R:[-110,0,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[-8,0,0]}],[0.48,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-60,-40],J_Elbow_R:[0,-10,0],J_Wrist_R:[20,70,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[12,0,0]}],[0.6,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-60,-40],J_Elbow_R:[0,-10,0],J_Wrist_R:[20,70,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[12,0,0]}],[0.95,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}]]},STAB:{hit:0.4,keys:[[0,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}],[0.25,{J_Head:[0,-10,0],J_Shoulder_L:[0,-25,65],J_Elbow_L:[0,55,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0],J_Body:[0,-15,0],J_Wrist_L:[90,0,0]}],[0.4,{J_Head:[0,-10,0],J_Shoulder_L:[0,60,20],J_Elbow_L:[0,-30,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-35,0,0],J_Knee_L:[30,0,0],J_Hip_R:[20,0,0],J_Knee_R:[10,0,0],J_Body:[0,20,0],J_Wrist_L:[90,0,0]}],[0.55,{J_Head:[0,-10,0],J_Shoulder_L:[0,60,20],J_Elbow_L:[0,-30,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-35,0,0],J_Knee_L:[30,0,0],J_Hip_R:[20,0,0],J_Knee_R:[10,0,0],J_Body:[0,20,0],J_Wrist_L:[90,0,0]}],[0.85,{J_Head:[0,-10,0],J_Shoulder_L:[0,20,60],J_Elbow_L:[0,40,0],J_Shoulder_R:[0,-5,-50],J_Elbow_R:[0,-80,0],J_Wrist_R:[-25,20,0],J_Hip_L:[-20,0,0],J_Knee_L:[25,0,0],J_Hip_R:[15,0,0],J_Knee_R:[10,0,0]}]]}}},ninja:{stance:{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]},guard:{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,80,10],NJ_Elbow_L:[0,60,0],NJ_Shoulder_R:[0,-80,-10],NJ_Elbow_R:[0,-60,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]},walk:[{NJ_Body:[6,0,0],NJ_Shoulder_L:[0,0,60],NJ_Shoulder_R:[0,0,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[-21.21,0,0],NJ_Knee_L:[28.28,0,0],NJ_Hip_R:[21.21,0,0],NJ_Shoulder_L:[0,-21.21,60],NJ_Shoulder_R:[0,-21.21,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[-30,0,0],NJ_Knee_L:[40,0,0],NJ_Hip_R:[30,0,0],NJ_Shoulder_L:[0,-30,60],NJ_Shoulder_R:[0,-30,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[-21.21,0,0],NJ_Knee_L:[28.28,0,0],NJ_Hip_R:[21.21,0,0],NJ_Shoulder_L:[0,-21.21,60],NJ_Shoulder_R:[0,-21.21,-60]},{NJ_Body:[6,0,0],NJ_Shoulder_L:[0,0,60],NJ_Shoulder_R:[0,0,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[21.21,0,0],NJ_Hip_R:[-21.21,0,0],NJ_Knee_R:[28.28,0,0],NJ_Shoulder_L:[0,21.21,60],NJ_Shoulder_R:[0,21.21,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[30,0,0],NJ_Hip_R:[-30,0,0],NJ_Knee_R:[40,0,0],NJ_Shoulder_L:[0,30,60],NJ_Shoulder_R:[0,30,-60]},{NJ_Body:[6,0,0],NJ_Hip_L:[21.21,0,0],NJ_Hip_R:[-21.21,0,0],NJ_Knee_R:[28.28,0,0],NJ_Shoulder_L:[0,21.21,60],NJ_Shoulder_R:[0,21.21,-60]}],run:[{NJ_Body:[18,0,0],NJ_Knee_L:[10,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[-31.82,0,0],NJ_Knee_L:[52.43,0,0],NJ_Hip_R:[31.82,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[-45,0,0],NJ_Knee_L:[70,0,0],NJ_Hip_R:[45,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[-31.82,0,0],NJ_Knee_L:[52.43,0,0],NJ_Hip_R:[31.82,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Knee_L:[10,0,0],NJ_Knee_R:[10,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[31.82,0,0],NJ_Knee_L:[10,0,0],NJ_Hip_R:[-31.82,0,0],NJ_Knee_R:[52.43,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[45,0,0],NJ_Knee_L:[10,0,0],NJ_Hip_R:[-45,0,0],NJ_Knee_R:[70,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]},{NJ_Body:[18,0,0],NJ_Hip_L:[31.82,0,0],NJ_Knee_L:[10,0,0],NJ_Hip_R:[-31.82,0,0],NJ_Knee_R:[52.43,0,0],NJ_Shoulder_L:[0,-55,50],NJ_Shoulder_R:[0,55,-50],NJ_Elbow_L:[0,-20,0],NJ_Elbow_R:[0,20,0]}],tl:{KICK:{hit:0.28,keys:[[0,{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]}],[0.15,{NJ_Body:[-5,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[-40,0,0],NJ_Knee_R:[100,0,0]}],[0.3,{NJ_Body:[-20,0,0],NJ_Shoulder_L:[0,40,-10],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-40,10],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[-95,0,0]}],[0.45,{NJ_Body:[-20,0,0],NJ_Shoulder_L:[0,40,-10],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-40,10],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[-95,0,0]}],[0.7,{NJ_Body:[8,0,0],NJ_Shoulder_L:[0,60,40],NJ_Elbow_L:[0,75,0],NJ_Shoulder_R:[0,-60,-40],NJ_Elbow_R:[0,-75,0],NJ_Hip_L:[-20,0,0],NJ_Knee_L:[25,0,0],NJ_Hip_R:[15,0,0],NJ_Knee_R:[20,0,0]}]]}}},minion:{stance:{SprinterA_Body:[10,0,0],SprinterA_Hip_L:[-15,0,0],SprinterA_Knee_L:[20,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[15,0,0]},walk:[{SprinterA_Body:[13.2,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[-23.33,0,0],SprinterA_Knee_L:[39.7,0,0],SprinterA_Hip_R:[23.33,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[-33,0,0],SprinterA_Knee_L:[52,0,0],SprinterA_Hip_R:[33,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[-23.33,0,0],SprinterA_Knee_L:[39.7,0,0],SprinterA_Hip_R:[23.33,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[23.33,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-23.33,0,0],SprinterA_Knee_R:[39.7,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[33,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-33,0,0],SprinterA_Knee_R:[52,0,0],SprinterA_Head:[-6,0,0]},{SprinterA_Body:[13.2,0,0],SprinterA_Hip_L:[23.33,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-23.33,0,0],SprinterA_Knee_R:[39.7,0,0],SprinterA_Head:[-6,0,0]}],run:[{SprinterA_Body:[22,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[-38.89,0,0],SprinterA_Knee_L:[59.5,0,0],SprinterA_Hip_R:[38.89,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[-55,0,0],SprinterA_Knee_L:[80,0,0],SprinterA_Hip_R:[55,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[-38.89,0,0],SprinterA_Knee_L:[59.5,0,0],SprinterA_Hip_R:[38.89,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Knee_R:[10,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[38.89,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-38.89,0,0],SprinterA_Knee_R:[59.5,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[55,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-55,0,0],SprinterA_Knee_R:[80,0,0],SprinterA_Head:[-10,0,0]},{SprinterA_Body:[22,0,0],SprinterA_Hip_L:[38.89,0,0],SprinterA_Knee_L:[10,0,0],SprinterA_Hip_R:[-38.89,0,0],SprinterA_Knee_R:[59.5,0,0],SprinterA_Head:[-10,0,0]}],tl:{KICK:{hit:0.28,keys:[[0,{SprinterA_Body:[10,0,0],SprinterA_Hip_L:[-15,0,0],SprinterA_Knee_L:[20,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[15,0,0]}],[0.12,{SprinterA_Body:[-5,0,0],SprinterA_Hip_L:[-45,0,0],SprinterA_Knee_L:[100,0,0],SprinterA_Hip_R:[5,0,0],SprinterA_Knee_R:[20,0,0]}],[0.25,{SprinterA_Body:[-22,0,0],SprinterA_Hip_L:[-100,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[10,0,0]}],[0.4,{SprinterA_Body:[-22,0,0],SprinterA_Hip_L:[-100,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[10,0,0]}],[0.6,{SprinterA_Body:[10,0,0],SprinterA_Hip_L:[-15,0,0],SprinterA_Knee_L:[20,0,0],SprinterA_Hip_R:[10,0,0],SprinterA_Knee_R:[15,0,0]}]]}}}};
// #141: a child's Centipede (centipede.poses.json, copied from: degrees, YZX). UNLIKE the others its shoulders, elbows, wrists,
// legs (∓40°) and mandibles (x 12°) rest turned, so each of its poses is whole: every one of its 36 nodes (MODELS.centipede.
// joints) with its absolute angle. To keep the page small it's written here as the stance in full (its rest: the same angles
// as the .glb's) and each pose, gait sample and timeline key as only the nodes that differ from it, made whole again as the
// page loads ({ ...stance, ...diff }): a node that isn't listed is at its stance angle, which is its rest, never at 0. The
// run is the walk (the same samples, faster). tl: each move's duration, hit time and keys [t, pose, lift m]; bite: the
// mandibles' bite through CRUNCH, [t, left mandible's y°] (the right's is its mirror)
MODEL_POSES.centipede = ((D) => {
  const S = D.stance, X = (d) => ({ ...S, ...d });
  return { stance: S, curl: X(D.poses.curl_up), laser: X(D.poses.laser), crunch: X(D.poses.crunch), dig: X(D.poses.dig), walk: D.walk.map(X),
    tl: Object.fromEntries(Object.entries(D.tl).map(([k, T]) => [k, { dur: T.dur, hit: T.hit, keys: T.keys.map(([t, d, lift]) => [t, X(d), lift ?? 0]) }])), bite: D.bite };
})({stance:{CE_Body:[0,0,0],CE_Neck_1:[0,0,0],CE_Neck_2:[0,0,0],CE_Head:[0,0,0],CE_Shoulder_L:[0,0,-20],CE_Shoulder_R:[0,0,20],CE_Elbow_L:[0,0,15],CE_Elbow_R:[0,0,-15],CE_Wrist_L:[10,0,0],CE_Wrist_R:[10,0,0],CE_Tail_1:[0,0,0],CE_Tail_2:[0,0,0],CE_Tail_3:[0,0,0],CE_Tail_4:[0,0,0],CE_Tail_5:[0,0,0],CE_Tail_6:[0,0,0],CE_Tail_7:[0,0,0],CE_Tail_8:[0,0,0],CE_Leg_1_L:[0,0,40],CE_Leg_2_L:[0,0,40],CE_Leg_3_L:[0,0,40],CE_Leg_4_L:[0,0,40],CE_Leg_5_L:[0,0,40],CE_Leg_6_L:[0,0,40],CE_Leg_7_L:[0,0,40],CE_Leg_8_L:[0,0,40],CE_Leg_1_R:[0,0,-40],CE_Leg_2_R:[0,0,-40],CE_Leg_3_R:[0,0,-40],CE_Leg_4_R:[0,0,-40],CE_Leg_5_R:[0,0,-40],CE_Leg_6_R:[0,0,-40],CE_Leg_7_R:[0,0,-40],CE_Leg_8_R:[0,0,-40],CE_Mandible_L:[12,0,0],CE_Mandible_R:[12,0,0]},poses:{laser:{CE_Neck_2:[-6,0,0]},crunch:{CE_Neck_1:[22,0,0],CE_Neck_2:[15,-10,0],CE_Shoulder_R:[0,-80,5],CE_Elbow_R:[0,0,-10]},dig:{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},curl_up:{CE_Neck_1:[30,0,0],CE_Neck_2:[30,0,0],CE_Shoulder_L:[0,60,30],CE_Shoulder_R:[0,-60,-30]}},walk:[{CE_Tail_1:[0,-5.8,0],CE_Tail_2:[0,-8.87,0],CE_Tail_3:[0,-7.77,0],CE_Tail_4:[0,-3.01,0],CE_Tail_5:[0,3.16,0],CE_Tail_6:[0,7.84,0],CE_Tail_7:[0,8.84,0],CE_Tail_8:[0,5.68,0],CE_Leg_1_L:[-16.61,0,40],CE_Leg_2_L:[-25.41,0,40],CE_Leg_3_L:[-22.26,0,40],CE_Leg_4_L:[-8.64,0,40],CE_Leg_5_L:[9.04,0,40],CE_Leg_6_L:[22.47,0,40],CE_Leg_7_L:[25.33,0,40],CE_Leg_8_L:[16.28,0,40],CE_Leg_1_R:[16.61,0,-40],CE_Leg_2_R:[25.41,0,-40],CE_Leg_3_R:[22.26,0,-40],CE_Leg_4_R:[8.64,0,-40],CE_Leg_5_R:[-9.04,0,-40],CE_Leg_6_R:[-22.47,0,-40],CE_Leg_7_R:[-25.33,0,-40],CE_Leg_8_R:[-16.28,0,-40]},{CE_Neck_2:[2.83,0,0],CE_Tail_1:[0,0.77,0],CE_Tail_2:[0,-5.19,0],CE_Tail_3:[0,-8.71,0],CE_Tail_4:[0,-8.13,0],CE_Tail_5:[0,-3.73,0],CE_Tail_6:[0,2.43,0],CE_Tail_7:[0,7.44,0],CE_Tail_8:[0,8.95,0],CE_Leg_1_L:[2.2,0,40],CE_Leg_2_L:[-14.87,0,40],CE_Leg_3_L:[-24.94,0,40],CE_Leg_4_L:[-23.29,0,40],CE_Leg_5_L:[-10.68,0,40],CE_Leg_6_L:[6.95,0,40],CE_Leg_7_L:[21.31,0,40],CE_Leg_8_L:[25.65,0,40],CE_Leg_1_R:[-2.2,0,-40],CE_Leg_2_R:[14.87,0,-40],CE_Leg_3_R:[24.94,0,-40],CE_Leg_4_R:[23.29,0,-40],CE_Leg_5_R:[10.68,0,-40],CE_Leg_6_R:[-6.95,0,-40],CE_Leg_7_R:[-21.31,0,-40],CE_Leg_8_R:[-25.65,0,-40]},{CE_Neck_2:[4,0,0],CE_Tail_1:[0,6.88,0],CE_Tail_2:[0,1.53,0],CE_Tail_3:[0,-4.54,0],CE_Tail_4:[0,-8.48,0],CE_Tail_5:[0,-8.43,0],CE_Tail_6:[0,-4.41,0],CE_Tail_7:[0,1.68,0],CE_Tail_8:[0,6.98,0],CE_Leg_1_L:[19.72,0,40],CE_Leg_2_L:[4.38,0,40],CE_Leg_3_L:[-13.02,0,40],CE_Leg_4_L:[-24.29,0,40],CE_Leg_5_L:[-24.14,0,40],CE_Leg_6_L:[-12.64,0,40],CE_Leg_7_L:[4.81,0,40],CE_Leg_8_L:[20,0,40],CE_Leg_1_R:[-19.72,0,-40],CE_Leg_2_R:[-4.38,0,-40],CE_Leg_3_R:[13.02,0,-40],CE_Leg_4_R:[24.29,0,-40],CE_Leg_5_R:[24.14,0,-40],CE_Leg_6_R:[12.64,0,-40],CE_Leg_7_R:[-4.81,0,-40],CE_Leg_8_R:[-20,0,-40]},{CE_Neck_2:[2.83,0,0],CE_Tail_1:[0,8.97,0],CE_Tail_2:[0,7.35,0],CE_Tail_3:[0,2.28,0],CE_Tail_4:[0,-3.86,0],CE_Tail_5:[0,-8.19,0],CE_Tail_6:[0,-8.67,0],CE_Tail_7:[0,-5.07,0],CE_Tail_8:[0,0.92,0],CE_Leg_1_L:[25.69,0,40],CE_Leg_2_L:[21.06,0,40],CE_Leg_3_L:[6.53,0,40],CE_Leg_4_L:[-11.07,0,40],CE_Leg_5_L:[-23.47,0,40],CE_Leg_6_L:[-24.83,0,40],CE_Leg_7_L:[-14.51,0,40],CE_Leg_8_L:[2.63,0,40],CE_Leg_1_R:[-25.69,0,-40],CE_Leg_2_R:[-21.06,0,-40],CE_Leg_3_R:[-6.53,0,-40],CE_Leg_4_R:[11.07,0,-40],CE_Leg_5_R:[23.47,0,-40],CE_Leg_6_R:[24.83,0,-40],CE_Leg_7_R:[14.51,0,-40],CE_Leg_8_R:[-2.63,0,-40]},{CE_Tail_1:[0,5.8,0],CE_Tail_2:[0,8.87,0],CE_Tail_3:[0,7.77,0],CE_Tail_4:[0,3.01,0],CE_Tail_5:[0,-3.16,0],CE_Tail_6:[0,-7.84,0],CE_Tail_7:[0,-8.84,0],CE_Tail_8:[0,-5.68,0],CE_Leg_1_L:[16.61,0,40],CE_Leg_2_L:[25.41,0,40],CE_Leg_3_L:[22.26,0,40],CE_Leg_4_L:[8.64,0,40],CE_Leg_5_L:[-9.04,0,40],CE_Leg_6_L:[-22.47,0,40],CE_Leg_7_L:[-25.33,0,40],CE_Leg_8_L:[-16.28,0,40],CE_Leg_1_R:[-16.61,0,-40],CE_Leg_2_R:[-25.41,0,-40],CE_Leg_3_R:[-22.26,0,-40],CE_Leg_4_R:[-8.64,0,-40],CE_Leg_5_R:[9.04,0,-40],CE_Leg_6_R:[22.47,0,-40],CE_Leg_7_R:[25.33,0,-40],CE_Leg_8_R:[16.28,0,-40]},{CE_Neck_2:[-2.83,0,0],CE_Tail_1:[0,-0.77,0],CE_Tail_2:[0,5.19,0],CE_Tail_3:[0,8.71,0],CE_Tail_4:[0,8.13,0],CE_Tail_5:[0,3.73,0],CE_Tail_6:[0,-2.43,0],CE_Tail_7:[0,-7.44,0],CE_Tail_8:[0,-8.95,0],CE_Leg_1_L:[-2.2,0,40],CE_Leg_2_L:[14.87,0,40],CE_Leg_3_L:[24.94,0,40],CE_Leg_4_L:[23.29,0,40],CE_Leg_5_L:[10.68,0,40],CE_Leg_6_L:[-6.95,0,40],CE_Leg_7_L:[-21.31,0,40],CE_Leg_8_L:[-25.65,0,40],CE_Leg_1_R:[2.2,0,-40],CE_Leg_2_R:[-14.87,0,-40],CE_Leg_3_R:[-24.94,0,-40],CE_Leg_4_R:[-23.29,0,-40],CE_Leg_5_R:[-10.68,0,-40],CE_Leg_6_R:[6.95,0,-40],CE_Leg_7_R:[21.31,0,-40],CE_Leg_8_R:[25.65,0,-40]},{CE_Neck_2:[-4,0,0],CE_Tail_1:[0,-6.88,0],CE_Tail_2:[0,-1.53,0],CE_Tail_3:[0,4.54,0],CE_Tail_4:[0,8.48,0],CE_Tail_5:[0,8.43,0],CE_Tail_6:[0,4.41,0],CE_Tail_7:[0,-1.68,0],CE_Tail_8:[0,-6.98,0],CE_Leg_1_L:[-19.72,0,40],CE_Leg_2_L:[-4.38,0,40],CE_Leg_3_L:[13.02,0,40],CE_Leg_4_L:[24.29,0,40],CE_Leg_5_L:[24.14,0,40],CE_Leg_6_L:[12.64,0,40],CE_Leg_7_L:[-4.81,0,40],CE_Leg_8_L:[-20,0,40],CE_Leg_1_R:[19.72,0,-40],CE_Leg_2_R:[4.38,0,-40],CE_Leg_3_R:[-13.02,0,-40],CE_Leg_4_R:[-24.29,0,-40],CE_Leg_5_R:[-24.14,0,-40],CE_Leg_6_R:[-12.64,0,-40],CE_Leg_7_R:[4.81,0,-40],CE_Leg_8_R:[20,0,-40]},{CE_Neck_2:[-2.83,0,0],CE_Tail_1:[0,-8.97,0],CE_Tail_2:[0,-7.35,0],CE_Tail_3:[0,-2.28,0],CE_Tail_4:[0,3.86,0],CE_Tail_5:[0,8.19,0],CE_Tail_6:[0,8.67,0],CE_Tail_7:[0,5.07,0],CE_Tail_8:[0,-0.92,0],CE_Leg_1_L:[-25.69,0,40],CE_Leg_2_L:[-21.06,0,40],CE_Leg_3_L:[-6.53,0,40],CE_Leg_4_L:[11.07,0,40],CE_Leg_5_L:[23.47,0,40],CE_Leg_6_L:[24.83,0,40],CE_Leg_7_L:[14.51,0,40],CE_Leg_8_L:[-2.63,0,40],CE_Leg_1_R:[25.69,0,-40],CE_Leg_2_R:[21.06,0,-40],CE_Leg_3_R:[6.53,0,-40],CE_Leg_4_R:[-11.07,0,-40],CE_Leg_5_R:[-23.47,0,-40],CE_Leg_6_R:[-24.83,0,-40],CE_Leg_7_R:[-14.51,0,-40],CE_Leg_8_R:[2.63,0,-40]}],tl:{LASER:{dur:0.75,hit:0.15,keys:[[0,{}],[0.1,{CE_Neck_2:[-6,0,0]}],[0.55,{CE_Neck_2:[-6,0,0]}],[0.75,{}]]},CRUNCH:{dur:0.8,hit:0.38,keys:[[0,{}],[0.15,{CE_Neck_2:[-5,10,0],CE_Shoulder_R:[0,25,35]}],[0.35,{CE_Neck_1:[22,0,0],CE_Neck_2:[15,-10,0],CE_Shoulder_R:[0,-80,5],CE_Elbow_R:[0,0,-10]}],[0.55,{CE_Neck_1:[22,0,0],CE_Neck_2:[15,-10,0],CE_Shoulder_R:[0,-80,5],CE_Elbow_R:[0,0,-10]}],[0.8,{}]]},DIG:{dur:1.5,hit:1.15,keys:[[0,{}],[0.3,{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},0],[0.5,{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},-3],[1.05,{CE_Neck_1:[25,0,0],CE_Neck_2:[25,0,0],CE_Shoulder_L:[0,70,20],CE_Wrist_L:[60,0,0]},-3],[1.25,{CE_Neck_1:[-15,0,0],CE_Shoulder_L:[0,0,-50],CE_Shoulder_R:[0,0,50]},0.5],[1.5,{}]]}},bite:[[0,0],[0.04,-3.64],[0.08,-12.32],[0.12,-22.68],[0.16,-31.36],[0.2,-35],[0.24,-35],[0.28,-35],[0.32,8],[0.36,8],[0.4,8],[0.44,8],[0.48,8],[0.52,8],[0.56,8],[0.6,0],[0.64,0],[0.68,0],[0.72,0],[0.76,0],[0.8,0]]});
// #355: Razor (degrees, YZX; its joints rest at 0, as modelled: a joint a pose leaves out is at rest). Its walk: two diagonal
// pairs of blade legs (FL + BR, then FR + BL) swinging, each lifted out as it swings forward, its arms swaying and its body
// turning a little; each move's ready pose (its wind-up) and hit pose; down, its legs splayed and its arms drooping
MODEL_POSES.razor = (() => {
  const walk = Array.from({ length: 8 }, (_, i) => {
    const a = i / 8 * Math.PI * 2, leg = (b, s) => [+(16 * Math.sin(b)).toFixed(2), 0, +(s * 10 * Math.max(0, Math.cos(b))).toFixed(2)];
    return { RZ_Hip_FL: leg(a, 1), RZ_Hip_BR: leg(a, -1), RZ_Hip_FR: leg(a + Math.PI, -1), RZ_Hip_BL: leg(a + Math.PI, 1),
      RZ_Shoulder_L: [+(5 * Math.sin(a)).toFixed(2), 0, 0], RZ_Shoulder_R: [+(-5 * Math.sin(a)).toFixed(2), 0, 0], RZ_Body: [0, +(3 * Math.sin(a)).toFixed(2), 0] };
  });
  return {
    stance: { RZ_Body: [0, 0, 0] }, walk,
    ready: {
      stomp: { RZ_Body: [-10, 0, 0], RZ_Hip_FL: [-35, 0, 12], RZ_Hip_FR: [-35, 0, -12], RZ_Shoulder_L: [0, 0, 15], RZ_Shoulder_R: [0, 0, -15] },
      shoot: { RZ_Body: [4, 0, 0], RZ_Shoulder_L: [65, -25, 0], RZ_Shoulder_R: [65, 25, 0], RZ_Elbow_L: [30, 0, 0], RZ_Elbow_R: [30, 0, 0] },
      smash: { RZ_Body: [-10, 0, 0], RZ_Shoulder_L: [0, 0, 35], RZ_Shoulder_R: [0, 0, -35], RZ_Elbow_L: [0, 0, 25], RZ_Elbow_R: [0, 0, -25] },
    },
    hit: {
      stomp: { RZ_Body: [6, 0, 0], RZ_Hip_FL: [8, 0, -4], RZ_Hip_FR: [8, 0, 4] },
      shoot: { RZ_Body: [0, 0, 0], RZ_Shoulder_L: [52, -25, 0], RZ_Shoulder_R: [52, 25, 0], RZ_Elbow_L: [8, 0, 0], RZ_Elbow_R: [8, 0, 0] },
      smash: { RZ_Body: [15, 0, 0], RZ_Shoulder_L: [110, -20, 0], RZ_Shoulder_R: [110, 20, 0], RZ_Elbow_L: [20, 0, 0], RZ_Elbow_R: [20, 0, 0] },
    },
    down: { RZ_Body: [6, 0, 0], RZ_Hip_FL: [0, 0, 25], RZ_Hip_BL: [0, 0, 25], RZ_Hip_FR: [0, 0, -25], RZ_Hip_BR: [0, 0, -25], RZ_Shoulder_L: [0, 0, -45], RZ_Shoulder_R: [0, 0, 45] },
  };
})();
const DEG = Math.PI / 180, Z3 = [0, 0, 0];
const Models = {
  ready: {}, status: {}, info: {}, done: null,
  kinds: ['knight', 'ninja', 'minion', 'satellite', 'copier', 'centipede', 'razor'],   // (#141: the Centipede; #355: Razor)
  load() {
    if (this.done) return this.done;
    if (location.protocol === 'file:') { for (const k of this.kinds) this.status[k] = 'skipped'; return (this.done = Promise.resolve(this.status)); }
    for (const k of this.kinds) this.status[k] = 'loading';
    const fail = (k) => { if (this.status[k] === 'loading') this.status[k] = 'failed'; };
    this.done = import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
      const L = new GLTFLoader();
      return Promise.all(this.kinds.map((k) => L.loadAsync(MODELS.dir + MODELS[k].file).then((g) => {
        try { this.ready[k] = this.prep(k, g.scene); this.status[k] = 'ready'; } catch (e) { console.warn('model not used: ' + k, e); fail(k); return; }
        for (const r of [...Game.robots]) if (r.type === k && !r.model.model) reskin(r);   // (any spawned before it was in: a squad restored at the pilot pick)
      }, () => fail(k))));
    }, () => this.kinds.forEach(fail)).then(() => this.status);
    return this.done;
  },
  // merge parts (each { g: geometry in the joint's space, c: its colour or null }) into one indexed geometry
  merge(parts) {
    let nv = 0, ni = 0;
    for (const p of parts) { nv += p.g.attributes.position.count; ni += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const p of parts) {
      const P = p.g.attributes.position, N = p.g.attributes.normal, n = P.count;
      for (let k = 0; k < n; k++) {
        pos[(v + k) * 3] = P.getX(k); pos[(v + k) * 3 + 1] = P.getY(k); pos[(v + k) * 3 + 2] = P.getZ(k);
        if (N) { nor[(v + k) * 3] = N.getX(k); nor[(v + k) * 3 + 1] = N.getY(k); nor[(v + k) * 3 + 2] = N.getZ(k); }
        if (p.c) { col[(v + k) * 3] = p.c.r; col[(v + k) * 3 + 1] = p.c.g; col[(v + k) * 3 + 2] = p.c.b; }
      }
      if (p.g.index) { const I = p.g.index; for (let k = 0; k < I.count; k++) idx[i++] = I.getX(k) + v; } else for (let k = 0; k < n; k++) idx[i++] = v + k;
      v += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (parts.some((p) => p.c)) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.userData.shared = true;
    return g;
  },
  // ready model k: drop what the game doesn't use, then on each joint (and the root) one merged body mesh, one merged glow
  // mesh (role 'glow'), a see-through one (role 'glass': the copier's dome), and each `keep` mesh on its own pivot at its
  // middle (role as MODELS says), every geometry in its joint's space
  prep(k, scene) {
    const M = MODELS[k], J = new Set(M.joints), keep = M.keep || {};
    for (const n of M.drop || []) { const o = scene.getObjectByName(n); if (o) o.parent.remove(o); }
    // #141: an anchor (a laser lens) leaves an empty marker where it is in its parent, as `name@` (the mesh itself is merged)
    for (const n of M.anchors || []) { const o = scene.getObjectByName(n); if (o) { const a = new THREE.Object3D(); a.name = n + '@'; a.position.copy(o.position); o.parent.add(a); } }
    scene.updateMatrixWorld(true);
    const jointOf = (o) => { let p = o.parent; while (p && p !== scene && !J.has(p.name)) p = p.parent; return p || scene; };
    const meshes = []; scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const bins = new Map(), inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), mats = [], src = (mt) => (mats.includes(mt) ? mats : (mats.push(mt), mats)).indexOf(mt);
    let tris = 0;
    for (const o of meshes) {
      const j = jointOf(o); inv.copy(j.matrixWorld).invert(); m4.multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry.clone(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
      g.applyMatrix4(m4);
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      const mt = o.material, lit = mt.emissive && (mt.emissive.r + mt.emissive.g + mt.emissive.b) > 0.05;
      const role = keep[o.name] || (mt.transparent ? 'glass' : lit ? 'glow' : 'body');
      // #141: a mesh node the poses turn (a Centipede leg or mandible): a pivot in its own place and turn (its rest turn kept,
      // so a pose's absolute angle lands as in Blender), its geometry with only its own scale in it
      if (J.has(o.name)) {
        const ga = o.geometry.clone(); for (const a of Object.keys(ga.attributes)) if (a !== 'position' && a !== 'normal') ga.deleteAttribute(a);
        ga.scale(o.scale.x, o.scale.y, o.scale.z);
        const piv = new THREE.Group(); piv.name = o.name; piv.position.copy(o.position); piv.quaternion.copy(o.quaternion); o.parent.add(piv); o.parent.remove(o);
        const mesh = new THREE.Mesh(this.merge([{ g: ga, c: role === 'body' ? mt.color : null }])); mesh.userData.role = role; mesh.userData.src = src(mt); piv.add(mesh);
        continue;
      }
      o.parent.remove(o);
      if (keep[o.name]) {
        g.computeBoundingBox(); const c = g.boundingBox.getCenter(new V3()); g.translate(-c.x, -c.y, -c.z);
        const piv = new THREE.Group(); piv.name = o.name; piv.position.copy(c); j.add(piv);
        const mg = this.merge([{ g, c: role === 'body' ? mt.color : null }]), mesh = new THREE.Mesh(mg); mesh.userData.role = role; mesh.userData.src = src(mt); piv.add(mesh);
        continue;
      }
      if (!bins.has(j)) bins.set(j, {});
      const B = bins.get(j); (B[role] ||= { parts: [], mt }).parts.push({ g, c: role === 'body' ? mt.color : null });
    }
    let meshN = 0;
    for (const [j, B] of bins) for (const [role, { parts, mt }] of Object.entries(B)) {
      const mesh = new THREE.Mesh(this.merge(parts)); mesh.userData.role = role; mesh.userData.src = src(mt); j.add(mesh);
    }
    scene.traverse((o) => { if (o.isMesh) meshN++; });
    this.info[k] = { tris, meshes: meshN, parts: meshes.length };
    return { scene, mats };   // (mats: the file's own materials, by userData.src: a clone's userData is a copy, so it holds the index)
  },
  // a model k of its own: the shared template cloned (geometry shared), each mesh given mats[role] (a material, or a
  // function of the file's material for one of its own), its joints set to turn in Blender's order (YZX), all in `fit` (turned to face
  // the way a robot does, -z, grown and anchored) inside `body`
  make(k, mats) {
    const M = MODELS[k], R = this.ready[k], sc = R.scene.clone(true), joints = {}, kept = {};
    for (const n of M.joints) { const o = sc.getObjectByName(n); if (o) { o.rotation.order = 'YZX'; joints[n] = o; } }
    sc.traverse((o) => {
      if (!o.isMesh) return;
      const m = mats[o.userData.role] ?? mats.body; o.material = typeof m === 'function' ? m(R.mats[o.userData.src]) : m;
      o.castShadow = o.userData.role !== 'glass'; o.receiveShadow = true;
      if (o.parent && MODELS[k].keep?.[o.parent.name]) kept[o.parent.name] = o.parent;
    });
    const fit = new THREE.Group(); fit.rotation.y = Math.PI; fit.scale.setScalar(M.scale); fit.position.y = -M.anchor * M.scale; fit.add(sc);
    const body = new THREE.Group(); body.add(fit);
    return { body, fit, joints, kept };
  },
};
// a robot's body material for a model: white, so the vertex colours show as the boys painted them, and its emissive white
// for the hit flash (and the Ninja's tell)
const modelArmour = () => new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: MODELS.rough, metalness: MODELS.metal, emissive: '#ffffff', emissiveIntensity: 0 });
// model robot k (null until its model is in: then the code-built one). The same fields the code-built one has (root,
// body, legs, glow, armour and its HUD), legs empty (the joints walk instead: modelGait), and gl: its joints and their eased
// angles (modelPose)
function modelRobot(k, paint) {
  if (!Models.ready[k]) return null;
  const root = new THREE.Group(), armour = modelArmour();
  const glow = new THREE.MeshStandardMaterial({ color: '#1a0008', emissive: paint.glow, emissiveIntensity: 3, roughness: 0.3 });
  const mats = { body: armour, glow, glass: armour };
  let edge = null;
  if (k === 'knight') {
    edge = new THREE.MeshStandardMaterial({ color: '#ffe08a', metalness: 0.25, roughness: 0.18, emissive: '#fff2a8', emissiveIntensity: 0.15 });
    mats.edge = edge;
    const g0 = glow.dispose.bind(glow); glow.dispose = () => { g0(); edge.dispose(); };   // (removeRobot frees the blade's own material too)
  }
  const { body, joints, kept } = Models.make(k, mats); root.add(body);
  const md = { root, body, legs: [], glow, armour, gl: { k, joints, cur: {} }, model: k, ...robotHud(root, ...MODELS[k].hud) };
  if (k === 'knight') {
    // its axe where the spear was, in its other hand (at the code-built one's size: KNIGHT.scale), blade out
    const axe = buildAxe(paint), at = MODELS.knight.axeAt; axe.position.set(at[0], at[1] - 0.4 * KNIGHT.scale / MODELS.knight.scale, at[2]);
    axe.scale.setScalar(KNIGHT.scale / MODELS.knight.scale); axe.rotation.y = Math.PI; axe.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    joints.J_Wrist_L.add(axe);
    Object.assign(md, { edge, axe });
  }
  if (k === 'ninja') md.blades = [kept.NJ_FinL, kept.NJ_FinR];
  if (k === 'satellite') md.wings = [joints.SAT_Panel_L, joints.SAT_Panel_R];   // (satellitePose tilts them on x, as it does the wings built in code)
  if (k === 'centipede') centRig(md, joints, [body.getObjectByName('CE_LaserLens_L@'), body.getObjectByName('CE_LaserLens_R@')]);   // #141
  if (k === 'razor') razorRig(md, [kept.RZ_Saw_Head, kept.RZ_Saw_L, kept.RZ_Saw_R], [body.getObjectByName('RZ_Muzzle_L@'), body.getObjectByName('RZ_Muzzle_R@')]);   // #355
  return md;
}
// The model poses (MODEL_POSES: degrees, YZX, a joint missing is at rest). pmix: a + (b − a) × w, joint by joint (the Euler
// numbers themselves, never quaternions); tlAt: a move's timeline at t s; gaitAt: a gait's 8 samples at u (0..1 of a cycle);
// pmirror: the same move on the other side (L ↔ R, y and z turned the other way)
function pmix(a, b, w) {
  const o = {};
  for (const n in a) { const p = a[n], q = b[n] || Z3; o[n] = [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w, p[2] + (q[2] - p[2]) * w]; }
  for (const n in b) if (!(n in a)) { const q = b[n]; o[n] = [q[0] * w, q[1] * w, q[2] * w]; }
  return o;
}
function tlAt(T, t) {
  const K = T.keys; if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return pmix(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]));
  return K[K.length - 1][1];
}
function gaitAt(S, u) { const x = ((u % 1) + 1) % 1 * S.length, i = Math.floor(x); return pmix(S[i], S[(i + 1) % S.length], x - i); }
function pmirror(p) {
  const o = {};
  for (const n in p) { const m = n.endsWith('_L') ? n.slice(0, -2) + '_R' : n.endsWith('_R') ? n.slice(0, -2) + '_L' : n, v = p[n]; o[m] = [v[0], -v[1], -v[2]]; }
  return o;
}
// the walk: its stance, then (from a third of its top speed) its gait at its stride's phase over it; with a run, the run
// takes over from 40% of its top speed (run: 1 forces it, as in a Ninja's dash)
function modelGait(r, P, run) {
  const k = clamp(Math.abs(r.speed) / r.spec.topSpeed, 0, 1), u = r.phase / (Math.PI * 2);
  if (k < 0.02) return P.stance;
  let g = gaitAt(P.walk, u);
  const rw = run ?? clamp((k - 0.4) / 0.6, 0, 1);
  if (P.run && rw > 0) g = pmix(g, gaitAt(P.run, u), rw);
  return pmix(P.stance, { ...P.stance, ...g }, clamp(k * 3, 0, 1));
}
// each joint eases toward the target pose at rate k (1/s), and is set
function modelPose(md, tgt, k, dt) {
  const G = md.gl;
  for (const n in G.joints) {
    const t = tgt[n] || G.rest?.[n] || Z3, c = G.cur[n] || (G.cur[n] = [...(G.rest?.[n] || Z3)]);   // (#141: G.rest, a model whose rest isn't 0: the Centipede)
    c[0] = damp(c[0], t[0], k, dt); c[1] = damp(c[1], t[1], k, dt); c[2] = damp(c[2], t[2], k, dt);
    G.joints[n].rotation.set(c[0] * DEG, c[1] * DEG, c[2] * DEG);
  }
}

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

// ===========================================================================
// Fix it or take the parts. A downed robot nearby shows a prompt: 🔧 opens
// the Quick Fix (drag each wire to the port of the same colour and shape),
// 🔩 opens the parts picker (choose up to takeMaxOf(r) of its parts; the
// rest is scrapped with the robot). A fixed robot gets a name, glows steady and
// joins the squad. Players, the prompt's buttons and __rb.choose / __rb.wire all
// go through chooseFor / connectWire / pickPart / takeParts. While either panel
// is open, h.repair = { r, kind: 'fix' | 'parts', ... } and the robot's clock holds.
// ===========================================================================
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// plugs[i] and ports[j] are indexes into WIRE_COLORS; link[i] is the port plug i is in (-1 = loose).
// burnt[i]: plug i is charred and won't go in until it's patched (patchWire); scrub[i]: taps left to
// strip it clean without a part.
// facts[i] (math wiring only, set when the Quick Fix opens): plug i's fact; null in colour wiring.
// typed[i] (math wiring only): plug i's fact is answered by typing it (setFacts), not by matching.
function makeWires(n, burnt = 0) {
  const plugs = shuffle(WIRE_COLORS.map((_, i) => i)).slice(0, n);
  let ports = shuffle(plugs.slice());
  for (let t = 0; t < 10 && n > 1 && ports.every((c, i) => c === plugs[i]); t++) ports = shuffle(ports);   // never straight across
  const bad = new Set(shuffle(plugs.map((_, i) => i)).slice(0, burnt));
  return { plugs, ports, link: plugs.map(() => -1), burnt: plugs.map((_, i) => bad.has(i)), scrub: plugs.map(() => FAULTS.scrub), facts: null, typed: plugs.map(() => false) };
}
// ---- Math wiring. The plugs keep their colours (each wire's cable), and plug i belongs in the port whose
// colour matches, as in colour wiring; but the ports show only answers (the answer of the plug that
// belongs there), so the facts are the only way to tell. No two answers on a board are the same.
const isMath = () => wiringMode() === 'math';
const STAGE_RANK = { new: 0, learning: 1, known: 2, mastered: 3 };
// the tracker picks one fact per plug, each one's answer different from every other on the board; a
// burnt plug gets the most familiar of them, the bigger product breaking a tie.
// Matched vs typed (M3): a New fact is matched, plug to port (its answer is on the board to learn from);
// a Learning, Known or Mastered fact is typed (recall), and so is a burnt plug's. Which is which is
// decided here, once per board: a miss that drops a fact to New doesn't turn its plug into a matched one.
// P3-1, from wave 1 (r.board): the wave's band picks the facts (warm: every wire; stretch: one wire, the rest
// today's pick), and a matched (New) fact always has at least 3 answer ports showing: decoys near its answer
// (setDecoys). Wave 0 boards are as before.
function setFacts(r) {
  const W = r.wires, picked = [], n = W.plugs.length, band = r.board?.band;
  // no plug straight across from its own port (with 2 or more), so where a port sits says nothing:
  // reshuffle, and if that keeps failing, rotate by one
  const across = (p) => p.some((c, i) => c === W.plugs[i]);
  for (let t = 0; t < 30 && n > 1 && across(W.ports); t++) W.ports = shuffle(W.ports.slice());
  if (n > 1 && across(W.ports)) W.ports = W.plugs.slice(1).concat(W.plugs[0]);
  for (let i = 0; i < W.plugs.length; i++) {
    const taken = new Set(picked.map((f) => f.answer));
    const clash = [];
    for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (taken.has(a * b)) clash.push(makeFact('×', a, b).key);
    for (const g of DIV_FACTS) if (taken.has(g.answer)) clash.push(g.key);   // (#142: and the ÷ facts with an answer already on it)
    const opts = { exclude: clash, ops: ['×'] };
    if (band === 'warm' || (band === 'stretch' && i === 0)) opts.band = band;
    // #142: a ÷ fact at most 1 wire in 3 (Facts.pickWire) and at most 1 a board (a board has up to 4 wires), the rest as before
    if (picked.some((g) => g.op === '÷')) opts.noDiv = true;
    let f = Facts.rec ? Facts.pickWire(opts) : null;
    if (!f || taken.has(f.answer)) {                     // nothing left on the child's open steps: any 1–9 fact with a new answer
      const free = []; for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (!taken.has(a * b)) free.push(makeFact('×', a, b));
      const g = free[Math.floor(Math.random() * free.length)]; f = { ...g, stage: Facts.rec ? Facts.stage(g.key) : 'new', why: 'board' };
    }
    picked.push({ op: f.op, a: f.a, b: f.b, key: f.key, answer: f.answer, stage: f.stage });
  }
  const order = picked.slice().sort((x, y) => STAGE_RANK[y.stage] - STAGE_RANK[x.stage] || y.answer - x.answer);
  const burnt = W.plugs.map((_, i) => i).filter((i) => W.burnt[i]), rest = W.plugs.map((_, i) => i).filter((i) => !W.burnt[i]);
  W.facts = []; [...burnt, ...rest].forEach((i, k) => { W.facts[i] = order[k]; });
  W.typed = W.facts.map((f) => f.stage !== 'new');
  W.missed = false;                                      // a miss on these facts (kept across tries: see fastRepair)
  // which way round a fact is shown (7 × 8 or 8 × 7) is random, so both get practised (#142: a ÷ fact is never turned round)
  W.facts.forEach((f) => { f.flip = f.op === '÷' ? false : Math.random() < 0.5; });
  if (r.board) setDecoys(W);
}
// No free answers (from wave 1): while any plug is matched (a New fact), the board shows at least 3 answers to
// choose from: decoy ports with answers near a matched fact's (7 × 6 = 42: 48 and 36, the table's neighbours),
// taken in turn from each matched fact. Every answer on the board stays distinct (the ❓ ones too). Then the ports
// are shuffled again, none straight across from its own plug.
function setDecoys(W) {
  W.decoys = []; W.ports = W.ports.filter((c) => c < DECOY);
  const matched = W.facts.filter((f, i) => !W.typed[i]);
  if (matched.length) {
    const used = new Set(W.facts.map((f) => f.answer));
    const near = matched.map((f) => {
      const out = [];
      // #142: a ÷ fact's decoys are answers near its own (54 ÷ 6 = 9: 8 and 7), never products that would give it away
      if (f.op === '÷') { for (const d of [-1, 1, -2, 2, -3, 3, -4, 4]) if (f.answer + d >= 1 && f.answer + d <= 9) out.push(f.answer + d); return out; }
      for (const [a, b] of [[f.a, f.b + 1], [f.a, f.b - 1], [f.a + 1, f.b], [f.a - 1, f.b], [f.a, f.b + 2], [f.a, f.b - 2], [f.a + 2, f.b], [f.a - 2, f.b], [f.a + 1, f.b + 1], [f.a - 1, f.b - 1]])
        if (a >= 1 && a <= 9 && b >= 1 && b <= 9) out.push(a * b);
      return out;
    });
    for (let k = 0; matched.length + W.decoys.length < 3 && k < 40; k++) {
      const v = near[k % near.length].find((x) => !used.has(x));
      if (v == null) continue;
      used.add(v); W.decoys.push(v);
    }
  }
  W.ports = W.ports.concat(W.decoys.map((_, k) => DECOY + k));
  const across = (p) => p.some((c, i) => c === W.plugs[i]);
  W.ports = shuffle(W.ports.slice());
  for (let t = 0; t < 30 && W.ports.length > 1 && across(W.ports); t++) W.ports = shuffle(W.ports.slice());
  for (let t = 0; t < W.ports.length && W.ports.length > 1 && across(W.ports); t++) W.ports = W.ports.slice(1).concat(W.ports[0]);
}
// plug i is answered by typing (math wiring): its fact is typed (W.typed), or it's burnt, and it isn't in yet
const typedPlug = (W, i) => !!W.facts && W.link[i] < 0 && (W.burnt[i] || !!W.typed?.[i]);
// the answer port j shows: the answer of the plug that belongs in it (null in colour wiring); a typed
// plug's port shows ❓ until it's answered, so a typed answer can't be found by elimination and copied
// (a decoy port shows its decoy answer, and is never hidden)
const portAnswer = (W, j) => (W.ports[j] >= DECOY ? W.decoys[W.ports[j] - DECOY] : W.facts ? W.facts[W.plugs.indexOf(W.ports[j])].answer : null);
const portHidden = (W, j) => W.ports[j] < DECOY && typedPlug(W, W.plugs.indexOf(W.ports[j]));
const factText = (f) => factStr(f, f.flip);   // (#142: 54 ÷ 6 too)
// a new try at the board (the Quick Fix opening): the clock starts, and the answers so far are cleared
// (a miss isn't: W.missed stays, so leaving after a miss and coming back can't earn a fast repair)
function startBoard(r) {
  const W = r.wires;
  W.t0 = W.last = Facts.now(); W.log = []; W.show = null;
}
// Record an answer on the board: plug i's fact, answered `value`. Thinking time counts: an answer is
// timed from when the board was last free to be answered (W.last: the board opening, or the board's
// previous answer, right or wrong, whichever is later) to the drop or ✔, however long the plug was
// held; so studying the board for 10 s and dragging in 0.5 s is 10.5 s. ms overrides it (tests).
// Through Facts.answer, so it lands in the child's record and that day's practice time.
function recordAnswer(r, i, value, ms) {
  const W = r.wires, now = Facts.now(), f = W.facts[i];
  const t = ms ?? Math.max(0, now - W.last);
  W.last = now;
  const res = Facts.answer(f, value, t);
  W.log.push({ plug: i, key: f.key, value, right: res.right, fast: res.fast, ms: Math.round(t) });
  if (res.right && res.fast) Sparks.burst(r.pos.x, r.pos.y + 3.4, r.pos.z, MATHFIX.sparks, SPARK_GLINT, 7);   // fast: extra gold sparks
  if (res.polished) { Sparks.burst(r.pos.x, r.pos.y + 4.4, r.pos.z, MATHFIX.sparks, SPARK_GLINT, 9); if (!Game.manual) Sfx.find(); }   // #115: a ⭐ polished: a small cheer
  if (!res.right) {                                       // a miss: the plug shows its right answer for a moment
    W.missed = true;
    const until = performance.now() + MATHFIX.show;
    W.show = { plug: i, until };
    setTimeout(() => { if (W.show?.until === until) { W.show = null; if (FixUI.mode === 'wires' && FixUI.r === r) FixUI.renderWires(); } }, MATHFIX.show + 20);
  }
  return res;
}
// was this repair fast: every fact answered right first time, on this try or an earlier one (a 🔌 swap
// answers none), under FACT.fast on average
function fastRepair(W) {
  const L = W.log || [];
  if (!W.facts || W.missed || !L.length || L.some((e) => !e.right)) return false;
  return L.reduce((s, e) => s + e.ms, 0) / L.length < FACT.fast;
}
function randomName() {
  const used = new Set(Game.robots.map((r) => r.name));
  const free = ROBOT_NAMES.filter((n) => !used.has(n));
  return (free.length ? free : ROBOT_NAMES)[Math.floor(Math.random() * (free.length || ROBOT_NAMES.length))];
}
const flatDist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
// The downed robot player h is close enough to deal with (nearest first)
function promptRobot(h) {
  let best = null, bd = REPAIR.promptRange;
  if (h.mech.state === 'down') return null;
  for (const r of Game.robots) { if (r.state !== 'down' || r.repairBy) continue; const d = flatDist(r, h.mech); if (d < bd) { bd = d; best = r; } }
  return best;
}
// choice: 'fix' opens the Quick Fix, 'parts' opens the parts picker.
// name: what to call it once fixed; leave it out and a random one is filled in
// (and the player is offered the chance to type their own).
// picks: with 'parts', a list of part ids takes those straight away (no picker).
function chooseFor(h, r, choice, name, picks) {
  if (!h || !r) return { ok: false, why: 'no robot' };
  if (h.mech.state === 'down') return { ok: false, why: 'powered down' };
  if (r.state !== 'down') return { ok: false, why: 'not down' };
  if (flatDist(r, h.mech) > REPAIR.promptRange) return { ok: false, why: 'too far' };
  if (r.repairBy && r.repairBy !== h) return { ok: false, why: 'busy' };
  if (r.net) return Two.want(h, r, choice, name, picks);   // #167 slice 7: asked of the friend's page
  if (choice === 'parts') {
    if (ROBOT_TYPES[r.type].noParts) return { ok: false, why: 'no parts' };   // #121: a clone drops no part
    if (picks !== undefined) return takeParts(h, r, picks);
    if (h.repair) cancelRepair(h);
    h.repair = { r, kind: 'parts', picks: [], cur: 0 };
    r.repairBy = h;
    if (h.idx === 0) FixUI.openPicker(r);
    return { ok: true };
  }
  if (choice !== 'fix') return { ok: false, why: 'fix or parts' };
  if (h.repair) cancelRepair(h);
  const typed = typeof name === 'string' && name.trim() !== '';
  const mate = Game.squad.includes(r);                  // #59: a powered-down squadmate: a rescue (it keeps its name, its place)
  const own = !ROBOT_TYPES[r.type].noSquad;              // #121: a clone takes no squad place: no name, nobody goes home
  h.repair = { r, kind: 'fix', name: mate ? r.name : typed ? name.trim().slice(0, 12) : own ? randomName() : null, askName: !typed && !mate && own, home: null, rescue: mate };
  r.repairBy = h; r.wires.link.fill(-1);
  // math wiring: the tracker picks the board's facts the first time it's opened (leaving and coming back
  // keeps them); colour wiring has none
  if (isMath()) { if (!r.wires.facts) setFacts(r); }
  else { r.wires.facts = null; r.wires.ports = r.wires.ports.filter((c) => c < DECOY); r.wires.decoys = null; }   // colour wiring: no decoys
  dealPuzzles(r);                                        // P3-1: the board's puzzles, dealt the first time it opens
  startBoard(r);
  // the squad is full: first ask which squadmate goes home (kind 'home'; the robot's clock holds)
  if (Game.squad.length >= REPAIR.squadMax && !mate && own) {
    h.repair.kind = 'home'; h.repair.cur = 0;
    if (h.idx === 0) FixUI.openHome(r);
    return { ok: true, ask: 'home' };
  }
  if (h.idx === 0) FixUI.openWires(r);
  return { ok: true };
}
// Pick the squadmate who goes home to make room, then wire the new robot up. It only goes
// home when the fix is done (fixRobot): backing out of the Quick Fix keeps the squad as it was.
function chooseHome(h, mate) {
  const rp = h.repair;
  if (!rp || rp.kind !== 'home') return { ok: false, why: 'not asking' };
  if (!mate || !Game.squad.includes(mate) || (mate.leader && mate.leader !== h)) return { ok: false, why: 'not in squad' };
  rp.kind = 'fix'; rp.home = mate;
  startBoard(rp.r);                                      // the board opens now: its clock starts here
  if (!Game.manual) Sfx.click();
  if (h.idx === 0) FixUI.openWires(rp.r);
  return { ok: true, home: mate.id };
}
// A squadmate goes home: it beams away in a column of light and leaves the squad (and the
// meadow); the squadmates left close up their places beside the leader.
function sendHome(r) {
  const i = Game.squad.indexOf(r); if (i < 0) return false;
  Game.squad.splice(i, 1);
  Game.squad.forEach((q, k) => { q.ai.slot = k; });
  for (let y = 0; y < 10; y += 2) Sparks.burst(r.pos.x, r.pos.y + y, r.pos.z, 10, SPARK_ZAP, 3);
  Impacts.flash(new V3(r.pos.x, r.pos.y + 3, r.pos.z), 4);
  removeRobot(r);
  if (!Game.manual) Sfx.home();
  Squad.gone(r, 'home');                                 // #58: and out of the saved squad, for good
  return true;
}
// ===========================================================================
// #58: the saved squad. A robot fixed into the squad is a recruit (r.saved false, a chevron on its chip). It earns its
// saved place, becoming a squadbot (r.saved true), when a wave after the one it was recruited in (r.recruitWave) clears
// with it in the squad and running (Squad.earn, from Waves.check). #190 (Daniel's option E): in the endless world there
// are no waves, so a robot fixed into the squad there is a squadbot at once (no recruit stage, no chevron), saved
// straight away with wave 0. Only squadbots are saved, in the child's record
// (fillSquad), each with its own id (r.uid). The save is written when one earns its place (or is fixed in the world), at each wave's end, when one
// is upgraded or mended, when one powers down or is rescued, when one leaves the squad, on pause, on a child switch, and
// when the page is hidden or closed. Guest's squad is never saved.
// What leaves the saved squad for good (Squad.gone, written straight away): destroyMate (its rescue clock ran out:
// 'time'; its parts were taken: 'parts'), sendHome ('home'), and a squadbot that was powered down on its rescue clock
// when the game reloaded ('reload', #76 question 6). Each goes in the record's squadGone, so no merge brings it back.
// ===========================================================================
const Squad = {
  // the record the live squad belongs to: whoever is playing's (null for Guest, nobody, or while Facts.as has another
  // child's record out)
  rec() { const C = Game.child; return C && !C.guest && Facts.child === C && Facts.rec ? fillSquad(Facts.rec) : null; },
  newId() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); },
  // a live squadbot as it's saved
  entry(r) {
    return { id: r.uid, type: r.type, name: r.name, gold: !!r.gold, glow: isHex(r.ownGlow ?? r.glowColor) ? r.ownGlow ?? r.glowColor : null, upg: { plating: r.upg?.plating || 0, job: r.upg?.job || 0 },
      health: Math.round(r.health * 1000) / 1000, damage: Object.fromEntries(AREAS.map((a) => [a, Math.round(r.damage[a] * 1000) / 1000])), down: r.state === 'down', at: r.recruitAt || 0, wave: r.recruitWave || 0 };
  },
  // write the live squad's squadbots into the record and save it. Returns whether it wrote
  sync() {
    const rec = this.rec(); if (!rec) return false;
    rec.squad = Game.squad.filter((r) => r.saved && r.uid).map((r) => this.entry(r)).slice(0, REPAIR.squadMax);
    Facts.save();
    return true;
  },
  // squadmate r has left the squad for good (how: 'time' | 'parts' | 'home'): a squadbot goes in squadGone; then the save
  gone(r, how) {
    const rec = this.rec(); if (!rec) return false;
    if (r.saved && r.uid && !rec.squadGone.some((g) => g.id === r.uid)) { rec.squadGone.push({ id: r.uid, how, at: Facts.now() }); rec.squadGone = rec.squadGone.slice(-SQUAD_SAVE.goneMax); }
    return this.sync();
  },
  // a wave is cleared: every recruit running in the squad that was recruited in an earlier wave has earned its place.
  // end = the wave has just cleared (its end: the save is written even if nobody earned). Returns the ids that earned
  earn(end) {
    const got = [];
    for (const r of Game.squad) if (!r.saved && r.state === 'ally' && Game.wave > (r.recruitWave ?? 0)) { r.saved = true; got.push(r.id); }
    if (got.length || end) this.sync();
    return got;
  },
  // take the live squad out of the meadow without it being destroyed or sent home (a child switch, a restore): keep(r)
  // says which stay. Any Quick Fix or parts pick under way is dropped first
  clear(keep = () => false) {
    for (const h of Game.humans) if (h.repair) cancelRepair(h);
    for (const r of Game.squad.filter((q) => !keep(q))) { Game.squad.splice(Game.squad.indexOf(r), 1); if (r.repairBy) cancelRepair(r.repairBy); removeRobot(r); }
    Game.squad.forEach((q, k) => { q.ai.slot = k; });
    updateHud.squadKey = null;
  },
  // bring whoever is playing's saved squad into the meadow beside the mech. A squadbot saved powered down is lost
  // ('reload'). One already in the meadow (the same id) isn't brought twice. Returns the robots brought
  bring() {
    const rec = this.rec(), out = []; if (!rec || !Game.humans[0]) return out;
    let lost = false;
    for (const e of rec.squad) {
      if (Game.squad.some((q) => q.uid === e.id)) continue;
      if (e.down) { rec.squadGone.push({ id: e.id, how: 'reload', at: Facts.now() }); lost = true; continue; }
      if (Game.squad.length >= REPAIR.squadMax) break;
      out.push(reviveMate(e));
    }
    if (lost) { rec.squadGone = rec.squadGone.slice(-SQUAD_SAVE.goneMax); this.sync(); }
    if (out.length) squadGlow();
    updateHud.squadKey = null;
    return out;
  },
  // the saved squad as the record on this device holds it (for __rb.squadSave): null for Guest or nobody
  saved() {
    const C = Game.child; if (!C || C.guest) return null;
    const r = store.get('facts.' + C.id, null); if (!Facts.valid(r, C)) return null;
    const f = fillSquad(JSON.parse(JSON.stringify(r)));
    return { child: C.id, squad: f.squad, gone: f.squadGone, raw: { squad: r.squad ?? null, squadGone: r.squadGone ?? null } };
  },
};
// the squad's damage saved when the page is hidden or closed (a reload, a tab shut)
document.addEventListener('visibilitychange', () => { if (document.hidden) Squad.sync(); });
addEventListener('pagehide', () => Squad.sync());
// #58: a saved squadbot back in the meadow, as fixRobot leaves a squadmate (without the board, the sounds or the name
// panel): its own id, name, colour, gold, upgrades (squadEnergy: its energy with them) and damage, beside and behind the mech
function reviveMate(e) {
  const p = Game.humans[0].mech, T = ROBOT_TYPES[e.type], k = Game.squad.length;
  let x = p.pos.x, z = p.pos.z;
  for (let t = 0; t < 12; t++) {
    const a = p.legHeading + Math.PI + (k - 1) * 0.7 + (t ? (Math.random() - 0.5) * 1.6 : 0), d = 7 + (t ? Math.random() * 4 : 0);
    x = p.pos.x - Math.sin(a) * d; z = p.pos.z - Math.cos(a) * d;
    if (!obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5)) break;
  }
  const r = spawnRobot(e.type, x, z);
  if (T.flies) { r.lift = T.alt; r.pos.y += T.alt; r.orbitA = 0; }
  if (e.glow) setGlowColor(r, e.glow);
  r.uid = e.id; r.saved = true; r.recruitWave = e.wave; r.recruitAt = e.at;
  r.gold = e.gold; r.downs = 1;                          // (it was beaten once, to be fixed: it drops no repair kit again)
  r.upg = { plating: e.upg.plating, job: e.upg.job };
  r.maxHealth = squadEnergy(r);
  r.state = 'ally'; r.leader = Game.humans[0];
  r.harm = {}; for (const a of AREAS) r.damage[a] = e.damage[a] || 0;
  r.health = clamp(e.health, 1, r.maxHealth);
  r.ai = { think: 0, mode: 'follow', slot: k };
  r.input.throttle = r.input.turn = 0; r.input.boost = false; r.input.attack = false;
  r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow;
  setRobotName(r, e.name);
  Game.squad.push(r);
  r.ownGlow = r.glowColor;
  return r;
}
function cancelRepair(h) {
  const rp = h.repair; if (!rp) return;
  rp.r.repairBy = null; h.repair = null;
  if (h.idx === 0 && (FixUI.mode === 'wires' || FixUI.mode === 'parts' || FixUI.mode === 'home')) FixUI.close();
}
// In the picker: tap a part to pick it, tap again to put it back. A pick past
// the robot's take limit (takeMaxOf: 2, or 1 for a drone) is refused (buzz, the tiles shake).
function pickPart(h, id) {
  const rp = h.repair; if (!rp || rp.kind !== 'parts') return 'not taking';
  if (!rp.r.parts.includes(id)) return 'not on this robot';
  const i = rp.picks.indexOf(id);
  if (i >= 0) { rp.picks.splice(i, 1); if (!Game.manual) Sfx.click(); return 'off'; }
  if (rp.picks.length >= takeMaxOf(rp.r)) { if (!Game.manual) Sfx.buzz(); return 'full'; }
  rp.picks.push(id);
  if (!Game.manual) Sfx.plug();
  return 'on';
}
// One wire: plug index -> port index. A wire in the wrong colour buzzes, sparks
// and springs back out; the robot stays down. The last right wire fixes it.
// Math wiring: dropping plug i on port j answers plug i's fact with port j's answer, recorded with its
// time (recordAnswer; ms overrides the time, for tests). A wrong one is a miss: the plug shows its
// right answer for a moment. A typed plug (or a burnt one) and its port (❓) can't be answered by a wire.
function connectWire(h, r, plug, port, ms) {
  const W = r.wires;
  if (!h.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  if (!(plug >= 0 && plug < W.plugs.length && port >= 0 && port < W.ports.length)) return 'no such wire';
  if (W.link[plug] >= 0 || W.link.includes(port)) return 'taken';
  if (W.burnt[plug]) {                                   // a charred plug won't go in: patch it first
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 8, SPARK_HOT, 4);
    if (!Game.manual) Sfx.buzz();
    return 'burnt';
  }
  if (typedPlug(W, plug)) { if (!Game.manual) Sfx.buzz(); return 'typed'; }   // tap it and type the answer
  if (W.facts && portHidden(W, port)) { if (!Game.manual) Sfx.buzz(); return 'hidden'; }
  if (W.facts) recordAnswer(r, plug, portAnswer(W, port), ms);
  if (W.plugs[plug] !== W.ports[port]) {
    r.wrongWires++;
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 12, SPARK_ZAP, 5);
    if (!Game.manual) Sfx.buzz();
    return 'wrong';
  }
  W.link[plug] = port;
  Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 6, SPARK_ZAP, 3);
  if (!Game.manual) Sfx.plug();
  if (boardDone(r)) fixRobot(h, r);
  return 'ok';
}
// A burnt plug: a 🔌 from the bag swaps in a new wire at once ('new'); with no 🔌, each tap
// strips some char off ('scrub', FAULTS.scrub taps) until it's clean ('clean'). Either way the
// plug then goes in like any other. Math wiring has no scrubbing: with no 🔌 the plug's fact is
// typed in instead ('type': typeAnswer), and a right answer snaps it into its port.
function patchWire(h, r, plug) {
  const W = r.wires;
  if (!h.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  if (!(plug >= 0 && plug < W.plugs.length)) return 'no such wire';
  if (!W.burnt[plug]) return 'not burnt';
  if (W.facts && !(Game.bag.wiring > 0)) return 'type';
  if (Game.bag.wiring > 0) {
    Game.bag.wiring--; if (!Game.bag.wiring) delete Game.bag.wiring;
    W.burnt[plug] = false;
    Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 14, SPARK_MEND, 4);
    if (!Game.manual) Sfx.mendParts();
    return 'new';
  }
  W.scrub[plug]--;
  Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 6, SPARK_HOT, 3);
  if (W.scrub[plug] > 0) { if (!Game.manual) Sfx.scrub(); return 'scrub'; }
  W.burnt[plug] = false;
  if (!Game.manual) Sfx.plug();
  return 'clean';
}
// Math wiring, a typed plug (a Learning / Known / Mastered fact, or a burnt plug): type its fact. Right:
// any char is gone and the wire snaps into its port ('ok'; the last one fixes the robot). Wrong: a miss
// (as a wrong wire is: recorded, re-queued by the tracker), the plug shows its right answer for a moment
// and stays loose ('wrong'). Recorded like a wire (recordAnswer), timed the same way.
function typeAnswer(h, r, plug, value, ms) {
  const W = r.wires;
  if (!h.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  if (!W.facts) return 'not math';
  if (!(plug >= 0 && plug < W.plugs.length)) return 'no such wire';
  if (W.link[plug] >= 0) return 'taken';
  if (!typedPlug(W, plug)) return 'not typed';
  if (value === '' || value == null) return 'empty';
  const res = recordAnswer(r, plug, Number(value), ms);
  if (!res.right) {
    r.wrongWires++;
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 12, SPARK_ZAP, 5);
    if (!Game.manual) Sfx.buzz();
    return 'wrong';
  }
  W.burnt[plug] = false;
  W.link[plug] = W.ports.indexOf(W.plugs[plug]);
  Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 14, SPARK_MEND, 4);
  if (!Game.manual) Sfx.plug();
  if (boardDone(r)) fixRobot(h, r);
  return 'ok';
}
function fixRobot(h, r) {
  const rp = h.repair; h.repair = null; r.repairBy = null;
  // P3-1: the fix's time, from the board opening (this try) to the reboot, with its slot counts (Game.fixes keeps them all)
  const B = r.board, W = r.wires, now = Facts.now();
  Game.lastFix = { ms: Math.max(0, Math.round(now - (W.t0 ?? now))), math: W.plugs.length, puzzles: B?.puzzles?.length ?? 0, types: B?.puzzles?.map((q) => q.type) ?? [],
    wrong: B?.puzzles?.reduce((s, q) => s + q.wrong, 0) ?? 0, wiring: W.facts ? 'math' : 'colour', wave: Game.wave, band: B?.band ?? null, target: B?.target ?? null, at: now };
  Game.fixes.push(Game.lastFix);
  if (B) Facts.addFix(Game.lastFix.ms);                  // #48: a ramp fix's time, in the child's record (wave 0 writes nothing)
  if (Game.squad.includes(r)) { rescueMate(r); if (h.idx === 0) FixUI.close(); return; }   // #59: a rescued squadmate
  Two.fixed(r);
  World.beat(r);                                         // #198: a world robot fixed: gone for good, saved (before Squad.sync)
  if (ROBOT_TYPES[r.type].vanish) { cloneFixed(h, r); return; }                           // #121: a clone vanishes
  if (ROBOT_TYPES[r.type].boss) { bossFixed(h, r); return; }                              // #122: the Knight: its part and trophy
  // the squad was full: the one picked goes home now (#59: unless the squad has lost one since, a downed squadmate's clock
  // running out mid-fix, so there's room already)
  if (rp.home && Game.squad.length >= REPAIR.squadMax) sendHome(rp.home);
  // a fast math repair: it comes back gold, with more health, and the wave's clear screen gets a 🌟
  r.gold = fastRepair(r.wires);
  // a squadmate is tougher than the glitched robot it was: ALLY.energy × its type's energy (not the wave's toughened one)
  r.maxHealth = Math.round(ROBOT_TYPES[r.type].health * ALLY.energy);
  if (r.gold) { r.maxHealth = Math.round(r.maxHealth * MATHFIX.health); setGlowColor(r, MATHFIX.gold); Game.waveStats.fast++; }
  r.state = 'ally'; r.health = r.maxHealth; r.leader = h;
  r.harm = {}; for (const a of AREAS) r.damage[a] = 0;   // #59: no damage yet (its harm as a squadmate sets the board if it powers down)
  r.upg = { plating: 0, job: 0 };                        // G3: its own garage upgrades start at none
  // #58: a recruit, until it earns its place; #190: in the world a squadbot at once (no waves to earn it in)
  r.uid = Squad.newId(); r.saved = !!Game.world; r.recruitWave = Game.wave; r.recruitAt = Facts.now();
  r.ai = { think: 0, mode: 'follow', slot: Game.squad.length };
  r.input.throttle = r.input.turn = 0; r.input.boost = false; r.input.attack = false;
  r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow;   // its own colour (or gold), held steady (the glitch flicker is gone)
  setRobotName(r, rp.name);
  Game.squad.push(r);
  if (r.saved) Squad.sync();                             // #190: a world squadbot saved straight away (Guest: nothing)
  r.ownGlow = r.glowColor; squadGlow();                  // G4: gold plating's glow on the newcomer too
  Sparks.burst(r.pos.x, r.pos.y + 3.5, r.pos.z, 50, SPARK_ZAP, 9);
  if (!Game.manual) Sfx.fixed();
  if (h.idx === 0) { if (rp.askName) FixUI.openName(r); else FixUI.close(); }
  Game.waveStats.fixed++; Waves.check();
}
// G3: a squadmate's energy with its plating: its squadmate energy (ALLY.energy × its type's, × MATHFIX.health if
// gold), SQUAD_UP.energy more a level, worked out unrounded and rounded once
const squadEnergy = (r) => Math.round(ROBOT_TYPES[r.type].health * ALLY.energy * (r.gold ? MATHFIX.health : 1) * (1 + SQUAD_UP.energy * (r.upg?.plating || 0)));
// what squadmate r's upgrades do now: energy, and its job (ram damage, rifle range m, scout range m or chain bounces)
function squadEffects(r) {
  const J = SQUAD_JOB[r.type];
  const job = { ram: ramDamage(r), range: r3(sniperRange(r)), scout: r3(scoutRange(r)), chain: bounceChain(r), kick: flankDmg(r), link: r3(linkRange(r)) }[J.what];   // (#120: kick, the flanker's; #123: link, the satellite's range)
  return { maxHealth: r.maxHealth, job: { what: J.what, value: job } };
}
function setRobotName(r, name) {
  r.name = name;
  const md = r.model;
  if (!md.label) {
    md.label = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false, transparent: true }));
    md.label.scale.set(5, 1.25, 1); md.label.position.y = md.barY + 1.1; md.label.renderOrder = 7; md.root.add(md.label);
  }
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.font = '900 72px "Titan One", "Asap", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#14182a'; g.strokeText(name, 256, 66);
  g.fillStyle = r.glowColor || ALLY.color; g.fillText(name, 256, 66);     // in its glow colour, like its HUD tag
  md.label.material.map?.dispose(); md.label.material.map = new THREE.CanvasTexture(c); md.label.material.map.colorSpace = THREE.SRGBColorSpace; md.label.material.needsUpdate = true;
}
// Take the picked parts (ids from r.parts) into the bag; the rest is scrapped
// with the robot. Every check runs before anything changes, so a refusal leaves
// the robot down where it was and the bag as it was.
function takeParts(h, r, picks) {
  if (!Array.isArray(picks) || !picks.length) return { ok: false, why: 'pick a part' };
  if (picks.length > takeMaxOf(r)) return { ok: false, why: 'too many', max: takeMaxOf(r) };
  if (new Set(picks).size !== picks.length) return { ok: false, why: 'same part twice' };
  if (!picks.every((id) => r.parts.includes(id))) return { ok: false, why: 'not on this robot' };
  if (r.repairBy) cancelRepair(r.repairBy);
  Two.fixed(r);
  if (!Game.squad.includes(r)) World.beat(r);            // #198: a world robot taken apart: gone for good, saved
  for (const id of picks) { Game.bag[id] = (Game.bag[id] || 0) + 1; Garage.collect(id, r.type); }
  // a part that `unlocks` a weapon (the Sniper's 🔭 scope: the rail gun) makes it selectable
  const unlocked = picks.map((id) => PARTS[id].unlocks).filter((w) => w && WEAPON[w] && !Game.unlocked.has(w));
  for (const w of unlocked) unlockWeapon(w);
  destroyMate(r, 'parts');                               // #59: a powered-down squadmate taken apart is destroyed (gone for good)
  removeRobot(r);
  Game.waveStats.taken++; Waves.check();
  Sparks.burst(r.pos.x, r.pos.y + 2.5, r.pos.z, 45, SPARK_HOT, 8);
  if (!Game.manual) Sfx.salvage();
  return { ok: true, took: picks.slice(), scrapped: r.parts.filter((id) => !picks.includes(id)), unlocked };
}
function unlockWeapon(w) {
  Game.unlocked.add(w);
  updateHud.newWpn = w;                                  // its slot pulses on the HUD
  if (!Game.manual) Sfx.newWeapon();
}
// Take a robot out of the meadow for good (taken apart, or sent home), and free what it built:
// its own materials, every mesh geometry (each robot builds fresh ones) and its sprite materials;
// the cached mat() materials and three's shared sprite geometry stay
function removeRobot(r) {
  const i = Game.robots.indexOf(r); if (i >= 0) Game.robots.splice(i, 1);
  freeModel(r.model);
}
function freeModel(md) {
  scene.remove(md.root);
  md.glow.dispose(); md.armour.dispose(); md.label?.material.map?.dispose(); md.treads?.tex.dispose();   // (#121: a clone's tracks)
  md.root.traverse((o) => { if (o.isMesh) { if (!o.geometry.userData.shared) o.geometry.dispose(); } else if (o.isSprite) o.material.dispose(); });   // (#124: a model's geometry is shared)
}
// #124: robot r, built in code because its model wasn't in yet when it came (a squad restored as the pilot is picked, a
// fast first wave), puts its model on once it is: the same glow colour and name tag, the code-built one freed
function reskin(r) {
  const T = ROBOT_TYPES[r.type], old = r.model, md = T.build(T.paint);
  if (!md.model) { freeModel(md); return; }
  md.root.position.copy(old.root.position); md.root.rotation.copy(old.root.rotation); md.root.visible = old.root.visible;
  freeModel(old); scene.add(md.root); r.model = md;
  setGlowColor(r, r.glowColor);
  if (r.name) setRobotName(r, r.name);
}
// A squadmate's brain: the same 20 Hz think and the same input fields as a
// glitched robot, but it walks to its slot beside and behind its leader.
function allyAI(r, dt) {
  const inp = r.input, lead = r.leader?.mech || Game.humans[0]?.mech;
  inp.boost = false; inp.attack = false;
  if (!lead) { inp.throttle = inp.turn = 0; return; }
  const [sx, sb] = SQUAD_SLOTS[r.ai.slot % SQUAD_SLOTS.length], h = lead.legHeading;
  // #270: its leader near a tower (byTower), or was within the last SQUAD_REJOIN s (rejoin): for the walk round the
  // leader's side (below)
  const byTower = Game.world && !!World.inTower(lead.pos.x, lead.pos.z, -SQUAD_TOWER_NEAR);
  r.ai.offTower = byTower ? 0 : (r.ai.offTower ?? Infinity) + dt;
  const rejoin = Game.world && r.ai.offTower < SQUAD_REJOIN;
  // #270: settled where it rocked (below), it stays put, facing the way its leader faces, until its leader walks on or
  // turns (its slot moves), or it's moved off the spot
  const hold = r.ai.hold;
  if (hold && (Math.hypot(lead.pos.x - hold.lx, lead.pos.z - hold.lz) > 1.5 || Math.abs(wrapAngle(h - hold.lh)) > 0.5 || Math.hypot(r.pos.x - hold.x, r.pos.z - hold.z) > 2)) {
    // (and on from a hold away from a tower, it walks round the leader's side for SQUAD_REJOIN s too (below): held in front
    // of player 1 out in the open, player 1 turning on 0.6 rad left it in front still, and it rocked and was held again,
    // 15 m off its slot. Decision (a): back in its slot once player 1 walks on or turns)
    r.ai.hold = null; if (!byTower) r.ai.offTower = 0;
  }
  if (r.ai.hold) { inp.throttle = 0; inp.turn = clamp(-wrapAngle(h - r.legHeading) * 2.5, -1, 1); inp.aimYaw = r.legHeading; r.ai.mode = 'idle'; return; }
  const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  let tx = lead.pos.x + rx * sx - fx * sb, tz = lead.pos.z + rz * sx - fz * sb;
  // #245: in the world, a slot that falls in a tower its leader isn't in moves in towards the leader until it's clear of
  // the tower's walls (it can't stand in there, and World.round leaves alone a tower its target is in); with the leader
  // right by the wall, all the way in to the leader. (Leaving out "right by" too left a Charger's slot in the tower with
  // player 1 3 m out from its wall: hand-back 2)
  // #262: with the leader in a tower, its slot comes in towards the leader until it's in that tower, clear of its walls
  // by as much (outside it, or in among its wall circles, it stood behind the wall from its leader)
  const pad = -(r.spec.radius + 1.5), lt = Game.world && World.inTower(lead.pos.x, lead.pos.z, 0);
  let pulled = false;
  for (let k = 0; Game.world && k < 12; k++) {
    if (lt) { if (World.inTower(tx, tz, -pad) === lt) break; }
    else if (!World.inTower(tx, tz, pad)) break;
    tx += (lead.pos.x - tx) / (12 - k); tz += (lead.pos.z - tz) / (12 - k); pulled = true;
  }
  // #262 (#284's review): one doorway for the squad. Outside its leader's tower, a mate gives the door to a squadmate
  // further in than it is (in the doorway, or just past it or in front of it) and waits at its own spot out in front of the
  // door (World.doorWait) instead, settled there. Every mate made for the one spot in front of the door, and the first one
  // in stopped in the doorway, so the later ones drove circles round that spot for good
  const wait = lt && !World.inTower(r.pos.x, r.pos.z, 0) && World.doorAhead(r, lt, Game.squad.filter((q) => q !== r && q.state === 'ally' && (q.leader?.mech || Game.humans[0]?.mech) === lead));
  // (its spot on the side of the door its slot is on, from where the leader faces, so it doesn't cross the doorway's lane)
  if (wait) { const side = Math.sign((sx || SQUAD_SLOTS[0][0]) * (rx * -lt.nz + rz * lt.nx)) || 1, w = World.doorWait(lt, r.ai.slot, r.spec.radius, side); tx = w.x; tz = w.z; pulled = false; }
  const dx = tx - r.pos.x, dz = tz - r.pos.z, dist = Math.hypot(dx, dz);
  // #304: where its leader last turned round (0.5 rad or more). Decision (a) lets it be parked off its slot after player 1
  // turns round, until player 1 moves 1.5 m. Walked on past that and still more than 6 m from its slot (far; the slot as
  // pulled in above, so a mate stuck behind player 1 in a doorway with its slot in the tower is as before), it isn't held
  // (below) and goes round its leader when its leader is in its way (r.ai.orbit, below): a Ninja left in front of player 1 by a tower door
  // after player 1 turned round and walked out rocked again at the next stop, still by the tower, and was held 12-14 m off
  let tn = r.ai.turnAt;
  if (!tn || Math.abs(wrapAngle(h - tn.h)) >= 0.5) tn = r.ai.turnAt = { x: lead.pos.x, z: lead.pos.z, h };
  const far = Game.world && dist > 6 && Math.hypot(lead.pos.x - tn.x, lead.pos.z - tn.z) > 1.5;
  // #304 (PR #309's reviews): the way it goes round its leader while far (r.ai.orbit, below), kept until it isn't far any
  // more or its leader walks on 1 m or turns 0.3 rad
  const ob0 = r.ai.orbit;
  if (ob0 && (!far || Math.hypot(lead.pos.x - ob0.lx, lead.pos.z - ob0.lz) > 1 || Math.abs(wrapAngle(h - ob0.lh)) > 0.3)) r.ai.orbit = null;
  // #245: a slot pulled in inside the back-off ring (the leader by a wall) can't be reached without coming nose to nose,
  // so follow pulled the mate in and back-off pushed it out for ever. At the ring with its pulled slot inside it, it's in
  // its slot. (Only a pulled slot: every other slot is as before, the meadow's included)
  // Not while it's more than 1.5 m inside a tower its leader isn't in: out of the door first (wayOut, below), or it went
  // idle in there (hand-back 2). On the doorstep it can stop: player 1 stood 3 m out from the door leaves no room past
  const ring = MECH.radius + r.spec.radius + 2.5, mt = Game.world && World.inTower(r.pos.x, r.pos.z, 0), stuckIn = !!mt && mt !== lt;
  const deep = stuckIn && World.inTower(r.pos.x, r.pos.z, 1.5) === mt;
  // #262: with the leader in a tower, only from in there or from in front of its door (not from behind its wall)
  const inLead = !lt || mt === lt || World.doorLined(r.pos.x, r.pos.z, lt, r.spec.radius);
  const atRing = pulled && !deep && inLead && Math.hypot(tx - lead.pos.x, tz - lead.pos.z) < ring && Math.hypot(lead.pos.x - r.pos.x, lead.pos.z - r.pos.z) < ring + 1;
  // #317: a slot pulled in off a tower's wall, its leader and itself outside every tower: within 3 m of it, it's in its slot.
  // By the wall, a Ninja came within 2-3 m of it and missed the 1.5 m ring; round's corner then sent it off 8-11 m and
  // back, round and round, settling only after 30-40 s or never (the slot is a stand-in by the wall already)
  // Only with the tower in its way there (World.round has a corner for it): stopped 3 m short with the way clear, the first
  // mate stood in the others' way, and a Charger went round them by the doorway for 17 s (PR #334's review)
  const near = pulled && !lt && !mt && dist < 3 && !!World.round(r, { pos: { x: tx, z: tz } });
  let err;
  if (dist < 1.5 || atRing || near) { inp.throttle = 0; err = wrapAngle(h - r.legHeading); r.ai.mode = 'idle'; }   // in its slot: face the way the leader faces
  else {
    // walk round the leader and the other squadmates, not through them
    const bodies = [{ x: lead.pos.x, z: lead.pos.z, r: MECH.radius + 1.5 }, ...Game.squad.filter((q) => q !== r).map((q) => ({ x: q.pos.x, z: q.pos.z, r: q.spec.radius + 0.5 }))];
    // #245: a tower between it and its slot: round it by a corner first (World.round, as a Bouncer chasing its foe does,
    // #231), and out of the door first from inside a tower its leader isn't in (World.wayOut). It steered straight at the
    // slot, so with the leader past a tower it stood behind the tower's wall
    // #262: its leader in a tower (its slot in there too, above): in at that tower's door (World.wayIn). round leaves alone a
    // tower its target is in, so it steered straight at the slot and pushed on the wall, turning back and forth
    let via = !Game.world ? null : stuckIn ? World.wayOut(r.pos.x, r.pos.z, r.spec.radius)
      : lt && !wait ? World.wayIn(r.pos.x, r.pos.z, lt, r.spec.radius) : World.round(r, { pos: { x: tx, z: tz } });
    // #270 (PR #294's review): just after its leader was near a tower (rejoin, not byTower: with the leader still near one, it
    // brought new rocking at the door in 3 of 144 cases), with the leader close and between it and its
    // slot: round the leader's side first, outside the back-off ring. Mates may stop in front of player 1 by a tower; player 1
    // turning round and walking on past one left it ahead with its slot behind player 1, out in the open, and it walked at
    // player 1, backed off at the ring and came on again for good (held there, before: 12 m off its slot)
    // #304 (PR #309's reviews): far (above), round its leader instead, on a circle just outside the back-off ring (r.ai.orbit),
    // when its way to its slot (or to round's corner of a tower) runs into its leader: a step at a time round the circle,
    // the way that's shorter unless the circle that way runs into a tower (then the other way; and if both do, the way whose
    // circle is clear of towers as far as where its way on would be clear), until its way on is clear of its leader (by
    // more than it took to start). The way round is kept (above), so it doesn't swap from one side to the
    // other as it goes. Walking round the side as just after a tower, worked out afresh each step, the spot by the leader's
    // side fell in front of the tower when player 1 stood a few metres out with its back to it: round's corner then took
    // it off the other way, and back, and it never settled (70 throttle flips in 120 s); or it came nose to nose with
    // player 1, backed off and came on again, 14 m off its slot. Not on its way out of or into a tower (wayOut, wayIn)
    let side = false, orbit = false;
    const touch = MECH.radius + r.spec.radius + 0.5;
    if (far && !stuckIn && !(lt && !wait)) {
      const g = via || { x: tx, z: tz }, ex = g.x - r.pos.x, ez = g.z - r.pos.z, ed = Math.hypot(ex, ez) || 1;
      const px = lead.pos.x - r.pos.x, pz = lead.pos.z - r.pos.z, along = (px * ex + pz * ez) / (ed * ed), cr = Math.abs(ex * pz - ez * px) / ed;
      let ob = r.ai.orbit;
      if (along > 0 && along < 1 && cr < touch + (ob ? 1.5 : 0.5)) {
        const R = ring + 1.5, am = Math.atan2(-px, -pz), d = wrapAngle(Math.atan2(g.x - lead.pos.x, g.z - lead.pos.z) - am);
        // (clear that way: no step round the circle in a tower all the way to the spot by the leader its way on points at;
        // or, failing both ways, (part) no step in a tower as far as the spot from where its way on is clear of its leader)
        const clear = (s, part) => { const span = s * d > 0 ? Math.abs(d) : 2 * Math.PI - Math.abs(d);
          for (let a = 0.3; a < span; a += 0.3) {
            const vx = lead.pos.x + Math.sin(am + s * a) * R, vz = lead.pos.z + Math.cos(am + s * a) * R;
            if (World.inTower(vx, vz, pad)) return false;
            if (!part) continue;
            const wx = g.x - vx, wz = g.z - vz, wd = Math.hypot(wx, wz) || 1, qx = lead.pos.x - vx, qz = lead.pos.z - vz, al = (qx * wx + qz * wz) / (wd * wd);
            if (!(al > 0 && al < 1 && Math.abs(wx * qz - wz * qx) / wd < touch + 1.5)) return true;
          }
          return true; };
        if (!ob) { const s0 = Math.sign(d) || Math.sign(sx) || 1, s = clear(s0) ? s0 : clear(-s0) ? -s0 : clear(s0, true) ? s0 : clear(-s0, true) ? -s0 : 0;
          if (s) ob = r.ai.orbit = { s, lx: lead.pos.x, lz: lead.pos.z, lh: h }; }
        if (ob) { const q = am + ob.s * 0.7; via = { x: lead.pos.x + Math.sin(q) * R, z: lead.pos.z + Math.cos(q) * R }; orbit = true; }
      } else if (ob) r.ai.orbit = null;
    }
    if (!orbit && rejoin && !byTower && !via) {
      const px = lead.pos.x - r.pos.x, pz = lead.pos.z - r.pos.z, along = (px * dx + pz * dz) / (dist * dist), cr = (dx * pz - dz * px) / dist;
      if (along > 0 && along < 1 && Math.abs(cr) < ring + 0.5 && Math.hypot(px, pz) < ring + 4) {
        const s = -Math.sign(cr) || Math.sign(sx) || 1;
        via = { x: lead.pos.x - dz / dist * s * (ring + 1.5), z: lead.pos.z + dx / dist * s * (ring + 1.5) }; side = true;
      }
    }
    const gx = via ? via.x - r.pos.x : dx, gz = via ? via.z - r.pos.z : dz;
    const raw = wrapAngle(Math.atan2(-gx, -gz) - r.legHeading);
    // (#304: going round its leader, not bent off it (the circle keeps clear of it); and turned the way it's going when that's
    // well off its nose, or when a squadmate or a wall bent it in at its leader: bent straight ahead, nose to nose with
    // player 1, it backed off and came on again for good)
    err = avoid(r, raw, via ? Math.hypot(gx, gz) : dist, orbit ? bodies.slice(1) : bodies, !via || side || orbit);   // (round's corner, not bent off the wall circles: #231)
    if (orbit) { const ox = lead.pos.x - r.pos.x, oz = lead.pos.z - r.pos.z, oh = r.legHeading + err, ux = -Math.sin(oh), uz = -Math.cos(oh);
      if (Math.abs(raw) > 1.2 || (ox * ux + oz * uz > 0 && Math.abs(ox * uz - oz * ux) < touch && Math.hypot(ox, oz) < ring + 1)) err = raw; }
    // #262: off to its spot by the door, it turns that way first. Facing in at the door, the door's wall circles, player 1
    // and the mate in the doorway bent it straight back in, so it pushed in at player 1 and backed off for good
    if (wait && Math.abs(raw) > 1.2) err = raw;
    inp.throttle = Math.abs(err) > 1.3 ? 0.2 : clamp(dist / 6, 0.25, 1);
    inp.boost = dist > 14 && Math.abs(err) < 0.4;                        // sprint to catch up
    // nose to nose with the leader: back off instead of shoving the mech. (On its way out of a tower, only when it's about
    // to touch: the back-off ring held it 3-4 m inside the door behind player 1 standing just out of it, hand-back 2. #262:
    // nor on its way to its spot by the door, past player 1 standing just inside it: it went forward and back for good)
    const lx = lead.pos.x - r.pos.x, lz = lead.pos.z - r.pos.z, ld = Math.hypot(lx, lz) || 1;
    // #270: in the world, between touching and the back-off ring, only when the way it's steering runs into the leader: its
    // way to its slot passing beside the leader, it backed off at the ring, came on again and backed off for good
    // (anywhere in the world, as settling below: Daniel's decision (a), 2026-12-03. The meadow is as before)
    const hd = r.legHeading + err, ux = -Math.sin(hd), uz = -Math.cos(hd);
    const into = !Game.world || ld < touch || (lx * ux + lz * uz > 0 && Math.abs(lx * uz - lz * ux) < touch);
    if (ld < (stuckIn || wait ? touch : ring) && into && (-lx * Math.sin(r.legHeading) - lz * Math.cos(r.legHeading)) / ld > 0.3) { inp.throttle = -0.6; inp.boost = false; }
    r.ai.mode = 'follow';
    // #270: by a tower, with its leader standing still, follow and back off could take turns for good: pushing past a
    // leader standing in the doorway it was stuck behind, or at the back-off ring with its way to its slot past the leader,
    // forward and back 20-60 times in 20 s. Its throttle flipped between forward and back 4 times in any 8 s while its leader
    // stayed put (not 1 m on, not turned) and it stayed within 3.5 m: it settles there (r.ai.hold, above). Anywhere in the
    // world, out in the open too, where the same rocking came after player 1 turned round: Daniel's decision (a), 2026-12-03.
    // There it may be held in front of player 1 or on the wrong side until player 1 walks on 1.5 m or turns 0.5 rad. (The
    // meadow is as before). Not while it walks round player 1's side just after a tower, or after a hold out in the open
    // (rejoin, away from a tower): held then, a mate still working round player 1 after a walk out of a tower was parked
    // 5-12 m off its slot with player 1 8 m on (3 of 392 walk-on legs; finding 1 of PR #294's first review again)
    if (Game.world && !(rejoin && !byTower) && !far) {
      let k = r.ai.rock;
      if (!k || Math.hypot(lead.pos.x - k.lx, lead.pos.z - k.lz) > 1 || Math.abs(wrapAngle(h - k.lh)) > 0.3 || Math.hypot(r.pos.x - k.x, r.pos.z - k.z) > 3.5)
        k = r.ai.rock = { t: 0, f: [], last: 0, x: r.pos.x, z: r.pos.z, lx: lead.pos.x, lz: lead.pos.z, lh: h };
      const sg = inp.throttle > 0.05 ? 1 : inp.throttle < -0.05 ? -1 : 0;
      k.t += dt; if (sg && k.last && sg !== k.last) k.f.push(k.t); if (sg) k.last = sg;
      while (k.f.length && k.f[0] < k.t - 8) k.f.shift();
      if (k.f.length >= 4) { r.ai.hold = { x: r.pos.x, z: r.pos.z, lx: lead.pos.x, lz: lead.pos.z, lh: h }; r.ai.rock = null; inp.throttle = 0; inp.boost = false; r.ai.mode = 'idle'; }
    } else r.ai.rock = null;
  }
  inp.turn = clamp(-err * 2.5, -1, 1);
  inp.aimYaw = r.legHeading;
}

// Glow is gameplay, so it's simulated (and testable), not just drawn.
// Glitched: jumps between near-dark and far past the bloom threshold, faster
// when winding up or charging. Down: dark, then blinks as the reboot nears.
function robotGlow(r, dt) {
  if (r.state === 'glitched') {
    const T = ROBOT_TYPES[r.type];
    r.glowMode = 'flicker';
    (T.flicker || glitchFlicker)(r, dt, T.hot(r));
  } else if (r.state === 'ally') { r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow; }
  else if (r.downT > ROBOT.warnTime || r.repairBy) { r.glowMode = 'off'; r.glow = 0.03; }
  else { r.glowMode = 'blink'; const hz = 1.5 + (ROBOT.warnTime - r.downT) * 1.5; r.glow = Math.sin(r.t * hz * Math.PI * 2) > 0.3 ? 3.5 : 0.03; }
}

// The glitched flicker (the Charger's, the drones' and the Bouncer's): jumps between
// near-dark and far past the bloom threshold, faster when it's about to attack.
function glitchFlicker(r, dt, hot) {
  r.flickT -= dt;
  if (r.flickT <= 0) {
    const u = Math.random();
    r.flickT = hot ? 0.03 + Math.random() * 0.05 : 0.04 + Math.random() * 0.14;
    r.glow = u < 0.3 ? 0.04 : u < 0.42 ? 0.6 : hot ? 6 + Math.random() * 2 : 2.8 + Math.random() * 2.4;
  }
}
// The Sniper's tell: its eye stutters in pairs (blink-blink, pause), twice as fast while
// it aims, and every so often a pair drops out
function stutterGlow(r, dt, hot) {
  const P = hot ? 0.45 : 0.9, u = (r.t % P) / P, cyc = Math.floor(r.t / P);
  const skip = (cyc * 7919 + r.id * 104729) % 5 === 0;
  r.glow = !skip && (u < 0.12 || (u > 0.24 && u < 0.36)) ? (hot ? 6.5 : 4.5) : 0.05;
}

// a ring champion whose ring is out of the loaded chunks (never a squadmate's: a fixed champion in the squad goes where
// the squad goes). Only a won ring keeps its champion then (#201, #218): ringGone takes any other ring's with its chunk
function ringUnloaded(r) { return !!r.ring && !!Game.world && !Game.squad.includes(r) && !World.rings.has(r.ring); }
// #230: a won ring's champion left glitched holds still while its ring is away (as #201 holds a downed one's clock): its
// brain off (tick) and its legs stopped, so it's still inside the ropes, where ringTick last held it, when the ring loads
function ringHeld(r) { return r.state === 'glitched' && ringUnloaded(r); }

function robotTick(r, dt) {
  if (r.net) { Two.puppetTick(r, dt); return; }          // #167 slice 7
  const T = ROBOT_TYPES[r.type];
  r.t += dt;
  if (r.state === 'down') {
    r.input.throttle = r.input.turn = 0; r.input.boost = false;
    // the clock holds while someone is fixing it, and (#201) while a ring champion's ring is out of the loaded chunks:
    // a champion beaten and left behind is still down, to fix or salvage, when the player comes back (never a squadmate's:
    // a fixed champion downed in the squad has its rescue clock as any squadmate has)
    if (!r.repairBy && !ringUnloaded(r)) r.downT -= dt;
    if (r.downT <= 0) { if (Game.squad.includes(r)) { destroyMate(r, 'time'); return; } reboot(r); }   // (#59: a squadmate nobody rescued is gone)
  }
  if (ringHeld(r)) { r.input.throttle = r.input.turn = 0; r.input.boost = r.input.attack = false; r.speed = r.turnVel = 0; r.push.set(0, 0, 0); }   // #230
  // a Bouncer mid-hop moves itself along its arc; everything else walks (or flies) like a mech
  const mx0 = r.pos.x, mz0 = r.pos.z;
  if (T.move?.(r, dt)) { if (Game.world && r.type === 'ninja') World.cpKeep(r, mx0, mz0); }   // #271: a Ninja's dash stops at a checkpoint's safe zone
  else {
    const x0 = r.pos.x, z0 = r.pos.z;
    mechTick(r, dt);
    if (Game.world) World.keepOut(r, x0, z0);   // #217: a roaming robot doesn't wander in through a tower's door
    if (Game.world) World.cpKeep(r, x0, z0);   // #271 (choice 1 C): nor into a checkpoint's safe zone
    if (T.tick) T.tick(r, dt); else r.lift = Math.max(0, r.lift - 14 * dt);   // drones hold their height; anything else drops to the ground
    r.pos.y += r.lift;
  }
  robotGlow(r, dt);
  // electromagnetic shock drains away; while it's loaded the robot crackles blue
  if (r.shock > 0) {
    r.shock = Math.max(0, r.shock - ROBOT.shockFade * dt);
    if (Math.random() < r.shock / ROBOT.shockMax * 0.5) Sparks.burst(r.pos.x + (Math.random() - 0.5) * 2, r.pos.y + ROBOT_TYPES[r.type].hitY + (Math.random() - 0.5) * 2, r.pos.z + (Math.random() - 0.5) * 2, 2, SPARK_ZAP, 3);
  }
  // sparks: a glitched robot spits them often, a downed one now and then (#59: and a hurt squadmate, under
  // MATE_DOWN.hurt of its energy, spits hot ones as often as a glitched robot)
  r.sparkT -= dt;
  if (r.sparkT <= 0) {
    const g = r.state === 'glitched', hurt = r.state === 'ally' && r.health < r.maxHealth * MATE_DOWN.hurt, h = r.legHeading, [bw, bd, by, br] = T.sparkBox, sn = T.sparkN ?? 1;
    r.sparkT = g || hurt ? 0.2 + Math.random() * 0.7 : 0.8 + Math.random() * 1.6;
    const lx = (Math.random() - 0.5) * bw, lz = (Math.random() - 0.5) * bd, y = r.pos.y + by + Math.random() * br;
    Sparks.burst(r.pos.x + lx * Math.cos(h) + lz * Math.sin(h), y, r.pos.z - lx * Math.sin(h) + lz * Math.cos(h), Math.max(1, Math.round((g || hurt ? 4 + Math.floor(Math.random() * 6) : r.gold ? 5 : 2) * sn)), r.gold && !hurt ? SPARK_GLINT : g && Math.random() < 0.5 ? SPARK_ZAP : SPARK_HOT, g || hurt ? 6 : 3);
    const k = loud(r.pos); if (g && k > 0) Sfx.zap(k);
  }
  r.hitFlash = Math.max(0, r.hitFlash - dt * 6);
}

// A charging robot that reaches a mech rams it. Checked before the bodies are
// pushed apart, with a reach past that separation distance. (#59: a squadmate on the ground gets rammed too.)
function rams() {
  for (const r of Game.robots) {
    if (r.state !== 'glitched' || r.net || r.ai.mode !== 'charge' || r.speed < 5) continue;
    for (const m of [...Game.mechs, ...Game.squad]) {
      if (m.type && (m.state !== 'ally' || m.air || ROBOT_TYPES[m.type].flies)) continue;
      const dx = m.pos.x - r.pos.x, dz = m.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
      if (m.state === 'down' || d > (m.type ? m.spec.radius : MECH.radius) + r.spec.radius + 0.6) continue;
      const k = clamp(r.speed / r.spec.boostSpeed, 0, 1);
      hurtMech(m, Math.round(10 + 10 * k) * linkHit(r), 'ram');   // (#123: × a satellite's link)
      const kb = m.fx?.push ?? 1;   // (B2: × the leg shape's knock-back)
      m.push.x += dx / d * 7 * k * kb; m.push.z += dz / d * 7 * k * kb;
      r.push.x -= dx / d * 8; r.push.z -= dz / d * 8; r.speed = 0;     // it bounces off
      r.ai.mode = 'recover'; r.ai.t = 1.6;
      Sparks.burst(r.pos.x + dx / d * 2.5, r.pos.y + 2.2, r.pos.z + dz / d * 2.5, 30, SPARK_HOT, 9);
      if (!Game.manual) Sfx.ram();
      break;
    }
  }
}
// Keep bodies apart: a light robot gives way to a heavy mech. A Bouncer mid-hop is above
// it all; a drone keeps its height (lift) as it's nudged. #280: so does a body in a jump (a mech's spring legs or jets, a
// clone's jump: its hop, rise()). A jump that can clear the other (hopOver: its peak gets the feet over the other's top, the
// peak test #46's jumpPass makes for a prop) goes by jumpPass's rule: in the air beside it, rising, it isn't pushed (the way
// over); with the feet above its top it passes over it untouched; with the feet below its top over its footprint (its own
// radius round the centre: rising into it, coming down onto it) or coming down beside it, the two are eased apart on its
// arc: what came closer since the last tick is pushed apart as ever, and the overlap left shrinks by SEP_EASE m/s, so the
// one that gives way slides out from under rather than jumping; if a third body or a wall holds the other back, the jumper
// takes the rest itself (at most SEP_EASE m/s). Landing still inside the other (eased: the pairs it's been over or beside
// in the air), they're eased apart the same until clear. A jump that can't
// clear it is pushed apart as ever, still on its arc. (Was: every push put a jumping mech's feet back on the ground, and the
// next tick's mechTick put it back up on its arc; then, in #288's review: passing over it whole, it came down through the
// robot's body and landed inside it, and the push popped the robot up to 3.2 m aside in one tick.) (#236: a roaming robot, or any glitched Bouncer, pushed in through a tower's door is put
// back, as keepOut puts back a step: a Charger beside a roaming Bouncer at a door shoved it inside, past keepOut)
function separate(dt = 1 / 60) {
  const bodies = [...Game.mechs.map((m) => [m, MECH.radius, m.peer ? 1e-4 : 0.2]), ...Game.robots.filter((r) => !r.air && !r.under && !(ROBOT_TYPES[r.type].high && r.lift > SATELLITE.reach)).map((r) => [r, r.spec.radius, r.net ? 1e-4 : ROBOT_TYPES[r.type].weight ?? 0.8])];   // (#122: a Knight's own; #123: a satellite up in the sky is over it all; #141: the Centipede underground is under it all)
  const was = Game.world ? bodies.map(([B]) => [B.pos.x, B.pos.z]) : null;
  const here = new Set(bodies.map(([B]) => B)), ease = [], shoved = [];
  for (const [B] of bodies) if (B.eased) for (const Y of B.eased.keys()) if (!here.has(Y)) B.eased.delete(Y);   // (#280: gone, or up or under now)
  for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) {
    const [A, ra, wa] = bodies[a], [B, rb, wb] = bodies[b];
    const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d = Math.hypot(dx, dz) || 1e-3, min = ra + rb;
    if (d >= min) { A.eased?.delete(B); B.eased?.delete(A); continue; }
    // #280: a jump that can clear the other (X over Y), or a pair one of them was over or beside in the air (eased: how far
    // they were still overlapping after last tick's push, so the easing never lets them come closer)
    const X = hopOver(A, B) ? A : hopOver(B, A) ? B : null, Y = X === A ? B : A;
    const J = X || (A.eased?.has(B) ? A : B.eased?.has(A) ? B : null), E = J && (J.eased ||= new Map()), k = J === A ? B : A;
    let o = min - d;
    if (E) {
      const left = E.get(k) ?? o;
      if (X && (groundH(X.pos.x, X.pos.z) + X.hop.y >= groundH(Y.pos.x, Y.pos.z) + sepTop(Y)            // feet above its top: over it
        || d >= (X === A ? rb : ra) && !(X.hop.v < 0))) { E.set(k, o); continue; }                       // beside it, rising: the way over
      // (#288's second review: SEP_EASE·dt nearer clear than last tick each tick, whatever came closer since, a walk
      // included: was at most that in all, so a held walk took most of it. Checked again after every push below: ease)
      const T = Math.max(0, Math.min(o, left) - SEP_EASE * dt); o -= T; E.set(k, T); ease.push([J, k, min, T, J === A ? wa : wb]);
    }
    let sa = wa / (wa + wb), sb = wb / (wa + wb);
    // #296 (Daniel's yes: item 2): a jump still in the air takes none of the push off a robot it's coming down on (or
    // beside); the robot slides out from under it all, so the jump lands where its arc goes. Its small share each tick
    // held it back, and a running jump onto a downed Charger came down about 1.3 m short of where it lands with nothing
    // there. A robot held back (a rock, a tower's wall, a second robot behind it) still leaves the jumper the rest, eased
    // (below). (Not off a two-player peer's robot: its host moves it)
    if (E && J.hop?.y > 0 && k.type && !k.net) { sa = J === A ? 0 : 1; sb = 1 - sa; }
    A.pos.x -= dx / d * o * sa; A.pos.z -= dz / d * o * sa; B.pos.x += dx / d * o * sb; B.pos.z += dz / d * o * sb;
    A.pos.y = groundH(A.pos.x, A.pos.z) + rise(A); B.pos.y = groundH(B.pos.x, B.pos.z) + rise(B);
    // (#296: how far a player's mech was pushed back off a downed robot here, in case the robot turns out pinned: below)
    if (was && !E) { const M = !A.type ? A : !B.type ? B : null, Q = M === A ? B : A, s = M === A ? -o * sa : o * sb;
      if (M && !M.peer && Q.type && Q.state === 'down' && !Q.net) shoved.push([M, Q, dx / d * s, dz / d * s, min]); }
  }
  // #296: a robot a jump is coming down on (or landed in: eased) is held off rocks and props too, as off a tower's walls,
  // so the jumper takes the rest itself (below): a Hopper 2 jump onto a downed Charger with a rock just behind it pushed it
  // up to 1.15 m into the rock. A downed robot is held off them too, anywhere in the world (#303's first review: it has no
  // walk to take it back out, so a mech's push on a doorstep crowd left it 0.1 to 0.16 m into a rock beside the door)
  const held = new Set(ease.map((e) => e[1])), pinned = new Set();
  if (was) bodies.forEach(([B, rb], i) => {
    if (!B.type) return;
    const px = B.pos.x, pz = B.pos.z, t = World.inTower(px, pz, 0);
    if (!World.keepOut(B, was[i][0], was[i][1])) { offWalls(B, rb, held.has(B) || B.state === 'down'); return; }
    // #259: put back, it gives way sideways along the doorstep instead (its push in turned along the door face), so a mech
    // driving straight in at a robot dead centre on the doorstep slides past it: the push there had nothing sideways in it,
    // the robot was put back every tick and the mech never got in. Away from whatever pushed it, else away from the
    // doorway's middle. The spot must be outside every tower and no further into a mech than where it was put back; else
    // a half or a quarter of the way, else it stays put back. #283 (Daniel's pick B): a crowd across the doorstep let it
    // through too. It was moved only to a spot no further into any other body or wall circle (#278's review), so three or
    // four downed robots side by side boxed the middle one in and player 1 was still outside after 10 s. Now the robot it
    // gives way into is shoved on along the door face ahead of it (and the one beyond that), and one that meets a wall
    // circle slides round the outside of it, away from the tower, instead of stopping (giveWay). (Not a two-player peer's
    // robot: its host moves it)
    const ux = -t.nz, uz = t.nx, dx = px - B.pos.x, dz = pz - B.pos.z, inw = -(dx * t.nx + dz * t.nz), side = dx * ux + dz * uz;
    if (!B.net && inw > 1e-6) {
      const s = Math.sign(side) || Math.sign((B.pos.x - t.x) * ux + (B.pos.z - t.z) * uz) || 1, k = side + s * inw;
      let gave = false; for (const f of [1, 0.5, 0.25]) if (giveWay(bodies, i, k * f, t)) { gave = true; break; }
      // (#296's first review: pinned only touching one of this tower's wall circles. A robot that couldn't give way for
      // any other reason, mid-doorway with a neighbour against the mech, was pinned too; the mech sank into it, and then
      // #278's rule refused every neighbour's give-way, so six Bouncers across a 16 or 20 m doorstep locked solid)
      if (!gave && obstacles.some((o) => o.wall && Math.abs(o.x - t.x) <= t.w / 2 + 1 && Math.abs(o.z - t.z) <= t.w / 2 + 1 && Math.hypot(o.x - B.pos.x, o.z - B.pos.z) < o.r + rb + 0.05)) pinned.add(B);
    }
    B.pos.y += rise(B);
  }); else for (const [B, rb] of bodies) if (B.type && held.has(B)) offWalls(B, rb, true);
  // #296 (Daniel's yes, item 5): a downed robot pinned on a doorstep (put back off the doorway, with no way to give way
  // along it, and touching one of the tower's wall circles: wedged at a corner) doesn't push player 1's mech back off it until the mech is PIN_SINK m
  // into it. Driving in stop-start (the stick pushed and released every 0.75 s), the mech never got above ~1.4 m/s; each
  // push took it ~0.27 m further between two Bouncers wedged at the doorway's corners, and once it stopped they pushed it
  // all the way back out again, so player 1 was still outside after 30 s. A held drive already sinks ~0.2 m into them
  // going through. The robot itself is never moved further into the mech (#278).
  // (#296's second review: only while the mech is squeezed between it and something else that holds, on its far side: another
  // pinned robot or a wall circle (squeezed). That is the gap PIN_SINK lets a mech through, between two Bouncers wedged at
  // a 12 m doorway's corners. A downed Knight wedged at a 16 or 20 m corner, a Minion on the doorstep's other side, left a
  // gap far too narrow to squeeze through; pinned, the Knight held the mech 0.25 m into it instead of pushing it round,
  // and player 1 was still out after 80 s where main gets in at ~31 s)
  // (#296's third review: the push-back is capped at this tick's push, so PIN_SINK is how far the push itself may take the
  // mech in, not a bound on how deep it ends up: a third body, or the other pinned robot, can leave it deeper, as on main.
  // Pushed out to PIN_SINK the whole way instead, the mech between two downed Snipers wedged at a 12 m doorway's corners
  // was pushed out of each one into the other, tick after tick, and player 1 was still out after 80 s where main gets in at
  // ~12.5 s)
  const rOf = new Map(bodies.map(([B, r]) => [B, r]));
  const squeezed = (M, Q) => {
    const qx = Q.pos.x - M.pos.x, qz = Q.pos.z - M.pos.z, qd = Math.hypot(qx, qz) || 1e-3, rm = rOf.get(M);
    const far = (x, z, r) => { const ex = x - M.pos.x, ez = z - M.pos.z, d = Math.hypot(ex, ez); return d > 1e-3 && d < rm + r + 0.05 && (ex * qx + ez * qz) / (d * qd) < -PIN_FAR; };
    for (const Z of pinned) if (Z !== Q && far(Z.pos.x, Z.pos.z, rOf.get(Z))) return true;
    return obstacles.some((o) => o.wall && far(o.x, o.z, o.r));
  };
  for (const [M, Q, x, z, min] of shoved) if (pinned.has(Q) && squeezed(M, Q)) {
    M.pos.x -= x; M.pos.z -= z;
    const ex = M.pos.x - Q.pos.x, ez = M.pos.z - Q.pos.z, d = Math.hypot(ex, ez) || 1e-3, o = Math.min(min - d - PIN_SINK, Math.hypot(x, z));   // (never further back than this tick's push)
    if (o > 0) { M.pos.x += ex / d * o; M.pos.z += ez / d * o; }
    M.pos.y = groundH(M.pos.x, M.pos.z) + rise(M);
  }
  // #280 (#288's second review): an eased pair still further in than its push left it (the other was pushed back into it
  // by a third body, or put back off a tower's walls: a downed robot with another just behind it gave way ~0.08 m a tick
  // and the mech stood up to 3 m inside it for over a second): the jumper takes the rest itself, at most SEP_EASE·dt a
  // tick over all its pairs, on its arc. (Not a two-player peer's mech or robot: its own screen or its host moves it)
  const took = new Map();
  for (const [J, Y, min, T, w] of ease) {
    const dx = J.pos.x - Y.pos.x, dz = J.pos.z - Y.pos.z, d = Math.hypot(dx, dz);
    let o = min - d; const c = Math.min(o - T, SEP_EASE * dt - (took.get(J) || 0));
    if (w > 1e-3 && d > 1e-3 && c > 1e-9) {
      const x0 = J.pos.x, z0 = J.pos.z;
      J.pos.x += dx / d * c; J.pos.z += dz / d * c; J.pos.y = groundH(J.pos.x, J.pos.z) + rise(J); took.set(J, (took.get(J) || 0) + c); o -= c;
      // #296: a jumping robot (a Copier clone) is put back off a tower's walls and rocks after this move too, and never
      // moved in through a door (this pass runs after keepOut and offWalls)
      if (J.type && !J.net) {
        offWalls(J, J.spec.radius, true);
        if (Game.world && World.inTower(J.pos.x, J.pos.z, 0) && !World.inTower(x0, z0, 0)) { J.pos.x = x0; J.pos.z = z0; J.pos.y = groundH(x0, z0) + rise(J); }
        o = min - Math.hypot(J.pos.x - Y.pos.x, J.pos.z - Y.pos.z);
      }
    }
    if (J.eased?.has(Y)) J.eased.set(Y, Math.max(0, o));
  }
}
// #283 (Daniel's pick B): body bodies[i] (a robot put back off tower t's doorway) gives way k m along t's door face
// (separate()). A downed world robot it would go further into is shoved on along the face ahead of it, just clear, and
// that one shoves the next the same way; each slides round the outside of a wall circle it meets (rollWalls). None may end
// in a tower, go further into any other body (a mech, a robot that's up, a squadmate, a two-player peer's robot, a flier)
// or be shoved twice; else nothing moves and it returns false
function giveWay(bodies, i, k, t) {
  const ux = -t.nz, uz = t.nx, moved = [], seen = new Set();
  const go = (j, k) => {
    const [B, rb] = bodies[j], x0 = B.pos.x, z0 = B.pos.z;
    if (seen.has(B)) return false; seen.add(B);
    const p = rollWalls(x0, z0, x0 + ux * k, z0 + uz * k, rb, t); if (!p || World.inTower(p[0], p[1], 0)) return false;
    moved.push([B, x0, z0, B.pos.y]); B.pos.x = p[0]; B.pos.z = p[1]; B.pos.y = groundH(p[0], p[1]) + (j === i ? 0 : rise(B));
    for (let c = 0; c < bodies.length; c++) {
      const [C, rc] = bodies[c], min = rb + rc; if (c === j) continue;
      const ex = C.pos.x - p[0], ez = C.pos.z - p[1], d = Math.hypot(ex, ez);
      if (d >= min - 1e-6 || min - d <= min - Math.hypot(C.pos.x - x0, C.pos.z - z0) + 1e-6) continue;   // (no further into it)
      if (!C.type || C.net || C.state !== 'down' || Game.squad.includes(C) || ROBOT_TYPES[C.type].flies) return false;
      const a = ex * ux + ez * uz, b = ex * t.nx + ez * t.nz, dir = Math.sign(a) || Math.sign(k), need = dir * Math.sqrt(Math.max(0, min * min - b * b)) - a;
      if (need * dir > 1e-6 && !go(c, need)) return false;
    }
    return true;
  };
  if (go(i, k)) return true;
  for (let j = moved.length - 1; j >= 0; j--) { const [B, x, z, y] = moved[j]; B.pos.x = x; B.pos.z = z; B.pos.y = y; }
  return false;
}
// #283 (Daniel's pick B): a robot of radius rb stepping from (x0, z0) to (x, z) along tower t's door face: where it ends,
// sliding round the outside of a wall circle it would go into (round its curve as far as the step was long, the way away
// from the tower) instead of stopping, then out of any other wall circle straight away from its middle; null if it can't.
// #296: a rock or a prop's circle the same as a wall circle (a test rock 1.5 m beside a door corner had downed robots
// slid 0.14 to 0.37 m into it, back and forth)
function rollWalls(x0, z0, x, z, rb, t) {
  const L = Math.hypot(x - x0, z - z0), near = obstacles.filter((o) => Math.hypot(o.x - x0, o.z - z0) < o.r + rb + L + 2);
  for (const o of near) {
    const min = o.r + rb;
    if (Math.hypot(x - o.x, z - o.z) >= min - 1e-9) continue;
    const ax = x0 - o.x, az = z0 - o.z, a0 = Math.hypot(ax, az); if (a0 < 1e-6) return null;
    let best = null;
    for (const sg of [1, -1]) {
      const th = sg * L / min, c = Math.cos(th), s = Math.sin(th), qx = o.x + (ax * c - az * s) / a0 * min, qz = o.z + (ax * s + az * c) / a0 * min;
      const out = (qx - t.x) * t.nx + (qz - t.z) * t.nz;
      if (!best || out > best[2]) best = [qx, qz, out];
    }
    x = best[0]; z = best[1]; break;
  }
  // (#296, Daniel's pick: the tower's wall wins. The last two passes are over its wall circles alone, so with no room between a
  // rock and a wall circle it ends out of the wall circle, in the rock if it must)
  for (let pass = 0; pass < 4; pass++) for (const o of near) {
    if (pass >= 2 && !o.wall) continue;
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), min = o.r + rb;
    if (d < min - 1e-9) { if (d < 1e-6) return null; x = o.x + dx / d * min; z = o.z + dz / d * min; }
  }
  return [x, z];
}
// #280: how high body b is over the ground under it: a drone's or satellite's lift, plus a jump's height (a mech's or a
// clone's hop; a two-player peer's mech carries its friend's hop)
const rise = (b) => (b.lift || 0) + (b.hop?.y > 0 ? b.hop.y : 0);
// #280: the top of body b for something jumping over it: a robot's head (ROBOT_TYPES.top), a mech's head as a Bouncer lands
// on it (landY's 7.8), and the same 7.8 for a type with none (the clone, a mech's body; a drone or a satellite low enough to
// push, which no jump clears)
const sepTop = (b) => (b.type ? ROBOT_TYPES[b.type].top : null) ?? 7.8;
// #280: how fast (m/s) two bodies a jump has been over or beside are eased apart (separate(): ~0.2 m a tick at 60 a second,
// so neither jumps aside)
const SEP_EASE = 12;
// #296 (item 5): how far (m) a player's push may take its mech into a downed robot pinned on a doorstep before the robot
// pushes it back (separate(): the push-back is never more than that tick's push, so the mech can end deeper when another
// body pushes it in; a held drive through two Bouncers wedged at a 12 m doorway's corners already goes ~0.2 m in)
const PIN_SINK = 0.25;
// #296 (the second review): how far round the far side of the mech (the cosine against the pinned robot's way, negated)
// the other body that holds must be for the mech to count as squeezed (separate(): 0.5, over 120 degrees from it; 0.4 to
// 0.7 all give the same times on the 12 m Bouncer rows; at 0.5, Knight crowds too wide to squeeze past, stuck on main too, never pin)
const PIN_FAR = 0.5;
// #280: whether body a is in a jump whose peak gets its feet over body b's top (separate(): it goes over b by jumpPass's rule)
const hopOver = (a, b) => { const J = a.hop; if (!(J?.y > 0)) return false; return (J.v > 0 ? J.y + J.v * J.v / (2 * UPGRADE.gravity) : J.peak) >= sepTop(b); };
// #259 (#278's review): a world robot the pushing apart left in a tower's wall circle is moved straight out of it, unless
// that puts it in a tower. A mech sliding past robots on a doorstep shoved a downed one aside into the doorway's corner circle
// (0.13 to 0.16 m in), and a downed robot has no walk to take it back out. (Not a two-player peer's robot: its host moves
// it; nor a flier that's up: #306, a downed Satellite slid along a 12 m tower's door face 3 to 4 m off its middle line went
// 0.09 to 0.12 m into a corner circle, so a downed flier is moved out too). #296: out of rocks' and props' circles there too (wedged between a rock and a door's corner circle it
// was put back into the rock), as mechTick moves a robot out of them; and with `rocks`, anywhere (the meadow included)
function offWalls(B, rb, rocks = false) {
  if (B.net || ROBOT_TYPES[B.type].flies && B.state !== 'down' || !rocks && !World.inTower(B.pos.x, B.pos.z, -(WORLD.inside.wallR + rb))) return;   // (near a tower's walls only)
  const x0 = B.pos.x, z0 = B.pos.z;
  // (#296, Daniel's pick: the tower's wall wins. The last two passes are over the wall circles near alone, so a downed Knight
  // or Charger wedged between a rock and a door's corner circle with no room ends out of the wall circle, in the rock if it must)
  const walls = [], push = (o) => {
    const dx = B.pos.x - o.x, dz = B.pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + rb;
    if (d < min && d > 1e-6) { B.pos.x = o.x + dx / d * min; B.pos.z = o.z + dz / d * min; }
  };
  for (let pass = 0; pass < 2; pass++) for (const o of obstacles) {
    if (!pass && o.wall && Math.abs(o.x - x0) < o.r + rb + 8 && Math.abs(o.z - z0) < o.r + rb + 8) walls.push(o);
    push(o);
  }
  for (let pass = 0; pass < 2; pass++) for (const o of walls) push(o);
  if (B.pos.x === x0 && B.pos.z === z0) return;
  if (Game.world && World.inTower(B.pos.x, B.pos.z, 0)) { B.pos.x = x0; B.pos.z = z0; return; }
  B.pos.y = groundH(B.pos.x, B.pos.z) + rise(B);   // (#296: a jumping clone keeps its height)
}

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

// ===========================================================================
// #167 slice 1: the endless world, a mode next to the waves (WorldPick on the pilot pick). The mech drives through
// seeded chunks that never end: six places (mountains, a city, a junkyard, a desert, snowy mountains and caves), parts
// lying on the ground and glitched robots roaming. No waves: a beaten robot is fixed into the squad (cap 3) or taken
// apart as ever, its board set for wave 1 (fixWave). Every chunk's random numbers come from (seed, cx, cz), never from a
// shared stream, so a chunk is the same whatever order the chunks load in (Wild World's way). The parts found go in the
// bag and the trophies as a meadow find does (Garage.collect(part, 'meadow')). #189: and each one's key goes in a saved
// child's record (world.taken, World.take), so it never comes back after a reload. #190: a robot fixed into the squad
// here is saved straight away, in the record's squad as a waves squadbot is (fixRobot). #200: a boxing ring won goes in the
// record too (world.rings, World.ringWin), so it pays once, even after a reload. #198: and so do the robots beaten here
// (world.gone, World.beat) and the props smashed (world.broken, World.smashed): neither comes back after a reload. Nothing
// else here is saved.
// ===========================================================================
const WORLD = {
  seed: 167, chunk: 96, seg: 24,               // 96 m chunks on a 4 m grid
  load: 2, keep: 3,                            // chunks within 2 of a player load (5 x 5); past 3 they go
  cell: 260, blend: 80,                        // place cells (m) and the blend at their borders
  start: 28, startBlend: 30, startClear: 50,   // the start: flat out to 28 m, blended by 58 m, nothing standing within 50 m
  fog: [50, 175],                              // (the meadow's is 60-210: the loaded edge is at least 192 m off)
  // #194 (Daniel's 1A): from the mode's Ninja level (NINJA.from, level 3 at 300 m; Easy's MODES.easy.ninja, level 6 at 750 m)
  // a Ninja crew is one more type in a chunk's seeded pick (World.robotTypes), so about 1 in 5 robot chunks out there: the
  // waves' minions (minionsFor the level: 2, then 3 from NINJA.more, level 5 at 600 m). The pick is made by the level of
  // the spot the robot comes out at, so no crew stands nearer. `crewRoom`: m kept clear round the spot in a chunk that
  // reaches that level (World.crewMay; its minions stand 4 m behind the Ninja), as a boss's `clear`
  robots: { chance: 0.5, cap: 8, types: ['charger', 'sniper', 'bouncer', 'drone'], away: 75, roam: 40, crewRoom: 8 },
  parts: { n: 1, junkyard: 2 },
  // #191 (Daniel's A then v): repair kits out in the world. One kit in every chunk, at a seeded spot a mech can stand on (as
  // its part is), and both more kits and stronger kits farther out, by the level (World.level). Starting values, tuned at
  // the playtest:
  //   n:     the kits every chunk has (A: one in every chunk)
  //   more:  on top of those, one extra kit by a seeded roll per chunk (World.kitsAt: the same chunks after a reload) under
  //          more × (level − 1) at the chunk's middle, at most max: the chance rises with the level, the way the boss chance
  //          does (0 at level 1, max by level 21, 3 km out, where robot toughness tops out too)
  //   mend:  a world kit mends HEAL.kit × World.tough(level at the kit): it grows with the level the way robot toughness does
  //          (75 at level 1, +10% a level, 3x by 3 km). A kit a world robot drops mends by the level that robot came out at
  //   tries: random spots tried before a scan of the chunk, so every chunk gets its kit
  // A kit picked up isn't saved: it comes back when its chunk loads again (the parts as they were before #189)
  kits: { n: 1, more: 0.03, max: 0.6, tries: 40 },
  // #197 (Daniel's D: both B and C): the parts on the ground give more farther out, by the level at the chunk's middle
  // (World.partsAt; the same levels that make robots tougher, one every 150 m):
  //   every / most:  B: one extra part in a chunk for every `every` levels (600 m) past the start, at most `most` extra (so
  //                  up to 4 in a chunk, 5 in a junkyard, from level 13, 1.8 km out). The chunk's first part (first two in
  //                  a junkyard) is at the same spot, with the same key, as before; the extras come after it ('cx,cz:p1'..)
  //   rareFrom / rare / rareMax:  C: from level rareFrom (750 m out) each ground part (the extras too) may be one of the
  //                  rarer parts a boxing ring pays (`kinds`), the chance rare × (level − rareFrom + 1): 5% at level 6,
  //                  rising 5% a level to at most rareMax, 50% at level 15 (2.1 km). Its own seeded roll per part, so a
  //                  part's spot is as before; only its kind may change
  partsFar: { every: 4, most: 3, rareFrom: 6, rare: 0.05, rareMax: 0.5, kinds: ['ram', 'scope', 'rotor', 'spring', 'jetboots', 'solar'] },
  city: { block: 48, street: 14 },
  cave: { chance: 0.75, hw: 7, back: 28, roof: 12, wall: 6, top: 18, flat: 30, blend: 8, keep: 0.2 },   // (#247 keep: World.sync's margin, m)
  // #167 slice 6 (the boys' "the farther you go the darker it gets"; Q7: "the mech gets headlights so the boys can still see
  // deep in, with the light shrinking as it gets darker"): depth 0 at a cave's door to 1 as far back as a mech gets, by how
  // far in player 1's mech is (World.depthAt). At the deepest:
  //   sun / sky / air: how much is left of the sun, of the light from the sky, and of the sky's and the haze's own colours
  //   far:       where the haze is thick (m; at the door it's the world's own, fog[1])
  //   on:        the headlights are full on by this depth (from off at the door, as the dark comes)
  //   reach / wide / beam: the headlights' reach (m), half-width (rad) and strength: all shrink as it gets darker, never to
  //              nothing [at the door, deepest]
  //   lamp:      the two lamps on the front of the torso (its own frame); the light comes from `high` m over and `rear` m
  //              behind them, so it lights the mech too and stays wide on a near wall; ahead: the beam meets the ground that far out (m) with the aim
  //              level, and goes up and down with it; fall: how fast the light falls off (0: evenly lit
  //              to the edge of its reach, so neither the mech nor a near wall is dazzling);
  //              under: the camera is all the way under the roof with the mech this far in (m)
  dark: { sun: 0.04, sky: 0.3, air: 0.015, far: 70, on: 0.3, reach: [60, 34], wide: [1.05, 0.82], beam: [8.5, 6.5], soft: 0.6, fall: 0, lamp: [0.95, 0.75, -1.75], high: 3, rear: 7, under: 12, ahead: 16 },
  // #167 slice 2 (Q2: "robot toughness and bosses scale with distance"; the boys' "the farther out you go in the world the
  // harder it gets", and their drawing 3: a small building, a bigger one with a few robots, then a huge satellite boss linked
  // to a crowd of robots). Every number here is a starting value, tuned at the playtest. Distance from the start stands in
  // for the wave, for toughness, bosses and the facts asked at a fix (World.level; nothing of it is saved):
  //   step:    a level every `step` m out: level 1 within `step` m of the start, level 2 out to 2 × step, and so on
  //   tough:   × a world robot's health: 1 + tough × (level - 1), at most toughMax (level 21, 3 km out, at 150 m a level);
  //            × the mode's health on top (Waves.health: Hard's 1.25), as a wave's robots are. Its own curve, not the
  //            waves' (Waves.tough tops out at 1.4 by wave 6), so it keeps getting harder for 3 km
  //   boss:    from level `from` (BOSS_WAVE.every: where the waves' first boss comes) a chunk may be a boss's in place of its
  //            roaming robot: a seeded roll per chunk (World.bossAt: the same chunks after a reload) under chance + more ×
  //            (level - from), at most max. The boss, the Knight, the Centipede or Razor (seeded: #363, a third each), is as tough as its level. With it,
  //            from the level the mode's satellite comes on (Normal's SATELLITE.from, wave 5; Easy's 7), a satellite that links
  //            to it, and from level from + escorts.every, escorts round it (one more each escorts.every levels, at most
  //            escorts.max): the drawing's crowd. At most `cap` boss groups out at once (inside robots.cap)
  //   bar:     m: the boss bar shows for a world boss this near player 1 (a far one in a loaded chunk doesn't keep it up)
  //   facts:   #193 (Daniel's C and (ii)): the band (PACE's warm / mix / stretch) the tracker picks a roaming robot's facts
  //            by, from the level it came out at (r.wlevel, as its toughness): the last whose `from` it has reached. Warm out
  //            to 1 km (levels 1-7), mix 1-2 km (levels 8-14), stretch from level 15 (2,100 m) on, spread over toughness's
  //            3 km. Only the facts step up: the board keeps wave 1's shape (fixWave: 1 math wire + 2 puzzles, small
  //            puzzles, 15 s) everywhere, and a world boss keeps its own boss board (bossPlan), band and all
  harder: { step: 150, tough: 0.1, toughMax: 3, bar: 110,
    facts: [{ from: 1, band: 'warm' }, { from: 8, band: 'mix' }, { from: 15, band: 'stretch' }],
    boss: { from: BOSS_WAVE.every, chance: 0.12, more: 0.03, max: 0.35, cap: 2, types: ['knight', 'centipede', 'razor'], clear: 9,
      escorts: { every: 2, max: 3, types: ['charger', 'sniper', 'bouncer'], ring: 10 } } },
  // #167 slice 3: boxing / battle rings (Q4 (e): "the boxing/battle rings out in the world (page 1)"). The boys' page 1 is a
  // "Boxing or Battle Ring" with a robot holding a sword and fists inside the ropes, and their pick: "an arena you step into
  // for a fight, and winning it gives a lot of parts". So: a ring is a square of canvas with a post at each corner and three
  // ropes a side; inside it waits its champion, the robot with the sword in its fist (the Knight). Step in through the
  // ropes (or hit it) and the fight starts: the ropes glow red, a bell rings, and the champion can't leave the ring. Beat
  // it and the ring pays out a lot of parts at once, into the bag and the trophies; then fix it on its board or take it apart
  // as ever. Every number is a starting value, tuned at the playtest:
  //   chance:  a chunk's own seeded roll (World.ringAt: the same chunks after a reload), never a chunk with a cave or a boss
  //   away:    m: no ring this near the start; and never nearer than the boss level (WORLD.harder.boss.from): its champion
  //            is a boss (the Knight, its sword its rare part), so rings come no nearer than bosses do (World.ringAway)
  //   half:    m: half the ring's side (the posts at its corners); flat/blend: the ground flattened round its middle, as a
  //            cave's (flat past the corners and the 4 m ground grid, so the canvas lies flat on it)
  //   tough:   the champion's health: the Knight's × tough × the toughness of the ring's level (World.tough) × the mode's,
  //            so it's always far tougher than a roaming robot there (a Knight is 500 to a Charger's 100)
  //   pay:     the parts it pays: n, one more each `every` levels past 1, at most max, seeded from `pool` (every part a robot
  //            that isn't a boss can be taken apart for; a boss's rare part still comes only from fixing the boss)
  rings: { chance: 0.1, away: 160, half: 14, flat: 26, blend: 7, type: 'knight', tough: 0.6, ropes: [1.9, 3.3, 4.7], post: 5.6,
    pay: { n: 6, every: 2, max: 12, pool: ['armour', 'battery', 'motor', 'wiring', 'ram', 'scope', 'rotor', 'spring', 'jetboots', 'solar'] } },
  // #167 slice 4: city insides (the boys' "make it so that you can go inside the buildings and add some people in every
  // building"; Q6: "friendly people who just live there (they wave, robots leave them alone)"). Every city tower has a door
  // on one of its four sides (each side faces a street), seeded per block, and drives in. Its walls block as lines of
  // overlapping circles along its four faces (none in the doorway), so nothing squeezes through a wall; the tower goes
  // see-through while a mech is in it or at its door (as a cave's roof does). Inside: a lit floor, lamps, a lift on the back
  // wall and its people. The people aren't robots, props or obstacles: nothing targets them, nothing hurts them, the aim
  // never locks onto them; they step out of the way of a mech or a robot, turn to a mech that comes near and wave. No robot
  // comes out, or roams to, inside a tower. Nothing here is saved. Starting values, tuned at the playtest:
  //   door / doorH: the doorway's width (m, between the wall circles each side of it: a mech is 4.6 m across) and height.
  //   #208 (Daniel's pick A): 11 m on the 16 m and 20 m towers; a 12 m tower gets the widest door that fits between its
  //   corner circles, 12 - 2 x wallR = 9.8 m (World.doorW)
  //   wallR / wallGap: the wall circles' radius and the most m between their middles (overlapping: no gap anywhere)
  //   people: [fewest, most] in a tower; wave: m: a person waves at a mech this near; edge: m they keep off the walls
  //   pad / padBlend (#208): the ground under a tower is flattened to its floor, out pad m past its walls (a whole 4 m grid
  //   cell, so no cell along a wall still slopes inside), then blended back to the hillside over padBlend m
  //   doorClear (#296, Daniel's pick C): no rock, tree, cactus or junk pile within this many m of a doorway (the opening
  //   between its corner circles, out in front of it and round its ends), so the doorstep slide (#283) never has one to push a
  //   downed robot into (World.nearDoor, dropDoorsteps). 8 m: the #283 (B) crowds' far edges reached 5.5 m from the doorway
  //   with four downed Bouncers and 7.5 m with four Chargers; it takes out about one prop for every 25 towers (33 over 831)
  inside: { door: 11, doorH: 9, wallR: 1.1, wallGap: 2, people: [2, 4], wave: 12, edge: 1.4, shown: 60, ghost: 3, pad: 4, padBlend: 8, doorClear: 8 },
  // #167 slice 5: climbing the mountains (the boys' "make it so that you can climb the mountain"; their drawing 5: a tall
  // mountain, a player at its foot saying "Wow!"). A player's mech climbs any slope: it is never stopped, only slowed, and
  // on a steep one it leans in and clambers (its own footfall sound). Down a slope it goes a little faster. The ground's
  // heights are as they were (nothing moved: parts, kits, rings and caves stand where they stood). The robots move as
  // before. Every mountain or snowy-mountain top high enough has a summit flag with a beacon over it; climb to it and the
  // flag goes up gold, with sparks and a fanfare. A summit reached is kept for the run only, as a ring won is: nothing here
  // is saved. Starting values, tuned at the playtest:
  //   grade:   the slope along the way the mech is going, read over `span` m each side of it (rise / run)
  //   up:      uphill, the walk × 1 / (1 + up × grade), never less than `floor` (so no slope ever holds a mech still)
  //   down:    downhill, the walk × 1 + down × fall, at most `fast`
  //   steep:   uphill steeper than this grade (about 27°): the mech clambers (leans in, the clamber footfall); `ease`: how
  //            fast it goes into and out of that pose (per s)
  //   summit:  min: m: a top lower than this has no flag; place: only a mountains or snow chunk's; reach: m: a mech this
  //            near its flag (and no more than `below` m under it) has climbed it; edge: grid cells: a chunk's highest
  //            point must be this far inside it (a top on the chunk's edge is no summit: it slopes up into the next chunk)
  climb: { span: 2, up: 0.85, floor: 0.45, down: 0.25, fast: 1.15, steep: 0.5, ease: 6,
    summit: { min: 24, reach: 6, below: 3, edge: 1, pole: 7 } },
  // #255 (the boys' note on #167: "can you make it so that there are checkpoints and when you get knocked down you go to
  // them?"; Daniel: "yes to checkpoints"): a checkpoint post stands in every other chunk, in a checkerboard (chunks whose
  // cx + cz is a multiple of `grid`), so one is never much more than 100 m away. Its spot is the nearest to the chunk's
  // middle, on a `scan` m grid out to `out` m, that a mech can stand on: off the start (`from` m), out of caves, towers
  // and ring floors, `clear` m from the chunk's parts, kits and summit, clear of its own obstacles (out to 36 m keeps it 12 m in from the edge). It uses no random numbers
  // and adds no obstacle, and is placed after everything else in the chunk (before the props smashed are taken out), so
  // nothing else moves and it stands at the same spot every time its chunk loads. No post in a boss's chunk. Drive within
  // `reach` m of a post (powered up) and it's that player's checkpoint: its light goes green, a toast and a chime. When
  // the mech is knocked down in the world, it powers down where it fell as ever, and when it reboots it comes back at the
  // last checkpoint it reached (one touched again becomes the last), its squad beside it. Before any checkpoint it
  // reboots where it fell, as before. Each player has their own (two players: each page its own mech's). Kept for the
  // run only, as a summit climbed is: nothing is saved. Starting values, tuned at the playtest
  // #271: back: m: the mech reboots this far from its post, on the first side of it (+z, -z, +x, -x) that is clear of the
  // chunk's obstacles, towers and caves and no steeper than climb.steep (a spot with no such side is no post's).
  // flat (Daniel's 2026-12-02 choice 2 B): a post stands only on ground no steeper than climb.steep (the clamber slope),
  // its grade the steepest of four ways across it over climb.span m each side; a steeper spot is skipped for the next
  // nearest, and a chunk with no flat spot out to `out` m gets no post. safe (choice 1 C): m: a safe zone round each
  // post: a glitched robot's step (a walk, a Ninja's dash) that would take it nearer a post inside this loses its inward
  // part (cpKeep: it slides round the edge; a chasing robot stops there), as keepOut keeps roaming robots out of a tower's
  // door; one that's in there anyway walks straight out (cpLeave); a Bouncer's hop stops at the edge; none comes out in
  // one, and none roams to a spot in one
  checkpoints: { grid: 2, scan: 6, out: 36, from: 60, clear: 8, reach: 6, post: 4.4, toast: 2600, back: 3, flat: true, safe: 15 },
};
const PLACES = ['mountains', 'city', 'junkyard', 'desert', 'snow', 'cave'];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];   // #167 slice 4: a tower's four faces' outward normals (its door is on one)
const PL = Object.fromEntries(PLACES.map((p, i) => [p, i]));

// ---- seeded noise (Wild World's) ----
function wHash(a, b, c) {
  let h = (Math.imul(a | 0, 0x27d4eb2d) + Math.imul(b | 0, 0x165667b1) + Math.imul(c | 0, 0x9e3779b1) + Math.imul(WORLD.seed, 0x85ebca77)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
  return h >>> 0;
}
const wHash3 = (a, b, c) => wHash(a, b, c) / 4294967296;
function wRng(s0) { let s = s0 >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wSmooth = (t) => t * t * (3 - 2 * t);
function wNoise(x, z, salt) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = wSmooth(x - ix), fz = wSmooth(z - iz);
  const a = wHash3(ix, iz, salt), b = wHash3(ix + 1, iz, salt), c = wHash3(ix, iz + 1, salt), d = wHash3(ix + 1, iz + 1, salt);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
function wFbm(x, z, salt, oct = 3) { let s = 0, amp = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { s += amp * wNoise(x * f, z * f, salt + o * 17); n += amp; amp *= 0.5; f *= 2.03; } return s / n; }

const World = {
  chunks: new Map(),          // 'cx,cz' -> the loaded chunk
  broken: new Set(),          // the props smashed (their keys): a chunk loaded again leaves them out
  taken: new Set(),           // the ground parts picked up this session (their keys): never back (#189: and the saved ones)
  saved: null,                // #189: { rec, arr, set }: whoever is playing's world.taken as a set, made again when it changes
  gone: new Set(),            // the robots beaten and fixed or taken apart (their keys): never back (#198: and the saved ones)
  savedLists: {},             // #198: f -> { rec, arr, set }: whoever is playing's world.gone / world.broken as a set (savedOf)
  live: new Map(),            // key -> the robots out from that chunk (a drone swarm is one entry)
  vh: new Map(), caves: new Map(), blocks: new Map(),
  plans: new Map(),           // #208: the seeded tower spots of each chunk looked at (cityPlan)
  sweepT: 0, ghosts: [],
  lvl: 0,                     // #167 slice 2: player 1's level (World.level), as the HUD shows it
  copied: new Set(),          // #194: the levels the Copier has come for this run (copierCheck); never saved
  rings: new Map(),           // #167 slice 3: 'cx,cz' -> the loaded chunk's ring (ringFor)
  ringSpots: new Map(),       // the seeded ring of each chunk looked at (ringAt; null: none)
  ringsWon: new Set(),        // the rings won this run (their keys): each pays once and its champion never comes back (#200: and the saved ones)
  savedRings: null,           // #200: { rec, arr, set }: whoever is playing's world.rings as a set, made again when it changes
  summits: new Map(),         // #167 slice 5: 'cx,cz' -> the loaded chunk's summit flag (summitFor)
  summitSpots: new Map(),     // the seeded summit of each chunk looked at (summitAt; null: none)
  summitsUp: new Set(),       // the summits climbed this run (their keys): the flag stays up gold
  cps: new Map(),             // #255: 'cx,cz' -> the loaded chunk's checkpoint post (cpFor)
  cpReached: new Set(),       // #255: the checkpoints reached this run (their keys): their light stays green
  // ---- places: jittered cells; every 2 x 3 block of cells holds all six, in a seeded order, warped so borders wander ----
  block(si, sj) {
    const k = si * 65536 + sj; let o = this.blocks.get(k);
    if (!o) { o = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(wHash3(si * 7 + i, sj, 13) * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } if (this.blocks.size > 4096) this.blocks.clear(); this.blocks.set(k, o); }
    return o;
  },
  cellPlace(i, j) { const si = Math.floor(i / 2), sj = Math.floor(j / 3); return this.block(si, sj)[(i - si * 2) * 3 + (j - sj * 3)]; },
  // { b: the place, b2: the nearest other place, e: 0 at the border .. 1 well inside }
  placeRaw(x, z) {
    const C = WORLD.cell, wx = x + 80 * (wNoise(x / 100, z / 100, 21) - 0.5), wz = z + 80 * (wNoise(x / 100, z / 100, 22) - 0.5);
    const i0 = Math.floor(wx / C), j0 = Math.floor(wz / C);
    let d1 = 1e9, b1 = 0, d2 = 1e9, b2 = -1; const cand = [];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const i = i0 + di, j = j0 + dj, px = (i + 0.2 + 0.6 * wHash3(i, j, 11)) * C, pz = (j + 0.2 + 0.6 * wHash3(i, j, 12)) * C;
      const d = Math.hypot(wx - px, wz - pz), b = this.cellPlace(i, j); cand.push(d, b);
      if (d < d1) { d1 = d; b1 = b; }
    }
    for (let k = 0; k < cand.length; k += 2) if (cand[k + 1] !== b1 && cand[k] < d2) { d2 = cand[k]; b2 = cand[k + 1]; }
    if (b2 < 0) return { b: b1, b2: b1, e: 1 };
    return { b: b1, b2, e: clamp((d2 - d1) / WORLD.blend, 0, 1) };
  },
  place(x, z) { return this.inCave(x, z) ? 'cave' : PLACES[this.placeRaw(x, z).b]; },
  // each place's own ground
  placeH(b, x, z) {
    if (b === PL.mountains) return 2 + 95 * Math.max(0, wFbm(x / 130, z / 130, 41, 4) - 0.4);
    if (b === PL.city) return 0.8 + 0.5 * wFbm(x / 220, z / 220, 42);
    if (b === PL.junkyard) return 1 + 3.2 * wFbm(x / 22, z / 22, 43, 2);
    if (b === PL.desert) { const n = wFbm(x / 70, z / 95, 44), r = 1 - Math.abs(2 * n - 1); return 1.4 + 6 * r * r; }
    if (b === PL.snow) return 3 + 130 * Math.max(0, wFbm(x / 140, z / 140, 45, 4) - 0.38);
    return 1.5 + 9 * wFbm(x / 45, z / 45, 46, 3);   // cave country: rocky hills
  },
  baseH(x, z) {
    const { b, b2, e } = this.placeRaw(x, z);
    let h = lerp(this.placeH(b, x, z), this.placeH(b2, x, z), 0.5 * (1 - wSmooth(e)));
    const r = Math.hypot(x, z);
    if (r < WORLD.start + WORLD.startBlend) h = lerp(1, h, wSmooth(clamp((r - WORLD.start) / WORLD.startBlend, 0, 1)));
    return h;
  },
  // ---- caves: a walk-in rock hall, at most one per cave-country chunk. In its own frame (origin: the middle of the
  // doorway, +lz out of the door) the hall is |lx| < hw from the door (lz 0) back to lz = -back, under a roof; the
  // ground round it is flattened to its floor (the shell is built, the terrain can't be carved) ----
  cave(cx, cz) {
    const key = cx * 65536 + cz; if (this.caves.has(key)) return this.caves.get(key);
    let c = null; const R = wRng(wHash(cx, cz, 404)), K = WORLD.cave;
    if (R() < K.chance) {
      const edge = K.flat + K.blend + 1, C = WORLD.chunk, mx = cx * C + edge + R() * (C - 2 * edge), mz = cz * C + edge + R() * (C - 2 * edge), ry = R() * Math.PI * 2;
      const pl = this.placeRaw(mx, mz);
      if (pl.b === PL.cave && pl.e > 0.45 && Math.hypot(mx, mz) > WORLD.startClear + K.flat + K.blend) {
        // (mx, mz): the hall's middle; the door is back/2 in front of it, along the cave's +lz
        const cs = Math.cos(ry), sn = Math.sin(ry), y = this.baseH(mx, mz), off = K.back / 2;
        c = { cx, cz, ry, cs, sn, y, mx, mz, x: mx + off * sn, z: mz + off * cs };
      }
    }
    if (this.caves.size > 8192) this.caves.clear();
    this.caves.set(key, c); return c;
  },
  caveAt(x, z) { return this.cave(Math.floor(x / WORLD.chunk), Math.floor(z / WORLD.chunk)); },
  // #167 slice 6: how deep in a cave (x, z) is: 0 at its door and anywhere out of one, 1 as far back as a mech gets
  depthAt(x, z) { const c = this.inCave(x, z); return c ? clamp(-this.local(c, x, z)[1] / (WORLD.cave.back - MECH.radius), 0, 1) : 0; },
  local(c, x, z) { const dx = x - c.x, dz = z - c.z; return [dx * c.cs - dz * c.sn, dx * c.sn + dz * c.cs]; },
  toWorld(c, lx, lz) { return [c.x + lx * c.cs + lz * c.sn, c.z - lx * c.sn + lz * c.cs]; },
  inCave(x, z, m = 0) { const c = this.caveAt(x, z); if (!c) return null; const [lx, lz] = this.local(c, x, z); return Math.abs(lx) < WORLD.cave.hw - m && lz > -WORLD.cave.back + m && lz < 0.5 ? c : null; },
  rawH(x, z) {
    const h = this.towerPad(x, z, this.baseH(x, z)), c = this.caveAt(x, z); if (!c) return this.ringH(x, z, h);   // (#208: a tower's floor; #167 slice 3: a ring's floor, and a cave chunk has none)
    const K = WORLD.cave, d = Math.hypot(x - c.mx, z - c.mz); if (d >= K.flat + K.blend) return h;
    return lerp(c.y, h, wSmooth(clamp((d - K.flat) / K.blend, 0, 1)));
  },
  // #208: chunk (cx, cz)'s city blocks, from its own seeded numbers (never the load order), in the order city() builds
  // them: each block's tower middle, width, height, colour and sign roll; pad: a tower can stand there (the place, the roll,
  // clear of the start, the chunk's cave and its ring; only what's already standing near can still put it off, in city()),
  // and y: its floor, the ground at its middle. Clear of a cave or ring means its whole flattened square (its walls and
  // the pad past them, to the square's corners) stays out of that floor's blend, so neither pulls the tower's floor off
  // level. The tower's own blend can still reach a little way onto that flat floor: it runs padBlend m past the square, so
  // along the square's diagonal it can come within about 21.7 m of a ring's middle (inside its 26 m floor) and 26.7 m of a
  // cave's (inside its 30 m). That does no harm: rawH lays the cave's or ring's floor over towerPad's ground, so the flat
  // floor wins there. (A tower's middle is at least 17 m in
  // from its chunk's edge and its square reaches at most 14 m, and a cave or ring stays in its own chunk, so only the
  // chunk's own two matter.)
  cityPlan(cx, cz) {
    const k = cx * 65536 + cz; let P = this.plans.get(k); if (P) return P;
    const C = WORLD.chunk, B = WORLD.city.block, st = WORLD.city.street, R = wRng(wHash(cx, cz, 505)), cave = this.cave(cx, cz), ring = this.ringAt(cx, cz);
    P = [];
    for (let bi = 0; bi < C / B; bi++) for (let bj = 0; bj < C / B; bj++) {
      const x = cx * C + bi * B + (B + st) / 2, z = cz * C + bj * B + (B + st) / 2, roll = R(), w = 12 + Math.floor(R() * 3) * 4, hgt = 20 + Math.floor(R() * 6) * 8, m = Math.floor(R() * 3), sign = R();
      const pl = this.placeRaw(x, z), q = (w / 2 + WORLD.inside.pad) * Math.SQRT2, K = WORLD.cave, G = WORLD.rings;
      const pad = pl.b === PL.city && pl.e >= 0.4 && roll <= 0.9 && Math.hypot(x, z) > WORLD.startClear
        && (!cave || Math.hypot(x - cave.mx, z - cave.mz) > K.flat + K.blend + q) && (!ring || Math.hypot(x - ring.x, z - ring.z) > G.flat + G.blend + q);
      P.push({ x, z, w, hgt, m, sign, pad, y: pad ? this.baseH(x, z) : 0 });
    }
    if (this.plans.size > 8192) this.plans.clear();
    this.plans.set(k, P); return P;
  },
  // #208: the ground h at (x, z) flattened to the floor of a tower spot near (its block or one round it), so the mech
  // inside stands on the floor its people stand on: flat out to WORLD.inside.pad past its walls, then blended back
  towerPad(x, z, h) {
    const I = WORLD.inside, B = WORLD.city.block, n = WORLD.chunk / B, bx = Math.floor(x / B), bz = Math.floor(z / B);
    for (let i = bx - 1; i <= bx + 1; i++) for (let j = bz - 1; j <= bz + 1; j++) {
      const ci = Math.floor(i / n), cj = Math.floor(j / n), p = this.cityPlan(ci, cj)[(i - ci * n) * n + (j - cj * n)];
      if (!p.pad) continue;
      const d = Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - p.w / 2 - I.pad;
      if (d < I.padBlend) return d <= 0 ? p.y : lerp(p.y, h, wSmooth(d / I.padBlend));
    }
    return h;
  },
  // the vertex heights, cached; the ground exactly as the chunk's mesh draws it (the same two triangles a grid cell)
  vert(i, j) { const k = i * 1048576 + j; let v = this.vh.get(k); if (v === undefined) { if (this.vh.size > 400000) this.vh.clear(); v = this.rawH(i * 4, j * 4); this.vh.set(k, v); } return v; },
  h(x, z) {
    const gx = x / 4, gz = z / 4, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    if (fx + fz <= 1) { const a = this.vert(i, j); return a + (this.vert(i + 1, j) - a) * fx + (this.vert(i, j + 1) - a) * fz; }
    const d = this.vert(i + 1, j + 1); return d + (this.vert(i, j + 1) - d) * (1 - fx) + (this.vert(i + 1, j) - d) * (1 - fz);
  },
  // where a roaming robot heads next: somewhere near its home (the spot it came out at)
  // (#167 slice 4: never inside a tower: robots leave the people there alone)
  roamSpot(home) {
    const o = home || Game.humans[0]?.mech.pos || { x: 0, z: 0 };
    let s = null;
    for (let t = 0; t < 8; t++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * WORLD.robots.roam;
      s = { x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d };
      if (!this.inTower(s.x, s.z, -4) && !this.cpIn(s.x, s.z, 2)) return s;   // (#271: nor in a checkpoint's safe zone)
    }
    return { x: o.x, z: o.z };
  },
  // #217: robots leave the towers alone. A roaming robot's step that would take it in past a tower's walls (in through its
  // door: the walls stop it anywhere else) is undone, and it picks somewhere else to go. Chasing a player it still follows
  // them in; once it gives up it comes back out (wayOut). (#236, A1: but never a Bouncer, whatever it's doing: one hopping at
  // the door, knocked over the doorstep as it landed, was inside and stomped the player there)
  // (#244: nor a downed world Bouncer: one pushed in over the doorstep rebooted in there and stomped the player)
  // (#283: nor a downed world robot of any kind, whatever its brain was doing when it went down: player 1 driving past a
  // downed Charger, Copier clone or Knight on a doorstep pushed it in, and left it up to 0.53 m into a wall circle. A downed
  // squadmate may go in with its squad)
  keepOut(r, x0, z0) {
    const down = r.state === 'down' && !Game.squad.includes(r);
    if ((r.state !== 'glitched' && !down) || (r.ai?.mode !== 'roam' && r.type !== 'bouncer' && !down) || !this.inTower(r.pos.x, r.pos.z, 0) || this.inTower(x0, z0, 0)) return false;
    if (r.type === 'bouncer' && !down) { r.ai.door = this.inTower(r.pos.x, r.pos.z, 0); r.ai.doorT = 4; }   // (#236: offDoor)
    r.pos.x = x0; r.pos.z = z0; r.pos.y = groundH(x0, z0); r.speed = 0;
    r.ai.wp = null; if (r.swarm != null && Game.swarms[r.swarm]) Game.swarms[r.swarm].wp = null;
    return true;
  },
  // #217: a glitched robot inside a tower that has noticed a foe outside it (not in this same tower) heads out of the door
  // first, instead of its brain pushing it on the wall towards them (a Charger by the back wall with a player behind it
  // stalked there for good); once out, its brain has it again. One with its foe in the tower with it fights on as before
  leave(r) {
    if (r.state !== 'glitched') return false;
    const t = this.inTower(r.pos.x, r.pos.z, 0); if (!t) return false;
    const f = nearestFoe(r); if (!engaged(r, f) || this.inTower(f.pos.x, f.pos.z, 0) === t) return false;
    const out = this.wayOut(r.pos.x, r.pos.z, r.spec.radius);
    steer(r, out.x, out.z, 0.7);
    r.input.boost = false; r.input.attack = false; r.input.aimYaw = r.legHeading;
    return true;
  },
  // #236: a Bouncer keepOut has put back at a tower's door, its foe outside that tower: it backs straight off the doorstep,
  // turning round, until it's clear of the doorway's wall circles (4 s at most), and only then goes for its foe as before.
  // Heading for World.round's corner from there, avoid() bent it off those circles to face in at the door, and keepOut undid
  // every step: it stood on the door plane for good, its foe outside. true while it's backing off. One whose foe is in the
  // tower stays at the door, hopping there (A1)
  offDoor(r, f, dt) {
    const ai = r.ai, t = ai.door; if (!t) return false;
    ai.doorT -= dt;
    const b = (r.pos.x - t.x) * t.nx + (r.pos.z - t.z) * t.nz - t.w / 2;
    if (ai.doorT <= 0 || b < -0.5 || b > WORLD.inside.wallR + r.spec.radius + 2 || (Math.abs(f.pos.x - t.x) < t.w / 2 && Math.abs(f.pos.z - t.z) < t.w / 2)) { ai.door = null; return false; }
    const err = wrapAngle(Math.atan2(-t.nx, -t.nz) - r.legHeading);
    r.input.throttle = Math.cos(err); r.input.turn = clamp(-err * 2.5, -1, 1);
    return true;
  },
  // #217: the way out for a robot inside a tower (its chunk loaded round it, a chase that ended in there, a hop that came
  // down in there): first to the middle of the doorway from inside, then out through it into the street; null if it's not
  // in one. (Heading straight for somewhere outside, it would only push on a wall.) Lined up against this tower's own
  // doorway (#208: t.doorW, 9.8 m on a 12 m tower), so it never heads out pressed against a corner wall circle
  wayOut(x, z, rad = 2) {
    const t = this.inTower(x, z, 0); if (!t) return null;
    const half = t.w / 2, a = (x - t.x) * -t.nz + (z - t.z) * t.nx, b = (x - t.x) * t.nx + (z - t.z) * t.nz;
    const lined = Math.abs(a) < Math.max(0.5, (t.doorW ?? this.doorW(t.w)) / 2 - rad - 0.5) && b > half - 4;
    const ob = lined ? half + 6 : half - 2.5;
    return { x: t.x + t.nx * ob, z: t.z + t.nz * ob };
  },
  // #262: is a body of radius rad at (x, z) in front of tower t's door (or in its doorway), lined up to go straight in
  doorLined(x, z, t, rad = 2) {
    const a = (x - t.x) * -t.nz + (z - t.z) * t.nx, b = (x - t.x) * t.nx + (z - t.z) * t.nz;
    return Math.abs(a) < Math.max(0.5, (t.doorW ?? this.doorW(t.w)) / 2 - rad - 0.5) && b > t.w / 2 - rad - 1;
  },
  // #262: the way in for a squadmate whose leader is in tower t: null once it's in there past the doorway (straight for its
  // slot). Lined up with the door (or in the tower by a wall), straight in through the doorway to a spot just past it;
  // otherwise to a spot out in front of the door, by World.round's corners when the tower is in the way. (wayOut's twin)
  wayIn(x, z, t, rad = 2) {
    const half = t.w / 2, a = (x - t.x) * -t.nz + (z - t.z) * t.nx, b = (x - t.x) * t.nx + (z - t.z) * t.nz;
    const lim = Math.max(0.5, (t.doorW ?? this.doorW(t.w)) / 2 - rad - 0.5), at = (A, B) => ({ x: t.x - t.nz * A + t.nx * B, z: t.z + t.nx * A + t.nz * B });
    const inside = Math.abs(a) < half && Math.abs(b) < half;
    if (inside && b < half - rad - 1) return null;
    if (inside || this.doorLined(x, z, t, rad)) return at(clamp(a, -lim, lim), half - rad - 3);
    const out = at(0, half + rad + 4);
    return this.round({ pos: { x, z }, spec: { radius: rad } }, { pos: out }) || out;
  },
  // #262 (#284's review): is another of its squadmates qs (in the same leader's tower t's doorway, just past it or just in
  // front of it) further in through t's door than squadmate r is outside it: then r gives it the door
  doorAhead(r, t, qs) {
    const half = t.w / 2, dw = t.doorW ?? this.doorW(t.w), b = (x, z) => (x - t.x) * t.nx + (z - t.z) * t.nz, a = (x, z) => (x - t.x) * -t.nz + (z - t.z) * t.nx;
    const mine = b(r.pos.x, r.pos.z);
    return qs.some((q) => { const qa = a(q.pos.x, q.pos.z), qb = b(q.pos.x, q.pos.z), rad = q.spec.radius;
      return Math.abs(qa) < dw / 2 + 1 && qb > half - rad - 4 && qb < half + rad + 3 && qb < mine; });
  },
  // #262 (#284's review): where a squadmate of radius rad in squad slot `slot` waits out in front of tower t's door while
  // another has it: off to one side of the doorway's lane (side: -1 or 1 along the door; slot 2 further out than 0 and 1),
  // so a mate inside can still come out; or, if a tower is in the way there, the other side or straight out
  doorWait(t, slot, rad = 2, side = 1) {
    const half = t.w / 2, s = (t.doorW ?? this.doorW(t.w)) / 2 + rad + 1.5;
    const at = (A, B) => ({ x: t.x - t.nz * A + t.nx * B, z: t.z + t.nx * A + t.nz * B });
    const A = side * s, B = slot % 3 === 2 ? half + 2 * rad + 6 : half + rad + 2;
    for (const p of [at(A, B), at(-A, B), at(0, half + rad + 6)]) if (!this.inTower(p.x, p.z, -rad - 1)) return p;
    return at(0, half + rad + 6);
  },
  // #305: a hop keeps off the towers' wall circles on its way, not only out of the towers (hopStop). A hop runs in a straight
  // line on the ground from where it took off to where it comes down, and the walls stand far higher than any hop, but
  // hopStop only stopped a way that went into a tower's square: a wild hop (the 15% misbounce, off in any direction) from a
  // doorstep along the door face, outside the square but closer to it than a wall circle and the body's radius, went
  // through the doorway's corner and the front wall up to 2.3 m into their circles (a live Bouncer on a doorstep, #259's
  // check). For a hop from (x0, z0) to `to` by a body of radius rad: the spot 0.05 m back along its way from the first wall
  // circle it goes into, or null when its way is clear. A circle it already overlaps at
  // take-off holds it only if the hop heads further into it. (Only hop() and bouncerFly use it: the brain's choice of
  // whether to hop still goes by hopStop)
  hopWalls(x0, z0, to, rad = 2) {
    const dx = to.x - x0, dz = to.z - z0, a = dx * dx + dz * dz;
    let tu = Infinity;
    if (a > 1e-9) for (const o of obstacles) {
      if (!o.wall) continue;
      const m = o.r + rad - 0.005;   // (a hop grazing it, as one walking beside a wall is left by offWalls, goes on)
      if (Math.min(x0, to.x) > o.x + m || Math.max(x0, to.x) < o.x - m || Math.min(z0, to.z) > o.z + m || Math.max(z0, to.z) < o.z - m) continue;
      const fx = x0 - o.x, fz = z0 - o.z, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - m * m;
      if (c <= 0) { if (b < 0) tu = 0; continue; }   // (overlapping it at take-off: held only when heading further in)
      const disc = b * b - 4 * a * c; if (disc < 0) continue;
      const u = (-b - Math.sqrt(disc)) / (2 * a); if (u >= 0 && u <= 1) tu = Math.min(tu, Math.max(0, u - 0.05 / Math.sqrt(a)));
    }
    return tu === Infinity ? null : { x: x0 + dx * tu, z: z0 + dz * tu };
  },
  // where along (x0, z0) -> (x1, z1) (0 to 1) it first comes within H of (cx, cz) on both axes, or null
  segHit(x0, z0, x1, z1, cx, cz, H) {
    let lo = 0, hi = 1;
    for (const [p, d, c] of [[x0, x1 - x0, cx], [z0, z1 - z0, cz]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p - c) >= H) return null; continue; }
      let u0 = (c - H - p) / d, u1 = (c + H - p) / d; if (u0 > u1) [u0, u1] = [u1, u0];
      lo = Math.max(lo, u0); hi = Math.min(hi, u1); if (lo > hi) return null;
    }
    return lo;
  },
  // #236 (Daniel's pick A): a hop keeps out of the towers. Hops had no wall checks: a stomp's spring off player 1's head
  // behind a tower carried a Bouncer over the back wall and down inside. For a hop from (x0, z0) to (x1, z1) by a body of
  // radius rad: when its way goes into a loaded tower it didn't start in, the spot it comes down instead, stopped at that
  // tower's wall (the first one on its way), clear of its wall circles; null when its way is clear. A hop that starts in
  // a tower (one that followed a player in) is left alone in there
  hopStop(x0, z0, x1, z1, rad = 2) {
    const wr = WORLD.inside.wallR, home = this.inTower(x0, z0, 0);
    let tu = Infinity;
    for (const ch of this.chunks.values()) for (const t of ch.towers) {
      if (t === home || this.segHit(x0, z0, x1, z1, t.x, t.z, t.w / 2) == null) continue;   // (not into this one)
      const u = this.segHit(x0, z0, x1, z1, t.x, t.z, t.w / 2 + wr + rad + 0.3); if (u < tu) tu = u;
    }
    return tu === Infinity ? null : { x: x0 + (x1 - x0) * tu, z: z0 + (z1 - z0) * tu };
  },
  // #231: the way round a tower for a robot outside it chasing a foe who isn't in it: when the straight line to the foe
  // crosses a loaded tower (its walls, their wall circles and the robot's body), a corner of that tower just past its wall
  // circles, on the shortest way round (corner to corner) of the ones it can head straight for; null when the way is clear (or it's in a tower:
  // wayOut). A Bouncer heading straight for a player behind a 12 m tower went in at its door, came back out (leave) and in
  // again, 19 times a minute, and never got round. One whose foe is in the tower still follows them in (#217)
  round(r, f) {
    if (!f) return null;
    const x = r.pos.x, z = r.pos.z, fx = f.pos.x, fz = f.pos.z, rad = r.spec?.radius ?? 2, wr = WORLD.inside.wallR;
    if (this.inTower(x, z, 0)) return null;
    const hit = this.segHit;
    let t = null, tu = Infinity;
    for (const ch of this.chunks.values()) for (const q of ch.towers) {
      if (Math.abs(q.x - fx) < q.w / 2 && Math.abs(q.z - fz) < q.w / 2) continue;   // (its foe in there: in after them)
      const u = hit(x, z, fx, fz, q.x, q.z, q.w / 2 + wr + rad + 0.3); if (u != null && u < tu) { tu = u; t = q; }
    }
    if (!t) return null;
    const half = t.w / 2 + wr, E = half + rad + 1.5, Hb = t.w / 2 + wr + rad + 0.3;
    // the corners in order round the tower (each one's neighbours are the ones before and after it), and from each the
    // shortest way on to the foe: straight there when that leg is clear of the tower, otherwise along a side to the next
    // corner and on from there. (Scoring a corner by its straight line to the foe, through the tower when the foe stood
    // close behind it, kept a Bouncer circling a front corner for a minute: #238's review)
    const P = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => ({ x: t.x + sx * E, z: t.z + sz * E }));
    const ok = P.map((p) => !this.inTower(p.x, p.z, -rad));
    const toF = P.map((p, i) => ok[i] && hit(p.x, p.z, fx, fz, t.x, t.z, Hb) == null ? Math.hypot(fx - p.x, fz - p.z) : Infinity);
    const nxt = P.map(() => -1);
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 4; i++) if (ok[i]) for (const j of [(i + 1) % 4, (i + 3) % 4]) {
      if (!ok[j]) continue;
      const d = Math.hypot(P[j].x - P[i].x, P[j].z - P[i].z) + toF[j]; if (d < toF[i]) { toF[i] = d; nxt[i] = j; }
    }
    // what it can head straight for from here: the square its walls fill, less as far as it is in among the wall circles
    // (stood in the door's mouth); then the shortest way on from the corner
    const out = Math.max(Math.abs(x - t.x), Math.abs(z - t.z)) - half, Hs = half + Math.min(rad + 0.3, out - 0.05);
    let best = -1, bd = Infinity, any = -1, ad = Infinity;
    for (let i = 0; i < 4; i++) {
      if (!ok[i] || toF[i] === Infinity) continue;
      const d = Math.hypot(P[i].x - x, P[i].z - z) + toF[i];
      if (d < ad) { ad = d; any = i; }
      if (hit(x, z, P[i].x, P[i].z, t.x, t.z, Hs) == null && d < bd) { bd = d; best = i; }
    }
    let i = best >= 0 ? best : any;
    if (i < 0) return null;
    // already at that corner: on to where its way goes next (the next corner, or null: straight for the foe as before),
    // not round and round the corner
    if (Math.hypot(P[i].x - x, P[i].z - z) < 2.5) { if (nxt[i] < 0) return null; i = nxt[i]; }
    return { x: P[i].x, z: P[i].z };
  },

  // ---- going in: the meadow is put away (its ground, grass, props, kits and hidden parts), the fog drawn in, and the
  // chunks round the start loaded at once ----
  enter() {
    if (Game.world) return;
    Game.world = true;
    for (const o of [Meadow.ground, Meadow.grass, Meadow.flowers, ...(Meadow.pebbles || [])]) if (o) scene.remove(o);
    for (const p of Props.list) { scene.remove(p.root); if (p.debris) scene.remove(p.debris); }
    Props.list.length = 0; obstacles.length = 0;
    for (const k of Kits.list) scene.remove(k.g); Kits.list.length = 0;
    this.lvl = 0; this.copied.clear();   // (#194: the Copier's levels: this run's)
    this.cpReached.clear(); for (const h of Game.humans) h.checkpoint = null;   // (#255: the checkpoints: this run's)
    for (const q of Hidden.list) scene.remove(q.g); Hidden.list.length = 0;
    scene.fog.near = WORLD.fog[0]; scene.fog.far = WORLD.fog[1];
    this.darkMake();   // #167 slice 6
    this.update(true);
    for (const m of Game.mechs) m.pos.y = groundH(m.pos.x, m.pos.z);
    for (const r of Game.robots) r.pos.y = groundH(r.pos.x, r.pos.z) + (r.lift || 0);
  },
  // ---- chunks ----
  key: (cx, cz) => cx + ',' + cz,
  // the chunks wanted (within WORLD.load of a player), loading the nearest first: all at once (now) or one a tick
  update(now = false) {
    const C = WORLD.chunk, at = Game.humans.map((h) => [Math.floor(h.mech.pos.x / C), Math.floor(h.mech.pos.z / C)]);
    if (!at.length) return;
    const want = [];
    for (const [ax, az] of at) for (let dx = -WORLD.load; dx <= WORLD.load; dx++) for (let dz = -WORLD.load; dz <= WORLD.load; dz++) {
      const cx = ax + dx, cz = az + dz; if (!this.chunks.has(this.key(cx, cz))) want.push([cx, cz, dx * dx + dz * dz]);
    }
    want.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz] of now ? want : want.slice(0, 1)) if (!this.chunks.has(this.key(cx, cz))) this.load(cx, cz);
    for (const [k, ch] of this.chunks) if (at.every(([ax, az]) => Math.max(Math.abs(ch.cx - ax), Math.abs(ch.cz - az)) > WORLD.keep)) this.unload(k);
  },
  load(cx, cz) {
    const ch = { cx, cz, key: this.key(cx, cz), group: new THREE.Group(), props: [], obs: [], parts: [], kits: [], towers: [], caves: [] };
    this.chunks.set(ch.key, ch);
    ch.ground = this.groundMesh(cx, cz); ch.group.add(ch.ground);
    this.fill(ch);
    this.ringFor(ch);   // #167 slice 3: its boxing ring and champion, if it has one (after the parts: their placing is as before)
    this.summitFor(ch);   // #167 slice 5: its summit flag, if its top is one (nothing else moves: it's on no random numbers)
    this.cpFor(ch);   // #255: its checkpoint post, if it has one (last: nothing else moves, and before the props smashed go)
    this.dropBroken(ch);   // #198: the props smashed (this session, or saved) go now the chunk is built, so nothing else moves
    if (this.savedOf('gone').has(ch.key + ':r')) this.gone.add(ch.key + ':r');   // #198: its robot, beaten and saved
    scene.add(ch.group);
    this.robotsFor(ch);
    this.dropDoorsteps(ch);   // #296 (Daniel's pick C): no prop by a doorway (after everything else, its robot too, so nothing else moves)
    return ch;
  },
  unload(k) {
    const ch = this.chunks.get(k); if (!ch) return;
    this.ringGone(ch);   // #167 slice 3
    if (ch.summit) { ch.summit.mark.material.dispose(); this.summits.delete(ch.summit.s.key); }   // #167 slice 5
    if (ch.cp) { ch.cp.mark.material.dispose(); this.cps.delete(ch.cp.key); }   // #255
    for (const p of ch.props) {
      if (p.broken) this.broken.add(p.wkey);
      for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
      const i = Props.list.indexOf(p); if (i >= 0) Props.list.splice(i, 1);
      scene.remove(p.root); if (p.debris) scene.remove(p.debris);
    }
    for (const o of ch.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
    for (const q of ch.parts) {
      if (q.found) this.taken.add(q.wkey);
      scene.remove(q.g); q.mark.material.dispose();
      const i = Hidden.list.indexOf(q); if (i >= 0) Hidden.list.splice(i, 1);
    }
    for (const k of ch.kits) {   // #191: its kits go (one picked up is gone already); they come again when it loads again
      const i = Kits.list.indexOf(k); if (i >= 0) Kits.list.splice(i, 1);
      scene.remove(k.g); k.mark.material.dispose();
    }
    for (const k of ch.drops || []) {   // #206: kits its robots dropped go too, for good
      const i = Kits.list.indexOf(k); if (i >= 0) Kits.list.splice(i, 1);
      scene.remove(k.g); k.mark.material.dispose();
    }
    scene.remove(ch.group); ch.ground.geometry.dispose();
    this.ghosts = this.ghosts.filter((g) => g.ch !== ch);
    this.chunks.delete(k);
  },
  // the ground: a vertex-coloured grid (each place its own colours; the city's streets)
  groundMesh(cx, cz) {
    const C = WORLD.chunk, S = WORLD.seg, n = S + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx = [];
    const c1 = new THREE.Color(), c2 = new THREE.Color(), i0 = cx * S, j0 = cz * S;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const i = i0 + a, j = j0 + b, x = i * 4, z = j * 4, y = this.vert(i, j), v = (a * n + b) * 3;
      pos[v] = x - cx * C; pos[v + 1] = y; pos[v + 2] = z - cz * C;
      const P = this.placeRaw(x, z);
      this.tint(P.b, x, y, z, c1); this.tint(P.b2, x, y, z, c2); c1.lerp(c2, 0.5 * (1 - wSmooth(P.e)));
      if (Math.hypot(x, z) < WORLD.start + WORLD.startBlend) c1.lerp(c2.set('#9a9a86'), 0.5 * (1 - wSmooth(clamp((Math.hypot(x, z) - WORLD.start) / WORLD.startBlend, 0, 1))));
      col[v] = c1.r; col[v + 1] = c1.g; col[v + 2] = c1.b;
    }
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
      // the same triangles World.h reads: (i, j) (i+1, j) (i, j+1) and (i+1, j+1) (i, j+1) (i+1, j)
      const p00 = a * n + b, p10 = (a + 1) * n + b, p01 = a * n + b + 1, p11 = (a + 1) * n + b + 1;
      idx.push(p00, p01, p10, p11, p10, p01);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mats().ground); m.position.set(cx * C, 0, cz * C); m.receiveShadow = true;
    return m;
  },
  tint(b, x, y, z, c) {
    const n = wNoise(x / 9, z / 9, 61);
    if (b === PL.mountains) { c.set('#5f9a3e').lerp(W_COL.dirt, clamp((y - 6) / 14, 0, 1)).lerp(W_COL.rock, clamp((y - 16) / 14, 0, 1)); }
    else if (b === PL.city) {
      const B = WORLD.city.block, st = WORLD.city.street, mx = ((x % B) + B) % B, mz = ((z % B) + B) % B;
      if (mx < st || mz < st) c.set((mx > st / 2 - 1 && mx < st / 2 + 1) || (mz > st / 2 - 1 && mz < st / 2 + 1) ? '#c9b24a' : '#4a4d55');   // a street (a yellow line down its middle)
      else c.set('#9a9890');                                                                                                            // a pavement
      return;
    } else if (b === PL.junkyard) c.set('#7d5a3c').lerp(W_COL.rust, n * 0.7);
    else if (b === PL.desert) c.set('#e3c47e').lerp(W_COL.sandDark, n * 0.45);
    else if (b === PL.snow) { c.set('#7d8a92').lerp(W_COL.snow, clamp((y - 6) / 10, 0, 1)); }
    else c.set('#5a5560').lerp(W_COL.cave, n * 0.6);
    c.offsetHSL(0, 0, (n - 0.5) * 0.06);
  },
  // shared materials and geometries (built once: a chunk's props reuse them, so loading and unloading leaks nothing)
  mats() {
    if (this.M) return this.M;
    const winTex = (wall, lit, dark) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
      x.fillStyle = wall; x.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j * 3) % 4 === 1 ? dark : lit; x.fillRect(4 + i * 32, 6 + j * 32, 22, 20); }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const tower = (wall, lit, dark) => { const t = winTex(wall, lit, dark); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.5, metalness: 0.3 }); };
    const towers = [tower('#5d6878', '#bfe6ff', '#26354a'), tower('#8a7f72', '#ffe2a0', '#3a3530'), tower('#3d4656', '#7fd8ff', '#1c2433')];
    const ghost = (m) => { const g = m.clone(); g.transparent = true; g.opacity = 0.28; g.depthWrite = false; return g; };
    const rockM = mat('#6a6470', { roughness: 0.95, metalness: 0, flatShading: true });
    this.M = { ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), towers, towerGhosts: towers.map(ghost), caveRock: rockM, caveGhost: ghost(rockM) };
    const rock = (k) => { const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const f = 0.78 + 0.35 * Math.abs(Math.sin(p.getX(i) * 3.1 + p.getY(i) * 5.3 + p.getZ(i) * 2.7 + k)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.7, p.getZ(i) * f); }
      g.computeVertexNormals(); return g; };
    this.G = { box: new THREE.BoxGeometry(1, 1, 1), rocks: [rock(1.3), rock(4.1), rock(7.7)],
      stump: new THREE.CylinderGeometry(0.544, 0.6, 1, 7), trunk: new THREE.CylinderGeometry(0.3, 0.5, 1, 7), cone: new THREE.ConeGeometry(1, 1, 8),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 8), ball: new THREE.IcosahedronGeometry(1, 1), tyre: new THREE.TorusGeometry(0.8, 0.32, 6, 12), towers: new Map() };
    for (const g of [this.G.box, ...this.G.rocks, this.G.stump, this.G.trunk, this.G.cone, this.G.cyl, this.G.ball, this.G.tyre]) g.userData.shared = true;
    return this.M;
  },
  // a tower's box, its windows one to every 4 m (a size is built once and shared)
  towerGeo(w, hgt) {
    const k = w + 'x' + hgt; let g = this.G.towers.get(k);
    if (!g) {
      g = new THREE.BoxGeometry(w, hgt, w); const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const face = Math.floor(i / 4); if (face === 2 || face === 3) uv.setXY(i, 0.02, 0.02); else uv.setXY(i, uv.getX(i) * w / 8, uv.getY(i) * hgt / 8); }
      g.translate(0, hgt / 2, 0); this.G.towers.set(k, g);
    }
    return g;
  },
  mesh(geo, m, x, y, z, sx, sy, sz, parent) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy ?? sx, sz ?? sx); o.castShadow = true; parent.add(o); return o; },

  // ---- what stands in a chunk: the props by place, the city's towers, a cave, then the parts on the ground ----
  fill(ch) {
    this.mats();
    const C = WORLD.chunk, R = wRng(wHash(ch.cx, ch.cz, 101)), x0 = ch.cx * C, z0 = ch.cz * C;
    const cave = this.cave(ch.cx, ch.cz), ring = this.ringAt(ch.cx, ch.cz);   // (#167 slice 3: nothing stands on a ring's floor)
    if (cave) this.addCave(ch, cave);
    const clear = (x, z, r) => Math.hypot(x, z) > WORLD.startClear && (!cave || Math.hypot(x - cave.mx, z - cave.mz) > WORLD.cave.flat + 2 + r)
      && (!ring || Math.hypot(x - ring.x, z - ring.z) > WORLD.rings.flat + r)
      && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 1.5) && !this.inTower(x, z, -(r + 1.5));   // (#167 slice 4: nor in a tower)
    this.city(ch, clear);
    for (let k = 0; k < 26; k++) {
      const x = x0 + R() * C, z = z0 + R() * C, pick = R(), s = 0.8 + R() * 0.7, wkey = ch.key + ':' + k;
      const P = this.placeRaw(x, z); if (P.e < 0.15 && R() < 0.5) continue;
      const b = P.b;
      if (b === PL.city) { if (pick < 0.12 && clear(x, z, 2)) this.addRock(ch, wkey, x, z, 0.6 + s * 0.4, '#8e8b84'); continue; }
      if (b === PL.mountains) { if (pick < 0.5 && clear(x, z, 2)) this.addPine(ch, wkey, x, z, s, false); else if (pick < 0.7 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.3, '#8a8f99'); }
      else if (b === PL.snow) { if (pick < 0.45 && clear(x, z, 2)) this.addPine(ch, wkey, x, z, s, true); else if (pick < 0.65 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.3, '#c9d3dc'); }
      else if (b === PL.junkyard) { if (pick < 0.55 && clear(x, z, 3)) this.addJunk(ch, wkey, x, z, s, R); else if (pick < 0.7 && clear(x, z, 2)) this.addRock(ch, wkey, x, z, 0.8 + s, '#8a5a3a'); }
      else if (b === PL.desert) { if (pick < 0.3 && clear(x, z, 2)) this.addCactus(ch, wkey, x, z, s, R); else if (pick < 0.42 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.2, '#c98d5a'); }
      else if (pick < 0.4 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.5, '#6c6672');
    }
    // parts on the ground: one a chunk (two in a junkyard), each at a seeded spot a mech can stand on, never twice.
    // #197: and more of them farther out, some of them rarer (World.partsAt). The kind is still drawn from RP for every part
    // (so every spot is where it was); a rare one swaps it for a rare kind on its own roll (RR)
    const RP = wRng(wHash(ch.cx, ch.cz, 202)), PA = this.partsAt(ch.cx, ch.cz), RR = wRng(wHash(ch.cx, ch.cz, 203)), F = WORLD.partsFar;
    const n = PA.n;
    ch.partSpots = [];   // #205: every part's seeded spot, picked up or not (the kits keep clear of these, so they never move)
    for (let k = 0; k < n; k++) {
      const wkey = ch.key + ':p' + k, rare = RR() < PA.chance, rarePick = RR();
      const part = rare ? F.kinds[Math.floor(rarePick * F.kinds.length)] : HIDDEN.kinds[Math.floor(RP() * HIDDEN.kinds.length)];
      if (rare) RP();   // (the common kind's draw, unused: the spots after it stay where they were)
      let at = null;
      for (let t = 0; t < 12 && !at; t++) { const x = x0 + 6 + RP() * (C - 12), z = z0 + 6 + RP() * (C - 12); if (Math.hypot(x, z) > 20 && !this.inCave(x, z, -2) && !this.inTower(x, z, -2) && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 0.5)) at = [x, z]; }   // (#167 slice 4: not in a tower)
      if (at) ch.partSpots.push(at);
      if (!at || this.isTaken(wkey)) continue;
      const q = Hidden.add(at[0], at[1], part); q.wkey = wkey; ch.parts.push(q);
    }
    this.kitsFor(ch);   // #191: its repair kits (after the parts, on their own random numbers: the parts' placing is as before)
  },
  // #197: the parts on the ground in chunk (cx, cz), by the level at its middle: { level, base (one; two in a junkyard),
  // extra (one every WORLD.partsFar.every levels past 1, at most most), n (base + extra), chance (each part's chance of being
  // a rarer one: 0 before rareFrom, then rare × (level − rareFrom + 1), at most rareMax) }
  partsAt(cx, cz) {
    const F = WORLD.partsFar, C = WORLD.chunk, level = this.level((cx + 0.5) * C, (cz + 0.5) * C);
    const base = this.placeRaw((cx + 0.5) * C, (cz + 0.5) * C).b === PL.junkyard ? WORLD.parts.junkyard : WORLD.parts.n;
    const extra = Math.min(F.most, Math.floor((level - 1) / F.every));
    const chance = level < F.rareFrom ? 0 : Math.min(F.rareMax, F.rare * (level - F.rareFrom + 1));
    return { level, base, extra, n: base + extra, chance };
  },
  // #191: how many repair kits chunk (cx, cz) has: WORLD.kits.n, and one more under the chance at the level of its middle.
  // Its own seeded roll (never the load order): { n, level, chance }
  kitsAt(cx, cz) {
    const K = WORLD.kits, C = WORLD.chunk, level = this.level((cx + 0.5) * C, (cz + 0.5) * C);
    const chance = Math.min(K.max, K.more * (level - 1)), R = wRng(wHash(cx, cz, 909));
    return { n: K.n + (R() < chance ? 1 : 0), level, chance };
  },
  // #191: what a world kit at (x, z) mends: HEAL.kit grown with the level there, as robot toughness grows
  kitMend(x, z) { return Math.round(HEAL.kit * this.tough(this.level(x, z))); },
  // #191: the chunk's kits, each at a seeded spot a mech can stand on (as a part's, off a ring's floor and away from the parts).
  // #205: away from the parts' spots, a part picked up or not, so a kit is at the same spot whether its chunk's part is taken
  kitsFor(ch) {
    const C = WORLD.chunk, x0 = ch.cx * C, z0 = ch.cz * C, R = wRng(wHash(ch.cx, ch.cz, 910)), ring = this.ringAt(ch.cx, ch.cz);
    const ok = (x, z) => Math.hypot(x, z) > 20 && !this.inCave(x, z, -2) && !this.inTower(x, z, -2) && (!ring || Math.hypot(x - ring.x, z - ring.z) > WORLD.rings.flat)
      && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 1.5)
      && ch.partSpots.every(([px, pz]) => Math.hypot(px - x, pz - z) > 8) && ch.kits.every((k) => Math.hypot(k.x - x, k.z - z) > 20);
    const { n } = this.kitsAt(ch.cx, ch.cz);
    for (let i = 0; i < n; i++) {
      let at = null;
      for (let t = 0; t < WORLD.kits.tries && !at; t++) { const x = x0 + 6 + R() * (C - 12), z = z0 + 6 + R() * (C - 12); if (ok(x, z)) at = [x, z]; }
      // (none found: the chunk scanned on a 6 m grid from a seeded corner, so a crowded chunk still gets its kit)
      const o = Math.floor(R() * 16);
      for (let j = 0; j < 256 && !at; j++) { const g = (j + o) % 256, x = x0 + 3 + (g % 16) * 6, z = z0 + 3 + Math.floor(g / 16) * 6; if (ok(x, z)) at = [x, z]; }
      if (!at) continue;
      const k = Kits.add(at[0], at[1], 'world'); k.wkey = ch.key + ':k' + i; k.level = this.level(at[0], at[1]); k.mend = this.kitMend(at[0], at[1]);
      ch.kits.push(k);
    }
  },
  addPine(ch, wkey, x, z, s, snowy) {
    const G = this.G, t = new THREE.Group(); t.position.set(x, this.h(x, z) - 0.2, z);
    const bark = mat('#6a4528', { roughness: 0.9, metalness: 0 });
    this.mesh(G.stump, bark, 0, 0.5 * s, 0, s, s, s, t);
    const top = new THREE.Group(); top.position.y = s; t.add(top);
    this.mesh(G.trunk, bark, 0, 1.5 * s, 0, s, 3 * s, s, top);
    const greens = snowy ? ['#2c5a3a', '#e8f2f8', '#f4fbff'] : ['#2c6e34', '#35803c', '#41923f'];
    for (let k = 0; k < 3; k++) this.mesh(G.cone, mat(greens[k], { roughness: 0.85, metalness: 0, flatShading: true }), 0, (2.2 + k * 1.6) * s, 0, (2.6 - k * 0.7) * s, 3 * s, (2.6 - k * 0.7) * s, top);
    ch.group.add(t);
    const p = Props.add('tree', x, z, [{ x, z, r: 0.8 * s, h: 5 }], { root: t, top, s }); p.wkey = wkey; ch.props.push(p);
  },
  addCactus(ch, wkey, x, z, s, R) {
    const G = this.G, t = new THREE.Group(); t.position.set(x, this.h(x, z) - 0.2, z);
    const green = mat('#3f8f4a', { roughness: 0.8, metalness: 0, flatShading: true });
    this.mesh(G.cyl, green, 0, 0.5 * s, 0, 0.55 * s, s, 0.55 * s, t);
    const top = new THREE.Group(); top.position.y = s; t.add(top);
    this.mesh(G.cyl, green, 0, 1.6 * s, 0, 0.5 * s, 3.2 * s, 0.5 * s, top);
    this.mesh(G.ball, green, 0, 3.2 * s, 0, 0.5 * s, 0.5 * s, 0.5 * s, top);
    for (const side of [-1, 1]) if (R() < 0.8) {
      const y = (1.2 + R() * 1.2) * s;
      this.mesh(G.cyl, green, side * 0.8 * s, y, 0, 0.32 * s, 0.32 * s, 0.32 * s, top).rotation.z = Math.PI / 2;
      this.mesh(G.cyl, green, side * 1.05 * s, y + 0.6 * s, 0, 0.3 * s, 1.3 * s, 0.3 * s, top);
    }
    ch.group.add(t);
    const p = Props.add('tree', x, z, [{ x, z, r: 0.7 * s, h: 4 }], { root: t, top, s }); p.wkey = wkey; ch.props.push(p);
  },
  addRock(ch, wkey, x, z, s, col) {
    const r = new THREE.Mesh(this.G.rocks[Math.floor(wHash3(Math.round(x), Math.round(z), 5) * 3)], mat(col, { roughness: 0.95, metalness: 0, flatShading: true }));
    r.scale.setScalar(s); r.rotation.y = wHash3(Math.round(x), Math.round(z), 6) * 6; r.position.set(x, this.h(x, z) + s * 0.25, z); r.castShadow = r.receiveShadow = true;
    ch.group.add(r);
    const p = Props.add('rock', x, z, [{ x, z, r: s * 0.95, h: s * 1.1 }], { root: r, s, col }); p.wkey = wkey; ch.props.push(p);
  },
  // a junk pile: scrap boxes and a tyre or two in a heap (it crumbles to rust-coloured rubble, as a rock does)
  addJunk(ch, wkey, x, z, s, R) {
    const G = this.G, g = new THREE.Group(); g.position.set(x, this.h(x, z), z);
    const cols = ['#8a5a3a', '#6f7a84', '#a8673a', '#5a6470', '#b8a04a'];
    for (let k = 0; k < 5; k++) {
      const b = this.mesh(G.box, mat(cols[k], { roughness: 0.8, metalness: 0.5 }), (R() - 0.5) * 2.4 * s, (0.4 + k * 0.35) * s, (R() - 0.5) * 2.4 * s, (0.8 + R() * 1.2) * s, (0.5 + R() * 0.7) * s, (0.8 + R()) * s, g);
      b.rotation.set((R() - 0.5) * 0.6, R() * 3, (R() - 0.5) * 0.6);
    }
    for (let k = 0; k < 2; k++) { const t = this.mesh(G.tyre, mat('#22252b', { roughness: 0.9, metalness: 0 }), (R() - 0.5) * 3 * s, 0.35 * s, (R() - 0.5) * 3 * s, s, s, s, g); t.rotation.x = Math.PI / 2 + (R() - 0.5) * 0.5; }
    ch.group.add(g);
    const p = Props.add('rock', x, z, [{ x, z, r: 1.7 * s, h: 2.2 * s }], { root: g, s: 1.6 * s, col: '#8a5a3a' }); p.wkey = wkey; ch.props.push(p);
  },
  // the city: a tower in each block, tall with lots of windows, signs or screens on poles on the roofs, and an antenna
  // on the chunk's tallest tower. A tower can't be smashed. #167 slice 4: its walls block (kind 'rock') but its doorway
  // doesn't: a mech drives in, to the people inside (towerInside)
  city(ch, clear) {
    const B = WORLD.city.block, M = this.M, G = this.G;
    const built = [];
    for (const { x: cx, z: cz, w, hgt, m, sign, pad } of this.cityPlan(ch.cx, ch.cz)) {   // (#208: the seeded spots; the ground under each flattened)
      if (!pad || !clear(cx, cz, w * 0.75)) continue;
      const y = Math.min(this.h(cx - w / 2, cz - w / 2), this.h(cx + w / 2, cz - w / 2), this.h(cx - w / 2, cz + w / 2), this.h(cx + w / 2, cz + w / 2)) - 2;
      const t = new THREE.Mesh(this.towerGeo(w, hgt + 2), M.towers[m]); t.position.set(cx, y, cz); t.castShadow = t.receiveShadow = true; ch.group.add(t);
      const top = y + hgt + 2, tw = { ch, mesh: t, m, x: cx, z: cz, r: w * 0.72, top, extra: [] };
      // a sign or a screen on poles on the roof
      if (sign < 0.75) {
        const hex = ['#ff3d6e', '#3ff0ff', '#ffd21f', '#7cff6b'][Math.floor(sign * 16) % 4], pole = mat('#3a3f4a', { roughness: 0.6, metalness: 0.6 });
        const sw = w * 0.7, ph = 3;
        for (const s of [-1, 1]) this.mesh(G.cyl, pole, cx + s * sw * 0.4, top + ph / 2, cz, 0.18, ph, 0.18, ch.group);
        tw.extra.push(this.mesh(G.box, mat('#1a1d26', { roughness: 0.5 }), cx, top + ph + 1.4, cz, sw, 2.8, 0.4, ch.group));
        tw.extra.push(this.mesh(G.box, glowMat(hex, 1.6), cx, top + ph + 1.4, cz + 0.22, sw * 0.9, 2.3, 0.05, ch.group));
      }
      tw.w = w; tw.hgt = hgt;
      this.towerInside(ch, tw, Math.floor(cx / B), Math.floor(cz / B));   // #167 slice 4: its walls, door, inside and people
      ch.towers.push(tw); built.push(tw);
    }
    // the antenna on the tallest
    const tall = built.reduce((a, t) => (!a || t.top > a.top ? t : a), null);
    if (tall) {
      const steel = mat('#c8ccd4', { roughness: 0.4, metalness: 0.8 });
      this.mesh(G.cyl, steel, tall.x + 2, tall.top + 6, tall.z - 2, 0.22, 12, 0.22, ch.group);
      this.mesh(G.cyl, steel, tall.x + 2, tall.top + 3, tall.z - 2, 0.9, 0.25, 0.9, ch.group);
      this.mesh(G.ball, glowMat('#ff2a2a', 3), tall.x + 2, tall.top + 12.3, tall.z - 2, 0.4, 0.4, 0.4, ch.group);
      tall.antenna = true;
    }
  },
  // ---- #167 slice 4: city insides (WORLD.inside). A tower's door is on one of its four sides (tw.side: its outward
  // normal SIDES[side]), from its own seeded numbers (block bx, bz: never the load order); its walls block as lines of
  // overlapping circles along the faces, with none across the doorway; inside are its floor, lamps, a lift on the back wall
  // (shown only while the tower is see-through) and its people ----
  towerInside(ch, tw, bx, bz) {
    const I = WORLD.inside, G = this.G, R = wRng(wHash(bx, bz, 515)), w = tw.w, half = w / 2, D = this.doorW(w);
    const side = Math.floor(R() * 4), [nx, nz] = SIDES[side], tx = -nz, tz = nx, y0 = this.h(tw.x, tw.z);
    Object.assign(tw, { key: ch.key + ':t' + bx + ',' + bz, side, nx, nz, y0, doorW: D, people: [], inside: false });
    // the walls: each face a line of circles, from corner to corner, evenly spaced at most wallGap apart; the door's face
    // in two lines, either side of the doorway (their edges D apart). A face's last corner is the next face's first, so
    // it's left to that one (end: false). #208: on a 12 m tower the doorway runs corner to corner, so the lines either
    // side of it are only the corner (s0 = s1): the first corner circle once, the other corner left to the next face
    const line = (fx, fz, s0, s1, end = true) => {
      const n = s1 - s0 < 1e-6 ? 0 : Math.max(1, Math.ceil((s1 - s0) / I.wallGap));
      for (let k = 0; k <= (end ? n : n - 1); k++) {
        const s = n ? s0 + (s1 - s0) * k / n : s0, o = { x: tw.x + fx * half + (-fz) * s, z: tw.z + fz * half + fx * s, r: I.wallR, h: tw.hgt + 2, kind: 'rock', prop: null, wall: true };
        obstacles.push(o); ch.obs.push(o);
      }
    };
    SIDES.forEach(([fx, fz], i) => {
      if (i !== side) line(fx, fz, -half, half, false);
      else { line(fx, fz, -half, Math.max(-half, -(D / 2 + I.wallR))); line(fx, fz, Math.min(half, D / 2 + I.wallR), half, false); }
    });
    // the doorway: a warm lit panel on the face (put away while the tower is see-through), a glowing frame round it and an
    // awning over it, so it reads as a way in from down the street
    const M = this.insideMats(), yaw = Math.atan2(nx, nz), fx0 = tw.x + nx * half, fz0 = tw.z + nz * half;
    const door = new THREE.Group(); door.position.set(fx0, y0, fz0); door.rotation.y = yaw; ch.group.add(door);
    tw.doorPanel = this.mesh(G.box, M.lobby, 0, I.doorH / 2, 0.06, D, I.doorH, 0.2, door);
    for (const s of [-1, 1]) this.mesh(G.box, M.frame, s * (D / 2 + 0.2), I.doorH / 2, 0.2, 0.4, I.doorH + 0.4, 0.3, door);
    this.mesh(G.box, M.frame, 0, I.doorH + 0.2, 0.2, D + 0.8, 0.4, 0.3, door);
    this.mesh(G.box, M.awning[tw.m], 0, I.doorH + 0.9, 1.2, D + 2, 0.35, 2.4, door);
    // inside (in the tower's own frame: +z out of the door): the floor, lamps under the next floor up, the lift
    const inner = new THREE.Group(); inner.position.set(tw.x, y0, tw.z); inner.rotation.y = yaw; inner.visible = false; ch.group.add(inner);
    this.mesh(G.box, M.floor, 0, -0.15, 0, w - 0.4, 0.4, w - 0.4, inner).castShadow = false;
    const L = I.doorH + 2;
    for (const [lx, lz] of [[-w / 4, -w / 4], [w / 4, -w / 4], [-w / 4, w / 4], [w / 4, w / 4]]) this.mesh(G.box, M.lamp, lx, L, lz, 2.2, 0.2, 2.2, inner).castShadow = false;
    this.mesh(G.box, M.lift, 0, 3.2, -(half - 0.35), 3.4, 6.4, 0.3, inner);
    this.mesh(G.box, M.liftGap, 0, 3.2, -(half - 0.5), 0.12, 6.2, 0.1, inner);
    this.mesh(G.box, M.button, 2.3, 3, -(half - 0.45), 0.35, 0.35, 0.12, inner);
    tw.inner = inner;
    // its people: fewest to most of them, each at a seeded spot off the walls, out of the way in from the door and apart
    const n = I.people[0] + Math.floor(R() * (I.people[1] - I.people[0] + 1)), m = half - I.edge, spots = [];
    for (let t = 0; t < 40 && spots.length < n; t++) {
      const a = (R() * 2 - 1) * m, b = (R() * 2 - 1) * m;   // a: across the door, b: out towards it
      if (Math.abs(a) < D / 2 && b > -m * 0.3) continue;   // (the way in from the door is kept clear)
      if (spots.some(([p, q]) => Math.hypot(p - a, q - b) < 2.2)) continue;
      spots.push([a, b]);
    }
    for (let t = 0; spots.length < n && t < n; t++) spots.push([(t % 2 ? 1 : -1) * m, -m + t]);   // (a crowded tower: along the back)
    spots.forEach(([a, b], k) => {
      const x = tw.x + tx * a + nx * b, z = tw.z + tz * a + nz * b;
      tw.people.push(this.person(ch, x, z, y0, R, yaw, tw.key, k));
    });
  },
  // a friendly person: legs, a shirt, arms that swing from the shoulders (the right one waves), a head with eyes and hair.
  // All shared geometries and cached materials (nothing to dispose)
  person(ch, x, z, y, R, yaw, tkey, k) {
    const G = this.G, P = this.insideMats().people, pick = (a) => a[Math.floor(R() * a.length)];
    const shirt = pick(P.shirts), skin = pick(P.skins), pants = pick(P.pants), hair = pick(P.hair);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; ch.group.add(g);
    for (const s of [-1, 1]) this.mesh(G.box, pants, s * 0.16, 0.48, 0, 0.26, 0.96, 0.3, g);
    this.mesh(G.cyl, shirt, 0, 1.36, 0, 0.36, 0.84, 0.27, g);
    this.mesh(G.ball, skin, 0, 2.02, 0, 0.27, 0.29, 0.27, g);
    this.mesh(G.ball, hair, 0, 2.16, -0.03, 0.28, 0.17, 0.28, g);
    for (const s of [-1, 1]) this.mesh(G.ball, P.eye, s * 0.1, 2.06, 0.24, 0.045, 0.045, 0.03, g);
    const arm = (s) => { const pv = new THREE.Group(); pv.position.set(s * 0.47, 1.72, 0); g.add(pv); this.mesh(G.box, shirt, 0, -0.38, 0, 0.16, 0.78, 0.16, pv); this.mesh(G.ball, skin, 0, -0.82, 0, 0.11, 0.11, 0.11, pv); return pv; };
    return { g, armR: arm(1), armL: arm(-1), home: { x, z }, x, z, yaw, face: yaw, wave: 0, t: R() * 6, key: tkey + ':' + k };
  },
  insideMats() {
    if (this.IM) return this.IM;
    const soft = (c, e = 0.12) => mat(c, { roughness: 0.75, metalness: 0, emissive: c, emissiveIntensity: e });
    this.IM = { lobby: mat('#ffe3a3', { emissive: '#ffd27a', emissiveIntensity: 0.7, roughness: 0.4, metalness: 0 }), frame: glowMat('#7cff6b', 1.4),
      awning: [soft('#3f8cff', 0.2), soft('#e8473c', 0.2), soft('#ffc21a', 0.2)], floor: soft('#e6d6ae', 0.35), lamp: glowMat('#fff6dd', 2.2),
      lift: mat('#c8ccd4', { roughness: 0.35, metalness: 0.8 }), liftGap: mat('#2a2e38', { roughness: 0.6 }), button: glowMat('#3ff0ff', 2),
      people: { shirts: ['#e8473c', '#3f8cff', '#3fbf6a', '#ffc21a', '#b46be0', '#ff8a1f', '#f4f4f4'].map((c) => soft(c)), skins: ['#f1c9a5', '#e0b48f', '#d9a479', '#a8714a', '#7a4e30'].map((c) => soft(c, 0.1)),
        pants: ['#2d3550', '#4a3a2a', '#22252b', '#56606e'].map((c) => soft(c, 0.05)), hair: ['#2a1d14', '#5a3a1e', '#d9b45a', '#111111', '#9a9a9a'].map((c) => soft(c, 0.05)), eye: mat('#14182a', { roughness: 0.4 }) } };
    return this.IM;
  },
  // the loaded tower at (x, z) (m: that far in from its walls; negative: out past them), or null. The chunk's and its
  // neighbours' (a wide margin reaches over a chunk's edge)
  inTower(x, z, m = 0) {
    const C = WORLD.chunk, cx = Math.floor(x / C), cz = Math.floor(z / C);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const ch = this.chunks.get(this.key(cx + dx, cz + dz)); if (!ch) continue;
      for (const t of ch.towers) { const H = t.w / 2 - m; if (Math.abs(x - t.x) < H && Math.abs(z - t.z) < H) return t; }
    }
    return null;
  },
  // every tick, the towers near a player: is a mech in it or at its door (it goes see-through: sync), and its people: out of
  // the way of a mech or a robot, home again when it's clear, turning to a mech that comes near and waving at it
  peopleTick(dt) {
    const I = WORLD.inside, hs = Game.humans.filter((h) => h.mech.state !== 'down');
    const bodies = [...Game.mechs.map((m) => ({ p: m.pos, r: MECH.radius })), ...Game.robots.filter((r) => !r.air && !ROBOT_TYPES[r.type]?.flies).map((r) => ({ p: r.pos, r: r.spec?.radius ?? 2 }))];
    for (const ch of this.chunks.values()) for (const t of ch.towers) {
      t.inside = Game.humans.some((h) => this.inTower(h.mech.pos.x, h.mech.pos.z, -I.ghost) === t);
      if (!Game.humans.some((h) => Math.hypot(h.mech.pos.x - t.x, h.mech.pos.z - t.z) < I.shown)) continue;
      const lim = t.w / 2 - 0.6;
      for (const q of t.people) {
        q.t += dt;
        // out of the way: pushed clear of any body standing on it (kept inside the walls), else back home at a walk
        let pushed = false;
        for (const b of bodies) {
          const dx = q.x - b.p.x, dz = q.z - b.p.z, d = Math.hypot(dx, dz), need = b.r + 0.8;
          if (d < need) { const k = d > 1e-3 ? need / d : 1; q.x = b.p.x + (d > 1e-3 ? dx * k : need); q.z = b.p.z + (d > 1e-3 ? dz * k : 0); pushed = true; }
        }
        q.x = clamp(q.x, t.x - lim, t.x + lim); q.z = clamp(q.z, t.z - lim, t.z + lim);
        // (pinned against a wall with a body still on it: out along the wall instead)
        if (pushed) for (const b of bodies) {
          const dx = q.x - b.p.x, dz = q.z - b.p.z, need = b.r + 0.8; if (dx * dx + dz * dz >= need * need) continue;
          if (Math.abs(q.x - t.x) >= lim - 1e-6) q.z = clamp(b.p.z + Math.sign(dz || 1) * Math.sqrt(Math.max(0, need * need - dx * dx)), t.z - lim, t.z + lim);
          else if (Math.abs(q.z - t.z) >= lim - 1e-6) q.x = clamp(b.p.x + Math.sign(dx || 1) * Math.sqrt(Math.max(0, need * need - dz * dz)), t.x - lim, t.x + lim);
        }
        if (!pushed && bodies.every((b) => Math.hypot(q.home.x - b.p.x, q.home.z - b.p.z) > b.r + 2)) {
          const dx = q.home.x - q.x, dz = q.home.z - q.z, d = Math.hypot(dx, dz), s = Math.min(d, 1.4 * dt);
          if (d > 1e-3) { q.x += dx / d * s; q.z += dz / d * s; }
        }
        // a mech near: turn to it and wave; none: face the door, arms down
        let near = null, nd = I.wave;
        for (const h of hs) { const d = Math.hypot(h.mech.pos.x - q.x, h.mech.pos.z - q.z); if (d < nd) { nd = d; near = h.mech; } }
        const want = near ? Math.atan2(near.pos.x - q.x, near.pos.z - q.z) : Math.atan2(t.nx, t.nz);
        const da = wrapAngle(want - q.face); q.face = wrapAngle(q.face + clamp(da, -5 * dt, 5 * dt));
        q.wave = near ? Math.min(1, q.wave + 3 * dt) : Math.max(0, q.wave - 2 * dt);
        q.g.position.set(q.x, t.y0 + 0.05 + (q.wave > 0 ? Math.abs(Math.sin(q.t * 4.5)) * 0.06 * q.wave : 0), q.z); q.g.rotation.y = q.face;
        q.armR.rotation.z = q.wave * (2.5 + 0.45 * Math.sin(q.t * 9));
        q.armL.rotation.z = -0.08 - 0.05 * Math.sin(q.t * 1.3);
      }
    }
  },
  // #208: a w m tower's doorway (m between the wall circles either side): WORLD.inside.door, or on a tower too narrow
  // for it, the widest that fits between its corner circles
  doorW(w) { const I = WORLD.inside; return Math.min(I.door, w - 2 * I.wallR); },
  // #296 (Daniel's pick C): the side a tower spot's door is on (towerInside's first draw from its block's own numbers)
  doorSide(bx, bz) { return Math.floor(wRng(wHash(bx, bz, 515))() * 4); },
  // #296 (Daniel's pick C): is a circle of radius r at (x, z) within WORLD.inside.doorClear of a tower's doorway (measured
  // from the opening between its corner circles: out in front of it and round its two ends). From the seeded tower spots
  // (cityPlan, as towerPad reads them) of its block and the blocks round it, never the loaded towers, so the answer is the
  // same whichever chunk loads first
  nearDoor(x, z, r) {
    const I = WORLD.inside, B = WORLD.city.block, n = WORLD.chunk / B, bx = Math.floor(x / B), bz = Math.floor(z / B);
    for (let i = bx - 1; i <= bx + 1; i++) for (let j = bz - 1; j <= bz + 1; j++) {
      const ci = Math.floor(i / n), cj = Math.floor(j / n), p = this.cityPlan(ci, cj)[(i - ci * n) * n + (j - cj * n)];
      if (!p.pad) continue;
      const [nx, nz] = SIDES[this.doorSide(i, j)], a = (x - p.x) * -nz + (z - p.z) * nx, b = (x - p.x) * nx + (z - p.z) * nz - p.w / 2;
      if (Math.hypot(Math.max(0, Math.abs(a) - this.doorW(p.w) / 2), b) < I.doorClear + r) return true;   // from the doorway's line, its ends included
    }
    return false;
  },
  // #296 (Daniel's pick C): a built chunk's props near a doorway (nearDoor) are taken out, as dropBroken takes out the ones
  // smashed: everything is placed first, so every other prop, part, kit and robot stands where it always did (skipping
  // one while placing would shift the seeded numbers of every prop after it). Not counted as smashed
  dropDoorsteps(ch) {
    for (const p of ch.props.filter((q) => q.obs.some((o) => this.nearDoor(o.x, o.z, o.r)))) {
      for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
      const i = Props.list.indexOf(p); if (i >= 0) Props.list.splice(i, 1);
      p.root.parent?.remove(p.root);
      ch.props.splice(ch.props.indexOf(p), 1);
      (ch.doorDropped ||= []).push(p.wkey);
    }
  },
  // what the hooks see of a tower
  towerState(t) {
    const M = this.M;
    return { key: t.key, x: r3(t.x), z: r3(t.z), w: t.w, side: t.side, door: { x: r3(t.x + t.nx * t.w / 2), z: r3(t.z + t.nz * t.w / 2), nx: t.nx, nz: t.nz, width: r3(t.doorW) },
      inside: t.inside, ghost: t.mesh.material !== M.towers[t.m], innerShown: !!t.inner.visible, panelShown: !!t.doorPanel.visible,
      people: t.people.map((q) => ({ key: q.key, x: r3(q.x), z: r3(q.z), home: { x: r3(q.home.x), z: r3(q.home.z) }, wave: r3(q.wave), face: r3(q.face), shown: !!q.g.visible })) };
  },
  // a cave: rock walls each side and at the back, a roof over the hall (how dark it is inside: darkSync)
  addCave(ch, c) {
    const K = WORLD.cave, G = this.G, M = this.M, g = new THREE.Group(), y = c.y - 1;
    g.position.set(c.x, y, c.z); g.rotation.y = c.ry;
    const T = K.wall, D = K.back + T, H = K.top;
    const parts = [
      this.mesh(G.box, M.caveRock, -(K.hw + T / 2), H / 2, -D / 2, T, H, D, g),
      this.mesh(G.box, M.caveRock, K.hw + T / 2, H / 2, -D / 2, T, H, D, g),
      this.mesh(G.box, M.caveRock, 0, H / 2, -(K.back + T / 2), 2 * K.hw, H, T, g),
      this.mesh(G.box, M.caveRock, 0, K.roof + (H - K.roof) / 2, -K.back / 2, 2 * K.hw, H - K.roof, K.back, g),
    ];
    // rough rock heaped over the shell, so it reads as a hill
    for (let k = 0; k < 5; k++) { const r = this.mesh(G.rocks[k % 3], M.caveRock, (k - 2) * 5, H + 1, -D / 2 + ((k * 7) % 5 - 2) * 3, 7, 5, 7, g); parts.push(r); }
    for (const p of parts) p.receiveShadow = true;
    ch.group.add(g);
    // the walls block as lines of circles (3 m apart, overlapping)
    const add = (lx, lz) => { const [x, z] = this.toWorld(c, lx, lz), o = { x, z, r: T / 2, h: H, kind: 'rock', prop: null }; obstacles.push(o); ch.obs.push(o); };
    for (let lz = -T / 2; lz >= -D; lz -= 3) { add(-(K.hw + T / 2), lz); add(K.hw + T / 2, lz); }
    for (let lx = -K.hw; lx <= K.hw; lx += 3) add(lx, -(K.back + T / 2));
    ch.caves.push({ ch, c, parts, D, W: K.hw + T });
  },
  // ---- robots: about half the chunks away from the start have one (a drone swarm counts as one), of a seeded type,
  // roaming near where it came out; at most WORLD.robots.cap out at once. One that's beaten and fixed or taken apart never
  // comes back; one left glitched far behind goes, and comes again when its chunk loads again.
  // #167 slice 2: each is as tough as the level where it comes out (World.level), and from WORLD.harder.boss.from a chunk may
  // be a boss's (World.bossAt): its boss group in place of the roaming robot ----
  robotsFor(ch) {
    const RW = WORLD.robots, C = WORLD.chunk, R = wRng(wHash(ch.cx, ch.cz, 303)), key = ch.key + ':r', B = this.bossAt(ch.cx, ch.cz);
    // (#194: the pick is drawn as before, and mapped over the types the spot's level has (robotTypes) once the spot is found)
    const roll = R(), pick = R(), may = !B && this.crewMay(ch.cx, ch.cz);
    if ((!B && roll >= RW.chance) || ch.ring || this.gone.has(key) || this.live.has(key) || Game.robots.some((r) => r.net && r.wkey === key) || this.live.size >= RW.cap || !Game.humans[0]) return;
    if (B && [...this.live.values()].filter((l) => l.boss).length >= WORLD.harder.boss.cap) return;
    const room = B ? WORLD.harder.boss.clear : may ? RW.crewRoom : 4;
    let at = null;
    for (let t = 0; t < 10 && !at; t++) {
      const x = ch.cx * C + 10 + R() * (C - 20), z = ch.cz * C + 10 + R() * (C - 20);
      if (Math.hypot(x, z) < RW.away || this.inCave(x, z, -4 - (B || may ? room : 0)) || this.inTower(x, z, -4 - (B ? room + WORLD.harder.boss.escorts.ring : may ? room : 0)) || Game.mechs.some((m) => Math.hypot(m.pos.x - x, m.pos.z - z) < 45)) continue;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + room)) continue;
      if (this.cpIn(x, z, 4)) continue;   // (#271: never in a checkpoint's safe zone: its own post is up already, cpFor)
      at = [x, z];
    }
    if (!at) return;
    const lv = this.level(at[0], at[1]), k = this.tough(lv) * Waves.health(), types = this.robotTypes(lv), type = types[Math.floor(pick * types.length)], crew = type === 'ninja';
    const list = B ? this.bossGroup(ch, B, at[0], at[1]) : [].concat(spawn(type, at[0], at[1], crew ? minionsFor(lv) : undefined) || []);   // (#194: a crew's minions by its level)
    for (const r of list) { r.home = { x: at[0], z: at[1] }; r.wkey = key; r.wlevel = lv; r.pos.y = groundH(r.pos.x, r.pos.z) + (r.lift || 0); if (k !== 1) r.health = r.maxHealth = Math.round(r.maxHealth * k); }
    if (B) list.boss = B.type;
    this.live.set(key, list);
  },
  // #167 slice 2: the level at a spot (1 at the start, one more every WORLD.harder.step m out) and the toughness it gives
  level(x, z) { return 1 + Math.floor(Math.hypot(x, z) / WORLD.harder.step); },
  tough(lv) { const H = WORLD.harder; return Math.min(H.toughMax, 1 + H.tough * (Math.max(1, lv) - 1)); },
  // #193: the band a roaming robot's facts are picked by at level lv (WORLD.harder.facts)
  band(lv) { const F = WORLD.harder.facts, l = Math.max(1, Math.floor(Number(lv) || 1)); return (F.filter((b) => l >= b.from).pop() || F[0]).band; },
  // is chunk (cx, cz) a boss's? Its own seeded roll (never the load order or how many are out), under the chance at the level
  // of its middle: { type, level } or null
  bossAt(cx, cz) {
    const H = WORLD.harder.boss, C = WORLD.chunk, lv = this.level((cx + 0.5) * C, (cz + 0.5) * C);
    if (lv < H.from) return null;
    const R = wRng(wHash(cx, cz, 606)), roll = R(), pick = R();
    if (roll >= Math.min(H.max, H.chance + H.more * (lv - H.from))) return null;
    return { type: H.types[Math.floor(pick * H.types.length)], level: lv };
  },
  // a boss group at (x, z): the boss; its satellite from the mode's satellite level (it links to the boss); its escorts
  bossGroup(ch, B, x, z) {
    const E = WORLD.harder.boss.escorts, R = wRng(wHash(ch.cx, ch.cz, 607)), out = [], M = MODES[Waves.mode()];
    const boss = spawn(B.type, x, z); if (boss) out.push(boss);
    if (B.level >= (M.satellite ?? SATELLITE.from)) { const a = R() * Math.PI * 2, s = spawn('satellite', x + Math.cos(a) * 8, z + Math.sin(a) * 8); if (s) out.push(s); }
    const n = Math.min(E.max, Math.max(0, Math.floor((B.level - WORLD.harder.boss.from) / E.every)));
    for (let i = 0; i < n; i++) {
      const t = E.types[Math.floor(R() * E.types.length)], a = (i / n) * Math.PI * 2 + R();
      out.push(...[].concat(spawn(t, x + Math.cos(a) * E.ring, z + Math.sin(a) * E.ring) || []));
    }
    return out;
  },
  // #194 (1A): the first level a Ninja crew can come out at in the mode the run follows (Normal and Hard: NINJA.from, 3; Easy 6)
  crewFrom() { return MODES[Waves.mode()].ninja ?? NINJA.from; },
  // can chunk (cx, cz) have a Ninja crew? If its farthest point from the start is at crewFrom or past it (its robot's spot
  // then keeps WORLD.robots.crewRoom clear)
  crewMay(cx, cz) {
    const C = WORLD.chunk, far = (c) => Math.max(Math.abs(c * C), Math.abs((c + 1) * C));
    return this.level(far(cx), far(cz)) >= this.crewFrom();
  },
  // the types a roaming robot coming out at level lv is picked from: WORLD.robots.types, and the Ninja crew as one more from
  // crewFrom (about 1 in 5 there)
  robotTypes(lv) { const T = WORLD.robots.types; return lv >= this.crewFrom() ? T.concat('ninja') : T; },
  // #194 (2A / 3A): does reaching level lv send the Copier? From COPIER.wave.from (4, at 450 m; Easy's MODES.easy.copier, 6,
  // at 750 m) every COPIER.wave.every levels (4, 6, 8 …), as the waves have it. Its own rule (Waves.copier's written-out
  // waves and boss waves are the waves')
  copierAt(lv) { const W = COPIER.wave, M = MODES[Waves.mode()]; return Number.isInteger(lv) && lv >= W.from && lv >= (M.copier ?? W.from) && (lv - W.from) % W.every === 0; },
  // player 1 has reached level lv: the first time this run on a copier level, the Copier flies in to them (as on a copier
  // wave, COPIER.arrive s on). Once a level a run: back over a level line it doesn't come again. Nothing is saved: after a
  // reload it can come again
  copierCheck(lv) {
    if (this.copied.has(lv) || !this.copierAt(lv)) return null;
    this.copied.add(lv);
    const c = Copier.launch(); c.level = lv;
    return c;
  },
  // every 2 s: a robot fixed or taken apart is gone for good; a group still glitched far past the loaded chunks goes
  sweep() {
    const far = (WORLD.keep + 0.5) * WORLD.chunk;
    for (const [key, list] of this.live) {
      const left = list.filter((r) => Game.robots.includes(r) && !r.net && r.state !== 'ally' && !Game.squad.includes(r));
      if (!left.length) { this.gone.add(key); this.live.delete(key); continue; }
      if (left.every((r) => r.state === 'glitched' && !r.repairBy && Game.humans.every((h) => Math.hypot(h.mech.pos.x - r.pos.x, h.mech.pos.z - r.pos.z) > far))) {
        const some = left.length < list.length;
        for (const r of left) if (!Two.hand(r)) removeRobot(r);   // (#167 slice 7: near the friend, it's theirs now)
        const sw = left[0].swarm; if (sw != null && !Game.robots.some((r) => r.swarm === sw)) delete Game.swarms[sw];
        if (some) this.gone.add(key);   // (some of it beaten: what's left doesn't come back whole)
        this.live.delete(key);
      }
    }
    // #194: a Copier's clone left glitched far behind goes too, as a roaming robot does (it isn't a chunk's: it never comes back)
    for (const r of Game.robots.filter((q) => q.clone && !q.net && !q.wkey && q.state === 'glitched' && !q.repairBy)) if (Game.humans.every((h) => Math.hypot(h.mech.pos.x - r.pos.x, h.mech.pos.z - r.pos.z) > far) && !Two.hand(r)) removeRobot(r);
  },
  // #189: whoever is playing's saved world parts (worldTaken of their record) as a set, made again when the list changes
  savedSet() {
    const r = Facts.rec, arr = isObj(r?.world) ? r.world.taken : null;
    if (!this.saved || this.saved.rec !== r || this.saved.arr !== arr) this.saved = { rec: r, arr, set: new Set(worldTaken(r)) };
    return this.saved.set;
  },
  // a ground part already picked up: this session (by anyone, Guest too) or, saved, by whoever is playing
  isTaken(wkey) { return this.taken.has(wkey) || this.savedSet().has(wkey); },
  // #189: a ground part picked up: never back this session, and for a saved child never back after a reload either: its
  // key goes in their record's world.taken (a new list each time, so savedSet sees it). The caller saves (Garage.collect)
  take(wkey) {
    this.taken.add(wkey);
    const C = Facts.child, r = Facts.rec; if (!r || !C || C.guest) return;
    const t = worldTaken(r); if (t.includes(wkey)) return;
    t.push(wkey); r.world = { ...(isObj(r.world) ? r.world : {}), taken: t.slice(-WORLD_SAVE.takenMax) };
  },
  // #200: whoever is playing's saved rings won (worldRings of their record) as a set, made again when the list changes
  savedRingSet() {
    const r = Facts.rec, arr = isObj(r?.world) ? r.world.rings : null;
    if (!this.savedRings || this.savedRings.rec !== r || this.savedRings.arr !== arr) this.savedRings = { rec: r, arr, set: new Set(worldRings(r)) };
    return this.savedRings.set;
  },
  // a ring already won: this run (by anyone, Guest too) or, saved, by whoever is playing
  ringIsWon(key) { return this.ringsWon.has(key) || this.savedRingSet().has(key); },
  // #200: a ring won: won for the run, and for a saved child won after a reload too: its key goes in their record's
  // world.rings (a new list each time, so savedRingSet sees it). The caller saves (ringWin's payout, Garage.collect)
  winRing(key) {
    this.ringsWon.add(key);
    const C = Facts.child, r = Facts.rec; if (!r || !C || C.guest) return;
    const t = worldRings(r); if (t.includes(key)) return;
    t.push(key); r.world = { ...(isObj(r.world) ? r.world : {}), rings: t.slice(-WORLD_SAVE.ringsMax) };
  },
  // #198: whoever is playing's saved world.gone or world.broken (f) as a set, made again when the list changes
  savedOf(f) {
    const r = Facts.rec, arr = isObj(r?.world) ? r.world[f] : null, c = this.savedLists[f];
    if (!c || c.rec !== r || c.arr !== arr) this.savedLists[f] = { rec: r, arr, set: new Set(WORLD_LISTS[f][0](r)) };
    return this.savedLists[f].set;
  },
  // #198: key in a saved child's record's world[f] (a new list each time, so savedOf sees it), saved at once. Guest: nothing
  remember(f, key) {
    const C = Facts.child, r = Facts.rec; if (!r || !C || C.guest) return;
    const t = WORLD_LISTS[f][0](r); if (t.includes(key)) return;
    t.push(key); r.world = { ...(isObj(r.world) ? r.world : {}), [f]: t.slice(-WORLD_SAVE[WORLD_LISTS[f][1]]) };
    Facts.save();
  },
  // a prop smashed: this session (by anyone, Guest too) or, saved, by whoever is playing
  isBroken(wkey) { return this.broken.has(wkey) || this.savedOf('broken').has(wkey); },
  // #198: a world prop smashed (Props.smash): never back this session, and for a saved child never after a reload either
  smashed(wkey) { this.broken.add(wkey); this.remember('broken', wkey); },
  // #198: world robot r fixed or taken apart (fixRobot, takeParts): its key (its whole group's: what's left doesn't come
  // back whole, as sweep has it) is gone for good this session, and for a saved child after a reload too. Only a chunk's
  // roaming robot (in live): a ring's champion has world.rings
  beat(r) {
    if (!Game.world || !r?.wkey || !this.live.has(r.wkey)) return;
    this.gone.add(r.wkey); this.remember('gone', r.wkey);
  },
  // #198: a built chunk's props already smashed are taken out (built first, so the props after them, the parts, the ring
  // and the kits stand where they always do), as unload takes props out
  dropBroken(ch) {
    for (const p of ch.props.filter((q) => this.isBroken(q.wkey))) {
      p.broken = true;
      for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
      const i = Props.list.indexOf(p); if (i >= 0) Props.list.splice(i, 1);
      p.root.parent?.remove(p.root);
      ch.props.splice(ch.props.indexOf(p), 1);
    }
  },
  // the ground parts found so far (those picked up in the loaded chunks counted in at once)
  foundN() { for (const ch of this.chunks.values()) for (const q of ch.parts) if (q.found) this.taken.add(q.wkey); return this.taken.size; },
  tick(dt) {
    this.update(false);
    this.foundN();
    // #167 slice 2: player 1's level, on the HUD's wave chip (Waves.draw); it pulses on the way out to a higher one
    const p = Game.humans[0]?.mech.pos;
    if (p) { const lv = this.level(p.x, p.z); if (lv !== this.lvl) { if (this.lvl && lv > this.lvl) updateHud.newWave = true; this.lvl = lv; Waves.draw(); this.copierCheck(lv); } }   // (#194: the Copier)
    this.sweepT -= dt; if (this.sweepT <= 0) { this.sweepT = 2; this.sweep(); }
    this.ringTick(dt);   // #167 slice 3
    this.summitTick(dt);   // #167 slice 5
    this.cpTick(dt);   // #255
    this.peopleTick(dt);   // #167 slice 4
  },
  // drawn: a tower or a cave between the camera and the mech (or round the camera) goes see-through; a mech inside a cave's
  // hall, only the walls or roof in the way
  sync() {
    const h = Game.humans[0]; if (!h) return;
    const c = h.rig.cam.position, p = h.mech.pos, M = this.M; if (!M) return;
    const cuts = (x, z, r) => {
      if (Math.hypot(c.x - x, c.z - z) < r) return true;
      const sx = p.x - c.x, sz = p.z - c.z, L2 = sx * sx + sz * sz || 1, t = clamp(((x - c.x) * sx + (z - c.z) * sz) / L2, 0, 1);
      return Math.hypot(c.x + sx * t - x, c.z + sz * t - z) < r;
    };
    for (const ch of this.chunks.values()) {
      for (const t of ch.towers) {
        // (#167 slice 4: and while a mech is in it or at its door, so its insides and its people show; they're drawn only then)
        const ghost = t.inside || (c.y < t.top + 2 && cuts(t.x, t.z, t.r + 1));
        t.mesh.material = ghost ? M.towerGhosts[t.m] : M.towers[t.m];
        t.inner.visible = ghost; t.doorPanel.visible = !ghost;
        for (const q of t.people) q.g.visible = ghost;
      }
      for (const cv of ch.caves) {
        // (#247: the same cave by its chunk, not the same object: World.caves clears itself now and then and makes it anew)
        const inside = Game.humans.some((q) => { const k = this.inCave(q.mech.pos.x, q.mech.pos.z); return !!k && k.cx === cv.c.cx && k.cz === cv.c.cz; });
        // (#167 slice 6: a mech inside: only the walls (or the roof, with the rock on it) in the camera's way; the rest stay
        // solid, so the headlights have walls to shine on and the open air doesn't show through.
        // #247: judged from the camera before its shake (h.rig.steady), with a margin: a box that went see-through stays so
        // until the view clears it by WORLD.cave.keep m more, so footfalls can't flick it back and forth)
        const ghost = !inside && cuts(cv.c.mx, cv.c.mz, cv.W + 2), s = h.rig.steady || c;
        const hide = inside ? cv.parts.slice(0, 4).map((m, i) => this.inWay(cv.c, m, s, p, cv.hid?.[i] ? WORLD.cave.keep : 0)) : null;
        cv.hid = hide;
        cv.parts.forEach((m, i) => { m.material = ghost || hide?.[Math.min(i, 3)] ? M.caveGhost : M.caveRock; });
      }
    }
    this.darkSync();   // #167 slice 6
  },
  // ---- #167 slice 6: the dark in the caves, and the headlights (WORLD.dark). It's player 1's view that darkens (the daylight,
  // the sky and the haze together), by how deep in a cave the mech is, so nothing is kept and walking out is full daylight
  // again. The headlights' light is in the scene for the whole world run, at 0 out of a cave: a light coming and going would
  // rebuild every material at the cave's door ----
  darkMake() {
    if (this.DK) return;
    const D = WORLD.dark, U = Meadow.sky.material.uniforms, lamp = () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3, 2.4), toneMapped: false, fog: false }));
      m.visible = false; scene.add(m); return m;
    };
    const beam = new THREE.SpotLight('#fff0cc', 0, D.reach[0], D.wide[0], D.soft, D.fall);
    scene.add(beam, beam.target);
    this.DK = { beam, lamps: [lamp(), lamp()], hemi: Meadow.hemi.intensity, sun: Meadow.sun.intensity, fog: scene.fog.color.clone(), sky: ['top', 'mid', 'bot'].map((k) => [U[k].value, U[k].value.clone()]), depth: 0, v: new THREE.Vector3() };
  },
  // is cave c's box m (a wall, or its roof) on the way from the camera (a) to over the mech (at b), or round the camera?
  // (more: m more all round, #247's margin for a box already see-through)
  inWay(c, m, a, b, more = 0) {
    const [ax, az] = this.local(c, a.x, a.z), [bx, bz] = this.local(c, b.x, b.z), A = [ax, a.y - (c.y - 1), az], B = [bx, b.y + 6.2 - (c.y - 1), bz];
    const O = m.position.toArray(), S = m.scale.toArray(); let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) {
      const lo = O[i] - S[i] / 2 - 0.25 - more, hi = O[i] + S[i] / 2 + 0.25 + more, d = B[i] - A[i];
      if (Math.abs(d) < 1e-6) { if (A[i] < lo || A[i] > hi) return false; continue; }
      const u = (lo - A[i]) / d, v = (hi - A[i]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 <= t1;
  },
  darkSync() {
    const K = this.DK, D = WORLD.dark, m = Game.humans[0]?.mech; if (!K || !m) return;
    const d = K.depth = this.depthAt(m.pos.x, m.pos.z), mix = ([a, b]) => lerp(a, b, d);
    // the daylight goes by the same share each metre in, so each step in is darker than the last
    const air = Math.pow(D.air, d);
    Meadow.hemi.intensity = K.hemi * Math.pow(D.sky, d); Meadow.sun.intensity = K.sun * Math.pow(D.sun, d);
    scene.fog.color.copy(K.fog).multiplyScalar(air); scene.fog.far = mix([WORLD.fog[1], D.far]);
    for (const [c, c0] of K.sky) c.copy(c0).multiplyScalar(air);
    const T = m.model?.torso, on = T && d > 0 ? wSmooth(clamp(d / D.on, 0, 1)) * Math.max(0.4, m.glow ?? 1) : 0;   // (a mech that's down: dimmed, not out)
    K.beam.intensity = mix(D.beam) * on; K.beam.distance = mix(D.reach); K.beam.angle = mix(D.wide);
    for (const l of K.lamps) l.visible = on > 0.05;
    if (!on) return;
    T.updateWorldMatrix(true, false);
    const [lx, ly, lz] = D.lamp;
    K.lamps.forEach((l, i) => l.position.copy(T.localToWorld(K.v.set(i ? lx : -lx, ly, lz))));
    K.beam.position.copy(T.localToWorld(K.v.set(0, ly + D.high, lz + D.rear)));
    K.beam.target.position.set(m.pos.x - Math.sin(m.torsoYaw) * D.ahead, m.pos.y + 1.2 + Math.tan(m.aimPitch || 0) * D.ahead, m.pos.z - Math.cos(m.torsoYaw) * D.ahead);
    K.beam.target.updateMatrixWorld();
  },
  darkState() {
    const K = this.DK; if (!K) return null;
    return { depth: r3(K.depth), hemi: Meadow.hemi.intensity, sun: Meadow.sun.intensity, fog: '#' + scene.fog.color.getHexString(), far: scene.fog.far, sky: K.sky.map(([c]) => '#' + c.getHexString()),
      beam: r3(K.beam.intensity), reach: r3(K.beam.distance), wide: r3(K.beam.angle), lamps: K.lamps.filter((l) => l.visible).length };
  },
  // ---- #167 slice 3: boxing / battle rings (WORLD.rings). A ring chunk has no roaming robot (robotsFor): its champion
  // stands in for it. #200: a ring won stays won: for the run (anyone, Guest too), and for a saved child after a reload too
  // (world.rings in their record, World.winRing), so its champion pays once ----
  // chunk (cx, cz)'s ring, from its own seeded numbers only (never the load order): { cx, cz, key, x, z, y, level, pay } or null
  ringAt(cx, cz) {
    const k = cx * 65536 + cz; if (this.ringSpots.has(k)) return this.ringSpots.get(k);
    const G = WORLD.rings, C = WORLD.chunk, R = wRng(wHash(cx, cz, 808));
    let g = null;
    if (R() < G.chance) {
      const edge = G.flat + G.blend + 1, x = cx * C + edge + R() * (C - 2 * edge), z = cz * C + edge + R() * (C - 2 * edge);
      if (Math.hypot(x, z) > this.ringAway() && !this.cave(cx, cz) && !this.bossAt(cx, cz)) {
        const level = this.level(x, z), P = G.pay, n = Math.min(P.max, P.n + Math.floor((level - 1) / P.every)), pay = [];
        for (let i = 0; i < n; i++) pay.push(P.pool[Math.floor(R() * P.pool.length)]);
        g = { cx, cz, key: this.key(cx, cz), x, z, y: this.baseH(x, z), level, pay };
      }
    }
    if (this.ringSpots.size > 8192) this.ringSpots.clear();
    this.ringSpots.set(k, g); return g;
  },
  // how near the start a ring can be: WORLD.rings.away, and no nearer than the boss level's ring (its champion is a boss)
  ringAway() { const H = WORLD.harder; return Math.max(WORLD.rings.away, (H.boss.from - 1) * H.step); },
  // the ground flattened to a ring's floor round its middle (as a cave's is), h the ground there without it
  ringH(x, z, h) {
    const g = this.ringAt(Math.floor(x / WORLD.chunk), Math.floor(z / WORLD.chunk)); if (!g) return h;
    const G = WORLD.rings, d = Math.hypot(x - g.x, z - g.z); if (d >= G.flat + G.blend) return h;
    return lerp(g.y, h, wSmooth(clamp((d - G.flat) / G.blend, 0, 1)));
  },
  // inside ring g's ropes (m: that far in from them)
  inRing(g, x, z, m = 0) { const H = WORLD.rings.half - m; return Math.abs(x - g.x) < H && Math.abs(z - g.z) < H; },
  // shared ring materials (built once): the canvas and its apron, the red and blue corner posts, the ropes red, white and
  // blue while it waits, all red while it's fought in, all gold once it's won
  ringMats() {
    if (this.RM) return this.RM;
    const m = (c) => mat(c, { roughness: 0.6, metalness: 0.2 });
    this.RM = { canvas: mat('#2f63c9', { roughness: 0.85, metalness: 0 }), apron: mat('#1d2a4a', { roughness: 0.9, metalness: 0 }), posts: [m('#d8323c'), m('#2f6fe0')],
      ropes: [glowMat('#ff3d4e', 0.5), glowMat('#ffffff', 0.35), glowMat('#3f8cff', 0.5)], fight: glowMat('#ff2a2a', 2.2), won: glowMat('#ffd21f', 1.8) };
    return this.RM;
  },
  // build chunk ch's ring (if it has one): the canvas on the flattened ground, a post at each corner (each blocks, as a
  // tree does), three ropes a side (a mech steps through them), a gold beacon over it with the ring's icon until it's won;
  // then its champion, unless it's been won this run (#201: a won ring's champion left down there is its champion again;
  // #218: so is one that rebooted there and was left glitched)
  ringFor(ch) {
    const g = this.ringAt(ch.cx, ch.cz); if (!g) return;
    const G = WORLD.rings, M = this.ringMats(), S = this.G, H = G.half, grp = new THREE.Group();
    grp.position.set(g.x, g.y, g.z); ch.group.add(grp);
    this.mesh(S.box, M.apron, 0, -0.32, 0, 2 * H + 1.6, 0.6, 2 * H + 1.6, grp).receiveShadow = true;
    this.mesh(S.box, M.canvas, 0, -0.2, 0, 2 * H, 0.5, 2 * H, grp).receiveShadow = true;
    const ropes = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
      this.mesh(S.cyl, M.posts[i % 2], sx * H, G.post / 2, sz * H, 0.32, G.post, 0.32, grp);
      this.mesh(S.ball, M.posts[i % 2], sx * H, G.post, sz * H, 0.5, 0.5, 0.5, grp);
      const o = { x: g.x + sx * H, z: g.z + sz * H, r: 0.6, h: G.post, kind: 'rock', prop: null }; obstacles.push(o); ch.obs.push(o);
    });
    G.ropes.forEach((y, k) => {
      for (const s of [-1, 1]) {
        ropes.push({ k, m: this.mesh(S.box, M.ropes[k], 0, y, s * H, 2 * H, 0.16, 0.16, grp) });
        ropes.push({ k, m: this.mesh(S.box, M.ropes[k], s * H, y, 0, 0.16, 0.16, 2 * H, grp) });
      }
    });
    const { beam, mark } = Beacon.add(grp, '#ffd21f', 'ring', 17); beam.scale.set(3, 1.2, 3); mark.scale.set(3.4, 3.4, 1);
    const ring = { g, ch, grp, ropes, beacon: beam, mark, t: 0, state: this.ringIsWon(g.key) ? 'won' : 'wait', champ: null, paid: null };
    ch.ring = ring; this.rings.set(g.key, ring);
    if (ring.state !== 'won') this.ringChamp(ring); else ring.champ = Game.robots.find((r) => r.ring === g.key && r.state !== 'ally' && !Game.squad.includes(r)) || null;
    this.ringLook(ring);
  },
  // the ring's champion: the robot with the sword in its fist, in the middle of the ring, waiting (ringWait: its brain off,
  // it stands still) till someone steps in or hits it. Far tougher than the ring's level's roaming robots (WORLD.rings.tough)
  ringChamp(ring) {
    if (ring.champ || !Game.humans[0]) return;
    const f = Game.robots.find((q) => q.net && q.ring === ring.g.key); if (f) { ring.champ = f; return; }   // #167 slice 7: the friend's page has it
    const G = WORLD.rings, g = ring.g, r = spawn(G.type, g.x, g.z); if (!r) return;
    r.health = r.maxHealth = Math.round(r.maxHealth * G.tough * this.tough(g.level) * Waves.health());
    r.home = { x: g.x, z: g.z }; r.wkey = g.key + ':ring'; r.wlevel = g.level; r.ring = g.key; r.ringWait = true;
    r.input.throttle = r.input.turn = 0; r.input.boost = false;
    r.pos.y = groundH(r.pos.x, r.pos.z);
    ring.champ = r;
  },
  // the ropes' colours for the ring's state
  ringLook(ring) {
    const M = this.ringMats();
    for (const q of ring.ropes) q.m.material = ring.state === 'fight' ? M.fight : ring.state === 'won' ? M.won : M.ropes[q.k];
  },
  // the fight starts: the champion wakes, the ropes glow red, the bell
  ringFight(ring) {
    ring.state = 'fight'; if (ring.champ) ring.champ.ringWait = false;
    this.ringLook(ring);
    if (!Game.manual) Sfx.bell();
  },
  // the champion beaten: the ring pays out its parts at once (into the bag and the trophies, as a part found does), the
  // ropes go gold and the beacon off. Once: it never pays again (#200: for a saved child, not after a reload either. Its
  // key goes in the record first, so the payout's Facts.save saves it with the parts)
  ringWin(ring) {
    const g = ring.g; ring.state = 'won'; this.winRing(g.key);
    for (const part of g.pay) { Game.bag[part] = (Game.bag[part] || 0) + 1; Garage.collect(part, 'meadow'); }
    updateHud.partPop = (updateHud.partPop || []).concat(g.pay);   // each +1 and its icon drop out of the 🔩 count
    ring.paid = g.pay.slice();
    this.ringLook(ring);
    for (let k = 0; k < 6; k++) Sparks.burst(g.x + (Math.random() - 0.5) * 16, g.y + 2 + Math.random() * 4, g.z + (Math.random() - 0.5) * 16, 24, SPARK_GLINT, 7);
    Impacts.flash(new V3(g.x, g.y + 4, g.z), 6);
    if (!Game.manual) { Sfx.bell(); Sfx.find(); }
  },
  ringTick(dt) {
    for (const ring of this.rings.values()) {
      const g = ring.g, r = ring.champ, there = !!r && Game.robots.includes(r);
      ring.t += dt; Beacon.show(ring, ring.state !== 'won', ring.t);
      if (ring.state === 'wait' && there && (r.downs > 0 || r.health < r.maxHealth || r.shock > 0
        || Game.mechs.some((m) => m.state !== 'down' && this.inRing(g, m.pos.x, m.pos.z)))) this.ringFight(ring);
      if (ring.state === 'fight' && r && r.downs > 0) this.ringWin(ring);
      // the champion can't leave the ring while it's up (its body inside the ropes)
      if (there && r.state === 'glitched') {
        const m = WORLD.rings.half - r.spec.radius - 0.3;
        r.pos.x = clamp(r.pos.x, g.x - m, g.x + m); r.pos.z = clamp(r.pos.z, g.z - m, g.z + m);
      }
    }
  },
  // chunk ch going: its champion goes too (a fight left unfinished starts again from the start when the chunk comes back).
  // #201: not a champion beaten and still down: it stays where it fell, its down clock held (robotTick) till its chunk is
  // back, so it's there to fix or salvage (as a roaming robot left down is) and ringFor picks it up again.
  // #218: nor one beaten that has rebooted (its down time ran out with the ring still loaded) and is glitched again: a won
  // ring keeps its champion whatever state it's in, and ringFor picks it up again (held inside the ropes, as ever)
  ringGone(ch) {
    const ring = ch.ring; if (!ring) return;
    const r = ring.champ; if (r && Game.robots.includes(r) && r.state !== 'ally' && ring.state !== 'won' && !r.net && !Two.hand(r)) removeRobot(r);
    ring.mark.material.dispose();
    this.rings.delete(ring.g.key);
  },
  // what the hooks see of a ring
  ringState(ring) {
    const g = ring.g, r = ring.champ, there = !!r && Game.robots.includes(r);
    return { key: g.key, x: r3(g.x), z: r3(g.z), y: r3(g.y), level: g.level, state: ring.state, pay: g.pay.slice(), paid: ring.paid ? ring.paid.length : 0,
      champ: there ? { id: r.id, type: r.type, state: r.state, wait: !!r.ringWait, health: r3(r.health), max: r.maxHealth, x: r3(r.pos.x), z: r3(r.pos.z) } : null,
      beacon: !!ring.beacon.visible, ropes: ring.ropes[0].m.material === this.ringMats().fight ? 'fight' : ring.ropes[0].m.material === this.ringMats().won ? 'won' : 'idle' };
  },
  // ---- #167 slice 5: summits (WORLD.climb.summit). A mountains or snowy-mountains chunk whose highest ground point is
  // well inside it (so it's a real top, not a slope climbing on into the next chunk) and at least summit.min high has a
  // summit: a cairn, a pole and a red flag, a beacon over it. It comes from the ground's heights only (never the load
  // order, and no random numbers: nothing else in the chunk moves). Climb to it and the flag goes up the pole, gold, with
  // sparks and a fanfare. Nothing is saved: a summit climbed stays climbed for the run, as a robot beaten does ----
  // chunk (cx, cz)'s summit: { cx, cz, key, x, z, y, place, level } or null
  summitAt(cx, cz) {
    const k = cx * 65536 + cz; if (this.summitSpots.has(k)) return this.summitSpots.get(k);
    const S = WORLD.climb.summit, n = WORLD.seg, i0 = cx * n, j0 = cz * n;
    let top = -Infinity, ti = 0, tj = 0, edge = -Infinity;
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) {
      const y = this.vert(i0 + a, j0 + b), inside = a >= S.edge && a <= n - S.edge && b >= S.edge && b <= n - S.edge;
      if (!inside) edge = Math.max(edge, y); else if (y > top) { top = y; ti = i0 + a; tj = j0 + b; }
    }
    let s = null;
    const x = ti * 4, z = tj * 4, b = this.placeRaw(x, z).b;
    if (top > edge && top >= S.min && (b === PL.mountains || b === PL.snow) && !this.ringAt(cx, cz) && !this.cave(cx, cz))
      s = { cx, cz, key: this.key(cx, cz), x, z, y: top, place: PLACES[b], level: this.level(x, z) };
    if (this.summitSpots.size > 8192) this.summitSpots.clear();
    this.summitSpots.set(k, s); return s;
  },
  // shared summit materials: the pole, the cairn's stones, the flag red till it's climbed, then gold
  summitMats() {
    if (this.SM) return this.SM;
    this.SM = { pole: mat('#c9ced6', { roughness: 0.4, metalness: 0.7 }), stone: mat('#7c7a80', { roughness: 0.95, metalness: 0, flatShading: true }),
      flag: glowMat('#ff3d4e', 0.6), up: glowMat('#ffd21f', 1.6) };
    return this.SM;
  },
  // build chunk ch's summit (if it has one): a cairn, the pole, the flag (low on the pole till it's climbed) and the beacon
  summitFor(ch) {
    const s = this.summitAt(ch.cx, ch.cz); if (!s) return;
    const S = WORLD.climb.summit, M = this.summitMats(), G = this.G, grp = new THREE.Group();
    grp.position.set(s.x, s.y, s.z); ch.group.add(grp);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; this.mesh(G.rocks[i % 3], M.stone, Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9, 0.7, 0.7, 0.7, grp); }
    this.mesh(G.rocks[1], M.stone, 0, 0.8, 0, 0.6, 0.6, 0.6, grp);
    this.mesh(G.cyl, M.pole, 0, S.pole / 2, 0, 0.12, S.pole, 0.12, grp);
    this.mesh(G.ball, M.up, 0, S.pole + 0.15, 0, 0.25, 0.25, 0.25, grp);
    const flag = new THREE.Group(); grp.add(flag); flag.userData.cloth = this.mesh(G.box, M.flag, 1.2, 0, 0, 2.3, 1.4, 0.08, flag);   // (it turns on the pole)
    const { beam, mark } = Beacon.add(grp, '#ffd21f', 'summit', 15); beam.scale.set(3, 1.1, 3); mark.scale.set(3.2, 3.2, 1);
    const sm = { s, ch, grp, flag, beacon: beam, mark, t: 0, up: this.summitsUp.has(s.key), lift: this.summitsUp.has(s.key) ? 1 : 0 };
    ch.summit = sm; this.summits.set(s.key, sm);
    this.summitLook(sm);
  },
  // the flag: low on the pole and red till it's climbed; then up the pole (lift 0..1) and gold
  summitLook(sm) {
    const S = WORLD.climb.summit; sm.flag.userData.cloth.material = sm.up ? this.summitMats().up : this.summitMats().flag;
    sm.flag.position.y = lerp(1.6, S.pole - 0.8, sm.lift);
  },
  // a player's mech at a summit (within reach of its flag, and not far under it): the flag goes up, once a run
  summitTick(dt) {
    const S = WORLD.climb.summit;
    for (const sm of this.summits.values()) {
      const s = sm.s; sm.t += dt;
      Beacon.show(sm, !sm.up, sm.t);
      sm.flag.rotation.y = Math.sin(sm.t * 2.2) * 0.25;   // it flaps
      if (!sm.up && Game.humans.some((h) => h.mech.state !== 'down' && Math.hypot(h.mech.pos.x - s.x, h.mech.pos.z - s.z) < S.reach && h.mech.pos.y > s.y - S.below)) this.summitUp(sm);
      if (sm.up && sm.lift < 1) { sm.lift = Math.min(1, sm.lift + dt / 1.2); this.summitLook(sm); }
    }
  },
  summitUp(sm) {
    const s = sm.s; sm.up = true; this.summitsUp.add(s.key); this.summitLook(sm); Two.did('summit', { k: s.key });
    for (let k = 0; k < 5; k++) Sparks.burst(s.x + (Math.random() - 0.5) * 8, s.y + 2 + Math.random() * 5, s.z + (Math.random() - 0.5) * 8, 22, SPARK_GLINT, 6);
    Impacts.flash(new V3(s.x, s.y + 5, s.z), 5);
    if (!Game.manual) Sfx.summit();
  },
  summitState(sm) {
    const s = sm.s; return { key: s.key, x: r3(s.x), z: r3(s.z), y: r3(s.y), place: s.place, level: s.level, up: sm.up, lift: r3(sm.lift), beacon: !!sm.beacon.visible, flagY: r3(sm.flag.position.y) };
  },
  // ---- #255: checkpoints (WORLD.checkpoints). A post with a lamp and a flag in every other chunk; reach one and it's your
  // checkpoint; knocked down, the mech reboots there (rebootMech -> cpBack). Nothing is saved ----
  // the spots tried round a chunk's middle, nearest first (ties in a fixed order): the same list every time
  cpOffsets() {
    if (this.cpOff) return this.cpOff;
    const P = WORLD.checkpoints, n = Math.floor(P.out / P.scan), out = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) out.push([i * P.scan, j * P.scan]);
    out.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || a[0] - b[0] || a[1] - b[1]);
    return (this.cpOff = out);
  },
  // loaded chunk ch's checkpoint spot: { key, x, z, level } or null (none in this chunk)
  cpAt(ch) {
    const P = WORLD.checkpoints, C = WORLD.chunk;
    if ((((ch.cx + ch.cz) % P.grid) + P.grid) % P.grid || this.bossAt(ch.cx, ch.cz)) return null;
    const cave = this.cave(ch.cx, ch.cz), ring = this.ringAt(ch.cx, ch.cz), sm = this.summitAt(ch.cx, ch.cz), mx = (ch.cx + 0.5) * C, mz = (ch.cz + 0.5) * C;
    const own = [...ch.obs, ...ch.props.flatMap((p) => p.obs || [])];   // (this chunk's obstacles: its walls and rocks, and its props')
    const ok = (x, z) => Math.hypot(x, z) > P.from && !this.inCave(x, z, -4) && (!cave || Math.hypot(x - cave.mx, z - cave.mz) > WORLD.cave.flat + 4)
      && !this.inTower(x, z, -4) && (!ring || Math.hypot(x - ring.x, z - ring.z) > WORLD.rings.flat + 4) && (!sm || Math.hypot(x - sm.x, z - sm.z) > P.clear)
      && own.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 1.5)
      && (ch.partSpots || []).every(([px, pz]) => Math.hypot(px - x, pz - z) > P.clear) && ch.kits.every((k) => Math.hypot(k.x - x, k.z - z) > P.clear);
    // #271: flat enough (choice 2 B), and the spot it reboots on (back m off, the first side that's clear and flat)
    const flat = (x, z) => !P.flat || this.cpGrade(x, z) <= WORLD.climb.steep;
    const free = (x, z) => own.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 0.5) && !this.inTower(x, z, -2) && !this.inCave(x, z, -2) && flat(x, z);
    for (const [dx, dz] of this.cpOffsets()) {
      const x = mx + dx, z = mz + dz; if (!ok(x, z) || !flat(x, z)) continue;
      const b = [[0, P.back], [0, -P.back], [P.back, 0], [-P.back, 0]].find(([bx, bz]) => free(x + bx, z + bz));
      if (b) return { key: ch.key, x, z, bx: x + b[0], bz: z + b[1], level: this.level(x, z) };
    }
    return null;
  },
  // #271: the ground's grade at (x, z): the steepest of four ways across it (along x, along z and the two diagonals), each
  // the rise over climb.span m either side, as climbTick measures a mech's way
  cpGrade(x, z) {
    const s = WORLD.climb.span, d = Math.SQRT1_2; let g = 0;
    for (const [a, b] of [[1, 0], [0, 1], [d, d], [d, -d]]) g = Math.max(g, Math.abs(this.h(x + a * s, z + b * s) - this.h(x - a * s, z - b * s)) / (2 * s));
    return g;
  },
  // #271 (choice 1 C): the loaded post whose safe zone (WORLD.checkpoints.safe m, plus m) (x, z) is in, or null
  cpIn(x, z, m = 0) {
    const S = WORLD.checkpoints.safe + m;
    for (const c of this.cps.values()) if (Math.hypot(x - c.x, z - c.z) < S) return c;
    return null;
  },
  // #271 (choice 1 C): a glitched robot's step from (x0, z0) that ends inside a post's safe zone, nearer the post than it
  // started (or than the zone's edge, from outside it), loses only its inward part: it's put back out at that distance on
  // its new bearing from the post, so it slides round the zone rather than going in, and keeps turning and walking (a chasing
  // one stops at the edge). Its waypoint is dropped only when that's in a zone; roaming, it heads round the zone when its
  // way there crosses it. An obstacle's push wins when the spot it'd go back to is in a rock or wall: it's left where mechTick put it. From
  // outside (or within 1.5 m of the edge) only up to 1.5 m in, so a robot walking along a rock's face by the edge can't edge in a push at a time; from deeper in at any depth
  // (second review: one walking out pressed on a rock between it and the edge was put back into that rock every tick, for
  // good; in there its brain is off, so only a push moves it inwards, and cpLeave takes it round the rock). Never a
  // squadmate, a puppet (the friend's page runs it) or a downed robot. true if it was put back. (Not a push in separate(): a
  // player driving to the post would be held off it by a robot put back in front of them; cpLeave walks a robot pushed in
  // back out.)
  cpKeep(r, x0, z0) {
    if (r.state !== 'glitched' || r.net || Game.squad.includes(r)) return false;
    // (third review: nor one cpLeave is walking out of a tower's door, on its way there: that way may lie nearer the post)
    if (r.ai?.cpOut?.door && this.inTower(x0, z0, 0)) return false;
    const c = this.cpIn(r.pos.x, r.pos.z); if (!c) return false;
    const d = Math.hypot(r.pos.x - c.x, r.pos.z - c.z), d0 = Math.min(Math.hypot(x0 - c.x, z0 - c.z), WORLD.checkpoints.safe);
    if (d >= d0 - 1e-6) return false;
    let ux = r.pos.x - c.x, uz = r.pos.z - c.z, u = d;
    if (u < 1e-6) { ux = x0 - c.x; uz = z0 - c.z; u = Math.hypot(ux, uz) || 1; }
    let k = d0, x = c.x + ux / u * k, z = c.z + uz / u * k;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r.spec.radius - 1e-3)) {
      // (the obstacle wins, but only so far: never more than 1.5 m in past the edge that way, so a robot walking along a
      // rock's face by the edge can't edge in a push at a time)
      const edge = WORLD.checkpoints.safe - 1.5; if (d0 < edge || d >= edge) return false;
      k = edge; x = c.x + ux / u * k; z = c.z + uz / u * k;
    }
    r.pos.x = x; r.pos.z = z; r.pos.y = groundH(x, z);
    // (a roaming one whose way to its waypoint lies across the zone heads round the zone instead, to a spot 6 m past the edge
    // 0.8 rad on round towards that waypoint's side (or the nearest such spot that it has a clear line to, a rock on the
    // edge in the way; that way round first): else it slid on round the edge, pressed on it, for the 25 s it gives a
    // waypoint, and its next one, round its home on the far side, was across too)
    const across = (w) => { const sx = w.x - x, sz = w.z - z, L2 = sx * sx + sz * sz || 1, t = clamp(((c.x - x) * sx + (c.z - z) * sz) / L2, 0, 1); return Math.hypot(x + sx * t - c.x, z + sz * t - c.z) < WORLD.checkpoints.safe; };
    const round = (w) => {
      const a = Math.atan2(z - c.z, x - c.x), s = wrapAngle(Math.atan2(w.z - c.z, w.x - c.x) - a) < 0 ? -1 : 1, S = WORLD.checkpoints.safe;
      let first = null;
      for (const side of [s, -s]) for (const [b, R] of [[0.8, S + 6], [0.6, S + 9], [1.1, S + 6], [0.4, S + 12]]) {
        const p = { x: c.x + Math.cos(a + side * b) * R, z: c.z + Math.sin(a + side * b) * R }; first ||= p;
        if (this.cpRoom(x, z, p.x, p.z, r.spec.radius + 1) >= 0) return p;
      }
      return first;
    };
    const roaming = r.ai?.mode === 'roam';
    if (r.ai?.wp) { if (roaming && across(r.ai.wp)) { r.ai.wp = round(r.ai.wp); r.ai.wpT = 25; } else if (this.cpIn(r.ai.wp.x, r.ai.wp.z)) r.ai.wp = null; }
    const sw = r.swarm != null && Game.swarms[r.swarm]; if (sw?.wp) { if (roaming && across(sw.wp)) sw.wp = round(sw.wp); else if (this.cpIn(sw.wp.x, sw.wp.z)) sw.wp = null; }
    r.cpKept = (r.cpKept || 0) + 1;
    return true;
  },
  // #271 (choice 1 C): a glitched robot inside a post's safe zone (pushed in, tunnelled in, or there before the post's chunk
  // loaded) walks out, to a few m past the edge, as leave() walks one out of a tower; it doesn't attack on its way out (a
  // Sniper pushed in by the post doesn't camp it), and its brain has it again once it's out. true while it's walking out
  // (its brain is skipped). A hair inside the edge, where cpKeep and cpHopStop leave one, doesn't count. Its way out (second
  // review): the nearest bearing to straight out whose line to past the edge clears every rock and wall (cpWay), kept till
  // it's out; when it's got no nearer that way's end in 1.5 s (2.5 s for a new way, to turn; wedged between two rocks), the
  // next clear bearing round from that. Steered straight at it, not bent by avoid() (its bends cancel out between two rocks)
  cpLeave(r) {
    if (r.state !== 'glitched' || r.net || Game.squad.includes(r) || r.air || !r.ai) return false;
    const ai = r.ai, c = this.cpIn(r.pos.x, r.pos.z, -1e-3);
    if (!c) { if (ai.cpOut) { ai.cpOut = null; ai.wp = null; } ai.cpNoDoor = false; return false; }   // (out: its brain picks where to go next)
    // (third review: one in a tower whose corner reaches into the zone heads out of the tower's door first, as leave() does;
    // every bearing from in there ends in the tower or hits its wall, so it leaned on the wall for good. Once out of the
    // tower, if it's still in the zone, it walks out of that as below. Getting no nearer the door's way as below (something
    // in the doorway), it takes the ways out of the zone in turn instead, till it's out of the zone)
    const out = !ai.cpNoDoor && this.inTower(r.pos.x, r.pos.z, 0) && this.wayOut(r.pos.x, r.pos.z, r.spec.radius);
    let o = ai.cpOut;
    if (out) { if (!o?.door || o.c !== c || Math.hypot(o.x - out.x, o.z - out.z) > 0.1) o = { c, k: -1, x: out.x, z: out.z, best: Math.hypot(out.x - r.pos.x, out.z - r.pos.z), t: 2.5, door: true }; }
    else if (o && (o.c !== c || o.door)) o = null;
    if (o) { const g = Math.hypot(o.x - r.pos.x, o.z - r.pos.z); o.t -= 0.05; if (g < o.best - 0.5) { o.best = g; o.t = 1.5; } else if (o.t <= 0) { if (o.door) ai.cpNoDoor = true; o = this.cpWay(r, c, o.k + 1, o.m); } }
    if (!o) o = this.cpWay(r, c, 0);
    ai.cpOut = o; ai.wp = null; if (ai.aimT) ai.aimT = 0;
    const dx = o.x - r.pos.x, dz = o.z - r.pos.z, err = wrapAngle(Math.atan2(-dx, -dz) - r.legHeading);
    r.input.throttle = Math.abs(err) > 1.2 ? 0.15 : 0.8; r.input.turn = clamp(-err * 2.5, -1, 1);
    r.input.boost = false; r.input.attack = false; r.input.aimYaw = r.legHeading;
    r.cpLeft = (r.cpLeft || 0) + 1;
    return true;
  },
  // #271 (second review): robot r's way out of post c's safe zone: the from-th clear bearing (from 0, the nearest to straight
  // out from the post, then 30 degrees either side, 60, 90, and on round) whose line from r to safe + 3 m out on it misses every
  // obstacle by r's radius plus half a metre (cpRoom: any it's already that close to only if the line doesn't take it any
  // closer) and doesn't end in a tower or cave. Past the last clear one it starts again from the first; none clear, the clearest
  cpWay(r, c, from, was) {
    const S = WORLD.checkpoints.safe + 3, R = r.spec.radius + 0.5, px = r.pos.x, pz = r.pos.z;
    let ux = px - c.x, uz = pz - c.z; const u = Math.hypot(ux, uz);
    if (u < 1e-3) { ux = -Math.sin(r.legHeading); uz = -Math.cos(r.legHeading); } else { ux /= u; uz /= u; }
    const ways = [], back = [], all = [];
    for (let i = 0; i < 12; i++) {
      const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a), wx = ux * ca - uz * sa, wz = ux * sa + uz * ca;
      // (the spot S m out from the post along that bearing's line from the robot)
      const b = (px - c.x) * wx + (pz - c.z) * wz, q = (px - c.x) ** 2 + (pz - c.z) ** 2, t = -b + Math.sqrt(Math.max(0, b * b - q + S * S));
      const x = px + wx * t, z = pz + wz * t, g = this.cpRoom(px, pz, x, z, R);
      if (g >= 0) (i < 7 ? ways : back).push({ x, z }); all.push({ x, z, g });
    }
    // (a bearing more than 90 degrees off straight out takes it nearer the post: cpKeep keeps only its sideways part, so it
    // slides round the zone; only when nothing outwards is clear. None clear at all: every bearing in turn, the clearest
    // first (third review: it took the clearest one alone, every time, and a Knight among rocks, or a robot behind a
    // tower's wall, leaned on the same spot for good))
    // (coming to that from a clear way, it starts at the clearest, not at the count it had got to)
    all.sort((a, b) => b.g - a.g);
    const m = ways.length ? 'ways' : back.length ? 'back' : 'all', W = m === 'ways' ? ways : m === 'back' ? back : all;
    const k = (m === 'all' && was !== 'all' ? 0 : from) % W.length, w = W[k];
    return { c, k, m, x: w.x, z: w.z, best: Math.hypot(w.x - px, w.z - pz), t: 2.5 };
  },
  // #271 (second review): how clear the line from (px, pz) to (x, z) is for a body R m round: under 0 when it comes within R
  // of an obstacle, or nearer one it's already that close to than it is now, or ends in a tower or cave
  cpRoom(px, pz, x, z, R) {
    if (this.inTower(x, z, -1) || this.inCave(x, z, -1)) return -100;
    const sx = x - px, sz = z - pz, L2 = sx * sx + sz * sz || 1, L = Math.sqrt(L2); let g = Infinity;
    for (const o of obstacles) {
      const ox = o.x - px, oz = o.z - pz; if (Math.abs(ox) > L + o.r + R || Math.abs(oz) > L + o.r + R) continue;
      const t = clamp((ox * sx + oz * sz) / L2, 0, 1), m = Math.hypot(ox - sx * t, oz - sz * t);
      g = Math.min(g, m - Math.min(o.r + R, Math.hypot(ox, oz) - 0.05));
    }
    return g;
  },
  // #271 (choice 1 C): a glitched Bouncer's hop from (x0, z0) to (x1, z1) that goes into a post's safe zone: the spot at its
  // edge where it comes down instead (hopStop's way at a tower); one that starts in a zone comes down where it is unless the
  // hop takes it further out. null when its way is clear
  cpHopStop(r, x0, z0, x1, z1) {
    if (r.state !== 'glitched' || r.net || Game.squad.includes(r)) return null;
    const S = WORLD.checkpoints.safe; let tu = Infinity;
    for (const c of this.cps.values()) {
      const d0 = Math.hypot(x0 - c.x, z0 - c.z);
      // (one stood on the edge, where the last hop put it, counts as in: the line's way in there works out a hair before
      // its start, u < 0, and its next hop went straight in)
      if (d0 < S + 1e-3) { if (Math.hypot(x1 - c.x, z1 - c.z) < d0) tu = 0; continue; }
      const dx = x1 - x0, dz = z1 - z0, fx = x0 - c.x, fz = z0 - c.z, A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), Cc = fx * fx + fz * fz - S * S, D = B * B - 4 * A * Cc;
      if (A < 1e-9 || D < 0) continue;
      const u = (-B - Math.sqrt(D)) / (2 * A); if (u >= 0 && u <= 1 && u < tu) tu = u;
    }
    return tu === Infinity ? null : { x: x0 + (x1 - x0) * tu, z: z0 + (z1 - z0) * tu };
  },
  cpMats() {
    if (this.CM) return this.CM;
    this.CM = { post: mat('#c9ced6', { roughness: 0.4, metalness: 0.7 }), base: mat('#4a5266', { roughness: 0.7, metalness: 0.5 }),
      off: glowMat('#3fb4ff', 1.2), on: glowMat('#3dff7a', 1.8) };
    return this.CM;
  },
  // build chunk ch's checkpoint post (if it has one): a base, the post, its lamp and flag (blue till it's reached, then
  // green), and a beacon over it till it's reached
  cpFor(ch) {
    const c = this.cpAt(ch); if (!c) return;
    const P = WORLD.checkpoints, M = this.cpMats(), G = this.G, grp = new THREE.Group(), y = this.h(c.x, c.z);
    grp.position.set(c.x, y, c.z); ch.group.add(grp);
    this.mesh(G.cyl, M.base, 0, 0.15, 0, 2.2, 0.3, 2.2, grp);
    this.mesh(G.cyl, M.post, 0, P.post / 2, 0, 0.16, P.post, 0.16, grp);
    const lamp = this.mesh(G.ball, M.off, 0, P.post + 0.3, 0, 0.55, 0.55, 0.55, grp);
    const flag = this.mesh(G.box, M.off, 0.85, P.post - 0.6, 0, 1.5, 0.9, 0.08, grp);
    const { beam, mark } = Beacon.add(grp, '#3fb4ff', 'flag', 12); beam.scale.set(2.2, 1, 2.2); mark.scale.set(2.6, 2.6, 1);
    const cp = { ...c, y, ch, grp, lamp, flag, beacon: beam, mark, t: 0, on: null };
    ch.cp = cp; this.cps.set(c.key, cp);
    this.cpLook(cp);
  },
  cpLook(cp) {
    const on = this.cpReached.has(cp.key); if (cp.on === on) return; cp.on = on;
    const m = on ? this.cpMats().on : this.cpMats().off; cp.lamp.material = m; cp.flag.material = m; Beacon.show(cp, !on, cp.t);
  },
  // a running player's mech within reach of a post: it's that player's checkpoint now
  cpTick(dt) {
    const P = WORLD.checkpoints;
    for (const cp of this.cps.values()) {
      cp.t += dt; Beacon.show(cp, !this.cpReached.has(cp.key), cp.t);
      cp.flag.rotation.y = Math.sin(cp.t * 2.2) * 0.25;
      const cur = Game.humans.some((h) => h.checkpoint?.key === cp.key); cp.lamp.scale.setScalar(0.55 * (cur ? 1 + 0.15 * Math.sin(cp.t * 5) : 1));
      for (const h of Game.humans) if (h.mech.state !== 'down' && h.checkpoint?.key !== cp.key && Math.hypot(h.mech.pos.x - cp.x, h.mech.pos.z - cp.z) < P.reach) this.cpReach(h, cp);
    }
  },
  cpReach(h, cp) {
    h.checkpoint = { key: cp.key, x: cp.x, z: cp.z, bx: cp.bx, bz: cp.bz }; h.cpN = (h.cpN || 0) + 1;
    this.cpReached.add(cp.key); this.cpLook(cp);
    Sparks.burst(cp.x, cp.y + WORLD.checkpoints.post, cp.z, 30, SPARK_GLINT, 6); Impacts.flash(new V3(cp.x, cp.y + 3, cp.z), 3);
    if (h.idx === 0) cpToast();
    if (!Game.manual) Sfx.checkpoint();
  },
  // player h's mech, rebooting in the world with a checkpoint reached: it comes back there, its squad beside and behind it
  // (as Two.beside brings a squad along), the chunks round it loaded at once
  cpBack(h) {
    const k0 = h.checkpoint, m = h.mech; if (!k0) return false;
    const c = { x: k0.bx ?? k0.x, z: k0.bz ?? k0.z + WORLD.checkpoints.back };   // (beside the post, not in it: #271: on its clear, flat side, cpAt's)
    m.pos.set(c.x, 0, c.z); this.update(true);
    m.pos.y = groundH(c.x, c.z); m.hop = null; m.speed = 0; m.turnVel = 0; m.push.set(0, 0, 0);
    Game.squad.forEach((r, k) => {
      let x = c.x, z = c.z;
      for (let t = 0; t < 12; t++) {
        const a = m.legHeading + Math.PI + (k - 1) * 0.7 + (t ? (Math.random() - 0.5) * 1.6 : 0), d = 7 + (t ? Math.random() * 4 : 0);
        x = c.x - Math.sin(a) * d; z = c.z - Math.cos(a) * d;
        if (!obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5) && !this.inTower(x, z, -2) && !this.inCave(x, z)) break;
      }
      r.pos.set(x, groundH(x, z) + (r.lift || 0), z); r.speed = 0; r.push?.set(0, 0, 0);
    });
    if (h.rig) h.rig.snap = true;
    h.cpBacks = (h.cpBacks || 0) + 1;
    return true;
  },
  cpState(cp) { return { key: cp.key, x: r3(cp.x), z: r3(cp.z), bx: r3(cp.bx), bz: r3(cp.bz), y: r3(cp.y), level: cp.level, reached: this.cpReached.has(cp.key), lamp: cp.on ? 'green' : 'blue', beacon: !!cp.beacon.visible }; },
  // what the hooks see
  status() {
    const glitched = Game.robots.filter((r) => r.wkey && r.state === 'glitched').length, p = Game.humans[0]?.mech.pos;
    return { on: !!Game.world, pick: WorldPick.on, shown: WorldPick.shown, chunks: this.chunks.size, live: this.live.size, glitched, worldRobots: Game.robots.filter((r) => r.wkey).length,
      robots: Game.robots.length, found: this.foundN(), broken: this.broken.size, gone: this.gone.size, obstacles: obstacles.length, props: Props.list.length, hidden: Hidden.list.length,
      parts: Hidden.list.filter((q) => q.wkey && !q.found).map((q) => ({ x: r3(q.x), z: r3(q.z), part: q.part, wkey: q.wkey })),
      kits: [...this.chunks.values()].flatMap((ch) => ch.kits.filter((k) => Kits.list.includes(k)).map((k) => ({ x: r3(k.x), z: r3(k.z), wkey: k.wkey, level: k.level, mend: k.mend }))),   // #191
      saved: worldTaken(Facts.rec).length,   // #189: the world parts whoever is playing has picked up, saved in their record
      goneSaved: worldGone(Facts.rec).length, brokenSaved: worldBroken(Facts.rec).length,   // #198: robots beaten, props smashed, saved
      propKeys: Props.list.filter((q) => q.wkey).map((q) => q.wkey),   // #198: the world props standing (their keys)
      towers: [...this.chunks.values()].reduce((n, ch) => n + ch.towers.length, 0), antennas: [...this.chunks.values()].reduce((n, ch) => n + ch.towers.filter((t) => t.antenna).length, 0),
      caves: [...this.chunks.values()].reduce((n, ch) => n + ch.caves.length, 0),
      // #167 slice 4: the people in the loaded towers, and the tower player 1 is in (or at the door of), if any
      people: [...this.chunks.values()].reduce((n, ch) => n + ch.towers.reduce((k, t) => k + t.people.length, 0), 0),
      inTower: p ? this.inTower(p.x, p.z, -WORLD.inside.ghost)?.key ?? null : null,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, place: p ? this.place(p.x, p.z) : null, at: p ? { x: r3(p.x), z: r3(p.z) } : null,
      fog: [scene.fog.near, scene.fog.far], meadow: !!Meadow.ground?.parent,
      dark: this.darkState(),   // #167 slice 6: player 1's depth in a cave, the daylight left, the headlights
      // #167 slice 2: player 1's level and its toughness; the boss groups out
      level: p ? this.level(p.x, p.z) : null, tough: p ? r3(this.tough(this.level(p.x, p.z)) * Waves.health()) : null,
      bosses: [...this.live.entries()].filter(([, l]) => l.boss).map(([key, l]) => ({ key, type: l.boss, n: l.length, ids: l.map((r) => r.id) })),
      // #194: the Ninja crews out (the Ninja, its minions, the level it came out at); the levels the Copier has come for this run
      crews: [...this.live.entries()].filter(([, l]) => l[0]?.type === 'ninja').map(([key, l]) => ({ key, level: l[0].wlevel, minions: l.filter((r) => r.type === 'minion').length, ids: l.map((r) => r.id) })),
      copied: [...this.copied].sort((a, b) => a - b),
      // #167 slice 3: the rings loaded, and how many won this run
      rings: [...this.rings.values()].map((g) => this.ringState(g)), ringsWon: this.ringsWon.size,
      ringsSaved: worldRings(Facts.rec).length,   // #200: the rings whoever is playing has won, saved in their record
      // #167 slice 5: the summits loaded and how many climbed this run; player 1 on the slopes (grade along its way, × its
      // walk, clambering 0..1)
      summits: [...this.summits.values()].map((sm) => this.summitState(sm)), summitsUp: this.summitsUp.size,
      // #255: the checkpoint posts loaded, how many reached this run, and player 1's checkpoint (null: none yet)
      checkpoints: [...this.cps.values()].map((c) => this.cpState(c)), cpReached: this.cpReached.size,
      checkpoint: Game.humans[0]?.checkpoint ? { ...Game.humans[0].checkpoint } : null,
      climb: Game.humans[0] ? { grade: r3(Game.humans[0].mech.grade || 0), k: r3(Game.humans[0].mech.climbK ?? 1), on: r3(Game.humans[0].mech.climb || 0), y: r3(Game.humans[0].mech.pos.y) } : null };
  },
};
const W_COL = { dirt: new THREE.Color('#7a6a4a'), rock: new THREE.Color('#8a8a8e'), rust: new THREE.Color('#a8673a'), sandDark: new THREE.Color('#c9a35e'), snow: new THREE.Color('#f4f8fb'), cave: new THREE.Color('#3e3a44') };
// the found count (the HUD's and the pause menu's): found / all in the meadow; in the endless world, how many found
// #255: the checkpoint toast (player 1's): the flag, then the word, for WORLD.checkpoints.toast ms
function cpToast() {
  const el = $('cpToast'); clearTimeout(cpToast.t);
  el.innerHTML = `<span class="ic">${icon('flag')}</span><span>Checkpoint!</span>`;
  el.classList.add('on'); cpToast.t = setTimeout(() => el.classList.remove('on'), WORLD.checkpoints.toast);
  cpToast.n = (cpToast.n || 0) + 1; cpPlace();
}
// #271: the checkpoint toast sits just below the aim reticle; while the friend's toast is up and reaches down that far (a
// long two-line message on a short or narrow screen), it sits just below that instead, so the two never cover each other
function cpPlace() {
  const el = $('cpToast'), tw = $('twToast'); if (!el) return; el.style.top = '';
  if (!el.classList.contains('on') || !tw?.classList.contains('on')) return;
  const b = Math.ceil(tw.getBoundingClientRect().bottom) + 8; if (el.getBoundingClientRect().top < b) el.style.top = b + 'px';
}
const foundText = () => Game.world ? String(World.foundN()) : `${Hidden.list.filter((q) => q.found).length}/${Hidden.list.length}`;

// ===========================================================================
// A squadmate mends its leader: a steady cyan beam from its core to the mech,
// with green sparks where it lands. Slow, and only while no glitched robot is
// within HEAL.safeRange (a powered-down mech is mended regardless).
// ===========================================================================
function allyMend(h, dt) {
  const m = h.mech; h.beam = null;
  if (m.health >= m.maxHealth) return;
  if (m.state !== 'down' && Game.robots.some((r) => r.state === 'glitched' && flatDist(r, m) < HEAL.safeRange)) return;
  let best = null, bd = HEAL.allyRange;
  for (const r of Game.squad) { if (r.state !== 'ally' || (r.leader && r.leader !== h)) continue; const d = flatDist(r, m); if (d < bd) { bd = d; best = r; } }
  if (!best) return;
  h.beam = best;
  healMech(m, HEAL.allyRate * dt, 'ally');
  h.beamSnd -= dt;
  if (h.beamSnd <= 0) {
    h.beamSnd = 0.7;
    Sparks.burst(m.pos.x, m.pos.y + 5, m.pos.z, 8, SPARK_MEND, 4);
    if (!Game.manual) Sfx.mendAlly();
  }
}
const Beams = {
  list: [],
  init() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); geo.translate(0, 0.5, 0);   // a unit tube from y = 0 to 1
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 3.4, 3.4), toneMapped: false });
    const sheath = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.8, 1.4), toneMapped: false, transparent: true, opacity: 0.45, depthWrite: false });
    this.mk = () => { const g = new THREE.Group(), c = new THREE.Mesh(geo, core), s = new THREE.Mesh(geo, sheath); c.scale.set(0.07, 1, 0.07); g.add(c, s); g.visible = false; scene.add(g); return { g, s }; };
  },
  sync() {
    const a = new V3(), b = new V3(), d = new V3();
    Game.humans.forEach((h, i) => {
      const B = this.list[i] || (this.list[i] = this.mk()), r = h.beam;
      B.g.visible = !!r; if (!r) return;
      const m = h.mech;
      a.set(r.pos.x, r.pos.y + ROBOT_TYPES[r.type].beamY, r.pos.z); b.set(m.pos.x, m.pos.y + 5 - m.slump, m.pos.z);
      d.subVectors(b, a); const len = d.length();
      B.g.position.copy(a); B.g.quaternion.setFromUnitVectors(UP, d.normalize()); B.g.scale.set(1, len, 1);
      const w = 0.2 + 0.07 * Math.sin(Game.ticks * 0.6); B.s.scale.set(w, 1, w);
    });
  },
};
// Each tick for a player's mech: the reboot clock while it's down (or an early
// wake once a squadmate has mended it far enough), its lights, a squadmate's
// mending and any kit it walks onto.
function playerTick(h, dt) {
  const m = h.mech;
  if (m.state === 'down' && !(Two.round && h.idx === 0)) {   // (#167 slice 8: a Battle round's reboot waits for its winner screen)
    m.downT -= dt;
    if (m.downT <= 0 || m.health >= m.maxHealth * PLAYER.wakeHealth) rebootMech(m);
  }
  if (m.state === 'down') m.glow = m.downT > PLAYER.warnTime ? 0.03 : Math.sin(Game.ticks * DT * (1.5 + (PLAYER.warnTime - m.downT) * 1.5) * Math.PI * 2) > 0.3 ? 1 : 0.03;
  else m.glow = 1;
  m.slump = approach(m.slump, m.state === 'down' ? 1 : 0, dt * 1.6);
  allyMend(h, dt);
  Kits.check(h);
  Hidden.check(h);
}

function syncRobotModel(r, dt) {
  const md = r.model, S = r.spec, T = ROBOT_TYPES[r.type];
  const jit = T.tell === 'jolt' && r.state === 'glitched' && r.glow > 5 ? 0.08 : 0;   // a Charger jolts when the glitch spikes
  md.root.position.set(r.pos.x + (Math.random() - 0.5) * jit, r.pos.y, r.pos.z + (Math.random() - 0.5) * jit);
  md.root.rotation.y = r.legHeading;
  const k = clamp(Math.abs(r.speed) / S.topSpeed, 0, 1);
  if (!T.mechModel) for (const L of md.legs) L.hip.rotation.x = Math.sin(r.phase + L.ph) * 0.55 * k;   // (#121: a clone's legs are its leg piece's)
  const mode = r.state === 'down' ? (r.repairBy ? 'repair' : 'down') : r.ai.mode;
  T.pose(r, md, dt, mode);
  md.glow.emissiveIntensity = r.glow * r.glowK;
  md.armour.emissiveIntensity = Math.max(r.hitFlash * 0.8, T.flash?.(r) ?? 0);   // (#120: a Ninja's tell flashes it too)
  const f = r.health / r.maxHealth, up = r.state !== 'down';
  md.back.visible = up; md.fill.visible = up && f > 0;
  if (f > 0) { md.fill.scale.x = md.barW * f; md.fill.center.x = 0.5 / f; md.fill.material.color.setHSL(0.33 * f, 0.85, 0.55); }
  const icon = mode === 'repair' ? ({ parts: 'bolt', home: 'home' }[r.repairBy.repair?.kind] || 'wrench') : mode === 'down' ? (r.downT > ROBOT.warnTime ? 'sleep' : 'warn')
    : r.state === 'glitched' && T.hot(r) ? 'alert' : r.state === 'ally' && mode === 'scout' ? 'search' : null;
  md.icon.visible = !!icon;
  if (icon) { md.icon.material.map = iconTex(icon); md.icon.position.y = md.iconY + Math.sin(r.t * 6) * 0.15; }
}
// Each type's own animation on top of the shared walk. mode: its ai mode, or 'down' / 'repair'.
function chargerPose(r, md, dt, mode) {
  if (mode === 'windup') md.legs[0].hip.rotation.x = Math.sin(r.t * 16) * 0.6;   // paws the ground
  const pose = mode === 'windup' ? [-0.35, 0.12, 0] : mode === 'charge' ? [-0.15, 0.1, 0] : mode === 'down' || mode === 'repair' ? [-0.9, 0.18, 0.32] : [0, 0, 0];
  md.body.position.y = damp(md.body.position.y, pose[0], 8, dt);
  md.body.rotation.x = damp(md.body.rotation.x, pose[1], 8, dt);
  md.body.rotation.z = damp(md.body.rotation.z, pose[2], 4, dt);
}
// The Sniper: the head turns to its aim; powered down, its stilts fold. While it aims, the
// laser runs out to the target, red and shaking when glitched, steady cyan in the squad.
function sniperPose(r, md, dt, mode) {
  md.head.rotation.y = wrapAngle(r.torsoYaw - r.legHeading);
  const down = mode === 'down' || mode === 'repair';
  md.body.position.y = damp(md.body.position.y, down ? -2.3 : 0, 6, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.25 : 0, 6, dt);
  const t = !down && r.ai.aimT > 0 ? r.ai.aimAt : null;
  md.laser.visible = !!t;
  if (!t) return;
  const ty = aimPoint(t).y, d = Math.hypot(t.pos.x - r.pos.x, t.pos.z - r.pos.z), g = r.state === 'glitched';
  md.laser.scale.z = Math.max(1, d - 3);
  md.laser.rotation.x = Math.atan2(ty - (r.pos.y + 5.25), Math.max(1, d - 3));
  md.laser.rotation.y = g ? (Math.random() - 0.5) * 0.04 : 0;
  md.laserMat.color.setRGB(g ? 3 : 0.4, g ? 0.3 : 2.6, g ? 0.6 : 3);
  md.laserMat.opacity = 0.45 + 0.45 * Math.sin(r.t * 30) ** 2;
}
// A drone: rotors spin (and sputter in a lurch), it tips into its flight, and lies tilted when down
function dronePose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  const spin = down ? 0 : r.sputter > 0 ? 6 + Math.random() * 20 : 45;
  for (const p of md.rotors) p.rotation.y += spin * dt;
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0 : -clamp(r.speed / r.spec.topSpeed, -1, 1) * 0.35, 6, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.5 : 0, 6, dt);
}
// The Bouncer: the spring squashes to crouch and land, stretches on the way up, and its
// walk is a run of little hops. In the air it flips once per hop.
function bouncerPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair', A = r.air;
  const sq = down ? 0.35 : mode === 'crouch' ? 0.45 : A ? (A.u < 0.5 ? 1.35 : 1.35 - (A.u - 0.5) * 1.2) : mode === 'land' ? 0.6
    : 0.85 + 0.25 * Math.abs(Math.sin(r.phase));
  md.springK = damp(md.springK ?? 1, sq, 14, dt);
  md.spring.scale.y = md.springK; md.top.position.y = 1.5 * md.springK;
  const walk = !A && !down && mode !== 'crouch' && mode !== 'land' ? Math.abs(Math.sin(r.phase)) * 0.5 * clamp(Math.abs(r.speed) / r.spec.topSpeed, 0, 1) : 0;
  md.body.position.y = walk;
  md.top.rotation.x = A ? -Math.min(A.u, 1) * Math.PI * 2 : damp(wrapAngle(md.top.rotation.x), 0, 10, dt);
  md.top.rotation.z = damp(md.top.rotation.z, down ? 0.5 : 0, 6, dt);
}

// #120: the Ninja crouches and its blades shiver while it tells, leans hard into a dash, swings a leg up for each kick
// (r.kickT: a kick just thrown, kept as the pose's own clock) and slumps when it's down; a minion wobbles as it winds up
function ninjaPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.kickT = Math.max(0, (r.kickT || 0) - dt);
  md.body.position.y = damp(md.body.position.y, down ? -1.0 : mode === 'tell' ? -0.3 : 0, 10, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.3 : mode === 'dash' ? -0.5 : 0, 12, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.45 : 0, 6, dt);
  for (const b of md.blades) b.rotation.x = mode === 'tell' ? Math.sin(r.t * 40) * 0.25 : 0;
  if (md.gl) {
    // #124: the model: its walk and run (a dash is a run), its GUARD crouch while it tells, and each kick its KICK from
    // the chamber to the hit key (kickT), the other leg every other kick
    const P = MODEL_POSES.ninja; let tgt, k = 12;
    if (down) tgt = P.stance;
    else if (r.kickT > 0) { tgt = tlAt(P.tl.KICK, 0.15 + 0.3 * (1 - r.kickT / 0.22)); if ((r.nj?.tries ?? r.fl?.kicks ?? 0) % 2) tgt = pmirror(tgt); k = 30; }
    else if (mode === 'tell') { tgt = P.guard; k = 20; }
    else tgt = modelGait(r, P, mode === 'dash' ? 1 : undefined);
    modelPose(md, tgt, k, dt);
  } else if (r.kickT > 0 && !down) md.legs[(r.nj?.tries ?? r.fl?.kicks ?? 0) % 2].hip.rotation.x = 1.35 * Math.sin(Math.PI * r.kickT / 0.22);
}
function minionPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.kickT = Math.max(0, (r.kickT || 0) - dt);
  md.body.position.y = damp(md.body.position.y, down ? -0.5 : 0, 10, dt);
  md.body.rotation.z = down ? damp(md.body.rotation.z, 0.5, 6, dt) : mode === 'windup' ? Math.sin(r.t * 26) * 0.22 : damp(md.body.rotation.z, 0, 10, dt);
  if (md.gl) {
    // #124: the Sprinter model: its walk and run; through the wind-up (it still wobbles) its kick leg draws back to KICK's
    // chamber, and the kick goes from there to the hit key (kickT)
    const P = MODEL_POSES.minion; let tgt, k = 12;
    if (down) tgt = P.stance;
    else if (r.kickT > 0) { tgt = tlAt(P.tl.KICK, 0.12 + 0.28 * (1 - r.kickT / 0.22)); k = 30; }
    else if (mode === 'windup') { tgt = tlAt(P.tl.KICK, 0.12 * clamp(1 - r.ai.t / NINJA.minion.windup, 0, 1)); k = 20; }
    else tgt = modelGait(r, P);
    modelPose(md, tgt, k, dt);
  } else if (r.kickT > 0 && !down) md.legs[0].hip.rotation.x = 1.2 * Math.sin(Math.PI * r.kickT / 0.22);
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
