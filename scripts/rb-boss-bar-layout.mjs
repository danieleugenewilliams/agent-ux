#!/usr/bin/env node
// Robot Battle: the boss bar and the squad's health bars (#365). While a boss is up its bar shows in the HUD's top-right
// group, where the squad chips are; it used to take their place, so no squadmate's energy bar could be read in a boss fight.
//
// Headless Chrome (muted, not detached, killed with its profile deleted on every way out). Nothing listens: each page is
// answered from this repo through CDP (Fetch) at http://rb.test/, with the line the relay puts in it, and its WebSocket is a
// stand-in this process passes frames through by the relay's rules (taken, like scripts/rb-world-two.mjs, from
// scripts/ww-relay.mjs). The game runs on manual ticks; the boss and every foe are held still.
//
// At each size (phone, tablet and laptop, each way up) with the keys and with touch, the boss up is the one asked for and
// its bar shows, on screen; the squad (three squadmates, fixed through the hooks) all show, each chip and its energy bar
// (.mhp) on screen, and none of them overlaps the boss bar (the bar's own box and everything drawn in it, against each
// chip's own box and everything drawn in it); the bar and each chip clear the other HUD boxes and the touch controller.
//   waves  - a real start on each boss's wave: ?wave=5 (the Knight), ?wave=10 (the Centipede), ?wave=15 (Razor)
//   world  - the endless world, one player: each boss in turn 30 m off (in its bar's reach)
//   two    - two players (#167): two pages in one room, each with its own squad and a boss 30 m off; checked on both screens
//   calm   - #373: no boss up (the endless world, one player, every boss taken away): no bar shows, and each chip is on screen
//            and clear of the other HUD boxes, the reticle among them, with the ★ box on and then off
// #373: the page sets no viewport-fit=cover, so the safe-area insets are 0 on a real phone and the touch row under 600 wide
// is never narrowed by a notch: checked first, as a static check (turning it on means checking that row with emulated insets)
// #373: the floor. A window on its side (wider than tall), keys or touch, is judged from 400 wide by 300 tall: the smallest
// window the layout fits. Under 400 wide, with the keys, the boss bar meets the reticle and the wave chip, and the chips meet
// the weapon slots, the speed bars and the compass. Under 300 tall, with the keys, the ★ box meets the speed bars and the wave
// chip meets 🔩 🔍 🎒 (560x280); with touch the boss bar meets the reticle (on main as well). A size on its side under the
// floor is still run (the boss's bar up and on screen, or none; every chip and energy bar shown and on screen; no page
// errors) but its overlaps are not judged: its labels say so. Sizes on both sides of the floor are in the list (399x300 and
// 400x300, 400x299 and 400x300), and a size upright is never under it. The floor is for #373's narrow windows, under 600
// wide: a window 600 wide or more and under about 350 tall (640x300 to 1000x340) is not judged here and is not in the list;
// with the keys its wave chip meets the chips' row or the boss bar, and at 300 tall the ★ box meets the pilot, on main as well
//
// Usage:
//   node scripts/rb-boss-bar-layout.mjs [path.html] [--only waves,world,two,calm] [--shots DIR] [--json]
// Sizes: 360x740, 740x360, 390x844, 844x390, 568x320, 533x320, 540x360, 540x400, 580x420, 480x320, 768x1024,
// 1024x768, 800x1280, 1280x800, and #373's small windows on their side: 568x300, 540x300, 499x300, 480x305, 480x300,
// 460x300, 459x320, 430x300, 400x300, and under the floor 399x300 and 400x299 (or SIZES=WxH,WxH; WxHt for touch only).
// The world's last boss is judged again with the ★ box off.
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check passes with no page errors; 1 on a failed check; 2 if a run could not finish, or --only names a run there isn't.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// (a size ending in t is judged with touch only. #373: 480x320 is judged with the keys too: a laptop window
// under 500 wide on its side, where the boss bar once crossed the reticle and the chips landed on the compass and weapons;
// there the reticle, the wave chip, the compass, the speed bars and the weapon slots are judged against each other as well.
// The revision: 300 to 305 tall with the ★ box on (the chips' row reached the reticle, 460 to 599 wide), and 400 to 459 wide;
// with the keys under 600 wide the pilot, health, ★ box and 🔩 🔍 🎒 join that set (at 300 tall the ★ box reached the pilot
// and the wave chip reached 🔍 and 🎒, 400 to 599 wide, main included))
const SIZES = (process.env.SIZES || '360x740,740x360,390x844,844x390,568x320,533x320,540x360,540x400,580x420,480x320,768x1024,1024x768,800x1280,1280x800,568x300,540x300,499x300,480x305,480x300,460x300,459x320,430x300,400x300,399x300,400x299').split(',')
  .map((s) => [...s.replace(/t$/, '').split('x').map(Number), s.endsWith('t')]);
