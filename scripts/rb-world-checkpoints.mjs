#!/usr/bin/env node
// Robot Battle endless world check (#255: checkpoints). The boys' note on #167: "can you make it so that there are
// checkpoints and when you get knocked down you go to them?"; Daniel: "yes to checkpoints".
//
// Each run is its own headless Chrome (muted, not detached, killed with its profile deleted on every way out, as
// scripts/rb-world.mjs does). Made-up profiles only.
//   logic  - at 1280 x 800, through window.__rb:
//            * waves untouched: knocked down, the mech reboots where it fell; no checkpoint anywhere;
//            * the posts: one in every other chunk (a checkerboard: cx + cz even), none in a boss's chunk, inside its
//              chunk, off the start, clear of the obstacles; the same spots after the chunks go and come back;
//            * knocked down before any checkpoint is reached: it reboots where it fell, as before;
//            * reach checkpoint A (it goes green, its beacon off, the toast shows), drive on 400 m, knocked down: it
//              reboots at A, powered up, the chunks round it loaded;
//            * reach B: knocked down far off, back at B; touch A again: A is the checkpoint again;
//            * a squadmate (fixed into the squad in the world) comes back beside the mech at the checkpoint;
//            * the storage keys the same, nothing new in the record (a checkpoint is kept for the run only);
//            * (#271, #310) the safe zone round each post: robots keep out of it and walk out of it, and with player 1
//              jumping round post 13,3 none that got out comes back inside 13.25 m (attack moves and crowd shoves included);
//              a Bouncer's hop aimed into it (at a tower in it, or along its edge) comes down outside it;
//              Bouncers held on post 13,3's doorstep, player 1 driving in, never end up inside its tower; and a row of them
//              there (0.9 to 1.2 m off the door) or on 14,-8's doorstep lets player 1 in on every row.
//   touch  - at 844 x 390 with touch: a checkpoint reached with the game's own loop running: the toast shows inside the
//            screen, at most 4 touch buttons, no sideways scroll.
//   sizes  - at 12 sizes (rb-no-names' 7 among them): the checkpoint toast inside the screen, off the aim reticle and the
//            touch buttons; and with the friend's toast up, shown with each of the game's real messages (#300: every one
//            of them, read from robot-battle.html so a new or longer one can't be missed), the two never overlap.
//
// Usage:
//   node scripts/rb-world-checkpoints.mjs                     # ./robot-battle.html: logic, touch, then sizes
//   node scripts/rb-world-checkpoints.mjs --logic             # the logic run only
//   node scripts/rb-world-checkpoints.mjs path/or/url.html --json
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
const runs = logicOnly ? ['logic'] : ['logic', 'touch', 'sizes'];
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-world-checkpoints-'));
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
const HARD_TIMEOUT_MS = 25 * 60 * 1000;   // (25 min: #271 third review's checks, under load) 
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
  const R = window.__rb, G = R.Game, W = R.World, C = R.WORLD.chunk, CP = R.WORLD.checkpoints || { grid: 2, reach: 6 };
  // #271: the safe zone's size and the respawn side's distance (defaulted, so a page without them fails rather than stops)
  const SAFE = CP.safe ?? 15, BACK = CP.back ?? 3, STEEP = R.WORLD.climb.steep, SPAN = R.WORLD.climb.span, MR = R.MECH?.radius ?? 2.3;
  // #271: the ground's grade at a spot, worked out here: the steepest of along x, along z and the two diagonals
  const grade = (x, z) => { const q = Math.SQRT1_2; let g = 0; for (const [a, b] of [[1, 0], [0, 1], [q, q], [q, -q]]) g = Math.max(g, Math.abs(W.h(x + a * SPAN, z + b * SPAN) - W.h(x - a * SPAN, z - b * SPAN)) / (2 * SPAN)); return g; };
  // #271: where a post's mech reboots (the page's own spot; on a page without one, the post plus 3 m on z as before)
  const back = (c) => ({ x: c.bx ?? c.x, z: c.bz ?? c.z + 3 });
  const reload = () => { W.sweep?.(); for (const k of [...W.chunks.keys()]) W.unload(k); W.update(true); W.sweep?.(); };
  const keys = () => Object.keys(localStorage).sort();
  const rec = () => JSON.parse(localStorage.getItem('robotbattle.facts.tester') || 'null');
  const m0 = () => G.humans[0].mech;
  const at = () => ({ x: m0().pos.x, z: m0().pos.z });
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // the world's robots near player 1 sent far off (so none downs it or mends it in a test), and player 1 kept up
  const calm = () => { for (const r of G.robots) if (r.wkey && !G.squad.includes(r) && Math.hypot(r.pos.x - m0().pos.x, r.pos.z - m0().pos.z) < 400) r.pos.x += 5000; };
  // player 1 knocked down, then the frames for its power-down to run out (PLAYER.downTime 8 s, and 1 s more)
  const knock = () => { calm(); R.hurt(0, 1e6); const down = m0().state; const p = at(); for (let i = 0; i < 9; i++) { calm(); R.step(60); } return { down, fell: p, state: m0().state, now: at(), moved: d2(p, at()) }; };
  // the checkpoint posts loaded (the hook; on a page without it, none)
  const cps = () => W.status().checkpoints || [];
  // a checkpoint to reach: the nearest post loaded; on a page without checkpoints, the middle of the nearest checkerboard chunk
  const pick = (skip = []) => { const p = at(), l = cps().filter((c) => !skip.includes(c.key)).sort((a, b) => d2(a, p) - d2(b, p));
    if (l.length) return l[0]; const cx = Math.floor(p.x / C), cz = Math.floor(p.z / C) + 1 + skip.length * 2; const k = ((cx + cz) % 2 + 2) % 2 ? cz + 1 : cz;
    return { key: cx + ',' + k, x: (cx + 0.5) * C, z: (k + 0.5) * C, fake: true }; };
  const reach = (c) => { R.teleport(0, c.x + 2, c.z); calm(); R.step(3); return W.status().checkpoint; };
  const st = (id) => R.state().robots.find((q) => q.id === id);
  // a Quick Fix done through the hooks (as scripts/rb-world-squad-saved.mjs does)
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
  };
  const findFoe = () => {
    for (let k = 0; k < 40; k++) {
      const p = m0().pos, r = G.robots.filter((q) => q.wkey && q.state === 'glitched' && q.type !== 'drone' && !R.ROBOT_TYPES[q.type].noSquad && !R.ROBOT_TYPES[q.type].boss)
        .sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z))[0];
      if (r) return r;
      R.worldGo(p.x + 200, p.z + 37 * (k % 3));
    }
    return null;
  };
  const fixOne = (name) => { const r = findFoe(); if (!r) return { none: true }; R.damage(r.id, 1e6, 'gun'); R.teleport(0, r.pos.x + 2.5, r.pos.z); const c = R.choose(r.id, 'fix', name); const solved = c.ok && solve(r.id); return { id: r.id, ok: c.ok, solved }; };
