#!/usr/bin/env node
// Robot Battle endless world check (#167, slice 4: city insides). The boys' ask: "make it so that you can go inside the
// buildings and add some people in every building"; Q6: the people are friendly and just live there (they wave, robots
// leave them alone).
//
// Each run is its own headless Chrome (muted, not detached, killed with its profile deleted on every way out, as
// scripts/rb-world.mjs does). Made-up profiles only.
//   logic  - at 1280 x 800, through window.__rb:
//            * waves untouched: no tower, no person in a waves run;
//            * every loaded tower has a door on one face (the same after the chunks go and come back) and 2-4 people
//              inside, off its walls and out of the way in from the door; the doorway open, the walls whole elsewhere;
//            * a mech drives in through the door (held keys, the real movement), turns round inside and drives back out;
//              driving at a wall with no door never gets it in;
//            * in (or at the door): the tower goes see-through, its insides and people show; out and away: solid again;
//            * the people: not robots (never in the robots, props or obstacles); they turn to a mech near them and wave,
//              step out of its way and walk home after;
//            * no world robot starts, or roams to, inside a tower; no hidden part, and no repair kit (#191), inside one;
//            * #217: a roaming robot (a Bouncer, a Charger) aimed through a tower from its door never steps in; one put
//              inside walks out of its door and stays out;
//            * #208: on the most sloped tower's block, the ground inside is its floor and a mech driven in stands on it,
//              level with its people; every tower spot out to 40 chunks (ring- and cave-side ones too) level inside,
//              and every ring's floor still flat;
//            * #208 door (Daniel's pick A): the doorway, measured between the wall circles, is 11 m on a 16 m or 20 m
//              tower and 9.8 m on a 12 m one, with no wall circle outside the tower; the biggest world robot (the
//              Knight, 7.8 m across) fits through it; and a mech driven straight in 2 m off the door's middle, on held
//              keys, goes in on every size of tower without touching the wall;
//            * #228: every drive-in starts with player 1 up and whole (an earlier check could leave it powered down, its
//              controls dead for the whole drive); knocked out cold just before the sloped tower's drive, it still gets in;
//            * #217: a Charger and a Bouncer inside a tower that notice a player behind its back wall come out of its
//              door rather than push on the wall;
//            * #217 with #208's door widths: on a 12 m tower (9.8 m door) wayOut sends a robot straight out only when
//              its body clears the real doorway; a Bouncer and a Charger put beside the door by a side wall come out
//              through it and stay out, never touching the doorway's corner wall circles;
//            * #231: a Bouncer chasing a player who stands still behind a 12, 16 or 20 m tower for 60 s, 10, 14 or 20 m
//              back, goes round the tower (in at its door at most once, never a hop in), not in and out of the doorway or
//              round a corner;
//            * #236: a hop keeps out of the towers: a Bouncer's spring off player 1's head behind a tower that would come
//              down inside it stops at the wall; and a roaming Bouncer at a door, a Charger overlapping it from outside,
//              is never pushed in by separate();
//            * #236 (A1): a Bouncer at a door that isn't roaming (landing, crouched, stalking) is never pushed or shoved in,
//              and one hopping on the doorstep doesn't stomp player 1 through the doorway;
//            * #236 (Daniel's pick A1): a Bouncer chasing player 1, who stands 3 m inside a 12 or 16 m tower's door, never
//              lands inside and never stomps them in 30 s (its hops stop at the wall);
//            * #236: once player 1 is outside again that Bouncer stomps them; and one on a doorstep facing in, player 1
//              outside (in front, to a side, behind the tower), never freezes there and gets to them; nor does one
//              beside a wall, player 1 on that side of the tower;
//            * #244: a downed Bouncer at a door is never pushed or shoved in, and after it reboots it stays out; a Bouncer
//              whose hops at player 1 inside stop at the wall over Chargers doesn't bounce on their heads in place (5 at
//              most in a chain); and the 10 s door check puts the Bouncer back at the door (keepOut) itself, not by chance;
//            * #259: player 1 driving straight in at a 12, 16 or 20 m tower's door on held keys gets in within 6 s with a
//              Bouncer (downed, up and held still, or up) dead centre on the doorstep, or 0.3 m off it; the Bouncer never inside
//              and never into the doorway's wall circles; and three downed Bouncers across the doorstep (2.2 or 3 m apart):
//              none inside or into a wall circle, the middle one sliding aside without buzzing back and forth (3 reversals at most);
//            * #305: a live Bouncer's misbounce (forced) from 0.6, 2 or 3 m out on a 12, 16 or 20 m tower's door line, along
//              the door face either way, 13 m: never into a wall circle on its way, landing or after, never inside;
//              a live Bouncer's hop at a Charger moved 14 m along the face past the doorway's corner during the hop (2.5 or
//              3 m out, 20 or 28 m/s, either way): the same (bouncerFly's each-tick check); and World.hopWalls direct on a
//              made-up wall circle: overlapping and heading out null, heading further in held at take-off, a graze null,
//              0.01 m in stopped, a clear way in stopped 0.05 m back, one ending short null;
//            * #283 (Daniel's pick B): three or four downed Bouncers side by side 0.6 m out across a 12, 16 or 20 m tower's
//              doorstep (2.2 or 3 m apart), player 1 12 m out driving in on held keys, straight or 25 degrees either side:
//              player 1 inside within 6 s every time; none ever inside or past the door's line, none into a wall circle,
//              none buzzing (3 reversals at most each);
//            * #296 (Daniel's yes, item 5): stop-start driving (the drive key held 0.75 s, let go 0.75 s) at three or four
//              downed Bouncers across a 12 m tower's doorstep, straight in and 25 degrees off: player 1 in within 6 s of the
//              same drive with no one there, sinking at most 0.26 m into a Bouncer, none inside; and six
//              downed Bouncers across a 16 and a 20 m tower's doorstep, 25 degrees off: in within 60 s (the first review:
//              locked solid, still out after 100 s; ~47 s on main); a downed Minion and Knight across a 16 and a 20 m
//              doorstep, 20 and 15 degrees off (1 s on, 0.5 s off): in within 35 and 22 s, at most 0.26 m into the Knight,
//              and four Chargers and Minions across a 20 m one, 35 degrees off: in within 55 s (the second review: still
//              out after 80 s, ~35 s and ~56 s; main ~31, ~18 and ~53 s); and at a 12 m doorstep, two downed Snipers (10
//              and -20 degrees), a Sniper, a Bouncer and a Sniper, and a Charger and a Ninja on a held drive: in no later than
//              main (12.5, 13, 12.5 and 4.95 s; the third review: all still out after 80 s);
//            * #332: stop-start (45 ticks on, 45 off) for 80 s between two downed Snipers wedged at a 12 m doorway's
//              corners (3 or 3.8 m either side, 25 degrees either way), a crowd it can't get past: it doesn't rock (at most
//              12 turns round, none in the last 40 s, a swing under 0.005 m; main turned ~80 times); and the squeeze's reach:
//              0.2 m into a downed Sniper pinned at the corner, it is pushed back with a test wall circle 100 or 70 degrees
//              round, or 150 degrees round but 0.1 to 1.4 m clear, and held only with one 150 degrees round touching;
//            * #222: the Copier's saucer never passes through a tower, coming in over one to a player behind it or to a
//              player inside it (in, scan, print and out); dropSpot's fallback, every spot round the player blocked and a
//              tower right ahead, is outside every tower;
//            * #233: dropSpot's last fallback, every try round the player failed and the player inside a 12 m tower off its
//              door's line, is outside every tower; and so it is, 4 m clear, for a player inside any loaded tower;
//            * #296: with a test rock out from each corner of a 12, 16 or 20 m tower's doorway, the #283 (B) doorstep
//              crowds (three or four Bouncers; at 12 m four only with the rock further out) never pushed into it and player
//              1 in within 6 s; (Daniel's pick C) no rock or prop within 8 m of any doorway over 30 city visits (chunks
//              loaded either way round), the four-Bouncer test rock spots refused, nothing else in the world moved; (Daniel's
//              pick) a downed Knight or Charger squeezed between a rock and a corner circle ends out of the wall circle; a
//              Copier clone
//              coming down onto a downed robot by a 16 m tower's back wall (a second robot behind that one) never left in a
//              wall circle or the tower;
//            * the storage keys the same, nothing new in the record;
//            * #283 (on a fresh page, after the saves check): a downed Charger, Copier clone, Knight, Satellite or drone 0.6 m
//              out on a 12, 16 or 20 m tower's doorstep (dead centre and 1.5 m off; #306: a Satellite 3, 3.5 and 4 m off
//              too), player 1 driving straight in on held keys: never inside, never into a wall circle (0.01 m slack);
//            * #245 (on a fresh page, after the saves check): a fixed Bouncer or Charger in its squad slot, its leader in
//              front of a 12 or 16 m tower's door, gets back to its slot within 15 s, never standing in the tower for 2 s,
//              when the leader is moved to 14 m past the far wall, and when the leader walks twice round the tower first;
//            * #245: a fixed Charger or Bouncer in slot 0, player 1 4, 5 or 6 m out from a 16 m tower's side wall facing
//              away (its slot in the tower), starting 13 m along the wall, goes idle within 6 s, flips its throttle between
//              forward and back at most 4 times in 20 s, and ends idle outside the tower;
//            * #245: a fixed Bouncer or Charger (slot 0 or 1) inside a 16 or 20 m tower, player 1 standing 3-5 m outside it
//              facing away (placed 2.5 m inside a side wall, or left inside as player 1 walks out of the door and stops on
//              its line), is out of the tower (the doorstep counts) within 12 s, then idle and out, at most 4 throttle flips.
//            * #262: a fixed Charger or Bouncer (slots 0, 1 and 2) following player 1 in through a 16 m tower's door (player 1
//              stopping just inside it, in the middle or in either back corner) settles for good within 15 s inside the tower
//              or in front of its door, 14 m from player 1 at most, turning hard back and forth at most 6 times in 25 s.
//            * #262 (#284's review): a full squad (Charger, Bouncer, Sniper in slots 0-2) following player 1 into a 16 or 20 m
//              tower (from in front, at an angle or along its front wall; player 1 stopping just inside the door, in a back
//              corner or at the back wall): each mate settles for good within 15 s, inside 14 m from player 1 at most or at
//              a clear spot in front of the door, turning hard back and forth at most 6 times, throttle flips at most 4.
//            * #270: player 1 walking out of a tower's door and stopping (a fixed Charger, 16 and 20 m, 2 m out facing away,
//              right or left; a fixed Bouncer in slot 0, 16 m 5 m out facing right, 20 m 2 m out facing the tower; a Bouncer
//              in slot 0 and a Charger in slot 1, facing the tower, 16 m 2 m out and 20 m 2, 5 and 8 m out; and, one after
//              the other on the same pair, 16 m at the door facing away, then facing the tower): each mate settles within
//              12 s and stays settled, throttle flips at most 4 in 20 s; once player 1 walks on 12 m, back in its slot
//              within 10 s. Out in the open (no tower within 45 m; decision (a): settling anywhere in the world), squads
//              (Bouncer, Charger, Sniper; Charger, Bouncer, Sniper; Bouncer, Charger, Ninja; a lone Charger; a lone Bouncer)
//              in their slots, player 1 turning on the spot by 0.5 to 3 rad either way: each mate idle after 15 s, no
//              throttle flip in the last 7; once player 1 walks on 2 m (or, for a mate parked off its slot, turns on
//              0.6 rad), back in its slot within 20 s.
//            * #304: player 1 standing 0 or 3 m out from a 12 or 20 m tower's door facing it (a lone Ninja in slot 0 or 1; a
//              Ninja, Charger and Bouncer), then turning round and walking out, stopping 4, 8 and 11 m out (15 s each); and
//              (PR #309's reviews) 0, 3 or 6 m out and 2 to 6 m across from a 12, 16 or 20 m tower's door (a lone Charger in
//              slot 1; the same squad), stopping 2, 4 and 8 m from where it turned: once player 1 has walked 1.5 m since
//              turning, no mate is held more than 6 m off its slot, and at each stop more than 1.5 m from where it turned
//              none rocks (no throttle flip in the stop's last 7 s) and every mate is idle (in its slot or settled) within
//              10 s and stays so to the end of the stop. #317: the same at a 20 m tower 4 m across and a 16 m one 2 m
//              across from the door's line, player 1 turning at the door, with 45 s stops; and at a 16 m one 4 m across,
//              player 1 turning 3 and 6 m out. PR #334's review: 4.5 m out and 3 m across from a 12 m one (15 and 45 s
//              stops) and 1 m across from a 20 m one, stopping 6.5, 8.5 and 12.5 m out.
//   touch  - at 844 x 390 with touch: a world run, player 1 inside a tower: at most 4 touch buttons, no sideways scroll.
//
// Usage (#332: in parts, each its own process, Chrome and 9 min cap; run them one by one, --part 1 to --part 9):
//   node scripts/rb-world-city.mjs --part N            # ./robot-battle.html: part N (1-8 the logic run, 9 the touch run)
//   node scripts/rb-world-city.mjs                     # every part, one after the other, each as its own process
//   node scripts/rb-world-city.mjs --logic             # parts 1-8 only
//   node scripts/rb-world-city.mjs path/or/url.html --part N --json
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every part passes with no page errors; 1 on a failed check; 2 if a part could not finish.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
let target = null, json = false, logicOnly = false, part = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true;
  else if (args[i] === '--logic') logicOnly = true;
  else if (args[i] === '--part') part = +args[++i];
  else target = args[i];
}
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
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-world-city-'));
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
const children = new Set();   // (runAll's part processes)
process.on('exit', () => { killSync(shared); for (const c of children) try { c.kill('SIGKILL'); } catch {} });
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { for (const c of children) try { c.kill(sig); } catch {} kill(shared).finally(() => process.exit(code)); });
// (#332) Each part's own cap. Whole, the logic run had 30 min (about 11 at low load once #270's open-ground block went
// in, ~22 on a busy laptop by #296, and 1798 s, then over the cap, by #320). Split, the longest part took under 4 min
// (part 8 230 s, part 7 225 s, part 1 187 s, the rest about a minute or less, at a load of 8 to 17): the one long page
// had slowed itself down, its sections taking 5 to 10 times as long late in it as on a page of their own. 9 min leaves
// room for a busier laptop and still ends, with Chrome closed and a message, inside the 10 min a foreground test command
// is given
const PART_TIMEOUT_MS = 9 * 60 * 1000;
if (part) setTimeout(() => { console.error(`hard timeout: part ${part} over ${PART_TIMEOUT_MS / 60000} min; closing Chrome`); kill(shared).finally(() => process.exit(124)); }, PART_TIMEOUT_MS).unref();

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
  const R = window.__rb, G = R.Game, W = R.World, WI = R.WORLD.inside, C = R.WORLD.chunk;
  const reload = () => { W.sweep(); for (const k of [...W.chunks.keys()]) W.unload(k); W.update(true); W.sweep(); };
  const keys = () => Object.keys(localStorage).sort();
  const rec = () => JSON.parse(localStorage.getItem('robotbattle.facts.tester') || 'null');
  const m0 = () => G.humans[0].mech;
  // a city chunk's middle, out in rings of chunks from the start (skip: pass over that many)
  const findCity = (skip = 0) => { for (let rr = 0; rr < 40; rr++) for (let cx = -rr; cx <= rr; cx++) for (let cz = -rr; cz <= rr; cz++) {
    if (Math.max(Math.abs(cx), Math.abs(cz)) !== rr) continue; const x = (cx + 0.5) * C, z = (cz + 0.5) * C;
    if (W.place(x, z) !== 'city' || W.place(x - C / 4, z - C / 4) !== 'city' || W.place(x + C / 4, z + C / 4) !== 'city') continue; if (skip-- > 0) continue; return { x, z }; } return null; };
  // go to the city, its chunks loaded; the world's robots near cleared (so none pushes or shoots the mech in a drive test)
  const goCity = (skip = 0) => { const c = findCity(skip); if (!c) return null; R.worldGo(c.x, c.z); reload(); return c; };
  const calm = () => { for (const r of G.robots) if (r.wkey && r.state === 'glitched') { r.pos.x += 5000; } };
  const tw = (key) => R.worldTowers().find((t) => t.key === key);
  const real = (key) => [...W.chunks.values()].flatMap((ch) => ch.towers).find((t) => t.key === key);
  // player 1 at (x, z) facing along (fx, fz) (forward is (-sin, -cos) of the heading)
  const pose = (x, z, fx, fz) => { R.teleport(0, x, z); const m = m0(), hd = Math.atan2(-fx, -fz); m.legHeading = hd; m.torsoYaw = hd; m.speed = 0; m.turnVel = 0; };
  // #228: player 1 up and whole before a drive-in. A drive is 600 ticks (10 s), and a mech an earlier check left powered
  // down sits out PLAYER.downTime (8 s) with its controls dead, so it never got in (tower 5,4:t10,8, inTicks 0). Rebooted
  // through the game's own path (its down clock run out, one step), then mended to full; returns how it was before
  const ready = () => { const m = m0(), pre = { state: m.state, hp: Math.round(m.health), downT: +(m.downT || 0).toFixed(2) };
    if (m.state === 'down') { m.downT = 0; R.step(1); }
    for (const a in m.damage) m.damage[a] = 0; m.health = m.maxHealth; m.hop = null; m.push.set(0, 0, 0); return pre; };
  // where p is in tower t's frame: a across its door, b out towards it
  const loc = (t, x, z) => ({ a: (x - t.x) * -t.door.nz + (z - t.z) * t.door.nx, b: (x - t.x) * t.door.nx + (z - t.z) * t.door.nz });
`;

// #259: how far body q is clear of tower t's wall circles (negative: into one)
const WALLGAP = String.raw`const wallGap = (t, q) => { let g = Infinity; for (const o of R.obstacles) if (o.wall && Math.abs(o.x - t.x) <= t.w / 2 + 3 && Math.abs(o.z - t.z) <= t.w / 2 + 3) g = Math.min(g, Math.hypot(o.x - q.pos.x, o.z - q.pos.z) - o.r - q.spec.radius); return g; };`;

// #236: Bouncer helpers in the page (moved here from runLogic in #332: the #236 and #208 blocks are in different parts)
const FZ = String.raw`const others = (q, t) => { for (const o of G.robots) if (o !== q && o.state === 'glitched' && Math.abs(o.pos.x - t.x) < 2000) { o.air = null; o.pos.x += 5000; } };
  const bounce = (p, fx, fz) => { const s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
    q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-fx, -fz); q.ai.mode = 'stalk'; q.ai.t = 0.6; q.ai.alert = 0; return q; };
  const watch = (q, t, me, n, stop) => { let inside = 0, still = 0, worst = 0, ax = q.pos.x, az = q.pos.z, hitAt = null, near = Infinity; const st0 = q.stomps || 0;
    for (let k = 0; k < n; k++) { pose(me.x, me.z, -t.door.nx, -t.door.nz); R.step(1); others(q, t); const m = m0(); m.health = m.maxHealth || 100;
      if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) inside++;
      if (q.air || Math.hypot(q.pos.x - ax, q.pos.z - az) > 0.5) { ax = q.pos.x; az = q.pos.z; still = 0; } else worst = Math.max(worst, ++still);
      near = Math.min(near, Math.hypot(q.pos.x - me.x, q.pos.z - me.z));
      if (hitAt == null && (q.stomps || 0) > st0) hitAt = +((k + 1) / 60).toFixed(1); if (stop && hitAt != null) break; }
    return { inside, still: +(worst / 60).toFixed(1), hitAt, near: +near.toFixed(1), mode: q.ai.mode, end: [loc(t, q.pos.x, q.pos.z).a.toFixed(1), loc(t, q.pos.x, q.pos.z).b.toFixed(1)].join(',') }; };`;
// #245: fixing a squadmate in the page (moved here from runLogic in #332: used across parts)
const SOLVE = String.raw`
  const st = (id) => R.state().robots.find((q) => q.id === id);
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
  };`;

// #231 (below, in runLogic's parts): one run per [tower size, metres behind its back wall] (#332: its seven runs are
// split across two parts)
// #332: every other robot is moved off each 5 ticks (as the #236 chase-in does), not only the world's: calm() leaves a
// Copier's clone (no world key), and in a part on its own page the Copier had dropped one by player 1 that knocked them
// 2 to 5 m in the minute (moved over 0.5), on both of part 5's rows; in the one long page it happened to be elsewhere
async function check231(C, ok, runs) {
  let r;
  for (const [W0, back] of runs) {
    r = await C.ev(String.raw`(() => { ${H} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 231; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz;
        const at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(-(h + ${back})), start = at(h + 8);
        pose(me.x, me.z, nx, nz); R.step(2); const p0 = { x: m0().pos.x, z: m0().pos.z };
        const s = R.spawn('bouncer', start.x + 30, start.z + 30), q = G.robots.find((o) => o.id === s.id);
        q.pos.x = start.x; q.pos.z = start.z; q.pos.y = R.World.h(start.x, start.z); q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.mode = 'stalk'; q.ai.t = 0.6; q.ai.alert = 0;
        const clear = () => { for (const o of G.robots) if (o !== q && o.state === 'glitched' && Math.abs(o.pos.x - t.x) < 2000) { o.air = null; o.pos.x += 5000; } }; clear();
        const st0 = q.stomps || 0; let entries = 0, hopIns = 0, insideN = 0, wasIn = false, wasAir = false, engagedT = 0, roundAt = null, maxIn = -Infinity, moved = 0, closest = Infinity;
        for (let k = 0; k < 720; k++) { R.step(5); calm(); clear(); const m = m0(); m.health = m.maxHealth || 100; moved = Math.max(moved, Math.hypot(m.pos.x - p0.x, m.pos.z - p0.z));
          if (q.ai.mode !== 'roam') engagedT++;
          const inT = W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key; if (inT) { insideN++; maxIn = Math.max(maxIn, h - loc(t, q.pos.x, q.pos.z).b); if (!wasIn) { if (wasAir || q.air) hopIns++; else entries++; } } wasIn = inT; wasAir = !!q.air;
          const lp = loc(t, q.pos.x, q.pos.z); closest = Math.min(closest, Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z));
          if (roundAt == null && !inT && (lp.b < -h || (q.stomps || 0) > st0)) roundAt = +((k + 1) * 5 / 60).toFixed(1); }
        const e = loc(t, q.pos.x, q.pos.z), res = { key: P.key, w: t.w, D: t.door.width, entries, hopIns, insideN, engagedT, roundAt, stomps: (q.stomps || 0) - st0, maxIn: +maxIn.toFixed(2), closest: +closest.toFixed(1), moved: +moved.toFixed(2), mode: q.ai.mode, end: { a: +e.a.toFixed(1), b: +e.b.toFixed(1) }, loaded: !!real(P.key) };
        q.air = null; q.pos.x += 5000; return res;
      } finally { Math.random = rnd; } })()`);
    ok(`#231: a Bouncer chasing player 1, who stands still ${back} m behind a ${W0} m tower (${r.D} m door) for 60 s, goes round it, not in and out of the doorway (${r.entries} times in at the door, ${r.hopIns} hops in, ${r.insideN} of 720 samples inside; round at ${r.roundAt} s, ${r.stomps} stomps)`, !r.none && r.w === W0 && r.loaded && r.engagedT > 0 && r.moved < 0.5 && r.entries <= 1 && r.hopIns === 0 && r.roundAt != null, r);
  }
}

async function runLogic(C, part) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'logic: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  await C.open(1280, 800, false);
  if (!(await C.ev(`typeof window.__rb.worldTowers === 'function'`))) { ok('__rb.worldTowers exists', false, 'missing'); return out; }
  await part(C, ok);
  return out;
}