// #373: a window on its side is judged from this size (see the header); a size on its side under it has its overlaps unjudged
const FLOOR = { w: 400, h: 300 };
const underFloor = (w, h) => w > h && (w < FLOOR.w || h < FLOOR.h);
const BOSSES = [['knight', 5], ['centipede', 10], ['razor', 15]];
const args = process.argv.slice(2);
let target = null, json = false, only = null, shots = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true; else if (args[i] === '--only') only = (args[++i] ?? '').split(','); else if (args[i] === '--shots') shots = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
target = path.resolve(target || path.join(repo, 'robot-battle.html'));
const HOST = 'http://rb.test', url = HOST + '/robot-battle.html';
// (the relay's table, scripts/ww-relay.mjs: #342's split files, robot-battle/*.js and .css, are served as the relay and Pages serve them)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const pageDir = path.dirname(target);
// a path the page asks for: the file in the page's folder if there is one (#342), else the repo's (null if it would leave both)
function sibling(name) {
  const rel = path.normalize(name).replace(/^(\.\.[/\\])+/, '');
  for (const root of [pageDir, repo]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
}

// made-up profiles (#161: no real child's name anywhere)
const KIDS = [{ id: 'tester', name: 'Tester', icon: 'bow', hex: '#3fb4ff', ladder: 'check', wiring: 'math', created: 1 }, { id: 'robo', name: 'Robo', icon: 'sun', hex: '#ff8a1f', ladder: 'start', wiring: 'math', created: 2 }];
const KIDS_SET = `localStorage.setItem('robotbattle.profiles', ${JSON.stringify(JSON.stringify(KIDS))})`;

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

// ---- the relay's rules (scripts/ww-relay.mjs), between this process's own two ends ----
const MAX_MSG = 4096, MAX_ROOMS = 64, ROOM_SIZE = 2, RATE = 90, RATE_EVENTS = 30, CODE_LEN = 4, CODE_ICONS = 8;
const RESERVED = new Set(['host', 'join', 'leave', 'room', 'err', 'peer-join', 'peer-left']);
const Rooms = {
  map: new Map(),
  key: (code) => (Array.isArray(code) && code.length === CODE_LEN && code.every((c) => Number.isInteger(c) && c >= 0 && c < CODE_ICONS) ? code.join('-') : null),
  host(p) {
    this.leave(p);
    if (this.map.size >= MAX_ROOMS) { p.send({ t: 'err', why: 'busy' }); return; }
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
  constructor(raw, shut) { this.raw = raw; this.shut = shut; this.rate = { t: 0, n: 0 }; this.events = { t: 0, n: 0 }; this.room = null; }
  send(m) { this.raw(typeof m === 'string' ? m : JSON.stringify(m)); }
  got(text) {
    if (Buffer.byteLength(text) > MAX_MSG) { this.shut(1009); return; }
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const now = Date.now(), B = m.t === 'st' ? this.rate : this.events;
    if (now - B.t > 1000) { B.t = now; B.n = 0; } if (++B.n > (m.t === 'st' ? RATE : RATE_EVENTS)) return;
    if (m.t === 'host') return Rooms.host(this); if (m.t === 'join') return Rooms.join(this, m.code); if (m.t === 'leave') return Rooms.leave(this);
    if (RESERVED.has(m.t) || !this.room) return;
    for (const o of this.room.peers) if (o !== this) o.send(text);
  }
  gone() { Rooms.leave(this); }
}
// ---- in the page, before its own scripts: the stand-in socket ----
const INJECT = `(() => {
  const socks = new Map(); let n = 0;
  class Stand { constructor(u) { this.url = u; this.readyState = 0; this.id = ++n; socks.set(this.id, this); __wire(JSON.stringify({ id: this.id, op: 'open', u })); }
    send(s) { if (this.readyState === 1) __wire(JSON.stringify({ id: this.id, op: 'msg', s })); }
    close() { if (this.readyState < 2) { this.readyState = 3; __wire(JSON.stringify({ id: this.id, op: 'close' })); } } }
  window.WebSocket = Stand;
  window.__toPage = (id, op, s) => setTimeout(() => __deliver(id, op, s));
  const __deliver = (id, op, s) => { const w = socks.get(id); if (!w) return; if (op === 'open') { w.readyState = 1; w.onopen?.({}); } else if (op === 'msg') { if (w.readyState === 1) w.onmessage?.({ data: s }); } else { if (w.readyState === 3) return; w.readyState = 3; w.onclose?.({ code: 1006 }); } };
})();`;

const shared = new Set();
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-boss-bar-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  chrome.on('error', () => {});
  const S = { chrome, prof, exited: false, ws: null, cleaned: false };
  chrome.on('exit', () => { S.exited = true; });
  shared.add(S); return S;
}
function killSync(S) { if (!S || S.cleaned) return; S.cleaned = true; try { S.ws?.close(); } catch {} try { S.chrome.kill('SIGKILL'); } catch {} try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {} }
async function kill(S) { if (!S || S.cleaned) return; try { S.chrome.kill('SIGKILL'); } catch {} for (let i = 0; i < 50 && !S.exited; i++) await sleep(20); killSync(S); shared.delete(S); }
const killAll = () => Promise.all([...shared].map(kill));
process.on('exit', () => { for (const S of shared) killSync(S); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { killAll().finally(() => process.exit(code)); });
const HARD_TIMEOUT_MS = 15 * 60 * 1000;
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); killAll().finally(() => process.exit(124)); }, HARD_TIMEOUT_MS).unref();

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(), errs = [], peers = new Map(); const C = { errs, peers };
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  const send = C.send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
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
      const name = decodeURIComponent(u.pathname.slice(1)), f = name === 'robot-battle.html' ? target : sibling(name);
      if (!f) { send('Fetch.fulfillRequest', { requestId: rid, responseCode: 404, body: '' }); return; }
      let body = fs.readFileSync(f); if (name === 'robot-battle.html') { const s = body.toString('utf8'), i = s.indexOf('<head>'); body = Buffer.from(s.slice(0, i + 6) + '\n<script>window.WW_RELAY={v:1}</script>' + s.slice(i + 6)); }
      send('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: [{ name: 'content-type', value: TYPES[path.extname(name).toLowerCase()] || 'application/octet-stream' }, { name: 'x-content-type-options', value: 'nosniff' }], body: body.toString('base64') });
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
  // the screen's size and way up, and touch: the touch controller on (as a touch does) or the keys' HUD (as the mouse does)
  C.size = async (w, h, touch) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 0 });
    await ev(`(() => { dispatchEvent(new PointerEvent('pointerdown', { pointerType: '${touch ? 'touch' : 'mouse'}', bubbles: true })); return document.documentElement.classList.contains('tp-mode') === ${!!touch}; })()`);
    await sleep(120);
    // #373: and the touch controller settled: the stick glides to its new spot (left and top, .22 s), so a size after a short
    // one caught it on its way, still up where the short window had it
    await ev(`Promise.race([Promise.all([...document.querySelectorAll('.tp-root, .tp-root *')].flatMap((e) => e.getAnimations()).map((a) => a.finished.catch(() => 0))), new Promise((r) => setTimeout(r, 1500))]).then(() => true)`);
  };
  C.open = async (w, h, touch, q = '') => {
    await C.size(w, h, touch);
    for (let pass = 0; pass < 2; pass++) {
      for (const p of peers.values()) p.gone(); peers.clear();
      await send('Page.navigate', { url: 'about:blank' }); await sleep(100);
      await send('Page.navigate', { url: url + q });
      let up = false; for (let i = 0; i < 150 && !up; i++) { await sleep(200); up = await ev('document.readyState === "complete" && !!window.__rb').catch(() => false); }
      if (!up) throw new Error('page did not load window.__rb: ' + url + q);
      if (pass === 0) await ev(`(localStorage.clear(), ${KIDS_SET}, true)`);
    }
  };
  C.js = (b) => ev(`(() => { ${H}
    ${b} })()`);
  C.shot = async (name) => { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result?.data) fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  C.st = () => ev('window.__rb.twoStatus()');
  return C;
}

