#!/usr/bin/env node
// Robot Battle #368 (#342's split): what the page does when one of its split files is a 404, as on Pages if a file wasn't
// deployed. rb-move-guard's tags check stops that happening (every file the page loads is in git, and Pages publishes it);
// this pins what happens if it does anyway, so a slice that changes it is seen. The page is served by this script (with
// text/javascript and nosniff, as Pages serves .js) once with every file, then once for each file in scripts/rb-split.json
// with only that file a 404:
//   whole    - with every file: the game starts, every split file is asked for once and answered, and there are no page
//              errors.
//   missing  - for each split .js file a 404: the game does not start (so nothing half-works and nothing is saved on a fresh
//              device by a game missing part of its code), and the console names the missing file (the 404).
//              For a split .css file a 404: the game still starts, unstyled, and the console names the file.
// Started means window.__rb is up and the loading screen has gone: boot takes it away in its last lines, after every init.
// __rb alone comes too early, before boot has run (#342's decision of 2026-12-28). With a file missing, the loading screen
// must still be there when the wait ends, whether or not __rb came up.
// The game shows no message of its own for a missing file (#368 chose to pin this rather than change the game).
// One headless Chrome (muted, not detached, killed with its profile deleted on every way out); the server is closed on every
// way out; a run over 60 s plus 25 s per file in scripts/rb-split.json is stopped.
//
// Usage:  node scripts/rb-split-404.mjs [path/to/robot-battle.html] [--manifest path] [--json]
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check passes; 1 on a failed check; 2 if it could not run.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let json = false, target = null, manifestPath = path.join(repo, 'scripts/rb-split.json');
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--manifest') manifestPath = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const M = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const page = path.resolve(target ?? path.join(repo, M.page || 'robot-battle.html'));
const pageDir = path.dirname(page), pageName = path.basename(page);
const STARTED = `!!window.__rb && !document.getElementById('loading')`;
const BOOT_MS = 20000;   // (how long after the page has loaded the game gets to start: it starts in well under a second)

