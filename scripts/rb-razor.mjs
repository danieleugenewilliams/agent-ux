#!/usr/bin/env node
// Robot Battle: Razor, the third boss (#355; one of the boys' drawings: a big jagged body on four long blade legs, two long
// arms up to spiky guns, spinning saw discs; its moves STOMP (reaches far), SHOOT (hits hard) and SMASH (throws you up)).
//
// The page is served over http by this script (the models only load over http, never on file://), from the repo. Each run is
// its own headless Chrome (muted, not detached, killed with its profile deleted on every way out); the server is closed on
// every way out too.
//   logic    - at 1280 x 800, through window.__rb (manual ticks, so nothing depends on the machine's speed):
//              * it's in the game (__rb.RAZOR, ROBOT_TYPES.razor as a boss, __rb.razorAttack);
//              * waves (Daniel's decision B: three bosses in turn): in Easy, Normal and Hard the boss waves to 45 and each
//                one's boss (Waves.bossOf): the Knight on 5, 20, 35, the Centipede on 10, 25, 40, Razor on 15, 30, 45; waves
//                15 and 30 spawned fresh bring one Razor (and no other boss), wave 20 the Knight, wave 25 the Centipede; Hard's
//                Razor has 1.25 x Normal's health; ?wave=15 (a real start) brings it;
//              * each move, measured on player 1's mech: STOMP's shockwave hits (18) a mech standing 20 m off and one 20 m
//                behind it, hits one 31 m off (its body's edge 28.7 m off, near the end of the reach),
//                misses one 33 m off (its body's edge past the 30 m reach), the ring drawn out to 29 m or more (the rocks
//                near the measured lane are taken away first), and a mech that jumps as the ring comes clears it;
//                SHOOT fires a round from each gun and both land (2 x 30) on a mech 40 m in front; SMASH hits (16) up close in
//                front and throws the mech up (its height off the ground rises past 7 m, and it lands again), and misses one
//                out of its reach and one behind it; a wind-up shows the ❗ and its move follows; its saws turn;
//              * its own brain (no hooks), 60 s of game time with player 1 22 m off, then up close: it stomps, shoots and
//                smashes, lands hits, and throws player 1 up;
//              * the satellite (#123) links to it (a boss first): its smash hits 1.5 x (24);
//              * beaten: its board is the boss's (bossPlan), the fix done through the hooks gives the 💿 saw blade (bag 1)
//                and the Razor trophy, and it doesn't join the squad; the trophy and the blade on the 🏆 wall survive a reload.
//   model    - over http with the models in: razor-lo.glb loads (ready, its triangles), Razor wears it with its 9 joints, its 3
//              saws and both gun muzzles; at its stance every joint's turn and place match the raw .glb's own nodes; the saws
//              turn as it plays; a SHOOT's rounds leave from its muzzles.
//   fallback - with models/ blocked: its model fails, ?wave=15 brings a code-built Razor with the same 9 joints, 3 saws and 2
//              muzzles, it plays 8 s in real time with no errors, and its brain stomps, shoots and smashes over 40 s.
//   perf     - at 390 x 844 with touch: wave 15 here (Razor) against main's wave 15 (5d0804b: the Knight), each a real start
//              (?wave=15) played for 5 s after a 1.5 s warm-up: the median ms between frames, 3 runs each taken in turn (the
//              median of the 3); passes if Razor's wave is within PERF_MARGIN of main's.
//   WxH      - the boss bar at that size, with the touch controller hidden and shown: it shows for Razor, named, at full, its
//              fill tracking its health (100 -> 50 -> down), on screen and clear of every other HUD box and the controller.
//              #364: in Razor's own style (saws), as drawn: its saw and blade-point ends shown and the sword's ends and
//              crossguard hidden, its saw turning, its fill glitch red and not the Knight's gold; down, its saw stops.
//   world    - #364: at 1280 x 800, a world run (the endless world, R.world(true)): a Razor within the bar's reach of player 1
//              puts up the same bar in Razor's style (as WxH, at full); then, that Razor gone, a Knight's bar is the sword
//              again (Razor's ends hidden). Razor doesn't come out in the world by itself yet (#363): this covers the code path.
//
// Usage:
//   node scripts/rb-razor.mjs                    # every run: logic, model, fallback, perf, world, then each size
//   node scripts/rb-razor.mjs --run logic        # one run (repeatable): logic | model | fallback | perf | world | WxH
//   node scripts/rb-razor.mjs --main path.html   # main's page for the perf run (default: git show 5d0804b)
//   node scripts/rb-razor.mjs --shots DIR        # also save screenshots (the model, its stomp, the bar per size)
//   node scripts/rb-razor.mjs path.html --json
// Sizes: 360x740, 390x844, 568x320, 844x390 and 1280x800. Each run is its own Chrome launch.
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const SIZES = ['360x740', '390x844', '568x320', '844x390', '1280x800'];
const MAIN_SHA = '5d0804b';   // (main as #355 was built on: the Knight on wave 15)
const PERF_MARGIN = 0.15;   // Razor's wave 15 may be at most 15% slower a frame than main's wave 15
const args = process.argv.slice(2);
let json = false, target = null, shots = null, mainPage = null; const picked = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--run') picked.push(args[++i]);
  else if (args[i] === '--shots') shots = path.resolve(args[++i]);
  else if (args[i] === '--main') mainPage = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const runs = picked.length ? picked : ['logic', 'model', 'fallback', 'perf', 'world', ...SIZES];
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'robot-battle.html'));
if (shots) fs.mkdirSync(shots, { recursive: true });
const mainHtml = () => (mainPage ? fs.readFileSync(mainPage) : execFileSync('git', ['-C', repo, 'show', MAIN_SHA + ':robot-battle.html'], { maxBuffer: 64e6 }));

