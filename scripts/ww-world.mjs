#!/usr/bin/env node
// Wild World W1 (#157): the endless world, the animals (29 since W4, #166; 30 with the rhino, #315) and changing.
//
// The page is served over http by this script. Each run is its own headless Chrome (muted, never detached, killed with its
// profile deleted on every way out, and killed if the run takes over 5 minutes); the server is closed on every way out too.
// The logic runs drive window.__ww on a manual clock (__ww.step), so no result depends on the machine's speed.
//   walk     - 5 km in one direction (+x) and back, on foot through __ww.input + step, rendering each 250 m: renderer.info.memory
//              geometries and textures, the scene's mesh count, the chunk count and the instance capacities are flat between
//              km 1 and km 5 (live animals vary only within the cap); coming back, the spawn chunk was unloaded and rebuilt
//              (a new generation) and its heights and every tree and rock placement match the first visit number for number.
//   frames   - the median ms between frames in play (real time, rAF) at the spawn, at km 5 and at the spawn again after the
//              round trip, 3 runs each (the median of the 3), with draw calls and triangles; the km 5 and back-at-spawn medians
//              must be within FRAME_MARGIN of the first.
//   biomes   - the biome function sampled on a 20 m grid: all seven places (W4: snowy peaks, jungle and desert too) lie within
//              BIOME_RADIUS of spawn, and a cave within CAVE_RADIUS; every one of the 30 animals is found live where it lives (its
//              places; the crab in the shallows, the whale in deep water, the centipede in a cave's hall) and still there after 10 s.
//   anatomy  - all 30 animals built in world space (__ww.anatomy: the tagged body, head, neck, tail and tip boxes): every neck's
//              low end is in the body and its top end in the head; every tail's near end is in the body and its far end behind
//              the body (more -z) and not below the feet; the horse, cow, elephant, giraffe and lion tails hang down and back
//              from the top of the rump (Dad's mix; the camel's and the rhino's too), every other tail rises; every tip sits on the far end of its tail; every
//              animal but the bear, crab, octopus, beetle and centipede has a tail; every animal that walks has its feet on the ground (its
//              lowest point within 3 cm of y 0). With --shots, a contact sheet of all 30 from the side and from the play camera behind.
//   tails    - every tailed animal from the default play camera at 820x1180, 844x390 and 360x740 (__ww.tailView): how much of each
//              tail's length faces the camera (1 side-on, 0 end-on); every line tail (at least 2x as long as wide) shows at least
//              0.4, and no tip is wider on screen than its tail. With --shots, a contact sheet of them all from behind (440 px tiles).
//   forms    - all 30 change in and out (requestChange, the puff), each power measured against the table in POWERS; a human who
//              only steers (look + input) meets a fish, a dolphin, an eagle and a shy rabbit; the human paddles at the top of deep
//              water and never goes under; a reload keeps the book.
//   touch    - a touch-only round at 390x844 in real time with CDP Input.dispatchTouchEvent: the stick moves, a drag looks, the
//              jump, power, change (pick an animal in the wheel) and view buttons each act exactly once per tap, the pause menu
//              opens the book and resumes; 4 or fewer right-hand buttons.
//   WxH      - at that size in touch mode: every control (stick, buttons, pause, HUD chips) on screen with no overlap and no page
//              scroll; the wheel's 31 slots, the book's 30 cards and the pause menu fit with no overlap.
//   w4       - W4 (#166): the eleven new powers measured (crab, shark, octopus, whale, worm, beetle, centipede, polar bear, penguin,
//              snake, camel), the rhino's charge (#315: 13 m/s for 10 s; it rams small trees and rocks over and runs on, the ram tick neither
//              pushing it back nor turning it (#319), a walking rhino
//              is stopped by them, and it glances off a big one instead of sticking, never faster than it was going, a gentle stick included, and
//              at a wedge of two big things close together it gets through or stops, never shaking back and forth), steep snow slopes and
//              tight wedges (#322: the horse, cheetah and rhino, walking and with their powers, never faster than top speed + 1 m/s, never
//              ending a tick more than 0.02 m inside a collider, and still climbing the slopes), tree tops, the barn roof and a cactus top ground only to the nine
//              animals that perch (#322, #346: every one of them stands on every high kind, no other form ever does, an eagle up there
//              changing into a horse lands beside it, also when a collider is just across a chunk line; rocks and hay bales stay ground for all), desert sand slowing all but its own animals, and a cave walked into with the stick: it gets dark (and
//              light again outside, whatever the time of day), a centipede is live in its hall, its side wall stops you, the camera
//              stays inside with you, and the hill is solid from outside. Over it: an eagle flies across high up (no dark, no drop), lands
//              on top, a walk off the top never drops into the hall, a centipede climbs up and over; a slithering snake passes a big rock.
//   keys     - keyboard only at 1280x800 in real time (CDP key events; PLAY clicked with a real mouse first, then Space must jump):
//              move, jump, power, Q wheel + arrows + Enter, B book + Enter on a card, V view, H human, Esc pause + Tab + Enter.
//              The jump, the walk and the power are waited for and measured in the game's own steps, not wall time (#422): holding W
//              walks straight ahead at 6 m/s of game time, whatever the machine's speed. (How many steps a second it gets isn't judged.)
//   gamepad  - gamepad only, a stand-in navigator.getGamepads driven by the script: A starts, the sticks move and look, A jumps,
//              Y wheel + d-pad + A, X power, RB view, Back book + A, Start pause + d-pad + A, B back.
// Since W2 (#158) every page load here turns the spelling gate off (__ww.spelling(false), for that page only) and plays as Guest,
// so changes happen at once; scripts/ww-spelling.mjs tests the gate.
// Every run also checks there were no page errors; the logic run checks the page has no emoji (non-ASCII only in the copied
// TouchPad header).
//
// Usage:
//   node scripts/ww-world.mjs                  # every run
//   node scripts/ww-world.mjs --run forms      # one run (repeatable): anatomy | tails | forms | biomes | w4 | walk | frames | touch | keys | gamepad | WxH
//   node scripts/ww-world.mjs --shots DIR      # also save screenshots (the PR's set: --shots docs/screenshots/wild-world)
//   node scripts/ww-world.mjs path.html --json
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const SIZES = ['360x740', '568x320', '768x1024', '820x1180', '740x360', '844x390', '667x375'];
const FRAME_MARGIN = 0.35;    // km 5 / back at spawn may be at most 35% slower a frame than spawn (headless frame time is noisy)
const BIOME_RADIUS = 700;     // every biome within 700 m of spawn
const CAVE_RADIUS = 900;      // and a cave within 900 m (W4)
const N_ANIMALS = 30;
const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const args = process.argv.slice(2);
let json = false, target = null, shots = null; const picked = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--run') picked.push(args[++i]);
  else if (args[i] === '--shots') shots = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const runs = picked.length ? picked : ['anatomy', 'tails', 'forms', 'biomes', 'w4', 'walk', 'frames', 'touch', 'keys', 'gamepad', ...SIZES];
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'wild-world.html'));
if (shots) fs.mkdirSync(shots, { recursive: true });

// ---- the server: the page at /wild-world.html, everything else from the repo
let server = null, base = null;
async function serve() {
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = u === '/wild-world.html' ? page : path.join(repo, path.normalize(u).replace(/^(\.\.[/\\])+/, ''));
    if (!f.startsWith(repo) && f !== page) f = null;
    let body = null; try { body = f && fs.readFileSync(f); } catch { body = null; }
    if (!body) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
}
const closeServer = () => { try { server?.closeAllConnections?.(); server?.close(); } catch {} server = null; };

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const b of [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')]) {
    if (!fs.existsSync(b)) continue;
    for (const d of fs.readdirSync(b).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) {
        const p = path.join(b, d, sub); if (fs.existsSync(p)) return p;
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ww-world-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });   // not detached: it dies with us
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
process.on('exit', () => { killSync(shared); closeServer(); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { kill(shared).finally(() => { closeServer(); process.exit(code); }); });
const HARD_TIMEOUT_MS = 45 * 60 * 1000;
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => { closeServer(); process.exit(2); }); }, HARD_TIMEOUT_MS).unref();

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(), errs = [];
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error('page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  const C = { send, ev, errs };
  // W2 (#158) asks for a word before each change into an animal; these runs test W1's world and changing, so each page load turns
  // the spelling gate off for that page (__ww.spelling(false): not saved). They play as Guest; ww-spelling.mjs tests the gate.
  const noSpelling = () => ev('window.__ww.spelling ? window.__ww.spelling(false) : true').catch(() => {});
  C.open = async (w, h, touch, q = '', keepStorage = false) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 0 });
    if (!keepStorage) { await send('Page.navigate', { url: base + 'wild-world.html?blank' }); await sleep(300); await ev('try { localStorage.clear(); } catch (e) {} true').catch(() => {}); }
    await send('Page.navigate', { url: base + 'wild-world.html' + q });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__ww').catch(() => false)) { await noSpelling(); return; } }
    throw new Error('page did not load window.__ww');
  };
  C.reload = async () => {
    await send('Page.reload', {});
    await sleep(300);
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__ww').catch(() => false)) { await noSpelling(); return; } }
    throw new Error('page did not reload window.__ww');
  };
  C.shot = async (name) => { if (!shots) return; const sh = await send('Page.captureScreenshot', { format: 'png' }); if (sh.result?.data) fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(sh.result.data, 'base64')); };
  // real touches (CDP): a tap, a drag, a held stick
  C.touch = async (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id ?? 1, radiusX: 4, radiusY: 4, force: 1 })) });
  C.tap = async (x, y, holdMs = 60) => { await C.touch('touchStart', [[x, y]]); await sleep(holdMs); await C.touch('touchEnd', []); await sleep(150); };
  return C;
}

// ---- in the page: helpers
const H = String.raw`
  const W = window.__ww, S = () => W.state();
  // a spot of the given biome, searching rings out from (x0, z0); land spots need dry ground, water spots deep water
  const findBiome = (b, x0 = W.SPAWN.x, z0 = W.SPAWN.z, opt = {}) => {
    for (let r = 0; r < 2500; r += 10) for (let k = 0, n = Math.max(1, Math.floor(r / 5)); k < n; k++) {
      const a = k / n * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
      if (W.biomeAt(x, z) !== b) continue;
      const g = W.heightAt(x, z);
      if (b === 'water' ? g < (opt.depth ?? -4) : g > 0.8 && (!opt.flat || Math.abs(W.heightAt(x + 6, z) - g) + Math.abs(W.heightAt(x, z + 6) - g) < 1.2)) return { x, z };
    }
    return null;
  };
  // an open run: no collider within 3 m of the straight line ahead (+x) for len m, on dry flat ground
  const openRun = (b, len = 60) => {
    for (let r = 0; r < 2500; r += 12) for (let k = 0, n = Math.max(1, Math.floor(r / 6)); k < n; k++) {
      const a = k / n * Math.PI * 2, x = W.SPAWN.x + Math.cos(a) * r, z = W.SPAWN.z + Math.sin(a) * r;
      if (b && W.biomeAt(x, z) !== b) continue;
      let ok = true; for (let d = 0; d <= len && ok; d += 4) { const g = W.heightAt(x + d, z); if (g < 0.8) ok = false; }
      if (!ok) continue;
      W.teleport(x, z); W.settle();
      const cols = W.propsNear(len + 8).filter((p) => p.col > 0 && !p.fallen && p.x > x - 2 && p.x < x + len + 4 && Math.abs(p.z - z) < p.col + 3);
      if (!cols.length) return { x, z };
    }
    return null;
  };
  const steps = (n) => W.step(n);
`;

