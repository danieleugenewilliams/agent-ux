#!/usr/bin/env node
// Wild World W3 (#160): two players on two devices in the same world, through the home game server (scripts/ww-relay.mjs).
//
// Every run starts its own relay on 127.0.0.1 (never 0.0.0.0) at a free port, and its own headless Chromes (muted, never
// detached, killed with their profiles deleted on every way out, and killed if a run takes over 5 minutes); the relay is killed
// on every way out too. The players are made with placeholder profiles ("Max", level 1, and "Sam", level 2).
//   relay    - Node only: the relay serves the repo's files and nothing outside it (path traversal, encoded or not, and dotfiles
//              such as .git are refused, checked with raw requests that no client tidies up first); wild-world.html (and only it)
//              carries the WW_RELAY line; rooms: a code of 4 pictures, a second player joins, a third is refused (full), a wrong
//              code is refused, messages pass through as sent, a burst of small frames in one TCP write is all delivered (the
//              socket stays), past the rate limit only moves are dropped (a race's end still passes), a message over the size
//              limit closes that socket, a page from
//              another origin can't open the socket, a room left empty is forgotten after --room-ttl, and a rejoin takes the free seat.
//   together - two Chromes in one room: each sees the other's position (drawn, interpolated) within 200 ms and their change into an
//              animal within 200 ms too (timed with a slow machine told apart from slow two-player code: see "timing" below); the two play at different levels (letter tiles and typing) at once; a meet on either adds the animal to both
//              books and both saves keep it; riding a horse, an elephant, a dolphin and a rhino (#315) (mount, move with it, hop off); a form change
//              drops the rider safely; a race and a tag game start, finish and show the winner on both screens; a third player is
//              refused; a reload leaves and the same code rejoins; nothing about a player but an icon and a color is ever sent
//              (every WebSocket frame both ways is read); then, mid-tag, the line goes silent (the relay frozen with SIGSTOP, its
//              sockets still open): both notice by themselves, the game ends, and both keep a working single-player game with
//              their profile, animals and words, a calm notice, and after the relay comes back a reload still has everything.
//   pages    - the page from another origin (a plain static server, as on Pages): Host and Join explain in one line why not, and
//              the page makes no WebSocket or other request for it; the parent view saves every player to a file there and the
//              relay's page loads it (a same-name player is added to, never doubled).
//   touch    - a touch-only round on both devices (CDP touch events, 844x390): pause, 2 PLAYERS, HOST; the other pauses, 2 PLAYERS,
//              JOIN and taps the 4 pictures; the host changes into a horse with CHANGE; the other taps RIDE, rides while the host
//              walks with the stick, and taps HOP OFF; then the relay is stopped outright: both notice at once and play goes on.
//   books    - Dad's (y): together, each changes into their own animals plus the friend's (lent); an animal met together
//              is saved in both books; lent ones never are; after a leave and after a drop each is back to their own book, and
//              a player who is a lent animal right then turns back into the guy; a lent change leaves no changed-into mark.
//   w4       - W4 (#166): the new animals over the relay: each one's own new animals are lent to the friend; one met together is
//              in both books; the octopus's ink hides it from the friend (no model, no face, no arrow) until it clears, in tag too;
//              the snake's slither takes away its face and arrow but not its model; the camel can't be ridden; a charging rhino (#315) rams a small rock or tree over with a friend on its back and
//              the rider stays on, sitting on its back, never bumped, and the rock or tree is down on the rider's page too (#319); a bear's Smash
//              and an elephant's Stomp knock over the same props on the friend's page, and a fence the rhino knocks flat is flat there, and none of those falls is sent back (#319); a friend on foot in its way is bumped aside (Daniel's pick); a race's flag never
//              lands inside a cave's hill; a friend from a page before W4 (no world version) is told it's a different world; and a
//              hi with all 30 animals passes the relay; #315: a friend on a W4 page (world version 4, before the rhino) is told it's a
//              different world too.
//   bump     - #327: the charging rhino's friend bump, rule by rule, with a stand-in friend on a Node socket posed exactly. As the one
//              bumped: a bump from a rhino 5.9 m away is applied, one from 6.1 m isn't, and a rider on the rhino gets none. As the
//              rhino (standing still, charging, stepped one tick at a time for 241 ticks): a friend held 1.2 m ahead is bumped once
//              a second exactly (every gap 60 ticks), one 1.7 m ahead (just inside the 1.8 m reach) is bumped, one 1.9 m ahead
//              (just past it) never, and one posed as a rider ahead never.
//   bumpguard - #328: the friend's iPad guards a rhino bump itself, with a stand-in rhino on a Node socket sending raw bumps, on a
//              stubbed page clock. Bumps under 800 ms apart are dropped (the friend landed between each, so only the gap drops them):
//              799 ms dropped, 801 applied, then 750 dropped and 850 applied; bumped toward the sea at shore spots, the friend lands on
//              dry ground (above sea level), and so do a pig mid-roll and a penguin mid-slide, still dry 60 ticks after landing;
//              inland a bump still hops them more than 2 m; a bumped beetle that buzzes off mid-hop steers its next jump as usual;
//              #348: the guy and a cow paddling in open deep water stay at paddling height every tick for 90 ticks after a bump.
//              The 1.25 m paddle line: the guy and a pig paddling 1.25 to 1.33 m deep are not bumped and drop no more than 5 cm;
//              wading 1.2 to 1.24 m deep the guy is still bumped, and lands no more than 5 cm below the ground.
//   keys     - one device by keyboard only (Esc, Tab, Enter: 2 PLAYERS, HOST; R rides, Space hops off; RACE), the other by gamepad
//              only (Start, the d-pad, A: 2 PLAYERS, JOIN, the 4 pictures; X rides, A hops off; TAG).
//   WxH      - at that size in touch mode (with a stand-in friend on a Node socket): the pause menu alone and together, the
//              2 PLAYERS panel (Host/Join, the explanation, the keypad, the code, together) and the HUD during tag with the friend
//              off screen (the edge arrow): every control on screen, none overlapping, every target at least 44 px, no page scroll.
// Every Chrome also checks there were no page errors.
//
// timing (#422): the 200 ms checks pass only on times really seen under 200 ms: 30 moves each way and a change each way. While they
//   run (and through the rides and the game of tag after them) the pages do everything but the
//   WebGL drawing itself (in software that stands a page still for 0.1 to 1 s a frame, and it isn't two-player code). Each page notes
//   when it stood still, less the time its own code was running (no longer than the processor time Chrome says its thread had: a
//   machine can stop a page halfway through its code). A time of 200 ms or more is
//     - slow two-player code, if it's still 200 or more without the pauses of either page that the message or the drawing had to
//       wait for (and, for a change, the wait for the page's next frame): a FAIL at once, never retried;
//     - the machine, if not: that one is measured again, at most 5 times a check. A check that still hasn't enough good times is
//       "not judged": not a pass and not a FAIL, and the script exits 2 (run it again on a quieter machine).
//   The silent line (#431) has 12 s, and passes only if both pages are really seen to notice within it. It isn't judged by taking
//   pauses off: the page waits by the clock, so a pause in the middle of the wait delays nothing. What counts is whether the page
//   had its chance. Each page notes, frame by frame, if it has noticed. One that hasn't in time is
//     - slow two-player code, if it ran a frame 12 s or more after the last message reached it (by the time the frame is given,
//       which is what the page compares) and still hadn't noticed, or got a turn then with no frame asked for: a FAIL;
//     - the machine, if not (the last message reached it late, or it got no frame): "not judged", as above, and not measured again.
//
// Usage:
//   node scripts/ww-two.mjs                  # every run
//   node scripts/ww-two.mjs --run together   # one run (repeatable)
//   node scripts/ww-two.mjs --shots DIR      # also save screenshots (the PR's set: --shots docs/screenshots/wild-world)
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish or, with no
// failed check, if the machine was too slow to judge one.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const SIZES = ['360x740', '568x320', '740x360', '844x390', '667x375', '768x1024', '820x1180'];
const RUN_TIMEOUT_MS = 5 * 60 * 1000;
const args = process.argv.slice(2);
let shots = null; const picked = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--run') picked.push(args[++i]);
  else if (args[i] === '--shots') shots = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
}
const runs = picked.length ? picked : ['relay', 'together', 'pages', 'touch', 'books', 'w4', 'bump', 'bumpguard', 'keys', ...SIZES];
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (shots) fs.mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NAMES = ['Max', 'Sam'];

// ---- the relay: a child process on 127.0.0.1, killed on every way out
const relays = new Set();
async function startRelay({ port = 0, ttl = 30 } = {}) {
  const proc = spawn(process.execPath, [path.join(repo, 'scripts/ww-relay.mjs'), '--host', '127.0.0.1', '--port', String(port), '--room-ttl', String(ttl)], { stdio: ['ignore', 'pipe', 'pipe'] });
  const R = { proc, out: '', exited: false }; relays.add(R);
  proc.on('exit', () => { R.exited = true; relays.delete(R); });
  proc.stdout.on('data', (d) => { R.out += d; }); proc.stderr.on('data', (d) => { R.out += d; });
  for (let i = 0; i < 100 && !R.url; i++) { const m = R.out.match(/http:\/\/127\.0\.0\.1:(\d+)\/wild-world\.html/); if (m) { R.url = m[0]; R.port = +m[1]; R.base = `http://127.0.0.1:${m[1]}/`; } else await sleep(50); if (R.exited) break; }
  if (!R.url) { killRelay(R); throw new Error('the relay did not start: ' + R.out); }
  return R;
}
function killRelay(R) { if (!R) return; try { R.proc.kill('SIGKILL'); } catch {} relays.delete(R); }
async function killRelayWait(R) { killRelay(R); for (let i = 0; i < 50 && !R.exited; i++) await sleep(20); }

// ---- a plain static server (another origin, like Pages): no relay marker, no socket
let staticServer = null, staticBase = null;
async function serveStatic() {
  if (staticServer) return staticBase;
  staticServer = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = u === '/wild-world.html' ? path.join(repo, 'wild-world.html') : null;
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); res.end(fs.readFileSync(f));
  });
  await new Promise((r) => staticServer.listen(0, '127.0.0.1', r));
  staticBase = `http://127.0.0.1:${staticServer.address().port}/`;
  return staticBase;
}
const closeStatic = () => { try { staticServer?.closeAllConnections?.(); staticServer?.close(); } catch {} staticServer = null; };

// ---- Chrome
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
const chromes = new Set();
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ww-two-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });   // not detached: it dies with us
  chrome.on('error', () => {});
  const S = { chrome, prof, exited: false, ws: null, cleaned: false };
  chrome.on('exit', () => { S.exited = true; });
  chromes.add(S);
  return S;
}
function killSync(S) {
  if (!S || S.cleaned) return; S.cleaned = true; chromes.delete(S);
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
const killAll = async () => { for (const S of [...chromes]) await kill(S); for (const R of [...relays]) killRelay(R); closeStatic(); };
process.on('exit', () => { for (const S of [...chromes]) killSync(S); for (const R of [...relays]) killRelay(R); closeStatic(); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { killAll().finally(() => process.exit(code)); });
const HARD_TIMEOUT_MS = 30 * 60 * 1000;
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); killAll().finally(() => process.exit(2)); }, HARD_TIMEOUT_MS).unref();

async function connect(S, tag) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(), errs = [], frames = [], requests = [], sockets = [];
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    else if (m.method === 'Network.webSocketFrameSent') frames.push({ dir: 'sent', data: m.params.response.payloadData });
    else if (m.method === 'Network.webSocketFrameReceived') frames.push({ dir: 'got', data: m.params.response.payloadData });
    else if (m.method === 'Network.webSocketCreated') sockets.push(m.params.url);
    else if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
  };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error(tag + ': page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Network.enable'); await send('Performance.enable');
  // a headless page can turn "hidden" when keyboard focus leaves it (Tab past the last control), which stops its frames: keep it
  // focused and in front, as the one app on an iPad's screen is
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }); await send('Page.bringToFront');
  const C = { send, ev, errs, frames, requests, sockets, tag };
  const ready = async (what) => { for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__ww').catch(() => false)) return; } throw new Error(tag + ': page did not ' + what); };
  C.size = async (w, h, touch) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 0 });
  };
  C.open = async (base, w, h, touch, keepStorage = false) => {
    await C.size(w, h, touch);
    if (!keepStorage) { await send('Page.navigate', { url: base + 'wild-world.html?blank' }); await sleep(300); await ev('try { localStorage.clear(); } catch (e) {} true').catch(() => {}); }
    await send('Page.navigate', { url: base + 'wild-world.html' });
    await ready('load');
  };
  C.reload = async () => { await send('Page.reload', {}); await sleep(300); await ready('reload'); };
  C.shot = async (name) => { if (!shots) return; const sh = await send('Page.captureScreenshot', { format: 'png' }); if (sh.result?.data) fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(sh.result.data, 'base64')); };
  C.touch = async (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id: id ?? 1, radiusX: 4, radiusY: 4, force: 1 })) });
  C.tap = async (x, y, holdMs = 60) => { await C.touch('touchStart', [[x, y]]); await sleep(holdMs); await C.touch('touchEnd', []); await sleep(120); };
  C.tapEl = async (sel, holdMs = 60) => {
    const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || !e.getClientRects().length || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!r) throw new Error(tag + ': nothing on screen to tap: ' + sel + ' (' + JSON.stringify(await ev('({ overlay: window.__ww.state().overlay, net: window.__ww.net(), panel: document.getElementById("twPanel").innerHTML.slice(0, 300) })').catch(() => null)) + ')');
    await C.tap(Math.round(r.x), Math.round(r.y), holdMs); return r;
  };
  C.until = async (expr, ms = 3000, step = 25) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await ev(expr).catch(() => null); if (v) return v; await sleep(step); } return v; };
  return C;
}

