#!/usr/bin/env node
// Wild World's quality levels (#400): what each level turns on, how Auto picks one, and that a level stays on its own device.
//
//   levels  - the table's effects and values for Low, Medium and High are exactly the ones pinned here (EXPECT: a new effect adds a
//             row there too), and what is really on at each level is read from the renderer, the lights and the drawn pixels, not from
//             the table, on screens with 1, 1.5 and 2 pixels a point; changing level compiles no shader
//   surfaces - the ground (grass, sand, the wet shore, snow), rock, bark, leaves and the water, each drawn alone at each level with the game's own mesh:
//             the noise, normal and roughness maps are each switched off in turn, and the pixels must change where that effect should
//             be on (EXPECT.surfaces) and nowhere else; on Low, without its noise, a surface is the plain one it always was
//   light   - the sky's light, the sun's shadows and the dark where things meet, in the game's own view: each is switched off in turn, and
//             the picture must change where that effect should be on (EXPECT.light) and nowhere else, and the passes drawn before the
//             picture are only those the level needs; no shadow by night, in a cave or under water; a shadow never changes an
//             animal's own colours; with the camera still, moving the shadows' map (as walking does) doesn't move a shadow's edge;
//             a tree knocked over darkens the ground where it lies; the first octopus in its ink compiles nothing
//   swimmers - a shark, an octopus and a dolphin under the water, seen by a swimming player through the game's own default camera (by day and by
//             night), from just over the water, and from 3, 8 and 12 m up: on Medium and High each stands out from the water around it
//             (how much darker it makes it, against how much the water's own brightness varies there) nearly as well as on Low, and as
//             much of it does: a shape the ripples break up fails.
//             Every picture is drawn the game's own way (Light.draw: High's passes, the mirror and what drifts are in it, and the run
//             checks that they were). Everything is compared with Low in the same run, at fixed moments of the ripples
//   air     - what drifts in each place by day and by night is the one pinned here (EXPECT.air) and is drawn, little of it, on every level;
//             nothing in a cave, only specks under water, none in the sea's or the air's wrong half, none close to the eye; it is calm
//             (no dot flashes, and the clock starting again moves nothing); off, the picture is the same but for it
//   mirror  - High only, and only with water in the picture and the eye above it: a post on the far shore is seen upside down where it
//             should be; a post under the water, the arrows, the goal, the puff, the shadow blob and the drift are never in it; only the
//             water changes; none under water or inland
//   shafts  - High only: in the jungle's shade and under the sea by day, never by night, in a cave or in the desert; they only add light,
//             not much, and leave the player's own colours nearly as they were
//   glow    - High only: looking toward the sun by day it shines through an animal's ears, the leaves and the ice on the snow (each
//             found by its own pixels), and only ever adds light; with the sun behind you, by night, in a cave or under water: nothing
//   blur    - High only, and only at speed: a cheetah's dash smears the world but not one pixel of the player, the other animals or the
//             arrow; standing, standing and turning the camera, and walking draw no pass for it; switched off (or below High) a dash
//             draws none either, the picture is the one without it, and its two textures are let go; "reduce motion" starts it off
//   grade   - every place has its own sky by day and by night, the fog is always the sky's colour (it hides where the loaded world
//             ends), nothing jumps on a walk across a border
//   auto    - Auto's rules, through the game's own frame loop on a made-up frame clock: slow, fast, borderline and mixed frames,
//             loading, stalls, a hidden tab, up only on the title or in a menu, a too-slow level left alone for a day
//   storage - nothing stored, blocked storage and junk; its own key only (and the blur's switch its own): every other saved byte is untouched, Backup leaves it out
//   menu    - the pause menu's button by touch and by keyboard, and all its buttons on screen at sizes the other suites don't cover;
//             the frame-time readout is only there with ?perf, and takes no touch
//   two     - two devices through the home relay, on Low and High: neither changes the other's, and no message either sends says
//             anything about it (the fields of 'hi' and 'st' are pinned)
//
// Headless Chromes (muted, not detached, killed with their profiles deleted on every way out, and after 10 minutes at most), a static
// server and the relay, both on 127.0.0.1 at a free port and closed on every way out. The page tested is this folder's own.
//
// Usage:  node scripts/ww-quality.mjs [--run levels]   (repeatable)
// Chrome: CHROME=/path, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check passes with no page errors; 1 on a failed check; 2 if the run could not finish.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

// what each level turns on. ratio: the 3D picture's pixels for each screen pixel at 1, 1.5 and 2 pixels a point
const EXPECT = {
  table: {
    toneMapping: { low: 'film', medium: 'film', high: 'film' },
    noise: { low: true, medium: true, high: true },
    normals: { low: false, medium: true, high: true },
    roughness: { low: false, medium: true, high: true },
    skyLight: { low: false, medium: true, high: true },
    shadows: { low: 0, medium: 1024, high: 2048 },
    occlusion: { low: 'none', medium: 'baked', high: 'screen' },
    particles: { low: 48, medium: 150, high: 300 },
    mirror: { low: false, medium: false, high: true },
    shafts: { low: false, medium: false, high: true },
    glow: { low: false, medium: false, high: true },
    blur: { low: false, medium: false, high: true },
    grade: { low: true, medium: true, high: true },
    sharpness: { low: { cap: 1.5, scale: 0.85 }, medium: { cap: 1.5, scale: 1 }, high: { cap: 2, scale: 1 } },
  },
  // the least each effect changes a surface where it is on, in steps of 255 for a pixel, on average (0: that surface hasn't got it).
  // Low's water is plain, with no ripples. Shore is the wet sand at the water's edge; roughness shows most there
  surfaces: { grass: [4, 2, 0.15], sand: [4, 2, 0.15], shore: [3, 2, 1], snow: [2, 1, 0.4], rock: [4, 2, 0.15], bark: [4, 2, 0.15], leaf: [4, 2, 0.15], water: [4, 2, 0.4] },
  // the least of the picture (in hundredths) each part of the light changes by 3 steps of 255 or more where it is on (0: it must change
  // nothing), and the passes drawn before the picture
  light: { sky: [0, 20, 20], shadows: [0, 1, 1], baked: [0, 1, 1], screen: [0, 0, 1], passes: [[], ['shadow'], ['shadow', 'depth', 'corners', 'blur', 'shafts', 'smooth']] },
  // a swimmer seen through the water, against Low's (#421): how much darker it makes the water, that over how much the water varies, and
  // whole: how much of its shape is darker than all but the darkest twentieth of the water around it
  swimmers: { dark: 0.9, clear: 0.5, whole: 0.8, passes: { 'low by day': '0000', 'medium by day': '1000', 'high by day': '1111', 'low by night': '0000', 'medium by night': '0000', 'high by night': '0110' } },
  // what drifts where, by day and by night, and the most of the picture (in hundredths) it may cover on Low, Medium and High
  air: { farm: ['pollen', 'fireflies'], forest: ['leaves', 'fireflies'], savanna: ['dust', null], jungle: ['pollen', 'fireflies'], desert: ['dust', null], snow: ['snow', 'snow'], water: ['spray', 'spray'], sea: ['specks', 'specks'], cave: [null, null] }, cover: [0.15, 0.4, 0.8],
  // the least of an animal's, the leaves' and the snowy ground's own pixels (in hundredths) the sun glows through, and of the world a dash blurs
  glow: { ears: 5, leaves: 40, ice: 20 }, blur: 15,
  ratio: { 1: { low: 0.85, medium: 1, high: 1 }, 1.5: { low: 1.275, medium: 1.5, high: 1.5 }, 2: { low: 1.275, medium: 1.5, high: 2 } },
};
const HI = 'av,form,met,seed,t,v,w,x,y,z', ST = 'f,g,k,rd,s,t,x,y,yaw,z';   // every field of the two messages that say how a player is

const args = process.argv.slice(2), picked = args.flatMap((a, i) => (a === '--run' ? [args[i + 1]] : []));
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function findChrome() {
  for (const p of [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) if (p && fs.existsSync(p)) return p;
  throw new Error('no Chrome found: set CHROME=/path/to/chrome');
}
const chromes = new Set(); let server = null, relay = null;
function stop(c) { chromes.delete(c); try { c.ws?.close(); } catch {} try { c.proc.kill('SIGKILL'); } catch {} try { fs.rmSync(c.prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); } catch {} }
function cleanup() { for (const c of [...chromes]) stop(c); try { relay?.kill('SIGKILL'); } catch {} try { server?.closeAllConnections(); server?.close(); } catch {} }
process.on('exit', cleanup);
for (const [s, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(s, () => process.exit(code));
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => { console.error('check could not finish: ' + (x?.stack || x)); process.exit(2); });
setTimeout(() => { console.error('hard timeout: over 10 min'); process.exit(2); }, 10 * 60 * 1000).unref();

async function launch() {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ww-quality-'));
  const proc = spawn(findChrome(), ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=900,600', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  const C = { proc, prof, ws: null, errs: [], sent: [] }; chromes.add(C); let t = null;
  for (let i = 0; i < 150 && !t; i++) { try { const port = parseInt(fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8'), 10); t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch {} if (!t) await sleep(200); }
  if (!t) throw new Error('Chrome did not start');
  C.ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { C.ws.onopen = r; C.ws.onerror = () => j(new Error('no DevTools socket')); });
  let id = 0; const pend = new Map();
  C.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') C.errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') C.errs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    else if (m.method === 'Network.webSocketFrameSent') C.sent.push(m.params.response.payloadData); };
  C.send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); C.ws.send(JSON.stringify({ id: i, method, params })); });
  C.ev = async (x) => { const v = (await C.send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result; if (v?.exceptionDetails) throw new Error(v.exceptionDetails.exception?.description || v.exceptionDetails.text); return v?.result?.value; };
  C.until = async (x, ms = 15000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { const v = await C.ev(x).catch(() => null); if (v) return v; await sleep(100); } return null; };
  for (const d of ['Runtime', 'Page', 'Network']) await C.send(d + '.enable');
  let early = null;
  // open the page: pre is a script run before the page's own; fresh clears what is stored first
  C.open = async (url, { dpr = 1, w = 900, h = 600, pre = '', fresh = true, touch = false } = {}) => {
    if (early) await C.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: early }); early = null;
    if (fresh) await C.send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'local_storage' });
    if (pre) early = (await C.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.protocol === 'http:') { ${pre} }` })).result.identifier;
    await C.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch }); await C.send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await C.send('Page.navigate', { url: 'about:blank' }); await sleep(50); await C.send('Page.navigate', { url });
    if (!await C.until('document.readyState === "complete" && !!window.__ww', 30000)) throw new Error('the page did not load: ' + C.errs.join(' | '));
  };
  C.key = async (key, code, n) => { for (const type of ['keyDown', 'keyUp']) await C.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: n, ...(type === 'keyDown' && key === 'Enter' ? { text: '\r' } : {}) }); };
  return C;
}
async function serve() {
  server = http.createServer((q, r) => { if (new URL(q.url, 'http://x').pathname !== '/wild-world.html') { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); r.end(fs.readFileSync(path.join(repo, 'wild-world.html'))); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); return `http://127.0.0.1:${server.address().port}/wild-world.html`;
}