// ---- forms: every change and every power, measured
async function runForms(C) {
  const out = [], ok = (name, pass, got, note) => { out.push({ name, pass: !!pass, got: pass ? undefined : got, note: pass ? note : undefined }); return !!pass; };
  // no emoji: the only non-ASCII characters are the two ellipses in the TouchPad block's own header comment (copied as-is)
  const html = fs.readFileSync(page, 'utf8').split('\n'), odd = [];
  html.forEach((l, i) => { for (const ch of l) if (ch.charCodeAt(0) > 127) odd.push({ line: i + 1, ch: ch.codePointAt(0).toString(16), copied: /icon: '<svg…>'/.test(l) }); });
  ok(`no emoji: ${odd.length} non-ASCII characters, all U+2026 in the copied TouchPad header`, odd.every((o) => o.ch === '2026' && o.copied), odd.slice(0, 10));
  await C.open(1280, 800, false);
  const ev = (body) => C.ev(String.raw`(() => { ${H} W.manual(true); W.start(); ${body} })()`);
  // ---- all 30 change in and out, through requestChange; an unmet animal is refused; W2's gate holds a change until it says go
  let r = await ev(String.raw`W.reset(); const o = { refused: W.requestChange('cow'), form0: S().form, forms: [] };
    for (const a of W.ANIMALS) { const c0 = S().changes; W.become(a.id); W.step(2); const s1 = S(); W.become('human'); W.step(2); const s2 = S();
      o.forms.push({ id: a.id, in: s1.form, out: s2.form, n: s2.changes - c0, puffIn: s1.puff, puffOut: s2.puff }); }
    let held = null; W.Change.gate = (id, go) => { held = { id, go }; };
    o.gated = W.requestChange('cow'); o.formWhileGated = S().form; held.go(); o.formAfterGo = S().form; W.Change.gate = null; W.become('human');
    return o;`);
  ok('an animal not met yet is refused (requestChange false, still human)', r.refused === false && r.form0 === 'human', r);
  ok(`all ${N_ANIMALS} forms change in and back to human, each with a puff (${r.forms.filter((f) => f.in === f.id && f.out === 'human' && f.n === 2).length}/${N_ANIMALS})`, r.forms.length === N_ANIMALS && r.forms.every((f) => f.in === f.id && f.out === "human" && f.n === 2 && f.puffIn > 0 && f.puffOut > 0), r.forms);
  ok('W2 hook: with Change.gate set, requestChange waits ("gated") until the gate says go', r.gated === 'gated' && r.formWhileGated === 'human' && r.formAfterGo === 'cow', r);
  // ---- speed: the human, the cheetah's burst, the horse's gallop (an open run along +x on dry ground)
  r = await ev(String.raw`const run = openRun('farm', 70) || openRun(null, 70); if (!run) return { run: null };
    const go = (form, power, n) => { W.become('human'); W.teleport(run.x, run.z); W.become(form); W.look(Math.PI / 2, 0.3); W.step(3); const x0 = S().x;
      W.input({ y: -1, powerP: !!power }); W.step(n); const s = S(); W.input({}); return { d: +(s.x - x0).toFixed(2), speed: s.speed }; };
    const o = { run, human: go('human', false, 60), cheetah: go('cheetah', true, 60), horse: go('horse', true, 60) };
    // cheetah after its burst (1.8 s), horse still galloping at 8 s (teleported back to stay on the open run)
    go('cheetah', true, 60); W.input({ y: -1 }); W.step(120); o.cheetahAfter = S().speed;
    go('horse', true, 60); for (let i = 0; i < 7; i++) { W.teleport(run.x, run.z); W.input({ y: -1 }); W.step(60); } o.horseAt8 = S().speed; o.gallopLeft = S().gallop; W.input({});
    W.become('human'); return o;`);
  ok(`the cheetah's burst is faster than the human: ${r.cheetah?.d} m vs ${r.human?.d} m in 1 s (x${(r.cheetah?.d / r.human?.d).toFixed(2)})`, r.run && r.cheetah.d > r.human.d * 3, r);
  ok(`the cheetah's burst is short: ${r.cheetahAfter?.toFixed(1)} m/s at 3 s (its walk is 8)`, r.cheetahAfter > 0 && r.cheetahAfter < 9, r);
  ok(`the horse gallops fast and long: ${r.horse?.d} m in 1 s (x${(r.horse?.d / r.human?.d).toFixed(2)} the human), still ${r.horseAt8?.toFixed(1)} m/s at 8 s`, r.horse?.d > r.human?.d * 2 && r.horseAt8 > 13, r);
  // ---- jumps: human, rabbit's long hop, cat's pounce (+ its jump in the air)
  r = await ev(String.raw`const run = openRun('farm', 40) || openRun(null, 40);
    const jump = (form, how, extra) => { W.become('human'); W.teleport(run.x, run.z); W.become(form); W.face(Math.PI / 2); W.step(3); const s0 = S(); let top = 0;
      W.input(how === 'power' ? { powerP: true } : { jumpP: true }); let n = 0; for (; n < 240; n++) { W.step(1); const s = S(); top = Math.max(top, s.y - s0.y);
        if (extra && n === 20) W.input({ jumpP: true }); else W.input({}); if (n > 3 && s.grounded) break; }
      const s = S(); return { top: +top.toFixed(2), dist: +Math.hypot(s.x - s0.x, s.z - s0.z).toFixed(2), ticks: n }; };
    const o = { human: jump('human', 'jump'), rabbit: jump('rabbit', 'power'), cat: jump('cat', 'power'), catDouble: jump('cat', 'power', true) };
    W.become('human'); return o;`);
  ok(`the rabbit's long hop: ${r.rabbit.top} m high (human ${r.human.top} m) and ${r.rabbit.dist} m forward`, r.rabbit.top > r.human.top * 2 && r.rabbit.dist > 8, r);
  ok(`the cat's pounce: the highest, ${r.cat.top} m (rabbit ${r.rabbit.top} m), straight up (${r.cat.dist} m sideways); a jump in the air takes it to ${r.catDouble.top} m`, r.cat.top > r.rabbit.top && r.cat.dist < 1 && r.catDouble.top > r.cat.top + 0.5, r);
  // ---- chicken's flutter: from 20 m up it falls slowly; the human doesn't
  r = await ev(String.raw`const run = openRun('farm', 10) || openRun(null, 10);
    const drop = (form, power) => { W.become('human'); W.teleport(run.x, run.z); W.become(form); const g = S().ground; W.teleport(run.x, run.z, g + 20); if (power) W.input({ powerP: true }); let minVy = 0;
      for (let i = 0; i < 90; i++) { W.step(1); W.input({}); minVy = Math.min(minVy, S().vy); } return { minVy: +minVy.toFixed(2), fell: +(g + 20 - S().y).toFixed(2) }; };
    const o = { chicken: drop('chicken', true), human: drop('human', false) }; W.become('human'); return o;`);
  ok(`the chicken flutters: falls at most ${-r.chicken.minVy} m/s (${r.chicken.fell} m in 1.5 s); the human falls ${-r.human.minVy} m/s`, r.chicken.minVy >= -1.6 && r.human.minVy < -10, r);
  // ---- pig's roll and fox's dig: they move with no stick input
  r = await ev(String.raw`const run = openRun('farm', 60) || openRun(null, 60);
    const go = (form, n) => { W.become('human'); W.teleport(run.x, run.z); W.become(form); W.face(Math.PI / 2); W.step(3); const s0 = S(); W.input({ powerP: true }); W.step(1); W.input({}); W.step(n);
      const s = S(); return { dx: +(s.x - s0.x).toFixed(2), dz: +(s.z - s0.z).toFixed(2) }; };
    const o = { pig: go('pig', 150), fox: go('fox', 60), human: go('human', 150) }; W.become('human'); return o;`);
  ok(`the pig rolls ${r.pig.dx} m with no stick (the human stays: ${r.human.dx} m)`, r.pig.dx > 15 && Math.abs(r.human.dx) < 0.01, r);
  ok(`the fox digs and pops up ${r.fox.dx} m ahead`, r.fox.dx > 17 && r.fox.dx < 21 && Math.abs(r.fox.dz) < 1, r);
  // ---- eagle flies up, glides, swoops
  r = await ev(String.raw`const run = openRun('farm', 10) || openRun(null, 10); W.become('human'); W.teleport(run.x, run.z); W.become('eagle'); W.face(Math.PI / 2); W.step(3);
    const g0 = S().ground; W.input({ jump: true, jumpP: true }); W.step(180); const up = S().y - g0; W.input({}); let minVy = 0; for (let i = 0; i < 150; i++) { W.step(1); minVy = Math.min(minVy, S().vy); }
    const x0 = S().x; W.input({ powerP: true }); W.step(1); W.input({}); W.step(30); const sw = (S().x - x0) / (31 / 60);
    W.become('human'); W.teleport(run.x, run.z); W.input({ jump: true, jumpP: true }); let humanTop = 0; for (let i = 0; i < 180; i++) { W.step(1); humanTop = Math.max(humanTop, S().y - g0); } W.input({});
    return { up: +up.toFixed(2), minVy: +minVy.toFixed(2), swoop: +sw.toFixed(1), humanTop: +humanTop.toFixed(2) };`);
  ok(`the eagle gains height: ${r.up} m in 3 s of flapping (the human holding jump: ${r.humanTop} m), glides down at ${-r.minVy} m/s, swoops at ${r.swoop} m/s`, r.up > 10 && r.humanTop < 2 && r.minVy >= -2.6 && r.minVy < -1 && r.swoop > 15, r);
  // ---- water: the human paddles at the top; the fish stays under and dives deep; the dolphin is fastest and leaps out
  r = await ev(String.raw`const w = findBiome('water', W.SPAWN.x, W.SPAWN.z, { depth: -6 }); if (!w) return { w: null };
    const o = { w, ground: W.heightAt(w.x, w.z) };
    W.become('human'); W.teleport(w.x, w.z); W.settle(); let hmin = 1e9, hmax = -1e9, eyeMin = 1e9;
    for (let i = 0; i < 180; i++) { W.step(1); const s = S(); hmin = Math.min(hmin, s.y); hmax = Math.max(hmax, s.y); eyeMin = Math.min(eyeMin, s.y + s.eye); }
    W.input({ jump: true, jumpP: true }); W.step(60); W.input({}); for (let i = 0; i < 60; i++) { W.step(1); eyeMin = Math.min(eyeMin, S().y + S().eye); }
    o.human = { min: +hmin.toFixed(2), max: +hmax.toFixed(2), eyeMin: +eyeMin.toFixed(2), under: S().under };
    W.become('fish'); W.step(60); let fmax = -1e9; for (let i = 0; i < 300; i++) { W.step(1); fmax = Math.max(fmax, S().y); }
    W.input({ jump: true }); for (let i = 0; i < 120; i++) { W.step(1); fmax = Math.max(fmax, S().y); }
    W.input({ power: true }); W.step(180); const deep = S().y; W.input({});
    o.fish = { max: +fmax.toFixed(2), deep: +deep.toFixed(2), floor: +S().ground.toFixed(2), under: S().under };
    const sp = (form) => { W.become('human'); W.teleport(w.x, w.z); W.become(form); W.look(Math.PI / 2, 0.3); W.step(30); const x0 = S().x; W.input({ y: -1 }); W.step(60); W.input({}); return +(S().x - x0).toFixed(2); };
    o.speed = { fish: sp('fish'), dolphin: sp('dolphin'), human: sp('human') };
    W.become('human'); W.teleport(w.x, w.z); W.become('dolphin'); W.step(90); const yd = S().y; W.input({ powerP: true }); let top = -1e9; for (let i = 0; i < 120; i++) { W.step(1); W.input({}); top = Math.max(top, S().y); }
    W.step(120); o.dolphin = { cruise: +yd.toFixed(2), top: +top.toFixed(2), back: +S().y.toFixed(2) };
    W.become('human'); return o;`);
  ok(`the human paddles at the top of deep water (feet ${r.human?.min}..${r.human?.max} m, eyes never below ${r.human?.eyeMin} m, sea 0)`, r.w && r.human.eyeMin > 0.2 && r.human.min > -1.4 && !r.human.under, r);
  ok(`the fish stays under water (highest ${r.fish?.max} m, even holding up) and dives to the floor holding power (${r.fish?.deep} m, floor ${r.fish?.floor} m)`, r.w && r.fish.max < -0.4 && r.fish.deep < r.fish.floor + 0.6 && r.fish.deep < -4, r);
  ok(`the dolphin swims fastest (${r.speed?.dolphin} m in 1 s; fish ${r.speed?.fish}, human ${r.speed?.human}), cruises under (${r.dolphin?.cruise} m) and leaps out to ${r.dolphin?.top} m, then back in (${r.dolphin?.back} m)`,
    r.w && r.speed.dolphin > r.speed.fish && r.speed.fish > r.speed.human && r.dolphin.cruise < -0.5 && r.dolphin.top > 2 && r.dolphin.back < 0, r);
  // ---- bear smash (small, in front) and elephant stomp (all around, twice as far, big ones too), in a forest
  r = await ev(String.raw`const pick = () => { for (let tries = 0; tries < 40; tries++) {
      const f = findBiome('forest', W.SPAWN.x + tries * 97, W.SPAWN.z - tries * 61); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      const small = W.propsNear(14).filter((p) => p.knock && !p.big && !p.fallen && p.t !== 'bush');
      for (const p of small) { const sx = p.x - 3, sz = p.z; if (W.heightAt(sx, sz) < 1) continue; W.teleport(sx, sz); W.face(Math.PI / 2); const near = W.propsNear(10);
        if (near.some((q) => q.knock && q.dot < -0.3 && q.d < 4.5) && near.some((q) => q.big && q.d < 9.5)) return { x: sx, z: sz }; } }
      return null; };
    const at = pick(); if (!at) return { at: null };
    const before = W.propsNear(11);
    W.become('bear'); W.face(Math.PI / 2); W.step(2); W.input({ powerP: true }); W.step(1); W.input({});
    const bear = S().lastSmash, afterBear = W.propsNear(11);
    const fell = afterBear.filter((p) => p.fallen), behind = fell.filter((p) => p.dot < 0.5), bigFell = fell.filter((p) => p.big);
    // the elephant at the same spot (the bear's knocks stay down): everything knockable within 10 m goes, big trees too
    W.become('human'); W.become('elephant'); W.face(Math.PI / 2); W.step(2); W.input({ powerP: true }); W.step(1); W.input({});
    const ele = S().lastSmash, afterEle = W.propsNear(11);
    const left = afterEle.filter((p) => p.knock && !p.fallen && p.d <= 9.9);
    W.become('human');
    return { at, bear, ele, bearFell: fell.length, bearBehind: behind.length, bearBig: bigFell.length,
      eleFell: afterEle.filter((p) => p.fallen).length, eleBig: afterEle.filter((p) => p.fallen && p.big).length, eleBehind: afterEle.filter((p) => p.fallen && p.dot < -0.3).length, left: left.length, standing0: before.filter((p) => p.knock).length };`);
  ok(`the bear smashes ${r.bear?.count} small things just in front (none behind: ${r.bearBehind}; no big tree: ${r.bearBig}; farthest ${r.bear?.maxD} m)`, r.at && r.bear.count > 0 && r.bearBehind === 0 && r.bearBig === 0 && r.bear.maxD <= 5, r);
  ok(`the elephant stomps ${r.ele?.count} more all around (behind too: ${r.eleBehind}; big trees: ${r.eleBig}; out to ${r.ele?.maxD} m), nothing knockable left within 10 m (${r.left})`, r.at && r.ele.count > 0 && r.eleBehind > 0 && r.eleBig > 0 && r.ele.maxD > 5 && r.left === 0, r);
  // ---- wolf howl: day -> night -> day
  r = await ev(String.raw`W.become('wolf'); const d0 = S().day; W.input({ powerP: true }); W.step(1); W.input({}); W.step(150); const d1 = S().day; W.step(120); W.input({ powerP: true }); W.step(1); W.input({}); W.step(150); const d2 = S().day; W.become('human'); return { d0, d1, d2 };`);
  ok(`the wolf's howl turns day into night and back (${r.d0} -> ${r.d1} -> ${r.d2})`, r.d0 === 1 && r.d1 < 0.05 && r.d2 > 0.95, r);
  // ---- giraffe: the fog pulls back and more of the world loads
  r = await ev(String.raw`W.become('giraffe'); W.step(2); const f0 = S().fogFar, c0 = W.settle(); W.input({ powerP: true }); W.step(1); W.input({}); const f1 = S().fogFar, c1 = W.settle();
    W.step(40); W.input({ powerP: true }); W.step(1); W.input({}); const f2 = S().fogFar, c2 = W.settle(); W.become('human'); return { f0, f1, f2, c0, c1, c2 };`);
  ok(`the giraffe looks far: fog ${r.f0} -> ${r.f1} m (chunks ${r.c0} -> ${r.c1}), and back (${r.f2} m, ${r.c2})`, r.f1 > r.f0 * 1.5 && r.c1 > r.c0 && r.f2 === r.f0 && r.c2 === r.c0, r);
  // ---- dog sniff: the arrow points at the nearest animal not met yet
  r = await ev(String.raw`W.reset(); W.meet('dog'); W.become('dog'); W.step(2); W.input({ powerP: true }); W.step(1); W.input({}); const s = S(), t = s.sniffTarget;
    const want = t ? Math.atan2(t.x - s.x, t.z - s.z) : null; W.become('human');
    return { on: s.arrowOn, t, err: t ? Math.abs(Math.atan2(Math.sin(s.arrowYaw - want), Math.cos(s.arrowYaw - want))) : null, met: s.met };`);
  ok(`the dog sniffs: an arrow points at the nearest unmet animal (${r.t?.type}, ${r.t?.d?.toFixed(0)} m, off by ${r.err?.toFixed(3)} rad)`, r.on && r.t && !r.met.includes(r.t.type) && r.err < 0.02, r);
  // ---- deer quiet steps, lion roar, cow moo: on the live animals
  r = await ev(String.raw`W.reset();
    const findType = (type, b) => { for (let t = 0; t < 30; t++) { const f = findBiome(b, W.SPAWN.x + t * 131, W.SPAWN.z + t * 89); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle(); W.step(25);
      const a = W.animalsNear(80).find((q) => q.type === type); if (a) return a; } return null; };
    const rab = findType('rabbit', 'forest'); if (!rab) return { rab: null };
    const standOff = (a, d) => { for (let k = 0; k < 12; k++) { const ang = k / 12 * Math.PI * 2, x = a.x + Math.cos(ang) * d, z = a.z + Math.sin(ang) * d; if (W.heightAt(x, z) > 0.8) { W.teleport(x, z); return true; } } return false; };
    const flee = (form, quiet, dist) => { W.become('human'); W.reset(); const a = W.animalsNear(90).find((q) => q.key === rab.key) || W.animalsNear(90).find((q) => q.type === 'rabbit'); if (!a) return null; W.become(form); W.reset();
      if (quiet) { W.input({ powerP: true }); W.step(1); W.input({}); } standOff(a, dist); const d0 = W.animalsNear(90).find((q) => q.key === a.key).d; W.step(45); const b = W.animalsNear(90).find((q) => q.key === a.key); return { d0, d1: b ? b.d : null, met: S().met.includes('rabbit') }; };
    const o = { rab, human: flee('human', false, 5), deer: flee('deer', true, 6.3), reachHuman: null, reachDeer: null };
    W.become('human'); o.reachHuman = W.meetReach('rabbit'); W.become('deer'); W.input({ powerP: true }); W.step(1); W.input({}); o.reachDeer = W.meetReach('rabbit'); W.become('human');
    return o;`);
  ok(`deer's quiet steps: a rabbit runs from the human out to its 7 m (${r.human?.d0} -> ${r.human?.d1} m) but not from the quiet deer (${r.deer?.d0} -> ${r.deer?.d1} m)`, r.rab && r.human && r.deer && r.human.d1 - r.human.d0 > 1.5 && r.human.d1 > 6.8 && !r.human.met && Math.abs(r.deer.d1 - r.deer.d0) < 0.3 && !r.deer.met, r);
  ok(`deer's quiet steps: meets from twice as far (rabbit reach ${r.reachHuman?.toFixed(2)} m human, ${r.reachDeer?.toFixed(2)} m quiet deer)`, r.reachDeer > r.reachHuman * 1.8, r);
  r = await ev(String.raw`const crowd = (b) => { for (let t = 0; t < 60; t++) { const f = findBiome(b, W.SPAWN.x + t * 71, W.SPAWN.z + t * 113); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle(); W.step(25);
      const near = W.animalsNear(22).filter((a) => W.FORMS[a.type].beh !== 'fly'); if (near.length >= 2) return f; } return null; };
    const test = (form, b, r0) => { const f = crowd(b); if (!f) return null; W.become('human'); W.teleport(f.x, f.z); W.step(2); W.become(form); const keys = W.animalsNear(r0).filter((a) => W.FORMS[a.type].beh !== 'fly').map((a) => a.key);
      const dist = () => { const all = W.animalsNear(1e9).filter((a) => keys.includes(a.key)); return all.reduce((s, q) => s + q.d, 0) / Math.max(1, all.length); };
      const d0 = dist(); W.input({ powerP: true }); W.step(1); W.input({}); W.step(240); return { n: keys.length, d0: +d0.toFixed(2), d1: +dist().toFixed(2) }; };
    const o = { lion: test('lion', 'savanna', 25), cow: test('cow', 'farm', 22) }; W.become('human'); return o;`);
  ok(`the lion roars: nearby animals run off (mean ${r.lion?.d0} -> ${r.lion?.d1} m, ${r.lion?.n} animals)`, r.lion && r.lion.d1 > r.lion.d0 + 4, r);
  ok(`the cow moos: nearby animals come over (mean ${r.cow?.d0} -> ${r.cow?.d1} m, ${r.cow?.n} animals)`, r.cow && r.cow.d1 < r.cow.d0 - 3, r);
  // ---- meeting with no hooks: a human who only steers (look + stick) meets a fish, a dolphin, an eagle and a rabbit
  r = await ev(String.raw`const chase = (type, b) => {
      for (let t = 0; t < 40; t++) { const f = findBiome(b, W.SPAWN.x + t * 157, W.SPAWN.z - t * 101, { depth: -3 }); if (!f) continue; W.become('human'); W.reset(); W.teleport(f.x, f.z); W.settle(); W.step(25);
        const a = W.animalsNear(60).find((q) => q.type === type); if (!a) continue;
        for (let i = 0; i < 4000; i++) { if (i % 10 === 0) { const b2 = W.animalsNear(1e9).find((q) => q.key === a.key); if (!b2) break; const s = S(); W.look(Math.atan2(b2.x - s.x, b2.z - s.z)); W.input({ y: -1 }); }
          W.step(1); if (S().met.includes(type)) { W.input({}); return { met: true, ticks: i, from: a.d }; } }
        W.input({}); return { met: false, from: a.d, at: S() }; }
      return null; };
    const o = { fish: chase('fish', 'water'), dolphin: chase('dolphin', 'water'), eagle: chase('eagle', 'water'), rabbit: chase('rabbit', 'forest') }; W.input({}); return o;`);
  for (const t of ['fish', 'dolphin', 'eagle', 'rabbit']) ok(`a human who only steers meets the ${t} (from ${r[t]?.from} m in ${(r[t]?.ticks / 60).toFixed(1)} s)`, r[t]?.met, r[t]);
  // ---- the book and a reload
  r = await ev(String.raw`W.reset(); W.meet('fox'); W.meet('eagle'); W.meet('cow'); W.become('fox'); W.openBook(); const cards = document.querySelectorAll('#grid .card').length, open = document.querySelectorAll('#grid .card:not(.locked)').length; W.closeOverlay();
    return { cards, open, met: S().met, form: S().form, saved: JSON.parse(localStorage.getItem('wildworld.book.guest')) };`);
  ok(`the book shows all ${N_ANIMALS} (${r.cards}), the 3 met ones open (${r.open}); saved as Guest's book, wildworld.book.guest with v:2 (W2, #158)`, r.cards === N_ANIMALS && r.open === 3 && r.saved?.v === 2 && r.saved.met.length === 3, r);
  await C.reload();
  const r2 = await C.ev(`(() => { const s = window.__ww.state(); return { met: s.met.sort(), form: s.form, keys: Object.keys(localStorage).filter((k) => k.startsWith('wildworld.')) }; })()`);
  ok(`a reload keeps the book (${r2.met.join(', ')}) and the form (${r2.form})`, r2.met.join() === 'cow,eagle,fox' && r2.form === 'fox' && r2.keys.join() === 'wildworld.book.guest', r2);
  return out;
}

// on foot along x (look +x or -x, stick forward) until x passes `to`; if the guy is stuck (a tree, a barn) for 10 s he is nudged
// 4 m on and the nudge is counted. Returns { ticks, nudges }.
const WALK = String.raw`
  const walkTo = (to) => { const dir = Math.sign(to - S().x); W.look(dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0.3); W.input({ y: -1 }); let t = 0, nudges = 0, lastX = S().x;
    while ((to - S().x) * dir > 0) { W.step(60); t += 60; if (t % 600 === 0) { const x = S().x; if (Math.abs(x - lastX) < 5) { W.teleport(x + 4 * dir, S().z); nudges++; } lastX = x; } }
    W.input({}); return { ticks: t, nudges }; };
`;
async function runWalk(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const ev = (body) => C.ev(String.raw`(() => { ${H} ${WALK} W.manual(true); W.start(); ${body} })()`);
  const snap = String.raw`const snap = () => { W.renderAround(); const i = W.info(); return { ...i, ...W.render(), x: S().x, z: S().z }; };
    const all25 = () => { const c = S().chunk, o = {}; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) o[(c[0] + dx) + ',' + (c[1] + dz)] = W.chunk(c[0] + dx, c[1] + dz); return o; };`;
  let r = await ev(String.raw`${snap} W.settle(); W.step(30); const c = S().chunk; return { c, at: snap(), chunks: all25(), x0: S().x, z0: S().z };`);
  const c0 = r.c, first = r.chunks, x0 = r.x0, z0 = r.z0, spawn0 = r.at;
  const marks = {}; let nudges = 0, ticks = 0;
  for (let m = 250; m <= 5000; m += 250) {
    r = await ev(String.raw`${snap} const w = walkTo(${x0 + m}); return { w, at: snap() };`);
    nudges += r.w.nudges; ticks += r.w.ticks;
    if (m === 1000 || m === 5000) marks[m] = r.at;
  }
  const k1 = marks[1000], k5 = marks[5000];
  const capOf = (i) => Object.fromEntries(Object.entries(i.instances).map(([k, v]) => [k, v.capacity]));
  const fixed = (i) => i.meshes - i.animalMeshes;
  ok(`walked 5 km east on foot (${(ticks / 60).toFixed(0)} s of game time, ${nudges} nudges past a tree): now x ${k5.x.toFixed(0)}`, k5.x - x0 >= 5000, { k5, nudges });
  ok(`geometries flat: km 1 ${k1.geometries}, km 5 ${k5.geometries} (spawn ${spawn0.geometries}); textures ${k1.textures} / ${k5.textures}`, k1.geometries === k5.geometries && k5.geometries === spawn0.geometries && k1.textures === k5.textures, { k1, k5 });
  ok(`chunks flat: ${k1.chunks} / ${k5.chunks}; scene meshes less the animals' ${fixed(k1)} / ${fixed(k5)} (all meshes ${k1.meshes} / ${k5.meshes}, animals ${k1.animals} / ${k5.animals} of at most ${20})`,
    k1.chunks === 25 && k5.chunks === 25 && fixed(k1) === fixed(k5) && k5.animals <= 20 && k1.animals <= 20, { k1, k5 });
  ok(`instance buffers flat (fixed capacity, ${Object.values(capOf(k5)).reduce((a, b) => a + b, 0)} in all) and drawn = live props (km 1 ${k1.liveInstances}, km 5 ${k5.liveInstances})`,
    JSON.stringify(capOf(k1)) === JSON.stringify(capOf(k5)) && Object.values(k5.instances).every((v) => v.count === v.live && v.live <= v.capacity), { k1: k1.instances, k5: k5.instances });
  // and back to spawn: every one of the 25 chunks loaded there was unloaded and rebuilt, and is the same number for number
  for (let m = 4750; m >= 0; m -= 250) { r = await ev(String.raw`const w = walkTo(${x0 + m}); return { w };`); nudges += r.w.nudges; }
  r = await ev(String.raw`${snap} W.teleport(W.SPAWN.x, W.SPAWN.z); W.settle(); W.step(30); return { at: snap(), chunks: all25() };`);
  const again = r.chunks, back = r.at, keys = Object.keys(first);
  let hd = 0, pd = 0, nH = 0, nP = 0, trees = 0, rocks = 0; const rebuilt = [], kinds = [];
  for (const k of keys) {
    const a = first[k], b = again[k]; if (!a || !b) { kinds.push(k + ' missing'); continue; }
    if (b.gen !== a.gen && b.uuid !== a.uuid) rebuilt.push(k);
    nH += a.heights.length; for (let i = 0; i < a.heights.length; i++) hd = Math.max(hd, Math.abs(a.heights[i] - b.heights[i]));
    if (a.props.length !== b.props.length || a.props.some((p, i) => p[0] !== b.props[i][0])) { kinds.push(k); continue; }
    nP += a.props.length; trees += a.props.filter((p) => /pine|oak|acacia|jtree|cactus/.test(p[0])).length; rocks += a.props.filter((p) => p[0] === 'rock').length;
    for (let i = 0; i < a.props.length; i++) for (let j = 1; j < 5; j++) pd = Math.max(pd, Math.abs(a.props[i][j] - b.props[i][j]));
  }
  ok(`back at spawn all ${keys.length} chunks there were rebuilt (${rebuilt.length} with a new generation and a new geometry; spawn chunk ${c0}: generation ${first[c0.join()].gen} -> ${again[c0.join()]?.gen})`, rebuilt.length === keys.length && keys.length === 25, { rebuilt: rebuilt.length });
  ok(`the same terrain: ${nH} heights over the 25 chunks, largest difference ${hd} m`, nH === 25 * 289 && hd === 0 && !kinds.length, { hd, kinds });
  ok(`the same props: ${nP} placements (${trees} trees, ${rocks} rocks), largest difference ${pd} (position and scale)`, !kinds.length && nP > 500 && trees > 50 && rocks > 20 && pd === 0, { nP, trees, rocks, pd, kinds });
  ok(`back at spawn the counts match the start: geometries ${spawn0.geometries} -> ${back.geometries}, textures ${spawn0.textures} -> ${back.textures}, chunks ${back.chunks}`, back.geometries === spawn0.geometries && back.textures === spawn0.textures && back.chunks === 25, { spawn0, back });
  out.walk = { k1, k5, spawn0, back, nudges };
  console.log('  walk ' + JSON.stringify({ spawn: { g: spawn0.geometries, m: spawn0.meshes, calls: spawn0.calls, tris: spawn0.tris }, km1: { g: k1.geometries, m: k1.meshes, a: k1.animals, calls: k1.calls, tris: k1.tris, inst: k1.liveInstances }, km5: { g: k5.geometries, m: k5.meshes, a: k5.animals, calls: k5.calls, tris: k5.tris, inst: k5.liveInstances }, back: { g: back.geometries, m: back.meshes } }));
  return out;
}

// A frame's work, timed: one tick and one render, waited out on the GPU (a 1-pixel read), 150 times after 30 to warm up; the median ms.
// (The ms between requestAnimationFrame calls is also taken, for the record, but headless Chrome snaps it to 16.7 / 33.3 / 50 ms,
// so a frame that costs 32 ms or 34 ms reads 33 or 50: too coarse to compare.) The camera faces the same way (north) every time.
const FRAMES = String.raw`new Promise((done) => { const W = window.__ww, gl = W.renderer.getContext(), px = new Uint8Array(4), t = [];
  W.manual(true); W.look(0, 0.32);
  for (let i = 0; i < 180; i++) { const t0 = performance.now(); W.step(1); W.renderer.render(W.scene, W.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 30) t.push(performance.now() - t0); }
  t.sort((a, b) => a - b); const r = W.render();
  const raf = []; let last = 0, n = 0; W.manual(false);
  const f = (now) => { if (last) raf.push(now - last); last = now; if (++n < 90) requestAnimationFrame(f); else { W.manual(true); raf.sort((a, b) => a - b); done({ med: t[t.length >> 1], p90: t[Math.floor(t.length * 0.9)], raf: raf[raf.length >> 1], calls: r.calls, tris: r.tris }); } };
  requestAnimationFrame(f); })`;
