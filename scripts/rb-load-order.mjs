#!/usr/bin/env node
// #342 slice 0: the load-order prototype (scripts/rb-load-order/) in headless Chrome. The page checks the browser rules the
// Robot Battle split leans on, in the split's tag order (an import map; an inline classic script; the inline bootstrap module,
// which imports 'dep' through the import map and puts it on globalThis, as the split's bootstrap does with three.js; deferred
// classic scripts with ?v=N; a module file in the middle; more deferred classic scripts): an inline classic script runs while
// the page is read; the bootstrap, the deferred classic scripts and the module file run in document order after it; a
// deferred classic script right after the bootstrap reads its globalThis value at load; a classic script's dynamic import()
// of the bare name resolves through the import map to the same module; classic scripts share one global scope (a later one
// uses an earlier one's const, let, class and function at load); the module file sees theirs but keeps its own; a script
// that redeclares a name fails whole while the rest run; DOMContentLoaded comes after them all. The same page is on Pages for an iPad:
// https://danieleugenewilliams.github.io/agent-ux/scripts/rb-load-order/
// Served over http by this script with the relay's MIME table and nosniff (as Pages serves .js); a headless Chrome, muted, not
// detached, killed with its profile deleted on every way out; the server closed on every way out.
// Usage: node scripts/rb-load-order.mjs [--json]     Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome.
// Exit 0 only if every check passes; 1 on a failed check; 2 if it could not run.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const json = process.argv.includes('--json');
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rb-load-order');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const served = [];
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const f = path.join(dir, path.normalize(u)); served.push(req.url.replace(/^\/+/, ''));
  if (!f.startsWith(dir + path.sep) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }); res.end(fs.readFileSync(f));
});
const closeServer = () => { try { server.closeAllConnections?.(); server.close(); } catch {} };

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const b of [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')]) {
    if (!fs.existsSync(b)) continue;
    for (const d of fs.readdirSync(b).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse())
      for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) { const p = path.join(b, d, sub); if (fs.existsSync(p)) return p; }
  }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium']) if (fs.existsSync(p)) return p;
  throw new Error('no Chrome found: set CHROME=/path/to/chrome');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let S = null;
function killSync() { if (!S || S.cleaned) return; S.cleaned = true; try { S.ws?.close(); } catch {} try { S.chrome.kill('SIGKILL'); } catch {} try { fs.rmSync(S.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {} }
process.on('exit', () => { killSync(); closeServer(); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { killSync(); closeServer(); process.exit(code); });
setTimeout(() => { console.error('hard timeout: over 5 min; closing Chrome'); killSync(); closeServer(); process.exit(2); }, 5 * 60 * 1000).unref();

try {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  const chromeBin = findChrome(), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-load-order-'));
  const chrome = spawn(chromeBin, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  S = { chrome, prof, exited: false }; chrome.on('error', () => {}); chrome.on('exit', () => { S.exited = true; });
  let tgt, port;
  for (let i = 0; i < 150 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start (' + chromeBin + ')');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  await send('Page.enable'); await send('Page.navigate', { url });
  let L = null;
  for (let i = 0; i < 100 && !(L = await ev('window.__lo && window.__lo.done ? window.__lo : null')); i++) await sleep(100);
  if (!L) throw new Error('the page did not finish (window.__lo.done)');
  const checks = [...L.results, { name: 'every file was asked for with its ?v (served: ' + served.filter((u) => /\.js\?v=\d+$/.test(u)).length + ' scripts)', pass: ['dep.js', 'a.js', 'b.js', 'm.js', 'c.js', 'clash.js', 'report.js'].every((f) => served.includes(f + '?v=1')) }];
  const failed = checks.filter((c) => !c.pass);
  if (json) console.log(JSON.stringify({ checks, log: L.log, errors: L.errors, failed: failed.length }, null, 1));
  else { for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} ${c.name}${c.pass ? '' : '  got ' + c.got}`); console.log(`load order: ${checks.length - failed.length}/${checks.length} pass: ${failed.length ? 'FAIL' : 'PASS'}`); }
  killSync(); closeServer(); process.exit(failed.length ? 1 : 0);
} catch (e) { console.error('could not run: ' + e.message); killSync(); closeServer(); process.exit(2); }