// ---- the server: the page at /robot-battle.html, main's at /main.html, everything else from the page's folder (#342: the
// game's split files, robot-battle/*.js and .css), else from the repo (models/ ...)
let server = null, base = null, mainBuf = null;
// (the relay's table, scripts/ww-relay.mjs: #342's split files are served as the relay and Pages serve them)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const pageDir = path.dirname(page);
// a path the page asks for: the file in the page's folder if there is one, else the repo's (null if it would leave both)
function sibling(u) {
  const rel = path.normalize(u).replace(/^(\.\.[/\\])+/, '');
  for (const root of [pageDir, repo]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
}
async function serve() {
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = null, body = null;
    if (u === '/robot-battle.html') f = page;
    else if (u === '/main.html') body = mainBuf ??= mainHtml();
    else f = sibling(u);
    try { body ??= f && fs.readFileSync(f); } catch { body = null; }
    if (!body) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f || u).toLowerCase()] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }); res.end(body);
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-razor-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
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
const HARD_TIMEOUT_MS = 40 * 60 * 1000;
setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => { closeServer(); process.exit(124); }); }, HARD_TIMEOUT_MS).unref();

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
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Network.enable');
  const C = { send, ev, errs, blocked: false };
  C.open = async (w, h, touch, q = '', file = 'robot-battle.html') => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!touch, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: touch ? 5 : 0 });
    await send('Page.navigate', { url: base + file + q });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__rb').catch(() => false)) { if (file === 'robot-battle.html') await ev(KIDS_JS); return; } }
    throw new Error('page did not load window.__rb: ' + file + q);
  };
  C.block = async (on) => { C.blocked = on; await send('Network.setBlockedURLs', { urls: on ? ['*/models/*'] : [] }); };
  C.shot = async (name) => { if (!shots) return; const sh = await send('Page.captureScreenshot', { format: 'png' }); if (sh.result?.data) fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(sh.result.data, 'base64')); };
  return C;
}

// #161: nothing is seeded any more, so these checks make their own made-up profiles the first time a page of this build opens
// on empty storage (no list, no record): Sam (the quick-check ladder) and Max (the ladder that starts at ×1 and ×2). CLEAR empties storage as a
// fresh device and puts the two back, as the game's old seed did
const KIDS = [{ id: 'sam', name: 'Sam', icon: 'bow', hex: '#3fb4ff', ladder: 'check', wiring: 'math', created: 1 }, { id: 'max', name: 'Max', icon: 'sun', hex: '#ff8a1f', ladder: 'start', wiring: 'math', created: 2 }];
const KIDS_SET = `localStorage.setItem('robotbattle.profiles', ${JSON.stringify(JSON.stringify(KIDS))})`;
const KIDS_JS = `(() => { const R = window.__rb; if (localStorage.getItem('robotbattle.profiles') == null && !Object.keys(localStorage).some((k) => k.startsWith('robotbattle.facts.')) && R.Profiles) { ${KIDS_SET}; R.Profiles.load(); R.Title.home(); R.Title.drawKids(); R.Title.draw(); } return true; })()`;
const CLEAR = `(localStorage.clear(), ${KIDS_SET})`;
// ---- in the page: helpers. A clear stretch of meadow (no tree or rock within 34 m), an empty meadow, a frozen Razor facing
// a point (its brain held in 'recover', so it neither walks nor starts a move unless a hook says), player 1's health, a fix
// done through the hooks (puzzles answered, math wires plugged or typed)
const H = String.raw`
  const R = window.__rb, G = R.Game, P0 = () => G.humans[0].mech;
  const foes = () => G.robots.filter((r) => r.state !== 'ally' && !G.squad.includes(r));
  const empty = () => {
    for (let p = 0; p < 6 && foes().length; p++) for (const r of foes()) {
      if (r.state !== 'down') R.damage(r.id, 1e6, 'gun');
      if (r.state === 'down') { R.teleport(0, r.pos.x + 2.5, r.pos.z); R.choose(r.id, 'parts', undefined, [r.parts[0]]); }
    }
    for (const c of [...R.Copier.list]) R.Copier.remove(c);
    return foes().length;
  };
  const clear = () => { for (let a = 0; a < 400; a++) { const x = Math.cos(a * 2.4) * (a % 60), z = Math.sin(a * 2.4) * (a % 60); if (R.obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 34)) return { x, z }; } return { x: 0, z: 0 }; };
  const freeze = (r) => { r.ai.mode = 'recover'; r.ai.t = 1e9; r.input.throttle = r.input.turn = 0; r.speed = 0; return r; };
  const razor = (x, z, face) => { const s = R.spawn('razor', x, z), r = G.robots.find((q) => q.id === s.id); r.legHeading = r.torsoYaw = face ?? 0; freeze(r); return r; };
  const hp = () => P0().health;
  const heal = () => { const m = P0(); for (const a in m.damage) m.damage[a] = 0; m.health = m.maxHealth; m.push.set(0, 0, 0); m.hop = null; m.shield = 0; };
  const st = (r) => R.state().robots.find((q) => q.id === r.id);
  // (screenshots) player 1 d m to the +z side of (x, z), facing it, the camera behind; a frame drawn
  const look = (x, z, d) => { R.teleport(0, x + 3, z + d); const m = P0(); m.legHeading = m.torsoYaw = 0; R.aim(0, 0, 0.02); R.step(6); R.render(); };
  // the 🏆 wall as shown (a run started if none is, paused as the mouse let go does, the garage opened on the trophies)
  const wall = () => { R.manual(true); if (!G.pilot) R.start(0); document.dispatchEvent(new Event('pointerlockchange')); R.garage(true, 'trophies'); const d = R.Garage.dom(); R.garage(false); return d; };
  const stepUntil = (f, max = 600) => { for (let i = 0; i < max; i++) { if (f()) return i; R.step(1); } return -1; };
  // its own brain, unfrozen, on manual ticks: player 1 stands sec/2 s about 22 m off (in its stomp's reach, past its shot's
  // least), then sec/2 s in front within SMASH's reach; healed every second so it never goes down
  const brain = (sec) => {
    empty(); const c0 = clear(), m = P0(); const s = R.spawn('razor', c0.x, c0.z), c = G.robots.find((q) => q.id === s.id); R.teleport(0, c0.x + 4, c0.z - 22);
    let top = 0;
    for (let i = 0; i < sec * 60; i++) {
      if (i === sec * 30) { const d = c.spec.radius + R.MECH.radius + 1; R.teleport(0, c.pos.x - Math.sin(c.legHeading) * d, c.pos.z - Math.cos(c.legHeading) * d); }
      if (i % 60 === 0) heal();
      R.step(1); top = Math.max(top, m.hop?.y || 0);
    }
    const n = st(c).razor; return { stomps: n.stomps, shots: n.shots, smashes: n.smashes, hits: n.hits, misses: n.misses, launched: n.launched, top, model: n.model, log: n.log.slice(-8).map((e) => e.what) };
  };
  const solve = (id) => {
    for (let pass = 0; pass < 12; pass++) {
      const s = R.state().robots.find((q) => q.id === id); if (!s) return true;
      for (const [k, q] of (s.board?.puzzles || []).entries()) if (!q.done) R.puzzle(id, k, q.answer);
      const t = R.state().robots.find((q) => q.id === id); if (!t) return true;
      const W = t.wires;
      for (let i = 0; i < W.plugs.length; i++) {
        if (W.link[i] >= 0) continue;
        if (W.burnt[i]) { R.patch(id, i); continue; }
        if (W.typed[i]) { R.type(id, i, W.facts[i].answer, 1500); continue; }
        const j = W.facts ? W.answers.findIndex((a, j) => a === W.facts[i].answer && !W.link.includes(j)) : W.ports.findIndex((p, j) => p.color === W.plugs[i].color && !W.link.includes(j));
        if (j >= 0) R.wire(id, [[i, j]], 1500);
      }
    }
    return !R.state().robots.find((q) => q.id === id);
  };
`;