// #332: a part that starts partway through what was one shared page starts its own: a fresh page, a world run started,
// player 1 in the first city with its chunks loaded (as the world-run block below), the storage keys and the record
// noted for that part's saves check
async function fresh(C) {
  await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
  const c = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); window.__k0 = keys(); window.__r0 = Object.keys(rec() || {}).sort();
    const c = goCity(); if (!c) return null; R.step(2); return c; })()`);
  if (!c) throw new Error('no city found for a fresh page');
}
// the storage keys the same as when the page started, nothing new in the record (the shared page's last check; #332:
// at the end of each part that starts one)
async function saves(C, ok) {
  const r = await C.ev(String.raw`(() => { ${H} return { k0: window.__k0, k1: keys(), r0: window.__r0, r1: Object.keys(rec() || {}).sort() }; })()`);
  ok('the storage keys the same, nothing new in the record', JSON.stringify(r.k0) === JSON.stringify(r.k1) && r.r0.every((k) => r.r1.includes(k)) && r.r1.every((k) => r.r0.includes(k) || !/tower|people|inside|city/i.test(k)), r);
}

async function logic1(C, ok) {
  // ---- waves, untouched
  let r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.start(0); R.manual(true); R.step(30); const s = W.status();
    return { wave: G.wave, world: G.world, chunks: s.chunks, towers: s.towers, people: s.people, inTower: s.inTower, robots: G.robots.length }; })()`);
  ok('waves: no tower and no person in a waves run', r.wave === 1 && !r.world && r.chunks === 0 && r.towers === 0 && r.people === 0 && r.inTower === null && r.robots > 0, r);

  // ---- a world run, in a city (a fresh page, as a run starts)
  await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
  r = await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); window.__k0 = keys(); window.__r0 = Object.keys(rec() || {}).sort();
    const c = goCity(); if (!c) return { none: true }; R.step(2);
    const all = R.worldTowers(), bad = [];
    for (const t of all) {
      const D = t.door.width, h = t.w / 2, m = h - WI.edge + 1e-3, P = t.people;
      const n = P.length >= WI.people[0] && P.length <= WI.people[1];
      const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => x === t.door.nx && z === t.door.nz) && Math.abs(Math.abs(t.door.x - t.x) + Math.abs(t.door.z - t.z) - h) < 1e-3;
      const homes = P.map((q) => loc(t, q.home.x, q.home.z));
      const off = homes.every((p) => Math.abs(p.a) <= m && Math.abs(p.b) <= m), lane = homes.every((p) => !(Math.abs(p.a) < D / 2 && p.b > -(h - WI.edge) * 0.3));
      const apart = homes.every((p, i) => homes.every((q, j) => i === j || Math.hypot(p.a - q.a, p.b - q.b) >= 0.99));
      // the doorway open: no wall circle across it (a mech's whole width gets through), the walls whole elsewhere
      const T = real(t.key), obs = W.chunks.get(T.ch.key).obs.filter((o) => Math.abs(o.x - t.x) <= h + 0.01 && Math.abs(o.z - t.z) <= h + 0.01);
      const inGap = obs.filter((o) => { const p = loc(t, o.x, o.z); return p.b > h - 0.01 && Math.abs(p.a) - o.r < D / 2 - 0.01; });
      if (!n || !side || !off || !lane || !apart || inGap.length || !obs.length) bad.push({ key: t.key, n: P.length, side, off, lane, apart, inGap: inGap.length, walls: obs.length });
    }
    const s = W.status();
    return { c, n: all.length, bad: bad.slice(0, 4), people: s.people, sum: all.reduce((k, t) => k + t.people.length, 0), place: s.place, robotsHavePeople: G.robots.some((q) => q.person || q.g?.userData?.person) }; })()`);
  ok(`a city (${r.place}): ${r.n} towers loaded, each with a door on one of its faces and ${WI_PEOPLE()} people inside (${r.sum} in all)`, !r.none && r.n >= 3 && r.bad.length === 0 && r.people === r.sum, r);
  ok('the doorways open (no wall across a door, the walls there everywhere else)', !r.none && r.bad.every((b) => !b.inGap && b.walls), r);

  // the same doors and people after the chunks go and come back
  r = await C.ev(String.raw`(() => { ${H} const sig = () => R.worldTowers().map((t) => [t.key, t.side, t.people.map((q) => [q.home.x, q.home.z])]).sort((a, b) => a[0] < b[0] ? -1 : 1);
    const a = JSON.stringify(sig()); const p = m0().pos, px = p.x, pz = p.z; R.worldGo(px + 3000, pz); W.sweep(); R.worldGo(px, pz); reload(); const b = JSON.stringify(sig());
    return { same: a === b, n: sig().length }; })()`);
  ok(`the same doors and the same people after the chunks go and come back (${r.n} towers)`, r.same && r.n > 0, r);

  // ---- drive in through the door (held keys), turn round inside, drive back out
  r = await C.ev(String.raw`(() => { ${H} calm();
    const t0 = R.worldTowers().find((t) => t.w === 12) || R.worldTowers()[0], key = t0.key, d = t0.door, h = t0.w / 2, m = m0();
    const pre = ready(); pose(d.x + d.nx * 12, d.z + d.nz * 12, -d.nx, -d.nz); R.step(2);
    let inAt = -1, deep = -1e9, i;
    R.hold('KeyW', true);
    for (i = 0; i < 900 && inAt < 0; i++) { R.step(1); calm(); const p = loc(t0, m.pos.x, m.pos.z); deep = Math.max(deep, h - Math.max(Math.abs(p.a), Math.abs(p.b))); if (W.inTower(m.pos.x, m.pos.z, 2.5) && W.inTower(m.pos.x, m.pos.z, 2.5).key === key && p.b < h - 4) inAt = i; }
    R.step(20); R.hold('KeyW', false); R.step(30);
    const p1 = loc(t0, m.pos.x, m.pos.z), inside = W.status().inTower === key;
    R.render(); R.render(); const s1 = tw(key);
    // turn round: ◀ held until it faces the door
    const facing = () => -Math.sin(m.legHeading) * d.nx + -Math.cos(m.legHeading) * d.nz;
    R.hold('KeyA', true); let turned = -1; for (let k = 0; k < 900 && turned < 0; k++) { R.step(1); calm(); if (facing() > 0.97) turned = k; } R.hold('KeyA', false);
    const p2 = loc(t0, m.pos.x, m.pos.z);
    // drive out
    R.hold('KeyW', true); let outAt = -1, cross = null;
    for (let k = 0; k < 900 && outAt < 0; k++) { R.step(1); calm(); const p = loc(t0, m.pos.x, m.pos.z); if (cross == null && p.b > h) cross = p.a; if (p.b > h + 8) outAt = k; }
    R.hold('KeyW', false); R.step(30);
    // well away, facing the tower (the camera behind): solid again, its insides and people put away
    pose(d.x + d.nx * 18, d.z + d.nz * 18, -d.nx, -d.nz); R.step(5); for (let k = 0; k < 4; k++) R.render(); const s2 = tw(key);
    window.__key = key;
    return { key, w: t0.w, pre, inAt, deep, p1, inside, s1: { inside: s1.inside, ghost: s1.ghost, innerShown: s1.innerShown, panelShown: s1.panelShown, shown: s1.people.map((q) => q.shown) }, turned, p2, outAt, cross,
      s2: { inside: s2.inside, ghost: s2.ghost, innerShown: s2.innerShown, panelShown: s2.panelShown, shown: s2.people.map((q) => q.shown) }, rule: W.inTower(m.pos.x, m.pos.z, -WI.ghost)?.key === key }; })()`);
  ok(`a mech drives in through the door of a ${r.w} m tower with the drive key held (in after ${r.inAt} ticks)`, r.inAt >= 0 && r.inside && r.p1.b < r.w / 2 - 3, r);
  ok('inside, the tower goes see-through: its floor, lamps and lift show, the door panel is put away, its people show', r.s1.inside && r.s1.ghost && r.s1.innerShown && !r.s1.panelShown && r.s1.shown.length && r.s1.shown.every(Boolean), r.s1);
  ok(`it turns round inside (${r.turned} ticks) and drives back out through the door (across it ${r.cross?.toFixed?.(2)} m off its middle)`, r.turned >= 0 && r.outAt >= 0 && r.cross != null && Math.abs(r.cross) < 3.5 && Math.abs(r.p2.a) < r.w / 2 && Math.abs(r.p2.b) < r.w / 2, r);
  ok('out and away: the tower solid again, its insides and people put away, the door panel back', !r.s2.inside && !r.s2.ghost && !r.s2.innerShown && r.s2.panelShown && r.s2.shown.every((v) => !v) && !r.rule, r.s2);

  // ---- a wall with no door: driving at it never gets in (each of the other three faces)
  r = await C.ev(String.raw`(() => { ${H} calm(); const t = tw(window.__key), h = t.w / 2, m = m0(), res = [];
    for (const [fx, fz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (fx === t.door.nx && fz === t.door.nz) continue;
      pose(t.x + fx * (h + 8), t.z + fz * (h + 8), -fx, -fz); R.step(2);
      let closest = 1e9, got = false; R.hold('KeyW', true);
      for (let k = 0; k < 360; k++) { R.step(1); calm(); const dd = (m.pos.x - t.x) * fx + (m.pos.z - t.z) * fz; closest = Math.min(closest, dd - h); if (W.inTower(m.pos.x, m.pos.z, 0)) got = true; }
      R.hold('KeyW', false); R.step(10); res.push({ f: [fx, fz], closest: +closest.toFixed(2), got });
    }
    return { res, w: t.w }; })()`);
  ok(`driving at each wall with no door never gets in (held ${r.res.length} x 6 s; closest ${Math.min(...r.res.map((q) => q.closest))} m off the face)`, r.res.length === 3 && r.res.every((q) => !q.got && q.closest > 1.5), r);

  // ---- the people: wave at a mech near, step out of its way, walk home after; not robots
  r = await C.ev(String.raw`(() => { ${H} calm(); const t = tw(window.__key), m = m0(), n0 = G.robots.length;
    const tr = real(window.__key);
    // stood just inside the door, facing in
    pose(t.x + t.door.nx * (t.w / 2 - 2.6), t.z + t.door.nz * (t.w / 2 - 2.6), -t.door.nx, -t.door.nz); R.step(90);
    const s = tw(t.key), mp = m.pos;
    const ppl = s.people.map((q) => ({ d: Math.hypot(q.x - mp.x, q.z - mp.z), wave: q.wave, off: Math.abs(Math.atan2(Math.sin(Math.atan2(mp.x - q.x, mp.z - q.z) - q.face), Math.cos(Math.atan2(mp.x - q.x, mp.z - q.z) - q.face))) }));
    const arm = tr.people.map((q) => +q.armR.rotation.z.toFixed(2));
    // not robots: never in the robots, props or obstacles; nothing the aim can lock onto
    const notRobot = tr.people.every((q) => !G.robots.includes(q) && !G.robots.some((b) => b.mesh === q.g || b.group === q.g)) && !R.Props.list.some((p) => tr.people.some((q) => p.mesh === q.g || p.g === q.g))
      && !W.chunks.get(tr.ch.key).obs.some((o) => tr.people.some((q) => Math.hypot(o.x - q.x, o.z - q.z) < 0.01 && o.r < 1));
    // stand on one: it steps out of the way; go: it walks home
    const q = tr.people[0]; pose(q.home.x, q.home.z, -t.door.nx, -t.door.nz); R.step(10);
    const pushed = Math.hypot(q.x - m.pos.x, q.z - m.pos.z), inWalls = Math.abs(q.x - t.x) < t.w / 2 && Math.abs(q.z - t.z) < t.w / 2;
    pose(t.door.x + t.door.nx * 30, t.door.z + t.door.nz * 30, -t.door.nx, -t.door.nz); R.step(900);
    const home = Math.hypot(q.x - q.home.x, q.z - q.home.z), waveAway = tr.people.map((p) => +p.wave.toFixed(2));
    return { ppl, arm, notRobot, pushed: +pushed.toFixed(2), inWalls, home: +home.toFixed(3), waveAway, rob: G.robots.length - n0, mr: R.MECH?.radius ?? 2.3 }; })()`);
  const nearP = r.ppl.filter((q) => q.d < 11), farP = r.ppl.filter((q) => q.d > 12.5);
  ok(`a mech near: the people within ${12} m (${nearP.length}) turn to face it and wave (the right arm up), the others don't`, nearP.length >= 1 && nearP.every((q) => q.wave > 0.95 && q.off < 0.2) && farP.every((q) => q.wave === 0) && r.arm.some((a) => a > 1.8), r);
  ok('the people are not robots: never in the robots, props or obstacles', r.notRobot, r);
  ok(`a mech on a person's spot: they step out of its way (${r.pushed} m off its middle), staying inside the walls`, r.pushed >= 2.3 + 0.7 && r.inWalls, r);
  ok(`the mech gone: they walk back home (${r.home} m off) and stop waving`, r.home < 0.05 && r.waveAway.every((v) => v === 0), r);

  // ---- robots leave them alone: no world robot starts or roams inside a tower; no hidden part (nor repair kit, #191) in one
  r = await C.ev(String.raw`(() => { ${H} const res = { starts: [], roams: 0, roamBad: [], parts: [], kits: [], kitsSeen: 0 };
    for (let k = 0; k < 4; k++) { if (!goCity(k)) break; R.step(2);
      for (const q of G.robots) if (q.wkey && W.inTower(q.pos.x, q.pos.z, -1)) res.starts.push({ id: q.id, type: q.type, x: q.pos.x, z: q.pos.z });
      for (const p of W.status().parts) if (W.inTower(p.x, p.z, 0)) res.parts.push(p);
      for (const q of W.status().kits) { res.kitsSeen++; if (W.inTower(q.x, q.z, 0)) res.kits.push(q); }
      for (const t of R.worldTowers(6)) for (let j = 0; j < 60; j++) { const s = W.roamSpot({ x: t.door.x + t.door.nx * 3, z: t.door.z + t.door.nz * 3 }); res.roams++; if (W.inTower(s.x, s.z, 0)) res.roamBad.push(s); }
    }
    // and in play: a minute of roaming in a city, no robot ends up inside one
    goCity(); for (const q of G.robots) if (q.wkey) q.pos.y = q.pos.y; R.teleport(0, m0().pos.x, m0().pos.z);
    let inside = 0; for (let k = 0; k < 12; k++) { R.step(300); for (const q of G.robots) if (q.wkey && q.state === 'glitched' && !q.target && W.inTower(q.pos.x, q.pos.z, 0)) inside++; G.humans[0].mech.health = G.humans[0].mech.maxHealth || 100; }
    res.inPlay = inside; res.roamBad = res.roamBad.slice(0, 3); return res; })()`);
  ok(`no world robot starts inside a tower, and none roams to a spot in one (${r.roams} roam spots picked next to doors)`, r.starts.length === 0 && r.roamBad.length === 0 && r.roams > 0, r);
  ok('no hidden part is put inside a tower', r.parts.length === 0, r);
  ok(`no repair kit (#191) is put inside a tower (${r.kitsSeen} kits looked at in the cities)`, r.kitsSeen > 0 && r.kits.length === 0, { kits: r.kits.slice(0, 3), kitsSeen: r.kitsSeen });
  ok('a minute of play in the city: no roaming robot inside a tower', r.inPlay === 0, r);

  // ---- #217: a roaming robot doesn't wander in through a door, and one inside comes back out. Placed, not left to chance:
  // the nearest tower, player 1 60 m behind it (past every robot's notice, its chunk still loaded), the other robots
  // cleared; a Bouncer (the one seen stuck) and a Charger each roaming with its waypoint straight through the tower from
  // just outside its door (20 s: never inside), then each put by the back wall heading for a spot behind it (out within 30 s
  // and staying out)
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0], half = t.w / 2, nx = t.door.nx, nz = t.door.nz;
    const at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), behind = at(-(half + 8)), me = at(-(half + 60));
    pose(me.x, me.z, nx, nz); R.step(2); const p0 = { x: m0().pos.x, z: m0().pos.z };
    const res = { key: t.key, walk: [], out: [] };
    // (held each step: world robots from chunks that load after the pose cleared again, and player 1's health kept full,
    // as a robot that comes out may go for it and leave it too battered for the drive-in checks after; how far player 1
    // has moved is reported, and a walk-in robot that came for player 1 fails as that, not as a robot stepping in)
    const hold = () => { calm(); m0().health = m0().maxHealth || 100; return Math.hypot(m0().pos.x - p0.x, m0().pos.z - p0.z); };
    const put = (type, p) => { const s = R.spawn(type, p.x + 30, p.z + 30); const q = G.robots.find((o) => o.id === s.id); q.pos.x = p.x; q.pos.z = p.z; q.ai.mode = 'roam'; q.ai.alert = 0; q.ai.wp = { ...behind }; q.ai.wpT = 1e9; q.home = { ...behind }; return q; };
    const away = (q) => { q.pos.x += 5000; };
    for (const type of ['bouncer', 'charger']) {
      let q = put(type, at(half + 3)), inside = 0, minB = Infinity, moved = 0, engagedT = 0;
      for (let k = 0; k < 240; k++) { R.step(5); moved = Math.max(moved, hold()); if (q.ai.mode !== 'roam') engagedT++; if (W.inTower(q.pos.x, q.pos.z, 0)) inside++; minB = Math.min(minB, (q.pos.x - t.x) * nx + (q.pos.z - t.z) * nz); }
      res.walk.push({ type, inside, minB: +minB.toFixed(2), mode: q.ai.mode, engagedT, moved: +moved.toFixed(2), loaded: !!real(t.key) }); away(q);
      q = put(type, at(-(half - 3)));
      let outAt = null, back = 0;
      for (let k = 0; k < 420; k++) { R.step(5); hold(); const inT = !!W.inTower(q.pos.x, q.pos.z, 0); if (!inT && outAt == null) outAt = +((k + 1) * 5 / 60).toFixed(1); else if (inT && outAt != null) back++; }
      res.out.push({ type, outAt, back, mode: q.ai.mode, loaded: !!real(t.key) }); away(q);
    }
    return res; })()`);
  ok(`#217: a roaming Bouncer and Charger aimed straight through a tower from its door never step inside it (${r.walk.map((w) => w.type + ' ' + w.inside + ' samples in').join(', ')})`, r.walk.length === 2 && r.walk.every((w) => w.inside === 0 && w.mode === 'roam' && w.engagedT === 0 && w.loaded), r);
  ok(`#217: a roaming Bouncer and Charger put inside a tower come out of its door (${r.out.map((w) => w.type + ' at ' + w.outAt + ' s').join(', ')}) and stay out`, r.out.length === 2 && r.out.every((w) => w.outAt != null && w.outAt <= 30 && w.back === 0 && w.loaded), r);

  // ---- #236 (Daniel's pick A): a hop keeps out of the towers. The way #238's trace saw a Bouncer get in: it stomped player 1
  // behind a tower and the 9 m spring off their head carried it over the back wall and down inside (hops had no wall
  // checks). Forced here through the game's own path: player 1 4 m out from the back wall of a 12 m tower, a glitched
  // Bouncer 10 m further out on the same line, crouched to hop; Math.random held at 0.5 for the run, so its hop lands on
  // player 1's head (no wild bounce) and the spring goes straight on, 9 m, which is past the back wall (on main it comes
  // down 5 m inside). It must stop at the wall or land outside: never a sample inside the tower, stepped one tick at a time
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const ts = R.worldTowers(), t = ts.find((q) => q.w === 12) || ts[0]; if (!t) return { none: true };
    const half = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(-(half + 4)), start = at(-(half + 14));
    const rnd = Math.random; Math.random = () => 0.5;
    try {
      pose(me.x, me.z, nx, nz); R.step(2); const p0 = { x: m0().pos.x, z: m0().pos.z };
      const s = R.spawn('bouncer', start.x + 30, start.z + 30), q = G.robots.find((o) => o.id === s.id);
      q.pos.x = start.x; q.pos.z = start.z; q.pos.y = W.h(start.x, start.z); q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.mode = 'crouch'; q.ai.t = 0.01; q.ai.alert = 0;
      const st0 = q.stomps || 0; let inside = 0, landB = null, wasAir = false, lands = [], moved = 0, hops = 0;
      for (let k = 0; k < 240; k++) { R.step(1); calm(); const m = m0(); m.health = m.maxHealth || 100; moved = Math.max(moved, Math.hypot(m.pos.x - p0.x, m.pos.z - p0.z));
        if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) inside++;
        if (q.air && !wasAir) hops++;
        if (wasAir && !q.air) lands.push(+loc(t, q.pos.x, q.pos.z).b.toFixed(2));
        wasAir = !!q.air; }
      const res = { key: t.key, w: t.w, stomps: (q.stomps || 0) - st0, hopsUp: hops, inside, lands, stops: q.hopStops || 0, moved: +moved.toFixed(2), loaded: !!real(t.key), wallOut: +(half + R.WORLD.inside.wallR).toFixed(2) };
      q.air = null; q.pos.x += 5000; return res;   // (#236: mid-hop, bouncerFly would put it back)
    } finally { Math.random = rnd; } })()`);
  ok(`#236: a Bouncer's spring off player 1's head, 4 m behind a ${r.w} m tower, that would come down inside it stops at the wall or lands outside (${r.stomps} stomps, ${r.hopsUp} times up, ${r.inside} ticks inside; landed at b ${(r.lands || []).join(', ')}, the back wall at -${r.w / 2})`, !r.none && r.loaded && r.stomps >= 1 && r.inside === 0 && r.lands.length >= 1 && r.lands.every((b) => b < -r.w / 2), r);

  // ---- #236: and nothing pushes a roaming robot in. The walk-in flake's way in, traced: a roaming Bouncer at a tower's door
  // with a glitched Charger (a spawned one, which calm() leaves) right by it; separate() pushed the Bouncer through the door,
  // after keepOut had looked at its step, and it was inside (roam, never engaged). Forced: player 1 60 m behind the tower,
  // a roaming Bouncer 0.6 m out from the door on its middle line and a roaming Charger 1 m further out, overlapping it by
  // 2.4 m, so separate() alone pushes the Bouncer 1.2 m in past the door (on main it's then inside). 30 ticks, one at a time
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0]; if (!t) return { none: true };
    const half = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(-(half + 60));
    pose(me.x, me.z, nx, nz); R.step(2);
    const put = (type, b) => { const p = at(b), s = R.spawn(type, p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
      q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.mode = 'roam'; q.ai.alert = 0; q.ai.wp = at(half + 40); q.ai.wpT = 1e9; return q; };
    const b = put('bouncer', half + 0.6), c = put('charger', half + 1.6), d0 = Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z);
    let inside = 0, minB = Infinity, engaged = 0;
    for (let k = 0; k < 30; k++) { R.step(1); calm(); if (W.inTower(b.pos.x, b.pos.z, 0)?.key === t.key) inside++; minB = Math.min(minB, loc(t, b.pos.x, b.pos.z).b); if (b.ai.mode !== 'roam') engaged++; }
    const res = { key: t.key, w: t.w, d0: +d0.toFixed(2), overlap: +(b.spec.radius + c.spec.radius - d0).toFixed(2), inside, minB: +minB.toFixed(2), engaged, apart: +Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z).toFixed(2), loaded: !!real(t.key) };
    b.pos.x += 5000; c.pos.x += 5000; return res; })()`);
  ok(`#236: a roaming Bouncer at a tower's door, a Charger overlapping it ${r.overlap} m from outside, is never pushed in (${r.inside} of 30 ticks inside, nearest ${r.minB} m from the middle, the door at ${r.w / 2})`, !r.none && r.loaded && r.overlap > 2 && r.engaged === 0 && r.inside === 0 && r.minB >= r.w / 2, r);

  // ---- #236 (A1): nor an engaged Bouncer. Traced: one that had hopped at the door and was landing on the doorstep was knocked
  // in over it (a Copier's clone was about); keepOut looked only at roaming robots, and once inside it hopped on and stomped
  // player 1. Forced for each way of not roaming: player 1 3 m inside, a Charger overlapping it 2.4 m from outside, 30 ticks;
  // then a shove of its own (push, as a hit gives) straight in at the door, 30 more
  for (const mode of ['land', 'crouch', 'stalk']) {
    r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0]; if (!t) return { none: true };
      const half = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(half - 3);
      pose(me.x, me.z, nx, nz); R.step(2);
      const put = (type, b) => { const p = at(b), s = R.spawn(type, p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
        q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.alert = 0; return q; };
      const b = put('bouncer', half + 0.6), c = put('charger', half + 1.6); c.ai.mode = 'roam'; c.ai.wp = at(half + 40); c.ai.wpT = 1e9;
      let inside = 0, minB = Infinity, other = 0; const st0 = b.stomps || 0;
      const go = (n) => { for (let k = 0; k < n; k++) { b.ai.mode = '${mode}'; b.ai.t = 10; R.step(1); calm(); m0().health = m0().maxHealth; if (W.inTower(b.pos.x, b.pos.z, 0)?.key === t.key) inside++; minB = Math.min(minB, loc(t, b.pos.x, b.pos.z).b); if (b.ai.mode !== '${mode}') other++; } };
      go(30); const pushed = inside; c.pos.x += 5000;
      const p = at(half + 0.6); b.pos.x = p.x; b.pos.z = p.z; b.speed = 0; b.push.set(-nx * 12, 0, -nz * 12); go(30);
      const res = { key: t.key, w: t.w, inside, pushed, shoved: inside - pushed, minB: +minB.toFixed(2), other, stomps: (b.stomps || 0) - st0, loaded: !!real(t.key) };
      b.air = null; b.pos.x += 5000; return res; })()`);
    ok(`#236 (A1): a Bouncer at a tower's door in '${mode}', player 1 inside, is never pushed in by a Charger (${r.pushed} of 30 ticks inside) or shoved in by a hit (${r.shoved} of 30)`, !r.none && r.loaded && r.other === 0 && r.inside === 0 && r.stomps === 0 && r.minB >= r.w / 2, r);
  }

  // ---- #244: nor a downed Bouncer. keepOut looked only at glitched robots, so a beaten Bouncer on the doorstep could be
  // pushed in, reboot in there and stomp player 1. Beaten through the game's own path (R.damage), 0.6 m out on the door's
  // middle line, player 1 3 m inside: a Charger overlapping it 2.4 m from outside, 30 ticks; a shove straight in at the
  // door, 30 more; then its down clock run out, and 10 s after it reboots. Never inside, before or after, and no stomp
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0]; if (!t) return { none: true };
    const half = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(half - 3);
    const rnd = Math.random; let sd = 244; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    try {
      pose(me.x, me.z, nx, nz); R.step(2);
      const put = (type, b) => { const p = at(b), s = R.spawn(type, p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
        q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.alert = 0; return q; };
      const b = put('bouncer', half + 0.6); R.damage(b.id, 1e6); const wasDown = b.state === 'down'; b.downT = 60;
      const c = put('charger', half + 1.6); c.ai.mode = 'roam'; c.ai.wp = at(half + 40); c.ai.wpT = 1e9;
      let inside = 0, minB = Infinity, upIn = 0; const st0 = b.stomps || 0;
      const go = (n) => { for (let k = 0; k < n; k++) { R.step(1); calm(); m0().health = m0().maxHealth; const inT = W.inTower(b.pos.x, b.pos.z, 0)?.key === t.key; if (inT) { inside++; if (b.state !== 'down') upIn++; } minB = Math.min(minB, loc(t, b.pos.x, b.pos.z).b); } };
      go(30); const pushed = inside; c.pos.x += 5000;
      const p = at(half + 0.6); b.pos.x = p.x; b.pos.z = p.z; b.speed = 0; b.push.set(-nx * 12, 0, -nz * 12); go(30); const shoved = inside - pushed, downAll = b.state === 'down';
      b.downT = 0.01; go(600);
      const res = { key: t.key, w: t.w, wasDown, downAll, rebooted: b.state === 'glitched' && (b.reboots || 0) > 0, inside, pushed, shoved, upIn, minB: +minB.toFixed(2), stomps: (b.stomps || 0) - st0, loaded: !!real(t.key) };
      b.air = null; b.pos.x += 5000; return res;
    } finally { Math.random = rnd; } })()`);
  ok(`#244: a downed Bouncer at a tower's door, player 1 inside, is never pushed in by a Charger (${r.pushed} of 30 ticks inside) or shoved in (${r.shoved} of 30), and after it reboots it stays out (${r.upIn} of 600 ticks inside, ${r.stomps} stomps)`, !r.none && r.loaded && r.wasDown && r.downAll && r.rebooted && r.inside === 0 && r.stomps === 0 && r.minB >= r.w / 2, r);

  // ---- #259: a robot dead centre on a tower's doorstep doesn't block player 1 driving straight in. keepOut put a Bouncer
  // the mech pushed in back where it was, every tick, and dead centre the push had nothing sideways in it, so the mech never
  // slid past: still outside after 10 s on held keys (a downed Bouncer since #244; a live one on main before that). Player 1
  // 12 m straight out on the door's middle line, facing in, the drive key held; a Bouncer 0.6 m out on the same line, downed,
  // up and held still (landing), or up and left to itself (on main it hops out of the way, so that row is coverage only), and
  // a downed and a held one 0.3 m off the line: player 1 inside within 6 s, the Bouncer never inside, on a 12, 16 and 20 m tower
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 259; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try { const rows = [];
        for (const [kind, a0] of [['downed', 0], ['landing', 0], ['live', 0], ['downed', 0.3], ['landing', 0.3]]) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const me = at(0, h + 12); ready(); pose(me.x, me.z, -nx, -nz); R.step(2);
          const p = at(a0, h + 0.6), s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
          q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
          if (kind === 'downed') { R.damage(q.id, 1e6); q.downT = 60; }
          if (kind === 'landing') { q.ai.mode = 'land'; q.ai.t = 30; }   // (up and glitched, held still on the doorstep: a hop's landing outlasting the drive)
          const wasDown = q.state === 'down';
          let inAt = null, qIn = 0, minQ = Infinity, wallQ = Infinity;
          R.hold('KeyW', true);
          for (let i = 0; i < 600 && inAt == null; i++) {
            R.step(1); for (const o of G.robots) if (o !== q && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++; minQ = Math.min(minQ, loc(t, q.pos.x, q.pos.z).b); wallQ = Math.min(wallQ, wallGap(t, q));
            const pm = loc(t, m.pos.x, m.pos.z); if (W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) inAt = +((i + 1) / 60).toFixed(2);
          }
          R.hold('KeyW', false);
          const pm = loc(t, m.pos.x, m.pos.z);
          rows.push({ kind, a0, wasDown, state: q.state, inAt, qIn, minQ: +minQ.toFixed(2), wallQ: +wallQ.toFixed(2), end: [pm.a.toFixed(1), pm.b.toFixed(1)].join(','), loaded: !!real(P.key) });
          q.air = null; q.pos.x += 5000;
        }
        return { key: P.key, w: ${W0}, rows };
      } finally { Math.random = rnd; R.hold('KeyW', false); } })()`);
    ok(`#259: player 1 driving straight in at a ${W0} m tower's door, a Bouncer dead centre on the doorstep, gets in within 6 s (${(r.rows || []).map((q) => q.kind + (q.a0 ? ' ' + q.a0 + ' m off' : '') + ': ' + (q.inAt == null ? 'still out after 10 s, at ' + q.end : 'in at ' + q.inAt + ' s')).join('; ')}), the Bouncer never inside nor into a wall circle (closest ${Math.min(...(r.rows || []).map((q) => q.wallQ))} m)`,
      !r.none && r.rows.length === 5 && r.rows.every((q) => q.loaded && q.inAt != null && q.inAt <= 6 && q.qIn === 0 && q.minQ >= r.w / 2 && q.wallQ >= -0.01) && r.rows.every((q) => q.kind === 'downed' ? q.wasDown : q.state === 'glitched'), r);
  }

  // ---- #259 (#278's review): three robots across a doorstep. A Bouncer that gives way is moved only to a spot clear of the
  // doorway's wall circles and no further into another body: the middle one of three gave way into its neighbour each tick,
  // was pushed back off it, and buzzed sideways 40 to 48 times; on a 12 m tower one slid 0.18 to 0.27 m into a corner wall
  // circle. Three downed Bouncers 0.6 m out, at 0 and either side (2.2 or 3 m apart), player 1 12 m straight out on the
  // door's middle line on held keys for up to 10 s: none inside, none into a wall circle (0.01 m slack), and the middle one's
  // way across the door turns back 3 times at most (a step of 0.02 m or more counts). Whether player 1 gets in is reported
  // here; #283's crowd check below holds it to 6 s (since #283 a Bouncer that gives way shoves a downed one ahead of it on
  // along the door face, rather than stopping short of it)
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 278; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try { const rows = [];
        for (const gap of [2.2, 3]) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const me = at(0, h + 12); ready(); pose(me.x, me.z, -nx, -nz); R.step(2);
          const qs = [-gap, 0, gap].map((a) => { const p = at(a, h + 0.6), s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
            q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
            R.damage(q.id, 1e6); q.downT = 60; return q; });
          const mid = qs[1], allDown = qs.every((q) => q.state === 'down');
          let inAt = null, qIn = 0, wallQ = Infinity, flips = 0, dir = 0, lastA = loc(t, mid.pos.x, mid.pos.z).a, path = [];
          R.hold('KeyW', true);
          for (let i = 0; i < 600; i++) {
            R.step(1); for (const o of G.robots) if (!qs.includes(o) && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            for (const q of qs) { if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++; wallQ = Math.min(wallQ, wallGap(t, q)); }
            const a = loc(t, mid.pos.x, mid.pos.z).a, da = a - lastA;
            if (Math.abs(da) >= 0.02) { const d = Math.sign(da); if (dir && d !== dir) flips++; dir = d; lastA = a; }
            if (i % 30 === 0) path.push(+a.toFixed(2));
            const pm = loc(t, m.pos.x, m.pos.z); if (inAt == null && W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) { inAt = +((i + 1) / 60).toFixed(2); break; }
          }
          R.hold('KeyW', false);
          rows.push({ gap, allDown, inAt, qIn, flips, wallQ: +wallQ.toFixed(2), path, loaded: !!real(P.key) });
          for (const q of qs) { q.air = null; q.pos.x += 5000; }
        }
        return { key: P.key, w: ${W0}, rows };
      } finally { Math.random = rnd; R.hold('KeyW', false); } })()`);
    ok(`#259: three downed Bouncers across a ${W0} m tower's doorstep, player 1 driving straight in: none inside, none into a wall circle, the middle one doesn't buzz (${(r.rows || []).map((q) => q.gap + ' m apart: ' + q.flips + ' reversals, closest to a wall circle ' + q.wallQ + ' m, ' + (q.inAt == null ? 'player 1 still out after 10 s' : 'player 1 in at ' + q.inAt + ' s')).join('; ')})`,
      !r.none && r.rows.length === 2 && r.rows.every((q) => q.loaded && q.allDown && q.qIn === 0 && q.wallQ >= -0.01 && q.flips <= 3), r);
  }

  // ---- #305: a hop keeps off a tower's wall circles on its way. #259's live-Bouncer row (a Bouncer up on the doorstep, left
  // to itself) failed now and then with it up to 1.66 m into a wall circle: a wild hop (the 15% misbounce, off in a random
  // direction 5 to 13 m) ran along the door face, outside the tower's square, so hopStop let it go, and its straight way
  // went through the doorway's corner circle and the front wall. Here the misbounce is forced, not left to chance: a live
  // Bouncer 0.6, 2 or 3 m out from a 12, 16 or 20 m tower's door on its middle line, player 1 12 m out on that line in
  // reach, crouched to hop at once; Math.random as hop() asks it (the caller read off the stack) gives the misbounce, the
  // way along the door face (either way) and 13 m; every other call is seeded. Each tick of the hop, its landing and 1 s
  // after: none into a wall circle (0.01 m slack), never inside the tower
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 305, want = null, n = 0;
      Math.random = () => { const c = want && (new Error().stack.split('\n')[2] || '').trim(); if (c && /^at hop \(/.test(c) && n < 3) return want[n++]; return (sd = (sd * 16807) % 2147483647) / 2147483647; };
      try { const rows = [];
        for (const b0 of [0.6, 2, 3]) for (const side of [1, -1]) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const me = at(0, h + 12); ready(); pose(me.x, me.z, -nx, -nz); R.step(2);
          const p = at(0, h + b0), s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
          q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz);
          q.ai.mode = 'crouch'; q.ai.t = 0;
          const ang = Math.atan2(side * nx, side * -nz);   // (along the door face: world (cos, sin) = side x (-nz, nx))
          want = [((ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI), 0, 1 - 1e-9]; n = 0;
          const w0 = q.wild || 0; let wallQ = Infinity, qIn = 0, air = 0, landed = null, far = 0;
          for (let i = 0; i < 180 && (landed == null || i < landed + 60); i++) {
            R.step(1); if (n >= 3) want = null; for (const o of G.robots) if (o !== q && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            if (q.air) air++; else if (air && landed == null) landed = i;
            wallQ = Math.min(wallQ, wallGap(t, q)); if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++;
            far = Math.max(far, Math.abs(loc(t, q.pos.x, q.pos.z).a));
          }
          want = null;
          rows.push({ b0, side, wild: (q.wild || 0) - w0, air, landed, qIn, wallQ: +wallQ.toFixed(2), far: +far.toFixed(2), loaded: !!real(P.key) });
          q.air = null; q.pos.x += 5000;
        }
        return { key: P.key, w: ${W0}, rows };
      } finally { Math.random = rnd; } })()`);
    ok(`#305: a live Bouncer's misbounce along a ${W0} m tower's door face never goes into a wall circle (${(r.rows || []).map((q) => q.b0 + ' m out, ' + (q.side > 0 ? 'one way' : 'the other') + ': closest ' + q.wallQ + ' m, ' + q.far + ' m along').join('; ')})`,
      !r.none && r.rows.length === 6 && r.rows.every((q) => q.loaded && q.wild === 1 && q.air > 0 && q.landed != null && q.qIn === 0 && q.wallQ >= -0.01), r);
  }

  // ---- #305 (#312's review): a hop following a robot keeps off the wall circles each tick (bouncerFly), not only at take-off.
  // The forced misbounce above never follows a robot, so it never reached that check: without it, a Bouncer that hopped at
  // a Charger which then ran past the doorway's corner cut through the corner circle (down to -0.10 m on a 12 m tower,
  // -0.53 m on a 20 m one). A live Bouncer 0.6 m out on a 12, 16 or 20 m tower's door line, crouched to hop at once, a
  // Charger 10 m out on that line (player 1 12 m out, behind it, so the Charger is the first in its plan); Math.random as
  // hop() asks it gives 0.5 (no misbounce: it aims at the Charger), every other call seeded. From take-off the Charger is
  // moved 14 m along the face either way, ending 2.5 or 3 m out, at 20 or 28 m/s. Each tick of the hop, its landing and
  // 1 s after: none into a wall circle (0.01 m slack), never inside the tower, and the hop did set off following the Charger
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 312;
      Math.random = () => { const c = (new Error().stack.split('\n')[2] || '').trim(); if (/^at hop \(/.test(c)) return 0.5; return (sd = (sd * 16807) % 2147483647) / 2147483647; };
      try { const rows = [];
        for (const v of [20, 28]) for (const bEnd of [2.5, 3]) for (const side of [1, -1]) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const me = at(0, h + 12); ready(); pose(me.x, me.z, -nx, -nz); R.step(2);
          const put = (type, p) => { const s = R.spawn(type, p.x + 30, p.z + 30), o = G.robots.find((x) => x.id === s.id); o.pos.x = p.x; o.pos.z = p.z; o.pos.y = W.h(p.x, p.z); o.speed = 0; return o; };
          const c0 = at(0, h + 10), c1 = at(side * 14, h + bEnd), L = Math.hypot(c1.x - c0.x, c1.z - c0.z);
          const ch = put('charger', c0), q = put('bouncer', at(0, h + 0.6));
          q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.mode = 'crouch'; q.ai.t = 0;
          const w0 = q.wild || 0, s0 = q.hopStops || 0; let wallQ = Infinity, qIn = 0, air = 0, landed = null, followed = false, run = 0;
          for (let i = 0; i < 240 && (landed == null || i < landed + 60); i++) {
            if (air) run = Math.min(L, run + v / 60);
            ch.pos.x = c0.x + (c1.x - c0.x) * run / L; ch.pos.z = c0.z + (c1.z - c0.z) * run / L; ch.pos.y = W.h(ch.pos.x, ch.pos.z); ch.speed = 0;
            R.step(1); for (const o of G.robots) if (o !== q && o !== ch && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            if (q.air) { if (!air) followed = q.air.body === ch; air++; } else if (air && landed == null) landed = i;
            wallQ = Math.min(wallQ, wallGap(t, q)); if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++;
          }
          rows.push({ v, bEnd, side, followed, wild: (q.wild || 0) - w0, stops: (q.hopStops || 0) - s0, air, landed, qIn, wallQ: +wallQ.toFixed(2), loaded: !!real(P.key) });
          q.air = null; q.pos.x += 5000; ch.pos.x += 5000;
        }
        return { key: P.key, w: ${W0}, rows };
      } finally { Math.random = rnd; } })()`);
    ok(`#305: a live Bouncer's hop at a Charger running past a ${W0} m tower's doorway corner never goes into a wall circle (${(r.rows || []).map((q) => q.v + ' m/s to ' + q.bEnd + ' m out, ' + (q.side > 0 ? 'one way' : 'the other') + ': closest ' + q.wallQ + ' m' + (q.stops ? ', let go' : '')).join('; ')})`,
      !r.none && r.rows.length === 8 && r.rows.every((q) => q.loaded && q.followed && q.wild === 0 && q.air > 0 && q.landed != null && q.qIn === 0 && q.wallQ >= -0.01), r);
  }

  // ---- #305 (#312's review): World.hopWalls itself, on one made-up wall circle with every other obstacle set aside for the
  // call (so nothing else is in the way). Circle radius 1.2, body radius 1.6: a hop is stopped by it within 2.795 m of its
  // middle (the two radii less a 0.005 m graze). Rows: overlapping it at take-off and heading out: null; overlapping it and
  // heading further in: held where it took off; a way passing 0.002 m inside 2.8 m of it (a graze): null; one passing 0.01 m
  // inside: stopped, outside it; a clear way into it: stopped 0.05 m back from where it would go in (2.845 m out); a way
  // ending 0.5 m short of it: null. (This pins the take-off rule both ways, the 0.005 m graze and the 0.05 m back-off)
  r = await C.ev(String.raw`(() => { const R = window.__rb, W = R.World, O = R.obstacles, keep = O.splice(0, O.length);
    const o = { x: 37.3, z: -21.9, r: 1.2, wall: true, kind: 'wall' }, rad = 1.6, M = o.r + rad - 0.005;
    const P = (d, a) => ({ x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d });
    // a way passing d from the middle, across it at angle a
    const across = (d, a) => { const c = P(d, a + Math.PI / 2), ux = Math.cos(a), uz = Math.sin(a); return [{ x: c.x - ux * 10, z: c.z - uz * 10 }, { x: c.x + ux * 10, z: c.z + uz * 10 }]; };
    const hw = (f, to) => { const s = W.hopWalls(f.x, f.z, to, rad); return s && { x: +s.x.toFixed(5), z: +s.z.toFixed(5), out: +(Math.hypot(s.x - o.x, s.z - o.z) - M).toFixed(4) }; };
    const near = (s, p) => !!s && Math.hypot(s.x - p.x, s.z - p.z) < 1e-4;
    try { O.push(o); const rows = [];
      { const f = P(2, 0.7); const s = hw(f, P(12, 0.7)); rows.push({ name: 'overlapping, heading out', s, pass: s === null }); }
      { const f = P(2, 0.7); const s = hw(f, P(8, 0.7 + Math.PI)); rows.push({ name: 'overlapping, heading further in', s, pass: near(s, f) }); }
      { const [f, to] = across(M + 0.003, 2.1); const s = hw(f, to); rows.push({ name: 'grazing (0.002 m in)', s, pass: s === null }); }
      { const [f, to] = across(M - 0.005, 2.1); const s = hw(f, to); rows.push({ name: 'passing 0.01 m in', s, pass: !!s && s.out > 0 }); }
      { const s = hw(P(12, -1.3), P(0, -1.3)), want = P(M + 0.05, -1.3); rows.push({ name: 'clear, into it', s, want: { x: +want.x.toFixed(5), z: +want.z.toFixed(5) }, pass: near(s, want) }); }
      { const s = hw(P(12, -1.3), P(M + 0.5, -1.3)); rows.push({ name: 'ending short of it', s, pass: s === null }); }
      return { rows, n: keep.length };
    } finally { O.length = 0; O.push(...keep); } })()`);
  ok(`#305: World.hopWalls on a made-up wall circle: ${(r.rows || []).map((q) => q.name + ' ' + (q.s ? 'stopped ' + q.s.out + ' m outside' : 'null') + (q.pass ? '' : ' (WRONG)')).join('; ')}`,
    r.rows?.length === 6 && r.rows.every((q) => q.pass) && r.n > 0, r);

  // ---- #283 (Daniel's pick B): a crowd across a doorstep doesn't block player 1. A downed robot put back off the doorway
  // gave way only to a spot no further into any other body or wall circle, so with three or four side by side the middle
  // one was boxed in by its neighbours and the wall circles: player 1 still outside after 10 s on a 12 m tower (and with
  // four across on the 16 and 20 m ones). Now it shoves the downed robot ahead of it on along the door face and slides round
  // the outside of a wall circle. Three and four downed Bouncers 0.6 m out, side by side round the door's middle line,
  // 2.2 or 3 m apart (2.2 starts them overlapping); player 1 12 m out, on the door's middle line or 25 degrees either side
  // of it, facing the door's middle, the drive key held for up to 10 s: player 1 4 m inside within 6 s ("a few seconds":
  // the 6 s #259 gives one robot on a doorstep; with nothing there it takes about 4.4 s), no Bouncer ever inside or past
  // the door's line, none into a wall circle (0.01 m slack), all still down, and none turning back across the door more than
  // 3 times (a step of 0.02 m or more counts, as #259's three-across check)
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 2283; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try { const rows = [];
        for (const n of [3, 4]) for (const gap of [2.2, 3]) for (const ang of [0, 25, -25]) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const A = ang * Math.PI / 180, me = at(12 * Math.sin(A), h + 12 * Math.cos(A)), dc = at(0, h), fd = Math.hypot(dc.x - me.x, dc.z - me.z);
          ready(); pose(me.x, me.z, (dc.x - me.x) / fd, (dc.z - me.z) / fd); R.step(2);
          const qs = Array.from({ length: n }, (_, j) => (j - (n - 1) / 2) * gap).map((a) => { const p = at(a, h + 0.6), s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
            q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
            R.damage(q.id, 1e6); q.downT = 60; return q; });
          const fl = qs.map((q) => ({ dir: 0, last: loc(t, q.pos.x, q.pos.z).a, n: 0 }));
          let inAt = null, qIn = 0, wallQ = Infinity, minB = Infinity, downAll = qs.every((q) => q.state === 'down');
          R.hold('KeyW', true);
          for (let i = 0; i < 600 && inAt == null; i++) {
            R.step(1); for (const o of G.robots) if (!qs.includes(o) && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            qs.forEach((q, j) => {
              if (q.state !== 'down') downAll = false;
              if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++; wallQ = Math.min(wallQ, wallGap(t, q));
              const l = loc(t, q.pos.x, q.pos.z), F = fl[j], da = l.a - F.last; minB = Math.min(minB, l.b);
              if (Math.abs(da) >= 0.02) { const d = Math.sign(da); if (F.dir && d !== F.dir) F.n++; F.dir = d; F.last = l.a; }
            });
            const pm = loc(t, m.pos.x, m.pos.z); if (W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) inAt = +((i + 1) / 60).toFixed(2);
          }
          R.hold('KeyW', false);
          const pm = loc(t, m.pos.x, m.pos.z);
          rows.push({ n, gap, ang, inAt, downAll, qIn, minB: +(minB - h).toFixed(2), wallQ: +wallQ.toFixed(2), flips: Math.max(...fl.map((F) => F.n)), end: [pm.a.toFixed(1), pm.b.toFixed(1)].join(','), loaded: !!real(P.key) });
          for (const q of qs) { q.air = null; q.pos.x += 5000; }
        }
        return { key: P.key, w: ${W0}, rows };
      } finally { Math.random = rnd; R.hold('KeyW', false); } })()`);
    const good = (q) => q.loaded && q.downAll && q.inAt != null && q.inAt <= 6 && q.qIn === 0 && q.minB >= 0 && q.wallQ >= -0.01 && q.flips <= 3;
    ok(`#283 (B): three or four downed Bouncers across a ${W0} m tower's doorstep, player 1 driving in straight or at 25 degrees: in within 6 s every time (${(r.rows || []).map((q) => q.n + ' at ' + q.gap + ' m ' + (q.ang ? q.ang + ' deg' : 'straight') + ': ' + (q.inAt == null ? 'still out after 10 s, at ' + q.end : q.inAt + ' s')).join('; ')}), none inside, past the door's line or into a wall circle (closest ${Math.min(...(r.rows || []).map((q) => q.wallQ))} m), at most 3 reversals (most ${Math.max(...(r.rows || []).map((q) => q.flips))})`,
      !r.none && r.rows.length === 12 && r.rows.every(good), (r.rows || []).filter((q) => !good(q)).length ? { key: r.key, bad: r.rows.filter((q) => !good(q)) } : r);
  }

  await saves(C, ok);
}