// ---- timing (#422): what each page of the together run notes, from before its own code starts
// js: when the page's own code ran (its socket's messages, timers and frames, with the promises they settle), start and end;
// sent, got: what went out on its socket and what came in, and when; watch(): looks every 5 ms for something to show, noting the gaps between looks (gaps with only one look
// between them are one: a single turn isn't enough for a page to get to everything that's waiting)
const LIMIT = 200, MOVES = 30, AGAIN = 5, GIVE_UP = 1500;   // ms the friend's screen has; moves each way; how many may be measured again; ms to wait for one
const NOTES = String.raw`(() => {
  const now = () => performance.timeOrigin + performance.now(), T = window.__time = { js: [], sent: [], got: [], frames: [], w: null, now, asked: 0, line: null };
  const keep = (a, v) => { a.push(v); if (a.length > 3000) a.splice(0, 1500); };
  const note = (f) => typeof f !== 'function' ? f : function (...a) { const t = now(); try { return f.apply(this, a); } finally { queueMicrotask(() => keep(T.js, [t, now()])); } };
  const every = window.setInterval.bind(window), stop = window.clearInterval.bind(window), later = window.setTimeout.bind(window), raf = window.requestAnimationFrame.bind(window);
  window.setInterval = (f, ...a) => every(note(f), ...a); window.setTimeout = (f, ...a) => later(note(f), ...a); window.requestAnimationFrame = (f) => { const g = note(f); T.asked++; return raf((t) => { T.asked--; keep(T.frames, now()); try { g(t); } finally { T.look(performance.timeOrigin + t); } }); };
  const d = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage'), send = WebSocket.prototype.send;
  Object.defineProperty(WebSocket.prototype, 'onmessage', { ...d, set(f) { const g = note(f); d.set.call(this, typeof f !== 'function' ? f : function (e) { const t = now(); keep(T.got, [t, e.data]); if (T.line) T.line.heard = t; return g.call(this, e); }); } });
  WebSocket.prototype.send = function (m) { keep(T.sent, [now(), m]); return send.call(this, m); };
  // the silent line (#431): from listen() on, heard: when the last message got here; gone: when the page had noticed, with what it showed
  // right then; missed: the last chance (a frame, or a turn with no frame asked for) at least limit ms after heard that it let go by
  T.listen = (limit) => { const L = T.line = { heard: now(), gone: null, missed: null, limit }; L.timer = every(() => { if (!T.asked) T.look(now()); }, 50); };
  T.look = (t) => { const L = T.line, W = window.__ww; if (!L || L.gone || !W) return;
    if (W.net().state === 'dropped') { const on = document.getElementById('toast').classList.contains('on'); stop(L.timer);
      Object.assign(L, { gone: now(), note: on ? document.getElementById('toastText').textContent : null, cancelled: !!W.game()?.result?.cancelled, alone: !W.peer() }); }
    else if (t - L.heard >= L.limit) L.missed = t; };
  // see(): null, or { at: when it came } once it shows
  T.watch = (see) => { if (T.w) stop(T.w.timer); const w = T.w = { seen: null, came: null, gaps: [], last: now() };
    w.timer = every(() => { const t = now(); if (t - w.last > 12) { const g = w.gaps.at(-1); if (g && g[1] === w.last) g[1] = t; else w.gaps.push([w.last + 5, t]); } w.last = t; const v = see(w), u = now(); if (u - t > 1) keep(T.js, [t, u]); const g = w.gaps.at(-1); if (g && g[1] === t) g[1] = w.last = u; if (v) { w.seen = u; stop(w.timer); } }, 5); };   // looking is work of the page's own, never a pause
  T.done = () => stop(T.w.timer);
  // how long the machine held the page up on the way from a to the last of ends (the message handled, its position kept, it showing).
  // Only a pause that one of those had to wait for counts (one it fell in, or came just after, while the page catches up: 5 ms, up to 20 after a long pause), from its start to
  // that moment, less the page's own code running in it: any other pause delayed nothing. frame: what's looked for only changes in a
  // frame, so the wait from the message kept to the start of the first frame after it is the machine's too (what comes after isn't).
  // cpu: the processor time the page's thread really had. Its code can't have worked longer than that: the rest of a long run of it is
  // the machine stopping it halfway
  T.still = (a, ends, cpu, frame) => { let n = 0; T.wait = 0;
    const mine = (own) => { own = Math.min(own, cpu); cpu -= own; return own; };
    for (const [i, e] of ends.entries()) { if (e == null || e < a) continue;
      if (frame && i === 2 && ends[1] != null) { const f = Math.min(e, T.frames.find((t) => t >= a) ?? e); let own = 0; for (const [j0, j1] of T.js) own += Math.max(0, Math.min(j1, f) - Math.max(j0, a)); T.wait = Math.max(0, f - a - mine(own)); n += T.wait; a = f; }
      const g = T.w.gaps.findLast(([g0, g1]) => e >= g0 && e <= g1 + Math.min(20, Math.max(5, (g1 - g0) / 10)));
      if (g) { const lo = Math.max(g[0], a), hi = Math.min(g[1], e); let own = 0; for (const [j0, j1] of T.js) own += Math.max(0, Math.min(j1, hi) - Math.max(j0, lo)); n += Math.max(0, hi - lo - mine(own)); }
      a = e; }
    return n; };
})()`;
const drawing = (C, on) => C.ev(`(() => { const r = window.__ww.renderer; if (${on}) { if (window.__render) r.render = window.__render; } else { window.__render = r.render; r.render = () => {}; } return true; })()`);
// one timing: Cs watches for see (page code, given w), then act (page code on Cm, giving { t: when it was done, ... }) does it.
// sent: page code that picks the message out of the ones Cm sent. Gives the times in ms after t and the verdict: ok | code | machine
const cpuOf = async (C) => 1000 * (await C.send('Performance.getMetrics')).result.metrics.find((m) => m.name === 'ThreadTime').value;
async function timeOne(Cm, Cs, act, see, sent, frame = false) {
  await Cs.ev(`window.__time.watch((w) => { ${see} }); true`); await Cm.ev('window.__time.watch(() => null); true');
  const [um, us] = [await cpuOf(Cm), await cpuOf(Cs)];
  const a = await Cm.ev(`(() => { const r = ${act}; window.__time.js.push([r.t, window.__time.now()]); return r; })()`), t0 = Date.now(); let w;
  do { await sleep(20); w = await Cs.ev('(() => { const { seen, came } = window.__time.w; return { seen, came }; })()'); } while (!w.seen && Date.now() - t0 < GIVE_UP);
  const end = w.seen ?? await Cs.ev('window.__time.now()');
  const [cm, cs] = [await cpuOf(Cm) - um, await cpuOf(Cs) - us];
  const first = (C, list, from) => C.ev(`(() => { for (const [t, d] of window.__time.${list}) if (t >= ${from}) { const m = JSON.parse(d); if (m.t === 'st' && (${sent})) return t; } return null; })()`);
  const out = await first(Cm, 'sent', a.t), got = await first(Cs, 'got', a.t), held = await Cm.ev(`window.__time.done(), window.__time.still(${a.t}, [${out}], ${cm})`);
  const still = held + await Cs.ev(`window.__time.done(), window.__time.still(${out ?? a.t}, [${got}, ${w.came}, ${end}], ${cs}, ${frame})`), wait = frame ? await Cs.ev('window.__time.wait') : null;
  const r = (v) => v == null ? null : Math.round(v - a.t), ms = end - a.t;
  return { ms: Math.round(ms), shown: !!w.seen, sent: r(out), came: r(w.came), still: Math.round(still), wait: wait == null ? null : Math.round(wait), verdict: w.seen && ms < LIMIT ? 'ok' : ms - still >= LIMIT ? 'code' : 'machine', a };
}
const tell = (r) => `${r.shown ? r.ms : 'not seen in ' + r.ms} ms (sent after ${r.sent ?? '-'}, the message there after ${r.came ?? '-'}; the machine held the pages up for ${r.still} of it${r.wait == null ? '' : `, ${r.wait} waiting for a frame`})`;
// measures until there are `need` good times, a slow one that is the code's, or too many the machine spoiled; again() goes before a repeat
async function timeMany(need, one, again) {
  const good = [], spoiled = [];
  for (;;) {
    const r = await one(good.length + spoiled.length);
    if (r.verdict === 'code') return { pass: false, good, spoiled, say: `slow two-player code: ${tell(r)}`, r };
    (r.verdict === 'ok' ? good : spoiled).push(r);
    if (good.length >= need) return { pass: true, good, spoiled, say: spoiled.length ? `; ${spoiled.length} more spoiled by a slow machine and measured again: ${spoiled.map(tell).join(', ')}` : '' };
    if (spoiled.length > AGAIN) return { pass: false, unjudged: true, good, spoiled, say: `the machine is too slow to judge: ${spoiled.length} times over ${LIMIT} ms were the machine's, ${good.length} of ${need} good; ${spoiled.map(tell).join(', ')}` };
    if (again) await again();
  }
}
// the silent line (#431): freeze() stops it; each of Cs has SILENT ms to notice. Gives each page's times in ms after that and its verdict, as above
const SILENT = 12000, SILENT_GIVE_UP = 30000;   // ms to notice; ms to wait for a page the machine has held up
async function timeSilence(Cs, freeze) {
  for (const C of Cs) await C.ev(`window.__time.listen(${SILENT}); true`);
  const t0 = Date.now(), late = (L) => L.missed != null && L.missed - t0 >= SILENT; freeze();
  const pages = await Promise.all(Cs.map(async (C) => {
    let L; do { await sleep(100); L = await C.ev('window.__time.line'); } while (!L.gone && !late(L) && Date.now() - t0 < SILENT_GIVE_UP);
    const s = (v) => v == null ? null : +((v - t0) / 1000).toFixed(1), ms = L.gone && L.gone - t0;
    const verdict = L.gone && ms < SILENT ? 'ok' : late(L) ? 'code' : 'machine';
    return { verdict, gone: s(L.gone), heard: s(Math.max(L.heard, t0)), missed: s(L.missed), note: L.note, cancelled: L.cancelled, alone: L.alone };
  }));
  const say = pages.map((p, i) => `${i ? 'the joiner' : 'the host'} ${p.gone == null ? 'had not noticed' : `noticed after ${p.gone} s`} (last message there after ${p.heard} s${p.missed == null ? '' : `, still together in its turn at ${p.missed} s`})`).join(', ');
  const code = pages.some((p) => p.verdict === 'code'), unjudged = !code && pages.some((p) => p.verdict === 'machine');
  return { pass: !code && !unjudged, unjudged, pages, say: `${code ? 'slow two-player code: ' : unjudged ? 'the machine is too slow to judge: ' : ''}${say}` };
}

// ---- in the page
const H = String.raw`const W = window.__ww, S = () => W.state();
  const become = (id) => { if (id !== 'human') W.meet(id); const g = W.requestChange(id); let lv = null; if (g === 'gated') { const q = W.prompt(); lv = q.mode; W.answer(q.word); } return { form: S().form, mode: lv }; };`;
const inPage = (C, body) => C.ev(String.raw`(() => { ${H} ${body} })()`);
const setup = (C, name, level) => inPage(C, `const r = W.addProfile('${name}', '${name === 'Max' ? 'star' : 'rocket'}', '${name === 'Max' ? '#ffd23f' : '#5cc8ff'}', ${level}); W.profile(r.id); W.start(); W.manual(true); W.seed(160); return r.id;`);
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// a Node client on the relay (a third player, or a stand-in friend for the layout runs)
function nodeClient(R) {
  return new Promise((res, rej) => {
    const w = new WebSocket(R.base.replace('http', 'ws') + 'ww'), q = []; w.q = q;
    w.onmessage = (e) => { try { q.push(JSON.parse(e.data)); } catch {} };
    w.onopen = () => res(w); w.onerror = () => rej(new Error('node client could not connect'));
    w.next = async (type, ms = 2000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const i = q.findIndex((m) => !type || m.t === type); if (i >= 0) return q.splice(i, 1)[0]; await sleep(15); } return null; };
    w.put = (m) => w.send(JSON.stringify(m));
  });
}

// raw HTTP: the path goes out exactly as written (fetch and http.get tidy up ../ before sending)
function rawGet(port, rawPath, extra = '') {
  return new Promise((res) => {
    const s = net.connect(port, '127.0.0.1'); let data = '';
    s.on('connect', () => s.write(`GET ${rawPath} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: close\r\n${extra}\r\n`));
    s.on('data', (d) => { data += d; }); s.on('end', () => res(data)); s.on('error', () => res(data));
    setTimeout(() => { s.destroy(); res(data); }, 3000);
  });
}

// a raw WebSocket client: so many masked frames can go out in one TCP write (as after a Wi-Fi stall)
function rawWs(port) {
  return new Promise((res) => {
    const s = net.connect(port, '127.0.0.1'); let buf = Buffer.alloc(0), up = false; const W = { s, closed: false, closeCode: null };
    s.on('connect', () => s.write(`GET /ww HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`));
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (!up) { const i = buf.indexOf('\r\n\r\n'); if (i < 0) return; up = true; buf = buf.subarray(i + 4); res(W); }
      while (buf.length >= 2) { const op = buf[0] & 15; let len = buf[1] & 127, off = 2; if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; } if (buf.length < off + len) break; if (op === 8) { W.closed = true; W.closeCode = len >= 2 ? buf.readUInt16BE(off) : null; } buf = buf.subarray(off + len); }
    });
    s.on('close', () => { W.closed = true; }); s.on('error', () => { W.closed = true; });
  });
}
function wsFrame(text) {
  const p = Buffer.from(text), mask = Buffer.from([1, 2, 3, 4]), head = p.length < 126 ? Buffer.from([0x81, 0x80 | p.length]) : Buffer.from([0x81, 0x80 | 126, p.length >> 8, p.length & 255]);
  const body = Buffer.from(p); for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, body]);
}

// ===========================================================================
// relay: Node only
// ===========================================================================
async function runRelay() {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const R = await startRelay({ ttl: 1 });
  ok(`the relay starts on 127.0.0.1 and prints the URL to open (${R.url})`, /^http:\/\/127\.0\.0\.1:\d+\/wild-world\.html$/.test(R.url), R.out);
  // files
  const status = (raw) => +(raw.match(/^HTTP\/1\.1 (\d+)/) || [])[1];
  const page = await rawGet(R.port, '/wild-world.html'), other = await rawGet(R.port, '/neon-dash.html'), readme = await rawGet(R.port, '/README.md');
  ok(`it serves the repo's files: wild-world.html (${status(page)}) with the WW_RELAY line, another page (${status(other)}) without it`, status(page) === 200 && page.includes('window.WW_RELAY={v:1}') && /<title>Wild World<\/title>/.test(page) && status(other) === 200 && !other.includes('WW_RELAY') && status(readme) === 200, { page: status(page), other: status(other) });
  const bad = ['/../../../../etc/passwd', '/..%2f..%2f..%2fetc%2fpasswd', '/%2e%2e/%2e%2e/%2e%2e/etc/passwd', '/scripts/../../../etc/hosts', '/.git/config', '/.git/HEAD', '/%2egit/config', '/.gitignore', '/.claude/settings.json', '/docs/../.git/HEAD', '/scripts/%2e%2e/.git/HEAD', '/wild-world.html%00.png', '/..\\..\\etc\\passwd'];
  const res = [];
  for (const p of bad) { const r = await rawGet(R.port, p); res.push({ p, s: status(r), leak: /root:|\[core\]|ref: refs|localhost/.test(r.split('\r\n\r\n').slice(1).join('')) }); }
  ok(`path traversal and dotfiles are refused (${res.map((r) => r.s).join(', ')}), and nothing leaks: ${bad.length} raw paths`, res.every((r) => r.s >= 400 && r.s < 500 && !r.leak), res);
  // rooms
  const a = await nodeClient(R); a.put({ t: 'host' }); const room = await a.next('room');
  ok(`HOST gets a room code of 4 pictures (${JSON.stringify(room?.code)}), seat 0`, room && Array.isArray(room.code) && room.code.length === 4 && room.code.every((c) => Number.isInteger(c) && c >= 0 && c < 8) && room.you === 0, room);
  const b = await nodeClient(R); b.put({ t: 'join', code: room.code }); const rb = await b.next('room'), pj = await a.next('peer-join');
  ok(`JOIN with the code: seat 1 (${rb?.you}), and the host is told (${pj?.t})`, rb && rb.you === 1 && rb.peers === 2 && pj, { rb, pj });
  const c = await nodeClient(R); c.put({ t: 'join', code: room.code }); const rc = await c.next();
  ok(`a third player is refused: the room holds 2 (${JSON.stringify(rc)})`, rc && rc.t === 'err' && rc.why === 'full', rc);
  c.put({ t: 'st', x: 99 }); await sleep(150);
  ok(`the refused player's messages reach nobody`, !a.q.some((m) => m.x === 99) && !b.q.some((m) => m.x === 99), { a: a.q, b: b.q });
  const wrong = room.code.map((x) => (x + 1) % 8); c.put({ t: 'join', code: wrong }); const rw = await c.next();
  c.put({ t: 'join', code: [1, 2, 3] }); const rw2 = await c.next();
  ok(`a wrong code is refused (${rw?.why}), and a malformed one (${rw2?.why})`, rw?.why === 'nocode' && rw2?.why === 'nocode', { rw, rw2 });
  const t0 = Date.now(); a.put({ t: 'st', x: 1.5, f: 'horse', extra: [1, 2] }); const got = await b.next('st');
  ok(`a message passes to the other player as sent (${JSON.stringify(got)}, ${Date.now() - t0} ms)`, got && got.x === 1.5 && got.f === 'horse' && JSON.stringify(got.extra) === '[1,2]', got);
  b.put({ t: 'room', code: [0, 0, 0, 0], you: 0 }); b.put({ t: 'peer-left' }); await sleep(150);
  ok(`a player can't fake the server's own messages (room, peer-left)`, !a.q.some((m) => m.t === 'room' || m.t === 'peer-left'), a.q);
  b.send(JSON.stringify({ t: 'st', pad: 'x'.repeat(5000) })); await sleep(300); const left = await a.next('peer-left');
  ok(`a message over the size limit (5 KB) closes that socket (${b.readyState === 3 ? 'closed' : 'open'}), and the host hears they left`, b.readyState === 3 && left, { ready: b.readyState, left });
  // a burst (a second of moves let go at once after a Wi-Fi stall) in ONE write: every frame is fine, so the socket stays
  const raw = await rawWs(R.port); raw.s.write(wsFrame(JSON.stringify({ t: 'join', code: room.code }))); await sleep(200);
  a.q.length = 0;
  raw.s.write(Buffer.concat([...Array.from({ length: 80 }, (_, i) => wsFrame(JSON.stringify({ t: 'st', x: i, y: 0, z: 0, f: 'horse' }))), wsFrame(JSON.stringify({ t: 'meet', id: 'lion' }))]));
  await sleep(500);
  const st1 = a.q.filter((m) => m.t === 'st').length, meet1 = a.q.some((m) => m.t === 'meet');
  ok(`a burst of 80 small frames and a meet in one TCP write: the socket stays open (${!raw.closed}) and all ${st1} moves and the meet arrive`, !raw.closed && st1 === 80 && meet1, { st1, meet1, closed: raw.closed, code: raw.closeCode });
  a.q.length = 0;
  raw.s.write(Buffer.concat([...Array.from({ length: 60 }, (_, i) => wsFrame(JSON.stringify({ t: 'st', x: 100 + i, f: 'horse' }))), wsFrame(JSON.stringify({ t: 'over', id: 1, win: 0 }))]));
  await sleep(500);
  const st2 = a.q.filter((m) => m.t === 'st').length, over2 = a.q.some((m) => m.t === 'over');
  ok(`past the rate limit only moves are dropped (${st1 + st2} of 140 moves passed in the second, at most 90), and a race's end still goes through (${over2})`, st1 + st2 <= 90 && st1 + st2 >= 85 && over2 && !raw.closed, { st1, st2, over2 });
  a.q.length = 0; await sleep(1100);   // a fresh second
  raw.s.write(Buffer.concat(Array.from({ length: 100 }, (_, i) => wsFrame(JSON.stringify({ t: 'meet', id: 'x' + i })))));
  await sleep(400); const ev3 = a.q.filter((m) => m.t === 'meet').length;
  ok(`a flood of 100 other messages in a second: at most 30 pass (${ev3}), so one player can't fill the server's memory through a friend who isn't reading`, ev3 > 0 && ev3 <= 30 && !raw.closed, { ev3 });
  raw.s.destroy(); await a.next('peer-left', 1000);
  const b2 = await nodeClient(R); b2.put({ t: 'join', code: room.code }); const rb2 = await b2.next('room');
  ok(`the same code rejoins into the free seat (${rb2?.you})`, rb2 && rb2.you === 1, rb2);
  // origin: another web page can't open the socket; this page's own origin can
  const key = 'dGhlIHNhbXBsZSBub25jZQ==', up = (origin) => rawGet(R.port, '/ww', `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n${origin ? 'Origin: ' + origin + '\r\n' : ''}`);
  const evil = await up('http://example.com'), mine = await up(`http://127.0.0.1:${R.port}`);
  ok(`an upgrade from another origin is refused (${status(evil)}); from the relay's own page it switches (${status(mine)}, the RFC 6455 accept key)`, status(evil) === 403 && status(mine) === 101 && mine.includes('s3pPLMBiTxaQ9kYGzzhZRbK+xOo='), { evil: evil.slice(0, 80), mine: mine.slice(0, 160) });
  // expiry: a room nobody is in is forgotten after --room-ttl (1 s here)
  a.close(); b2.close(); await sleep(1700);
  const d = await nodeClient(R); d.put({ t: 'join', code: room.code }); const rd = await d.next();
  ok(`a room left empty is forgotten after the TTL (${JSON.stringify(rd)})`, rd && rd.t === 'err' && rd.why === 'nocode', rd);
  // one socket tapping HOST over and over holds one room, not 64 (it can't make the server busy for everyone)
  const h = await nodeClient(R); for (let i = 0; i < 70; i++) h.put({ t: 'host' }); await sleep(300);
  const v = await nodeClient(R); v.put({ t: 'host' }); const rv = await v.next();
  ok(`one socket hosting 70 times doesn't fill the server: another player still gets a room (${rv?.t})`, rv?.t === 'room', rv);
  // a client that just closes its TCP side (FIN, no close frame): its friend hears at once and its slot is freed
  const fa = await nodeClient(R); fa.put({ t: 'host' }); const fr = await fa.next('room');
  if (!fr) { ok('a second host gets a room for the connection-end check', false, fr); for (const w of [c, d, h, v, fa]) try { w.close(); } catch {} await killRelayWait(R); return out; }
  const fin = await new Promise((res) => { const s = net.connect(R.port, '127.0.0.1'); s.on('error', () => {}); s.on('connect', () => s.write(`GET /ww HTTP/1.1\r\nHost: 127.0.0.1:${R.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`)); s.once('data', () => res(s)); });
  const msk = Buffer.from(JSON.stringify({ t: 'join', code: fr.code })), mf = Buffer.concat([Buffer.from([0x81, 0x80 | msk.length, 0, 0, 0, 0]), msk]);
  fin.write(mf); await fa.next('peer-join'); const tf = Date.now(); fin.end(); const fl = await fa.next('peer-left', 3000);
  ok(`a friend whose connection just ends (no close frame) is gone at once (${fl ? Date.now() - tf + ' ms' : 'not heard'})`, fl && Date.now() - tf < 1000, fl);
  // a device on the Wi-Fi trying every code (8^4 = 4096) can't walk into a waiting host's room (wrong codes are limited server-wide)
  const bh = await nodeClient(R); bh.put({ t: 'host' }); const br = await bh.next('room'); const bf = await nodeClient(R);
  for (let i = 0; i < 4096; i++) bf.put({ t: 'join', code: [i >> 9 & 7, i >> 6 & 7, i >> 3 & 7, i & 7] });
  await sleep(1500); const bin = bf.q.some((m) => m.t === 'room');
  ok(`trying all 4096 codes at once doesn't find the waiting room (${bin ? 'got in' : 'kept out'}; ${bf.q.filter((m) => m.why === 'busy').length} answered busy)`, br && !bin, { br, n: bf.q.length });
  for (const w of [c, d, h, v, fa, bh, bf]) try { w.close(); } catch {}
  await killRelayWait(R);
  return out;
}

