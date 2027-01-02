#!/usr/bin/env node
// Robot Battle world: Razor is a world boss too (#363; Daniel: "Razor should show in the open world also"). The endless world's
// boss chunks (World.bossAt, WORLD.harder.boss.types) bring Razor as they bring the Knight and the Centipede, and the Razor that
// comes out of a boss chunk is the waves' Razor: its model, its joints, saws and guns, and its three moves.
//
// Headless Chrome (muted, not detached, killed with its profile deleted on every way out). Nothing listens: each page is
// answered from this repo through CDP (Fetch) at http://rb.test/ (so the models load, as they never do on file://), with the
// line the relay puts in it, and its WebSocket is a stand-in this process passes frames through by the relay's rules (taken,
// like scripts/rb-boss-bar-layout.mjs and scripts/rb-world-two.mjs, from scripts/ww-relay.mjs). The game runs on manual ticks.
//   one  - the endless world, one player, at 1280 x 800:
//          * the world's boss list is the Knight, the Centipede and Razor, and the boss chunks within 3 km hold all three;
//          * player 1 near a Razor chunk (World.worldBosses): its boss group comes out there, Razor at its head (its key the
//            chunk's, as tough as its level), wearing razor-lo.glb with its 9 joints, its 3 saws and both gun muzzles;
//          * the boss bar shows it ("Razor");
//          * its moves, through __rb.razorAttack, on player 1 (its satellite and escorts taken down first, the rocks round
//            it taken away): STOMP's shockwave hits 20 m in front, SHOOT lands both rounds 40 m in front, SMASH hits up close
//            and throws player 1 up (it lands again);
//          * its own brain, 40 s of game time with player 1 near it: it stomps, shoots and smashes.
//   two  - two players (#167): two pages in one room, the host's player 1 by a Razor chunk, the friend joining beside it:
//          * the world's Razor is the host's, and the friend's page draws it (a puppet of type razor wearing its model, its
//            9 joints and 3 saws);
//          * the boss bar shows Razor on both pages;
//          * its moves on the friend, run on the host's page (the host's mech well out of the way): STOMP, SHOOT and SMASH
//            each take energy off the friend's mech on the friend's own page, and SMASH throws it up there;
//          * no page errors on either.
//
// Usage:
//   node scripts/rb-razor-world.mjs [path.html] [--only one,two] [--json]
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check passes with no page errors; 1 on a failed check; 2 if a run could not finish, or --only names a run there isn't.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';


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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-razor-world-'));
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


// ---- in the page: helpers. The Razor chunk nearest the start (World.worldBosses); player 1 brought near it and the chunks
// round it loaded again, so its boss group comes out; the world's Razor (this page's own, from that chunk); its group's others
// (its satellite and escorts) and every other foe of this page's taken down, the rocks round it taken away, and it held still
// facing -z (its brain in 'recover', so it starts no move unless a hook says); player 1's energy
const H = String.raw`
  const R = window.__rb, G = R.Game, W = R.World, P0 = () => G.humans[0].mech, K = R.RAZOR;
  const st = (r) => R.state().robots.find((q) => q.id === r.id);
  const reload = () => { W.sweep(); for (const k of [...W.chunks.keys()]) W.unload(k); W.update(true); W.sweep(); };
  const razorChunk = () => R.worldBosses(3000).filter((b) => b.type === 'razor').sort((a, b) => a.level - b.level || Math.hypot(a.cx, a.cz) - Math.hypot(b.cx, b.cz))[0] || null;
  const goNear = (b) => { const C = R.WORLD.chunk, x = (b.cx + 0.5) * C, z = (b.cz + 0.5) * C, d = Math.hypot(x, z); R.worldGo(x - x / d * 60, z - z / d * 60); reload(); return W.status(); };
  const keyOf = (b) => b.cx + ',' + b.cz + ':r';
  const worldRazor = (b) => G.robots.find((q) => !q.net && q.type === 'razor' && q.wkey === keyOf(b));
  const freeze = (r) => { r.ai.mode = 'recover'; r.ai.t = 1e9; r.input.throttle = r.input.turn = 0; r.speed = 0; return r; };
  const ready = (c) => {
    for (const q of [...G.robots]) if (q !== c && !q.net && q.state !== 'down' && q.state !== 'ally') R.damage(q.id, 1e7, 'gun');
    for (const o of R.obstacles.filter((q) => Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < q.r + 50)) R.obstacles.splice(R.obstacles.indexOf(o), 1);
    freeze(c); c.legHeading = c.torsoYaw = 0; return c;
  };
  const hp = () => P0().health;
  const heal = () => { const m = P0(); for (const a in m.damage) m.damage[a] = 0; m.health = m.maxHealth; m.push.set(0, 0, 0); m.hop = null; m.shield = 0; };
  const stepUntil = (f, max = 600) => { for (let i = 0; i < max; i++) { if (f()) return i; R.step(1); } return -1; };
  const look = (c) => { const s = st(c).razor; return { model: s.model, joints: s.joints, saws: s.sawCount, muzzles: s.muzzles }; };
`;