async function logic2(C, ok) {
  let r; await fresh(C);
  // ---- #296 (Daniel's yes, item 5): stop-start driving gets past a doorstep crowd. Driving in with the stick pushed and
  // released every 0.75 s, the mech never got above ~1.4 m/s: each push took it ~0.27 m further between two Bouncers wedged
  // against the 12 m doorway's corner circles, and each stop let them push it all the way back out, so it stood ~1 m out
  // for good. Now a downed robot pinned there (put back, no way to give way, touching a wall circle) doesn't push the mech
  // back until it is PIN_SINK (0.25 m) into it, while the mech is squeezed between it and another pinned robot or a wall
  // circle; the robot is still never moved further into the mech. Player 1 12 m out on a 12 m tower's middle line or 25
  // degrees off it, the drive key held 45 ticks and let go 45, for up to 50 s: with no one there, then with three downed
  // Bouncers (straight in) or four (25 degrees off) 2.2 m apart 0.6 m out across the doorstep (the other two pairings get
  // in too: 29.4 s and 30.9 s). In 4 m within 6 s of the empty drive (that one takes ~29 s: the pulses never get it
  // going), at most 0.26 m into a Bouncer, none ever inside the tower.
  // (#296's first review) Six downed Bouncers 2.2 m apart across a 16 and a 20 m tower's doorstep, 25 degrees off, for up
  // to 80 s: in within 60 s. Every Bouncer that couldn't give way was pinned, mid-doorway ones too, so the mech sank into
  // one there and the crowd locked: still out after 100 s (main: ~47 s).
  // (#296's second review) A downed Minion and a downed Knight 3 m apart 0.6 m out across a 16 and a 20 m doorstep, the
  // Minion on the side player 1 comes from, 20 and 15 degrees off, the drive key held 60 ticks and let go 30: in within
  // 35 s (-20) and 22 s (-15), at most 0.26 m into the Knight (main: ~31 and ~18 s). The Knight, wedged at the far corner,
  // was pinned with nothing holding on the mech's other side, and held the mech against it: still out after 80 s, and
  // ~35 s at -15 degrees, 0.36 m into it. (The bound is on the Knight, the one that pins: main itself goes 0.36 m into the
  // Minion at -20 degrees, which is never pinned.) And four downed Chargers and Minions 1.8 m apart 0.8 m out across a 20 m
  // doorstep, 35 degrees off, 45/45: in within 55 s (main ~53 s; 56.3 s with the Knight's rule).
  // (#296's third review) Two downed Snipers 3.4 m either side of a 12 m doorway's middle 0.6 m out, 10 degrees off, and
  // 3 m either side 0.2 m out, 20 degrees off, 60/30: in within 12.5 s and 13 s (main 12.5 and 13.08 s); a Sniper, a
  // Bouncer and a Sniper there, 10 degrees off: within 12.5 s (main 12.53); a Charger and a Ninja, 25 degrees off, the
  // drive key held: within 4.95 s (main 4.95). Both Snipers wedge at the corners and pin, and the mech between them counts
  // as squeezed; with the pin's push-back out to PIN_SINK the whole way, not capped at the tick's push, pushing the mech out
  // of one pushed it into the other, and all four were still out after 80 s. The other robot presses the mech deeper than
  // the push, as on main (0.38 to 0.43 m into a Sniper, 0.64 m with the Ninja), so the bound there is main's depth.
  {
    r = await C.ev(String.raw`(() => { ${H} const P = {};
      for (let k = 0; k < 40 && !(P[12] && P[16] && P[20]); k++) { if (!goCity(k)) break; for (const w of [12, 16, 20]) { const t = !P[w] && R.worldTowers().find((q) => q.w === w); if (t) P[w] = { k, key: t.key }; } }
      if (!P[12] || !P[16] || !P[20]) return { none: true, P };
      const rnd = Math.random; let sd = 2296; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const bs = (n, g = 2.2) => Array.from({ length: n }, (_, j) => ['bouncer', (j - (n - 1) / 2) * g]), mk = [['minion', -1.5], ['knight', 1.5]];
      const SPEC = [[12, 0, []], [12, 0, bs(3)], [12, 25, []], [12, 25, bs(4)], [16, 25, bs(6)], [20, 25, bs(6)],
        [16, -20, mk, 60, 30], [20, -20, mk, 60, 30], [16, -15, mk, 60, 30], [20, -15, mk, 60, 30],
        [20, -35, [['charger', -2.7], ['minion', -0.9], ['charger', 0.9], ['minion', 2.7]], 45, 45, 0.8],
        [12, 10, [['sniper', -3.4], ['sniper', 3.4]], 60, 30], [12, -20, [['sniper', -3.0], ['sniper', 3.0]], 60, 30, 0.2],
        [12, -10, [['sniper', -4.02, 0.41], ['bouncer', 4.2, 0.46], ['sniper', -1.27, 0.7]], 60, 30],
        [12, -25, [['charger', 3.39, 0.49], ['ninja', -2.41, 1.13]], 1, 0]];
      try { const rows = [];
        for (const [w, ang, crowd, on = 45, off = 45, out = 0.6] of SPEC) {
          goCity(P[w].k); calm(); R.step(2); const t = tw(P[w].key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const A = ang * Math.PI / 180, me = at(12 * Math.sin(A), h + 12 * Math.cos(A)), dc = at(0, h), fd = Math.hypot(dc.x - me.x, dc.z - me.z);
          ready(); pose(me.x, me.z, (dc.x - me.x) / fd, (dc.z - me.z) / fd); R.step(2);
          const qs = crowd.map(([type, a, o = out]) => { const p = at(a, h + o), s = [].concat(R.spawn(type, p.x + 30, p.z + 30, 0))[0], q = G.robots.find((o) => o.id === s.id);
            q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
            R.damage(q.id, 1e6); q.downT = 99; return q; });
          const T = w === 12 && !crowd.some(([type]) => type !== 'bouncer') ? 3000 : 4800;
          let inAt = null, qIn = 0, sink = 0, sinkK = 0, downAll = true;
          for (let i = 0; i < T && inAt == null; i++) {
            R.hold('KeyW', i % (on + off) < on); for (const q of qs) q.downT = 99;
            R.step(1); for (const o of G.robots) if (!qs.includes(o) && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            for (const q of qs) { if (q.state !== 'down') downAll = false; if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++;
              const s = R.MECH.radius + q.spec.radius - Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z); sink = Math.max(sink, s); if (q.type === 'knight') sinkK = Math.max(sinkK, s); }
            const pm = loc(t, m.pos.x, m.pos.z); if (W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) inAt = +((i + 1) / 60).toFixed(2);
          }
          R.hold('KeyW', false);
          const pm = loc(t, m.pos.x, m.pos.z), kinds = [...new Set(crowd.map(([type]) => type))].join('+');
          rows.push({ w, ang, n: crowd.length, kinds, inAt, T: T / 60, qIn, downAll, sink: +sink.toFixed(3), sinkK: +sinkK.toFixed(3), end: [pm.a.toFixed(1), (pm.b - h).toFixed(1)].join(','), loaded: !!real(P[w].key) });
          for (const q of qs) { q.air = null; q.pos.x += 5000; }
        }
        return { keys: [P[12].key, P[16].key, P[20].key], rows };
      } finally { Math.random = rnd; R.hold('KeyW', false); } })()`);
    const empty = (q) => (r.rows || []).find((e) => e.w === q.w && !e.n && e.ang === q.ang)?.inAt;
    const within = (q) => q.kinds === 'bouncer' ? (q.w !== 12 ? q.inAt <= 60 : empty(q) != null && q.inAt <= empty(q) + 6) : q.kinds === 'minion+knight' ? q.inAt <= (q.ang === -20 ? 35 : 22)
      : q.kinds === 'sniper' ? q.inAt <= (q.ang === 10 ? 12.5 : 13) : q.kinds === 'sniper+bouncer' ? q.inAt <= 12.5 : q.kinds === 'charger+ninja' ? q.inAt <= 4.95 : q.inAt <= 55;
    // (how deep the mech may end up in one: 0.26 where the push is all it takes; with a Sniper or the Ninja the other robot
    // presses it deeper, as on main: 0.38 to 0.43 m into a Sniper there, 0.64 m with the Ninja)
    const deep = (q) => q.kinds === 'minion+knight' ? q.sinkK <= 0.26 : /sniper/.test(q.kinds) ? q.sink <= 0.45 : q.kinds === 'charger+ninja' ? q.sink <= 0.65 : q.sink <= 0.26;
    const goodS = (q) => q.loaded && q.downAll && q.qIn === 0 && q.inAt != null && (!q.n || within(q)) && deep(q);
    ok(`#296 (Daniel's yes, item 5): stop-start driving at a doorstep crowd: three or four downed Bouncers across a 12 m doorstep in within 6 s of the empty drive, six across a 16 and a 20 m one in within 60 s; a downed Minion and Knight across a 16 and a 20 m one (1 s on, 0.5 s off) in within 35 s at -20 degrees and 22 s at -15; four Chargers and Minions across a 20 m one in within 55 s; two downed Snipers across a 12 m one in within 12.5 s at 10 degrees and 13 s at -20, Sniper, Bouncer, Sniper within 12.5 s, a Charger and a Ninja (held drive) within 4.95 s; at most 0.26 m into a Bouncer or the Knight (0.45 into a Sniper, 0.65 with the Ninja), none inside (${(r.rows || []).map((q) => q.w + ' m, ' + (q.n ? q.n + ' ' + q.kinds : 'no one') + (q.ang ? ' at ' + q.ang + ' deg' : ' straight') + ': ' + (q.inAt == null ? 'still out after ' + q.T + ' s, at ' + q.end : q.inAt + ' s') + (q.n ? ', ' + (q.kinds === 'minion+knight' ? q.sinkK + ' m into the Knight' : q.sink + ' m into one') : '')).join('; ')})`,
      !r.none && r.rows.length === 15 && r.rows.every(goodS), (r.rows || []).filter((q) => !goodS(q)).length ? { keys: r.keys, bad: r.rows.filter((q) => !goodS(q)) } : r);
  }

  await saves(C, ok);
}