let failed = 0, n = 0;
const ok = (name, pass, got) => { n++; if (!pass) failed++; console.log(`${pass ? 'ok  ' : 'FAIL'}  ${name}${pass ? '' : '  got ' + JSON.stringify(got)}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SETUP = 'const W = __ww; W.spelling(false); W.manual(true); W.start(); W.closeOverlay();';
// the blur's button, whether the player wants it, and what is stored
const BLUR_IS = `document.getElementById('pBlurBtn').textContent.trim() + ' ' + __ww.quality.Blur.want() + ' ' + localStorage.getItem('wildworld.blur')`;
// for looking at the air and the water: the picture as the game draws it, how much of two pictures is apart (in hundredths), and where to stand
const SEE = `const T = W.THREE, Q = W.quality, S = W.SPAWN, gl = W.renderer.getContext(), pink = new T.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false, side: T.DoubleSide });
  const read = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; }, grab = () => { Q.Light.draw(); return read(); };
  const isPink = (b, i) => b[i] > 240 && b[i + 1] < 15 && b[i + 2] > 240, differ = (a, b, i) => Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
  const apart = (a, b, least = 3, on) => { let n = 0, all = 0; for (let i = 0; i < a.length; i += 4) if (!on || on[i / 4]) { all++; if (differ(a, b, i) >= least) n++; } return +(100 * n / Math.max(1, all)).toFixed(3); };
  const find = (f) => { for (let q = 0; q < 2600; q += 20) for (let k = 0, n = Math.max(1, q / 10); k < n; k++) { const a = k / n * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q; if (f(x, z)) return { x, z }; } };
  const place = (b) => find((x, z) => [0, 12, 30].every((q) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => { const u = x + Math.cos(k * 0.785) * q, v = z + Math.sin(k * 0.785) * q; return W.biomeAt(u, v) === b && (b === 'water' ? q > 12 || W.heightAt(u, v) < -2 : W.heightAt(u, v) > 0.5 && !W.caveAt(u, v)); }))), deep = () => find((x, z) => W.heightAt(x, z) < -5);
  const dusk = () => { W.become('wolf'); W.teleport(S.x, S.z); W.settle(); W.step(130); W.power(); W.step(150); };`;
// the game's own loop on a made-up clock: __run([gaps in ms]) runs a frame after each (all of it but the drawing, which only takes time)
const CLOCK = `(() => { let q = [], now = 1000; window.requestAnimationFrame = (f) => { q.push(f); return q.length; }; window.__run = (gaps) => { __ww.renderer.render = () => {}; for (const g of gaps) { now += g; const l = q; q = []; for (const f of l) f(now); } return __ww.quality.status(); };
  window.__for = (ms, gap) => { const o = []; for (let t = 0; t < ms; t += gap) o.push(gap); return __run(o); }; })();`;

const RUNS = {
  async levels(C, url) {
    for (const [dpr, start] of [[2, 'low'], [2, 'medium'], [2, 'high'], [1.5, 'auto'], [1, 'auto']]) {   // start: the level the page opens on, as saved
      await C.open(url, { dpr, pre: `localStorage.setItem('wildworld.graphics', '{"pick":"${start}"}');` });
      const r = await C.ev(`(() => { ${SETUP} W.step(1);
        const Q = W.quality, T = W.THREE, gl = W.renderer.getContext(), px = new Uint8Array(4), out = {}, table = {};
        for (const e of Q.EFFECTS) table[e.id] = Object.fromEntries(Q.LEVELS.map((l) => [l, e[l]]));
        // a white square twice as bright as the screen can show, over the whole view: tone mapped it is a soft white, else it is clipped
        const mat = new T.MeshBasicMaterial({ color: new T.Color(2, 2, 2), fog: false, depthTest: false }), sq = new T.Mesh(new T.PlaneGeometry(9, 9), mat); sq.renderOrder = 99;
        const read = () => { gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [...px].slice(0, 3); };
        sq.position.set(0, 0, -1); W.camera.add(sq); W.scene.add(W.camera); W.render(); sq.visible = false; let programs = null;
        for (const l of [Q.status().level, 'low', 'medium', 'high', 'low', 'high', 'medium']) { if (l !== Q.status().level) Q.pick(l); W.render(); const plain = W.info().programs; programs ??= plain; const s = Q.status(); sq.visible = true; W.render(); const bright = read(); sq.visible = false;
          (out[l] ||= []).push({ level: s.level, tone: s.toneMapping, bright, ratio: +(s.width / innerWidth).toFixed(3), hr: +(s.height / innerHeight).toFixed(3), sun: s.sun, fill: s.fill, sky: s.sky, compiled: plain - programs }); }
        return { table, out, css: [W.renderer.domElement.clientWidth, W.renderer.domElement.clientHeight], win: [innerWidth, innerHeight] }; })()`);
      if (start === 'low') ok('the table: ' + Object.keys(EXPECT.table).join(', ') + ' at the values pinned here, and nothing else', same(r.table, EXPECT.table), r.table);
      for (const l of ['low', 'medium', 'high']) for (const [i, a] of r.out[l].entries()) {
        const want = EXPECT.ratio[dpr][l], toned = a.bright.every((v) => v >= 235 && v <= 250), graded = a.sun[0] > 1.2 && a.fill[0] !== 1 && a.sky[0] !== 0.2747;
        if (i === 0 || !(toned && graded && a.compiled === 0)) ok(`${l} at ${dpr}x (page opened on ${start}): really on: tone mapping (a too-bright white is drawn ${a.bright[0]}, not 255), the grade in the lights and sky, ${want} pixels a point; nothing compiled`,
          a.level === l && a.tone === EXPECT.table.toneMapping[l] && toned === (EXPECT.table.toneMapping[l] === 'film') && graded === EXPECT.table.grade[l] && Math.abs(a.ratio - want) < 0.005 && Math.abs(a.hr - want) < 0.005 && a.compiled === 0, a);
      }
      ok(`the picture still fills the screen at ${dpr}x`, same(r.css, r.win), r);
    }
  },

  async surfaces(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} const T = W.THREE, Q = W.quality, U = Q.SURF_U, S = W.SPAWN, gl = W.renderer.getContext(), out = {};
      const near = (b, lo = 2, hi = 99) => { for (let q = 0; q < 2600; q += 20) for (let k = 0, n = Math.max(1, q / 10); k < n; k++) { const a = k / n * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q, h = W.heightAt(x, z); if ((!b || W.biomeAt(x, z) === b) && h > lo && h < hi) return { x, z }; } };
      const at = { grass: near('forest'), sand: near('desert'), snow: near('snow'), shore: near(null, 0.2, 0.5), water: near('water', -99, -2) }, prop = { rock: ['rock', 0.7, 2.6], bark: ['jtree', 2, 2.2], leaf: ['oak', 3.4, 5] };
      // one mesh alone: a camera of its own, and everything else hidden
      const cam = new T.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
      const grab = () => { W.renderer.render(W.scene, cam); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      // on average how far apart two pictures are, over the pixels the surface covers
      const apart = (a, b, on) => { let s = 0, n = 0, most = 0; for (let i = 0; i < a.length; i += 4) if (on[i / 4]) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); s += d; n++; if (d > most) most = d; } return [+(s / Math.max(1, n)).toFixed(3), most, n]; };
      for (const level of ['low', 'medium', 'high']) { Q.pick(level); out[level] = {};
        for (const k of ['grass', 'sand', 'shore', 'snow', 'water', 'rock', 'bark', 'leaf']) {
          const p = prop[k] ? at.grass : at[k]; W.become(k === 'water' ? 'eagle' : 'human'); W.teleport(p.x, p.z, k === 'water' ? 20 : undefined); W.settle(); if (k === 'water') { W.P.y = 20; W.P.under = false; W.step(1); } W.render();   // (over the water, not under it: there the fog hides it)
          let mine, own = null;
          if (prop[k]) { const [name, y, d] = prop[k], P = W.PROPS[name]; own = new T.InstancedMesh(P.geometry, P.material, 1); own.setMatrixAt(0, new T.Matrix4().makeTranslation(p.x, 60, p.z)); own.frustumCulled = false; W.scene.add(own); mine = [own]; cam.position.set(p.x + d * 0.6, 60 + y, p.z + d * 0.8); cam.lookAt(p.x, 60 + y, p.z); }
          else { mine = [...Q.Surf.meshes[k === 'water' ? 'water' : 'ground']]; const h = k === 'water' ? 0 : W.heightAt(p.x, p.z); cam.position.set(p.x, h + 5, p.z); cam.lookAt(p.x + (k === 'shore' ? 1 : 5), h, p.z + 2); }
          cam.updateMatrixWorld();
          const seen = W.scene.children.map((o) => [o, o.visible]); for (const [o] of seen) if (!o.isLight && !mine.includes(o)) o.visible = false;
          const full = grab(), vis = mine.map((m) => m.visible); mine.forEach((m) => { m.visible = false; }); const bare = grab(); mine.forEach((m, i) => { m.visible = vis[i]; });
          const on = new Uint8Array(full.length / 4); for (let i = 0; i < on.length; i++) on[i] = [0, 1, 2].some((j) => Math.abs(full[i * 4 + j] - bare[i * 4 + j]) > 2) ? 1 : 0;
          const o = out[level][k] = { kind: mine[0].material.type, same: apart(full, grab(), on)[1] };
          for (const u of ['uNoise', 'uNormal', 'uRough']) { const v = U[u].value; U[u].value = 0; o[u] = apart(full, grab(), on); U[u].value = v; }
          // without its noise, next to the material it had before #400's surfaces
          const v = U.uNoise.value, was = mine.map((m) => m.material); U.uNoise.value = 0; const none = grab();
          const old = new T.MeshLambertMaterial(k === 'water' ? { color: 0x4fd0e0, transparent: true, opacity: 0.72, side: T.DoubleSide, depthWrite: false, forceSinglePass: true } : { vertexColors: true }); old.onBeforeCompile = k === 'water' ? Q.Surf.mats.water.low.onBeforeCompile : W.MAT.onBeforeCompile;
          mine.forEach((m) => { m.material = old; }); o.plain = apart(none, grab(), on); mine.forEach((m, i) => { m.material = was[i]; }); U.uNoise.value = v; old.dispose();
          for (const [q, x] of seen) q.visible = x; if (own) { W.scene.remove(own); own.dispose(); }
        } }
      return out; })()`);
    const round = ['bark', 'leaf'];
    for (const [level, all] of Object.entries(r)) for (const [k, o] of Object.entries(all)) {
      const got = [['noise', o.uNoise], ['normals', o.uNormal], ['roughness', o.uRough]], bad = got.filter(([e, v], i) => { const least = EXPECT.table[e][level] && !(k === 'water' && level === 'low') ? EXPECT.surfaces[k][i] : 0; return least ? !(v[0] >= least) : v[1] > 0; });
      ok(`${k} on ${level}: ${got.map(([e, v]) => `${e} ${v[1] ? v[0].toFixed(2) : 'off'}`).join(', ')}`, bad.length === 0 && o.same === 0 && o.uNoise[2] > 20000, { wrong: bad.map((b) => b[0]), ...o });
      // (a trunk and a tree's crown are round: Low lights them at the corners, so there the light alone is a little apart)
      if (level !== 'low') ok(`${k} on ${level} has the material that catches the light, and it shows`, o.kind === 'MeshStandardMaterial' && o.plain[0] > 1, o);
      else if (round.includes(k)) ok(`${k} on low has the plain material`, o.kind === 'MeshLambertMaterial', o);
      else ok(`${k} on low is otherwise the plain surface it was (at most ${o.plain[1]} of 255 apart)`, o.kind === 'MeshLambertMaterial' && o.plain[1] <= 2, o);
    }
  },

  async light(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} const T = W.THREE, Q = W.quality, U = Q.SURF_U, L = Q.Light, S = W.SPAWN, gl = W.renderer.getContext(), out = { on: {}, never: {}, steady: {} };
      const grab = () => { L.draw(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
      // how much of the picture (of on, if given) is at least least apart, in hundredths
      const apart = (a, b, least = 3, on) => { let n = 0, all = 0; for (let i = 0; i < a.length; i += 4) if (!on || on[i / 4]) { all++; if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) >= least) n++; } return +(100 * n / Math.max(1, all)).toFixed(3); };
      const without = (u, f) => { const v = U[u].value; U[u].value = 0; const x = f(); U[u].value = v; return x; };
      // which passes a frame draws, by what each is drawn into
      const passes = () => { const names = new Map([[L.shadowRT, 'shadow'], [L.depthRT, 'depth'], [L.aoRT, 'corners'], [L.blurRT, 'blur'], [Q.Air.stepRT, 'shafts'], [Q.Air.shaftRT, 'smooth'], [Q.Air.mirrorRT, 'mirror'], [null, 'picture']]), o = [], real = W.renderer.render; W.renderer.render = function (...a) { o.push(names.get(W.renderer.getRenderTarget()) || '?'); return real.apply(this, a); }; L.draw(); W.renderer.render = real; return o; };
      // an oak on open ground, with a horse by it in its shade
      let spot = null; for (let q = 0; q < 900 && !spot; q += 30) for (let k = 0, n = Math.max(1, q / 20); k < n && !spot; k++) { const a = k / n * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q; if (W.heightAt(x, z) < 2 || W.biomeAt(x, z) !== 'farm') continue; W.teleport(x, z); W.settle(); const t = W.propsNear(25).find((p) => p.t === 'oak' && W.propsNear(25).filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < 6).length === 1); if (t) spot = t; }
      const sun = W.scene.children.find((o) => o.isDirectionalLight), sx = -sun.position.x, sz = -sun.position.z, l = Math.hypot(sx, sz), stand = () => { W.become('horse'); W.teleport(spot.x + sx / l * 2.6, spot.z + sz / l * 2.6); W.look(Math.atan2(sx, sz) + 2.4, 0.5); W.settle(); W.P.pop = 1; W.step(1); W.P.pop = 1; W.render(); };
      stand(); out.day = W.state().day; const pink = new T.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false }), dot = new T.Mesh(new T.PlaneGeometry(), pink); dot.frustumCulled = false; W.scene.add(dot); W.render(); W.scene.remove(dot);   // (this check's own)
      const known = new Set(W.renderer.info.programs);
      for (const level of ['low', 'medium', 'high']) { Q.pick(level); W.render(); const full = grab();
        out.on[level] = { same: apart(full, grab(), 1), passes: passes(), sky: apart(full, without('uSky', grab)), shadows: apart(full, without('uShadow', grab)), baked: apart(full, without('uBaked', grab)), forced: 0 }; const m = L.mode, o = out.on[level];
        L.mode = m === 'screen' ? 'baked' : m; o.screen = apart(full, grab()); L.mode = m;
        if (level === 'low') { const was = ['uSky', 'uShadow', 'uBaked'].map((u) => U[u].value); for (const u of ['uSky', 'uShadow', 'uBaked']) U[u].value = 1; o.forced = apart(full, grab(), 1); ['uSky', 'uShadow', 'uBaked'].forEach((u, i) => { U[u].value = was[i]; }); }
        // the animal's own pixels, with the shadows and without
        const model = W.P.model, mats = model.children.map((c) => c.material); model.children.forEach((c) => { c.material = pink; }); const spotted = grab(); model.children.forEach((c, i) => { c.material = mats[i]; });
        const on = new Uint8Array(full.length / 4); let n = 0; for (let i = 0; i < on.length; i++) if (spotted[i * 4] > 240 && spotted[i * 4 + 1] < 15 && spotted[i * 4 + 2] > 240) { on[i] = 1; n++; } o.animal = [apart(full, without('uShadow', grab), 1, on), n];
        // the camera stays, the player (and so the map) moves. What can move: a shadow's edge. At most a hair, for the map's own rounding
        if (level !== 'low') { let most = 0; W.P.model.visible = false; const x = W.P.x, z = W.P.z, still = grab(); for (const [dx, dz] of [[0.013, 0.004], [0.031, -0.02], [0.05, 0.05], [0.4, 0.21], [1.37, -0.9], [3.3, 2.1]]) { W.P.x = x + dx; W.P.z = z + dz; L.view(); most = Math.max(most, apart(still, grab(), 4)); } W.P.x = x; W.P.z = z; L.view(); W.P.model.visible = true; out.steady[level] = most; }
      }
      // knocked over (by an elephant, toward +x): the dark is where it lies now
      const at = (x, z) => { const i = Math.floor(x * 2) & 1023, j = Math.floor(z * 2) & 1023; return L.spots[j * 1024 + i]; }, foot = [at(spot.x + 4.5, spot.z)];
      W.become('elephant'); W.teleport(spot.x - 3, spot.z); W.face(Math.PI / 2); W.step(3); W.power(); W.step(5); foot.push(at(spot.x + 4.5, spot.z), W.propsNear(8).some((p) => p.t === 'oak' && p.fallen)); out.foot = foot;
      // where there is no sun
      const no = (name) => { for (const level of ['medium', 'high']) { Q.pick(level); W.render(); const full = grab(); (out.never[name] ||= {})[level] = { shadows: apart(full, without('uShadow', grab), 1), passes: passes() }; } };
      const c = W.nearestCave(S.x, S.z), p = c.at(-5); W.become('wolf'); W.teleport(p.x, p.z, c.y); W.look(c.inYaw, 0.2); W.step(150); no('in a cave, by day'); out.dark = W.state().dark;
      let sea = null; for (let q = 0; q < 2600 && !sea; q += 10) for (let k = 0, n = Math.max(1, q / 8); k < n && !sea; k++) { const a = k / n * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q; if (W.heightAt(x, z) < -5) sea = { x, z }; }
      W.become('octopus'); W.teleport(sea.x, sea.z); W.settle(); W.P.y = -3; W.P.under = true; W.step(5); no('under water, by day'); out.under = W.camera.position.y < W.SEA; W.power(); W.step(5); W.render(); out.ink = W.P.ink > 0;
      W.become('wolf'); W.teleport(S.x, S.z); W.settle(); W.step(130); W.power(); W.step(150); stand(); out.night = W.state().day; no('by night');
      out.compiled = W.renderer.info.programs.filter((q) => !known.has(q)).map((q) => q.name + ' ' + q.cacheKey.slice(0, 60)); return out; })()`);
    ok('by day an oak was found with a horse in its shade, then a cave, then the sea, then night', r.day === 1 && r.night === 0 && r.dark > 0.9 && r.under && r.on.medium.animal[1] > 400, r);
    for (const [i, level] of ['low', 'medium', 'high'].entries()) { const o = r.on[level], E = EXPECT.light, bad = ['sky', 'shadows', 'baked', 'screen'].filter((k) => (E[k][i] ? !(o[k] >= E[k][i]) : o[k] > 0));
      ok(`${level}: switching it off changes this much of the picture: the sky's light ${o.sky}%, shadows ${o.shadows}%, baked dark corners ${o.baked}%, from the screen ${o.screen}%`, !bad.length && o.same === 0, { bad, ...o });
      ok(`${level} draws ${o.passes.length - 1} passes before the picture${o.passes.length > 1 ? ' (' + o.passes.slice(0, -1).join(', ') + ')' : ''}`, same(o.passes, [...E.passes[i], 'picture']), o.passes);
      ok(`${level}: the horse in the shade has its own full colours (${o.animal[1]} pixels)`, o.animal[0] === 0, o.animal);
    }
    ok('on Low the light is not in the shaders at all: turning it up changes nothing', r.on.low.forced === 0, r.on.low);
    for (const [where, o] of Object.entries(r.never)) ok(`${where}: no shadow on Medium or High, and its pass isn't drawn`, ['medium', 'high'].every((l) => o[l].shadows === 0 && !o[l].passes.includes('shadow')), o);
    for (const [level, v] of Object.entries(r.steady)) ok(`${level}: with the camera still, the shadows hold still as their map moves with the player (${v}% of the picture changes)`, v < 0.3, v);
    ok(`a tree knocked over darkens the ground where it lies (4.5 m from its foot: ${r.foot[0]} standing, ${r.foot[1]} fallen)`, r.foot[0] < 10 && r.foot[1] > 60 && r.foot[2], r.foot);
    ok('no level, animal, ink or place compiled a shader', !r.compiled.length && r.ink, [r.compiled, r.ink]);
  },

  async swimmers(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} const T = W.THREE, Q = W.quality, U = Q.SURF_U, S = W.SPAWN, gl = W.renderer.getContext(), out = { seen: {}, passes: {} };
      const open = (x, z) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => [0, 6, 12].every((q) => { const h = W.heightAt(x + Math.cos(k * 0.785) * q, z + Math.sin(k * 0.785) * q); return h < -3 && h > -7; }));
      let p = null; for (let q = 0; q < 2600 && !p; q += 10) for (let k = 0, n = Math.max(1, q / 8); k < n && !p; k++) { const a = k / n * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q; if (open(x, z)) p = { x, z }; }
      // the game's own camera, as a swimming player has it when play starts: how high it is, how far behind and how it is tipped
      W.teleport(p.x, p.z); W.look(0); W.step(60); W.render(); const swim = { up: W.camera.position.y - W.SEA, back: W.P.z - W.camera.position.z, pitch: W.cam.pitch, form: W.P.form, swimming: W.SEA - W.heightAt(W.P.x, W.P.z) > 1.25 };
      const water = [...Q.Surf.meshes.water], keep = new Set([...water, ...Q.Surf.meshes.ground]), sun = W.scene.children.find((o) => o.isDirectionalLight);
      const cam = new T.PerspectiveCamera(W.camera.fov, innerWidth / innerHeight, 0.1, 300), pink = new T.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false });
      // from the air it is in the middle of the view; from by the water it is 6 m past the player and a little to the side
      const low = (up) => ({ up, d: swim.back + 6 * Math.cos(0.25), off: 6 * Math.sin(0.25), pitch: swim.pitch }), AIR = [{ up: 8, pitch: 0.5 }, { up: 12, pitch: 0.8 }], LOW = [low(0.5), low(swim.up), low(3)];
      for (const time of ['day', 'night']) { if (time === 'night') { W.become('wolf'); W.step(130); W.power(); W.step(150); out.night = W.state().day; } else out.day = W.state().day;
      W.become('eagle'); W.teleport(p.x, p.z, 20); W.settle(); W.P.y = 20; W.P.under = false; W.step(1); W.render();
      for (const o of W.scene.children) if (!o.isLight && !keep.has(o)) o.visible = false;
      const toSun = Math.atan2(sun.position.x - sun.target.position.x, sun.position.z - sun.target.position.z);
      for (const level of ['low', 'medium', 'high']) { Q.pick(level); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        // drawn as the game draws it, from where cam is: every pass the level has
          const C = W.camera, grab = () => { C.position.copy(cam.position); C.quaternion.copy(cam.quaternion); C.updateMatrixWorld(); Q.Light.view(); Q.Light.draw(); const b = new Uint8Array(w * h * 4), l = new Float32Array(w * h); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); for (let i = 0; i < l.length; i++) l[i] = 0.2126 * b[i * 4] + 0.7152 * b[i * 4 + 1] + 0.0722 * b[i * 4 + 2]; return [l, b]; };
        for (const type of ['shark', 'octopus', 'dolphin']) for (const v of time === 'day' ? [...LOW, ...AIR] : [LOW[1]]) for (const side of ['to the sun', 'from the sun']) {
          const yaw = toSun + (side === 'to the sun' ? 0 : Math.PI), y = type === 'octopus' ? W.heightAt(p.x, p.z) : W.SEA - W.FORMS[type].cruise, d = v.d ?? (W.SEA + v.up - y) / Math.tan(v.pitch), off = v.off || 0, sy = Math.sin(yaw), cy = Math.cos(yaw);
          cam.position.set(p.x - sy * d - cy * off, W.SEA + v.up, p.z - cy * d + sy * off); cam.lookAt(cam.position.x + sy, cam.position.y - Math.tan(v.pitch), cam.position.z + cy); cam.updateMatrixWorld();
          const m = W.makeModel(type), parts = []; m.position.set(p.x, y, p.z); m.rotation.y = yaw + 1.9; W.scene.add(m); m.traverse((o) => { if (o.isMesh) parts.push([o, o.material]); });
          // where it is on the screen
          for (const [o] of parts) o.material = pink; water.forEach((o) => { o.visible = false; }); const spot = grab()[1]; water.forEach((o) => { o.visible = true; }); for (const [o, q] of parts) o.material = q;
          const on = new Uint8Array(w * h); let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; for (let i = 0; i < on.length; i++) if (spot[i * 4] > 240 && spot[i * 4 + 1] < 15 && spot[i * 4 + 2] > 240) { on[i] = 1; n++; x0 = Math.min(x0, i % w); x1 = Math.max(x1, i % w); y0 = Math.min(y0, i / w | 0); y1 = Math.max(y1, i / w | 0); }
          let dark = 0, vary = 0, whole = 0; const bw = x1 - x0 + 1, bh = y1 - y0 + 1, TIMES = [0, 3.3];
          for (const t of TIMES) { U.uTime.value = t; m.visible = false; const [none] = grab(); m.visible = true; const [full] = grab(); const sea = [], it = []; let s = 0, ss = 0, a = 0;
            // the water around it, as far off as it is long and high
            for (let q = Math.max(0, y0 - bh); q <= Math.min(h - 1, y1 + bh); q++) for (let x = Math.max(0, x0 - bw); x <= Math.min(w - 1, x1 + bw); x++) { const i = q * w + x; if (on[i]) { a += none[i] - full[i]; it.push(full[i]); } else { s += none[i]; ss += none[i] ** 2; sea.push(none[i]); } }
            const c = sea.length, dim = Float32Array.from(sea).sort()[Math.floor(c / 20)];
            dark += a / n / TIMES.length; const u = Q.Light.passes; (out.passes[level + ' by ' + time] ||= []).push([u.shadow, u.screen, u.mirror, u.shafts].map((q) => (q ? 1 : 0)).join('')); vary += Math.sqrt(Math.max(0, ss / c - (s / c) ** 2)) / TIMES.length; whole += it.filter((l) => l < dim).length / n / TIMES.length; }
          W.scene.remove(m); (out.seen[type + (v === LOW[1] ? ' from the swimming view by ' + time : ' from ' + v.up + ' m up') + ', looking ' + side] ||= {})[level] = { dark: +dark.toFixed(1), vary: +vary.toFixed(1), clear: +(dark / Math.max(1, vary)).toFixed(2), whole: +whole.toFixed(2), px: n };
        } } }
      return { ...out, swim, p }; })()`);
    ok('open water was found, and it was looked at by day and by night', !!r.p && r.day === 1 && r.night === 0, r);
    ok(`the swimming view is the game's own: ${r.swim.up.toFixed(1)} m up, ${r.swim.back.toFixed(1)} m behind, tipped ${r.swim.pitch}`, r.swim.form === 'human' && r.swim.swimming && r.swim.up > 1 && r.swim.up < 2.5 && r.swim.back > 3 && r.swim.pitch > 0.2 && r.swim.pitch < 0.5, r.swim);
    // [shadow, screen, mirror, shafts]: what was drawn for every one of these pictures, so High was looked at as it is played
    for (const [k, want] of Object.entries(EXPECT.swimmers.passes)) { const got = [...new Set(r.passes[k])]; ok(`${k}: drawn with its own passes (shadow, screen, mirror, shafts: ${got})`, same(got, [want]), got); }
    for (const [k, o] of Object.entries(r.seen)) for (const l of ['medium', 'high']) {
      const a = o[l], b = o.low, E = EXPECT.swimmers;
      ok(`${k}: on ${l} it is ${a.dark} darker in water that varies by ${a.vary} (${a.clear}), ${Math.round(a.whole * 100)}% of it clear; on Low ${b.dark} and ${b.vary} (${b.clear}), ${Math.round(b.whole * 100)}%`, a.px > 100 && b.px > 100 && a.dark >= b.dark * E.dark && a.clear >= b.clear * E.clear && a.whole >= b.whole * E.whole, o);
    }
  },

  async air(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} ${SEE} const A = Q.Air, U = Q.SURF_U, out = { seen: {}, calm: {}, again: {}, side: {} };
      const at = Object.fromEntries(W.BIOMES.map((b) => [b, place(b)])), sea = deep(), c = W.nearestCave(S.x, S.z), hall = c.at(-5), KINDS = {};
      const go = { ...Object.fromEntries(W.BIOMES.map((b) => [b, () => { W.become('human'); W.teleport(at[b].x, at[b].z); W.settle(); W.look(0.6, 0.15); W.step(3); W.P.pop = 1; }])),
        sea: () => { W.become('octopus'); W.teleport(sea.x, sea.z); W.settle(); W.P.y = -3; W.P.under = true; W.look(0.6, 0.1); W.step(5); W.P.pop = 1; }, cave: () => { W.become('wolf'); W.teleport(hall.x, hall.z, c.y); W.look(c.inYaw, 0.2); W.step(150); } };
      // the dots alone, on black
      const alone = (f) => { const was = W.scene.children.map((o) => [o, o.visible]), bg = W.scene.background, L = Q.Light; for (const [o] of was) if (o !== A.points) o.visible = false; W.scene.background = null; const grab1 = () => { A.view(); A.points.visible = A.much > 0; W.renderer.render(W.scene, W.camera); return read(); }; const x = f(grab1); W.scene.background = bg; for (const [o, v] of was) o.visible = v; return x; };
      const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s += b[i] + b[i + 1] + b[i + 2]; return s; };
      for (const time of ['day', 'night']) { if (time === 'night') dusk();
        for (const k in go) { go[k](); const o = out.seen[k + ' by ' + time] = { day: W.state().day, biome: k === 'sea' || k === 'cave' ? k : W.biomeAt(W.P.x, W.P.z), under: W.camera.position.y < W.SEA };
          for (const level of ['low', 'medium', 'high']) { Q.pick(level); W.render(); const full = grab(), again = grab(); A.points.visible = false; const none = grab(); o[level] = [A.kind, A.points.geometry.drawRange.count, apart(full, none), apart(full, again, 1)]; }
          Q.pick('high'); W.render(); if (!A.kind || KINDS[A.kind]) continue; KINDS[A.kind] = 1;
          // calm: each of some dots by itself, for 8 s with the eye still. How much its light changes in a fifteenth of a second, against the most it has
          alone((g1) => { const P = A.points.geometry, n = P.drawRange.count; let worst = 0, dots = 0; for (let i = 0; i < n && dots < 5; i++) { P.setDrawRange(i, 1); U.uTime.value = 100; if (sum(g1()) < 150) continue; dots++; const l = []; for (let q = 0; q < 120; q++) { U.uTime.value = 100 + q / 15; l.push(sum(g1())); } const top = Math.max(...l); for (let q = 1; q < l.length; q++) worst = Math.max(worst, Math.abs(l[q] - l[q - 1]) / top); } P.setDrawRange(0, n); out.calm[A.kind] = [+worst.toFixed(2), dots];
            U.uTime.value = 1000 - 1e-6; const a = g1(); U.uTime.value = 0; const b = g1(); U.uTime.value = 1; out.again[A.kind] = [apart(a, b, 24), apart(g1(), b, 24)]; });
          // a flat sheet all over the top of the water: what is on its wrong side would be hidden by it
          if (k === 'sea' || k === 'water') { const sheet = new T.Mesh(new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0, side: T.DoubleSide, fog: false })); sheet.position.set(W.P.x, W.SEA, W.P.z); sheet.updateMatrixWorld(); W.scene.add(sheet); sheet.visible = false;
            alone((g1) => { let most = 0, some = 0; for (const pitch of [-0.3, 0.1, 0.5]) { W.look(0.6, pitch); const C = W.camera; C.rotation.set(-pitch, 0.6 + Math.PI, 0, 'YXZ'); C.updateMatrixWorld(); sheet.visible = false; const a = g1(); sheet.visible = true; const b = g1(); sheet.visible = false; some += sum(a) > 0 ? 1 : 0; most = Math.max(most, apart(a, b, 1)); } out.side[k] = [most, some]; }); W.scene.remove(sheet); }
        }
        // from outside a cave, by its door: nothing drifts behind the door
        if (time === 'day') { const p = c.at(7), d = c.at(-1.5), m = new T.Mesh(new T.PlaneGeometry(2.4, 2.2), pink); W.become('human'); W.teleport(p.x, p.z); W.settle(); W.look(c.inYaw, 0.1); W.step(20); W.P.pop = 1; W.render(); W.P.model.visible = false; A.sunny = 0; m.position.set(d.x, c.y + 1.2, d.z); m.rotation.y = c.ry; W.scene.add(m);
          let most = 0, px = 0; for (const t of [5, 50, 300, 700]) { U.uTime.value = t; A.view(); A.sunny = 0; A.points.visible = false; const shut = grab(); m.visible = false; const bare = grab(); A.points.visible = true; const open = grab(); m.visible = true; const both = grab(); m.visible = true;
            for (let i = 0; i < shut.length; i += 4) if (isPink(shut, i)) { px++; const through = Math.abs(open[i] - bare[i]) + Math.abs(open[i + 1] - bare[i + 1]) > 6, front = Math.abs(both[i] - shut[i]) + Math.abs(both[i + 1] - shut[i + 1]) > 0; if (through && !front) most++; } }
          W.scene.remove(m); out.door = [most, px, +W.P.dark.toFixed(2)]; } }
      return out; })()`);
    const E = EXPECT.air;
    for (const [k, o] of Object.entries(r.seen)) { const [where, time] = k.split(' by '), want = E[where][time === 'day' ? 0 : 1], L = ['low', 'medium', 'high'];
      ok(`${k}: ${want || 'nothing'} (it covers ${L.map((l) => o[l][2] + '%').join(', ')} of the picture on Low, Medium, High)`, o.day === (time === 'day' ? 1 : 0) && o.biome === where && o.under === (where === 'sea')
        && L.every((l, i) => o[l][0] === want && o[l][1] === EXPECT.table.particles[l] && o[l][3] === 0 && (want ? o[l][2] <= EXPECT.cover[i] : o[l][2] === 0)) && (!want || (o.high[2] > 0 && o.high[2] >= o.low[2])), o); }
    for (const [k, [v, dots]] of Object.entries(r.calm)) ok(`${k}: calm, no dot's light changes by more than ${Math.round(v * 100)}% of its most in a fifteenth of a second`, v <= 0.34 && dots >= 3, [v, dots]);
    for (const [k, [v, second]] of Object.entries(r.again)) ok(`${k}: nothing jumps when its clock starts again (${v}% of the picture; ${second}% in a second's drift)`, v <= 0.01 && second > v, [v, second]);
    ok('every kind was looked at', same(Object.keys(r.calm).sort(), [...new Set(Object.values(E).flat().filter(Boolean))].sort()), r.calm);
    ok('spray is only over the water, and specks only under it', r.side.water[0] === 0 && r.side.sea[0] === 0 && r.side.water[1] > 0 && r.side.sea[1] > 0, r.side);
    ok(`looking in at a cave's door from outside, nothing drifts behind it`, r.door[0] === 0 && r.door[1] > 2000, r.door);
  },

  async mirror(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} ${SEE} const A = Q.Air, L = Q.Light, water = Q.Surf.meshes.water, out = { on: {} };
      // open water with land ahead, 40 to 60 m off
      let p = null; for (let q = 40; q < 2600 && !p; q += 15) for (let k = 0, n = q / 8; k < n && !p; k++) { const a = k / n * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q; if (!(W.heightAt(x, z) < -2)) continue; for (let d = 0; d < 6.2 && !p; d += 0.785) { const h = (f) => W.heightAt(x + Math.sin(d) * f, z + Math.cos(d) * f); if ([8, 16, 24, 32].every((f) => h(f) < -1) && h(46) > 1 && h(56) > 1) p = { x, z, d }; } }
      const swim = () => { W.become('human'); W.teleport(p.x, p.z); W.settle(); W.look(p.d, 0.12); W.step(40); W.P.pop = 1; W.render(); }, mirrored = () => { const t = A.mirrorRT, b = new Uint8Array(t.width * t.height * 4); W.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); return b; };
      swim(); const post = (y0, y1) => { const m = new T.Mesh(new T.BoxGeometry(1.6, y1 - y0, 1.6), pink); m.layers.enable(3); m.position.set(p.x + Math.sin(p.d) * 20 - Math.cos(p.d) * 5, (y0 + y1) / 2, p.z + Math.cos(p.d) * 20 + Math.sin(p.d) * 5); W.scene.add(m); m.updateMatrixWorld(); return m; };
      for (const level of ['low', 'medium', 'high']) { Q.pick(level); W.render(); A.points.visible = false; const full = grab(), o = out.on[level] = { passes: L.passes.mirror, same: apart(full, grab(), 1) }, was = A.mirror; for (const m of water) m.visible = false; const dry = grab(); for (const m of water) m.visible = true;
        const wet = new Uint8Array(full.length / 4); let n = 0; for (let i = 0; i < wet.length; i++) if (differ(full, dry, i * 4) > 0) { wet[i] = 1; n++; } A.mirror = false; const plain = grab(); A.mirror = was; o.water = apart(full, plain, 3, wet); o.land = apart(full, plain, 1, wet.map((v) => 1 - v)); o.px = n;
        if (level !== 'high') continue;
        // a post on the far side, out of the water: where its picture in the water is, against where it should be
        const m = post(W.SEA + 0.4, W.SEA + 2.4), seen = grab(); let sx = 0, sy = 0, c = 0, up = 0, px = 0; const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; for (let i = 0; i < wet.length; i++) { const j = i * 4; if (isPink(seen, j)) up++; else if (wet[i]) { const v = seen[j] + seen[j + 2] - 2 * seen[j + 1] - (full[j] + full[j + 2] - 2 * full[j + 1]); if (v > 20) { px++; c += v; sx += v * (i % w); sy += v * (i / w | 0); } } }
        const t = new T.Vector3(m.position.x, 2 * W.SEA - m.position.y, m.position.z).project(W.camera); o.post = { direct: up, px, off: [+((sx / c / w * 2 - 1) - t.x).toFixed(3), +((sy / c / h * 2 - 1) - t.y).toFixed(3)], at: [+t.x.toFixed(2), +t.y.toFixed(2)] }; W.scene.remove(m);
        // nothing from under the water, and none of what is only there to show the player something
        grab(); const clean = mirrored(), low = post(W.SEA - 3, W.SEA - 0.3); grab(); o.under = apart(clean, mirrored(), 1); W.scene.remove(low); const top = post(W.SEA + 0.4, W.SEA + 2.4); grab(); o.over = apart(clean, mirrored(), 1); W.scene.remove(top);
        const marks = []; W.scene.traverse((q) => { if ((q.isMesh || q.isPoints) && !q.isInstancedMesh && !q.layers.isEnabled(3) && !water.has(q) && q !== A.glow) marks.push(q); }); const keep = marks.map((q) => [q, q.visible, q.parent === W.scene ? q.position.clone() : null, q.scale.clone()]);
        const groups = new Set(marks.map((q) => q.parent).filter((g) => g !== W.scene)), gk = [...groups].map((g) => [g, g.visible, g.position.clone()]);
        const spot = new T.Vector3(p.x + Math.sin(p.d) * 15, W.SEA + 1.5, p.z + Math.cos(p.d) * 15); for (const g of groups) { g.visible = true; g.position.copy(spot); } for (const q of marks) { q.visible = true; if (q.parent === W.scene) q.position.copy(spot); q.scale.setScalar(1); if (q.material.opacity === 0) q.material.opacity = 0.9; } W.scene.updateMatrixWorld(true);
        const shown = grab(); o.marks = [marks.length, apart(clean, mirrored(), 1), apart(shown, full)]; for (const [q, v, at, s] of keep) { q.visible = v; if (at) q.position.copy(at); q.scale.copy(s); } for (const [g, v, at] of gk) { g.visible = v; g.position.copy(at); } W.scene.updateMatrixWorld(true);
        // from high up, looking steeply down, the water stays clear; in first person it is still there; under water and inland there is none
        const C = W.camera; W.render(); A.points.visible = false; C.position.y = W.SEA + 12; C.rotation.set(-1.2, p.d + Math.PI, 0, 'YXZ'); C.updateMatrixWorld(); L.view(); A.points.visible = false; { const a = grab(); A.mirror = false; o.above = apart(a, grab(), 6); A.mirror = true; }
        W.toggleView(); W.step(2); W.render(); A.points.visible = false; { const a = grab(); o.first = [W.P.fp, L.passes.mirror]; A.mirror = false; o.first.push(apart(a, grab())); A.mirror = true; } W.toggleView(); W.step(2); }
      Q.pick('high'); const sea = deep(); W.become('octopus'); W.teleport(sea.x, sea.z); W.settle(); W.P.y = -3; W.P.under = true; W.look(0, -0.4); W.step(5); W.P.pop = 1; W.render(); out.under = [W.camera.position.y < W.SEA, L.passes.mirror]; 
      const dry = place('desert'); W.become('human'); W.teleport(dry.x, dry.z); W.settle(); W.look(0, 0.3); W.step(5); W.render(); out.inland = L.passes.mirror; out.p = p; return out; })()`);
    for (const l of ['low', 'medium', 'high']) { const o = r.on[l], on = EXPECT.table.mirror[l]; ok(`${l}: the water ${on ? `mirrors the shore (${o.water}% of it changes, and nothing else does)` : 'mirrors nothing, and nothing is drawn for it'}`, o.px > 20000 && o.same === 0 && o.land === 0 && (on ? o.passes > 0 && o.water > 5 : o.passes === 0 && o.water === 0), o); }
    const o = r.on.high;
    ok(`a post by the far shore is in the water upside down, where it should be (off by ${o.post.off} of half the screen)`, o.post.direct > 100 && o.post.px > 150 && Math.abs(o.post.off[0]) < 0.03 && Math.abs(o.post.off[1]) < 0.06, o.post);
    ok('a post under the water is not in it', o.under === 0 && o.over > 0.1, [o.under, o.over]);
    ok(`the arrows, the goal, the puff, the blob and the drift (${o.marks[0]} things) are not in it, though the picture shows them`, o.marks[0] >= 6 && o.marks[1] === 0 && o.marks[2] > 0.3, o.marks);
    ok(`from 12 m up, looking down, it is nearly gone (${o.above}% of the picture); in first person it is there (${o.first[2]}%)`, o.above < 1 && o.first[0] && o.first[1] > 0 && o.first[2] > 1.5, [o.above, o.first]);
    ok('under water, and inland, nothing is drawn for it', r.under[0] && r.under[1] === 0 && r.inland === 0, r);
  },

  async shafts(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} ${SEE} const A = Q.Air, L = Q.Light, out = {}; const j = place('jungle'), sand = place('desert'), sea = deep(), c = W.nearestCave(S.x, S.z), hall = c.at(-5);
      const under = (way) => () => { W.become('wolf'); W.teleport(j.x, j.z); W.settle(); const t = W.propsNear(60).filter((q) => q.t === 'jtree').sort((a, b) => a.d - b.d)[0]; W.teleport(t.x - 8 * way, t.z - 10 * way); W.look(Math.atan2(8 * way, 10 * way), 0.08); W.settle(); W.step(5); W.P.pop = 1; };
      const go = { jungle: under(1), away: under(-1),   // (towards the sun, and with it behind: there a beam is end on, a smudge)
        desert: () => { W.become('wolf'); W.teleport(sand.x, sand.z); W.settle(); W.step(5); W.P.pop = 1; }, sea: () => { W.become('dolphin'); W.teleport(sea.x, sea.z); W.settle(); W.P.y = -3; W.P.under = true; W.look(0.6, 0.1); W.step(5); W.P.pop = 1; }, cave: () => { W.become('wolf'); W.teleport(hall.x, hall.z, c.y); W.look(c.inYaw, 0.2); W.step(150); } };
      for (const time of ['day', 'night']) { if (time === 'night') dusk(); for (const k in go) for (const level of ['low', 'medium', 'high']) { Q.pick(level); go[k](); W.render(); const full = grab(), o = (out[k + ' by ' + time] ||= {})[level] = { drawn: L.passes.shafts, same: apart(full, grab(), 1), day: W.state().day }, was = A.sunny; A.sunny = 0; const none = grab(); A.sunny = was;
        o.changed = apart(full, none, 2); let most = 0, less = 0; for (let i = 0; i < full.length; i++) { const d = full[i] - none[i]; if (d > most) most = d; if (d < less) less = d; } o.most = most; o.less = less;
        const parts = W.P.model.children, mats = parts.map((q) => q.material); parts.forEach((q) => { q.material = pink; }); A.sunny = 0; const spot = grab(); A.sunny = was; parts.forEach((q, i) => { q.material = mats[i]; }); let s = 0, n = 0; for (let i = 0; i < full.length; i += 4) if (isPink(spot, i)) { s += differ(full, none, i); n++; } o.own = [+(s / Math.max(1, n)).toFixed(2), n]; } }
      return out; })()`);
    for (const [k, o] of Object.entries(r)) { const on = ['jungle by day', 'away by day', 'sea by day'].includes(k), h = o.high;
      ok(`${k}: ${on ? `on High the sun's shafts are in ${h.changed}% of the picture, add at most ${h.most} of 255, and change the player's own colours by ${h.own[0]}; none on Low or Medium` : 'no shafts on any level'}`, ['low', 'medium', 'high'].every((l) => o[l].same === 0 && o[l].less >= -1 && (on && l === 'high' ? o[l].drawn : !o[l].drawn && o[l].changed === 0)) && (!on || (h.changed > 5 && h.most > 8 && h.most < (k === 'away by day' ? 45 : 90) && h.own[0] < (k === 'sea by day' ? 8 : 1) && h.own[1] > 400)), o); }
  },

  async grade(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} const Q = W.quality, gl = W.renderer.getContext(), px = new Uint8Array(4), S = W.SPAWN, out = { day: {}, night: {} }, fog = [];
      const find = (b) => { for (let q = 0; q < 2600; q += 20) for (let k = 0; k < Math.max(1, q / 10); k++) { const a = k / Math.max(1, q / 10 | 0) * 6.2832, x = S.x + Math.cos(a) * q, z = S.z + Math.sin(a) * q; if (W.biomeAt(x, z) === b && [0, 1, 2, 3, 4, 5, 6, 7].every((i) => W.biomeAt(x + Math.cos(i * 0.785) * 45, z + Math.sin(i * 0.785) * 45) === b)) return { x, z }; } return null; };
      const at = Object.fromEntries(W.BIOMES.map((b) => [b, find(b)]));
      W.become('eagle');
      for (const t of ['day', 'night']) { if (t === 'night') { W.become('wolf'); W.power(); const mid = []; for (let i = 0; i < 130; i++) { W.step(1); mid.push(Q.status().sky); } out.turn = Math.max(...mid.slice(1).map((c, i) => Math.max(...c.map((v, j) => Math.abs(v - mid[i][j]))))); W.become('eagle'); }
        for (const b of W.BIOMES) { if (!at[b]) continue; W.teleport(at[b].x, at[b].z, 30); W.look(0, -0.9); W.settle(); W.P.y = 30; W.render(); const s = Q.status(); gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight - 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const want = s.sky.map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))); out[t][b] = { sky: s.sky, drawn: [...px].slice(0, 3), want, sun: s.sun }; fog.push(JSON.stringify(s.sky) === JSON.stringify(s.fog)); } }
      // a walk (half a metre a step) from the middle of one place to the middle of the next, by night
      let jump = 0; const A = at.farm, B = at.snow, len = Math.hypot(B.x - A.x, B.z - A.z); let last = null, seen = new Set();
      for (let d = 0; d < len; d += 0.5) { W.teleport(A.x + (B.x - A.x) * d / len, A.z + (B.z - A.z) * d / len, 30); W.P.y = 30; W.step(0); const s = Q.status(), v = [...s.sky, ...s.sun, ...s.fill, ...s.bounce]; seen.add(W.biomeAt(W.P.x, W.P.z)); if (last) jump = Math.max(jump, ...v.map((q, i) => Math.abs(q - last[i]))); last = v; }
      return { out, fog: fog.every(Boolean), n: fog.length, found: W.BIOMES.filter((b) => at[b]), jump, crossed: [...seen] }; })()`);
    ok('every place was found: ' + r.found.join(', '), r.found.length === 7, r.found);
    for (const t of ['day', 'night']) {
      const skies = Object.values(r.out[t]).map((q) => q.want.join()), far = Object.values(r.out[t]).every((q) => q.drawn.every((v, i) => Math.abs(v - q.want[i]) <= 2));
      ok(`by ${t} every place has its own sky (${new Set(skies).size} colours), and it is the colour drawn`, new Set(skies).size === 7 && far, r.out[t]);
    }
    ok('night is darker than day in every place', Object.keys(r.out.day).every((b) => r.out.night[b].want.reduce((a, v) => a + v) < r.out.day[b].want.reduce((a, v) => a + v) * 0.75), r.out);
    ok(`the fog is the sky's colour everywhere (${r.n} places)`, r.fog, r.n);
    ok(`walking across a border (${r.crossed.join(', ')}) no colour jumps (at most ${r.jump.toFixed(3)} a step), nor as night falls (${r.out.turn.toFixed(3)} a tick)`, r.crossed.length > 1 && r.jump < 0.05 && r.out.turn < 0.05, [r.jump, r.out.turn, r.crossed]);
  },

  async glow(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} ${SEE} const U = Q.SURF_U, L = Q.Light, out = { never: {} }, SUN = Math.atan2(U.uSunTo.value.x, U.uSunTo.value.z);
      // what the glow changes: [the share of these pixels, in hundredths, how many there are, and whether any is darker for it]
      const glows = (meshes) => { const full = grab(), u = U.uThru.value, v = u.clone(), view = L.view; let bare; L.view = function () { view.call(this); u.set(0, 0, 0); }; L.view(); bare = grab(); L.view = view; u.copy(v);
        const mats = meshes.map((m) => m.material); meshes.forEach((m) => { m.material = pink; }); const b = grab(); meshes.forEach((m, i) => { m.material = mats[i]; }); let n = 0, on = 0, darker = 0; for (let i = 0; i < b.length; i += 4) if (isPink(b, i)) { n++; if (differ(full, bare, i) >= 3) on++; if (full[i + 1] < bare[i + 1] - 3) darker++; } return [+(100 * on / Math.max(1, n)).toFixed(2), n, darker, +v.y.toFixed(3)]; };
      const ground = () => Q.Surf.meshes.ground, leaves = () => ['oak', 'pine'].map((k) => W.PROPS[k]), me = () => W.P.model.children.slice();
      const go = (at, form, yaw, pitch) => { W.become(form); W.teleport(at.x, at.z); W.look(yaw, pitch); W.settle(); W.step(30); W.P.pop = 1; W.look(yaw, pitch); W.render(); };
      const wood = place('forest'), snow = place('snow'), farm = place('farm'), see = { ears: () => { go(farm, 'rabbit', SUN, 0.25); return glows(me()); }, leaves: () => { go(wood, 'wolf', SUN, 0.05); return glows(leaves()); }, ice: () => { go(snow, 'wolf', SUN, 0.2); return glows([...ground()]); } };
      for (const l of ['low', 'medium', 'high']) { Q.pick(l); out[l] = {}; for (const k in see) out[l][k] = see[k](); }
      go(farm, 'rabbit', SUN + Math.PI, 0.25); out.never['with the sun behind you'] = glows(me());
      const c = W.nearestCave(S.x, S.z), p = c.at(-5); W.become('rabbit'); W.teleport(p.x, p.z, c.y); W.look(c.inYaw, 0.2); W.step(150); out.never['in a cave'] = glows(me());
      const sea = deep(); W.become('octopus'); W.teleport(sea.x, sea.z); W.settle(); W.step(150); W.P.y = -3; W.P.under = true; W.look(SUN, 0); W.step(5); out.never['under water'] = glows(me());
      dusk(); for (const k in see) out.never[k + ' by night'] = see[k](); return out; })()`);
    for (const k of ['ears', 'leaves', 'ice']) { const o = r.high[k]; ok(`high: toward the sun it glows through ${k}: ${o[0]}% of those ${o[1]} pixels are lighter, and none darker`, o[0] >= EXPECT.glow[k] && o[1] > 300 && o[2] === 0, o); }
    for (const l of ['low', 'medium']) ok(`${l}: no glow at all`, Object.values(r[l]).every((o) => o[0] === 0 && o[1] > 300 && o[3] === 0), r[l]);
    for (const [k, o] of Object.entries(r.never)) ok(`high, ${k}: no glow`, o[0] === 0 && o[1] > 100 && (o[3] === 0 || k.includes('behind')), o);   // (o[3]: an octopus has no ears to glow, so there the sun's amount itself)
  },

  async blur(C, url) {
    await C.open(url);
    const r = await C.ev(`(() => { ${SETUP} ${SEE} const B = Q.Blur, L = Q.Light, out = {}, plain = place('savanna');
      const drawn = () => { const real = W.renderer.render, o = []; W.renderer.render = function (...a) { if (W.renderer.getRenderTarget() === B.sharpRT) o.push('sharp'); return real.apply(this, a); }; W.render(); W.renderer.render = real; return L.passes.blur + o.length; }, textures = () => W.renderer.info.memory.textures;
      const stand = (form) => { W.input({}); W.become(form); W.teleport(plain.x, plain.z); W.look(1, 0.2); W.settle(); W.step(200); W.P.pop = 1; W.render(); }, dash = () => { stand('cheetah'); W.input({ x: 0, y: 1 }); W.P.cd = 0; W.power(); W.step(45); W.P.pop = 1; W.render(); };
      // the picture with and without the smear, on these pixels and on the rest: [hundredths changed on them, on the rest, how many]
      const smear = (things) => { const a = grab(), on = B.on; B.on = false; const b = grab(); B.on = on; const mats = things.map((m) => m.material); things.forEach((m) => { m.material = pink; }); B.on = false; const p = grab(); B.on = on; things.forEach((m, i) => { m.material = mats[i]; });
        const mine = new Uint8Array(a.length / 4), rest = new Uint8Array(a.length / 4); let n = 0; for (let i = 0; i < mine.length; i++) { if (isPink(p, i * 4)) { mine[i] = 1; n++; } else rest[i] = 1; } return [apart(a, b, 1, mine), apart(a, b, 3, rest), n]; };
      Q.pick('high'); stand('cheetah'); out.still = drawn(); out.turn = 0; for (let i = 0; i < 12; i++) { W.cam.yaw += 0.3; W.step(1); out.turn += drawn(); }
      stand('human'); W.input({ x: 0, y: 1 }); W.step(90); out.walk = [drawn(), W.state().speed]; W.input({});
      dash(); out.dash = [drawn(), +Math.hypot(B.v.x, B.v.z).toFixed(1)]; out.full = textures();
      // an animal and the arrow put in view, by the side of the one that runs
      const cow = W.makeModel('cow'), f = W.P.yaw, arrows = W.scene.children.filter((o) => o.isMesh && !o.isInstancedMesh && o.material === W.MAT);   // (the sniff's and the race's)
      cow.position.set(W.P.x + Math.sin(f) * 3 + Math.cos(f) * 2.5, W.P.y, W.P.z + Math.cos(f) * 3 - Math.sin(f) * 2.5); W.scene.add(cow); cow.updateMatrixWorld(true); arrows.forEach((o, i) => { o.position.set(W.P.x + Math.sin(f) * 3 - Math.cos(f) * (2.5 + i), W.P.y + 1.5, W.P.z + Math.cos(f) * 3 + Math.sin(f) * (2.5 + i)); o.scale.setScalar(1); o.updateMatrixWorld(true); });
      out.me = smear(W.P.model.children.slice()); out.cow = smear(cow.children.slice()); out.arrows = [arrows.length, ...smear(arrows)];
      // what is kept sharp, counted in its mask: nothing of the cow once something stands in front of it, and no tree, rock or bush
      const kept = () => { L.draw(); const t = B.sharpRT, b = new Uint8Array(t.width * t.height * 4); let n = 0; W.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); for (let i = 0; i < b.length; i += 4) if (b[i] > 128) n++; return n; }, wall = new W.THREE.Mesh(new W.THREE.BoxGeometry(5, 8, 0.2), W.MAT);
      arrows.forEach((o) => o.scale.setScalar(0)); arrows.forEach((o) => o.updateMatrixWorld(true)); cow.visible = false; const none = kept(); cow.visible = true; const open = kept(); wall.position.copy(W.camera.position).add(cow.position).multiplyScalar(0.5); wall.lookAt(W.camera.position); wall.layers.enable(2); W.scene.add(wall); wall.updateMatrixWorld(true);
      const behind = kept(); cow.visible = false; out.hidden = [open - none, behind - kept(), W.scene.children.filter((o) => o.isInstancedMesh && o.layers.isEnabled(4)).length]; W.scene.remove(wall); W.scene.remove(cow); out.same = apart(grab(), grab(), 1);
      B.choose(false); out.off = [drawn(), textures(), B.shot]; B.choose(true); W.render(); out.back = [drawn(), textures()];
      for (const l of ['medium', 'low']) { Q.pick(l); dash(); out[l] = [drawn(), B.shot, +Math.hypot(B.v.x, B.v.z).toFixed(1)]; } return out; })()`);
    ok(`high: a cheetah's dash (${r.dash[1]} m/s) is blurred: ${r.me[1]}% of the world changes`, r.dash[0] === 2 && r.dash[1] > 15 && r.me[1] >= EXPECT.blur, r);
    ok(`and not one pixel of the cheetah (${r.me[2]}), of an animal it runs past (${r.cow[2]}) or of the two arrows (${r.arrows[3]})`, r.arrows[0] === 2 && r.arrows[1] === 0 && r.arrows[3] > 100 && r.me[0] === 0 && r.me[2] > 500 && r.cow[0] === 0 && r.cow[2] > 300 && r.same === 0, r);
    ok(`an animal behind something leaves no sharp patch on it (${r.hidden[0]} spots in the open, ${r.hidden[1]} behind a wall), and no tree or rock is kept sharp`, r.hidden[0] > 60 && r.hidden[1] === 0 && r.hidden[2] === 0, r);
    ok(`standing, turning the camera on the spot, and walking (${r.walk[1]} m/s): no blur is drawn`, r.still === 0 && r.turn === 0 && r.walk[0] === 0 && r.walk[1] > 2, r);
    ok(`switched off, a dash draws no pass for it and its textures are let go (${r.full} to ${r.off[1]}); switched on again it is back`, r.off[0] === 0 && r.off[2] === null && r.off[1] === r.full - 2 && same(r.back, [2, r.full]), r);
    for (const l of ['medium', 'low']) ok(`${l}: none at ${r[l][2]} m/s`, r[l][0] === 0 && r[l][1] === null && r[l][2] > 15, r[l]);
    // the device asks for less motion
    const calm = (value) => C.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] }), is = () => C.ev(`__ww.start(); __ww.openPause(); ${BLUR_IS}`), seen = [];
    await calm('reduce'); await C.open(url); seen.push(await is()); await calm('no-preference'); await sleep(50); seen.push(await is()); await C.open(url, { pre: `localStorage.setItem('wildworld.blur', 'true');` }); await calm('reduce'); await sleep(50); seen.push(await is()); await calm('');
    ok('"reduce motion" starts it off (' + seen.join(', ') + "), unless the player has chosen", same(seen, ['SPEED BLUR: OFF false null', 'SPEED BLUR: ON true null', 'SPEED BLUR: ON true true']), seen);
  },

  async auto(C, url) {
    const T = async (name, run, want, opt = {}) => { await C.open(url, { pre: CLOCK + (opt.pre || ''), fresh: opt.fresh !== false }); const s = await C.ev(run); ok(name, want(s), s); return s; };
    const play = '__run([16, 16]); __ww.manual(false); __ww.start();';
    await T('a new device starts on Auto at Medium', '__run([16, 16])', (s) => s.pick === 'auto' && s.level === 'medium');
    await T('60 frames a second on the title: up to High, once', '__for(30000, 16.7)', (s) => s.level === 'high' && s.changes === 1);
    await T('60 frames a second in play: no change', play + '__for(60000, 16.7)', (s) => s.level === 'medium' && s.changes === 0);
    await T('then the pause menu opens: now it goes up', play + '__for(20000, 16.7); __ww.openPause(); __for(100, 16.7)', (s) => s.level === 'high' && s.changes === 1);
    await T('30 frames a second in play: down to Low', play + '__for(20000, 33.3)', (s) => s.level === 'low' && s.changes === 1);
    await T('4 frames a second counts too', play + '__for(30000, 250)', (s) => s.level === 'low' && s.changes === 1);
    await T('one slow window is not enough', play + '__for(4000, 16.7); __for(3000, 33.3); __for(20000, 16.7)', (s) => s.level === 'medium' && s.changes === 0);
    await T('50 frames a second: neither slow nor fast, so it stays', '__for(60000, 20)', (s) => s.level === 'medium' && s.changes === 0);
    await T('a fast middle with one slow frame in five is not fast', '__run(Array.from({ length: 3000 }, (_, i) => i % 5 ? 16.7 : 30))', (s) => s.level === 'medium' && s.changes === 0);
    await T('slow frames only while loading (the first 3 s): no change', '__for(2900, 100); __for(3500, 16.7)', (s) => s.level === 'medium' && s.changes === 0);
    await T('stalls over a second never count', '__run(Array(60).fill(1500))', (s) => s.level === 'medium' && s.changes === 0);
    await T('a tab hidden and shown every 2 s is never judged', `for (let i = 0; i < 20; i++) { __for(2000, 40); document.dispatchEvent(new Event('visibilitychange')); } __run([16])`, (s) => s.level === 'medium' && s.changes === 0);
    await T('High too slow: back to Medium, and never up again however fast the title is', '__for(20000, 16.7); __for(9000, 40); __for(120000, 16.7)', (s) => s.level === 'medium' && s.changes === 2 && s.tooSlow === 'high');
    await T('fast then slow for ten minutes, over and over: it settles, at most one change up and two down', 'for (let i = 0; i < 30; i++) { __for(10000, 16.7); __for(10000, 30); } __run([16])', (s) => s.changes <= 3 && s.level === 'low');
    await T('the next visit starts where Auto left off, with no new try at it', '__for(60000, 16.7)', (s) => s.level === 'low' && s.changes === 0 && s.tooSlow === 'medium', { fresh: false });
    await T('a day later it tries again', '__for(60000, 16.7)', (s) => s.changes > 0 && s.level === 'high', { fresh: false, pre: 'const N = Date.now; Date.now = () => N() + 25 * 3600 * 1000;' });
    await T('a picked level is never changed by Auto', `__run([16, 16]); __ww.quality.pick('high'); __for(60000, 60)`, (s) => s.pick === 'high' && s.level === 'high' && s.changes === 1);
    await T('and is there on the next visit', '__for(20000, 60)', (s) => s.pick === 'high' && s.level === 'high' && s.changes === 0, { fresh: false });
  },

  async storage(C, url) {
    const KEY = 'wildworld.graphics', all = `JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])))`;
    // a player with animals, then only the level changes
    await C.open(url); await C.ev(`(() => { ${SETUP} W.addProfile('Max', 'star', '#ffd23f', 1); W.profile(W.profiles()[0].id); W.meet('horse'); W.meet('wolf'); W.become('horse'); W.step(60); return 1; })()`); await C.ev('__ww.openPause()');
    const a = JSON.parse(await C.ev(all)); await C.ev(`__ww.quality.pick('low'); __ww.quality.pick('high')`); const b = JSON.parse(await C.ev(all)), saved = JSON.parse(b[KEY]); delete a[KEY]; delete b[KEY];
    ok(`picking a level writes only its own key (${KEY}); ${Object.keys(a).length} others are the same byte for byte`, saved.pick === 'high' && Object.keys(a).length >= 3 && same(a, b), { a, b });
    ok('Backup says nothing about it', !/graphics|quality|tooSlow/i.test(await C.ev('JSON.stringify(__ww.backup())')), 0);
    await C.open(url, { fresh: false }); let s = await C.ev('__ww.quality.status()');
    const before = JSON.parse(await C.ev(all)); await C.ev('__ww.openPause(); __ww.quality.Blur.choose(false); 1'); const after = JSON.parse(await C.ev(all)), blur = after['wildworld.blur']; delete after['wildworld.blur'];
    await C.open(url, { fresh: false }); const kept = await C.ev(`__ww.start(); __ww.openPause(); ${BLUR_IS}`); ok(`switching the blur off writes only its own key, and it is still off after a reload (${kept})`, blur === 'false' && !('wildworld.blur' in before) && same(before, after) && kept === 'SPEED BLUR: OFF false false', { before, after, kept });
    ok('Backup says nothing about that either', !/blur/i.test(await C.ev('JSON.stringify(__ww.backup())')), 0);
    const met = await C.ev('__ww.state().met.length'); ok('after a reload: still High, and the player and animals are still there', s.level === 'high' && s.pick === 'high' && met >= 2, { s, met });
    // junk: each is Auto at a real level, with no page error
    for (const j of ['{', 'null', '7', '"high"', '[]', '{}', '{"pick":"ultra","auto":"none"}', '{"pick":["high"],"auto":{"a":1},"tooSlow":"low","tooSlowAt":"x"}', '{"pick":"__proto__","auto":"constructor"}', '{"pick":"auto","auto":"high","tooSlow":"high","tooSlowAt":9e15}']) {
      await C.open(url, { pre: `localStorage.setItem('${KEY}', ${JSON.stringify(j)}); localStorage.setItem('wildworld.blur', ${JSON.stringify(j)});` }); s = await C.ev('__ww.quality.status()');
      ok(`junk stored (${j}): Auto, at ${s.level}, and the blur's switch on`, s.pick === 'auto' && s.level === (j.includes('9e15') ? 'high' : 'medium') && s.tooSlow === null && await C.ev('__ww.quality.Blur.want()') === true, s);
    }
    await C.open(url, { pre: `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });` });
    s = await C.ev(`__ww.quality.Blur.choose(false); __ww.quality.pick('low')`); ok('storage blocked: the game starts, and a pick works until the page closes', s.pick === 'low' && s.level === 'low' && !await C.ev('__ww.quality.Blur.want()'), s);
    await C.open(url, { pre: `Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };` });
    s = await C.ev(`__ww.quality.pick('high')`); ok('storage full: the same', s.pick === 'high' && s.level === 'high', s);
  },

  async menu(C, url) {
    const label = `document.getElementById('pGfxBtn').textContent.trim()`;
    await C.open(url); await C.ev(`(() => { ${SETUP} W.openPause(); return 1; })()`); const seen = [await C.ev(label)];
    for (let i = 0; i < 12 && await C.ev('document.activeElement.id') !== 'pGfxBtn'; i++) await C.key('Tab', 'Tab', 9);
    const levels = []; for (let i = 0; i < 4; i++) { await C.key('Enter', 'Enter', 13); await sleep(60); seen.push(await C.ev(label)); levels.push(await C.ev('__ww.quality.status().level')); }
    ok('by keyboard: ' + seen.join(' > '), same(seen, ['AUTO', 'HIGH', 'MEDIUM', 'LOW', 'AUTO'].map((x) => 'GRAPHICS: ' + x)) && same(levels.slice(0, 3), ['high', 'medium', 'low']), { seen, levels });
    ok('it opens no other menu and keeps the pause menu up', await C.ev('__ww.state().overlay') === 'pause', 0);
    await C.key('Tab', 'Tab', 9); const next = await C.ev('document.activeElement.id'), blur = []; for (let i = 0; i < 3; i++) { if (i) { await C.key('Enter', 'Enter', 13); await sleep(60); } blur.push(await C.ev(BLUR_IS)); }
    ok('the next button by keyboard is the blur: ' + blur.join(', '), next === 'pBlurBtn' && same(blur, ['SPEED BLUR: ON true null', 'SPEED BLUR: OFF false false', 'SPEED BLUR: ON true true']), { next, blur });
    ok('no readout without ?perf', await C.ev(`!document.getElementById('perfBox')`), 0);
    for (const size of ['320x568', '360x640', '480x320', '568x320', '600x340', '640x480', '900x500', '1024x600', '1024x601', '1280x700']) for (const both of [false, true]) {   // as an animal (BE HUMAN shows); the longest label
      const [w, h] = size.split('x').map(Number); await C.open(url, { w, h, touch: true });
      const r = await C.ev(`(() => { ${SETUP} W.become('horse'); W.quality.pick('medium'); W.openPause(); if (${both}) { for (const i of ['pRaceBtn', 'pTagBtn']) document.getElementById(i).style.display = ''; document.getElementById('pWhoBtn').style.display = 'none'; }
        const b = [...document.querySelectorAll('#pause .big')].filter((e) => e.getClientRects().length).map((e) => { const q = e.getBoundingClientRect(); return { id: e.id, l: q.left, t: q.top, r: q.right, b: q.bottom, over: e.scrollWidth > e.clientWidth + 1 }; });
        return { b, bad: b.filter((q) => q.l < 0 || q.t < 0 || q.r > innerWidth || q.b > innerHeight || q.b - q.t < 44 || q.over).map((q) => q.id), hit: b.some((p, i) => b.some((q, j) => j > i && p.l < q.r && q.l < p.r && p.t < q.b && q.t < p.b)) }; })()`);
      ok(`${size}${both ? ' together' : ''}: all ${r.b.length} pause buttons on screen, at least 44 px, words inside, none overlapping`, r.b.length === (both ? 9 : 8) && !r.bad.length && !r.hit, r);
      if (size === '360x640' && !both) { const tap = async (id) => { const g = r.b.find((q) => q.id === id), p = [{ x: (g.l + g.r) / 2, y: (g.t + g.b) / 2 }]; await C.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p }); await C.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); }; await tap('pGfxBtn');
        const s = await C.ev('__ww.quality.status()'); ok('by touch: one tap is one step (Medium to Low)', s.pick === 'low' && s.level === 'low', s);
        await tap('pBlurBtn'); const t = await C.ev(BLUR_IS); ok('by touch: one tap switches the blur off', t === 'SPEED BLUR: OFF false false', t); }
    }
    await C.open(url + '?perf'); const box = await C.until(`(() => { const b = document.getElementById('perfBox'); return b && /fps/.test(b.textContent) && { text: b.textContent, none: getComputedStyle(b).pointerEvents }; })()`);
    ok('with ?perf: frames a second, median, p95, worst and the level; it takes no touch', box && /median [\d.]+ {2}p95 [\d.]+ {2}worst [\d.]+ ms/.test(box.text) && /medium \(auto\)/.test(box.text) && box.none === 'none', box);
  },

  async two(C) {
    const D = await launch(); relay = spawn(process.execPath, [path.join(repo, 'scripts/ww-relay.mjs'), '--host', '127.0.0.1', '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', url = null; relay.stdout.on('data', (d) => { out += d; }); for (let i = 0; i < 100 && !url; i++) { url = out.match(/http:\/\/127\.0\.0\.1:\d+\/wild-world\.html/)?.[0]; await sleep(50); }
    if (!url) throw new Error('the relay did not start: ' + out);
    for (const [P, l] of [[C, 'low'], [D, 'high']]) { P.sent.length = 0; await P.open(url, { dpr: 2 }); await P.ev(`__ww.spelling(false); __ww.start(); __ww.quality.pick('${l}'); 1`); }
    await C.ev('__ww.host(); 1'); const code = await C.until('(() => { const n = __ww.net(); return n.state === "waiting" && n.code; })()'); await D.ev(`__ww.join(${JSON.stringify(code)}); 1`);
    const both = await C.until('__ww.net().state === "together" && !!__ww.peer()?.shown') && await D.until('__ww.net().state === "together" && !!__ww.peer()?.shown'); ok('two devices are together', both, [code]);
    const lv = async () => [(await C.ev('__ww.quality.status()')), (await D.ev('__ww.quality.status()'))].map((s) => `${s.level} ${s.pixelRatio}`); await sleep(600);
    let v = await lv(); ok('one is on Low and the other on High, at the same time', same(v, ['low 1.275', 'high 2']), v);
    await C.ev(`__ww.quality.pick('medium'); 1`); await sleep(600); v = await lv(); ok("a change on one leaves the other's alone", same(v, ['medium 1.5', 'high 2']), v);
    await D.ev(`__ww.quality.pick('low'); 1`); await sleep(600); v = await lv(); ok('and the other way', same(v, ['medium 1.5', 'low 1.275']), v);
    for (const [P, who] of [[C, 'the host'], [D, 'the friend']]) {
      const m = P.sent.map((s) => { try { return JSON.parse(s); } catch { return {}; } }), keys = (t) => [...new Set(m.filter((q) => q.t === t).map((q) => Object.keys(q).sort().join()))];
      ok(`${who}: 'hi' and 'st' carry only their pinned fields, and none of ${m.length} messages says a word about a level`, same(keys('hi'), [HI]) && same(keys('st'), [ST]) && !P.sent.some((s) => /graphics|quality|blur|"(low|medium|high|auto|level|pick)"/i.test(s)), { hi: keys('hi'), st: keys('st') });
    }
    C.errs.push(...D.errs);
  },
};

const url = await serve(), C = await launch(), t0 = Date.now();
for (const k of picked.length ? picked : Object.keys(RUNS)) {
  if (!RUNS[k]) { console.error('no such run: ' + k); process.exit(2); }
  console.log(`-- ${k}`); C.errs.length = 0; await RUNS[k](C, url); ok(`${k}: no page errors`, !C.errs.length, C.errs.slice(0, 3));
}
console.log(`${n - failed} of ${n} checks passed in ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(failed ? 1 : 0);
