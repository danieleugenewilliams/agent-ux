#!/usr/bin/env node
// Robot Battle endless world check (#167, slice 7: two players anywhere).
//
// Two headless Chromes (muted, not detached, killed with their profiles deleted on every way out) play one room. Nothing
// listens and no relay runs: each page is answered from this repo through CDP (Fetch), with the one line the relay puts in
// it, at http://rb.test/, and its WebSocket is a stand-in whose frames this process passes between the pages by the relay's
// own rules (class Rooms below is taken from scripts/ww-relay.mjs: codes, rooms, refusals, caps). The relay's sockets
// themselves are not checked here.
//
//   rules   - no relay (the plain file): the entry is only in the world's pause menu, HOST / JOIN say one calm line, no
//             socket is opened; host, a wrong code, a full room, a busy server, a friend in another world, join, leave
//   play    - each sees the other move, turn, jump, go down; climb a summit, go into a cave and a tower together; a joiner
//             placed beside a host in a cave starts in that cave, though the cave cache clears partway through (#263)
//   robots  - every robot type drawn on both, hit and beaten from either, handed over, fixed or taken apart: one keeps it
//   things  - ground parts, kits, smashed props, a summit's flag, a ring: the same on both; each record has only its own
//   lines   - a pause, a dropped line (a beaten robot stays its owner's, fix open or not, and a rejoin finds one; a host who drops
//             mid-fix gets the board back), a silent line, a reload: each plays on with nothing lost; a join again
//   drops   - (#298) three drops and joins again, each page dropping in turn: each robot is there once on each page, never
//             more, and after each join the host's page owns both; copies drifted apart (only the joiner's in reach): the
//             joiner's goes; a chunk's robot beaten on the friend's page, then the line drops: it doesn't come out again here
//             when its chunk loads again; (#308) a chunk's robot the joiner kept from a drop and beat while apart: a rejoin
//             doesn't take it away, nor does a pause on either page after it; two robots under one key, one beaten while apart:
//             robot by robot, the untouched one is the host's copy again; a robot both brought out while apart, the joiner's
//             beaten: the host's copy isn't drawn on the joiner's page, nor a new one when the host's copy is swept and brought out
//             again, nor a new one replacing (while apart) the original of a copy a drop left; a beaten robot handed back keeps its board;
//             a beaten one paired with the host's copy that reboots isn't taken when the host tells of another robot under its key
//             again (each page keeps its own copy of it), and goes when its pair goes
//   looks   - (#311) each sees the friend's mech as the friend built it (legs, torso, arms, upgrade pieces, advanced parts, finish,
//             paint, tiers), both ways; a change made in the garage while together shows on the other page once they're back
//             out; and again after a leave and a join; the look frames hold only the look. (#316) The badge on its back too: the
//             friend's own icon before their first look, their pilot's emblem after; and a fresh draw never disposes what it still draws
//   garage  - (#331) builds in the garage while the robots handed over as it opened are still queued: the new look goes first,
//             in the next batch; two builds in a row: the one before is never sent, and the friend's page ends on the last
//   wire    - every frame sent: no name, id or record, at most 4096 bytes, inside the relay's caps; storage keys the same
//   touch   - 844 x 390, 740 x 360, 667 x 375: the pause menu and each page of the panel fit, at most 4 touch buttons
//
// Usage:  node scripts/rb-world-two.mjs [path/to/robot-battle.html] [--json] [--only rules,play] [--shots dir]
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish, or --only names a run there isn't.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
let target = null, json = false, only = null, shots = null;
for (let i = 0; i < args.length; i++) { if (args[i] === '--json') json = true; else if (args[i] === '--only') only = (args[++i] ?? '').split(','); else if (args[i] === '--shots') shots = args[++i]; else target = args[i]; }
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
target = path.resolve(target || path.join(repo, 'robot-battle.html'));
const fileUrl = pathToFileURL(target).href, HOST = 'http://rb.test', url = HOST + '/robot-battle.html';
// (the relay's table, scripts/ww-relay.mjs: #342's split files, robot-battle/*.js and .css, are served as the relay and Pages serve them)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const pageDir = path.dirname(target);
// #342: the game's source, the page and every .js and .css file in the robot-battle/ folder next to it (sorted; none if there is
// no folder, as for a page copied alone into a temporary folder)
const gameSource = () => { const d = path.join(pageDir, 'robot-battle'); let fs2 = []; try { fs2 = fs.readdirSync(d).filter((f) => /\.(js|css)$/.test(f)).sort(); } catch {}
  return [fs.readFileSync(target, 'utf8'), ...fs2.map((f) => fs.readFileSync(path.join(d, f), 'utf8'))].join('\n'); };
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

// ---- the relay's rules (scripts/ww-relay.mjs), between this process's own two ends ----
const MISS_MAX = 20, MISS_MS = 10000, MAX_MSG = 4096, MAX_ROOMS = 64, ROOM_SIZE = 2, RATE = 90, RATE_EVENTS = 30, CODE_LEN = 4, CODE_ICONS = 8, ROOM_TTL_MS = 30000;
const RESERVED = new Set(['host', 'join', 'leave', 'room', 'err', 'peer-join', 'peer-left']);
const Rooms = {
  map: new Map(), misses: { t: 0, n: 0 },
  key: (code) => (Array.isArray(code) && code.length === CODE_LEN && code.every((c) => Number.isInteger(c) && c >= 0 && c < CODE_ICONS) ? code.join('-') : null),
  host(p) {
    const old = p.room; this.leave(p); if (old && !old.peers.length) this.map.delete(old.code.join('-'));
    this.sweep();
    if (this.map.size >= MAX_ROOMS) { p.send({ t: 'err', why: 'busy' }); return; }
    let code, k; do { code = Array.from({ length: CODE_LEN }, () => crypto.randomInt(CODE_ICONS)); k = code.join('-'); } while (this.map.has(k));
    const room = { code, peers: [p], emptyAt: 0 }; this.map.set(k, room); p.room = room; p.you = 0; p.send({ t: 'room', code, you: 0 });
  },
  join(p, code) {
    this.sweep();
    const now = Date.now(); if (now - this.misses.t > MISS_MS) { this.misses.t = now; this.misses.n = 0; }
    if (this.misses.n >= MISS_MAX) { p.send({ t: 'err', why: 'busy' }); return; }
    const k = this.key(code), room = k && this.map.get(k);
    if (!room) { this.misses.n++; p.send({ t: 'err', why: 'nocode' }); return; }
    if (room.peers.includes(p)) { p.send({ t: 'room', code: room.code, you: p.you }); return; }
    if (room.peers.length >= ROOM_SIZE) { p.send({ t: 'err', why: 'full' }); return; }
    this.leave(p);
    p.you = room.peers.some((o) => o.you === 0) ? 1 : 0; room.peers.push(p); room.emptyAt = 0; p.room = room;
    p.send({ t: 'room', code: room.code, you: p.you, peers: room.peers.length });
    for (const o of room.peers) if (o !== p) o.send({ t: 'peer-join' });
  },
  leave(p) {
    const room = p.room; if (!room) return;
    p.room = null; room.peers = room.peers.filter((o) => o !== p);
    for (const o of room.peers) o.send({ t: 'peer-left' });
    if (!room.peers.length) room.emptyAt = Date.now();
  },
  sweep() { const now = Date.now(); for (const [k, r] of this.map) if (!r.peers.length && now - r.emptyAt >= ROOM_TTL_MS) this.map.delete(k); },
};
const Wire = { frames: [], over: 0, capped: 0, loseEv: 0, lost: [] };
class Peer {
  constructor(raw, shut) { this.raw = raw; this.shut = shut; this.rate = { t: 0, n: 0 }; this.events = { t: 0, n: 0 }; this.room = null; this.mute = false; }
  send(m) { if (!this.mute) this.raw(typeof m === 'string' ? m : JSON.stringify(m)); }
  got(text) {
    const len = Buffer.byteLength(text); if (!this.fake) Wire.frames.push(text);   // (the pages' own frames)
    if (len > MAX_MSG) { Wire.over++; this.shut(1009); return; }
    if (this.mute) return;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const now = Date.now(), B = m.t === 'st' ? this.rate : this.events;
    if (now - B.t > 1000) { B.t = now; B.n = 0; } if (++B.n > (m.t === 'st' ? RATE : RATE_EVENTS)) { Wire.capped++; return; }
    if (m.t === 'host') return Rooms.host(this); if (m.t === 'join') return Rooms.join(this, m.code); if (m.t === 'leave') return Rooms.leave(this);
    if (RESERVED.has(m.t) || !this.room) return;
    if (m.t === 'ev' && Wire.loseEv > 0) { Wire.loseEv--; Wire.lost.push(text); return; }   // (a frame lost on the way: the page must send it again)
    for (const o of this.room.peers) if (o !== this) o.send(text);
  }
  gone() { Rooms.leave(this); }
}
const fake = () => { const got = []; const p = new Peer((s) => got.push(JSON.parse(s)), () => {}); p.log = got; p.fake = true; return p; };

// ---- in the page, before its own scripts: the relay's line and the stand-in socket ----
const INJECT = `(() => {
  const socks = new Map(); let n = 0; window.__sockets = 0;
  class Stand { constructor(u) { window.__sockets++; this.url = u; this.readyState = 0; this.id = ++n; socks.set(this.id, this); __wire(JSON.stringify({ id: this.id, op: 'open', u })); }
    send(s) { if (this.readyState === 1) __wire(JSON.stringify({ id: this.id, op: 'msg', s })); }
    close() { if (this.readyState < 2) { this.readyState = 3; __wire(JSON.stringify({ id: this.id, op: 'close' })); } } }
  window.WebSocket = Stand;
  window.__toPage = (id, op, s) => setTimeout(() => __deliver(id, op, s));   // (later, from the page's own event loop, as a real socket's events come: a throw there is the page's error)
  const __deliver = (id, op, s) => { const w = socks.get(id); if (!w) return; if (op === 'open') { w.readyState = 1; w.onopen?.({}); } else if (op === 'msg') { if (w.readyState === 1) w.onmessage?.({ data: s }); } else { if (w.readyState === 3) return; w.readyState = 3; w.onclose?.({ code: 1006 }); } };
})();`;

const shared = new Set();
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-world-two-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--allow-file-access-from-files', '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  chrome.on('error', () => {});
  const S = { chrome, prof, exited: false, ws: null, cleaned: false };
  chrome.on('exit', () => { S.exited = true; });
  shared.add(S); return S;
}
function killSync(S) { if (!S || S.cleaned) return; S.cleaned = true; try { S.ws?.close(); } catch {} try { S.chrome.kill('SIGKILL'); } catch {} try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {} }
async function kill(S) { if (!S || S.cleaned) return; try { S.chrome.kill('SIGKILL'); } catch {} for (let i = 0; i < 50 && !S.exited; i++) await sleep(20); killSync(S); }
process.on('exit', () => { for (const S of shared) killSync(S); });
const killAll = () => Promise.all([...shared].map(kill));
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
  let id = 0; const pend = new Map(), errs = [], peers = new Map(); const C = { errs, peers, seed: null, dead: false };
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  const send = C.send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const toPage = (i, op, s) => send('Runtime.evaluate', { expression: `window.__toPage && __toPage(${i}, '${op}', ${JSON.stringify(s ?? '')})` });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.bindingCalled') {
      const w = JSON.parse(m.params.payload);
      if (w.op === 'open') { if (C.refuse) { toPage(w.id, 'close'); return; } const p = new Peer((s) => toPage(w.id, 'msg', s), () => { toPage(w.id, 'close'); p.gone(); }); p.url = w.u; peers.set(w.id, p); C.peer = p; C.sock = w.id; toPage(w.id, 'open'); }
      else if (w.op === 'msg') peers.get(w.id)?.got(w.s);
      else { peers.get(w.id)?.gone(); peers.delete(w.id); }
    }
    else if (m.method === 'Fetch.requestPaused') {
      const u = new URL(m.params.request.url), rid = m.params.requestId;
      if (u.origin !== HOST) { send('Fetch.continueRequest', { requestId: rid }); return; }
      const name = decodeURIComponent(u.pathname.slice(1)), f = name === 'robot-battle.html' ? target : sibling(name);
      if (!f || !fs.existsSync(f) || !fs.statSync(f).isFile()) { send('Fetch.fulfillRequest', { requestId: rid, responseCode: 404, body: '' }); return; }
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
  C.size = async (w, h, touch) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 0 });
  };
  C.open = async (w, h, touch, u = url, fresh = true) => {
    await C.size(w, h, touch);
    for (let pass = fresh ? 0 : 1; pass < 2; pass++) {
      for (const p of peers.values()) p.gone(); peers.clear();
      await send('Page.navigate', { url: 'about:blank' }); await sleep(100);
      await send('Page.navigate', { url: u });
      let up = false; for (let i = 0; i < 150 && !up; i++) { await sleep(200); up = await ev('document.readyState === "complete" && !!window.__rb').catch(() => false); }
      if (!up) throw new Error('page did not load window.__rb: ' + u);
      if (pass === 0) await ev(`(localStorage.clear(), ${KIDS_SET}, true)`);
    }
  };
  C.world = (who) => ev(`(() => { const R = window.__rb; R.player('${who}'); R.world(true); R.start(0); R.manual(true); R.step(2); return R.Game.world; })()`);
  C.tap = async (x, y) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] }); await sleep(40); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(150); };
  C.tapEl = async (sel) => { const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; })()`); if (!r) return false; await C.tap(r.x, r.y); return true; };
  C.shot = async (name) => { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result?.data) fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  C.drop = () => { toPage(C.sock, 'close'); C.peer.gone(); };
  C.st = () => ev('window.__rb.twoStatus()');
  C.js = (b) => ev(`(() => { const R = window.__rb, G = R.Game, W = R.World, T = R.two, m0 = () => G.humans[0].mech, keys = () => Object.keys(localStorage).sort(), rec = (id) => JSON.parse(localStorage.getItem('robotbattle.facts.' + id) || 'null');
    const pup = (n) => G.robots.find((r) => r.nid === n);
${SOLVE}
    ${b} })()`);
  return C;
}
const SOLVE = String.raw`  const st = (id) => R.state().robots.find((q) => q.id === id);
  const solve = (id) => {
    for (let pass = 0; pass < 12; pass++) {
      const s = st(id); if (!s || s.state === 'ally') return true;
      for (const [k, q] of (s.board?.puzzles || []).entries()) if (!q.done) R.puzzle(id, k, q.answer);
      const t = st(id); if (!t || t.state === 'ally') return true;
      const Wi = t.wires; if (!Wi) break;
      for (let i = 0; i < Wi.plugs.length; i++) {
        if (Wi.link[i] >= 0) continue;
        if (Wi.burnt[i]) { R.patch(id, i); continue; }
        if (Wi.typed[i]) { R.type(id, i, Wi.facts[i].answer, 1500); continue; }
        const j = Wi.facts ? Wi.answers.findIndex((a, j) => a === Wi.facts[i].answer && !Wi.link.includes(j)) : Wi.ports.findIndex((p, j) => p.color === Wi.plugs[i].color && !Wi.link.includes(j));
        if (j >= 0) R.wire(id, [[i, j]], 1500);
      }
    }
    const s = st(id); return !s || s.state === 'ally';
  };`;

let A, B;
// both pages' games run on (steps of 4 ticks, with the wire in between), until f() or for ms
async function run(ms, f) {
  const t0 = Date.now(); let v;
  for (;;) {
    await Promise.all([A, B].map((C) => C.ev(`(() => { const R = window.__rb; R.Game.paused || R.step(4); R.render(); const m = R.Game.humans[0]?.mech; if (m && !window.__hurts) m.health = m.maxHealth; return 1; })()`)));
    if (f && (v = await f())) return v;
    if (Date.now() - t0 > ms) return f ? v : true;
    await sleep(25);
  }
}
// #399: a wait on something the two pages must tell each other. run() draws both pages each round, and after a draw here
// (software GL) a page can stand still for 0.2 s or more, for seconds on a loaded machine: it can't send or answer meanwhile, so
// a wait of 3 s could end after one or two rounds. Here a round is the same 4 ticks and the game's own per-frame two-player work
// (Two.frame: an ask kept 4 s, a silent line dropped), without the draw; both pages are drawn once, when f() is met. It gives up
// (falsy, as run does) only once ms have gone by and WAIT.rounds rounds have been played, or at WAIT.cap ms whatever the rounds.
// WAIT.last says what the wait came to, for a failure message
const WAIT = { rounds: 40, cap: 30000, last: null };
async function wait(ms, f) {
  const t0 = Date.now(); let v;
  for (let n = 1; ; n++) {
    await Promise.all([A, B].map((C) => C.js(`G.paused || R.step(4); T.frame(4 / 60); const m = G.humans[0]?.mech; if (m && !window.__hurts) m.health = m.maxHealth; return 1;`)));
    v = await f(); const t = Date.now() - t0; WAIT.last = { met: !!v, rounds: n, ms: t };
    if (v) { await Promise.all([A, B].map((C) => C.js('R.render(); return 1;'))); return v; }
    if (t > WAIT.cap || (t > ms && n >= WAIT.rounds)) return v;
    await sleep(25);
  }
}
// what each page has of robot n, and what is still on its way (for a failure message)
const whereIs = async (n) => { const [host, joiner] = await Promise.all([A, B].map((C) => C.js(`const r = pup('${n}'), P = T.peer; return { net: T.status().net, has: r ? { own: !r.net, state: r.state, health: Math.round(r.health) } : null, asked: T.wants.has('${n}'), toSend: P ? [...(P.fly?.m.l || []), ...P.q].map((o) => o.e) : null };`))); return { host, joiner, wait: WAIT.last }; };
const together = () => Promise.all([A.st(), B.st()]).then(([a, b]) => a.net === 'together' && b.net === 'together' && a.peer?.hi && b.peer?.hi && a.peer.m && b.peer.m);
async function meet(x = 60, z = 60) {
  await Promise.all([A.world('tester'), B.world('robo')]);
  await A.js(`R.worldGo(${x}, ${z}); return 1;`); await B.js(`R.worldGo(${x} + 300, ${z}); return 1;`);
  await A.js(`T.host(); return 1;`); await wait(5000, async () => (await A.st()).code);
  const code = (await A.st()).code; await B.js(`T.join(${JSON.stringify(code)}); return 1;`);
  if (!(await wait(8000, together))) throw new Error('the two pages did not get together: ' + JSON.stringify([await A.st(), await B.st()]).slice(0, 600));
  await run(400); return code;
}
// the world's own robots near are cleared off both pages (a quiet field), as if swept
const QUIET = `for (const r of [...G.robots]) if (!r.net && r.state !== 'ally' && !r.ring) R.two.unlist(r), G.robots.includes(r) && R.two.away(r);`;
// #415: and quiet on both pages is waited for, not given a fixed 3.1 s. Clearing a robot here tells the friend's page nothing (the game
// always does: a fix, a hand-over), so there it's drawn till it lapses, and the lapse clock gains at most 250 ms a message heard:
// on a loaded machine one was still drawn after the 3.1 s, and a drop then made it the friend's page's own for good. So each round
// clears both pages again (a chunk just loaded can bring one out), till for QUIET_ROUNDS rounds in a row there was none to clear,
// nothing said and not yet heard, and no copy on either page of a robot the other hasn't got. If that never comes, nothing after it
// can be judged: it throws (the part did not finish, exit 2)
const QUIET_ROUNDS = 10;
async function quiet() {
  let still = 0, last = null;
  const clear = (C) => C.js(`const n = G.robots.length; ${QUIET} const P = T.peer; return { cleared: n - G.robots.length, toSay: P ? P.q.length + (P.fly ? 1 : 0) : -1, drawn: P ? [...P.robots.keys()] : [], own: G.robots.filter((r) => !r.net).map((r) => r.nid) };`);
  const done = await wait(8000, async () => {
    const [a, b] = last = await Promise.all([clear(A), clear(B)]), left = (x, y) => x.drawn.some((n) => !y.own.includes(n));
    still = a.cleared || b.cleared || a.toSay || b.toSay || left(a, b) || left(b, a) ? 0 : still + 1; return still >= QUIET_ROUNDS;
  });
  if (!done) throw new Error("can't judge: the field never went quiet on both pages: " + JSON.stringify({ wait: WAIT.last, pages: last }).slice(0, 900));
}
// #415: both pages play n rounds of wait() on, however long they take ("and stays that way": run(1500) could be one round under load)
async function playOn(n) { let k = 0; if (!(await wait(0, async () => ++k >= n))) throw new Error(`can't judge: under ${n} rounds played in ${WAIT.cap} ms`); }
// the line that page D dropped is down on both: D on its own, the other waiting
const parted = async (D) => { const [d, o] = await Promise.all([D.st(), (D === A ? B : A).st()]); return d.net === 'dropped' && o.net === 'waiting'; };
const near = (a, b, d = 0.8) => Math.hypot(a.x - b.x, a.z - b.z) < d;