// ===========================================================================
// together: two Chromes in one room
// ===========================================================================
async function runTogether(CA, CB) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const timed = (name, t, pass = true) => { out.push({ name, pass: !!(t.pass && pass), unjudged: !!(t.unjudged && pass), got: t.pass && pass ? undefined : t }); };
  // #422: a wait here for the other page to get somewhere ends as soon as it has; none of them says how fast it must be, so a busy machine
  // gets 15 s (they were 1.5 to 14). What has a time limit is timed for itself, in the page: the 200 ms checks, and noticing a silent line (12 s, #431)
  for (const C of [CA, CB]) { const until = C.until; C.until = (expr, ms, step) => until(expr, Math.max(ms ?? 0, 15000), step); }
  let R = await startRelay({ ttl: 30 });
  for (const C of [CA, CB]) await C.send('Page.addScriptToEvaluateOnNewDocument', { source: NOTES });
  await CA.open(R.base, 320, 240, false); await CB.open(R.base, 320, 240, false);
  const idA = await setup(CA, 'Max', 1), idB = await setup(CB, 'Sam', 2);
  let a = await CA.ev('window.__ww.net()');
  ok(`on the relay's page two players is available (${a.available}, ${a.state})`, a.available && a.state === 'off', a);
  await CA.ev('window.__ww.host()');
  a = await CA.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n : null; })()');
  ok(`HOST: waiting with a code of 4 pictures (${JSON.stringify(a?.code)})`, a && a.code.length === 4, a);
  const code = a.code;
  const sA0 = await CA.ev('window.__ww.state()'), sB0 = await CB.ev('window.__ww.state()');
  await CB.ev(`window.__ww.join(${JSON.stringify(code)})`);
  const tog = await CB.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000) && await CA.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000);
  let nA = await CA.ev('window.__ww.net()'), nB = await CB.ev('window.__ww.net()');
  ok(`JOIN with the code: together on both (host seat ${nA.you}, joiner seat ${nB.you})`, tog && nA.state === 'together' && nB.state === 'together' && nA.you === 0 && nB.you === 1, { nA, nB });
  await sleep(400);
  let sA = await CA.ev('window.__ww.state()'), sB = await CB.ev('window.__ww.state()');
  ok(`the one who joins starts next to the host (${hd(sA, sB).toFixed(1)} m away; was ${hd(sA0, sB0).toFixed(1)} m), in the same world (seed ${sA.seed ?? 157})`, hd(sA, sB) < 5, { sA, sB });
  let pA = await CA.ev('window.__ww.peer()'), pB = await CB.ev('window.__ww.peer()');
  ok(`each sees the other's face: an icon and a color, nothing else (${JSON.stringify(pB.av)} / ${JSON.stringify(pA.av)})`, JSON.stringify(Object.keys(pA.av).sort()) === '["color","icon"]' && pB.av.icon === 'star' && pA.av.icon === 'rocket', { a: pA.av, b: pB.av });
  ok(`each draws the other's model in the world (${pA.model?.form} at ${pA.model?.x}, ${pB.model?.form})`, pA.model?.inScene && pB.model?.inScene && pA.model.form === 'human' && pB.model.form === 'human', { pA, pB });

  // ---- the position, drawn, within 200 ms (30 moves each way): the time from the move to the other screen placing them there
  await drawing(CA, false); await drawing(CB, false);
  const lat = async (Cm, Cs, label) => {
    const t = await timeMany(MOVES, async (k) => {
      const s = await Cm.ev('window.__ww.state()'), x = s.x + (k % 2 ? -5 : 5), z = s.z + 1.5, at = (p) => `Math.hypot(${p}.x - ${x}, ${p}.z - ${z})`;
      const r = await timeOne(Cm, Cs, `(() => { const t = window.__time.now(); window.__ww.teleport(${x}, ${z}); window.__ww.step(0); return { t }; })()`,
        `const p = window.__ww.peer(); if (!w.came && p.last && ${at('p.last')} < 0.05) w.came = p.last.wall; return p.shown && ${at('p.shown')} < 0.1;`, `${at('m')} < 0.05`);
      await sleep(250); return r;
    });
    timed(`${label}: the other screen draws each move within ${LIMIT} ms (${t.pass ? `drawn after ${t.good.map((r) => r.ms).join(', ')} ms; the message came after ${t.good.map((r) => r.came).join(', ')} ms${t.say}` : t.say})`, t);
  };
  await lat(CA, CB, 'the host moves'); await lat(CB, CA, 'the joiner moves');

  // ---- a change into an animal shows on the other side; different levels at once
  // timed from the right answer that changes them, not from before the spelling
  const change = async (Cm, Cs, form) => {
    let first = null; const see = (f) => `const p = window.__ww.peer(); if (!w.came && p.last && p.last.f === '${f}') w.came = p.formAt; return p.model && p.model.form === '${f}';`;
    const t = await timeMany(1, async () => {
      const r = await timeOne(Cm, Cs, `(() => { const W = window.__ww; W.meet('${form}'); let t = window.__time.now(), mode = null; if (W.requestChange('${form}') === 'gated') { const q = W.prompt(); mode = q.mode; t = window.__time.now(); W.answer(q.word); } return { t, mode, form: W.state().form }; })()`, see(form), `m.f === '${form}'`, true);
      first ||= r.a; return r;
    }, async () => { await inPage(Cm, `return become('human');`); await Cs.until('window.__ww.peer().model.form === "human"', 5000); });
    return { t, mode: first.mode, form: first.form, say: t.pass ? `${tell(t.good[0])}${t.say}` : t.say };
  };
  const rA = await change(CA, CB, 'horse');
  timed(`the host spells at level 1 (${rA.mode}) and changes into a horse (${rA.form}); the other screen shows the horse within ${LIMIT} ms: ${rA.say}`, rA.t, rA.mode === 'tiles' && rA.form === 'horse');
  const rB = await change(CB, CA, 'lion');
  timed(`at the same time the joiner spells at level 2 (${rB.mode}) and changes into a lion; the host sees it within ${LIMIT} ms: ${rB.say}`, rB.t, rB.mode === 'type' && rB.form === 'lion');
  const lv = [await CA.ev('window.__ww.progress()'), await CB.ev('window.__ww.progress()')];
  ok(`each keeps their own profile, level and words (${lv[0].level}: ${Object.keys(lv[0].words).join(',')}; ${lv[1].level}: ${Object.keys(lv[1].words).join(',')})`, lv[0].level === 1 && lv[1].level === 2 && lv[0].who === idA && lv[1].who === idB && lv[0].words.horse && lv[1].words.lion && !lv[0].words.lion && !lv[1].words.horse, lv);
  await inPage(CB, `return become('human');`);

  // ---- the shared book
  await CA.ev(`window.__ww.meet('giraffe')`); await CB.ev(`window.__ww.meet('fish')`);
  const bookB = await CB.until('window.__ww.state().met.includes("giraffe") ? window.__ww.state().met : null'), bookA = await CA.until('window.__ww.state().met.includes("fish") ? window.__ww.state().met : null');
  const savedB = await CB.ev(`JSON.parse(localStorage.getItem('wildworld.book.${idB}')).met`), savedA = await CA.ev(`JSON.parse(localStorage.getItem('wildworld.book.${idA}')).met`);
  ok(`a meet on either adds the animal to both books (the host's giraffe: ${!!bookB}; the joiner's fish: ${!!bookA}), each saved in its own player's book`, bookA && bookB && savedA.includes('giraffe') && savedA.includes('fish') && savedB.includes('giraffe') && savedB.includes('fish'), { savedA, savedB });

  // ---- riding: horse, elephant, rhino (#315), dolphin
  // waits (#422: not fixed sleeps) until C draws its friend at p, as form f
  const catchUp = (C, p, f) => C.until(`(() => { const q = window.__ww.peer(); return q && q.shown && q.last.f === '${f}' && Math.hypot(q.shown.x - ${p.x}, q.shown.z - ${p.z}) < 0.1; })()`);
  const ride = async (form, where) => {
    if (where) { await CA.ev(`window.__ww.teleport(${where.x}, ${where.z}); window.__ww.settle()`); }
    const f = await inPage(CA, `return become('${form}').form;`);
    let s = await CA.ev('window.__ww.state()');
    await CB.ev(`window.__ww.teleport(${s.x + 1.6}, ${s.z + 0.8}); window.__ww.settle(); window.__ww.step(1)`); await catchUp(CB, s, form);
    await CB.ev('window.__ww.step(1)');
    const can = await CB.ev('window.__ww.ride()');
    const m = await CB.ev('window.__ww.mount()'); await CA.until('window.__ww.ride().carrying');
    const rA0 = await CA.ev('window.__ww.ride()'), b0 = await CB.ev('window.__ww.state()');
    // the animal walks (real time, small steps), the rider comes along
    await CA.ev(`window.__ww.face(${form === 'dolphin' ? 'window.__DOLPHIN_YAW' : 0})`);
    for (let k = 0; k < 24; k++) { await CA.ev('window.__ww.input({ y: -1 }); window.__ww.step(4)'); await sleep(35); }
    await CA.ev('window.__ww.input({})'); const sa = await CA.ev('window.__ww.state()'); await catchUp(CB, sa, form); await CB.ev('window.__ww.step(1)');
    const sb = await CB.ev('window.__ww.state()'); await catchUp(CA, sb, 'human'); const seenA = await CA.ev('window.__ww.peer()');
    const seatY = sa.y + window_seat(form);
    const moved = hd(b0, sb), close = hd(sa, sb);
    ok(`${form}: the human can ride (RIDE offered: ${can.can}), mounts (${m}); the ${form}'s screen carries them (${rA0.carrying})`, f === form && can.can && m && rA0.carrying, { f, can, m, rA0 });
    ok(`${form}: the ${form} walks ${moved.toFixed(1)} m and the rider comes along, sitting on its back (${close.toFixed(2)} m from its middle, ${(sb.y - sa.y).toFixed(2)} m up${form === 'dolphin' ? ', head above the sea' : ''}); on the ${form}'s screen too (${hd(seenA.shown, sa).toFixed(2)} m)`,
      moved > 6 && close < 0.8 && Math.abs(sb.y - seatY) < 0.35 + (form === 'dolphin' ? 0.6 : 0) && hd(seenA.shown, sa) < 0.6 && seenA.rd && (form !== 'dolphin' || sb.y + 1.78 > 0.3), { sa, sb, seenA, moved, close });
    const off = await CB.ev('window.__ww.dismount()'); await CA.until('!window.__ww.ride().carrying');
    const sb2 = await CB.ev('window.__ww.state()'), r2 = await CB.ev('window.__ww.ride()'), rA2 = await CA.ev('window.__ww.ride()');
    const safe = form === 'dolphin' ? sb2.y > -1.4 && sb2.y < -1.0 && !sb2.under : Math.abs(sb2.y - sb2.ground) < 0.05 && sb2.grounded;
    ok(`${form}: HOP OFF puts the rider down beside it (${hd(sb2, sa).toFixed(1)} m away, ${form === 'dolphin' ? 'paddling at the top' : 'on the ground'}: y ${sb2.y}), and the ${form} carries no one (${rA2.carrying})`, off && !r2.on && safe && hd(sb2, sa) > 0.8 && hd(sb2, sa) < 4 && !rA2.carrying, { sb2, r2, rA2 });
    return sa;
  };
  const window_seat = (form) => ({ horse: 1.75, elephant: 2.5, dolphin: 0.68, rhino: 1.95 }[form] - 0.92);
  await ride('horse');
  await ride('elephant');
  await ride('rhino');   // #315
  // the dolphin: deep water, 30 m of it ahead
  const sea = await inPage(CA, `const s = S(); for (let r = 40; r < 3000; r += 24) for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
      let deep = true; for (let d = -6; d <= 36 && deep; d += 3) { for (const side of [-4, 0, 4]) if (W.heightAt(x + Math.sin(a) * d + Math.cos(a) * side, z + Math.cos(a) * d - Math.sin(a) * side) > -4) deep = false; }
      if (deep) { window.__DOLPHIN_YAW = a; return { x, z, yaw: a }; } } return null;`);
  if (!ok(`found deep water for the dolphin (${sea ? sea.x.toFixed(0) + ', ' + sea.z.toFixed(0) : 'none'})`, !!sea, sea)) return out;
  await CB.ev(`window.__ww.teleport(${sea.x + 2}, ${sea.z})`);
  await ride('dolphin', sea);
  // a form change drops the rider safely: back on land, the host a horse with a rider, then human
  await CA.ev(`window.__ww.teleport(${sA.x}, ${sA.z}); window.__ww.settle()`); await inPage(CA, `return become('horse');`);
  let s = await CA.ev('window.__ww.state()');
  await CB.ev(`window.__ww.teleport(${s.x + 1.6}, ${s.z + 0.8}); window.__ww.settle()`); await catchUp(CB, s, 'horse'); await CB.ev('window.__ww.step(1)');
  const m2 = await CB.ev('window.__ww.mount()'); await CA.until('window.__ww.ride().carrying');
  await inPage(CA, `return become('human');`);
  const dropped = await CB.until('!window.__ww.ride().on', 1500, 10);
  await CB.ev('window.__ww.step(2)');
  const sb3 = await CB.ev('window.__ww.state()'); s = await CA.ev('window.__ww.state()');
  await CA.until('!window.__ww.ride().carrying'); const carry = await CA.ev('window.__ww.ride().carrying');
  ok(`a form change drops the rider: the horse turns human, the rider is put down beside them on the ground (${hd(sb3, s).toFixed(1)} m away, ${(sb3.y - sb3.ground).toFixed(2)} m off the ground), no one carried`, m2 && dropped && sb3.grounded && Math.abs(sb3.y - sb3.ground) < 0.05 && hd(sb3, s) > 0.8 && hd(sb3, s) < 4 && !carry, { m2, sb3, s });
  const refuse = await CB.ev('window.__ww.mount()');
  ok(`a human can't ride a human (${refuse})`, refuse === false, refuse);

  await drawing(CA, true); await drawing(CB, true);   // the rides above are read from the game's state

  // ---- a race: the host starts it, the joiner wins
  await CA.ev('window.__ww.manual(false)'); await CB.ev('window.__ww.manual(false)');
  await CA.ev('window.__ww.startGame("race")');
  const gB = await CB.until('window.__ww.game() && window.__ww.game().kind === "race" ? window.__ww.game() : null'), gA = await CA.ev('window.__ww.game()');
  ok(`RACE starts on both: the same flag (${gA?.marker?.x}, ${gA?.marker?.z}), ${Math.round(hd(gA.marker, s))} m ahead, a countdown (${gB?.countdown} s) with the flag's light and the chip showing (${gA?.chip} / ${gB?.chip})`,
    gA && gB && gA.marker.x === gB.marker.x && gA.marker.z === gB.marker.z && gB.countdown > 1 && gA.goal && gB.goal && gA.chip && gB.chip && gA.frozen, { gA, gB });
  const frz = await CA.ev(`(() => { const s0 = window.__ww.state(); window.__ww.manual(true); window.__ww.input({ y: -1 }); window.__ww.step(30); window.__ww.input({}); const s1 = window.__ww.state(); window.__ww.manual(false); return Math.hypot(s1.x - s0.x, s1.z - s0.z); })()`);
  ok(`nobody can move during the countdown (moved ${frz.toFixed(2)} m)`, frz < 0.01, frz);
  for (const C of [CA, CB]) await C.until('!window.__ww.game().frozen');   // the countdown
  await CB.ev(`window.__ww.teleport(${gA.marker.x + 1}, ${gA.marker.z})`);
  const rsB = await CB.until('window.__ww.game().result', 2500), rsA = await CA.until('window.__ww.game().result', 2500);
  const gA2 = await CA.ev('window.__ww.game()'), gB2 = await CB.ev('window.__ww.game()');
  ok(`the joiner reaches the flag first: both screens show it ("${gB2.toast}" / "${gA2.toast}"), the flag goes`, rsA && rsB && rsB.win === 1 && rsB.me && !rsA.me && /You win the race/.test(gB2.toast || '') && /Your friend wins the race/.test(gA2.toast || '') && !gA2.goal && !gB2.goal, { gA2, gB2 });
  await CA.shot('two-race-result');

  // ---- tag: the joiner starts it (and is it), tags the host, the host is it when time runs out
  await sleep(500);
  await drawing(CA, false); await drawing(CB, false);   // #422: read from the game's state too, and it runs against the clock
  await CB.ev('window.__ww.startGame("tag", 7)');
  const tA = await CA.until('window.__ww.game() && window.__ww.game().kind === "tag" ? window.__ww.game() : null'), tB = await CB.until('window.__ww.game() && window.__ww.game().kind === "tag" ? window.__ww.game() : null');
  ok(`TAG starts on both from the joiner's pause menu (asked of the host, the referee): the joiner is it (${tB?.meIt}), the host isn't (${tA?.meIt}); chips "${tA?.chip}" / "${tB?.chip}"`, tA && tB && tA.id === tB.id && tB.meIt === true && tA.meIt === false, { tA, tB });
  for (const C of [CA, CB]) await C.until('!window.__ww.game().frozen');
  s = await CA.ev('window.__ww.state()');
  // the joiner's own page moves them away as soon as they aren't it: 2 s later a touch would pass it back, and a busy machine can take
  // longer than that to get from one line of this script to the next
  await CB.ev(`window.__ww.teleport(${s.x + 0.6}, ${s.z}); { const t = setInterval(() => { if (window.__ww.game().meIt) return; clearInterval(t); window.__ww.teleport(${s.x + 25}, ${s.z + 10}); }, 10); } true`);
  const passed = await CA.until('window.__ww.game().meIt === true ? window.__ww.game() : null', 2000), passedB = await CB.until('window.__ww.game().meIt === false ? window.__ww.game() : null', 2000);
  ok(`a touch passes "it": the host is it now (${passed?.meIt}; ${passed?.tags} tag), and the joiner's screen agrees (${passedB?.chip})`, passed && passedB && passed.tags === 1 && passedB.it === 0, { passed, passedB });
  const tr = await CA.until('window.__ww.game().result', 8000), trB = await CB.until('window.__ww.game().result', 3000);
  const tA2 = await CA.ev('window.__ww.game()'), tB2 = await CB.ev('window.__ww.game()');
  ok(`time runs out with the host it: both screens show the joiner won ("${tB2.toast}" / "${tA2.toast}")`, tr && trB && tr.win === 1 && trB.me && !tr.me && /You win at tag/.test(tB2.toast || '') && /Your friend wins at tag/.test(tA2.toast || ''), { tA2, tB2 });
  await drawing(CA, true); await drawing(CB, true);
  await CB.shot('two-tag-result');
  await CA.ev('window.__ww.manual(true)'); await CB.ev('window.__ww.manual(true)');

  // ---- a third player is refused; the two stay together
  const c3 = await nodeClient(R); c3.put({ t: 'join', code }); const r3 = await c3.next(); try { c3.close(); } catch {}
  await sleep(200);
  nA = await CA.ev('window.__ww.net()'); nB = await CB.ev('window.__ww.net()');
  ok(`a third player is refused (${r3?.why}) and the two stay together (${nA.state}, ${nB.state})`, r3?.t === 'err' && r3.why === 'full' && nA.state === 'together' && nB.state === 'together', { r3, nA, nB });

  // ---- privacy: every frame both ways, on both Chromes
  const allFrames = [...CA.frames, ...CB.frames], names = [...NAMES, idA, idB], found = [];
  const okTypes = new Set(['host', 'join', 'leave', 'room', 'peer-join', 'peer-left', 'err', 'hi', 'st', 'meet', 'mount', 'dismount', 'drop', 'game', 'want', 'reach', 'it', 'over', 'bump', 'fell']);
  for (const f of allFrames) { for (const n of names) if (f.data.includes(n)) found.push(n + ' in ' + f.data.slice(0, 120)); let m = null; try { m = JSON.parse(f.data); } catch {} if (!m || !okTypes.has(m.t) || /level|name|words|who/i.test(Object.keys(m).join(' ')) || (m.av && Object.keys(m.av).sort().join() !== 'color,icon')) found.push('odd frame ' + f.data.slice(0, 120)); }
  ok(`nothing about a player goes over the wire but an icon and a color: ${allFrames.length} WebSocket frames read, no name, profile id, level or words`, allFrames.length > 50 && !found.length, found.slice(0, 8));

  // ---- a reload: the joiner leaves (the host is told), the save keeps the shared animals, the same code rejoins
  await CB.reload();
  const left = await CA.until('window.__ww.net().state === "waiting" ? window.__ww.net() : null', 3000);
  const bookAfter = await CB.ev(`(() => { const b = JSON.parse(localStorage.getItem('wildworld.book.${idB}')); return { met: b.met, who: window.__ww.state().who, live: window.__ww.state().met }; })()`);
  ok(`a reload: the host is told their friend left and keeps the code (${left?.state}); the joiner's save, after the reload, still has the host's giraffe (${bookAfter.met.join(',')})`, left && bookAfter.met.includes('giraffe') && bookAfter.live.includes('giraffe') && bookAfter.who === idB, { left, bookAfter });
  await inPage(CB, 'W.start(); W.manual(true); return true;');
  await CB.ev(`window.__ww.join(${JSON.stringify(code)})`);
  const back = await CB.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000) && await CA.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000);
  ok(`the same code joins again: together (${(await CB.ev('window.__ww.net()')).state})`, !!back, await CB.ev('window.__ww.net()'));
  await sleep(300);

  // ---- the line goes silent (the relay frozen with SIGSTOP: the sockets stay open but nothing moves, as when a lid closes or an
  // iPad leaves the Wi-Fi), in the middle of a game of tag: both notice by themselves and keep playing alone, with everything
  await CA.ev('window.__ww.startGame("tag", 60)'); await CB.until('window.__ww.game() && window.__ww.game().kind === "tag" && !window.__ww.game().result', 2000);
  const before = { A: await CA.ev('window.__ww.progress()'), B: await CB.ev('window.__ww.progress()'), mA: (await CA.ev('window.__ww.state()')).met, mB: (await CB.ev('window.__ww.state()')).met };
  await drawing(CA, false); await drawing(CB, false);   // #431: as in the other timings
  const port = R.port, gone = await timeSilence([CA, CB], () => R.proc.kill('SIGSTOP')), [qA, qB] = gone.pages;
  // what a page showed is read by the page itself as it notices (the notice is only up for 5 s); a page that hasn't has only its time to go by
  const showed = (p) => p.gone == null ? 'nothing yet' : `"${p.note}", the game of tag ended: ${p.cancelled}, the friend gone from the world: ${p.alone}`;
  timed(`the line goes silent (relay frozen, sockets still open): both notice by themselves within ${SILENT / 1000} s, with a calm notice: ${gone.say}; the host showed ${showed(qA)}; the joiner showed ${showed(qB)}`,
    gone, gone.pages.every((p) => p.gone == null || (/stopped/.test(p.note || '') && p.cancelled && p.alone)));
  await drawing(CA, true); await drawing(CB, true);
  await killRelayWait(R);   // SIGKILL ends a stopped process too
  await CA.shot('two-dropped');
  for (const [C, label, mine] of [[CA, 'host', before.mA], [CB, 'joiner', before.mB]]) {
    const r = await inPage(C, `const s0 = S(); W.input({ y: -1 }); W.step(60); W.input({}); const s1 = S(); W.meet('cow'); const b = become('cow'); const s2 = S(); W.requestChange('human');
      return { moved: Math.hypot(s1.x - s0.x, s1.z - s0.z), met: s2.met, form: b.form, who: s2.who, prog: W.progress(), saved: JSON.parse(localStorage.getItem('wildworld.book.' + s2.who)).met, overlay: s2.overlay };`);
    const before1 = label === 'host' ? before.A : before.B;
    ok(`${label} alone: walks (${r.moved.toFixed(1)} m), meets a cow and changes into it (${r.form}), same profile (${r.who === before1.who}), every animal kept (${mine.every((m) => r.met.includes(m))}) and saved, every word kept (${Object.keys(before1.words).length} words)`,
      r.moved > 3 && r.form === 'cow' && r.who === before1.who && mine.every((m) => r.met.includes(m)) && r.saved.includes('cow') && Object.keys(before1.words).every((w) => r.prog.words[w]), r);
  }
  // the relay comes back on the same port (the same origin, so the same saves): a reload still has everything
  R = await startRelay({ port, ttl: 30 });
  await CA.reload(); await CB.reload();
  const after = { A: await CA.ev('window.__ww.state()'), B: await CB.ev('window.__ww.state()') };
  ok(`with the relay back, a reload on both still has every animal (${after.A.met.length} and ${after.B.met.length}, the shared giraffe and fish and the cow) and the same player`, after.A.who === idA && after.B.who === idB && ['giraffe', 'fish', 'cow'].every((m) => after.A.met.includes(m) && after.B.met.includes(m)), after);
  await killRelayWait(R);
  return out;
}

