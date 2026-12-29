#!/usr/bin/env node
// Cube Cooperation (#404): every level can be finished, needs both players, and plays by keyboard and by touch.
//
//   levels   - no browser. There are exactly 5 levels, with buttons, blocks, lasers, and keys and doors across them. For each level it
//              walks through every position the players can bring about, using the game's own rules (the page's cube-rules script):
//                together: the way out can be reached, and it can still be reached from every position the two of them can get into
//                          (so no level gets stuck for good). A blinking laser may hit or be waited out; one that stays on always hits.
//                alone:    with one player never touching the controls, the other can't even REACH the way out (winning also needs both
//                          on it). Lasers are harmless here, which only gives that player more freedom than the game does. What this
//                          shows: a friend has to move. It does not stop one person from working both sets of controls.
//                needed:   the level can't be won if its block never moves, or if its blinking lasers never go off.
//              The shortest way out gets longer from each level to the next (its number of moves; how hard it feels isn't measured).
//   keys     - each level is played from start to finish in Chrome with real key presses for both players, no laser hits, on a clock the
//              script winds by hand; then levels 1 and 2 again in real time. Also a laser hit, menus by keyboard, restart, saved progress.
//   touch    - at 8 phone and tablet sizes: two fingers steer both players at once, lifting one leaves the other going, and no control
//              covers the floor, another control or the edge of the screen; every menu button is on screen and at least 44 px.
//   touch-play - each level is played to the end by touch alone, on phone and tablet sizes, both ways up.
// Nothing sets a win or moves a player except the game's own input. Emulated touch, not a real phone or tablet.
//
// Usage:
//   node scripts/cc-levels.mjs                    # everything (about 10 minutes)
//   node scripts/cc-levels.mjs --run keys         # one run (repeatable): levels | keys | touch | touch-play
//   node scripts/cc-levels.mjs path.html --shots dir
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RUN_TIMEOUT_MS = 5 * 60 * 1000, SAVE = 'cube-cooperation:v1';
const args = process.argv.slice(2), runs = []; let target = null, shots = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--run') runs.push(args[++i]);
  else if (args[i] === '--shots') fs.mkdirSync(shots = path.resolve(args[++i]), { recursive: true });
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
if (!runs.length) runs.push('levels', 'keys', 'touch', 'touch-play');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'cube-cooperation.html'));

// ---- the rules, taken from the page itself. edit(LEVELS) may change this copy's levels before they are used
const source = /<script id="cube-rules">([\s\S]*?)<\/script>/.exec(fs.readFileSync(page, 'utf8'))?.[1];
if (!source) { console.error('no <script id="cube-rules"> in ' + page); process.exit(2); }
function loadRules(edit) { const R = vm.runInNewContext(source + ';Rules', {}); edit?.(R.LEVELS); return R; }