async function runLogic(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  if (!ok('Razor is in the game (__rb.RAZOR, ROBOT_TYPES.razor a boss that doesn\'t join the squad, __rb.razorAttack)',
    await C.ev(`(() => { const R = window.__rb, T = R.ROBOT_TYPES.razor; return !!R.RAZOR && !!T && T.boss === true && T.noSquad === true && T.name === 'Razor' && typeof R.razorAttack === 'function'; })()`), 'missing')) return out;
  // ---- waves (decision B: three in turn), every mode
  let r = await C.ev(String.raw`(() => { ${H} const o = {};
    for (const m of ['easy', 'normal', 'hard']) o[m] = { waves: R.bossWaves(45, m), of: R.bossWaves(45, m).map((n) => R.Waves.bossOf(n)) };
    return o; })()`);
  for (const m of ['easy', 'normal', 'hard']) ok(`${m}: boss waves 5..45 in turn: Knight on 5, 20, 35; Centipede on 10, 25, 40; Razor on 15, 30, 45`, r[m].waves.join() === '5,10,15,20,25,30,35,40,45' && r[m].of.join() === 'knight,centipede,razor,knight,centipede,razor,knight,centipede,razor', r[m]);
  const sp = {};
  for (const m of ['easy', 'normal', 'hard']) {
    await C.open(1280, 800, false);
    sp[m] = await C.ev(String.raw`(() => { ${H} R.manual(true); R.player('guest'); R.mode('${m}'); R.start(0); const w = {};
      for (const n of [15, 20, 25, 30]) { empty(); const f = R.Waves.spawn(n), of = (t) => f.filter((q) => q.type === t); w[n] = { razor: of('razor').map((q) => q.maxHealth), knight: of('knight').length, cent: of('centipede').length }; }
      return w; })()`);
    ok(`${m}: waves 15 and 30 bring one Razor and no other boss; wave 20 the Knight, wave 25 the Centipede`, [15, 30].every((n) => sp[m][n].razor.length === 1 && sp[m][n].knight === 0 && sp[m][n].cent === 0)
      && sp[m][20].knight === 1 && sp[m][20].razor.length === 0 && sp[m][20].cent === 0 && sp[m][25].cent === 1 && sp[m][25].razor.length === 0 && sp[m][25].knight === 0, sp[m]);
  }
  ok(`Hard's wave-15 Razor has 1.25 x Normal's health (${sp.normal[15].razor[0]} -> ${sp.hard[15].razor[0]})`, Math.abs(sp.hard[15].razor[0] - sp.normal[15].razor[0] * 1.25) <= 1, { normal: sp.normal[15], hard: sp.hard[15] });
  await C.open(1280, 800, false, '?wave=15');
  r = await C.ev(String.raw`(() => { ${H} R.player('guest'); R.start(0); R.manual(true); return { wave: G.wave, types: foes().map((q) => q.type) }; })()`);
  ok('?wave=15 (a real start) brings wave 15 with Razor', r.wave === 15 && r.types.includes('razor') && !r.types.includes('knight') && !r.types.includes('centipede'), r);

  // ---- each move, measured
  await C.open(1280, 800, false);
  r = await C.ev(String.raw`(() => { ${H} R.manual(true); R.player('guest'); R.start(0); empty(); const c0 = clear(), K = R.RAZOR, out = {};
    // (the arena often has no spot 34 m clear, and clear() falls back to its middle, where a rock can stand in the measured
    // lane and shove a teleported mech a metre or more; so the rocks within 40 m of c0 go, and each distance is the real one)
    for (const o of R.obstacles.filter((q) => Math.hypot(q.x - c0.x, q.z - c0.z) < q.r + 40)) R.obstacles.splice(R.obstacles.indexOf(o), 1);
    const c = razor(c0.x, c0.z, 0), at = (d, side = 0) => R.teleport(0, c0.x + side, c0.z - d);   // (it faces -z)
    const settle = () => { stepUntil(() => !c.ring && !(P0().hop), 400); freeze(c); c.pos.x = c0.x; c.pos.z = c0.z; c.legHeading = 0; };
    const stomp = (d, back, jumpAt) => { heal(); settle(); R.teleport(0, c0.x, back ? c0.z + d : c0.z - d); const m = P0(); m.upg.spring = 2; const h0 = hp(); R.razorAttack(c.id, 'stomp');
      let jumped = null, ringMax = 0, shown = false, stood = null; for (let i = 0; i < 120; i++) { if (i === jumpAt) jumped = R.jump(0).ok; R.step(1); stood ??= Math.hypot(m.pos.x - c.pos.x, m.pos.z - c.pos.z); if (i % 6 === 3) R.render(); const s = st(c).razor; ringMax = Math.max(ringMax, s.ring || 0); shown ||= s.ringShown; }
      const e = { d, back, stood, dealt: h0 - hp(), jumped, ringMax, shown, last: st(c).razor.last }; m.upg.spring = 0; return e; };
    out.stompIn = stomp(20, false); out.stompBack = stomp(20, true); out.stompFar = stomp(31, false); out.stompOut = stomp(33, false);
    out.stompJump = stomp(20, false, Math.round((20 - R.MECH.radius) / K.stomp.speed * 60) - 8);
    out.cleared = st(c).razor.cleared;
    settle(); heal(); at(40); let h0 = hp(); const n0 = st(c).razor.shots; R.razorAttack(c.id, 'shoot'); R.step(90);
    out.shoot = { dealt: h0 - hp(), rounds: st(c).razor.shots - n0 };
    const smash = (d, back) => { settle(); heal(); R.teleport(0, c0.x, back ? c0.z + d : c0.z - d); const m = P0(), g = () => m.hop?.y ?? 0, y0 = g(), p0 = m.pos.y, h0 = hp(), l0 = m.launched || 0;   // (its height off the ground: the hop's)
      R.razorAttack(c.id, 'smash'); let top = y0, rose = 0, landed = false; for (let i = 0; i < 180; i++) { R.step(1); top = Math.max(top, g()); rose = Math.max(rose, m.pos.y - p0); if (top > 1 && !m.hop) { landed = true; break; } }
      return { d, back, dealt: h0 - hp(), y0, top, rose, landed, launched: (m.launched || 0) - l0 }; };
    const reach = c.spec.radius + R.MECH.radius + K.smash.reach;
    out.reach = reach; out.smashIn = smash(reach - 1.5, false); out.smashOut = smash(reach + 2, false); out.smashBack = smash(reach - 1.5, true);
    settle(); heal(); at(25); R.razorAttack(c.id, 'windup-shoot'); const hot = st(c).hot, wind = st(c).razor.w, s0 = st(c).razor.shots;
    stepUntil(() => st(c).razor.shots > s0, 200); out.windup = { hot, wind, then: st(c).razor.last?.what };
    R.render(); const a0 = st(c).razor.saws; for (let i = 0; i < 30; i++) { R.step(1); R.render(); } out.saws = { a0, a1: st(c).razor.saws };
    out.rz = st(c).razor; return out; })()`);
  ok(`STOMP's shockwave hits a mech standing 20 m in front (${r.stompIn.dealt} = 18) and one 20 m behind (${r.stompBack.dealt} = 18), the ring shown out to ${r.stompIn.ringMax.toFixed(1)} m`, r.stompIn.dealt === 18 && r.stompBack.dealt === 18 && r.stompIn.shown && r.stompIn.ringMax >= 29, { in: r.stompIn, back: r.stompBack });
  ok(`STOMP still hits a mech 31 m off, its body's edge 28.7 m off, near the end of its 30 m reach (${r.stompFar.dealt} = 18, standing ${r.stompFar.stood.toFixed(2)} m off as the ring went out to ${r.stompFar.ringMax.toFixed(1)} m)`, r.stompFar.dealt === 18 && Math.abs(r.stompFar.stood - 31) < 0.2, r.stompFar);
  ok(`STOMP misses a mech 33 m off, its body's edge past its 30 m reach (${r.stompOut.dealt}, standing ${r.stompOut.stood.toFixed(2)} m off)`, r.stompOut.dealt === 0 && Math.abs(r.stompOut.stood - 33) < 0.2, r.stompOut);
  ok(`a mech that jumps as the ring comes clears it (${r.stompJump.dealt}, jumped ${r.stompJump.jumped}, cleared ${r.cleared})`, r.stompJump.jumped === true && r.stompJump.dealt === 0 && r.cleared === 1, r.stompJump);
  ok(`SHOOT fires a round from each gun (${r.shoot.rounds}) and both land on a mech 40 m in front (${r.shoot.dealt} = 2 x 30)`, r.shoot.rounds === 2 && r.shoot.dealt === 60, r.shoot);
  ok(`SMASH hits up close in front (${r.smashIn.dealt} = 16, reach ${r.reach.toFixed(1)} m centre to centre)`, r.smashIn.dealt === 16, r.smashIn);
  ok(`SMASH throws the mech up into the air: its height off the ground ${r.smashIn.y0.toFixed(2)} -> ${r.smashIn.top.toFixed(2)} m, and it lands again`, r.smashIn.launched === 1 && r.smashIn.top - r.smashIn.y0 > 7 && r.smashIn.rose > 6 && r.smashIn.landed, r.smashIn);
  ok(`SMASH misses a mech out of its reach (${r.smashOut.dealt}) and one behind it (${r.smashBack.dealt}), and throws neither up`, r.smashOut.dealt === 0 && r.smashBack.dealt === 0 && r.smashOut.top - r.smashOut.y0 < 0.5 && r.smashBack.top - r.smashBack.y0 < 0.5, { out: r.smashOut, back: r.smashBack });
  ok('a wind-up shows the ❗ (hot) and its move follows when it ends', r.windup.hot && r.windup.wind === 'shoot' && r.windup.then === 'shoot', r.windup);
  ok(`its saws turn (${r.saws.a0} -> ${r.saws.a1} rad in 0.5 s)`, Math.abs(r.saws.a1 - r.saws.a0) > 1, r.saws);

  // ---- its own brain picks its moves (no hooks): 60 s of game time
  r = await C.ev(String.raw`(() => { ${H} R.manual(true); R.player('guest'); R.start(0); return brain(60); })()`);
  ok(`its brain, 60 s on its own: it stomps (${r.stomps}), shoots (${r.shots} rounds) and smashes (${r.smashes}), lands hits (${r.hits.stomp} + ${r.hits.smash}) and throws player 1 up (${r.launched}, ${r.top.toFixed(1)} m)`,
    r.stomps > 0 && r.shots > 0 && r.smashes > 0 && r.hits.stomp + r.hits.smash > 0 && r.launched > 0 && r.top > 7, r);

  // ---- the satellite: linked, 1.5 x its smash
  r = await C.ev(String.raw`(() => { ${H} R.manual(true); R.player('guest'); R.start(0); empty(); const c0 = clear(), out = {};
    const c = razor(c0.x, c0.z, 0); const s = R.spawn('satellite', c0.x + 8, c0.z + 8); stepUntil(() => c.linkBy, 300); freeze(c); c.pos.x = c0.x; c.pos.z = c0.z; c.legHeading = 0;
    out.linkBy = c.linkBy ?? null; out.sat = s.id;
    heal(); R.teleport(0, c0.x, c0.z - (c.spec.radius + R.MECH.radius + 1.5)); const h0 = hp(); R.razorAttack(c.id, 'smash'); out.smash = h0 - hp(); return out; })()`);
  ok(`the satellite links to Razor (linkBy ${r.linkBy}) and its smash hits 1.5 x (${r.smash} = 24)`, r.linkBy === r.sat && r.smash === 24, r);

  // ---- beaten: its board, the fix, the saw blade and the trophy; no squad place; the 🏆 wall after a reload
  await C.open(1280, 800, false);
  r = await C.ev(String.raw`(() => { ${H} R.manual(true); R.player('max'); R.start(0); empty(); R.waveTo(15); const c0 = clear(), out = {};
    const c = razor(c0.x, c0.z, 0); R.damage(c.id, 1e6, 'gun'); R.teleport(0, c.pos.x + 2.5, c.pos.z); const ch = R.choose(c.id, 'fix'); const s = st(c);
    out.board = { slots: s.board.slots.length, math: s.board.math }; out.plan = R.bossPlan(15, s.faults?.by ?? 'gun', 'razor');
    out.ch = ch.ok; out.solved = solve(c.id);
    out.won = R.Bosses.won.map((b) => ({ ...b })); out.bag = G.bag.blade || 0; out.squad = G.squad.length; out.bosses = R.Garage.bosses();
    out.wall = wall()?.slots?.blade ?? null; return out; })()`);
  ok(`its board is a boss's (bossPlan: ${r.board.math} wires, ${r.board.slots} slots)`, r.board.math === r.plan.math && r.board.slots === r.plan.slots, r);
  ok('the fix, done through the hooks, gives the 💿 saw blade (bag 1) and the Razor trophy, and it doesn\'t join the squad', r.solved && r.won.length === 1 && r.won[0].type === 'razor' && r.won[0].part === 'blade' && r.won[0].trophy === true && r.bag === 1 && r.squad === 0 && !!r.bosses.razor, r);
  ok('the 🏆 wall: the saw blade found and wearing the Razor trophy', r.wall?.found && r.wall.boss === 'razor', r.wall);
  await C.open(1280, 800, false);
  r = await C.ev(String.raw`(() => { ${H} R.player('max'); return { b: R.Garage.bosses(), wall: wall()?.slots?.blade ?? null }; })()`);
  ok('after a reload: the Razor trophy and the saw blade on the 🏆 wall', !!r.b.razor && r.wall?.boss === 'razor' && r.wall.found, r);
  return out;
}