`;

async function runLogic(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'logic: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);

  // ---- waves, untouched
  let r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.start(0); R.manual(true); R.step(30); R.teleport(0, 20, 14); R.step(2); const k = knock();
    return { wave: G.wave, world: G.world, ...k, cps: (W.status().checkpoints || []).length, cp: W.status().checkpoint ?? null, toast: !!document.querySelector('#cpToast.on') }; })()`);
  ok('waves: knocked down, the mech reboots where it fell; no checkpoint anywhere', r.wave === 1 && !r.world && r.down === 'down' && r.state === 'up' && r.moved < 1 && r.cps === 0 && r.cp === null && !r.toast, r);

  // ---- a world run (a fresh page, as a run starts)
  await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
  r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); window.__k0 = keys(); window.__r0 = Object.keys(rec() || {}).sort();
    return { world: G.world, has: Array.isArray(W.status().checkpoints) }; })()`);
  ok('into the world; World.status().checkpoints there', r.world && r.has, r);

  // ---- the posts: where they stand, and the same after the chunks go and come back
  r = await C.ev(String.raw`(() => { ${H} const seen = new Map(), bad = [];
    for (const [x, z] of [[0, 0], [700, 250], [-900, 600], [300, -1200]]) {
      R.worldGo(x, z); const l = cps(), loaded = [...W.chunks.values()];
      for (const c of l) {
        const cx = Math.floor(c.x / C), cz = Math.floor(c.z / C), ch = W.chunks.get(c.key);
        if (c.key !== cx + ',' + cz) bad.push(['not in its chunk', c]);
        if ((((cx + cz) % CP.grid) + CP.grid) % CP.grid) bad.push(['not a checkerboard chunk', c]);
        if (W.bossAt(cx, cz)) bad.push(['in a boss chunk', c]);
        if (Math.hypot(c.x, c.z) <= CP.from) bad.push(['at the start', c]);
        const own = [...ch.obs, ...ch.props.flatMap((p) => p.obs || [])];
        if (own.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < o.r + 1)) bad.push(['in an obstacle', c]);
        if (W.inCave(c.x, c.z) || W.inTower(c.x, c.z)) bad.push(['in a cave or tower', c]);
        if (c.reached || c.lamp !== 'blue' || !c.beacon) bad.push(['not blue with its beacon before it is reached', c]);
        seen.set(c.key, c.x + ',' + c.z);
      }
      // every checkerboard chunk loaded with no post: only a boss chunk, or the start's (or none fits)
      const without = loaded.filter((ch) => !(((ch.cx + ch.cz) % CP.grid + CP.grid) % CP.grid) && !l.some((c) => c.key === ch.key));
      window.__without = (window.__without || 0) + without.filter((ch) => !W.bossAt(ch.cx, ch.cz) && Math.hypot((ch.cx + 0.5) * C, (ch.cz + 0.5) * C) > 150).length;
      reload(); const again = cps();
      for (const c of l) { const b = again.find((q) => q.key === c.key); if (!b || b.x !== c.x || b.z !== c.z) bad.push(['moved after a reload', c, b]); }
    }
    return { n: seen.size, bad: bad.slice(0, 6), without: window.__without, near: (R.worldGo(0, 0), cps().map((c) => Math.round(Math.hypot(c.x, c.z)))).sort((a, b) => a - b).slice(0, 3) }; })()`);
  ok(`the posts (${r.n}): each in a checkerboard chunk, inside it, off the start, not in a boss chunk, an obstacle, a cave or a tower; blue, beacon on; the same after a reload`, r.n > 20 && r.bad.length === 0, r);
  ok(`almost every checkerboard chunk away from the start has a post (${r.without} without), and one is near the start (${r.near})`, r.without <= 2 && r.near[0] < 160, r);

  // ---- #271: the respawn spot clear, the posts on flat ground (Daniel's 2026-12-02 choice 2 B)
  r = await C.ev(String.raw`(() => { ${H} const bad = [], steep = [], seen = new Set(), without = [];
    let n = 0, first = null;
    // the 7 spread-out spots, then up to 14 summit chunks on the checkerboard (the steep mountain and snow ones), where a
    // chunk with no flat spot, so no post, is likeliest
    const summits = R.worldSummits(4000).filter((t) => !((((t.cx + t.cz) % CP.grid) + CP.grid) % CP.grid) && !W.bossAt(t.cx, t.cz)).slice(0, 14);
    for (const [x, z] of [[0, 0], [700, 250], [-900, 600], [300, -1200], [-1500, -1500], [1800, -400], [-300, 2000], ...summits.map((t) => [(t.cx + 0.5) * C, (t.cz + 0.5) * C])]) {
      R.worldGo(x, z);
      for (const c of cps()) {
        if (seen.has(c.key)) continue; seen.add(c.key); n++;
        const b = back(c), d = d2(b, c), o = R.obstacles.find((o) => Math.hypot(o.x - b.x, o.z - b.z) < o.r + MR);
        if (c.key === '1,1') first = { b, d: Math.round(d * 100) / 100, o: o ? { x: o.x, z: o.z, r: o.r } : null };
        if (o || d > BACK + 0.5 || d < 1 || W.inTower(b.x, b.z, -1) || W.inCave(b.x, b.z, -1)) bad.push({ key: c.key, b, d, o: o && { x: o.x, z: o.z, r: o.r } });
        const g = grade(c.x, c.z), gb = grade(b.x, b.z);
        if (g > STEEP + 1e-6 || gb > STEEP + 1e-6) steep.push({ key: c.key, g: Math.round(g * 100) / 100, gb: Math.round(gb * 100) / 100 });
      }
      // a checkerboard chunk away from the start, not a boss's, with no post: its middle's ground (the scan's spots) is steep
      for (const ch of W.chunks.values()) {
        if ((((ch.cx + ch.cz) % CP.grid) + CP.grid) % CP.grid || W.bossAt(ch.cx, ch.cz) || ch.cp || Math.hypot((ch.cx + 0.5) * C, (ch.cz + 0.5) * C) <= 150) continue;
        const mx = (ch.cx + 0.5) * C, mz = (ch.cz + 0.5) * C, sc = CP.scan ?? 6, o = CP.out ?? 36; let all = 0, flat = 0;
        for (let i = -o; i <= o; i += sc) for (let j = -o; j <= o; j += sc) { all++; if (grade(mx + i, mz + j) <= STEEP) flat++; }
        without.push({ key: ch.key, flat, all, place: W.place(mx, mz) });
      }
    }
    return { n, bad: bad.slice(0, 6), nBad: bad.length, first, steep: steep.slice(0, 6), nSteep: steep.length, without: [...new Map(without.map((w) => [w.key, w])).values()], summits: summits.length }; })()`);
  ok(`every post's respawn spot (${r.n} posts) is clear of every obstacle (its radius and the mech's), out of towers and caves, ${'3'} m or so from the post; post 1,1 by the start too (${JSON.stringify(r.first)})`, r.n > 40 && r.nBad === 0 && r.first && !r.first.o, r);
  ok(`every post and its respawn spot stand on ground no steeper than climb.steep (${r.nSteep} steeper)`, r.n > 40 && r.nSteep === 0, r);
  ok(`a checkerboard chunk with no post (not a boss's, away from the start: ${r.without.length}, ${r.summits} summit chunks visited) has steep ground round its middle: fewer than half its scan spots flat`, r.without.every((w) => w.flat < w.all / 2), r);

  // ---- knocked down before any checkpoint: where it fell
  r = await C.ev(String.raw`(() => { ${H} R.worldGo(-260, 410); calm(); R.step(2); return { cp: W.status().checkpoint ?? null, ...knock() }; })()`);
  ok('knocked down before any checkpoint is reached: it reboots where it fell', r.cp === null && r.down === 'down' && r.state === 'up' && r.moved < 1, r);

  // ---- reach A, drive on, knocked down: back at A
  r = await C.ev(String.raw`(() => { ${H} R.worldGo(150, 150); const A = pick(); window.__A = A; const cp = reach(A); R.render();
    const s = cps().find((c) => c.key === A.key), toast = document.querySelector('#cpToast.on'), tr = toast?.getBoundingClientRect();
    R.worldGo(A.x + 400, A.z + 150); const far = Math.round(d2(at(), A)), aLoaded = W.chunks.has(A.key);
    const k = knock(); R.step(2);
    return { A, cp, s, toast: !!toast, text: toast?.textContent, svg: !!toast?.querySelector('svg'), tr: tr && [tr.left, tr.top, tr.right, tr.bottom], far, aLoaded, ...k, dA: d2(at(), A), loaded: W.chunks.has(A.key), cps: cps().length, status: W.status().checkpoint }; })()`);
  ok('reach checkpoint A: it is player 1\'s checkpoint, green, its beacon off, the toast (the flag icon, "Checkpoint!") shows', !r.A.fake && r.cp?.key === r.A.key && r.s?.reached && r.s?.lamp === 'green' && r.s?.beacon === false && r.toast && /Checkpoint/.test(r.text) && r.svg, r);
  ok(`drive on ${r.far} m (A's chunk unloaded), knocked down: it reboots back at A, powered up, the chunks round it loaded`, r.far > 350 && !r.aLoaded && r.down === 'down' && r.state === 'up' && r.dA < 4 && r.loaded && r.cps > 0, r);

  // ---- reach B: back at B; A touched again: back at A
  r = await C.ev(String.raw`(() => { ${H} const A = window.__A; R.worldGo(A.x + 250, A.z - 200); const B = pick([A.key]); const cp = reach(B);
    R.worldGo(B.x - 380, B.z + 120); const k1 = knock(); const dB = d2(at(), B);
    R.worldGo(A.x, A.z + 30); const cpA = reach(A); R.worldGo(A.x + 300, A.z + 300); const k2 = knock(); const dA = d2(at(), A);
    return { A: A.key, B: B.key, fake: !!B.fake, cp: cp?.key, k1, dB, cpA: cpA?.key, k2, dA, reached: W.status().cpReached }; })()`);
  ok('reach B, knocked down far off: back at B', !r.fake && r.cp === r.B && r.k1.down === 'down' && r.k1.state === 'up' && r.dB < 4, r);
  ok('A touched again is the checkpoint again: knocked down, back at A', r.cpA === r.A && r.k2.state === 'up' && r.dA < 4 && r.reached >= 2, r);

  // ---- a squadmate comes back with the mech
  r = await C.ev(String.raw`(() => { ${H} const f = fixOne('Bolt'); R.step(2); const A = window.__A; R.worldGo(A.x, A.z + 30); reach(A);
    R.worldGo(A.x - 350, A.z - 250); const k = knock(); R.step(2); const mate = G.squad.find((q) => q.id === f.id);
    return { f, n: G.squad.length, dA: d2(at(), A), k, mate: mate && Math.round(Math.hypot(mate.pos.x - m0().pos.x, mate.pos.z - m0().pos.z)), ys: mate && Math.round((mate.pos.y - R.World.h(mate.pos.x, mate.pos.z)) * 10) / 10 }; })()`);
  ok(`a squadmate fixed in the world comes back beside the mech at the checkpoint (${r.mate} m off)`, r.f?.solved && r.n >= 1 && r.dA < 4 && r.k.state === 'up' && r.mate != null && r.mate < 16, r);

  // ---- saves
  r = await C.ev(String.raw`(() => { ${H} return { k0: window.__k0, k1: keys(), r0: window.__r0, r1: Object.keys(rec() || {}).sort(), cpInSave: /checkpoint|cpReached/i.test(JSON.stringify(Object.fromEntries(keys().map((k) => [k, localStorage.getItem(k)])))) }; })()`);
  ok('the storage keys the same, nothing new in the record, no checkpoint saved', JSON.stringify(r.k0) === JSON.stringify(r.k1) && JSON.stringify(r.r0.filter((k) => r.r1.includes(k))) === JSON.stringify(r.r0) && r.r1.every((k) => r.r0.includes(k) || !/checkpoint|^cp/i.test(k)) && !r.cpInSave, r);
  // ---- #271: the safe zone round each post (Daniel's 2026-12-02 choice 1 C)
  // (robots dropped by the hook, so calm() leaves them be; player 1 far off for a roaming one, at the post for a chasing one.
  // The squad is held 300 m off, so no squadmate's shove (a push, not the robot's own step) moves one in)
  r = await C.ev(String.raw`(() => { ${H} R.worldGo(150, 150); calm(); const P = pick(); const out = { P: P.key };
    const near = (id) => { const q = G.robots.find((r) => r.id === id); return q ? Math.hypot(q.pos.x - P.x, q.pos.z - P.z) : null; };
    const drop = (type, d, a) => { const s = [].concat(R.spawn(type, P.x + Math.cos(a) * d, P.z + Math.sin(a) * d))[0]; const q = G.robots.find((r) => r.id === s.id); q.home = { x: P.x, z: P.z }; return q; };
    // player 1 kept topped up: a knock-down would reboot it (and the squad with it) at the post, right by the robot
    const full = () => { m0().health = m0().maxHealth; };
    const park = () => { for (const m of G.squad) { m.pos.x = P.x + 300; m.pos.z = P.z + 300; } };
    const run = (q, secs) => { let min = Infinity, start = near(q.id), rock = null; for (let i = 0; i < secs * 4; i++) { calm(); full(); park(); R.step(15); const d = near(q.id); if (d != null && d < min) { min = d; rock = R.obstacles.filter((o) => Math.hypot(o.x - q.pos.x, o.z - q.pos.z) < o.r + q.spec.radius + 0.3).length; } } return { start: Math.round(start * 10) / 10, min: Math.round(min * 10) / 10, kept: q.cpKept || 0, left: q.cpLeft || 0, rock }; };
    const gone = (q) => { const i = G.robots.indexOf(q); if (i >= 0) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; };
    // roaming: home at the post, player 1 110 m off (out of notice), 60 s
    R.teleport(0, P.x + 110, P.z); R.step(2); out.loaded = W.cps ? W.cps.has(P.key) : null;
    let q = drop('charger', SAFE + 6, 0.7); out.roam = run(q, 60); gone(q);
    // one that came out inside the zone (6 m off): it only goes out. Player 1 held 110 m off (and with it the squad, which
    // comes back beside the mech; their pushes are not the robot's own steps)
    const away = () => { full(); if (Math.hypot(m0().pos.x - P.x, m0().pos.z - P.z) < 100) R.teleport(0, P.x + 110, P.z); };
    out.upAtInside = m0().state; q = drop('charger', 6, 2.1); const s0 = near(q.id); let lo = Infinity; let tr = null; for (let i = 0; i < 120; i++) { const pr = { x: q.pos.x, z: q.pos.z, d: near(q.id), mech: m0().state }; calm(); away(); park(); R.step(15); const d = near(q.id); if (!tr && d < s0 - 0.3) tr = { i, pr, d, st: q.state, mode: q.ai?.mode, kept: q.cpKept, squad: G.squad.map((m) => Math.round(Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z))), mech: Math.round(Math.hypot(m0().pos.x - q.pos.x, m0().pos.z - q.pos.z)), mst: m0().state, obs: R.obstacles.filter((o) => Math.hypot(o.x - q.pos.x, o.z - q.pos.z) < o.r + 4).length }; lo = Math.min(lo, d); } window.__tr = tr;
    out.inside = { tr: window.__tr, start: Math.round(s0 * 10) / 10, min: Math.round(lo * 10) / 10, end: Math.round(near(q.id) * 10) / 10 }; gone(q);
    // chasing: player 1 at the post, a charger 30 m off comes for them, 30 s
    R.teleport(0, P.x + 1.5, P.z); R.step(2); q = drop('charger', 30, 4.0); out.chase = run(q, 30); out.chaseMode = q.ai?.mode; gone(q);
    // a Bouncer hopping at player 1 at the post, 30 s
    R.teleport(0, P.x + 1.5, P.z); R.step(2); q = drop('bouncer', 26, 5.2);
    { const dd = (x, z) => Math.round(Math.hypot(x - P.x, z - P.z) * 100) / 100; let tr = null, prev = null, min = Infinity;
      for (let f = 0; f < 30 * 60; f++) { if (f % 15 === 0) { calm(); full(); park(); } const A = q.air; const pv = { f, d: dd(q.pos.x, q.pos.z), air: A ? { from: dd(A.from.x, A.from.z), to: dd(A.to.x, A.to.z), u: Math.round(A.u * 100) / 100, stopped: A.stopped, body: !!A.body } : null, mode: q.ai?.mode, kept: q.cpKept || 0, left: q.cpLeft || 0, sp: Math.round((q.speed || 0) * 10) / 10, push: Math.round(Math.hypot(q.push?.x || 0, q.push?.z || 0) * 10) / 10 };
        R.step(1); const d = dd(q.pos.x, q.pos.z); min = Math.min(min, d); if (!tr && d < SAFE - 0.5) tr = { prev2: prev, prev: pv, d, air: !!q.air, mode: q.ai?.mode }; prev = pv; }
      out.hop = { start: 26, min: Math.round(min * 10) / 10, kept: q.cpKept || 0, left: q.cpLeft || 0, tr }; } gone(q);
    out.mech = m0().state; out.safe = SAFE;
    return out; })()`);
  ok(`a roaming robot whose home is the post keeps out of its safe zone (closest ${r.roam?.min} m of ${r.safe})`, r.loaded !== false && r.roam && r.roam.min >= r.safe - 0.5, r);
  ok(`a robot that came out inside the safe zone only goes out (from ${r.inside?.start} m, closest ${r.inside?.min} m)`, r.inside && r.inside.min >= r.inside.start - 0.3, r);
  ok(`a robot chasing player 1 at the post stops at the safe zone's edge (closest ${r.chase?.min} m)`, r.chase && r.chase.min >= r.safe - 1, r);
  ok(`a Bouncer hopping at player 1 at the post comes down outside the safe zone (closest ${r.hop?.min} m)`, r.hop && r.hop.min >= r.safe - 1.5, r);
  // ---- #271 (first review): a robot in the zone is never frozen there. Pushed in by player 1's mech (separate(), its home
  // not the post), pressed on a rock at the zone's edge, dropped inside (four types), and a Sniper by player 1 at the post:
  // each walks out, and none stands still. Distances every 5 s
  r = await C.ev(String.raw`(() => { ${H} R.worldGo(150, 150); calm(); const out = { safe: SAFE };
    const posts = cps().sort((a, b) => d2(a, at()) - d2(b, at())).slice(0, 2);
    const full = () => { m0().health = m0().maxHealth; };
    const park = () => { for (const m of G.squad) { m.pos.x = m0().pos.x + 300; m.pos.z = m0().pos.z + 300; } };
    const dist = (q, P) => Math.round(Math.hypot(q.pos.x - P.x, q.pos.z - P.z) * 10) / 10;
    const gone = (q) => { if (G.robots.includes(q)) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; };
    const mk = (type, x, z) => { const s = [].concat(R.spawn(type, x, z))[0]; return G.robots.find((r) => r.id === s.id); };
    // player 1 110 m off the post, its squad parked; secs of steps; the distance every 5 s, the path walked, the frames undone
    const away = (P) => { full(); if (Math.hypot(m0().pos.x - P.x, m0().pos.z - P.z) < 100) R.teleport(0, P.x + 110, P.z); };
    const watch = (q, P, secs, keep = () => away(P)) => { const ds = [dist(q, P)]; let walk = 0, px = q.pos.x, pz = q.pos.z, k0 = q.cpKept || 0, outAt = null;
      for (let i = 1; i <= secs * 4; i++) { calm(); keep(); park(); R.step(15); walk += Math.hypot(q.pos.x - px, q.pos.z - pz); px = q.pos.x; pz = q.pos.z;
        if (outAt == null && dist(q, P) >= SAFE - 0.5) outAt = i / 4; if (i % 20 === 0) ds.push(dist(q, P)); }
      return { type: q.type, ds, walk: Math.round(walk * 10) / 10, kept: (q.cpKept || 0) - k0, outAt }; };
    // pushed in: a charger just outside the edge, player 1's mech driven into it from outside, towards the post, a step at a time
    out.pushed = [];
    for (const P of posts) for (const a of [0.4, 1.9, 3.5, 5.0]) {
      const ux = Math.cos(a), uz = Math.sin(a); R.teleport(0, P.x + ux * 140, P.z + uz * 140); R.step(2);
      const q = mk('charger', P.x + ux * (SAFE + 1), P.z + uz * (SAFE + 1)); q.home = { x: P.x + ux * 60, z: P.z + uz * 60 };
      for (let s = SAFE + 1 + MR + q.spec.radius - 1; s > 8; s -= 0.5) { m0().pos.x = P.x + ux * s; m0().pos.z = P.z + uz * s; full(); park(); R.step(1); }
      const d0 = dist(q, P); R.teleport(0, P.x + 110, P.z); R.step(1);
      out.pushed.push({ post: P.key, a, d0, ...watch(q, P, 60) }); gone(q);
    }
    // a rock by the zone's edge: a charger touching it on the post's side, its push out of the rock towards the post
    out.rock = [];
    for (const P of posts) for (const o of R.obstacles.filter((o) => { const D = Math.hypot(o.x - P.x, o.z - P.z); return o.r > 1 && D - o.r > SAFE - 1 && D - o.r < SAFE + 2.5; }).slice(0, 3)) {
      const D = Math.hypot(o.x - P.x, o.z - P.z), ux = (o.x - P.x) / D, uz = (o.z - P.z) / D;
      R.teleport(0, P.x - ux * 110, P.z - uz * 110); R.step(2);
      const s0 = Math.max(SAFE + 0.3, D - o.r - 1); const q = mk('charger', P.x + ux * s0, P.z + uz * s0); q.pos.x = P.x + ux * s0; q.pos.z = P.z + uz * s0; q.home = { x: o.x + ux * 40, z: o.z + uz * 40 };
      const touch = Math.hypot(q.pos.x - o.x, q.pos.z - o.z) < o.r + q.spec.radius;
      out.rock.push({ post: P.key, rock: [Math.round(o.x * 10) / 10, Math.round(o.z * 10) / 10, Math.round(o.r * 10) / 10], touch, ...watch(q, P, 30, () => { full(); }) }); gone(q);
    }
    // dropped 5 to 11 m from the post, player 1 away: four types
    out.dropped = [];
    for (const P of posts) for (const [k, type] of ['charger', 'sniper', 'bouncer', 'ninja'].entries()) for (const d of [5, 11]) {
      const a = k * 1.6 + d * 0.3; R.teleport(0, P.x + 110, P.z); R.step(2);
      const q = mk(type, P.x + Math.cos(a) * d, P.z + Math.sin(a) * d);
      out.dropped.push({ post: P.key, d, ...watch(q, P, 20) }); gone(q);
    }
    // a Sniper 5 m off player 1 stood at the post: it walks out, and the damage it does player 1 while it's in the zone
    out.sniper = [];
    for (const P of posts) for (const a of [0.8, 2.6, 4.4]) {
      R.teleport(0, P.x + 1.5, P.z); R.step(2); const q = mk('sniper', P.x + Math.cos(a) * 5, P.z + Math.sin(a) * 5); let hurtIn = 0, wasIn = true; const at0 = [];
      // (the shots it fires counted at the gun, Bullets.fire, while it's in the zone; the damage player 1 takes meanwhile, from
      // anything, shown too)
      const B = R.Bullets, fire0 = B.fire; let shotsIn = 0; B.fire = function (from, dir, owner, ...rest) { if (owner === q && dist(q, P) < SAFE) shotsIn++; return fire0.call(this, from, dir, owner, ...rest); };
      const w = watch(q, P, 20, () => { if (wasIn && m0().health < m0().maxHealth) { hurtIn += m0().maxHealth - m0().health; at0.push(dist(q, P)); } wasIn = dist(q, P) < SAFE; if (Math.hypot(m0().pos.x - P.x, m0().pos.z - P.z) > 3) R.teleport(0, P.x + 1.5, P.z); full(); });
      B.fire = fire0; w.shotsIn = shotsIn;
      out.sniper.push({ post: P.key, hurtIn: Math.round(hurtIn), hurtAt: at0, ...w }); gone(q); for (let i = 0; i < 12; i++) { full(); R.step(15); }   // (its shots still in the air land before the next)
    }
    out.mech = m0().state;
    return out; })()`);
  {
    const p = r.pushed || [], inn = p.filter((x) => x.d0 < r.safe - 1);
    ok(`a robot pushed into the safe zone by player 1's mech walks out within 20 s and doesn't stand still (${inn.length} of ${p.length} pushed in, to ${inn.map((x) => x.d0)} m; out after ${inn.map((x) => x.outAt)} s)`,
      inn.length >= 3 && inn.every((x) => x.outAt != null && x.outAt <= 20 && x.walk > 5), r.pushed);
    ok(`a robot pushed against the zone's edge but not in (${p.length - inn.length}) isn't frozen there: it walks more than 5 m in 60 s`, p.filter((x) => x.d0 >= r.safe - 1).every((x) => x.walk > 5), r.pushed);
    const k = r.rock || [];
    ok(`a robot pressed on a rock at the zone's edge (${k.filter((x) => x.touch).length} touching) isn't held in it: it walks more than 5 m in 30 s, and isn't put back every frame (${k.map((x) => x.kept)} of 1800)`,
      k.filter((x) => x.touch).length >= 1 && k.every((x) => x.walk > 5 && x.kept < 900 && Math.min(...x.ds) >= r.safe - 3), r.rock);
    const d = r.dropped || [];
    ok(`robots dropped 5 to 11 m from a post (${d.length}: charger, sniper, bouncer, ninja) all walk out within 20 s (out after ${d.map((x) => x.outAt)} s)`, d.length >= 8 && d.every((x) => x.outAt != null && x.walk > 0.5), r.dropped);
    const s = r.sniper || [];
    ok(`a Sniper dropped 5 m from player 1 at the post walks out of the zone within 10 s (${s.map((x) => x.outAt)} s) without firing on its way (shots in the zone ${s.map((x) => x.shotsIn)}; player 1's damage meanwhile from anything ${s.map((x) => x.hurtIn)}), its distances ${s.map((x) => x.ds.join('/')).join(', ')}`, s.length >= 3 && s.every((x) => x.outAt != null && x.outAt <= 10 && x.shotsIn === 0), r.sniper);
  }
  // ---- #271 (second review): a robot walking out of the zone with a rock (or two) between it and the edge isn't held
  // there: it goes round. The review's own spots (a Ninja wedged between two rocks at post 1,1, 6 m out on bearing 5.85 rad;
  // a Sniper pressed on a rock at post 6,2, 7 m out on 3.7 rad), a Charger shoved in by player 1's mech from 16 bearings at
  // post 1,1, a Charger pressed square on each rock in three posts' zones (on the post's side, touching), and 72 robots
  // dropped 5 to 11 m in round three posts (four types). Each must be out within 20 s, having walked, and not put back on
  // most of the frames watched (to 5 s after it's out)
  r = await C.ev(String.raw`(() => { ${H} calm(); const out = { safe: SAFE };
    const full = () => { m0().health = m0().maxHealth; };
    const park = () => { for (const m of G.squad) { m.pos.x = m0().pos.x + 300; m.pos.z = m0().pos.z + 300; } };
    const dist = (q, P) => Math.round(Math.hypot(q.pos.x - P.x, q.pos.z - P.z) * 10) / 10;
    const gone = (q) => { if (G.robots.includes(q)) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; };
    const mk = (type, x, z) => { const s = [].concat(R.spawn(type, x, z))[0]; const q = G.robots.find((r) => r.id === s.id); q.pos.x = x; q.pos.z = z; q.pos.y = W.h(x, z); return q; };
    const away = (P) => { full(); if (Math.hypot(m0().pos.x - P.x, m0().pos.z - P.z) < 100) R.teleport(0, P.x + 110, P.z); };
    // (watched until 5 s after it's out, or secs: the frames it was put back by cpKeep, out of all the frames watched)
    const watch = (q, P, secs) => { let walk = 0, px = q.pos.x, pz = q.pos.z, k0 = q.cpKept || 0, outAt = null, n = 0;
      for (let i = 1; i <= secs * 4 && (outAt == null || i / 4 < outAt + 5); i++) { calm(); away(P); park(); R.step(15); n = i; walk += Math.hypot(q.pos.x - px, q.pos.z - pz); px = q.pos.x; pz = q.pos.z;
        if (outAt == null && dist(q, P) >= SAFE - 0.5) outAt = i / 4; }
      return { type: q.type, end: dist(q, P), walk: Math.round(walk * 10) / 10, kept: (q.cpKept || 0) - k0, frames: n * 15, outAt, at: [Math.round(q.pos.x * 100) / 100, Math.round(q.pos.z * 100) / 100] }; };
    const post = (key) => { const [cx, cz] = key.split(',').map(Number); R.worldGo((cx + 0.5) * C + 110, (cz + 0.5) * C); calm(); R.step(2); return cps().find((c) => c.key === key) || null; };
    const KEYS = ['1,1', '6,2', '7,1'];
    out.posts = KEYS.map((k) => { const P = post(k); return P && { key: k, x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10 }; });
    // the review's two spots
    out.spots = [];
    for (const [key, type, d, a] of [['1,1', 'ninja', 6, 5.85], ['6,2', 'sniper', 7, 3.7]]) {
      const P = post(key); if (!P) { out.spots.push({ key, none: true }); continue; }
      const q = mk(type, P.x + Math.cos(a) * d, P.z + Math.sin(a) * d);
      out.spots.push({ key, d, a, ...watch(q, P, 20) }); gone(q);
    }
    // shoved in: a charger 16 m from post 1,1, player 1's mech driven into it from outside, towards the post, from 16 bearings
    out.shoved = [];
    { const P = post('1,1');
      for (let j = 0; P && j < 16; j++) {
        const a = j * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a); R.teleport(0, P.x + ux * 140, P.z + uz * 140); R.step(2);
        const q = mk('charger', P.x + ux * 16, P.z + uz * 16); q.home = { x: P.x + ux * 60, z: P.z + uz * 60 };
        for (let s = 16 + MR + q.spec.radius - 1; s > 6; s -= 0.5) { m0().pos.x = P.x + ux * s; m0().pos.z = P.z + uz * s; full(); park(); R.step(1); }
        const d0 = dist(q, P); R.teleport(0, P.x + 110, P.z); R.step(1);
        out.shoved.push({ a: Math.round(a * 100) / 100, d0, ...watch(q, P, 20) }); gone(q);
      } }
    // pressed square on a rock inside a zone, on the post's side of it, touching: the rock is between it and the edge
    out.rocks = [];
    for (const key of KEYS) { const P = post(key); if (!P) continue;
      for (const o of R.obstacles.filter((o) => { const D = Math.hypot(o.x - P.x, o.z - P.z); return !o.wall && o.r > 0.8 && D - o.r > 4 && D + o.r < SAFE + 1; })) {
        const D = Math.hypot(o.x - P.x, o.z - P.z), ux = (o.x - P.x) / D, uz = (o.z - P.z) / D;
        const q = mk('charger', o.x - ux * (o.r + 1.6), o.z - uz * (o.r + 1.6)); const s0 = D - o.r - q.spec.radius; q.pos.x = P.x + ux * s0; q.pos.z = P.z + uz * s0;
        q.legHeading = Math.atan2(-ux, -uz); q.home = { x: P.x + ux * 50, z: P.z + uz * 50 };
        out.rocks.push({ key, rock: [Math.round(o.x * 10) / 10, Math.round(o.z * 10) / 10, Math.round(o.r * 10) / 10], d0: dist(q, P), ...watch(q, P, 20) }); gone(q);
      } }
    // dropped: three posts, four types, six spots 5 to 11 m in
    out.dropped = [];
    for (const key of KEYS) { const P = post(key); if (!P) continue;
      for (const [k, type] of ['charger', 'sniper', 'bouncer', 'ninja'].entries()) for (const [j, d] of [5, 6, 7, 8, 10, 11].entries()) {
        const a = j * 1.05 + k * 0.4; const q = mk(type, P.x + Math.cos(a) * d, P.z + Math.sin(a) * d);
        const w = watch(q, P, 20); out.dropped.push({ key, d, a: Math.round(a * 100) / 100, ...w }); gone(q);
      } }
    out.mech = m0().state;
    return out; })()`);
  {
    const good = (x) => x.outAt != null && x.outAt <= 20 && x.walk > 0.5 && x.kept < x.frames / 2;
    const bad = (l) => l.filter((x) => !good(x)).map((x) => ({ key: x.key, type: x.type, d: x.d ?? x.d0, a: x.a, end: x.end, walk: x.walk, kept: x.kept, at: x.at, rock: x.rock }));
    const sp = r.spots || [];
    ok(`the review's two spots: a Ninja between two rocks at post 1,1 and a Sniper on a rock at post 6,2 walk out within 20 s (out after ${sp.map((x) => x.outAt)} s, put back ${sp.map((x) => x.kept + ' of ' + x.frames)} frames)`, sp.length === 2 && sp.every((x) => !x.none && good(x)), r.spots);
    const sh = r.shoved || [], shIn = sh.filter((x) => x.d0 < r.safe - 1);
    ok(`a Charger shoved into the zone by player 1's mech from 16 bearings at post 1,1 (${shIn.length} pushed in, to ${shIn.map((x) => x.d0)} m) all walk out within 20 s (out after ${sh.map((x) => x.outAt)} s)`, sh.length === 16 && shIn.length >= 8 && sh.every(good), bad(sh));
    const rk = r.rocks || [];
    ok(`a Charger pressed square on a rock inside a zone, the rock between it and the edge (${rk.length} rocks round 3 posts) walks out round it within 20 s (out after ${rk.map((x) => x.outAt)} s)`, rk.length >= 3 && rk.every(good), bad(rk));
    const dr = r.dropped || [];
    ok(`72 robots dropped 5 to 11 m in round 3 posts (charger, sniper, bouncer, ninja) all walk out within 20 s (the slowest after ${Math.max(...dr.map((x) => x.outAt ?? 99))} s)`, dr.length === 72 && dr.every(good), bad(dr));
  }
  // ---- #271 (third review): with no way out clear at all, a robot isn't held on one spot. A Ninja or a Minion inside the
  // tower whose corner reaches into post 4,4's zone (every bearing from there ends in the tower or hits its wall: it
  // leaned on the wall for good) goes out by the tower's door; a Knight shoved in among the rocks at post 1,1 from 16
  // bearings (all 12 bearings blocked: it steered at the clearest spot alone, for good) tries each way in turn. Each must
  // be out within 20 s, having walked, and not put back on most of the frames watched
  r = await C.ev(String.raw`(() => { ${H} calm(); const out = { safe: SAFE };
    const full = () => { m0().health = m0().maxHealth; };
    const park = () => { for (const m of G.squad) { m.pos.x = m0().pos.x + 300; m.pos.z = m0().pos.z + 300; } };
    const dist = (q, P) => Math.round(Math.hypot(q.pos.x - P.x, q.pos.z - P.z) * 10) / 10;
    const gone = (q) => { if (G.robots.includes(q)) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; };
    const mk = (type, x, z) => { const s = [].concat(R.spawn(type, x, z))[0]; const q = G.robots.find((r) => r.id === s.id); q.pos.x = x; q.pos.z = z; q.pos.y = W.h(x, z); return q; };
    const away = (P) => { full(); if (Math.hypot(m0().pos.x - P.x, m0().pos.z - P.z) < 100) R.teleport(0, P.x + 110, P.z); };
    const watch = (q, P, secs) => { let walk = 0, px = q.pos.x, pz = q.pos.z, k0 = q.cpKept || 0, outAt = null, n = 0;
      for (let i = 1; i <= secs * 4 && (outAt == null || i / 4 < outAt + 5); i++) { calm(); away(P); park(); R.step(15); n = i; walk += Math.hypot(q.pos.x - px, q.pos.z - pz); px = q.pos.x; pz = q.pos.z;
        if (outAt == null && dist(q, P) >= SAFE - 0.5) outAt = i / 4; }
      return { type: q.type, end: dist(q, P), walk: Math.round(walk * 10) / 10, kept: (q.cpKept || 0) - k0, frames: n * 15, outAt, at: [Math.round(q.pos.x * 100) / 100, Math.round(q.pos.z * 100) / 100] }; };
    const post = (key) => { const [cx, cz] = key.split(',').map(Number); R.worldGo((cx + 0.5) * C + 110, (cz + 0.5) * C); calm(); R.step(2); return cps().find((c) => c.key === key) || null; };
    // in the tower: the spots inside it (clear of its walls by the robot's radius and a metre) and inside the zone, 5 spread out
    out.tower = []; out.towers = [];
    { const P = post('4,4');
      if (P) {
        const ts = new Set();
        for (let x = -SAFE; x <= SAFE; x += 1) for (let z = -SAFE; z <= SAFE; z += 1) { if (Math.hypot(x, z) >= SAFE) continue; const t = W.inTower(P.x + x, P.z + z, 0); if (t) ts.add(t); }
        out.towers = [...ts].map((t) => ({ x: t.x, z: t.z, w: t.w }));
        for (const type of ['ninja', 'minion']) {
          const rad = R.ROBOT_TYPES[type]?.spec?.radius ?? 1.5, spots = [];
          for (const t of ts) for (let x = -t.w / 2; x <= t.w / 2; x += 0.5) for (let z = -t.w / 2; z <= t.w / 2; z += 0.5) {
            const X = t.x + x, Z = t.z + z, D = Math.hypot(X - P.x, Z - P.z);
            if (D < SAFE - 1 && D > 3 && W.inTower(X, Z, rad + 1) === t && !R.obstacles.some((o) => Math.hypot(o.x - X, o.z - Z) < o.r + rad + 0.3)) spots.push({ X, Z, D });
          }
          spots.sort((a, b) => a.D - b.D);
          for (let j = 0; j < Math.min(5, spots.length); j++) {
            const sp = spots[Math.floor(j * (spots.length - 1) / Math.max(1, Math.min(5, spots.length) - 1))];
            const q = mk(type, sp.X, sp.Z); if (!W.inTower(q.pos.x, q.pos.z, 0)) { gone(q); continue; }
            q.legHeading = Math.atan2(-(P.x - q.pos.x), -(P.z - q.pos.z));
            out.tower.push({ key: '4,4', d0: dist(q, P), ...watch(q, P, 20) }); gone(q);
          }
        }
      } }
    // the Knight shoved in at post 1,1 from 16 bearings: player 1 driven at it (W held, facing the post) for 8 s, then off
    out.knight = [];
    { const P = post('1,1');
      for (let j = 0; P && j < 16; j++) {
        const a = j * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a); R.teleport(0, P.x + ux * 140, P.z + uz * 140); R.step(2);
        const q = mk('knight', P.x + ux * (SAFE + 1), P.z + uz * (SAFE + 1)); const rad = q.spec.radius; q.pos.x = P.x + ux * (SAFE + rad); q.pos.z = P.z + uz * (SAFE + rad); q.home = { x: P.x + ux * 60, z: P.z + uz * 60 };
        const s0 = SAFE + rad + MR + rad + 1; R.teleport(0, P.x + ux * s0, P.z + uz * s0); let min = 99;
        R.hold('KeyW', true);
        for (let i = 0; i < 480; i++) { const m = m0(); m.legHeading = Math.atan2(-(P.x - m.pos.x), -(P.z - m.pos.z)); full(); park(); R.step(1); min = Math.min(min, dist(q, P)); }
        R.hold('KeyW', false); const d0 = dist(q, P); R.teleport(0, P.x + 110, P.z); R.step(1);
        out.knight.push({ key: '1,1', a: Math.round(a * 100) / 100, min, d0, ...watch(q, P, 20) }); gone(q);
      } }
    // no way out clear at all (every line blocked, as among the rocks round post 1,1 or behind a tower's wall): the ways a
    // Knight in the zone is given one after another (cpWay, each time the last got it no nearer) aren't one spot over and
    // over (it took the clearest one alone, every time, and leaned on it for good)
    out.walled = null;
    { const P = post('1,1');
      if (P) { R.teleport(0, P.x + 110, P.z); R.step(1); const q = mk('knight', P.x - 4, P.z + 6), c = W.cpIn(q.pos.x, q.pos.z), room = W.cpRoom, seen = new Set();
        W.cpRoom = function (px, pz, x, z, Rr) { return room.call(this, px, pz, x, z, Rr) - 1000; };
        try { let o = W.cpWay(q, c, 0); for (let i = 0; i < 12; i++) { seen.add(Math.round(o.x) + ',' + Math.round(o.z)); o = W.cpWay(q, c, o.k + 1, o.m); } } finally { W.cpRoom = room; }
        out.walled = { ways: seen.size, in: !!c }; gone(q); } }
    return out; })()`);
  {
    const good = (x) => x.outAt != null && x.outAt <= 20 && x.walk > 0.5 && x.kept < x.frames / 2;
    const bad = (l) => l.filter((x) => !good(x)).map((x) => ({ key: x.key, type: x.type, d: x.d0, a: x.a, end: x.end, walk: x.walk, kept: x.kept, at: x.at }));
    const tw = r.tower || [];
    ok(`a Ninja or Minion inside the tower whose corner reaches into post 4,4's zone (${tw.length} spots, ${tw.map((x) => x.d0)} m from the post) walks out within 20 s (out after ${tw.map((x) => x.outAt)} s)`, tw.length >= 4 && tw.every(good), { towers: r.towers, bad: bad(tw) });
    const kn = r.knight || [], knIn = kn.filter((x) => x.d0 < r.safe - 1);
    ok(`a Knight shoved into the zone at post 1,1 by player 1's mech driven at it from 16 bearings (${knIn.length} pushed in, to ${knIn.map((x) => x.d0)} m) all walk out within 20 s (out after ${kn.map((x) => x.outAt)} s)`, kn.length === 16 && knIn.length >= 2 && kn.every(good), bad(kn));
    const wl = r.walled;
    ok(`with no way out of the zone clear at all, a Knight is given each way in turn, not one spot over and over (${r.walled?.ways} different ways in 12 tries)`, r.walled?.in && r.walled.ways >= 6, r.walled);
  }
  // ---- #271 (fourth review): with player 1 standing at the post, a robot inside a tower whose corner reaches into the
  // zone isn't held there. leave() (out of a tower, its foe outside) ran before cpLeave, so cpLeave's door way never came,
  // nor cpKeep's let-off for it, and cpKeep put it back nearly every frame: the review's Sniper at 1286.5, 326 in the tower
  // at post 13,3 never got out, and a Minion at 13.5 m took 43.75 s. Player 1 held at the post + 2 m on x, kept up; robots
  // at the review's Sniper spot and spread over the tower's part inside the zone (Minion, Sniper, Ninja), the deepest
  // (13.5 to 14 m) included. Each must be out within 20 s, having walked, and not put back on most of the frames till then
  r = await C.ev(String.raw`(() => { ${H} calm(); const out = { safe: SAFE };
    const full = () => { m0().health = m0().maxHealth; };
    const park = () => { for (const m of G.squad) { m.pos.x = m0().pos.x + 300; m.pos.z = m0().pos.z + 300; } };
    const dist = (q, P) => Math.round(Math.hypot(q.pos.x - P.x, q.pos.z - P.z) * 10) / 10;
    const gone = (q) => { if (G.robots.includes(q)) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; };
    const mk = (type, x, z) => { const s = [].concat(R.spawn(type, x, z))[0]; const q = G.robots.find((r) => r.id === s.id); q.pos.x = x; q.pos.z = z; q.pos.y = W.h(x, z); return q; };
    const post = (key) => { const [cx, cz] = key.split(',').map(Number); R.worldGo((cx + 0.5) * C + 110, (cz + 0.5) * C); calm(); R.step(2); return cps().find((c) => c.key === key) || null; };
    // (player 1 held at the post + 2 m on x and kept up, every 15 frames)
    const hold = (P) => { full(); if (Math.hypot(m0().pos.x - P.x - 2, m0().pos.z - P.z) > 0.5) R.teleport(0, P.x + 2, P.z); };
    const watch = (q, P, secs) => { let walk = 0, px = q.pos.x, pz = q.pos.z, k0 = q.cpKept || 0, outAt = null, n = 0;
      // (put back counted only till it's out: past the edge, chasing player 1, it's meant to be held at the edge)
      let kIn = 0, nIn = 0;
      for (let i = 1; i <= secs * 4 && (outAt == null || i / 4 < outAt + 5); i++) { calm(); park(); hold(P); R.step(15); n = i; walk += Math.hypot(q.pos.x - px, q.pos.z - pz); px = q.pos.x; pz = q.pos.z;
        if (outAt == null && dist(q, P) >= SAFE - 0.5) { outAt = i / 4; kIn = (q.cpKept || 0) - k0; nIn = i * 15; } }
      if (outAt == null) { kIn = (q.cpKept || 0) - k0; nIn = n * 15; }
      return { type: q.type, end: dist(q, P), walk: Math.round(walk * 10) / 10, kept: kIn, frames: nIn, outAt, at: [Math.round(q.pos.x * 100) / 100, Math.round(q.pos.z * 100) / 100] }; };
    out.robots = []; out.towers = []; out.post = null;
    const P = post('13,3');
    if (P) {
      out.post = { x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10 };
      const ts = new Set();
      for (let x = -SAFE; x <= SAFE; x += 1) for (let z = -SAFE; z <= SAFE; z += 1) { if (Math.hypot(x, z) >= SAFE) continue; const t = W.inTower(P.x + x, P.z + z, 0); if (t) ts.add(t); }
      out.towers = [...ts].map((t) => ({ x: t.x, z: t.z, w: t.w }));
      const spots = [];
      // the review's Sniper spot
      out.sniperSpot = { inTower: !!W.inTower(1286.5, 326, 0), d: Math.round(Math.hypot(1286.5 - P.x, 326 - P.z) * 10) / 10 };
      if (out.sniperSpot.inTower && out.sniperSpot.d < SAFE - 1) spots.push({ type: 'sniper', X: 1286.5, Z: 326, review: true });
      for (const type of ['minion', 'sniper', 'ninja']) {
        const rad = R.ROBOT_TYPES[type]?.spec?.radius ?? 1.5, l = [];
        for (const t of ts) for (let x = -t.w / 2; x <= t.w / 2; x += 0.5) for (let z = -t.w / 2; z <= t.w / 2; z += 0.5) {
          const X = t.x + x, Z = t.z + z, D = Math.hypot(X - P.x, Z - P.z);
          if (D < SAFE - 1 && D > 3 && W.inTower(X, Z, rad + 1) === t && !R.obstacles.some((o) => Math.hypot(o.x - X, o.z - Z) < o.r + rad + 0.3)) l.push({ type, X, Z, D });
        }
        l.sort((a, b) => a.D - b.D);
        const n = Math.min(4, l.length);
        for (let j = 0; j < n; j++) spots.push(l[Math.floor(j * (l.length - 1) / Math.max(1, n - 1))]);
        // (the deepest band, 13.5 m and up, where the review's Minion was: its nearest spot to 13.5 m)
        const deep = l.filter((s) => s.D >= 13.5).sort((a, b) => a.D - b.D)[0]; if (deep) spots.push({ ...deep, deep: true });
      }
      for (const sp of spots) {
        R.teleport(0, P.x + 2, P.z); calm(); R.step(1);
        const q = mk(sp.type, sp.X, sp.Z); if (!W.inTower(q.pos.x, q.pos.z, 0)) { out.robots.push({ type: sp.type, notIn: true, at: [sp.X, sp.Z] }); gone(q); continue; }
        // (left on the heading it spawns with: turned to face the post, the review's Sniper got out on 3596954 too)
        out.robots.push({ key: '13,3', review: !!sp.review, deep: !!sp.deep, d0: dist(q, P), ...watch(q, P, 20) }); gone(q);
      }
    }
    out.mech = m0().state;
    return out; })()`);
  {
    const good = (x) => !x.notIn && x.outAt != null && x.outAt <= 20 && x.walk > 0.5 && x.kept < x.frames / 2;
    const bad = (l) => l.filter((x) => !good(x)).map((x) => ({ type: x.type, d: x.d0, end: x.end, walk: x.walk, kept: x.kept, frames: x.frames, at: x.at, notIn: x.notIn }));
    const rb = r.robots || [], rv = rb.filter((x) => x.review), dp = rb.filter((x) => x.deep);
    ok(`with player 1 standing at post 13,3, robots inside the tower whose corner reaches into its zone (${rb.length}: the review's Sniper spot ${r.sniperSpot?.d} m from the post, and Minion, Sniper and Ninja spots ${rb.map((x) => x.d0)} m) all walk out within 20 s, not put back on most frames till they're out (out after ${rb.map((x) => x.outAt)} s; put back ${rb.map((x) => x.kept + '/' + x.frames)})`,
      r.post && r.towers.length >= 1 && rv.length === 1 && dp.length >= 2 && dp.some((x) => x.d0 >= 13.4) && rb.length >= 10 && rb.every(good), { post: r.post, towers: r.towers, sniperSpot: r.sniperSpot, bad: bad(rb) });
  }
  // ---- #310 (first review): a Bouncer's hop never carries it into a post's safe zone, aimed straight through the hook
  // (bouncerHop: hop(), as its brain starts one, wild bounces and misses included). Two ways in on the PR's first head:
  // a hop aimed at a tower whose corner reaches into the zone came down at the tower's wall inside the zone (the tower's stop
  // won over the zone's), and a hop from the edge was checked only where it ended, so one along the edge cut in to 13.2 m.
  // At post 13,3 (a tower in its zone): from 15.3, 17 and 19 m out, a hop aimed at every tower spot inside the zone; at
  // 13,3 and at 1,1 (no tower), from on the edge (15 m) a hop to spots 15.5 to 17.5 m out along the edge, both ways round.
  // Each hop's line from where it took off to where it comes down must stay 15 m out (or, from the edge, no nearer than
  // where it took off), to within 1 cm. The page's Math.random is seeded, and put back after
  r = await C.ev(String.raw`(() => { ${H} calm(); const out = { safe: SAFE, posts: [] };
    const rand0 = Math.random; let seed = 31017; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    try {
      if (!R.bouncerHop) return { noHook: true };
      for (const key of ['13,3', '1,1']) {
        const [cx, cz] = key.split(',').map(Number); R.worldGo((cx + 0.5) * C + 110, (cz + 0.5) * C); calm(); R.step(2);
        const P = cps().find((c) => c.key === key); if (!P) { out.posts.push({ key, none: true }); continue; }
        const sp = [].concat(R.spawn('bouncer', P.x + 40, P.z) || [])[0], q = sp && G.robots.find((r) => r.id === sp.id); if (!q) { out.posts.push({ key, noBouncer: true }); continue; }
        // the line's nearest point to the post, from (a) to (b)
        const near = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z, fx = a.x - P.x, fz = a.z - P.z, L = dx * dx + dz * dz, t = L < 1e-9 ? 0 : Math.max(0, Math.min(1, -(fx * dx + fz * dz) / L)); return Math.hypot(fx + dx * t, fz + dz * t); };
        const res = { key, tower: 0, edge: 0, bad: [], minTower: Infinity, minEdge: Infinity };
        const go = (x, z, tx, tz, kind) => {
          q.air = null; q.state = 'glitched'; q.pos.x = x; q.pos.z = z; q.pos.y = W.h(x, z);
          const d0 = Math.hypot(x - P.x, z - P.z), h = R.bouncerHop(q.id, tx, tz); q.air = null; if (!h) return;
          const n = near(h.from, h.to), lim = Math.min(d0, SAFE) - 0.01;
          res[kind]++; if (kind === 'tower') res.minTower = Math.min(res.minTower, n); else res.minEdge = Math.min(res.minEdge, n);
          if (n < lim && res.bad.length < 6) res.bad.push({ kind, from: +d0.toFixed(2), aim: +Math.hypot(tx - P.x, tz - P.z).toFixed(2), near: +n.toFixed(2), to: +Math.hypot(h.to.x - P.x, h.to.z - P.z).toFixed(2), stopped: h.stopped });
          else if (n < lim) res.bad.push(null);
        };
        // tower spots inside the zone, and the bearings to them from 15.3, 17 and 19 m out (a spot clear of the tower)
        const cells = [];
        for (let x = -SAFE; x <= SAFE; x += 1) for (let z = -SAFE; z <= SAFE; z += 1) { const D = Math.hypot(x, z); if (D < SAFE - 0.5 && D > 1 && W.inTower(P.x + x, P.z + z, 0)) cells.push({ x: P.x + x, z: P.z + z }); }
        res.cells = cells.length;
        for (const cl of cells) for (const R0 of [15.3, 17, 19]) for (const da of [-0.5, 0, 0.5]) {
          const a = Math.atan2(cl.z - P.z, cl.x - P.x) + da, x = P.x + Math.cos(a) * R0, z = P.z + Math.sin(a) * R0;
          if (!W.inTower(x, z, 3)) go(x, z, cl.x, cl.z, 'tower');
        }
        // from on the edge: along it, both ways round, to 15.5 to 17.5 m out
        for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, x = P.x + Math.cos(a) * SAFE, z = P.z + Math.sin(a) * SAFE;
          if (W.inTower(x, z, 3)) continue;
          for (const s of [1, -1]) for (const [da, D] of [[0.15, 15.5], [0.3, 16.2], [0.45, 17.3], [0.6, 17.5]]) go(x, z, P.x + Math.cos(a + s * da) * D, P.z + Math.sin(a + s * da) * D, 'edge'); }
        res.minTower = res.minTower === Infinity ? null : +res.minTower.toFixed(2); res.minEdge = res.minEdge === Infinity ? null : +res.minEdge.toFixed(2);
        res.badN = res.bad.length; res.bad = res.bad.filter(Boolean);
        q.pos.x += 9000; R.damage(q.id, 1e6, 'gun');
        out.posts.push(res);
      }
    } finally { Math.random = rand0; }
    return out; })()`);
  {
    const p13 = (r.posts || []).find((p) => p.key === '13,3'), p11 = (r.posts || []).find((p) => p.key === '1,1');
    ok(`a Bouncer's hop never goes into a post's safe zone: aimed at a tower inside post 13,3's zone from 15.3 to 19 m out (${p13?.tower} hops at ${p13?.cells} tower spots, nearest the post ${p13?.minTower} m), and from on the edge along it at 13,3 and 1,1 (${p13?.edge} and ${p11?.edge} hops, nearest ${p13?.minEdge} and ${p11?.minEdge} m); into it: ${(r.posts || []).map((p) => p.key + ' ' + (p.badN ?? '?')).join(', ')}`,
      !r.noHook && p13 && p11 && p13.cells >= 5 && p13.tower >= 30 && p13.edge >= 40 && p11.edge >= 60 && p13.badN === 0 && p11.badN === 0, r);
  }
  // ---- #310 (second review): Bouncers held on post 13,3's doorstep aren't put into the tower. The first review's fix had
  // a Bouncer that gave way along a doorstep put back to the zone's edge after (cpKeep); cpKeep doesn't look at towers, and
  // 13,3's tower straddles that edge, so a Bouncer moved from 14.8 to 14.95 m, outside the tower, to 15 m, inside it, and
  // on in, 7.5 m past the door and 12.6 m from the post, still there 5 s later (#259/#283: a Bouncer never ends up inside a
  // tower). Three or four Bouncers 0.6 m out from the door, 2.2 or 3 m apart, held landing (ai.mode 'land', as #259's row);
  // player 1 drives in from 12 m out on held keys, straight and at 25 degrees, then everything runs 5 s more. Two seeds.
  // None of the Bouncers is ever inside the tower. Player 1 reaches them on every row (ends within 4 m of the door line),
  // and gets in within 12 s of held keys on at least 3 of the 5 (on fresh pages main and this fix take 6 to 8.7 s on all
  // 5; after the earlier checks in this run, one row has stayed wedged on the doorstep in some runs, so not every row is
  // held to it). How near the post they come is reported only: player 1's own push may carry one in (#271)
  // (doorstep(seed, [cx, cz], rows, tower): each row [Bouncers, gap m, angle, m out from the door line (0.6 if left out)], at
  // the tower named, else the tower whose square reaches into post cx,cz's zone, else the one whose door is nearest the post)
  const doorstep = (seed0, post, rows, tw = null) => C.ev(String.raw`(() => { ${H} const out = { rows: [] };
    const rand0 = Math.random; let seed = ${seed0}; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    try {
      R.worldGo((${post[0]} + 0.5) * C + 110, (${post[1]} + 0.5) * C); calm(); R.step(2);
      const P = cps().find((c) => c.key === '${post.join(',')}'); if (!P) return { noPost: true };
      // the tower whose square reaches into the zone (else the nearest door: above)
      let T = R.worldTowers().find((q) => q.key === ${JSON.stringify(tw)}) || null; for (let x = -SAFE; x <= SAFE && !T; x += 1) for (let z = -SAFE; z <= SAFE && !T; z += 1) if (Math.hypot(x, z) < SAFE) T = W.inTower(P.x + x, P.z + z, 0);
      if (!T) T = R.worldTowers().map((q) => [q, Math.hypot(q.x + q.door.nx * q.w / 2 - P.x, q.z + q.door.nz * q.w / 2 - P.z)]).sort((p, q) => p[1] - q[1])[0]?.[0];
      if (!T) return { noTower: true };
      const key = T.key, t = R.worldTowers().find((q) => q.key === key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz;
      out.key = key; out.w = t.w;
      const at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), loc = (x, z) => ({ a: (x - t.x) * -nz + (z - t.z) * nx, b: (x - t.x) * nx + (z - t.z) * nz });
      const dist = (q) => Math.hypot(q.pos.x - P.x, q.pos.z - P.z), m = m0();
      // (the squad an earlier check fixed sent well off, so only player 1 and the Bouncers are on the doorstep)
      const park = () => { for (const s of G.squad) { s.pos.x = m.pos.x + 300; s.pos.z = m.pos.z + 300; s.pos.y = W.h(s.pos.x, s.pos.z); } };
      for (const [n, gap, deg, off = 0.6] of ${JSON.stringify(rows)}) {
        R.worldGo((${post[0]} + 0.5) * C + 110, (${post[1]} + 0.5) * C); calm(); R.step(2);
        if (m.state === 'down') { m.downT = 0; R.step(1); }
        for (const a in m.damage) m.damage[a] = 0; m.health = m.maxHealth; m.hop = null; m.push.set(0, 0, 0);
        // player 1 12 m out from the door's middle, straight or 25 degrees round, facing it
        const g = deg * Math.PI / 180, ox = nx * Math.cos(g) - nz * Math.sin(g), oz = nz * Math.cos(g) + nx * Math.sin(g), d0 = at(0, h);
        R.teleport(0, d0.x + ox * 12, d0.z + oz * 12); { const hd = Math.atan2(ox, oz); m.legHeading = hd; m.torsoYaw = hd; m.speed = 0; m.turnVel = 0; }
        park(); R.step(2);
        const qs = [];
        for (let k = 0; k < n; k++) { const p = at((k - (n - 1) / 2) * gap, h + off), s = R.spawn('bouncer', p.x + 30, p.z + 30), q = s && G.robots.find((o) => o.id === s.id); if (!q) continue;
          q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0; q.ai.mode = 'land'; q.ai.t = 30; qs.push(q); }
        const row = { n, gap, deg, off, placed: qs.length, startIn: qs.filter((q) => W.inTower(q.pos.x, q.pos.z, 0)).length, start: qs.map((q) => +dist(q).toFixed(2)), up: qs.every((q) => q.state === 'glitched'),
          inT: 0, deep: 0, near: Infinity, inAt: null, endIn: 0, mech: { state: m.state, at: [+loc(m.pos.x, m.pos.z).a.toFixed(1), +loc(m.pos.x, m.pos.z).b.toFixed(1)], top: 0 } };
        const tick = () => { R.step(1); for (const o of G.robots) if (!qs.includes(o) && o.state === 'glitched' && Math.hypot(o.pos.x - P.x, o.pos.z - P.z) < 200) o.pos.x += 5000; park(); m.health = m.maxHealth;
          for (const q of qs) { if (q.state !== 'glitched') continue; row.near = Math.min(row.near, dist(q));
            if (W.inTower(q.pos.x, q.pos.z, 0)?.key === key) { row.inT++; row.deep = Math.max(row.deep, h - loc(q.pos.x, q.pos.z).b); } } };
        R.hold('KeyW', true);
        for (let i = 0; i < 900 && row.inAt == null; i++) { tick(); row.mech.top = Math.max(row.mech.top, +(m.speed || 0).toFixed(2)); const pm = loc(m.pos.x, m.pos.z); if (W.inTower(m.pos.x, m.pos.z, 0)?.key === key && pm.b < h - 4) row.inAt = +((i + 1) / 60).toFixed(2); }
        R.hold('KeyW', false); row.mech.end = [+loc(m.pos.x, m.pos.z).a.toFixed(1), +loc(m.pos.x, m.pos.z).b.toFixed(1)]; row.mech.endState = m.state;
        for (let i = 0; i < 300; i++) tick();
        row.endIn = qs.filter((q) => W.inTower(q.pos.x, q.pos.z, 0)?.key === key).length;
        row.deep = +row.deep.toFixed(2); row.near = row.near === Infinity ? null : +row.near.toFixed(2);
        out.rows.push(row);
        for (const q of qs) { q.air = null; if (G.robots.includes(q)) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; }
      }
    } finally { Math.random = rand0; R.hold('KeyW', false); }
    return out; })()`);
  for (const seed0 of [2283, 99]) {
    r = await doorstep(seed0, [13, 3], [[4, 2.2, 0], [4, 2.2, 25], [4, 3, 0], [3, 3, 0], [4, 3, 25]]);
    {
      const rows = r.rows || [], bad = rows.filter((q) => q.inT || q.endIn);
      ok(`(seed ${seed0}) Bouncers held landing on post 13,3's doorstep (tower ${r.key}), player 1 driving in straight and at 25 degrees, are never inside the tower (${rows.map((q) => q.n + ' at ' + q.gap + ' m, ' + q.deg + ' deg: ' + (q.inT ? q.inT + ' ticks inside, ' + q.deep + ' m past the door, ' + q.endIn + ' still in after 5 s' : 'never in') + ', player 1 ' + (q.inAt == null ? 'still out' : 'in at ' + q.inAt + ' s') + ', nearest the post ' + q.near + ' m').join('; ')})`,
        !r.noPost && !r.noTower && rows.length === 5 && rows.every((q) => q.placed === q.n && q.startIn === 0 && q.up && q.mech.end && q.mech.end[1] <= r.w / 2 + 4) && rows.filter((q) => q.inAt != null && q.inAt <= 12).length >= 3 && bad.length === 0, r);
    }
  }
  // ---- #310 (third review; Daniel's call 2026-12-09): a row of held Bouncers on a doorstep at a post's safe zone doesn't keep
  // player 1 out. A Bouncer the mech pushed was let into the zone, but the neighbour it shoved touched no mech and was held
  // at the edge (cpKeep), so the row locked: 4 Bouncers 2.2 m apart 0.9 or 1.2 m off 13,3's door, or on 14,-8's doorstep
  // (its door 18.4 m from the post), and player 1 never got in, where main gets in at ~8.5 to 9.1 s. Same setup as above;
  // here EVERY row must get player 1 in (within the 15 s of held keys), and no Bouncer is ever in the tower
  for (const seed0 of [2283, 99]) for (const [post, tw, rows] of [[[13, 3], '13,3:t26,6', [[4, 2.2, 0, 0.9], [4, 2.2, 0, 1.2]]], [[14, -8], '14,-8:t28,-16', [[4, 2.2, 0], [4, 2.2, 25]]]]) {
    r = await doorstep(seed0, post, rows, tw);
    const got = r.rows || [], bad = got.filter((q) => q.inT || q.endIn);
    ok(`(seed ${seed0}) a row of Bouncers held on post ${post}'s doorstep (tower ${r.key}) lets player 1 in on every row, and none is ever in the tower (${got.map((q) => q.n + ' at ' + q.gap + ' m, ' + q.off + ' m off, ' + q.deg + ' deg: player 1 ' + (q.inAt == null ? 'still out, ended ' + q.mech.end + ' (along, out from the door)' : 'in at ' + q.inAt + ' s') + (q.inT ? ', ' + q.inT + ' ticks in the tower, ' + q.deep + ' m past the door' : '')).join('; ')})`,
      !r.noPost && !r.noTower && r.key === tw && got.length === rows.length && got.every((q) => q.placed === q.n && q.startIn === 0 && q.up && q.inAt != null) && bad.length === 0, r);
  }
  // ---- #310: player 1 jumping to a new spot 3 to 10 m from post 13,3 every second (the #299 review's probe): no robot that
  // has got out of the safe zone comes back inside 13.25 m. Its attack moves (a Charger's charge, a Ninja's dash, on the door
  // route out of the tower too, a Bouncer's hop) and shoves from the other robots round it never carry it back in. Two
  // parts, 30 s each, every frame traced: 12 robots dropped inside the zone (Bouncer, Ninja, Minion, Charger; two more
  // Ninjas inside the tower whose corner reaches into it, so they take the door route), then a crowd of 12 coming in from
  // 18 to 32 m off. The page's Math.random is seeded for this check (wild hops, a Ninja's way round), and put back after
  // (13.25 m, not 13.5: a robot by a rock or a tower's wall circle at the edge is let in as far as 13.5 m (cpKeep's rock
  // clause), and nudged a few cm on in off the rock or the wall circle after, which cpKeep counts as at that edge down to
  // 13.25 m. #310's first review: a Charger held at a wall circle by the tower at 13,3, a Ninja and a Copier clone came to
  // 13.34 to 13.39 m, inside the band the code allows; past 13.25 m it would be free to go on in, so that's the line)
  r = await C.ev(String.raw`(() => { ${H} calm(); const out = { safe: SAFE };
    const rand0 = Math.random; let seed = 31013; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    try {
      const rnd = Math.random;
      const full = () => { m0().health = m0().maxHealth; };
      const park = () => { for (const m of G.squad) { m.pos.x = m0().pos.x + 300; m.pos.z = m0().pos.z + 300; } };
      const gone = (q) => { if (G.robots.includes(q)) R.damage(q.id, 1e6, 'gun'); q.pos.x += 9000; };
      // (a Ninja's crew of minions sent off: only the robots placed here are traced)
      const mk = (type, x, z) => { const l = [].concat(R.spawn(type, x, z) || []).map((s) => G.robots.find((r) => r.id === s.id)).filter(Boolean); for (const o of l.slice(1)) gone(o);
        const q = l[0]; q.pos.x = x; q.pos.z = z; q.pos.y = W.h(x, z); return q; };
      const [cx, cz] = [13, 3]; R.worldGo((cx + 0.5) * C + 110, (cz + 0.5) * C); calm(); R.step(2);
      const P = cps().find((c) => c.key === '13,3'); if (!P) return { noPost: true };
      out.post = { x: Math.round(P.x * 10) / 10, z: Math.round(P.z * 10) / 10 };
      const dist = (q) => Math.hypot(q.pos.x - P.x, q.pos.z - P.z);
      const clear = (x, z, r) => !R.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.3);
      const jump = () => { for (let k = 0; k < 40; k++) { const a = rnd() * Math.PI * 2, d = 3 + rnd() * 7, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
        if (!W.inTower(x, z, MR + 0.5) && clear(x, z, MR) && G.robots.every((q) => q.state !== 'glitched' || Math.hypot(q.pos.x - x, q.pos.z - z) > MR + q.spec.radius + 0.5)) { R.teleport(0, x, z); return true; } } return false; };
      const trace = (robots, secs) => {
        const T = robots.map((q) => ({ q, type: q.type, tower: !!q.tower, out: dist(q) >= SAFE - 0.5, outAt: dist(q) >= SAFE - 0.5 ? 0 : null, back: 0, min: Infinity, how: null }));
        for (let f = 0; f < secs * 60; f++) {
          if (f % 60 === 0) jump(); if (f % 15 === 0) { calm(); full(); park(); }
          const pre = T.map((t) => ({ d: dist(t.q), mode: t.q.ai?.mode, dash: !!t.q.dash, air: !!t.q.air, door: !!t.q.ai?.cpOut?.door }));
          R.step(1);
          T.forEach((t, i) => { if (t.q.state !== 'glitched') return; const d = dist(t.q);
            if (!t.out) { if (d >= SAFE - 0.5) { t.out = true; t.outAt = f / 60; } return; }
            if (d < 13.25) { t.back++; if (d < t.min) { t.min = d; t.how = { ...pre[i], to: Math.round(d * 100) / 100, s: Math.round(f / 6) / 10 }; } } });
        }
        for (const t of T) gone(t.q);
        return T.map((t) => ({ type: t.type, tower: t.tower, out: t.out, outAt: t.outAt == null ? null : Math.round(t.outAt * 100) / 100, back: t.back, min: t.min === Infinity ? null : Math.round(t.min * 100) / 100, how: t.how }));
      };
      R.teleport(0, P.x + 2, P.z); calm(); R.step(1);
      // part 1: dropped inside the zone, 4 to 14 m out, clear of rocks, towers and player 1; two Ninjas inside the tower
      const inside = [], ty = ['bouncer', 'ninja', 'minion', 'charger'];
      for (let k = 0; k < 600 && inside.length < 12; k++) { const type = ty[inside.length % 4], a = rnd() * Math.PI * 2, d = 4 + rnd() * 10, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, rad = R.ROBOT_TYPES[type].spec.radius;
        if (!clear(x, z, rad + 1) || W.inTower(x, z, rad + 1) || Math.hypot(x - m0().pos.x, z - m0().pos.z) < MR + rad + 2 || inside.some((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < q.spec.radius + rad + 1)) continue;
        inside.push(mk(type, x, z)); }
      const ts = new Set(); for (let x = -SAFE; x <= SAFE; x += 1) for (let z = -SAFE; z <= SAFE; z += 1) { if (Math.hypot(x, z) >= SAFE) continue; const t = W.inTower(P.x + x, P.z + z, 0); if (t) ts.add(t); }
      const rN = R.ROBOT_TYPES.ninja.spec.radius, tspots = [];
      for (const t of ts) for (let x = -t.w / 2; x <= t.w / 2; x += 0.5) for (let z = -t.w / 2; z <= t.w / 2; z += 0.5) { const X = t.x + x, Z = t.z + z, D = Math.hypot(X - P.x, Z - P.z);
        if (D < SAFE - 1 && D > 3 && W.inTower(X, Z, rN + 1) === t && clear(X, Z, rN)) tspots.push({ X, Z, D }); }
      tspots.sort((a, b) => a.D - b.D);
      for (const sp of [tspots[0], tspots[tspots.length - 1]]) if (sp) { const q = mk('ninja', sp.X, sp.Z); q.tower = true; inside.push(q); }
      out.inside = trace(inside, 30);
      // part 2: a crowd coming in from outside (Chargers, Ninjas, Bouncers, Minions), 18 to 32 m off
      R.teleport(0, P.x + 2, P.z); calm(); R.step(1);
      const crowd = [], cty = ['charger', 'ninja', 'bouncer', 'charger', 'minion', 'bouncer'];
      for (let k = 0; k < 600 && crowd.length < 12; k++) { const type = cty[crowd.length % cty.length], a = rnd() * Math.PI * 2, d = 18 + rnd() * 14, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, rad = R.ROBOT_TYPES[type].spec.radius;
        if (!clear(x, z, rad + 0.5) || W.inTower(x, z, rad + 0.5)) continue; crowd.push(mk(type, x, z)); }
      out.crowd = trace(crowd, 30);
      out.mech = m0().state;
    } finally { Math.random = rand0; }
    return out; })()`);
  {
    const all = [...(r.inside || []), ...(r.crowd || [])], back = all.filter((x) => x.back), tw = (r.inside || []).filter((x) => x.tower);
    ok(`with player 1 jumping to a new spot 3 to 10 m from post 13,3 every second, no robot that got out of the safe zone comes back inside 13.25 m (${all.filter((x) => x.out).length} of ${all.length} out, ${tw.length} from inside the tower; came back in: ${back.length}${back.length ? ', to ' + back.map((x) => x.type + ' ' + x.min + ' m').join(', ') : ''})`,
      r.post && (r.inside || []).length >= 12 && tw.length >= 1 && (r.crowd || []).length >= 10 && (r.inside || []).every((x) => x.out) && back.length === 0, { post: r.post, back: back.map((x) => ({ type: x.type, tower: x.tower, frames: x.back, min: x.min, how: x.how })), notOut: all.filter((x) => !x.out).map((x) => ({ type: x.type, tower: x.tower })) });
  }
  return out;
}

