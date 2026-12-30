#!/usr/bin/env node
// Cube Cooperation (#404, part 2): two devices joined together through the home game server (scripts/ww-relay.mjs).
//
// Each run starts its own relay on 127.0.0.1 at a free port and two headless Chromes of its own (muted, never detached), one for each
// device, so each has its own saves. All are killed on every way out. The device that starts leads: it runs the rules. The other follows.
//   levels  - join with the pictures, by keyboard; then every level is played to the end with real key presses, each player's on
//             their own device, on a clock the script winds by hand. After every move both devices must hold the same state. Every
//             key on one device moves only that device's player. Neither player can finish alone (a search of every position with the
//             page's own rules, plus one player really trying). What each device saves; that nothing but numbers and fixed words is sent.
//   live    - level 1 in real time; pause on either device stops both; restart, next cube and choosing a cube are the leader's.
//   things  - the things that move by themselves (ice, springs, teleporters, platforms, gravity): in the middle of each a device pauses,
//             the follower reloads, the leader reloads and the line goes quiet. Both must hold the very same state before and after, down
//             to how far along everybody is, and the level is then finished. Then every level that has them is played in real time with
//             the follower's device slowed down 6 times, and one with the leader's.
//   drop    - in the middle of a level: the follower reloads, the leader reloads, the relay freezes, the relay is stopped and started
//             again. Each time they join up again and the same puzzle goes on. Then each leaves, in turn.
//   alone   - every way of ending up alone in the middle of a cube (either one leaves, closes or reloads the page, or loses the line),
//             each followed by the other's own line dropping for a moment, dropping until the server has forgotten the room, and the
//             server being started again. The one who stayed must have pictures that work and the same cube, and the two must end up
//             playing it, with one leader. Then the odd ones: both showing pictures, both asleep, a server stopped politely, the friend
//             leaving unseen, the friend hosting a new game, wrong pictures and a full game while holding a cube.
//   doors   - wrong pictures, a third device, an old copy of the page (made up, and the real five-level one), another game's page, no server, and a page that isn't served
//             over http. One screen still plays, and never opens a socket.
//   junk    - a stand-in friend in Node sends broken, oversized, old and made-up messages, to a leader and to a follower, on a level of
//             every kind. And no real state is ever taken for junk (random play, in Node, with the page's own check).
//   seat    - a page whose line drops finds its seat taken: it keeps trying, keeps the puzzle, and gets back in when the seat is free.
//   touch   - at 8 phone and tablet sizes: every panel fits, and each device in play has one stick, clear of the room, for its own
//             player. Then levels 1, 4 and all from 6 on by touch alone, a tablet and a phone together. The panel to pick a cube on also fits
//             with at least 15 levels.
// It waits for things to happen, not for fixed times. A run is stopped after 90 minutes, and the long ones say how far they are. Emulated touch and two browsers on one computer, not two real devices.
//
// Usage:
//   node scripts/cc-two.mjs                     # everything
//   node scripts/cc-two.mjs --run drop          # one run (repeatable)
//   node scripts/cc-two.mjs path/cube-cooperation.html --shots dir     # another copy of the page (the file must have this name)
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { useRulesOf, loadRules, explore, planFor, atRest, withLevels, oldPage } from './cc-solver.mjs';