// ---- in the page: helpers. Every foe held still; a squad of three chargers (robot names), fixed through the hooks; a boss
// of a type 30 m off player 1, held still (this page's own robots only: a friend's, in two players, are the friend's page's to
// move); the HUD measured
const H = String.raw`
  const R = window.__rb, G = R.Game, P0 = () => G.humans[0].mech;
  const BOSS = ['knight', 'centipede', 'razor'];
  const foes = () => G.robots.filter((r) => r.state !== 'ally' && !G.squad.includes(r));
  const hold = () => { for (const q of foes()) { if (q.net || !q.ai) continue; q.ai.mode = 'recover'; q.ai.t = 1e9; q.input.throttle = q.input.turn = 0; q.speed = 0; } };
  const solve = (id) => {
    for (let pass = 0; pass < 12; pass++) {
      const s = R.state().robots.find((q) => q.id === id); if (!s || s.state === 'ally') return true;
      for (const [k, q] of (s.board?.puzzles || []).entries()) if (!q.done) R.puzzle(id, k, q.answer);
      const t = R.state().robots.find((q) => q.id === id); if (!t || t.state === 'ally') return true;
      const Wi = t.wires; if (!Wi) break;
      for (let i = 0; i < Wi.plugs.length; i++) {
        if (Wi.link[i] >= 0) continue;
        if (Wi.burnt[i]) { R.patch(id, i); continue; }
        if (Wi.typed[i]) { R.type(id, i, Wi.facts[i].answer, 1500); continue; }
        const j = Wi.facts ? Wi.answers.findIndex((a, j) => a === Wi.facts[i].answer && !Wi.link.includes(j)) : Wi.ports.findIndex((p, j) => p.color === Wi.plugs[i].color && !Wi.link.includes(j));
        if (j >= 0) R.wire(id, [[i, j]], 1500);
      }
    }
    const s = R.state().robots.find((q) => q.id === id); return !s || s.state === 'ally';
  };
  const squad = () => {
    const names = ['Thunderbolt', 'Sprocketeer', 'Gearwhizzle'], done = [], p = P0().pos, x0 = p.x, z0 = p.z;
    for (let k = 0; k < 3; k++) {
      R.teleport(0, x0 + k * 8, z0); const s = R.spawn('charger', x0 + k * 8 + 3, z0), q = G.robots.find((r) => r.id === s.id);
      q.ai.mode = 'recover'; q.ai.t = 1e9; R.damage(q.id, 1e7, 'gun'); R.step(2);
      const c = R.choose(q.id, 'fix', names[k]); done.push(!!c.ok && solve(q.id));
    }
    R.teleport(0, x0, z0); return { done, squad: G.squad.length };
  };
  // a boss of this type 30 m off player 1, held still; any other boss of this page's taken away (in the world, as the world takes
  // a robot away, so a friend's page lets it go too), or sent far off (out of the bar's reach)
  const bossNear = (type) => {
    const p = P0().pos;
    for (const q of [...G.robots]) if (!q.net && BOSS.includes(q.type) && q.type !== type && q.state !== 'ally') {
      if (G.world) { R.two.unlist(q); if (G.robots.includes(q)) R.two.away(q); } else q.pos.set(p.x + 5000, q.pos.y, p.z + 5000);
    }
    let b = G.robots.find((q) => !q.net && q.type === type && q.state !== 'ally');
    if (!b) { const s = R.spawn(type, p.x + 21, p.z + 21); b = G.robots.find((q) => q.id === s.id); }
    b.pos.set(p.x + 21, b.pos.y, p.z + 21); hold(); R.step(1); hold(); R.step(1); return { type: b.type };
  };
  // #373: no boss near: every boss of this page's taken away, as the world takes a robot away
  const noBoss = () => {
    for (const q of [...G.robots]) if (!q.net && BOSS.includes(q.type) && q.state !== 'ally') { R.two.unlist(q); if (G.robots.includes(q)) R.two.away(q); }
    hold(); R.step(1); hold(); R.step(1); return { left: G.robots.filter((q) => BOSS.includes(q.type) && q.state !== 'ally').length };
  };
  const measure = () => {
    hold(); R.step(1); R.render();
    const vis = (e) => { if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
    const bx = (r) => ({ l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) });
    const box = (e) => bx(e.getBoundingClientRect());
    const uni = (e) => { let r = box(e); for (const d of e.querySelectorAll('*')) if (vis(d)) { const q = box(d); r = { l: Math.min(r.l, q.l), t: Math.min(r.t, q.t), r: Math.max(r.r, q.r), b: Math.max(r.b, q.b) }; } return r; };
    const ov = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
    const W = innerWidth, Hh = innerHeight, inV = (r) => r.l >= 0 && r.t >= 0 && r.r <= W && r.b <= Hh;
    const bb = document.getElementById('bossBar'), B = uni(bb), Bp = box(bb);
    const others = [...document.querySelectorAll('#hud .health, #hud .wave.on, #hud .weapons .wpn, #hud .speed, #hud .compass, #hud .mastery, #hud .counts > *, #hud .reticle, .tp-root .tp-ring, .tp-root .tp-btn, .tp-root .tp-stick, #battleTag')]
      .filter((e) => vis(e) && !bb.contains(e)).map((e) => ({ n: (e.id || e.className).slice(0, 24), b: box(e) }));
    const name = (o) => o.n + JSON.stringify(o.b);
    // #373: the reticle, the wave chip, the compass, the speed bars, each weapon slot, the pilot, health, the ★ box and
    // 🔩 🔍 🎒, against each other
    const fixed = [...document.querySelectorAll('#hud .reticle, #hud .wave.on, #hud .compass, #hud .speed, #hud .weapons .wpn, #hud .who, #hud .health, #hud .mastery, #hud .counts > *')].filter(vis).map((e) => ({ n: (e.id || e.className).slice(0, 24), b: box(e) }));
    const clash = []; for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) if (ov(fixed[i].b, fixed[j].b) > 0) clash.push(name(fixed[i]) + ' x ' + name(fixed[j]));
    const mates = [...document.querySelectorAll('#squad .mate')].map((m) => { const u = uni(m), mb = box(m), hp = m.querySelector('.mhp');
      return { shown: vis(m), hp: vis(hp), hpBox: hp && box(hp), box: u, inV: inV(u) && (!hp || inV(box(hp))), overBar: ov(u, B) + (hp ? ov(box(hp), B) : 0), hits: others.filter((o) => ov(o.b, mb) > 0).map(name) }; });
    return { clash, up: R.state().boss.up?.type ?? null, bar: vis(bb), B, inV: inV(B), hits: others.filter((o) => ov(o.b, Bp) > 0).map(name), squad: G.squad.length, mates, tp: document.documentElement.classList.contains('tp-mode') };
  };
`;