async function logic3(C, ok) {
  let r; await fresh(C);
  // ---- #332: the mech doesn't rock against a pinned robot in a crowd it can't get past. Two downed Snipers 3 m either side
  // of a 12 m doorway's middle 0.2 m out (and 3.8 m either side), player 1 12 m out 25 degrees either side of the middle
  // line, the drive key held 45 ticks and let go 45, for 80 s: both Snipers wedge at the corners and pin, and the mech
  // between them never gets in (nor on main). Measured with this check on main (90b1d18): the mech turned round 77 to 79
  // times in 80 s (a step of 0.02 m or more back the other way), 53 of them in the last 40 s, swinging 0.037 to 0.047 m
  // towards and away from the door over the last 40 s, in on every push and back out on every let-go: separate() gave each
  // pinned pair's push back one at a time, each worked out with the other pair's push still on the mech, so where it came
  // to rest hung on how far it walked that tick. Each row passes when the mech turns round at most 12 times (settling in,
  // all in the first 40 s) and none in the last 40 s, swings less than 0.005 m over them, and ends up against them: at
  // least 0.2 m into one, never more than PIN_SINK (0.25 m, +0.01) into either
  r = await C.ev(String.raw`(() => { ${H} let P = null;
    for (let k = 0; k < 40 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 12); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    const rnd = Math.random; let sd = 332; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    try { const rows = [];
      for (const [ang, a] of [[25, 3.0], [-25, 3.0], [25, 3.8]]) {
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (u, b) => ({ x: t.x - nz * u + nx * b, z: t.z + nx * u + nz * b }), m = m0();
        const A = ang * Math.PI / 180, me = at(12 * Math.sin(A), h + 12 * Math.cos(A)), dc = at(0, h), fd = Math.hypot(dc.x - me.x, dc.z - me.z);
        ready(); pose(me.x, me.z, (dc.x - me.x) / fd, (dc.z - me.z) / fd); R.step(2);
        const qs = [-a, a].map((u) => { const p = at(u, h + 0.2), s = [].concat(R.spawn('sniper', p.x + 30, p.z + 30, 0))[0], q = G.robots.find((o) => o.id === s.id);
          q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
          R.damage(q.id, 1e6); q.downT = 99; return q; });
        const T = 4800; let inAt = null, qIn = 0, flips = 0, late = 0, dir = 0, lx = m.pos.x, lz = m.pos.z, bmin = Infinity, bmax = -Infinity;
        for (let i = 0; i < T && inAt == null; i++) {
          R.hold('KeyW', i % 90 < 45); for (const q of qs) q.downT = 99;
          R.step(1); for (const o of G.robots) if (!qs.includes(o) && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
          for (const q of qs) if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++;
          const dx = m.pos.x - lx, dz = m.pos.z - lz;
          if (Math.hypot(dx, dz) >= 0.02) { const s = Math.sign(dx * nx + dz * nz); if (dir && s !== dir) { flips++; if (i >= T / 2) late++; } dir = s; lx = m.pos.x; lz = m.pos.z; }
          const pm = loc(t, m.pos.x, m.pos.z); if (i >= T / 2) { bmin = Math.min(bmin, pm.b); bmax = Math.max(bmax, pm.b); }
          if (W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) inAt = +((i + 1) / 60).toFixed(2);
        }
        R.hold('KeyW', false);
        const pm = loc(t, m.pos.x, m.pos.z), endSink = qs.map((q) => +(R.MECH.radius + q.spec.radius - Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z)).toFixed(3));
        rows.push({ ang, a, inAt, qIn, flips, late, swing: +(bmax - bmin).toFixed(4), endSink, down: qs.every((q) => q.state === 'down'), end: [pm.a.toFixed(2), (pm.b - h).toFixed(2)].join(','), loaded: !!real(P.key) });
        for (const q of qs) { q.air = null; q.pos.x += 5000; }
      }
      return { key: P.key, rows };
    } finally { Math.random = rnd; R.hold('KeyW', false); } })()`);
  {
    const still = (q) => q.loaded && q.down && q.inAt == null && q.qIn === 0 && q.flips <= 12 && q.late === 0 && q.swing < 0.005 && q.endSink.every((s) => s <= 0.26) && Math.max(...q.endSink) >= 0.2;
    ok(`#332: player 1 stop-start (45 ticks on, 45 off) between two downed Snipers wedged at a 12 m doorway's corners for 80 s doesn't rock: at most 12 turns round, none in the last 40 s, a swing under 0.005 m (${(r.rows || []).map((q) => `${q.ang} deg, ±${q.a} m: ${q.flips} turns, ${q.late} late, swing ${q.swing} m, ${q.endSink.join('/')} m in`).join('; ')})`,
      !r.none && r.rows.length === 3 && r.rows.every(still), (r.rows || []).filter((q) => !still(q)).length ? { key: r.key, bad: r.rows.filter((q) => !still(q)) } : r);
  }

  // ---- #332: how far round, and how near, the body that holds on the mech's far side must be for the mech to count as
  // squeezed (separate(): over 120 degrees round from the pinned robot's way, PIN_FAR 0.5, and within 0.05 m of touching
  // the mech). A downed Sniper wedged at a 12 m doorway's corner (player 1 pushed into it from out and towards the door's
  // middle, tick by tick, until it stops moving: pinned), player 1 put 0.2 m into it from there, standing; a test wall
  // circle (1 m across) beside the mech, then one tick. With nothing there, or the circle 100 or 70 degrees round from
  // the Sniper's way (touching), or 150 degrees round but 0.1, 0.75 or 1.4 m clear of the mech, the mech is pushed back its
  // ordinary push (to 0.16 m in); 150 degrees round and touching, it is held 0.2 m in (squeezed: under PIN_SINK, no push
  // back). Measured with this check: PIN_FAR 0 (90 degrees) holds it at 100 degrees, PIN_FAR -0.5 (60 degrees) at 100 and
  // 70, a reach 1.5 m further (rm + r + 1.55) at 0.1, 0.75 and 1.4 m clear; each fails here
  r = await C.ev(String.raw`(() => { ${H} let P = null;
    for (let k = 0; k < 40 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 12); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    const rows = [], n0 = R.obstacles.length;
    for (const [th, g] of [[null, 0], [150, 0], [100, 0], [70, 0], [150, 0.1], [150, 0.75], [150, 1.4]]) {
      goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
      const p = at(3.0, h + 0.2), s = [].concat(R.spawn('sniper', p.x + 30, p.z + 30, 0))[0], q = G.robots.find((o) => o.id === s.id);
      q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.ai.alert = 0; R.damage(q.id, 1e6); q.downT = 99;
      R.teleport(0, at(-20, h + 20).x, at(-20, h + 20).z); R.step(3);
      // player 1 0.2 m into it from (-3.4, 1) off it in the tower's frame (out, and towards the door's middle), facing it
      const min = R.MECH.radius + q.spec.radius, ul = Math.hypot(3.4, 1), ua = -3.4 / ul, ub = 1 / ul;
      const put = () => { const lq = loc(t, q.pos.x, q.pos.z), me = at(lq.a + ua * (min - 0.2), lq.b + ub * (min - 0.2)); ready(); pose(me.x, me.z, nz * ua - nx * ub, -nx * ua - nz * ub); m.speed = 0; };
      let moved = 1, k = 0; for (; k < 60 && moved > 1e-4; k++) { const x0 = q.pos.x, z0 = q.pos.z; put(); q.downT = 99; R.step(1); moved = Math.hypot(q.pos.x - x0, q.pos.z - z0); }
      put(); let wall = null;
      if (th != null) { const A = Math.atan2(-ub, -ua) + th * Math.PI / 180, dd = R.MECH.radius + 1 + g, lm = loc(t, m.pos.x, m.pos.z), c = at(lm.a + Math.cos(A) * dd, lm.b + Math.sin(A) * dd);
        wall = { x: c.x, z: c.z, r: 1, h: 3, kind: 'rock', prop: null, wall: true }; R.obstacles.push(wall); }
      const s0 = min - Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z), lq0 = loc(t, q.pos.x, q.pos.z);
      q.downT = 99; R.step(1);
      const s1 = min - Math.hypot(m.pos.x - q.pos.x, m.pos.z - q.pos.z), lq1 = loc(t, q.pos.x, q.pos.z);
      if (wall) R.obstacles.splice(R.obstacles.indexOf(wall), 1);
      rows.push({ th, g, wedged: moved <= 1e-4, ticks: k, s0: +s0.toFixed(3), s1: +s1.toFixed(3), still: Math.hypot(lq1.a - lq0.a, lq1.b - lq0.b) < 1e-3, down: q.state === 'down', at: [lq1.a.toFixed(2), (lq1.b - h).toFixed(2)].join(',') });
      q.air = null; q.pos.x += 5000;
    }
    return { key: P.key, rows, left: R.obstacles.length - n0, loaded: !!real(P.key) }; })()`);
  {
    const held = (q) => q.th === 150 && q.g === 0, fair = (q) => q.wedged && q.still && q.down && Math.abs(q.s0 - 0.2) < 0.002 && (held(q) ? q.s1 >= 0.195 : q.s1 <= 0.17);
    ok(`#332: squeezed only by a body over 120 degrees round on the mech's far side and touching it: player 1 0.2 m into a downed Sniper pinned at a 12 m doorway's corner is pushed back with no wall circle there, one 100 or 70 degrees round, or one 150 degrees round 0.1, 0.75 or 1.4 m clear; held with one 150 degrees round touching (${(r.rows || []).map((q) => `${q.th == null ? 'none' : q.th + ' deg ' + q.g + ' m'}: ${q.s1} m in`).join('; ')})`,
      !r.none && r.loaded && r.left === 0 && r.rows.length === 7 && r.rows.every(fair), (r.rows || []).filter((q) => !fair(q)).length ? { key: r.key, bad: r.rows.filter((q) => !fair(q)) } : r);
  }

  // ---- #296 (#295's review): the doorstep slide holds robots off rocks and props, as off wall circles. It checked only a
  // tower's wall circles, so with a test rock beside a door corner (Daniel's pick C now keeps every rock and prop 8 m
  // clear of a doorway, so this is a made-up layout; the check after this one shows no generated world has one) downed
  // robots slid along the door face were pushed 0.14 to 0.37 m into it, back and forth. A 1 m test rock
  // out from each corner of a 12 m tower's doorway (`ra` m across past the corner's wall circle, `rb` m out from the door's
  // line: 0 and 2.5, 0.4 m clear of the circle; 1 and 3), and the #283 (B) crowds (three or four downed Bouncers 2.2 or 3 m
  // apart, player 1 straight or 25 degrees either side, the drive held for up to 10 s): no Bouncer ever more than 0.05 m
  // into a rock after a tick (mechTick moves a robot out of one at the start of each tick; this is what separate() leaves),
  // none inside the tower or into a wall circle, and player 1 in within 6 s as #283 (B) asks. (Main: 0.37 to 0.89 m in,
  // for 13 to 28 ticks.) Four Bouncers 2.2 m apart at 16 and 20 m towers too (#303's first review: up to 0.11 m into a
  // rock). At 12 m, four Bouncers only with the rock at 1, 3: at 0, 2.5 they keep player 1 out (#303's first review); Daniel
  // picked C in #296 (world generation keeps rocks and props 8 m clear of every doorway), so no generated world has a
  // rock there, and the check below shows those spots are refused. Every roaming robot but the crowd is moved off each
  // tick, a Copier's clone too (it has no world key, so it was left: in full runs one wandering by the doorway kept player 1
  // out past 6 s, a different row each run; the #283 (B) checks above and the #296 checks below the same)
  r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} const P = {};
    for (let k = 0; k < 30 && !(P[12] && P[16] && P[20]); k++) { if (!goCity(k)) break; for (const w of [12, 16, 20]) { const t = !P[w] && R.worldTowers().find((q) => q.w === w); if (t) P[w] = { k, key: t.key }; } }
    if (!P[12] || !P[16] || !P[20]) return { none: true };
    const rnd = Math.random; let sd = 2296; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); const rocks = [];
    const cases = []; for (const n of [3, 4]) for (const gap of [2.2, 3]) for (const rk of n === 3 ? [[0, 2.5], [1, 3]] : [[1, 3]]) cases.push([12, n, gap, rk]); for (const w of [16, 20]) for (const rk of [[0, 2.5], [1, 3]]) cases.push([w, 4, 2.2, rk]);
    try { const rows = [];
      for (const [w, n, gap, [ra, rb]] of cases) for (const ang of [0, 25, -25]) {
        goCity(P[w].k); calm(); R.step(2); const t = tw(P[w].key), h = t.w / 2, D = t.door.width, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
        for (const s of [1, -1]) { const p = at(s * (D / 2 + WI.wallR + ra), h + rb), o = { x: p.x, z: p.z, r: 1, h: 3, kind: 'rock', prop: null }; rocks.push(o); R.obstacles.push(o); }
        const A = ang * Math.PI / 180, me = at(12 * Math.sin(A), h + 12 * Math.cos(A)), dc = at(0, h), fd = Math.hypot(dc.x - me.x, dc.z - me.z);
        ready(); pose(me.x, me.z, (dc.x - me.x) / fd, (dc.z - me.z) / fd); R.step(2);
        const qs = Array.from({ length: n }, (_, j) => (j - (n - 1) / 2) * gap).map((a) => { const p = at(a, h + 0.6), s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
          q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
          R.damage(q.id, 1e6); q.downT = 60; return q; });
        let rockQ = 0, rockN = 0, qIn = 0, wallQ = Infinity, inAt = null;
        R.hold('KeyW', true);
        for (let i = 0; i < 600 && inAt == null; i++) {
          R.step(1); for (const o of G.robots) if (!qs.includes(o) && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
          for (const q of qs) { for (const o of rocks.slice(-2)) { const d = o.r + q.spec.radius - Math.hypot(q.pos.x - o.x, q.pos.z - o.z); if (d > rockQ) rockQ = d; if (d > 0.05) rockN++; }
            if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++; wallQ = Math.min(wallQ, wallGap(t, q)); }
          const pm = loc(t, m.pos.x, m.pos.z); if (W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) inAt = +((i + 1) / 60).toFixed(2);
        }
        R.hold('KeyW', false);
        rows.push({ w, n, ra, rb, gap, ang, rockQ: +rockQ.toFixed(3), rockN, qIn, wallQ: +wallQ.toFixed(2), inAt, loaded: !!real(P[w].key) });
        for (const o of rocks.splice(0)) { const j = R.obstacles.indexOf(o); if (j >= 0) R.obstacles.splice(j, 1); }
        for (const q of qs) { q.air = null; q.pos.x += 5000; }
      }
      return { keys: [P[12].key, P[16].key, P[20].key], rows };
    } finally { Math.random = rnd; R.hold('KeyW', false); for (const o of rocks) { const j = R.obstacles.indexOf(o); if (j >= 0) R.obstacles.splice(j, 1); } } })()`);
  {
    const good = (q) => q.loaded && q.rockQ <= 0.05 && q.qIn === 0 && q.wallQ >= -0.01 && q.inAt != null && q.inAt <= 6;
    ok(`#296: a test rock beside each corner of a tower's doorway: the #283 (B) doorstep crowds never pushed into it, none inside or into a wall circle, player 1 in within 6 s (${(r.rows || []).map((q) => q.w + ' m, ' + q.n + ' Bouncers ' + q.gap + ' m apart, rock ' + q.ra + ',' + q.rb + ', ' + (q.ang ? q.ang + ' deg' : 'straight') + ': ' + q.rockQ + ' m in, ' + (q.inAt == null ? 'out after 10 s' : 'in at ' + q.inAt + ' s')).join('; ')})`,
      !r.none && r.rows.length === 30 && r.rows.every(good), (r.rows || []).filter((q) => !good(q)).length ? { keys: r.keys, bad: r.rows.filter((q) => !good(q)) } : r);
  }

  // ---- #296 (Daniel's pick C): world generation keeps rocks and props clear of every doorstep, so a downed robot slid
  // along the door face (#283) never has one to be pushed into. No rock, tree, cactus or junk pile within 8 m of a doorway
  // (the opening between its corner circles, out in front and round its ends: the #283 (B) crowds reached 5.5 m with four
  // Bouncers, 7.5 m with four Chargers). On main and before pick C, real maps had a rock 3.3 m from a 12 m doorway.
  //   * every tower loaded on 30 city visits spread out over the rings of chunks, and again with each visit's chunks loaded in
  //     the reverse order (the rule reads the seeded tower spots, not the loaded towers): no prop circle within 8 m;
  //   * the test rock spots #303's first review stalled player 1 with (four Bouncers, a rock at 0, 2.5 or 1, 3 past each
  //     corner circle) are refused at 12, 16 and 20 m, so that layout can't come out of the world (the rock check above
  //     keeps its four-Bouncer rows at 12 m to the rock at 1, 3 for that reason);
  //   * nothing else moves: with the rule turned off and on, the same props (key and spot) less the ones taken out (each
  //     within 8 m of a doorway), and the same part and kit spots; some props taken out over the visits
  r = await C.ev(String.raw`(() => { ${H} const CLR = 8;
    const gapOf = (t, o) => { const a = (o.x - t.x) * -t.door.nz + (o.z - t.z) * t.door.nx, b = (o.x - t.x) * t.door.nx + (o.z - t.z) * t.door.nz - t.w / 2;
      return Math.hypot(Math.max(0, Math.abs(a) - t.door.width / 2), b) - o.r; };
    const scan = (bad, seen) => { for (const t of R.worldTowers()) { if (seen) { if (seen.has(t.key)) continue; seen.add(t.key); }
      for (const o of R.obstacles) if (!o.wall && o.prop) { const g = gapOf(t, o); if (g < CLR - 1e-6 && bad.length < 12) bad.push([t.key, t.w, o.prop.kind, o.prop.wkey, +g.toFixed(2)]); } } };
    const sig = () => { const chs = [...W.chunks.values()];
      return { props: new Map(chs.flatMap((ch) => ch.props.map((p) => [p.wkey, p.x.toFixed(3) + ',' + p.z.toFixed(3)]))),
        circles: new Map(chs.flatMap((ch) => ch.props.map((p) => [p.wkey, p.obs.map((o) => [o.x, o.z, o.r])]))),
        spots: JSON.stringify(chs.map((ch) => [ch.key, ch.partSpots, ch.kits.map((k) => [k.x, k.z])]).sort((a, b) => a[0] < b[0] ? -1 : 1)) }; };
    const seen = new Set(), bad = [], badRev = [], drift = []; let visits = 0, dropped = 0, notNear = 0;
    const clr0 = WI.doorClear;
    for (let k = 0; k < 300; k += 10) {
      if (!goCity(k)) break; visits++; scan(bad, seen);
      // the same chunks loaded again in the reverse order
      const ks = [...W.chunks.values()].map((ch) => [ch.cx, ch.cz]).reverse(); W.sweep(); for (const key of [...W.chunks.keys()]) W.unload(key);
      for (const [cx, cz] of ks) W.load(cx, cz); scan(badRev, null);
      if (k % 30) continue;
      // the rule off, then on: the same world less the props taken out
      WI.doorClear = -1e9; reload(); const A = sig(); WI.doorClear = clr0; reload(); const B = sig();
      for (const [key, at] of B.props) if (A.props.get(key) !== at) drift.push(['moved or new', key]);
      for (const [key] of A.props) if (!B.props.has(key)) { dropped++; if (!(typeof W.nearDoor === 'function' && A.circles.get(key).some(([x, z, rr]) => W.nearDoor(x, z, rr)))) notNear++; }
      if (A.spots !== B.spots) drift.push(['part or kit spots differ', k]);
    }
    WI.doorClear = clr0;
    // the four-Bouncer layouts' test rock spots (1 m rocks), refused at every size
    const spots = [];
    for (let k = 0; k < 30 && spots.length < 12; k++) { if (!goCity(k)) break;
      for (const w of [12, 16, 20]) { if (spots.some((s) => s.w === w)) continue; const t = R.worldTowers().find((q) => q.w === w); if (!t) continue;
        const h = t.w / 2, D = t.door.width, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
        for (const [ra, rb] of [[0, 2.5], [1, 3]]) for (const s of [1, -1]) { const p = at(s * (D / 2 + WI.wallR + ra), h + rb); spots.push({ w, ra, rb, s, refused: typeof W.nearDoor === 'function' && W.nearDoor(p.x, p.z, 1) }); } } }
    return { visits, towers: seen.size, bad, badRev, dropped, notNear, drift: drift.slice(0, 8), spots, refused: spots.filter((s) => s.refused).length }; })()`);
  ok(`#296 (Daniel's pick C): no rock or prop within 8 m of a doorway on ${r.towers} towers over ${r.visits} city visits, chunks loaded either way round (${r.bad.length + r.badRev.length} too close)`,
    r.visits >= 25 && r.towers >= 100 && !r.bad.length && !r.badRev.length, { bad: r.bad, badRev: r.badRev });
  ok(`#296 (Daniel's pick C): the four-Bouncer test rock spots by a 12, 16 and 20 m doorway are refused by world generation (${r.refused}/${r.spots.length})`,
    r.spots.length === 12 && r.refused === 12, r.spots);
  ok(`#296 (Daniel's pick C): nothing else moves: the same props less the ${r.dropped} taken out (each by a doorway), the same part and kit spots`,
    r.dropped > 0 && !r.notNear && !r.drift.length, { dropped: r.dropped, notNear: r.notNear, drift: r.drift });

  // ---- #296 (Daniel's pick): a downed Knight or Charger squeezed between a rock and a door's corner circle with no room:
  // the tower's wall wins. It ends out of the wall circle (in the rock if it must) and never inside the tower. A 1.5 m test
  // rock out from a 12 or 16 m doorway's corner circle, 30 degrees off the door's line away from the doorway, the gap
  // between them 0.3 or 1.3 m short of the robot's width; the downed robot in it, touching the corner circle; player 1
  // driving into it from 9 m out for 120 ticks: never more than 0.01 m into a wall circle after a tick. (413ee36: the rock
  // won, and at 12 m it stayed the whole shortfall, 0.3 or 1.3 m, in the wall circle)
  r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} const P = {};
    for (let k = 0; k < 30 && !(P[12] && P[16]); k++) { if (!goCity(k)) break; for (const w of [12, 16]) { const t = !P[w] && R.worldTowers().find((q) => q.w === w); if (t) P[w] = { k, key: t.key }; } }
    if (!P[12] || !P[16]) return { none: true };
    const rows = []; let rock = null;
    try {
      for (const w of [12, 16]) for (const type of ['knight', 'charger']) for (const short of [0.3, 1.3]) {
        goCity(P[w].k); calm(); R.step(2); const t = tw(P[w].key), h = t.w / 2, D = t.door.width, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
        const s = R.spawn(type, t.x + 60, t.z + 60), q = G.robots.find((o) => o.id === s?.id); if (!q) return { none: type };
        const rb = q.spec.radius, A = 30 * Math.PI / 180, ua = Math.sin(A), ub = Math.cos(A), ca = D / 2 + WI.wallR, kd = WI.wallR + rb, rd = WI.wallR + 2 * rb + 1.5 - short;
        const kp = at(ca + ua * kd, h + ub * kd), rp = at(ca + ua * rd, h + ub * rd);
        q.pos.x = kp.x; q.pos.z = kp.z; q.pos.y = W.h(kp.x, kp.z); q.speed = 0; R.damage(q.id, 1e6, 'gun'); q.downT = 99;
        rock = { x: rp.x, z: rp.z, r: 1.5, h: 3, kind: 'rock', prop: null }; R.obstacles.push(rock);
        const m = m0(), pd = kd + rb + R.MECH.radius + 9, pp = at(ca + ua * 0.3 * pd, h + pd); ready(); pose(pp.x, pp.z, kp.x - pp.x, kp.z - pp.z); R.step(1);
        let wall = 0, inRock = 0, inT = 0;
        R.hold('KeyW', true);
        for (let i = 0; i < 120; i++) {
          const hd = Math.atan2(-(q.pos.x - m.pos.x), -(q.pos.z - m.pos.z)); m.legHeading = m.torsoYaw = hd; q.downT = 99;
          R.step(1); for (const o of G.robots) if (o !== q && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
          wall = Math.max(wall, -wallGap(t, q)); inRock = Math.max(inRock, rock.r + rb - Math.hypot(q.pos.x - rock.x, q.pos.z - rock.z)); if (W.inTower(q.pos.x, q.pos.z, 0)) inT++;
        }
        R.hold('KeyW', false);
        rows.push({ w, type, short, down: q.state === 'down', wall: +wall.toFixed(3), inRock: +inRock.toFixed(3), inT, loaded: !!real(P[w].key) });
        R.obstacles.splice(R.obstacles.indexOf(rock), 1); rock = null; q.pos.x += 5000;
      }
      return { rows };
    } finally { R.hold('KeyW', false); if (rock) { const j = R.obstacles.indexOf(rock); if (j >= 0) R.obstacles.splice(j, 1); } } })()`);
  {
    const good = (q) => q.loaded && q.down && q.wall <= 0.01 && q.inT === 0;
    ok(`#296 (Daniel's pick): a downed Knight or Charger squeezed between a rock and a door's corner circle: the wall wins, out of the wall circle, never inside (${(r.rows || []).map((q) => q.w + ' m ' + q.type + ' ' + q.short + ' m short: ' + q.wall + ' m in the wall, ' + q.inRock + ' m in the rock').join('; ')})`,
      !r.none && r.rows.length === 8 && r.rows.every(good), r);
  }

  // ---- #296 (#288's review): a jumping Copier clone isn't left in a tower's walls. separate()'s last pass (#280: the
  // jumper takes the rest itself, at most SEP_EASE m/s) runs after the tower put-back, so a clone coming down onto a
  // robot that can't give way (a third robot just behind it) was moved up to 0.2 m a tick with nothing putting it back
  // off the walls behind it. A clone touching a tower's back wall, coming down (feet 2 m up, from a 4.2 m peak: over a
  // Minion's 2.8 m head) onto a downed Minion beside it `ov` m deep, a downed Charger just behind that: over 12 ticks,
  // the clone never ends a tick more than 0.01 m into a wall circle, nor inside the tower. (Main: 0.2 m in)
  r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
    for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 16); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    const rows = [];
    for (const ov of [0.5, 1, 1.5]) for (const a0 of [0, 3]) {
      goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
      const m = m0(), me = at(a0, -h - 40); ready(); pose(me.x, me.z, nx, nz); R.step(1);
      const mk = (type, p) => { const s = R.spawn(type, p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s?.id); if (!q) return null; q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; return q; };
      const J = mk('clone', at(a0, -h - 4)); if (!J) return { none: 'clone' };
      const g = wallGap(t, J) - 0.01; J.pos.x += nx * g; J.pos.z += nz * g;
      const jl = loc(t, J.pos.x, J.pos.z), Y = mk('minion', at(jl.a, jl.b - J.spec.radius - 2)); if (!Y) return { none: 'minion' };
      const yb = jl.b - (J.spec.radius + Y.spec.radius - ov), yp = at(jl.a, yb); Y.pos.x = yp.x; Y.pos.z = yp.z;
      const Z = mk('charger', at(jl.a, yb - (Y.spec.radius + 2 - 0.4))); if (!Z) return { none: 'charger' };
      const zp = at(jl.a, yb - (Y.spec.radius + Z.spec.radius - 0.4)); Z.pos.x = zp.x; Z.pos.z = zp.z;
      for (const q of [Y, Z]) { R.damage(q.id, 1e6, 'gun'); q.downT = 99; }
      J.hop = { y: 2, v: -2, peak: 4.2 };
      let worst = -Infinity, inT = 0, eased = false;
      for (let i = 0; i < 12; i++) {
        if (J.hop && J.hop.y <= 0) break;
        R.step(1); for (const o of G.robots) if (![J, Y, Z].includes(o) && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
        worst = Math.max(worst, -wallGap(t, J)); if (W.inTower(J.pos.x, J.pos.z, 0)) inT++; if (J.eased?.size) eased = true;
      }
      rows.push({ ov, a0, worst: +worst.toFixed(3), inT, eased, loaded: !!real(P.key) });
      for (const q of [J, Y, Z]) { q.hop = null; q.pos.x += 5000; }
    }
    return { key: P.key, rows }; })()`);
  {
    const good = (q) => q.loaded && q.eased && q.worst <= 0.01 && q.inT === 0;
    ok(`#296: a Copier clone coming down onto a downed Minion beside a 16 m tower's back wall, a Charger behind it: never left in a wall circle or the tower (${(r.rows || []).map((q) => q.ov + ' m deep, ' + q.a0 + ' m along: ' + q.worst + ' m in at most').join('; ')})`,
      !r.none && r.rows.length === 6 && r.rows.every(good), r);
  }

  await saves(C, ok);
}