// ---- the server: the page's folder (else the repo) under /agent-ux/, as Pages serves it; `gone` answers 404
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json' };
let gone = null, asked = [];
function fileFor(u) {
  const m = /^\/agent-ux\/(.+)$/.exec(u); if (!m) return null;
  const rel = path.normalize(m[1]).replace(/^(\.\.[/\\])+/, '');
  for (const root of [pageDir, repo]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
}
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), rel = u.replace(/^\/agent-ux\//, '');
  asked.push(rel);
  const f = rel === gone ? null : rel === pageName ? page : fileFor(u); let body = null; try { body = f && fs.readFileSync(f); } catch {}
  if (!body) { res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>404</title>'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }); res.end(body);
});
const closeServer = () => { try { server.closeAllConnections?.(); server.close(); } catch {} };

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const b of [path.join(os.homedir(), 'Library/Caches/ms-playwright'), path.join(os.homedir(), '.cache/ms-playwright')]) {
    if (!fs.existsSync(b)) continue;
    for (const d of fs.readdirSync(b).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse())
      for (const sub of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-mac-x64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) { const p = path.join(b, d, sub); if (fs.existsSync(p)) return p; }
  }
  for (const p of ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (fs.existsSync(p)) return p;
  throw new Error('no Chrome found: set CHROME=/path/to/chrome');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let shared = null;
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-split-404-'));
  const chrome = spawn(findChrome(), ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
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
const HARD_TIMEOUT_MS = (60 + 25 * (M.files || []).length) * 1000;   // (#342 2026-12-22: 60 s base + 25 s per split file, above each file's 20 s boot window)
const hard = setTimeout(() => { console.error(`hard timeout: over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => { closeServer(); process.exit(124); }); }, HARD_TIMEOUT_MS); hard.unref();

async function connect(S) {
  let tgt, port;
  for (let i = 0; i < 450 && !tgt && !S.exited; i++) {
    try { const f = fs.readFileSync(path.join(S.prof, 'DevToolsActivePort'), 'utf8'); if (f.includes('\n')) port = parseInt(f, 10) || undefined; } catch {}
    if (port) try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!tgt) await sleep(200);
  }
  if (!tgt) throw new Error('Chrome did not start');
  const ws = S.ws = new WebSocket(tgt.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; ws.onclose = () => j(new Error('Chrome closed the connection')); });
  let id = 0; const pend = new Map(); let errs = [];
  ws.onclose = () => { for (const [, f] of pend) f({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); pend.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon|models\//.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => { const v = await send('Runtime.evaluate', { expression, returnByValue: true }); if (v.result?.exceptionDetails) return undefined; return v.result?.result?.value; };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  // one run: the page with `missing` a 404; whether the game came up, and the errors it logged
  return async (missing) => {
    gone = missing; asked = []; errs = [];
    await send('Page.navigate', { url: 'about:blank' }); await sleep(100);
    await send('Storage.clearDataForOrigin', { origin: base.replace(/\/agent-ux\/$/, ''), storageTypes: 'local_storage' }); errs = [];
    await send('Page.navigate', { url: base + pageName });
    let loaded = false, up = false;
    for (let i = 0; i < 300 && !loaded; i++) { await sleep(100); loaded = await ev(`document.readyState === 'complete' && location.pathname.endsWith(${JSON.stringify('/' + pageName)})`) === true; }
    const t0 = Date.now();
    while (loaded && !up && Date.now() - t0 < BOOT_MS) { up = await ev(STARTED) === true; if (!up) await sleep(200); }
    if (up) await sleep(500);   // (anything the first frames log)
    const loading = await ev(`!!document.getElementById('loading')`);
    const keys = (await ev(`Object.keys(localStorage).filter((k) => k.startsWith('robotbattle.')).sort()`)) ?? null;
    return { loaded, up, loading, keys, errs: [...errs], asked: [...asked] };
  };
}

let base = null, code = 0;
const checks = [];
const ok = (name, pass, got) => { checks.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
try {
  if (!Array.isArray(M.files) || !M.files.length) throw new Error('the manifest lists no split files');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/agent-ux/`;
  const S = launch();
  try {
    const run = await connect(S);
    const w = await run(null);
    ok('whole: the game starts (window.__rb comes up and the loading screen goes)', w.loaded && w.up, { loaded: w.loaded, up: w.up, loading: w.loading, errs: w.errs.slice(0, 5) });
    const counts = M.files.map((f) => [f.path, w.asked.filter((a) => a === f.path).length]).filter(([, n]) => n !== 1);
    ok(`whole: each of the ${M.files.length} split files is asked for once`, counts.length === 0, counts);
    ok('whole: no page errors', w.errs.length === 0, w.errs.slice(0, 5));
    for (const f of M.files) {
      const r = await run(f.path), js = f.path.endsWith('.js');
      const named = r.errs.some((e) => e.includes(f.path) && /404|not found/i.test(e));
      ok(`missing ${f.path}: it was asked for and answered 404, and the console names it`, r.asked.includes(f.path) && named, { asked: r.asked.includes(f.path), errs: r.errs.slice(0, 5) });
      if (js) {
        ok(`missing ${f.path}: the game does not start (the loading screen is still up ${BOOT_MS / 1000} s after the page loaded)`, r.loaded && !r.up && r.loading === true, { loaded: r.loaded, up: r.up, loading: r.loading, errs: r.errs.slice(0, 5) });
        ok(`missing ${f.path}: nothing is saved (no robotbattle.* key on a fresh device)`, Array.isArray(r.keys) && r.keys.length === 0, r.keys);
      }
      else ok(`missing ${f.path}: the game still starts, unstyled`, r.loaded && r.up, { loaded: r.loaded, up: r.up, errs: r.errs.slice(0, 5) });
    }
  } finally { await kill(S); }
} catch (e) { console.error('could not finish: ' + e.message); code = 2; }

const failed = checks.filter((c) => !c.pass);
if (json) console.log(JSON.stringify({ page, checks, failed: failed.length }, null, 1));
else {
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} ${c.name}${c.pass ? '' : '\n     ' + JSON.stringify(c.got)?.slice(0, 1200)}`);
  console.log(`split 404 (${path.relative(repo, page) || page}): ${checks.length - failed.length}/${checks.length} pass${code ? ', could not finish' : failed.length ? ': FAIL' : ': PASS'}`);
}
clearTimeout(hard); closeServer();
process.exit(code || (failed.length ? 1 : 0));