// ===========================================================================
// pages: another origin (as on Pages); and the saves to a file and back
// ===========================================================================
async function runPages(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const sb = await serveStatic();
  await C.open(sb, 844, 390, true);
  await setup(C, 'Max', 1);
  await C.ev(`window.__ww.meet('horse'); window.__ww.meet('lion'); window.__ww.manual(false); true`);
  const r0 = C.requests.length, s0 = C.sockets.length;
  await C.tap(420, 150); await sleep(200);
  await C.tapEl('.tp-root [data-tp="pause"]'); await sleep(250);
  await C.tapEl('#pTwoBtn'); await sleep(250);
  let n = await C.ev('window.__ww.net()');
  ok(`on another origin the pause menu still has 2 PLAYERS, and its panel shows HOST and JOIN (${n.page}; available ${n.available})`, n.open && n.page === 'off' && !n.available, n);
  await C.tapEl('#twHost'); await sleep(250);
  let msg = await C.ev('document.getElementById("twMsg").textContent'); n = await C.ev('window.__ww.net()');
  ok(`HOST explains in one line instead of failing: "${msg}"`, msg === 'Two players works at home: ask a parent to start the game server' && n.state === 'off', { msg, n });
  await C.shot('two-pages-why');
  await C.ev('window.__ww.Two.msg = ""; window.__ww.Two.draw()');
  await C.tapEl('#twJoin'); await sleep(250);
  msg = await C.ev('document.getElementById("twMsg").textContent'); n = await C.ev('window.__ww.net()');
  ok(`JOIN explains the same way ("${msg}") and opens no keypad (${n.page})`, msg === 'Two players works at home: ask a parent to start the game server' && n.page === 'off', { msg, n });
  ok(`and the page tried no WebSocket (${C.sockets.length - s0}) and no other request (${C.requests.slice(r0).join(', ') || 'none'}) for it`, C.sockets.length === s0 && C.requests.length === r0, { sockets: C.sockets, requests: C.requests.slice(r0) });
  await C.tapEl('#twX'); await sleep(200);
  // the saves: to a file here, loaded on the relay's page (a different origin, so different storage)
  const file = await C.ev(`JSON.stringify(window.__ww.backup())`);
  const fj = JSON.parse(file);
  ok(`the parent view's save file holds every player (${fj.profiles.map((p) => p.name).join(', ')} and Guest), their books and words`, fj.app === 'wild-world' && fj.profiles.length === 1 && Object.keys(fj.books).length === 2 && fj.books[fj.profiles[0].id].met.includes('lion'), fj);
  await C.ev('window.__ww.openTitle(); window.__ww.openParent(); true');
  const btns = await C.ev(`['pvSave', 'pvLoad'].map((id) => { const e = document.getElementById(id); const r = e && e.getBoundingClientRect(); return e ? { id, w: Math.round(r.width), h: Math.round(r.height), label: e.getAttribute('aria-label') } : null; })`);
  ok(`the parent view has Save to a file and Load from a file (${btns.map((b) => b && b.label).join('; ')}), each at least 44 px`, btns.every((b) => b && b.w >= 44 && b.h >= 44), btns);
  await C.ev('window.__ww.closeOverlay()');
  const R = await startRelay({ ttl: 5 });
  await C.open(R.base, 844, 390, true);
  const before = await C.ev('window.__ww.profiles().map((p) => p.name)');
  const rs = await C.ev(`window.__ww.restore(${JSON.stringify(file)})`);
  let after = await C.ev(`(() => { const W = window.__ww, p = W.profiles().find((q) => q.name === 'Max'); W.profile(p.id); return { names: W.profiles().map((q) => q.name), met: W.state().met, level: p.level }; })()`);
  ok(`the relay's page starts empty (${before.join(', ')}); loading the file brings the player over (${after.names.join(', ')}) with their animals (${after.met.join(', ')}) and level`, before.join() === 'Guest' && rs.ok && rs.added === 1 && after.met.includes('lion') && after.met.includes('horse') && after.level === 1, { rs, after });
  await C.ev(`window.__ww.meet('fish')`);
  const rs2 = await C.ev(`window.__ww.restore(${JSON.stringify(file)})`);
  after = await C.ev(`({ names: window.__ww.profiles().map((q) => q.name), met: window.__ww.state().met })`);
  ok(`loading it again adds to the same player, never doubles them, and loses nothing (${after.names.join(', ')}; ${after.met.join(', ')})`, rs2.ok && rs2.added === 0 && rs2.merged === 1 && after.names.filter((x) => x === 'Max').length === 1 && after.met.includes('fish') && after.met.includes('lion'), { rs2, after });
  const junk = await C.ev(`window.__ww.restore('{"nope":1}')`);
  ok(`a file that isn't a save is refused ("${junk.why}")`, junk.ok === false, junk);
  await C.reload();
  after = await C.ev(`({ names: window.__ww.profiles().map((q) => q.name), met: window.__ww.state().met })`);
  ok(`and a reload keeps it (${after.names.join(', ')}; ${after.met.length} animals)`, after.names.includes('Max') && after.met.includes('lion'), after);
  await killRelayWait(R);
  return out;
}

// ===========================================================================
// touch: a touch-only round on both devices
// ===========================================================================
async function runTouch(CA, CB) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const R = await startRelay({ ttl: 30 });
  await CA.open(R.base, 844, 390, true); await CB.open(R.base, 844, 390, true);
  await setup(CA, 'Max', 1); await setup(CB, 'Sam', 2);
  await CA.ev(`window.__ww.meet('horse'); window.__ww.spelling(false); window.__ww.manual(false); true`); await CB.ev('window.__ww.manual(false); true');
  for (const C of [CA, CB]) { await C.tap(420, 150); await sleep(200); }
  await CA.tapEl('.tp-root [data-tp="pause"]'); await sleep(250); await CA.tapEl('#pTwoBtn'); await sleep(250); await CA.tapEl('#twHost');
  const code = await CA.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  const shown = await CA.ev('[...document.querySelectorAll("#twCode span")].map((s) => +s.dataset.c)');
  ok(`HOST by touch: the panel shows the code as 4 pictures (${JSON.stringify(shown)})`, code && JSON.stringify(shown) === JSON.stringify(code), { code, shown });
  await CA.shot('touch-two-host');
  await CB.tapEl('.tp-root [data-tp="pause"]'); await sleep(250); await CB.tapEl('#pTwoBtn'); await sleep(250); await CB.tapEl('#twJoin'); await sleep(250);
  for (let k = 0; k < 4; k++) { await CB.tapEl(`#twKeys .tw-key[data-c="${shown[k]}"]`); if (k === 2) await CB.shot('touch-two-join'); }
  const tog = await CB.until('window.__ww.net().state === "together"', 4000) && await CA.until('window.__ww.net().state === "together"', 4000);
  ok(`JOIN by touch: tapping the 4 pictures joins (${await CB.ev('window.__ww.net().state')})`, !!tog, await CB.ev('window.__ww.net()'));
  const closed = await CA.until('window.__ww.state().overlay === null', 3000) && await CB.until('window.__ww.state().overlay === null', 3000);
  ok(`both panels close by themselves and play goes on`, !!closed, { a: await CA.ev('window.__ww.state().overlay'), b: await CB.ev('window.__ww.state().overlay') });
  await CA.tapEl('.tp-root [data-tp="change"]'); await sleep(300); await CA.tapEl('#ring .wslot[data-id="horse"]'); await sleep(400);
  const fA = (await CA.ev('window.__ww.state()')).form;
  const seenHorse = await CB.until('(() => { const p = window.__ww.peer(); return p && p.form === "horse"; })()', 2000);
  ok(`the host taps CHANGE and the horse (${fA}); the other screen shows the horse (${!!seenHorse})`, fA === 'horse' && seenHorse, fA);
  let s = await CA.ev('window.__ww.state()');
  await CB.ev(`window.__ww.teleport(${s.x + 1.6}, ${s.z + 0.8}); true`);
  const rideBtn = await CB.until(`(() => { const b = document.querySelector('.tp-root [data-tp="power"]'); return b && getComputedStyle(b).display !== 'none' && b.textContent.trim() === 'RIDE' ? b.textContent.trim() : null; })()`, 2000);
  const nBtns = await CB.ev(`[...document.querySelectorAll('.tp-root .tp-btn:not(.tp-pause)')].filter((e) => getComputedStyle(e).display !== 'none').length`);
  ok(`next to the horse the guy's (powerless) power button is RIDE (${rideBtn}), still ${nBtns} buttons`, rideBtn === 'RIDE' && nBtns <= 4, { rideBtn, nBtns });
  await CB.tapEl('.tp-root [data-tp="power"]'); await sleep(300);
  let rb = await CB.ev('window.__ww.ride()');
  const hop = await CB.ev(`document.querySelector('.tp-root [data-tp="jump"]').textContent.trim()`);
  ok(`a tap on RIDE: riding (${rb.on}); JUMP is now ${hop}`, rb.on && hop === 'HOP OFF', { rb, hop });
  // the host walks with the stick for a second; the rider comes along
  const b0 = await CB.ev('window.__ww.state()');
  await CA.touch('touchStart', [[110, 300, 2]]); await sleep(60);
  for (let k = 1; k <= 6; k++) { await CA.touch('touchMove', [[110, 300 - k * 10, 2]]); await sleep(30); }
  await sleep(1300); await CA.touch('touchEnd', []); await sleep(400);
  const sa = await CA.ev('window.__ww.state()'), sb = await CB.ev('window.__ww.state()');
  ok(`the host walks the horse with the stick (${hd(s, sa).toFixed(1)} m) and the rider comes along (${hd(b0, sb).toFixed(1)} m; ${hd(sa, sb).toFixed(2)} m from its middle)`, hd(s, sa) > 4 && hd(b0, sb) > 4 && hd(sa, sb) < 0.9, { s, sa, b0, sb });
  await CB.shot('touch-two-ride');
  await CB.tapEl('.tp-root [data-tp="jump"]'); await sleep(350);
  rb = await CB.ev('window.__ww.ride()'); const sb2 = await CB.ev('window.__ww.state()');
  ok(`a tap on HOP OFF: down beside the horse (${rb.on ? 'still riding' : 'off'}, ${hd(sa, sb2).toFixed(1)} m away, on the ground: ${sb2.grounded})`, !rb.on && sb2.grounded && hd(sa, sb2) > 0.8 && hd(sa, sb2) < 4, { rb, sb2 });
  // the server is stopped outright (its sockets close): both notice at once, and touch play goes on
  const t0 = Date.now(); await killRelayWait(R);
  const dA = await CA.until('window.__ww.net().state === "dropped"', 3000, 20), dB = await CB.until('window.__ww.net().state === "dropped"', 3000, 20), ms = Date.now() - t0;
  const s0 = await CA.ev('window.__ww.state()');
  await CA.touch('touchStart', [[110, 300, 2]]); await sleep(60); for (let k = 1; k <= 6; k++) { await CA.touch('touchMove', [[110, 300 - k * 10, 2]]); await sleep(30); } await sleep(700); await CA.touch('touchEnd', []); await sleep(200);
  const s1 = await CA.ev('window.__ww.state()');
  ok(`the server stopped outright: both notice within ${ms} ms (${dA}, ${dB}), and the stick still walks the horse (${hd(s0, s1).toFixed(1)} m)`, dA && dB && ms < 3000 && hd(s0, s1) > 2, { ms, s0, s1 });
  return out;
}

