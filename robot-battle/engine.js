'use strict';
const V3 = THREE.Vector3;
// ===========================================================================
// Renderer + bloom (Neon Dash's UnrealBloomPass setup)
// ===========================================================================
const canvas = $('c');
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#bfe3ff', 60, 210);
const composerRT = new THREE.WebGLRenderTarget(innerWidth * DPR, innerHeight * DPR, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, composerRT);
const renderPass = new RenderPass(scene, new THREE.PerspectiveCamera());
composer.addPass(renderPass);
// High threshold: only the emissive glow parts bloom, and they hold steady.
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.5, 0.86);
composer.addPass(bloom);
composer.addPass(new OutputPass());
function onResize() { renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); }
addEventListener('resize', onResize);

const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2, ...opts }));
  return matCache.get(key);
}
const glowMat = (color, k = 2.6) => mat(color, { emissive: color, emissiveIntensity: k, roughness: 0.3 });

// ===========================================================================
// Audio (all synthesised, Family Knockout's Sfx shape)
// ===========================================================================
const Sfx = {
  ctx: null, master: null, hum: null,
  muted: !!store.get('muted', false),   // #103: the touch pause menu's Sound row (remembered on this device)
  setMuted(on) { this.muted = !!on; store.set('muted', this.muted); if (this.master) this.master.gain.value = this.muted ? 0 : 0.6; return this.muted; },
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate; const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.startHum();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(f, dur, type = 'sine', vol = 0.25, f2 = null, delay = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol = 0.2, freq = 1500, delay = 0, q = 1, type = 'bandpass') {
    if (!this.ctx) return; const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  // A heavy footfall: a sub thump, a dirt crunch and a hydraulic hiss. #70: calls counts every call (the hooks' sounds())
  calls: { thud: 0 },
  thud(k = 1) {
    this.calls.thud++;
    this.tone(72, 0.38, 'sine', 0.55 * k, 34);
    this.tone(48, 0.5, 'triangle', 0.3 * k, 28);
    this.noise(0.25, 0.25 * k, 260, 0, 0.7, 'lowpass');
    this.noise(0.18, 0.05 * k, 4200, 0.06, 2, 'highpass');
  },
  servo() { this.tone(180, 0.12, 'sawtooth', 0.025, 240); },
  // #167 slice 5: a foot gripping the rock on a climb: a gritty scrape and a claw's clank; a summit reached: a rising horn
  clamber() { this.noise(0.16, 0.14, 1800, 0, 1.4); this.tone(420, 0.08, 'square', 0.04, 300, 0.03); this.noise(0.1, 0.08, 700, 0.08, 1, 'lowpass'); },
  checkpoint() { [659, 880, 1319].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, null, i * 0.09)); this.noise(0.2, 0.05, 7000, 0.25, 2, 'highpass'); },   // #255
  summit() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.06, null, i * 0.12)); this.tone(1047, 1, 'triangle', 0.12, null, 0.5); this.noise(0.3, 0.06, 7500, 0.5, 2, 'highpass'); },
  click() { this.tone(660, 0.06, 'triangle', 0.15, 990); },
  // Combat. `k` is a 0..1 loudness for sounds out in the meadow.
  // The cannon: a sharp crack, a chesty boom under it, and a short ringing tail
  shot() {
    const p = 0.92 + Math.random() * 0.16;
    this.noise(0.05, 0.42, 3200 * p, 0, 0.5, 'highpass');
    this.noise(0.22, 0.4, 900 * p, 0, 0.7, 'lowpass');
    this.tone(150 * p, 0.2, 'sine', 0.5, 42);
    this.tone(70, 0.28, 'triangle', 0.28, 34);
    this.noise(0.35, 0.06, 1400 * p, 0.04, 2.5);
  },
  // A round striking armour: a hard tick and two clashing metal partials
  ping(k = 1) {
    const p = 0.9 + Math.random() * 0.25;
    this.noise(0.03, 0.22 * k, 6000, 0, 1, 'highpass');
    this.tone(1720 * p, 0.16, 'triangle', 0.11 * k, 1600 * p);
    this.tone(2630 * p, 0.11, 'sine', 0.06 * k, 2500 * p);
    this.tone(410 * p, 0.12, 'square', 0.03 * k, 300 * p);
  },
  // A round going into the dirt, or knocking a chip off a rock or a tree
  dirt(k = 1) { this.noise(0.12, 0.16 * k, 500, 0, 0.7, 'lowpass'); this.noise(0.05, 0.05 * k, 2400, 0, 1); },
  chip(k = 1) { this.noise(0.06, 0.16 * k, 1800, 0, 1.5); this.tone(260 + Math.random() * 120, 0.07, 'triangle', 0.08 * k, 180); },
  swing() { this.noise(0.18, 0.1, 900, 0, 0.6); },
  clang(k = 1) { this.tone(520, 0.25, 'triangle', 0.2 * k, 470); this.tone(1310, 0.18, 'triangle', 0.08 * k, 1180); this.noise(0.12, 0.18 * k, 3200, 0, 1.5); },
  whack(k = 1) { this.tone(95, 0.3, 'sine', 0.5 * k, 45); this.clang(0.8 * k); },
  ram() { this.tone(60, 0.6, 'sawtooth', 0.4, 30); this.noise(0.5, 0.45, 500, 0, 0.6, 'lowpass'); this.clang(1); this.tone(220, 0.3, 'square', 0.08, 90, 0.05); },
  snort(k = 1) { this.noise(0.35, 0.18 * k, 700, 0, 0.8); this.tone(140, 0.4, 'sawtooth', 0.06 * k, 300); },
  zap(k = 1) { this.noise(0.06, 0.12 * k, 5200, 0, 3, 'highpass'); this.tone(1800 + Math.random() * 1600, 0.04, 'square', 0.03 * k); },
  powerDown(k = 1) { this.tone(420, 1.1, 'sawtooth', 0.12 * k, 40); this.tone(840, 0.6, 'sine', 0.06 * k, 80); this.noise(0.3, 0.2 * k, 2400); },
  reboot(k = 1) { this.tone(80, 0.9, 'sawtooth', 0.1 * k, 620); this.tone(1200, 0.08, 'square', 0.06 * k, null, 0.9); this.tone(1600, 0.08, 'square', 0.06 * k, null, 1.0); },
  // Repairs: a plug clicks home, a wrong wire buzzes, a fixed robot sings, salvage clanks
  plug() { this.tone(520, 0.08, 'square', 0.1, 780); this.tone(1040, 0.12, 'triangle', 0.12, null, 0.05); },
  buzz() { this.tone(110, 0.3, 'sawtooth', 0.16, 85); this.noise(0.2, 0.14, 1800, 0, 2); },
  fixed() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.16, null, i * 0.1)); },
  // Getting hearts back: each source has its own sound
  mendParts() { [0, 0.07, 0.14].forEach((d) => this.noise(0.04, 0.2, 2600, d, 2)); this.tone(392, 0.14, 'square', 0.07, 523, 0.2); this.tone(784, 0.3, 'triangle', 0.16, 1047, 0.28); },
  mendAlly() { this.tone(660, 0.22, 'sine', 0.07, 990); this.tone(1320, 0.16, 'sine', 0.035, 1760, 0.08); },
  kit() { [659, 880, 1109, 1319, 1760].forEach((f, i) => this.tone(f, 0.18, 'sine', 0.15, null, i * 0.055)); this.noise(0.25, 0.06, 7000, 0.2, 2, 'highpass'); },
  // The new robots: a Sniper's rising aim whine and its crack, a drone's zap, a Bouncer's boing
  // (higher with every bounce in a chain), and a squadmate drone's "found one" chirp
  aimWhine(k = 1) { this.tone(500, 1.0, 'sine', 0.05 * k, 1700); },
  snipe(k = 1) { this.noise(0.04, 0.35 * k, 5200, 0, 0.6, 'highpass'); this.tone(1500, 0.16, 'square', 0.1 * k, 320); this.tone(95, 0.25, 'sine', 0.3 * k, 40); },
  droneZap(k = 1) { this.noise(0.15, 0.2 * k, 4000, 0, 4); this.tone(2400, 0.12, 'square', 0.05 * k, 900); },
  // The electromagnetic pulse: a rising buzz with crackles on it; a hit fizzes; a shutdown
  // warbles down. The rail gun: a whine that climbs while it charges, then a huge crack and ring.
  emPulse() {
    this.tone(180, 0.28, 'sawtooth', 0.12, 720); this.tone(1400, 0.2, 'square', 0.04, 260);
    [0, 0.035, 0.08, 0.13, 0.19].forEach((d) => this.noise(0.025, 0.2, 5500, d, 3, 'highpass'));
  },
  emHit(k = 1) { this.noise(0.18, 0.18 * k, 4200, 0, 5); this.tone(950, 0.12, 'square', 0.05 * k, 1900); this.tone(2600, 0.06, 'sine', 0.05 * k, null, 0.05); },
  emDown(k = 1) { this.tone(1100, 0.9, 'sawtooth', 0.1 * k, 50); this.tone(1650, 0.4, 'square', 0.04 * k, 300); [0, 0.1, 0.22, 0.36].forEach((d) => this.noise(0.04, 0.22 * k, 5000, d, 3)); },
  railCharge() { this.tone(180, WEAPON.rail.charge, 'sine', 0.12, 2400); this.tone(90, WEAPON.rail.charge, 'square', 0.03, 1200); },
  rail() {
    this.noise(0.07, 0.55, 3800, 0, 0.5, 'highpass'); this.tone(2600, 0.55, 'sine', 0.18, 180);
    this.tone(70, 0.7, 'sine', 0.55, 28); this.noise(0.6, 0.3, 700, 0.02, 0.6, 'lowpass'); this.tone(1320, 0.9, 'triangle', 0.05, 1250, 0.05);
  },
  newWeapon() { [523, 784, 1047, 1568].forEach((f, i) => this.tone(f, 0.22, 'square', 0.07, null, i * 0.08)); this.tone(2093, 0.5, 'triangle', 0.12, null, 0.32); },
  // a scrubbed burnt wire: a scratchy rasp
  scrub() { this.noise(0.12, 0.2, 2800, 0, 1.2); this.noise(0.08, 0.12, 1200, 0.06, 1); },
  // a squadmate heads home: a goodbye chirp that rises away
  home() { [784, 659, 523].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.14, null, i * 0.11)); this.tone(400, 0.7, 'sine', 0.08, 1800, 0.35); },
  boing(k = 1, n = 0) { const f = 170 * Math.pow(1.19, Math.min(n, 6)); this.tone(f, 0.35, 'sine', 0.3 * k, f * 2.6); this.tone(f * 0.5, 0.2, 'triangle', 0.15 * k, f * 1.2); },
  scout() { this.tone(880, 0.1, 'sine', 0.12); this.tone(1320, 0.16, 'sine', 0.12, null, 0.12); },
  // Smashing the meadow: a tree's trunk cracks (it thuds when it lands), a rock crumbles, a fence splinters.
  // Finding a hidden part: a bright little rising sparkle.
  crack(k = 1) { this.noise(0.08, 0.4 * k, 2600, 0, 0.8, 'highpass'); this.noise(0.5, 0.25 * k, 600, 0.03, 0.7, 'lowpass'); this.tone(130, 0.4, 'sawtooth', 0.08 * k, 60, 0.02); [0.12, 0.2, 0.31].forEach((d) => this.noise(0.04, 0.15 * k, 1800, d, 1.5)); },
  crumble(k = 1) { this.tone(65, 0.45, 'sine', 0.45 * k, 30); [0, 0.05, 0.11, 0.18, 0.26, 0.35].forEach((d) => this.noise(0.09, 0.22 * k, 900 + Math.random() * 900, d, 1)); },
  splinter(k = 1) { this.noise(0.05, 0.3 * k, 3000, 0, 1); [0.04, 0.09, 0.15].forEach((d) => this.noise(0.05, 0.18 * k, 1400 + Math.random() * 800, d, 2)); this.tone(240, 0.12, 'triangle', 0.08 * k, 140); },
  find() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.13, null, i * 0.06)); this.noise(0.2, 0.06, 7500, 0.18, 2, 'highpass'); },
  // The meadow cleared: a rising fanfare and a sparkle; a new wave: a low horn from the edge of the meadow
  bell() { [0, 0.3, 0.6].forEach((d) => { this.tone(1480, 0.5, 'sine', 0.14, null, d); this.tone(2960, 0.3, 'sine', 0.05, null, d); }); },   // #167 slice 3: the ring's bell
  cleared() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'square', 0.07, null, i * 0.11)); [1047, 1319, 1568].forEach((f) => this.tone(f, 0.9, 'triangle', 0.1, null, 0.46)); this.noise(0.6, 0.08, 7500, 0.46, 2, 'highpass'); },
  // a whole table Mastered: a bigger, brighter fanfare than the clear screen's, with a sparkle run
  table() { [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.15, null, i * 0.09)); [1047, 1319, 1568, 2093].forEach((f) => this.tone(f, 1.2, 'sine', 0.08, null, 0.5)); [0.5, 0.62, 0.74, 0.86].forEach((d) => this.noise(0.08, 0.07, 8000, d, 2, 'highpass')); },
  waveIn() { this.tone(110, 0.9, 'sawtooth', 0.12, 165); this.tone(165, 0.9, 'sawtooth', 0.08, 220, 0.5); this.noise(0.8, 0.12, 400, 0, 0.7, 'lowpass'); },
  salvage() { this.clang(1); this.clang(0.7); this.tone(260, 0.12, 'square', 0.06, 180, 0.12); this.tone(340, 0.12, 'square', 0.06, 220, 0.26); this.noise(0.3, 0.2, 900, 0.1, 0.8); },
  // A low engine hum that rises with speed
  startHum() {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 42; f.type = 'lowpass'; f.frequency.value = 180; g.gain.value = 0.04;
    o.connect(f); f.connect(g); g.connect(this.master); o.start();
    this.hum = { o, g, f };
  },
  setHum(k) { if (!this.hum) return; const t = this.ctx.currentTime; this.hum.o.frequency.setTargetAtTime(42 + k * 26, t, 0.2); this.hum.g.gain.setTargetAtTime(0.035 + k * 0.04, t, 0.2); this.hum.f.frequency.setTargetAtTime(160 + k * 220, t, 0.2); },
  // #70 (#67 item 15): 🚜 Tracks' rolling tread, a loop: a low gravel rumble and the links' clatter, beating faster, pitched
  // higher and louder with speed (k 0..1); k 0 fades it out. Made the first time it's needed. roll = the k it was last set to
  roll: 0, rollNodes: null,
  setRoll(k) {
    k = clamp(k || 0, 0, 1);
    if (!this.ctx || (!this.rollNodes && k <= 0)) { this.roll = this.ctx ? k : 0; return; }
    const c = this.ctx, t = c.currentTime;
    if (!this.rollNodes) {
      const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 220; low.Q.value = 0.8;
      const hi = c.createBiquadFilter(); hi.type = 'bandpass'; hi.frequency.value = 1500; hi.Q.value = 1.2;
      const clat = c.createGain(); clat.gain.value = 0.5;                           // the links: clatter beating with an LFO
      const lfo = c.createOscillator(), depth = c.createGain(); lfo.type = 'square'; lfo.frequency.value = 6; depth.gain.value = 0.5;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(low); low.connect(g); src.connect(hi); hi.connect(clat); clat.connect(g); lfo.connect(depth); depth.connect(clat.gain);
      g.connect(this.master); src.start(); lfo.start();
      this.rollNodes = { src, low, hi, lfo, g };
    }
    const N = this.rollNodes;
    N.g.gain.setTargetAtTime(k > 0 ? 0.12 + 0.28 * k : 0, t, k > 0 ? 0.08 : 0.06);
    N.low.frequency.setTargetAtTime(180 + 420 * k, t, 0.1);
    N.hi.frequency.setTargetAtTime(1100 + 1500 * k, t, 0.1);
    N.lfo.frequency.setTargetAtTime(5 + 17 * k, t, 0.1);
    N.src.playbackRate.setTargetAtTime(0.7 + 0.6 * k, t, 0.1);
    this.roll = k;
  },
};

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