async function runModel(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'model: ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  let r = await C.ev(`window.__rb.models(true).then((m) => ({ status: m.status.razor, info: m.info.razor }))`);
  ok(`razor-lo.glb loads over http (${r.status}, ${r.info?.tris} triangles, under 2000 for phones)`, r.status === 'ready' && r.info?.tris > 500 && r.info.tris < 2000, r);
  r = await C.ev(String.raw`(async () => { ${H} R.manual(true); R.player('guest'); R.start(0); empty(); const c0 = clear(); const c = razor(c0.x, c0.z, 0); R.step(30); R.render();
    const P = R.MODEL_POSES.razor, names = R.MODELS.razor.joints, J = c.model.gl.joints, D = Math.PI / 180;
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), g = await new GLTFLoader().loadAsync(R.MODELS.dir + R.MODELS.razor.file), T3 = R.THREE;
    const off = [];
    for (const n of names) {
      const o = g.scene.getObjectByName(n), j = J[n]; if (!o || !j) { off.push(n + ': missing'); continue; }
      const dq = 1 - Math.abs(o.quaternion.dot(j.quaternion)), dp = o.position.distanceTo(j.position);
      if (dq > 1e-4 || dp > 1e-4) off.push({ n, dq, dp });
    }
    const s = st(c).razor, a0 = s.saws; c.ai.mode = 'stalk'; c.ai.t = 0; for (let i = 0; i < 30; i++) { R.step(1); R.render(); } const a1 = st(c).razor.saws;
    freeze(c); c.legHeading = 0; R.teleport(0, c0.x, c0.z - 40); const m = P0(); m.health = m.maxHealth;
    const mz = c.model.muzzles.map((q) => q.getWorldPosition(new T3.Vector3())); R.razorAttack(c.id, 'shoot');
    const rounds = R.Bullets.list.filter((b) => b.owner === c && b.kind === 'rshot').map((b) => b.p.clone());
    const near = rounds.map((p) => Math.min(...mz.map((q) => q.distanceTo(p))));
    return { model: s.model, joints: s.joints, saws: s.sawCount, muzzles: s.muzzles, off, spin: Math.abs(a1 - a0), near, mzY: mz.map((q) => q.y - c.pos.y) }; })()`);
  ok(`Razor wears it (${r.model}), with its 9 joints, 3 saws and both gun muzzles`, r.model === 'razor' && r.joints === 9 && r.saws === 3 && r.muzzles === 2, r);
  ok('at its stance every joint\'s turn and place match the raw .glb\'s', r.off.length === 0, r.off);
  ok(`its saws turn as it plays (${r.spin.toFixed(2)} rad in 0.5 s)`, r.spin > 1, r);
  ok(`a SHOOT's two rounds leave from its gun muzzles, high on its arms (${r.mzY.map((y) => y.toFixed(1))} m up)`, r.near.length === 2 && r.near.every((d) => d < 0.01) && r.mzY.every((y) => y > 8), r);
  if (shots) { await C.ev(String.raw`(() => { ${H} const c = G.robots.find((q) => q.type === 'razor'); freeze(c); c.legHeading = c.torsoYaw = Math.PI / 4; R.step(10); look(c.pos.x, c.pos.z, 30); return true; })()`); await sleep(400); await C.shot('model-razor');
    await C.ev(String.raw`(() => { ${H} const c = G.robots.find((q) => q.type === 'razor'); R.razorAttack(c.id, 'stomp'); R.step(30); R.render(); return true; })()`); await sleep(300); await C.shot('model-stomp'); }
  return out;
}