async function logic4(C, ok) {
  let r; await fresh(C);
  // ---- #244: a Bouncer stopped at a tower's wall doesn't bounce on robots' heads in place. Seen: Chargers under the spot a
  // hop at player 1 inside stops (World.hopStop), and it sprang off their heads at player 1 again and again, stopped at the
  // same wall each time: up to 22 bounces in one chain (before #236, 5 at most). Forced: player 1 3 m inside a 16 m tower,
  // a Bouncer 8 m out on the door's middle line crouched to hop, two Chargers held still where its hop at player 1 stops
  // (one on the spot, one 1.5 m to its side), every other robot cleared each tick, 20 s, Math.random seeded: no chain over
  // 5 bounces, never inside, no stomp on player 1
  r = await C.ev(String.raw`(() => { ${H} let P = null;
    for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 16); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    const rnd = Math.random; let sd = 244; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    try {
      goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
      const me = at(0, h - 3), start = at(0, h + 8); pose(me.x, me.z, nx, nz); R.step(2);
      const put = (type, p) => { const s = R.spawn(type, p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
        q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0; return q; };
      const q = put('bouncer', start), stop = W.hopStop(start.x, start.z, me.x, me.z, q.spec.radius); if (!stop) return { none: true, why: 'no stop' };
      const sb = loc(t, stop.x, stop.z), spots = [at(sb.a, sb.b), at(sb.a + 1.5, sb.b)], ch = spots.map((p) => put('charger', p));
      const hold = () => ch.forEach((c, i) => { c.pos.x = spots[i].x; c.pos.z = spots[i].z; c.pos.y = W.h(c.pos.x, c.pos.z); c.speed = 0; c.push.set(0, 0, 0); c.ai.mode = 'recover'; c.ai.t = 10; });
      const keep = new Set([q, ...ch]), others = () => { for (const o of G.robots) if (!keep.has(o) && o.state === 'glitched' && Math.abs(o.pos.x - t.x) < 2000) { o.air = null; o.pos.x += 5000; } };
      q.ai.mode = 'crouch'; q.ai.t = 0.01; hold(); others();
      const st0 = q.stomps || 0, sp0 = q.hopStops || 0, best0 = q.bestChain || 0; let inside = 0, hops = 0, wasAir = false, maxNow = 0;
      for (let k = 0; k < 1200; k++) { R.step(1); hold(); others(); m0().health = m0().maxHealth || 100; maxNow = Math.max(maxNow, q.bounces || 0);
        if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) inside++; if (q.air && !wasAir) hops++; wasAir = !!q.air; }
      const res = { key: P.key, w: t.w, stop: [+sb.a.toFixed(2), +sb.b.toFixed(2)], hops, stops: (q.hopStops || 0) - sp0, chain: maxNow, best: q.bestChain, best0, inside, stomps: (q.stomps || 0) - st0, loaded: !!real(P.key) };
      q.air = null; q.pos.x += 5000; ch.forEach((c) => { c.pos.x += 5000; }); return res;
    } finally { Math.random = rnd; } })()`);
  ok(`#244: a Bouncer whose hops at player 1, inside a 16 m tower, stop at the wall over two Chargers doesn't bounce on their heads in place (longest chain ${r.chain} bounces, at most 5; ${r.hops} times up, ${r.stops} stopped at the wall, ${r.inside} ticks inside, ${r.stomps} stomps)`, !r.none && r.loaded && r.stops >= 1 && r.chain >= 1 && r.chain <= 5 && r.inside === 0 && r.stomps === 0, r);

  // ---- #236 (A1): nor is player 1 stomped through the doorway. Seen: a Bouncer hopping in place on the doorstep, outside,
  // came down within a stomp's reach of player 1 3 m inside. Forced: a Bouncer 0.4 m out from the door, crouched to hop
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0]; if (!t) return { none: true };
    const half = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(half - 3), p = at(half + 0.4), rnd = Math.random; Math.random = () => 0.5;
    try {
      pose(me.x, me.z, nx, nz); R.step(2);
      const s = R.spawn('bouncer', p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
      q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.mode = 'crouch'; q.ai.t = 0.01; q.ai.alert = 0;
      const st0 = q.stomps || 0; let lands = 0, inside = 0, air = false, meOut = 0;
      for (let k = 0; k < 120 && !lands; k++) { R.step(1); calm(); if (air && !q.air) lands++; air = !!q.air; if (q.stomps > st0) break; if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) inside++; if (W.inTower(m0().pos.x, m0().pos.z, 0)?.key !== t.key) meOut++; }
      const res = { key: t.key, w: t.w, lands, inside, meOut, stomps: (q.stomps || 0) - st0, gap: +Math.hypot(q.pos.x - m0().pos.x, q.pos.z - m0().pos.z).toFixed(2), loaded: !!real(t.key) };
      q.air = null; q.pos.x += 5000; return res;
    } finally { Math.random = rnd; } })()`);
  ok(`#236 (A1): a Bouncer hopping in place on a tower's doorstep doesn't stomp player 1, 3 m inside (${r.stomps} stomps, ${r.gap} m apart as it lands)`, !r.none && r.loaded && r.lands === 1 && r.inside === 0 && r.meOut === 0 && r.stomps === 0 && r.gap < 4, r);

  // ---- #236 (Daniel's pick A1, literal: "no hop ever lands inside a tower. A player inside a tower is safe from Bouncers,
  // which hop at the door"). The chase-in case: player 1 3 m in from the door of a 12 m and a 16 m tower, held still with
  // full health, every other robot cleared each tick (calm() leaves the Copier's clones, and one wandering in and hitting
  // player 1 shoved them about), a glitched Bouncer 10 m out from the door on its middle line, stalking them, for 30 s, one tick at a time.
  // On main it hopped in onto player 1 (inside by about 2.5 s, then stomps). Now it must never be inside the tower and never
  // stomp player 1: each hop stops at the wall. Math.random is seeded for each run
  for (const W0 of [12, 16]) {
    r = await C.ev(String.raw`(() => { ${H} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 236; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz;
        const at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(h - 3), start = at(h + 10);
        pose(me.x, me.z, nx, nz); R.step(2); const p0 = { x: m0().pos.x, z: m0().pos.z }, meIn = W.inTower(p0.x, p0.z, 0)?.key === t.key;
        const s = R.spawn('bouncer', start.x + 30, start.z + 30), q = G.robots.find((o) => o.id === s.id);
        q.pos.x = start.x; q.pos.z = start.z; q.pos.y = W.h(start.x, start.z); q.legHeading = q.torsoYaw = Math.atan2(nx, nz); q.ai.mode = 'stalk'; q.ai.t = 0.6; q.ai.alert = 0;
        const st0 = q.stomps || 0, sp0 = q.hopStops || 0; let meOut = 0, inside = 0, firstIn = null, hops = 0, landsIn = 0, wasAir = false, engagedT = 0, moved = 0, maxB = -Infinity;
        const others = () => { for (const o of G.robots) if (o !== q && o.state === 'glitched' && Math.abs(o.pos.x - t.x) < 2000) { o.air = null; o.pos.x += 5000; } }; others();
        for (let k = 0; k < 1800; k++) { R.step(1); others(); const m = m0(); m.health = m.maxHealth || 100; moved = Math.max(moved, Math.hypot(m.pos.x - p0.x, m.pos.z - p0.z)); if (W.inTower(m.pos.x, m.pos.z, 0)?.key !== t.key) meOut++;
          if (q.ai.mode !== 'roam') engagedT++;
          const inT = W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key; if (inT) { inside++; if (firstIn == null) firstIn = +((k + 1) / 60).toFixed(2); }
          if (q.air && !wasAir) hops++;
          if (wasAir && !q.air && inT) landsIn++;
          wasAir = !!q.air; maxB = Math.max(maxB, h - loc(t, q.pos.x, q.pos.z).b); }
        const res = { key: P.key, w: t.w, meIn, inside, firstIn, hops, landsIn, stops: (q.hopStops || 0) - sp0, stomps: (q.stomps || 0) - st0, engagedT, moved: +moved.toFixed(2), meOut, deepest: +maxB.toFixed(2), mode: q.ai.mode, loaded: !!real(P.key) };
        q.air = null; q.pos.x += 5000; return res;
      } finally { Math.random = rnd; } })()`);
    ok(`#236 (A1): a Bouncer chasing player 1, who stands 3 m inside a ${W0} m tower's door, never lands inside and never stomps them in 30 s (${r.hops} times up, ${r.stops} stopped at the wall, ${r.landsIn} landings inside, ${r.inside} of 1800 ticks inside${r.firstIn != null ? ', first in at ' + r.firstIn + ' s' : ''}, ${r.stomps} stomps)`, !r.none && r.w === W0 && r.loaded && r.meIn && r.meOut === 0 && r.moved < 0.5 && r.engagedT > 0 && r.hops >= 1 && r.inside === 0 && r.landsIn === 0 && r.stomps === 0, r);
  }

  // ---- #236: and the player who comes back out is fair game again. A Bouncer put back at the door (keepOut) with player 1
  // out of the tower froze there: facing in, its way round (World.round) led past the door's wall circles, avoid() held its
  // heading in, and keepOut undid every step (one stood on the door plane for 60 s, player 1 12 m straight out). (1) Player 1
  // 3 m inside a 16 m tower, a Bouncer 10 m out, 10 s; then player 1 put outside at each of 4 spots and held there: stomped
  // again within 30 s. (2) Forced: a Bouncer in 'stalk' on a 12, 16 or 20 m tower's doorstep facing in, on the middle line
  // and 2 m off it, player 1 straight out, off to a side, or behind: never still (under 0.5 m moved, and never off the
  // ground) for 8 s, never inside, and it stomps player 1 within 40 s
  // (the Bouncer helpers, FZ: with the page helpers, above runLogic)
  r = await C.ev(String.raw`(() => { ${H} ${FZ} let P = null;
    for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 16); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    const rnd = Math.random; let sd = 243; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    try { const rows = [];
      for (const [a, b] of [[0, 12], [9, 9], [-9, 9], [14, 4]]) {
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
        const me = at(0, h - 3); pose(me.x, me.z, nx, nz); R.step(2); const q = bounce(at(0, h + 10), -nx, -nz);
        const w0 = watch(q, t, me, 600);
        // (#244: then put back at the door by keepOut, as only chance had it before, so the outcome doesn't hang on it: once
        // down, on the doorstep 2.6 m off the middle facing in, and a shove in through the door, player 1 still inside)
        for (let k = 0; k < 120 && q.air; k++) { pose(me.x, me.z, -nx, -nz); R.step(1); others(q, t); }
        const d = at(2.6, h + 0.05); q.pos.x = d.x; q.pos.z = d.z; q.pos.y = W.h(d.x, d.z); q.lift = 0; q.speed = 0; q.turnVel = 0; q.input.throttle = q.input.turn = 0; q.ai.think = 0; q.ai.wp = null; q.legHeading = q.torsoYaw = Math.atan2(nx, nz);
        q.ai.mode = 'stalk'; q.ai.t = 0.6; q.push.set(-nx * 6, 0, -nz * 6); const wk = watch(q, t, me, 1), kept = !q.air && wk.inside === 0 && Math.hypot(q.pos.x - d.x, q.pos.z - d.z) < 0.01;
        const w = watch(q, t, at(a, h + b), 1800, true); rows.push({ a, b, first: w0, kept, ...w, loaded: !!real(P.key) }); q.air = null; q.pos.x += 5000;
      }
      return { key: P.key, rows };
    } finally { Math.random = rnd; } })()`);
  ok(`#236: a Bouncer that hopped 10 s at a 16 m tower's door, player 1 inside, stomps them again once they're outside, at 4 spots (${(r.rows || []).map((q) => q.a + ',' + q.b + ': ' + (q.hitAt == null ? 'never in 30 s, at ' + q.end : q.hitAt + ' s')).join('; ')})`, !r.none && r.rows.length === 4 && r.rows.every((q) => q.loaded && q.first.inside === 0 && q.first.hitAt == null && q.kept && q.inside === 0 && q.hitAt != null), r);
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${FZ} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 243; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try { const rows = [];
        for (const a0 of [0, 2, -2]) for (const [a, b] of [[0, 12], [10, 8], [0, 'back']]) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
          const me = b === 'back' ? at(a, -(h + 12)) : at(a, h + b); pose(me.x, me.z, -nx, -nz); R.step(2); const q = bounce(at(a0, h + 0.05), -nx, -nz);
          rows.push({ a0, a, b, ...watch(q, t, me, 2400, true), loaded: !!real(P.key) }); q.air = null; q.pos.x += 5000;
        }
        return { key: P.key, rows };
      } finally { Math.random = rnd; } })()`);
    const bad = (r.rows || []).filter((q) => !q.loaded || q.inside || q.still >= 8 || q.hitAt == null);
    ok(`#236: a Bouncer on a ${W0} m tower's doorstep facing in, player 1 outside, doesn't freeze there: it goes for them (${(r.rows || []).length} places: ${bad.length} bad, longest still ${Math.max(0, ...(r.rows || []).map((q) => q.still))} s, ${(r.rows || []).filter((q) => q.hitAt != null).length} stomped player 1)`, !r.none && r.rows.length === 9 && !bad.length, bad.length ? bad : r);
  }

  // (3) And beside a wall with no door, its foe outside on that same side: World.round's corner was behind avoid()'s wall
  // circles there too (on main as well, now and then), and it stood facing the wall for good. Seen at two places of a 12 m
  // tower; the straight line to player 1 keeps out of the tower, so it hops at them
  r = await C.ev(String.raw`(() => { ${H} ${FZ} let P = null;
    for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 12); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    const rnd = Math.random; let sd = 243; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    try { const rows = [];
      for (const [a0, b0, a, b] of [[3, -8.3, 2.3, -16.1], [8.3, -3, 11.6, 1.7]]) {
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b });
        const me = at(a, b); pose(me.x, me.z, -nx, -nz); R.step(2); const [fx, fz] = b0 < -6 ? [nx, nz] : [nz, -nx], q = bounce(at(a0, b0), fx, fz);
        rows.push({ a0, b0, ...watch(q, t, me, 2400, true), loaded: !!real(P.key) }); q.air = null; q.pos.x += 5000;
      }
      return { key: P.key, rows };
    } finally { Math.random = rnd; } })()`);
  ok(`#236: a Bouncer beside a 12 m tower's wall facing it, player 1 outside on that side, goes for them (${(r.rows || []).map((q) => 'from ' + q.a0 + ',' + q.b0 + ': still ' + q.still + ' s at most, ' + (q.hitAt == null ? 'no stomp in 40 s' : 'stomped at ' + q.hitAt + ' s')).join('; ')})`, !r.none && r.rows.length === 2 && r.rows.every((q) => q.loaded && q.inside === 0 && q.still < 8 && q.hitAt != null), r);

  await saves(C, ok);
}

async function logic5(C, ok) {
  let r; await fresh(C);
  // ---- #208: on a sloped city block the mech stands on the floor the people stand on (no floating, no sinking). The
  // tower with the most slope under it (its hillside before flattening, World.baseH, over its walls) of the cities near
  // the start; the ground the mech walks on (World.h) across its inside against its floor; then a drive in on held keys
  r = await C.ev(String.raw`(() => { ${H} let best = null;
    for (let k = 0; k < 12; k++) { if (!goCity(k)) break;
      for (const t of [...W.chunks.values()].flatMap((ch) => ch.towers)) {
        const h = t.w / 2; let lo = 1e9, hi = -1e9;
        for (let a = -h; a <= h + 1e-6; a += h / 5) for (let b = -h; b <= h + 1e-6; b += h / 5) { const y = W.baseH(t.x + a, t.z + b); lo = Math.min(lo, y); hi = Math.max(hi, y); }
        if (!best || hi - lo > best.spread) best = { k, key: t.key, w: t.w, spread: hi - lo };
      } }
    if (!best) return { none: true };
    goCity(best.k); calm(); const T = real(best.key), t = tw(best.key), h = t.w / 2, m = m0();
    const floor = T.inner.position.y + 0.05;   // (the floor's top: its slab's middle 0.15 down, 0.4 thick)
    // the ground across the inside, against the floor
    let off = 0; for (let a = -h; a <= h + 1e-6; a += h / 8) for (let b = -h; b <= h + 1e-6; b += h / 8) off = Math.max(off, Math.abs(W.h(t.x + a, t.z + b) - floor));
    // drive in through the door (player 1 made ready first, #228)
    const drive = () => { const pre = ready(); pose(t.door.x + t.door.nx * 12, t.door.z + t.door.nz * 12, -t.door.nx, -t.door.nz); R.step(2);
      let inTicks = 0, mOff = 0; R.hold('KeyW', true);
      for (let i = 0; i < 600; i++) { R.step(1); calm(); if (W.inTower(m.pos.x, m.pos.z, 2.5)?.key === best.key) { inTicks++; mOff = Math.max(mOff, Math.abs(m.pos.y - floor)); if (inTicks > 40) break; } }
      R.hold('KeyW', false); R.step(5); return { pre, inTicks, mOff: +mOff.toFixed(3) }; };
    // #228: forced, player 1 knocked out cold just before (a fresh 8 s down clock, past the 6.8 s left in the run that
    // missed): the drive still gets in. Then the drive as #208 has it
    R.hurt(0, 1e6); const knocked = { down: m.state === 'down', ...drive() };
    const { pre, inTicks, mOff } = drive();
    // the people's feet on the floor too (from where they're drawn: a waving one bobs up to 6 cm)
    const feet = T.people.map((q) => +(q.g.position.y - floor).toFixed(3));
    return { key: best.key, w: best.w, spread: +best.spread.toFixed(2), off: +off.toFixed(3), feet, pre, inTicks, mOff, knocked }; })()`);
  ok(`#208: a tower on a sloped block (${r.spread} m of hillside across its ${r.w} m): the ground inside is its floor (${r.off} m off at most)`, !r.none && r.spread > 1 && r.off <= 0.06, r);
  ok(`#208: driven in, the mech stands on the floor its people stand on (${r.mOff} m off over ${r.inTicks} ticks inside)`, !r.none && r.inTicks > 20 && r.mOff <= 0.06 && r.feet.length && r.feet.every((f) => f >= -0.06 && f <= 0.12), r);
  ok(`#228: player 1 powered down just before the drive-in (${r.knocked?.pre?.downT} s on its clock): made ready first, it still drives into ${r.key} (${r.knocked?.inTicks} ticks inside, ${r.knocked?.mOff} m off the floor)`, !r.none && r.knocked.down && r.knocked.pre.state === 'down' && r.knocked.pre.downT >= 7 && r.knocked.inTicks > 20 && r.knocked.mOff <= 0.06, r.knocked);

  // ---- #208: every tower spot out to 40 chunks each way, the ring-side ones too (a ring's or a cave's blend once pulled
  // the corners of a tower's inside off its floor, by up to 3 m): the ground across the inside (a 13 x 13 grid) against
  // the ground at its middle, where its floor and people are drawn; and every ring's 26 m floor still flat (the ground's
  // formula across all of it; the drawn ground, 4 m triangles, inside a grid cell's diagonal of its edge)
  r = await C.ev(String.raw`(() => { ${H} const N = 40, Gr = R.WORLD.rings, Kc = R.WORLD.cave; let spots = 0, bad = [], worst = 0, nearRing = 0, nearCave = 0, rings = 0, ringOff = 0;
    for (let cx = -N; cx <= N; cx++) for (let cz = -N; cz <= N; cz++) {
      const g = W.ringAt(cx, cz), cv = W.cave(cx, cz);
      if (g) { rings++; for (let a = -Gr.flat; a <= Gr.flat; a += Gr.flat / 6) for (let b = -Gr.flat; b <= Gr.flat; b += Gr.flat / 6) { const d = Math.hypot(a, b); if (d <= Gr.flat) ringOff = Math.max(ringOff, Math.abs(W.rawH(g.x + a, g.z + b) - g.y), d <= Gr.flat - 6 ? Math.abs(W.h(g.x + a, g.z + b) - g.y) : 0); } }
      for (const p of W.cityPlan(cx, cz)) { if (!p.pad) continue; spots++;
        if (g && Math.hypot(p.x - g.x, p.z - g.z) < 70) nearRing++;
        if (cv && Math.hypot(p.x - cv.mx, p.z - cv.mz) < 75) nearCave++;
        const y0 = W.h(p.x, p.z), h = p.w / 2; let off = 0;
        for (let a = -h; a <= h + 1e-6; a += h / 6) for (let b = -h; b <= h + 1e-6; b += h / 6) off = Math.max(off, Math.abs(W.h(p.x + a, p.z + b) - y0));
        worst = Math.max(worst, off); if (off > 0.06) bad.push({ cx, cz, x: +p.x.toFixed(1), z: +p.z.toFixed(1), w: p.w, off: +off.toFixed(2) });
      } }
    return { spots, nearRing, nearCave, rings, ringOff: +ringOff.toFixed(3), worst: +worst.toFixed(3), bad: bad.slice(0, 5), nBad: bad.length }; })()`);
  ok(`#208: every tower spot in 81 x 81 chunks (${r.spots}, ${r.nearRing} within 70 m of a ring, ${r.nearCave} within 75 m of a cave): the ground inside is level with its middle (${r.worst} m off at most)`, r.spots > 1000 && r.nearRing > 0 && r.nBad === 0, r);
  ok(`#208: every ring's floor in those chunks (${r.rings}) is still flat (${r.ringOff} m off at most)`, r.rings > 0 && r.ringOff <= 0.06, r);

  // ---- #208 door (Daniel's pick A: 11 m on the 16 m and 20 m towers, 9.8 m on a 12 m one, the widest that fits between
  // its corners). For one tower of each size, from the cities out from the start: the doorway measured from the wall
  // circles themselves (the gap between the circles either side of the door's middle, on its face), the width the hooks
  // report, no wall circle outside the tower; the biggest robot that roams or guards the world fits through it; and a
  // mech (4.6 m across) driven straight in on held keys 2 m off the door's middle goes in without the wall moving it
  r = await C.ev(String.raw`(() => { ${H} const want = { 12: 9.8, 16: 11, 20: 11 }, picked = {};
    for (let k = 0; k < 30 && Object.keys(picked).length < 3; k++) { if (!goCity(k)) break;
      for (const t of R.worldTowers()) if (!picked[t.w]) picked[t.w] = { k, key: t.key }; }
    const RT = R.ROBOT_TYPES || {}, WR = R.WORLD.robots, kinds = [...WR.types, 'ninja', ...(R.WORLD.harder?.boss?.types || [])];
    const big = kinds.map((k) => [k, RT[k]?.spec?.radius]).filter(([, r]) => r > 0).sort((a, b) => b[1] - a[1])[0] || null;
    const res = [];
    for (const w of [12, 16, 20]) { const P = picked[w]; if (!P) { res.push({ w, none: true }); continue; }
      goCity(P.k); calm(); const t = tw(P.key), T = real(P.key), h = t.w / 2, m = m0();
      const obs = W.chunks.get(T.ch.key).obs.filter((o) => Math.abs(o.x - t.x) <= h + 3 && Math.abs(o.z - t.z) <= h + 3 && o.kind === 'rock' && o.r === WI.wallR);
      const face = obs.map((o) => ({ o, p: loc(t, o.x, o.z) })).filter(({ p }) => Math.abs(p.b - h) < 0.01);
      const lft = Math.max(...face.filter(({ p }) => p.a < 0).map(({ o, p }) => p.a + o.r)), rgt = Math.min(...face.filter(({ p }) => p.a > 0).map(({ o, p }) => p.a - o.r));
      const out = obs.filter((o) => { const p = loc(t, o.x, o.z); return Math.abs(p.a) > h + 0.01 || Math.abs(p.b) > h + 0.01; }).length;
      // drive in 2 m off the door's middle, straight at it
      const off = 2, ax = -t.door.nz, az = t.door.nx;
      const pre = ready(); pose(t.door.x + t.door.nx * 12 + ax * off, t.door.z + t.door.nz * 12 + az * off, -t.door.nx, -t.door.nz); R.step(2);
      let inAt = -1, drift = 0; R.hold('KeyW', true);
      for (let i = 0; i < 600 && inAt < 0; i++) { R.step(1); calm(); const p = loc(t, m.pos.x, m.pos.z); drift = Math.max(drift, Math.abs(p.a - off)); if (p.b < h - 4) inAt = i; }
      R.hold('KeyW', false); R.step(5);
      res.push({ w, key: P.key, gap: +(rgt - lft).toFixed(3), width: t.door.width, want: want[w], out, pre, inAt, drift: +drift.toFixed(3), inside: W.status().inTower === P.key });
    }
    return { res, big, mech: R.MECH?.radius ?? null }; })()`);
  for (const q of r.res) {
    ok(`#208: a ${q.w} m tower's doorway is ${q.want} m between its wall circles (measured ${q.gap}, reported ${q.width}), no wall circle outside the tower`, !q.none && Math.abs(q.gap - q.want) < 0.01 && Math.abs(q.width - q.want) < 0.01 && q.out === 0, q);
    ok(`#208: the biggest world robot (${r.big?.[0]}, ${r.big ? 2 * r.big[1] : '?'} m across) fits through a ${q.w} m tower's door (${q.gap} m)`, !q.none && r.big && q.gap > 2 * r.big[1], { q, big: r.big });
    ok(`#208: a mech driven straight in 2 m off the door's middle gets into a ${q.w} m tower untouched (in after ${q.inAt} ticks, pushed ${q.drift} m sideways)`, !q.none && q.inAt >= 0 && q.inside && q.drift < 0.05, q);
  }

  // ---- #217 (review of d53d014): a robot that notices a player while it's still inside a tower. A Charger (the one the
  // come-out check twice caught stuck in stalk) and a Bouncer, each put by the back wall of the nearest tower with player 1
  // 25 m behind that wall (well inside their notice: they engage at once, from inside): each comes out of the door within
  // 30 s instead of pushing on the back wall towards the player
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0], half = t.w / 2, nx = t.door.nx, nz = t.door.nz;
    const at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), me = at(-(half + 25));
    pose(me.x, me.z, nx, nz); R.step(2);
    const res = { key: t.key, w: t.w, runs: [] };
    for (const type of ['charger', 'bouncer']) {
      const p = at(-(half - 3)), s = R.spawn(type, p.x + 30, p.z + 30), q = G.robots.find((o) => o.id === s.id);
      q.pos.x = p.x; q.pos.z = p.z; q.ai.mode = 'stalk'; q.ai.t = 0.6; q.ai.alert = 0;
      let outAt = null, engagedT = 0, minB = Infinity;
      for (let k = 0; k < 360 && outAt == null; k++) { R.step(5); calm(); const m = m0(); m.health = m.maxHealth || 100; if (q.ai.mode !== 'roam') engagedT++;
        minB = Math.min(minB, (q.pos.x - t.x) * nx + (q.pos.z - t.z) * nz); if (!W.inTower(q.pos.x, q.pos.z, 0)) outAt = +((k + 1) * 5 / 60).toFixed(1); }
      const e = loc(t, q.pos.x, q.pos.z);
      res.runs.push({ type, outAt, engagedT, mode: q.ai.mode, minB: +minB.toFixed(2), end: { a: +e.a.toFixed(2), b: +e.b.toFixed(2) }, loaded: !!real(t.key) }); q.pos.x += 5000;
    }
    return res; })()`);
  ok(`#217: a Charger and a Bouncer that notice a player behind a tower's back wall while inside it come out of its door (${(r.runs || []).map((q) => q.type + ' out at ' + q.outAt + ' s').join(', ')})`, r.runs.length === 2 && r.runs.every((q) => q.outAt != null && q.outAt <= 30 && q.engagedT > 0 && q.loaded && Math.abs(q.end.a) < r.w / 2 + 1), r);

  // ---- #217 with #208's door widths: a 12 m tower's doorway is 9.8 m (World.doorW), not WORLD.inside.door's 11, and the
  // way out has to use it. (1) The hook: for each world robot kind, across the inside by the door (b from half - 3.9 to
  // half - 0.5, a out to 5 m less its radius: where an 11 m door would call it lined up), wayOut only sends it straight out
  // when its body clears the real doorway by 0.5 m (|a| + radius + 0.5 <= doorW / 2); otherwise to the middle first.
  // (2) In play: a Bouncer and a Charger put beside the door, by the side wall, come out through the doorway within 30 s
  // and stay out, never touching the doorway's two corner wall circles on the way through (clearance to them, less their
  // radius, while it is inside and wayOut is steering it; once out it turns back for its roam spot behind the tower, and
  // may brush the wall outside, which is ordinary roaming)
  r = await C.ev(String.raw`(() => { ${H} let P = null;
    for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === 12); if (t) P = { k, key: t.key }; }
    if (!P) return { none: true };
    goCity(P.k); calm(); R.step(2); const t = tw(P.key), T = real(P.key), h = t.w / 2, D = t.door.width, ax = -t.door.nz, az = t.door.nx, nx = t.door.nx, nz = t.door.nz;
    const at = (a, b) => ({ x: t.x + ax * a + nx * b, z: t.z + az * a + nz * b });
    const RT = R.ROBOT_TYPES || {}, hook = [];
    for (const type of R.WORLD.robots.types) { const rad = RT[type]?.spec?.radius; if (!(rad > 0) || D / 2 - rad - 0.5 < 0.5) continue;
      let out = 0, mid = 0, bad = [];
      for (let b = h - 3.9; b <= h - 0.5 + 1e-6; b += 0.2) for (let a = -(5 - rad); a <= 5 - rad + 1e-6; a += 0.1) {
        const p = at(a, b); if (!W.inTower(p.x, p.z, 0)) continue; const o = W.wayOut(p.x, p.z, rad); if (!o) continue;
        if (loc(t, o.x, o.z).b > h) { out++; if (Math.abs(a) + rad + 0.5 > D / 2 + 1e-6) bad.push({ a: +a.toFixed(2), b: +(b - h).toFixed(2) }); } else mid++;
      }
      hook.push({ type, rad, out, mid, nBad: bad.length, bad: bad.slice(0, 3) });
    }
    const me = at(0, -(h + 60)), behind = at(0, -(h + 8)); pose(me.x, me.z, nx, nz); R.step(2);
    const walls = W.chunks.get(T.ch.key).obs.filter((o) => o.kind === 'rock' && o.r === WI.wallR && Math.abs(o.x - t.x) <= h + 3 && Math.abs(o.z - t.z) <= h + 3);
    const corners = walls.filter((o) => { const p = loc(t, o.x, o.z); return Math.abs(p.b - h) < 0.01 && Math.abs(Math.abs(p.a) - (D / 2 + WI.wallR)) < 0.01; }), play = [];
    for (const type of ['bouncer', 'charger']) for (const side of [-1, 1]) {
      const s = R.spawn(type, t.x + 30, t.z + 30), q = G.robots.find((o) => o.id === s.id), rad = q.spec.radius, p = at(side * (D / 2 - rad - 0.2), h - 2);
      q.pos.x = p.x; q.pos.z = p.z; q.ai.mode = 'roam'; q.ai.alert = 0; q.ai.wp = { ...behind }; q.ai.wpT = 1e9; q.home = { ...behind };
      let outAt = null, back = 0, clear = Infinity, crossA = null, steered = 0;
      for (let k = 0; k < 420; k++) { R.step(5); calm(); m0().health = m0().maxHealth || 100; const inT = !!W.inTower(q.pos.x, q.pos.z, 0), lp = loc(t, q.pos.x, q.pos.z);
        if (inT && outAt == null) { steered++; for (const o of corners) clear = Math.min(clear, Math.hypot(q.pos.x - o.x, q.pos.z - o.z) - o.r - rad); }
        if (!inT && outAt == null) { outAt = +((k + 1) * 5 / 60).toFixed(1); crossA = +lp.a.toFixed(2); } else if (inT && outAt != null) back++; }
      play.push({ type, side, rad, outAt, crossA, back, clear: +clear.toFixed(3), steered, loaded: !!real(P.key) }); q.pos.x += 5000;
    }
    return { key: P.key, w: t.w, D, walls: walls.length, corners: corners.length, hook, play }; })()`);
  ok(`#217/#208: on a 12 m tower (${r.D} m door) wayOut sends a robot straight out only when its body clears the real doorway (${(r.hook || []).map((q) => q.type + ' ' + q.out + ' out / ' + q.mid + ' to the middle, ' + q.nBad + ' too far over').join('; ')})`, !r.none && r.D === 9.8 && r.hook.length >= 2 && r.hook.every((q) => q.nBad === 0 && q.out > 0 && q.mid > 0), r);
  ok(`#217/#208: a Bouncer and a Charger beside a 12 m tower's door, by its side wall, come out through the doorway and stay out without touching the doorway's corner wall circles on the way (${(r.play || []).map((q) => q.type + ' out at ' + q.outAt + ' s, ' + q.clear + ' m clear').join('; ')})`, !r.none && r.corners === 2 && r.play.length === 4 && r.play.every((q) => q.outAt != null && q.outAt <= 30 && q.back === 0 && q.loaded && q.steered > 0 && q.clear > 0.05 && Math.abs(q.crossA) + q.rad <= r.D / 2 + 0.05), r);

  // ---- #231: a Bouncer chasing a player who stands still behind a tower (its door facing the Bouncer) goes round the
  // tower, not in and out of the doorway. The reviewer's probe of #225: player 1 behind the back wall of a 12 m tower, a
  // Bouncer in stalk 8 m out from the door; on main it went in 19 times in 60 s and never got round. #238's review: with
  // player 1 close behind (10 or 14 m) the first fix circled a front corner for the whole minute, on 12, 16 and 20 m towers.
  // So: each tower size, player 1 10 and 14 m behind the back wall (and 20 m on the 12 m tower: further back is past the
  // Bouncer's 45 m notice on the bigger ones), held still with full health for 60 s, the other robots cleared. Each passes
  // when it walks in at the door at most once, never hops in, and gets round (past the back wall, or a hop onto player 1).
  // Hop-ins are counted apart from walking in: with player 1 this close to the back wall a spring off their head came down
  // inside before #236; now a hop stops at the wall (World.hopStop), so any hop-in fails. Math.random is seeded for each
  // run (timing still varies run to run)
  await check231(C, ok, [[12, 10], [12, 14]]);
  await saves(C, ok);
}