async function runTouch(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'touch: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  await C.ev(`localStorage.clear()`).catch(() => {});
  await C.open(844, 390, true);
  await C.ev(`(() => { const R = window.__rb; R.player('tester'); R.world(true); R.start(0); R.manual(false); return true; })()`);
  const r = await C.ev(String.raw`(() => { ${H} R.manual(true); R.worldGo(150, 150); const A = pick(); R.teleport(0, A.x + 12, A.z); calm(); R.manual(false); window.__A = A; return A; })()`);
  // the game's own loop: player 1 walked onto the post
  let shown = null;
  for (let i = 0; i < 30 && !shown; i++) {
    await C.ev(`(() => { const R = window.__rb, A = window.__A, m = R.Game.humans[0].mech; R.teleport(0, A.x + Math.max(2, 12 - ${i}), A.z); return true; })()`);
    await sleep(100);
    shown = await C.ev(`(() => { const e = document.querySelector('#cpToast.on'); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight, text: e.textContent }; })()`);
  }
  ok('a checkpoint reached with the game running: the toast shows inside the screen', !r.fake && shown && shown.l >= 0 && shown.t >= 0 && shown.r <= shown.w && shown.b <= shown.h, { r, shown });
  const n0 = await C.ev(`[...document.querySelectorAll('.tp-btn:not(.tp-off):not(.tp-pause)')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none').length`);
  ok(`at most 4 touch buttons (${n0})`, n0 <= 4, n0);
  const doc = await C.ev(`document.documentElement.scrollWidth - innerWidth`);
  ok('no sideways scroll', doc <= 0, doc);
  return out;
}