async function runFallback(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'fallback: ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.block(true);
  await C.open(1280, 800, false, '?wave=15');
  let r = await C.ev(`window.__rb.models(true).then((m) => ({ status: m.status.razor }))`);
  ok(`with models/ blocked its model fails (${r.status})`, r.status === 'failed', r);
  r = await C.ev(String.raw`(() => { ${H} R.player('guest'); R.start(0); return { wave: G.wave, types: foes().map((q) => q.type) }; })()`);
  ok('?wave=15 starts wave 15 with Razor', r.wave === 15 && r.types.includes('razor'), r);
  await sleep(8000);
  r = await C.ev(String.raw`(() => { ${H} R.manual(true); const c = G.robots.find((q) => q.type === 'razor'); const s = st(c); return { ticks: G.ticks, model: s.razor.model, joints: s.razor.joints, saws: s.razor.sawCount, muzzles: s.razor.muzzles, state: s.state }; })()`);
  ok(`it's code-built (model ${r.model}) with the same 9 joints, 3 saws and 2 muzzles, and wave 15 played 8 s of real time (${r.ticks} ticks)`, r.model === null && r.joints === 9 && r.saws === 3 && r.muzzles === 2 && r.ticks >= 60, r);
  const b = await C.ev(String.raw`(() => { ${H} R.manual(true); return brain(40); })()`);
  ok(`the code-built one's brain, 40 s on manual ticks: it stomps (${b.stomps}), shoots (${b.shots}) and smashes (${b.smashes}) and lands hits`, b.model === null && b.stomps > 0 && b.shots > 0 && b.smashes > 0 && b.hits.stomp + b.hits.smash > 0, b);
  if (shots) { await C.ev(String.raw`(() => { ${H} const c = G.robots.find((q) => q.type === 'razor'); freeze(c); c.legHeading = c.torsoYaw = Math.PI / 4; R.step(10); look(c.pos.x, c.pos.z, 30); return true; })()`); await sleep(400); await C.shot('fallback-code-built'); }
  await C.block(false);
  return out;
}