async function logic6(C, ok) {
  let r; await fresh(C);
  await check231(C, ok, [[12, 20], [16, 10], [16, 14], [20, 10], [20, 14]]);

  // ---- #222: the Copier and the towers. (1) Its saucer sent in from 30 m past the nearest tower's door side to player 1
  // standing 20 m behind its back wall, so the straight way in runs through the tower (at COPIER.fly, 16 m up, under every
  // roof: the lowest is 22 m), then (2) to player 1 standing in the middle of that tower: through every phase (in, scan,
  // print, out) its rim (COPIER.shield, the shield's reach) never comes within a tower's walls below its roof. (3) dropSpot
  // with every spot round player 1 blocked (one big made-up obstacle, for that call only) and the spot COPIER.drop m
  // right ahead of them 3 m inside the tower, where the old fallback printed the clone: the spot it gives is outside every tower
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const t = R.worldTowers(1)[0], T = real(t.key), half = t.w / 2, nx = t.door.nx, nz = t.door.nz, K = R.COPIER;
    const at = (b) => ({ x: t.x + nx * b, z: t.z + nz * b }), res = { key: t.key, w: t.w, top: +T.top.toFixed(1), runs: [] };
    const fly = (me, from) => {
      pose(me.x, me.z, nx, nz); R.step(2); const c = R.Copier.launch(0); R.step(1);
      if (from) c.pos.set(from.x, m0().pos.y + K.fly, from.z);
      const o = { phases: [], hits: 0, first: null, lowest: Infinity, ticks: 0 };
      for (let k = 0; k < 3000 && R.Copier.list.includes(c); k++) { R.step(1); calm(); m0().health = m0().maxHealth || 100; o.ticks++;
        if (o.phases.at(-1) !== c.phase) o.phases.push(c.phase);
        const q = W.inTower(c.pos.x, c.pos.z, -K.shield); if (q) o.lowest = Math.min(o.lowest, +(c.pos.y - q.top).toFixed(2));
        if (q && c.pos.y - 1 < q.top) { o.hits++; o.first ||= { phase: c.phase, x: +c.pos.x.toFixed(1), y: +c.pos.y.toFixed(1), z: +c.pos.z.toFixed(1), top: +q.top.toFixed(1) }; } }
      o.gone = !R.Copier.list.includes(c); if (!o.gone) R.Copier.remove(c);
      for (const q of G.robots) if (q.clone) q.pos.x += 5000;
      return o; };
    res.runs.push({ what: 'behind', ...fly(at(-(half + 20)), at(half + 30)) });
    res.runs.push({ what: 'inside', ...fly({ x: t.x, z: t.z }, null) });
    const b = at(-(half + K.drop - 3)); pose(b.x, b.z, nx, nz); const m = m0(), big = { x: m.pos.x, z: m.pos.z, r: 60, h: 1 };
    R.obstacles.push(big); let s; try { s = R.Copier.dropSpot(m); } finally { R.obstacles.splice(R.obstacles.indexOf(big), 1); }
    res.drop = { s, ahead: !!W.inTower(m.pos.x - Math.sin(m.legHeading) * K.drop, m.pos.z - Math.cos(m.legHeading) * K.drop, 0), inTower: W.inTower(s.x, s.z, 0)?.key ?? null };
    return res; })()`);
  for (const q of r.runs || []) ok(`#222: the Copier's saucer, player 1 ${q.what === 'behind' ? 'behind a tower from it' : 'inside the tower'}, never passes through a tower (${q.hits} ticks in one; lowest ${q.lowest} m over a roof; phases ${q.phases.join(' > ')})`, q.hits === 0 && q.phases.includes('scan') && q.phases.includes('out') && q.gone && q.lowest < Infinity, { key: r.key, w: r.w, top: r.top, ...q });
  ok(`#222: dropSpot's fallback (every spot round player 1 blocked, a tower ${r.drop?.ahead ? 'right ahead' : 'NOT ahead'}) is outside every tower (${JSON.stringify(r.drop?.s)} in ${r.drop?.inTower})`, r.drop && r.drop.ahead && r.drop.inTower === null, r.drop);

  // ---- #233: dropSpot's last fallback. Every one of its 48 tries made to fail (World.inTower stubbed, for those calls
  // only: the -4 m check each try makes says "in a tower"), with player 1 at three spots inside a 12 m tower not lined up
  // with its door (by a side wall, by the other side wall nearer the door, behind the middle): where the old fallback
  // (wayOut's first stop, 2.5 m inside the door wall) printed the clone inside the tower, the spot it gives is outside
  // every tower, and clear of them by the 4 m every other try keeps
  r = await C.ev(String.raw`(() => { ${H} goCity(); calm(); R.step(2); const ts = R.worldTowers(), t = ts.find((q) => q.w === 12) || ts[0]; if (!t) return { none: true };
    const half = t.w / 2, at = (a, b) => ({ x: t.x - t.door.nz * a + t.door.nx * b, z: t.z + t.door.nx * a + t.door.nz * b }), res = { key: t.key, w: t.w, drops: [] };
    const orig = W.inTower, T = real(t.key);
    for (const [a, b] of [[half - 2.5, 0], [-(half - 2.5), half - 3], [0, -3]]) {
      const p = at(a, b); pose(p.x, p.z, t.door.nx, t.door.nz); const m = m0(), inside = orig.call(W, m.pos.x, m.pos.z, 0)?.key ?? null;
      let s, stubbed = 0; W.inTower = function (x, z, mm = 0) { if (mm === -4) { stubbed++; return T; } return orig.call(this, x, z, mm); };
      try { s = R.Copier.dropSpot(m); } finally { W.inTower = orig; }
      res.drops.push({ a: +a.toFixed(1), b: +b.toFixed(1), inside, stubbed, s, inTower: W.inTower(s.x, s.z, 0)?.key ?? null, near: W.inTower(s.x, s.z, -4)?.key ?? null });
    }
    res.restored = W.inTower === orig;
    // and for every loaded tower: the spot that fallback gives for a player inside it (COPIER.out m past its door wall) is
    // clear of every tower by 4 m
    res.all = 0; res.bad = []; for (const q of [...W.chunks.values()].flatMap((ch) => ch.towers)) { res.all++; const ob = q.w / 2 + R.COPIER.out, x = q.x + q.nx * ob, z = q.z + q.nz * ob;
      if (W.inTower(x, z, -4)) res.bad.push({ key: q.key, x: +x.toFixed(1), z: +z.toFixed(1), hit: W.inTower(x, z, -4).key }); }
    return res; })()`);
  ok(`#233: dropSpot's last fallback (all 48 tries failed, player 1 inside a ${r.w} m tower off its door's line) is outside every tower (${(r.drops || []).map((q) => JSON.stringify(q.s) + ' in ' + q.inTower).join('; ')}); for each of the ${r.all} loaded towers its spot is 4 m clear of them all (${r.bad?.length} not)`,
    !r.none && r.restored && r.drops.length === 3 && r.drops.every((q) => q.inside === r.key && q.stubbed === 48 && q.inTower === null && q.near === null) && r.all > 0 && r.bad.length === 0, r);

  // ---- saves
  await saves(C, ok);
}