// #311 (looks, garage): one reader for both pages and both builds (main's too): what the model shows
const LOOK = `const lookOf = (md) => { if (!md) return null; const kinds = {}; for (const o of md.up?.meshes || []) if (o.parent) kinds[o.userData.upgrade] = (kinds[o.userData.upgrade] || 0) + 1;
  const hex = (role) => (md.paintMats ? [...new Set([...md.paintMats[role].values()].map((c) => '#' + c.color.getHexString()))].sort() : null);
  return { legs: md.legShape, legCount: md.legCount, torso: md.torsoShape, arms: md.armShape, kinds, finish: md.finish ?? null, body: hex('body'), trim: hex('trim'),
    decal: md.decals?.planes.some((q) => q.visible) ? md.paintNow?.decal ?? null : 'none',
    emblem: md.decals?.planes.some((q) => q.visible) ? md.decals.mat.map?.userData?.emblem ?? null : null, tiers: md.tierNow?.tiers ?? null, extras: (md.tierX || []).length,
    badge: md.pilot?.badge.material.map?.image?.emblem?.icon ?? null }; };`;
const mine = (C) => C.js(LOOK + 'return lookOf(m0().model);'), friend = (C) => C.js(LOOK + 'return lookOf(T.peer?.m?.model);');
const same = (a, b) => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
// each page's own mech as built, and its friend's as drawn here, till they match (or 6 s). #331: first, till each page has
// said its look as it is now and its line has gone through (nothing queued, nothing waiting for the friend's ack: so the
// friend has it), or 20 s: a page drawing a new build here (software GL) can sit for seconds, and a read of both pages
// takes as long, so the 6 s alone could end before the look had been sent. (That wait can't tell where the look went in the
// line, ahead of a queue or behind it: the garage row checks that)
const said = (C) => C.js(`const P = T.peer; return !!P && T.lookSent === JSON.stringify(T.lookOf()) && !P.q.length && !P.fly;`);
const match = async () => { await run(20000, async () => (await said(A)) && (await said(B))); let v; await run(6000, async () => { v = { a: await mine(A), aSeen: await friend(B), b: await mine(B), bSeen: await friend(A) }; return same(v.a, v.aSeen) && same(v.b, v.bSeen); }); return v; };