// the frames as they're drawn in play (not manual), over `ms` after a warm-up: the median ms between frames
const FRAMES = (ms) => String.raw`new Promise((done) => { const R = window.__rb, t = []; let last = 0, t0 = 0;
  const f = (now) => { if (!t0) t0 = now; else t.push(now - last); last = now; if (now - t0 < ${ms}) requestAnimationFrame(f); else {
    t.sort((a, b) => a - b); const I = R.renderer.info; I.autoReset = false; I.reset(); R.render(); const calls = I.render.calls, tris = I.render.triangles; I.autoReset = true;
    done({ med: t[t.length >> 1], frames: t.length, calls, tris, robots: R.Game.robots.map((q) => q.type) }); } };
  setTimeout(() => requestAnimationFrame(f), 1500); })`;
async function runPerf(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'perf: ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  const cases = [['main wave 15 (Knight)', 'main.html'], ['this wave 15 (Razor)', 'robot-battle.html']], got = {};
  for (let round = 0; round < 3; round++) for (const [k, file] of cases) {
    await C.open(390, 844, true, '?wave=15', file);
    await C.ev(`window.__rb.models ? window.__rb.models(true) : null`);
    await C.ev(String.raw`(() => { const R = window.__rb; R.player('guest'); R.start(0); dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })); const m = R.Game.humans[0].mech; m.maxHealth = m.health = 1e6; return true; })()`);
    (got[k] ||= []).push(await C.ev(FRAMES(5000)));
    if (!json) console.log(`  perf ${k} round ${round + 1}: ${got[k][round].med.toFixed(1)} ms`);
  }
  const med = (k) => got[k].map((x) => x.med).sort((a, b) => a - b)[1];
  const m = med(cases[0][0]), c = med(cases[1][0]);
  const summary = { main15: +m.toFixed(2), razor15: +c.toFixed(2), ratio: +(c / m).toFixed(3), calls: Object.fromEntries(cases.map(([k]) => [k, got[k][0].calls])), tris: Object.fromEntries(cases.map(([k]) => [k, got[k][0].tris])), robots: Object.fromEntries(cases.map(([k]) => [k, got[k][0].robots])) };
  out.perf = summary;
  ok(`390x844: Razor's wave 15 ${c.toFixed(2)} ms a frame against main's wave 15 ${m.toFixed(2)} ms (x${(c / m).toFixed(2)}, margin ${PERF_MARGIN * 100}%)`, c <= m * (1 + PERF_MARGIN), summary);
  if (!json) console.log('  perf ' + JSON.stringify(summary));
  return out;
}

