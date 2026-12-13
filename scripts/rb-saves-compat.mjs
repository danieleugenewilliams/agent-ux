#!/usr/bin/env node
// Robot Battle #342: saves and backups read and write the same on this page as on the base's (default origin/main), so a
// refactor slice that moves code can't lose or change anyone's progress. Both pages are served by this script from one
// origin (/base/ and /head/), so they share one localStorage, as two versions of the game on one device do. Each case starts
// from a fixture (scripts/rb-saves-fixtures.json: made-up players, "Player A" and "Tester") and runs the same script on
// each page, with the clock and the dice frozen; every robotbattle.* key, the profiles and the backup (apart from its
// exported time) must come out identical:
//   load     - each storage fixture (fresh; records only, from before profiles; a format-2-era player with a squad and world
//              finds and rings; that player with storage nearly full) as the page loads it;
//   wave     - then a scripted wave: the first player (Guest on a fresh device) picked, a few facts answered and saved, wave
//              1 brought out and cleared (one part taken from each robot);
//   full     - storage filled to its real quota (no stub), a new player made with ~60 chars free so the profile list's write
//              waits (#242), picked and a fact answered: what reaches disk, and the backup made then (it holds what waits);
//   restore  - each backup fixture (format 1, format 2) restored onto a fresh device and onto the format-2 player, with each
//              choice (best, device, backup);
//   across   - the backup each page made restored into the other page on a fresh device: the same as restoring it into the
//              page that made it.
// With --backups DIR, also every *.json backup in DIR (Daniel's real ones, run locally: decision E), each restored with
// 'best' onto a fresh device on both pages: only counts and pass or fail are printed, never a name, an id or any content. It
// fails unless every file is valid, restored and the same on both pages (#368), and if DIR holds no .json file.
// The base's files come from git (git archive of the page and robot-battle/ into a temporary folder, deleted on exit);
// anything else either page asks for (models/) from the page's own folder, else the repo. Each page is its own headless
// Chrome run (muted, not detached, killed with its profile deleted on every way out); the server is closed on every way out.
//
// Usage:
//   node scripts/rb-saves-compat.mjs                         # ./robot-battle.html against origin/main
//   node scripts/rb-saves-compat.mjs path.html --base REF    # another page, or another base
//   node scripts/rb-saves-compat.mjs --backups DIR           # also the backups in DIR (counts only)
//   node scripts/rb-saves-compat.mjs --json
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
let json = false, target = null, baseRef = 'origin/main', backupsDir = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--base') baseRef = args[++i];
  else if (args[i] === '--backups') backupsDir = path.resolve(args[++i]);
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = path.resolve(target ?? path.join(repo, 'robot-battle.html'));
const pageDir = path.dirname(page);
const FIX = JSON.parse(fs.readFileSync(path.join(repo, 'scripts/rb-saves-fixtures.json'), 'utf8'));