// ===========================================================================
// Game
// ===========================================================================
// bag = parts collected, by kind ({ armour: 2, ram: 1 }); parts = their total (the HUD's 🔩)
// swarms = each drone swarm by id: { id, n, wp (where it's roaming to), seen (tick it last saw a player), kit (dropped yet) }
// unlocked = the weapons a player can pick (every WEAPON without `locked`, plus any a part has unlocked)
// lastRail = the last rail-gun shot: { hits: robot ids it passed through, len, end }
// pilot = player 0's pilot (a PILOTS entry), null until one is picked on the title screen
// child = who's playing (a CHILDREN entry), null until picked; their record is Facts.rec
// wave = the wave in the meadow (0 until the first one comes out); cleared = no glitched or powered-down
// robot is left in it (#59: a powered-down squadmate doesn't count: its rescue clock runs on); waveStats = this wave's robots fixed and taken apart, and where its counts began
const Game = { state: 'loading', humans: [], mechs: [], robots: [], squad: [], bag: {}, swarms: {}, unlocked: new Set(WEAPONS.filter((w) => !WEAPON[w].locked)), lastRail: null, get parts() { return Object.values(this.bag).reduce((a, n) => a + n, 0); }, nextId: 1, manual: false, paused: false, acc: 0, ticks: 0, hurtFlash: 0, pilot: null, child: null, mode: null, world: false,   // (#132: mode: the run's mode, latched by startGame; null before a run)
  wave: 0, cleared: false, waveStats: { fixed: 0, taken: 0, found0: 0, downs0: 0, robots: 0, fast: 0 },
  // P3-1: every fix this session (board open to reboot, with its slot counts), and the last one
  fixes: [], lastFix: null,
  lost: [] };   // #59: squadmates destroyed this session (destroyMate)
// The start screen is the title (pick a pilot) until a pilot is picked, then the pause screen (▶)
function setPause(on) {
  Game.paused = on;
  Two.paused(on);       // #167 slice 7
  if (on) Squad.sync();   // #58: the squad's damage saved on pause
  $('start').classList.toggle('on', on);
  Title.draw(); Waves.draw();
  if (on && document.pointerLockElement) document.exitPointerLock();
}