// the boss bar at a size: keys and mouse (the controller hidden), then touch mode (shown)
const BAR = String.raw`(() => { const R = window.__rb; R.render(); const b = R.state().boss, el = document.getElementById('bossBar'), r0 = el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const vis = (e) => { if (!e.getClientRects().length) return false; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const box = (r) => ({ l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) });
  const others = [...document.querySelectorAll('#hud .health, #hud .wave, #hud .weapons .wpn, #hud .speed, #hud .compass, #hud .mastery, #hud .counts > *, #hud .mate, #hud .reticle, .tp-root .tp-ring')].filter((e) => !el.contains(e) && vis(e));
  const hits = others.filter((e) => { const q = e.getBoundingClientRect(); return q.left < r0.right - 1 && r0.left < q.right - 1 && q.top < r0.bottom - 1 && r0.top < q.bottom - 1; }).map((e) => (e.id || e.className) + ' ' + JSON.stringify(box(e.getBoundingClientRect())));
  const cs = (q) => { const e = el.querySelector(q); return e ? getComputedStyle(e) : null; }, shown = (q) => [...el.querySelectorAll(q)].map((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 1);
  const look = { rend: shown('.rend'), bend: shown('.bend'), bmid: shown('.bmid'), cend: shown('.cend'), fill: cs('#bossFill').backgroundImage, spin: cs('.rend .rspin')?.animationName ?? null, spinState: cs('.rend .rspin')?.animationPlayState ?? null };
  return { bar: b.bar, look, up: b.up, box: box(r0), on: r0.left >= -0.5 && r0.top >= -0.5 && r0.right <= W + 0.5 && r0.bottom <= H + 0.5, hits, tp: document.documentElement.classList.contains('tp-mode'), rings: document.querySelectorAll('.tp-root .tp-ring').length, docX: document.documentElement.scrollWidth - W }; })()`;
// #364: Razor's own look, from what the page draws (not only its class): its two ends (the saw and the blade point) shown, the
// sword's two ends and crossguard and the Centipede's ends hidden, its saw turning, its fill glitch red (#ff2f5b) and not gold
const RED = 'rgb(255, 47, 91)', GOLD = 'rgb(255, 210, 31)';
const razorLook = (L) => L.rend.length === 2 && L.rend.every(Boolean) && L.bend.length === 2 && !L.bend.some(Boolean) && !L.bmid.some(Boolean) && !L.cend.some(Boolean)
  && L.fill.includes(RED) && !L.fill.includes(GOLD) && L.spin === 'razorSaw';