// ---- the base's files, from git
const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-saves-base-'));
const cleanBase = () => { try { fs.rmSync(baseDir, { recursive: true, force: true }); } catch {} };
try {
  execFileSync('git', ['-C', repo, 'rev-parse', '--verify', baseRef + '^{commit}'], { stdio: 'ignore' });
  for (const p of ['robot-battle.html', 'robot-battle']) {
    let tar; try { tar = execFileSync('git', ['-C', repo, 'archive', baseRef, p], { maxBuffer: 256e6, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { if (p === 'robot-battle.html') throw new Error('no robot-battle.html at ' + baseRef); continue; }
    execFileSync('tar', ['-x', '-C', baseDir], { input: tar });
  }
} catch (e) { console.error('could not read the base: ' + e.message); cleanBase(); process.exit(2); }

// ---- the server: /base/... and /head/... (each page's folder, else the repo), /none (a blank page on the same origin)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
function fileFor(u) {
  const m = /^\/(base|head)\/(.+)$/.exec(u); if (!m) return null;
  if (m[1] === 'head' && m[2] === 'robot-battle.html') return page;
  const rel = path.normalize(m[2]).replace(/^(\.\.[/\\])+/, '');
  for (const root of [m[1] === 'base' ? baseDir : pageDir, repo]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  return null;
}
let base = null;
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === '/none') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<!doctype html><title>none</title>'); return; }
  const f = fileFor(u); let body = null; try { body = f && fs.readFileSync(f); } catch {}
  if (!body) { res.writeHead(404); res.end(); return; }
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
const chromeBin = findChrome();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let shared = null;
function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-saves-compat-'));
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
process.on('exit', () => { killSync(shared); closeServer(); cleanBase(); });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { kill(shared).finally(() => { closeServer(); cleanBase(); process.exit(code); }); });
const HARD_TIMEOUT_MS = 5 * 60 * 1000;   // (per page run; reset at each launch)
let hard = null;
const armHard = () => { clearTimeout(hard); hard = setTimeout(() => { console.error(`hard timeout: a run over ${HARD_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => { closeServer(); cleanBase(); process.exit(124); }); }, HARD_TIMEOUT_MS); hard.unref(); };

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
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon|models\//.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: { exceptionDetails: { text: 'Chrome closed the connection' } } }); const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => {
    const v = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (v.result?.exceptionDetails) throw new Error('page threw: ' + (v.result.exceptionDetails.exception?.description || v.result.exceptionDetails.text));
    return v.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  // the frozen clock and dice, before any page script runs. (The page's own frames draw dice too, as many as the frames it got,
  // which differs run to run, so each step below starts the dice again: the same step draws the same dice on both pages.)
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const T = 1793000000000; let s = 342;
    Date.now = () => T; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); window.__reseed = () => { s = 342; }; })();` });
  const C = { send, ev, errs };
  C.blank = async () => {
    await send('Page.navigate', { url: base + 'none' });
    for (let i = 0; i < 50; i++) { await sleep(100); if (await ev('document.readyState === "complete" && location.pathname === "/none"').catch(() => false)) return; }
    throw new Error('blank page did not load');
  };
  // a fresh device holding exactly these keys (raw strings), then the page
  C.device = async (raw) => { await C.blank(); await ev(`(() => { localStorage.clear(); const o = ${JSON.stringify(raw || {})}; for (const k in o) localStorage.setItem(k, o[k]); return true; })()`); };
  C.open = async (side) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: base + side + '/robot-battle.html' });
    for (let i = 0; i < 150; i++) { await sleep(200); if (await ev('document.readyState === "complete" && !!window.__rb').catch(() => false)) return; }
    throw new Error('page did not load window.__rb: ' + side);
  };
  return C;
}

// ---- in the page
const H = String.raw`
  const R = window.__rb, G = R.Game;
  // every robotbattle.* key as it stands, the profiles, and the backup made now (its exported time aside)
  const snap = () => { const storage = {}; for (const k of Object.keys(localStorage).sort()) if (k.startsWith('robotbattle.')) storage[k] = localStorage.getItem(k);
    const b = R.backup(); delete b.exported; return { storage, profiles: R.profiles(), backup: b }; };
  const foes = () => G.robots.filter((r) => r.state !== 'ally' && !G.squad.includes(r));
  const clearWave = () => {
    for (let pass = 0; pass < 8 && !G.cleared; pass++) {
      for (const r of foes()) {
        if (r.state !== 'down') R.damage(r.id, 1e6, 'gun');
        if (r.state === 'down') { R.teleport(0, r.pos.x + 2.5, r.pos.z); R.choose(r.id, 'parts', undefined, [r.parts[0]]); }
      }
      R.Waves.check();
    }
    return G.cleared;
  };
  const fast = (a, b) => R.answer(a, b, a * b, 1500);
  // the scripted wave: the first player (Guest if none), facts answered and saved, wave 1 out and cleared
  const wave = () => { R.manual(true); const p = R.profiles()[0]; R.player(p ? p.id : 'guest'); fast(2, 3); fast(3, 4); fast(2, 3); R.Facts.save();
    R.start(0); R.nextWave(); const cleared = clearWave(); R.step(2); R.Facts.save(); return { cleared, robots: G.robots.length }; };
  const fill = () => { let n = 0, size = 1 << 20, total = 0; while (size >= 1) { try { localStorage.setItem('rbjunk' + n, 'x'.repeat(size)); n++; total += size; if (total > 16e6) return false; } catch (e) { size >>= 1; } } return true; };
  let pool = null;
  const leave = (n) => { if (pool == null) { pool = 'rbjunk0'.length + localStorage.getItem('rbjunk0').length; localStorage.removeItem('rbjunk0'); } else localStorage.removeItem('rbfill');
    localStorage.setItem('rbfill', 'x'.repeat(Math.max(0, pool - 'rbfill'.length - n))); };
  const unjunk = () => { for (const k of Object.keys(localStorage)) if (/^rb(junk|fill)/.test(k)) localStorage.removeItem(k); };
`;
const inPage = (body) => String.raw`(() => { window.__reseed(); ${H} ${body} })()`;

