// Cube Cooperation (#404): one relay and as many headless Chromes as a check wants, each one a device. Shared by cc-two.mjs and
// cc-design.mjs; it is not a check by itself. Call useDevices({ page, shots }) first. Everything started here is killed on every way out.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planFor } from './cc-solver.mjs';

const WAIT = 30000, SAVE = 'cube-cooperation:v1', repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); let page = null, shots = null;
export function useDevices(o) { page = o.page; shots = o.shots; }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const checker = () => { const out = []; return [out, (name, pass, got) => { out.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; }]; };

// ---- the relay and the Chromes: children of this script, killed on every way out
export const relays = new Set();
const chromes = new Set();
export async function startRelay(port = 0, more = [], root = path.dirname(page)) {
  const proc = spawn(process.execPath, [path.join(repo, 'scripts/ww-relay.mjs'), '--host', '127.0.0.1', '--port', String(port), '--root', root, ...more], { stdio: ['ignore', 'pipe', 'pipe'] });
  const R = { proc, out: '', exited: false }; relays.add(R);
  proc.on('exit', () => { R.exited = true; relays.delete(R); }); for (const o of [proc.stdout, proc.stderr]) o.on('data', (d) => { R.out += d; });
  for (let i = 0; i < 400 && !R.port && !R.exited; i++) { const m = R.out.match(/http:\/\/127\.0\.0\.1:(\d+)\//); if (m) { R.port = +m[1]; R.url = `http://127.0.0.1:${m[1]}/cube-cooperation.html`; } else await sleep(50); }
  if (!R.port) { stopRelay(R); throw new Error('the relay did not start: ' + R.out); }
  return R;
}
// one device's own line to the relay, which can be cut and mended without the other device noticing anything but the friend going.
// hold(): what the device says gets no further until free(), and is lost if the line is cut first; it still hears everything
const lines = new Set();
export async function lineTo(R) {
  const socks = new Set(), L = { up: true, held: null, hold() { L.held = []; }, free() { for (const [d, o] of L.held ?? []) o.write(d); L.held = null; }, cut() { L.up = false; L.held = null; for (const s of socks) s.destroy(); }, mend() { L.up = true; }, close() { L.cut(); L.server.close(); lines.delete(L); } };
  L.server = net.createServer((a) => { if (!L.up) return a.destroy(); const b = net.connect(R.port, '127.0.0.1'); for (const [s, o] of [[a, b], [b, a]]) { socks.add(s); s.on('error', () => {}); s.on('close', () => { socks.delete(s); o.destroy(); }); s.on('data', (d) => (L.held && s === a ? L.held.push([d, o]) : o.write(d))); s.on('end', () => o.end()); } });
  await new Promise((res) => L.server.listen(0, '127.0.0.1', res)); L.url = `http://127.0.0.1:${L.server.address().port}/cube-cooperation.html`; lines.add(L); return L;
}
export const stopRelay = (R) => { try { R.proc.kill('SIGKILL'); } catch {} };
export async function stopRelayWait(R) { stopRelay(R); for (let i = 0; i < 100 && !R.exited; i++) await sleep(20); }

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
export async function killAll() {
  for (const R of relays) stopRelay(R); for (const L of lines) L.close();
  const all = [...chromes]; for (const S of all) try { S.chrome.kill('SIGKILL'); } catch {}
  for (let i = 0; i < 50 && all.some((S) => !S.exited); i++) await sleep(20);
  all.forEach(killChrome);
}
process.on('exit', () => { for (const R of relays) stopRelay(R); [...chromes].forEach(killChrome); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { killAll().finally(() => process.exit(code)); });

// ---- one device
const VK = { Space: 32, Enter: 13, Escape: 27, Backspace: 8, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ShiftRight: 16, Slash: 191, Period: 190, Backslash: 220 };
export async function device(name) {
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
  C.key = (type, code) => { const key = { Space: ' ', Slash: '/', Period: '.', Backslash: '\\', ShiftRight: 'Shift' }[code] ?? code.replace(/^(Key|Digit)/, '');
    return send('Input.dispatchKeyEvent', { type: type === 'up' ? 'keyUp' : 'keyDown', code, key, windowsVirtualKeyCode: VK[code] ?? key.charCodeAt(0), ...(type === 'down' && code === 'Enter' ? { text: '\r' } : type === 'down' && code === 'Space' ? { text: ' ' } : {}) }); };
  C.press = async (code) => { await C.key('down', code); await C.key('up', code); };
  C.touch = (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([i, x, y]) => ({ id: i, x, y })) });
  C.tap = async (sel) => {
    const b = await C.ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`); if (!b) throw new Error(`${name}: nothing to tap: ${sel} (on ${await C.where()})`);
    await C.click(b);
  };
  C.click = async (b) => {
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
export const must = async (what, ok, ...Cs) => { if (!(await ok)) throw new Error(`${what} (${(await Promise.all(Cs.map(async (C) => C.name + ': ' + JSON.stringify(await C.two())))).join('; ')})`); };
export async function host(C) { await C.tap('#twoBtn'); await C.tap('[data-a=host]'); await must('no code after Host', C.on('wait'), C); return (await C.two()).code; }
export async function enter(C, code) { for (const i of code) await C.tap(`[data-a=key][data-i="${i}"]`); }
export async function join(C, code) { await C.tap('#twoBtn'); await C.tap('[data-a=join]'); await enter(C, code); }
export async function together(A, B, url) { await A.open(url); await B.open(url); const code = await host(A); await join(B, code); await must('they did not meet', A.on('pick'), A, B); await must('they did not meet', B.on('pick'), A, B); return code; }
export async function begin(A, B, n, manual = true) { await A.ev(`window.__cc.manual(${manual}), window.__cc.start(${n}), true`); await must('level did not open', A.on('play'), A, B); await must('level did not open on the other', B.until(`window.__cc.two.screen === 'play' && window.__cc.state.level === ${n} && window.__cc.two.run === ${(await A.two()).run}`), A, B); }

// ---- playing: s.p's own device does it; the leader's clock is wound only once the press is there
export const pick = (S) => JSON.stringify({ ...S, events: 0 }), cells = (S) => S.players.map((P) => [P.x, P.y]).join(' | ');
export async function same(L, F) { const a = await L.state(); if (!(await F.until(`window.__cc.state.tick === ${a.tick} && window.__cc.state.won === ${a.won}`))) return { leader: a, follower: await F.state() }; const b = await F.state(); return pick(a) === pick(b) ? null : { leader: a, follower: b }; }
export const ARROW = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'], WASD = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
const USE = ['KeyQ', 'Period', 'KeyF', 'Backslash'];           // on two devices all four are this device's own player's
export const byKeys = (C, i) => ({ down: async (s) => { if (s.use) return C.key('down', USE[i % 4]); if (s.grab) await C.key('down', i % 2 ? 'Space' : 'Enter'); await C.key('down', (i % 3 ? ARROW : WASD)[s.dir]); }, up: async (s) => { if (s.use) return C.key('up', USE[i % 4]); await C.key('up', (i % 3 ? ARROW : WASD)[s.dir]); if (s.grab) await C.key('up', i % 2 ? 'Space' : 'Enter'); } });
// A run that could not see what it is there to judge says so: thrown, it ends the run as unfinished (exit 2), which is not a pass
export class CantJudge extends Error {}
const AWAY = `['wait', 'back', 'connecting', 'join', 'title'].includes(window.__cc.two.screen)`, JUDGE = 120000;
// the page notes which screen was up when a key, finger or button last reached it
const watch = (C) => C.ev(`(() => { window.__ccAt = null; if (!window.__ccSees) { window.__ccSees = true; for (const t of ['keydown', 'touchstart', 'touchmove', 'mousedown']) addEventListener(t, () => { window.__ccAt = window.__cc.two.screen; }, { capture: true, passive: true }); } return true; })()`);
export const said = (C) => { for (let i = C.sent.length - 1; i >= 0; i--) if (C.sent[i].includes('"kd":')) return JSON.parse(C.sent[i]); return null; };
// wind the leader's clock, which only goes while it is in play: if the line has dropped, first wait for the friend
async function wind(L, n) { if (!(await L.until(`!${AWAY} && (window.__cc.step(${n}), true)`, JUDGE))) throw new CantJudge(`the leader was never back in play: ${JSON.stringify(await L.two())}`); }
// Press, and wait for the press to be with the leader. What is waited for is where the press has got to, however long that takes:
//   there     - the leader has it
//   lost      - the leader's count of presses has caught up with the follower's, or the follower goes on without counting it, and it isn't there
//   not made  - the page was showing that the friend is away when the key went down, as a player can see: once both are back, press again
// If none of these can be told, the run can't judge.
export async function press(L, F, C, hands, s) {
  const k = s.use ? 'u' : 'k', there = s.use ? '!!f.use' : `f.tap === ${s.dir} && f.g === ${!!s.grab}`;
  for (let again = 0; again < 6; again++) {
    for (const D of [L, F]) if (!(await D.until(`!${AWAY}`, JUDGE))) throw new CantJudge(`${D.name} is not in play: ${JSON.stringify(await D.two())}`);
    await watch(C); const was = said(C)?.[k] ?? 0, n0 = C.sent.length; await hands.down(s);
    const at = await C.ev('window.__ccAt'); if (at === null) throw new CantJudge(`${C.name}: the page never saw the press`);
    if (at !== 'play') { console.log(`  ... ${C.name} was on "${at}" when the key went down: pressed again once back in play`); await hands.up(s); continue; }
    if (C !== F) return null;
    for (const t0 = Date.now(); Date.now() - t0 < JUDGE; await sleep(25)) {
      const mine = said(C), [f, got, on] = await L.ev(`(() => { const t = window.__cc.two, f = t.friend; return [f, !!f && ${there}, t.screen]; })()`);
      if (got) return null;
      if (on !== 'play' || !f?.hi || !mine) continue;
      if (mine[k] > was && f[k] === mine[k]) return { lost: s, counted: true, friend: f };
      const since = C.sent.slice(n0).filter((m) => m.includes('"kd":')).map((m) => JSON.parse(m));
      if (await C.where() === 'play' && since.length > 30 && since.every((m) => m[k] === was) && f.n > since[20].n) return { lost: s, counted: false, friend: f };
    }
    throw new CantJudge(`the press neither arrived nor was lost: ${JSON.stringify([s, await L.two(), await F.two()])}`);
  }
  throw new CantJudge('the line kept dropping before a key could be pressed');
}
// Escape, then Leave on the pause panel, as a player does it. If the line drops meanwhile the pause panel gives way to the waiting one and must come
// back by itself; the Leave on the waiting panel is another button and isn't taken for this one
export async function leavePause(C) {
  let paused = false;
  for (let i = 0; i < 6; i++) {
    await must('neither in play nor paused', C.until(`['play', 'pause'].includes(window.__cc.two.screen)`, JUDGE), C);
    if (await C.where() === 'play') { if (paused) throw new Error(`${C.name}: the pause was gone when the friend came back`); await C.press('Escape'); await must('Escape did not pause', C.until(`window.__cc.two.screen !== 'play'`), C); paused = await C.ev('window.__cc.two.paused'); }
    const b = await C.ev(`(() => { const r = document.querySelector('#leaveBtn')?.getBoundingClientRect(); return { on: window.__cc.two.screen, at: r?.width ? [r.x + r.width / 2, r.y + r.height / 2] : null }; })()`);
    if (b.on !== 'pause') { console.log(`  ... ${C.name}: "${b.on}" instead of the pause panel: waiting for the friend`); continue; }
    paused = true; if (!b.at) throw new Error(`${C.name}: no Leave on the pause panel`);
    await watch(C); await C.click(b.at); const at = await C.ev('window.__ccAt'); if (at !== 'pause') { if (await C.where() === 'title') throw new CantJudge(`${C.name}: left from "${at}", not from the pause panel`); continue; }
    return must('Leave on the pause panel did not leave', C.on('title'), C);
  }
  throw new CantJudge(`${C.name}: the line kept dropping before Leave could be tapped`);
}
// devs: [player 1's device, player 2's]; L: whichever leads
export async function beat(L, F, C, hands, s) {
  const bad = await press(L, F, C, hands, s); if (bad) return bad;
  await wind(L, 6); await hands.up(s);
  if (C === F && !(await L.until('(() => { const f = window.__cc.two.friend; return f && f.d === null; })()', JUDGE))) return { stuck: s };
  await wind(L, 6); return null;
}
export async function play(L, F, devs, n, { from = 0, to = Infinity, hands = byKeys, look, beats = null, mishaps = false } = {}) {
  beats ??= await planFor(n); if (!beats) return 'no way out was found';
  for (let i = from; i < Math.min(to, beats.length); i++) {
    const s = beats[i]; if (s) { const bad = await beat(L, F, devs[s.p], hands(devs[s.p], i), s); if (bad) return { beat: i, ...bad }; } else await L.step(12);
    const S = await L.state(); if (!mishaps && S.players.some((P) => P.zap || P.caught)) return { beat: i, zapped: S };
    const differ = await same(L, F); if (differ) return { beat: i, differ };
    if (look && i === Math.floor(beats.length / 2)) await look();
  }
  if (to !== Infinity) return null;
  await L.step(2); if (!(await L.state()).won) return { won: false, S: await L.state() };
  return same(L, F);
}

// somebody who isn't the game at all, on the relay
export function stand(R) {
  return new Promise((res, rej) => {
    const w = new WebSocket(`ws://127.0.0.1:${R.port}/ww`), q = []; w.q = q; w.onmessage = (e) => { try { q.push(JSON.parse(e.data)); if (q.length > 400) q.splice(0, 200); } catch {} }; w.onopen = () => res(w); w.onerror = () => rej(new Error('the stand-in could not connect'));
    w.next = async (t, ms = WAIT) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { const i = q.findIndex((m) => m.t === t); if (i >= 0) return q.splice(i, 1)[0]; await sleep(15); } return null; }; w.put = (m) => w.send(typeof m === 'string' ? m : JSON.stringify(m));
  });
}