async function runFrames(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const got = { spawn: [], km5: [], back: [] };
  for (let round = 0; round < 3; round++) {
    await C.open(1280, 800, false);
    const x0 = await C.ev(String.raw`(() => { ${H} W.manual(true); W.start(); W.settle(); return S().x; })()`);
    got.spawn.push(await C.ev(FRAMES));
    await C.ev(String.raw`(() => { ${H} ${WALK} W.manual(true); walkTo(${x0} + 5000); W.settle(); return true; })()`);
    got.km5.push(await C.ev(FRAMES));
    await C.ev(String.raw`(() => { ${H} ${WALK} W.manual(true); walkTo(${x0}); const z = S().z; W.teleport(${x0}, z); W.settle(); return true; })()`);
    got.back.push(await C.ev(FRAMES));
    if (!json) console.log(`  frames round ${round + 1}: spawn ${got.spawn[round].med.toFixed(2)} ms (rAF ${got.spawn[round].raf.toFixed(1)}), km 5 ${got.km5[round].med.toFixed(2)} ms (rAF ${got.km5[round].raf.toFixed(1)}), back ${got.back[round].med.toFixed(2)} ms (rAF ${got.back[round].raf.toFixed(1)})`);
  }
  const med = (k) => got[k].map((x) => x.med).sort((a, b) => a - b)[1];
  const s = med('spawn'), k = med('km5'), b = med('back');
  const sum = { spawn: +s.toFixed(2), km5: +k.toFixed(2), back: +b.toFixed(2), calls: { spawn: got.spawn[0].calls, km5: got.km5[0].calls, back: got.back[0].calls }, tris: { spawn: got.spawn[0].tris, km5: got.km5[0].tris, back: got.back[0].tris } };
  out.frames = sum;
  ok(`a frame's work flat (median of 3 runs, headless swiftshader at 1280x800): spawn ${sum.spawn} ms, km 5 ${sum.km5} ms, back at spawn ${sum.back} ms (margin ${FRAME_MARGIN * 100}%); draw calls ${sum.calls.spawn} / ${sum.calls.km5} / ${sum.calls.back}, triangles ${sum.tris.spawn} / ${sum.tris.km5} / ${sum.tris.back}`,
    k <= s * (1 + FRAME_MARGIN) && b <= s * (1 + FRAME_MARGIN), sum);
  return out;
}

// ---- biomes and where the animals live
async function runBiomes(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const ev = (body) => C.ev(String.raw`(() => { ${H} W.manual(true); W.start(); ${body} })()`);
  let r = await ev(String.raw`const near = {}, counts = {}; let n = 0;
    for (let x = -${BIOME_RADIUS}; x <= ${BIOME_RADIUS}; x += 20) for (let z = -${BIOME_RADIUS}; z <= ${BIOME_RADIUS}; z += 20) { const d = Math.hypot(x, z); if (d > ${BIOME_RADIUS}) continue;
      const b = W.biomeAt(W.SPAWN.x + x, W.SPAWN.z + z); n++; counts[b] = (counts[b] || 0) + 1; if (!(b in near) || d < near[b]) near[b] = d; }
    return { near, counts, n, spawn: W.SPAWN, spawnBiome: W.biomeAt(W.SPAWN.x, W.SPAWN.z) };`);
  const places = ['farm', 'forest', 'savanna', 'water', 'snow', 'jungle', 'desert'];
  ok(`all seven places within ${BIOME_RADIUS} m of spawn (nearest: ${Object.entries(r.near).map(([b, d]) => b + ' ' + d.toFixed(0) + ' m').join(', ')}; share of ${r.n} samples: ${Object.entries(r.counts).map(([b, c]) => b + ' ' + Math.round(c / r.n * 100) + '%').join(', ')}); spawn is on the ${r.spawnBiome}`,
    places.every((b) => r.near[b] <= BIOME_RADIUS) && r.spawnBiome === 'farm', r);
  r = await ev(String.raw`const c = W.nearestCave(W.SPAWN.x, W.SPAWN.z); return c && { d: c.d, x: c.x, z: c.z, inside: W.biomeAt(c.at(-6).x, c.at(-6).z), door: W.biomeAt(c.at(3).x, c.at(3).z) };`);
  ok(`a cave within ${CAVE_RADIUS} m of spawn (${r?.d?.toFixed(0)} m); its hall is the cave (${r?.inside}), in front of its door is not (${r?.door})`, r && r.d <= CAVE_RADIUS && r.inside === 'cave' && r.door !== 'cave', r);
  // every animal found live where it lives, and still there after 10 s of wandering. The places, and three spots of their own (W4):
  // the shallows (the crab), deep water (the whale) and caves' halls (the centipede)
  const found = {};
  for (const b of [...places, 'shallow', 'deep', 'cave']) {
    r = await ev(String.raw`const b = '${b}', A = W.ANIMALS;
      const want = (b === 'shallow' ? A.filter((a) => a.zone === 'shore') : b === 'deep' ? A.filter((a) => a.deep) : b === 'cave' ? A.filter((a) => a.cave) : A.filter((a) => a.homes.includes(b) && !a.zone && !a.deep)).map((a) => a.id), got = {};
      // spots on a 150 m grid out from spawn, nearest first (the caves: a spot in each hall)
      const spots = [];
      if (b === 'cave') { for (let k = 0; k < 8; k++) { const c = W.nearestCave(W.SPAWN.x + Math.cos(k) * k * 300, W.SPAWN.z + Math.sin(k) * k * 300); if (c) { const p = c.at(-6); spots.push({ x: p.x, z: p.z, d: k }); } } }
      else for (let x = -1200; x <= 1200; x += (b === 'shallow' ? 30 : 150)) for (let z = -1200; z <= 1200; z += (b === 'shallow' ? 30 : 150)) {
        const px = W.SPAWN.x + x, pz = W.SPAWN.z + z, bi = W.biomeAt(px, pz), g = W.heightAt(px, pz);
        const fit = b === 'shallow' ? bi === 'water' && g > -1.6 && g < 0.4 : b === 'deep' ? bi === 'water' && g < -6.2 : bi === b && (b === 'water' ? g < -3 : g > 0.8);
        if (fit) spots.push({ x: px, z: pz, d: Math.hypot(x, z) }); }
      spots.sort((p, q) => p.d - q.d);
      for (const f of spots.slice(0, 60)) { if (want.every((id) => got[id])) break;
        W.teleport(f.x, f.z); W.settle(); W.step(25);
        for (const a of W.animalsNear(90)) if (want.includes(a.type) && !got[a.type]) got[a.type] = { ...a, at: f };
        // ten seconds of wandering for those found here; they stay in their biome
        W.step(600); for (const a of W.animalsNear(1e9)) if (got[a.type] && got[a.type].key === a.key) got[a.type].after = a.biome; }
      return got;`);
    Object.assign(found, r);
  }
  const animals = await C.ev('window.__ww.ANIMALS.map((a) => ({ id: a.id, biome: a.biome, homes: a.cave ? ["cave"] : a.homes, where: a.where }))');
  for (const a of animals) {
    const f = found[a.id], at = (b) => a.homes.includes(b);
    ok(`the ${a.id} lives in ${a.where}: found at ${f ? f.x.toFixed(0) + ', ' + f.z.toFixed(0) : '-'} in the ${f?.biome} (home ${f?.home}; after 10 s: ${f?.after ?? 'out of range'})`, f && at(f.biome) && at(f.home) && (f.after == null || at(f.after)), f);
  }
  // showcase screenshots: each biome with an animal form
  for (const [b, form] of [['farm', 'horse'], ['forest', 'bear'], ['savanna', 'giraffe'], ['water', 'dolphin'], ['snow', 'polarbear'], ['jungle', 'beetle'], ['desert', 'camel']]) {
    await ev(String.raw`const f = findBiome('${b}', W.SPAWN.x, W.SPAWN.z, { depth: -5 }); W.become('human'); W.teleport(f.x, f.z); W.settle(); W.become('${form}'); W.look(0.6, 0.28); W.step(40); W.render(); return true;`);
    await sleep(1000); await C.shot(`biome-${b}-${form}`);
  }
  // the eagle high over the farm, and a wolf's night in the forest
  await ev(String.raw`W.become('human'); W.teleport(W.SPAWN.x, W.SPAWN.z); W.settle(); W.become('eagle'); W.look(2.2, 0.35); W.input({ jump: true, jumpP: true }); W.step(150); W.input({}); W.step(10); return true;`);
  await sleep(1000); await C.shot('eagle-flying');
  await ev(String.raw`const f = findBiome('forest', W.SPAWN.x, W.SPAWN.z); W.become('human'); W.teleport(f.x, f.z); W.settle(); W.become('wolf'); W.look(-0.8, 0.25); W.input({ powerP: true }); W.step(1); W.input({}); W.step(150); return true;`);
  await sleep(1000); await C.shot('wolf-night');
  // W4: a cave from outside, and from inside its hall (the human walks in)
  await ev(String.raw`const c = W.nearestCave(W.SPAWN.x, W.SPAWN.z), o = c.at(9); W.become('human'); W.teleport(o.x, o.z); W.settle(); W.look(c.inYaw, 0.2); W.step(5); W.render(); return true;`);
  await sleep(1000); await C.shot('cave-outside');
  await ev(String.raw`W.input({ y: -1 }); W.step(150); W.input({}); W.step(40); W.render(); return true;`);
  await sleep(1000); await C.shot('cave-inside');
  return out;
}

// ---- touch-only round (real time, CDP touches)
async function runTouch(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const W0 = 390, H0 = 844;
  await C.open(W0, H0, true);
  const rect = (sel) => C.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
  const st = () => C.ev('window.__ww.state()');
  await C.shot('touch-title');
  let p = await rect('#playBtn'); await C.tap(p.x, p.y); await sleep(500);
  let s = await st();
  ok(`tapping PLAY starts the game, the touch controller shows (${s.screen}, showing ${s.touch.showing})`, s.screen === 'play' && s.touch.showing && s.touch.touchMode, s);
  const btns = () => C.ev(`[...document.querySelectorAll('.tp-root .tp-btn:not(.tp-pause)')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.dataset.tp)`);
  let b = await btns();
  ok(`as the human, ${b.length} right-hand buttons (${b.join(', ')}): no power yet`, b.length === 3 && !b.includes('power'), b);
  // the stick: push up for 1.2 s
  s = await st(); const a0 = { x: s.x, z: s.z };
  await C.touch('touchStart', [[90, H0 - 150]]); for (let i = 1; i <= 6; i++) { await C.touch('touchMove', [[90, H0 - 150 - i * 10]]); await sleep(30); } await sleep(1200); await C.touch('touchEnd', []); await sleep(200);
  s = await st();
  ok(`the stick moves the guy (${Math.hypot(s.x - a0.x, s.z - a0.z).toFixed(1)} m)`, Math.hypot(s.x - a0.x, s.z - a0.z) > 3, s);
  // a drag on the right looks around
  const y0 = s.camYaw;
  await C.touch('touchStart', [[260, 300]]); for (let i = 1; i <= 8; i++) { await C.touch('touchMove', [[260 + i * 10, 300]]); await sleep(25); } await C.touch('touchEnd', []); await sleep(250);
  s = await st();
  ok(`a drag on the right turns the camera (yaw ${y0.toFixed(2)} -> ${s.camYaw.toFixed(2)})`, s.camYaw < y0 - 0.3, { y0, y1: s.camYaw });
  // jump once
  const j0 = s.jumps; p = await rect('.tp-root [data-tp="jump"]'); await C.tap(p.x, p.y); await sleep(900);
  s = await st();
  ok(`one tap on JUMP is one jump (${s.jumps - j0})`, s.jumps - j0 === 1, s);
  // change: open the wheel, pick the rabbit (met through the hook first: the setup, not the controls)
  await C.ev(`window.__ww.meet('rabbit')`); await sleep(100);
  p = await rect('.tp-root [data-tp="change"]'); await C.tap(p.x, p.y); await sleep(400);
  s = await st();
  ok(`one tap on CHANGE opens the wheel once (${s.overlay}, opened ${s.wheels})`, s.overlay === 'wheel' && s.wheels === 1, s);
  await C.shot('touch-wheel');
  const c0 = s.changes; p = await rect('.wslot[data-id="rabbit"]'); await C.tap(p.x, p.y); await sleep(600);
  s = await st();
  ok(`one tap on the rabbit in the wheel is one change (${s.changes - c0}): now ${s.form}, wheel closed`, s.changes - c0 === 1 && s.form === 'rabbit' && !s.overlay, s);
  b = await btns();
  ok(`as an animal, ${b.length} right-hand buttons (${b.join(', ')}): 4 or fewer`, b.length <= 4 && b.includes('power'), b);
  // power once
  const pw0 = s.powers; p = await rect('.tp-root [data-tp="power"]'); await C.tap(p.x, p.y); await sleep(1200);
  s = await st();
  ok(`one tap on the power (LONG HOP) is one power (${s.powers - pw0})`, s.powers - pw0 === 1, s);
  // view: first person and back
  const v0 = s.views; p = await rect('.tp-root [data-tp="cam"]'); await C.tap(p.x, p.y); await sleep(300);
  s = await st(); const fp1 = s.fp;
  await C.shot('touch-first-person');
  await C.tap(p.x, p.y); await sleep(300); s = await st();
  ok(`VIEW toggles first person once per tap (${s.views - v0} taps: ${fp1} then ${s.fp})`, s.views - v0 === 2 && fp1 === true && s.fp === false, s);
  // the pause menu: open, the book, close, pause again, play
  p = await rect('.tp-root [data-tp="pause"]'); await C.tap(p.x, p.y); await sleep(300); s = await st();
  ok(`the pause button opens the pause menu once (${s.overlay}, ${s.pauses})`, s.overlay === 'pause' && s.pauses === 1, s);
  await C.shot('touch-pause');
  p = await rect('#pBookBtn'); await C.tap(p.x, p.y); await sleep(300); s = await st();
  ok(`ANIMAL BOOK in the pause menu opens the book (${s.overlay}, ${s.books})`, s.overlay === 'book' && s.books === 1, s);
  await C.shot('touch-book');
  p = await rect('#bookX'); await C.tap(p.x, p.y); await sleep(300); s = await st();
  ok(`the book's close button goes back to play (${s.overlay})`, s.overlay === null && s.touch.showing, s);
  p = await rect('.tp-root [data-tp="pause"]'); await C.tap(p.x, p.y); await sleep(300);
  p = await rect('#resumeBtn'); await C.tap(p.x, p.y); await sleep(300); s = await st();
  ok(`PLAY in the pause menu resumes (${s.overlay}, paused ${s.pauses} times)`, s.overlay === null && s.pauses === 2 && s.touch.showing, s);
  await C.shot('touch-play');
  return out;
}