const RUNS = {
  async rules(ok) {
    // no relay: the plain file
    await A.open(1280, 800, false, fileUrl);
    let r = await A.js(`R.player('tester'); R.start(0); R.manual(true); R.step(2); const may = T.may(), shown = (id) => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0; };
      return { may, btn: shown('twoB'), open: T.open(), on: T.on, socks: window.__sockets }; `);
    ok('waves: no two players (no button, the panel stays shut)', !r.may && !r.btn && !r.open && !r.on && r.socks === 0, r);
    await A.open(1280, 800, false, fileUrl); await A.world('tester');
    r = await A.js(`T.open(); const a = T.status(); T.host(); const b = T.status(); T.joinPage(); const c = T.status(); return { a, b, c, txt: document.querySelector('#two .tw-msg').textContent, cls: document.querySelector('#two .tw-msg').className, socks: window.__sockets };`);
    ok(`no relay: one calm line ("${r.txt}"), no socket`, r.txt === 'Two players works at home: ask a parent to start the game server' && /calm/.test(r.cls) && r.b.page === 'off' && r.c.page === 'off' && r.socks === 0, r);
    await Promise.all([A.open(1280, 800, false), B.open(1280, 800, false)]); await A.world('tester'); await B.world('robo');
    r = await A.js(`T.open(); return T.status();`); ok('with the relay: HOST and JOIN, no line', r.available && r.page === 'off' && r.msg === '', r);
    A.refuse = true; await A.js(`T.host(); return 1;`); await sleep(300); r = await A.st(); A.refuse = false;
    ok('the server not there: it says so, and can be tried again', r.net === 'off' && r.page === 'off' && /Could not reach/.test(r.msg), r);
    await A.js(`T.host(); return 1;`); await sleep(300); r = await A.st();
    ok(`host: a code of 4 pictures (${r.code}), waiting`, r.page === 'wait' && r.net === 'waiting' && r.code?.length === 4 && r.you === 0 && A.peer.url === 'ws://rb.test/ww', { r, u: A.peer.url });
    const code = r.code, wrong = code.map((n) => (n + 1) % 8);
    await B.js(`T.open(); T.joinPage(); return 1;`); for (const n of wrong) await B.js(`T.tapKey(${n}); return 1;`); await sleep(300); r = await B.st();
    ok('a wrong code: said so, the pictures empty again', r.page === 'join' && r.net === 'off' && r.msg === 'No game has those pictures. Try again!' && r.entry.length === 0, r);
    const f = fake(); Rooms.join(f, code); await sleep(200);
    for (const n of code) await B.js(`T.tapKey(${n}); return 1;`); await sleep(300); r = await B.st();
    ok('a full room: said so', r.page === 'join' && r.msg === 'That game has two players already', r);
    f.send = () => {}; f.got(JSON.stringify({ t: 'hi', g: 'ww', v: 1, world: 'x', av: { icon: 'fox', color: '#ffffff' } })); await sleep(300); r = await A.st();
    ok('a friend in another game: refused calmly, the room left', r.net === 'off' && !r.peer && /different world/.test(r.msg) && r.calm, r);
    f.gone();
    for (const [nm, hi] of [['Robot Battle with another world seed', { g: 'rb', v: 1, seed: 1 }], ['another game with the same seed', { g: 'ww', v: 1, seed: await A.ev('window.__rb.WORLD.seed') }], ['a newer page', { g: 'rb', v: 99, seed: await A.ev('window.__rb.WORLD.seed') }]]) {
      await A.js(`T.host(); return 1;`); await sleep(300); const q = fake(); Rooms.join(q, (await A.st()).code); q.got(JSON.stringify({ t: 'hi', world: 'x', av: { icon: 'sun', color: '#ffffff' }, ...hi })); await sleep(300); r = await A.st(); q.gone();
      ok(`${nm}: refused calmly too`, r.net === 'off' && !r.peer && /different world/.test(r.msg) && r.calm, r);
    }
    Rooms.misses = { t: Date.now(), n: MISS_MAX }; for (const n of code) await B.js(`T.joinPage(); return 1;`); for (const n of code) await B.js(`T.tapKey(${n}); return 1;`); await sleep(300); r = await B.st(); Rooms.misses = { t: 0, n: 0 };
    ok('a busy server: said so', r.net === 'off' && /busy/.test(r.msg), r);
    await A.js(`T.close(); return 1;`); await B.js(`T.close(); return 1;`);
    await meet(); const [a, b] = [await A.st(), await B.st()];
    ok('join: both together, the host 0 and the joiner 1', a.you === 0 && b.you === 1 && a.page === 'together' && b.page === 'together', { a, b });
    ok("each has the other's icon and colour", a.peer.av.icon === 'sun' && a.peer.av.color === '#ff8a1f' && b.peer.av.icon === 'bow' && b.peer.av.color === '#3fb4ff', { a: a.peer.av, b: b.peer.av });
    await B.js(`T.leave(); return 1;`); await run(500); const [c, d] = [await A.st(), await B.st()];
    ok('leave: the one left waits with the same pictures, the other is out; no friend on either', c.net === 'waiting' && c.page === 'wait' && !c.peer && c.mechs === 1 && d.net === 'off' && !d.peer && d.mechs === 1, { c, d });
    await B.js(`T.join(${JSON.stringify(c.code)}); return 1;`); ok('and joins again with them', await run(6000, together), await B.st());
  },
  async play(ok) {
    await meet(); await quiet();
    const pos = (C) => C.js(`const m = m0(); return { x: m.pos.x, y: m.pos.y, z: m.pos.z, h: m.legHeading, speed: m.speed };`);
    let a = await pos(A), b = await pos(B), sa = await A.st(), sb = await B.st();
    ok(`the joiner starts beside the host (${Math.hypot(a.x - b.x, a.z - b.z).toFixed(1)} m)`, Math.hypot(a.x - b.x, a.z - b.z) > 3 && Math.hypot(a.x - b.x, a.z - b.z) < 12, { a, b });
    ok('each sees the other where they are', near(sa.peer.m, b) && near(sb.peer.m, a), { sa: sa.peer.m, sb: sb.peer.m, a, b });
    await A.js(`R.hold('KeyW', true); return 1;`); await run(1500); const mid = await B.st(), a1 = await pos(A); await A.js(`R.hold('KeyW', false); return 1;`); await run(1200);
    a = await pos(A); sb = await B.st();
    ok(`the host drives ${Math.hypot(a.x - sa.peer.m.x, a.z - sa.peer.m.z).toFixed(0)} m: the friend's screen follows as it goes and at the end`, Math.hypot(mid.peer.m.x - a1.x, mid.peer.m.z - a1.z) < 6 && near(sb.peer.m, a) && Math.abs(sb.peer.m.y - a.y) < 0.5, { mid: mid.peer.m, a1, end: sb.peer.m, a });
    await A.js(`R.aim(0, 1.2, 0.1); return 1;`); await run(3000, async () => Math.abs(await B.js(`return T.peer.m.torsoYaw;`) - 1.2) < 0.1); let r = await B.js(`const m = T.peer.m; return { t: m.torsoYaw, p: m.aimPitch };`); ok('its aim follows', Math.abs(r.t - 1.2) < 0.1, r);
    await A.js(`R.fire(0, 'punch'); R.step(1); return 1;`); r = await run(1500, async () => (await B.js(`return T.peer.m.swing?.w || null;`))); ok('its punch is seen', r === 'punch', r);
    // (#265) waits for the friend's shotsIn to rise, up to 6 s, as 'its aim follows' does: a slow run only takes longer
    const n0 = (await B.st()).peer.shotsIn, s0 = Date.now(); await A.js(`R.fire(0, 'gun'); return 1;`); await run(6000, async () => (await B.st()).peer.shotsIn > n0);
    r = { n0, n: (await B.st()).peer.shotsIn, ms: Date.now() - s0 }; ok('its shot is seen', r.n > n0, r);
    r = await B.js(`return R.Bullets.list.filter((q) => q.ghost).every((q) => q.dmg === 0);`); ok('(and does nothing there)', r, r);
    await A.js(`window.__hurts = true; R.hurt(0, 1e5, 'hit'); return 1;`); r = await run(2500, async () => (await B.st()).peer.m.state === 'down'); ok("the friend's mech down is seen down", r, await B.st()); await A.js(`window.__hurts = false; return 1;`);
    r = await run(20000, async () => (await B.st()).peer.m.state === 'up'); ok('and up again (no game over)', r, await B.st());
    // the tag / arrow
    await B.js(`const m = m0(), p = T.peer.m.pos; R.teleport(0, p.x + 24, p.z); R.aim(0, Math.PI / 2); G.humans[0].rig.snap = true; return 1;`); await run(400); const t1 = (await B.st()).peer.shown, v1 = await B.ev(`document.getElementById('peerTag').classList.contains('on')`);
    await B.shot('two-desktop-tag');
    await B.js(`R.aim(0, -Math.PI / 2); G.humans[0].rig.snap = true; return 1;`); await run(400); const t2 = (await B.st()).peer.shown;
    await B.shot('two-desktop-arrow');
    ok('facing the friend: their face over their mech; facing away: an arrow at the edge', t1?.on === 'tag' && v1 && t2?.on === 'arrow' && t2.x >= 42 && t2.x <= 1238 && t2.y >= 40 && t2.y <= 680, { t1, t2 });
    // places, together
    const place = await A.js(`const s = R.worldSummits(1500).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0], cv = R.worldCaves(1500).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; return { s, cv };`);
    for (const [nm, x, z] of [['a summit', place.s.x, place.s.z], ['a cave', (place.cv.x + place.cv.bx) / 2, (place.cv.z + place.cv.bz) / 2]]) {
      await A.js(`R.worldGo(${x}, ${z}); return 1;`); await B.js(`R.worldGo(${x} + 2, ${z}); return 1;`); await run(900); await run(3000, async () => near((await A.st()).peer.m, await pos(B), 0.1) && near((await B.st()).peer.m, await pos(A), 0.1));
      a = await pos(A); b = await pos(B); sa = await A.st(); sb = await B.st();
      ok(`${nm}: together in it, each at the same height on both screens`, near(sa.peer.m, b) && near(sb.peer.m, a) && Math.abs(sb.peer.m.y - a.y) < 0.3 && Math.abs(sa.peer.m.y - b.y) < 0.3, { a, b, sa: sa.peer.m, sb: sb.peer.m });
      if (nm === 'a summit') { const up = await Promise.all([A, B].map((C) => C.js(`return [...W.summits.values()].filter((s) => s.up).length;`))); ok('the summit flag is up on both', up[0] > 0 && up[1] > 0, up); }
    }
    let tw = null; for (const [x, z] of [[300, 0], [0, 300], [-300, 0], [0, -300], [600, 0], [0, 600], [-600, 0], [0, -600], [500, 500], [-500, 500], [800, 200]]) { tw = await A.js(`R.worldGo(${x}, ${z}); return R.worldTowers(1)[0] || null;`); if (tw) break; }
    if (!tw) ok('a tower found', false, tw); else {
      await A.js(`R.worldGo(${tw.x}, ${tw.z}); return 1;`); await B.js(`R.worldGo(${tw.x} + 3, ${tw.z}); return 1;`); await run(900); await run(3000, async () => near((await A.st()).peer.m, await pos(B), 0.1) && near((await B.st()).peer.m, await pos(A), 0.1)); a = await pos(A); b = await pos(B); sa = await A.st(); sb = await B.st();
      const inn = await Promise.all([A, B].map((C) => C.js(`return !!W.inTower(m0().pos.x, m0().pos.z);`)));
      ok('a tower: both inside it together', near(sa.peer.m, b) && near(sb.peer.m, a) && inn[0] && inn[1], { a, b, inn, tw, sa: sa.peer.m, sb: sb.peer.m });
    }
    // #263: the joiner's spot beside a host in a cave, with the cave cache cleared partway through its lookups (World.caves
    // clears itself past 8192 entries and makes each cave anew). The host stands where the first spot tried, 5 m along +x,
    // is outside the cave, so the joiner has to be placed by the search: it must still end up in the host's cave.
    r = await A.js(`const cv = W.inCave(${(place.cv.x + place.cv.bx) / 2}, ${(place.cv.z + place.cv.bz) / 2}); if (!cv) return null;
      const K = R.WORLD.cave; let host = null; for (let lz = -3; lz > -K.back + 2 && !host; lz -= 1) for (let lx = -K.hw + 1.5; lx <= K.hw - 1.5 && !host; lx += 0.5) { const [x, z] = W.toWorld(cv, lx, lz); if (W.inCave(x, z, 1) && !W.inCave(x + 5, z)) host = [x, z]; }
      if (!host) return { host };
      const same = () => { const p = m0().pos, k = W.inCave(p.x, p.z); return { at: [p.x, p.z], ok: !!k && k.cx === cv.cx && k.cz === cv.cz }; };
      T.beside(host[0], host[1]); const plain = same();
      const o = W.inCave; let n = 0, cleared = false;
      W.inCave = function (...a) { if (++n === 2) { this.caves.clear(); cleared = true; } return o.apply(this, a); };
      try { T.beside(host[0], host[1]); } finally { W.inCave = o; }
      return { host, plain, cleared, n, after: same() };`);
    ok('a host in a cave, the cave cache cleared partway through placing the joiner: the joiner still starts in the same cave', !!r?.host && r.plain.ok && r.cleared && r.after.ok, r);
  },
  async robots(ok) {
    await meet(); await quiet();
    const types = await A.js(`return Object.keys(R.ROBOT_TYPES);`), bad = [];
    for (const y of types) {
      const at = await A.js(`const p = m0().pos; return [p.x, p.z];`);
      await B.js(`R.worldGo(${at[0]} + 6, ${at[1]}); return 1;`);
      const own = await A.js(`const L = [].concat(R.spawn('${y}', ${at[0]} + 14, ${at[1]} + 14)); return L.map((r) => '0:' + r.id);`);
      // (#399: one of those just spawned: a Ninja's minion quiet() took can still be drawn there on a slow machine, and was taken for the new one)
      const got = await wait(4000, async () => { const b = await B.st(), l = b.peer.puppets.filter((r) => r.type === y && own.includes(r.nid)); return l.length ? l : null; });
      if (!got) { bad.push([y, 'not seen', (await A.st()).own.map((r) => r.type), WAIT.last]); await quiet(); continue; }
      await run(500);
      const a = await A.st(), b = await B.st(); const pos = b.peer.puppets.every((p) => { const o = a.own.find((q) => q.nid === p.nid); return !o || Math.hypot(o.x - p.x, o.z - p.z) < 3.5; });
      const nid = got[0].nid; const own1 = a.own.find((q) => q.nid === nid);
      if (!pos) bad.push([y, 'apart']);
      // hit from the friend's page
      await B.js(`const r = pup('${nid}'); if (r) { r.under = false; R.damage(r.id, 7, 'gun'); } return 1;`);
      const h = await wait(2500, async () => { const q = (await A.st()).own.find((r) => r.nid === nid); return q && q.health < own1.health - 1; }); if (!h) bad.push([y, 'hit not felt', own1, (await A.st()).own.find((q) => q.nid === nid), WAIT.last]);
      // beaten by its owner: down on both, at the same place; then asked for and taken apart by the friend
      await A.js(`const r = G.robots.find((q) => q.nid === '${nid}'); if (r) { r.under = false; R.damage(r.id, 1e7, 'gun'); } return 1;`);
      const dn = await wait(3000, async () => (await B.st()).peer.puppets.find((r) => r.nid === nid)?.state === 'down'); if (!dn) { bad.push([y, 'not down on B', await whereIs(nid)]); }
      else {
        const res = await B.js(`const r = pup('${nid}'); let c = null; for (const o of [2.5, 5, 7]) { R.teleport(0, r.pos.x + o, r.pos.z); c = R.choose(r.id, 'fix'); if (c.ok || c.why === 'asked') break; } return { ok: c.ok, why: c.why };`);
        if (res.why !== 'asked') bad.push([y, 'not asked for', res]);
        const mine = await wait(3000, async () => { const b2 = await B.st(); return b2.own.find((r) => r.nid === nid) && (await A.st()).peer.puppets.find((r) => r.nid === nid); });
        if (!mine) bad.push([y, 'not handed over', await whereIs(nid)]); else {
          const f = await B.js(`const r = pup('${nid}'); return { board: !!r.wires, rep: G.humans[0].repair?.kind || null, ui: R.state().ui || null, st: r.state };`);
          if (!f.board || f.rep !== 'fix') bad.push([y, 'no fix opened', f]);
          const solved = await B.js(`const r = pup('${nid}'); let s = false, e = null; try { s = solve(r.id); } catch (x) { e = String(x); } return { s, e, left: G.robots.includes(r), squad: G.squad.includes(r) };`);
          if (!solved.s) bad.push([y, 'not solved', solved]);
          const gone = await wait(3000, async () => !(await A.st()).peer.puppets.some((r) => r.nid === nid) && !(await A.st()).own.some((r) => r.nid === nid)); if (!gone) bad.push([y, 'still on the owner', await whereIs(nid)]);
        }
      }
      await B.js(`for (const r of [...G.squad]) R.sendHome(r.id), R.sendHome(r.id); return 1;`); await A.js(`R.leaveFix(); return 1;`); await quiet();
    }
    ok(`every robot type (${types.length}): drawn on both, hit from the friend's page, down on both, handed over, fixed by the friend, gone from the owner`, bad.length === 0, bad);
    // both at one robot
    let at = await A.js(`const p = m0().pos; return [p.x, p.z];`); await B.js(`R.worldGo(${at[0]} + 6, ${at[1]}); return 1;`);
    let id = await A.js(`return R.spawn('charger', ${at[0]} + 3, ${at[1]} + 2).id;`); let nid = await wait(4000, async () => (await B.st()).peer.puppets.find((r) => r.nid === '0:' + id)?.nid);
    await A.js(`R.damage(${id}, 1e7, 'gun'); return 1;`); await wait(2500, async () => (await B.st()).peer.puppets.find((r) => r.nid === nid)?.state === 'down');
    const ca = await A.js(`const r = G.robots.find((q) => q.id === ${id}); R.teleport(0, r.pos.x + 3, r.pos.z); const c = R.choose(${id}, 'fix'); return c.ok;`); const seen = await wait(2000, async () => (await B.st()).peer.puppets.find((r) => r.nid === nid)?.fixing);
    const busy = await B.js(`const r = pup('${nid}'); R.teleport(0, r.pos.x - 3, r.pos.z); const c = R.choose(r.id, 'fix'); return c.why;`); await run(700);
    const still = await A.js(`return G.humans[0].repair?.r.id === ${id};`);
    ok('one is fixing it: the friend sees that and cannot take it', ca && seen && busy === 'busy' && still, { ca, seen, busy, still });
    // (#252: headless software GL makes each render a 250-330 ms long task on both pages, so the no lands 0.1 to 1.2 s after the ask;
    // it was waited for a fixed 1.2 s and missed now and then. It is waited for, up to 3.5 s, inside the 4 s an ask is kept)
    await B.ev(`document.getElementById('twToast').textContent = ''`); const t0 = Date.now();
    const race = await B.js(`const r = pup('${nid}'); r.repairBy = null; const c = R.choose(r.id, 'fix'); return c.why;`);
    const said = await run(3500, async () => /fixing that one/.test(await B.ev(`document.getElementById('twToast').textContent`)) && Date.now() - t0); const toast = await B.ev(`document.getElementById('twToast').textContent`);
    ok(`asked for in the same moment: no, with a calm line (after ${said || '-'} ms)`, race === 'asked' && said && /fixing that one/.test(toast) && await A.js(`return G.humans[0].repair?.r.id === ${id};`), { race, toast, said });
    await A.js(`R.leaveFix(); return 1;`);
    // the friend's squadmate is seen
    const sq = await A.js(`const r = G.robots.find((q) => q.id === ${id}); R.teleport(0, r.pos.x + 3, r.pos.z); const c = R.choose(${id}, 'fix', 'Boltz'); return c.ok && solve(${id}) && G.squad.length;`);
    const mate = await wait(3000, async () => (await B.st()).mates[0]); ok("the friend's squadmate walks on this screen too, with no name sent", sq === 1 && mate?.type === 'charger' && mate.name !== 'Boltz' && !Wire.frames.some((f) => /Boltz/.test(f)), { sq, mate, wait: WAIT.last });
    // a robot hurts the friend's mech
    await quiet(); await A.js(`const p = T.peer.m; window.__x = p; return 1;`);
    const hp0 = await B.js(`window.__hurts = true; m0().health = m0().maxHealth; return m0().health;`);
    await A.js(`T.hurtPeer(T.peer.m, 9, 'hit'); return 1;`); const hp = await run(2000, async () => { const h = await B.js(`return m0().health;`); return h < hp0 ? h : 0; }); ok("a robot's hit on the friend's mech takes their energy, on their page", hp && hp0 - hp >= 4 && hp0 - hp <= 10, { hp0, hp }); await B.js(`window.__hurts = false; return 1;`);
    // a lost event is sent again
    at = await A.js(`const p = m0().pos; return [p.x, p.z];`); await B.js(`R.worldGo(${at[0]} + 6, ${at[1]}); return 1;`); await run(300);
    // (#415: both lines empty first, else the two frames lost can be of something said before; then it's that robot, by its id, that is
    // waited for; were anything else lost instead, this could not judge)
    if (!(await wait(5000, async () => { const [a, b] = await Promise.all([A.st(), B.st()]); return a.peer.queue === 0 && b.peer.queue === 0; }))) throw new Error("can't judge: the two lines never went empty: " + JSON.stringify(WAIT.last));
    Wire.lost.length = 0; Wire.loseEv = 2; const nl = '0:' + await A.js(`return R.spawn('bouncer', ${at[0]} + 20, ${at[1]} + 20).id;`);
    const lost = !!(await wait(5000, async () => (await B.st()).peer.puppets.some((r) => r.nid === nl)));
    if (!Wire.lost.length || Wire.lost.some((f) => !f.includes(`"e":"new","n":"${nl}"`))) throw new Error("can't judge: what was lost was not word of the new robot: " + JSON.stringify({ nl, lost: Wire.lost.map((f) => f.slice(0, 160)) }));
    ok('an event lost on the way is sent again', lost && Wire.loseEv === 0, { lost, loseEv: Wire.loseEv, lostFrames: Wire.lost.length, wait: WAIT.last }); Wire.loseEv = 0;
    // one chunk's robots on both pages: one copy
    await quiet(); const cell = await A.js(`let best = null; for (const ch of W.chunks.values()) {} for (let d = 100; d < 900 && !best; d += 60) { R.worldGo(d, d); for (const [k, l] of W.live) if (!l.boss && l.length) { best = { k, x: l[0].pos.x, z: l[0].pos.z, n: l.length }; break; } } return best;`);
    if (!cell) ok('a chunk with robots', false, cell); else {
      await A.js(`R.worldGo(${cell.x} + 50, ${cell.z}); return 1;`); await B.js(`R.worldGo(${cell.x} - 50, ${cell.z}); return 1;`); await run(3500);
      const [a, b] = [await A.st(), await B.st()]; const ka = [...a.own.map((r) => r.key), ...a.peer.puppets.map((r) => r.key)].filter((k) => k === cell.k).length, kb = [...b.own.map((r) => r.key), ...b.peer.puppets.map((r) => r.key)].filter((k) => k === cell.k).length;
      const ids = (s) => [...s.own.filter((r) => r.key === cell.k).map((r) => r.nid), ...s.peer.puppets.filter((r) => r.key === cell.k).map((r) => r.nid)].sort().join();
      ok(`a chunk's robots both pages brought out: the same ${ka} on both`, ka > 0 && ka === kb && ids(a) === ids(b), { ka, kb, a: ids(a), b: ids(b), cell });
    }
  },
  async things(ok) {
    const code = await meet(); await quiet(); const keys0 = [await A.js('return keys();'), await B.js('return keys();')];
    // a part
    const part = await A.js(`let q = null; for (let d = 60; d < 900 && !q; d += 50) { R.worldGo(d, -d); q = R.Hidden.list.find((c) => c.wkey && !c.found && W.chunks.size); } return q && { x: q.x, z: q.z, k: q.wkey };`);
    await B.js(`R.worldGo(${part.x} + 25, ${part.z}); return 1;`); await run(500);
    const there = await B.js(`return R.Hidden.list.some((q) => q.wkey === '${part.k}' && !q.found);`), bag0 = await B.js(`return JSON.stringify(G.bag);`);
    await A.js(`R.teleport(0, ${part.x}, ${part.z}); return 1;`); const gone = await run(2500, async () => B.js(`return !R.Hidden.list.some((q) => q.wkey === '${part.k}' && !q.found);`));
    ok('a part on the ground is there on both; picked up by one, it goes from both, and only the finder has it', there && gone && (await B.js(`return JSON.stringify(G.bag);`)) === bag0 && await A.js(`return JSON.stringify(rec('tester')?.world || {}).includes('${part.k}');`) && !(await B.js(`return JSON.stringify(rec('robo')?.world || {}).includes('${part.k}');`)), { there, gone });
    // a part the joiner (B) walks onto alone: the host's page says yes, and it is B's
    const findPart = (C, d0) => C.js(`let q = null; for (let d = ${d0}; d < ${d0} + 900 && !q; d += 50) { R.worldGo(-d, -d); q = R.Hidden.list.find((c) => c.wkey && !c.found); } return q && { x: q.x, z: q.z, k: q.wkey };`);
    const p2 = await findPart(A, 120); await B.js(`R.worldGo(${p2.x} + 25, ${p2.z}); return 1;`); await run(500);
    const bg0 = await B.js(`return JSON.stringify(G.bag);`); await B.js(`R.teleport(0, ${p2.x}, ${p2.z}); return 1;`);
    const got2 = await run(3000, async () => B.js(`return JSON.stringify(rec('robo')?.world || {}).includes('${p2.k}');`));
    const bg1 = await B.js(`return JSON.stringify(G.bag);`), ha = await A.js(`return { there: R.Hidden.list.some((q) => q.wkey === '${p2.k}' && !q.found), rec: JSON.stringify(rec('tester')?.world || {}).includes('${p2.k}') };`), asked = Wire.frames.some((f) => f.includes('"wantpart"') && f.includes(p2.k));
    ok("the joiner's own part: asked for, then theirs (bag and record), and gone from the host's screen", got2 && asked && bg1 !== bg0 && !ha.there && !ha.rec, { got2, asked, bg0, bg1, ha, p2 });
    // one part, both on it in the same moment: one bag and one record only
    const p3 = await findPart(A, 400); await B.js(`R.worldGo(${p3.x} + 25, ${p3.z}); return 1;`); await run(500);
    const bags = [await A.js(`return JSON.stringify(G.bag);`), await B.js(`return JSON.stringify(G.bag);`)];
    await Promise.all([A.js(`R.teleport(0, ${p3.x}, ${p3.z}); return 1;`), B.js(`R.teleport(0, ${p3.x} + 0.3, ${p3.z}); return 1;`)]); await run(2500);
    const has = [await A.js(`return JSON.stringify(rec('tester')?.world || {}).includes('${p3.k}');`), await B.js(`return JSON.stringify(rec('robo')?.world || {}).includes('${p3.k}');`)], bag2 = [await A.js(`return JSON.stringify(G.bag);`), await B.js(`return JSON.stringify(G.bag);`)];
    ok('one part stepped on by both in the same moment: in one bag and one record, gone from both', has.filter(Boolean).length === 1 && bag2.filter((b, i) => b !== bags[i]).length === 1 && await B.js(`return !R.Hidden.list.some((q) => q.wkey === '${p3.k}' && !q.found);`), { has, bags, bag2 });
    // the host's page only says no to a part its own player took while together; every other ask is the joiner's
    const recHas = (C, id, k) => C.js(`return JSON.stringify(rec('${id}')?.world || {}).includes('${k}');`);
    const noFor = (k) => Wire.frames.filter((f) => f.includes('"nopart"') && f.includes(k)).length;
    // far apart: the host's page has never loaded that chunk
    const p4 = await B.js(`let q = null; for (let d = 2400; d < 3400 && !q; d += 50) { R.worldGo(d, -d); q = R.Hidden.list.find((c) => c.wkey && !c.found); } return q && { x: q.x, z: q.z, k: q.wkey };`);
    const hostKnows = await A.js(`return R.Hidden.list.some((q) => q.wkey === '${p4?.k}');`), far = await A.js(`const p = m0().pos; return Math.round(Math.hypot(p.x - ${p4?.x}, p.z - ${p4?.z}));`), bg4 = await B.js(`return JSON.stringify(G.bag);`);
    await B.js(`R.teleport(0, ${p4?.x}, ${p4?.z}); return 1;`); const got4 = await run(3000, async () => recHas(B, 'robo', p4.k));
    ok(`far apart (${far} m): a part the host's page never loaded is the joiner's (bag and record)`, p4 && !hostKnows && far > 1000 && got4 && (await B.js(`return JSON.stringify(G.bag);`)) !== bg4 && noFor(p4.k) === 0, { p4, hostKnows, far, got4, no: noFor(p4.k) });
    // the host took it while the joiner was out: each sees their own world for that, so the joiner still gets it
    await B.js(`T.leave(); return 1;`); await run(500);
    const p5 = await findPart(A, 1500); await A.js(`R.teleport(0, ${p5.x}, ${p5.z}); return 1;`); const hostHas = await run(2500, async () => recHas(A, 'tester', p5.k)); await A.js(`R.worldGo(${p5.x} + 40, ${p5.z}); return 1;`);
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back5 = await run(8000, together); await run(400);
    await B.js(`R.worldGo(${p5.x} + 25, ${p5.z}); return 1;`); await run(600); const seen5 = await B.js(`return R.Hidden.list.some((q) => q.wkey === '${p5.k}' && !q.found);`), bg5 = await B.js(`return JSON.stringify(G.bag);`);
    await B.js(`R.teleport(0, ${p5.x}, ${p5.z}); return 1;`); const got5 = await run(3000, async () => recHas(B, 'robo', p5.k));
    ok("a part the host already has (taken while the joiner was out): still there for the joiner, and theirs when they step on it", hostHas && back5 && seen5 && got5 && (await B.js(`return JSON.stringify(G.bag);`)) !== bg5 && noFor(p5.k) === 0, { hostHas, back5, seen5, got5, no: noFor(p5.k) });
    // the host's yes is lost to a rejoin: asked again, the answer is yes again
    const p6 = await findPart(A, 1900); await B.js(`R.worldGo(${p6.x} + 25, ${p6.z}); return 1;`); await run(600);
    await A.js(`const say = T.say; T.say = function (o) { if (o?.e === 'givepart') { T.say = say; window.__lostYes = o.k; return; } return say.call(this, o); }; return 1;`);
    const bg6 = await B.js(`return JSON.stringify(G.bag);`); await B.js(`R.teleport(0, ${p6.x}, ${p6.z}); return 1;`);
    const gave6 = await run(3000, async () => A.js(`return window.__lostYes === '${p6.k}' && W.taken.has('${p6.k}');`)); await B.js(`R.teleport(0, ${p6.x} + 25, ${p6.z}); T.leave(); return 1;`); await run(500);
    const none6 = !(await recHas(B, 'robo', p6.k)); await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back6 = await run(8000, together); await run(400);
    await B.js(`R.teleport(0, ${p6.x}, ${p6.z}); return 1;`); const got6 = await run(4000, async () => recHas(B, 'robo', p6.k));
    ok("the host's yes lost to a rejoin: asked again, it is yes again, and the part is the joiner's", gave6 && none6 && back6 && got6 && (await B.js(`return JSON.stringify(G.bag);`)) !== bg6 && noFor(p6.k) === 0, { gave6, none6, back6, got6, no: noFor(p6.k) });
    // and a part the host took while together is still a no
    const p7 = await findPart(A, 2300); await B.js(`R.worldGo(${p7.x} + 25, ${p7.z}); return 1;`); await run(600);
    await A.js(`R.teleport(0, ${p7.x}, ${p7.z}); return 1;`); const n7 = await run(4000, async () => { const v = await B.js(`const q = R.Hidden.list.find((c) => c.wkey === '${p7.k}'); return q ? (q.found ? 'found' : 'there') : 'none';`); return v !== 'there' && v; }) || 'there';
    const want7 = await B.js(`T.say({ e: 'wantpart', k: '${p7.k}' }); return 1;`); const no7 = await run(3000, async () => noFor(p7.k) > 0); await run(500);
    ok('a part the host took while together: an ask for it is told no, and it stays in one bag', want7 && no7 && n7 !== 'there' && !(await recHas(B, 'robo', p7.k)) && await recHas(A, 'tester', p7.k), { n7, no7 });
    // a kit
    const at = await A.js(`const p = m0().pos; return [p.x, p.z];`); await A.js(`R.Kits.drop({ pos: { x: ${at[0]} + 14, z: ${at[1]} }, legHeading: 0, wlevel: 1 }); return 1;`).catch(() => null);
    const kitHook = await A.js(`return !!R.Kits;`);
    if (!kitHook) ok('__rb.Kits', false); else {
      const k = await run(2500, async () => B.js(`const k = R.Kits.list.find((q) => q.nid); return k && { x: k.x, z: k.z, n: k.nid };`)); const ka = await A.js(`const k = R.Kits.list.find((q) => q.nid); return k && { x: k.x, z: k.z, n: k.nid };`);
      ok('a dropped kit lies at the same place on both', k && ka && near(k, ka, 0.1) && k.n === ka.n, { k, ka });
      await B.js(`window.__hurts = true; m0().health = 20; R.teleport(0, ${k?.x}, ${k?.z}); return 1;`); const kg = await run(2500, async () => A.js(`return !R.Kits.list.some((q) => q.nid === '${k?.n}');`)); const bh = await B.js(`const h = m0().health; window.__hurts = false; return h;`);
      ok('whoever steps on it is mended, and it goes from both', kg && bh > 20, { kg, bh });
    }
    // a prop
    const prop = await A.js(`const p = m0().pos, q = R.Props.list.filter((c) => c.wkey && !c.broken).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; return q && { k: q.wkey, x: q.x, z: q.z };`);
    await B.js(`R.worldGo(${prop.x} + 15, ${prop.z}); return 1;`); await run(300);
    const pb = await B.js(`return !!R.Props.list.find((q) => q.wkey === '${prop.k}' && !q.broken);`); await A.js(`R.Props.smash(R.Props.list.find((q) => q.wkey === '${prop.k}'), 'gun', 1, 0); return 1;`);
    const broke = await run(2500, async () => B.js(`const q = R.Props.list.find((c) => c.wkey === '${prop.k}'); return !q || q.broken;`));
    ok("a smashed prop is smashed on both; only the smasher's record has it", pb && broke && await A.js(`return JSON.stringify(rec('tester')?.world || {}).includes('${prop.k}') || [...W.broken].includes('${prop.k}');`) && !(await B.js(`return JSON.stringify(rec('robo')?.world || {}).includes('${prop.k}');`)), { pb, broke });
    // a ring
    const ring = await A.js(`return R.worldRings(1200).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];`);
    await A.js(`R.worldGo(${ring.x} + 30, ${ring.z}); return 1;`); await run(600); await B.js(`R.worldGo(${ring.x} + 36, ${ring.z}); return 1;`); await run(3000);
    const champs = await Promise.all([A, B].map((C) => C.js(`const g = [...W.rings.values()].find((q) => Math.hypot(q.g.x - ${ring.x}, q.g.z - ${ring.z}) < 1); return g && { state: g.state, n: G.robots.filter((r) => r.ring === g.g.key).length, nid: g.champ?.nid, net: !!g.champ?.net };`)));
    ok('a ring has one champion, the same on both', champs[0]?.n === 1 && champs[1]?.n === 1 && champs[0].nid === champs[1].nid && champs[0].net !== champs[1].net, champs);
    const own = champs[0]?.net ? B : A; await own.js(`const r = G.robots.find((q) => q.ring && !q.net && Math.hypot(q.pos.x - ${ring.x}, q.pos.z - ${ring.z}) < 30); R.damage(r.id, 1e7, 'gun'); return 1;`);
    const won = await run(4000, async () => { const w = await Promise.all([A, B].map((C) => C.js(`const g = [...W.rings.values()].find((q) => Math.hypot(q.g.x - ${ring.x}, q.g.z - ${ring.z}) < 1); return g && [g.state, g.paid?.length || 0];`))); return w.every((q) => q?.[0] === 'won' && q[1] > 0) ? w : null; });
    ok('the champion beaten: the ring pays both', !!won, won);
    await quiet();
    // each record only its own: a robot fixed by B
    const at2 = await A.js(`const p = m0().pos; return [p.x, p.z];`);
    const cell = await A.js(`let best = null; for (let d = 100; d < 1200 && !best; d += 60) { R.worldGo(-d, d); for (const [k, l] of W.live) if (l.length === 1 && !l.boss) { best = { k, id: l[0].id, x: l[0].pos.x, z: l[0].pos.z }; break; } } return best;`); void at2;
    await B.js(`R.worldGo(${cell.x} + 20, ${cell.z}); return 1;`); await A.js(`R.worldGo(${cell.x} - 20, ${cell.z}); return 1;`); await run(2500);
    const n = await A.js(`const r = G.robots.find((q) => q.wkey === '${cell.k}'); r && !r.net && R.damage(r.id, 1e7, 'gun'); return r && r.nid;`); await B.js(`const r = pup('${n}'); r && !r.net && R.damage(r.id, 1e7, 'gun'); return 1;`);
    await run(3000, async () => B.js(`return pup('${n}')?.state === 'down';`));
    await B.js(`const r = pup('${n}'); for (const o of [2.5, 5, 7]) { R.teleport(0, r.pos.x + o, r.pos.z); const c = R.choose(r.id, 'fix'); if (c.ok || c.why === 'asked') break; } return 1;`);
    await run(3000, async () => B.js(`return G.humans[0].repair?.kind === 'fix';`)); const fx = await B.js(`const r = pup('${n}'); return solve(r.id);`);
    await run(1500); const ra = await A.js(`return { rec: JSON.stringify(rec('tester')?.world || {}).includes('${cell.k}'), gone: W.gone.has('${cell.k}'), left: G.robots.some((r) => r.wkey === '${cell.k}') };`), rb = await B.js(`return { rec: JSON.stringify(rec('robo')?.world || {}).includes('${cell.k}'), squad: G.squad.length };`);
    ok("a world robot fixed by the friend: it is gone here for this session, and only the fixer's record and squad have it", fx && !ra.rec && ra.gone && !ra.left && rb.rec && rb.squad >= 1, { fx, ra, rb });
    const keys1 = [await A.js('return keys();'), await B.js('return keys();')]; const K = ['robotbattle'];
    const own2 = (k, id, other) => k.every((q) => q.startsWith(K[0])) && !k.includes('robotbattle.facts.' + other); ok('storage: only the keys it had, and no key of the friend', own2(keys1[0], 'tester', 'robo') && own2(keys1[1], 'robo', 'tester') && keys1.every((k, i) => k.every((q) => keys0[i].includes(q) || /^robotbattle\.(facts|squad|garage|body|touch|waves)/.test(q))), { keys0, keys1 });
  },
  async lines(ok) {
    const code = await meet(); await quiet(); const at = await A.js(`const p = m0().pos; return [p.x, p.z];`);
    const spawnOn = async (C, y) => { await C.js(`R.spawn('${y}', ${at[0]} + 25, ${at[1]} + 25); return 1;`); };
    await spawnOn(A, 'charger'); await run(4000, async () => (await B.st()).peer.puppets.some((r) => r.type === 'charger'));
    // a pause hands its robots over
    await A.ev(`(() => { const R = window.__rb; R.Game.paused = false; R.two.isStopped0 = R.two.isStopped; R.two.isStopped = () => true; return 1; })()`);
    let r = await run(3000, async () => { const b = await B.st(); return b.own.some((q) => q.type === 'charger') && b.peer.paused; }); const a1 = await A.st();
    ok("a pause: the friend plays on, the robots are theirs, and the paused mech isn't a target", r && !a1.own.some((q) => q.type === 'charger') && a1.peer.puppets.some((q) => q.type === 'charger') && await B.js(`return T.peer.m.away === true;`), a1);
    await A.ev(`(() => { const R = window.__rb; R.two.isStopped = R.two.isStopped0; return 1; })()`); await run(500);
    // a fix open when the screen locks (the page hidden): the robot stays this page's, the board waits
    const fx0 = await A.js(`const p = m0().pos, r = R.spawn('charger', p.x + 4, p.z + 3); R.damage(r.id, 1e7, 'gun'); return r.id;`); await run(2500, async () => (await B.st()).peer.puppets.some((q) => q.id && q.type === 'charger' && q.state === 'down'));
    const fxo = await A.js(`const r = G.robots.find((q) => q.id === ${fx0}); let c = null; for (const o of [2.5, 4, 6]) { R.teleport(0, r.pos.x + o, r.pos.z); c = R.choose(r.id, 'fix'); if (c.ok) break; } return { ok: c.ok, nid: r.nid };`);
    await B.js(`const r = pup('${fxo.nid}'); r && R.worldGo(r.pos.x - 6, r.pos.z); return 1;`); await run(600);
    await A.ev(`(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); return 1; })()`); await run(1500);
    await A.ev(`(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); return document.hidden; })()`); await run(800);
    const fx1 = await A.js(`const r = G.robots.find((q) => q.id === ${fx0}); return { rep: G.humans[0].repair?.r === r, net: !!r?.net, left: !!r };`), fxb = await B.st();
    ok('a fix open when the screen locks: still open after, and the robot is still this page\'s', fxo.ok && fx1.rep && !fx1.net && fx1.left && !fxb.own.some((q) => q.nid === fxo.nid) && fxb.peer.puppets.some((q) => q.nid === fxo.nid), { fxo, fx1, own: fxb.own.map((q) => q.nid) });
    // #252: the line drops while a fix is open: the robot stays only on the page fixing it, whichever page that is
    const downAt = (C, x, z) => C.js(`return G.robots.filter((q) => q.type === 'charger' && q.state === 'down' && !q.net && Math.hypot(q.pos.x - ${x}, q.pos.z - ${z}) < 2).map((q) => ({ id: q.id, fixing: G.humans[0].repair?.r === q }));`);
    const fxp = await A.js(`const r = G.robots.find((q) => q.id === ${fx0}); return [r.pos.x, r.pos.z];`);
    await run(2000, async () => (await B.st()).peer.puppets.find((q) => q.nid === fxo.nid)?.fixing);
    B.drop(); await run(600);
    let ma = await downAt(A, ...fxp), mb = await downAt(B, ...fxp), na = await A.st(), nb = await B.st();
    ok('a line dropped while the owner fixes a robot: it stays on the fixer\'s page only, the fix still open', na.net === 'waiting' && nb.net === 'dropped' && ma.length === 1 && ma[0].fixing && mb.length === 0, { ma, mb, na: na.net, nb: nb.net });
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); let back = !!(await run(8000, together)); await run(400);
    await A.js(`R.leaveFix(); return 1;`);
    // (a second robot, so this case doesn't lean on the one before)
    const fx2 = await A.js(`const p = m0().pos, r = R.spawn('charger', p.x - 4, p.z - 6); R.damage(r.id, 1e7, 'gun'); return T.nid(r);`);
    const nid2 = await run(3000, async () => (await B.st()).peer.puppets.find((q) => q.nid === fx2 && q.state === 'down' && !q.fixing)?.nid);
    const fxp2 = await A.js(`const r = G.robots.find((q) => q.nid === '${fx2}'); return [r.pos.x, r.pos.z];`);
    const ask = await B.js(`const r = pup('${nid2}'); if (!r) return null; let c = null; for (const o of [2.5, 4, 6]) { R.teleport(0, r.pos.x - o, r.pos.z); c = R.choose(r.id, 'fix'); if (c.ok || c.why === 'asked') break; } return c.why || c.ok;`);
    const mine2 = await run(3000, async () => B.js(`return G.humans[0].repair?.kind === 'fix';`));
    await run(2000, async () => (await A.st()).peer.puppets.find((q) => q.nid === nid2)?.fixing);
    B.drop(); await run(600);
    ma = await downAt(A, ...fxp2); mb = await downAt(B, ...fxp2); na = await A.st(); nb = await B.st();
    ok('a line dropped while the friend fixes a robot they asked for: it stays on their page only, the fix still open', back && nid2 && ask === 'asked' && mine2 && na.net === 'waiting' && nb.net === 'dropped' && mb.length === 1 && mb[0].fixing && ma.length === 0, { back, nid2, ask, mine2, ma, mb, na: na.net, nb: nb.net });
    await B.js(`R.leaveFix(); T.join(${JSON.stringify(code)}); return 1;`); back = !!(await run(8000, together)); await run(400);
    ok('(and they join again)', back, [await A.st(), await B.st()]);
    await A.js(`R.leaveFix(); return 1;`);
    // #268 (Dad's B): a beaten robot with no fix open, the line drops: it stays only on the page it belongs to, and a rejoin finds one
    const lies = (C, id) => C.js(`const r = G.robots.find((q) => q.id === ${id} && !q.net); return r ? [r.pos.x, r.pos.z] : null;`);
    const allDownAt = (C, x, z) => C.js(`const L = G.robots.filter((q) => q.type === 'charger' && q.state === 'down' && Math.hypot(q.pos.x - ${x}, q.pos.z - ${z}) < 2); return { own: L.filter((q) => !q.net).length, pup: L.filter((q) => q.net).length };`);
    // a robot found by its id, wherever the fixer's mech has pushed it (a place check missed one pushed 2 m)
    const byId = (C, id) => C.js(`const r = G.robots.find((q) => q.id === ${id}); return r ? { own: !r.net, down: r.state === 'down', fixing: G.humans[0].repair?.r === r, x: r.pos.x, z: r.pos.z } : null;`);
    // beaten chargers on a page within d m of where that page last had the robot, leaving out ids it owns for other checks
    const downNear = (C, x, z, d, skip = []) => C.js(`return G.robots.filter((q) => q.type === 'charger' && q.state === 'down' && !${JSON.stringify(skip)}.includes(q.id) && Math.hypot(q.pos.x - ${x}, q.pos.z - ${z}) < ${d}).map((q) => ({ id: q.id, own: !q.net }));`);
    const dn3 = await A.js(`const p = m0().pos, s0 = R.spawn('charger', p.x + 5, p.z - 5), r = G.robots.find((q) => q.id === s0.id); R.damage(r.id, 1e7, 'gun'); r.downT = 300; return { id: r.id, nid: T.nid(r) };`);
    const dn4 = await B.js(`const p = m0().pos, s0 = R.spawn('charger', p.x - 5, p.z + 5), r = G.robots.find((q) => q.id === s0.id); R.damage(r.id, 1e7, 'gun'); r.downT = 300; return { id: r.id, nid: T.nid(r) };`);
    const seen34 = !!(await run(4000, async () => (await B.st()).peer.puppets.some((q) => q.nid === dn3.nid && q.state === 'down' && !q.fixing) && (await A.st()).peer.puppets.some((q) => q.nid === dn4.nid && q.state === 'down' && !q.fixing)));
    await run(600); dn3.at = await lies(A, dn3.id); dn4.at = await lies(B, dn4.id);
    B.drop(); await run(600);
    const d3 = [await allDownAt(A, ...dn3.at), await allDownAt(B, ...dn3.at)], d4 = [await allDownAt(A, ...dn4.at), await allDownAt(B, ...dn4.at)];
    ok("a line dropped with beaten robots lying there, no fix open: each stays only on its owner's page", seen34 && d3[0].own === 1 && d3[1].own + d3[1].pup === 0 && d4[1].own === 1 && d4[0].own + d4[0].pup === 0, { seen34, d3, d4 });
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); back = !!(await run(8000, together));
    await run(4000, async () => (await B.st()).peer.puppets.some((q) => q.nid?.startsWith('0:') && q.type === 'charger' && q.state === 'down') && (await A.st()).peer.puppets.some((q) => q.type === 'charger' && q.state === 'down')); await run(400);
    const e3 = [await allDownAt(A, ...dn3.at), await allDownAt(B, ...dn3.at)], e4 = [await allDownAt(A, ...dn4.at), await allDownAt(B, ...dn4.at)];
    ok('joined again: one of each on each page, its owner\'s own and the friend\'s copy (no second one to fix)', back && e3[0].own === 1 && e3[0].pup === 0 && e3[1].own === 0 && e3[1].pup === 1 && e4[1].own === 1 && e4[1].pup === 0 && e4[0].own === 0 && e4[0].pup === 1, { back, e3, e4 });
    // #268: the one-pulse window: a fix opened, and the line drops before any pose saying so reaches the friend (A's pulses held)
    const dn5 = await A.js(`const p = m0().pos, s0 = R.spawn('charger', p.x + 6, p.z + 6), r = G.robots.find((q) => q.id === s0.id); R.damage(r.id, 1e7, 'gun'); r.downT = 300; return { id: r.id, nid: T.nid(r) };`);
    const seen5 = !!(await run(4000, async () => (await B.st()).peer.puppets.some((q) => q.nid === dn5.nid && q.state === 'down' && !q.fixing)));
    const op5 = await A.js(`clearInterval(T.pulseT); T.pulseT = 0; const r = G.robots.find((q) => q.id === ${dn5.id}); let c = null; for (const o of [2.5, 4, 6]) { R.teleport(0, r.pos.x + o, r.pos.z); c = R.choose(r.id, 'fix'); if (c.ok) break; } return c.ok;`);
    await sleep(300); const win5 = (await B.st()).peer.puppets.find((q) => q.nid === dn5.nid);
    B.drop(); await run(600);
    // the fixer's page by the robot's id; the friend's page around where its copy last was (the friend never saw it move)
    const f5 = [await byId(A, dn5.id), win5 ? await downNear(B, win5.x, win5.z, 4, [dn4.id]) : null];
    ok('a fix opened and the line dropped before the friend heard of it: the robot is on the fixer\'s page only, the fix still open', seen5 && op5 && win5 && !win5.fixing && f5[0]?.own && f5[0].down && f5[0].fixing && f5[1]?.length === 0, { seen5, op5, win5, f5 });
    // #268: the host drops mid-fix and joins again: the board is still open on the same robot, and finishing it works
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); back = !!(await run(8000, together)); await run(400);
    const h0 = await A.js(`return { rep: G.humans[0].repair?.r.id ?? null, ui: R.state().ui };`);
    A.drop(); await run(600); const hn = [(await A.st()).net, (await B.st()).net];
    await A.js(`T.join(${JSON.stringify(code)}); return 1;`); const back6 = !!(await run(8000, together)); await run(6000, async () => (await B.st()).peer.puppets.find((q) => q.nid === dn5.nid)?.fixing);
    const h1 = await A.js(`const r = G.robots.find((q) => q.id === ${dn5.id}); return { rep: G.humans[0].repair?.r === r && G.humans[0].repair.kind === 'fix', ui: R.state().ui, mine: !!r && !r.net, down: r?.state === 'down' };`);
    const hb = (await B.st()).peer.puppets.find((q) => q.nid === dn5.nid);
    const sq0 = await A.js(`return G.squad.length;`), fin = await A.js(`return solve(${dn5.id}) && G.squad.length;`);
    // (fixed, it is a squadmate on the host's page, so the friend's copy goes: given 8 s, as a pulse can be late under load)
    const gone6 = !!(await run(8000, async () => !(await B.st()).peer.puppets.some((q) => q.nid === dn5.nid))), hb2 = hb ? await downNear(B, hb.x, hb.z, 4, [dn4.id]) : null;
    ok('the host drops mid-fix and joins again: the fix board is back on the same robot, the friend sees it being fixed, and it finishes into the host\'s squad only',
      h0.rep === dn5.id && h0.ui === 'wires' && hn[0] === 'dropped' && hn[1] === 'waiting' && back6 && h1.rep && h1.ui === 'wires' && h1.mine && h1.down && hb?.fixing && fin === sq0 + 1 && gone6 && hb2?.length === 0, { h0, hn, back6, h1, hb, sq0, fin, gone6, hb2 });
    await A.js(`for (const r of [...G.squad]) R.sendHome(r.id), R.sendHome(r.id); R.leaveFix(); return 1;`); await quiet();
    const snap = (C, who) => C.js(`return { bag: JSON.stringify(G.bag), rec: JSON.stringify(rec('${who}')), x: m0().pos.x, z: m0().pos.z, hp: m0().health };`);
    await spawnOn(A, 'bouncer'); await run(3000, async () => (await B.st()).peer.puppets.some((q) => q.type === 'bouncer'));
    const b0 = await snap(B, 'robo'), b0h = await B.st();
    // (a world robot whose spot this page already beat goes rather than come back: adopt's own rule, not this check's business)
    const b0g = await B.js(`return [...T.peer.robots.values()].filter((r) => r.wkey && W.gone.has(r.wkey) && !r.ring && !W.live.has(r.wkey)).map((r) => r.id);`);
    B.drop(); await run(600); let [a, b] = [await A.st(), await B.st()];
    const b1 = await snap(B, 'robo');
    ok('a dropped line: one is alone, the other waits; no friend left on either', b.net === 'dropped' && !b.peer && b.mechs === 1 && a.net === 'waiting' && !a.peer && a.mechs === 1 && a.mates.length === 0, { a, b });
    ok('nothing lost: the bag, the record and the place are as they were', b0.bag === b1.bag && b0.rec === b1.rec && near(b0, b1, 4), { b0, b1 });
    // (#268: a beaten one stays the friend's, so it goes from here)
    ok("the friend's glitched robots here are this page's own now, and their beaten ones are gone", b0h.peer.puppets.every((p) => p.state === 'down' ? !b.own.some((q) => q.id === p.id) : b0g.includes(p.id) || b.own.some((q) => q.id === p.id)) && b.own.some((q) => q.type === 'bouncer'), { was: b0h.peer.puppets, b0g, now: b.own.map((q) => [q.id, q.type, q.state]) });
    const p0 = await B.js(`return G.robots.filter((q) => q.type === 'bouncer').map((q) => [q.pos.x, q.pos.z]);`); await B.js(`R.step(400); return 1;`); const p1 = await B.js(`return G.robots.filter((q) => q.type === 'bouncer').map((q) => [q.pos.x, q.pos.z]);`);
    ok('and they move on their own', p0.some((q, i) => p1[i] && Math.hypot(q[0] - p1[i][0], q[1] - p1[i][1]) > 1), { p0, p1 });
    // (what was round the mech, so a short drive says why: once in 8 runs it went 1 m, not caught again)
    r = await B.js(`const x = m0().pos.x, z = m0().pos.z, near = G.robots.filter((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < 12).map((q) => [q.type, q.state, !!q.net, Math.round(q.pos.x - x), Math.round(q.pos.z - z)]); R.hold('KeyW', true); R.step(120); R.hold('KeyW', false); R.step(20); return { d: Math.hypot(m0().pos.x - x, m0().pos.z - z), x, z, now: [m0().pos.x, m0().pos.z], st: m0().state, hd: m0().legHeading, near, ui: R.state().ui };`);
    ok(`and it drives on (${r.d.toFixed(0)} m)`, r.d > 3, r);
    ok('it says so calmly', /two player game stopped/.test(await B.ev(`document.getElementById('twToast').textContent`)), 0);
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); ok('and joins again with the same pictures', await run(6000, together), [await A.st(), await B.st()]);
    const [a2, b2] = [await A.js('const p = m0().pos; return [p.x, p.z];'), await B.js('const p = m0().pos; return [p.x, p.z];')]; ok('beside the friend', Math.hypot(a2[0] - b2[0], a2[1] - b2[1]) < 12, { a2, b2 });
    // silent
    for (const C of [A, B]) C.peer.mute = true; const t0 = Date.now(); r = await run(12000, async () => { const [x, y] = [await A.st(), await B.st()]; return x.net === 'dropped' && y.net === 'dropped' && Date.now() - t0; });
    ok(`a silent line: each plays on alone after ${r} ms`, r > 5000 && r < 11500 && (await A.st()).mechs === 1, r);
    A.peer.gone(); B.peer.gone();
    // reload
    const c2 = await meet(); await run(300); await B.open(1280, 800, false, url, false); await sleep(500); a = await A.st();
    ok('a reload: the one left waits and plays on', a.net === 'waiting' && !a.peer && a.mechs === 1, a);
    await B.world('robo');
    // #268: a first join (this page reloaded, so it has never met the friend) with a fix open here: the board stays open and the
    // player stays at the robot, not moved beside the friend (that would close the board); the arrow finds the friend
    const fj = await B.js(`const p = m0().pos, s0 = R.spawn('charger', p.x + 5, p.z + 5), r = G.robots.find((q) => q.id === s0.id); R.damage(r.id, 1e7, 'gun'); r.downT = 300; let c = null; for (const o of [2.5, 4, 6]) { R.teleport(0, r.pos.x + o, r.pos.z); c = R.choose(r.id, 'fix'); if (c.ok) break; } return { id: r.id, ok: c.ok, met: T.met, x: m0().pos.x, z: m0().pos.z };`);
    await B.js(`T.join(${JSON.stringify(c2)}); return 1;`); const fjT = !!(await run(8000, together)); await run(400);
    const fj1 = await B.js(`const r = G.robots.find((q) => q.id === ${fj.id}); return { rep: G.humans[0].repair?.r === r && G.humans[0].repair.kind === 'fix', ui: R.state().ui, mine: !!r && !r.net, down: r?.state === 'down', x: m0().pos.x, z: m0().pos.z, met: T.met };`);
    ok('and the reloaded page joins again with the same pictures', fjT, [await A.st(), await B.st()]);
    ok('a first join with a fix open: the board stays open on its robot, still this page\'s, and the player is not moved', fj.ok && !fj.met && fjT && fj1.rep && fj1.ui === 'wires' && fj1.mine && fj1.down && near(fj, fj1, 1.5) && fj1.met, { fj, fj1 });
    await B.js(`R.leaveFix(); return 1;`);
    await A.js(`T.leave(); return 1;`); await run(400); b = await B.st(); await A.js(`T.join(${JSON.stringify(c2)}); return 1;`);
    ok('the host leaves and joins again: together, beside the one who stayed', b.net === 'waiting' && await run(8000, together) && await (async () => { await run(300); const [p, q] = [await A.js('const p = m0().pos; return [p.x, p.z];'), await B.js('const p = m0().pos; return [p.x, p.z];')]; return Math.hypot(p[0] - q[0], p[1] - q[1]) < 12; })(), b);
    // nonsense off the wire
    const junk = [{ t: 'st' }, { t: 'st', m: 'x', r: 5, s: {}, q: [[1]], h: null }, { t: 'st', m: [1, 2, 3, 4, 5, 6, 7, null], r: [['0:1', 1]], s: [['gun', 1]], q: [['a', 'b']] }, { t: 'ev', n: 1, l: 'x' }, { t: 'hi', av: { icon: '<img>', color: 'red' }, g: 'rb', v: 1, seed: await A.ev('window.__rb.WORLD.seed') },
      { t: 'st', k: 0, m: [1, 2, 3, 4, 5, 6, 7, 8], h: ['x', -5], d: 'no', w: ['__proto__', 1], s: [['constructor', 1, 2, 3, 4, 5, 6, 'p', 1, 1, 1]], q: [[1, 'constructor', '#fff', 1]], r: [['9:9'], null, ['1:1', ...Array(14).fill('x')]] }, { t: '__proto__' }];
    for (const m of junk) B.peer.send(m);
    const n = await B.js(`return T.peer.inSeq;`); B.peer.send({ t: 'ev', n: n + 1, l: [null, { e: '__proto__' }, { e: 'new', n: '0:7', y: 'constructor' }, { e: 'new', n: '0:8', y: 'charger', p: 'x', g: 'red', ps: ['constructor'] }, { e: 'hurt', n: 'x' }, { e: 'me', a: 'x' }, { e: 'give', n: 3 }, { e: 'part', k: 4 }, { e: 'kit' }, { e: 'smash', k: {} }, { e: 'summit', k: 'nope' }, { e: 'gone' }, { e: 'no' }, { e: 'want', n: '1:99999' }] });
    await run(800); ok('nonsense off the wire does nothing bad', B.errs.length === 0 && await B.js(`return Number.isFinite(m0().pos.x) && T.peer.av.color !== 'red' && T.peer.av.icon !== '<img>';`), B.errs);
    // #311: junk looks. First a real one (the Spider, painted) so the junk has to make the friend's mech again, then the junk:
    // the friend's mech is still there, in the game's shapes, stock paint, every level and tier within range
    const n2 = await B.js(`return T.peer.inSeq;`);
    B.peer.send({ t: 'ev', n: n2 + 1, l: [{ e: 'look', lk: { s: ['spider', 6, 'brute', 'fists'], u: [4, 3, 3, 2, 2, 2, 2], a: [], f: null, p: ['#a77bff', '#3ee07a', 'stars', 'moon'], t: [2, 2, 2, 2] } }] });
    await run(400); const real = await B.js(`return { legs: T.peer.m?.model.legShape, body: T.peer.look?.p.body };`);
    B.peer.send({ t: 'ev', n: n2 + 2, l: [{ e: 'look' }, { e: 'look', lk: 5 }, { e: 'look', lk: null }, { e: 'look', lk: { s: 'x', u: {}, p: 7 } },
      { e: 'look', lk: { s: ['__proto__', 6, 'constructor', '<b>'], u: [NaN, 'x', {}], a: '__proto__', f: { a: 1 }, p: ['#a77bff', '#3ee07a', 'stars', 'sun'], t: 'x' } },
      { e: 'look', lk: { s: ['nope', 9, {}, null], u: ['x', -1, 1e9], a: 'x', f: '<b>', p: ['red', '#zzzzzz', 'constructor', '<img>'], t: [99, -4, NaN] } }] });
    await run(800);
    const jl = await B.js(`const m = T.peer.m, md = m?.model, L = T.peer.look, max = { armour: 4, motor: 3, battery: 3, wiring: 2, spring: 2, ram: 2, jetboots: 2 };
      const ids = (A) => A.map((S) => S.id), hex = (role) => [...new Set([...md.paintMats[role].values()].map((c) => '#' + c.color.getHexString()))];
      return { there: !!md && G.mechs.includes(m) && !!md.root.parent, first: [R.TORSO_SHAPES[0].id, R.ARM_SHAPES[0].id], legs: md?.legShape, n: md?.legCount, torso: md?.torsoShape, arms: md?.armShape,
        shapes: ids(R.LEG_SHAPES).includes(md?.legShape) && ids(R.TORSO_SHAPES).includes(md?.torsoShape) && ids(R.ARM_SHAPES).includes(md?.armShape) && [2, 4, 6].includes(md?.legCount),
        body: hex('body'), trim: hex('trim'), decal: md?.decals?.planes.some((q) => q.visible) ?? false, finish: md?.finish ?? null, em: L?.em, icon: T.peer.av.icon,
        lv: L?.lv, lvOk: !!L && Object.keys(L.lv).every((k) => Object.hasOwn(max, k)) && Object.entries(L.lv).every(([k, v]) => Number.isInteger(v) && v >= 0 && v <= max[k]),
        tiers: md?.tierNow?.tiers ?? L?.t, tOk: !!L && Object.values(L.t).every((v) => Number.isInteger(v) && v >= 0 && v <= R.BODY.max), adv: L ? Object.values(L.adv).every((v) => v === false) : null };`);
    ok("junk looks off the wire do nothing bad: the friend's mech is made again in the game's shapes, stock paint, no decal or finish, every level and tier within range",
      B.errs.length === 0 && real.legs === 'spider' && real.body === '#a77bff' && jl.there && jl.shapes && jl.legs === 'walker' && jl.n === 2 && jl.torso === jl.first[0] && jl.arms === jl.first[1]
        && jl.body.join() === '#ff8a1f' && jl.trim.join() === '#ffd83d' && !jl.decal && jl.finish === null && jl.em === jl.icon && jl.lvOk && jl.tOk && jl.adv === true, { errs: B.errs, real, jl });
  },
  async drops(ok) {
    const code = await meet(); await quiet();
    // one glitched robot of each page's own, by type: the host's a bouncer, the joiner's a charger
    const pa = await A.js(`const p = m0().pos; return [p.x, p.z];`), pb = await B.js(`const p = m0().pos; return [p.x, p.z];`);
    await A.js(`R.spawn('bouncer', ${pa[0]} + 18, ${pa[1]} + 18); return 1;`); await B.js(`R.spawn('charger', ${pb[0]} - 18, ${pb[1]} + 18); return 1;`);
    // how many of each a page has, its own and the friend's copies, wherever they are (by type, never by place)
    const count = (C) => C.js(`const n = (t, net) => G.robots.filter((q) => q.type === t && q.state !== 'ally' && !!q.net === net).length; return { b: [n('bouncer', false), n('bouncer', true)], c: [n('charger', false), n('charger', true)] };`);
    const one = (k) => k.b[0] + k.b[1] === 1 && k.c[0] + k.c[1] === 1;
    // after a join the host's page owns both and the joiner's has both as copies (not each page its own: that sums to one too)
    const split = ([a, b]) => a.b[0] === 1 && a.b[1] === 0 && a.c[0] === 1 && a.c[1] === 0 && b.b[0] === 0 && b.b[1] === 1 && b.c[0] === 0 && b.c[1] === 1;
    const seen = !!(await wait(8000, async () => { const a = await count(A), b = await count(B); return one(a) && one(b) && a.c[1] === 1 && b.b[1] === 1; }));
    const log = [{ start: [await count(A), await count(B)] }]; let good = seen;
    for (let i = 0; i < 3; i++) {
      const D = i % 2 ? A : B;
      D.drop(); const cut = !!(await wait(5000, () => parted(D))); await playOn(5);
      const dn = [await count(A), await count(B)];
      const okDrop = cut && dn.every((k) => k.b[0] === 1 && k.c[0] === 1 && k.b[1] + k.c[1] === 0);
      await D.js(`T.join(${JSON.stringify(code)}); return 1;`); const back = !!(await wait(8000, together));
      // (a copy a drop left goes once the friend's word of the robot is in: given 8 s, as a pulse can be late under load)
      await wait(8000, async () => split([await count(A), await count(B)])); const w = WAIT.last;
      await playOn(WAIT.rounds);   // and stays that way
      const up = [await count(A), await count(B)];
      const okUp = back && up.every(one) && split(up);
      log.push({ drop: i % 2 ? 'host' : 'joiner', cut, dn, okDrop, back, up, okUp, wait: w }); good = good && okDrop && okUp;
    }
    ok("three drops and joins again, each page dropping in turn: each robot is there once on each page after every drop and every join, never more; after each join the host's page owns both and the joiner's has both as copies", good, log);
    // copies that drifted apart: the joiner drops, and on the host's page its own bouncer goes 250 m off (out of the joiner's
    // reach, so the host never tells of it), while the joiner's copy stays by the host. On the rejoin only the joiner's copy is
    // told: the host's page has that robot already, so it says 'dup' and the joiner's copy goes; the host's page keeps its one
    B.drop(); await wait(5000, () => parted(B)); await playOn(5);
    const moved = await A.js(`const r = G.robots.find((q) => q.type === 'bouncer' && !q.net && q.state === 'glitched'); if (!r) return null;
      r.air = null; r.mv = null; r.dash = null; r.push.set(0, 0, 0);   // (no hop under way: a Bouncer's lands where it set off for)
      r.pos.x += 250; r.home = { x: r.pos.x, z: r.pos.z }; r.ai.wp = null; return [r.pos.x, r.pos.z];`);
    const f0 = Wire.frames.length;
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back4 = !!(await wait(8000, together));
    const want = ([a, b]) => a.b[0] === 1 && a.b[1] === 0 && a.c[0] === 1 && a.c[1] === 0 && b.b[0] === 0 && b.b[1] === 0 && b.c[0] === 0 && b.c[1] === 1;
    await wait(8000, async () => want([await count(A), await count(B)])); const w4 = WAIT.last;
    await playOn(WAIT.rounds);   // and stays that way
    const up4 = [await count(A), await count(B)];
    const farB = await A.js(`const r = G.robots.find((q) => q.type === 'bouncer' && !q.net), p = T.peer?.m?.pos; return r && p ? Math.hypot(r.pos.x - p.x, r.pos.z - p.z) : null;`);
    const dupSent = Wire.frames.slice(f0).some((f) => f.includes('"e":"dup"'));
    ok("copies drifted apart, only the joiner's in the host's reach: on the rejoin the joiner's copy goes ('dup') and the host's page still has exactly one",
      !!moved && back4 && want(up4) && farB > 225 && dupSent, { moved, back4, up4, farB, dupSent, wait: w4 });
    // a chunk's own robot on the host's page (one robot, not a group), beaten there; the friend sees it down; the line drops
    await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;'); await run(1500);
    const ck = await A.js(`const P = T.peer.m.pos, me = m0().pos;
      for (const ch of [...W.chunks.values()]) {
        const key = ch.key + ':r'; if (ch.ring || W.live.has(key) || W.gone.has(key)) continue;
        W.robotsFor(ch); const L = W.live.get(key); if (!L) continue;
        const r = L[0], far = Math.min(Math.hypot(r.home.x - P.x, r.home.z - P.z), Math.hypot(r.home.x - me.x, r.home.z - me.z));
        if (L.length === 1 && far > 55 && Math.hypot(r.home.x - P.x, r.home.z - P.z) < 150) { R.damage(r.id, 1e7, 'gun'); r.downT = 300; return { key, chunk: ch.key, id: r.id, nid: T.nid(r), home: [r.home.x, r.home.z], down: r.state === 'down' }; }
        for (const q of [...L]) { T.unlist(q); G.robots.includes(q) && T.away(q); }
      }
      return null;`);
    if (!ck) throw new Error('no chunk with one robot in reach of both was found');
    const seenK = !!(await run(5000, async () => (await B.st()).peer.puppets.some((q) => q.nid === ck.nid && q.key === ck.key && q.state === 'down')));
    B.drop(); await run(600);
    const keyed = (C) => C.js(`return G.robots.filter((q) => q.wkey === '${ck.key}').map((q) => ({ id: q.id, own: !q.net, state: q.state }));`);
    const k0 = [await keyed(A), await keyed(B)];
    // on the friend's page, a quiet field (so the cap on roaming robots doesn't stop one coming out anyway), then that chunk goes
    // and loads again, where it stood (its player still more than 55 m from the robot's spot, which robotsFor wants)
    await B.js(QUIET + 'return 1;');
    const away = await B.js(`W.unload('${ck.chunk}'); return W.chunks.has('${ck.chunk}');`);
    const back = await B.js(`const [cx, cz] = '${ck.chunk}'.split(',').map(Number); W.load(cx, cz); return W.chunks.has('${ck.chunk}') && Math.hypot(m0().pos.x - ${ck.home[0]}, m0().pos.z - ${ck.home[1]}) > 45;`);
    await run(1500); const k1 = await keyed(B);
    ok("a chunk's robot beaten on the friend's page, then the line drops: here it doesn't come out again when its chunk loads again",
      ck.down && seenK && k0[0].length === 1 && k0[0][0].own && k0[0][0].state === 'down' && k0[1].length === 0 && !away && back && k1.length === 0, { ck, seenK, k0, away, back, k1 });
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); ok('(and they join again)', await run(8000, together), [await A.st(), await B.st()]);
    // #308: a chunk's robot, the host's, that the joiner's page sees; the line drops, so the joiner's page keeps its copy
    // (#268: a glitched one is this page's now) and beats it while apart. On the rejoin the host's word of its own ('new', the
    // same chunk key) doesn't take the joiner's beaten one away: each page keeps its own, as #298 has it for a copy a drop left,
    // and the joiner's page has no second one. (Not the chunk above: that key is gone on the joiner's page.)
    await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;'); await run(1500); await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;');
    const hk = await A.js(`const P = T.peer.m.pos, me = m0().pos;
      for (const ch of [...W.chunks.values()]) {
        const key = ch.key + ':r'; if (key === '${ck.key}' || ch.ring || W.live.has(key) || W.gone.has(key)) continue;
        W.robotsFor(ch); const L = W.live.get(key); if (!L) continue;
        const r = L[0], far = Math.min(Math.hypot(r.home.x - P.x, r.home.z - P.z), Math.hypot(r.home.x - me.x, r.home.z - me.z));
        if (L.length === 1 && far > 55 && Math.hypot(r.home.x - P.x, r.home.z - P.z) < 120) return { key, id: r.id, nid: T.nid(r), state: r.state };
        for (const q of [...L]) { T.unlist(q); G.robots.includes(q) && T.away(q); }
      }
      return null;`);
    if (!hk) throw new Error('no chunk with one robot in reach of both was found (#308)');
    const seen8 = !!(await run(5000, async () => (await B.st()).peer.puppets.some((q) => q.nid === hk.nid && q.key === hk.key && q.state === 'glitched')));
    B.drop(); await run(600);
    const jb = await B.js(`const L = G.robots.filter((q) => q.wkey === '${hk.key}'); if (L.length !== 1) return { why: 'copies', n: L.length };
      const r = L[0], own = !r.net; R.damage(r.id, 1e7, 'gun'); r.downT = 300;
      return { id: r.id, own, nid: T.nid(r), key: r.wkey, state: r.state, listed: !!W.live.get('${hk.key}')?.includes(r) };`);
    if (!jb?.id) throw new Error("the joiner's page kept no copy of the chunk's robot (#308): " + JSON.stringify(jb));
    const pb8 = await B.js('const p = m0().pos; return [p.x, p.z];');
    const hk0 = await A.js(`const r = G.robots.find((q) => q.id === ${hk.id} && !q.net); return r ? { state: r.state, toB: Math.hypot(r.pos.x - ${pb8[0]}, r.pos.z - ${pb8[1]}) } : null;`);
    const f8 = Wire.frames.length;
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back8 = !!(await run(8000, together));
    const told = () => Wire.frames.slice(f8).some((f) => f.includes('"e":"new"') && f.includes(`"n":"${hk.nid}"`) && f.includes(`"k":"${hk.key}"`));
    const told8 = !!(await run(8000, async () => told()));
    await run(1500);   // (and a while after: nothing takes it away later)
    const kb = await B.js(`return G.robots.filter((q) => q.wkey === '${hk.key}').map((q) => ({ id: q.id, own: !q.net, state: q.state, listed: !!W.live.get('${hk.key}')?.includes(q) }));`);
    const ka = await A.js(`return G.robots.filter((q) => q.wkey === '${hk.key}').map((q) => ({ id: q.id, own: !q.net, state: q.state }));`);
    ok("a chunk's robot the joiner's page kept from a drop, beaten there while apart: on the rejoin the host's word of its own ('new', that chunk key) doesn't take the beaten one away, and the joiner's page has no second copy",
      hk.state === 'glitched' && seen8 && jb.own && jb.listed && jb.nid[0] === '1' && jb.key === hk.key && jb.state === 'down' && hk0?.state === 'glitched' && hk0.toB < 180 && back8 && told8
        && kb.length === 1 && kb[0].id === jb.id && kb[0].own && kb[0].state === 'down' && kb[0].listed && ka.length === 1 && ka[0].id === hk.id && ka[0].own,
      { hk, seen8, jb, hk0, back8, told8, kb, ka });
    // #308 (finding 1): after that rejoin each page pauses once. A pause hands the robots near over (giveNear); the friend's page
    // says no to the one it keeps its own of, so it comes back ('back') and is still on both pages, each its own, 15 s on
    const keyedAt = (C) => C.js(`return G.robots.filter((q) => q.wkey === '${hk.key}').map((q) => ({ id: q.id, own: !q.net, state: q.state }));`);
    // (and the joiner's beaten one keeps its board, wires and faults as they were: a hand-over that comes back isn't dealt anew)
    // (marked as a board part done would be, a wire in and a scrub taken, which a board dealt anew never has: a one-wire board
    // dealt again can come out the same)
    await B.js(`const r = G.robots.find((q) => q.id === ${jb.id}); if (r?.wires) { r.wires.link = r.wires.link.map((_, i) => i); r.wires.scrub = r.wires.scrub.map((v) => Math.max(0, v - 1)); } return 1;`);
    const boardB = () => B.js(`const r = G.robots.find((q) => q.id === ${jb.id}); return r && r.wires ? JSON.stringify({ b: r.board ?? null, w: r.wires, f: r.faults ?? null }) : null;`);
    const pauses = [];
    for (const [nm, C] of [['joiner', B], ['host', A]]) {
      const fp = Wire.frames.length, bd0 = await boardB();
      await C.ev(`(() => { const R = window.__rb; R.Game.paused = false; R.two.isStopped0 = R.two.isStopped; R.two.isStopped = () => true; return 1; })()`);
      await run(1500); await C.ev(`(() => { const R = window.__rb; R.two.isStopped = R.two.isStopped0; return 1; })()`);
      await run(13500);
      const b = await keyedAt(B), a = await keyedAt(A), sent = Wire.frames.slice(fp).some((f) => f.includes('"e":"back"')), bd1 = await boardB();
      pauses.push({ nm, sent, b, a, board: !!bd0 && bd1 === bd0, bd0, bd1, held: await B.js(`return !!G.robots.find((q) => q.id === ${jb.id})?.twHeld;`), ok: sent && !!bd0 && bd1 === bd0 && b.length === 1 && b[0].id === jb.id && b[0].own && b[0].state === 'down' && a.length === 1 && a[0].id === hk.id && a[0].own && a[0].state === 'glitched' });
    }
    ok("after that rejoin each page pauses once: the robot handed over comes back ('back'), and 15 s on it is still on both pages, the joiner's beaten one (its board, wires and faults as they were) and the host's own",
      pauses.every((q) => q.ok), pauses);
    // #308 (r2 finding 1, the drop-left case): the line drops again and, while apart, the host's original of that copy is gone
    // and its chunk brings out a new one (a new nid and mark). On the rejoin #298's mark can't match it, but the host says what
    // it has under the key (kl): its original is gone, so the joiner's beaten copy pairs with the new one, which isn't drawn
    await A.js(QUIET.replace("!r.ring", `!r.ring && r.wkey !== '${hk.key}'`) + 'return 1;'); await B.js(QUIET.replace("!r.ring", `!r.ring && r.wkey !== '${hk.key}'`) + 'return 1;');
    B.drop(); await run(600);
    const hk5 = await A.js(`const o = G.robots.find((q) => q.id === ${hk.id} && !q.net); if (!o) return null; const y = o.type, home = { ...o.home }, at = [o.pos.x, o.pos.z];
      T.unlist(o); G.robots.includes(o) && T.away(o);
      const n = R.spawn(y, at[0], at[1]), r = n && G.robots.find((q) => q.id === n.id); if (!r) return null; r.wkey = '${hk.key}'; r.home = home; W.live.set('${hk.key}', [r]);
      return { id: r.id, nid: T.nid(r), type: y, gone: !G.robots.some((q) => q.id === ${hk.id}) };`);
    if (!hk5?.gone) throw new Error("the host's page didn't replace the robot (#308): " + JSON.stringify(hk5));
    const f5 = Wire.frames.length;
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back5 = !!(await run(8000, together));
    const told5 = !!(await run(8000, async () => Wire.frames.slice(f5).some((f) => f.includes('"e":"new"') && f.includes(`"n":"${hk5.nid}"`))));
    await run(2000);
    const b5 = await keyedAt(B), a5 = await keyedAt(A);
    ok("a copy a drop left, beaten while apart, whose host original is replaced while apart: on the rejoin the new one isn't drawn on the joiner's page (it sees that robot once, its beaten one), and the host keeps its new one",
      back5 && told5 && b5.length === 1 && b5[0].id === jb.id && b5[0].own && b5[0].state === 'down' && a5.length === 1 && a5[0].id === hk5.id && a5[0].own, { hk5, back5, told5, b5, a5 });
    // #308 (Dad's L): two robots under one chunk key on the host's page, both seen on the joiner's; the line drops, and the joiner
    // beats one of them while apart and leaves the other alone. On the rejoin it's robot by robot: the beaten one stays the
    // joiner's own, the untouched one goes back to the host's copy (a puppet here), and nothing shows twice
    await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;'); await run(1500); await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;');
    const two = await A.js(`const me = m0().pos;
      const ch = [...W.chunks.values()].find((c) => !c.ring && !W.live.has(c.key + ':r') && !W.gone.has(c.key + ':r') && c.key + ':r' !== '${hk.key}' && c.key + ':r' !== '${ck.key}');
      if (!ch) return null;
      const key = ch.key + ':r', home = { x: me.x + 30, z: me.z + 30 }, L = [R.spawn('charger', home.x, home.z), R.spawn('bouncer', home.x + 6, home.z)].map((o) => G.robots.find((q) => q.id === o.id));
      for (const r of L) { r.wkey = key; r.home = { ...home }; } W.live.set(key, L);
      return { key, ids: L.map((r) => r.id), nids: L.map((r) => T.nid(r)) };`);
    if (!two) throw new Error('no free chunk key for the two-robot check (#308)');
    const seen2 = !!(await run(6000, async () => { const p = (await B.st()).peer.puppets; return two.nids.every((n) => p.some((q) => q.nid === n && q.key === two.key)); }));
    B.drop(); await run(600);
    const jb2 = await B.js(`const L = G.robots.filter((q) => q.wkey === '${two.key}'); if (L.length !== 2 || L.some((q) => q.net)) return { why: 'copies', L: L.map((q) => [q.type, !!q.net]) };
      const r = L.find((q) => q.type === 'charger'); R.damage(r.id, 1e7, 'gun'); r.downT = 300;
      return { id: r.id, state: r.state, other: L.find((q) => q.type === 'bouncer').id };`);
    if (!jb2?.id) throw new Error("the joiner's page didn't keep both robots of the chunk (#308): " + JSON.stringify({ jb2, seen2 }));
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back2 = !!(await run(8000, together));
    const keyed2 = (C) => C.js(`return G.robots.filter((q) => q.wkey === '${two.key}').map((q) => ({ id: q.id, type: q.type, own: !q.net, nid: q.nid, state: q.state }));`);
    const split2 = (b) => b.length === 2 && b.some((q) => q.id === jb2.id && q.own && q.state === 'down') && b.some((q) => q.type === 'bouncer' && !q.own && q.nid === two.nids[1]);
    await run(8000, async () => split2(await keyed2(B)));
    await run(1500);   // (and stays that way)
    const b2 = await keyed2(B), a2 = await keyed2(A);
    ok("two robots under one chunk key, the joiner beat one while apart: on the rejoin the beaten one stays the joiner's own, the untouched one is the host's copy again, and nothing shows twice",
      seen2 && jb2.state === 'down' && back2 && split2(b2) && a2.length === 2 && a2.every((q) => q.own) && two.ids.every((id) => a2.some((q) => q.id === id)), { two, seen2, jb2, back2, b2, a2 });
    // #308 (Dad's L): while apart both pages bring out the same chunk's robot, each its own copy, and the joiner beats its copy.
    // On the rejoin the host tells of its copy ('new', that key), but it isn't drawn on the joiner's page: the joiner sees its
    // beaten one only, never that robot twice (its beaten one and the host's still walking). The host's page keeps its own
    await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;'); await run(1500); await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;');
    B.drop(); await run(600);
    const key3 = await A.js(`const ch = [...W.chunks.values()].find((c) => !c.ring && ![${JSON.stringify(hk.key)}, ${JSON.stringify(ck.key)}, ${JSON.stringify(two.key)}].includes(c.key + ':r') && !W.live.has(c.key + ':r') && !W.gone.has(c.key + ':r')); return ch ? ch.key + ':r' : null;`);
    if (!key3) throw new Error('no free chunk key for the twice check (#308)');
    const at3 = await A.js(`const p = m0().pos; return { x: p.x + 30, z: p.z + 30 };`);
    const bring = (C) => C.js(`const o = R.spawn('charger', ${at3.x}, ${at3.z}), r = o && G.robots.find((q) => q.id === o.id); if (!r) return { why: 'spawn', o, n: G.robots.length }; r.wkey = '${key3}'; r.home = { x: ${at3.x}, z: ${at3.z} }; W.live.set('${key3}', [r]); return { id: r.id, state: r.state };`);
    const h3 = await bring(A), j3 = await bring(B);
    if (!h3?.state || !j3?.state) throw new Error('a page did not bring out the robot (#308): ' + JSON.stringify({ h3, j3 }));
    await B.js(`R.damage(${j3.id}, 1e7, 'gun'); const r = G.robots.find((q) => q.id === ${j3.id}); r.downT = 300; return 1;`);
    const f3 = Wire.frames.length;
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back3 = !!(await run(8000, together));
    const told3 = !!(await run(8000, async () => Wire.frames.slice(f3).some((f) => f.includes('"e":"new"') && f.includes(`"k":"${key3}"`) && f.includes('"n":"0:'))));
    await run(2000);   // (and a while after)
    const keyed3 = (C) => C.js(`return G.robots.filter((q) => q.wkey === '${key3}').map((q) => ({ id: q.id, own: !q.net, nid: q.nid, state: q.state }));`);
    const b3 = await keyed3(B), a3 = await keyed3(A);
    ok("a chunk's robot both pages brought out while apart, the joiner's copy beaten: on the rejoin the host's copy isn't drawn on the joiner's page (it sees that robot once, its beaten one), and the host's page keeps its own",
      back3 && told3 && b3.length === 1 && b3[0].id === j3.id && b3[0].own && b3[0].state === 'down' && a3.length === 1 && a3[0].id === h3.id && a3[0].own && a3[0].state === 'glitched', { h3, j3, back3, told3, b3, a3 });
    // #308 (r2 finding 1): still together, the host's copy it's paired with goes (as the sweep takes it, then its chunk goes) and
    // the chunk brings the robot out again under a new nid. The pair is let go (the host's word of what it has under the key no
    // longer names it), so the joiner's beaten one pairs with the new one: still once on the joiner's page
    await run(1500);   // (well past the 1 s a puppet's frames may lapse)
    const h6 = await A.js(`const o = G.robots.find((q) => q.id === ${h3.id} && !q.net); if (!o) return null; T.unlist(o); G.robots.includes(o) && T.away(o); return 1;`);
    await run(1500);
    const n6 = await A.js(`const o = R.spawn('charger', ${at3.x}, ${at3.z}), r = o && G.robots.find((q) => q.id === o.id); if (!r) return null; r.wkey = '${key3}'; r.home = { x: ${at3.x}, z: ${at3.z} }; W.live.set('${key3}', [r]); return { id: r.id, nid: T.nid(r) };`);
    if (!h6 || !n6) throw new Error("the host's page didn't take and bring out the robot again (#308): " + JSON.stringify({ h6, n6 }));
    const f6 = Wire.frames.length;
    const told6 = !!(await run(8000, async () => Wire.frames.slice(f6).some((f) => f.includes('"e":"new"') && f.includes(`"n":"${n6.nid}"`))));
    await run(2000);
    const b6 = await keyed3(B), a6 = await keyed3(A);
    ok("paired with the host's copy, then the host's copy is swept and its chunk brings the robot out again (a new nid): the joiner's page still shows that robot once, its beaten one, and the host keeps its new one",
      told6 && b6.length === 1 && b6[0].id === j3.id && b6[0].own && b6[0].state === 'down' && a6.length === 1 && a6[0].id === n6.id && a6[0].own, { n6, told6, b6, a6 });
    // #308 (r3 finding 1, Dad's decision on M: (b)): while apart both pages bring out two chargers under one key, and the joiner
    // beats one of its own. On the rejoin that one pairs with one host charger (its twin, not drawn here) and the other host
    // charger is drawn. Then the beaten one reboots (glitched, kept no more) and the drawn host charger leaves the joiner's
    // reach for a while and comes back, so the host tells of it again ('new'). The keyed rule doesn't take the rebooted one:
    // it still has its twin, so each page keeps its own copy of that robot, and the joiner sees 2 chargers for the host's 2
    // (before: the rebooted one went, its twin was never told of again, and the joiner saw 1). When the twin goes (swept, a
    // new one brought out under the key), the rebooted one goes with it and the new one is drawn: 2 for 2 again
    await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;'); await run(1500); await A.js(QUIET + 'return 1;'); await B.js(QUIET + 'return 1;');
    B.drop(); await run(600);
    const key7 = await A.js(`const ch = [...W.chunks.values()].find((c) => !c.ring && ![${JSON.stringify(hk.key)}, ${JSON.stringify(ck.key)}, ${JSON.stringify(two.key)}, ${JSON.stringify(key3)}].includes(c.key + ':r') && !W.live.has(c.key + ':r') && !W.gone.has(c.key + ':r')); return ch ? ch.key + ':r' : null;`);
    if (!key7) throw new Error('no free chunk key for the reboot check (#308)');
    const at7 = await A.js(`const p = m0().pos; return { x: p.x - 30, z: p.z + 30 };`);
    const bring2 = (C) => C.js(`const L = [R.spawn('charger', ${at7.x}, ${at7.z}), R.spawn('charger', ${at7.x} + 6, ${at7.z})].map((o) => o && G.robots.find((q) => q.id === o.id));
      if (L.some((r) => !r)) return null; for (const r of L) { r.wkey = '${key7}'; r.home = { x: ${at7.x}, z: ${at7.z} }; } W.live.set('${key7}', L); return L.map((r) => r.id);`);
    const h7 = await bring2(A), j7 = await bring2(B);
    if (!h7 || !j7) throw new Error('a page did not bring out the two chargers (#308): ' + JSON.stringify({ h7, j7 }));
    await B.js(`R.damage(${j7[0]}, 1e7, 'gun'); const r = G.robots.find((q) => q.id === ${j7[0]}); r.downT = 300; return 1;`);
    await B.js(`T.join(${JSON.stringify(code)}); return 1;`); const back7 = !!(await wait(8000, together));
    const keyed7 = (C) => C.js(`return G.robots.filter((q) => q.wkey === '${key7}').map((q) => ({ id: q.id, own: !q.net, nid: q.nid, state: q.state, twin: q.twTwin || null }));`);
    const h7n = h7.map((id) => '0:' + id);
    // paired: the joiner's beaten one has a twin (one of the host's two), and the other host charger is drawn here
    const paired7 = (b) => { const j = b.find((q) => q.id === j7[0]); return b.length === 2 && j?.own && j.state === 'down' && h7n.includes(j.twin) && b.some((q) => !q.own && q.nid !== j.twin && h7n.includes(q.nid)); };
    await wait(8000, async () => paired7(await keyed7(B))); const w7 = { paired: WAIT.last }; await run(1000);
    const b7 = await keyed7(B), twin7 = b7.find((q) => q.id === j7[0])?.twin, other7 = h7n.find((n) => n !== twin7);
    // the beaten one reboots, as one does when nobody fixes it
    await B.js(`const r = G.robots.find((q) => q.id === ${j7[0]}); if (r) r.downT = 0.2; return 1;`);
    const up7 = !!(await wait(6000, async () => B.js(`const r = G.robots.find((q) => q.id === ${j7[0]}); return !!r && r.state === 'glitched';`))); w7.up = WAIT.last;
    const kept7 = await B.js(`const r = G.robots.find((q) => q.id === ${j7[0]}); return r ? T.keeps(r) : null;`);
    // the drawn host charger out of the joiner's reach (its puppet lapses there), then back: the host tells of it again
    const far7 = await A.js(`const r = G.robots.find((q) => q.nid === '${other7}' && !q.net), p = T.peer.m.pos; if (!r) return null; const at = [r.pos.x, r.pos.z];
      r.pos.x = p.x + 320; r.pos.z = p.z; r.home = { x: r.pos.x, z: r.pos.z }; return at;`);
    const pup7 = b7.find((q) => q.nid === other7)?.id;
    let lapsed7 = !!(await wait(5000, async () => !(await keyed7(B)).some((q) => q.nid === other7 && q.id === pup7))); w7.lapsed = WAIT.last;
    const f7 = Wire.frames.length;
    await A.js(`const r = G.robots.find((q) => q.nid === '${other7}' && !q.net); if (r && ${JSON.stringify(far7)}) { r.pos.x = ${far7?.[0] ?? 0}; r.pos.z = ${far7?.[1] ?? 0}; r.home = { x: ${at7.x}, z: ${at7.z} }; } return 1;`);
    const told7 = !!(await wait(8000, async () => Wire.frames.slice(f7).some((f) => f.includes('"e":"new"') && f.includes(`"n":"${other7}"`))));
    w7.told = WAIT.last;
    // (#399: told is the word sent; it's drawn once it has come through)
    await wait(8000, async () => (await keyed7(B)).some((q) => !q.own && q.nid === other7)); w7.drawn = WAIT.last;
    await run(6000);   // (and a while after: the bug left the twin shown nowhere for good)
    const b7r = await keyed7(B), a7r = await keyed7(A);
    lapsed7 ||= b7r.some((q) => q.nid === other7 && q.id !== pup7);   // (its puppet made anew: it lapsed between two looks)
    ok("two chargers both pages brought out, the joiner's beaten one paired, then it reboots and the host's other charger is told of again: the rebooted one stays (it still has its twin), and the joiner sees 2 chargers for the host's 2, the twin never drawn",
      back7 && paired7(b7) && up7 && kept7 === false && !!far7 && lapsed7 && told7 && b7r.length === 2 && b7r.some((q) => q.id === j7[0] && q.own && q.state === 'glitched' && q.twin === twin7)
        && b7r.some((q) => !q.own && q.nid === other7) && !b7r.some((q) => q.nid === twin7) && a7r.length === 2 && a7r.every((q) => q.own),
      { h7, j7, back7, b7, twin7, other7, pup7, up7, kept7, far7, lapsed7, told7, b7r, a7r, w7 });
    // then the twin goes (as the sweep takes it) and the chunk brings a charger out again under a new nid: the pair is let go, so
    // the rebooted one (kept no more) goes, and the new one is drawn here
    const n7 = await A.js(`const o = G.robots.find((q) => q.nid === '${twin7}' && !q.net); if (!o) return null; T.unlist(o); G.robots.includes(o) && T.away(o);
      const s = R.spawn('charger', ${at7.x}, ${at7.z}), r = s && G.robots.find((q) => q.id === s.id); if (!r) return null; r.wkey = '${key7}'; r.home = { x: ${at7.x}, z: ${at7.z} };
      const L = W.live.get('${key7}'); if (L) L.push(r); else W.live.set('${key7}', [r]); return { id: r.id, nid: T.nid(r) };`);
    if (!n7) throw new Error("the host's page didn't take the twin and bring out a new charger (#308): " + JSON.stringify({ twin7 }));
    const f8b = Wire.frames.length;
    const told8b = !!(await wait(8000, async () => Wire.frames.slice(f8b).some((f) => f.includes('"e":"new"') && f.includes(`"n":"${n7.nid}"`)))), w8 = { told: WAIT.last };
    const only8 = (b) => b.length === 2 && b.every((q) => !q.own) && b.some((q) => q.nid === other7) && b.some((q) => q.nid === n7.nid);
    await wait(8000, async () => only8(await keyed7(B))); w8.drawn = WAIT.last;   // (#399: come through, then still so a while after)
    await run(2000);
    const b7s = await keyed7(B), a7s = await keyed7(A);
    ok("and when its twin goes (swept, a new charger brought out under the key), the rebooted one goes with it: the joiner draws the host's 2, once each",
      told8b && b7s.length === 2 && b7s.every((q) => !q.own) && b7s.some((q) => q.nid === other7) && b7s.some((q) => q.nid === n7.nid) && !b7s.some((q) => q.id === j7[0]) && a7s.length === 2 && a7s.every((q) => q.own),
      { n7, told8b, b7s, a7s, w8 });
  },
  async looks(ok) {
    // #316: on both pages, every geometry disposed from here on (three.js quietly uploads a disposed one again if it's still drawn,
    // so nothing would show it), and each time the friend's mech is drawn afresh (lookOn): whether a look had come, and the
    // emblem then on its back badge
    const REC = `const BG = R.THREE.BufferGeometry.prototype; if (!BG.__rec) { const d = BG.dispose; window.__gone = new WeakSet(); BG.dispose = function () { window.__gone.add(this); return d.call(this); }; BG.__rec = 1; }
      if (!T.lookOn.__rec) { const f = T.lookOn; window.__ons = []; T.lookOn = function (m, L) { const md = f.call(this, m, L); window.__ons.push({ look: !!L, badge: md.pilot?.badge.material.map?.image?.emblem?.icon ?? null, icon: this.peer?.av.icon ?? null }); return md; }; T.lookOn.__rec = 1; }
      return 1;`;
    await A.js(REC); await B.js(REC);
    // the disposed geometry still in the friend's mech here, out of how much it has, and how many of the tier-4 extras' (Body.xGeo)
    const inUse = (C) => C.js(`const md = T.peer?.m?.model, x = new Set(Object.values(R.Body.xGeo || {})), g = new Set(); md?.root.traverse((o) => { if (o.isMesh) g.add(o.geometry); });
      return { geos: g.size, gone: [...g].filter((q) => window.__gone.has(q)).length, xGeo: [...g].filter((q) => x.has(q)).length, swaps: window.__ons.length };`);
    const code = await meet();
    let v = await match();
    ok("as they meet, each sees the friend's mech as the friend has it", same(v.a, v.aSeen) && same(v.b, v.bSeen), v);
    // #316: the friend's mech before their first look: the stock walker, with the friend's own icon on its back badge (each
    // page made it as the friend came, before any look; the one made then is the one recorded with no look)
    const ons = [...(await A.js('return window.__ons;')), ...(await B.js('return window.__ons;'))], pre = ons.filter((o) => !o.look);
    ok(`before the friend's first look, the badge on their mech's back shows their own icon (${pre.map((o) => o.badge + ' for ' + o.icon).join(', ')})`,
      pre.length >= 2 && pre.every((o) => o.badge === o.icon && o.icon && o.icon !== 'star') && ons.some((o) => o.look), ons);
    // A: a build in the garage while together (paused, the garage open, then back out): the Spider's legs, the Brute torso, Heavy
    // fists, every upgrade up, the jets, the fusion core, the shield and chrome plating, its own paint and a decal, tier 4 shown
    const built = await A.js(`R.manual(true); document.dispatchEvent(new Event('pointerlockchange')); const g = R.garage(true, 'mech'), gr = R.Garage.rec();
      gr.body.unlocked.push('spider', 'brute', 'fists'); gr.unlocks.push('chrome', 'jets', 'fusion', 'shield');
      G.bag = { armour: 8, motor: 6, battery: 6, wiring: 4, spring: 4, ram: 4, jetboots: 4 };
      for (const [u, n] of [['armour', 4], ['motor', 3], ['battery', 3], ['wiring', 2], ['spring', 2], ['ram', 2], ['jetboots', 2]]) for (let i = 0; i < n; i++) R.upgrade(u);
      R.body('legs', 'spider'); R.body('torso', 'brute'); R.body('arms', 'fists'); R.paint('#a77bff', '#3ee07a', 'stars'); R.previewTier(4);
      const paused = G.paused; R.garage(false); document.getElementById('go')?.click(); return { open: g.on, paused, after: G.paused, look: lookOf(m0().model) };`.replace('return {', LOOK + ' return {'));
    v = await match();
    ok("a build made in the garage while together shows on the friend's page once back out: legs, torso, arms, upgrade pieces, the advanced parts, the metal finish, paint, decal and tier 4",
      built.open && built.paused && !built.after && built.look.legs === 'spider' && built.look.torso === 'brute' && built.look.arms === 'fists' && Object.keys(built.look.kinds).length >= 5 && built.look.finish && built.look.decal === 'stars' && built.look.extras > 0 && same(v.a, v.aSeen) && same(v.b, v.bSeen), { built, v });
    // B: another build, while playing (the Tracks, the Wedge, Long barrels, ram plates, paint)
    await B.js(`const gr = R.Garage.rec(); gr.body.unlocked.push('tracks', 'wedge', 'barrels'); G.bag = { ram: 4, spring: 2 }; R.upgrade('ram'); R.upgrade('ram'); R.upgrade('spring');
      R.body('legs', 'tracks'); R.body('torso', 'wedge'); R.body('arms', 'barrels'); R.paint('#ff4d5e', '#e8ecf4', 'flames'); return 1;`);
    v = await match();
    ok("the other way too: the friend's Tracks, Wedge, barrels, ram plates and paint show here", v.b?.legs === 'tracks' && v.b.torso === 'wedge' && v.b.arms === 'barrels' && v.b.kinds.ram && v.b.body?.includes('#ff4d5e') && same(v.a, v.aSeen) && same(v.b, v.bSeen), v);
    // the Spider with its Mk II's 6 legs, then back to 4: each shows
    const six = await A.js(`const gr = R.Garage.rec(); gr.body.builds = { ...gr.body.builds, mk2: { step: 99 } }; R.Shapes.setLegs(6); return m0().model.legCount;`);
    v = await match(); const six2 = v.aSeen?.legCount;
    await A.js(`R.Shapes.setLegs(4); return 1;`); const v4 = await match();
    ok(`the Spider's leg count shows as it changes (${six} legs, then 4)`, six2 === six && v4.aSeen?.legCount === 4 && same(v4.a, v4.aSeen), { six, six2, v4: v4.aSeen?.legCount });
    // the emblem decal: A plays another pilot than B's (so the emblem is neither B's pilot's nor A's profile icon), the friend's
    // page draws A's pilot's emblem, not A's profile icon (or its own pilot's)
    // (#316: picked as a tap on its tile does mid-game, R.start: so this page's own badge is that pilot's too, as the friend's is)
    const em = await A.js(`const P = R.PILOTS.find((q) => q.emblemIc !== G.pilot.emblemIc && q.emblemIc !== T.av().icon); const s = R.start(P.id); R.manual(true); R.paint('#ff5fa2', '#e8ecf4', 'emblem');
      return { em: P.emblemIc, icon: T.av().icon, ok: s.ok && G.pilot === P, legs: m0().model.legShape, extras: (m0().model.tierX || []).length };`);
    const emB = await B.js(`return G.pilot.emblemIc;`); v = await match();
    ok(`the emblem decal shows the friend's pilot's emblem (${em.em}), not their icon (${em.icon}) or this page's pilot's (${emB})`,
      em.ok && em.legs === 'spider' && em.extras > 0 && v.a?.decal === 'emblem' && v.a.emblem === em.em && v.aSeen?.emblem === em.em && v.a.badge === em.em && v.aSeen?.badge === em.em && em.em !== em.icon && em.em !== emB && same(v.a, v.aSeen) && same(v.b, v.bSeen), { em, emB, v });
    // #316: the friend's mech drawn afresh for each of those looks freed only its old model's own geometry: none it still draws
    // (the tier-4 extras' and the pieces the new model shares with the old) was disposed
    const use = await inUse(B);
    ok(`each time the friend's mech is drawn afresh, nothing it still draws is disposed (${use.gone} of its ${use.geos} geometries, ${use.xGeo} of them the tier-4 extras', after ${use.swaps} swaps)`,
      use.gone === 0 && use.xGeo > 0 && use.swaps >= 4, use);
    // a leave and a join: the friend's mech is made again with their look
    await B.js(`T.leave(); return 1;`); await run(500); await B.js(`T.join(${JSON.stringify(code)}); return 1;`);
    const back = await run(8000, together); v = await match();
    ok("after a leave and a join each still sees the friend's own build", back && same(v.a, v.aSeen) && same(v.b, v.bSeen) && v.aSeen?.legs === 'spider' && v.bSeen?.legs === 'tracks', v);
    // what went over the wire for it: only the look, and no more than the look's own pieces
    const looks = Wire.frames.map((f) => JSON.parse(f)).filter((m) => m.t === 'ev').flatMap((m) => m.l).filter((o) => o?.e === 'look');
    const ems = await A.js(`return R.PILOTS.map((P) => P.emblemIc);`);
    ok(`the look frames (${looks.length}) hold only the shapes, upgrade levels, parts on, finish, paint, an emblem icon and tiers`, looks.length >= 4 && looks.every((o) => Object.keys(o).sort().join() === 'e,lk' && Object.keys(o.lk).sort().join() === 'a,f,p,s,t,u' && o.lk.p.length === 4 && ems.includes(o.lk.p[3])), looks.slice(-2));
  },
  async garage(ok) {
    // #331: garage builds while robots are being handed over. Opening the garage pauses this page, and a pause hands the friend
    // every robot near them (giveNear: a 'give' each, more than one batch of the line), so the look said on the way back out
    // has gives queued ahead of it. All in one go on the page, the game's own pulse called by hand (T.pulse), so no timing
    // decides it: the garage opened (a pulse while paused: the gives, the first batch out and not yet acked), a build, out
    // (a pulse: its look said), then at once another build, out (a pulse: its look said while the first is still queued)
    await meet(); await quiet();
    const at = await A.js(`const p = m0().pos; return [p.x, p.z];`), f0 = Wire.frames.length;
    const r = await A.js(`const P = T.peer, open = () => { R.manual(true); document.dispatchEvent(new Event('pointerlockchange')); R.garage(true, 'mech'); return G.paused; },
        out = () => { R.garage(false); document.getElementById('go')?.click(); T.pulse(); return { look: T.lookSent, q: P.q.map((o) => o.e), next: P.seq + 1 }; };
      for (let i = 0; i < 24; i++) R.spawn('bouncer', ${at[0]} + 10 + (i % 6) * 3, ${at[1]} + 10 + Math.floor(i / 6) * 3);
      R.Garage.rec().body.unlocked.push('tracks', 'wedge', 'barrels');
      const paused = open(); T.pulse(); const gave = P.q.filter((o) => o.e === 'give').length + (P.fly?.m.l.filter((o) => o.e === 'give').length || 0), inFly = !!P.fly;
      R.body('legs', 'tracks'); R.body('torso', 'wedge'); const b1 = out();
      open(); R.body('legs', 'walker'); R.body('arms', 'barrels'); R.paint('#ff4d5e', '#e8ecf4', 'flames'); const b2 = out();
      return { paused, gave, inFly, b1, b2, legs: m0().model.legShape, arms: m0().model.armShape, after: G.paused };`);
    // the look of the last build goes in the very next batch this page sends, at its head: ahead of the gives still queued
    // (on #311's page it went at the back of the line, behind them)
    const frames = () => Wire.frames.slice(f0).map((f) => JSON.parse(f)).filter((m) => m.t === 'ev' && Array.isArray(m.l));
    const carries = (m, k) => m.l.some((o) => o?.e === 'look' && JSON.stringify(o.lk) === k);
    const sent2 = await run(8000, () => frames().find((m) => carries(m, r.b2.look)));
    ok(`with the robots handed over still queued (${r.gave} gives, ${r.b1.q.filter((e) => e === 'give').length} not yet sent), the new build's look goes first, in the next batch out`,
      r.paused && !r.after && r.gave > 0 && r.b1.q.includes('give') && r.b2.q.includes('give') && r.b2.next === r.b1.next && !!sent2 && sent2.n === r.b2.next && sent2.l[0]?.e === 'look' && carries({ l: [sent2.l[0]] }, r.b2.look),
      { r: { ...r, b1: { ...r.b1, look: undefined }, b2: { ...r.b2, look: undefined } }, sent2: sent2 && { n: sent2.n, l: sent2.l.map((o) => o?.e) } });
    // and the build before it, not yet sent when the last came, never goes: the friend's page draws the last build, as here
    const v = await match(), sent1 = frames().some((m) => carries(m, r.b1.look));
    ok("two builds in a row while the line is busy: the friend's page ends on the last one (the Walker, barrels, red paint), the one before never sent",
      r.legs === 'walker' && r.arms === 'barrels' && !sent1 && v.aSeen?.legs === 'walker' && v.aSeen.arms === 'barrels' && v.aSeen.body?.includes('#ff4d5e') && same(v.a, v.aSeen), { sent1, a: v.a, aSeen: v.aSeen });
  },
  async wire(ok) {
    ok(`every frame fits the relay (${Wire.frames.length} frames, the longest ${Math.max(0, ...Wire.frames.map((f) => f.length))} bytes; none dropped by its caps)`, Wire.over === 0 && Wire.capped === 0, { over: Wire.over, capped: Wire.capped });
    // the profiles' own names, ids, ladders and wiring, every pilot's name and id in the game, the squadmate named above, and the words a record is kept under
    const pilots = [...gameSource().matchAll(/\{ id: '([\w-]+)', name: '([^']+)', hex: '[^']+', emblemIc:/g)].flatMap((m) => [m[1], m[2]]), words = [...new Set([...KIDS.flatMap((k) => [k.id, k.name, k.ladder, k.wiring]), ...pilots, 'Boltz', 'facts', 'mastery', 'robotbattle', 'profile', 'garage', 'name', 'ladder'])];
    const word = new RegExp('(?<![A-Za-z])(' + words.join('|') + ')(?![A-Za-z])', 'i'); ok(`(the words looked for, ${words.length}, have the pilots' names among them)`, pilots.length >= 4, pilots);
    const bad = Wire.frames.filter((f) => word.test(f)); ok('no frame carries a name, an id or a record', Wire.frames.length > 100 && bad.length === 0, bad.slice(0, 3));
    const types = [...new Set(Wire.frames.map((f) => { try { return JSON.parse(f).t; } catch { return 'bad'; } }))].sort(); ok(`only these messages are sent: ${types}`, types.every((t) => ['ev', 'hi', 'host', 'join', 'leave', 'st'].includes(t)), types);
    const his = Wire.frames.map((f) => JSON.parse(f)).filter((m) => m.t === 'hi' && m.g === 'rb'); ok('hello is only the game, the world, an icon, a colour and a place', his.length > 1 && his.every((m) => Object.keys(m).sort().join() === 'av,g,seed,t,v,world,x,z' && Object.keys(m.av).sort().join() === 'color,icon'), his[0]);
  },
  async touch(ok) {
    const sizes = [[844, 390], [740, 360], [667, 375]];
    await Promise.all([A.open(844, 390, true), B.open(844, 390, true)]);
    await meet(); await A.js(`T.leave(); R.manual(false); return 1;`); await B.js(`T.leave(); return 1;`); await sleep(400);
    const fit = (C, sel) => C.ev(`(() => { const W = innerWidth, H = innerHeight, out = [], L = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'); for (const e of L) { const b = e.getBoundingClientRect(); if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1) out.push([e.id || e.className, Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]); } const bx = L.map((e) => [e, e.getBoundingClientRect()]), over = [];
      const G = [...document.querySelectorAll('#parentB, #start button')].filter((e) => !L.includes(e) && !e.closest('#two') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'); if (L[0]?.classList.contains('tm')) for (const g of G) { const b = g.getBoundingClientRect(); for (const [e, r] of bx) if (b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1) over.push([g.id || g.className, e.id]); }
      return { n: L.length, out, over, scroll: document.documentElement.scrollWidth - W }; })()`);
    // f() until it gives something, every 100 ms, for up to ms (#282; #292: the size loop's code waits on it too)
    const until = async (f, ms = 8000) => { const t0 = Date.now(); let v; while (!(v = await f()) && Date.now() - t0 < ms) await sleep(100); return v; };
    for (const [w, h] of sizes) {
      await A.size(w, h, true); await sleep(300); await A.js(`window.dispatchEvent(new Event('resize')); return 1;`);
      await A.ev(`(() => { const p = [...document.querySelectorAll('.tp-pause')].find((e) => e.getClientRects().length); window.__pb = p ? (() => { const b = p.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })() : null; return 1; })()`);
      const pb = await A.ev('window.__pb'); if (pb) await A.tap(pb.x, pb.y); await sleep(400);
      const menu = await fit(A, '#tpMenu .tm'); ok(`${w} x ${h}: the pause menu (${menu.n} tiles, 2 players among them) fits`, menu.n >= 7 && menu.out.length === 0 && menu.scroll <= 0 && menu.over.length === 0 && await A.ev(`document.getElementById('tmTwo').getClientRects().length > 0`), { menu, pb }); await A.shot(`two-menu-${w}`);
      const tapped = await A.tapEl('#tmTwo'); await sleep(300); const on = (await A.st()).on; const p1 = await fit(A, '#twPanel, #twPanel button, #twPanel .tw-msg'); await A.shot(`two-panel-${w}`);
      ok(`${w} x ${h}: a tap opens the panel (HOST, JOIN), and it fits`, tapped && on && p1.n >= 4 && !p1.out.length, { tapped, on, p1 });
      await A.tapEl('#twPanel [data-a="join"]'); await sleep(200); const p2 = await fit(A, '#twPanel, #twPanel button, #twPanel .tw-slot'); await A.shot(`two-join-${w}`); ok(`${w} x ${h}: the 8 pictures fit`, p2.n >= 14 && !p2.out.length, p2);
      // (#292) the code comes back over the wire: wait for its 4 pictures, not a fixed 400 ms (LEAVE below clears the code, so the
      // wait can't pass on the last size's)
      await A.tapEl('#twPanel [data-a="x"]'); await A.tapEl('#twPanel [data-a="host"]'); const shown = await until(async () => { const s = await A.st(); return s.page === 'wait' && (s.code || []).length === 4 && await A.ev(`document.querySelectorAll('#twPanel .tw-code span').length >= 4`); });
      const p3 = await fit(A, '#twPanel, #twPanel button, #twPanel .tw-code span'); await A.shot(`two-host-${w}`); ok(`${w} x ${h}: the code's 4 pictures fit`, shown && (await A.st()).page === 'wait' && p3.n >= 6 && !p3.out.length, { shown, p3 });
      await A.tapEl('#twPanel [data-a="leave"]'); await sleep(300); await A.tapEl('#twPanel [data-a="x"]'); await A.js(`document.getElementById('go')?.click(); return 1;`); await sleep(300);
    }
    // a touch-only round
    await A.size(844, 390, true); await sleep(300);
    for (const C of [A, B]) { await C.js(`R.manual(false); return 1;`); const p = await C.ev(`(() => { const e = [...document.querySelectorAll('.tp-pause')].find((q) => q.getClientRects().length); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`); if (p) await C.tap(p.x, p.y); await sleep(300); await C.tapEl('#tmTwo'); await sleep(250); }
    // (#282) each step waits for what it needs, not a fixed time: the host's code comes back over the relay in two round
    // trips through a page that is playing, which took over 500 ms on a loaded machine, and a joiner given no code taps no
    // pictures (it stayed on JOIN, net off). `stuck` names the step that never came. (`until` is defined above the size loop.)
    let stuck = '', code = [];
    await A.tapEl('#twPanel [data-a="host"]');
    if (!(await until(async () => (code = (await A.st()).code || []).length === 4))) stuck = "the host's 4 pictures never showed";
    if (!stuck) { await B.tapEl('#twPanel [data-a="join"]'); if (!(await until(async () => (await B.st()).page === 'join'))) stuck = "the joiner's JOIN page never opened"; }
    for (const [k, n] of code.entries()) {
      if (stuck) break;
      let tapped = false;   // (one tap per picture: a second tap before the first is seen would put the picture in twice)
      let left = null;   // (#292: the joiner off JOIN before its code is in, an error page say, is named as the step it left at)
      const went = await until(async () => { const s = await B.st(); if (s.entry.length > k) return true; if (s.page !== 'join' && k < code.length - 1) { left = s; return true; } if (s.page !== 'join') return true; tapped ||= await B.tapEl(`#twPanel [data-i="${n}"]`); return false; });
      if (left) stuck = `the joiner left JOIN at picture ${k + 1} (page ${left.page}, net ${left.net}, ${JSON.stringify(left.msg || '')})`;
      else if (!went) stuck = `picture ${k + 1} never went in`;
    }
    let t = false; if (!stuck) for (let i = 0; i < 40 && !t; i++) { await sleep(150); t = await together(); }
    ok('by touch alone: pause, 2 players, HOST; pause, 2 players, JOIN, the 4 pictures: together', t, { stuck, code, st: [await A.st(), await B.st()].map((s) => [s.page, s.net, s.msg, s.entry]) });
    await sleep(2200); const on = [await A.st(), await B.st()]; const pa = await A.js('return G.paused;'), pbb = await B.js('return G.paused;'); ok('the panel shuts and both games run on', !on[0].on && !on[1].on && !pa && !pbb, { pa, pbb });
    await sleep(800); const btn = await B.ev(`[...document.querySelectorAll('.tp-btn:not(.tp-off):not(.tp-pause)')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none').length`); ok(`playing together: at most 4 touch buttons (${btn})`, btn >= 1 && btn <= 4, btn);
    await B.shot('two-touch-play'); await A.shot('two-touch-play-host'); const f = await fit(B, '#peerTag.on, #peerArrow.on'); ok('the face or the arrow is on the screen', f.n === 1 && !f.out.length && f.scroll <= 0, f);
    // the waves page
    await A.js(`T.leave(); return 1;`); await A.open(844, 390, true, url, false); const r = await A.js(`R.player('tester'); R.world(false); R.start(0); return { w: G.world, may: T.may(), socks: window.__sockets };`); const two = await A.ev(`getComputedStyle(document.getElementById('tmTwo')).display`); ok('waves on the same page: no 2 players tile, no socket', !r.w && !r.may && r.socks === 0 && two === 'none', { r, two });
  },
};

