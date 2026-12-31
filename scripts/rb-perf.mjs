#!/usr/bin/env node
// Robot Battle #342: what a frame costs, headless, in six scenes, so a refactor slice that moves code can be read against the
// base (default: this page alone; --base REF also runs the base's page and prints both). Through window.__rb with manual
// ticks: after a warm-up, each frame is one __rb.step(1) (a tick of the game, plus the state() it returns) and one
// __rb.render(), each timed with performance.now(); printed per scene: the median and 95th-percentile ms of the step, the
// render and the two together, one render's draw calls and triangles, and the robots out. Also the time to the first frame
// (navigation to the first animation frame with window.__rb up). Scenes, at 1180 x 820 with touch (an iPad's landscape):
//   meadow   - meadow wave 1 (Guest, as the game starts);
//   wave     - a full wave: wave 9 brought out after wave 1 is cleared (19 robots);
//   city     - the world, standing in a city chunk;
//   cave     - the world, at the back of a cave;
//   garage   - the garage open from the pause screen (its bay is what renders);
//   two      - two players in the world, together: two pages, each its own headless Chrome, their WebSockets a stand-in whose
//              frames this process passes between them by the relay's rules (class Rooms, as scripts/rb-world-battle.mjs);
//              timed on the first page, with the friend's mech in view, while the second page runs too.
//              Between the runs of timed frames, untimed, each page finishes its drawing and hears the other again (#406: see
//              twoScene). Tried up to 3 times if the two pages lose their line; every attempt is printed, and three lost is a failure.
// The render time is the main thread's side of a frame (three.js walking the scene and handing WebGL its calls), not the
// GPU's drawing, which the browser does after. The numbers are this machine's (software GL, headless): read them against each other (head against base, scene against
// scene), never against the iPad. The iPad's own reading is the page's ?perf overlay (#342 G). This prints numbers and
// fails only if a scene could not be set up or a page threw.
// Pages are served by this script through the DevTools Fetch domain on http://rb.test (no port opened): the page from its
// path, the base's from git (git archive into a temporary folder, deleted on exit), anything else from the page's folder,
// else the repo. Each Chrome is muted, not detached, and killed with its profile deleted on every way out.
//
// Usage:
//   node scripts/rb-perf.mjs                          # ./robot-battle.html, every scene
//   node scripts/rb-perf.mjs path.html --base REF     # another page; also the base's page, scene by scene
//   node scripts/rb-perf.mjs --scene city --frames 300 --json
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 if every scene ran with no page errors; 1 if one could not be set up or a page threw; 2 if it could not run.
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCENES = ['meadow', 'wave', 'city', 'cave', 'garage', 'two'];
const TWO_TRIES = 3;
const args = process.argv.slice(2);
let json = false, target = null, baseRef = null, frames = 180; const picked = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--base') baseRef = args[++i];
  else if (args[i] === '--scene') picked.push(args[++i]);
  else if (args[i] === '--frames') frames = Math.max(20, parseInt(args[++i], 10) || 180);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const scenes = picked.length ? picked : SCENES;
for (const s of scenes) if (!SCENES.includes(s)) { console.error('no such scene: ' + s + ' (' + SCENES.join(', ') + ')'); process.exit(2); }
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'robot-battle.html'));
const pageDir = path.dirname(page);
const HOST = 'http://rb.test';