// ===========================================================================
// books (Dad's (y)): while together each can change into their own animals plus the friend's; an animal met together goes
// into both saved books for good; the friend's older animals are lent, never saved; after a leave or a drop each is back to
// their own book, and a player who is a lent animal right then turns back into the guy
// ===========================================================================
async function runBooks(CA, CB) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  let R = await startRelay({ ttl: 30 });
  await CA.open(R.base, 320, 240, false); await CB.open(R.base, 320, 240, false);
  const idA = await setup(CA, 'Max', 1), idB = await setup(CB, 'Sam', 2);
  await CA.ev(`window.__ww.meet('lion'); window.__ww.meet('cow'); true`); await CB.ev(`window.__ww.meet('fish'); true`);
  const saved = (C, id) => C.ev(`(JSON.parse(localStorage.getItem('wildworld.book.${id}')) || { met: [] })`);
  const pair = async (C1, C2) => {
    await C1.ev('window.__ww.host()'); const code = await C1.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
    await C2.ev(`window.__ww.join(${JSON.stringify(code)})`);
    return await C2.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000) && await C1.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000) ? code : null;
  };
  const code = await pair(CA, CB); await sleep(300);
  let bA = await CA.ev('window.__ww.book()'), bB = await CB.ev('window.__ww.book()');
  ok(`together, each can change into their own animals plus the friend's: the host ${bA.canUse.join(',')} (lent: ${bA.lent.join(',')}), the joiner ${bB.canUse.join(',')} (lent: ${bB.lent.join(',')})`,
    code && bA.canUse.includes('fish') && bA.lent.join() === 'fish' && !bA.own.includes('fish') && ['lion', 'cow'].every((x) => bB.canUse.includes(x) && bB.lent.includes(x) && !bB.own.includes(x)), { bA, bB });
  // the wheel shows the lent fish open, and changing into it asks its name (spelling at the host's own level)
  const wheel = await CA.ev(`(() => { window.__ww.openWheel(); const s = document.querySelector('#ring .wslot[data-id="fish"]'); const r = { locked: s.classList.contains('locked'), lent: s.classList.contains('lent') }; window.__ww.closeOverlay(); return r; })()`);
  const ch = await inPage(CA, `const g = W.requestChange('fish'); const q = W.prompt(); W.answer(q.word); return { g, word: q.word, mode: q.mode, form: S().form };`);
  let sA = await saved(CA, idA);
  ok(`the host's wheel shows the friend's fish open (locked ${wheel.locked}, marked lent ${wheel.lent}); changing into it asks its name at the host's level (${ch.word}, ${ch.mode}) and changes them (${ch.form})`, !wheel.locked && wheel.lent && ch.g === 'gated' && ch.word === 'fish' && ch.mode === 'tiles' && ch.form === 'fish', { wheel, ch });
  ok(`the lent fish is never saved in the host's book: not met (${sA.met.join(',')}), not the form to come back as (${sA.form}), not changed-into (${(sA.changed || []).join(',')})`, !sA.met.includes('fish') && sA.form === 'human' && !(sA.changed || []).includes('fish'), sA);
  let sB = await saved(CB, idB);
  ok(`and the host's lion and cow are not saved in the joiner's book (${sB.met.join(',')})`, !sB.met.includes('lion') && !sB.met.includes('cow'), sB);
  // met together: in both saved books for good
  await CB.ev(`window.__ww.meet('eagle')`); await CA.until('window.__ww.state().met.includes("eagle")', 2000);
  sA = await saved(CA, idA); sB = await saved(CB, idB);
  ok(`an animal met while together (the joiner's eagle) is saved in both books (${sA.met.includes('eagle')}, ${sB.met.includes('eagle')})`, sA.met.includes('eagle') && sB.met.includes('eagle'), { sA, sB });
  // a leave, with the host a lent fish right then: back to the guy, back to their own book; the joiner too
  await CA.ev('window.__ww.leave()');
  await CB.until('window.__ww.net().state === "waiting"', 3000);
  const afA = await CA.ev('({ s: window.__ww.state(), b: window.__ww.book(), toast: document.getElementById("toastText").textContent })'), afB = await CB.ev('window.__ww.book()');
  sA = await saved(CA, idA); sB = await saved(CB, idB);
  ok(`after a leave the host, who was the lent fish, is the guy again ("${afA.toast}"); each is back to their own book: the host ${afA.b.canUse.join(',')}, the joiner ${afB.canUse.join(',')}`,
    afA.s.form === 'human' && !afA.b.canUse.includes('fish') && afA.b.lent.length === 0 && ['lion', 'cow', 'eagle'].every((x) => afA.b.canUse.includes(x)) && afB.lent.length === 0 && !afB.canUse.includes('lion') && !afB.canUse.includes('cow') && ['fish', 'eagle'].every((x) => afB.canUse.includes(x)), { afA, afB });
  ok(`and the saved books are each player's own finds plus the eagle met together, nothing borrowed, nothing lost (${sA.met.join(',')} / ${sB.met.join(',')})`, sA.met.sort().join() === 'cow,eagle,lion' && sB.met.sort().join() === 'eagle,fish', { sA, sB });
  const refuse = await CA.ev(`window.__ww.requestChange('fish')`);
  ok(`alone again, the host can't change into the fish (${refuse})`, refuse === false, refuse);
  // rejoin with the same code: lent again; the joiner becomes the lent lion; then the relay is killed (a drop)
  await CA.ev(`window.__ww.join(${JSON.stringify(code)})`);
  await CA.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000); await CB.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000); await sleep(300);
  bB = await CB.ev('window.__ww.book()');
  const lion = await inPage(CB, `const g = W.requestChange('lion'); if (g === 'gated') W.answer(W.prompt().word); return S().form;`);
  ok(`the same code rejoins and the friend's animals are lent again (${bB.lent.join(',')}); the joiner changes into the lent lion (${lion})`, bB.lent.includes('lion') && lion === 'lion', { bB, lion });
  await killRelayWait(R);
  await CB.until('window.__ww.net().state === "dropped"', 3000); await CA.until('window.__ww.net().state === "dropped"', 3000);
  const dB = await CB.ev('({ s: window.__ww.state(), b: window.__ww.book(), toast: document.getElementById("toastText").textContent })'), dA = await CA.ev('window.__ww.book()');
  sA = await saved(CA, idA); sB = await saved(CB, idB);
  ok(`after a drop the joiner, who was the lent lion, is the guy again ("${dB.toast}"), and both are back to their own books (${dB.b.canUse.join(',')} / ${dA.canUse.join(',')}); the saved books are unchanged (${sB.met.join(',')} / ${sA.met.join(',')})`,
    dB.s.form === 'human' && dB.b.lent.length === 0 && dA.lent.length === 0 && !dB.b.canUse.includes('lion') && !dA.canUse.includes('fish') && sB.met.sort().join() === 'eagle,fish' && sA.met.sort().join() === 'cow,eagle,lion' && sB.form === 'human', { dB, dA, sA, sB });
  // the lent change leaves no trace: when the joiner later meets a lion on their own, it isn't saved as changed-into, and the
  // first change into their own lion still asks its name
  await CB.ev(`window.__ww.meet('lion'); true`); sB = await saved(CB, idB);
  const own = await inPage(CB, `const g = W.requestChange('lion'); const q = W.prompt(); return { g, kind: q && q.kind };`);
  ok(`alone, the joiner meets a lion: not saved as changed-into (${(sB.changed || []).join(',')}), and changing into it asks its name (${own.kind})`, !(sB.changed || []).includes('lion') && own.g === 'gated' && own.kind === 'name', { sB, own });
  return out;
}

// ===========================================================================
// w4 (#166): the new animals and places over the relay
async function runW4(CA, CB) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const R = await startRelay({ ttl: 30 });
  await CA.open(R.base, 480, 360, false); await CB.open(R.base, 480, 360, false);
  const idA = await setup(CA, 'Max', 1), idB = await setup(CB, 'Sam', 2);
  await CA.ev(`['octopus', 'snake', 'camel', 'crab'].forEach((a) => window.__ww.meet(a)); true`); await CB.ev(`['polarbear', 'worm'].forEach((a) => window.__ww.meet(a)); true`);
  const pair = async () => {
    await CA.ev('window.__ww.host()'); const code = await CA.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
    await CB.ev(`window.__ww.join(${JSON.stringify(code)})`);
    return await CB.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000) && await CA.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 4000) ? code : null;
  };
  const code = await pair(); await sleep(300);
  let bA = await CA.ev('window.__ww.book()'), bB = await CB.ev('window.__ww.book()');
  ok(`together, each one's new animals are lent to the friend: the host gets ${bA.lent.join(',')}, the joiner ${bB.lent.join(',')}`, code && bA.lent.sort().join() === 'polarbear,worm' && bB.lent.sort().join() === 'camel,crab,octopus,snake', { bA, bB });
  await CB.ev(`window.__ww.meet('penguin')`); await CA.until('window.__ww.state().met.includes("penguin")', 2000);
  const sv = (C, id) => C.ev(`(JSON.parse(localStorage.getItem('wildworld.book.${id}')) || { met: [] }).met`);
  const svA = await sv(CA, idA), svB = await sv(CB, idB);
  ok(`a penguin met by the joiner is in both saved books (${svA.includes('penguin')}, ${svB.includes('penguin')}); the borrowed ones aren't (${svA.includes('polarbear')}, ${svB.includes('octopus')})`, svA.includes('penguin') && svB.includes('penguin') && !svA.includes('polarbear') && !svB.includes('octopus'), { svA, svB });
  const lent = await inPage(CB, `const g = W.requestChange('octopus'), q = W.prompt(); W.answer(q.word); const r = { form: S().form, mode: q.mode }; const b = JSON.parse(localStorage.getItem('wildworld.book.${idB}')); W.requestChange('human'); return { ...r, g, saved: b.met.includes('octopus') || (b.changed || []).includes('octopus') };`);
  ok(`the joiner changes into the borrowed octopus (${lent.form}, spelled at level 2: ${lent.mode}), and it isn't saved as theirs (${lent.saved})`, lent.form === 'octopus' && lent.mode === 'type' && !lent.saved, lent);
  // the friend side by side: the host 6 m in front of the joiner's camera
  const near = async () => { await inPage(CB, `W.look(0, 0.3); W.step(1); return true;`); const s = await CB.ev('window.__ww.state()'); await CA.ev(`(() => { window.__ww.teleport(${s.x} + Math.sin(${s.camYaw}) * 6, ${s.z} + Math.cos(${s.camYaw}) * 6); window.__ww.step(1); return true; })()`); await sleep(200); };
  const seen = () => CB.ev('(() => { const p = window.__ww.peer(); return { form: p.form, visible: p.model?.visible, tag: p.tagOn, arrow: p.arrowOn, hidden: !!(p.mark && p.mark.hidden) }; })()');
  // the octopus's ink
  await inPage(CA, `return become('octopus');`); await near();
  const before = await CB.until('(() => { const p = window.__ww.peer(); return p && p.form === "octopus" && p.model?.visible && (p.tagOn || p.arrowOn) ? p : null; })()', 2000);
  await inPage(CA, `W.input({ powerP: true }); W.step(1); W.input({}); W.step(2); return S().look;`);
  const inked = await CB.until('(() => { const p = window.__ww.peer(); return p && p.model && !p.model.visible && !p.tagOn && !p.arrowOn ? p : null; })()', 2000);
  ok(`the octopus's ink: the friend sees it (${!!before}), then not at all: no model, no face, no arrow (${!!inked})`, before && inked, { before, inked: await seen() });
  await inPage(CA, `W.step(400); return S().ink;`);   // (and its 6 s rest)
  const back = await CB.until('(() => { const p = window.__ww.peer(); return p && p.model?.visible && (p.tagOn || p.arrowOn) ? p : null; })()', 2000);
  ok(`when the ink clears the friend sees it again (${!!back})`, !!back, await seen());
  // in tag
  await CA.ev('window.__ww.startGame("tag", 30)'); await CB.until('window.__ww.game() && window.__ww.game().kind === "tag"', 2000);
  await CA.until('window.__ww.game() && !window.__ww.game().frozen', 5000);   // the countdown (real time) holds every move and power
  await inPage(CA, `W.input({ powerP: true }); W.step(1); W.input({}); W.step(2); return true;`);
  const tagInk = await CB.until('(() => { const p = window.__ww.peer(), g = window.__ww.game(); return g && g.kind === "tag" && !g.result && p.model && !p.model.visible && !p.tagOn && !p.arrowOn ? { g, p } : null; })()', 2000);
  ok(`in tag, the inked octopus can't be seen by the friend who is chasing (${!!tagInk}: tag ${tagInk?.g.chip ?? ''})`, !!tagInk, await seen());
  await inPage(CA, `W.step(400); return true;`);
  // the snake's slither: model there, but no face or arrow
  await inPage(CA, `return become('snake');`); await near();
  await inPage(CA, `W.input({ powerP: true }); W.step(1); W.input({}); W.step(2); return S().look;`);
  const quiet = await CB.until('(() => { const p = window.__ww.peer(); return p && p.form === "snake" && p.model?.visible && !p.tagOn && !p.arrowOn && p.mark?.hidden ? p : null; })()', 2000);
  ok(`the snake's slither: the friend still sees the snake (${quiet?.model?.visible}) but no face and no arrow (${quiet ? !quiet.tagOn && !quiet.arrowOn : null})`, !!quiet, await seen());
  await inPage(CA, `W.step(500); return true;`);
  const loud = await CB.until('(() => { const p = window.__ww.peer(); return p && (p.tagOn || p.arrowOn) ? p : null; })()', 2000);
  ok(`after the slither, its face is back (${!!loud})`, !!loud, await seen());
  // the camel can't be ridden (riders stay horse, elephant and dolphin: Dad's (x))
  await inPage(CA, `return become('camel');`);
  const s = await CB.ev('window.__ww.state()'); await CA.ev(`(() => { window.__ww.teleport(${s.x} + 2.2, ${s.z}); window.__ww.step(1); return true; })()`); await sleep(300); await inPage(CB, 'W.step(1); return true;');
  const ride = await CB.ev('({ r: window.__ww.ride(), m: window.__ww.mount(), form: window.__ww.peer().form })');
  ok(`a camel can't be ridden: next to it the joiner gets no RIDE (${ride.r.can}) and mounting does nothing (${ride.m})`, ride.form === 'camel' && ride.r.can === false && ride.m === false, ride);
  const fr0 = CA.frames.length;   // #319: from here on only the host knocks props over, so it should get no 'fell' back
  // #315: a friend rides the rhino through a ram: a lane 6 m long (+x) straight at a small rock or tree, nothing else solid in it
  const lane = await inPage(CA, `become('human'); const s0 = S(), COLS = (q) => q.col > 0 && !q.fallen;
    for (let r = 0; r < 1500; r += 40) for (let k = 0, n = Math.max(1, Math.floor(r / 20)); k < n; k++) {
      const a = k / n * Math.PI * 2; W.teleport(s0.x + Math.cos(a) * r, s0.z + Math.sin(a) * r); W.settle();
      for (const p of W.propsNear(30).filter((q) => q.knock && !q.big && !q.fallen && q.col > 0 && q.t !== 'drift')) { const sx = p.x - 6, sz = p.z; let dry = true;
        for (let d = -3; d <= 16 && dry; d += 1) for (const dz of [-3, 0, 3]) if (W.heightAt(sx + d, sz + dz) < 0.8 || W.inRock(sx + d, sz + dz, 1)) dry = false;
        if (!dry) continue; W.teleport(sx, sz); W.settle();
        if (!W.propsNear(26).some((q) => COLS(q) && !(q.x === p.x && q.z === p.z) && q.x > sx - 4 && q.x < p.x + 12 && Math.abs(q.z - sz) < q.col + 3.5)) return { x: sx, z: sz, px: p.x, pz: p.z, t: p.t }; } }
    return null;`);
  if (ok(`found a lane at a small rock or tree for the rhino (${lane ? lane.t : 'none'})`, !!lane, lane)) {
    await CA.ev(`window.__ww.teleport(${lane.x}, ${lane.z}); window.__ww.settle()`); await inPage(CA, `become('rhino'); W.face(Math.PI / 2); W.step(2); return true;`);
    await CB.ev(`window.__ww.teleport(${lane.x - 1.4}, ${lane.z + 0.8}); window.__ww.settle(); window.__ww.step(1)`); await sleep(350); await CB.ev('window.__ww.step(1)');
    const can = await CB.ev('window.__ww.ride()'), m = await CB.ev('window.__ww.mount()'); await sleep(300);
    await CA.ev('window.__ww.face(Math.PI / 2); window.__ww.input({ y: -1, powerP: true }); window.__ww.step(1)');
    const seated = [];
    for (let k = 0; k < 30; k++) { await CA.ev('window.__ww.input({ y: -1 }); window.__ww.step(2)'); await sleep(35); if (k % 3 === 2) { const a = await CA.ev('window.__ww.state()'), b = await CB.ev('window.__ww.state()'), on = await CB.ev('window.__ww.ride().on'); seated.push({ on, d: +hd(a, b).toFixed(2), x: +(a.x - lane.px).toFixed(1) }); } }
    await CA.ev('window.__ww.input({})'); await sleep(350); await CB.ev('window.__ww.step(1)');
    const sa = await CA.ev('window.__ww.state()'), sb = await CB.ev('window.__ww.state()'), on = await CB.ev('window.__ww.ride().on'), carry = await CA.ev('window.__ww.ride().carrying');
    const fell = await CA.ev(`window.__ww.propsNear(40).find((q) => q.x === ${lane.px} && q.z === ${lane.pz}).fallen`);
    ok(`the rhino can be ridden (RIDE offered: ${can.can}, mounted: ${m}); charging with the friend on its back it rams the ${lane.t} over (${fell}, ${sa.rams} ram) and runs ${(sa.x - lane.px).toFixed(1)} m past it`,
      can.can && m && fell && sa.rams >= 1 && sa.lastRam?.t === lane.t && sa.x - lane.px > 3, { can, m, fell, sa });
    ok(`the rider stays on through the ram: still riding (${on}, carried: ${carry}), sitting on its back (${hd(sa, sb).toFixed(2)} m from its middle, ${(sb.y - sa.y).toFixed(2)} m up), on all the way (${seated.map((q) => q.on ? q.x : 'off').join(' ')})`,
      on && carry && seated.length && seated.every((q) => q.on) && hd(sa, sb) < 0.8 && Math.abs(sb.y - sa.y - (1.95 - 0.92)) < 0.35, { on, carry, seated, sa, sb });
    // #319: the rammed prop falls on the rider's page too, not just on the rhino's
    const fellB = await CB.until(`(() => { const q = window.__ww.propsNear(60).find((q) => q.x === ${lane.px} && q.z === ${lane.pz}); return q && q.fallen ? { q, f: (window.__ww.fells?.() || { in: 0 }) } : null; })()`, 2000);
    ok(`#319: the ${lane.t} the rhino rammed is down on the rider's page too (${!!fellB}, ${fellB?.f.in} knocked over from the friend), not just on the rhino's (${fell})`, fell && !!fellB && fellB.f.in >= 1, { fell, fellB });
    await CB.ev('window.__ww.dismount()'); await sleep(200);
    // #315, Daniel's pick (A, 2026-12-08): the charge bumps the friend too. Never the rider on its back (not once in that ride); a
    // friend on foot in its way is bumped off to the side in a little hop, and the rhino runs on
    const nRide = await CB.ev('window.__ww.bumps().n');
    await inPage(CA, `become('human'); W.teleport(${lane.x}, ${lane.z}); W.settle(); become('rhino'); W.face(Math.PI / 2); W.step(2); return true;`);
    await CB.ev(`window.__ww.teleport(${lane.x + 3}, ${lane.z + 0.3}); window.__ww.settle(); window.__ww.step(1)`); await sleep(350); await CA.ev('window.__ww.step(1)'); await CB.ev('window.__ww.step(1)');
    const fb0 = await CB.ev('window.__ww.state()'), rams0 = (await CA.ev('window.__ww.state()')).rams;
    await CA.ev('window.__ww.face(Math.PI / 2); window.__ww.input({ y: -1, powerP: true }); window.__ww.step(1)');
    for (let k = 0; k < 24; k++) { await CA.ev('window.__ww.input({ y: -1 }); window.__ww.step(2)'); await sleep(35); await CB.ev('window.__ww.step(1)'); }
    await CA.ev('window.__ww.input({})'); await sleep(200); await CB.ev('window.__ww.step(40)');
    const fb = await CB.ev('window.__ww.bumps()'), fs1 = await CB.ev('window.__ww.state()'), ca = await CA.ev('window.__ww.state()');
    ok(`the charge bumps the friend: never the rider on its back (${nRide} bumps in that ride); a friend on foot in its way is bumped ${fb.n} time${fb.n === 1 ? '' : 's'} off to the side (${hd(fs1, fb0).toFixed(2)} m, ${(fs1.z - fb0.z).toFixed(2)} m sideways) and lands (${fs1.grounded}); the rhino runs on ${(ca.x - fb0.x).toFixed(1)} m past them (${ca.rams - rams0} rams)`,
      nRide === 0 && fb.n >= 1 && fb.n <= 2 && hd(fs1, fb0) > 1.2 && Math.abs(fs1.z - fb0.z) > 0.8 && fs1.grounded && ca.x - fb0.x > 2 && ca.rams > rams0, { nRide, fb, fb0, fs1, ca });
    // #319: a bear's Smash and an elephant's Stomp: everything they knock over is down on the friend's page too (the stomp knocks
    // over many at once). The friend stands near; each compares the props within 14 m of the smash on both pages
    const downs = (C, x, z) => C.ev(`window.__ww.propsNear(80).filter((q) => q.knock && Math.hypot(q.x - ${x}, q.z - ${z}) < 14).map((q) => [q.x, q.z, q.fallen])`);
    for (const [form, pick, need] of [['bear', '!q.big && q.t !== "drift" && q.t !== "fence"', 1], ['elephant', 'q.t !== "drift"', 8]]) {
      const at = await inPage(CA, `become('human'); const s0 = S();
        for (let r = 0; r < 1500; r += 40) for (let k = 0, n = Math.max(1, Math.floor(r / 20)); k < n; k++) {
          const a = k / n * Math.PI * 2; W.teleport(s0.x + Math.cos(a) * r, s0.z + Math.sin(a) * r); W.settle();
          const all = W.propsNear(40).filter((q) => q.knock && !q.fallen && ${pick});
          const p = all.find((q) => Math.hypot(q.x - S().x, q.z - S().z) < 30 && W.heightAt(q.x - 2.5, q.z) > 0.8 && !W.inRock(q.x - 2.5, q.z, 1) && all.filter((o) => Math.hypot(o.x - q.x + 2.5, o.z - q.z) < 9).length >= ${need});
          if (p) { W.teleport(p.x - 2.5, p.z); W.settle(); become('${form}'); W.face(Math.PI / 2); W.step(2); return { x: S().x, z: S().z, px: p.x, pz: p.z, t: p.t }; } }
        return null;`);
      if (!ok(`#319: found a spot for the ${form} by a ${at?.t}`, !!at, at)) continue;
      await CB.ev(`window.__ww.teleport(${at.x - 4}, ${at.z + 4}); window.__ww.settle(); window.__ww.step(1)`); await sleep(300);
      const in0 = (await CB.ev('(window.__ww.fells?.() || { in: 0 })')).in, b0 = await downs(CB, at.x, at.z);
      const sm = await CA.ev('window.__ww.power()'); await CA.ev('window.__ww.step(1)'); await sleep(150); await CA.ev('window.__ww.step(1)');
      const a1 = await downs(CA, at.x, at.z), want = a1.filter((q) => q[2]).length;
      const b1 = await CB.until(`(() => { const d = ${JSON.stringify(a1.filter((q) => q[2]).map((q) => [q[0], q[1]]))}; const b = window.__ww.propsNear(80).filter((q) => q.knock && Math.hypot(q.x - ${at.x}, q.z - ${at.z}) < 14);
        return d.every(([x, z]) => b.some((q) => q.x === x && q.z === z && q.fallen)) ? b.map((q) => [q.x, q.z, q.fallen]) : null; })()`, 2000) || await downs(CB, at.x, at.z);
      const same = a1.length === b1.length && a1.every((q) => b1.some((o) => o[0] === q[0] && o[1] === q[1] && o[2] === q[2]));
      const f = await CB.ev('(window.__ww.fells?.() || { in: 0 })');
      ok(`#319: the ${form}'s power knocks over ${sm?.count} at once (${want} down near it on its page); on the friend's page the same ${b1.filter((q) => q[2]).length} are down and the rest still up (${same}; ${b0.filter((q) => q[2]).length} were down before; ${f.in - in0} knocked over from the friend)`,
        sm?.count >= 1 && want >= 1 && same && f.in - in0 >= sm.count && b0.filter((q) => q[2]).length < want, { sm, a1, b0, b1, f, in0 });
    }
    // #319: a fence the charging rhino knocks flat is flat on the friend's page too (fences aren't a smash's, so they're named apart)
    const fen = await inPage(CA, `become('human'); const s0 = S();
      for (let r = 0; r < 3000; r += 40) for (let k = 0, n = Math.max(1, Math.floor(r / 20)); k < n; k++) {
        const a = k / n * Math.PI * 2; W.teleport(s0.x + Math.cos(a) * r, s0.z + Math.sin(a) * r); W.settle();
        for (const f of W.propsNear(30).filter((q) => q.t === 'fence' && !q.fallen)) { const c = Math.cos(f.ry), s = Math.sin(f.ry), bx = f.x - s * 6, bz = f.z - c * 6; let dry = true;
          for (let d = -1; d <= 10 && dry; d++) for (const w of [-2, 0, 2]) { const x = bx + s * d + c * w, z = bz + c * d - s * w; if (W.heightAt(x, z) < 0.8 || W.inRock(x, z, 1)) dry = false; }
          if (!dry) continue; W.teleport(bx, bz); W.settle();
          if (W.propsNear(20).some((q) => q.col > 0 && !q.fallen && Math.abs((q.x - bx) * c - (q.z - bz) * s) < q.col + 2.5 && (q.x - bx) * s + (q.z - bz) * c > -2 && (q.x - bx) * s + (q.z - bz) * c < 11)) continue;
          return { x: bx, z: bz, fx: f.x, fz: f.z, yaw: Math.atan2(s, c), c, s }; } }
      return null;`);
    if (ok(`#319: found a fence with a clear run at it for the rhino`, !!fen, fen)) {
      await inPage(CA, `become('rhino'); W.face(${fen.yaw}); W.step(2); return true;`);
      await CB.ev(`window.__ww.teleport(${fen.x + fen.c * 4}, ${fen.z - fen.s * 4}); window.__ww.settle(); window.__ww.step(1)`); await sleep(300);
      const r0 = (await CA.ev('window.__ww.state()')).rams;
      await CA.ev(`window.__ww.face(${fen.yaw}); window.__ww.input({ y: -1, powerP: true }); window.__ww.step(1)`);
      for (let k = 0; k < 35; k++) { await CA.ev('window.__ww.input({ y: -1 }); window.__ww.step(2)'); await sleep(20); }
      await CA.ev('window.__ww.input({})'); await sleep(200); await CA.ev('window.__ww.step(1)');
      const fa = await CA.ev(`(() => { const q = window.__ww.propsNear(80).find((q) => q.x === ${fen.fx} && q.z === ${fen.fz}); return { fallen: q && q.fallen, last: window.__ww.state().lastRam, rams: window.__ww.state().rams }; })()`);
      const fbn = await CB.until(`(() => { const q = window.__ww.propsNear(80).find((q) => q.x === ${fen.fx} && q.z === ${fen.fz}); return q && q.fallen ? q : null; })()`, 2000);
      ok(`#319: the charging rhino knocks a fence flat (${fa.fallen}, ${fa.last?.what}, ${fa.rams - r0} rams) and it's flat on the friend's page too (${!!fbn})`, fa.fallen && fa.last?.what === 'fence' && !!fbn, { fen, fa, fbn });
    }
    // #319: a fall that came from the friend isn't sent back: after the ram, the smash, the stomp and the fence, the host got no 'fell'
    const echo = CA.frames.slice(fr0).filter((f) => f.dir === 'got' && /"t":"fell"/.test(f.data)), sentF = CA.frames.slice(fr0).filter((f) => f.dir === 'sent' && /"t":"fell"/.test(f.data)).length;
    ok(`#319: the friend sends none of those falls back: the host sent ${sentF} 'fell' messages and got ${echo.length}`, sentF >= 3 && echo.length === 0, echo.slice(0, 3).map((f) => f.data.slice(0, 200)));
    await inPage(CA, `return become('human');`);
  }
  // a race's flag never lands inside a cave's hill: the host 40 m out from a cave's door, facing in (60 m ahead is deep in the hill)
  const flag = await inPage(CA, `become('human'); const c = W.nearestCave(); const o = c.at(40); W.teleport(o.x, o.z); W.look(c.inYaw, 0.3); W.step(1); W.startGame('race', 30); const g = W.game();
    const straight = c.at(-20); return { m: g.marker, rock: W.inRock(g.marker.x, g.marker.z, 1), straightRock: W.inRock(straight.x, straight.z, 1) };`);
  ok(`a race's flag never lands inside a cave's hill (60 m ahead was rock: ${flag.straightRock}; the flag is in rock: ${flag.rock})`, flag.m && flag.straightRock && !flag.rock, flag);
  // a page from before W4 (it sends no world version) is a different world, even with the same seed
  await CA.ev('window.__ww.leave()'); await CB.ev('window.__ww.leave()'); await sleep(200);
  await CA.ev('window.__ww.host()'); const code2 = await CA.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  const f = await nodeClient(R); f.put({ t: 'join', code: code2 }); await f.next('room');
  f.put({ t: 'hi', v: 1, seed: 157, av: { icon: 'rocket', color: '#5cc8ff' }, x: 0, y: 2, z: 0, form: 'horse', met: [] });
  const old = await CA.until('(() => { const n = window.__ww.net(); return n.state === "off" ? { n, toast: document.getElementById("toastText").textContent } : null; })()', 3000);
  ok(`a friend on a page from before W4 (no world version, the same seed) is told it's a different world ("${old?.toast}") and the game stops (${old?.n.state})`, old && /different world/.test(old.toast), old);
  try { f.close(); } catch {}
  // #315: nor is a W4 page (world version 4): it has no rhino, so the same seed puts other animals on its savanna
  await CA.ev('window.__ww.host()'); const code4 = await CA.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  const f4 = await nodeClient(R); f4.put({ t: 'join', code: code4 }); await f4.next('room');
  f4.put({ t: 'hi', v: 1, w: 4, seed: 157, av: { icon: 'rocket', color: '#5cc8ff' }, x: 0, y: 2, z: 0, form: 'horse', met: [] });
  const w4 = await CA.until('(() => { const n = window.__ww.net(); return n.state === "off" ? { n, toast: document.getElementById("toastText").textContent } : null; })()', 3000);
  const wv = await CA.ev('window.__ww.WORLD_V');
  ok(`this page is world version ${wv}; a friend on a W4 page (world version 4, no rhino) is told it's a different world ("${w4?.toast}")`, wv === 5 && w4 && /different world/.test(w4.toast), w4);
  try { f4.close(); } catch {}
  // all 30 animals in a hi: the relay passes it
  await CA.ev(`window.__ww.ANIMALS.forEach((a) => window.__ww.meet(a.id)); true`);
  const code3 = await pair(); await sleep(300); bB = await CB.ev('window.__ww.book()');
  const all = await CA.ev('window.__ww.ANIMALS.length');
  ok(`with every animal met (${all}), the host's hi passes the relay: the joiner can use all ${bB.canUse.length}`, code3 && all === 30 && bB.canUse.length === 30, { bB });
  await killRelayWait(R);
  return out;
}