async function logic7(C, ok) {
  let r;
  // ---- #283: a downed robot of any kind stays out of a tower, not only a Bouncer. keepOut put back only roaming robots and
  // Bouncers, so player 1 driving past a downed robot on a doorstep pushed it in. Measured with this check on the game
  // before #291 (1514532): a Charger, clone or Knight inside for 92 to 443 ticks (the Knight longest), up to 0.12 m into a
  // wall circle (a clone 1.5 m off, 12 m tower); a Satellite or drone inside for 69 to 109 ticks. Each beaten through the
  // game's own path (R.damage) 0.6 m out, dead centre and 1.5 m off the door's middle line, player 1 12 m straight out on
  // that line on held keys for up to 10 s: never inside, never past the door plane, never into a wall circle (0.01 m
  // slack). Whether player 1 gets in is reported (a downed Knight, 7.8 m across, can fill a 12 m tower's 9.8 m doorway).
  // (#292) A Satellite and a drone too (a drone comes as a swarm of 6: the first is used, the rest beaten and sent away;
  // every spawned robot is left down 5 km off afterwards, since nothing sweeps a robot that isn't a chunk's). The flying
  // ones dipped into a doorway's wall circle while #259's slide moved them along the door face. (#301's review) This block
  // runs on its own fresh page, after the saves check: on the shared page, after the blocks above, the same Satellite row
  // went 0.085 m in for 6 ticks, 0.108 m for 9, or not in at all from one full run to the next. Most of those blocks step
  // the game with Math.random unseeded, so the robots and states they leave behind differ each run. On a fresh page it is
  // the same every run, in the full suite and alone. #306 (#301's own note): a Satellite 3, 3.5 and 4 m off the door's
  // middle line too. Measured with this check on the game before #306 (349b530), 12 m tower: a Satellite 0.085 m into a
  // wall circle for 6 ticks dead centre, 0.047 m for 5 at 1.5 m off, and 0.094, 0.112 and 0.116 m for 20, 29 and 25 ticks
  // at 3, 3.5 and 4 m off (offWalls left out every flier, so nothing moved a downed one back out of a corner circle);
  // nothing on the 16 and 20 m towers. Since #306 a downed flier is moved out as a ground robot is, so every row keeps the
  // 0.01 m slack at every tick
  await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
  await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
  for (const W0 of [12, 16, 20]) {
    r = await C.ev(String.raw`(() => { ${H} ${WALLGAP} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 283; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try { const rows = [];
        const list = ['charger', 'clone', 'knight', 'satellite', 'drone'].flatMap((type) => [0, 1.5].map((a0) => [type, a0])).concat([3, 3.5, 4].map((a0) => ['satellite', a0]));   // (#306: a Satellite further along the door face)
        for (const [type, a0] of list) {
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, at = (a, b) => ({ x: t.x - nz * a + nx * b, z: t.z + nx * a + nz * b }), m = m0();
          const me = at(0, h + 12); ready(); pose(me.x, me.z, -nx, -nz); R.step(2);
          const p = at(a0, h + 0.6), s0 = R.spawn(type, p.x + 30, p.z + 30), s = Array.isArray(s0) ? s0[0] : s0, q = G.robots.find((o) => o.id === s.id);
          const away = (o) => { if (!o) return; o.air = null; o.pos.x += 5000; if (o.state !== 'down') R.damage(o.id, 1e6); o.downT = 1e9; };   // (left down far off for good: an R.spawn robot has no chunk, so nothing sweeps it)
          if (Array.isArray(s0)) for (const e of s0.slice(1)) away(G.robots.find((x) => x.id === e.id));
          q.pos.x = p.x; q.pos.z = p.z; q.pos.y = W.h(p.x, p.z); q.speed = 0; q.legHeading = q.torsoYaw = Math.atan2(-nx, -nz); q.ai.alert = 0;
          R.damage(q.id, 1e6); q.downT = 60; const wasDown = q.state === 'down';
          let inAt = null, qIn = 0, minQ = Infinity, wallQ = Infinity, downAll = true, wallT = 0, wallEnd = Infinity;
          R.hold('KeyW', true);
          for (let i = 0; i < 600 && inAt == null; i++) {
            R.step(1); for (const o of G.robots) if (o !== q && o.wkey && o.state === 'glitched') o.pos.x += 5000; m.health = m.maxHealth;
            if (q.state !== 'down') downAll = false;
            if (W.inTower(q.pos.x, q.pos.z, 0)?.key === t.key) qIn++; minQ = Math.min(minQ, loc(t, q.pos.x, q.pos.z).b); wallEnd = wallGap(t, q); wallQ = Math.min(wallQ, wallEnd); if (wallEnd < -0.01) wallT++;
            const pm = loc(t, m.pos.x, m.pos.z); if (W.inTower(m.pos.x, m.pos.z, 0)?.key === t.key && pm.b < h - 4) inAt = +((i + 1) / 60).toFixed(2);
          }
          R.hold('KeyW', false);
          rows.push({ type, a0, wasDown, downAll, inAt, qIn, minQ: +minQ.toFixed(2), wallQ: +wallQ.toFixed(3), wallT, wallEnd: +wallEnd.toFixed(3), loaded: !!real(P.key) });
          away(q);
        }
        return { key: P.key, w: ${W0}, rows };
      } finally { Math.random = rnd; R.hold('KeyW', false); } })()`);
    ok(`#283: a downed Charger, clone, Knight, Satellite and drone on a ${W0} m tower's doorstep (dead centre and 1.5 m off; #306: a Satellite 3, 3.5 and 4 m off too), player 1 driving straight in: never inside, never into a wall circle (${(r.rows || []).map((q) => q.type + (q.a0 ? ' ' + q.a0 + ' m off' : '') + ': ' + q.qIn + ' ticks inside, closest to a wall circle ' + q.wallQ + ' m' + (q.wallT ? ' (' + q.wallT + ' ticks in)' : '') + ', ' + (q.inAt == null ? 'player 1 still out after 10 s' : 'player 1 in at ' + q.inAt + ' s')).join('; ')})`,
      !r.none && r.rows.length === 13 && r.rows.every((q) => q.loaded && q.wasDown && q.downAll && q.qIn === 0 && q.minQ >= r.w / 2 && q.wallQ >= -0.01), r);
  }

  // ---- #245: a squadmate whose leader goes past a tower goes round it and catches up (on a fresh page, after the saves
  // check, as fixing a robot saves the squad). It steered straight at its slot, so it stood behind the wall or walked in
  // at the door and stayed there
  // (the squad-fixing helper, SOLVE: with the page helpers, above runLogic)
  for (const [type, W0, how, SL] of [['bouncer', 12, 'moved', 0], ['charger', 16, 'moved', 0], ['bouncer', 16, 'walks round', 1], ['charger', 16, 'walks round', 0]]) {
    await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
    await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
    r = await C.ev(String.raw`(() => { ${H} ${SOLVE} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break; const t = R.worldTowers().find((q) => q.w === ${W0}); if (t) P = { k, key: t.key }; }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 245; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx;
        const at = (a, b) => ({ x: t.x + ax * a + nx * b, z: t.z + az * a + nz * b });
        // the leader 12 m in front of the door, facing away; the robot beaten and fixed beside it
        const p = at(0, h + 12); pose(p.x, p.z, nx, nz); R.step(1);
        const sp = at(6, h + 20), s = R.spawn(${JSON.stringify(type)}, sp.x, sp.z), q = G.robots.find((o) => o.id === s.id);
        R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); const solved = c.ok && solve(q.id);
        if (!G.squad.includes(q)) return { notMate: true, why: c.why, solved };
        q.ai.slot = ${SL}; R.manual(true); pose(p.x, p.z, nx, nz);
        const slot = () => { const m = m0(), hd = m.legHeading, [sx, sb] = [[-6, 7], [6, 7], [0, 12]][q.ai.slot % 3], fx = -Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = -Math.sin(hd);
          return { x: m.pos.x + rx * sx - fx * sb, z: m.pos.z + rz * sx - fz * sb }; };
        let sl = slot(); q.pos.x = sl.x; q.pos.z = sl.z; q.speed = 0; q.legHeading = m0().legHeading; R.step(30); calm();
        // the leader ends 14 m past the far wall, facing away: moved there, or walking twice round the tower first (7 m/s, a mech
        // with motor upgrades); the mate is in the tower once it's 1.5 m past a wall's line (not on the doorstep)
        const end = at(0, -h - 14), path = [];
        if (${JSON.stringify(how)} === 'walks round') { const E = h + 3.5, cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => at(a * E, b * E)); path.push(...cs, ...cs, end); }
        else pose(end.x, end.z, -nx, -nz);
        let wi = 0, stopT = path.length ? null : 0, reachT = null, inN = 0, inMax = 0, inAt = null, tick = 0;
        for (let k = 0; k < 60 * 120; k++) { tick++;
          if (wi < path.length) { const m = m0(), w = path[wi], dx = w.x - m.pos.x, dz = w.z - m.pos.z, d = Math.hypot(dx, dz), v = 7 / 60;
            if (d > v) pose(m.pos.x + dx / d * v, m.pos.z + dz / d * v, dx / d, dz / d);
            else if (++wi < path.length) pose(w.x, w.z, dx / (d || 1), dz / (d || 1));
            else { pose(w.x, w.z, -nx, -nz); stopT = tick; } }
          R.step(1); calm(); const m = m0(); m.health = m.maxHealth || 100;
          if (!G.squad.includes(q)) return { lost: true, tick };
          if (W.inTower(q.pos.x, q.pos.z, 1.5)) { inN++; if (inN > inMax) { inMax = inN; const dx = q.pos.x - t.x, dz = q.pos.z - t.z; inAt = { s: +(tick / 60).toFixed(1), a: +(dx * ax + dz * az).toFixed(1), b: +(dx * nx + dz * nz).toFixed(1), mode: q.ai.mode }; } } else inN = 0;
          if (stopT != null) { sl = slot(); if (Math.hypot(q.pos.x - sl.x, q.pos.z - sl.z) < 4) { reachT = +((tick - stopT) / 60).toFixed(1); break; } if (tick - stopT > 60 * 30) break; }
        }
        sl = slot();
        return { key: P.key, w: t.w, solved, slot: q.ai.slot, walkS: stopT ? +(stopT / 60).toFixed(1) : 0, reachT, inMaxS: +(inMax / 60).toFixed(1), inAt, offSlot: +Math.hypot(q.pos.x - sl.x, q.pos.z - sl.z).toFixed(1), mode: q.ai.mode };
      } finally { Math.random = rnd; } })()`);
    ok(`#245: a fixed ${type} in squad slot ${SL}, its leader in front of a ${W0} m tower's door, gets back to its slot within 15 s (${r.reachT ?? 'never'}) when the leader ${how === 'moved' ? 'is moved' : 'walks twice round the tower'} to 14 m past the far wall, never standing in the tower 2 s (longest ${r.inMaxS} s)`,
      !r.none && !r.notMate && !r.lost && r.reachT != null && r.reachT <= 15 && r.inMaxS < 2, r);
  }

  // ---- #245 (hand-back 1): player 1 standing with its back to a tower's side wall, slot 0 falling in the tower. The
  // pull-in moved the slot inside the back-off ring, so the mate rocked forever (follow pulling it in, back-off pushing it
  // out) and never went idle. It must go idle within 6 s and flip its throttle between forward and back at most 4 times
  // in 20 s (it flipped 24-39 times at 09e4a3d)
  for (const [type, gap] of [['charger', 4], ['charger', 5], ['charger', 6], ['bouncer', 4], ['bouncer', 5], ['bouncer', 6]]) {
    await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
    await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
    r = await C.ev(String.raw`(() => { ${H} ${SOLVE} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break;
        for (const t of R.worldTowers().filter((q) => q.w === 16)) for (const sd of [1, -1]) { if (P) break;
          const h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz * sd, az = nx * sd;
          const ok = [0, 7, -7, 14, -14].every((b) => !W.inTower(t.x + ax * (h + ${gap}) + nx * b, t.z + az * (h + ${gap}) + nz * b, -3));
          if (ok) P = { k, key: t.key, sd }; } }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 2451; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz * P.sd, az = nx * P.sd;
        // player 1 ${gap} m out from the side wall, facing straight away from it
        const p = { x: t.x + ax * (h + ${gap}), z: t.z + az * (h + ${gap}) }; pose(p.x, p.z, ax, az); R.step(1);
        const sp = { x: p.x + ax * 8, z: p.z + az * 8 }, s = R.spawn(${JSON.stringify(type)}, sp.x, sp.z), q = G.robots.find((o) => o.id === s.id);
        R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); const solved = c.ok && solve(q.id);
        if (!G.squad.includes(q)) return { notMate: true, why: c.why, solved };
        q.ai.slot = 0; R.manual(true); pose(p.x, p.z, ax, az);
        // the mate starts 13 m along the wall from player 1 on its slot's side, as far from the wall as player 1 is
        const m = m0(), hd = m.legHeading, rx = Math.cos(hd), rz = -Math.sin(hd);
        q.pos.x = p.x - rx * 13; q.pos.z = p.z - rz * 13; q.speed = 0; q.legHeading = hd; q.input.throttle = 0;
        let idleT = null, flips = 0, last = 0, lastFlipT = null;
        for (let k = 0; k < 60 * 20; k++) {
          R.step(1); calm(); m.health = m.maxHealth || 100;
          if (!G.squad.includes(q)) return { lost: true, k };
          const th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0;
          if (sg && last && sg !== last) { flips++; lastFlipT = +(k / 60).toFixed(1); } if (sg) last = sg;
          if (idleT == null && q.ai.mode === 'idle') idleT = +(k / 60).toFixed(1);
        }
        return { key: P.key, solved, idleT, flips, lastFlipT, mode: q.ai.mode, lead: +Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z).toFixed(1), inTower: !!W.inTower(q.pos.x, q.pos.z, 0) };
      } finally { Math.random = rnd; } })()`);
    ok(`#245: a fixed ${type} in slot 0, player 1 ${gap} m out from a 16 m tower's side wall facing away, goes idle within 6 s (${r.idleT ?? 'never'}) and flips throttle at most 4 times in 20 s (${r.flips})`,
      !r.none && !r.notMate && !r.lost && r.idleT != null && r.idleT <= 6 && r.flips <= 4 && r.mode === 'idle' && !r.inTower, r);
  }

  // ---- #245 (hand-back 2): a mate inside a tower its leader isn't in, player 1 standing still a few metres outside it.
  // The ring rule (hand-back 1) ran before the out-of-the-door rule, so the mate went idle in there and stayed. Two ways
  // in: placed 2.5 m inside a side wall, 3 m to its slot's side, with player 1 outside that wall facing away; and left
  // inside when player 1 walks out of the door (5.5 m/s) and stops on the door's line facing away. 16 and 20 m towers,
  // slots 0 and 1, gaps 3-5. It must be out of the tower (no more than 1.5 m past a wall's line, as above: the doorstep
  // counts as out) within 12 s, then idle and out at 20 s, flipping its throttle between forward and back at most 4 times
  // once out. (At 8636d69 all 16 fail: 24 of the 48 mates never get out, and Chargers at gap 3 rock or wander)
  for (const type of ['bouncer', 'charger']) {
    await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
    await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
    r = await C.ev(String.raw`(() => { ${H} ${SOLVE}
      const cases = []; for (const how of ['wall', 'door']) for (const w of [16, 20]) for (const slot of [0, 1]) for (const gap of [3, 4, 5]) cases.push({ how, w, slot, gap });
      // the spots round where player 1 stops clear of every tower by 3 m (sd: which side wall)
      const fits = (t, c, sd) => { const h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz * sd, az = nx * sd;
        const sp = c.how === 'wall' ? [0, 7, -7, 14, -14].map((b) => [ax * (h + c.gap) + nx * b, az * (h + c.gap) + nz * b])
          : [[0, 0], [7, 0], [-7, 0], [0, 7]].map(([a, b]) => [ax * a + nx * (h + c.gap + b), az * a + nz * (h + c.gap + b)]);
        return sp.every(([x, z]) => !W.inTower(t.x + x, t.z + z, -3)); };
      for (let k = 0; k < 30 && cases.some((c) => !c.P); k++) { if (!goCity(k)) break;
        for (const c of cases) if (!c.P) for (const t of R.worldTowers().filter((q) => q.w === c.w)) for (const sd of [1, -1]) if (!c.P && fits(t, c, sd)) c.P = { k, key: t.key, sd }; }
      const rnd = Math.random; let sd = 2452; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
        const c0 = cases.find((c) => c.P); if (!c0) return { none: true };
        goCity(c0.P.k); calm(); R.step(2); let atK = c0.P.k;
        // the robot beaten and fixed beside player 1, away from the towers
        { const t = tw(c0.P.key), h = t.w / 2, ax = -t.door.nz * c0.P.sd, az = t.door.nx * c0.P.sd, p = { x: t.x + ax * (h + c0.gap), z: t.z + az * (h + c0.gap) };
          pose(p.x, p.z, ax, az); R.step(1); }
        const p0 = m0().pos, s = R.spawn(${JSON.stringify(type)}, p0.x + 6, p0.z), q = G.robots.find((o) => o.id === s.id);
        R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const ch = R.choose(q.id, 'fix', 'Mate'); const solved = ch.ok && solve(q.id);
        if (!G.squad.includes(q)) return { notMate: true, why: ch.why, solved };
        R.manual(true);
        const res = [];
        for (const c of cases) {
          if (!c.P) { res.push({ ...c, none: true }); continue; }
          if (c.P.k !== atK) { goCity(c.P.k); atK = c.P.k; } calm();
          const t = tw(c.P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz * c.P.sd, az = nx * c.P.sd, m = m0();
          const inside = () => { const L = loc(t, q.pos.x, q.pos.z); return Math.abs(L.a) < h - 1.5 && Math.abs(L.b) < h - 1.5; };
          const place = (x, z) => { q.pos.x = x; q.pos.z = z; q.speed = 0; q.legHeading = m.legHeading; q.input.throttle = 0; q.ai.mode = 'idle'; };
          q.ai.slot = c.slot; let tick = 0;
          if (c.how === 'wall') {
            // player 1 gap m out from the side wall facing straight away; the mate 2.5 m inside that wall, 3 m to its slot's side
            const p = { x: t.x + ax * (h + c.gap), z: t.z + az * (h + c.gap) }; pose(p.x, p.z, ax, az);
            const hd = m.legHeading, rx = Math.cos(hd), rz = -Math.sin(hd), sx = [-3, 3][c.slot];
            place(t.x + ax * (h - 2.5) + rx * sx, t.z + az * (h - 2.5) + rz * sx);
          } else {
            // player 1 inside, 2 m out from the middle towards the door and facing it, the mate in its slot behind (in there too);
            // then player 1 walks out of the door and stops gap m out on its line, facing away
            pose(t.x + nx * 2, t.z + nz * 2, nx, nz);
            const hd = m.legHeading, rx = Math.cos(hd), rz = -Math.sin(hd), [sx, sb] = [[-6, 7], [6, 7]][c.slot];
            place(m.pos.x + rx * sx - nx * sb, m.pos.z + rz * sx - nz * sb);
            for (let k = 0; k < 30; k++) { R.step(1); calm(); m.health = m.maxHealth || 100; }
            const v = 5.5 / 60; let b = 2;
            while (b < h + c.gap) { b = Math.min(h + c.gap, b + v); pose(t.x + nx * b, t.z + nz * b, nx, nz); R.step(1); calm(); m.health = m.maxHealth || 100; }
          }
          const in0 = inside(), mx = m.pos.x, mz = m.pos.z; let outT = null, idleT = null, flips = 0, last = 0, everIn = in0, flipsAll = 0, lastA = 0;
          for (let k = 0; k < 60 * 20; k++) {
            R.step(1); calm(); m.health = m.maxHealth || 100;
            if (!G.squad.includes(q)) { res.push({ ...c, lost: true }); break; }
            { const th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0; if (sg && lastA && sg !== lastA) flipsAll++; if (sg) lastA = sg; }
            const inn = inside(); if (inn) { everIn = true; outT = null; } else if (outT == null) outT = +(k / 60).toFixed(1);
            if (outT != null) { const th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0; if (sg && last && sg !== last) flips++; if (sg) last = sg;
              if (idleT == null && q.ai.mode === 'idle') idleT = +(k / 60).toFixed(1); }
          }
          const L = loc(t, q.pos.x, q.pos.z);
          res.push({ ...c, key: c.P.key, in0, everIn, outT, idleT, flips, flipsAll, mode: q.ai.mode, inside: inside(), at: { a: +L.a.toFixed(1), b: +L.b.toFixed(1) }, lead: +Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z).toFixed(1), shoved: +Math.hypot(m.pos.x - mx, m.pos.z - mz).toFixed(2) });
        }
        return { solved, res };
      } finally { Math.random = rnd; } })()`);
    for (const how of ['wall', 'door']) for (const w of [16, 20]) for (const slot of [0, 1]) {
      const rs = (r.res || []).filter((x) => x.how === how && x.w === w && x.slot === slot);
      const good = (x) => !x.none && !x.lost && x.in0 && x.outT != null && x.outT <= 12 && !x.inside && x.mode === 'idle' && x.flips <= 4;
      ok(`#245: a fixed ${type} in slot ${slot} ${how === 'wall' ? `placed 2.5 m inside a ${w} m tower's side wall, player 1 outside it` : `left inside a ${w} m tower when player 1 walks out of the door and stops`} 3-5 m out facing away, is out within 12 s (${rs.map((x) => x.outT ?? 'never').join('/')}) and then idle outside, flipping throttle at most 4 times (${rs.map((x) => x.flips).join('/')})`,
        !r.none && !r.notMate && rs.length === 3 && rs.every(good), { none: r.none, notMate: r.notMate, rs });
    }
  }

  // ---- #262: player 1 walks into a 16 m tower through its door, a squadmate following. Its slot fell in the tower, so
  // World.round left that tower alone and the mate steered straight at the slot, into the wall: a Charger ended 19-21 m off
  // its slot outside, turning back and forth 36 times. Player 1 starts 12 m out in front of the door facing it, the mate
  // in its slot behind, walks in at 5.5 m/s and stops (just inside the door, in the middle, or in a back corner), facing
  // the way it walked. Within 15 s the mate must have settled for good (idle from then to 25 s) either inside the tower
  // or at a clear spot by its door (outside, in front of it), no more than 14 m from player 1, turning
  // hard one way then the other at most 6 times and flipping throttle at most 4 times in those 25 s
  for (const type of ['charger', 'bouncer']) {
    await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
    await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
    r = await C.ev(String.raw`(() => { ${H} ${SOLVE} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break;
        for (const t of R.worldTowers().filter((q) => q.w === 16)) { if (P) break; const h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx;
          const ok = [[0, 2], [0, 8], [0, 14], [0, 20], [0, 26], [6, 19], [-6, 19], [8, 20]].every(([a, b]) => !W.inTower(t.x + ax * a + nx * (h + b), t.z + az * a + nz * (h + b), -2));
          if (ok) P = { k, key: t.key }; } }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 262; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx;
        const at = (a, b) => ({ x: t.x + ax * a + nx * b, z: t.z + az * a + nz * b });
        const p0 = at(0, h + 12); pose(p0.x, p0.z, nx, nz); R.step(1);
        const sp = at(8, h + 20), s = R.spawn(${JSON.stringify(type)}, sp.x, sp.z), q = G.robots.find((o) => o.id === s.id);
        R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); const solved = c.ok && solve(q.id);
        if (!G.squad.includes(q)) return { notMate: true, why: c.why, solved };
        R.manual(true); const m = m0(), res = [];
        const slotAt = () => { const hd = m.legHeading, [sx, sb] = [[-6, 7], [6, 7], [0, 12]][q.ai.slot % 3], fx = -Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = -Math.sin(hd);
          return { x: m.pos.x + rx * sx - fx * sb, z: m.pos.z + rz * sx - fz * sb }; };
        for (const end of ['door', 'middle', 'corner L', 'corner R']) for (const slot of [0, 1, 2]) {
          calm(); q.ai.slot = slot; pose(p0.x, p0.z, -nx, -nz);
          const sl = slotAt(); q.pos.x = sl.x; q.pos.z = sl.z; q.speed = 0; q.legHeading = m.legHeading; q.input.throttle = 0; q.ai.mode = 'idle';
          for (let k = 0; k < 60; k++) { R.step(1); calm(); m.health = m.maxHealth || 100; }
          // the walk: along the door's line to its stop (or to the middle, then on to a back corner, 4.5 m in from both walls:
          // at 5 m the walls held player 1 back short of it); it must get there
          const path = end === 'door' ? [at(0, h - 3)] : end === 'middle' ? [at(0, 0)] : [at(0, 0), at((end === 'corner L' ? 1 : -1) * (h - 3.5), -(h - 3.5))];
          let wi = 0, walk = 0; const v = 5.5 / 60;
          while (wi < path.length && walk++ < 60 * 20) { const w = path[wi], dx = w.x - m.pos.x, dz = w.z - m.pos.z, d = Math.hypot(dx, dz);
            if (d > v) pose(m.pos.x + dx / d * v, m.pos.z + dz / d * v, dx / d, dz / d); else { pose(w.x, w.z, dx / (d || 1), dz / (d || 1)); wi++; }
            R.step(1); calm(); m.health = m.maxHealth || 100; if (!G.squad.includes(q)) break; }
          const reached = wi >= path.length, PL = loc(t, m.pos.x, m.pos.z), p1 = { a: +PL.a.toFixed(1), b: +PL.b.toFixed(1) };
          let idleAt = null, tflips = 0, tlast = 0, flips = 0, last = 0;
          for (let k = 0; k < 60 * 25; k++) {
            R.step(1); calm(); m.health = m.maxHealth || 100;
            if (!G.squad.includes(q)) break;
            const tu = q.input.turn, ts = tu > 0.5 ? 1 : tu < -0.5 ? -1 : 0; if (ts && tlast && ts !== tlast) tflips++; if (ts) tlast = ts;
            const th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0; if (sg && last && sg !== last) flips++; if (sg) last = sg;
            if (q.ai.mode === 'idle') { if (idleAt == null) idleAt = +(k / 60).toFixed(1); } else idleAt = null;
          }
          const L = loc(t, q.pos.x, q.pos.z), inside = W.inTower(q.pos.x, q.pos.z, 0) === real(t.key) || (Math.abs(L.a) < h && Math.abs(L.b) < h);
          const byDoor = !inside && L.b >= h - 0.5 && Math.abs(L.a) <= h, s2 = slotAt();
          res.push({ end, slot, reached, p1, lost: !G.squad.includes(q), idleAt, tflips, flips, inside, byDoor, at: { a: +L.a.toFixed(1), b: +L.b.toFixed(1) },
            lead: +Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z).toFixed(1), offSlot: +Math.hypot(q.pos.x - s2.x, q.pos.z - s2.z).toFixed(1), mode: q.ai.mode });
        }
        return { key: P.key, solved, res };
      } finally { Math.random = rnd; } })()`);
    for (const end of ['door', 'middle', 'corner L', 'corner R']) {
      const rs = (r.res || []).filter((x) => x.end === end);
      const good = (x) => x.reached && !x.lost && x.idleAt != null && x.idleAt <= 15 && (x.inside || x.byDoor) && x.lead <= 14 && x.tflips <= 6 && x.flips <= 4;
      ok(`#262: a fixed ${type} (slots 0/1/2) following player 1 into a 16 m tower through its door, player 1 stopping ${end === 'door' ? 'just inside the door' : end === 'middle' ? 'in the middle' : 'in a back corner (' + end.slice(-1) + ')'}, settles inside or by the door within 15 s (${rs.map((x) => x.idleAt ?? 'never').join('/')}; ${rs.map((x) => x.inside ? 'in' : x.byDoor ? 'door' : 'OUT').join('/')}; ${rs.map((x) => x.lead).join('/')} m from player 1), turning back and forth at most 6 times (${rs.map((x) => x.tflips).join('/')})`,
        !r.none && !r.notMate && rs.length === 3 && rs.every(good), { none: r.none, notMate: r.notMate, key: r.key, rs });
    }
  }
  // ---- #262 (#284's review): a full squad, a Charger, a Bouncer and a Sniper in slots 0, 1 and 2, following player 1 into
  // a 16 or 20 m tower. Every mate aimed at the one spot in front of the door, and the first one lined up stopped in the
  // doorway, so the later ones drove circles round that spot for good (player 1 just inside the door) or ran up and down
  // outside the front wall (player 1 in a back corner or at the back wall). Player 1 starts 12 m out in front of the door
  // (or 10 m out and 9 m to the side, coming in at an angle; or 2 m out and 10 m past the tower's side, coming along its
  // front wall), the mates in their slots behind, walks in at 5.5 m/s (to 4 m out in front of the door first, from an
  // angle or the side) and stops. Within 15 s each mate must have settled for good (idle from then to 25 s), either inside the tower no more than
  // 14 m from player 1, or at a clear spot by the door (outside, in front of it, within the door's width + 6 m to either
  // side and 12 m out), turning hard back and forth at most 6 times and flipping throttle at most 4 times in those 25 s
  for (const W0 of [16, 20]) {
    await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
    await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
    r = await C.ev(String.raw`(() => { ${H} ${SOLVE} let P = null;
      for (let k = 0; k < 30 && !P; k++) { if (!goCity(k)) break;
        for (const t of R.worldTowers().filter((q) => q.w === ${W0})) { if (P) break; const h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx;
          const ok = [[0, 2], [0, 8], [0, 14], [0, 20], [0, 26], [6, 19], [-6, 19], [8, 20], [9, 10], [9, 16], [12, 14], [14, 8], [-10, 6], [10, 6], [${W0 / 2 + 5}, 2], [${W0 / 2 + 10}, 2]].every(([a, b]) => !W.inTower(t.x + ax * a + nx * (h + b), t.z + az * a + nz * (h + b), -2));
          if (ok) P = { k, key: t.key }; } }
      if (!P) return { none: true };
      const rnd = Math.random; let sd = 284; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      try {
        for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
        goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx;
        const at = (a, b) => ({ x: t.x + ax * a + nx * b, z: t.z + az * a + nz * b });
        const qs = [], why = [];
        for (const [i, type] of ['charger', 'bouncer', 'sniper'].entries()) {
          const sp = at(-8 + 8 * i, h + 22), s = R.spawn(type, sp.x, sp.z), q = G.robots.find((o) => o.id === s.id);
          R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); solve(q.id);
          if (!G.squad.includes(q)) why.push(type + ': ' + c.why); qs.push(q);
        }
        if (why.length) return { notMate: why };
        R.manual(true); const m = m0(), res = [], dw = t.doorW ?? W.doorW(t.w);
        const slotAt = (q) => { const hd = m.legHeading, [sx, sb] = [[-6, 7], [6, 7], [0, 12]][q.ai.slot % 3], fx = -Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = -Math.sin(hd);
          return { x: m.pos.x + rx * sx - fx * sb, z: m.pos.z + rz * sx - fz * sb }; };
        for (const [from, end] of [['front', 'door'], ['angle', 'door'], ['angle', 'corner R'], ['angle', 'back wall'], ['side', 'corner R'], ['side', 'back wall']]) {
          calm(); const FR = { front: [0, 12], angle: [9, 10], side: [h + 10, 2] }[from], p0 = at(FR[0], h + FR[1]), d0 = { x: at(0, h).x - p0.x, z: at(0, h).z - p0.z }, n0 = Math.hypot(d0.x, d0.z);
          pose(p0.x, p0.z, d0.x / n0, d0.z / n0);
          for (const [i, q] of qs.entries()) { q.ai.slot = i; const sl = slotAt(q); q.pos.x = sl.x; q.pos.z = sl.z; q.speed = 0; q.legHeading = m.legHeading; q.input.throttle = 0; q.ai.mode = 'idle'; }
          for (let k = 0; k < 60; k++) { R.step(1); calm(); m.health = m.maxHealth || 100; }
          // the walk: to the doorway, then to its stop (just inside the door; a back corner, 4.5 m in from both walls; or the
          // middle of the back wall, 3.5 m in from it); it must get there
          const stop = end === 'door' ? [at(0, h - 3)] : end === 'corner R' ? [at(0, 0), at(-(h - 4.5), -(h - 4.5))] : [at(0, 0), at(0, -(h - 3.5))];
          const path = [...(from !== 'front' ? [at(0, h + 4), at(0, h + 1)] : []), ...stop];
          let wi = 0, walk = 0; const v = 5.5 / 60;
          while (wi < path.length && walk++ < 60 * 20) { const w = path[wi], dx = w.x - m.pos.x, dz = w.z - m.pos.z, d = Math.hypot(dx, dz);
            if (d > v) pose(m.pos.x + dx / d * v, m.pos.z + dz / d * v, dx / d, dz / d); else { pose(w.x, w.z, dx / (d || 1), dz / (d || 1)); wi++; }
            R.step(1); calm(); m.health = m.maxHealth || 100; }
          const reached = wi >= path.length, PL = loc(t, m.pos.x, m.pos.z), p1 = { a: +PL.a.toFixed(1), b: +PL.b.toFixed(1) };
          const S = qs.map(() => ({ idleAt: null, tflips: 0, tlast: 0, flips: 0, last: 0 }));
          for (let k = 0; k < 60 * 25; k++) {
            R.step(1); calm(); m.health = m.maxHealth || 100;
            for (const [i, q] of qs.entries()) { const s = S[i];
              const tu = q.input.turn, ts = tu > 0.5 ? 1 : tu < -0.5 ? -1 : 0; if (ts && s.tlast && ts !== s.tlast) s.tflips++; if (ts) s.tlast = ts;
              const th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0; if (sg && s.last && sg !== s.last) s.flips++; if (sg) s.last = sg;
              if (q.ai.mode === 'idle') { if (s.idleAt == null) s.idleAt = +(k / 60).toFixed(1); } else s.idleAt = null; }
          }
          res.push({ from, end, reached, p1, rs: qs.map((q, i) => { const L = loc(t, q.pos.x, q.pos.z), inside = W.inTower(q.pos.x, q.pos.z, 0) === real(t.key) || (Math.abs(L.a) < h && Math.abs(L.b) < h);
            const byDoor = !inside && L.b >= h - 0.5 && L.b <= h + 12 && Math.abs(L.a) <= dw / 2 + 6;
            return { type: q.type, slot: q.ai.slot, lost: !G.squad.includes(q), idleAt: S[i].idleAt, tflips: S[i].tflips, flips: S[i].flips, inside, byDoor,
              at: { a: +L.a.toFixed(1), b: +L.b.toFixed(1) }, lead: +Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z).toFixed(1), mode: q.ai.mode }; }) });
        }
        return { key: P.key, res };
      } finally { Math.random = rnd; } })()`);
    for (const [from, end] of [['front', 'door'], ['angle', 'door'], ['angle', 'corner R'], ['angle', 'back wall'], ['side', 'corner R'], ['side', 'back wall']]) {
      const x = (r.res || []).find((y) => y.from === from && y.end === end), rs = x?.rs || [];
      const good = (q) => !q.lost && q.idleAt != null && q.idleAt <= 15 && ((q.inside && q.lead <= 14) || q.byDoor) && q.tflips <= 6 && q.flips <= 4;
      ok(`#262: a full squad (Charger, Bouncer, Sniper in slots 0/1/2) following player 1 into a ${W0} m tower ${from === 'front' ? 'from in front' : from === 'angle' ? 'at an angle' : 'from the side'}, player 1 stopping ${end === 'door' ? 'just inside the door' : end === 'corner R' ? 'in a back corner' : 'at the back wall'}, each settles inside or by the door within 15 s (${rs.map((q) => q.idleAt ?? 'never').join('/')}; ${rs.map((q) => q.inside ? 'in' : q.byDoor ? 'door' : 'OUT').join('/')}; ${rs.map((q) => q.lead).join('/')} m from player 1), turning back and forth at most 6 times (${rs.map((q) => q.tflips).join('/')}), throttle flips at most 4 (${rs.map((q) => q.flips).join('/')})`,
        !r.none && !r.notMate && x?.reached && rs.length === 3 && rs.every(good), { none: r.none, notMate: r.notMate, key: r.key, x });
    }
  }
  // ---- #270: player 1 walks out of a tower's door (5.5 m/s) from 2 m in from its middle, its mates in their slots behind
  // (in the tower too), stops on the door's line and turns to face one way. Follow and back off took turns for good: a
  // Charger stuck 2.5 m inside behind player 1 standing 2 m out of a 16 or 20 m tower's door (gap 2), forward and back
  // 20-60 times in 20 s; a Bouncer in slot 0 (alone, or with a Charger in slot 1) with player 1 facing the tower, 40-50
  // (2 m out: stuck behind player 1; 5 or 8 m out: at the back-off ring in front of player 1, its way to its slot past
  // player 1), and the same alone 5 m out facing right. Watching 20 s with player 1 standing still: each mate idle within 12 s and idle from then on, its throttle
  // flipping between forward and back at most 4 times. Then player 1 walks on 12 m straight out from the door: within
  // 10 s each mate is back within 3 m of its slot (out of the tower) and idle
  {
    const CASES = [[16, 'C', 2, 'away'], [16, 'C', 2, 'right'], [20, 'C', 2, 'away'], [20, 'C', 2, 'left'], [16, 'B', 5, 'right'], [20, 'B', 2, 'toward'],
      [16, 'BC', 2, 'toward'], [20, 'BC', 2, 'toward'], [20, 'BC', 5, 'toward'], [20, 'BC', 8, 'toward'],
      // (PR #294's review: one after the other on the same mates, as their own run. After the first, the Charger stopped in its
      // slot in front of player 1 facing the tower; player 1 turning round and walking on past it left it ahead of player 1
      // with its slot behind, out in the open: it rocked there and was held 12 m off its slot for good)
      [16, 'BC', 0, 'away', 'pair'], [16, 'BC', 0, 'toward', 'pair']];
    for (const [W0, set, cs] of [16, 20].flatMap((w) => ['C', 'B', 'BC'].flatMap((s) => [undefined, 'pair'].map((g) => [w, s, CASES.filter((c) => c[0] === w && c[1] === s && c[4] === g)]))).filter((x) => x[2].length)) {
      const def = { C: [['charger', 0]], B: [['bouncer', 0]], BC: [['bouncer', 0], ['charger', 1]] }[set];
      await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
      await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
      r = await C.ev(String.raw`(() => { ${H} ${SOLVE}
        const CS = ${JSON.stringify(cs)}, DEF = ${JSON.stringify(def)}; let P = null;
        const fits = (t) => { const h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx, sp = [];
          for (let b = 2; b <= 30; b += 4) for (const a of [-12, -6, 0, 6, 12]) sp.push([a, b]);
          return sp.every(([a, b]) => !W.inTower(t.x + ax * a + nx * (h + b), t.z + az * a + nz * (h + b), -2)); };
        for (let k = 0; k < 40 && !P; k++) { if (!goCity(k)) break; for (const t of R.worldTowers().filter((q) => q.w === ${W0})) if (!P && fits(t)) P = { k, key: t.key }; }
        if (!P) return { none: true };
        const rnd = Math.random; let sd = 270; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
        try {
          for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx, RT = real(P.key);
          const at = (a, b) => ({ x: t.x + ax * a + nx * b, z: t.z + az * a + nz * b });
          const qs = [], why = [];
          for (const [i, [type]] of DEF.entries()) {
            const sp = at(-8 + 8 * i, h + 30), s = R.spawn(type, sp.x, sp.z), q = G.robots.find((o) => o.id === s.id);
            R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); solve(q.id);
            if (!G.squad.includes(q)) why.push(type + ': ' + c.why); qs.push(q);
          }
          if (why.length) return { notMate: why };
          R.manual(true); const m = m0(), res = [];
          const tick = () => { R.step(1); calm(); m.health = m.maxHealth || 100; };
          const slotAt = (q) => { const hd = m.legHeading, [sx, sb] = [[-6, 7], [6, 7], [0, 12]][q.ai.slot % 3], fx = -Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = -Math.sin(hd);
            return { x: m.pos.x + rx * sx - fx * sb, z: m.pos.z + rz * sx - fz * sb }; };
          const walk = (b0, b1, F) => { const v = 5.5 / 60; let b = b0; while (b < b1) { b = Math.min(b1, b + v); const p = at(0, b); pose(p.x, p.z, F[0], F[1]); tick(); } };
          for (const [, , gap, face] of CS) {
            calm(); pose(at(0, 2).x, at(0, 2).z, nx, nz);
            // the mates in their slots behind, pulled in towards player 1 until they're in the tower clear of its walls
            for (const [i, q] of qs.entries()) { q.ai.slot = DEF[i][1]; q.ai.hold = null; q.ai.rock = null; const s = slotAt(q); let x = s.x, z = s.z;
              for (let k = 0; k < 12 && W.inTower(x, z, -(q.spec.radius + 1.5)) !== RT; k++) { x += (m.pos.x - x) / (12 - k); z += (m.pos.z - z) / (12 - k); }
              q.pos.x = x; q.pos.z = z; q.speed = 0; q.legHeading = m.legHeading; q.input.throttle = 0; q.ai.mode = 'idle'; }
            for (let k = 0; k < 30; k++) tick();
            walk(2, h + gap, [nx, nz]);
            const F = { away: [nx, nz], toward: [-nx, -nz], left: [-ax, -az], right: [ax, az] }[face], p = at(0, h + gap); pose(p.x, p.z, F[0], F[1]);
            const S = qs.map(() => ({ idleAt: null, flips: 0, last: 0 }));
            for (let k = 0; k < 60 * 20; k++) { tick();
              for (const [i, q] of qs.entries()) { const s = S[i], th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0;
                if (sg && s.last && sg !== s.last) s.flips++; if (sg) s.last = sg;
                if (q.ai.mode === 'idle') { if (s.idleAt == null) s.idleAt = +(k / 60).toFixed(1); } else s.idleAt = null; } }
            const stand = qs.map((q, i) => { const L = loc(t, q.pos.x, q.pos.z); return { type: q.type, slot: q.ai.slot, lost: !G.squad.includes(q), idleAt: S[i].idleAt, flips: S[i].flips, mode: q.ai.mode,
              at: { a: +L.a.toFixed(1), b: +L.b.toFixed(1) }, lead: +Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z).toFixed(1) }; });
            // player 1 walks on, 12 m straight out from the door, and stops facing away from it
            walk(h + gap, h + gap + 12, [nx, nz]);
            let backAt = null;
            for (let k = 0; k < 60 * 10 && backAt == null; k++) { tick();
              if (qs.every((q) => { const s = slotAt(q); return q.ai.mode === 'idle' && Math.hypot(q.pos.x - s.x, q.pos.z - s.z) < 3 && !W.inTower(q.pos.x, q.pos.z, 0); })) backAt = +(k / 60).toFixed(1); }
            const after = backAt != null ? undefined : qs.map((q) => { const s = slotAt(q), L = loc(t, q.pos.x, q.pos.z); return { mode: q.ai.mode, held: !!q.ai.hold, offSlot: +Math.hypot(q.pos.x - s.x, q.pos.z - s.z).toFixed(1), at: { a: +L.a.toFixed(1), b: +L.b.toFixed(1) } }; });
            res.push({ gap, face, stand, backAt, after });
          }
          return { key: P.key, res };
        } finally { Math.random = rnd; } })()`);
      for (const [i, [, , gap, face]] of cs.entries()) {
        const x = r.res?.[i], rs = x?.stand || [];
        const good = (q) => !q.lost && q.idleAt != null && q.idleAt <= 12 && q.mode === 'idle' && q.flips <= 4;
        ok(`#270: ${set === 'C' ? 'a fixed Charger' : set === 'B' ? 'a fixed Bouncer in slot 0' : 'a fixed Bouncer in slot 0 and a Charger in slot 1'}, player 1 walking out of a ${W0} m tower's door and stopping ${gap} m out facing ${face === 'toward' ? 'the tower' : face}, ${rs.length > 1 ? 'each settles' : 'settles'} within 12 s (${rs.map((q) => q.idleAt ?? 'never').join('/')}) and stays settled, throttle flips at most 4 in 20 s (${rs.map((q) => q.flips).join('/')}); once player 1 walks on, back in ${rs.length > 1 ? 'their slots' : 'its slot'} within 10 s (${x?.backAt ?? 'never'})`,
          !r.none && !r.notMate && rs.length === def.length && rs.every(good) && x.backAt != null, { none: r.none, notMate: r.notMate, key: r.key, x });
      }
    }
  }
}

