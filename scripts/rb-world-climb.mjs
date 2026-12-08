#!/usr/bin/env node
// Robot Battle endless world check (#167, slice 5: climbing the mountains). The boys' ask: "make it so that you can climb
// the mountain" (their drawing 5: a tall mountain, a player at its foot saying "Wow!").
//
// Each run is its own headless Chrome (muted, not detached, killed with its profile deleted on every way out, as
// scripts/rb-world.mjs does). Made-up profiles only.
//   logic  - at 1280 x 800, through window.__rb:
//            * waves untouched: a meadow drive never comes into the climb (no grade, no climb pose, no camera lift);
//            * summits: every mountains / snow top high enough has one, the highest ground in its chunk and well inside
//              it, the same after the chunks go and come back; the ground's heights not changed by them;
//            * a climb from a mountain's foot to its summit with the drive key held (the real movement): it gets there,
//              slower up the steep stretches but never below the floor and never stuck, clambering on the steep ones
//              (the lean, the clamber footfall), and the flag goes up gold, its beacon off, once;
//            * flat ground: the walk as it was; downhill: a little faster, never more than climb.fast;
//            * the steepest slope found: the mech still gets up it;
//            * a jump on a slope (spring legs): in the air the slope changes nothing, it lands back on the ground;
//            * #280: a running jump over a robot (a downed Charger in the way), started just short of it and started well
//              before it (already high when it gets there): the mech's height over the ground is its jump's every tick in
//              the air (never put back on the ground while it's over the robot, never popped back up after), no step in
//              it bigger than the arc's own, and it comes down past its centre (or short, off its footprint);
//              then with the robot free (a Minion, Charger, Bouncer, downed or live; three jumps; two run-ups): no one-tick
//              shove of either over 0.3 m past its walk, never long deep in the robot below its top;
//              and onto a Charger with a second one just behind it (it can't slide away; the drive held): out of it soon
//              after landing, with no shove over 0.3 m;
//              #296: and onto a downed Charger with a rock just behind it: the Charger no deeper in the rock than a
//              walk leaves it;
//              #296 (Daniel's yes, item 2): a running jump that comes down on a robot (a downed Charger, Minion or
//              Bouncer, or a live Charger) lands where the same jump lands over open ground (0.1 m slack), the
//              robot sliding out from under it, no one-tick shove of it over 0.3 m past its walk;
//            * the camera: never below the ground on the way down, and looking over the slope on the way up;
//            * the world's robots move as before (they never come into the climb);
//            * the storage keys the same, nothing new in the record.
//   touch  - at 844 x 390 with touch: player 1 clambering up a slope: at most 4 touch buttons, no sideways scroll.
//
// Usage:
//   node scripts/rb-world-climb.mjs                     # ./robot-battle.html: logic, then touch
//   node scripts/rb-world-climb.mjs --logic             # the logic run only
//   node scripts/rb-world-climb.mjs path/or/url.html --json
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
let target = null, json = false, logicOnly = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--logic') logicOnly = true;
  else target = args[i];
}
const runs = logicOnly ? ['logic'] : ['logic', 'touch'];
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
target ||= path.join(repo, 'robot-battle.html');
const url = /^(https?|file):/.test(target) ? target : pathToFileURL(path.resolve(target)).href;

// made-up profiles (#161: no real child's name anywhere)
const KIDS = [{ id: 'tester', name: 'Tester', icon: 'bow', hex: '#3fb4ff', ladder: 'check', wiring: 'math', created: 1 }, { id: 'robo', name: 'Robo', icon: 'sun', hex: '#ff8a1f', ladder: 'start', wiring: 'math', created: 2 }];
const KIDS_SET = `localStorage.setItem('robotbattle.profiles', ${JSON.stringify(JSON.stringify(KIDS))})`;
const KIDS_JS = `(() => { const R = window.__rb; if (localStorage.getItem('robotbattle.profiles') == null && !Object.keys(localStorage).some((k) => k.startsWith('robotbattle.facts.')) && R.Profiles) { ${KIDS_SET}; R.Profiles.load(); R.Title.home(); R.Title.drawKids(); R.Title.draw(); } return true; })()`;
const CLEAR = `(localStorage.clear(), ${KIDS_SET})`;

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const base of [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')]) {
    if (!fs.existsSync(base)) continue;
    for (const d of fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) {
        const p = path.join(base, d, sub); if (fs.existsSync(p)) return p;
      }
    }
  }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  throw new Error('no Chrome found: set CHROME=/path/to/chrome');
}
const chromeBin = findChrome();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let shared = null;
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-world-climb-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--allow-file-access-from-files', '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  chrome.on('error', () => {});
  const S = { chrome, prof, exited: false, ws: null, cleaned: false };
  chrome.on('exit', () => { S.exited = true; });
  shared = S;
  return S;
}
function killSync(S) {
  if (!S || S.cleaned) return; S.cleaned = true;
  try { S.ws?.close(); } catch {}
  try { S.chrome.kill('SIGKILL'); } catch {}
  try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {}
}
async function kill(S) {
  if (!S || S.cleaned) return;
  try { S.chrome.kill('SIGKILL'); } catch {}
  for (let i = 0; i < 50 && !S.exited; i++) await sleep(20);
  killSync(S);
}
process.on('exit', () => { killSync(shared); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { kill(shared).finally(() => process.exit(code)); });
const HARD_TIMEOUT_MS = 15 * 60 * 1000;   // 
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => process.exit(124)); }, HARD_TIMEOUT_MS).unref();

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {   // (up to 90 s: a loaded machine starts Chrome slowly)
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(), errs = [];
  // (Chrome gone mid-run: every call still waiting fails, so the run is reported as not finished rather than hanging)
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text);
  };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error('page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  const open = async (w, h, touch, u = url) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 0 });
    await send('Page.navigate', { url: u });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__rb').catch(() => false)) { if (u === url) await ev(KIDS_JS); return; } }
    throw new Error('page did not load window.__rb: ' + u);
  };
  const tap = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(40);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120);
  };
  const click = async (x, y) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); await sleep(120);
  };
  const key = async (code, vk) => {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key: code, windowsVirtualKeyCode: vk }); await sleep(70);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code, windowsVirtualKeyCode: vk }); await sleep(90);
  };
  // a gamepad button (standard mapping: 0 A, 1 B, 12-15 the d-pad), pressed for a few frames of the game's own loop
  const padBtn = async (n) => { await ev(`window.__pad.buttons[${n}].pressed = true`); await sleep(120); await ev(`window.__pad.buttons[${n}].pressed = false`); await sleep(120); };
  return { send, ev, open, tap, click, key, padBtn, errs };
}