// the checks at one size: the boss up, its bar shown on screen and clear of the HUD; every squadmate's chip and energy bar
// shown, on screen, clear of the boss bar and the HUD
function judge(ok, label, m, want, under) {
  if (under) {
    ok(`${label}: under the floor, overlaps not judged: the ${want}'s bar is up, on screen`, m.up === want && m.bar && m.inV, { up: m.up, bar: m.bar, B: m.B, inV: m.inV });
    ok(`${label}: under the floor, overlaps not judged: all ${m.squad} squadmates' chips and energy bars show, on screen`, m.squad === 3 && m.mates.length === 3 && m.mates.every((q) => q.shown && q.hp && q.inV), { squad: m.squad, mates: m.mates.map((q) => ({ shown: q.shown, hp: q.hp, inV: q.inV, box: q.box })) });
    return;
  }
  ok(`${label}: the ${want}'s bar is up, on screen, clear of the other HUD boxes`, m.up === want && m.bar && m.inV && !m.hits.length, { up: m.up, bar: m.bar, B: m.B, inV: m.inV, hits: m.hits });
  ok(`${label}: all ${m.squad} squadmates' chips and energy bars show, on screen`, m.squad === 3 && m.mates.length === 3 && m.mates.every((q) => q.shown && q.hp && q.inV), { squad: m.squad, mates: m.mates.map((q) => ({ shown: q.shown, hp: q.hp, inV: q.inV, box: q.box })) });
  ok(`${label}: no squadmate's chip or energy bar overlaps the boss bar`, m.mates.length === 3 && m.mates.every((q) => q.shown && q.overBar === 0), { B: m.B, mates: m.mates.map((q) => ({ box: q.box, hp: q.hpBox, over: q.overBar })) });
  ok(`${label}: the squad chips clear the other HUD boxes`, m.mates.every((q) => !q.hits.length), m.mates.map((q) => ({ box: q.box, hits: q.hits })));
}
// #373: with no boss up: no bar; every chip and energy bar shown, on screen and clear of the other HUD boxes (the reticle too)
function judgeCalm(ok, label, m, under) {
  if (under) {
    ok(`${label}: under the floor, overlaps not judged: no boss is up and no boss bar shows`, m.up === null && !m.bar, { up: m.up, bar: m.bar });
    ok(`${label}: under the floor, overlaps not judged: all ${m.squad} squadmates' chips and energy bars show, on screen`, m.squad === 3 && m.mates.length === 3 && m.mates.every((q) => q.shown && q.hp && q.inV), { squad: m.squad, mates: m.mates.map((q) => ({ shown: q.shown, hp: q.hp, inV: q.inV, box: q.box })) });
    return;
  }
  ok(`${label}: no boss is up and no boss bar shows`, m.up === null && !m.bar, { up: m.up, bar: m.bar });
  ok(`${label}: all ${m.squad} squadmates' chips and energy bars show, on screen`, m.squad === 3 && m.mates.length === 3 && m.mates.every((q) => q.shown && q.hp && q.inV), { squad: m.squad, mates: m.mates.map((q) => ({ shown: q.shown, hp: q.hp, inV: q.inV, box: q.box })) });
  ok(`${label}: the squad chips clear the other HUD boxes`, m.mates.every((q) => !q.hits.length), m.mates.map((q) => ({ box: q.box, hits: q.hits })));
}
// every size, keys and touch, on these pages (each one's measure judged; want null: no boss up)
async function sizes(ok, pages, want, tag) {
  for (const [w, h, touchOnly] of SIZES) for (const touch of touchOnly ? [true] : [false, true]) {
    for (const [, C] of pages) await C.size(w, h, touch);
    for (const [who, C] of pages) {
      const m = await C.js('return measure();'), label = `${tag}${who ? ' ' + who : ''} ${w}x${h} ${touch ? 'touch' : 'keys'}`, under = underFloor(w, h);
      if (want === null) judgeCalm(ok, label, m, under); else judge(ok, label, m, want, under);
      // #373: a keys window under 600 wide, at or over the floor: the reticle, wave chip, compass, speed bars, weapon slots,
      // pilot, health, ★ box and 🔩 🔍 🎒 clear each other too
      if (!touch && w < 600 && !under) ok(`${label}: the reticle, wave chip, compass, speed bars, weapon slots, pilot, health, ★ box and 🔩 🔍 🎒 clear each other`, !m.clash.length, m.clash);
      if (shots) await C.shot(`${tag.replace(/ /g, "-")}${who ? '-' + who : ''}-${w}x${h}-${touch ? 't' : 'k'}`);
    }
  }
}