async function logic8(C, ok) {
  let r;
  // ---- #304 (PR #294's last review): player 1 stands gap m out from a tower's door facing the tower, the mates in their
  // slots (standing there `st` s), then turns to face away and walks out (5.5 m/s), stopping 4, 8 and 11 m out from the
  // door, 15 s each. A Ninja rocked at the 8 m stop (still by the tower) and was held there 11-15 m off its slot, alone and
  // with a Charger and a Bouncer, though player 1 had walked on well past 1.5 m since turning round. Decision (a) only
  // accepts a mate parked off its slot until player 1 moves 1.5 m after turning round: from then on, no mate is held more
  // than 6 m off its slot, and at the 8 and 11 m stops no mate rocks (no throttle flip in the stop's last 7 s). The lone
  // Ninja is in slot 1 on the second 12 m tower that fits (the one place a lone Ninja was held there in a sweep of four
  // towers and three slots), and in slot 0 on the first; `ti` picks the tower.
  // PR #309's review: player 1 3 m out from the door and 4 m across from its line (A, the cases' 7th: across, the 8th: the
  // stops, m out from the door), stopping 2, 4 and 8 m from where it turned. Not held any more, a Charger left in front of
  // player 1 walked at player 1 at the 2 m stop, backed off at the ring and came on again for good (13 throttle flips, 6
  // late), 14 m off its slot, alone and in the squad; and every stop more than 1.5 m from where player 1 turned is
  // rock-checked (only the 8 and 11 m stops were, so no row looked at the 4 m stop with player 1 4 m on)
  // #317: the cases' 9th, how long each stop is (15 s if left out; the late flips are the last 7 s). Player 1 at a 20 m
  // tower's door and 4 m across, and at a 16 m one and 2 m across, stopping 8 m out: the Ninja's slot, pulled in off the
  // wall, was 2-3 m from it as it came by, and it went round and round it (round's corner taking it off 8-11 m and back),
  // idle only after 30-40 s or never in a 90 s stop; 45 s stops, so one that goes idle and then off again shows. And a
  // 16 m tower 4 m across, player 1 turning 3 and 6 m out: going round player 1 without turning straight for the circle
  // when its way is well off its nose (or bent in at player 1), the Ninja and the Charger took 11-12 s to settle.
  // PR #334's review: player 1 4.5 m out, 3 m across from a 12 m tower (15 and 45 s stops) and 1 m across from a 20 m one,
  // stopping 6.5, 8.5 and 12.5 m out: stopping 3 m short of its pulled slot with no tower in its way, the Ninja stood in the
  // way of the others, and the Charger went round them by the doorway, idle only from 14-18 s (the Bouncer 10-13 s)
  {
    const CASES = [[12, 'N', 3, 1, 1, 15], [12, 'N', 3, 0, 0, 15], [12, 'NCB', 3, 0, 0, 15], [12, 'NCB', 0, 0, 0, 3], [20, 'NCB', 0, 0, 0, 15], [20, 'NCB', 3, 0, 0, 15],
      [12, 'C', 3, 0, 1, 15, 4, [5, 7, 11]], [12, 'NCB', 3, 0, 0, 15, 4, [5, 7, 11]],
      [12, 'NCB', 0, 0, 0, 15, -4, [2, 4, 8]], [12, 'NCB', 0, 0, 0, 15, 4, [2, 4, 8]], [16, 'NCB', 3, 0, 0, 15, -6, [5, 7, 11]], [12, 'NCB', 3, 0, 0, 15, -4, [5, 7, 11]], [20, 'NCB', 0, 0, 0, 15, 2, [2, 4, 8]],
      [16, 'NCB', 6, 0, 0, 15, -2, [8, 10, 14]], [20, 'NCB', 6, 0, 0, 15, -6, [8, 10, 14]],
      [20, 'NCB', 0, 0, 0, 15, 4, [2, 4, 8], 45], [16, 'NCB', 0, 0, 0, 15, 2, [2, 4, 8], 45], [16, 'NCB', 3, 0, 0, 15, 4, [5, 7, 11]], [16, 'NCB', 6, 0, 0, 15, 4, [8, 10, 14]],
      [12, 'NCB', 4.5, 0, 0, 15, 3, [6.5, 8.5, 12.5]], [12, 'NCB', 4.5, 0, 0, 15, 3, [6.5, 8.5, 12.5], 45], [20, 'NCB', 4.5, 0, 0, 15, 1, [6.5, 8.5, 12.5]]];
    for (const [W0, set, gap, ti, slot, st, A = 0, STOPS = [4, 8, 11], LEN = 15] of CASES) {
      const def = { N: [['ninja', slot]], C: [['charger', slot]], NCB: [['ninja', 0], ['charger', 1], ['bouncer', 2]] }[set];
      await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
      await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
      r = await C.ev(String.raw`(() => { ${H} ${SOLVE}
        const DEF = ${JSON.stringify(def)}, GAP = ${gap}; let P = null, nth = 0;
        const fits = (t) => { const h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx, sp = [];
          for (let b = 2; b <= 30; b += 4) for (const a of [-12, -6, 0, 6, 12]) sp.push([a, b]);
          return sp.every(([a, b]) => !W.inTower(t.x + ax * a + nx * (h + b), t.z + az * a + nz * (h + b), -2)); };
        for (let k = 0; k < 40 && !P; k++) { if (!goCity(k)) break; for (const t of R.worldTowers().filter((q) => q.w === ${W0})) if (!P && fits(t) && nth++ === ${ti}) P = { k, key: t.key }; }
        if (!P) return { none: true };
        const rnd = Math.random; let sd = 304; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
        try {
          for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
          goCity(P.k); calm(); R.step(2); const t = tw(P.key), h = t.w / 2, nx = t.door.nx, nz = t.door.nz, ax = -nz, az = nx;
          const at = (a, b) => ({ x: t.x + ax * a + nx * b, z: t.z + az * a + nz * b });
          const qs = [], why = [];
          for (const [i, [type]] of DEF.entries()) {
            const sp = at(-8 + 8 * i, h + 30), s = [].concat(R.spawn(type, sp.x, sp.z))[0], q = G.robots.find((o) => o.id === s.id);
            R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); solve(q.id);
            if (!G.squad.includes(q)) why.push(type + ': ' + c.why); qs.push(q);
          }
          if (why.length) return { notMate: why };
          R.manual(true); const m = m0();
          // (a Ninja comes with its minions: every robot not in the squad is sent far off, so no mate goes off to fight)
          const tick = () => { R.step(1); calm(); for (const o of G.robots) if (!G.squad.includes(o) && Math.hypot(o.pos.x - m.pos.x, o.pos.z - m.pos.z) < 300) o.pos.x += 5000; m.health = m.maxHealth || 100; };
          const slotAt = (q) => { const hd = m.legHeading, [sx, sb] = [[-6, 7], [6, 7], [0, 12]][q.ai.slot % 3], fx = -Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = -Math.sin(hd);
            return { x: m.pos.x + rx * sx - fx * sb, z: m.pos.z + rz * sx - fz * sb }; };
          const off = (q) => { const s = slotAt(q); return Math.hypot(q.pos.x - s.x, q.pos.z - s.z); };
          // player 1 gap m out facing the tower, the mates in their slots (out from the tower), standing st s
          let p = at(${A}, h + GAP); pose(p.x, p.z, -nx, -nz);
          for (const [i, q] of qs.entries()) { q.ai.slot = DEF[i][1]; q.ai.hold = null; q.ai.rock = null; const s = slotAt(q);
            q.pos.x = s.x; q.pos.z = s.z; q.speed = 0; q.legHeading = m.legHeading; q.input.throttle = 0; q.ai.mode = 'idle'; }
          for (let k = 0; k < 60 * ${st}; k++) tick();
          // it turns to face away and walks out. Once it has walked 1.5 m since turning, any held mate counts (the worst kept)
          const b0 = h + GAP, worst = qs.map(() => ({ off: 0, at: null })), stops = [];
          const look = (b) => { if (b - b0 <= 1.5) return; for (const [i, q] of qs.entries()) if (q.ai.hold && off(q) > worst[i].off) worst[i] = { off: +off(q).toFixed(1), at: +(b - h).toFixed(1) }; };
          let b = b0; pose(p.x, p.z, nx, nz);
          for (const to of ${JSON.stringify(STOPS)}) {
            if (h + to > b) { const v = 5.5 / 60; while (b < h + to) { b = Math.min(h + to, b + v); p = at(${A}, b); pose(p.x, p.z, nx, nz); tick(); look(b); } }
            const S = qs.map(() => ({ flips: 0, late: 0, last: 0, idle: null }));
            for (let k = 0; k < 60 * ${LEN}; k++) { tick(); look(b);
              for (const [i, q] of qs.entries()) { const s = S[i], th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0; if (sg && s.last && sg !== s.last) { s.flips++; if (k >= 60 * (${LEN} - 7)) s.late++; } if (sg) s.last = sg;
                if (q.ai.mode !== 'idle') s.idle = null; else if (s.idle == null) s.idle = k / 60; } }
            stops.push({ to, mates: qs.map((q, i) => ({ type: q.type, held: !!q.ai.hold, mode: q.ai.mode, off: +off(q).toFixed(1), flips: S[i].flips, late: S[i].late, settled: S[i].idle == null ? null : +S[i].idle.toFixed(1) })) });
          }
          return { key: P.key, worst: worst.map((w, i) => ({ type: qs[i].type, ...w })), stops, lost: qs.some((q) => !G.squad.includes(q)) };
        } finally { Math.random = rnd; } })()`);
      const far = (r.worst || []).filter((w) => w.off > 6), rock = (r.stops || []).filter((x) => x.to - gap > 1.5).flatMap((x) => x.mates.filter((q) => q.late > 0).map((q) => q.type + ' at ' + x.to + ' m (' + q.late + ' late flips)'));
      const rocked = STOPS.filter((to) => to - gap > 1.5);
      const slow = (r.stops || []).filter((x) => x.to - gap > 1.5).flatMap((x) => x.mates.filter((q) => q.settled == null || q.settled > 10).map((q) => q.type + ' at ' + x.to + ' m (' + (q.settled == null ? q.mode + ' at the end, ' + q.off + ' m off' : 'idle from ' + q.settled + ' s') + ')'));
      ok(`#304: ${{ N: 'a lone Ninja in slot ' + slot, C: 'a lone Charger in slot ' + slot }[set] || 'a Ninja, Charger and Bouncer'}, player 1 ${gap} m out from a ${W0} m tower's door${A ? ' and ' + A + ' m across from its line' : ''} facing it (${st} s), then turning round and walking out (stops ${STOPS.join(', ')} m out, ${LEN} s each): once player 1 has walked 1.5 m since turning, no mate is held more than 6 m off its slot (${far.map((w) => w.type + ' ' + w.off + ' m at ' + w.at + ' m out').join('; ') || 'none'}), none rocks at the ${rocked.join(', ')} m stop${rocked.length > 1 ? 's' : ''} (${rock.join('; ') || 'none'}), and at each of them every mate is idle (in its slot or settled) within 10 s and stays so to the end of the stop (${slow.join('; ') || 'all'}); at the ${STOPS[1]} m stop: ${(r.stops?.[1]?.mates || []).map((q) => q.type + ' ' + q.off + ' m off' + (q.held ? ', held' : '') + ', ' + q.flips + ' flips').join('; ')}`,
        !r.none && !r.notMate && !r.lost && r.worst?.length === def.length && r.stops?.length === 3 && !far.length && !rock.length && !slow.length, { none: r.none, notMate: r.notMate, key: r.key, worst: r.worst, stops: r.stops });
    }
  }
  // ---- #270 (Daniel's decision (a), 2026-12-03): out in the open too, no mate rocks after player 1 turns round, and a mate
  // held off its slot gets back to it once player 1 walks on or turns. On main, after player 1 turned round on open ground,
  // some mates walked at player 1, backed off at the ring and came on again for good; with settling anywhere in the world
  // they're held instead, some in front of player 1 or on the wrong side, 11-17 m off their slots (PR #294's review), which
  // (a) accepts until player 1 walks on 1.5 m or turns 0.5 rad. Squads (the review's: three full ones, a lone Charger, a
  // lone Bouncer) in their slots, no tower within 45 m; player 1 turns on the spot by 0.5 to 3 rad either way and stands
  // 15 s: each mate idle at the end, no throttle flip in the last 7 s. Then player 1 walks on 2 m and stands: within 20 s
  // each mate is back within 3 m of its slot, idle and not held. Where one was parked off its slot, the same again with
  // player 1 turning on 0.6 rad instead of walking on
  {
    const SETS = [['bouncer', 'charger', 'sniper'], ['charger', 'bouncer', 'sniper'], ['bouncer', 'charger', 'ninja'], ['charger'], ['bouncer']];
    const TURNS = [0.5, 0.8, 1.2, 1.6, 1.9, 2.2, 2.6, 3].flatMap((t) => [-t, t]);
    for (const set of SETS) {
      await C.ev(`localStorage.clear()`); await C.open(1280, 800, false);
      await C.ev(String.raw`(() => { ${H} R.player('tester'); R.world(true); R.start(0); R.manual(true); R.step(2); return true; })()`);
      r = await C.ev(String.raw`(() => { ${H} ${SOLVE}
        const SET = ${JSON.stringify(set)}, TURNS = ${JSON.stringify(TURNS)}; let P = null;
        // open ground: no tower within 45 m, no tree or rock within 16 m, away from the start
        for (let k = 0; k < 60 && !P; k++) { const x = 300 + 211 * (k % 8), z = -250 - 173 * Math.floor(k / 8); R.worldGo(x, z); reload();
          if (W.place(x, z) !== 'city' && !W.inTower(x, z, -45) && R.obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 16)) P = { x, z }; }
        if (!P) return { none: true };
        const rnd = Math.random; let sd = 2701; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
        try {
          for (const o of [...G.squad]) R.sendHome(o.id); R.step(2);
          R.worldGo(P.x, P.z); reload(); calm(); R.step(2);
          const qs = [], why = [];
          for (const [i, type] of SET.entries()) {
            const s = [].concat(R.spawn(type, P.x - 8 + 8 * i, P.z - 25, 0))[0], q = G.robots.find((o) => o.id === s.id);
            R.damage(q.id, 1e6, 'gun'); R.teleport(0, q.pos.x + 2.5, q.pos.z); const c = R.choose(q.id, 'fix', 'Mate'); solve(q.id);
            if (!G.squad.includes(q)) why.push(type + ': ' + c.why); qs.push(q);
          }
          if (why.length) return { notMate: why };
          R.manual(true); const m = m0(), res = [];
          const tick = () => { R.step(1); calm(); m.health = m.maxHealth || 100; };
          const slotAt = (q) => { const hd = m.legHeading, [sx, sb] = [[-6, 7], [6, 7], [0, 12]][q.ai.slot % 3], fx = -Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = -Math.sin(hd);
            return { x: m.pos.x + rx * sx - fx * sb, z: m.pos.z + rz * sx - fz * sb }; };
          const off = (q) => { const s = slotAt(q); return +Math.hypot(q.pos.x - s.x, q.pos.z - s.z).toFixed(1); };
          const one = (turn, then) => {
            pose(P.x, P.z, 0, -1);
            // (offTower: long since player 1 was by a tower or a hold ended, so no walk round player 1's side to begin with)
            for (const [i, q] of qs.entries()) { q.ai.slot = i; q.ai.hold = null; q.ai.rock = null; q.ai.offTower = Infinity; const s = slotAt(q); q.pos.x = s.x; q.pos.z = s.z; q.speed = 0; q.legHeading = m.legHeading; q.input.throttle = 0; q.ai.mode = 'idle'; }
            for (let k = 0; k < 60; k++) tick();
            let hd = m.legHeading + turn; pose(P.x, P.z, -Math.sin(hd), -Math.cos(hd));
            const S = qs.map(() => ({ late: 0, flips: 0, last: 0 }));
            for (let k = 0; k < 60 * 15; k++) { tick();
              for (const [i, q] of qs.entries()) { const s = S[i], th = q.input.throttle, sg = th > 0.05 ? 1 : th < -0.05 ? -1 : 0;
                if (sg && s.last && sg !== s.last) { s.flips++; if (k >= 60 * 8) s.late++; } if (sg) s.last = sg; } }
            const stand = qs.map((q, i) => ({ type: q.type, flips: S[i].flips, late: S[i].late, mode: q.ai.mode, held: !!q.ai.hold, offSlot: off(q) }));
            // then player 1 walks on 2 m (5.5 m/s) or turns on 0.6 rad, and stands
            if (then === 'walk') { const x0 = m.pos.x, z0 = m.pos.z, fx = -Math.sin(hd), fz = -Math.cos(hd); for (let d = 0; d < 2;) { d = Math.min(2, d + 5.5 / 60); pose(x0 + fx * d, z0 + fz * d, fx, fz); tick(); } }
            else { hd += 0.6 * Math.sign(turn); pose(m.pos.x, m.pos.z, -Math.sin(hd), -Math.cos(hd)); }
            let backAt = null;
            for (let k = 0; k < 60 * 20 && backAt == null; k++) { tick();
              if (qs.every((q) => q.ai.mode === 'idle' && !q.ai.hold && off(q) < 3)) backAt = +(k / 60).toFixed(1); }
            res.push({ turn, then, stand, backAt, after: backAt != null ? undefined : qs.map((q) => ({ type: q.type, mode: q.ai.mode, held: !!q.ai.hold, offSlot: off(q) })), lost: qs.some((q) => !G.squad.includes(q)) });
            return stand.some((q) => q.offSlot >= 3);
          };
          for (const turn of TURNS) if (one(turn, 'walk')) one(turn, 'turn');
          return { at: P, res };
        } finally { Math.random = rnd; } })()`);
      const res = r.res || [], walks = res.filter((x) => x.then === 'walk');
      const rock = walks.flatMap((x) => x.stand.filter((q) => q.late > 0 || q.mode !== 'idle').map((q) => q.type + ' at ' + x.turn + ' rad (' + q.flips + ' flips)'));
      const parked = walks.flatMap((x) => x.stand.filter((q) => q.offSlot >= 3).map((q) => q.type + ' at ' + x.turn + ' rad, ' + q.offSlot + ' m'));
      const slow = res.filter((x) => x.backAt == null).map((x) => x.turn + ' rad then ' + x.then);
      ok(`#270 (decision (a)): out in the open, ${set.length > 1 ? 'a squad of ' + set.join(', ') : 'a lone ' + set[0]} in ${set.length > 1 ? 'their slots' : 'its slot'}, player 1 turning on the spot by 0.5 to 3 rad either way: no mate rocks (${rock.join('; ') || 'none'} of ${TURNS.length * set.length}); parked off its slot: ${parked.join('; ') || 'none'}; every mate back in its slot within 20 s once player 1 walks on 2 m${parked.length ? ' or turns on 0.6 rad' : ''} (${slow.length ? 'not for ' + slow.join(', ') : 'slowest ' + Math.max(...res.map((x) => x.backAt)) + ' s'})`,
        !r.none && !r.notMate && walks.length === TURNS.length && !rock.length && !slow.length && res.every((x) => !x.lost), { none: r.none, notMate: r.notMate, at: r.at, res });
    }
  }
}
const WI_PEOPLE = () => '2-4';

async function runTouch(C) {
  const out = [], ok = (name, pass, got) => { out.push({ name: 'touch: ' + name, pass: !!pass, got: pass && !json ? undefined : got }); return !!pass; };
  await C.ev(`localStorage.clear()`).catch(() => {});
  await C.open(844, 390, true);
  await C.ev(`(() => { const R = window.__rb; R.player('tester'); R.world(true); R.start(0); R.manual(false); return true; })()`);
  let r = await C.ev(String.raw`(() => { ${H} R.manual(true); const c = goCity(); if (!c) return { none: true }; calm(); const t = R.worldTowers()[0];
    pose(t.x + t.door.nx * (t.w / 2 - 3), t.z + t.door.nz * (t.w / 2 - 3), -t.door.nx, -t.door.nz); R.step(5); R.manual(false); return { key: t.key }; })()`);
  await new Promise((res) => setTimeout(res, 1200));
  const s = await C.ev(`(() => { const R = window.__rb, W = R.World, t = R.worldTowers().find((q) => q.key === ${JSON.stringify(r.key || '')}); return { inTower: W.status().inTower, ghost: t?.ghost, shown: t?.people.map((q) => q.shown) }; })()`);
  const n0 = await C.ev(`[...document.querySelectorAll('.tp-btn:not(.tp-off):not(.tp-pause)')].filter((e) => e.getClientRects().length && getComputedStyle(e).display !== 'none').length`);
  ok(`player 1 inside a tower (it see-through, its people shown): at most 4 touch buttons (${n0})`, !r.none && s.inTower === r.key && s.ghost && s.shown?.every(Boolean) && n0 <= 4, { r, s, n0 });
  const doc = await C.ev(`document.documentElement.scrollWidth - innerWidth`);
  ok('no sideways scroll', doc <= 0, doc);
  return out;
}


// #332: the logic run is in parts, each run by itself with --part N: its own node process, its own Chrome and its own hard
// cap (PART_TIMEOUT_MS). Whole, it took up to 30 min on a busy laptop, past what one test command is given; each part is a
// few minutes. The touch run is the last part. With no --part every part runs, one after the other, each as its own
// process (node scripts/rb-world-city.mjs --part N), so none of them shares a page, a Chrome or a clock with another
const LOGIC = [logic1, logic2, logic3, logic4, logic5, logic6, logic7, logic8];
const PARTS = LOGIC.length + 1;

async function runPart(n) {
  if (!(Number.isInteger(n) && n >= 1 && n <= PARTS)) { console.log(`--part takes 1 to ${PARTS} (${PARTS}: the touch run), not ${n}`); return 2; }
  const all = []; const unfinished = []; const run = n <= LOGIC.length ? 'logic' : 'touch', name = `part ${n} of ${PARTS} (${run})`;
  const S = launch(); const t0 = Date.now();
  try {
    const C = await connect(S);
    const res = run === 'logic' ? await runLogic(C, LOGIC[n - 1]) : await runTouch(C);
    if (C.errs.length) res.push({ name: run + ': no page errors', pass: false, got: C.errs.slice(0, 10) });
    else res.push({ name: run + ': no page errors', pass: true });
    all.push(...res);
    const bad = res.filter((r) => !r.pass);
    if (!json) {
      console.log(`${name}: ${res.length - bad.length}/${res.length} pass  (${((Date.now() - t0) / 1000).toFixed(1)} s)${bad.length ? '  FAIL' : ''}`);
      for (const r of bad) console.log('  FAIL ' + r.name + '\n       ' + JSON.stringify(r.got)?.slice(0, 900));
    }
  } catch (e) {
    unfinished.push(name + ': ' + (e?.message || e));
    if (!json) console.log(`${name}: did not finish: ${e?.message || e}`);
  } finally { await kill(S); }
  const failed = all.filter((r) => !r.pass);
  if (json) console.log(JSON.stringify({ url, part: n, parts: PARTS, checks: all, failed: failed.length, unfinished }, null, 1));
  else console.log(`${url} ${name}\n${all.length - failed.length}/${all.length} checks pass${unfinished.length ? `, did not finish` : ''}: ${failed.length || unfinished.length ? 'FAIL' : 'PASS'}`);
  return unfinished.length ? 2 : failed.length ? 1 : 0;
}

// every part, one after the other, each its own process; exit 2 if any part could not finish, else 1 if any failed
async function runAll() {
  const list = Array.from({ length: logicOnly ? LOGIC.length : PARTS }, (_, i) => i + 1), codes = [];
  for (const n of list) {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), target, '--part', String(n), ...(json ? ['--json'] : [])], { stdio: 'inherit' });
    children.add(child);
    codes.push(await new Promise((r) => child.on('exit', (c) => { children.delete(child); r(c ?? 2); })));
  }
  const worst = codes.some((c) => c !== 0 && c !== 1) ? 2 : codes.some((c) => c === 1) ? 1 : 0;
  if (!json) console.log(`${url}\nall ${list.length} parts: ${list.map((n, i) => `${n} ${codes[i] === 0 ? 'pass' : codes[i] === 1 ? 'FAIL' : 'did not finish'}`).join(', ')}: ${worst ? 'FAIL' : 'PASS'}`);
  return worst;
}

let code = 2;
try { code = part ? await runPart(part) : await runAll(); }
catch (e) { console.error('check failed: ' + (e?.stack || e?.message || e)); }
finally { await kill(shared); }
process.exit(code);