// ===========================================================================
// bump (#327): the charging rhino's friend bump, one rule at a time. The friend is a stand-in on a Node socket, so every pose is
// exactly where the check puts it (two pages can't hold a rider ahead of the rhino, or a rhino at 6.1 m, on purpose)
// ===========================================================================
async function runBump(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'bump: ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const R = await startRelay({ ttl: 5 });
  await C.open(R.base, 480, 360, false);
  await setup(C, 'Max', 1);
  await C.ev('window.__ww.host()'); const code = await C.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  const f = await nodeClient(R); f.put({ t: 'join', code }); await f.next('room');
  const home = await C.ev('(() => { window.__ww.step(5); const s = window.__ww.state(); return { x: s.x, y: s.y, z: s.z }; })()');
  let pose = { x: home.x + 10, y: home.y, z: home.z, yaw: 0, f: 'rhino', s: 0, g: 1, rd: 0 };
  f.put({ t: 'hi', v: 1, w: 5, seed: 157, av: { icon: 'rocket', color: '#5cc8ff' }, x: pose.x, y: pose.y, z: pose.z, form: 'rhino', met: [] });
  const pulse = setInterval(() => { try { f.put({ t: 'st', ...pose }); } catch {} }, 50);
  // past TWO.interp, then wait until the page has drawn the friend at the new pose (a fixed sleep isn't enough under load)
  const put = async (p) => { pose = { ...pose, ...p }; f.put({ t: 'st', ...pose }); await sleep(250);
    const at = await C.until(`(() => { const p = window.__ww.peer(), s = p && p.shown; return !!s && p.form === ${JSON.stringify(pose.f)} && p.rd === ${!!pose.rd} && Math.abs(s.x - ${pose.x}) < 1e-3 && Math.abs(s.z - ${pose.z}) < 1e-3; })()`, 3000);
    if (!at) throw new Error('the friend was not drawn at the posed spot: ' + JSON.stringify(pose) + ' drawn: ' + JSON.stringify(await C.ev('(() => { const p = window.__ww.peer(); return p && { shown: p.shown, form: p.form, rd: p.rd }; })()'))); };
  const back = () => C.ev(`(() => { window.__ww.teleport(${home.x}, ${home.z}); window.__ww.settle(); window.__ww.step(30); const s = window.__ww.state(); return { grounded: s.grounded, swimming: s.swimming }; })()`);
  try {
    const tog = await C.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 3000);
    ok(`a stand-in friend on a Node socket joins (${!!tog})`, !!tog, await C.ev('window.__ww.net()'));
    // ---- the receiver (Two.onBump): the friend is the rhino and sends the bump; this page is the guy on foot
    // a bump is given up to 2 s to land (a fixed short sleep can end before the page has handled it, under load)
    const landed = (n0) => C.until(`window.__ww.bumps().n > ${n0}`, 2000);
    const bumpMe = async (p) => {
      await put(p); const g = await back(), n0 = await C.ev('window.__ww.bumps().n');
      f.put({ t: 'bump', fx: 0, fz: 1 }); await landed(n0);
      const n1 = await C.ev('window.__ww.bumps().n'), r = await C.ev('window.__ww.ride()'); return { got: n1 - n0, g, on: r.on };
    };
    const near = await bumpMe({ f: 'rhino', x: home.x + 5.9, rd: 0 }); await C.ev('window.__ww.step(90)');
    const far = await bumpMe({ x: home.x + 6.1 });
    ok(`the distance limit (receiver): a bump from a rhino 5.9 m away is applied (${near.got}), one from 6.1 m away isn't (${far.got})`, near.got === 1 && far.got === 0 && near.g.grounded && far.g.grounded, { near, far });
    // a rider on the friend's rhino gets no bump, even a real-looking one from right under them
    await put({ x: home.x + 1.5 }); await back();
    const m = await C.ev('window.__ww.mount()'); await C.ev('window.__ww.step(2)');
    const n0 = await C.ev('window.__ww.bumps().n'); f.put({ t: 'bump', fx: 0, fz: 1 }); await landed(n0);
    const rid = { m, got: (await C.ev('window.__ww.bumps().n')) - n0, on: (await C.ev('window.__ww.ride()')).on };
    ok(`the rider exemption (receiver): riding the friend's rhino (mounted: ${m}), a bump from it is ignored (${rid.got} applied) and the rider stays on (${rid.on})`, m && rid.got === 0 && rid.on, rid);
    await C.ev('window.__ww.dismount()'); await back();
    // ---- the sender (ramMore): this page is the charging rhino, standing still and facing +x; the friend is a guy on foot
    // posed d m straight ahead (a rhino's reach for a guy is 1.1 + 0.4 + 0.3 = 1.8 m). 241 ticks, one at a time, is a little over
    // 4 s, and the tick of every bump is kept: once a second is a gap of exactly 60 ticks (61 allowed for float slack)
    await put({ f: 'human', x: home.x + 12, rd: 0 });
    const R0 = await inPage(C, `W.teleport(${home.x}, ${home.z}); W.settle(); become('rhino'); W.face(Math.PI / 2); W.step(10); const s = S(); return { x: s.x, y: s.y, z: s.z, form: s.form };`);
    const charge = async (d, rd) => {
      await put({ x: R0.x + 12, z: R0.z, y: R0.y, rd: 0 });
      // a fresh charge (off, a moment, on) with the friend away, then a second so the bump's wait is over; it must ram nothing
      const c0 = await inPage(C, `const r = S().rams; if (S().charge > 0) { W.input({ powerP: true }); W.step(1); W.input({}); } W.step(30); W.input({ powerP: true }); W.step(1); W.input({}); W.step(61); return { charge: S().charge, rams: S().rams - r };`), c = c0.charge;
      await put({ x: R0.x + d, z: R0.z, y: R0.y, rd });
      const i0 = C.frames.length, q0 = f.q.filter((q) => q.t === 'bump').length, r0 = (await C.ev('window.__ww.state()')).rams;
      const at = await C.ev('(() => { const W = window.__ww, at = []; for (let i = 0; i < 241; i++) { const r = W.state().rams; W.step(1); const s = W.state(); if (s.rams > r && s.lastRam && s.lastRam.what === "friend") at.push(i); } return at; })()');
      const s = await C.ev('window.__ww.state()'); await sleep(250);
      const sent = C.frames.slice(i0).filter((x) => x.dir === 'sent' && /"t":"bump"/.test(x.data)).length;
      const gaps = at.slice(1).map((t, i) => t - at[i]);
      return { d, rd, setupRams: c0.rams, charge: +c.toFixed(2), left: +s.charge.toFixed(2), sent, at, gaps, got: f.q.filter((q) => q.t === 'bump').length - q0, rams: s.rams - r0, last: s.lastRam?.what, moved: +Math.hypot(s.x - R0.x, s.z - R0.z).toFixed(2) };
    };
    const steady = (r) => r.at.length >= 4 && r.at[0] <= 1 && r.gaps.every((g) => g === 60 || g === 61);
    const ahead = await charge(1.2, 0);
    ok(`the rate limit (sender): charging for 241 ticks with a friend on foot held 1.2 m ahead, the rhino bumps them ${ahead.sent} times (${ahead.got} reach the friend) at ticks ${ahead.at.join(', ')}: once a second exactly (gaps ${ahead.gaps.join(', ')})`,
      R0.form === 'rhino' && ahead.charge > 8.5 && ahead.left > 4.5 && steady(ahead) && ahead.setupRams === 0 && ahead.sent === ahead.at.length && ahead.got === ahead.sent && ahead.last === 'friend' && ahead.moved < 0.5, ahead);
    const inReach = await charge(1.7, 0);
    ok(`the distance limit (sender): the same friend 1.7 m ahead (just inside the 1.8 m reach) is bumped ${inReach.sent} times, at ticks ${inReach.at.join(', ')}`, steady(inReach) && inReach.setupRams === 0 && inReach.sent === inReach.at.length && inReach.got === inReach.sent && inReach.left > 4.5 && inReach.moved < 0.5, inReach);
    const outOfReach = await charge(1.9, 0);
    ok(`the distance limit (sender): the same friend 1.9 m ahead (just past the 1.8 m reach) is bumped ${outOfReach.sent} times`, outOfReach.sent === 0 && outOfReach.setupRams === 0 && outOfReach.rams === 0 && outOfReach.left > 4.5 && outOfReach.moved < 0.5, outOfReach);
    const rider = await charge(1.2, 1);
    ok(`the rider exemption (sender): a friend posed as a rider (rd 1) 1.2 m ahead is bumped ${rider.sent} times`, rider.sent === 0 && rider.setupRams === 0 && rider.rams === 0 && rider.left > 4.5 && rider.moved < 0.5, rider);
  } finally { clearInterval(pulse); try { f.close(); } catch {} await killRelayWait(R); }
  return out;
}