// one page's whole run: every case, each result as JSON-able data
async function runSide(C, side, backups, otherBackups) {
  const out = {};
  const put = (k, v) => { out[k] = v; };
  for (const [name, raw] of Object.entries(FIX.storage)) {
    await C.device(raw); await C.open(side);
    put(`load ${name}`, await C.ev(inPage('return snap();')));
    put(`wave ${name}`, await C.ev(inPage('const w = wave(); return { w, ...snap() };')));
  }
  // full: on the format-2 player, storage filled, a new player made with ~60 chars free (the list's write waits), picked, a
  // fact answered and saved; then the space back and a write that works
  await C.device(FIX.storage.format2); await C.open(side);
  put('full', await C.ev(inPage(`R.manual(true); let full = false, a = null, during = null, after = null;
    try { full = fill(); if (full) { leave(60); a = R.addProfile('Tester'); R.player(a.id); fast(2, 3); R.Facts.save(); during = snap(); leave(pool); unjunk(); R.player(R.profiles()[0].id); R.Facts.save(); after = snap(); } }
    finally { unjunk(); }
    return { full, made: a?.ok ?? null, during, after };`)));
  for (const [bn, bk] of Object.entries(FIX.backups)) for (const [dn, raw] of [['fresh', {}], ['format2', FIX.storage.format2]]) for (const choice of ['best', 'device', 'backup']) {
    if (dn === 'fresh' && choice !== 'best') continue;   // (a fresh device has nothing for the choice to weigh)
    await C.device(raw); await C.open(side);
    put(`restore ${bn} onto ${dn} (${choice})`, await C.ev(inPage(`const res = R.restore(${JSON.stringify(bk)}, '${choice}'); return { ok: res.ok, why: res.why ?? null, ...snap() };`)));
  }
  // this page's own backup after the format-2 player's wave, for "across"
  await C.device(FIX.storage.format2); await C.open(side);
  const own = await C.ev(inPage('wave(); return R.backup();'));
  if (otherBackups) for (const [k, bk] of Object.entries(otherBackups)) {
    await C.device({}); await C.open(side);
    put(`across ${k}`, await C.ev(inPage(`const res = R.restore(${JSON.stringify(bk)}, 'best'); return { ok: res.ok, why: res.why ?? null, ...snap() };`)));
  }
  for (const [i, text] of backups.entries()) {
    await C.device({}); await C.open(side);
    put(`backups ${i + 1}`, await C.ev(inPage(`const v = R.backupLib.validate(${JSON.stringify(text)}); const res = v.ok ? R.restore(${JSON.stringify(text)}, 'best') : null; return { valid: v.ok, ok: res?.ok ?? false, ...snap() };`)));
  }
  return { out, own };
}

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x));
// (where two snapshots first differ, looking inside a stored record's JSON text too)
const unjson = (v) => { if (typeof v === 'string' && /^[{[]/.test(v)) try { return JSON.parse(v); } catch {} return v; };
function firstDiff(a, b, at = '') {
  if (canon(a) === canon(b)) return null;
  a = unjson(a); b = unjson(b);
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], at + '.' + k); if (d) return d; } }
  return { at: at || '(top)', base: JSON.stringify(a)?.slice(0, 200), head: JSON.stringify(b)?.slice(0, 200) };
}