// ---- in the page ----
const H = String.raw`
  const R = window.__rb, G = R.Game, W = R.World, WC = R.WORLD.climb, WS = WC.summit, C = R.WORLD.chunk;
  const reload = () => { W.sweep(); for (const k of [...W.chunks.keys()]) W.unload(k); W.update(true); W.sweep(); };
  const keys = () => Object.keys(localStorage).sort();
  const rec = () => JSON.parse(localStorage.getItem('robotbattle.facts.tester') || 'null');
  const m0 = () => G.humans[0].mech;
  // the world's robots sent far off (so none pushes, shoots or downs the mech in a drive test), and player 1 kept up
  const calm = () => { for (const r of G.robots) if (r.wkey && r.state === 'glitched' && Math.hypot(r.pos.x - m0().pos.x, r.pos.z - m0().pos.z) < 400) r.pos.x += 5000; const m = m0(); m.health = m.maxHealth; };
  // player 1 heading for (x, z) (its legs, torso and aim): steered by hand, driven by the held key
  const head = (x, z) => { const m = m0(), hd = Math.atan2(-(x - m.pos.x), -(z - m.pos.z)); m.legHeading = hd; m.torsoYaw = hd; m.input.aimYaw = hd; return hd; };
  const pose = (x, z, tx, tz) => { R.teleport(0, x, z); const m = m0(); m.speed = 0; m.turnVel = 0; head(tx, tz); };
  // a summit's foot: 70 m out, the lowest of 16 ways round
  const foot = (s, d = 70) => { let b = null; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, h = W.h(x, z); if (!b || h < b.h) b = { x, z, h }; } return b; };
  const summits = () => R.worldSummits(1500).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
`;