const RUNS = {
  // a real start on each boss's wave
  async waves(ok) {
    const S = launch(); try {
      const C = await connect(S);
      for (const [type, wave] of BOSSES) {
        C.errs.length = 0; await C.open(1280, 800, false, '?wave=' + wave);
        const r = await C.js(`R.player('tester'); R.start(0); R.manual(true); hold(); const s = squad(); const b = bossNear('${type}'); return { ...s, wave: G.wave, boss: b.type };`);
        ok(`wave ${wave}: the ${type} comes, three squadmates fixed`, r.wave === wave && r.boss === type && r.squad === 3 && r.done.every(Boolean), r);
        await sizes(ok, [['', C]], type, `wave ${wave}`);
        ok(`wave ${wave}: no page errors`, !C.errs.length, C.errs.slice(0, 4));
      }
    } finally { await kill(S); }
  },
  // the endless world, one player: each boss in turn
  async world(ok) {
    const S = launch(); try {
      const C = await connect(S); await C.open(1280, 800, false);
      const r = await C.js(`R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); R.worldGo(60, 60);
        for (const q of [...G.robots]) if (q.state !== 'ally') R.two.unlist(q), G.robots.includes(q) && R.two.away(q); hold(); return { world: !!G.world, ...squad() };`);
      ok('world: in the world, three squadmates fixed', r.world && r.squad === 3 && r.done.every(Boolean), r);
      for (const [type] of BOSSES) { const b = await C.js(`return bossNear('${type}');`); ok(`world: a ${type} 30 m off`, b.type === type, b); await sizes(ok, [['', C]], type, `world ${type}`); }
      // the ★ box off (a profile with no ★ goal, as Guest): the keys' chips on a phone on its side go back to the left edge. The
      // badge only redraws when its count changes, so the class taken off stays off
      const off = await C.js(`const m = document.getElementById('masteryB'), was = m.classList.contains('on'); m.classList.remove('on'); R.step(1); R.render(); return { was, off: !m.classList.contains('on') };`);
      ok('world: the ★ box was on, and is off', off.was && off.off, off);
      await sizes(ok, [['', C]], BOSSES[BOSSES.length - 1][0], `world ${BOSSES[BOSSES.length - 1][0]} star off`);
      ok('world: the ★ box stayed off', await C.js(`return !document.getElementById('masteryB').classList.contains('on');`));
      ok('world: no page errors', !C.errs.length, C.errs.slice(0, 4));
    } finally { await kill(S); }
  },
  // #373: the endless world, one player, no boss up: the chips with the ★ box on, then off
  async calm(ok) {
    const S = launch(); try {
      const C = await connect(S); await C.open(1280, 800, false);
      const r = await C.js(`R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); R.worldGo(60, 60);
        for (const q of [...G.robots]) if (q.state !== 'ally') R.two.unlist(q), G.robots.includes(q) && R.two.away(q); hold(); return { world: !!G.world, ...squad() };`);
      ok('calm: in the world, three squadmates fixed', r.world && r.squad === 3 && r.done.every(Boolean), r);
      const nb = await C.js('return noBoss();'); ok('calm: no boss left near', nb.left === 0, nb);
      ok('calm: the ★ box is on', await C.js(`return document.getElementById('masteryB').classList.contains('on');`));
      await sizes(ok, [['', C]], null, 'calm');
      const off = await C.js(`const m = document.getElementById('masteryB'); m.classList.remove('on'); R.step(1); R.render(); return !m.classList.contains('on');`);
      ok('calm: the ★ box is off', off);
      await sizes(ok, [['', C]], null, 'calm star off');
      ok('calm: no page errors', !C.errs.length, C.errs.slice(0, 4));
    } finally { await kill(S); }
  },
  // two players in one room, each with a squad and a boss near: both screens
  async two(ok) {
    const S1 = launch(), S2 = launch(); try {
      const A = await connect(S1), B = await connect(S2), both = [A, B];
      await Promise.all([A.open(1280, 800, false), B.open(1280, 800, false)]);
      const tick = () => Promise.all(both.map((C) => C.ev(`(() => { const R = window.__rb; R.step(4); R.render(); return 1; })()`)));
      const until = async (ms, f = () => false) => { const t0 = Date.now(); for (;;) { await tick(); const v = await f(); if (v || Date.now() - t0 > ms) return v; await sleep(25); } };
      await Promise.all([['tester', A], ['robo', B]].map(([who, C]) => C.ev(`(() => { const R = window.__rb; R.player('${who}'); R.world(true); R.start(0); R.manual(true); R.step(2); return 1; })()`)));
      await A.js(`R.worldGo(60, 60); return 1;`); await B.js(`R.worldGo(360, 60); return 1;`);
      await A.js(`R.two.host(); return 1;`); await until(5000, async () => (await A.st()).code);
      const code = (await A.st()).code; await B.js(`R.two.join(${JSON.stringify(code)}); return 1;`);
      const together = await until(8000, async () => { const [a, b] = await Promise.all([A.st(), B.st()]); return a.net === 'together' && b.net === 'together' && a.peer?.m && b.peer?.m; });
      ok('two: the two pages are in one room', together, [await A.st(), await B.st()].map((s) => ({ net: s.net })));
      if (!together) return;
      const QUIET = `for (const q of [...G.robots]) if (!q.net && q.state !== 'ally' && !q.ring) R.two.unlist(q), G.robots.includes(q) && R.two.away(q);`;
      for (let i = 0; i < 2; i++) { for (const C of both) await C.js(QUIET + 'return 1;'); await until(1200); }
      for (const [type] of BOSSES) {
        for (const [who, C] of [['first', A], ['second', B]]) {
          if (type === 'knight') { const s = await C.js('return squad();'); ok(`two: three squadmates fixed on the ${who} page`, s.squad === 3 && s.done.every(Boolean), s); }
          const b = await C.js(`return bossNear('${type}');`); ok(`two: a ${type} 30 m off on the ${who} page`, b.type === type, b);
        }
        // (the line's own ticks pass first: the boss sent off is far on both pages before the HUD is read)
        const upB = await until(10000, async () => (await Promise.all(both.map((C) => C.js('hold(); return R.state().boss.up?.type ?? null;')))).every((t) => t === type));
        ok(`two: the ${type}'s bar is the one up on both pages`, upB, await Promise.all(both.map((C) => C.js('const p = P0().pos; return { up: R.state().boss.up?.type ?? null, bosses: G.robots.filter((q) => BOSS.includes(q.type)).map((q) => [q.type, !!q.net, Math.round(Math.hypot(q.pos.x - p.x, q.pos.z - p.z))]) };'))));
        await sizes(ok, [['first', A], ['second', B]], type, `two ${type}`);
      }
      for (const [who, C] of [['first', A], ['second', B]]) ok(`two: no page errors (${who} page)`, !C.errs.length, C.errs.slice(0, 4));
    } finally { await kill(S1); await kill(S2); }
  },
};