const RUN_TIMEOUT_MS = 90 * 60000, WAIT = 30000, SAVE = 'cube-cooperation:v1';
const args = process.argv.slice(2), runs = []; let target = null, shots = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--run') runs.push(args[++i]);
  else if (args[i] === '--shots') fs.mkdirSync(shots = path.resolve(args[++i]), { recursive: true });
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
if (!runs.length) runs.push('levels', 'live', 'things', 'drop', 'alone', 'doors', 'junk', 'seat', 'touch');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), page = path.resolve(target ?? path.join(repo, 'cube-cooperation.html'));
if (path.basename(page) !== 'cube-cooperation.html') { console.error('the page must be called cube-cooperation.html: the relay serves its folder'); process.exit(2); }
try { useRulesOf(page); } catch (e) { console.error(e.message); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checker = () => { const out = []; return [out, (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; }]; };

// ---- the relay and the Chromes: children of this script, killed on every way out
const relays = new Set(), chromes = new Set();
async function startRelay(port = 0, more = [], root = path.dirname(page)) {
  const proc = spawn(process.execPath, [path.join(repo, 'scripts/ww-relay.mjs'), '--host', '127.0.0.1', '--port', String(port), '--root', root, ...more], { stdio: ['ignore', 'pipe', 'pipe'] });
  const R = { proc, out: '', exited: false }; relays.add(R);
  proc.on('exit', () => { R.exited = true; relays.delete(R); }); for (const o of [proc.stdout, proc.stderr]) o.on('data', (d) => { R.out += d; });
  for (let i = 0; i < 400 && !R.port && !R.exited; i++) { const m = R.out.match(/http:\/\/127\.0\.0\.1:(\d+)\//); if (m) { R.port = +m[1]; R.url = `http://127.0.0.1:${m[1]}/cube-cooperation.html`; } else await sleep(50); }
  if (!R.port) { stopRelay(R); throw new Error('the relay did not start: ' + R.out); }
  return R;
}
// one device's own line to the relay, which can be cut and mended without the other device noticing anything but the friend going
const lines = new Set();
async function lineTo(R) {
  const socks = new Set(), L = { up: true, cut() { L.up = false; for (const s of socks) s.destroy(); }, mend() { L.up = true; }, close() { L.cut(); L.server.close(); lines.delete(L); } };
  L.server = net.createServer((a) => { if (!L.up) return a.destroy(); const b = net.connect(R.port, '127.0.0.1'); for (const [s, o] of [[a, b], [b, a]]) { socks.add(s); s.on('error', () => {}); s.on('close', () => { socks.delete(s); o.destroy(); }); s.on('data', (d) => o.write(d)); s.on('end', () => o.end()); } });
  await new Promise((res) => L.server.listen(0, '127.0.0.1', res)); L.url = `http://127.0.0.1:${L.server.address().port}/cube-cooperation.html`; lines.add(L); return L;
}
const stopRelay = (R) => { try { R.proc.kill('SIGKILL'); } catch {} };
async function stopRelayWait(R) { stopRelay(R); for (let i = 0; i < 100 && !R.exited; i++) await sleep(20); }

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
function killChrome(S) {
  if (S.cleaned) return; S.cleaned = true; chromes.delete(S);
  try { S.ws?.close(); } catch {}
  for (const p of S.asleep ?? []) try { process.kill(p, 'SIGKILL'); } catch {}      // a stopped process wouldn't notice its Chrome is gone
  try { S.chrome.kill('SIGKILL'); } catch {}
  try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {}
}
async function killAll() {
  for (const R of relays) stopRelay(R); for (const L of lines) L.close();
  const all = [...chromes]; for (const S of all) try { S.chrome.kill('SIGKILL'); } catch {}
  for (let i = 0; i < 50 && all.some((S) => !S.exited); i++) await sleep(20);
  all.forEach(killChrome);
}
process.on('exit', () => { for (const R of relays) stopRelay(R); [...chromes].forEach(killChrome); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { killAll().finally(() => process.exit(code)); });

// ---- one device
const VK = { Space: 32, Enter: 13, Escape: 27, Backspace: 8, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ShiftRight: 16, Slash: 191 };
async function device(name) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-two-')), S = { prof, exited: false, cleaned: false, ws: null };
  S.chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1280,800', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  S.chrome.on('error', () => {}); S.chrome.on('exit', () => { S.exited = true; }); chromes.add(S);
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map(), gone = { result: { exceptionDetails: { text: 'Chrome closed the connection' } } };
  // a tablet that locks itself: every process of this Chrome (this script's own child, and its children) stops, and later goes on
  const family = () => { const kids = {}; for (const l of execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' }).trim().split('\n')) { const [p, q] = l.trim().split(/\s+/).map(Number); (kids[q] ??= []).push(p); } const all = [S.chrome.pid]; for (const p of all) all.push(...(kids[p] ?? [])); return all; };
  const C = { name, sleep() { S.asleep = family(); for (const p of S.asleep) process.kill(p, 'SIGSTOP'); }, wake() { for (const p of S.asleep) try { process.kill(p, 'SIGCONT'); } catch {} S.asleep = null; }, errs: [], sent: [], sockets: 0, got: 0 };
  ws.onclose = () => { for (const f of pend.values()) f(gone); pend.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data), P = m.params;
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') C.errs.push(P.exceptionDetails.exception?.description || P.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && P.type === 'error') C.errs.push('console.error: ' + P.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && P.entry.level === 'error' && !/favicon|\/ww\b/.test((P.entry.url || '') + P.entry.text)) C.errs.push('log: ' + P.entry.text + ' ' + (P.entry.url || ''));     // a dropped line is logged by Chrome itself
    else if (m.method === 'Network.webSocketCreated') C.sockets++;
    else if (m.method === 'Network.webSocketFrameReceived') C.got++;
    else if (m.method === 'Network.webSocketFrameSent') C.sent.push(P.response.payloadData);
  };
  const send = C.send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r(gone); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  C.ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error(name + ': page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  for (const d of ['Runtime', 'Page', 'Log', 'Network']) await send(d + '.enable');
  C.size = async (width, height, touch) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: !!touch }); await send('Emulation.setTouchEmulationEnabled', { enabled: !!touch, maxTouchPoints: 5 }); };
  C.until = async (expr, ms = WAIT) => { for (const t = Date.now(); ;) { if (await C.ev(expr).catch(() => false)) return true; if (Date.now() - t > ms) return false; await sleep(25); } };
  C.open = async (url) => {
    await send('Page.navigate', { url: 'about:blank' }); await send('Page.navigate', { url });
    if (!(await C.until('document.readyState === "complete" && window.__cc?.screen === "title"', 60000))) throw new Error(name + ': the page did not come up');
  };
  C.key = (type, code) => { const key = { Space: ' ', Slash: '/', ShiftRight: 'Shift' }[code] ?? code.replace(/^(Key|Digit)/, '');
    return send('Input.dispatchKeyEvent', { type: type === 'up' ? 'keyUp' : 'keyDown', code, key, windowsVirtualKeyCode: VK[code] ?? key.charCodeAt(0), ...(type === 'down' && code === 'Enter' ? { text: '\r' } : type === 'down' && code === 'Space' ? { text: ' ' } : {}) }); };
  C.press = async (code) => { await C.key('down', code); await C.key('up', code); };
  C.touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([i, x, y]) => ({ id: i, x, y })) });
  C.tap = async (sel) => {
    const b = await C.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`); if (!b) throw new Error(`${name}: nothing to tap: ${sel} (on ${await C.where()})`);
    if (C.touchy) { await C.touch('touchStart', [[9, ...b]]); await C.touch('touchEnd', []); } else for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: b[0], y: b[1], button: 'left', clickCount: 1 });
  };
  C.two = () => C.ev('window.__cc.two'); C.state = () => C.ev('window.__cc.state'); C.where = () => C.ev('window.__cc.two.screen');
  C.on = (screen, ms) => C.until(`window.__cc.two.screen === ${JSON.stringify(screen)}`, ms);
  C.text = (sel = '#twoIn') => C.ev(`document.querySelector(${JSON.stringify(sel)}).innerText`);
  C.step = (n) => C.ev(`window.__cc.step(${n}), true`);
  C.save = async () => JSON.parse(await C.ev(`localStorage.getItem('${SAVE}')`) ?? '{}');
  C.shot = async (file) => { if (!shots) return; await C.until('!window.__cc.swooping', 8000); await sleep(200); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, file + '.png'), Buffer.from(r.result.data, 'base64')); };
  return C;
}
const must = async (what, ok, ...Cs) => { if (!(await ok)) throw new Error(`${what} (${(await Promise.all(Cs.map(async (C) => C.name + ': ' + JSON.stringify(await C.two())))).join('; ')})`); };
async function host(C) { await C.tap('#twoBtn'); await C.tap('[data-a=host]'); await must('no code after Host', C.on('wait'), C); return (await C.two()).code; }
async function enter(C, code) { for (const i of code) await C.tap(`[data-a=key][data-i="${i}"]`); }
async function join(C, code) { await C.tap('#twoBtn'); await C.tap('[data-a=join]'); await enter(C, code); }
async function together(A, B, url) { await A.open(url); await B.open(url); const code = await host(A); await join(B, code); await must('they did not meet', A.on('pick'), A, B); await must('they did not meet', B.on('pick'), A, B); return code; }
async function begin(A, B, n, manual = true) { await A.ev(`window.__cc.manual(${manual}), window.__cc.start(${n}), true`); await must('level did not open', A.on('play'), A, B); await must('level did not open on the other', B.until(`window.__cc.two.screen === 'play' && window.__cc.state.level === ${n} && window.__cc.two.run === ${(await A.two()).run}`), A, B); }

// ---- playing: s.p's own device does it; the leader's clock is wound only once the press is there
const pick = (S) => JSON.stringify({ ...S, events: 0 }), cells = (S) => S.players.map((P) => [P.x, P.y]).join(' | ');
async function same(L, F) { const a = await L.state(); if (!(await F.until(`window.__cc.state.tick === ${a.tick} && window.__cc.state.won === ${a.won}`))) return { leader: a, follower: await F.state() }; const b = await F.state(); return pick(a) === pick(b) ? null : { leader: a, follower: b }; }
const ARROW = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'], WASD = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
const byKeys = (C, i) => ({ down: async (s) => { if (s.grab) await C.key('down', i % 2 ? 'Space' : 'Enter'); await C.key('down', (i % 3 ? ARROW : WASD)[s.dir]); }, up: async (s) => { await C.key('up', (i % 3 ? ARROW : WASD)[s.dir]); if (s.grab) await C.key('up', i % 2 ? 'Space' : 'Enter'); } });
// devs: [player 1's device, player 2's]; L: whichever leads
async function beat(L, F, C, hands, s) {
  await hands.down(s);
  if (C === F && !(await L.until(`(() => { const f = window.__cc.two.friend; return f && f.tap === ${s.dir} && f.g === ${!!s.grab}; })()`))) return { lost: s, friend: (await L.two()).friend };
  await L.step(6); await hands.up(s);
  if (C === F && !(await L.until('(() => { const f = window.__cc.two.friend; return f && f.d === null; })()'))) return { stuck: s };
  await L.step(6); return null;
}
async function play(L, F, devs, n, { from = 0, to = Infinity, hands = byKeys, look } = {}) {
  const beats = await planFor(n); if (!beats) return 'no way out was found';
  for (let i = from; i < Math.min(to, beats.length); i++) {
    const s = beats[i]; if (s) { const bad = await beat(L, F, devs[s.p], hands(devs[s.p], i), s); if (bad) return { beat: i, ...bad }; } else await L.step(12);
    const S = await L.state(); if (S.players.some((P) => P.zap)) return { beat: i, zapped: S };
    const differ = await same(L, F); if (differ) return { beat: i, differ };
    if (look && i === Math.floor(beats.length / 2)) await look();
  }
  if (to !== Infinity) return null;
  await L.step(2); if (!(await L.state()).won) return { won: false, S: await L.state() };
  return same(L, F);
}

// ---- levels
async function runLevels(ok, A, B, R) {
  const Rules = loadRules(), N = Rules.LEVELS.length;
  for (let n = 0; n < N; n++) for (const p of [0, 1]) { const r = await explore(Rules, n, [p], 'harmless'); ok(`level ${n + 1}: player ${p + 1} alone can't get out, nor even reach the way out (${r.size} positions)`, !r.exit[p] && r.won < 0, r.exit); }
  await A.open(R.url); await B.open(R.url);
  await B.ev(`localStorage.setItem('${SAVE}', '{"done":[true,false,false,false,false],"colours":[2,3],"sound":false}'), true`); await B.open(R.url); await B.shot('laptop-title');
  // by keyboard alone: Tab to the button, Enter, and the digits for the pictures
  const tabTo = async (C, sel) => { for (let i = 0; i < 40; i++) { if (await C.ev(`document.activeElement?.matches(${JSON.stringify(sel)})`)) return true; await C.press('Tab'); } return false; };
  await tabTo(A, '#twoBtn'); await A.press('Enter'); await A.on('off'); await A.shot('laptop-off'); await A.press('Enter');
  ok('Host by keyboard shows four pictures', await A.on('wait') && (await A.ev(`document.querySelectorAll('#code svg').length`)) === 4, await A.two()); await A.shot('laptop-wait');
  await tabTo(B, '#twoBtn'); await B.press('Enter'); await B.on('off'); await tabTo(B, '[data-a=join]'); await B.press('Enter'); await B.on('join'); await B.press('Digit1'); await B.shot('laptop-join'); await B.press('Backspace');
  for (const i of (await A.two()).code) await B.press('Digit' + (i + 1));
  if (!ok('Join and the same four pictures bring them together', await A.on('pick') && await B.on('pick'), [await A.two(), await B.two()])) return;
  await A.shot('laptop-leader-pick'); await B.shot('laptop-follower-pick');
  const [a, b] = [await A.two(), await B.two()];
  ok('one device leads, and each has a player of its own', a.own && !b.own && a.me === 0 && b.me === 1, [a, b]);
  ok('each screen says which player is whose', /You: Player 1/.test(await A.text()) && /You: Player 2/.test(await B.text()) && /Your friend: Player 1/.test(await B.text()), [await A.text(), await B.text()]);
  ok('both show the same two colours', JSON.stringify(a.col) === JSON.stringify(b.col) && await B.ev(`getComputedStyle(document.documentElement).getPropertyValue('--c1')`) === await A.ev(`getComputedStyle(document.documentElement).getPropertyValue('--c1')`), [a.col, b.col]);
  await A.ev('window.__cc.manual(true), true');
  ok('only the leader can pick the cube', (await B.ev(`document.querySelectorAll('#twoIn .lv:not(:disabled), #twoIn [data-a=play]').length`)) === 0, null);
  await A.press('Enter'); ok('Enter on the leader opens level 1 on both', await A.on('play') && await B.on('play') && (await B.state()).level === 0, [await A.two(), await B.two()]);

  // every key on one device moves that device's player and nobody else
  for (const [C, me] of [[A, 0], [B, 1]]) {
    const S0 = await A.state(); let moved = 0, other = 0;
    for (const code of [...WASD, ...ARROW, 'Space', 'Enter', 'KeyE', 'Slash', 'ShiftRight']) {
      const x = cells(await A.state()), arrow = [...WASD, ...ARROW].includes(code), k = (await C.two()).taps; await C.key('down', code);
      if (arrow && C === B) await A.until(`window.__cc.two.friend.k === ${k + 1}`); await A.step(12); await C.key('up', code); if (C === B) await A.until('window.__cc.two.friend.d === null'); await A.step(12);
      const S = await A.state(); if (cells(S) !== x) moved++; if (S.players[1 - me].x !== S0.players[1 - me].x || S.players[1 - me].y !== S0.players[1 - me].y) other++;
    }
    ok(`on player ${me + 1}'s device WASD and the arrows all move player ${me + 1} (${moved} moves), and no key moves the friend`, moved >= 4 && !other, { moved, other });
  }
  const both = (w, h) => Promise.all([A.size(w, h), B.size(w, h)]);     // small while playing (less to draw), full size for a picture
  for (let n = 0; n < N; n++) {
    const t0 = Date.now(); await both(640, 400); await begin(A, B, n);
    const wrong = await play(A, B, [A, B], n, { look: async () => { if (!shots) return; await both(1280, 800); await A.shot(`laptop-level-${n + 1}-leader`); await B.shot(`laptop-level-${n + 1}-follower`); await both(640, 400); } });
    ok(`level ${n + 1}: both get out, each from their own device; after each of ${(await planFor(n))?.length} beats both devices hold the same state`, !wrong, wrong);
    ok(`level ${n + 1}: "got out" on both, and both save it`, !wrong && await A.on('done') && await B.on('done') && (await A.save()).done[n] && (await B.save()).done[n], [await A.two(), await B.two()]);
    console.log(`  ... level ${n + 1}: ${wrong ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (n === 0 && shots) { await both(1280, 800); await A.shot('laptop-leader-done'); await B.shot('laptop-follower-done'); }
  }
  const s = await B.save(), keys = await B.ev('Object.keys(localStorage)');
  ok(`the follower's own save keeps its colours and sound, under ${SAVE} alone`, JSON.stringify(s.colours) === '[2,3]' && s.sound === false && s.done.length === N && s.done.every((d) => d === true) && keys.length === 1, { s, keys });
  // one really trying alone: player 2 walks everywhere they can for a while, player 1's device is left alone
  await begin(A, B, 0); for (let i = 0; i < 24; i++) { const d = [0, 0, 1, 0, 3, 0, 1, 2][i % 8], k = (await B.two()).taps; await B.press(ARROW[d]); await A.until(`window.__cc.two.friend.k === ${k + 1}`); await A.step(12); }
  ok('24 moves by one player with the friend standing still win nothing', !(await A.state()).won && (await A.state()).players[0].m === 0 && cells(await A.state()).split(' | ')[0] === cells(Rules.start(0)).split(' | ')[0], await A.state());
  // what went over the line
  const words = new Set(), odd = [], fixed = new Set(['host', 'join', 'leave', 'hi', 'st', 'bye', 'cc', 'pick', 'play', ...Rules.LEVELS.flatMap((_, n) => Rules.level(n).keys.map((k) => k.id))]);
  let big = 0; const walk = (v, k) => { if (typeof v === 'string') { if (!fixed.has(v) && k !== 'v') odd.push([k, v]); else words.add(v); } else if (v && typeof v === 'object') for (const i in v) walk(v[i], i); };
  for (const f of [...A.sent, ...B.sent]) { big = Math.max(big, f.length); walk(JSON.parse(f)); }
  ok(`${A.sent.length + B.sent.length} messages: only numbers, yes/no and the game's own fixed words (${[...words].join(', ')}); the longest is ${big} bytes of the 4096 allowed`, !odd.length && big < 2048 && A.sent.length > 100, { odd: odd.slice(0, 5), big });
}

// ---- live
async function runLive(ok, A, B, R) {
  await together(A, B, R.url); await begin(A, B, 0, false);
  const live = async (n) => {
    for (const s of (await planFor(n)).filter(Boolean)) {
      const C = [A, B][s.p], P = (await A.state()).players[s.p], x = P.x + [0, 1, 0, -1][s.dir], y = P.y + [-1, 0, 1, 0][s.dir], at = `(() => { const P = window.__cc.state.players[${s.p}]; return P.x === ${x} && P.y === ${y} && P.m === 0; })()`;
      await C.press(ARROW[s.dir]); if (!(await A.until(at)) || !(await B.until(at))) return { s, A: await A.state(), B: await B.state() };
    }
    return null;
  };
  const wrong = await live(0); ok('level 1 in real time: both get out, and both screens say so', !wrong && await A.on('done') && await B.on('done'), wrong ?? [await A.two(), await B.two()]);
  const seen = (C) => C.ev(`[...document.querySelectorAll('#done button, #pause button')].filter((b) => b.getClientRects().length).map((b) => b.id).join()`);
  ok("what comes next is the leader's to pick; the follower is told so, and can only leave", /nextBtn/.test(await seen(A)) && (await seen(B)) === 'doneLeaveBtn' && /friend picks/.test(await B.text('#done')), [await seen(A), await seen(B)]);
  await A.press('Enter'); ok('Next cube opens level 2 on both', await A.until('window.__cc.state.level === 1') && await B.until('window.__cc.state.level === 1') && await B.on('play'), [await A.two(), await B.two()]);
  for (const [C, D] of [[A, B], [B, A]]) {
    await C.press('Escape'); ok(`pause on the ${C.name}: the other is told`, await C.on('pause') && await D.on('rest'), [await A.two(), await B.two()]); await C.shot(`laptop-${C.name}-pause`); await D.shot(`laptop-${D.name}-rest`);
    const t = (await A.state()).tick; await D.press('ArrowUp'); await sleep(400); ok('  and the cube stands still', (await A.state()).tick === t, [t, (await A.state()).tick]);
    ok(`  the menu there has ${C === A ? 'Restart, All levels and Leave' : 'no Restart or All levels, but Leave'}`, (await seen(C)) === (C === A ? 'resumeBtn,againBtn,soundBtn,homeBtn,leaveBtn' : 'resumeBtn,soundBtn,leaveBtn'), await seen(C));
    await C.press('Escape'); ok('  and goes on for both', await A.on('play') && await B.on('play') && await A.until(`window.__cc.state.tick > ${t}`), [await A.two(), await B.two()]);
  }
  await A.press('ArrowUp'); await A.until('window.__cc.state.players[0].m === 0 && window.__cc.state.tick > 60'); const run = (await A.two()).run;
  await A.press('Escape'); await A.on('pause'); await A.tap('#againBtn');
  ok('Restart puts both back at the start', await B.until(`window.__cc.two.run === ${run + 1} && window.__cc.two.screen === 'play'`) && cells(await B.state()) === cells(loadRules().start(1)), [await B.two(), await B.state()]);
  await A.press('Escape'); await A.on('pause'); await A.tap('#homeBtn');
  ok('All levels goes back to choosing, still together', await A.on('pick') && await B.on('pick'), [await A.two(), await B.two()]);
  await A.tap('#twoIn .lv[data-i="1"]'); ok('the follower sees the cube the leader is on', await B.until(`document.querySelector('#twoIn .lv.on')?.dataset.i === '1'`), null);
}

// ---- things that move by themselves
const bodies = (S) => [...S.players, ...S.blocks], going = (how) => (S) => bodies(S).some((o) => o.m > 0 && o.how === how);
const KINDS = { 'a slide on ice': going(1), 'coming out of a teleporter': going(3), 'a ride on a platform': going(4), 'a throw by a spring': going(6), 'gravity turning over': (S) => S.turn > 0 };
const input = (s, t) => [0, 1].map((p) => (s && s.p === p ? { dir: t ? null : s.dir, grab: s.grab } : {}));
// the beats with nobody pressing in which, half way through, such a thing is going on
async function during(n, kind) {
  const Rules = loadRules(), S = Rules.start(n), out = [];
  for (const [i, s] of (await planFor(n)).entries()) for (let t = 0; t < 12; t++) { Rules.step(S, input(s, t)); if (t === 5 && !s && KINDS[kind](S)) out.push(i); }
  return out;
}
async function runThings(ok, A, B, R) {
  const Rules = loadRules(), N = Rules.LEVELS.length; await A.size(640, 400); await B.size(640, 400); const code = await together(A, B, R.url);
  let L = A, F = B; const devs = [A, B], hand = (C) => C.ev('window.__cc.manual(true), true'); await hand(B);
  const back = async () => ((await A.on('play', 60000)) && (await B.on('play', 60000)) ? null : { wanted: 'play', A: await A.two(), B: await B.two() });
  const trouble = {
    'the leader pauses': async (P) => { await L.press('Escape'); if (!(await L.on('pause')) || !(await F.on('rest'))) return [await L.two(), await F.two()]; await L.step(30); if (pick(await L.state()) !== P) return { moved: await L.state() }; await L.press('Escape'); return back(); },
    'the follower pauses': async (P) => { await F.press('Escape'); if (!(await F.on('pause')) || !(await L.on('rest'))) return [await L.two(), await F.two()]; await L.step(30); if (pick(await L.state()) !== P) return { moved: await L.state() }; await F.press('Escape'); return back(); },
    'the follower reloads': async () => { await F.open(R.url); await hand(F); if (!(await L.on('wait'))) return await L.two(); await join(F, code); return back(); },
    'the leader reloads': async (P) => { await L.open(R.url); await hand(L); if (!(await F.on('wait')) || pick(await F.state()) !== P) return { kept: await F.state(), two: await F.two() }; await join(L, code); [L, F] = [F, L]; const bad = await back(); return bad ?? ((await L.two()).own ? null : { leads: await L.two() }); },
    'the line goes quiet': async () => { R.proc.kill('SIGSTOP'); const both = (await A.on('back')) && (await B.on('back')); R.proc.kill('SIGCONT'); return both ? back() : [await A.two(), await B.two()]; },
  };
  for (const kind in KINDS) {
    let n = -1, at = []; for (let q = 0; q < N; q++) { const w = await during(q, kind); if (w.length > at.length) { n = q; at = w; } }
    if (!ok(`${kind} happens in some level`, n >= 0, null)) continue;
    const todo = Object.keys(trouble), t0 = Date.now(); let bad = null, first = true;
    while (todo.length && !bad) {                             // the level again and again, till each trouble has had its turn
      if (!(await L.two()).own) { bad = await L.two(); break; } await begin(L, F, n); let from = 0;
      const apart = Math.max(1, Math.floor(at.length / todo.length)), stops = todo.slice(0, at.length).map((what, k) => [at[k * apart], what]);
      for (const [i, what] of stops) {
        bad = await play(L, F, devs, n, { from, to: i }); if (bad) { bad = { before: what, ...bad }; break; }
        await L.step(6); from = i + 1; todo.shift(); const P = pick(await L.state()), half = KINDS[kind](JSON.parse(P)), before = await same(L, F);
        const wrong = !half ? { not: kind, P } : before ? { before } : await trouble[what](P), a = await L.state(), b = wrong ? null : await same(L, F);
        ok(`${what} in the middle of ${kind} (level ${n + 1}): both still hold the very same state, to the tick, and it goes on from there`, !wrong && !b && pick(a) === P, wrong ?? b ?? { was: P, is: a }); if (wrong || b) { bad = 'see above'; break; }
        await L.step(6);
      }
      if (!bad && first) { bad = await play(L, F, devs, n, { from }); ok(`  and after all that level ${n + 1} is finished, by both`, !bad, bad); await L.on('done'); await F.on('done'); } first = false;
    }
    if (bad && bad !== 'see above') ok(`${kind}: played as far as each trouble`, false, bad);
    console.log(`  ... ${kind}: ${bad ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (bad) { await A.open(R.url); await B.open(R.url); await together(A, B, R.url); return ok('the other things were tried too', false, 'stopped here'); }
  }

  // in real time, one device much slower than the other. Each press waits until both show everything at rest where the rules say it should be
  const spots = (S) => JSON.stringify([bodies(S).map((o) => [o.x, o.y, o.m]), S.lifts.map((l) => [l.i, l.m]), S.taken, S.opened, S.up, S.turn]), LOOK = `(() => { const S = window.__cc.state; return JSON.stringify([[...S.players, ...S.blocks].map((o) => [o.x, o.y, o.m]), S.lifts.map((l) => [l.i, l.m]), S.taken, S.opened, S.up, S.turn]); })()`;
  const live = async (n) => {
    const off = `(Rules.LEVELS[${n}].lasers = Rules.LEVELS[${n}].lasers.filter((z) => !z.on), true)`, still = loadRules((LV) => { LV[n].lasers = LV[n].lasers.filter((z) => !z.on); });      // waiting for both screens takes longer than a blink, so blinking lasers are off here (the levels run plays them)
    await L.ev(off); await F.ev(off); const M = still.start(n); await begin(L, F, n, false);
    for (const [i, s] of (await planFor(n)).filter(Boolean).entries()) {
      const C = devs[s.p]; for (let t = 0; t < 12; t++) still.step(M, input(s, t)); for (let t = 0; t < 600 && !M.won && (t < 2 || !atRest(still, M)); t++) still.step(M, [{}, {}]);
      if (s.grab) await C.key('down', 'Space'); await C.press(ARROW[s.dir]); const want = JSON.stringify(spots(M)), there = (await L.until(`${LOOK} === ${want}`)) && (await F.until(`${LOOK} === ${want}`)); if (s.grab) await C.key('up', 'Space');
      if (!there) return { press: i, s, wanted: spots(M), leader: await L.ev(LOOK), follower: await F.ev(LOOK), two: [await L.two(), await F.two()] };
    }
    return (await L.on('done')) && (await F.on('done')) ? null : { won: [await L.two(), await F.two()] };
  };
  const slow = (C, rate) => C.send('Emulation.setCPUThrottlingRate', { rate });
  const has = Rules.LEVELS.map((D, n) => (/[~jtsg]/.test(D.map.join('')) || D.lifts?.length ? n : -1)).filter((n) => n >= 0);
  for (const [who, list] of [['follower', has], ['leader', has.slice(-1)]]) for (const n of list) {
    const C = who === 'leader' ? L : F, t0 = Date.now(); await slow(C, 6); const bad = await live(n); await slow(C, 1);
    ok(`level ${n + 1} in real time with the ${who}'s device slowed down 6 times: after every press both show the same, and both get out`, !bad, bad); console.log(`  ... level ${n + 1}, slow ${who}: ${bad ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}

// ---- drop
async function runDrop(ok, A, B, R) {
  let code = await together(A, B, R.url); await begin(A, B, 1);
  const beats = await planFor(1), cut = Math.max(2, Math.floor(beats.length / 6)); let at = 0, L = A, F = B; const devs = [A, B];
  const on = async (what) => { const wrong = await play(L, F, devs, 1, { from: at, to: at + cut }); at += cut; ok(`${what}: the same puzzle goes on for both`, !wrong, wrong); };
  const puzzle = (S) => JSON.stringify([S.level, S.players.map((P) => [P.x, P.y]), S.blocks.map((b) => [b.x, b.y]), S.taken, S.opened, S.up, S.lifts.map((l) => l.i)]);
  await on('to begin with');

  let P = puzzle(await A.state()); await B.open(R.url);
  ok('the follower reloads: the leader waits, with the pictures up', await A.on('wait') && JSON.stringify((await A.two()).code) === JSON.stringify(code) && /cube is safe/.test(await A.text()), [await A.two(), await A.text()]); await A.shot('laptop-friend-gone');
  const t = (await A.state()).tick; await A.step(30); ok('  the cube stands still meanwhile', (await A.state()).tick === t, null);
  await join(B, code); ok('  the same pictures bring it back to the same puzzle', await B.on('play') && await A.on('play') && puzzle(await B.state()) === P && !(await B.two()).own && (await B.two()).me === 1, [await A.two(), await B.two()]); await on('  follower back');

  P = puzzle(await B.state()); await A.open(R.url); ok('the leader reloads: the follower keeps the puzzle and waits', await B.on('wait') && puzzle(await B.state()) === P, await B.two());
  await join(A, code); await B.ev('window.__cc.manual(true), true');
  ok('  the pictures bring the leader back as the same player; the one who stayed leads now', await A.on('play') && await B.on('play') && puzzle(await A.state()) === P && (await B.two()).own && !(await A.two()).own && (await A.two()).me === 0, [await A.two(), await B.two()]); L = B; F = A; await on('  leader back');

  P = puzzle(await L.state()); R.proc.kill('SIGSTOP'); ok('the line goes quiet (relay frozen): both notice by themselves', await A.on('back') && await B.on('back'), [await A.two(), await B.two()]); await B.shot('laptop-getting-back'); R.proc.kill('SIGCONT');
  ok('  and find each other again with nobody touching anything', await A.on('play', 60000) && await B.on('play', 60000) && puzzle(await A.state()) === P && (await L.two()).own && !(await F.two()).own, [await A.two(), await B.two()]); await on('  line back');

  P = puzzle(await L.state()); const port = R.port; await stopRelayWait(R); ok('the relay stops: both notice', await A.on('back') && await B.on('back'), [await A.two(), await B.two()]); const R2 = await startRelay(port);
  ok('  started again, it has forgotten the room: the leader gets new pictures and the other is asked for them', await L.on('wait', 60000) && await F.on('join', 60000) && /new pictures/.test(await F.text()), [await L.two(), await F.two()]); await F.shot('laptop-new-pictures');
  code = (await L.two()).code; await enter(F, code); ok('  and with those they carry on', await A.on('play') && await B.on('play') && puzzle(await F.state()) === P, [await A.two(), await B.two()]); await on('  new room');

  await F.press('Escape'); await F.on('pause'); await F.tap('#leaveBtn');
  ok('the follower leaves: back on its own title page, and the leader is told', await F.on('title') && !(await F.two()).sid && await L.on('wait') && /Your friend left/.test(await L.text()), [await F.two(), await L.text()]);
  await join(F, code); await F.on('play'); await L.on('play'); P = puzzle(await L.state()); await L.press('Escape'); await L.on('pause'); await L.tap('#leaveBtn');
  ok('the leader leaves: the one who stays keeps the puzzle', await L.on('title') && await F.on('wait') && /Your friend left/.test(await F.text()) && puzzle(await F.state()) === P, await F.two());
  await join(L, code); ok('  and leads when somebody comes back', await F.on('play') && await L.on('play') && (await F.two()).own, [await F.two(), await L.two()]);
  await L.press('Escape'); await L.on('pause'); await L.tap('#leaveBtn'); await F.on('wait'); await F.tap('[data-a=leave]'); await F.on('title'); await F.ev('window.__cc.manual(false), true'); await F.tap('#playBtn');
  ok('after leaving, one screen plays as before: both sets of keys, both players', await F.on('play') && await (async () => { const S = await F.state(); await F.key('down', 'ArrowUp'); await F.key('down', 'KeyW'); const r = await F.until(`(() => { const S = window.__cc.state; return S.players[0].y < ${S.players[0].y} && S.players[1].y < ${S.players[1].y}; })()`); await F.key('up', 'ArrowUp'); await F.key('up', 'KeyW'); return r; })(), await F.state());
}

// ---- alone
async function runAlone(ok, A, B, R) {
  const Q = await startRelay(0, ['--room-ttl', '1']);          // one server remembers an empty room for its usual 30 s, the other for 1
  const wires = new Map(); for (const S of [R, Q]) wires.set(S, [await lineTo(S), await lineTo(S)]);
  const puzzle = (S) => JSON.stringify([S.level, S.players.map((P) => [P.x, P.y]), S.blocks.map((b) => [b.x, b.y]), S.taken, S.opened, S.up, S.lifts.map((l) => l.i)]);
  const restart = async (S, how) => { const old = relays.has(S.now ?? S) ? S.now ?? S : null; if (old) { if (how) { old.proc.kill(how); for (let i = 0; i < 100 && !old.exited; i++) await sleep(20); } await stopRelayWait(old); } S.now = await startRelay(S.port, S === Q ? ['--room-ttl', '1'] : []); };
  const forgotten = async (code) => { for (let i = 0; i < 40; i++) { const w = await stand(Q); w.put({ t: 'join', code }); for (let k = 0; k < 200 && !w.q.length; k++) await sleep(10); const m = w.q[0]; w.close(); if (m?.why === 'nocode') return; await sleep(1500); } throw new Error('the server never forgot the room'); };
  await A.size(640, 400); await B.size(640, 400);
  // level 2, a few moves in, on the server S
  const start = async (S) => {
    const [a, b] = wires.get(S); a.mend(); b.mend(); await A.open(a.url); await B.open(b.url); const code = await host(A); await join(B, code); await must('they did not meet', A.on('pick'), A, B); await must('they did not meet', B.on('pick'), A, B);
    await begin(A, B, 1); await B.ev('window.__cc.manual(true), true'); const wrong = await play(A, B, [A, B], 1, { to: 6 }); if (wrong) throw new Error('could not play: ' + JSON.stringify(wrong)); return { code, a, b, P: puzzle(await A.state()), sid: (await A.two()).sid };
  };
  const leave = async (C) => { await C.press('Escape'); await C.on('pause'); await C.tap('#leaveBtn'); await C.on('title'); };
  const has = async (C, g) => { const t = await C.two(); return t.sid === g.sid && t.at === 'play' && puzzle(await C.state()) === g.P; };
  // the one with the cube shows pictures, says it is safe, and it is
  const waits = async (C, g, code) => { if (!(await C.on('wait', 20000))) return { wanted: 'wait', two: await C.two(), text: await C.text() }; const t = await C.two(); return await has(C, g) && t.code && (code === undefined || (JSON.stringify(t.code) === JSON.stringify(g.code)) === code) && /cube is safe/.test(await C.text()) ? null : { two: t, text: await C.text(), S: await C.state() }; };
  // both in play, the same puzzle, one leader, two players, and the next moves work
  const goes = async (g, leader) => {
    if (!(await A.on('play', 20000)) || !(await B.on('play', 20000))) return { wanted: 'play', A: await A.two(), B: await B.two() }; const [x, y] = [await A.two(), await B.two()], L = x.own ? A : B, F = x.own ? B : A;
    if (x.own === y.own || x.me === y.me || (leader && leader !== L) || !(await has(A, g)) || !(await has(B, g))) return { x, y, A: await A.state(), B: await B.state() };
    await L.ev('window.__cc.manual(true), true'); await F.ev('window.__cc.manual(true), true'); return play(L, F, x.me === 0 ? [A, B] : [B, A], 1, { from: 6, to: 9 });
  };
  const scene = async (name, f) => { let bad; try { bad = await f(); } catch (e) { bad = String(e?.message || e); } ok(name, !bad, bad); await A.send('Page.navigate', { url: 'about:blank' }); await B.send('Page.navigate', { url: 'about:blank' }); };

  for (const [who, Y, X] of [['the leader', A, B], ['the follower', B, A]]) for (const how of ['leaves', 'closes the page', 'reloads', 'loses the line']) for (const then of ['drops for a moment', 'drops until the room is forgotten', 'sees the server started again']) {
    await scene(`${who} ${how}; then the other ${then}: the cube is kept, with pictures that work, and they carry on`, async () => {
      const S = then === 'drops for a moment' ? R : Q, g = await start(S), mine = X === A ? g.a : g.b, yours = Y === A ? g.a : g.b;
      if (how === 'leaves') await leave(Y); else if (how === 'closes the page') await Y.send('Page.navigate', { url: 'about:blank' }); else if (how === 'reloads') await Y.open(yours.url); else yours.cut();
      let bad = await waits(X, g, true); if (bad) return { first: bad }; await X.until('window.__cc.two.alone !== false');
      if (then === 'sees the server started again') { await stopRelayWait(S.now ?? S); await X.on('back'); await restart(S); } else { mine.cut(); await X.on('back'); if (S === Q) await forgotten(g.code); mine.mend(); }
      bad = await waits(X, g, S === R); if (bad) return { after: bad };
      const code = (await X.two()).code;
      if (how !== 'loses the line') { if (how === 'closes the page') await Y.open(yours.url); await join(Y, code); return goes(g, X); }
      yours.mend(); if (S === R) return goes(g, A);            // the old room is still there: nobody has to touch anything
      if (Y === A) { bad = await waits(A, g, false); if (bad) return { both: bad }; await A.tap('[data-a=theirs]'); } else if (!(await B.on('join', 20000)) || !/new pictures/.test(await B.text())) return { asked: await B.two() };
      await enter(Y, code); return goes(g, A);
    });
  }

  await scene('the server is stopped politely, hanging up on one and then the other: the leader gets new pictures and the follower is asked for them', async () => {
    const g = await start(Q); await restart(Q, 'SIGTERM'); const bad = await waits(A, g, false); if (bad) return bad; if (!(await B.on('join', 20000))) return await B.two(); await B.shot('laptop-new-pictures-with-cube'); await enter(B, (await A.two()).code); return goes(g, A);
  });
  await scene('both lines drop, the leader first, until the room is forgotten: both show pictures, and Join on either one brings them together', async () => {
    const g = await start(Q); g.a.cut(); await B.on('wait'); await B.until('window.__cc.two.alone !== false'); g.b.cut(); await B.on('back'); await forgotten(g.code); g.a.mend(); g.b.mend();
    const bad = await waits(A, g, false) ?? await waits(B, g, false); if (bad) return bad; await B.tap('[data-a=theirs]'); if (!(await B.on('join')) || !(await has(B, g))) return await B.two(); await enter(B, (await A.two()).code); return goes(g, A);
  });
  await scene('  and if both tap Join, the first to finish brings the other in from the keypad', async () => {
    const g = await start(Q); g.a.cut(); await B.on('wait'); await B.until('window.__cc.two.alone !== false'); g.b.cut(); await B.on('back'); await forgotten(g.code); g.a.mend(); g.b.mend();
    const bad = await waits(A, g, false) ?? await waits(B, g, false); if (bad) return bad; const code = (await A.two()).code; await A.tap('[data-a=theirs]'); await B.tap('[data-a=theirs]'); await A.tap('[data-a=key][data-i="0"]'); await enter(B, code); return goes(g, A);
  });
  await scene('the leader leaves while the follower is away and can\'t be told: Show my pictures keeps the cube, and the friend can come back to it', async () => {
    const g = await start(Q); g.b.cut(); await B.on('back'); await A.on('wait'); await A.tap('[data-a=leave]'); await A.on('title'); await forgotten(g.code); g.b.mend(); if (!(await B.on('join', 20000)) || !(await has(B, g))) return await B.two();
    await B.tap('[data-a=mine]'); const bad = await waits(B, g, false); if (bad) return bad; await join(A, (await B.two()).code); return goes(g, B);
  });
  await scene('the friend leaves and hosts a new game: the one with the cube taps those pictures and the old cube goes on', async () => {
    const g = await start(R); await leave(A); await B.on('wait'); const code = await host(A); await B.tap('[data-a=theirs]'); await enter(B, code); return goes(g, B);
  });
  await scene('  but if the friend is in the middle of another cube, that one is played', async () => {
    const g = await start(R); await leave(A); await B.on('wait'); const h = await stand(R); h.put({ t: 'host' }); const { code } = await h.next('room'); await B.tap('[data-a=theirs]'); if (!/middle of another cube, you play that one/.test(await B.text())) return await B.text(); await enter(B, code);
    const hi = await h.next('hi'); if (hi.id !== g.sid || hi.on === false) return hi; h.put({ t: 'hi', g: 'cc', v: hi.v, id: 99, own: true, ep: 1, on: true }); const s = loadRules().start(3); h.put({ t: 'st', n: 1, id: 99, ep: 1, me: 0, col: [0, 1], run: 1, at: 'play', lv: 3, stop: false, s: { ...s, level: undefined, events: undefined } });
    const good = await B.until('window.__cc.two.sid === 99 && window.__cc.two.screen === "play" && window.__cc.state.level === 3', 10000) && !(await B.two()).own; const t = await B.two(); h.close(); return good ? null : t;
  });
  await scene('at the keypad with a cube: wrong pictures, a different copy of the page, Escape and a server that is off all keep it', async () => {
    const g = await start(Q); await leave(A); await B.on('wait'); await B.tap('[data-a=theirs]'); await B.press('Escape'); let bad = await waits(B, g, true); if (bad) return { escape: bad };
    await B.tap('[data-a=theirs]'); await enter(B, g.code.map((c) => (c + 1) % 8)); if (!(await B.until(`/No game has those pictures/.test(document.getElementById('twoIn').innerText)`)) || !(await has(B, g))) return { wrong: await B.two() };
    const h = await stand(Q); h.put({ t: 'host' }); const { code } = await h.next('room'); await enter(B, code); await h.next('hi'); h.put({ t: 'hi', g: 'cc', v: 'old', id: 0, own: false, ep: 0, on: false }); if (!(await B.until(`/different copies/.test(document.getElementById('twoIn').innerText)`)) || await B.where() !== 'join' || !(await has(B, g))) return { copy: await B.two() }; h.close();
    g.b.cut(); await enter(B, code); if (!(await B.until(`/Could not reach the game server/.test(document.getElementById('twoIn').innerText)`)) || !(await has(B, g))) return { off: await B.two() };
    await B.tap('[data-a=mine]'); if (!(await B.until('window.__cc.two.screen === "back" && window.__cc.two.tries > 1')) || !(await has(B, g))) return { trying: await B.two() }; g.b.mend(); bad = await waits(B, g, false); if (bad) return { mine: bad }; await join(A, (await B.two()).code); return goes(g, B);
  });
  await scene('somebody else takes the seat for good: the one left out still has the cube, and can show pictures for it', async () => {
    const g = await start(R); g.a.cut(); await B.on('wait'); const x = await stand(R); x.put({ t: 'join', code: g.code }); await x.next('room'); g.a.mend(); if (!(await A.on('join', 60000)) || !/two players already/.test(await A.text()) || !(await has(A, g))) return await A.two();
    await A.tap('[data-a=mine]'); const bad = await waits(A, g, false); x.close(); return bad;
  });
  await scene('for real: the leader leaves, and the other device falls asleep until the room is forgotten', async () => {
    const g = await start(Q); await leave(A); await B.on('wait'); B.sleep(); await forgotten(g.code); B.wake(); const bad = await waits(B, g, false); if (bad) return bad; await join(A, (await B.two()).code); return goes(g, B);
  });
  await scene('for real: both devices fall asleep in the middle of a cube until the room is forgotten', async () => {
    const g = await start(Q); A.sleep(); B.sleep(); await forgotten(g.code); A.wake(); B.wake(); const bad = await waits(A, g, false); if (bad) return bad;
    if (!(await B.until('["join", "wait"].includes(window.__cc.two.screen)')) || !(await has(B, g))) return await B.two(); if (await B.where() === 'wait') await B.tap('[data-a=theirs]'); await enter(B, (await A.two()).code); return goes(g, A);
  });
}

// ---- a stand-in friend in Node
function stand(R) {
  return new Promise((res, rej) => {
    const w = new WebSocket(`ws://127.0.0.1:${R.port}/ww`), q = []; w.q = q; w.onmessage = (e) => { try { q.push(JSON.parse(e.data)); if (q.length > 400) q.splice(0, 200); } catch {} }; w.onopen = () => res(w); w.onerror = () => rej(new Error('the stand-in could not connect'));
    w.next = async (t, ms = WAIT) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { const i = q.findIndex((m) => m.t === t); if (i >= 0) return q.splice(i, 1)[0]; await sleep(15); } return null; }; w.put = (m) => w.send(typeof m === 'string' ? m : JSON.stringify(m));
  });
}

// ---- doors
async function runDoors(ok, A, B, R) {
  await A.open(R.url); await B.open(R.url); const code = await host(A), no = code.map((c) => (c + 1) % 8);
  await join(B, no); ok('wrong pictures: told so, and can try again', await B.until(`/No game has those pictures/.test(document.getElementById('twoIn').innerText)`) && await B.where() === 'join', [await B.two(), await B.text()]);
  await enter(B, code); ok('  the right ones then work', await A.on('pick') && await B.on('pick'), [await A.two(), await B.two()]);
  const D = await device('third'); await D.open(R.url); await join(D, code);
  ok('a third device is told the game has two players already, and the two are left in peace', await D.until(`/two players already/.test(document.getElementById('twoIn').innerText)`) && await A.where() === 'pick' && await B.where() === 'pick', [await D.two(), await A.two()]); await D.shot('laptop-third-device');
  await D.press('Escape'); await D.on('off'); await D.press('Escape'); ok('Escape goes back a page, then to the title', await D.on('title'), await D.two());

  // another version of the page, and another game, each as the one joining and as the one waiting
  await B.press('Escape'); await B.tap('[data-a=leave]'); await A.on('wait'); const V = JSON.parse(A.sent.find((f) => f.includes('"hi"'))).v;
  for (const [what, hi, re] of [['an old copy of the page', { t: 'hi', g: 'cc', v: V + 'x', id: 0, own: false, ep: 0, on: false }, /different copies/], ["another game's page", { t: 'hi', g: 'rb', v: 1, name: '<b>x</b>' }, /different game/]]) {
    const w = await stand(R); w.put({ t: 'join', code }); await w.next('room'); w.put(hi);
    ok(`${what} joins: the one waiting is told, and goes on waiting`, await A.until(`${re}.test(document.getElementById('twoIn').innerText)`) && await A.where() === 'wait', [await A.two(), await A.text()]); if (hi.g === 'cc') await A.shot('laptop-old-copy'); w.close(); await sleep(100);
    const h = await stand(R); h.put({ t: 'host' }); const room = await h.next('room'); await join(B, room.code); await h.next('hi'); h.put(hi);
    ok(`${what} is waiting there: the one joining is told`, await B.until(`${re}.test(document.getElementById('twoIn').innerText)`) && !(await B.two()).sid && await B.where() === 'off', [await B.two(), await B.text()]); h.close(); await B.press('Escape'); await B.on('title');
  }
  ok('and a friend can still join the one waiting', await (async () => { for (let i = 0; i < 20; i++) { await join(B, code); if (await B.on('pick', 2000)) return true; await B.press('Escape'); await B.press('Escape'); await B.on('title'); } return false; })(), [await A.two(), await B.two()]);

  // the real page as it was with five levels, against this one, each way round
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-two-old-'));
  try {
    fs.copyFileSync(page, path.join(dir, 'cube-cooperation.html')); fs.writeFileSync(path.join(dir, 'old.html'), oldPage()); const Q = await startRelay(0, [], dir), old = Q.url.replace('cube-cooperation', 'old'), says = (C) => C.until(`/different copies of the game. Refresh the page on both/.test(document.getElementById('twoIn').innerText)`);
    for (const [what, u1, u2] of [['joins', Q.url, old], ['is waiting', old, Q.url]]) { await A.open(u1); await B.open(u2); await join(B, await host(A)); ok(`a device still on the five-level page ${what}: both are told to refresh, and nothing starts`, await says(A) && await says(B) && !(await B.two()).sid, [await A.text(), await B.text()]); }
    await stopRelayWait(Q);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  // no server any more; a page that isn't on http; one screen
  await stopRelayWait(R); await D.tap('#twoBtn'); await D.tap('[data-a=host]'); ok('no game server: a calm line says so', await D.until(`/game server/.test(document.getElementById('twoIn').innerText)`) && await D.where() === 'off', [await D.two(), await D.text()]);
  const n = D.sockets; await D.open(pathToFileURL(page).href); await D.tap('#twoBtn'); await D.shot('laptop-no-server');
  ok('a page not served over http explains that a parent starts the game server', /ask a parent to start the game server/.test(await D.text()), await D.text());
  await D.tap('[data-a=host]'); await D.tap('[data-a=join]'); ok('  and Host and Join there never open a socket', D.sockets === n && /ask a parent/.test(await D.text()), D.sockets); await D.press('Escape'); await D.on('title');
  await D.tap('#playBtn'); await D.on('play'); const beats = (await planFor(0)).filter(Boolean); let lost = null;
  for (const s of beats) { const P = (await D.state()).players[s.p]; await D.press((s.p ? ARROW : WASD)[s.dir]); if (!(await D.until(`(() => { const P = window.__cc.state.players[${s.p}]; return P.x === ${P.x + [0, 1, 0, -1][s.dir]} && P.y === ${P.y + [-1, 0, 1, 0][s.dir]} && P.m === 0; })()`))) { lost = s; break; } }
  ok('one screen: level 1 is won by both on one keyboard, as before, with no socket', !lost && await D.on('done') && D.sockets === n && (await D.save()).done[0], lost ?? await D.two());
  ok('  its menu has every button it had, and no Leave', (await D.ev(`[...document.querySelectorAll('#done button')].filter((b) => b.getClientRects().length).map((b) => b.id).join()`)) === 'nextBtn,replayBtn,levelsBtn' && await D.ev(`document.getElementById('leaveBtn').classList.contains('hide')`), null);
}

// ---- junk
async function runJunk(ok, A, B, R) {
  const Rules = loadRules(), EVIL = '<img src=x onerror="window.pwned=1">', wreck = [null, 'st', 7, [], '{', { t: 5 }, { t: 'lost' }, { t: 'fail' }, { t: 'closed' }, { t: 'onLost' }, { t: 'constructor' }, { t: '__proto__' }, { t: 'room', code: [1, 1, 1, 1] }, { t: 'err', why: 'full' }, { t: 'hi', g: 'rb' }, { t: EVIL }];
  const quiet = async (C) => !(await C.ev(`!!window.pwned || !!document.querySelector('img')`));
  // 1. a friend who follows sends junk to a page that leads
  await A.open(R.url); const code = await host(A), w = await stand(R); w.put({ t: 'join', code }); await w.next('room'); const V = (await w.next('hi')).v; w.put({ t: 'hi', g: 'cc', v: V, id: 0, own: false, ep: 0, on: false });
  await must('the stand-in was not let in', A.on('pick'), A); await A.ev('window.__cc.manual(true), window.__cc.start(0), true'); let n = 0; const run = (await A.two()).run, st = (o = {}) => ({ t: 'st', n: ++n, run, d: null, g: false, k: 0, kd: 0, stop: false, ...o });
  w.put(st()); await A.until('window.__cc.two.friend.n === 1'); const S0 = pick(await A.state());
  for (const m of wreck) w.put(m ?? 'null');
  for (const o of [{ d: 9 }, { d: -1 }, { d: '0' }, { d: 1.5 }, { d: {} }, { g: 1 }, { k: 'x' }, { k: -1 }, { k: null }, { kd: 4, k: 1 }, { run: 'x' }, { stop: 'no' }, { n: 1e300 }, { n: -5 }, { n: null }, { n: 1e9 }]) { w.put({ ...st({ k: 1, d: 0 }), ...o }); await sleep(12); }
  w.put(st({ run: run + 7, d: 0, k: 5 })); w.put(st({ s: { won: true }, at: 'pick', lv: 4, own: true, k: 5, won: true })); await A.until(`window.__cc.two.friend.n === ${n}`); await A.step(24); let S1 = await A.state();
  ok('a leader takes no notice of broken, made-up or old messages: nobody moved, nothing won, same cube', cells(S1) === cells(JSON.parse(S0)) && !S1.won && S1.level === 0 && await A.where() === 'play' && await quiet(A), [await A.two(), S1]);
  const n0 = n; w.put(st({ k: 5, n: 1, d: 0 })); w.put(st({ k: 6, kd: 0 })); ok('  and the next proper press still counts', await A.until('window.__cc.two.friend.tap === 0') && (await A.step(12), (await A.state()).players[1].y) === JSON.parse(S0).players[1].y - 1, [n0, await A.two(), await A.state()]);
  for (let i = 0; i < 1500; i++) w.put(st({ k: 7 + i, kd: i % 4 })); await A.until('window.__cc.two.friend.k > 60'); S1 = cells(await A.state()); await A.step(12); const S2 = await A.state();
  ok('  1500 at once move the friend one square at most, and never the other player', Math.abs(S2.players[1].x - JSON.parse(S0).players[1].x) + Math.abs(S2.players[1].y - JSON.parse(S0).players[1].y) <= 2 && S2.players[0].x === JSON.parse(S0).players[0].x, [S1, cells(S2)]);
  w.put({ t: 'st', junk: 'x'.repeat(6000) }); ok('  an oversized one costs the sender the line; the page keeps the cube', await A.on('wait') && (await A.state()).level === 0, await A.two()); await A.ev('window.__cc.manual(false), true');
  ok('  and nothing was saved as won', !((await A.save()).done ?? []).some(Boolean), await A.save());

  // 2. a friend who leads sends junk to a page that follows
  const before = JSON.stringify({ done: [true, false, false, false, false], colours: [4, 5], sound: true }); await B.open(R.url); await B.ev(`localStorage.setItem('${SAVE}', ${JSON.stringify(before)}), true`); await B.open(R.url);
  const h = await stand(R); h.put({ t: 'host' }); const room = await h.next('room'); await join(B, room.code); await h.next('hi'); h.put({ t: 'hi', g: 'cc', v: V, id: 77, own: true, ep: 1, on: true }); n = 0;
  const T = Rules.start(3); T.events = undefined; const good = (o = {}) => ({ t: 'st', n: ++n, id: 77, ep: 1, me: 0, col: [0, 1], run: 1, at: 'play', lv: 3, stop: false, s: { ...T, level: undefined }, ...o }), withS = (f) => { const s = JSON.parse(JSON.stringify(T)); delete s.level; f(s); return { s }; };
  const beatOn = setInterval(() => { if (h.readyState === 1) h.put(good()); }, 200);
  await must('the stand-in could not lead', B.on('play'), B); const show0 = pick(await B.state());
  const L = Rules.level(3), wall = L.tile.indexOf('#'), E = L.tile.indexOf('E'), ex = E % L.w, ey = Math.floor(E / L.w);
  // the believable ones first (in a wall, a door open with no key, won from the start): one without a shape could stop a careless page, and hide the rest
  const bad = [...wreck, ...[withS((s) => { s.players[0].x = wall % L.w; s.players[0].y = Math.floor(wall / L.w); }), withS((s) => { s.opened = [L.keys[0].id]; }), withS((s) => { s.won = true; }), { lv: Rules.LEVELS.length }, { lv: -1 }, { lv: '3' }, { lv: 'constructor' }, { at: EVIL }, { at: 'done' }, { me: 2 }, { col: [0, 0] }, { col: [EVIL, 1] }, { col: [0, 99] }, { col: null }, { id: 0 }, { ep: -1 }, { run: 0 }, { s: null }, { s: 'x' },
    withS((s) => { s.players[0].x = 1e9; }), withS((s) => { s.players[1].y = '3'; }), withS((s) => { s.players[1].m = 99; }), withS((s) => { s.players[0].dir = 7; }), withS((s) => { s.players[0].zap = -4; }), withS((s) => { s.players[0].safe = wall; }), withS((s) => { s.players[0].safe = 1e6; }), withS((s) => { delete s.players[1].grip; }),
    withS((s) => { s.blocks = []; }), withS((s) => { s.blocks[0] = null; }), withS((s) => { s.blocks[0].x += 4; }), withS((s) => { s.taken = [EVIL]; }), withS((s) => { s.taken = ['z']; }), withS((s) => { s.taken = 'k'; }), withS((s) => { s.tick = -1; }), withS((s) => { s.tick = 1.5; }), withS((s) => { s.won = 1; }), withS((s) => { s.players = []; }), { s: [] }].map((o) => ({ ...good(), ...o }))];
  clearInterval(beatOn);                                      // nothing good comes in between to paint over a bad one: each is given two frames to show itself
  const hello = { t: 'hi', g: 'cc', v: V, id: 77, own: true, ep: 1, on: true };      // said again it changes nothing, but the line isn't quiet: the relay itself drops some of the junk
  const frames = () => B.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  await B.ev(`(() => { const look = () => { const t = window.__cc.two; return JSON.stringify([{ ...window.__cc.state, events: 0 }, t.sid, t.me, t.col, t.run, t.at, t.lv, t.screen]); }, was = look(); window.odd = []; window.looking = setInterval(() => { const x = look(); if (x !== was && window.odd.length < 5) window.odd.push(x); }, 4); return true; })()`);
  for (const m of bad) { const got = B.got + 2; h.put(hello); h.put(m === null ? 'null' : typeof m === 'object' && m.t === 'st' ? { ...m, n: ++n } : m); for (let i = 0; i < 40 && B.got < got; i++) await sleep(10); await frames(); } const shown = await B.state(), odd = await B.ev('clearInterval(window.looking), window.odd');
  ok(`a follower drops ${bad.length} broken or impossible messages: same cube, same places the whole time, nothing put on the page`, !odd.length && pick(shown) === show0 && await B.where() === 'play' && await quiet(B), [odd, await B.two(), shown]);
  h.put({ ...good(withS((s) => { s.tick = 60; s.players[0].dir = 1; })) }); await B.until('window.__cc.state.tick === 60'); h.put({ ...good(withS((s) => { s.tick = 90; })), n: 2 }); h.put(good(withS((s) => { s.tick = 30; }))); await sleep(300); ok('  an old or repeated one never turns it back', (await B.state()).tick === 60, (await B.state()).tick);
  const winS = withS((s) => { s.tick = 5; s.won = true; for (const P of s.players) { P.x = P.px = ex; P.y = P.py = ey; P.m = P.zap = 0; } }), can = Rules.home({ ...T, ...winS.s });
  h.put(good({ ...winS, run: 2 })); ok('  a cube first seen when it is already won shows as won but is not saved', can && await B.until('window.__cc.state.won') && JSON.stringify(await B.save()) === before, [can, await B.two(), await B.save()]);
  ok('  the save is as it was, colours and all', JSON.stringify(await B.save()) === before, await B.save());

  // 3. what the later levels are made of: a level with each, and states of it that can't be
  let run2 = 2;
  for (const [what, n1] of [['ice', /~/], ['a spring', /j/], ['teleporters', /t/], ['a platform', null], ['gravity', /g/]].map(([w2, re]) => [w2, Rules.LEVELS.findIndex((D) => (re ? re.test(D.map.join('')) : D.lifts?.length))])) {
    if (!ok(`there is a level with ${what}`, n1 >= 0, null)) continue; run2++;
    const Z = Rules.level(n1), T1 = JSON.parse(JSON.stringify(Rules.start(n1))); delete T1.level; delete T1.events; const put = (o) => h.put({ ...good(), lv: n1, run: run2, ...o }), where1 = (re) => Z.tile.findIndex((t) => re.test(t)), to = (o, i, m = 0, how = 0, from = i) => Object.assign(o, { x: i % Z.w, y: Math.floor(i / Z.w), px: from % Z.w, py: Math.floor(from / Z.w), m, how });
    put({ s: T1 }); if (!(await B.until(`window.__cc.state.level === ${n1} && window.__cc.two.run === ${run2}`))) { ok(`${what}: a good state is shown`, false, await B.two()); continue; }
    const was = pick(await B.state()), wrongs = [], w3 = (f) => { const s = JSON.parse(JSON.stringify(T1)); s.tick = 10; f(s); wrongs.push(s); }, P0 = Z.starts[0], hole = where1(/_/), ice = where1(/~/), ring = where1(/t/), coil = where1(/j/);
    for (const v of [9, -1, 1.5, '1', null, EVIL]) w3((s) => { s.players[0].how = v; }); w3((s) => { delete s.players[1].how; });
    for (const how of [1, 3, 4, 5, 6]) { w3((s) => { to(s.players[0], P0, 6, how, P0 - Z.w); }); w3((s) => { s.players[0].how = how; }); }       // moving in a way this square doesn't make anybody move
    w3((s) => { s.players[0].how = 2; }); w3((s) => { to(s.players[0], P0 - 2 * Z.w, 6, 0, P0); });
    for (const v of [1, 'x', null, undefined]) w3((s) => { s.up = v; }); for (const v of [-1, Rules.TURN + 1, '3', null, 0.5, undefined]) w3((s) => { s.turn = v; });
    if (!Z.tile.includes('g')) { w3((s) => { s.up = true; }); w3((s) => { s.turn = 5; }); }
    for (const v of [null, undefined, 'x', {}, [...T1.lifts, { i: 0, from: 0, m: 0 }]]) w3((s) => { s.lifts = v; });
    if (Z.lifts.length) { for (const l of [null, 7, {}, { i: Z.lifts[0].n + 1, from: Z.lifts[0].n, m: 3 }, { i: -1, from: 0, m: 3 }, { i: 0, from: 0, m: 3 }, { i: 1, from: 0, m: 0 }, { i: 1, from: 0, m: 13 }, { i: '0', from: 0, m: 0 }, { i: 2, from: 0, m: 6 }]) w3((s) => { s.lifts[0] = l; }); w3((s) => { s.lifts.pop(); }); }
    if (hole >= 0) { const bare = Z.tile.findIndex((t, i) => t === '_' && !Z.lifts.some((_, k) => Rules.liftCell({ level: n1 }, k, 0) === i)); w3((s) => { to(s.players[0], bare); }); w3((s) => { s.players[1].safe = bare; }); if (T1.blocks.length) w3((s) => { to(s.blocks[0], bare); }); }
    if (ice >= 0) w3((s) => { to(s.players[0], ice, 6, 3, ice); }); if (ring >= 0) w3((s) => { to(s.players[0], ring, 6, 3, P0); }); if (coil >= 0) w3((s) => { to(s.players[0], P0, 6, 6, coil); });
    await B.ev(`(() => { const look = () => { const t = window.__cc.two; return JSON.stringify([{ ...window.__cc.state, events: 0 }, t.sid, t.run, t.screen]); }, was = look(); window.odd = []; window.looking = setInterval(() => { const x = look(); if (x !== was && window.odd.length < 5) window.odd.push(x); }, 4); return true; })()`);
    for (const s of wrongs) { const got = B.got + 2; h.put(hello); put({ s }); for (let i = 0; i < 40 && B.got < got; i++) await sleep(10); await frames(); } const odd1 = await B.ev('clearInterval(window.looking), window.odd'), now1 = await B.state();
    ok(`level ${n1 + 1} (${what}): a follower drops ${wrongs.length} states that can't be`, !odd1.length && pick(now1) === was && await quiet(B), [odd1, now1]);
    put({ s: { ...T1, tick: 20 } }); ok('  and the next good one is shown', await B.until('window.__cc.state.tick === 20'), await B.state());
  }
  w.close(); h.close();

  // 4. and nothing real is ever refused: the page's own check, over every tick of two players pressing anything at all. Each game starts somewhere
  //    along the shortest way out, so that the far ends of a level are tried as often as its start
  const text = fs.readFileSync(page, 'utf8'), from = text.indexOf('function clean(s, n) {'), clean = new Function('Rules', `const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;\n${text.slice(from, text.indexOf('\n}\n', from) + 2)}\nreturn clean;`)(Rules);
  let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
  for (let q = 0; q < Rules.LEVELS.length; q++) {
    let ticks = 0, refused = null; const hows = new Set(), M = Rules.start(q), starts = [JSON.stringify(M)];
    for (const s of await planFor(q)) { for (let t = 0; t < 12; t++) Rules.step(M, [0, 1].map((p) => (s && s.p === p ? { dir: t ? null : s.dir, grab: s.grab } : {}))); if (!M.won) starts.push(JSON.stringify(M)); }
    for (let g = 0; g < 100 && !refused; g++) { const S = JSON.parse(starts[Math.floor(rnd() * starts.length)]), I = [{}, {}], f = 0.02 + 0.1 * rnd(); for (let t = 0; t < 1000 && !S.won && !refused; t++, ticks++) { for (const p of [0, 1]) if (rnd() < f) I[p] = { dir: rnd() < 0.15 ? null : Math.floor(rnd() * 4), grab: rnd() < 0.3 }; Rules.step(S, I); bodies(S).forEach((o) => hows.add(o.how)); const c = clean(JSON.parse(JSON.stringify({ ...S, level: undefined, events: undefined })), q); if (!c || pick(c) !== pick(S)) refused = { t, S: JSON.stringify(S), c }; } }
    ok(`level ${q + 1}: all ${ticks} states of random play pass the check unchanged (ways of moving seen: ${[...hows].sort().join(' ')})`, !refused, refused);
  }
  // too rare for random play: a platform arrives in the very tick that somebody steps on a gravity switch
  for (let q = 0; q < Rules.LEVELS.length; q++) { const S = Rules.start(q), L = Rules.level(q), g = L.tile.indexOf('g'), d = [0, 1, 2, 3].find((k) => L.tile[g + Rules.DX[k] + Rules.DY[k] * L.w] === '.'); if (g < 0 || !L.lifts.length) continue;
    const x = g % L.w, y = Math.floor(g / L.w); Object.assign(S.players[0], { x, y, px: x + Rules.DX[d], py: y + Rules.DY[d], m: 1, how: 0 }); Object.assign(S.lifts[0], { i: 1, from: 0, m: 1 }); Rules.step(S, [{}, {}]);
    const c = clean(JSON.parse(JSON.stringify({ ...S, level: undefined, events: undefined })), q); ok(`level ${q + 1}: a platform that arrives just as gravity flips passes the check too`, S.turn > 0 && !S.lifts[0].m && c && pick(c) === pick(S), S); }
}

// ---- seat: the friend (in Node) goes quiet, so the page hangs up by itself; before it is back, somebody else sits down
async function runSeat(ok, A, B, R) {
  await A.open(R.url); const code = await host(A), w = await stand(R), x = await stand(R); w.put({ t: 'join', code }); await w.next('room'); const V = (await w.next('hi')).v, hi = { t: 'hi', g: 'cc', v: V, id: 0, own: false, ep: 0, on: false }; w.put(hi);
  await must('the stand-in was not let in', A.on('pick'), A); await A.ev('window.__cc.manual(true), window.__cc.start(2), window.__cc.step(1), true'); await A.key('down', 'ArrowUp'); await A.step(12); await A.key('up', 'ArrowUp'); const at = cells(await A.state()); w.q.length = 0;
  if (!(await w.next('peer-left'))) return ok('a friend who says nothing for 8 seconds: the page hangs up', false, await A.two());
  x.put({ t: 'join', code }); const sat = await x.next('room');
  ok('its seat is taken while it is away: it goes on trying instead of giving up', sat && await A.until('window.__cc.two.away && window.__cc.two.tries >= 3') && await A.where() === 'back', [sat, await A.two()]);
  x.close(); ok('  once the seat is free it is back in the room, with the same puzzle', await A.until('!window.__cc.two.away') && cells(await A.state()) === at && (await A.state()).level === 2, await A.two());
  w.put(hi); ok('  and plays on, still leading', await A.on('play') && (await A.two()).own, await A.two()); w.close();
}

// ---- touch
const SIZES = [[667, 375], [740, 360], [844, 390], [360, 740], [390, 844], [1024, 768], [1180, 820], [820, 1180]];
const KIND = { '667x375': 'phone-small', '844x390': 'phone', '390x844': 'phone-tall', '1180x820': 'tablet', '820x1180': 'tablet-tall' };
async function runTouch(ok, A, B, R) {
  A.touchy = B.touchy = true; const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2], apart = (a, b) => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
  const settle = (C) => C.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  const each = async (what, Cs, screens, sel, act) => {                   // the same page at every size
    for (const C of Cs) { const bad = [];
      for (const [w, h] of SIZES) { await C.size(w, h, true); await settle(C); const at = `${w}x${h}`;
        const r = await C.ev(`(() => { const all = [...document.querySelectorAll('${sel} button, ${sel} h2, ${sel} .note, ${sel} .pics')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { b: e.tagName === 'BUTTON', t: e.innerText.slice(0, 20), x: r.x, y: r.y, w: r.width, h: r.height }; });
          return { screen: window.__cc.two.screen, all, bad: all.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > innerWidth + 0.5 || r.y + r.h > innerHeight + 0.5 || (r.b && Math.min(r.w, r.h) < 44)) }; })()`);
        const clash = r.all.some((a, i) => r.all.slice(i + 1).some((b) => !apart(a, b))); if (r.bad.length || clash || !screens.includes(r.screen) || !r.all.length) bad.push({ at, clash, screen: r.screen, bad: r.bad }); if (KIND[at]) await C.shot(`${KIND[at]}-${C.name}-${what}`); }
      ok(`${what} (${C.name}): everything on screen, apart, and 44 px or more, at all ${SIZES.length} sizes`, !bad.length, bad); }
  };
  await A.size(844, 390, true); await B.size(844, 390, true); await A.open(R.url); await B.open(R.url);
  await each('title', [A], ['title'], '#title'); await A.tap('#twoBtn'); await A.on('off'); await each('two-devices', [A], ['off'], '#two'); await A.tap('[data-a=host]'); await A.on('wait'); await each('pictures', [A], ['wait'], '#two');
  await B.tap('#twoBtn'); await B.tap('[data-a=join]'); await enter(B, [1, 2]); await each('keypad', [B], ['join'], '#two'); await B.tap('[data-a=del]'); await B.tap('[data-a=del]');
  await enter(B, (await A.two()).code); await must('they did not meet', A.on('pick'), A, B); await must('they did not meet', B.on('pick'), A, B); await each('pick', [A, B], ['pick'], '#two');
  const N = loadRules().LEVELS.length;
  for (let n = 0; n < N; n++) { await begin(A, B, n);
    for (const [C, me] of [[A, 0], [B, 1]]) { const bad = [];
      for (const [w, h] of SIZES) { await C.size(w, h, true); await settle(C); const at = `${w}x${h}`;
        const g = await C.ev(`(() => { const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }; return { f: window.__cc.floor, pads: window.__cc.pads, hint: box(document.getElementById('hint')), pause: box(document.getElementById('pauseBtn')) }; })()`), F = { x: g.f.x0, y: g.f.y0, w: g.f.x1 - g.f.x0, h: g.f.y1 - g.f.y0 };
        const mine = g.pads[me]?.zone, friends = g.pads[1 - me]?.zone, bits = [F, mine, g.pause, g.hint], inside = (b) => b && b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
        if (friends?.w || !bits.every(inside) || bits.some((a, i) => bits.slice(i + 1).some((b) => !apart(a, b))) || Math.min(g.pause.w, g.pause.h) < 44 || F.w < 250) bad.push({ at, F, g }); if (KIND[at] && (n === 0 || n === 3 || n >= 5)) await C.shot(`${KIND[at]}-${C.name}-level-${n + 1}`); }
      ok(`level ${n + 1} (${C.name}): one stick, for its own player, clear of the room, the hint and pause, at all ${SIZES.length} sizes`, !bad.length, bad.slice(0, 2)); }
  }
  for (const [C, D] of [[A, B], [B, A]]) { await C.tap('#pauseBtn'); await C.on('pause'); await D.on('rest'); await each('pause', [C], ['pause'], '#pause'); await each('resting', [D], ['rest'], '#two'); await C.tap('#resumeBtn'); await A.on('play'); await B.on('play'); }

  const V = [[0, -30], [30, 0], [0, 30], [-30, 0]], held = new Map();
  const fingers = (C) => ({
    down: async (s) => { const me = C === A ? 0 : 1, pad = async () => (await C.ev('window.__cc.pads'))[me];
      if (!!s.grab !== !!held.get(C)) { await C.until(`!!window.__cc.pads[${me}].grab`); const g = (await pad()).grab; if (g) { await C.touch('touchStart', [[5, ...mid(g)]]); await C.touch('touchEnd', []); } held.set(C, !!s.grab); }
      const [x, y] = mid((await pad()).stick); await C.touch('touchStart', [[1, x, y]]); await C.touch('touchMove', [[1, x + V[s.dir][0], y + V[s.dir][1]]]); },
    up: async (s) => { await C.touch('touchEnd', []); if (s.grab) { const g = (await C.ev('window.__cc.pads'))[C === A ? 0 : 1].grab; if (g) { await C.touch('touchStart', [[5, ...mid(g)]]); await C.touch('touchEnd', []); } held.set(C, false); } } });
  await A.size(1024, 768, true); await B.size(390, 844, true);
  for (const n of [0, 3, ...Array.from({ length: N - 5 }, (_, i) => i + 5)]) { const t0 = Date.now(); await begin(A, B, n); const wrong = await play(A, B, [A, B], n, { hands: fingers, look: async () => { await A.shot(`touch-play-${n + 1}-tablet`); await B.shot(`touch-play-${n + 1}-phone`); } }); ok(`level ${n + 1} by touch alone, a tablet and a phone together: both get out`, !wrong && await A.on('done') && await B.on('done'), wrong ?? [await A.two(), await B.two()]); console.log(`  ... level ${n + 1} by touch: ${wrong ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); if (n === 0) await each('done', [A, B], ['done'], '#done'), await A.size(1024, 768, true), await B.size(390, 844, true); }
  await B.tap('#doneLeaveBtn'); ok('  the one who follows can leave from there, and the other is told', await B.on('title') && await A.on('wait') && /Your friend left/.test(await A.text()), [await B.two(), await A.two()]);
  // holding a cube: alone with the pictures, at the keypad, and asked for the friend's new pictures
  await each('alone-with-a-cube', [A], ['wait'], '#two'); await A.tap('[data-a=theirs]'); await A.on('join'); await each('keypad-with-a-cube', [A], ['join'], '#two'); await A.tap('[data-a=mine]'); await A.on('wait');
  await join(B, (await A.two()).code); await must('they did not meet again', B.on('done'), A, B); await begin(A, B, 1); const port = R.port; await stopRelayWait(R); await A.on('back'); await B.on('back'); await each('getting-back', [B], ['back'], '#two'); await startRelay(port);
  await must('not asked for new pictures', B.on('join', 60000), A, B); await must('no new pictures', A.on('wait', 60000), A, B); await each('asked-for-new-pictures', [B], ['join'], '#two');
  // the same page with more levels than it has now
  const more = Math.max(15, N + 1), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-two-more-'));
  try {
    fs.writeFileSync(path.join(dir, 'cube-cooperation.html'), withLevels(fs.readFileSync(page, 'utf8'), more)); const Q = await startRelay(0, [], dir);
    await A.size(844, 390, true); await B.size(844, 390, true); await together(A, B, Q.url); ok(`with ${more} levels all of them are there to pick`, (await A.ev(`document.querySelectorAll('#twoIn .lv').length`)) === more, null); await each('pick-more', [A, B], ['pick'], '#two'); await stopRelayWait(Q);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

async function main() {
  const all = [], unfinished = [], jobs = { levels: runLevels, live: runLive, things: runThings, drop: runDrop, alone: runAlone, doors: runDoors, junk: runJunk, seat: runSeat, touch: runTouch };
  for (const run of runs) {
    if (!jobs[run]) { unfinished.push(run + ': unknown run'); continue; }
    if (run !== 'junk') for (let n = 0; n < loadRules().LEVELS.length; n++) await planFor(n);    // found first, so the time limit is only for playing
    const t0 = Date.now(), [out, ok] = checker(); let timer;
    try {
      await Promise.race([(async () => {
        const R = await startRelay(), [A, B] = await Promise.all([device('leader'), device('follower')]); await A.size(1280, 800); await B.size(1280, 800);
        await jobs[run](ok, A, B, R); ok(run + ': no page errors on either device', !A.errs.length && !B.errs.length, [...A.errs, ...B.errs].slice(0, 6));
      })(), new Promise((_, j) => { timer = setTimeout(() => j(new Error(`over ${RUN_TIMEOUT_MS / 60000} min: killed`)), RUN_TIMEOUT_MS); })]);
    } catch (e) { unfinished.push(run + ': ' + (e?.message || e)); console.log(`${run}: did not finish: ${e?.stack || e}`); }
    finally { clearTimeout(timer); await killAll(); }
    all.push(...out); const bad = out.filter((r) => !r.pass);
    console.log(`${run}: ${out.length - bad.length}/${out.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
    for (const r of out) if (r.pass) console.log('  ok   ' + r.name);
    for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 1800));
  }
  const failed = all.filter((r) => !r.pass);
  console.log(`${page}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, ${unfinished.length} run(s) did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}
let code = 2;
try { code = await main(); } catch (e) { console.error('check failed: ' + (e?.stack || e)); } finally { await killAll(); }
process.exit(code);