async function runLogic(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'logic: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  if (!(await C.ev(`typeof window.__rb.worldSummits === 'function'`))) { ok('__rb.worldSummits exists', false, 'missing'); return out; }

  // ---- waves, untouched: a meadow drive never comes into the climb
  let r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.start(0); R.manual(true); R.step(30); const m = m0(), y0 = m.pos.y;
    R.hold('KeyW', true); R.hold('KeyA', true); R.step(240); R.hold('KeyA', false); R.step(120); R.hold('KeyW', false); R.step(20); R.render(); R.render();
    return { wave: G.wave, world: G.world, grade: m.grade, k: m.climbK, climb: m.climb, slope: G.humans[0].rig.slope, feetClimb: m.feet.climb, moved: Math.hypot(m.pos.x, m.pos.z),
      robots: G.robots.filter((q) => q.climbK !== undefined || q.climb !== undefined).length, summits: W.status().summits.length }; })()`);
  ok('waves: a meadow drive never comes into the climb (no grade, no clamber, no camera lift, no summit)', r.wave === 1 && !r.world && r.grade === undefined && r.k === undefined && r.climb === undefined && r.slope === undefined && r.feetClimb === undefined && r.moved > 5 && r.robots === 0 && r.summits === 0, r);

  // ---- a world run (a fresh page, as a run starts)
  await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
  r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); window.__k0 = keys(); window.__r0 = Object.keys(rec() || {}).sort();
    const all = summits(), bad = [];
    for (const s of all) {
      // the highest ground in its chunk (the drawn ground, on its 4 m grid), and not on the chunk's edge
      let top = -1e9, n = R.WORLD.seg; for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) top = Math.max(top, W.h(s.cx * C + a * 4, s.cz * C + b * 4));
      const inside = s.x - s.cx * C >= 4 * WS.edge && (s.cx + 1) * C - s.x >= 4 * WS.edge && s.z - s.cz * C >= 4 * WS.edge && (s.cz + 1) * C - s.z >= 4 * WS.edge;
      if (!(Math.abs(top - s.y) < 1e-3 && inside && s.y >= WS.min && (s.place === 'mountains' || s.place === 'snow') && !W.ringAt(s.cx, s.cz))) bad.push({ s, top, inside });
    }
    // and every mountains / snow chunk whose highest ground is high enough and well inside it has one (out to 1 km)
    let missing = 0, looked = 0; const n = R.WORLD.seg;
    for (let cx = -10; cx < 10; cx++) for (let cz = -10; cz < 10; cz++) {
      let top = -1e9, ti = 0, tj = 0, edge = -1e9;
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const y = W.vert(cx * n + a, cz * n + b), inn = a >= WS.edge && a <= n - WS.edge && b >= WS.edge && b <= n - WS.edge; if (!inn) edge = Math.max(edge, y); else if (y > top) { top = y; ti = a; tj = b; } }
      const pl = W.place(cx * C + ti * 4, cz * C + tj * 4);
      if (top > edge && top >= WS.min && (pl === 'mountains' || pl === 'snow') && !W.ringAt(cx, cz) && !W.cave(cx, cz)) { looked++; if (!W.summitAt(cx, cz)) missing++; }
    }
    return { n: all.length, places: all.reduce((o, q) => (o[q.place] = (o[q.place] || 0) + 1, o), {}), bad: bad.slice(0, 3), nearest: all[0], looked, missing }; })()`);
  ok(`summits: ${r.n} within 1.5 km (${JSON.stringify(r.places)}), each the highest ground in its chunk, well inside it, at least 24 m up, on a mountain or snowy mountain`, r.n >= 20 && r.bad.length === 0 && r.places.mountains > 0 && r.places.snow > 0, r);
  ok(`every high enough mountain / snow top within 1 km has its summit (${r.looked} looked at)`, r.looked > 0 && r.missing === 0, r);
  ok(`the nearest summit is near the start (${Math.round(Math.hypot(r.nearest?.x, r.nearest?.z))} m off, ${r.nearest?.y} m up)`, r.nearest && Math.hypot(r.nearest.x, r.nearest.z) < 400, r.nearest);

  // the same summits after the chunks go and come back; loaded, each with its flag (red, low on the pole) and beacon
  r = await C.ev(String.raw`(() => { ${H} const s = summits()[0]; R.worldGo(s.x + 40, s.z + 40); calm(); R.step(2);
    const sig = () => JSON.stringify(W.status().summits.map((q) => [q.key, q.x, q.z, q.y]).sort());
    const a = sig(), st = W.status().summits.find((q) => q.key === s.cx + ',' + s.cz); R.worldGo(s.x + 3000, s.z); W.sweep(); R.worldGo(s.x + 40, s.z + 40); reload(); R.step(2);
    return { same: a === sig(), n: W.status().summits.length, st, ground: R.worldAt(s.x, s.z).h, y: s.y }; })()`);
  ok(`the same summits after the chunks go and come back (${r.n} loaded); the nearest one's flag red and low, its beacon on, at the top of the ground`, r.same && r.n > 0 && r.st && !r.st.up && r.st.beacon && r.st.flagY < 2 && Math.abs(r.ground - r.y) < 1e-3, r);

  // ---- the climb: from the nearest summit's foot to its flag, the drive key held
  r = await C.ev(String.raw`(() => { ${H} const s = summits()[0], f = foot(s), m = m0(), key = s.cx + ',' + s.cz, up0 = W.status().summitsUp;
    pose(f.x, f.z, s.x, s.z); calm(); R.step(2); m.feet.climb = 0;
    R.hold('KeyW', true); let i, minK = 9, maxOn = 0, steep = 0, stuck = 0, last = { x: m.pos.x, z: m.pos.z, y: m.pos.y }, upAt = -1, steepK = [], lean = 0;
    for (i = 0; i < 4000 && upAt < 0; i++) {
      head(s.x, s.z); R.step(1); calm();
      if (m.speed > 1 && m.grade > 0) minK = Math.min(minK, m.climbK);
      if (m.grade > WC.steep + 0.1 && m.speed > 1) { steep++; if (steepK.length < 400) steepK.push(m.climbK); }
      maxOn = Math.max(maxOn, m.climb);
      if (m.climb > 0.99 && m.model) { R.render(); lean = Math.min(lean, m.model.body.rotation.x); }
      if (i % 60 === 59) { if (Math.hypot(m.pos.x - last.x, m.pos.z - last.z) < 0.5) stuck++; last = { x: m.pos.x, z: m.pos.z, y: m.pos.y }; }
      if (W.status().summitsUp > up0) upAt = i;
    }
    R.hold('KeyW', false);
    const st0 = W.status().summits.find((q) => q.key === key); R.step(120); const st = W.status().summits.find((q) => q.key === key);
    // it stays climbed: back down and up again changes nothing
    R.teleport(0, f.x, f.z); R.step(5); R.teleport(0, s.x + 2, s.z); R.step(5);
    // and after its chunk goes and comes back: still up and gold, its beacon off, no second fanfare
    let fan = 0; const sf = R.Sfx.summit; R.Sfx.summit = function () { fan++; return sf.apply(this, arguments); };
    R.worldGo(s.x + 3000, s.z); calm(); W.sweep(); const gone = !W.summits.has(key); R.worldGo(f.x, f.z); reload(); calm(); R.step(120); R.teleport(0, s.x + 2, s.z); R.step(30);
    R.Sfx.summit = sf; const back = W.status().summits.find((q) => q.key === key);
    return { gone, back, fan,  s, f, upAt, minK, maxOn, steep, stuck, feet: m.feet.climb, thud: m.feet.thud, lean, st0, st, up: W.status().summitsUp - up0, sk: steepK.length ? Math.max(...steepK) : null }; })()`);
  ok(`a climb from a mountain's foot (${r.f?.h?.toFixed?.(1)} m) to its summit (${r.s?.y} m), the drive key held: there in ${r.upAt} ticks, never stuck`, r.upAt > 0 && r.stuck <= 2, r);
  ok(`up the slope it's slower, but never below the floor (slowest × ${r.minK?.toFixed?.(2)}; floor ${0.45})`, r.minK < 0.8 && r.minK >= 0.45 - 1e-9 && r.sk < 1, r);
  ok(`on the steep stretches (${r.steep} ticks) it clambers: leaning in (${r.lean?.toFixed?.(2)} rad) with the clamber footfall (${r.feet} of ${r.thud})`, r.steep > 30 && r.maxOn > 0.99 && r.lean < -0.25 && r.feet > 3, r);
  ok('at the top the flag goes up the pole, gold, its beacon off; the summit counted once and stays climbed', r.st0?.up && r.st?.up && r.st.lift === 1 && r.st.flagY > 5 && !r.st.beacon && r.up === 1, { st0: r.st0, st: r.st, up: r.up });
  ok('after its chunk goes and comes back the summit is still climbed: flag up and gold, beacon off, no second fanfare', r.gone && r.back?.up && r.back.lift === 1 && r.back.flagY > 5 && !r.back.beacon && r.fan === 0 && r.up === 1, { gone: r.gone, back: r.back, fan: r.fan, up: r.up });

  // ---- flat ground: the walk as it was; downhill: a little faster
  r = await C.ev(String.raw`(() => { ${H} const m = m0(); pose(0, 0, 0, -100); calm(); R.hold('KeyW', true); R.step(60);
    const flat = { k: m.climbK, on: m.climb, grade: m.grade }; const p0 = { x: m.pos.x, z: m.pos.z }; R.step(30); const flatD = Math.hypot(m.pos.x - p0.x, m.pos.z - p0.z); R.hold('KeyW', false); R.step(30);
    // down from the summit, the lowest way
    const s = summits()[0], f = foot(s); pose(s.x + (f.x - s.x) * 0.25, s.z + (f.z - s.z) * 0.25, f.x, f.z); calm(); R.hold('KeyW', true);
    let maxK = 0, down = 0, onDown = 0; for (let i = 0; i < 240; i++) { head(f.x, f.z); R.step(1); calm(); if (m.speed > 1 && m.grade < -0.2) { down++; maxK = Math.max(maxK, m.climbK); onDown = Math.max(onDown, m.climb); } }
    R.hold('KeyW', false); R.step(30);
    return { flat, flatD, top: R.MECH?.topSpeed, maxK, down, onDown }; })()`);
  ok(`on the flat the walk is as it was (× ${r.flat.k}, no clamber; ${r.flatD.toFixed(2)} m in 0.5 s)`, r.flat.k === 1 && r.flat.on === 0 && Math.abs(r.flat.grade) < 0.02, r);
  ok(`downhill it goes a little faster (× ${r.maxK.toFixed(2)}, at most ${1.15}), and doesn't clamber`, r.down > 20 && r.maxK > 1.05 && r.maxK <= 1.15 + 1e-9 && r.onDown < 0.01, r);

  // ---- the steepest slope near the start: the mech still gets up it
  r = await C.ev(String.raw`(() => { ${H} const m = m0(); let b = null;
    for (const s of summits().slice(0, 6)) for (let a = 0; a < 24; a++) for (let d = 6; d < 60; d += 3) { const x = s.x + Math.cos(a / 24 * 6.283) * d, z = s.z + Math.sin(a / 24 * 6.283) * d, dx = Math.cos(a / 24 * 6.283), dz = Math.sin(a / 24 * 6.283);
      const g = (W.h(x - dx * 2, z - dz * 2) - W.h(x + dx * 2, z + dz * 2)) / 4; if (!b || g > b.g) b = { x, z, g, tx: x - dx * 50, tz: z - dz * 50 }; }
    // clear what stands on it (a tree or a rock would stop any mech; this is about the slope)
    pose(b.x + (b.x - b.tx) * 0.06, b.z + (b.z - b.tz) * 0.06, b.tx, b.tz); calm(); const y0 = m.pos.y, near = R.obstacles ? null : null;
    const saved = []; for (const ch of W.chunks.values()) for (const o of ch.obs) if (Math.hypot(o.x - b.x, o.z - b.z) < 20) { saved.push([o, o.r]); o.r = 0; }
    R.hold('KeyW', true); let minK = 9; for (let i = 0; i < 180; i++) { head(b.tx, b.tz); R.step(1); calm(); if (m.speed > 1) minK = Math.min(minK, m.climbK); } R.hold('KeyW', false);
    for (const [o, rr] of saved) o.r = rr;
    return { g: b.g, deg: Math.atan(b.g) * 180 / Math.PI, rose: m.pos.y - y0, minK }; })()`);
  ok(`the steepest slope found (${r.deg.toFixed(0)}°): the mech still climbs it (up ${r.rose.toFixed(1)} m in 3 s, × ${r.minK.toFixed(2)} at the slowest)`, r.g > 1 && r.rose > 3 && r.minK >= 0.45 - 1e-9, r);

  // ---- a jump on a slope (spring legs): in the air the slope changes nothing; it lands back on the ground
  r = await C.ev(String.raw`(() => { ${H} const m = m0(), s = summits()[0], f = foot(s); m.upg = { ...(m.upg || {}), spring: 1 };
    pose(s.x + (f.x - s.x) * 0.5, s.z + (f.z - s.z) * 0.5, s.x, s.z); calm(); R.hold('KeyW', true); R.step(30);
    const j = R.jump(0); let airK = [], landed = -1; for (let i = 0; i < 240 && landed < 0; i++) { head(s.x, s.z); R.step(1); calm(); if (m.hop) airK.push(m.climbK); else if (i > 2) landed = i; }
    R.step(5); R.hold('KeyW', false); const onGround = Math.abs(m.pos.y - W.h(m.pos.x, m.pos.z)) < 1e-6;
    return { ok: j.ok, why: j.why, air: airK.length, airAll1: airK.every((k) => k === 1), landed, onGround, jumps: m.jumps }; })()`);
  ok(`a jump on a slope: in the air the slope changes nothing (${r.air} ticks × 1), it lands back on the ground`, r.ok && r.air > 5 && r.airAll1 && r.landed > 0 && r.onGround, r);

  // ---- #280: a running jump over a robot. A downed Charger (top 3.9 m) in the mech's way on open ground (the props near
  // the line cleared), held where it is. `at`: how far short of the robot the jump starts: 5 m (just short: it takes off
  // and meets it rising) and 9 m (well before: high already when it gets there), on spring legs level 2 (4.2 m: the jump
  // can clear its head). Every tick in the air: the height over the ground is the jump's (hop.y), and it moves no more in a
  // tick than the arc does (|v|·dt + a little); it lands past the robot's centre, or (from 9 m: over its head for only
  // ~2.5 m of the run, less than its 4 m footprint) comes down short onto it and is eased back off it, landing off its footprint. Level 1 (2.6 m: it can't clear it) from 5 m:
  // held off it, but on its arc all the same.
  for (const [at, lv] of [[5, 2], [9, 2], [5, 1]]) {
    r = await C.ev(String.raw`(() => { ${H} const m = m0(); m.upg = { ...(m.upg || {}), spring: ${lv} }; m.hop = null;
      const gx = 260, gz = 260, run = 30; R.worldGo(gx, gz + run); pose(gx, gz + run, gx, gz - 40); calm();
      const saved = []; for (const ch of W.chunks.values()) for (const o of ch.obs) if (Math.hypot(o.x - gx, o.z - gz) < 45) { saved.push([o, o.r]); o.r = 0; }
      for (const q of G.robots) if (Math.hypot(q.pos.x - gx, q.pos.z - gz) < 60) q.pos.x += 5000;
      const s = R.spawn('charger', gx, gz), q = G.robots.find((z) => z.id === s?.id); if (!q) return { none: true };
      R.damage(q.id, 1e6, 'gun'); const rx = q.pos.x, rz = q.pos.z, minD = R.MECH.radius + q.spec.radius, top = R.ROBOT_TYPES.charger.top;
      const g = () => W.h(m.pos.x, m.pos.z), dt = 1 / 60;
      R.hold('KeyW', true); let jumped = null, ticks = [], landed = -1, prev = null, worst = 0, worstStep = 0, overlap = 0, overTop = 0, near = 0, k = 0;
      for (let i = 0; i < 600 && landed < 0; i++) {
        head(gx, gz - 40); q.downT = 99; q.pos.x = rx; q.pos.z = rz;   // (the robot held where it is, and down)
        if (!jumped && m.pos.z - rz <= ${at}) jumped = { ...R.jump(0), speed: m.speed, d: m.pos.z - rz };
        const hv = m.hop ? m.hop.v : 0; R.step(1); calm(); m.health = m.maxHealth;
        if (!jumped) continue;
        const dy = m.pos.y - g(), d = Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z);
        if (m.hop) { k++; worst = Math.max(worst, Math.abs(dy - m.hop.y)); if (d < minD) { overlap++; if (m.hop.y >= top) overTop++; } if (d < minD + 0.05) near++;
          if (prev != null) worstStep = Math.max(worstStep, Math.abs(dy - prev) - (Math.abs(hv) + 12 * dt) * dt);
          if (ticks.length < 140) ticks.push([+dy.toFixed(3), +m.hop.y.toFixed(3), +d.toFixed(2)]); prev = dy; }
        else if (k > 0) landed = i;
      }
      R.hold('KeyW', false); R.step(3); const after = { dy: m.pos.y - g(), past: rz - m.pos.z, side: Math.abs(m.pos.x - rx), d: Math.hypot(m.pos.x - rx, m.pos.z - rz), rY: q.spec.radius };
      for (const [o, rr] of saved) o.r = rr; q.pos.x += 5000;
      return { jumped, air: k, landed, worst, worstStep, overlap, overTop, near, after, minD, top, peak: m.hopPeak, ticks: worst > 1e-6 ? ticks : undefined }; })()`);
    const over = lv === 2;
    ok(`#280: a running jump (spring legs ${lv}) at a downed Charger, ${at} m short of it: in the air ${r.air} ticks (${r.overlap} of them over it, ${r.overTop} with the feet above its head), its height over the ground is the jump's every tick (out by ${r.worst?.toFixed?.(3)} m at most), no snap down or pop up (worst step ${r.worstStep?.toFixed?.(3)} m past the arc's), and it lands ${over ? (r.after?.past > 0 ? `${r.after.past.toFixed(1)} m past its centre` : `short, off its footprint (${r.after?.d?.toFixed?.(1)} m from its centre)`) : 'back on the ground'}`,
      !r.none && r.jumped?.ok && r.jumped.speed > 4 && r.air > (over ? 60 : 45) && r.landed > 0 && r.worst < 1e-6 && r.worstStep < 0.02 && Math.abs(r.after.dy) < 1e-6
        && (over ? r.overlap > 5 && r.overTop > 0 && (r.after.past > 0 || r.after.d >= r.after.rY) : r.overlap + r.near > 0), { ...r, jumped: r.jumped && { ok: r.jumped.ok, why: r.jumped.why, speed: r.jumped.speed, d: r.jumped.d } });
  }

  // ---- #280 (#288's review): the same running jumps with the robot free, not held: downed and left where it falls, or live.
  // A Minion (top 2.8), a Charger (3.9) and a Bouncer (4.1) in the way; spring legs level 2 (4.2), a Hopper's level 2 (5.88)
  // and level 2 with the jets fired at its peak (6.8), from 5 m and 9 m short. From the jump to 40 ticks after it lands:
  // the robot never moves more than 0.3 m in a tick past its own walk, nor the mech past its own (no pop out sideways);
  // in the air, the mech's centre is never deep in the robot's footprint (0.4 m inside its own radius) with its feet below
  // the robot's top for more than 12 ticks (0.2 s: it came down onto it and the robot slides out from under), nor deeper
  // there than when it first came down into it (not a live Bouncer: its own hops, out of the pushing apart, can land it
  // nearer); and it still follows its arc.
  const free = [];
  for (const type of ['minion', 'charger', 'bouncer']) for (const jump of ['L2', 'hopper', 'jets']) for (const at of [5, 9]) for (const live of [false, true]) {
    r = await C.ev(String.raw`(() => { ${H} const m = m0(); m.upg = { ...(m.upg || {}), spring: 2 }; m.adv = { ...(m.adv || {}), jets: ${jump === 'jets'} }; m.hop = null;
      const fx0 = m.fx; m.fx = { ...(m.fx || {}), jump: ${jump === 'hopper' ? 1.4 : 1} };
      const gx = 260, gz = 260, run = 30; R.worldGo(gx, gz + run); pose(gx, gz + run, gx, gz - 40); calm();
      const saved = []; for (const ch of W.chunks.values()) for (const o of ch.obs) if (Math.hypot(o.x - gx, o.z - gz) < 45) { saved.push([o, o.r]); o.r = 0; }
      for (const q of G.robots) if (Math.hypot(q.pos.x - gx, q.pos.z - gz) < 60) q.pos.x += 5000;
      const s = R.spawn('${type}', gx, gz), q = G.robots.find((z) => z.id === s?.id); if (!q) { m.fx = fx0; return { none: true }; }
      if (!${live}) R.damage(q.id, 1e6, 'gun');
      const top = R.ROBOT_TYPES['${type}'].top, rY = q.spec.radius, dt = 1 / 60, g = () => W.h(m.pos.x, m.pos.z);
      R.hold('KeyW', true); let jumped = null, jet = false, k = 0, after = -1, worst = 0, rStep = 0, mStep = 0, deepN = 0, deep0 = null, deepMax = 0;
      let qx = q.pos.x, qz = q.pos.z, mx = m.pos.x, mz = m.pos.z;
      for (let i = 0; i < 700 && after < 40; i++) {
        head(gx, gz - 40); if (!${live}) q.downT = 99;
        if (!jumped && m.pos.z - q.pos.z <= ${at}) jumped = R.jump(0);
        if (jumped && !jet && ${jump === 'jets'} && m.hop && m.hop.v <= 0) { R.jump(0); jet = true; }
        qx = q.pos.x; qz = q.pos.z; mx = m.pos.x; mz = m.pos.z; const ms = Math.abs(m.speed), qs = Math.abs(q.speed || 0);
        R.step(1); calm(); m.health = m.maxHealth;
        if (!jumped) continue;
        rStep = Math.max(rStep, Math.hypot(q.pos.x - qx, q.pos.z - qz) - (Math.max(qs, Math.abs(q.speed || 0)) + 1) * dt);
        mStep = Math.max(mStep, Math.hypot(m.pos.x - mx, m.pos.z - mz) - (Math.max(ms, Math.abs(m.speed)) + 1) * dt);
        if (m.hop) { k++; worst = Math.max(worst, Math.abs(m.pos.y - g() - m.hop.y));
          const d = Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z), inn = rY - d;
          if (inn > 0.4 && g() + m.hop.y < W.h(q.pos.x, q.pos.z) + top) { deepN++; if (deep0 == null) deep0 = inn; deepMax = Math.max(deepMax, inn); } }
        else if (k > 0) after++;
      }
      R.hold('KeyW', false); m.fx = fx0; m.adv = { ...m.adv, jets: false };
      for (const [o, rr] of saved) o.r = rr; q.pos.x += 5000; R.step(2);
      return { ok: !!jumped?.ok, air: k, landed: after >= 0, worst: +worst.toFixed(4), rStep: +rStep.toFixed(3), mStep: +mStep.toFixed(3), deepN, deep0: deep0 && +deep0.toFixed(2), deepMax: +deepMax.toFixed(2) }; })()`);
    free.push({ type, jump, at, live, ...r });
  }
  const bad = free.filter((f) => f.none || !f.ok || !f.landed || f.air < 30 || f.worst > 1e-6 || f.rStep > 0.3 || f.mStep > 0.3 || f.deepN > 12 || !(f.live && f.type === 'bouncer') && f.deepMax > (f.deep0 ?? 0) + 1e-6);
  ok(`#280: running jumps (spring legs 2, Hopper 2, jets at the peak) at a free Minion, Charger and Bouncer, downed and live, from 5 m and 9 m (${free.length} runs): on its arc, no one-tick move past a walk over 0.3 m (worst: robot ${Math.max(...free.map((f) => f.rStep ?? 9)).toFixed(2)} m, mech ${Math.max(...free.map((f) => f.mStep ?? 9)).toFixed(2)} m), never deep in the robot below its top for long (worst ${Math.max(...free.map((f) => f.deepN ?? 99))} ticks) nor sinking in`,
    free.length === 36 && !bad.length, json ? free : bad);

  // ---- #280 (#288's second review): the robot it comes down on can't slide away: a second robot just behind it. Two
  // Chargers, one behind the other on the mech's line, `gap` m apart (4.5, 5.5, 6.5: downed and free; and two live ones),
  // a Hopper's level 2 from 9 m or spring legs level 2 from 7 m, the drive held all through (as a player holds forward
  // after a jump). Was: the front one, blocked by the one behind, gave way ~0.08 m a tick, the eased push gave the mech
  // only its small share, and the walk was held, so the mech stood up to 3 m inside it for over a second (83 ticks to get
  // under 1 m inside). Now: inside the front one at landing, it is under 1 m inside within 20 ticks and under 0.5 m within
  // 30; never deep in it below its top for more than 12 air ticks; no one-tick move of either robot or the mech past its
  // walk over 0.3 m; and on its arc.
  const pair = [];
  for (const [gap, jump, at, live] of [[4.5, 'hopper', 9, false], [4.5, 'L2', 7, false], [5.5, 'hopper', 9, false], [6.5, 'hopper', 9, false], [5.5, 'L2', 7, false], [4.5, 'hopper', 9, true]]) {
    r = await C.ev(String.raw`(() => { ${H} const m = m0(); m.upg = { ...(m.upg || {}), spring: 2 }; m.adv = { ...(m.adv || {}), jets: false }; m.hop = null;
      const fx0 = m.fx; m.fx = { ...(m.fx || {}), jump: ${jump === 'hopper' ? 1.4 : 1} };
      const gx = 260, gz = 260, run = 30; R.worldGo(gx, gz + run); pose(gx, gz + run, gx, gz - 40); calm();
      const saved = []; for (const ch of W.chunks.values()) for (const o of ch.obs) if (Math.hypot(o.x - gx, o.z - gz) < 45) { saved.push([o, o.r]); o.r = 0; }
      for (const q of G.robots) if (Math.hypot(q.pos.x - gx, q.pos.z - gz) < 60) q.pos.x += 5000;
      const qs = [[gx, gz], [gx, gz - ${gap}]].map(([x, z]) => { const s = R.spawn('charger', x, z); return G.robots.find((y) => y.id === s?.id); });
      if (!qs.every(Boolean)) { m.fx = fx0; for (const q of qs) if (q) q.pos.x += 5000; return { none: true }; }
      if (!${live}) for (const q of qs) R.damage(q.id, 1e6, 'gun');
      const q = qs[0], top = R.ROBOT_TYPES.charger.top, rY = q.spec.radius, minD = R.MECH.radius + rY, dt = 1 / 60, g = () => W.h(m.pos.x, m.pos.z);
      R.hold('KeyW', true); let jumped = null, k = 0, after = -1, worst = 0, rStep = 0, mStep = 0, deepN = 0, in0 = null, to1 = null, to05 = null;
      for (let i = 0; i < 800 && after < 120; i++) {
        head(gx, gz - 40); if (!${live}) for (const y of qs) y.downT = 99;
        if (!jumped && m.pos.z - q.pos.z <= ${at}) jumped = R.jump(0);
        const was = qs.map((y) => [y.pos.x, y.pos.z, Math.abs(y.speed || 0)]), mx = m.pos.x, mz = m.pos.z, ms = Math.abs(m.speed);
        R.step(1); calm(); m.health = m.maxHealth;
        if (!jumped) continue;
        qs.forEach((y, j) => { rStep = Math.max(rStep, Math.hypot(y.pos.x - was[j][0], y.pos.z - was[j][1]) - (Math.max(was[j][2], Math.abs(y.speed || 0)) + 1) * dt); });
        mStep = Math.max(mStep, Math.hypot(m.pos.x - mx, m.pos.z - mz) - (Math.max(ms, Math.abs(m.speed)) + 1) * dt);
        const d = Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z), inside = minD - d;
        if (m.hop) { k++; worst = Math.max(worst, Math.abs(m.pos.y - g() - m.hop.y));
          if (rY - d > 0.4 && g() + m.hop.y < W.h(q.pos.x, q.pos.z) + top) deepN++; }
        else if (k > 0) { after++; if (in0 == null) in0 = inside; if (to1 == null && inside < 1) to1 = after; if (to05 == null && inside < 0.5) to05 = after; }
      }
      R.hold('KeyW', false); m.fx = fx0;
      for (const [o, rr] of saved) o.r = rr; for (const y of qs) y.pos.x += 5000; R.step(2);
      return { ok: !!jumped?.ok, air: k, landed: after >= 0, worst: +worst.toFixed(4), rStep: +rStep.toFixed(3), mStep: +mStep.toFixed(3), deepN, in0: in0 == null ? null : +in0.toFixed(2), to1, to05 }; })()`);
    pair.push({ gap, jump, at, live, ...r });
  }
  const badP = pair.filter((f) => f.none || !f.ok || !f.landed || f.air < 30 || f.worst > 1e-6 || f.rStep > 0.3 || f.mStep > 0.3 || f.deepN > 12 || f.to1 == null || f.to1 > 20 || f.to05 == null || f.to05 > 30);
  ok(`#280: a running jump onto a Charger with a second one just behind it (${pair.length} runs: 4.5 to 6.5 m apart, downed and live, Hopper 2 and spring legs 2, the drive held): on its arc, under 1 m inside the front one within ${Math.max(...pair.map((f) => f.to1 ?? 999))} ticks of landing (at most 20) and under 0.5 m within ${Math.max(...pair.map((f) => f.to05 ?? 999))} (at most 30), deep in it below its top for at most ${Math.max(...pair.map((f) => f.deepN ?? 99))} air ticks, no one-tick move past a walk over 0.3 m (robots ${Math.max(...pair.map((f) => f.rStep ?? 9)).toFixed(2)} m, mech ${Math.max(...pair.map((f) => f.mStep ?? 9)).toFixed(2)} m)`,
    pair.length === 6 && !badP.length, json ? pair : badP);

  // ---- #296 (#288's review): a downed robot with a rock just behind it isn't squeezed into the rock by a jump coming down
  // on it. separate() held a robot off a tower's walls but not off rocks, so the eased push drove a downed Charger with a
  // rock just behind it up to 1.15 m into the rock (a plain walk leaves it ~0.37 m in: mechTick moves it out at the start
  // of each tick, the push moves it back). A 1.5 m test rock 0.02 m behind a downed Charger on the mech's line (the other
  // rocks and props within 45 m taken out of obstacles), a Hopper's level 2 from 9 m and spring legs level 2 from 7 m, the
  // drive held; and the same drive with no jump (the walk). From the jump to 60 ticks after landing, the Charger never
  // ends a tick deeper in the rock than the walk leaves it (0.05 m slack), and the mech still follows its arc.
  const rockRun = (jump, at) => C.ev(String.raw`(() => { ${H} const m = m0(); m.upg = { ...(m.upg || {}), spring: 2 }; m.adv = { ...(m.adv || {}), jets: false }; m.hop = null;
      const fx0 = m.fx; m.fx = { ...(m.fx || {}), jump: ${jump === 'hopper' ? 1.4 : 1} };
      const gx = 260, gz = 260, run = 30; R.worldGo(gx, gz + run); pose(gx, gz + run, gx, gz - 40); calm();
      const gone = R.obstacles.filter((o) => Math.hypot(o.x - gx, o.z - gz) < 45); for (const o of gone) R.obstacles.splice(R.obstacles.indexOf(o), 1);
      for (const q of G.robots) if (Math.hypot(q.pos.x - gx, q.pos.z - gz) < 60) q.pos.x += 5000;
      const s = R.spawn('charger', gx, gz), q = G.robots.find((z) => z.id === s?.id);
      const done = () => { m.fx = fx0; R.hold('KeyW', false); if (rock) { const j = R.obstacles.indexOf(rock); if (j >= 0) R.obstacles.splice(j, 1); } R.obstacles.push(...gone); if (q) q.pos.x += 5000; };
      let rock = null; if (!q) { done(); return { none: true }; }
      R.damage(q.id, 1e6, 'gun'); rock = { x: gx, z: gz - (1.5 + q.spec.radius + 0.02), r: 1.5, h: 3, kind: 'rock', prop: null }; R.obstacles.push(rock);
      const g = () => W.h(m.pos.x, m.pos.z), deep = () => rock.r + q.spec.radius - Math.hypot(q.pos.x - rock.x, q.pos.z - rock.z);
      R.hold('KeyW', true); let jumped = ${jump ? 'null' : 'true'}, k = 0, after = -1, worst = 0, inRock = -9, touch = -1;
      for (let i = 0; i < 800 && after < 60; i++) {
        head(gx, gz - 40); q.downT = 99;
        if (!jumped && m.pos.z - q.pos.z <= ${at}) jumped = R.jump(0);
        R.step(1); calm(); m.health = m.maxHealth;
        if (!jumped) continue;
        ${jump ? '' : 'if (touch < 0 && Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z) < R.MECH.radius + q.spec.radius) touch = i; if (touch >= 0) after = i - touch - 60;'}
        if (touch < 0 && ${!jump}) continue;
        inRock = Math.max(inRock, deep());
        if (m.hop) { k++; worst = Math.max(worst, Math.abs(m.pos.y - g() - m.hop.y)); } else if (k > 0) after++;
      }
      const ok = jumped === true || !!jumped?.ok; done(); R.step(2);
      return { ok, air: k, landed: ${jump ? 'after >= 0' : 'touch >= 0'}, worst: +worst.toFixed(4), inRock: +inRock.toFixed(3) }; })()`);
  const walkR = await rockRun('', 0), rocks = [];
  for (const [jump, at] of [['hopper', 9], ['L2', 7]]) rocks.push({ jump, at, ...(await rockRun(jump, at)) });
  const badR = rocks.filter((f) => f.none || !f.ok || !f.landed || f.air < 30 || f.worst > 1e-6 || !(f.inRock <= walkR.inRock + 0.05));
  ok(`#296: a running jump onto a downed Charger with a rock just behind it (Hopper 2 from 9 m, spring legs 2 from 7 m): the Charger no deeper in the rock than a walk leaves it (${rocks.map((f) => f.jump + ' ' + f.inRock + ' m').join(', ')}; walk ${walkR.inRock} m), on its arc`,
    !walkR.none && walkR.ok && walkR.landed && rocks.length === 2 && !badR.length, { walk: walkR, rocks });

  // ---- #296 (Daniel's yes, item 2): a jump that comes down on a robot lands where its arc goes. In the air the mech took
  // a small share of every push off the robot it came down on, so a running jump onto a downed Charger landed about 1.3 m
  // short of the same jump over open ground (the mech ended touching the robot's near side). The same running jump (a
  // Hopper's level 2 from 9 m short, spring legs level 2 from 7 m and 5 m) with nothing there, then with a downed Charger,
  // Minion or Bouncer or a live Charger in the way (free, not held), the drive held: it lands within 0.1 m of where it
  // lands over open ground, and no robot moves more than 0.3 m in a tick past its own walk from the jump to the landing.
  const land = [];
  for (const [jump, at] of [['hopper', 9], ['L2', 7], ['L2', 5]]) for (const [type, live] of [[null, false], ['charger', false], ['minion', false], ['bouncer', false], ['charger', true]]) {
    r = await C.ev(String.raw`(() => { ${H} const m = m0(); m.upg = { ...(m.upg || {}), spring: 2 }; m.adv = { ...(m.adv || {}), jets: false }; m.hop = null;
      const fx0 = m.fx; m.fx = { ...(m.fx || {}), jump: ${jump === 'hopper' ? 1.4 : 1} };
      const gx = 260, gz = 260, run = 30; R.worldGo(gx, gz + run); pose(gx, gz + run, gx, gz - 40); calm();
      const saved = []; for (const ch of W.chunks.values()) for (const o of ch.obs) if (Math.hypot(o.x - gx, o.z - gz) < 45) { saved.push([o, o.r]); o.r = 0; }
      for (const q of G.robots) if (Math.hypot(q.pos.x - gx, q.pos.z - gz) < 60) q.pos.x += 5000;
      let q = null; if (${JSON.stringify(type)}) { const s = R.spawn(${JSON.stringify(type)}, gx, gz); q = G.robots.find((y) => y.id === s?.id); if (!q) { m.fx = fx0; return { none: true }; } if (!${live}) R.damage(q.id, 1e6, 'gun'); }
      const dt = 1 / 60; R.hold('KeyW', true); let jumped = null, k = 0, spot = null, rStep = 0;
      for (let i = 0; i < 700 && !spot; i++) {
        head(gx, gz - 40); if (q && !${live}) q.downT = 99;
        if (!jumped && m.pos.z - gz <= ${at}) jumped = R.jump(0);
        const qx = q?.pos.x, qz = q?.pos.z, qs = Math.abs(q?.speed || 0); R.step(1); calm(); m.health = m.maxHealth;
        if (!jumped) continue;
        if (q) rStep = Math.max(rStep, Math.hypot(q.pos.x - qx, q.pos.z - qz) - (Math.max(qs, Math.abs(q.speed || 0)) + 1) * dt);
        if (m.hop) k++; else if (k > 0) spot = { x: m.pos.x - gx, z: gz - m.pos.z };
      }
      R.hold('KeyW', false); m.fx = fx0;
      for (const [o, rr] of saved) o.r = rr; if (q) q.pos.x += 5000; R.step(2);
      return { ok: !!jumped?.ok, air: k, spot: spot && { x: +spot.x.toFixed(2), z: +spot.z.toFixed(2) }, rStep: +rStep.toFixed(3) }; })()`);
    land.push({ jump, at, type, live, ...r });
  }
  const off = (f) => { const b = land.find((g) => g.jump === f.jump && g.at === f.at && !g.type); return b?.spot && f.spot ? Math.hypot(f.spot.x - b.spot.x, f.spot.z - b.spot.z) : 99; };
  const badL = land.filter((f) => f.none || !f.ok || !f.spot || f.air < 30 || f.rStep > 0.3 || f.type && !(off(f) <= 0.1));
  ok(`#296 (Daniel's yes, item 2): a running jump onto a robot (Hopper 2 from 9 m, spring legs 2 from 7 and 5 m; a downed Charger, Minion, Bouncer, a live Charger) lands where it lands over open ground (${land.filter((f) => !f.type).map((f) => f.jump + ' from ' + f.at + ' m: ' + f.spot?.z + ' m past').join(', ')}; furthest off ${Math.max(...land.filter((f) => f.type).map(off)).toFixed(2)} m), no robot shoved over 0.3 m a tick past its walk (worst ${Math.max(...land.map((f) => f.rStep ?? 9)).toFixed(2)} m)`,
    land.length === 15 && !badL.length, json ? land : badL);

  // ---- the camera: coming down, never under the ground between it and the mech; going up, looking over the slope
  r = await C.ev(String.raw`(() => { ${H} const m = m0(), h = G.humans[0], s = summits()[0], f = foot(s), V = h.rig.cam.position.constructor;
    const below = () => { const c = h.rig.cam.position, t = h.rig.target; let worst = 1e9; for (let k = 0; k <= 10; k++) { const u = k / 10, x = c.x + (t.x - c.x) * u, z = c.z + (t.z - c.z) * u, y = c.y + (t.y - c.y) * u; worst = Math.min(worst, y - W.h(x, z)); } return worst; };
    const ahead = () => { const d = new V(); h.rig.cam.getWorldDirection(d); const c = h.rig.cam.position; let hit = -1; for (let k = 1; k <= 40; k++) { const x = c.x + d.x * k, z = c.z + d.z * k, y = c.y + d.y * k; if (y < W.h(x, z)) { hit = k; break; } } return hit; };
    // down: from near the top, facing down the slope (the hill behind the mech)
    pose(s.x + (f.x - s.x) * 0.15, s.z + (f.z - s.z) * 0.15, f.x, f.z); calm(); h.rig.snap = true; R.hold('KeyW', true);
    let worstDown = 1e9; for (let i = 0; i < 200; i++) { head(f.x, f.z); R.step(1); calm(); R.render(); worstDown = Math.min(worstDown, below()); }
    // up: from the foot, facing up (the view must not run into the hill just ahead)
    pose(s.x + (f.x - s.x) * 0.7, s.z + (f.z - s.z) * 0.7, s.x, s.z); calm(); h.rig.snap = true;
    let worstUp = 1e9, intoHill = 0, n = 0; for (let i = 0; i < 200; i++) { head(s.x, s.z); R.step(1); calm(); R.render(); worstUp = Math.min(worstUp, below()); const a = ahead(); n++; if (a > 0 && a < 12) intoHill++; }
    R.hold('KeyW', false); R.step(10);
    return { worstDown, worstUp, intoHill, n }; })()`);
  ok(`the camera: never under the ground between it and the mech, coming down (${r.worstDown.toFixed(2)} m clear at the closest) or going up (${r.worstUp.toFixed(2)} m)`, r.worstDown > 0.5 && r.worstUp > 0.5, r);
  ok(`going up, the view looks over the slope, not into the hill (into it within 12 m on ${r.intoHill} of ${r.n} frames)`, r.intoHill === 0, r);

  // ---- the world's robots move as before: they never come into the climb
  r = await C.ev(String.raw`(() => { ${H} // somewhere new (robots come with its chunks), on the mountains: the robots there walk the slopes and none comes into it
    const ss = summits(); let robots = 0, moved = 0, touched = 0;
    for (const s of ss.slice(3, 12)) { R.worldGo(s.x + 30, s.z + 30); const m = m0(); m.health = m.maxHealth; const near = G.robots.filter((q) => q.wkey && q.state !== 'glitched' ? true : q.wkey).map((q) => [q, q.pos.x, q.pos.z]);
      for (let i = 0; i < 120; i++) { R.step(1); m0().health = m0().maxHealth; }
      robots += near.length; moved += near.filter(([q, x, z]) => Math.hypot(q.pos.x - x, q.pos.z - z) > 0.5).length;
      touched += G.robots.filter((q) => q.climbK !== undefined || q.climb !== undefined || q.grade !== undefined).length; if (robots >= 6 && moved >= 2) break; }
    return { robots, moved, touched }; })()`);
  ok(`the world's robots move as before: none comes into the climb (${r.robots} robots on mountains, ${r.moved} seen walking)`, r.robots > 0 && r.moved > 0 && r.touched === 0, r);

  // ---- saves
  r = await C.ev(String.raw`(() => { ${H} return { k0: window.__k0, k1: keys(), r0: window.__r0, r1: Object.keys(rec() || {}).sort() }; })()`);
  ok('the storage keys the same, nothing new in the record', JSON.stringify(r.k0) === JSON.stringify(r.k1) && r.r0.every((k) => r.r1.includes(k)) && r.r1.every((k) => r.r0.includes(k) || !/climb|summit|mountain/i.test(k)), r);
  return out;
}