async function main() {
  // (#449: a name that isn't a run would match nothing, and nothing failed would read as a pass)
  const wrong = (only || []).filter((n) => !Object.hasOwn(RUNS, n));
  if (wrong.length) { console.error(`--only: no such run: ${wrong.map((n) => JSON.stringify(n)).join(', ')}. The runs are: ${Object.keys(RUNS).join(', ')}. Nothing was run.`); return 2; }
  const all = [], unfinished = [], names = Object.keys(RUNS).filter((n) => !only || only.includes(n));
  // #373: viewport-fit=cover stays off (so env(safe-area-inset-*) is 0 on a real phone: the narrow touch row is never notched)
  { const vp = /<meta\s+name=["']viewport["']\s+content=["']([^"']*)["']/i.exec(fs.readFileSync(target, 'utf8'));
    const pass = !!vp && !/viewport-fit\s*=\s*cover/i.test(vp[1]);
    all.push({ name: 'page: the viewport sets no viewport-fit=cover (safe-area insets stay 0)', pass, got: vp?.[1] ?? null });
    if (!json) console.log(`page: viewport-fit=cover ${pass ? 'off: pass' : 'on, or no viewport meta: FAIL (turning it on needs the touch row checked with emulated notch insets)'}`); }
  for (const n of names) {
    const t0 = Date.now(), res = []; const ok = (name, pass, got) => { res.push({ name: n + ': ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
    try { await RUNS[n](ok); } catch (e) { unfinished.push(n + ': ' + (e?.stack || e)); if (!json) console.log(`${n}: did not finish: ${e?.message || e}`); }
    all.push(...res); const bad = res.filter((r) => !r.pass);
    if (!json) { console.log(`${n}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`); for (const r of bad.slice(0, 40)) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 900)); if (bad.length > 40) console.log(`  ... and ${bad.length - 40} more`); }
  }
  await killAll();
  const failed = all.filter((r) => !r.pass);
  if (json) console.log(JSON.stringify({ target, runs: names, checks: all, failed: failed.length, unfinished }, null, 1));
  else console.log(`${target}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}
let code = 2;
try { code = await main(); } catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); } finally { await killAll(); }
process.exit(code);