// #271: the checkpoint toast at each of the 7 sizes the suites use (rb-no-names' SIZES), with touch: it shows inside the
// screen and covers neither the aim reticle, the friend's toast (#twToast, shown with its longest real messages) nor a touch button
// plus the other sizes the rb-* suites open (390x844, 412x915, 1024x768, 1280x800), and 1280x800 without touch too (a desktop)
// #300: every message the friend's toast shows (TwoP.toast's own words). The sizes run shows each one, so the longest
// (the tallest on that screen: a 3-line wrap on a narrow one can beat a longer string) is always among them, and
// toastWords() reads every quoted word in a this.toast( call from robot-battle.html so a new message fails here until listed
const TW_MSGS = [
  ['Your friend left', 'Keep exploring! They can join again with the same pictures.'],
  ['The two player game stopped', 'Keep playing on your own. Nothing is lost!'],
  ['Your friend is in a different world', 'Open the same page on both.'],
  ['Your friend is here!', 'Find their face, or follow the arrow.'],
  ['Battle on!', "FIRE hits your friend's mech now. Robots leave you both alone."],
  ['Battle is on for you', 'It starts when your friend turns it on too.'],
  ['Your friend wants to battle!', 'Turn on Battle in the pause menu to fight.'],
  ['Your friend is fixing that one', ''], ['Your friend turned Battle off', ''], ['Battle off', ''],
];
function toastWords(src) {
  const calls = [], words = [];
  for (let i = src.indexOf('this.toast('); i >= 0; i = src.indexOf('this.toast(', i + 1)) {
    let j = i + 'this.toast('.length, depth = 1; calls.push(i);
    while (j < src.length && depth > 0) {
      const c = src[j];
      if (c === "'" || c === '"' || c === '`') {
        let k = j + 1, w = '';
        while (k < src.length && src[k] !== c) { if (src[k] === '\\') { w += src[k + 1]; k += 2; } else w += src[k++]; }
        words.push(w); j = k + 1; continue;
      }
      if (c === '(') depth++; else if (c === ')') depth--;
      j++;
    }
  }
  return { calls: calls.length, words };
}
const SIZES = ['360x740', '568x320', '740x360', '844x390', '667x375', '768x1024', '820x1180', '390x844', '412x915', '1024x768', '1280x800', '1280x800 desktop'];
async function runSizes(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'sizes: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  // (#300) the list below is every message the game's friend's toast shows: none left out
  let src = ''; try { src = /^file:/.test(url) ? fs.readFileSync(fileURLToPath(url), 'utf8') : await (await fetch(url)).text(); } catch {}
  const tw = toastWords(src), listed = new Set(TW_MSGS.flat().filter(Boolean)), missing = [...new Set(tw.words.filter((w) => w && !listed.has(w)))];
  ok(`the friend's toast messages checked are all the game's (${tw.calls} this.toast( calls, ${new Set(tw.words).size} words, all of them among the ${TW_MSGS.length} messages)`, tw.calls >= 8 && tw.words.length >= 10 && missing.length === 0, { calls: tw.calls, missing });
  for (const sz of SIZES) {
    const [w, h] = sz.split(' ')[0].split('x').map(Number), touch = !sz.includes('desktop');
    await C.ev(`localStorage.clear()`).catch(() => {});
    await C.open(w, h, touch);
    const r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); R.worldGo(150, 150); const A = pick(); const cp = reach(A); R.render();
      const box = (e) => { if (!e || !e.getClientRects().length || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      const hit = (a, b) => !!a && !!b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
      const toast = box(document.querySelector('#cpToast.on')), ret = box(document.querySelector('#hud .reticle'));
      const btns = () => [...document.querySelectorAll('.tp-btn')].map(box).filter(Boolean);
      const inside = (b) => !!b && b[0] >= 0 && b[1] >= 0 && b[2] <= innerWidth && b[3] <= innerHeight;
      // (#271 first review: the friend's toast with the game's own longest two-line messages, shown by its own toast(), as
      // a friend leaving, the game stopping or Battle turned on while the checkpoint toast is up)
      // (#300: every real message, two-line and one-line, each shown by toast() with the checkpoint toast up; the friend's
      // toast itself inside the screen too)
      const tw = []; const T2 = R.two;
      for (const [a, b] of ${JSON.stringify(TW_MSGS)}) {
        if (!T2?.toast) break;
        T2.toast(a, b); const t = box(document.querySelector('#cpToast.on')), f = box(document.getElementById('twToast'));
        tw.push({ msg: a, two: !!b, toast: t, tw: f, h: f ? f[3] - f[1] : 0, on: hit(t, f), in: inside(t), twIn: inside(f), onRet: hit(t, ret), onBtn: btns().filter((x) => hit(t, x)).length });
        clearTimeout(T2.toastT); document.getElementById('twToast').classList.remove('on');
      }
      return { A: A.key, fake: !!A.fake, cp: cp?.key, toast, ret, tw, onRet: hit(toast, ret), onBtn: btns().filter((b) => hit(toast, b)), w: innerWidth, h: innerHeight }; })()`);
    ok(`${sz}: the toast shows inside the screen`, !r.fake && r.toast && r.toast[0] >= 0 && r.toast[1] >= 0 && r.toast[2] <= r.w && r.toast[3] <= r.h, r);
    ok(`${sz}: the toast doesn't cover the aim reticle (toast ${r.toast}, reticle ${r.ret})`, r.toast && r.ret && !r.onRet, r);
    ok(`${sz}: nor a touch button`, r.toast && r.onBtn.length === 0, r);
    const tall = r.tw.filter((x) => x.two && x.tw).sort((p, q) => q.h - p.h)[0], bad = r.tw.filter((x) => !(x.toast && x.tw && !x.on && x.in && x.twIn && !x.onRet && !x.onBtn));
    ok(`${sz}: with the friend's toast up (each of its ${TW_MSGS.length} real messages; the tallest two-line one here "${tall?.msg}", ${tall?.h} px) the two don't overlap, both stay on screen, and the checkpoint toast stays off the reticle and the touch buttons`, r.tw.length === TW_MSGS.length && tall && bad.length === 0, { tall, bad });
  }
  return out;
}

async function main() {
  const all = []; const unfinished = [];
  for (const run of runs) {
    const S = launch(); const t0 = Date.now();
    try {
      const C = await connect(S);
      const res = run === 'logic' ? await runLogic(C) : run === 'touch' ? await runTouch(C) : await runSizes(C);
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