async function main() {
  // (#449: a name that isn't a run would match nothing, and nothing failed would read as a pass)
  const wrong = (only || []).filter((n) => !Object.hasOwn(RUNS, n));
  if (wrong.length) { console.error(`--only: no such run: ${wrong.map((n) => JSON.stringify(n)).join(', ')}. The runs are: ${Object.keys(RUNS).join(', ')}. Nothing was run.`); return 2; }
  const all = [], unfinished = [];
  const names = Object.keys(RUNS).filter((n) => !only || only.includes(n));
  const S1 = launch(), S2 = launch(); A = await connect(S1); B = await connect(S2);
  for (const n of names) {
    const t0 = Date.now(), res = []; const ok = (name, pass, got) => { res.push({ name: n + ': ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
    try {
      A.errs.length = B.errs.length = 0; Wire.loseEv = 0; Wire.lost.length = 0;
      if (n !== 'rules' && n !== 'touch' && n !== 'wire') await Promise.all([A.open(1280, 800, false), B.open(1280, 800, false)]);
      await RUNS[n](ok);
      for (const [w, C] of [['first', A], ['second', B]]) res.push({ name: `${n}: no page errors (${w} page)`, pass: C.errs.length === 0, got: C.errs.slice(0, 6) });
    } catch (e) { unfinished.push(n + ': ' + (e?.stack || e)); if (!json) console.log(`${n}: did not finish: ${e?.message || e}`, [...A.errs, ...B.errs].slice(0, 4)); }
    all.push(...res); const bad = res.filter((r) => !r.pass);
    if (!json) { console.log(`${n}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`); for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1500)); }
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