async function runTouch(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'touch: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  await C.ev(`localStorage.clear()`).catch(() => {});
  await C.open(844, 390, true);
  await C.ev(`(() => { const R = window.__rb; R.player('tester'); R.world(true); R.start(0); R.manual(false); return true; })()`);
  // on the steep side of the nearest summit, facing up it, the drive held (the game's own loop running)
  const r = await C.ev(String.raw`(() => { ${H} R.manual(true); const s = summits()[0], f = foot(s); let b = null;
    for (let u = 0.15; u < 0.9; u += 0.05) { const x = s.x + (f.x - s.x) * u, z = s.z + (f.z - s.z) * u, d = Math.hypot(f.x - s.x, f.z - s.z), g = (W.h(x - (f.x - s.x) / d * 2, z - (f.z - s.z) / d * 2) - W.h(x + (f.x - s.x) / d * 2, z + (f.z - s.z) / d * 2)) / 4; if (!b || g > b.g) b = { x, z, g }; }
    pose(b.x, b.z, s.x, s.z); calm(); R.step(2); R.hold('KeyW', true); window.__climbS = s; R.manual(false); return { g: b.g }; })()`);
  let on = 0;
  for (let i = 0; i < 25 && on < 0.99; i++) { await sleep(100); on = await C.ev(`(() => { const R = window.__rb, s = window.__climbS, m = R.Game.humans[0].mech, hd = Math.atan2(-(s.x - m.pos.x), -(s.z - m.pos.z)); m.legHeading = hd; m.torsoYaw = hd; m.input.aimYaw = hd; return m.climb || 0; })()`); }
  const n0 = await C.ev(`[...document.querySelectorAll('.tp-btn:not(.tp-off):not(.tp-pause)')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none').length`);
  await C.ev(`window.__rb.hold('KeyW', false)`);
  ok(`player 1 clambering up a slope (grade ${r.g?.toFixed?.(2)}; clamber ${on.toFixed(2)}): at most 4 touch buttons (${n0})`, on > 0.9 && n0 <= 4, { r, on, n0 });
  const doc = await C.ev(`document.documentElement.scrollWidth - innerWidth`);
  ok('no sideways scroll', doc <= 0, doc);
  return out;
}


async function main() {
  const all = []; const unfinished = [];
  for (const run of runs) {
    const S = launch(); const t0 = Date.now();
    try {
      const C = await connect(S);
      const res = run === 'logic' ? await runLogic(C) : await runTouch(C);
      if (C.errs.length) res.push({ name: run + ': no page errors', pass: false, got: C.errs.slice(0, 10) });
      else res.push({ name: run + ': no page errors', pass: true });
      all.push(...res);
      const bad = res.filter((r) => !r.pass);
      if (!json) {
        console.log(`${run}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
        for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 900));
      }
    } catch (e) {
      unfinished.push(run + ': ' + (e?.message || e));
      if (!json) console.log(`${run}: did not finish: ${e?.message || e}`);
    } finally { await kill(S); }
  }
  const failed = all.filter((r) => !r.pass);
  if (json) console.log(JSON.stringify({ url, runs, checks: all, failed: failed.length, unfinished }, null, 1));
  else console.log(`${url}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}

let code = 2;
try { code = await main(); }
catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await kill(shared); }
process.exit(code);