const RUNS = {
  // the endless world, one player
  async one(ok) {
    const S = launch(); try {
      const C = await connect(S); await C.open(1280, 800, false);
      const models = await C.ev(`window.__rb.models(true).then((m) => m.status.razor)`);
      ok(`razor-lo.glb loads over http (${models})`, models === 'ready', models);
      let r = await C.js(`R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2);
        const B = R.worldBosses(3000), n = (t) => B.filter((b) => b.type === t).length;
        return { world: G.world, types: R.WORLD.harder.boss.types, n: B.length, knight: n('knight'), centipede: n('centipede'), razor: n('razor') };`);
      ok(`the world's boss list is the Knight, the Centipede and Razor (${JSON.stringify(r.types)})`, !!r.world && JSON.stringify(r.types) === '["knight","centipede","razor"]', r);
      ok(`the boss chunks within 3 km hold all three (${r.n}: ${r.knight} Knight, ${r.centipede} Centipede, ${r.razor} Razor)`, r.knight > 0 && r.centipede > 0 && r.razor > 0, r);
      if (!r.razor) return;

      // its boss group comes out at its chunk, Razor at its head, wearing its model
      r = await C.js(`const b = razorChunk(), s = goNear(b); R.step(2); R.render(); const c = worldRazor(b); if (!c) return { none: true, b, bosses: s.bosses };
        const list = W.live.get(keyOf(b)) || [];
        return { b, lv: c.wlevel, hp: c.maxHealth, want: Math.round(R.ROBOT_TYPES.razor.health * W.tough(c.wlevel)), group: list.boss ?? null, head: list[0]?.type, look: look(c), id: c.id };`);
      ok(`player 1 near a Razor chunk (level ${r.b?.level}): its boss group comes out there, Razor at its head, as tough as its level (${r.hp} = ${r.want})`, !r.none && r.group === 'razor' && r.head === 'razor' && r.hp === r.want, r);
      if (r.none) return;
      ok(`the world's Razor wears its model (${r.look.model}), with its ${r.look.joints} joints, ${r.look.saws} saws and ${r.look.muzzles} gun muzzles`, r.look.model === 'razor' && r.look.joints === 9 && r.look.saws === 3 && r.look.muzzles === 2, r.look);
      const id = r.id;
      r = await C.js(`const c = G.robots.find((q) => q.id === ${id}); ready(c); const p = c.pos; R.teleport(0, p.x + 20, p.z + 20); R.step(2); R.render(); return { up: R.state().boss.up?.type ?? null, name: document.querySelector('#bossName').textContent, on: document.querySelector('#bossBar').parentElement.classList.contains('boss-on') };`);
      ok(`the boss bar shows it ("${r.name}")`, r.up === 'razor' && r.on && r.name === 'Razor', r);

      // its three moves on player 1
      r = await C.js(String.raw`const c = G.robots.find((q) => q.id === ${id}), x0 = c.pos.x, z0 = c.pos.z, out = {};
        const settle = () => { stepUntil(() => !c.ring && !P0().hop, 400); freeze(c); c.pos.x = x0; c.pos.z = z0; c.legHeading = c.torsoYaw = 0; };
        const at = (d) => R.teleport(0, x0, z0 - d);
        settle(); heal(); at(20); let h0 = hp(); R.razorAttack(c.id, 'stomp'); let ringMax = 0; for (let i = 0; i < 120; i++) { R.step(1); ringMax = Math.max(ringMax, st(c).razor.ring || 0); }
        out.stomp = { dealt: h0 - hp(), ringMax, last: st(c).razor.last };
        settle(); heal(); at(40); h0 = hp(); const s0 = st(c).razor.shots; R.razorAttack(c.id, 'shoot'); R.step(90);
        out.shoot = { dealt: h0 - hp(), rounds: st(c).razor.shots - s0, dmg: K.shoot.dmg };
        settle(); heal(); const reach = c.spec.radius + R.MECH.radius + K.smash.reach; at(reach - 1.5); const m = P0(), l0 = m.launched || 0; h0 = hp();
        R.razorAttack(c.id, 'smash'); let top = 0, landed = false, low = h0; for (let i = 0; i < 180; i++) { R.step(1); low = Math.min(low, hp()); top = Math.max(top, m.hop?.y ?? 0); if (top > 1 && !m.hop) { landed = true; break; } }
        out.smash = { dealt: h0 - low, top, landed, launched: (m.launched || 0) - l0 };   // (its lowest: a world part or kit it lands by can mend it)
        return out;`);
      ok(`STOMP's shockwave hits player 1 20 m in front (${r.stomp.dealt}), the ring out to ${r.stomp.ringMax.toFixed(1)} m`, r.stomp.dealt > 0 && r.stomp.ringMax >= 29, r.stomp);
      ok(`SHOOT fires a round from each gun (${r.shoot.rounds}) and both land on player 1 40 m in front (${r.shoot.dealt})`, r.shoot.rounds === 2 && r.shoot.dealt >= 2 * r.shoot.dmg, r.shoot);
      ok(`SMASH hits player 1 up close (${r.smash.dealt}) and throws it up (${r.smash.top.toFixed(1)} m off the ground), and it lands again`, r.smash.dealt > 0 && r.smash.launched === 1 && r.smash.top > 7 && r.smash.landed, r.smash);

      // its own brain: 20 s with player 1 22 m off, then 20 s up close; healed every second
      r = await C.js(`const c = G.robots.find((q) => q.id === ${id}); stepUntil(() => !c.ring && !P0().hop, 400); heal(); c.ai.mode = 'stalk'; c.ai.t = 0;
        const n0 = { ...st(c).razor }; R.teleport(0, c.pos.x + 4, c.pos.z - 22);
        for (let i = 0; i < 2400; i++) {
          if (i === 1200) { const d = c.spec.radius + R.MECH.radius + 1; R.teleport(0, c.pos.x - Math.sin(c.legHeading) * d, c.pos.z - Math.cos(c.legHeading) * d); }
          if (i % 60 === 0) heal(); R.step(1);
        }
        const n = st(c).razor; return { stomps: n.stomps - n0.stomps, shots: n.shots - n0.shots, smashes: n.smashes - n0.smashes, state: c.state, log: n.log.slice(-8).map((e) => e.what) };`);
      ok(`its own brain, 40 s near player 1: it stomps (${r.stomps}), shoots (${r.shots}) and smashes (${r.smashes})`, r.stomps > 0 && r.shots > 0 && r.smashes > 0, r);
      ok('one: no page errors', !C.errs.length, C.errs.slice(0, 4));
    } finally { await kill(S); }
  },
  // two players in one room: the host's world Razor, on both screens
  async two(ok) {
    const S1 = launch(), S2 = launch(); try {
      const A = await connect(S1), B = await connect(S2), both = [A, B];
      await Promise.all([A.open(1280, 800, false), B.open(1280, 800, false)]);
      await Promise.all(both.map((C) => C.ev(`window.__rb.models(true).then((m) => m.status.razor)`)));
      const tick = () => Promise.all(both.map((C) => C.ev(`(() => { const R = window.__rb; R.step(4); R.render(); return 1; })()`)));
      const until = async (ms, f = () => false) => { const t0 = Date.now(); for (;;) { await tick(); const v = await f(); if (v || Date.now() - t0 > ms) return v; await sleep(25); } };
      await Promise.all([['tester', A], ['robo', B]].map(([who, C]) => C.ev(`(() => { const R = window.__rb; R.player('${who}'); R.world(true); R.start(0); R.manual(true); R.step(2); return 1; })()`)));
      await B.js(`R.worldGo(60, 60); return 1;`);
      let r = await A.js(`const b = razorChunk(); if (!b) return { none: 'no chunk' }; goNear(b); R.step(2); const c = worldRazor(b); if (!c) return { none: 'not out', b };
        ready(c); const p = c.pos; R.teleport(0, p.x + 20, p.z + 20); R.step(2); return { id: c.id, x: p.x, z: p.z, key: c.wkey };`);
      ok(`two: the host's player 1 by a Razor chunk: its Razor comes out on the host's page`, !r.none, r);
      if (r.none) return;
      const id = r.id, x0 = r.x, z0 = r.z;
      await A.js(`R.two.host(); return 1;`); await until(5000, async () => (await A.st()).code);
      const code = (await A.st()).code; await B.js(`R.two.join(${JSON.stringify(code)}); return 1;`);
      const together = await until(8000, async () => { const [a, b] = await Promise.all([A.st(), B.st()]); return a.net === 'together' && b.net === 'together' && a.peer?.m && b.peer?.m; });
      ok('two: the two pages are in one room, the friend beside the host', together, [await A.st(), await B.st()].map((s) => ({ net: s.net })));
      if (!together) return;
      const seen = await until(6000, async () => (await B.st()).peer.puppets.some((q) => q.type === 'razor'));
      r = await B.js(`const c = G.robots.find((q) => q.net && q.type === 'razor'); R.render(); if (!c) return { none: true, own: G.robots.filter((q) => !q.net && q.type === 'razor').length };
        const md = c.model; return { model: md.model || null, joints: Object.keys(md.gl?.joints || {}).length, saws: (md.saws || []).filter(Boolean).length, key: c.wkey ?? null, own: G.robots.filter((q) => !q.net && q.type === 'razor').length };`);
      ok(`two: the friend's page draws the host's Razor (${r.model}, ${r.joints} joints, ${r.saws} saws), and brings out no Razor of its own`, seen && !r.none && r.model === 'razor' && r.joints === 9 && r.saws === 3 && r.own === 0, r);
      const bars = await until(6000, async () => (await Promise.all(both.map((C) => C.js(`return R.state().boss.up?.type ?? null;`)))).every((t) => t === 'razor'));
      ok('two: the boss bar shows Razor on both pages', bars, await Promise.all(both.map((C) => C.js(`return { up: R.state().boss.up?.type ?? null, name: document.querySelector('#bossName').textContent };`))));

      // its moves on the friend, run on the host's page: the friend in front of it (it faces -z), the host's mech 55 m behind
      const place = async (d) => {
        await A.js(`const c = G.robots.find((q) => q.id === ${id}); stepUntil(() => !c.ring, 400); freeze(c); c.pos.x = ${x0}; c.pos.z = ${z0}; c.legHeading = c.torsoYaw = 0; R.teleport(0, ${x0}, ${z0} + 55); return 1;`);
        await B.js(`for (const o of R.obstacles.filter((q) => Math.hypot(q.x - ${x0}, q.z - ${z0}) < q.r + 50)) R.obstacles.splice(R.obstacles.indexOf(o), 1); heal(); R.teleport(0, ${x0}, ${z0} - ${d}); return 1;`);   // (the rocks round it gone on the friend's page too)
        let at = null; const ok = await until(5000, async () => { const m = (await A.st()).peer?.m; at = m && { x: m.x, z: m.z }; return m && Math.hypot(m.x - x0, m.z - (z0 - d)) < 1; });
        return ok || { at, want: { x: x0, z: z0 - d } };
      };
      const move = async (w, d) => {
        const placed = await place(d), there = placed === true, b0 = await B.js(`return { h: hp(), l: P0().launched || 0 };`);
        await A.js(`R.razorAttack(${id}, '${w}'); return 1;`);
        let top = 0, low = b0.h; const hit = await until(6000, async () => { const b = await B.js(`return { h: hp(), l: P0().launched || 0, y: P0().hop?.y ?? 0 };`); top = Math.max(top, b.y); low = Math.min(low, b.h); return low < b0.h && (w !== 'smash' || top > 5) ? b : null; });
        await until(1500);
        return { there, placed, h0: b0.h, h1: low, launched: (await B.js('return P0().launched || 0;')) - b0.l, top, hit: !!hit, last: (await A.js(`return st(G.robots.find((q) => q.id === ${id})).razor.last;`)) };
      };
      const stomp = await move('stomp', 20);
      ok(`two: the host's Razor's STOMP takes energy off the friend 20 m in front, on the friend's page (${stomp.h0} -> ${stomp.h1})`, stomp.there && stomp.hit && stomp.h1 < stomp.h0, stomp);
      const shoot = await move('shoot', 40);
      ok(`two: its SHOOT lands on the friend 40 m in front, on the friend's page (${shoot.h0} -> ${shoot.h1})`, shoot.there && shoot.hit && shoot.h1 < shoot.h0, shoot);
      const reach = await A.js(`const c = G.robots.find((q) => q.id === ${id}); return c.spec.radius + R.MECH.radius + K.smash.reach;`);
      const smash = await move('smash', reach - 1.5);
      ok(`two: its SMASH hits the friend up close and throws it up on the friend's page (${smash.h0} -> ${smash.h1}, ${smash.top.toFixed(1)} m up)`, smash.there && smash.hit && smash.launched >= 1 && smash.top > 5, smash);
      for (const [who, C] of [['host', A], ['friend', B]]) ok(`two: no page errors (${who}'s page)`, !C.errs.length, C.errs.slice(0, 4));
    } finally { await kill(S1); await kill(S2); }
  },
};

async function main() {
  // (#449: a name that isn't a run would match nothing, and nothing failed would read as a pass)
  const wrong = (only || []).filter((n) => !Object.hasOwn(RUNS, n));
  if (wrong.length) { console.error(`--only: no such run: ${wrong.map((n) => JSON.stringify(n)).join(', ')}. The runs are: ${Object.keys(RUNS).join(', ')}. Nothing was run.`); return 2; }
  const all = [], unfinished = [], names = Object.keys(RUNS).filter((n) => !only || only.includes(n));
  for (const n of names) {
    const t0 = Date.now(), res = []; const ok = (name, pass, got) => { res.push({ name: n + ': ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
    try { await RUNS[n](ok); } catch (e) { unfinished.push(n + ': ' + (e?.stack || e)); if (!json) console.log(`${n}: did not finish: ${e?.message || e}`); }
    all.push(...res); const bad = res.filter((r) => !r.pass);
    if (!json) { console.log(`${n}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`); for (const r of res) console.log(`  ${r.pass ? 'PASS' : 'FAIL'} ${r.name}${r.pass ? '' : '\n       ' + JSON.stringify(r.got)?.slice(0, 900)}`); }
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