// ---- the search: every position the players can bring about, found with the game's own Rules.move, arrive and sendBack
// who: the players that may move. lasers 'harmless': a beam never has to stop anybody, so this allows more than the real game does;
// 'real': a beam that never blinks always hits, and a blinking one may hit or may be waited out. avoid: only moves without a hit,
// nobody left standing in a blinking beam while the friend moves, and stop at the first way to win.
async function explore(Rules, n, who, lasers, avoid = false) {
  const L = Rules.level(n), N = L.w * L.h, ids = L.keys.map((k) => k.id), nb = L.blocks.length, danger = Uint8Array.from({ length: N }, (_, i) => +L.danger.has(i));
  const xy = (o, i) => { o.x = o.px = i % L.w; o.y = o.py = Math.floor(i / L.w); o.m = 0; };
  const S = Rules.start(n);
  const enc = (T) => {
    let k = 0; const c = (o) => o.y * L.w + o.x;
    for (const P of T.players) k = (k * N + c(P)) * N + (danger[c(P)] ? P.safe : 0);
    for (const b of T.blocks) k = k * N + c(b);
    for (const id of ids) k = k * 4 + (T.taken.includes(id) ? 1 : 0) + (T.opened.includes(id) ? 2 : 0);
    return k;
  };
  const dec = (k) => {
    S.taken = []; S.opened = []; S.events = [];
    for (let i = ids.length - 1; i >= 0; i--) { const f = k % 4; k = (k - f) / 4; if (f & 1) S.taken.push(ids[i]); if (f & 2) S.opened.push(ids[i]); }
    for (let i = nb - 1; i >= 0; i--) { const c = k % N; k = (k - c) / N; xy(S.blocks[i], c); }
    for (let p = 1; p >= 0; p--) { const s = k % N; k = (k - s) / N; const c = k % N; k = (k - c) / N; const P = S.players[p]; xy(P, c); P.safe = danger[c] ? s : c; P.zap = 0; }
  };
  const still = (o) => { o.px = o.x; o.py = o.y; o.m = 0; }, settle = () => { still(S.players[0]); still(S.players[1]); for (const b of S.blocks) still(b); };
  const first = enc(S), index = new Map([[first, 0]]), keys = [first], from = [-1], how = [null];
  const edges = { a: new Int32Array(1 << 20), n: 0, push(i, j) { if (this.n + 2 > this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = i; this.a[this.n++] = j; } };                     // [from, to] pairs, only the ones that need no laser hit from a blinking beam
  const exit = [false, false]; let won = -1;
  const wins = [], none = new Set();
  const hits = (steadyOnly) => { const out = new Set(); for (const z of L.lasers) if (!steadyOnly || !z.on) for (const c of Rules.beam(S, z)) out.add(c); return out; };
  for (let i = 0; i < keys.length; i++) {
    if (i % 20000 === 19999) await new Promise(setImmediate);      // so Ctrl+C and the time limits still work
    dec(keys[i]);
    S.players.forEach((P, p) => { if (L.tile[P.y * L.w + P.x] === 'E') exit[p] = true; });
    if (Rules.home(S)) { wins.push(i); if (won < 0) won = i; if (avoid) break; }
    let dirty = false;
    const add = (step, sure) => {
      const k = enc(S); let j = index.get(k);
      if (j === undefined) { j = keys.length; index.set(k, j); keys.push(k); from.push(i); how.push(step); }
      if (sure) edges.push(i, j);
    };
    for (const p of who) for (let dir = 0; dir < 4; dir++) for (const grab of [false, true]) {
      if (dirty) { dec(keys[i]); dirty = false; }
      // pulling needs to face the block first: turning to it is walking into it, so try the pull from the side the block is on
      if (grab) { S.players[p].dir = (dir + 2) % 4; if (!nb || !Rules.blockAt(S, S.players[p].x - Rules.DX[dir], S.players[p].y - Rules.DY[dir])) continue; }
      const a = S.players[p].x, b = S.players[p].y, op = S.opened.length;
      const moved = Rules.move(S, p, dir, grab);
      if (!moved && S.opened.length === op) continue;
      dirty = true;
      settle();
      const step = { p, dir, grab, from: [a, b] };
      const before = enc(S);
      if (lasers === 'harmless') { Rules.arrive(S, p); add(step, true); }
      else {
        // beams that never blink hit at once; a player walking out of or into one is sent back
        const at = (P) => P.y * L.w + P.x, near = danger[b * L.w + a] || S.players.some((P) => danger[at(P)]);
        const now = near ? hits(true) : none; let hit = false;
        S.players.forEach((P, q) => { if (now.has(at(P)) || (q === p && now.has(b * L.w + a))) { Rules.sendBack(S, q); hit = true; } });
        settle(); if (avoid && danger[at(S.players[1 - p])] && hits(false).has(at(S.players[1 - p]))) continue;
        if (hit) { if (!avoid) add({ ...step, zap: true }, true); continue; }
        Rules.arrive(S, p); add(step, true);
      }
      // a blinking beam (or, when harmless, any beam) may also catch either player
      if (avoid) continue;
      dec(before); if (!S.players.some((P) => danger[P.y * L.w + P.x])) continue;
      const k = before, any = hits(false);
      for (const q of [0, 1]) if (any.has(S.players[q].y * L.w + S.players[q].x)) { dec(k); Rules.sendBack(S, q); settle(); add({ ...step, zap: true }, false); }
    }
  }
  const path = (i) => { const out = []; for (; from[i] >= 0; i = from[i]) out.unshift(how[i]); return out; };
  // every position from which the way out can still be reached, walking the sure edges backwards
  const stuck = () => {
    const m = keys.length, head = new Int32Array(m).fill(-1), next = new Int32Array(edges.n / 2), src = new Int32Array(edges.n / 2);
    for (let e = 0; e < next.length; e++) { src[e] = edges.a[2 * e]; next[e] = head[edges.a[2 * e + 1]]; head[edges.a[2 * e + 1]] = e; }
    const good = new Uint8Array(m), q = [...wins]; for (const w of wins) good[w] = 1;
    for (let i = 0; i < q.length; i++) for (let e = head[q[i]]; e >= 0; e = next[e]) if (!good[src[e]]) { good[src[e]] = 1; q.push(src[e]); }
    const bad = []; for (let i = 0; i < m; i++) if (!good[i]) bad.push(i);
    return bad;
  };
  const show = (i) => { dec(keys[i]); return JSON.stringify({ p: S.players.map((P) => [P.x, P.y]), b: S.blocks.map((b) => [b.x, b.y]), taken: S.taken, opened: S.opened }); };
  return { size: keys.length, exit, won, plan: won >= 0 ? path(won) : null, stuck, show, path };
}

// ---- a way out, as one input per beat (one square's worth of ticks), with waits put in so that no blinking laser hits anybody
const ARROWS = '^>v<';
function schedule(Rules, n, plan) {
  const clone = (S) => JSON.parse(JSON.stringify(S));
  const beat = (S, s) => { let hit = false; for (let t = 0; t < Rules.MOVE; t++) { Rules.step(S, [0, 1].map((p) => (s && s.p === p ? { dir: t ? null : s.dir, grab: s.grab } : {}))); hit ||= S.events.some((e) => e.t === 'zap'); } return hit; };
  // the same step at the same point of the lasers' cycle always goes the same way, so each is only tried once
  const cycle = Rules.level(n).lasers.reduce((c, z) => (z.on ? c * (z.on + z.off) : c), 1), failed = new Set();
  const go = (S, i) => {
    if (i === plan.length) return [];
    const id = i * cycle + (S.tick / Rules.MOVE) % cycle; if (failed.has(id)) return null; failed.add(id);
    const W = clone(S);
    for (let w = 0; w < 30; w++) {
      const T = clone(W); if (!beat(T, plan[i])) { const rest = go(T, i + 1); if (rest) return [...Array(w).fill(null), plan[i], ...rest]; }
      if (beat(W, null)) return null;
    }
    return null;
  };
  return go(Rules.start(n), 0);
}
const best = [], plans = [];
const shortest = async (n) => (best[n] ??= await explore(loadRules(), n, [0, 1], 'real', true));
async function planFor(n) { if (!(n in plans)) { const { plan } = await shortest(n); plans[n] = plan && schedule(loadRules(), n, plan); } return plans[n]; }

const checker = () => { const out = []; return [out, (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; }]; };

// ---- levels
async function runLevels() {
  const [out, ok] = checker(), Rules = loadRules(), all = Rules.LEVELS.map((L) => L.map.join('')), has = (re) => all.some((m) => re.test(m));
  ok('there are exactly 5 levels', Rules.LEVELS.length === 5, Rules.LEVELS.length);
  ok('every map is a square room with two starts and a way out', Rules.LEVELS.every((L) => L.map.every((r) => r.length === L.map.length) && /1/.test(L.map.join('')) && /2/.test(L.map.join('')) && /E/.test(L.map.join(''))), all);
  ok('buttons and their doors, blocks, lasers, and keys and locks are all used', has(/a/) && has(/A/) && has(/o/) && has(/k/) && has(/K/) && Rules.LEVELS.some((L) => L.lasers.length), all);
  let before = 0;
  for (const [n, D] of Rules.LEVELS.entries()) {
    const name = `level ${n + 1} "${D.name}"`;
    for (const p of [0, 1]) { const r = await explore(Rules, n, [p], 'harmless'); ok(`${name}: player ${p + 1} alone can't reach the way out (${r.size} positions)`, !r.exit[p] && r.won < 0, r.exit); }
    const { plan } = await shortest(n);
    ok(`${name}: together they get out, in ${plan?.length} moves at best, changing over ${plan?.filter((s, i, a) => i && a[i - 1].p !== s.p).length} times`, plan, 'no way out');
    if (n) ok(`${name}: longer than the one before (${before} moves)`, plan?.length > before, plan?.length); before = plan?.length ?? before;
    const full = await explore(Rules, n, [0, 1], 'real'), bad = full.stuck();
    ok(`${name}: the way out can still be reached from all ${full.size} positions they can get into`, full.won >= 0 && bad.length === 0, { stuck: bad.length, such_as: bad.slice(0, 3).map(full.show) });
    const without = async (what, edit) => { const r = await explore(loadRules(edit), n, [0, 1], 'real', true); ok(`${name}: can't be won ${what}`, !r.plan, r.plan?.map((s) => s.p + 1 + ARROWS[s.dir]).join(' ')); };
    if (/o/.test(all[n])) await without('if the block never moves', (Ls) => { Ls[n].map = Ls[n].map.map((r) => r.replace('o', '#')); });
    if (D.lasers.some((z) => z.on)) await without('if the blinking lasers never go off', (Ls) => { for (const z of Ls[n].lasers) delete z.on; });
  }
  return out;
}

// ---- the server: the page at /cube-cooperation.html, nothing else from the disk
let server = null, base = null;
async function serve() {
  server = http.createServer((req, res) => {
    if (new URL(req.url, 'http://x').pathname !== '/cube-cooperation.html') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); res.end(fs.readFileSync(page));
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-levels-'));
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
const HARD_TIMEOUT_MS = 30 * 60 * 1000;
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
  C.size = (width, height, touch) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: !!touch }).then(() => send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: 5 }));
  C.open = async () => {
    await send('Page.navigate', { url: base + 'cube-cooperation.html' });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__cc && window.__cc.screen === "title"').catch(() => false)) return; }
    throw new Error('page did not load window.__cc to the title');
  };
  C.until = async (expr, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await ev(expr)) return true; await sleep(30); } return false; };
  C.key = (type, code) => { const key = { Space: ' ', Enter: 'Enter', Escape: 'Escape' }[code] ?? code.replace(/^Key/, '').replace(/^Slash$/, '/'), vk = { Space: 32, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[code] ?? code.charCodeAt(3);
    return send('Input.dispatchKeyEvent', { type: type === 'up' ? 'keyUp' : 'keyDown', code, key, windowsVirtualKeyCode: vk, ...(type === 'down' && code === 'Enter' ? { text: '\r' } : type === 'down' && code === 'Space' ? { text: ' ' } : {}) }); };
  C.press = async (code) => { await C.key('down', code); await C.key('up', code); };
  C.touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  C.tap = async (sel) => { const b = await ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await C.touch('touchStart', [[9, ...b]]); await C.touch('touchEnd', []); };
  C.shot = async (name) => { if (!shots) return; await C.until('!window.__cc.swooping'); await sleep(150); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  C.state = () => ev('window.__cc.state');
  C.step = (n) => ev(`window.__cc.step(${n}), true`);
  return C;
}
const KEYS = [['KeyW', 'KeyD', 'KeyS', 'KeyA', 'Space'], ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Enter']];
const where = (S) => S.players.map((P) => [P.x, P.y]).join(' | ');

// play a level's way out, one beat at a time. act(s) presses, then(s) lets go. Returns what went wrong, or null
async function play(C, n, act, then, shotAt) {
  const beats = await planFor(n); if (!beats) return 'no way out was found';
  const mirror = loadRules(), M = mirror.start(n);
  for (let i = 0; i < beats.length; i++) {
    const s = beats[i];
    if (s) await act(s); await C.step(12); if (s) await then(s, beats.slice(i + 1).find((q) => q && q.p === s.p));
    for (let t = 0; t < 12; t++) mirror.step(M, [0, 1].map((p) => (s && s.p === p ? { dir: t ? null : s.dir, grab: s.grab } : {})));
    const S = await C.state();
    if (where(S) !== where(M) || JSON.stringify(S.blocks.map((b) => [b.x, b.y])) !== JSON.stringify(M.blocks.map((b) => [b.x, b.y])) || S.players.some((P) => P.zap)) return { beat: i, step: s, page: S, expected: M };
    if (shotAt && i === Math.floor(beats.length * shotAt.at)) await C.shot(shotAt.name);
  }
  await C.step(2); const S = await C.state(); return S.won ? null : { won: false, S };
}

// ---- keys
async function runKeys(C) {
  const [out, ok] = checker();
  await C.size(1280, 800); await C.open();
  const others = { 'fk-test': '{"a":1}', 'rb.save.test': 'keep me', 'ww:test': '[1,2,3]' };
  await C.ev(`(() => { const o = ${JSON.stringify(others)}; for (const k in o) localStorage.setItem(k, o[k]); return true; })()`);
  await C.open(); await C.shot('desk-title');
  ok('at first only level 1 can be picked', await C.ev(`[...document.querySelectorAll('.lv')].map((b) => +!b.disabled).join('')`) === '10000', null);
  await C.ev('window.__cc.manual(true), true'); await C.press('Enter');
  ok('Enter on the title starts level 1', await C.ev('window.__cc.screen === "play" && window.__cc.state.level === 0'), await C.ev('window.__cc.screen'));
  for (let n = 0; n < 5; n++) {
    await C.shot(`desk-level-${n + 1}`);
    let tip = null;
    const wrong = await play(C, n, async (s) => { if (s.grab && !tip) { tip = await C.ev(`[0, 1].map((p) => document.getElementById('tip' + p).classList.contains('on'))`); tip = { p: s.p, tip }; if (shots) await new Promise((r) => setTimeout(r, 300)); await C.shot(`desk-tip-${n + 1}`); } if (s.grab) await C.key('down', KEYS[s.p][4]); await C.key('down', KEYS[s.p][s.dir]); }, async (s) => { await C.key('up', KEYS[s.p][s.dir]); if (s.grab) await C.key('up', KEYS[s.p][4]); }, { at: 0.6, name: `desk-level-${n + 1}-mid` });
    ok(`level ${n + 1}: both players get out with real key presses (${plans[n]?.length} beats, no laser hits)`, !wrong, wrong);
    if (wrong) { await C.ev(`window.__cc.start(${Math.min(4, n + 1)}), true`); continue; }
    if (n > 2) ok(`level ${n + 1}: beside a block, that player's grab key is shown and the friend's isn't`, tip?.tip[tip.p] === true && tip.tip[1 - tip.p] === false, tip);
    ok(`level ${n + 1}: the "got out" screen comes up`, await C.until('window.__cc.screen === "done"'), await C.ev('window.__cc.screen')); if (n === 0 || n === 4) await C.shot(`desk-done-${n + 1}`);
    if (n < 4) { await C.press('Enter'); ok(`Enter goes on to level ${n + 2}`, await C.ev(`window.__cc.screen === "play" && window.__cc.state.level === ${n + 1}`), await C.ev('window.__cc.state')); }
  }
  const keys = await C.ev('Object.fromEntries(Object.entries(localStorage))');
  ok(`progress is saved under ${SAVE} and nothing else is touched`, Object.keys(keys).length === 4 && Object.entries(others).every(([k, v]) => keys[k] === v) && JSON.parse(keys[SAVE] ?? '{}').done?.every(Boolean), keys);
  await C.open(); ok('after a reload all five levels can be picked and have their star', await C.ev(`document.querySelectorAll('.lv:not(:disabled) svg').length`) === 5, null);
  await C.ev(`localStorage.setItem('${SAVE}', '{"done":7,"colours":[3,3]}'), true`); await C.open();
  ok('a damaged save still opens, as a new game', await C.ev(`[...document.querySelectorAll('.lv')].map((b) => +!b.disabled).join('')`) === '10000', null);

  // a laser hit: walk player 2 into level 4's steady beam while player 1 holds the door
  await C.ev('window.__cc.manual(true), window.__cc.start(3), true');
  const hold = async (code, squares) => { await C.key('down', code); await C.step(12 * squares - 6); await C.key('up', code); await C.step(8); };
  await hold('KeyW', 1); await hold('ArrowUp', 3); await hold('ArrowRight', 2); await hold('ArrowUp', 6); let S = await C.state();
  const by = S.players[1]; await C.key('down', 'ArrowUp'); let zapped = false; for (let i = 0; i < 14 && !zapped; i++) { await C.step(1); zapped = (await C.state()).players[1].zap > 0; } await C.key('up', 'ArrowUp'); await C.shot('desk-zap');
  await C.step(60); S = await C.state();
  ok(`a laser hit sends the player back one square (${by.x},${by.y}) and the game goes on`, by.y === 1 && zapped && S.players[1].x === by.x && S.players[1].y === by.y && !S.players[1].zap, S.players);
  await C.press('Escape'); await C.shot('desk-pause'); const t0 = (await C.state()).tick; await C.step(30);
  ok('Escape pauses: the game stands still', await C.ev('window.__cc.screen') === 'pause' && (await C.state()).tick === t0, null);
  await C.ev(`document.getElementById('againBtn').click(), true`); S = await C.state();
  ok('Restart level puts everybody back at the start', S.tick === 0 && where(S) === where(loadRules().start(3)) && await C.ev('window.__cc.screen') === 'play', S);

  // both players' keys at the same moment
  await C.ev('window.__cc.start(0), true'); await C.key('down', 'KeyW'); await C.key('down', 'ArrowUp'); await C.step(20); await C.key('up', 'KeyW'); await C.step(12); await C.key('up', 'ArrowUp'); await C.step(12); S = await C.state();
  ok('both players walk at once, and one letting go leaves the other walking', S.players[0].y === 5 && S.players[1].y === 4, where(S));

  // in real time: no winding the clock by hand
  for (const n of [0, 1]) {
    await C.ev(`window.__cc.manual(false), window.__cc.start(${n}), true`); let lost = null;
    for (const s of (await planFor(n)).filter(Boolean)) {
      const P = (await C.state()).players[s.p], x = P.x + [0, 1, 0, -1][s.dir], y = P.y + [-1, 0, 1, 0][s.dir];
      if (s.grab) await C.key('down', KEYS[s.p][4]); await C.press(KEYS[s.p][s.dir]);
      const there = await C.until(`(() => { const P = window.__cc.state.players[${s.p}]; return P.x === ${x} && P.y === ${y} && P.m === 0; })()`, 15000); if (s.grab) await C.key('up', KEYS[s.p][4]);
      if (!there) { lost = { s, S: await C.state() }; break; }
    }
    ok(`level ${n + 1} in real time: both players get out`, !lost && await C.until('window.__cc.screen === "done"', 15000), lost);
  }
  return out;
}

// ---- touch
const SIZES = [[667, 375], [740, 360], [844, 390], [360, 740], [390, 844], [1024, 768], [1180, 820], [820, 1180]];
async function runTouch(C) {
  const [out, ok] = checker(), mid = (b) => [b.x + b.w / 2, b.y + b.h / 2], apart = (a, b) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
  for (const [w, h] of SIZES) {
    const at = `${w}x${h}`; await C.size(w, h, true); await C.open(); await C.shot(`touch-${at}-title`);
    const fits = await C.ev(`[...document.querySelectorAll('#title button')].every((b) => { const r = b.getBoundingClientRect(); return r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && Math.min(r.width, r.height) >= 44; })`);
    ok(`${at}: every title button is on screen and at least 44 px`, fits, await C.ev(`[...document.querySelectorAll('#title button')].map((b) => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); })`));
    await C.ev('window.__cc.manual(true), true'); await C.tap('#playBtn');
    if (!ok(`${at}: a tap on Play starts level 1`, await C.until('window.__cc.screen === "play"', 2000), null)) continue;
    const p = await C.ev('window.__cc.pads'), [ax, ay] = mid(p[0].stick), [bx, by] = mid(p[1].stick);
    // Player 1 down, player 2 up, at the same time; then player 1 lifts and player 2 keeps going
    await C.touch('touchStart', [[1, ax, ay]]); await C.touch('touchStart', [[1, ax, ay], [2, bx, by]]); await C.touch('touchMove', [[1, ax - 30, ay], [2, bx, by - 30]]);
    await C.step(20); const S1 = await C.state(); await C.touch('touchEnd', [[1, ax - 30, ay]]); await C.step(24); const S2 = await C.state(); await C.touch('touchEnd', []); await C.step(14); const S3 = await C.state(); await C.step(24); const S4 = await C.state();
    ok(`${at}: two fingers steer both players at once`, S1.players[0].x === 1 && S1.players[0].y === 7 && S1.players[1].x === 5 && S1.players[1].y === 5, where(S1));
    ok(`${at}: one finger lifting leaves the other player going, then both stop`, S2.players[0].x === S1.players[0].x && S2.players[1].y < S1.players[1].y && where(S3) === where(S4), [S1, S2, S3, S4].map(where));
    for (let n = 0; n < 5; n++) {
      await C.ev(`window.__cc.start(${n}), true`); await C.shot(`touch-${at}-level-${n + 1}`);
      const g = await C.ev(`(() => { const r = document.getElementById('pauseBtn').getBoundingClientRect(); const q = document.getElementById('hint').getBoundingClientRect(); return { f: window.__cc.floor, pads: window.__cc.pads, hint: { x: q.x, y: q.y, w: q.width, h: q.height }, pause: { x: r.x, y: r.y, w: r.width, h: r.height } }; })()`), F = { x: g.f.x0, y: g.f.y0, w: g.f.x1 - g.f.x0, h: g.f.y1 - g.f.y0 }, inside = (b) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
      const bits = [F, g.pads[0].zone, g.pads[1].zone, g.pause, g.hint], clash = []; bits.forEach((a, i) => { if (!inside(a)) clash.push(['off screen', i, a]); bits.slice(i + 1).forEach((b, j) => { if (!apart(a, b)) clash.push([i, i + 1 + j, a, b]); }); });
      ok(`${at}: level ${n + 1}: the controls cover neither the room (a square is ${(F.w / loadRules().level(n).w).toFixed(0)} px) nor each other`, !clash.length && Math.min(g.pause.w, g.pause.h) >= 44 && F.w > 250, clash.length ? clash : { F, pause: g.pause });
    }
    await C.tap('#pauseBtn'); ok(`${at}: a tap on pause opens the menu, with every button on screen`, await C.ev(`window.__cc.screen === 'pause' && [...document.querySelectorAll('#pause button')].every((b) => { const r = b.getBoundingClientRect(); return r.y >= 0 && r.x >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.height >= 44; })`), null); await C.shot(`touch-${at}-pause`);
  }
  return out;
}

async function runTouchPlay(C) {
  const [out, ok] = checker(), mid = (b) => [b.x + b.w / 2, b.y + b.h / 2], V = [[0, -30], [30, 0], [0, 30], [-30, 0]];
  // each level to the end by touch: phones for some, tablets for others, both ways up
  for (const [n, [w, h]] of [[844, 390], [390, 844], [1024, 768], [667, 375], [820, 1180]].entries()) {
    await C.size(w, h, true); await C.open(); await C.ev(`window.__cc.manual(true), window.__cc.start(${n}), true`);
    const held = [false, false];
    const wrong = await play(C, n, async (s) => {
      if (s.grab && !held[s.p]) { const g = (await C.ev('window.__cc.pads'))[s.p].grab; if (!g) return; await C.touch('touchStart', [[5, ...mid(g)]]); await C.touch('touchEnd', []); held[s.p] = true; if (shots) await C.shot(`touch-grab-level-${n + 1}`); }
      const [x, y] = mid((await C.ev('window.__cc.pads'))[s.p].stick); await C.touch('touchStart', [[1, x, y]]); await C.touch('touchMove', [[1, x + V[s.dir][0], y + V[s.dir][1]]]);
    }, async (s, next) => {
      await C.touch('touchEnd', []);
      if (held[s.p] && !next?.grab) { const g = (await C.ev('window.__cc.pads'))[s.p].grab; if (g) { await C.touch('touchStart', [[5, ...mid(g)]]); await C.touch('touchEnd', []); } held[s.p] = false; }
    });
    ok(`level ${n + 1} by touch alone at ${w}x${h}: both players get out`, !wrong, wrong);
  }
  return out;
}

async function main() {
  const all = [], unfinished = [];
  if (runs.some((r) => r !== 'levels')) await serve();
  for (const run of runs) {
    const job = { levels: runLevels, keys: runKeys, touch: runTouch, 'touch-play': runTouchPlay }[run]; if (!job) { unfinished.push(run + ': unknown run'); continue; }
    const t0 = Date.now(); let timer, S = null;
    try {
      let res;
      if (run === 'levels') res = await job();
      else {
        for (let n = 0; n < 5; n++) await planFor(n);          // found before Chrome starts, so its time limit is only for playing
        S = launch(); const C = await connect(S);
        res = await Promise.race([job(C), new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS / 60000} min: killed`)), RUN_TIMEOUT_MS); })]);
        res.push({ name: run + ': no page errors', pass: C.errs.length === 0, got: C.errs.length ? C.errs.slice(0, 10) : undefined });
      }
      all.push(...res); const bad = res.filter((r) => !r.pass);
      console.log(`${run}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
      for (const r of res) if (r.pass) console.log('  ok   ' + r.name);
      for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1500));
    } catch (e) { unfinished.push(run + ': ' + (e?.message || e)); console.log(`${run}: did not finish: ${e?.stack || e}`); }
    finally { clearTimeout(timer); if (S) await kill(S); }
  }
  const failed = all.filter((r) => !r.pass);
  console.log(`${page}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}

let code = 2;
try { code = await main(); }
catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await kill(shared); closeServer(); }
process.exit(code);