const swordLook = (L) => L.bend.length === 2 && L.bend.every(Boolean) && L.bmid.every(Boolean) && !L.rend.some(Boolean) && L.fill.includes(GOLD) && !L.fill.includes(RED);
async function runWorld(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'world: ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  const r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2);
    const p = P0().pos, s = R.spawn('razor', p.x, p.z - 30), z = G.robots.find((q) => q.id === s.id); freeze(z); R.step(2); R.render();
    return { world: !!G.world, id: s.id, dist: Math.hypot(z.pos.x - p.x, z.pos.z - p.z), reach: R.WORLD.harder.bar }; })()`);
  await sleep(350);
  const b = await C.ev(BAR);
  ok(`a world run (${r.world}); a Razor ${r.dist.toFixed(0)} m from player 1 (the bar reaches ${r.reach} m) puts up its bar in Razor's style (${b.bar.style}, "${b.bar.name}") at full`, r.world && b.bar.shown && b.bar.style === 'saws' && b.bar.name === 'Razor' && b.bar.fill === 100 && b.up?.type === 'razor', { r, bar: b.bar, up: b.up });
  ok(`... drawn as Razor's: its saw and blade-point ends, no sword, its saw turning, its fill glitch red`, razorLook(b.look), b.look);
  if (shots) await C.shot('bar-world-razor');
  const k = await C.ev(String.raw`(() => { ${H} const z = G.robots.find((q) => q.id === ${r.id}), p0 = { x: P0().pos.x, z: P0().pos.z };
    R.damage(z.id, 1e6, 'gun'); R.teleport(0, z.pos.x + 2.5, z.pos.z); R.choose(z.id, 'parts', undefined, [z.parts[0]]); R.teleport(0, p0.x, p0.z);   // (taken apart: gone)
    const p = P0().pos, s = R.spawn('knight', p.x, p.z - 30); freeze(G.robots.find((q) => q.id === s.id)); R.step(2); R.render(); return { gone: !G.robots.includes(z) }; })()`);
  await sleep(350);
  const n = await C.ev(BAR);
  ok(`... and with that Razor gone, a Knight's bar is the sword again (${n.bar.style}, "${n.bar.name}"), Razor's ends hidden`, k.gone && n.bar.shown && n.bar.style === 'sword' && n.up?.type === 'knight' && swordLook(n.look), { k, bar: n.bar, look: n.look });
  return out;
}
async function runSize(C, size) {
  const [w, h] = size.split('x').map(Number), out = [], ok = (name, pass, got) => { out.push({ name: size + ': ' + name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
  for (const touch of [false, true]) {
    await C.open(w, h, touch);
    const how = touch ? 'controller shown' : 'controller hidden';
    await C.ev(String.raw`(() => { ${H} R.manual(true); R.player('guest'); R.start(0); empty(); const c0 = clear(); R.teleport(0, c0.x, c0.z + 30);
      const s = R.spawn('razor', c0.x, c0.z); const r = G.robots.find((q) => q.id === s.id); r.ai.mode = 'recover'; r.ai.t = 1e9;
      if (${touch}) dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })); else document.documentElement.classList.remove('tp-mode');
      return true; })()`);
    await sleep(350);
    const b = await C.ev(BAR);
    if (touch) ok(`${how}: touch mode is on with the controller's rings`, b.tp && b.rings > 0, b);
    ok(`${how}: the bar shows for Razor ("${b.bar.name}") at full`, b.bar.shown && b.bar.name === 'Razor' && b.bar.fill === 100 && b.up?.type === 'razor', b);
    ok(`${how}: #364: the bar is in Razor's own style (${b.bar.style}): its saw and blade-point ends, no sword, its saw turning, its fill glitch red`, b.bar.style === 'saws' && razorLook(b.look), { style: b.bar.style, look: b.look });
    if (shots) await C.shot(`bar-${size}-${touch ? 'touch' : 'keys'}-full`);
    ok(`${how}: the bar on screen ${JSON.stringify(b.box)} and clear of every other HUD box${touch ? ' and the controller' : ''}`, b.on && b.hits.length === 0 && b.docX <= 0, b);
    await C.ev(`(() => { const R = window.__rb, r = R.Game.robots.find((q) => q.type === 'razor'); R.damage(r.id, r.maxHealth / 2, 'gun'); return true; })()`); await sleep(300);
    const half = await C.ev(BAR);
    await C.ev(`(() => { const R = window.__rb, r = R.Game.robots.find((q) => q.type === 'razor'); R.damage(r.id, 1e6, 'gun'); return true; })()`); await sleep(300);
    const down = await C.ev(BAR);
    ok(`${how}: its fill tracks its health (50% -> ${half.bar.fill}; down: ${down.bar.down}, still on screen and clear)`, Math.abs(half.bar.fill - 50) < 0.6 && down.bar.down && down.bar.shown && down.on && down.hits.length === 0, { half: half.bar, down: down.bar, hits: down.hits });
    ok(`${how}: #364: down, still Razor's style (${down.bar.style}) with its saw stopped (${down.look.spinState})`, down.bar.style === 'saws' && down.look.rend.every(Boolean) && down.look.spinState === 'paused', { style: down.bar.style, look: down.look });
    if (shots) await C.shot(`bar-${size}-${touch ? 'touch' : 'keys'}`);
  }
  return out;
}

async function main() {
  await serve();
  const all = []; const unfinished = [];
  for (const run of runs) {
    const S = launch(); const t0 = Date.now();
    try {
      const C = await connect(S);
      const res = run === 'logic' ? await runLogic(C) : run === 'model' ? await runModel(C) : run === 'fallback' ? await runFallback(C) : run === 'perf' ? await runPerf(C) : run === 'world' ? await runWorld(C) : await runSize(C, run);
      const errs = C.errs.filter((e) => !(run === 'fallback' && /models\/robot-battle\/.*\.glb|ERR_BLOCKED_BY_CLIENT/.test(e)));
      res.push({ name: run + ': no page errors', pass: errs.length === 0, got: errs.length ? errs.slice(0, 10) : undefined });
      all.push(...res);
      const bad = res.filter((r) => !r.pass);
      if (!json) {
        console.log(`${run}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
        for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1200));
      }
    } catch (e) {
      unfinished.push(run + ': ' + (e?.message || e));
      if (!json) console.log(`${run}: did not finish: ${e?.message || e}`);
    } finally { await kill(S); }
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