// ---- anatomy: necks meet heads, tails come out of the back end and stay on, tips stay on their tails (the boys' playtest)
const ANAT_T = 0.03;   // "touching": within 3 cm
const HANG = ['horse', 'cow', 'elephant', 'giraffe', 'lion', 'camel', 'rhino'];   // #315: the rhino's short tail hangs too   // Dad's mix (hand-back 2): long tails that hang (W4: a camel's too)
const NO_TAIL = ['bear', 'crab', 'octopus', 'beetle', 'centipede'];      // (W4: a crab, an octopus, a beetle and a centipede have none)
const OFF_GROUND = ['eagle', 'fish', 'dolphin', 'shark', 'whale'];      // fly or swim: no feet to stand on
function checkAnatomy(a) {
  const T = ANAT_T, bad = [];
  const inBox = (p, b) => p[0] >= b.min[0] - T && p[0] <= b.max[0] + T && p[1] >= b.min[1] - T && p[1] <= b.max[1] + T && p[2] >= b.min[2] - T && p[2] <= b.max[2] + T;
  const bodies = a.parts.filter((q) => q.role === 'body'), heads = a.parts.filter((q) => q.role === 'head');
  if (bodies.length !== 1) return { bad: ['body: ' + bodies.length + ' boxes'], tails: 0, necks: 0, tips: 0 };
  const B = bodies[0], bc = B.min.map((v, i) => (v + B.max[i]) / 2), f = (p) => p.map((v) => +v.toFixed(2));
  let tails = 0, necks = 0, tips = 0, lastTail = null;
  for (const q of a.parts) {
    if (q.role === 'neck') {
      necks++; const [lo, hi] = q.ends[0][1] < q.ends[1][1] ? q.ends : [q.ends[1], q.ends[0]];
      if (!inBox(lo, B)) bad.push(`neck's low end ${f(lo)} is not in the body`);
      if (!heads.some((h) => inBox(hi, h))) bad.push(`neck's top end ${f(hi)} does not meet the head`);
    } else if (q.role === 'tail') {
      tails++; const d = (p) => Math.hypot(p[0] - bc[0], p[1] - bc[1], p[2] - bc[2]);
      const [near, far] = q.swing ? q.ends : d(q.ends[0]) <= d(q.ends[1]) ? q.ends : [q.ends[1], q.ends[0]];
      if (!inBox(near, B)) bad.push(`tail's near end ${f(near)} is not on the body`);
      if (!(far[2] < B.min[2])) bad.push(`tail's far end ${f(far)} is not behind the body (back at z ${B.min[2].toFixed(2)})`);
      if (far[1] < a.at[1] - 1e-6) bad.push(`tail's far end ${f(far)} is below the feet`);
      if (HANG.includes(a.id)) {   // Dad's mix: these long tails hang from the top of the rump, down and a little back (not tucked into the legs)
        if (!(far[1] < near[1])) bad.push(`tail should hang down (near end y ${near[1].toFixed(2)}, far end y ${far[1].toFixed(2)})`);
        if (!(far[2] < near[2] - 0.1)) bad.push(`hanging tail is tucked in, not back from vertical (near z ${near[2].toFixed(2)}, far z ${far[2].toFixed(2)})`);
        if (!(near[1] >= B.max[1] - 0.15)) bad.push(`hanging tail doesn't start at the top of the rump (y ${near[1].toFixed(2)}, back at ${B.max[1].toFixed(2)})`);
      } else if (far[1] < near[1] - 1e-6) bad.push(`tail droops instead of rising (near end y ${near[1].toFixed(2)}, far end y ${far[1].toFixed(2)})`);
      lastTail = { far };
    } else if (q.role === 'tip') {
      tips++; const c = q.min.map((v, i) => (v + q.max[i]) / 2);
      const gap = lastTail ? Math.hypot(c[0] - lastTail.far[0], c[1] - lastTail.far[1], c[2] - lastTail.far[2]) : Infinity;
      if (gap > q.size * 0.6 + T) bad.push(`tip at ${f(c)} is ${gap.toFixed(2)} m off its tail's end`);
    }
  }
  if (!NO_TAIL.includes(a.id) && !tails) bad.push('no tail');
  // W4: feet on the ground (the whole model, limbs too: its lowest point within 3 cm of where it stands)
  if (!OFF_GROUND.includes(a.id) && Math.abs(a.low - a.at[1]) > T) bad.push(`its lowest point is ${(a.low - a.at[1]).toFixed(3)} m from the ground`);
  return { bad, tails, necks, tips };
}
async function runAnatomy(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const all = await C.ev(`window.__ww.ANIMALS.map((a) => { const W = window.__ww, o = W.anatomy(a.id), m = W.makeModel(a.id); m.position.set(...o.at); m.updateMatrixWorld(true); o.low = new W.THREE.Box3().setFromObject(m).min.y; return o; })`);
  const res = all.map((a) => ({ id: a.id, ...checkAnatomy(a) })), broken = res.filter((r) => r.bad.length);
  for (const r of res) ok(`${r.id}: ${r.necks ? r.necks + ' neck meets the head, ' : ''}${r.tails ? r.tails + ' tail on the body and behind it' : 'no tail (a ' + r.id + ')'}${r.tips ? ', ' + r.tips + ' tip on its tail' : ''}${OFF_GROUND.includes(r.id) ? '' : '; feet on the ground'}`, !r.bad.length, r.bad);
  ok(`anatomy: ${res.length - broken.length}/${N_ANIMALS} animals pass${broken.length ? ' (broken: ' + broken.map((r) => r.id).join(', ') + ')' : ''}`, res.length === N_ANIMALS && !broken.length, broken.map((r) => r.id));
  if (shots) {
    // a contact sheet: each animal from the side and from the play camera behind it (3 animals = 6 views a row)
    const url = await C.ev(String.raw`(() => { const W = window.__ww, T = W.THREE, R = W.renderer, S = 200, cols = 6, ids = W.ANIMALS.map((a) => a.id), rows = Math.ceil(ids.length * 2 / cols);
      const sc = new T.Scene(); sc.background = new T.Color(0x8fd3ff); sc.add(new T.HemisphereLight(0xffffff, 0x6a8f4a, 1.2)); const dl = new T.DirectionalLight(0xfff2d6, 1.4); dl.position.set(3, 6, 2); sc.add(dl);
      const ground = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: 0x8ad25a })); sc.add(ground);
      const cam = new T.PerspectiveCamera(40, 1, 0.05, 200), rt = new T.WebGLRenderTarget(S, S), buf = new Uint8Array(S * S * 4);
      const cv = document.createElement('canvas'); cv.width = cols * S; cv.height = rows * S; const cx = cv.getContext('2d'), img = cx.createImageData(S, S);
      const toS = (v) => Math.round(255 * ((v /= 255) <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
      cx.font = 'bold 14px sans-serif'; let k = 0;
      for (const id of ids) {
        const m = W.makeModel(id); sc.add(m); const F = W.FORMS[id]; const box = new T.Box3().setFromObject(m), c = box.getCenter(new T.Vector3()), sz = box.getSize(new T.Vector3()), r = Math.max(sz.x, sz.y, sz.z);
        for (const view of ['side', 'behind']) {
          if (view === 'side') { cam.position.set(c.x + r * 1.9, c.y + r * 0.15, c.z); cam.lookAt(c); }
          else { const L = new T.Vector3(0, F.camH * 0.62, 0); cam.position.set(0, L.y + Math.sin(0.32) * F.camD, -Math.cos(0.32) * F.camD); cam.lookAt(L); }
          R.setRenderTarget(rt); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, S, S, buf);
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = ((S - 1 - y) * S + x) * 4, d = (y * S + x) * 4; img.data[d] = toS(buf[s]); img.data[d + 1] = toS(buf[s + 1]); img.data[d + 2] = toS(buf[s + 2]); img.data[d + 3] = 255; }
          const px = (k % cols) * S, py = Math.floor(k / cols) * S; cx.putImageData(img, px, py); cx.fillStyle = '#183153'; cx.fillText(id + ' - ' + view, px + 6, py + 18); k++;
        }
        sc.remove(m);
      }
      R.setRenderTarget(null); rt.dispose(); return cv.toDataURL('image/png'); })()`);
    fs.writeFileSync(path.join(shots, 'animals-side-behind.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  return out;
}

// ---- W4 (#166): the eleven new powers, desert sand, and a cave walked into
async function runW4(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const ev = (body) => C.ev(String.raw`(() => { ${H} W.manual(true); W.start(); ${body} })()`);
  // a run of stick-forward along +x: metres in 1 s (power pressed at the start if asked)
  const GO = String.raw`const go = (run, form, power, n = 60) => { W.become('human'); W.teleport(run.x, run.z); W.become(form); W.look(Math.PI / 2, 0.3); W.step(3); const x0 = S().x;
      W.input({ y: -1, powerP: !!power }); W.step(n); const s = S(); W.input({}); return +(s.x - x0).toFixed(2); };`;
  // ---- the crab scuttles (fast, sideways), the camel trots on and on; desert sand slows the others but not them
  let r = await ev(String.raw`${GO} const run = openRun('farm', 80) || openRun(null, 80); if (!run) return { run: null };
    const o = { run, human: go(run, 'human'), crab: go(run, 'crab'), scuttle: go(run, 'crab', true), camel: go(run, 'camel'), haul: go(run, 'camel', true) };
    W.become('crab'); W.input({ y: -1 }); W.step(20); o.side = +Math.abs(Math.atan2(Math.sin(W.P.model.rotation.y - W.P.yaw), Math.cos(W.P.model.rotation.y - W.P.yaw))).toFixed(3); W.input({});
    go(run, 'camel', true); for (let i = 0; i < 25; i++) { W.teleport(run.x, run.z); W.input({ y: -1 }); W.step(60); } o.haulAt25 = S().speed; o.haulLeft = S().haul; W.input({});
    const sand = openRun('desert', 40);
    if (sand) o.sand = { human: go(sand, 'human'), camel: go(sand, 'camel'), snake: go(sand, 'snake'), horse: go(sand, 'horse') };
    o.farmSnake = go(run, 'snake'); o.farmHorse = go(run, 'horse');
    W.become('human'); return o;`);
  ok(`the crab scuttles: ${r.scuttle} m in 1 s (its walk ${r.crab} m), facing sideways as it goes (${r.side} rad off its way)`, r.run && r.scuttle > r.crab * 2.2 && Math.abs(r.side - Math.PI / 2) < 0.01, r);
  ok(`the camel's long haul: ${r.haul} m in 1 s (its walk ${r.camel} m), still ${r.haulAt25?.toFixed(1)} m/s at 25 s`, r.run && r.haul > r.camel * 1.6 && r.haulAt25 > 10.5, r);
  ok(`desert sand slows the human (${r.sand?.human} m in 1 s; ${r.human} m on the farm) and the horse (${r.sand?.horse} m; ${r.farmHorse} m), not the camel (${r.sand?.camel} m; ${r.camel} m) or the snake (${r.sand?.snake} m; ${r.farmSnake} m)`,
    r.sand && r.sand.human < r.human * 0.8 && r.sand.horse < r.farmHorse * 0.8 && Math.abs(r.sand.camel - r.camel) < 0.3 && Math.abs(r.sand.snake - r.farmSnake) < 0.3, r);
  // ---- the crab's pinch and the polar bear's ice smash: small things in front; snow drifts only for the polar bear
  r = await ev(String.raw`const standBy = (b, want, other) => { for (let t = 0; t < 40; t++) { const f = findBiome(b, W.SPAWN.x + t * 97, W.SPAWN.z - t * 61); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      for (const p of W.propsNear(16).filter(want)) { const sx = p.x - 2, sz = p.z; if (W.heightAt(sx, sz) < 1) continue; W.teleport(sx, sz); W.face(Math.PI / 2); const near = W.propsNear(8);
        if (!other || near.some(other)) return { x: sx, z: sz }; } } return null; };
    const o = {};
    const a = standBy('forest', (p) => p.knock && !p.big && !p.fallen && p.t !== 'bush' && p.t !== 'drift');
    if (a) { W.become('crab'); W.face(Math.PI / 2); W.step(2); W.input({ powerP: true }); W.step(1); W.input({}); o.crab = S().lastSmash; }
    const b = standBy('snow', (p) => p.t === 'drift' && !p.fallen, (q) => q.t !== 'drift' && q.knock && !q.big && !q.fallen && q.dot > 0.5 && q.d < 5.5);
    if (b) { W.become('bear'); W.face(Math.PI / 2); W.step(2); W.input({ powerP: true }); W.step(1); W.input({}); o.bearOnDrift = W.propsNear(3).filter((p) => p.t === 'drift' && p.fallen).length;
      const down0 = W.propsNear(6.5).filter((p) => p.t !== 'drift' && p.fallen).length;
      W.become('human'); W.become('polarbear'); W.face(Math.PI / 2); W.step(2); W.input({ powerP: true }); W.step(1); W.input({}); o.polar = S().lastSmash; const near = W.propsNear(6.5);
      o.drifts = near.filter((p) => p.t === 'drift' && p.fallen).length; o.others = near.filter((p) => p.t !== 'drift' && p.fallen).length - down0; }
    W.become('human'); return o;`);
  ok(`the crab's pinch knocks over ${r.crab?.count} small thing just in front (out to ${r.crab?.maxD} m)`, r.crab && r.crab.count > 0 && r.crab.maxD <= 3 && r.crab.back === 0, r);
  ok(`the polar bear smashes snow drifts in front (${r.drifts}), nothing else (${r.others} rocks or trees); the bear's smash leaves a drift alone (${r.bearOnDrift} fell)`, r.polar && r.drifts > 0 && r.others === 0 && r.bearOnDrift === 0 && r.polar.ice, r);
  // ---- #315: the rhino's charge, like the horse's gallop: fast and long, on and off with the power button
  r = await ev(String.raw`${GO} const run = openRun('savanna', 80) || openRun(null, 80); if (!run) return { run: null };
    const o = { run, human: go(run, 'human'), horse: go(run, 'horse', true), rhino: go(run, 'rhino'), charge: go(run, 'rhino', true) };
    go(run, 'rhino', true); for (let i = 0; i < 7; i++) { W.teleport(run.x, run.z); W.input({ y: -1 }); W.step(60); } o.at8 = S().speed; o.left8 = S().charge;
    for (let i = 0; i < 3; i++) { W.teleport(run.x, run.z); W.input({ y: -1 }); W.step(60); } o.at11 = S().speed; o.left11 = S().charge; W.input({});
    go(run, 'rhino', true); W.step(30); W.input({ powerP: true }); W.step(1); W.input({}); o.offAgain = S().charge;
    W.become('human'); return o;`);
  ok(`the rhino charges: ${r.charge} m in 1 s (its walk ${r.rhino} m, the human ${r.human} m, the galloping horse ${r.horse} m)`, r.run && r.charge > r.rhino * 1.8 && r.charge > 12 && r.charge < r.horse, r);
  ok(`the charge is long like the gallop: still ${r.at8?.toFixed(1)} m/s at 8 s (${r.left8?.toFixed(1)} s left), back to a walk by 11 s (${r.at11?.toFixed(1)} m/s, ${r.left11} s left); the button turns it off too (${r.offAgain})`,
    r.at8 > 12.5 && r.left8 > 1 && r.at11 < 7 && r.left11 === 0 && r.offAgain === 0, r);
  // ---- #315: the ram: a lane 6 m long straight at one thing (+x), nothing else solid in it. A walking rhino is stopped by a small rock
  // or tree; a charging one knocks it over and runs on at full speed. A big one (or hay, a barn) it can't knock over: it glances off
  // and gets past instead of sticking
  r = await ev(String.raw`const COLS = (q) => q.col > 0 && !q.fallen;
    const lane = (biomes, want) => { for (const b of biomes) for (let t = 0; t < 40; t++) { const f = findBiome(b, W.SPAWN.x + t * 97, W.SPAWN.z - t * 61); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      for (const p of W.propsNear(30).filter(want)) { const sx = p.x - 6, sz = p.z; let dry = true; for (let d = -1; d <= 16 && dry; d += 1) for (const dz of [-3, 0, 3]) if (W.heightAt(sx + d, sz + dz) < 0.8 || W.inRock(sx + d, sz + dz, 1)) dry = false;
        if (!dry) continue; W.teleport(sx, sz); W.settle();
        const others = W.propsNear(26).filter((q) => COLS(q) && !(q.x === p.x && q.z === p.z) && q.x > sx - 2 && q.x < p.x + 12 && Math.abs(q.z - sz) < q.col + 3.5);
        if (!others.length) return { x: sx, z: sz, px: p.x, pz: p.z, t: p.t, big: p.big }; } } return null; };
    const at = (L) => W.propsNear(30).find((q) => q.x === L.px && q.z === L.pz);
    const runAt = (L, power, n, stick = 1) => { W.become('human'); W.teleport(L.x, L.z); W.become('rhino'); W.face(Math.PI / 2); W.step(3); const rams0 = S().rams;
      W.input({ y: -stick, powerP: !!power }); let minSpeed = 99, maxSpeed = 0, minStep = 99, maxOff = 0, px = S().x;
      for (let i = 0; i < n; i++) { W.step(1); const q = S(); maxSpeed = Math.max(maxSpeed, q.speed); if (i > 10) { minSpeed = Math.min(minSpeed, q.speed); minStep = Math.min(minStep, q.x - px); } maxOff = Math.max(maxOff, Math.abs(q.z - L.z)); px = q.x; } const s = S(); W.input({});
      return { minStep: +minStep.toFixed(3), maxOff: +maxOff.toFixed(3), past: +(s.x - L.px).toFixed(2), off: +(s.z - L.pz).toFixed(2), speed: +s.speed.toFixed(2), minSpeed: +minSpeed.toFixed(2), maxSpeed: +maxSpeed.toFixed(2), rams: s.rams - rams0, lastRam: s.lastRam, fallen: at(L).fallen }; };
    const o = {};
    const a = lane(['savanna', 'forest', 'farm'], (p) => p.knock && !p.big && !p.fallen && p.col > 0 && p.t !== 'drift');
    if (a) { o.small = a; o.walk = runAt(a, false, 150); o.ram = runAt(a, true, 60); }
    const b = lane(['forest', 'savanna', 'farm'], (p) => p.col > 0.8 && !p.fallen && p.big && p.knock && p.t !== 'drift') || lane(['farm'], (p) => p.t === 'hay' && !p.fallen);
    if (b) { o.bigOne = b; o.walkBig = runAt(b, false, 150); o.glance = runAt(b, true, 90); o.soft = runAt(b, true, 150, 0.4); }
    W.become('human'); return o;`);
  // #319: the ram is clean: the tick it knocks the thing over, it's neither pushed back off it nor sent glancing sideways (the
  // continue after a ram in tickPlayer): every tick it goes the full 13 m/s along the lane, never off it
  ok(`the ram doesn't stop or turn the rhino: through the ram every tick moves it ${r.ram?.minStep} m or more along the lane (13 m/s is ${(13 / 60).toFixed(3)} a tick) and it's never more than ${r.ram?.maxOff} m off the lane`,
    r.small && r.ram.minStep > 0.9 * 13 / 60 && r.ram.maxOff < 0.05, r);
  ok(`a walking rhino is stopped by a small ${r.small?.t} (${r.walk?.past} m short of its middle after 2.5 s; it stays up: ${!r.walk?.fallen})`, r.small && r.walk.past < 0 && !r.walk.fallen && r.walk.rams === 0, r);
  ok(`a charging rhino rams it: the ${r.small?.t} falls over (${r.ram?.fallen}, ${r.ram?.rams} ram${r.ram?.rams === 1 ? '' : 's'}: ${JSON.stringify(r.ram?.lastRam)}), and it runs on ${r.ram?.past} m past it, never slowing below ${r.ram?.minSpeed} m/s`,
    r.small && r.ram.fallen && r.ram.rams >= 1 && r.ram.lastRam?.t === r.small.t && r.ram.past > 3 && r.ram.minSpeed > 12.5, r);
  ok(`a ${r.bigOne?.big ? 'big ' : ''}${r.bigOne?.t} stops a walking rhino (${r.walkBig?.past} m short) and a charging one can't knock it over (still up: ${!r.glance?.fallen}): it glances off and gets ${r.glance?.past} m past it (${r.glance?.off} m to the side), not stuck, never faster than the charge (${r.glance?.maxSpeed} m/s at most; the ram ${r.ram?.maxSpeed})`,
    r.bigOne && r.walkBig.past < 0 && !r.glance.fallen && r.glance.rams === 0 && r.glance.past > 2 && !r.walkBig.fallen && r.glance.maxSpeed <= 13.3 && r.ram?.maxSpeed <= 13.3, r);
  ok(`with the stick pushed only 0.4 of the way the charging rhino goes ${r.soft?.minSpeed}-${r.soft?.maxSpeed} m/s and glances off the ${r.bigOne?.t} at that speed too, not at the full 13 (${r.soft?.past} m past it)`,
    r.bigOne && r.soft.maxSpeed <= 0.4 * 13 + 0.3 && r.soft.past > 0 && !r.soft.fallen, r);
  // ---- #315, Daniel's picks (2026-12-08). B: the ram is front only: a still rhino with Charge on leaves a bush beside it and one
  // behind it standing; facing it and charging knocks it over. A: the charge also knocks over fences (found by the nearest point on
  // the rail: run at its middle or near one end), and knocks an animal aside onto its side, then it gets up and runs off; the rhino
  // keeps its speed through both. A walking rhino does none of it
  r = await ev(String.raw`const o = {}, clear = (x, z, ux, uz, len) => { for (let d = -2; d <= len; d += 1) for (const l of [-2, 0, 2]) { const px = x + ux * d - uz * l, pz = z + uz * d + ux * l; if (W.heightAt(px, pz) < 0.8 || W.inRock(px, pz, 1)) return false; }
      return !W.propsNear(len + 6).some((q) => q.col > 0 && !q.fallen && Math.abs((q.x - x) * -uz + (q.z - z) * ux) < q.col + 2.5 && (q.x - x) * ux + (q.z - z) * uz > -2 && (q.x - x) * ux + (q.z - z) * uz < len); };
    const find = (biomes, want) => { for (const b of biomes) for (let t = 0; t < 30; t++) { const f = findBiome(b, W.SPAWN.x + t * 131, W.SPAWN.z - t * 89); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      for (const p of W.propsNear(30).filter(want)) { const got = p.t === 'fence' ? p : clear(p.x - 6, p.z, 1, 0, 14) ? p : null; if (got) return got; } } return null; };
    const at = (p) => W.propsNear(40).find((q) => q.x === p.x && q.z === p.z);
    const bush = find(['farm', 'forest', 'savanna'], (p) => p.t === 'bush' && !p.fallen);
    if (bush) { o.bush = { x: bush.x, z: bush.z };
      const still = (x, z) => { W.become('human'); W.teleport(x, z); W.become('rhino'); W.face(Math.PI / 2); W.step(3); W.input({ powerP: true }); W.step(1); W.input({}); W.step(40); return { charge: +S().charge.toFixed(1), fallen: at(bush).fallen }; };
      o.beside = still(bush.x, bush.z - 1.2); o.behind = still(bush.x + 1.2, bush.z);
      W.become('human'); W.teleport(bush.x - 6, bush.z); W.become('rhino'); W.face(Math.PI / 2); W.step(3); W.input({ y: -1, powerP: true }); W.step(50); W.input({}); o.front = { fallen: at(bush).fallen, lastRam: S().lastRam }; }
    // fences: a fence's rail runs along (cos ry, -sin ry); run across it (along its normal) at its middle, then 1.7 m from its middle
    const fence = find(['farm'], (p) => p.t === 'fence' && !p.fallen);
    if (fence) { const c = Math.cos(fence.ry), s = Math.sin(fence.ry); o.fence = { x: fence.x, z: fence.z, ry: fence.ry }; o.fences = [];
      for (const [along, power] of [[0, false], [0, true], [1.7, true], [-1.7, true]]) {
        // a fresh fence each time: a different one along the same line
        W.become('human'); W.teleport(fence.x, fence.z); W.settle();
        const line = W.propsNear(60).filter((q) => q.t === 'fence' && !q.fallen && Math.abs(q.ry - fence.ry) < 0.01 && Math.abs((q.x - fence.x) * s + (q.z - fence.z) * c) < 0.1);
        const f2 = line.find((q) => { const bx = q.x + c * along - s * 6, bz = q.z - s * along - c * 6; return clear(bx, bz, s, c, 10); });
        if (!f2) { o.fences.push({ along, power, none: true }); continue; }
        const bx = f2.x + c * along - s * 6, bz = f2.z - s * along - c * 6;
        W.become('human'); W.teleport(bx, bz); W.become('rhino'); W.face(Math.atan2(s, c)); W.step(3); const rams0 = S().rams;
        W.input({ y: -1, powerP: power }); let minSpeed = 99; for (let i = 0; i < 70; i++) { W.step(1); if (i > 10) minSpeed = Math.min(minSpeed, S().speed); } W.input({});
        const e = S(); o.fences.push({ along, power, fallen: at(f2).fallen, past: +((e.x - f2.x) * s + (e.z - f2.z) * c).toFixed(2), minSpeed: +minSpeed.toFixed(2), rams: e.rams - rams0, what: e.lastRam?.what }); } }
    // an animal: a cow, pig or horse (they wander, so it's held grazing for the run); the rhino starts 6 m from it, facing it
    let an = null;
    for (let t = 0; t < 30 && !an; t++) { const f = findBiome('farm', W.SPAWN.x - t * 97, W.SPAWN.z + t * 67); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      for (const a of W.animalsNear(40).filter((q) => ['cow', 'pig', 'horse'].includes(q.type))) if (clear(a.x - 6, a.z, 1, 0, 14)) { an = a; break; } }
    if (an) { o.animal = an.type;
      const runAt = (power) => { const a = W.liveAnimal(an.key); a.x = an.x; a.z = an.z; a.mode = 'graze'; a.t = 99; a.scare = 0; a.knock = 0; const k0 = a.knocks || 0;
        W.become('human'); W.teleport(an.x - 6, an.z); W.become('rhino'); W.face(Math.PI / 2); W.step(3); a.x = an.x; a.z = an.z;
        W.input({ y: -1, powerP: power }); let minSpeed = 99, maxRoll = 0, knockAt = null; for (let i = 0; i < 60; i++) { W.step(1); const s = S(), q = W.animalsNear(30).find((z) => z.key === an.key);
          if (i > 10) minSpeed = Math.min(minSpeed, s.speed); if (q) { maxRoll = Math.max(maxRoll, Math.abs(q.roll)); if (q.knock > 0 && !knockAt) knockAt = { x: s.x, ax: q.x, az: q.z }; } }
        W.input({}); const q = W.animalsNear(40).find((z) => z.key === an.key), e = S(); W.step(60); const later = W.animalsNear(60).find((z) => z.key === an.key);
        return { knocks: (W.liveAnimal(an.key)?.knocks || 0) - k0, moved: q ? +Math.hypot(q.x - an.x, q.z - an.z).toFixed(2) : null, maxRoll: +maxRoll.toFixed(2), minSpeed: +minSpeed.toFixed(2), past: +(e.x - an.x).toFixed(2), what: e.lastRam?.what, t: e.lastRam?.t,
          later: later ? { knock: later.knock, roll: later.roll, scare: +later.scare.toFixed(1) } : null }; };
      o.walk = runAt(false); o.ram = runAt(true); }
    W.become('human'); return o;`);
  ok(`front only: a still rhino with Charge on (${r.beside?.charge} s left) leaves a bush beside it standing (${!r.beside?.fallen}) and one behind it standing (${!r.behind?.fallen}); facing it and charging knocks it over (${r.front?.fallen}, ${r.front?.lastRam?.t})`,
    r.bush && r.beside.charge > 0 && !r.beside.fallen && !r.behind.fallen && r.front.fallen && r.front.lastRam?.t === 'bush', r);
  const fw = r.fences || [], fWalk = fw[0], fRam = fw.slice(1);
  ok(`a fence: a walking rhino passes it and it stays up (${fWalk && !fWalk.fallen}); a charging one knocks it flat (at its middle and 1.7 m either side of it: ${fRam.map((q) => q.fallen).join(', ')}, ${fRam.map((q) => q.what).join(', ')}) and runs on ${fRam.map((q) => q.past).join(', ')} m past it, never below ${Math.min(...fRam.map((q) => q.minSpeed ?? 0))} m/s`,
    r.fence && fw.length === 4 && !fWalk.none && !fWalk.fallen && fWalk.rams === 0 && fRam.every((q) => !q.none && q.fallen && q.rams >= 1 && q.what === 'fence' && q.past > 3 && q.minSpeed > 12.5), r);
  ok(`an animal: a walking rhino goes through a ${r.animal} without knocking it (${r.walk?.knocks} knocks); a charging one knocks it aside (${r.ram?.knocks} knock, ${r.ram?.what} ${r.ram?.t}): it's thrown ${r.ram?.moved} m and rolls onto its side (${r.ram?.maxRoll} rad), the rhino runs on ${r.ram?.past} m past at ${r.ram?.minSpeed} m/s or more; a second later it's up again (roll ${r.ram?.later?.roll}) and running off (scared ${r.ram?.later?.scare} s)`,
    r.animal && r.walk.knocks === 0 && r.ram.knocks === 1 && r.ram.what === 'animal' && r.ram.t === r.animal && r.ram.moved > 1 && r.ram.maxRoll > 1.2 && r.ram.past > 3 && r.ram.minSpeed > 12.5 && r.ram.later && r.ram.later.knock === 0 && r.ram.later.roll === 0 && r.ram.later.scare > 0, r);
  // ---- #315: a wedge: two things it can't knock over close together (a gap from a little to a bit over a rhino wide). Charging at the gap
  // from either side, head-on or slanted, steering straight or to either side, it glances at most once a tick: no flip-flopping between
  // two spots, no yaw swinging back and forth; it gets through, stops, or steers off, and never goes faster than a galloping horse does
  // at the same gaps (squeezing through a gap narrower than itself, two push-outs in one tick lurch every animal on main; not the glance)
  r = await ev(String.raw`const HARD = (q) => q.col > 0 && !q.fallen && (!q.knock || q.big || q.t === 'drift'), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const pairs = [], seen = new Set();
    for (const bi of ['forest', 'snow', 'savanna', 'farm']) for (let t = 0; t < 30 && pairs.length < 6; t++) { const f = findBiome(bi, W.SPAWN.x + t * 83, W.SPAWN.z + t * 59); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      const hard = W.propsNear(30).filter(HARD);
      for (let i = 0; i < hard.length && pairs.length < 6; i++) for (let j = i + 1; j < hard.length && pairs.length < 6; j++) { const a = hard[i], b = hard[j], dd = Math.hypot(b.x - a.x, b.z - a.z), gap = dd - a.col - b.col;
        if (gap < 0.2 || gap > 2.5) continue; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, key = mx.toFixed(1) + ',' + mz.toFixed(1); if (seen.has(key)) continue;
        if (hard.some((q) => q !== a && q !== b && Math.hypot(q.x - mx, q.z - mz) < q.col + 5)) continue;
        const ux = (b.x - a.x) / dd, uz = (b.z - a.z) / dd; let dry = true;
        for (let s = -9; s <= 9 && dry; s += 1) for (const l of [-2, 0, 2]) { const x = mx - uz * s + ux * l, z = mz + ux * s + uz * l; if (W.heightAt(x, z) < 0.8 || W.inRock(x, z, 1)) dry = false; }
        if (!dry) continue; seen.add(key); pairs.push({ t: a.t + '-' + b.t, gap: +gap.toFixed(2), mx, mz, ux, uz }); } }
    const wedge = (form) => { let runs = 0, worstFlips = 0, worstYaw = 0, maxSpeed = 0, through = 0, stopped = 0, neither = [], worst = null;
    for (const P2 of pairs) for (const side of [1, -1]) for (const ang of [-0.4, 0, 0.4]) for (const lat of [-0.5, 0.5]) for (const sx of [0, 0.5, -0.5, 1, -1]) {
      const nx0 = -P2.uz * side, nz0 = P2.ux * side, ca = Math.cos(ang), sa = Math.sin(ang), dx = nx0 * ca - nz0 * sa, dz = nx0 * sa + nz0 * ca;
      const x0 = P2.mx - dx * 7 + P2.ux * lat, z0 = P2.mz - dz * 7 + P2.uz * lat;
      W.become('human'); W.teleport(x0, z0); W.become(form); W.face(Math.atan2(dx, dz)); W.step(3);
      W.input({ y: -1, x: sx, powerP: true }); W.step(1); W.input({ y: -1, x: sx }); const tr = [];
      for (let i = 0; i < 70; i++) { W.step(1); const s = S(); tr.push([s.x, s.z, s.yaw]); maxSpeed = Math.max(maxSpeed, s.speed); }
      W.input({}); runs++;
      let flips = 0, yawFlips = 0;
      for (let i = 2; i < tr.length; i++) { const ax = tr[i - 1][0] - tr[i - 2][0], az = tr[i - 1][1] - tr[i - 2][1], bx = tr[i][0] - tr[i - 1][0], bz = tr[i][1] - tr[i - 1][1];
        if (Math.hypot(ax, az) > 0.03 && Math.hypot(bx, bz) > 0.03 && ax * bx + az * bz < 0) flips++;
        const y1 = wrap(tr[i - 1][2] - tr[i - 2][2]), y2 = wrap(tr[i][2] - tr[i - 1][2]); if (Math.abs(y1) > 0.08 && Math.abs(y2) > 0.08 && y1 * y2 < 0) yawFlips++; }
      const e = tr[tr.length - 1], e20 = tr[tr.length - 21], ahead = (e[0] - P2.mx) * dx + (e[1] - P2.mz) * dz, still = Math.hypot(e[0] - e20[0], e[1] - e20[1]);
      if (ahead > 1.5) through++; else if (still < 0.3 || Math.hypot(e[0] - P2.mx, e[1] - P2.mz) > 2.5) stopped++; else neither.push({ t: P2.t, side, ang, lat, sx, ahead: +ahead.toFixed(2), still: +still.toFixed(2) });
      if (flips > worstFlips || yawFlips > worstYaw) worst = { t: P2.t, gap: P2.gap, side, ang, lat, sx, flips, yawFlips };
      worstFlips = Math.max(worstFlips, flips); worstYaw = Math.max(worstYaw, yawFlips); }
    return { runs, worstFlips, worstYaw, maxSpeed: +maxSpeed.toFixed(2), through, stopped, neither: neither.slice(0, 5), nNeither: neither.length, worst }; };
    const o = { pairs: pairs.map((q) => q.t + ' ' + q.gap + ' m'), ...wedge('rhino'), horse: wedge('horse') }; W.become('human'); return o;`);
  ok(`a charging rhino at a wedge (${r.pairs?.length} pairs: ${r.pairs?.join(', ')}; ${r.runs} runs) doesn't shake between them: at most ${r.worstFlips} back-and-forth moves and ${r.worstYaw} yaw swings in a run; ${r.through} got through, ${r.stopped} stopped or steered off, ${r.nNeither} neither; ${r.maxSpeed} m/s at most (a galloping horse at the same gaps: ${r.horse?.maxSpeed}, ${r.horse?.worstFlips} back-and-forth)`,
    r.pairs?.length >= 3 && r.worstFlips <= 2 && r.worstYaw <= 2 && r.nNeither === 0 && r.maxSpeed <= Math.max(13.3, r.horse.maxSpeed), r);
  // ---- #315 (Daniel, 2026-12-08: stop cleanly in a notch): a notch, two things it can't knock over closer together than the rhino is
  // wide or overlapping, sometimes with a third close by. The spots round-3 review named (a pine and a rock 0.35 m apart, two drifts by a
  // snowpine pair, a pine-oak-pine cluster) and more narrow pairs found in the forest and the snow. Charging at the notch from either
  // side, head-on or slanted, off centre, the stick straight (full, or 0.4 for 200 ticks) or steering either way, for 100 ticks: it never shakes in
  // place (at most 2 back-and-forth moves or yaw swings in a run), and it gets through, stops, or steers off
  r = await ev(String.raw`const HARD = (q) => q.col > 0 && !q.fallen && (!q.knock || q.big || q.t === 'drift'), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const notches = [], seen = new Set(), named = [[391.0, 946.3], [-269.4, -28.4], [205.4, 803.7]], centres = [...named];
    for (const bi of ['forest', 'snow', 'savanna']) for (let t = 0; t < 12; t++) { const f = findBiome(bi, W.SPAWN.x - t * 171, W.SPAWN.z + t * 213); if (f) centres.push([f.x, f.z]); }
    for (const [cx, cz] of centres) { if (notches.length >= 10) break; const near = named.some((q) => q[0] === cx && q[1] === cz); W.become('human'); W.teleport(cx, cz); W.settle(); const hard = W.propsNear(near ? 14 : 30).filter(HARD); let got = 0;
      for (let i = 0; i < hard.length && got < 2; i++) for (let j = i + 1; j < hard.length && got < 2; j++) { const a = hard[i], b = hard[j], dd = Math.hypot(b.x - a.x, b.z - a.z), gap = dd - a.col - b.col;
        if (gap > 0.6 || dd < 0.3) continue; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, key = mx.toFixed(1) + ',' + mz.toFixed(1); if (seen.has(key)) continue;
        const ux = (b.x - a.x) / dd, uz = (b.z - a.z) / dd; let dry = true;
        for (let s = -8; s <= 8 && dry; s += 1) for (const l of [-2, 0, 2]) { const x = mx - uz * s + ux * l, z = mz + ux * s + uz * l; if (W.heightAt(x, z) < 0.8 || W.inRock(x, z, 1)) dry = false; }
        if (!dry) continue; seen.add(key); got++;
        const third = hard.filter((q) => q !== a && q !== b && Math.hypot(q.x - mx, q.z - mz) - q.col < 3).length;
        notches.push({ t: a.t + '-' + b.t + (third ? '+' + third : ''), gap: +gap.toFixed(2), mx, mz, ux, uz }); } }
    let runs = 0, worstFlips = 0, worstYaw = 0, through = 0, stopped = 0, shaky = 0; const neither = []; let worst = null;
    for (const N of notches) for (const side of [1, -1]) for (const ang of [-0.4, 0, 0.4]) for (const lat of [-0.4, 0, 0.4]) for (const [sy, sx] of [[1, 0], [0.4, 0], [1, 0.5], [1, -0.5], [1, 1], [1, -1]]) {
      const nx0 = -N.uz * side, nz0 = N.ux * side, ca = Math.cos(ang), sa = Math.sin(ang), dx = nx0 * ca - nz0 * sa, dz = nx0 * sa + nz0 * ca;
      const x0 = N.mx - dx * 6 + N.ux * lat, z0 = N.mz - dz * 6 + N.uz * lat;
      W.become('human'); W.teleport(x0, z0); W.become('rhino'); W.face(Math.atan2(dx, dz)); W.step(3);
      W.input({ y: -sy, x: sx, powerP: true }); W.step(1); W.input({ y: -sy, x: sx }); const tr = [];
      for (let i = 0; i < (sy < 1 ? 200 : 100); i++) { W.step(1); const s = S(); tr.push([s.x, s.z, s.yaw]); }
      W.input({}); runs++;
      let flips = 0, yawFlips = 0;
      for (let i = 2; i < tr.length; i++) { const ax = tr[i - 1][0] - tr[i - 2][0], az = tr[i - 1][1] - tr[i - 2][1], bx = tr[i][0] - tr[i - 1][0], bz = tr[i][1] - tr[i - 1][1];
        if (Math.hypot(ax, az) > 0.03 && Math.hypot(bx, bz) > 0.03 && ax * bx + az * bz < 0) flips++;
        const y1 = wrap(tr[i - 1][2] - tr[i - 2][2]), y2 = wrap(tr[i][2] - tr[i - 1][2]); if (Math.abs(y1) > 0.08 && Math.abs(y2) > 0.08 && y1 * y2 < 0) yawFlips++; }
      if (flips > 2 || yawFlips > 2) shaky++;
      const e = tr[tr.length - 1], e20 = tr[tr.length - 21], ahead = (e[0] - N.mx) * dx + (e[1] - N.mz) * dz, still = Math.hypot(e[0] - e20[0], e[1] - e20[1]);
      if (ahead > 1.5) through++; else if (still < 0.3 || Math.hypot(e[0] - N.mx, e[1] - N.mz) > 2.5) stopped++; else neither.push({ t: N.t, side, ang, lat, sy, sx, ahead: +ahead.toFixed(2), still: +still.toFixed(2) });
      if (flips > worstFlips || yawFlips > worstYaw) worst = { t: N.t, gap: N.gap, at: [+N.mx.toFixed(2), +N.mz.toFixed(2)], side, ang, lat, sy, sx, flips, yawFlips };
      worstFlips = Math.max(worstFlips, flips); worstYaw = Math.max(worstYaw, yawFlips); }
    W.become('human'); return { notches: notches.map((q) => q.t + ' ' + q.gap + ' m'), named: notches.filter((q) => named.some(([x, z]) => Math.hypot(q.mx - x, q.mz - z) < 6)).length, runs, worstFlips, worstYaw, shaky, through, stopped, nNeither: neither.length, neither: neither.slice(0, 5), worst };`);
  ok(`a charging rhino in a notch stops cleanly (${r.notches?.length} notches, ${r.named} of them at the spots round-3 review named: ${r.notches?.join(', ')}; ${r.runs} runs of 100-200 ticks): ${r.shaky} runs shake, at most ${r.worstFlips} back-and-forth moves and ${r.worstYaw} yaw swings in a run; ${r.through} got through, ${r.stopped} stopped or steered off, ${r.nNeither} neither`,
    r.notches?.length >= 6 && r.named >= 2 && r.worstFlips <= 2 && r.worstYaw <= 2 && r.nNeither === 0, r);
  // ---- #322: steep snow slopes (a grade of about 1) and tight wedges, for the horse, the cheetah and the rhino, walking and with their
  // powers (gallop 14, burst 22, charge 13 m/s). On a slope a rock or drift the animal was above (the slope's higher than its top on
  // the uphill side) shoved it out sideways the tick it dropped below the top: 30-110 m/s. In a wedge the second push-out left it up
  // to 0.45 m inside the first and two in a tick lurched it across. Now: no tick faster than its top speed + SPIKE_SLACK m/s, never more
  // than WEDGE_IN m inside a collider (by the game's own reach, the collider's radius + 0.7 of the animal's) at the end of any tick, and
  // it still climbs: straight up the slopes it covers at least 0.4 of its flat ground in a second (the slope slows it, as it did before:
  // main's page gives the same distances, horse 6.89 m of 9.15, cheetah's burst 10.35 of 22.37) and ends every run higher
  const SPIKE_SLACK = 1, WEDGE_IN = 0.02;
  r = await ev(String.raw`const TOP = { horse: [9, 14], cheetah: [8, 22], rhino: [6, 13] }, spots = [];
    for (let t = 0; t < 200 && spots.length < 12; t++) { const f = findBiome('snow', W.SPAWN.x + t * 71, W.SPAWN.z - t * 53); if (!f) continue;
      for (let k = 0; k < 400 && spots.length < 12; k++) { const x = f.x + (k % 20) * 3 - 30, z = f.z + Math.floor(k / 20) * 3 - 30; if (W.biomeAt(x, z) !== 'snow') continue;
        const gx = W.heightAt(x + 0.5, z) - W.heightAt(x - 0.5, z), gz = W.heightAt(x, z + 0.5) - W.heightAt(x, z - 0.5), gr = Math.hypot(gx, gz);
        if (gr > 0.9 && W.heightAt(x, z) > 1 && !spots.some((s) => Math.hypot(s.x - x, s.z - z) < 40)) spots.push({ x, z, gr, up: Math.atan2(gx, gz) }); } }
    const o = { spots: spots.length, grade: +Math.min(...spots.map((s) => s.gr)).toFixed(2), forms: {} };
    for (const form of ['horse', 'cheetah', 'rhino']) for (const power of [false, true]) {
      const top = TOP[form][power ? 1 : 0]; let max = 0, worst = null, up = 0, upRuns = 0, minRise = 99;
      for (const sp of spots) for (let a = 0; a < 8; a++) {
        W.become('human'); W.teleport(sp.x, sp.z); W.settle(); W.become(form); W.face(sp.up + a * Math.PI / 4); W.step(3); const s0 = S();
        W.input({ y: -1, powerP: power }); W.step(1); W.input({ y: -1 });
        for (let i = 0; i < 60; i++) { W.step(1); const s = S(); if (s.speed > max) { max = s.speed; worst = { at: [sp.x, sp.z], a, i: i + 1, speed: +s.speed.toFixed(2) }; } }
        const e = S(); W.input({});
        if (a === 0) { upRuns++; up += Math.hypot(e.x - s0.x, e.z - s0.z); minRise = Math.min(minRise, e.y - s0.y); } }
      o.forms[form + (power ? ' ' + ['', 'gallop', 'burst', 'charge'][['', 'horse', 'cheetah', 'rhino'].indexOf(form)] : '')] = { top, max: +max.toFixed(2), worst, up: +(up / upRuns).toFixed(2), flat: +(top * 61 / 60).toFixed(2), minRise: +minRise.toFixed(2) }; }
    W.become('human'); return o;`);
  const sl = Object.entries(r.forms || {});
  ok(`steep snow slopes (${r.spots} spots, grade ${r.grade} or more; 8 ways from each, 1 s): no tick faster than top speed + ${SPIKE_SLACK} m/s (${sl.map(([k, v]) => k + ' ' + v.max + '/' + v.top).join(', ')}), and they still climb them: straight up they cover ${sl.map(([, v]) => v.up).join(', ')} m on average (on the flat ${sl.map(([, v]) => v.flat).join(', ')} m; at least 0.4 of it), every run higher at the end (by ${Math.min(...sl.map(([, v]) => v.minRise))} m at least)`,
    r.spots >= 8 && r.grade >= 0.9 && sl.length === 6 && sl.every(([, v]) => v.max <= v.top + SPIKE_SLACK && v.up >= 0.4 * v.flat && v.minRise > 0.5), r);
  r = await ev(String.raw`const TOP = { horse: [9, 14], cheetah: [8, 22], rhino: [6, 13] }, SOLID = (q) => q.col > 0 && !q.fallen, pairs = [], seen = new Set();
    for (const bi of ['forest', 'snow', 'savanna', 'farm']) for (let t = 0; t < 40 && pairs.length < 12; t++) { const f = findBiome(bi, W.SPAWN.x + t * 83, W.SPAWN.z + t * 59); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      const hard = W.propsNear(30).filter(SOLID);
      for (let i = 0; i < hard.length && pairs.length < 12; i++) for (let j = i + 1; j < hard.length && pairs.length < 12; j++) { const a = hard[i], b = hard[j], dd = Math.hypot(b.x - a.x, b.z - a.z), gap = dd - a.col - b.col;
        if (gap < -0.3 || gap > 1.6 || dd < 0.3) continue; const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, key = mx.toFixed(1) + ',' + mz.toFixed(1); if (seen.has(key)) continue;
        const ux = (b.x - a.x) / dd, uz = (b.z - a.z) / dd; let dry = true;
        for (let s = -8; s <= 8 && dry; s += 1) for (const l of [-2, 0, 2]) { const x = mx - uz * s + ux * l, z = mz + ux * s + uz * l; if (W.heightAt(x, z) < 0.8 || W.inRock(x, z, 1)) dry = false; }
        if (!dry) continue; seen.add(key); pairs.push({ t: a.t + '-' + b.t, gap: +gap.toFixed(2), mx, mz, ux, uz }); } }
    // how far inside a collider it is: the game's reach (its radius + 0.7 of the animal's), only colliders it's not up on top of
    const inside = (s, R) => { let w = 0, t = null; for (const q of W.propsNear(6)) { if (!SOLID(q) || !(s.y < (q.top ?? Infinity) - 0.02)) continue; const v = q.col + R - Math.hypot(s.x - q.x, s.z - q.z); if (v > w) { w = v; t = q.t; } } return [w, t]; };
    const o = { pairs: pairs.map((q) => q.t + ' ' + q.gap + ' m'), forms: {} };
    for (const form of ['horse', 'cheetah', 'rhino']) for (const power of [false, true]) {
      const R = W.FORMS[form].r * 0.7, top = TOP[form][power ? 1 : 0]; let runs = 0, maxIn = 0, worst = null, maxSpeed = 0, worstFlips = 0, through = 0;
      for (const P2 of pairs) for (const side of [1, -1]) for (const ang of [-0.4, 0, 0.4]) for (const lat of [-0.5, 0, 0.5]) for (const sx of [0, 0.6, -0.6]) {
        const nx0 = -P2.uz * side, nz0 = P2.ux * side, ca = Math.cos(ang), sa = Math.sin(ang), dx = nx0 * ca - nz0 * sa, dz = nx0 * sa + nz0 * ca;
        W.become('human'); W.teleport(P2.mx - dx * 6 + P2.ux * lat, P2.mz - dz * 6 + P2.uz * lat); W.become(form); W.face(Math.atan2(dx, dz)); W.step(3);
        W.input({ y: -1, x: sx, powerP: power }); W.step(1); W.input({ y: -1, x: sx }); runs++; let flips = 0, pv = null, pp = S();
        for (let i = 0; i < 70; i++) { W.step(1); const s = S(), [v, t] = inside(s, R); if (v > maxIn) { maxIn = v; worst = { pair: P2.t + ' ' + P2.gap, in: t, i: i + 1, side, ang, lat, sx }; } maxSpeed = Math.max(maxSpeed, s.speed);
          const m = [s.x - pp.x, s.z - pp.z]; if (pv && Math.hypot(...m) > 0.03 && Math.hypot(...pv) > 0.03 && m[0] * pv[0] + m[1] * pv[1] < 0) flips++; pv = m; pp = s; }
        const e = S(); if ((e.x - P2.mx) * dx + (e.z - P2.mz) * dz > 1.5) through++; worstFlips = Math.max(worstFlips, flips); W.input({}); }
      o.forms[form + (power ? '+power' : '')] = { top, runs, through, maxIn: +maxIn.toFixed(3), worst, maxSpeed: +maxSpeed.toFixed(2), worstFlips }; }
    W.become('human'); return o;`);
  const wd = Object.entries(r.forms || {});
  ok(`tight wedges (${r.pairs?.length} pairs of colliders from overlapping to 1.6 m apart: ${r.pairs?.join(', ')}; ${wd[0]?.[1].runs} runs each): the horse, cheetah and rhino, walking and with their powers, end no tick more than ${WEDGE_IN} m inside a collider (${wd.map(([k, v]) => k + ' ' + v.maxIn).join(', ')} m), go no faster than top speed + ${SPIKE_SLACK} m/s (${wd.map(([k, v]) => v.maxSpeed + '/' + v.top).join(', ')}) and don't shake (at most ${Math.max(...wd.map(([, v]) => v.worstFlips))} back-and-forth); through: ${wd.map(([k, v]) => v.through).join(', ')} (a walking rhino is too wide for most of them)`,
    r.pairs?.length >= 6 && wd.length === 6 && wd.every(([k, v]) => v.maxIn <= WEDGE_IN && v.maxSpeed <= v.top + SPIKE_SLACK && v.worstFlips <= 2 && (v.through > 0 || k === 'rhino')), r);
  // ---- #322 (Daniel, 2026-12-10) and #346 (Daniel, 2026-12-11): tree tops, the barn roof and a cactus top are ground only to the
  // animals that can perch there: the eagle, beetle, cat, bear, snake and centipede (#322) and the lion, fox and chicken (#346). Both
  // lists are written out here as decided, not read from the page, so dropping a flag from the page fails the check. For each high
  // kind (pine, oak, acacia, snowpine, jtree, barn, cactus), an isolated one: every one of the 31 forms is dropped from 1 m over its
  // middle; the perchers end up standing on it, the rest never stand on it on the way down or after. A horse, cow, elephant and rhino
  // coming at it from above off to the side never stand on it either (no faster than their top speed + SPIKE_SLACK); an eagle up there
  // changing into a horse is put down on the ground beside it (a cat stays); and rocks and hay bales are still ground for the horse
  r = await ev(String.raw`const SOLID = (q) => q.col > 0 && !q.fallen;
    const PERCH = ['eagle', 'beetle', 'cat', 'bear', 'snake', 'centipede', 'lion', 'fox', 'chicken'];
    const HIGH = { pine: ['forest'], oak: ['forest'], acacia: ['savanna'], snowpine: ['snow'], jtree: ['jungle'], barn: ['farm'], cactus: ['desert'] };
    const SIDE = ['horse', 'cow', 'elephant', 'rhino'];
    const findProp = (types, biomes) => { for (const bi of biomes) for (let t = 0; t < 60; t++) { const f = findBiome(bi, W.SPAWN.x + t * 97, W.SPAWN.z - t * 61); if (!f) continue;
      W.become('human'); W.teleport(f.x, f.z); W.settle(); const all = W.propsNear(60).filter(SOLID);
      const q = all.find((q) => types.includes(q.t) && Math.hypot(q.x - f.x, q.z - f.z) < 40 && !all.some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < q.col + o.col + 4)
        && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => { const x = q.x + Math.cos(k * Math.PI / 4) * (q.col + 3), z = q.z + Math.sin(k * Math.PI / 4) * (q.col + 3); return W.heightAt(x, z) > 0.8 && !W.inRock(x, z, 1); }));
      if (q) return q; } return null; };
    const o = { props: {}, flagged: Object.keys(W.FORMS).filter((f) => W.FORMS[f].perch).sort(), perch: [...PERCH].sort(), forms: Object.keys(W.FORMS).length };
    const onTop = (q, form, s) => s.y > q.top - 0.3 && Math.hypot(s.x - q.x, s.z - q.z) < q.col + W.FORMS[form].r * 0.7 + 0.1;
    // dropped from 1 m over its middle (from = an animal to be up there first, then change), or from the side at dist m out, 1.5 m over its top, stick held at it
    const drop = (q, form, opt = {}) => { W.become('human'); const yaw = 0.7, dist = opt.dist || 0, x = q.x - Math.sin(yaw) * dist, z = q.z - Math.cos(yaw) * dist;
      W.teleport(x, z); W.become(opt.from || form); W.teleport(x, z, q.top + (dist ? 1.5 : 1)); W.face(yaw); if (dist) W.input({ y: -1 });
      let max = 0, stood = false; for (let i = 0; i < 90; i++) { W.step(1); const s = S(); if (i > 0) max = Math.max(max, s.speed); if (s.grounded && onTop(q, opt.from || form, s)) stood = true; }
      W.input({}); let s = S(), on = onTop(q, opt.from || form, s), after = null;
      if (opt.from) { W.become(form); s = S(); on = onTop(q, form, s); let m2 = 0; for (let i = 0; i < 30; i++) { W.step(1); m2 = Math.max(m2, S().speed); } s = S(); after = { onTop: onTop(q, form, s), y: +s.y.toFixed(2), ground: +s.ground.toFixed(2), max: +m2.toFixed(2) }; }
      return { on, stood, y: +s.y.toFixed(2), top: +q.top.toFixed(2), ground: +s.ground.toFixed(2), max: +max.toFixed(2), after }; };
    for (const [k, bi] of Object.entries(HIGH)) { const q = findProp([k], bi); if (!q) { o.props[k] = null; continue; }
      const v = o.props[k] = { t: q.t, top: +q.top.toFixed(2), perchOn: [], perchOff: [], otherOn: [], others: 0, side: {} };
      for (const f of Object.keys(W.FORMS)) { const d = drop(q, f); if (f === 'horse') v.horse = d;
        if (PERCH.includes(f)) (d.on ? v.perchOn : v.perchOff).push(f); else { v.others++; if (d.on || d.stood) v.otherOn.push(f); } }
      for (const f of SIDE) { const d = drop(q, f, { dist: q.col + W.FORMS[f].r * 0.7 + 1.5 }); v.side[f] = { stood: d.stood || d.on, max: d.max, top: W.FORMS[f].speed }; }
      Object.assign(v, { eagleToHorse: drop(q, 'horse', { from: 'eagle' }), eagleToCat: drop(q, 'cat', { from: 'eagle' }) }); }
    o.rock = findProp(['rock'], ['forest', 'farm', 'savanna']); o.hay = findProp(['hay'], ['farm']);
    for (const k of ['rock', 'hay']) { const q = o[k]; o[k] = q ? { t: q.t, top: +q.top.toFixed(2), horse: drop(q, 'horse'), cat: drop(q, 'cat'), eagle: drop(q, 'eagle') } : null; }
    W.become('human'); return o;`);
  {
    const p = r.props || {}, hi = Object.entries(p), lo = [r.rock, r.hay];
    ok(`the animals that perch are the nine Daniel chose (${r.perch?.join(', ')}): the page flags ${r.flagged?.join(', ')}`, r.perch && r.flagged?.join() === r.perch.join(), r);
    ok(`every high top (${hi.map(([k, v]) => k + (v ? ' ' + v.top + ' m' : ' missing')).join(', ')}): all nine perchers dropped on it stand on it (${hi.map(([k, v]) => k + ' ' + v?.perchOn.length + '/9' + (v?.perchOff.length ? ' off: ' + v.perchOff.join(' ') : '')).join(', ')}), and none of the other ${hi[0]?.[1]?.others} forms ever stands on it (${hi.map(([k, v]) => k + ' ' + (v?.otherOn.length ? v.otherOn.join(' ') : 'none')).join(', ')}); a horse dropped on one ends on the ground beside it (${hi.map(([k, v]) => v?.horse.on ? 'on top' : 'off at ' + v?.horse.y).join(', ')})`,
      hi.length === 7 && hi.every(([, v]) => v && v.perchOn.length === 9 && v.others === r.forms - 9 && v.others >= 22 && !v.otherOn.length && Math.abs(v.horse.y - v.horse.ground) < 0.3), r);
    ok(`a horse, cow, elephant or rhino jumping at each high top from the side over it never stands on it (${hi.map(([k, v]) => k + ' ' + Object.entries(v?.side || {}).map(([f, d]) => (d.stood ? 'STOOD ' : '') + d.max + '/' + d.top).join(' ')).join('; ')} m/s, fastest/top speed)`,
      hi.length === 7 && hi.every(([, v]) => v && Object.keys(v.side).length === 4 && Object.values(v.side).every((d) => !d.stood && d.max <= d.top + SPIKE_SLACK)), r);
    ok(`an eagle up on each high top that changes into a horse is put on the ground beside it at once (${hi.map(([k, v]) => k + ' ' + (v?.eagleToHorse.on ? 'on top' : 'ground ' + v?.eagleToHorse.y)).join(', ')}; then no faster than ${hi.map(([, v]) => v?.eagleToHorse.after?.max).join(', ')} m/s standing still); into a cat it stays up (${hi.map(([, v]) => v?.eagleToCat.on).join(', ')})`,
      hi.length === 7 && hi.every(([, v]) => v && v.eagleToHorse.after && !v.eagleToHorse.on && !v.eagleToHorse.after.onTop && Math.abs(v.eagleToHorse.after.y - v.eagleToHorse.after.ground) < 0.3 && v.eagleToHorse.after.max <= 1 && v.eagleToCat.on && v.eagleToCat.after?.onTop), r);
    ok(`rocks and hay bales are still ground for every animal: a horse (${lo.map((v) => v?.horse.on).join(', ')}), a cat (${lo.map((v) => v?.cat.on).join(', ')}) and an eagle (${lo.map((v) => v?.eagle.on).join(', ')}) dropped on a ${r.rock?.t} (${r.rock?.top} m) and a ${r.hay?.t} (${r.hay?.top} m) stand on top`,
      lo.every((v) => v && v.horse.on && v.cat.on && v.eagle.on), r);
  }
  // ---- #322 (round 2 review): changing into a non-percher up on a tree or the barn in a clump of trees or next to a rock. The drop-off
  // beside it must be clear of every prop's collider (the game's reach, the collider's radius + 0.7 of the animal's), or the next tick's
  // push-out shoves it out at up to 38.8 m/s (an elephant changed from a cat on the acacia at (69.92, 204.97), 0.65 m into a rock).
  // A cat or an eagle lands on the top from 8 ways (so it's put off in 8 directions), then changes into an elephant, a rhino or a horse:
  // never left on top, never inside a collider after the change, and no faster than 1 m/s over the next 10 ticks standing still
  r = await ev(String.raw`const SOLID = (q) => q.col > 0 && !q.fallen, HIGH = ['pine', 'oak', 'acacia', 'snowpine', 'jtree', 'barn', 'cactus'], REACH = W.FORMS.elephant.r * 0.7;
    const tops = [], seen = new Set();
    const scan = (x, z, want, exact) => { W.become('human'); W.teleport(x, z); W.settle(); const all = W.propsNear(50).filter(SOLID);
      for (const q of all) { if (tops.length >= want || !HIGH.includes(q.t) || (exact && Math.hypot(q.x - x, q.z - z) > 0.05)) continue; const key = q.x.toFixed(2) + ',' + q.z.toFixed(2); if (seen.has(key)) continue;
        const nb = all.filter((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < q.col + o.col + 2 * REACH + 1.5); if (!nb.length) continue;
        seen.add(key); tops.push({ t: q.t, x: q.x, z: q.z, top: q.top, col: q.col, nb: nb.map((o) => o.t).join('+') }); } };
    for (const [x, z] of [[69.92, 204.97], [-150.82, 19.04]]) scan(x, z, tops.length + 1, true);   // round 2's two spots first
    for (const bi of ['forest', 'savanna', 'snow', 'desert', 'farm']) for (let t = 0, n0 = tops.length; t < 30 && tops.length < n0 + 4; t++) { const f = findBiome(bi, W.SPAWN.x + t * 89, W.SPAWN.z - t * 67); if (f) scan(f.x, f.z, n0 + 4); }
    const inside = (s, R) => { let w = 0, t = null; for (const q of W.propsNear(10)) { if (!SOLID(q) || !(s.y < q.top - 0.02)) continue; const v = q.col + R - Math.hypot(s.x - q.x, s.z - q.z); if (v > w) { w = v; t = q.t; } } return [w, t]; };
    const o = { tops: tops.map((q) => q.t + '(' + q.nb + ')'), named: tops.filter((q) => [[69.92, 204.97], [-150.82, 19.04]].some(([x, z]) => Math.hypot(q.x - x, q.z - z) < 0.05)).length, runs: 0, unset: 0, leftUp: 0, maxIn: 0, maxSpeed: 0, worst: null };
    for (const q of tops) for (let a = 0; a < 8; a++) for (const to of ['elephant', 'rhino', 'horse']) {
      const from = a % 2 ? 'eagle' : 'cat', yaw = a * Math.PI / 4;
      W.become('human'); W.teleport(q.x, q.z); W.become(from); W.teleport(q.x, q.z, q.top + 0.6); W.face(yaw);
      for (let i = 0; i < 60 && !S().grounded; i++) W.step(1);
      let s = S(); if (!(s.grounded && s.y > q.top - 0.3)) { o.unset++; continue; }
      W.become(to); s = S(); o.runs++; const R = W.FORMS[to].r * 0.7;
      if (s.y > q.top - 0.3 && Math.hypot(s.x - q.x, s.z - q.z) < q.col + R) o.leftUp++;
      const [v, t] = inside(s, R); let m = 0; for (let i = 0; i < 10; i++) { W.step(1); m = Math.max(m, S().speed); }
      if (v > o.maxIn || m > o.maxSpeed) o.worst = { at: q.t + ' ' + q.x.toFixed(2) + ',' + q.z.toFixed(2), from, to, a, in: +v.toFixed(3), into: t, speed: +m.toFixed(2) };
      o.maxIn = Math.max(o.maxIn, +v.toFixed(3)); o.maxSpeed = Math.max(o.maxSpeed, +m.toFixed(2)); }
    W.become('human'); return o;`);
  ok(`changing into a non-percher up on a tree or the barn next to other colliders (${r.tops?.length} tops, ${r.named} of them round 2's spots: ${r.tops?.join(', ')}; ${r.runs} changes from a cat or an eagle into an elephant, rhino or horse, 8 ways each): left on top ${r.leftUp} times, at most ${r.maxIn} m inside a collider after it, at most ${r.maxSpeed} m/s over the next 10 ticks standing still`,
    r.tops?.length >= 12 && r.named === 2 && r.unset === 0 && r.runs === r.tops.length * 24 && r.leftUp === 0 && r.maxIn <= WEDGE_IN && r.maxSpeed <= 1, r);
  // ---- #322 (round 3 review): the drop-off also has to keep out of a cave hill's rock (the tick shoves an animal out of it at 0.8 of
  // its radius). The pine at (-985.64, 21.93), 13 m from a cave's door: on 30908f0 a cat or an eagle up on it that changed into a whale
  // was put inside the hill, then went 56.5 m/s standing still. A cat and an eagle land on the top at 9 spots (the middle and 8 off it)
  // and change into every animal that can't perch: never left inside the hill's rock, and no faster than 1 m/s over the next 10 ticks
  r = await ev(String.raw`const PX = -985.64, PZ = 21.93, o = { runs: 0, unset: 0, leftUp: 0, inRock: 0, maxSpeed: 0, worst: null };
    W.become('human'); W.teleport(PX, PZ); W.settle();
    const q = W.propsNear(30).find((p) => p.t === 'pine' && !p.fallen && Math.hypot(p.x - PX, p.z - PZ) < 0.05), cv = W.caveAt(PX, PZ);
    o.pine = !!q; o.cave = cv ? +Math.hypot(cv.x - PX, cv.z - PZ).toFixed(2) : null; if (!q || !cv) return o;
    const forms = Object.keys(W.FORMS).filter((f) => !W.FORMS[f].perch); o.forms = forms.length;
    const spots = [[0, 0]]; for (let a = 0; a < 8; a++) spots.push([Math.sin(a * Math.PI / 4) * q.col * 0.5, Math.cos(a * Math.PI / 4) * q.col * 0.5]);
    for (const from of ['cat', 'eagle']) for (const [ox, oz] of spots) for (const to of forms) {
      W.become('human'); W.teleport(q.x, q.z); W.become(from); W.teleport(q.x + ox, q.z + oz, q.top + 0.6); W.face(0);
      for (let i = 0; i < 60 && !S().grounded; i++) W.step(1);
      let s = S(); if (!(s.grounded && s.y > q.top - 0.3)) { o.unset++; continue; }
      W.become(to); s = S(); o.runs++;
      if (s.y > q.top - 0.3 && Math.hypot(s.x - q.x, s.z - q.z) < q.col + W.FORMS[to].r * 0.7) o.leftUp++;
      const rock = W.inRock(s.x, s.z, W.FORMS[to].r * 0.8); if (rock) o.inRock++;
      let m = 0; for (let i = 0; i < 10; i++) { W.step(1); m = Math.max(m, S().speed); }
      if (rock || m > o.maxSpeed) o.worst = { from, to, off: [+ox.toFixed(2), +oz.toFixed(2)], at: [+s.x.toFixed(2), +s.z.toFixed(2)], rock, speed: +m.toFixed(2) };
      o.maxSpeed = Math.max(o.maxSpeed, +m.toFixed(2)); }
    W.become('human'); return o;`);
  ok(`changing into a non-percher up on a pine at a cave's foot (the pine ${r.pine ? 'found' : 'missing'}, the cave's door ${r.cave} m away; ${r.runs} changes from a cat or an eagle at 9 spots into all ${r.forms} non-perchers): left on top ${r.leftUp} times, put in the hill's rock ${r.inRock} times, at most ${r.maxSpeed} m/s over the next 10 ticks standing still`,
    r.pine && r.cave != null && r.unset === 0 && r.runs === 18 * r.forms && r.forms >= 20 && r.leftUp === 0 && r.inRock === 0 && r.maxSpeed <= 1, r);
  // ---- #346 (from #340's review): the drop-off's scan for colliders (propsNear(x, z, r + 8) in clearOfProps) has to reach into the
  // next chunk. propsNear picks its chunks by the radius alone, so with a radius of 0 a collider just across a chunk line is never seen
  // and the animal is put inside it (then shoved out by the next tick). Three high tops with a collider across a chunk line from them,
  // found by a scan of the world: the pine at (2152.88, -1599.76) by a rock over the z = -1600 line, the oak at (1026.54, -474.57) by a
  // rock over x = 1024, and the cactus at (1661.84, -1217.92) by a cactus over z = -1216 (with the radius at 0 they put an animal up
  // to 1.02 m into the neighbour). A cat and an eagle land on each top at 12 spots (the middle, 8 ways off it, and 0.3, 0.6 and 0.9 of
  // the way toward the neighbour) and change into every animal that can't perch: never left on top, never more than WEDGE_IN inside a
  // collider after it, no faster than 1 m/s over the next 10 ticks standing still
  r = await ev(String.raw`const SOLID = (q) => q.col > 0 && !q.fallen, CH = W.CHUNK, ck = (q) => Math.floor(q.x / CH) + ',' + Math.floor(q.z / CH);
    const PERCH = ['eagle', 'beetle', 'cat', 'bear', 'snake', 'centipede', 'lion', 'fox', 'chicken'], forms = Object.keys(W.FORMS).filter((f) => !PERCH.includes(f));
    const PAIRS = [['pine', 2152.88, -1599.76, 'rock', 2155.50, -1600.22], ['oak', 1026.54, -474.57, 'rock', 1023.40, -474.06], ['cactus', 1661.84, -1217.92, 'cactus', 1663.19, -1215.90]];
    const near = (all, t, x, z) => all.find((p) => p.t === t && SOLID(p) && Math.hypot(p.x - x, p.z - z) < 0.05);
    const inside = (s, R) => { let w = 0, t = null; for (const q of W.propsNear(14)) { if (!SOLID(q) || !(s.y < q.top - 0.02)) continue; const v = q.col + R - Math.hypot(s.x - q.x, s.z - q.z); if (v > w) { w = v; t = q.t; } } return [w, t]; };
    const o = { pairs: [], forms: forms.length, runs: 0, unset: 0, leftUp: 0, maxIn: 0, maxSpeed: 0, worst: null };
    for (const [t, x, z, nt, nx, nz] of PAIRS) {
      W.become('human'); W.teleport(x, z); W.settle(); const all = W.propsNear(30), q = near(all, t, x, z), n = near(all, nt, nx, nz);
      if (!q || !n) { o.pairs.push(t + ' or ' + nt + ' missing'); continue; } o.pairs.push(t + '|' + nt + (ck(q) !== ck(n) ? ' across a chunk line' : ' SAME CHUNK'));
      const d = Math.hypot(n.x - q.x, n.z - q.z), ux = (n.x - q.x) / d, uz = (n.z - q.z) / d, spots = [[0, 0], [ux * q.col * 0.3, uz * q.col * 0.3], [ux * q.col * 0.6, uz * q.col * 0.6], [ux * q.col * 0.9, uz * q.col * 0.9]];
      for (let a = 0; a < 8; a++) spots.push([Math.sin(a * Math.PI / 4) * q.col * 0.5, Math.cos(a * Math.PI / 4) * q.col * 0.5]);
      for (const from of ['cat', 'eagle']) for (const [ox, oz] of spots) for (const to of forms) {
        W.become('human'); W.teleport(q.x, q.z); W.become(from); W.teleport(q.x + ox, q.z + oz, q.top + 0.6); W.face(0);
        for (let i = 0; i < 60 && !S().grounded; i++) W.step(1);
        let s = S(); if (!(s.grounded && s.y > q.top - 0.3)) { o.unset++; continue; }
        W.become(to); s = S(); o.runs++; const R = W.FORMS[to].r * 0.7;
        if (s.y > q.top - 0.3 && Math.hypot(s.x - q.x, s.z - q.z) < q.col + R) o.leftUp++;
        const [v, it] = inside(s, R); let m = 0; for (let i = 0; i < 10; i++) { W.step(1); m = Math.max(m, S().speed); }
        if (v > o.maxIn || m > o.maxSpeed) o.worst = { at: t + ' ' + q.x.toFixed(2) + ',' + q.z.toFixed(2), from, to, off: [+ox.toFixed(2), +oz.toFixed(2)], in: +v.toFixed(3), into: it, speed: +m.toFixed(2) };
        o.maxIn = Math.max(o.maxIn, +v.toFixed(3)); o.maxSpeed = Math.max(o.maxSpeed, +m.toFixed(2)); } }
    W.become('human'); return o;`);
  ok(`changing into a non-percher up on a high top with a collider across a chunk line (${r.pairs?.join(', ')}; ${r.runs} changes from a cat or an eagle at 12 spots into all ${r.forms} non-perchers): left on top ${r.leftUp} times, at most ${r.maxIn} m inside a collider after it, at most ${r.maxSpeed} m/s over the next 10 ticks standing still`,
    r.pairs?.length === 3 && r.pairs.every((x) => x.endsWith('across a chunk line')) && r.unset === 0 && r.forms >= 22 && r.runs === 3 * 24 * r.forms && r.leftUp === 0 && r.maxIn <= WEDGE_IN && r.maxSpeed <= 1, r);
  // ---- in the water: the shark's dash, the octopus on the floor and its ink, the whale deep and its spout, the polar bear's swim
  r = await ev(String.raw`const w = findBiome('water', W.SPAWN.x, W.SPAWN.z, { depth: -6.5 }); if (!w) return { w: null };
    const sp = (form, power) => { W.become('human'); W.teleport(w.x, w.z); W.become(form); W.look(Math.PI / 2, 0.3); W.step(30); const x0 = S().x; W.input({ y: -1, powerP: !!power }); W.step(60); W.input({}); return +(S().x - x0).toFixed(2); };
    const o = { w, ground: W.heightAt(w.x, w.z), shark: sp('shark'), dash: sp('shark', true), human: sp('human'), polar: sp('polarbear'), bear: sp('bear') };
    W.become('human'); W.teleport(w.x, w.z); W.become('octopus'); W.step(120); o.octo = { y: S().y, ground: S().ground, swimming: S().swimming };
    W.input({ powerP: true }); W.step(1); W.input({}); W.step(2); o.ink = { ink: S().ink, look: S().look, seeThrough: W.P.model.children[0].material.transparent }; W.step(330); o.inkAfter = { ink: S().ink, look: S().look, seeThrough: W.P.model.children[0].material.transparent };
    W.become('human'); W.teleport(w.x, w.z); W.become('dolphin'); W.step(90); o.dolphinY = S().y; W.input({ powerP: true }); let dtop = -1e9; for (let i = 0; i < 120; i++) { W.step(1); W.input({}); dtop = Math.max(dtop, S().y); } o.dolphinTop = dtop;
    W.become('human'); W.teleport(w.x, w.z); W.become('whale'); W.step(120); o.whaleY = S().y; W.input({ jump: true }); W.step(150); W.input({ jump: true, powerP: true }); let top = -1e9; for (let i = 0; i < 150; i++) { W.step(1); W.input({}); top = Math.max(top, S().y); }
    W.step(150); o.whaleTop = top; o.whaleBack = S().y; W.become('human'); return o;`);
  ok(`the shark dashes: ${r.dash} m in 1 s (its swim ${r.shark} m, the human ${r.human} m)`, r.w && r.dash > r.shark * 1.6 && r.shark > r.human, r);
  ok(`the octopus swims along the sea floor (${r.octo?.y.toFixed(2)} m over a floor at ${r.octo?.ground.toFixed(2)} m); its ink hides it for 5 s (see-through ${r.ink?.seeThrough}, look bits ${r.ink?.look}), then it's back (${r.inkAfter?.seeThrough}, ${r.inkAfter?.look})`,
    r.w && r.octo.swimming && r.octo.y - r.octo.ground < 0.4 && r.octo.y < -3 && r.ink.ink > 4 && r.ink.seeThrough && (r.ink.look & 1) && !r.inkAfter.seeThrough && !(r.inkAfter.look & 1), r);
  ok(`the whale swims deepest (${r.whaleY?.toFixed(2)} m; the dolphin ${r.dolphinY?.toFixed(2)} m) and its spout launches it highest (${r.whaleTop?.toFixed(2)} m; the dolphin's leap ${r.dolphinTop?.toFixed(2)} m), then back in (${r.whaleBack?.toFixed(2)} m)`,
    r.w && r.whaleY < r.dolphinY - 1 && r.whaleTop > r.dolphinTop + 1 && r.whaleTop > 4 && r.whaleBack < 0, r);
  ok(`the polar bear swims fast at the top of deep water: ${r.polar} m in 1 s (the bear paddles ${r.bear} m)`, r.w && r.polar > r.bear * 2, r);
  // ---- the worm burrows (steered, hidden), the beetle buzzes, the penguin slides
  r = await ev(String.raw`${GO} const run = openRun('farm', 60) || openRun(null, 60); const o = {};
    W.become('human'); W.teleport(run.x, run.z); W.become('worm'); W.look(Math.PI / 2, 0.3); W.step(3); const x0 = S().x;
    W.input({ y: -1, power: true, powerP: true }); W.step(1); W.input({ y: -1, power: true }); W.step(90); o.under = { burrowing: S().burrowing, scale: +W.P.model.scale.x.toFixed(3), look: S().look, d: +(S().x - x0).toFixed(2) };
    W.input({ y: -1 }); W.step(2); W.input({}); W.P.pop = 1; W.step(30); o.up = { burrowing: S().burrowing, scale: +W.P.model.scale.x.toFixed(3) }; o.worm = go(run, 'worm');
    W.become('human'); W.teleport(run.x, run.z); W.become('beetle'); W.face(Math.PI / 2); W.step(3); const g0 = S().ground;
    W.input({ jump: true, powerP: true }); W.step(1); W.input({ jump: true }); W.step(110); o.beetle = { up: +(S().y - g0).toFixed(2), wings: W.P.model.children.filter((m) => m.userData.kind === 'mem' && m.visible).length, look: S().look };
    W.step(120); const late = S().y; W.step(60); o.beetle.after = +(S().y - late).toFixed(2); W.input({}); for (let i = 0; i < 900 && !S().grounded; i++) W.step(1); o.beetle.landed = S().grounded; o.beetle.wingsAfter = W.P.model.children.filter((m) => m.userData.kind === 'mem' && m.visible).length;
    W.become('human'); W.teleport(run.x, run.z); W.become('penguin'); W.face(Math.PI / 2); W.step(3); const p0 = S().x; W.input({ powerP: true }); W.step(1); W.input({}); W.step(30);
    o.penguin = { d: +(S().x - p0).toFixed(2), belly: +W.P.model.rotation.x.toFixed(3), look: S().look }; W.step(200); o.penguin.after = +W.P.model.rotation.x.toFixed(3); o.penguin.walk = go(run, 'penguin');
    W.become('human'); return o;`);
  ok(`the worm burrows while power is held: under the ground (hidden, scale ${r.under?.scale}; a friend sees nothing: look ${r.under?.look}), steered ${r.under?.d} m in 1.5 s; let go and it comes up (scale ${r.up?.scale})`,
    r.under?.burrowing && r.under.scale < 0.01 && (r.under.look & 4) && r.under.d > 7 && !r.up.burrowing && r.up.scale === 1 && r.under.d > r.worm * 2, r);
  ok(`the beetle buzzes: shell open, ${r.beetle?.wings} wings out, up ${r.beetle?.up} m in 2 s holding jump; after its 3 s it can't climb (${r.beetle?.after} m in 1 s) and lands (${r.beetle?.landed}, wings away: ${r.beetle?.wingsAfter})`,
    r.beetle && r.beetle.up > 4 && r.beetle.wings === 2 && (r.beetle.look & 16) && r.beetle.after < 0 && r.beetle.landed && r.beetle.wingsAfter === 0, r);
  ok(`the penguin belly-slides ${r.penguin?.d} m in half a second with no stick (it waddles ${r.penguin?.walk} m in 1 s), on its belly (${r.penguin?.belly} rad), then stands (${r.penguin?.after})`,
    r.penguin && r.penguin.d > 4 && Math.abs(r.penguin.belly - Math.PI / 2) < 0.01 && (r.penguin.look & 8) && r.penguin.after === 0, r);
  // ---- the snake slips past a tree; the centipede climbs one
  r = await ev(String.raw`const tree = () => { for (let t = 0; t < 40; t++) { const f = findBiome('forest', W.SPAWN.x + t * 83, W.SPAWN.z + t * 71); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle();
      for (const p of W.propsNear(20).filter((q) => (q.t === 'pine' || q.t === 'oak') && !q.fallen)) { const sx = p.x - 3, sz = p.z; if (W.heightAt(sx, sz) < 1 || W.heightAt(p.x + 3, sz) < 1) continue;
        if (W.propsNear(25).some((q) => q !== p && q.col > 0 && Math.abs(q.z - sz) < q.col + 1 && q.x > sx - 1 && q.x < p.x + 5 && (q.x !== p.x || q.z !== p.z))) continue; return { p, sx, sz }; } } return null; };
    const T = tree(); if (!T) return { T: null };
    const walk = (form, power, n = 90) => { W.become('human'); W.teleport(T.sx, T.sz); W.become(form); W.look(Math.PI / 2, 0.3); W.step(3); const y0 = S().y; if (power) { W.input({ powerP: true }); W.step(1); }
      W.input({ y: -1 }); let top = 0; for (let i = 0; i < n; i++) { W.step(1); top = Math.max(top, S().y - y0); } W.input({}); return { x: +(S().x - T.p.x).toFixed(2), top: +top.toFixed(2), look: S().look }; };
    const o = { T, snake: walk('snake', false), slither: walk('snake', true), centipede: walk('centipede', false, 120), climb: walk('centipede', true, 240) };
    // a barn isn't a narrow gap: it still stops a slithering snake
    for (let t = 0; t < 80 && !o.barn; t++) { const f = findBiome('farm', W.SPAWN.x + t * 61, W.SPAWN.z + t * 47); if (!f) continue; W.become('human'); W.teleport(f.x, f.z); W.settle(); const b = W.propsNear(60).find((q) => q.t === 'barn');
      if (b && W.heightAt(b.x - 10, b.z) > 1) { W.teleport(b.x - 10, b.z); W.become('snake'); W.look(Math.PI / 2, 0.3); W.step(3); W.input({ powerP: true }); W.step(1); W.input({ y: -1 }); W.step(150); W.input({}); o.barn = { short: +(b.x - S().x).toFixed(2), col: b.col, slither: S().slither }; } }
    W.become('human'); return o;`);
  ok(`the snake's slither slips past a tree (${r.slither?.x} m past its trunk; without it, stopped ${r.snake?.x} m short) and moves silently (look bits ${r.slither?.look})`, r.T && r.snake.x < -0.4 && r.slither.x > 0.5 && (r.slither.look & 2), r);
  ok(`but a barn still stops a slithering snake (${r.barn?.short} m short of the barn's middle; its wall is ${r.barn?.col} m out)`, r.barn && r.barn.slither > 0 && r.barn.short > r.barn.col - 0.1, r.barn);
  ok(`the centipede climbs: up ${r.climb?.top} m onto the tree (without Climb it stops at the trunk, up ${r.centipede?.top} m)`, r.T && r.climb.top > 2 && r.centipede.top < 0.3 && r.centipede.x < -0.3, r);
  // ---- the cave: walk in with the stick; dark inside, light outside again; a centipede in the hall; walls, roof and hill hold
  r = await ev(String.raw`const c = W.nearestCave(W.SPAWN.x, W.SPAWN.z); if (!c) return { c: null }; const o = { c: { d: c.d } }, at = c.at(10);
    W.become('human'); W.teleport(at.x, at.z); W.settle(); W.look(c.inYaw, 0.3); W.step(30); o.out = { dark: S().dark, hemi: S().hemi, fog: S().fogFar, biome: S().biome };
    W.input({ y: -1 }); W.step(170); W.input({}); W.step(60); const s = S(), [lx, lz] = W.caveLocal(W.caveAt(s.x, s.z), s.x, s.z);
    o.in = { dark: s.dark, hemi: s.hemi, fog: s.fogFar, biome: s.biome, lx, lz, centipedes: W.animalsNear(14).filter((a) => a.type === 'centipede' && a.biome === 'cave').length };
    const cam = s.camera, [cx, cz] = W.caveLocal(W.caveAt(s.x, s.z), cam.x, cam.z); o.cam = { lx: cx, lz: cz, y: cam.y - c.y };
    // the side wall: walk sideways into it
    W.look(c.ry + Math.PI / 2, 0.3); W.input({ y: -1 }); W.step(180); W.input({}); { const q = S(); o.wall = W.caveLocal(W.caveAt(q.x, q.z), q.x, q.z)[0]; o.wallIn = W.inCave(q.x, q.z); }
    // the cat's pounce (5 m up in the open) stays under the roof
    W.become('cat'); W.step(2); W.input({ powerP: true }); let top = 0; for (let i = 0; i < 90; i++) { W.step(1); W.input({}); top = Math.max(top, S().y - c.y); } o.roofTop = top; W.become('human');
    // out again (by day), then by night: the light outside is the day's or the night's own
    W.look(c.ry, 0.3); W.teleport(c.at(-6).x, c.at(-6).z); W.input({ y: -1 }); W.step(240); W.input({}); W.step(60); o.back = { dark: S().dark, hemi: S().hemi, fog: S().fogFar, biome: S().biome };
    W.become('wolf'); W.input({ powerP: true }); W.step(1); W.input({}); W.step(200); W.become('human'); const night = S().hemi; W.teleport(c.at(-7).x, c.at(-7).z); W.step(60); const inNight = S().hemi; W.teleport(at.x, at.z); W.step(60); o.night = { out: night, in: inNight, back: S().hemi };
    W.become('wolf'); W.input({ powerP: true }); W.step(1); W.input({}); W.step(200); W.become('human');
    // the hill from outside: walking at its side, you're stopped (not let into the rock)
    const side = c.at(-10, 22), mid = c.at(-10, 0); W.teleport(side.x, side.z); W.look(Math.atan2(mid.x - side.x, mid.z - side.z), 0.3); W.input({ y: -1 }); W.step(300); W.input({}); { const q = S(), cv = W.caveAt(q.x, q.z), [hx, hz] = W.caveLocal(cv, q.x, q.z); o.hill = { hx, hz, d: Math.hypot(hx, hz + 10) }; }
    return o;`);
  ok(`walking into a cave with the stick (${r.c?.d?.toFixed(0)} m from spawn): it gets dark inside (light ${r.out?.hemi} -> ${r.in?.hemi}, fog ${r.out?.fog} -> ${r.in?.fog} m; ${r.in?.biome}, ${(-r.in?.lz).toFixed(1)} m in)`, r.c && r.out.dark === 0 && r.in.dark === 1 && r.in.hemi < r.out.hemi * 0.4 && r.in.fog < 40 && r.in.biome === 'cave', r);
  ok(`a centipede is live in the hall (${r.in?.centipedes})`, r.in?.centipedes > 0, r);
  ok(`the camera stays in the hall with you (${r.cam?.lx.toFixed(2)}, ${r.cam?.lz.toFixed(2)} in the cave's frame, ${r.cam?.y.toFixed(2)} m up under a ${5} m roof)`, r.cam && Math.abs(r.cam.lx) < 3 && r.cam.lz > -14 && r.cam.y < 5, r);
  ok(`the side wall stops you (${r.wall?.toFixed(2)} m from the middle of a 3 m half-width hall, still inside: ${r.wallIn}); the cat's pounce stays under the roof (top ${r.roofTop?.toFixed(2)} m of 5)`, Math.abs(r.wall) < 3 && Math.abs(r.wall) > 2 && r.wallIn && r.roofTop < 5 && r.roofTop > 3, r);
  ok(`out again it's light (${r.back?.hemi}, fog ${r.back?.fog} m, on the ${r.back?.biome}); at night the cave dims the night (${r.night?.out} -> ${r.night?.in}) and outside is the night's own light again (${r.night?.back})`, r.back && r.back.dark === 0 && r.back.hemi === r.out.hemi && r.back.fog === r.out.fog && r.night.in < r.night.out && Math.abs(r.night.back - r.night.out) < 0.01, r);
  ok(`the hill is solid from outside: walking at its side you stop at its edge (${r.hill?.d?.toFixed(2)} m from its middle, radius 13)`, r.hill && r.hill.d > 12.5, r);
  await C.shot('w4-cave-end');
  // ---- over the cave: the hall is only under its roof. An eagle flies over at height; the hill is ground to land and walk on, over the hall too
  r = await ev(String.raw`const c = W.nearestCave(W.SPAWN.x, W.SPAWN.z), o = {}, a = c.at(26), top = c.at(-9);
    W.become('human'); W.become('eagle'); W.teleport(a.x, a.z, c.y + 25); W.settle(); W.look(c.inYaw, 0.3); W.step(2);
    W.input({ y: -1, jump: true }); W.step(90); W.input({ y: -1 }); let low = 1e9, dark = 0; for (let i = 0; i < 240; i++) { W.step(1); low = Math.min(low, S().y - c.y); dark = Math.max(dark, S().dark); } W.input({}); o.over = { low, dark };
    W.become('human'); W.become('eagle'); W.teleport(top.x, top.z, c.y + 20); W.step(300); o.land = { y: S().y - c.y, grounded: S().grounded, inCave: W.inCave(S().x, S().z), dark: S().dark };
    W.become('human'); W.teleport(top.x, top.z, c.y + 20); W.step(120); o.walks = [];
    for (let k = 0; k < 4; k++) { W.teleport(top.x, top.z, c.y + 20); W.step(120); W.look(k * Math.PI / 2, 0.3); W.input({ y: -1 }); let jump = 0, fell = 0, p = S(); for (let i = 0; i < 200; i++) { W.step(1); const q = S(); jump = Math.max(jump, Math.hypot(q.x - p.x, q.z - p.z)); if (W.inCave(q.x, q.z) && q.y - c.y < 5) fell++; p = q; } W.input({}); o.walks.push({ jump, fell }); }
    const m = c.at(-10, -16), s = c.at(-10, 16); W.become('human'); W.become('centipede'); W.teleport(s.x, s.z); W.settle(); W.look(Math.atan2(m.x - s.x, m.z - s.z), 0.3); W.step(3); W.input({ powerP: true }); W.step(1); W.input({ y: -1 });
    let over = 0, cross = 0; for (let i = 0; i < 480; i++) { W.step(1); const q = S(), l = W.caveLocal(W.caveAt(c.x, c.z), q.x, q.z); if (Math.abs(l[0]) < 2) over = Math.max(over, q.y - c.y); cross = Math.min(cross, l[0]); } W.input({}); o.climb = { over, cross };
    W.become('human'); return o;`);
  ok(`an eagle flies over the cave at height (lowest ${r.over.low.toFixed(1)} m above its floor) and it doesn't get dark (${r.over.dark})`, r.over.low > 15 && r.over.dark === 0, r);
  ok(`it lands on top of the hill (${r.land.y.toFixed(1)} m up), not in the hall under it`, r.land.grounded && r.land.y > 6 && r.land.dark === 0, r);
  ok(`a walk off the hill's top, four ways, never drops into the hall or jumps along (${r.walks.map((w) => w.fell + '/' + w.jump.toFixed(2)).join(', ')})`, r.walks.every((w) => w.fell === 0 && w.jump < 2.5), r);
  ok(`the centipede climbs the hill and walks over the hall (${r.climb.over.toFixed(1)} m up over its middle) and on across (to ${r.climb.cross.toFixed(1)} m the far side)`, r.climb.over > 6 && r.climb.cross < -3, r);
  // ---- a big rock doesn't stop a slithering snake either
  r = await ev(String.raw`const o = {}; for (let t = 0; t < 300 && !o.big; t++) { const x = W.SPAWN.x + (t % 20 - 10) * 60, z = W.SPAWN.z + (Math.floor(t / 20) - 7) * 60; if (W.heightAt(x, z) < 1) continue; W.become('human'); W.teleport(x, z); W.settle();
      const p = W.propsNear(40).find((q) => q.t === 'rock' && !q.fallen && q.col > 1.3 && W.heightAt(q.x - 4, q.z) > 1 && W.heightAt(q.x + 4, q.z) > 1); if (!p) continue;
      W.teleport(p.x - 4, p.z); W.become('snake'); W.look(Math.PI / 2, 0.3); W.step(3); W.input({ powerP: true }); W.step(1); W.input({ y: -1 }); W.step(150); W.input({}); o.big = { col: p.col, past: S().x - p.x }; }
    W.become('human'); return o;`);
  ok(`a slithering snake slips past a big rock too (${r.big?.past.toFixed(2)} m past the middle of one ${r.big?.col.toFixed(2)} m wide)`, r.big && r.big.past > 1, r);
  return out;
}

// ---- tails from the play camera (the boys' playtest, round 2): every line tail reads as a line from behind, not a square
const TAIL_SIZES = ['820x1180', '844x390', '360x740'], TAIL_MIN = 0.4;
async function runTails(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const table = {};
  for (const size of TAIL_SIZES) {
    const [w, h] = size.split('x').map(Number);
    await C.open(w, h, false);
    const r = await C.ev(String.raw`(() => { ${H} W.manual(true); W.start(); const run = openRun('farm', 12) || openRun(null, 12); const o = {};
      for (const a of W.ANIMALS) { W.become('human'); W.teleport(run.x, run.z); W.become(a.id); W.look(0, 0.32); W.step(3); const v = W.tailView(); if (v.tails.length) o[a.id] = v.tails; }
      W.become('human'); return o; })()`);
    for (const [id, tails] of Object.entries(r)) for (const [i, t] of tails.entries()) (table[id + (tails.length > 1 ? '#' + i : '')] ||= {})[size] = t;
    if (shots && size === '820x1180') {
      // a contact sheet: every tailed animal from the play camera's own spot and angle behind it (zoomed to a 24-degree view so the
      // animal fills the tile; the change puff hidden), 440 px a tile
      const ids = Object.keys(r);
      const url = await C.ev(String.raw`(() => { const W = window.__ww, T = W.THREE, R = W.renderer, S = 440, cols = 4, ids = ${JSON.stringify(ids)}, rows = Math.ceil(ids.length / cols);
        const rt = new T.WebGLRenderTarget(S, S), buf = new Uint8Array(S * S * 4), cv = document.createElement('canvas'); cv.width = cols * S; cv.height = rows * S;
        const cx = cv.getContext('2d'), img = cx.createImageData(S, S), toS = (v) => Math.round(255 * ((v /= 255) <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
        cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, cv.width, cv.height); cx.font = 'bold 22px sans-serif'; const p0 = { x: W.P.x, z: W.P.z };
        ids.forEach((id, k) => { W.become('human'); W.teleport(p0.x, p0.z); W.become(id); W.look(0, 0.32); W.step(3); W.P.pop = 1; W.render();
          W.scene.traverse((o) => { if (o.isPoints) o.visible = false; }); const cam = W.camera.clone(); cam.aspect = 1; cam.fov = 24; cam.updateProjectionMatrix(); R.setRenderTarget(rt); R.render(W.scene, cam); W.scene.traverse((o) => { if (o.isPoints) o.visible = true; }); R.readRenderTargetPixels(rt, 0, 0, S, S, buf);
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = ((S - 1 - y) * S + x) * 4, d = (y * S + x) * 4; img.data[d] = toS(buf[s]); img.data[d + 1] = toS(buf[s + 1]); img.data[d + 2] = toS(buf[s + 2]); img.data[d + 3] = 255; }
          const px = (k % cols) * S, py = Math.floor(k / cols) * S; cx.putImageData(img, px, py); cx.fillStyle = '#183153'; cx.fillText(id, px + 10, py + 30); });
        R.setRenderTarget(null); rt.dispose(); W.become('human'); return cv.toDataURL('image/png'); })()`);
      fs.writeFileSync(path.join(shots, 'tails-play-camera.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
  }
  const rows = Object.entries(table);
  for (const [id, by] of rows) {
    const t0 = by[TAIL_SIZES[0]], line = t0.line, shown = TAIL_SIZES.map((s) => by[s]?.shown ?? null), worst = Math.min(...shown);
    const tipOk = TAIL_SIZES.every((s) => (by[s]?.tips || []).every((tp) => tp.widthPx <= by[s].widthPx + 0.5));
    const tips = TAIL_SIZES.map((s) => (by[s]?.tips || []).map((tp) => tp.widthPx + '/' + by[s].widthPx + ' px').join(' ')).join(', ');
    if (line) ok(`${id}: its tail shows ${shown.join(' / ')} from the play camera (${TAIL_SIZES.join(' / ')}; at least ${TAIL_MIN})${t0.tips.length ? `; tip no wider than the tail (tip/tail ${tips})` : ''}`, worst >= TAIL_MIN && tipOk, by);
    else ok(`${id}: a short or flat tail (not a line: under 2x as long as wide), shows ${shown.join(' / ')}${t0.tips.length ? `; tip no wider than the tail (${tips})` : ''}`, tipOk, by);
  }
  const lines = rows.filter(([, by]) => by[TAIL_SIZES[0]].line), worst = lines.map(([id, by]) => [id, Math.min(...TAIL_SIZES.map((s) => by[s].shown))]).sort((a, b) => a[1] - b[1]);
  console.log('  tails ' + JSON.stringify(Object.fromEntries(rows.map(([id, by]) => [id, TAIL_SIZES.map((s) => by[s]?.shown)]))));
  ok(`tails: ${lines.filter(([, by]) => TAIL_SIZES.every((s) => by[s].shown >= TAIL_MIN)).length}/${lines.length} line tails show at least ${TAIL_MIN} at all three sizes (worst: ${worst[0]?.[0]} ${worst[0]?.[1]})`, worst.every(([, v]) => v >= TAIL_MIN), worst);
  return out;
}

// ---- keyboard only (real time, CDP key events), after PLAY is clicked with a real mouse
const KEYS = { Space: [' ', 32], Enter: ['Enter', 13], Tab: ['Tab', 9], Escape: ['Escape', 27], ArrowRight: ['ArrowRight', 39], ShiftLeft: ['Shift', 16], KeyW: ['w', 87], KeyQ: ['q', 81], KeyV: ['v', 86], KeyB: ['b', 66], KeyH: ['h', 72] };
async function runKeys(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const st = () => C.ev('window.__ww.state()');
  const down = (code) => { const [k, vk] = KEYS[code]; return C.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, location: code === 'ShiftLeft' ? 1 : 0, ...(k.length === 1 || k === 'Enter' ? { text: k === 'Enter' ? '\r' : k } : {}) }); };
  const up = (code) => { const [k, vk] = KEYS[code]; return C.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, location: code === 'ShiftLeft' ? 1 : 0 }); };
  const key = async (code, hold = 50) => { await down(code); await sleep(hold); await up(code); await sleep(180); };
  // #422: what the game does in its own steps (a jump, a walk, a power) is waited for in steps (1/60 s of game time), not in wall
  // time: it runs at most 4 steps a frame, so on a busy machine a second of wall time can hold far fewer than 60 of them.
  // Waits for n more steps (and, with ground, until the player has landed); gives up after 30 s, and late says so
  let late = '';
  const steps = async (n, ground = false) => { const t0 = (await st()).ticks, w0 = Date.now(); let q;
    for (;;) { q = await st(); if (q.ticks >= t0 + n && (!ground || q.grounded)) return q;
      if (Date.now() - w0 > 30000) { late = `; the game ran only ${q.ticks - t0} of ${n} steps in 30 s${ground ? ', on the ground: ' + q.grounded : ''}, so this couldn't be judged`; return q; } await sleep(25); } };
  const r = await C.ev(`(() => { const r = document.getElementById('playBtn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await C.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await sleep(400);
  let s = await st();
  ok(`a mouse click on PLAY starts (${s.screen}; focus left on: ${s.focus})`, s.screen === 'play', s);
  await key('Space'); s = await steps(42, true);   // 42 steps: 0.7 s, past the landing, so a second jump would show
  ok(`then Space jumps (once: ${s.jumps}), not swallowed by the PLAY button${late}`, s.jumps === 1 && !late, s);
  // W held: 10 steps to get going, then 60 or more measured while it's still down. The guy walks 6 m/s (written here, not read from
  // the page, so a page with a slower walk fails), straight ahead of the camera
  const WALK = 6; late = ''; const w0 = Date.now();
  await down('KeyW'); const a0 = await steps(10); s = await steps(60); await up('KeyW'); await sleep(180);
  const n = s.ticks - a0.ticks, dx = s.x - a0.x, dz = s.z - a0.z, dist = Math.hypot(dx, dz), speed = dist / (n / 60), ahead = (dx * Math.sin(a0.camYaw) + dz * Math.cos(a0.camYaw)) / (dist || 1);
  ok(`W walks: ${dist.toFixed(1)} m in ${n} game steps, ${speed.toFixed(2)} m/s (${WALK} within 5%), straight ahead (${ahead.toFixed(3)} of it; at least 0.99); ${((Date.now() - w0) / 1000).toFixed(1)} s by the wall clock${late}`, !late && Math.abs(speed / WALK - 1) <= 0.05 && ahead >= 0.99, { a0, s });
  await C.ev(`window.__ww.meet('rabbit'), window.__ww.meet('fox')`);
  await key('KeyQ'); s = await st();
  ok(`Q opens the wheel once (${s.overlay}, ${s.wheels})`, s.overlay === 'wheel' && s.wheels === 1, s);
  const c0 = s.changes; for (let i = 0; i < 11; i++) await key('ArrowRight', 20);
  const sel = await C.ev(`document.querySelector('.wslot.sel')?.dataset.id`);
  await key('Enter'); s = await st();
  ok(`arrows pick the rabbit in the wheel (${sel}) and Enter changes once (${s.changes - c0}): ${s.form}`, sel === 'rabbit' && s.form === 'rabbit' && s.changes - c0 === 1 && !s.overlay, s);
  late = ''; await steps(1, true); await key('ShiftLeft'); s = await steps(54);   // the rabbit's hop needs the ground; 54 steps: 0.9 s, past its 0.6 s wait
  ok(`Shift uses the power once (${s.powers})${late}`, s.powers === 1 && !late, s);
  await key('KeyV'); const fp = (await st()).fp; await key('KeyV'); s = await st();
  ok(`V toggles the view (${fp} then ${s.fp}, ${s.views} presses)`, fp === true && s.fp === false && s.views === 2, s);
  await key('KeyB'); s = await st(); const f0 = s.focus;
  await key('Enter'); s = await st();
  ok(`B opens the book with the first met card focused (${f0}); Enter on it changes (${s.form})`, f0 === 'fox' && s.form === 'fox' && !s.overlay && s.books === 1, s);
  await key('KeyH'); s = await st();
  ok(`H changes back to human (${s.form})`, s.form === 'human', s);
  await key('Escape'); s = await st(); const p1 = s.overlay, foc = s.focus;
  await key('Tab'); const foc2 = (await st()).focus; await key('Enter'); s = await st();
  ok(`Esc pauses (${p1}, focus ${foc}); Tab moves to ${foc2}; Enter opens the book (${s.overlay})`, p1 === 'pause' && foc === 'resumeBtn' && foc2 === 'pBookBtn' && s.overlay === 'book' && s.books === 2, s);
  await key('Escape'); const o1 = (await st()).overlay; await key('Escape'); const o2 = (await st()).overlay; await key('Enter'); s = await st();
  ok(`Esc closes the book (${o1}), Esc pauses again (${o2}), Enter on PLAY resumes (${s.overlay}; paused ${s.pauses} times)`, o1 === null && o2 === 'pause' && s.overlay === null && s.pauses === 2, s);
  return out;
}

// ---- gamepad only (real time): a stand-in navigator.getGamepads the script presses buttons on
async function runGamepad(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    // the game reads the pad once a frame; headless frames can be 50-450 ms apart, so a button is set and then held until the game
    // has read it in that state (a real press lasts longer than a frame; a fixed short hold could fall between two reads, #341)
    let reads = 0; const seen = (k, t0 = performance.now()) => new Promise((ok, no) => { const t = setInterval(() => { if (reads > k) { clearInterval(t); ok(true); } else if (performance.now() - t0 > 10000) { clearInterval(t); no(new Error('the game did not read the pad for 10 s')); } }, 5); });
    window.__pad = pad; window.__padSet = (n, on) => { pad.buttons[n].pressed = on; return seen(reads); }; window.__padAxis = (i, v) => { pad.axes[i] = v; return seen(reads); };
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => { reads++; return [pad, null, null, null]; } }); })();` });
  await C.open(1280, 800, false);
  const st = () => C.ev('window.__ww.state()');
  const press = async (n, hold = 120) => { await Promise.all([C.ev(`window.__padSet(${n}, true)`), sleep(hold)]); await C.ev(`window.__padSet(${n}, false)`); await sleep(200); };
  // a stick is held for game time (ticks of 1/60 s, which is what moves and turns you), not wall time: slow frames run fewer ticks
  const hold = async (i, v, ticks) => { await C.ev(`window.__padAxis(${i}, ${v})`); const t0 = (await st()).ticks;
    for (let k = 0; k < 600 && (await st()).ticks < t0 + ticks; k++) await sleep(25);
    await C.ev(`window.__padAxis(${i}, 0)`); };
  const A = 0, B = 1, X = 2, Y = 3, RB = 5, BACK = 8, START = 9, DOWN = 13, RIGHT = 15;
  await press(A); let s = await st();
  ok(`A on the title starts (${s.screen})`, s.screen === 'play', s);
  const a0 = { x: s.x, z: s.z }; await hold(1, -1, 60); await sleep(150); s = await st();
  const y0 = s.camYaw; await hold(2, 1, 30); await sleep(150); const s2 = await st();
  ok(`the left stick walks (${Math.hypot(s.x - a0.x, s.z - a0.z).toFixed(1)} m), the right stick looks (yaw ${y0.toFixed(2)} -> ${s2.camYaw.toFixed(2)})`, Math.hypot(s.x - a0.x, s.z - a0.z) > 3 && s2.camYaw < y0 - 0.3, { s, s2 });
  await press(A); await sleep(700); s = await st();
  ok(`A jumps once (${s.jumps})`, s.jumps === 1, s);
  await C.ev(`window.__ww.meet('rabbit'), window.__ww.meet('fox')`);
  await press(Y); s = await st();
  ok(`Y opens the wheel once (${s.overlay}, ${s.wheels})`, s.overlay === 'wheel' && s.wheels === 1, s);
  const c0 = s.changes; for (let i = 0; i < 11; i++) await press(RIGHT, 60);
  const sel = await C.ev(`document.querySelector('.wslot.sel')?.dataset.id`); await press(A); s = await st();
  ok(`the d-pad picks the rabbit (${sel}) and A changes once (${s.changes - c0}): ${s.form}`, sel === 'rabbit' && s.form === 'rabbit' && s.changes - c0 === 1 && !s.overlay, s);
  await press(X); await sleep(900); s = await st();
  ok(`X uses the power once (${s.powers})`, s.powers === 1, s);
  await press(RB); const fp = (await st()).fp; await press(RB); s = await st();
  ok(`RB toggles the view (${fp} then ${s.fp})`, fp === true && s.fp === false && s.views === 2, s);
  await press(BACK); s = await st(); const f0 = s.focus; await press(A); s = await st();
  ok(`Back opens the book (first met card focused: ${f0}); A changes (${s.form})`, f0 === 'fox' && s.form === 'fox' && !s.overlay && s.books === 1, s);
  await press(START); s = await st(); const p1 = s.overlay; await press(DOWN); const foc = (await st()).focus; await press(A); const o1 = (await st()).overlay; await press(B); const o2 = (await st()).overlay;
  ok(`Start pauses (${p1}); the d-pad moves to ${foc}; A opens the book (${o1}); B goes back to play (${o2})`, p1 === 'pause' && foc === 'pBookBtn' && o1 === 'book' && o2 === null, { p1, foc, o1, o2 });
  await press(START); await press(A); s = await st();
  ok(`Start then A on PLAY resumes (${s.overlay}; paused ${s.pauses} times); the touch controller stays hidden (${s.touch.showing})`, s.overlay === null && s.pauses === 2 && !s.touch.showing && s.gamepadUsed > 0, s);
  return out;
}

// ---- device lenses: controls, wheel and book at each size (touch mode)
const LAYOUT = String.raw`(() => { const W = innerWidth, H = innerHeight;
  const vis = (e) => { if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; };
  // round things (the controller's rings, the wheel's slots) are circles; everything else is its box
  const box = (e) => { const r = e.getBoundingClientRect(); return { n: e.dataset.tp || e.dataset.id || e.id || e.className, l: r.left, t: r.top, r: r.right, b: r.bottom, round: getComputedStyle(e).borderRadius === '50%' }; };
  const on = (q) => q.l >= -0.5 && q.t >= -0.5 && q.r <= W + 0.5 && q.b <= H + 0.5;
  const circ = (p) => ({ x: (p.l + p.r) / 2, y: (p.t + p.b) / 2, r: (p.r - p.l) / 2 });
  const hit = (p, q) => {
    if (!(p.l < q.r - 0.5 && q.l < p.r - 0.5 && p.t < q.b - 0.5 && q.t < p.b - 0.5)) return false;
    if (p.round && q.round) { const a = circ(p), b = circ(q); return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.5; }
    if (p.round || q.round) { const c = circ(p.round ? p : q), s = p.round ? q : p; const dx = Math.max(s.l - c.x, 0, c.x - s.r), dy = Math.max(s.t - c.y, 0, c.y - s.b); return Math.hypot(dx, dy) < c.r - 0.5; }
    return true;
  };
  const pairs = (list) => { const o = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (hit(list[i], list[j])) o.push(list[i].n + ' x ' + list[j].n); return o; };
  const scroll = { x: document.documentElement.scrollWidth - W, y: document.documentElement.scrollHeight - H };
  return { W, H, vis, box, on, pairs, scroll };
})()`;
async function runSize(C, size) {
  const [w, h] = size.split('x').map(Number), out = [], ok = (name, pass, got) => { out.push({ name: size + ': ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(w, h, true);
  await C.ev(String.raw`(() => { ${H} W.start(); W.meet('fox'); W.meet('cow'); W.meet('eagle'); W.become('fox'); return true; })()`);
  await C.tap(Math.round(w * 0.75), Math.round(h * 0.3)); await sleep(500);   // a touch on empty ground: touch mode on
  let r = await C.ev(String.raw`(() => { const L = ${LAYOUT};
    const els = [...document.querySelectorAll('.tp-root .tp-ring.tp-stick, .tp-root .tp-btn, .tp-root .tp-pause, #formChip, #bookChip')].filter(L.vis), boxes = els.map(L.box);
    return { n: boxes.length, off: boxes.filter((q) => !L.on(q)).map((q) => q.n), hits: L.pairs(boxes), scroll: L.scroll, showing: window.__ww.state().touch.showing, boxes }; })()`);
  ok(`${r.n} controls (stick, ${r.n - 4} buttons, pause, 2 HUD chips) all on screen, none overlapping, no scroll (${r.scroll.x}, ${r.scroll.y})`, r.showing && r.n === 8 && !r.off.length && !r.hits.length && r.scroll.x <= 0 && r.scroll.y <= 0, r);
  await sleep(300); await C.shot(`size-${size}-play`);
  await C.ev(`window.__ww.openWheel()`); await sleep(300);
  r = await C.ev(String.raw`(() => { const L = ${LAYOUT}; const slots = [...document.querySelectorAll('#ring .wslot')].map(L.box), x = L.box(document.getElementById('wheelX')), nm = L.box(document.getElementById('wname'));
    window.__ww.closeOverlay(); window.__ww.meet('polarbear'); window.__ww.openWheel(); const wn = document.querySelector('#ring .wslot[data-id="polarbear"]'); wn.dispatchEvent(new Event('pointerenter')); const nm2 = L.box(document.getElementById('wname'));   // the longest name showing
    return { n: slots.length, size: Math.round(slots[0].r - slots[0].l), grid: Math.abs(slots[1].t - slots[2].t) < 1, off: [...slots, x, nm, nm2].filter((q) => !L.on(q)).map((q) => q.n), hits: [...L.pairs([...slots, x, nm]), ...L.pairs([...slots, x, nm2])], scroll: L.scroll }; })()`);
  ok(`the wheel fits: ${r.n} slots of ${r.size} px${r.grid ? ' (a grid: no room for the rings)' : ''}, all on screen, none overlapping each other, the close button or the name`, r.n === N_ANIMALS + 1 && r.size >= 44 && !r.off.length && !r.hits.length && r.scroll.x <= 0 && r.scroll.y <= 0, r);
  await C.shot(`size-${size}-wheel`);
  await C.ev(`window.__ww.closeOverlay(); window.__ww.openBook()`); await sleep(300);
  r = await C.ev(String.raw`(() => { const L = ${LAYOUT}; const cards = [...document.querySelectorAll('#grid .card')].map(L.box), x = L.box(document.getElementById('bookX')), hd = L.box(document.getElementById('bookHead').querySelector('span'));
    return { n: cards.length, size: Math.round(cards[0].r - cards[0].l), off: [...cards, x, hd].filter((q) => !L.on(q)).map((q) => q.n), hits: L.pairs([...cards, x, hd]), scroll: L.scroll }; })()`);
  ok(`the book fits: ${r.n} cards of ${r.size} px, all on screen, none overlapping each other, the close button or the title`, r.n === N_ANIMALS && r.size >= 44 && !r.off.length && !r.hits.length && r.scroll.x <= 0 && r.scroll.y <= 0, r);
  await C.shot(`size-${size}-book`);
  await C.ev(`window.__ww.closeOverlay(); window.__ww.openPause()`); await sleep(300);
  r = await C.ev(String.raw`(() => { const L = ${LAYOUT}; const b = [...document.querySelectorAll('#pause .big')].filter(L.vis).map(L.box); return { n: b.length, off: b.filter((q) => !L.on(q)).map((q) => q.n), hits: L.pairs(b), minH: Math.min(...b.map((q) => q.b - q.t)) }; })()`);
  ok(`the pause menu fits: ${r.n} buttons on screen, ${Math.round(r.minH)} px tall, none overlapping`, r.n >= 3 && !r.off.length && !r.hits.length && r.minH >= 44, r);
  await C.ev(`window.__ww.closeOverlay()`);
  return out;
}

async function runSmoke(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const r = await C.ev(String.raw`(() => { ${H} W.manual(true); W.start(); W.step(60); return { s: S(), info: W.info(), r: W.render() }; })()`);
  ok('loads', !!r.s, r);
  console.log(JSON.stringify(r).slice(0, 1500));
  await C.shot('smoke');
  return out;
}

async function main() {
  await serve();
  const all = []; const unfinished = [];
  for (const run of runs) {
    const S = launch(); const t0 = Date.now(); let timer;
    try {
      const C = await connect(S);
      const job = run === 'smoke' ? runSmoke(C) : run === 'walk' ? runWalk(C) : run === 'frames' ? runFrames(C) : run === 'biomes' ? runBiomes(C) : run === 'forms' ? runForms(C) : run === 'touch' ? runTouch(C) : run === 'keys' ? runKeys(C) : run === 'gamepad' ? runGamepad(C) : run === 'anatomy' ? runAnatomy(C) : run === 'tails' ? runTails(C) : run === 'w4' ? runW4(C) : runSize(C, run);
      const res = await Promise.race([job, new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS / 60000} min: killed`)), RUN_TIMEOUT_MS); })]);
      res.push({ name: run + ': no page errors', pass: C.errs.length === 0, got: C.errs.length ? C.errs.slice(0, 10) : undefined });
      all.push(...res);
      const bad = res.filter((r) => !r.pass);
      if (!json) {
        console.log(`${run}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
        for (const r of res) if (r.pass) console.log('  ok   ' + r.name);
        for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1500));
      }
    } catch (e) {
      unfinished.push(run + ': ' + (e?.message || e));
      if (!json) console.log(`${run}: did not finish: ${e?.message || e}`);
    } finally { clearTimeout(timer); await kill(S); }
  }
  const failed = all.filter((r) => !r.pass);
  if (json) console.log(JSON.stringify({ page, runs, checks: all, failed: failed.length, unfinished }, null, 1));
  else console.log(`${page}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}

let code = 2;
try { code = await main(); }
catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await kill(shared); closeServer(); }
process.exit(code);