// ===========================================================================
// bumpguard (#328): the receiver's own guards on a rhino bump: at most one about a second, and never hopped into the sea. The
// rhino is a stand-in on a Node socket, so it can send bumps a real sender never would (too fast, or toward the water)
// ===========================================================================
async function runBumpguard(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'bumpguard: ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const R = await startRelay({ ttl: 5 });
  await C.open(R.base, 480, 360, false);
  await setup(C, 'Max', 1);
  await C.ev('window.__ww.host()'); const code = await C.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  const f = await nodeClient(R); f.put({ t: 'join', code }); await f.next('room');
  const s0 = await C.ev('(() => { window.__ww.step(5); const s = window.__ww.state(); return { x: s.x, y: s.y, z: s.z }; })()');
  let pose = { x: s0.x + 3, y: s0.y, z: s0.z, yaw: 0, f: 'rhino', s: 0, g: 1, rd: 0 }, mark = 0;
  f.put({ t: 'hi', v: 1, w: 5, seed: 157, av: { icon: 'rocket', color: '#5cc8ff' }, x: pose.x, y: pose.y, z: pose.z, form: 'rhino', met: [] });
  const pulse = setInterval(() => { try { f.put({ t: 'st', ...pose }); } catch {} }, 50);
  // the stand-in rhino at x, y, z, sent at once (and by the pulse after). Its x carries a mark of a few millimetres, and this waits till
  // the page has it: the relay keeps the order and the page handles each message as it comes, so whatever went before has been handled
  const poseTo = async (x, y, z) => {
    mark++; pose = { ...pose, x: x + mark * 1e-4, y, z }; f.put({ t: 'st', ...pose });
    return !!(await C.until(`(() => { const p = window.__ww.peer(); return !!(p && p.last && p.last.x === ${pose.x}); })()`, 8000));
  };
  // the page's clock (performance.now, which the gate reads) is stubbed: it stands still and moves only when this says. It starts far
  // ahead of the real clock, so the frame loop's silent-line check (real time against the last message's stubbed time) never fires
  const clockTo = (t) => C.ev(`(window.__bgT = ${t}, performance.now())`);
  // the friend (this page, on foot) at x, z on the ground; the stand-in rhino 2 m behind them (against the bump)
  const stand = async (x, z, fx, fz) => {
    const g = await C.ev(`(() => { window.__ww.teleport(${x}, ${z}); window.__ww.settle(); window.__ww.step(30); const s = window.__ww.state(); return { x: s.x, y: s.y, z: s.z, grounded: s.grounded }; })()`);
    await poseTo(g.x - fx * 2, g.y, g.z - fz * 2); return g;
  };
  // one bump at page time t: then a marked pose, polled for with bumps().n, so the bump has been handled (applied or dropped)
  const bumpAt = async (t, fx, fz) => {
    const n0 = await C.ev('window.__ww.bumps().n'); await clockTo(t);
    f.put({ t: 'bump', fx, fz }); mark++; pose = { ...pose, x: pose.x + 1e-4 }; f.put({ t: 'st', ...pose });
    const n = await C.until(`(() => { const p = window.__ww.peer(); return p && p.last && p.last.x === ${pose.x} ? { n: window.__ww.bumps().n } : null; })()`, 8000);
    return n ? n.n - n0 : null;
  };
  const land = () => C.ev('(() => { for (let i = 0; i < 120 && !window.__ww.state().grounded; i++) window.__ww.step(1); window.__ww.step(2); const s = window.__ww.state(); return { x: s.x, y: s.y, z: s.z, grounded: s.grounded, roll: s.roll, ground: window.__ww.heightAt(s.x, s.z) }; })()');
  try {
    const tog = await C.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 3000);
    ok(`a stand-in rhino on a Node socket joins (${!!tog})`, !!tog, await C.ev('window.__ww.net()'));
    const T0 = await C.ev('(() => { const t = Math.round(performance.now()) + 1e7; window.__bgT = t; performance.now = () => window.__bgT; return t; })()');
    const stub = await clockTo(T0 + 1);
    // a message must arrive on the stubbed clock before the game steps, or the silent-line check (now against the last message's
    // time, both read from performance.now) sees the jump to the stubbed clock as 1e7 ms of silence
    const heard = await poseTo(pose.x, pose.y, pose.z);
    ok(`the page clock is stubbed (${stub === T0 + 1}) and the stand-in heard on it (${heard})`, stub === T0 + 1 && heard, { T0, stub, heard });
    // ---- the gap, on the stubbed clock: bumps at these page times (ms after the first), the friend landed and the rhino right behind
    // them again before each, so nothing but the gap can drop one. TWO.bumpGap is 800: 799 is dropped and 801 applied; then from 801,
    // 750 later is dropped and 850 later applied
    const plan = [[0, 1], [150, 0], [300, 0], [450, 0], [600, 0], [750, 0], [799, 0], [801, 1], [1551, 0], [1651, 1]], got = [];
    const g0 = await stand(s0.x, s0.z, 0, 1); let base = T0 + 1000, bad = null;
    for (const [t] of plan) {
      if (got.length) { const s = await land(); if (!s.grounded) bad = bad || s; await poseTo(s.x, s.y, s.z - 2); }
      got.push(await bumpAt(base + t, 0, 1));
    }
    const sEnd = await land();
    ok(`the friend's iPad drops bumps under 800 ms apart (stubbed clock, landed before each): at ${plan.map(([t], i) => `${t}${got[i] ? ' applied' : ' dropped'}`).join(', ')} ms`,
      g0.grounded && !bad && sEnd.grounded && plan.every(([, w], i) => got[i] === w), { g0, bad, plan, got });
    let T = base + 1651;
    // ---- the water side: shore spots where dry ground drops into the sea a few metres off; bumped straight at the water
    const spots = await inPage(C, `const out = [], s = S(), dry = (x, z) => W.heightAt(x, z) > 0.7 && !W.inRock(x, z, 0.6);
      for (let r = 40; r < 3000 && out.length < 4; r += 40) for (let k = 0, n = Math.floor(r / 10); k < n && out.length < 4; k++) {
        const a = k / n * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 40) || !dry(x, z) || W.heightAt(x, z) > 3) continue;
        for (let j = 0; j < 16; j++) { const b = j / 16 * Math.PI * 2, fx = Math.sin(b), fz = Math.cos(b);
          if (dry(x - fx * 2, z - fz * 2) && W.heightAt(x + fx * 1.5, z + fz * 1.5) > 0.45 && W.heightAt(x + fx * 3.5, z + fz * 3.5) < -0.3 && W.heightAt(x + fx * 5, z + fz * 5) < -0.6) { out.push({ x, z, fx: +fx.toFixed(3), fz: +fz.toFixed(3) }); break; } } }
      return out;`);
    const shore = [];
    for (const p of spots) {
      const g = await stand(p.x, p.z, p.fx, p.fz);
      const n = await bumpAt(T += 2000, p.fx, p.fz), e = await land();
      shore.push({ at: [Math.round(p.x), Math.round(p.z)], got: n, start: +g.y.toFixed(2), y: +e.y.toFixed(2), ground: +e.ground.toFixed(2), moved: +Math.hypot(e.x - g.x, e.z - g.z).toFixed(2), grounded: e.grounded });
    }
    ok(`bumped toward the sea at ${shore.length} shore spots, the friend lands on dry ground: ${shore.map((q) => `${q.moved} m, ground ${q.ground} m`).join('; ')}`,
      shore.length >= 3 && shore.every((q) => q.got === 1 && q.grounded && q.y >= 0 && q.ground >= 0), { spots, shore });
    // ---- inland, the bump still hops them aside: the same bump on dry ground all the way
    const flat = await inPage(C, `const s = S();
      for (let r = 0; r < 3000; r += 40) for (let k = 0, n = Math.max(1, Math.floor(r / 10)); k < n; k++) { const a = k / n * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        let good = true; for (let d = -3; d <= 7 && good; d++) for (const w of [-1, 0, 1]) if (W.heightAt(x + w, z + d) < 1.2 || W.inRock(x + w, z + d, 1) || Math.abs(W.heightAt(x + w, z + d) - W.heightAt(x, z)) > 1.5) good = false;
        if (good) return { x, z }; }
      return null;`);
    if (ok(`found flat dry ground for the inland bump (${!!flat})`, !!flat, flat)) {
      const g = await stand(flat.x, flat.z, 0, 1);
      const n = await bumpAt(T += 2000, 0, 1), e = await land(), moved = Math.hypot(e.x - g.x, e.z - g.z);
      ok(`inland the bump still hops the friend aside: ${moved.toFixed(2)} m (${n} applied), and they land (${e.grounded})`, n === 1 && moved > 2 && e.grounded, { g, e, n });
    }
    // ---- #348: paddling in deep water (open sea, deep all round), the guy and a cow are bumped and stay at paddling height: every tick
    // for 90 ticks after, never lower than before the bump (a hop turned the paddle floor off and dunked them to the sea floor)
    const deepAt = await inPage(C, `const s = S(), deep = (x, z) => W.heightAt(x, z) < -3 && !W.inRock(x, z, 1);
      for (let r = 40; r < 4000; r += 40) for (let k = 0, n = Math.floor(r / 10); k < n; k++) { const a = k / n * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        if (!deep(x, z)) continue; let all = true; for (let j = 0; j < 8 && all; j++) { const b = j / 8 * Math.PI * 2; if (!deep(x + Math.sin(b) * 8, z + Math.cos(b) * 8)) all = false; }
        if (all) return { x, z, ground: W.heightAt(x, z) }; }
      return null;`);
    if (ok(`found open deep water for the paddling bump (${!!deepAt})`, !!deepAt, deepAt)) {
      const pads = [];
      for (const form of ['human', 'cow']) {
        const pf = await inPage(C, `return become("${form}").form;`);
        const g = await stand(deepAt.x, deepAt.z, 0, 1);
        const n = await bumpAt(T += 2000, 0, 1);
        const run = await C.ev(`(() => { const W = window.__ww; let low = Infinity; for (let i = 0; i < 90; i++) { W.step(1); low = Math.min(low, W.state().y); } const s = W.state(); return { low, x: s.x, y: s.y, z: s.z, grounded: s.grounded }; })()`);
        pads.push({ form: pf, got: n, start: +g.y.toFixed(2), startGrounded: g.grounded, low: +run.low.toFixed(2), end: +run.y.toFixed(2), grounded: run.grounded, moved: +Math.hypot(run.x - g.x, run.z - g.z).toFixed(2) });
      }
      ok(`paddling in deep water (ground ${deepAt.ground.toFixed(1)} m), a bumped friend stays at paddling height: ${pads.map((q) => `${q.form} at ${q.start} m, lowest ${q.low} m (${q.got} applied)`).join('; ')}`,
        pads.length === 2 && pads.every((q, i) => q.form === ['human', 'cow'][i] && q.startGrounded && q.start > -1.5 && q.start < 0 && q.low >= q.start - 0.05 && q.grounded && q.moved < 0.5), { deepAt, pads });
      await inPage(C, 'return become("human").form;');
    }
    // ---- #348, the 1.25 m paddle line (the guard's own threshold), at real spots: the guy and a pig just past it (1.25 to 1.33 m deep,
    // paddling) are not bumped and never drop more than 5 cm (the guy sits on the sea floor there, the pig paddles higher, so the pig
    // is the one a bump would dunk); just short of it (1.2 to 1.24 m deep, wading) the guy is still bumped, and lands on the ground
    // (no more than 5 cm below it). Both spots are close to the line, so a threshold off by more than a few cm fails one. Each spot is
    // found by a coarse scan for water 1 to 1.6 m deep, then a walk in 5 cm steps from there to a point in the narrow band with
    // everything 0.3 m round it in the wider one (so where he settles is in it too; he is measured there as well)
    const band = (lo, hi, clo, chi) => inPage(C, `const s = S(), d = (x, z) => -W.heightAt(x, z), inb = (x, z, a, b) => d(x, z) >= a && d(x, z) <= b && !W.inRock(x, z, 1);
      const good = (x, z) => { if (!inb(x, z, ${clo}, ${chi})) return false; for (let j = 0; j < 8; j++) { const b = j / 8 * Math.PI * 2; if (!inb(x + Math.sin(b) * 0.3, z + Math.cos(b) * 0.3, ${lo}, ${hi})) return false; } return true; };
      for (let r = 40; r < 4000; r += 20) for (let k = 0, n = Math.floor(r / 5); k < n; k++) { const a = k / n * Math.PI * 2, x0 = s.x + Math.cos(a) * r, z0 = s.z + Math.sin(a) * r;
        if (!inb(x0, z0, 1, 1.6)) continue;
        for (let j = 0; j < 8; j++) { const b = j / 8 * Math.PI * 2; for (let t = 0; t <= 4; t += 0.05) { const x = x0 + Math.sin(b) * t, z = z0 + Math.cos(b) * t; if (good(x, z)) return { x, z, depth: d(x, z) }; } } }
      return null;`);
    const pastAt = await band(1.27, 1.33, 1.28, 1.32), shortAt = await band(1.2, 1.24, 1.21, 1.23);
    if (ok(`found water just past the paddle line (${pastAt ? `${pastAt.depth.toFixed(2)} m deep at (${pastAt.x.toFixed(1)}, ${pastAt.z.toFixed(1)})` : 'none'}) and just short of it (${shortAt ? `${shortAt.depth.toFixed(2)} m deep at (${shortAt.x.toFixed(1)}, ${shortAt.z.toFixed(1)})` : 'none'})`, !!pastAt && !!shortAt, { pastAt, shortAt })) {
      const depthAt = (g) => C.ev(`-window.__ww.heightAt(${g.x}, ${g.z})`);
      for (const form of ['human', 'pig']) {
        const pf = await inPage(C, `return become("${form}").form;`);
        const g = await stand(pastAt.x, pastAt.z, 0, 1), dep = await depthAt(g);
        const n = await bumpAt(T += 2000, 0, 1);
        const run = await C.ev(`(() => { const W = window.__ww; let low = Infinity; for (let i = 0; i < 90; i++) { W.step(1); low = Math.min(low, W.state().y); } return { low, y: W.state().y }; })()`);
        ok(`paddling ${dep.toFixed(2)} m deep (just past the 1.25 m line), the ${form} (${pf}) is not bumped (${n} applied): at ${g.y.toFixed(2)} m, lowest ${run.low.toFixed(2)} m`,
          pf === form && g.grounded && dep > 1.25 && dep < 1.33 && n === 0 && run.low >= g.y - 0.05, { pastAt, form: pf, g, dep, n, run });
      }
      await inPage(C, 'return become("human").form;');
      const g = await stand(shortAt.x, shortAt.z, 0, 1), dep = await depthAt(g);
      const n = await bumpAt(T += 2000, 0, 1), e = await land();
      ok(`wading ${dep.toFixed(2)} m deep (just short of the 1.25 m line), the guy is still bumped (${n} applied), and lands (${e.grounded}) at ${e.y.toFixed(2)} m, from ${g.y.toFixed(2)} m`,
        g.grounded && dep > 1.2 && dep < 1.24 && n === 1 && e.grounded && e.y >= g.y - 0.05, { shortAt, g, dep, n, e });
    }
    // ---- a pig mid-roll, then a penguin mid-slide, at the same shore spots, going along the shore (dry ground ahead), bumped toward the
    // water: each lands on dry ground and stays there 60 ticks later (the bump ends the roll or the slide, so it doesn't roll or slide on
    // into the sea after landing; the slide's downhill pull would carry a penguin down the shore slope)
    const mover = async (form, key, what) => {
      const pf = await inPage(C, `return become("${form}").form;`);
      const rows = [];
      for (const p of spots) {
        const r = await inPage(C, `W.teleport(${p.x}, ${p.z}); W.settle(); for (let i = 0; i < 400 && (S().cd > 0 || !S().grounded); i++) W.step(1);
          const dry = (dx, dz) => [3, 6, 9].every((d) => W.heightAt(${p.x} + dx * d, ${p.z} + dz * d) > 0.7);
          const a = [[${p.fz}, ${-p.fx}], [${-p.fz}, ${p.fx}]].find(([dx, dz]) => dry(dx, dz)) || [${-p.fx}, ${-p.fz}];
          W.face(Math.atan2(a[0], a[1])); W.power(); W.step(3);
          for (let i = 0; i < 10 && !S().grounded; i++) W.step(1);
          const s = S(); return { x: s.x, y: s.y, z: s.z, k: s.${key}, grounded: s.grounded, along: a };`);
        await poseTo(r.x - p.fx * 2, r.y, r.z - p.fz * 2);
        const n = await bumpAt(T += 3000, p.fx, p.fz), e = await land();
        const e2 = await C.ev(`(() => { window.__ww.step(60); const s = window.__ww.state(); return { x: s.x, y: s.y, z: s.z, grounded: s.grounded, k: s.${key}, ground: window.__ww.heightAt(s.x, s.z) }; })()`);
        rows.push({ at: [Math.round(p.x), Math.round(p.z)], moving: r.k > 0 && r.grounded, got: n, y: +e.y.toFixed(2), ground: +e.ground.toFixed(2), later: +e2.ground.toFixed(2), laterY: +e2.y.toFixed(2), [key]: e.k, moved: +Math.hypot(e2.x - r.x, e2.z - r.z).toFixed(2), grounded: e.grounded });
      }
      ok(`a ${form} ${what} (${pf}) bumped toward the sea at ${rows.length} shore spots lands on dry ground and stays: ${rows.map((q) => `ground ${q.ground} m, a second later ${q.later} m`).join('; ')}`,
        pf === form && rows.length >= 3 && rows.every((q) => q.moving && q.got === 1 && q.grounded && q.y >= 0 && q.ground >= 0 && q.later >= 0 && q.laterY >= 0), { [form + 's']: rows });
    };
    await mover('pig', 'roll', 'mid-roll');
    await mover('penguin', 'slide', 'mid-slide');
    // ---- a beetle bumped that buzzes off mid-hop (its flight lands it, not the hop): the hop is over when it lands, so its next jump
    // steers by the stick as any jump does (a hop left on would carry it straight up, with no steer and no paddling in deep water)
    if (flat) {
      const bf = await inPage(C, 'return become("beetle").form;');
      const jumpRun = () => C.ev(`(() => { const W = window.__ww; W.input({}); W.step(20); const a = W.state(); W.input({ y: -1, jump: true, jumpP: true }); W.step(1); W.input({ y: -1 }); W.step(12); const b = W.state(); W.input({}); W.step(60); return { air: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), g: b.grounded }; })()`);
      const res = {};
      for (const bumped of [false, true]) {
        const g = await stand(flat.x, flat.z, 0, 1);
        await C.ev('(() => { const W = window.__ww; for (let i = 0; i < 400 && W.state().cd > 0; i++) W.step(1); return 1; })()');
        let n = null, buzz = null;
        if (bumped) { n = await bumpAt(T += 3000, 0, 1); buzz = await C.ev('(() => { const W = window.__ww; W.step(4); const up = !W.state().grounded; W.power(); const b = up && W.state().buzzing; for (let i = 0; i < 600 && !W.state().grounded; i++) W.step(1); return b; })()'); }
        else buzz = await C.ev('(() => { const W = window.__ww; W.power(); const b = W.state().buzzing; for (let i = 0; i < 600 && !W.state().grounded; i++) W.step(1); return b; })()');
        res[bumped ? 'bumped' : 'control'] = { n, buzz, ...(await jumpRun()) };
      }
      ok(`a beetle (${bf}) bumped that buzzes off mid-hop lands, and its next jump steers like one never bumped: ${res.bumped.air} m in the air against ${res.control.air} m (${res.bumped.n} applied, buzzing mid-hop ${res.bumped.buzz})`,
        bf === 'beetle' && res.bumped.n === 1 && res.bumped.buzz === true && res.control.buzz === true && res.control.air > 0.3 && res.bumped.air > res.control.air * 0.8, res);
    }
  } finally { clearInterval(pulse); try { f.close(); } catch {} }
  await killRelayWait(R);
  return out;
}