// ---- the base's files, from git
let baseDir = null;
const cleanBase = () => { if (baseDir) try { fs.rmSync(baseDir, { recursive: true, force: true }); } catch {} };
if (baseRef) {
  baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-perf-base-'));
  try {
    for (const p of ['robot-battle.html', 'robot-battle']) {
      let tar; try { tar = execFileSync('git', ['-C', repo, 'archive', baseRef, p], { maxBuffer: 256e6, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { if (p === 'robot-battle.html') throw new Error('no robot-battle.html at ' + baseRef); continue; }
      execFileSync('tar', ['-x', '-C', baseDir], { input: tar });
    }
  } catch (e) { console.error('could not read the base: ' + e.message); cleanBase(); process.exit(2); }
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
// /<side>/<path>: side 'head' (the page's folder) or 'base' (the base's), else the repo
function fileFor(u) {
  const m = /^\/(base|head)\/(.+)$/.exec(u); if (!m || (m[1] === 'base' && !baseDir)) return null;
  if (m[1] === 'head' && m[2] === 'robot-battle.html') return page;
  const rel = path.normalize(m[2]).replace(/^(\.\.[/\\])+/, '');
  for (const root of [m[1] === 'base' ? baseDir : pageDir, repo]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const b of [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')]) {
    if (!fs.existsSync(b)) continue;
    for (const d of fs.readdirSync(b).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse())
      for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) { const p = path.join(b, d, sub); if (fs.existsSync(p)) return p; }
  }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  throw new Error('no Chrome found: set CHROME=/path/to/chrome');
}
const chromeBin = findChrome();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the relay's rules (scripts/ww-relay.mjs, as scripts/rb-world-battle.mjs has them), between this process's two ends
const MAX_MSG = 4096, ROOM_SIZE = 2, CODE_LEN = 4, CODE_ICONS = 8;
const RESERVED = new Set(['host', 'join', 'leave', 'room', 'err', 'peer-join', 'peer-left']);
const Rooms = {
  map: new Map(),
  key: (code) => (Array.isArray(code) && code.length === CODE_LEN && code.every((c) => Number.isInteger(c) && c >= 0 && c < CODE_ICONS) ? code.join('-') : null),
  host(p) {
    this.leave(p);
    let code, k; do { code = Array.from({ length: CODE_LEN }, () => crypto.randomInt(CODE_ICONS)); k = code.join('-'); } while (this.map.has(k));
    const room = { code, peers: [p] }; this.map.set(k, room); p.room = room; p.you = 0; p.send({ t: 'room', code, you: 0 });
  },
  join(p, code) {
    const k = this.key(code), room = k && this.map.get(k);
    if (!room) { p.send({ t: 'err', why: 'nocode' }); return; }
    if (room.peers.includes(p)) { p.send({ t: 'room', code: room.code, you: p.you }); return; }
    if (room.peers.length >= ROOM_SIZE) { p.send({ t: 'err', why: 'full' }); return; }
    this.leave(p);
    p.you = room.peers.some((o) => o.you === 0) ? 1 : 0; room.peers.push(p); p.room = room;
    p.send({ t: 'room', code: room.code, you: p.you, peers: room.peers.length });
    for (const o of room.peers) if (o !== p) o.send({ t: 'peer-join' });
  },
  leave(p) { const room = p.room; if (!room) return; p.room = null; room.peers = room.peers.filter((o) => o !== p); for (const o of room.peers) o.send({ t: 'peer-left' }); },
};
class Peer {
  constructor(raw, shut) { this.raw = raw; this.shut = shut; this.room = null; }
  send(m) { this.raw(typeof m === 'string' ? m : JSON.stringify(m)); }
  got(text) {
    if (Buffer.byteLength(text) > MAX_MSG) { this.shut(1009); return; }
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'host') return Rooms.host(this); if (m.t === 'join') return Rooms.join(this, m.code); if (m.t === 'leave') return Rooms.leave(this);
    if (RESERVED.has(m.t) || !this.room) return;
    for (const o of this.room.peers) if (o !== this) o.send(text);
  }
  gone() { Rooms.leave(this); }
}
// in the page, before its own scripts: the stand-in socket
const INJECT = `(() => {
  if (location.origin !== '${HOST}') return;
  const socks = new Map(); let n = 0;
  class Stand { constructor(u) { this.url = u; this.readyState = 0; this.id = ++n; socks.set(this.id, this); __wire(JSON.stringify({ id: this.id, op: 'open', u })); }
    send(s) { if (this.readyState === 1) __wire(JSON.stringify({ id: this.id, op: 'msg', s })); }
    close() { if (this.readyState < 2) { this.readyState = 3; __wire(JSON.stringify({ id: this.id, op: 'close' })); } } }
  window.WebSocket = Stand;
  window.__toPage = (id, op, s) => setTimeout(() => { const w = socks.get(id); if (!w) return; if (op === 'open') { w.readyState = 1; w.onopen?.({}); } else if (op === 'msg') { if (w.readyState === 1) w.onmessage?.({ data: s }); } else { if (w.readyState === 3) return; w.readyState = 3; w.onclose?.({ code: 1006 }); } });
  // the time to the first frame: navigation to the first animation frame with window.__rb up
  const ff = () => { if (window.__rb) window.__firstFrame = performance.now(); else requestAnimationFrame(ff); }; requestAnimationFrame(ff);
})();`;

const live = new Set();
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-perf-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1180,820', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  chrome.on('error', () => {});
  const S = { chrome, prof, exited: false, ws: null, cleaned: false };
  chrome.on('exit', () => { S.exited = true; });
  live.add(S); return S;
}
function killSync(S) { if (!S || S.cleaned) return; S.cleaned = true; try { S.ws?.close(); } catch {} try { S.chrome.kill('SIGKILL'); } catch {} try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {} live.delete(S); }
async function kill(S) { if (!S || S.cleaned) return; try { S.chrome.kill('SIGKILL'); } catch {} for (let i = 0; i < 50 && !S.exited; i++) await sleep(20); killSync(S); }
const killAll = () => Promise.all([...live].map(kill));
process.on('exit', () => { for (const S of [...live]) killSync(S); cleanBase(); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { killAll().finally(() => { cleanBase(); process.exit(code); }); });
const HARD_TIMEOUT_MS = 5 * 60 * 1000;   // (per scene; reset at each)
let hard = null;
const armHard = () => { clearTimeout(hard); hard = setTimeout(() => { console.error(`hard timeout: a scene over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); killAll().finally(() => { cleanBase(); process.exit(124); }); }, HARD_TIMEOUT_MS); hard.unref(); };

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(), errs = [], peers = new Map(); const C = { errs };
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const toPage = (i, op, s) => send('Runtime.evaluate', { expression: `window.__toPage && __toPage(${i}, '${op}', ${JSON.stringify(s ?? '')})` });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.bindingCalled') {
      const w = JSON.parse(m.params.payload);
      if (w.op === 'open') { const p = new Peer((s) => toPage(w.id, 'msg', s), () => { toPage(w.id, 'close'); p.gone(); }); peers.set(w.id, p); toPage(w.id, 'open'); }
      else if (w.op === 'msg') peers.get(w.id)?.got(w.s);
      else { peers.get(w.id)?.gone(); peers.delete(w.id); }
    }
    else if (m.method === 'Fetch.requestPaused') {
      const u = new URL(m.params.request.url), rid = m.params.requestId;
      if (u.origin !== HOST) { send('Fetch.continueRequest', { requestId: rid }); return; }
      const name = decodeURIComponent(u.pathname), f = fileFor(name);
      if (!f) { send('Fetch.fulfillRequest', { requestId: rid, responseCode: 404, body: '' }); return; }
      let body = fs.readFileSync(f);
      if (/\/robot-battle\.html$/.test(name)) { const s = body.toString('utf8'), i = s.indexOf('<head>'); body = Buffer.from(s.slice(0, i + 6) + '\n<script>window.WW_RELAY={v:1}</script>' + s.slice(i + 6)); }
      send('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: [{ name: 'content-type', value: TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }, { name: 'x-content-type-options', value: 'nosniff' }], body: body.toString('base64') });
    }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text);
  };
  const ev = C.ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error('page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Runtime.addBinding', { name: '__wire' });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: INJECT }); await send('Fetch.enable', { patterns: [{ urlPattern: HOST + '/*' }] });
  C.open = async (side) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    for (const p of peers.values()) p.gone(); peers.clear();
    await send('Page.navigate', { url: 'about:blank' }); await sleep(100);
    await send('Page.navigate', { url: `${HOST}/${side}/robot-battle.html` });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__rb && window.__firstFrame > 0').catch(() => false)) return ev('window.__firstFrame'); }
    throw new Error('page did not load window.__rb: ' + side);
  };
  C.js = (b) => ev(`(() => { const R = window.__rb, G = R.Game; ${b} })()`);
  return C;
}

// ---- in the page: a fresh device with two made-up players, then each scene's setup
const KIDS = [{ id: 'tester', name: 'Tester', icon: 'bow', hex: '#3fb4ff', ladder: 'check', wiring: 'math', created: 1 }, { id: 'robo', name: 'Robo', icon: 'sun', hex: '#ff8a1f', ladder: 'start', wiring: 'math', created: 2 }];
const FRESH = `localStorage.clear(); localStorage.setItem('robotbattle.profiles', ${JSON.stringify(JSON.stringify(KIDS))}); return 1;`;
const tough = `const m = G.humans[0].mech; m.maxHealth = m.health = 1e6;`;
// every robot out down and stripped, as a player would (scripts/rb-wave-picker.mjs's clearWave), until the wave reads cleared
const CLEAR = `const foes = () => G.robots.filter((r) => r.state !== 'ally'); const clear = () => { for (let p = 0; p < 8 && foes().length; p++) { for (const r of foes()) {
    if (r.state !== 'down') R.damage(r.id, 1e6, 'gun'); if (r.state === 'down') { R.teleport(0, r.pos.x + 2.5, r.pos.z); R.choose(r.id, 'parts', undefined, [r.parts[0]]); } } R.Waves.check(); } };`;
const SETUP = {
  meadow: `R.player('guest'); R.start(0); R.manual(true); ${tough} R.step(30);   // (starting brings wave 1 out)
    return G.wave === 1 ? { wave: G.wave, robots: G.robots.length } : { none: 'wave 1 was not out (wave ' + G.wave + ')' };`,
  wave: `R.player('guest'); R.start(0); R.manual(true); ${CLEAR} clear(); R.waveTo(8); clear(); const n = R.nextWave(); ${tough} R.step(30);
    return n.ok ? { wave: G.wave, robots: G.robots.length } : { none: 'wave 9 did not come out: ' + n.why };`,
  city: `R.player('tester'); R.world(true); R.start(0); R.manual(true); ${tough}
    let at = null; for (let r = 0; r < 4000 && !at; r += 60) for (let a = 0; a < 24 && !at; a++) { const x = Math.round(Math.cos(a * Math.PI / 12) * r), z = Math.round(Math.sin(a * Math.PI / 12) * r), w = R.worldAt(x, z); if (w.place === 'city' && !w.cave) at = { x, z }; }
    if (!at) return { none: 'no city found' }; R.worldGo(at.x, at.z); R.step(30); return { at, place: R.worldAt(at.x, at.z).place, robots: G.robots.length };`,
  cave: `R.player('tester'); R.world(true); R.start(0); R.manual(true); ${tough}
    const c = R.worldCaves(1200)[0]; if (!c) return { none: 'no cave found' }; R.worldGo(c.bx, c.bz); R.step(30); return { at: { x: c.bx, z: c.bz }, cave: R.worldAt(c.bx, c.bz).cave, robots: G.robots.length };`,
  garage: `R.player('tester'); R.start(0); R.manual(true); document.dispatchEvent(new Event('pointerlockchange')); const g = R.garage(true); R.step(5);
    return g.on ? { garage: g.tab, robots: G.robots.length } : { none: 'the garage did not open: ' + (g.why || '?') };`,
};
// frames timed: n of step(1) then render(), after a warm-up of `warm`; raw: the samples too (the two-player scene pools its runs)
const MEASURE = (n, warm = 30, raw = false) => `const st = [], rd = [], fr = []; for (let i = 0; i < ${warm}; i++) { R.step(1); R.render(); }
  for (let i = 0; i < ${n}; i++) { const t0 = performance.now(); R.step(1); const t1 = performance.now(); R.render(); const t2 = performance.now(); st.push(t1 - t0); rd.push(t2 - t1); fr.push(t2 - t0); }
  const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2); };
  const I = R.renderer.info; I.autoReset = false; I.reset(); R.render(); const calls = I.render.calls, tris = I.render.triangles; I.autoReset = true;
  return { step: [q(st, 0.5), q(st, 0.95)], render: [q(rd, 0.5), q(rd, 0.95)], frame: [q(fr, 0.5), q(fr, 0.95)], calls, tris, robots: G.robots.length, n: ${n}${raw ? ', raw: { st, rd, fr }' : ''} };`;
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2); };

async function scene(side, name) {
  if (name === 'two') return twoScene(side);
  const S = launch(); armHard();
  try {
    const C = await connect(S);
    await C.open(side); await C.js(FRESH).catch(() => {}); await sleep(300);
    const first = await C.open(side);
    const setup = await C.js(SETUP[name]);
    if (setup?.none) return { error: setup.none, errs: C.errs };
    const m = await C.js(MEASURE(frames));
    return { ...m, firstFrame: +first.toFixed(0), setup, errs: [...C.errs] };
  } finally { await kill(S); }
}
// two players: both pages in the world near each other, together through the stand-in relay; timed on A in runs of 10
// frames, B stepping and the wire carrying frames between runs.
// #406: software WebGL takes far longer to draw a frame than the page takes to ask for it, so after a run of renders the page
// stands still until its drawing is done (40 frames: 6 s on a quiet machine, 35 s on a busy one). A render sent to it meanwhile
// ran before the friend's waiting messages were let in, so the game saw a line quiet for over 8 s (TWO.silent) and dropped it.
// Joining drew too, and one stand-still could use up the wait: page B then joined with no code, or was never seen together.
// So nothing is drawn while a page still has drawing to do (DRAWN) or hasn't heard its friend since (heard). Neither is timed.
const DRAWN = `R.renderer.setRenderTarget(null); { const gl = R.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }`;
// how long a page may hear nothing before it draws anyway, so that the game's own 8 s rule judges the line: a line really lost is
// still lost here. The looks are counted too, so that time a page stood still isn't taken for silence
const QUIET_MS = 12000, LOOKS = 100;
async function twoScene(side) {
  const SA = launch(), SB = launch(); armHard();
  try {
    const [A, B] = await Promise.all([connect(SA), connect(SB)]);
    for (const C of [A, B]) { await C.open(side); await C.js(FRESH).catch(() => {}); }
    await sleep(300);
    const first = await A.open(side); await B.open(side);
    const both = (b) => Promise.all([A.js(b), B.js(b)]), errs = () => [...A.errs, ...B.errs];
    // game steps on both pages, nothing drawn, till f (at least ms, and at least LOOKS looks)
    const wait = async (ms, f) => { const t0 = Date.now(); for (let n = 1; ; n++) { await both(`G.paused || R.step(4); return 1;`); if (await f()) return true; if (Date.now() - t0 > ms && n >= LOOKS) return false; await sleep(25); } };
    const net = () => both('const s = R.twoStatus(); return { net: s.net, friend: !!s.peer?.m, got: s.got };');
    const tied = (l) => l.every((s) => s.net === 'together' && s.friend);
    const heard = async () => { const was = await net(), t0 = Date.now(); for (let n = 1; ; n++) { const l = await net(); if (!tied(l) || l.every((s, i) => s.got > was[i].got) || (Date.now() - t0 > QUIET_MS && n >= LOOKS)) return; await sleep(20); } };
    const draw = () => both(`G.paused || R.step(4); R.render(); ${DRAWN} return 1;`);
    await A.js(`R.player('tester'); R.world(true); R.start(0); R.manual(true); ${tough} R.worldGo(60, 60); return 1;`);
    await B.js(`R.player('robo'); R.world(true); R.start(0); R.manual(true); ${tough} R.worldGo(66, 60); return 1;`);
    for (let i = 0; i < 3; i++) await draw();   // (the world's first frames are the slowest: before there's a line to lose)
    await A.js(`R.two.host(); return 1;`);
    if (!(await wait(5000, () => A.js('return !!R.twoStatus().code;')))) return { error: 'the two pages did not get together: no code for the host', errs: errs() };
    const code = await A.js('return R.twoStatus().code;'); await B.js(`R.two.join(${JSON.stringify(code)}); return 1;`);
    if (!(await wait(8000, async () => tied(await net())))) return { error: 'the two pages did not get together: ' + JSON.stringify(await net()), errs: errs() };
    for (let i = 0; i < 3; i++) { await heard(); await draw(); }
    const runs = [], k = 10;
    for (let done = 0; done < frames; done += k) {
      await heard();
      runs.push(await A.js(`const out = (() => { ${MEASURE(k, done ? 0 : 30, true)} })(); ${DRAWN} return out;`));
      await heard();
      await B.js(`R.step(${k}); R.render(); ${DRAWN} return 1;`); await sleep(20);
      const l = await net(); if (!tied(l)) return { error: `the two pages fell apart while timed (${done + k} of ${frames} frames): ` + JSON.stringify(l), errs: errs() };
    }
    // (every run's samples pooled)
    const all = (f) => runs.flatMap((r) => r.raw[f]), two = (f) => [q(all(f), 0.5), q(all(f), 0.95)];
    const last = runs.at(-1), [st] = await net();
    return { step: two('st'), render: two('rd'), frame: two('fr'), calls: last.calls, tris: last.tris, robots: last.robots, n: runs.length * k, firstFrame: +first.toFixed(0), setup: { net: st.net, friend: st.friend }, errs: errs() };
  } finally { await Promise.all([kill(SA), kill(SB)]); }
}

const results = {}; let code = 0;
try {
  for (const name of scenes) for (const side of baseRef ? ['base', 'head'] : ['head']) {
    // (the two-player scene is tried up to TWO_TRIES times if its line is lost; the attempts are printed, and it fails if all are)
    let r, tries = 0;
    for (;;) {
      tries++; try { r = await scene(side, name); } catch (e) { r = { error: e.message, errs: [] }; }
      if (name !== 'two' || !r.error || !/did not get together|fell apart/.test(r.error) || tries >= TWO_TRIES) break;
      if (!json) console.log(`${name.padEnd(7)} ${baseRef ? side.padEnd(5) : ''}attempt ${tries} of ${TWO_TRIES} lost its line (${r.error}); trying again`);
    }
    if (name === 'two') r.attempts = tries;
    (results[name] ||= {})[side] = r;
    if (r.error || r.errs?.length) code = 1;
    if (!json) {
      const label = `${name.padEnd(7)} ${baseRef ? side.padEnd(5) : ''}`;
      if (r.error) console.log(`${label} could not run: ${r.error}`);
      else console.log(`${label}${r.attempts > 1 ? '(attempt ' + r.attempts + ') ' : ''}frame ${r.frame[0]} ms (p95 ${r.frame[1]})  step ${r.step[0]} (p95 ${r.step[1]})  render ${r.render[0]} (p95 ${r.render[1]})  ${r.calls} calls, ${r.tris} tris, ${r.robots} robots, first frame ${r.firstFrame} ms${r.errs.length ? '  PAGE ERRORS: ' + r.errs.slice(0, 3).join(' | ') : ''}`);
    }
  }
} catch (e) { console.error('could not run: ' + e.message); code = 2; }
if (json) console.log(JSON.stringify({ page, base: baseRef, frames, results }, null, 1));
else console.log(`perf (${path.relative(repo, page) || page}${baseRef ? ' and ' + baseRef : ''}, ${frames} frames a scene): ${code ? 'a scene failed' : 'every scene ran'}`);
clearTimeout(hard);
await killAll(); cleanBase();
process.exit(code);