const checks = [];
const ok = (name, pass, got) => { checks.push({ name, pass: !!pass, got: pass ? undefined : got }); return !!pass; };
let code = 0;
try {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  const backups = backupsDir ? fs.readdirSync(backupsDir).filter((f) => f.endsWith('.json')).sort().map((f) => fs.readFileSync(path.join(backupsDir, f), 'utf8')) : [];
  const sides = {};
  // base first (it makes the backup head restores), then head (it restores base's and makes its own), then base again for
  // head's backup
  for (const [side, other] of [['base', null], ['head', 'base'], ['base2', 'head']]) {
    const S = launch(); armHard();
    try {
      const C = await connect(S);
      const r = await runSide(C, side === 'base2' ? 'base' : side, side === 'base2' ? [] : backups, other ? { ['backup made by ' + other]: sides[other].own } : null);
      sides[side] = { ...r, errs: [...C.errs] };
    } finally { await kill(S); }
  }
  const B = sides.base.out, Hd = sides.head.out;
  for (const k of Object.keys(B)) {
    if (k.startsWith('backups ')) continue;
    ok(`${k}: the same on both pages (every robotbattle.* key, the profiles, the backup)`, canon(B[k]) === canon(Hd[k]), firstDiff(B[k], Hd[k]));
  }
  // each case did what it says (on head; base is the same by the checks above)
  ok('wave: each fixture\'s wave came out and was cleared', Object.entries(Hd).filter(([k]) => k.startsWith('wave ')).every(([, v]) => v.w?.cleared === true), Object.fromEntries(Object.entries(Hd).filter(([k]) => k.startsWith('wave ')).map(([k, v]) => [k, v.w])));
  ok('full: storage filled to a real quota, the new player was made and its list write waited (not on disk; in the backup)', Hd.full?.full === true && Hd.full?.made === true
    && !JSON.parse(Hd.full.during.storage['robotbattle.profiles'] || '[]').some((p) => p.name === 'Tester') && (Hd.full.during.backup.data.profiles || []).some((p) => p.name === 'Tester'), { full: Hd.full?.full, made: Hd.full?.made });
  ok('restore: every backup fixture restores (ok)', Object.entries(Hd).filter(([k]) => k.startsWith('restore ')).every(([, v]) => v.ok === true), Object.fromEntries(Object.entries(Hd).filter(([k]) => k.startsWith('restore ')).map(([k, v]) => [k, v.why])));
  // across: base's backup restored into head is what base made of it, and head's into base what head made of it
  const acrossH = Hd['across backup made by base'], acrossB = sides.base2.out['across backup made by head'];
  ok('across: the backup made by the base page restores into this page (ok)', acrossH?.ok === true, acrossH?.why);
  ok('across: the backup made by this page restores into the base page (ok)', acrossB?.ok === true, acrossB?.why);
  ok('across: the two pages\' own backups of the same play are identical (exported aside)', canon({ ...sides.base.own, exported: 0 }) === canon({ ...sides.head.own, exported: 0 }), firstDiff({ ...sides.base.own, exported: 0 }, { ...sides.head.own, exported: 0 }));
  ok('across: each restored into the other page comes out the same', canon(acrossH && { ...acrossH }) === canon(acrossB && { ...acrossB }), firstDiff(acrossB, acrossH));
  if (backupsDir) ok(`--backups: the folder holds at least one .json backup (${backups.length})`, backups.length > 0, backups.length);
  if (backups.length) {
    // #368: every file must be valid and restored on both pages, and come out the same on both: a file either page refuses fails
    let same = 0, valid = 0, restored = 0;
    for (let i = 1; i <= backups.length; i++) { const b = B[`backups ${i}`], h = Hd[`backups ${i}`]; if (canon(b) === canon(h)) same++; if (h?.valid && b?.valid) valid++; if (h?.ok && b?.ok) restored++; }
    ok(`--backups: ${backups.length} file(s): ${valid} valid, ${restored} restored, ${same} the same on both pages`, same === backups.length && valid === backups.length && restored === backups.length, { files: backups.length, valid, restored, same });
    for (const k of Object.keys(B).filter((k) => k.startsWith('backups '))) { delete B[k]; delete Hd[k]; }   // (never printed)
  }
  for (const [side, r] of Object.entries(sides)) ok(`no page errors (${side === 'base2' ? 'base, second run' : side})`, r.errs.length === 0, r.errs.slice(0, 5));
} catch (e) { console.error('could not finish: ' + e.message); code = 2; }

const failed = checks.filter((c) => !c.pass);
if (json) console.log(JSON.stringify({ page, base: baseRef, checks, failed: failed.length }, null, 1));
else {
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'} ${c.name}${c.pass ? '' : '\n     ' + JSON.stringify(c.got)?.slice(0, 1200)}`);
  console.log(`saves compat (${path.relative(repo, page) || page} against ${baseRef}): ${checks.length - failed.length}/${checks.length} pass${code ? ', could not finish' : failed.length ? ': FAIL' : ': PASS'}`);
}
clearTimeout(hard);
process.exit(code || (failed.length ? 1 : 0));