// ===========================================================================
// keys: one device by keyboard only, the other by gamepad only (a stand-in navigator.getGamepads, as ww-world.mjs)
// ===========================================================================
const KEYS = { Space: [' ', 32], Enter: ['Enter', 13], Tab: ['Tab', 9], Escape: ['Escape', 27], KeyR: ['r', 82] };
async function runKeys(CA, CB) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const R = await startRelay({ ttl: 30 });
  await CB.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.__pad = pad; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] }); })();` });
  await CA.open(R.base, 640, 400, false); await CB.open(R.base, 640, 400, false);
  await setup(CA, 'Max', 1); await setup(CB, 'Sam', 2);
  await CA.ev('window.__ww.manual(false); window.__ww.spelling(false); true'); await CB.ev('window.__ww.manual(false); window.__ww.spelling(false); true');
  const key = async (code, hold = 50) => { const [k, vk] = KEYS[code], base = { code, key: k, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
    await CA.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(k.length === 1 || k === 'Enter' ? { text: k === 'Enter' ? '\r' : k } : {}) }); await sleep(hold);
    await CA.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }); await sleep(180); };
  const focusA = () => CA.ev('document.activeElement && (document.activeElement.id || "")');
  const tabTo = async (id) => { for (let i = 0; i < 14 && (await focusA()) !== id; i++) await key('Tab'); return (await focusA()) === id; };
  // the game reads the pad once a frame, and a frame in software can take longer than a press: hold it, and then let go, until two frames have gone by
  const twoFrames = () => CB.ev('Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 3000))]).then(() => true)');
  const press = async (n, hold = 120) => { await CB.ev(`window.__pad.buttons[${n}].pressed = true`); await sleep(hold); await twoFrames(); await CB.ev(`window.__pad.buttons[${n}].pressed = false`); await sleep(220); await twoFrames(); };
  const PA = 0, PX = 2, START = 9, DOWN = 13, RIGHT = 15;
  const focusB = () => CB.ev('(() => { const e = document.activeElement; return e ? (e.id || (e.dataset.c != null ? "key" + e.dataset.c : "")) : ""; })()');
  const padTo = async (id, dir = DOWN) => { for (let i = 0; i < 16 && (await focusB()) !== id; i++) await press(dir, 80); return (await focusB()) === id; };
  // the host, by keyboard: Esc, Tab to 2 PLAYERS, Enter, Enter on HOST
  await key('Escape'); const t1 = await tabTo('pTwoBtn'); await key('Enter');
  const f1 = await focusA(); await key('Enter');
  const code = await CA.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  ok(`keyboard: Esc pauses, Tab reaches 2 PLAYERS (${t1}), Enter opens it with HOST in focus (${f1}), Enter hosts (${JSON.stringify(code)})`, t1 && f1 === 'twHost' && code, { t1, f1, code });
  // the joiner, by gamepad: Start, the d-pad to 2 PLAYERS, A, right to JOIN, A, then each picture with the d-pad and A
  await press(START); const g1 = await padTo('pTwoBtn'); await press(PA);
  const g2 = await padTo('twJoin', RIGHT); await press(PA);
  const picked = [];
  for (const c of code) { const okc = await padTo('key' + c, RIGHT); picked.push(okc); await press(PA); }
  const tog = await CB.until('window.__ww.net().state === "together"', 4000) && await CA.until('window.__ww.net().state === "together"', 4000);
  ok(`gamepad: Start pauses, the d-pad reaches 2 PLAYERS (${g1}) and JOIN (${g2}), and the d-pad and A tap in the 4 pictures (${picked.join(',')}): together (${!!tog})`, g1 && g2 && picked.every(Boolean) && tog, { g1, g2, picked });
  await CA.until('window.__ww.state().overlay === null', 3000); await CB.until('window.__ww.state().overlay === null', 3000);
  // gamepad rides: the host a horse; X rides, A hops off
  await CA.ev(`window.__ww.meet('horse'); window.__ww.requestChange('horse'); true`);
  let s = await CA.ev('window.__ww.state()');
  await CB.ev(`window.__ww.teleport(${s.x + 1.6}, ${s.z + 0.8}); true`); await sleep(400);
  await press(PX); const gr = await CB.until('window.__ww.ride().on', 1500);
  await press(PA); const go = await CB.until('!window.__ww.ride().on', 1500); const sb = await CB.ev('window.__ww.state()');
  ok(`gamepad: X rides the horse (${!!gr}), A hops off onto the ground (${!!go}, grounded ${sb.grounded})`, gr && go && sb.grounded, { gr, go, sb });
  // keyboard rides: now the joiner is the horse; R rides, Space hops off
  await CA.ev(`window.__ww.requestChange('human'); true`); await CB.ev(`window.__ww.requestChange('horse'); true`);  s = await CB.ev('window.__ww.state()');
  await CA.ev(`window.__ww.teleport(${s.x + 1.6}, ${s.z + 0.8}); true`); await sleep(400);
  await key('KeyR'); const kr = await CA.until('window.__ww.ride().on', 1500);
  await key('Space'); const ko = await CA.until('!window.__ww.ride().on', 1500); const sa = await CA.ev('window.__ww.state()');
  ok(`keyboard: R rides the friend's horse (${!!kr}), Space hops off onto the ground (${!!ko}, grounded ${sa.grounded})`, kr && ko && sa.grounded, { kr, ko, sa });
  // RACE by keyboard (Esc, Tab, Enter); TAG by gamepad (Start, d-pad, A)
  await key('Escape'); const t2 = await tabTo('pRaceBtn'); await key('Enter');
  const race = await CB.until('window.__ww.game() && window.__ww.game().kind === "race" ? window.__ww.game() : null', 2000);
  ok(`keyboard: Esc, Tab to RACE (${t2}), Enter starts a race on both (${race?.kind})`, t2 && race, race);
  await sleep(300);
  await press(START); const g3 = await padTo('pTagBtn'); await press(PA);
  const tag = await CA.until('window.__ww.game() && window.__ww.game().kind === "tag" ? window.__ww.game() : null', 2000);
  ok(`gamepad: Start, the d-pad to TAG (${g3}), A starts tag on both (${tag?.kind}; the joiner is it: ${tag && tag.meIt === false})`, g3 && tag && tag.meIt === false, tag);
  await killRelayWait(R);
  return out;
}

// ===========================================================================
// device lenses
// ===========================================================================
const LAYOUT = String.raw`(() => { const W = innerWidth, H = innerHeight;
  const vis = (e) => { if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0; };
  // round things (the controller's rings, the friend's arrow) are circles; everything else is its box (as ww-world.mjs)
  const box = (e) => { const r = e.getBoundingClientRect(); return { n: e.id || (e.dataset.c != null ? 'key' + e.dataset.c : '') || e.dataset.tp || e.className, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, round: getComputedStyle(e).borderRadius === '50%' }; };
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
  const check = (sel, extra = [], minSize = 44) => { const els = [...document.querySelectorAll(sel)].filter(vis), b = els.map(box), x = extra.map((q) => document.querySelector(q)).filter(vis).map(box), all = [...b, ...x];
    return { n: b.length, names: b.map((q) => q.n), off: all.filter((q) => !on(q)).map((q) => q.n), hits: pairs(all), small: b.filter((q) => Math.min(q.w, q.h) < minSize - 0.5).map((q) => q.n + ' ' + Math.round(q.w) + 'x' + Math.round(q.h)), min: Math.round(Math.min(...b.map((q) => Math.min(q.w, q.h)))), scroll }; };
  return { check };
})()`;
async function runSize(C, size) {
  const [w, h] = size.split('x').map(Number), out = [], ok = (name, pass, got) => { out.push({ name: size + ': ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const good = (r) => !r.off.length && !r.hits.length && !r.small.length && r.scroll.x <= 0 && r.scroll.y <= 0;
  const R = await startRelay({ ttl: 5 });
  await C.open(R.base, w, h, true);
  await setup(C, 'Max', 1);
  await C.ev(`window.__ww.meet('horse'); window.__ww.spelling(false); window.__ww.requestChange('horse'); true`);
  await C.tap(Math.round(w * 0.6), Math.round(h * 0.3)); await sleep(150);
  const check = (sel, extra) => C.ev(String.raw`(() => { const L = ${LAYOUT}; return L.check(${JSON.stringify(sel)}, ${JSON.stringify(extra || [])}); })()`);
  await C.ev('window.__ww.openPause()');
  let r = await check('#pause .big');
  ok(`the pause menu alone: ${r.n} buttons (${r.names.join(', ')}) on screen, none overlapping, each at least 44 px (smallest ${r.min})`, r.n === 8 && r.names.includes('pTwoBtn') && good(r), r);
  await C.shot(`two-${size}-pause`);
  await C.ev('window.__ww.openTwo()');
  r = await check('#two button');
  ok(`2 PLAYERS: HOST and JOIN and close (${r.n}) on screen, none overlapping, each at least 44 px (smallest ${r.min})`, r.n === 3 && good(r), r);
  await C.shot(`two-${size}-off`);
  await C.ev('window.__ww.Two.joinPage()');
  r = await check('#two button', ['#twSlots', '.tw-head h2']);
  ok(`JOIN's picture keypad: ${r.n} buttons (back, close, 8 pictures, delete) and the 4 slots on screen, none overlapping, each at least 44 px (smallest ${r.min})`, r.n === 11 && good(r), r);
  await C.ev('window.__ww.Two.tapKey(2); window.__ww.Two.tapKey(5)');
  await C.shot(`two-${size}-join`);
  await C.ev('window.__ww.Two.back(); window.__ww.host()');
  const code = await C.until('(() => { const n = window.__ww.net(); return n.state === "waiting" && n.code ? n.code : null; })()');
  r = await check('#two button', ['#twCode', '.tw-head h2']);
  ok(`HOST: the code's 4 pictures and ${r.n} buttons (close, cancel) on screen, none overlapping, each at least 44 px`, code && r.n === 2 && good(r), r);
  await C.shot(`two-${size}-host`);
  // a stand-in friend on a Node socket joins and stands 15 m behind the camera (so the edge arrow shows)
  const f = await nodeClient(R); f.put({ t: 'join', code }); await f.next('room');
  const s = await C.ev('(() => { const s = window.__ww.state(); return { x: s.x, y: s.y, z: s.z, yaw: s.camYaw }; })()');
  const at = { x: +(s.x - Math.sin(s.yaw) * 15).toFixed(2), z: +(s.z - Math.cos(s.yaw) * 15).toFixed(2) };
  f.put({ t: 'hi', v: 1, w: 5, seed: 157, av: { icon: 'rocket', color: '#5cc8ff' }, x: at.x, y: s.y, z: at.z, form: 'elephant' });   // #315: world version 5
  const pulse = setInterval(() => { try { f.put({ t: 'st', x: at.x, y: s.y, z: at.z, yaw: 0, f: 'elephant', s: 0, g: 1, rd: 0 }); } catch {} }, 50);
  try {
    const tog = await C.until('window.__ww.net().state === "together" && window.__ww.peer() && window.__ww.peer().av', 3000);
    await C.ev('window.__ww.openTwo()');
    r = await check('#two button', ['#twWith', '.tw-head h2']);
    ok(`together: the friend's face and ${r.n} buttons (close, leave) on screen, none overlapping, each at least 44 px`, tog && r.n === 2 && good(r), r);
    await C.shot(`two-${size}-together`);
    await C.ev('window.__ww.closeOverlay(); window.__ww.openPause()');
    r = await check('#pause .big');
    ok(`the pause menu together: ${r.n} buttons (with RACE and TAG; PLAYER waits) on screen, none overlapping, each at least 44 px (smallest ${r.min})`, r.n === 9 && r.names.includes('pRaceBtn') && r.names.includes('pTagBtn') && !r.names.includes('pWhoBtn') && good(r), r);
    await C.shot(`two-${size}-pause-together`);
    await C.ev('window.__ww.closeOverlay(); window.__ww.startGame("tag", 60); window.__ww.manual(true); window.__ww.step(1)');
    await sleep(300); await C.ev('window.__ww.step(1)');
    r = await C.ev(String.raw`(() => { const L = ${LAYOUT}; const c = L.check('.tp-root .tp-ring.tp-stick, .tp-root .tp-btn, #formChip, #gameChip, #bookChip', ['#peerArrow'], 40); return { ...c, arrow: window.__ww.peer().arrowOn, chip: window.__ww.game().chip }; })()`);
    ok(`the HUD in tag: stick, ${r.n - 3} buttons, the pause button, the animal chip and the game chip ("${r.chip}"; the book chip steps aside) and the friend's edge arrow (${r.arrow}) all on screen, none overlapping, no scroll`,
      r.arrow && r.chip && r.n === 8 && !r.names.includes('bookChip') && !r.off.length && !r.hits.length && r.scroll.x <= 0 && r.scroll.y <= 0, r);
    await C.shot(`two-${size}-hud`);
  } finally { clearInterval(pulse); try { f.close(); } catch {} }
  // the explanation, as on Pages
  const sb = await serveStatic();
  await C.open(sb, w, h, true); await setup(C, 'Max', 1);
  await C.ev('window.__ww.openPause(); window.__ww.openTwo(); document.getElementById("twHost")._tap(); true');
  r = await check('#two button', ['#twMsg', '.tw-head h2']);
  const msg = await C.ev('document.getElementById("twMsg").textContent');
  ok(`as on Pages: the one-line explanation under HOST and JOIN fits ("${msg.slice(0, 40)}..."), nothing overlapping`, /ask a parent/.test(msg) && r.n === 3 && good(r), r);
  await killRelayWait(R);
  return out;
}

async function main() {
  const all = []; const unfinished = [];
  for (const run of runs) {
    const two = run === 'together' || run === 'touch' || run === 'keys' || run === 'books' || run === 'w4', S = run === 'relay' ? [] : two ? [launch(), launch()] : [launch()];
    const t0 = Date.now(); let timer, Cs = [];
    try {
      for (let i = 0; i < S.length; i++) Cs.push(await connect(S[i], i ? 'B' : 'A'));
      const job = run === 'relay' ? runRelay() : run === 'together' ? runTogether(...Cs) : run === 'pages' ? runPages(Cs[0]) : run === 'touch' ? runTouch(...Cs) : run === 'keys' ? runKeys(...Cs) : run === 'books' ? runBooks(...Cs) : run === 'w4' ? runW4(...Cs) : run === 'bump' ? runBump(Cs[0]) : run === 'bumpguard' ? runBumpguard(Cs[0]) : runSize(Cs[0], run);
      const res = await Promise.race([job, new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS / 60000} min: killed`)), RUN_TIMEOUT_MS); })]);
      for (const C of Cs) res.push({ name: `${run}: no page errors (${C.tag})`, pass: C.errs.length === 0, got: C.errs.length ? C.errs.slice(0, 10) : undefined });
      all.push(...res);
      const bad = res.filter((r) => !r.pass && !r.unjudged), unsure = res.filter((r) => r.unjudged);
      console.log(`${run}: ${res.length - bad.length - unsure.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}${unsure.length ? `  ${unsure.length} NOT JUDGED` : ''}`);
      for (const r of res) if (r.pass) console.log('  ok   ' + r.name);
      for (const r of unsure) console.log('  NOT JUDGED ' + r.name);
      for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1500));
    } catch (e) {
      unfinished.push(run + ': ' + (e?.message || e));
      console.log(`${run}: did not finish: ${e?.stack || e?.message || e}`);
      for (const C of Cs) if (C.errs.length) console.log('  page errors (' + C.tag + '): ' + JSON.stringify(C.errs.slice(0, 5)));
    } finally { clearTimeout(timer); for (const s of S) await kill(s); for (const R of [...relays]) killRelay(R); }
  }
  const failed = all.filter((r) => !r.pass && !r.unjudged), unsure = all.filter((r) => r.unjudged);
  console.log(`${all.length - failed.length - unsure.length}/${all.length} checks pass${unsure.length ? `, ${unsure.length} not judged (the machine is too slow)` : ''}${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : unsure.length ? 'NOT JUDGED' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : unsure.length ? 2 : 0;
}

let code = 2;
try { code = await main(); }
catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await killAll(); }
process.exit(code);
