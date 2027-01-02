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
//   foes    - the same troubles while a player holds an item, while an enemy is in a bubble or in ice, while a player is caught, and while both are;
//             a friend who is caught is freed from the other device; leaving and joining again while somebody is caught; and in real time, with one
//             device slowed down, both show every enemy in the same place at the same tick.
//   drop    - in the middle of a level: the follower reloads, the leader reloads, the relay freezes, the relay is stopped and started
//             again. Each time they join up again and the same puzzle goes on. Then each leaves, in turn.
//   press   - a friend's key press while the line drops (#425). The script holds and cuts one device's line, so the order never depends on how busy the
//             computer is: the press on its way, heard but not yet used, or made as the line goes. It must count once the two are back
//             together, once only, and nothing may move that nobody pressed. Also Leave on the pause panel while the other's line drops.
//   alone   - every way of ending up alone in the middle of a cube (either one leaves, closes or reloads the page, or loses the line),
//             each followed by the other's own line dropping for a moment, dropping until the server has forgotten the room, and the
//             server being started again. The one who stayed must have pictures that work and the same cube, and the two must end up
//             playing it, with one leader. Then the odd ones: both showing pictures, both asleep, a server stopped politely, the friend
//             leaving unseen, the friend hosting a new game, wrong pictures and a full game while holding a cube.
//   focus   - while the line is down the page redraws itself every so often: a Leave button reached with Tab keeps the keyboard's focus (#408).
//   doors   - wrong pictures, a third device, an old copy of the page (made up, and the real ones with five, ten and fifteen levels), another game's page, no server, and a page that isn't served
//             over http. One screen still plays, and never opens a socket.
//   junk    - a stand-in friend in Node sends broken, oversized, old and made-up messages, to a leader and to a follower, on a level of
//             every kind. And no real state is ever taken for junk (random play, in Node, with the page's own check).
//   seat    - a page whose line drops finds its seat taken: it keeps trying, keeps the puzzle, and gets back in when the seat is free.
//   hints   - either device asks for the next step (#452), with the button and with the H key: it is the right one from where the two are, says who moves from
//             where that device's player sits, shows on that device alone, moves nobody and sends nothing. Two levels to the end doing just what
//             the hints say, each device asking in turn. What each is told when there is no answer. And a save from the page with fifteen levels on the leader.
//   touch   - at 8 phone and tablet sizes: every panel fits, and each device in play has one stick, clear of the room and the hint button, for its own
//             player. Then levels 1, 4 and all from 6 on by touch alone, a tablet and a phone together. The panel to pick a cube on also fits
//             with at least 15 levels.
// It waits for things to happen, not for fixed times; if it can't tell what became of a press, the run counts as not finished. A run is stopped after 90 minutes, and the long ones say how far they are. Emulated touch and two browsers on one computer, not two real devices.
//
// Usage:
//   node scripts/cc-two.mjs                     # everything
//   node scripts/cc-two.mjs --run drop          # one run (repeatable)
//   node scripts/cc-two.mjs path/cube-cooperation.html --shots dir     # another copy of the page (the file must have this name)
// Chrome: CHROME=/path, else Playwright's chrome-headless-shell, else Google Chrome / Chromium. Node 22+.
// Exit 0 only if every check in every run passes with no page errors; 1 on a failed check; 2 if a run could not finish.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { useRulesOf, loadRules, explore, planFor, proofFor, atRest, withLevels, oldPage, TEN, FIFTEEN } from './cc-solver.mjs';
import { ask, doLeg, wanders, stuckOnSlip } from './cc-hints.mjs';
import { gameWith } from './cc-foes.mjs';
import { useDevices, sleep, checker, relays, startRelay, lineTo, stopRelayWait, killAll, device, must, host, enter, join, together, stand, begin, pick, same, ARROW, play, beat, cells, WASD, byKeys, press, said, leavePause, CantJudge } from './cc-device.mjs';

const RUN_TIMEOUT_MS = 90 * 60000, SAVE = 'cube-cooperation:v1';
const args = process.argv.slice(2), runs = []; let target = null, shots = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--run') runs.push(args[++i]);
  else if (args[i] === '--shots') fs.mkdirSync(shots = path.resolve(args[++i]), { recursive: true });
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else target = args[i];
}
if (!runs.length) runs.push('levels', 'live', 'things', 'foes', 'drop', 'press', 'alone', 'focus', 'doors', 'junk', 'seat', 'hints', 'touch');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), page = path.resolve(target ?? path.join(repo, 'cube-cooperation.html'));
if (path.basename(page) !== 'cube-cooperation.html') { console.error('the page must be called cube-cooperation.html: the relay serves its folder'); process.exit(2); }
try { useRulesOf(page); } catch (e) { console.error(e.message); process.exit(2); }
useDevices({ page, shots });

// ---- levels
// where a save keeps each level's tick: the order the levels had before #452, and the new level after them. Written out here, not read from the page
const PLACES = ['Hold the Door', 'Push It', 'Laser Run', 'Block the Beam', 'All Together', 'Slip and Slide', 'Hop Through', 'Ferry Ride', 'Upside Down', 'Grand Tour', 'Bubble Trouble', 'Big Chill', 'Paws Off', 'Shields Up', 'Cube Masters', 'Ice Friends'];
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
    const won = Rules.LEVELS.slice(0, n + 1).map((L) => L.name), want = JSON.stringify(Array.from({ length: N }, (_, k) => won.includes(PLACES[k]))), shown = await A.on('done') && await B.on('done'), saved = [(await A.save()).done, (await B.save()).done];
    ok(`level ${n + 1}: "got out" on both, and both save it in the place of "${won[n]}" (${PLACES.indexOf(won[n])}), with no other place marked`, !wrong && shown && PLACES.includes(won[n]) && saved.every((d) => JSON.stringify(d) === want), { want, saved, two: [await A.two(), await B.two()] });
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
const FOES = {                                             // and what happens with items and enemies (#432)
  'holding an item': (S) => S.players.some((P) => P.item === 1 || P.item === 2), 'an enemy in a bubble': (S) => S.foes.some((F) => F.how === 1), 'an enemy in ice': (S) => S.foes.some((F) => F.how === 2),
  'one player caught': (S) => S.players.filter((P) => P.caught).length === 1, 'both players caught': (S) => S.players.every((P) => P.caught) };
const input = (s, t) => [0, 1].map((p) => (s && s.p === p ? (s.use ? { use: !t } : { dir: t ? null : s.dir, grab: s.grab }) : {}));
// the beats with nobody pressing in which, half way through, such a thing is going on
function during(n, beats, on) {
  const Rules = loadRules(), S = Rules.start(n), out = [];
  for (const [i, s] of beats.entries()) for (let t = 0; t < 12; t++) { Rules.step(S, input(s, t)); if (t === 5 && !s && on(S)) out.push(i); }
  return out;
}
// every trouble in the middle of every kind of thing. Gives back who leads at the end, or null when it had to stop
async function troubles(ok, A, B, R, kinds) {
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
  for (const kind in kinds) {
    let n = -1, at = [], beats = null; for (let q = 0; q < N; q++) {
      if (kinds === FOES && !Rules.LEVELS[q].foes) continue; const way = kinds === FOES ? gameWith(Rules, q, await proofFor(q), kinds[kind])?.beats : await planFor(q); if (!way) continue;
      const w = during(q, way, kinds[kind]); if (w.length > at.length) { n = q; at = w; beats = way; } if (kinds === FOES && at.length >= 5) break; }
    if (!ok(`${kind} happens in some level`, n >= 0, null)) continue;
    const todo = Object.keys(trouble), t0 = Date.now(); let bad = null, first = true;
    while (todo.length && !bad) {                             // the level again and again, till each trouble has had its turn
      if (!(await L.two()).own) { bad = await L.two(); break; } await begin(L, F, n); let from = 0;
      const apart = Math.max(1, Math.floor(at.length / todo.length)), stops = todo.slice(0, at.length).map((what, k) => [at[k * apart], what]);
      for (const [i, what] of stops) {
        bad = await play(L, F, devs, n, { from, to: i, beats, mishaps: true }); if (bad) { bad = { before: what, ...bad }; break; }
        await L.step(6); from = i + 1; todo.shift(); const P = pick(await L.state()), half = kinds[kind](JSON.parse(P)), before = await same(L, F);
        const wrong = !half ? { not: kind, P } : before ? { before } : await trouble[what](P), a = await L.state(), b = wrong ? null : await same(L, F);
        ok(`${what} in the middle of ${kind} (level ${n + 1}): both still hold the very same state, to the tick, and it goes on from there`, !wrong && !b && pick(a) === P, wrong ?? b ?? { was: P, is: a }); if (wrong || b) { bad = 'see above'; break; }
        await L.step(6);
      }
      if (!bad && first) { bad = await play(L, F, devs, n, { from, beats, mishaps: true }); ok(`  and after all that level ${n + 1} is finished, by both`, !bad, bad); await L.on('done'); await F.on('done'); } first = false;
    }
    if (bad && bad !== 'see above') ok(`${kind}: played as far as each trouble`, false, bad);
    console.log(`  ... ${kind}: ${bad ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (bad) { await A.open(R.url); await B.open(R.url); await together(A, B, R.url); ok('the other things were tried too', false, 'stopped here'); return null; }
  }
  return { L, F, devs };
}
async function runThings(ok, A, B, R) {
  const Rules = loadRules(), who = await troubles(ok, A, B, R, KINDS); if (!who) return; const { L, F, devs } = who;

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
  const has = Rules.LEVELS.map((D, n) => (!D.foes && /[~jtsg]/.test(D.map.join('')) || !D.foes && D.lifts?.length ? n : -1)).filter((n) => n >= 0);      // with enemies about, waiting for both screens takes too long: the foes run has those levels
  for (const [who, list] of [['follower', has], ['leader', has.slice(-1)]]) for (const n of list) {
    const C = who === 'leader' ? L : F, t0 = Date.now(); await slow(C, 6); const bad = await live(n); await slow(C, 1);
    ok(`level ${n + 1} in real time with the ${who}'s device slowed down 6 times: after every press both show the same, and both get out`, !bad, bad); console.log(`  ... level ${n + 1}, slow ${who}: ${bad ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}

// ---- items and enemies
async function runFoes(ok, A, B, R) {
  const Rules = loadRules(), levels = Rules.LEVELS.flatMap((D, n) => (D.foes ? [n] : [])); if (!ok('there are levels with enemies', levels.length > 0, null)) return;
  const who = await troubles(ok, A, B, R, FOES); if (!who) return; let { L, F, devs } = who;

  // each player caught, from either device: the other comes from the other device and frees them, and both get out
  for (const p of [0, 1]) {
    let game = null, n = -1; for (n of levels) if ((game = gameWith(Rules, n, await proofFor(n), (S) => S.players[p].caught && !S.players[1 - p].caught, 2, 11 + p))) break;
    if (!ok(`player ${p + 1} gets caught in some level`, game, null)) continue; const seen = [];
    await begin(L, F, n); let bad = await play(L, F, devs, n, { beats: game.beats, to: game.at + 1, mishaps: true }); const held = [(await L.state()).players[p].caught, (await F.state()).players[p].caught];
    if (!bad && shots) { for (const C of [L, F]) await C.size(1280, 800); await A.shot(`laptop-caught-${p + 1}-one`); await B.shot(`laptop-caught-${p + 1}-two`); for (const C of [L, F]) await C.size(640, 400); }
    if (!bad) { const was = (await L.state()).players[p], d = [0, 1, 2, 3], C = devs[p]; for (const k of d) { await C.press(ARROW[k]); await sleep(60); } const now = await L.state(); seen.push(now.players[p].x === was.x && now.players[p].y === was.y); }
    // the friend's device goes, comes back with the pictures, and the caught one is still caught and can still be freed
    const code = (await A.two()).code ?? null, P = pick(await L.state()); if (!bad) { const G = devs[1 - p], S = devs[p]; await G.open(R.url); await must('nobody waits', S.on('wait'), S, G); const still = pick(await S.state()) === P;
      await join(G, (await S.two()).code); await must('they did not meet again', S.on('play'), S, G); await must('they did not meet again', G.on('play'), S, G); [L, F] = (await S.two()).own ? [S, G] : [G, S]; await L.ev('window.__cc.manual(true), true'); await F.ev('window.__cc.manual(true), true'); seen.push(still, pick(await L.state()) === P); }
    bad ??= await play(L, F, devs, n, { beats: game.beats, from: game.at + 1, mishaps: true });
    ok(`player ${p + 1} caught (level ${n + 1}): caught on both devices, their own keys don't move them, the friend's device reloads and comes back to the same cube, frees them from there, and both get out`, !bad && held.every(Boolean) && seen.every(Boolean) && await L.on('done') && await F.on('done'), bad ?? { held, seen, code });
  }
  // left alone while caught: nobody is stranded
  { let game = null, n = -1; for (n of levels) if ((game = gameWith(Rules, n, await proofFor(n), (S) => S.players[0].caught && !S.players[1].caught, 2, 29))) break;
    await begin(L, F, n); const bad = await play(L, F, devs, n, { beats: game.beats, to: game.at + 1, mishaps: true }); await leavePause(B);
    const waits = await A.on('wait') && (await A.state()).players[0].caught && /cube is safe/.test(await A.text()); await A.shot('laptop-caught-alone'); await A.tap('[data-a=leave]'); const home = await A.on('title'); await A.tap('#playBtn'); const plays = await A.on('play') && !(await A.state()).players[0].caught && !(await A.two()).sid;
    ok('a caught player whose friend leaves is shown pictures to bring them back, and can go to the title and play on one screen', !bad && waits && home && plays, { bad, waits, home, plays, two: await A.two() }); }

  // in real time, with keys pressed at random on both devices, and one of them 6 times slower: whatever tick the follower shows, everything is where
  // the rules had it on the leader at that tick. The leader notes every tick it works out, so everything the follower shows can be compared
  await A.ev('window.__cc.manual(false), true'); await B.ev('window.__cc.manual(false), true'); await A.open(R.url); await B.open(R.url); await together(A, B, R.url);
  const NOTE = `const note = (S) => { window.log[S.tick] = JSON.stringify([S.foes, S.oops, S.players.map((P) => [P.x, P.y, P.m, P.item, P.caught, P.help, P.grace])]); }`;
  await A.ev(`(() => { window.log = {}; ${NOTE}; const R = window.__cc.Rules, step = R.step; R.step = (S, I) => { const r = step(S, I); if (S.foes) note(S); return r; }; return true; })()`);
  await B.ev(`(() => { window.log = {}; ${NOTE}; setInterval(() => { const S = window.__cc.state; if (S.foes) note(S); }, 5); return true; })()`);
  let seed = 5; const rnd = () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32;
  for (const n of levels) for (const slow of [B, A]) {
    // where a chaser sleeps, first somebody wakes it; a beetle never stops
    const homes = Rules.LEVELS[n].foes.map((D) => (D.chase ? D.y * Rules.level(n).w + D.x : null)), wake = homes.every((h) => h !== null) ? gameWith(Rules, n, await proofFor(n), (S) => S.foes.some((F, k) => !F.how && F.i !== homes[k]), 0) : null;
    // random play can leave a chaser asleep for good, so if too little has moved it all begins again; every moment of every round is compared
    let ticks = 0, odd = [], moved = new Set(), bad = null, rounds = 0;
    while (!bad && rounds < 12 && (!rounds || ticks < 30 || moved.size < 3)) {
      rounds++; await begin(A, B, n); bad = wake ? await play(A, B, [A, B], n, { beats: wake.beats, to: wake.at, mishaps: true }) : null; await A.ev('window.log = {}, true'); await B.ev('window.log = {}, true');
      await slow.send('Emulation.setCPUThrottlingRate', { rate: 6 }); await A.ev('window.__cc.manual(false), true'); const from = (await A.state()).tick;
      for (const t0 = Date.now(); Date.now() - t0 < 12000;) { await (rnd() < 0.5 ? A : B).press(rnd() < 0.1 ? 'KeyQ' : ARROW[Math.floor(rnd() * 4)]); await sleep(60 + 120 * rnd()); }
      const b = await B.ev('window.log'), a = await A.ev('window.log'), at = Object.keys(b).filter((t) => t > from); await slow.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      ticks += at.length; odd.push(...at.filter((t) => a[t] !== b[t]).map((t) => [t, a[t], b[t]])); for (const t of at) moved.add(JSON.stringify(JSON.parse(b[t])[0].map((F) => F.i)));
    }
    ok(`level ${n + 1} in real time, the ${slow === B ? 'follower' : 'leader'}'s device 6 times slower: at all ${ticks} moments the follower showed, every enemy, item and player is where the leader had it (enemies stood in ${moved.size} different ways)`, !bad && ticks >= 30 && !odd.length && moved.size > 2, { bad, rounds, ticks, odd: odd.slice(0, 2), moved: moved.size });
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

  await leavePause(F);
  ok('the follower leaves: back on its own title page, and the leader is told', await F.on('title') && !(await F.two()).sid && await L.on('wait') && /Your friend left/.test(await L.text()), [await F.two(), await L.text()]);
  await join(F, code); await F.on('play'); await L.on('play'); P = puzzle(await L.state()); await leavePause(L);
  ok('the leader leaves: the one who stays keeps the puzzle', await L.on('title') && await F.on('wait') && /Your friend left/.test(await F.text()) && puzzle(await F.state()) === P, await F.two());
  await join(L, code); ok('  and leads when somebody comes back', await F.on('play') && await L.on('play') && (await F.two()).own, [await F.two(), await L.two()]);
  await leavePause(L); await F.on('wait'); await F.tap('[data-a=leave]'); await F.on('title'); await F.ev('window.__cc.manual(false), true'); await F.tap('#playBtn');
  ok('after leaving, one screen plays as before: both sets of keys, both players', await F.on('play') && await (async () => { const S = await F.state(); await F.key('down', 'ArrowUp'); await F.key('down', 'KeyW'); const r = await F.until(`(() => { const S = window.__cc.state; return S.players[0].y < ${S.players[0].y} && S.players[1].y < ${S.players[1].y}; })()`); await F.key('up', 'ArrowUp'); await F.key('up', 'KeyW'); return r; })(), await F.state());
}

// ---- press (#425)
async function runPress(ok, A, B, R) {
  await A.size(640, 400); await B.size(640, 400); const Rules = loadRules(), a = await lineTo(R), b = await lineTo(R), still = (S) => JSON.stringify([S.players.map((P) => [P.x, P.y, P.item, P.caught]), S.blocks.map((b) => [b.x, b.y]), S.foes?.map((F) => F.how)]); let code, run = 0;
  // each page's own sockets, so that one can be lost in the same instant as a key goes down
  for (const C of [A, B]) await C.send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const W = window.WebSocket; window.__socks = []; window.WebSocket = class extends W { constructor(...a) { super(...a); window.__socks.push(this); } }; }` });
  const both = async (what) => { for (const C of [A, B]) await must(what, C.on('play', 120000), A, B); };
  const start = async (n, to) => {
    a.mend(); b.mend(); await A.open(a.url); await B.open(b.url); code = await host(A); await join(B, code); for (const C of [A, B]) await must('they did not meet', C.on('pick'), A, B);
    await begin(A, B, n); await B.ev('window.__cc.manual(true), true'); const wrong = await play(A, B, [A, B], n, { to }); if (wrong) throw new Error('could not play: ' + JSON.stringify(wrong));
  };
  const again = async (l) => { l.cut(); await must('the line did not drop', (l === a ? A : B).on('back'), A, B); await must('the friend did not see it', (l === a ? B : A).on('wait'), A, B); l.mend(); await both('they did not meet again'); await fresh(); };
  const fresh = async () => must('no word from the friend', A.until('window.__cc.two.friend?.n >= 0 && window.__cc.two.friend.k !== null'), A, B);
  const counted = (k, was) => must('the page did not count the press', (async () => { for (const t = Date.now(); Date.now() - t < 30000; await sleep(20)) if (count(k) > was) return true; return false; })(), B);
  const count = (k) => said(B)?.[k] ?? 0;
  // the press is with the leader, does what it does without a drop, once, and the level can then be finished from there
  const lands = async (n, i, s, beats, want) => {
    const f = (await A.two()).friend; if (!(s.use ? f.use : f.tap === s.dir && f.g === !!s.grab)) return { lost: s, friend: f };
    await A.step(12); const S = await A.state(), got = still(S); await A.step(24); if (got !== want) return { wanted: want, got };
    if (still(await A.state()) !== got && !Rules.LEVELS[n].foes) return { moved: 'twice', got, then: still(await A.state()) };
    return n === 1 ? play(A, B, [A, B], n, { beats, from: i + 1 }) : null;
  };
  const scene = async (name, n, i, f) => {
    const t0 = Date.now(), beats = await planFor(n), s = beats?.[i]; let bad;
    try { await start(n, i + 1); const want = still(await A.state()); await start(n, i); bad = await f({ n, i, s, beats, want, hand: byKeys(B, i), land: () => lands(n, i, s, beats, want) }); } catch (e) { if (e instanceof CantJudge) throw e; bad = String(e?.message || e); }
    run++; ok(name, !bad, bad); console.log(`  ... ${name.slice(0, 100)}: ${bad ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  };
  const plan = await planFor(1), walk = plan.findIndex((s, i) => i > 3 && s?.p === 1 && !s.grab && !s.use), pull = plan.findIndex((s) => s?.p === 1 && s.grab);
  let use = null; for (let n = 2; n < Rules.LEVELS.length && !use; n++) if (Rules.LEVELS[n].foes) { const i = (await planFor(n))?.findIndex((s) => s?.p === 1 && s.use) ?? -1; if (i >= 0) use = [n, i]; }
  if (!ok('there are beats to try: the friend walks, pulls and uses an item', walk >= 0 && pull >= 0 && use, { walk, pull, use })) return;

  for (const [what, n, i] of [['a step', 1, walk], ['a step with grab held', 1, pull], ['the button for an item', ...use]]) {
    for (const [whose, l] of [["the friend's line", () => b], ["the leader's line", () => a]]) await scene(`${what} is on its way when ${whose} drops: it counts when they are back together, once`, n, i, async ({ s, hand, land }) => {
      const k = s.use ? 'u' : 'k', was = count(k); b.hold(); await hand.down(s); await counted(k, was); if (l() === a) { a.cut(); await must('the friend did not see it', B.on('wait'), A, B); b.cut(); await must('the line did not drop', B.on('back'), A, B); await hand.up(s); a.mend(); b.mend(); await both('they did not meet again'); await fresh(); } else { b.cut(); await must('the line did not drop', B.on('back'), A, B); await hand.up(s); b.mend(); await both('they did not meet again'); await fresh(); }
      return land();
    });
    await scene(`${what} has been heard but not used yet when the line drops: it still counts, once`, n, i, async ({ s, hand, land }) => { const bad = await press(A, B, B, hand, s); if (bad) return bad; await hand.up(s); await again(b); return land(); });
    await scene(`${what} is made in the same instant as the line drops: it counts when they are back together, once`, n, i, async ({ s, hand, land }) => {
      // the key goes down and the socket is lost before the page does anything else
      await B.ev(`(() => { let done = false; addEventListener('keydown', (e) => { if (done || ['Space', 'Enter'].includes(e.code)) return; done = true; window.__socks.at(-1).onclose(new CloseEvent('close')); }); return true; })()`);
      await hand.down(s); await must('the line did not drop', B.until('window.__socks.length > 1'), A, B); await hand.up(s); await both('they did not meet again'); await fresh(); return land();
    });
    await scene(`${what} has already been used when the line drops: it does not count again`, n, i, async ({ s, hand, want }) => {
      const bad = await press(A, B, B, hand, s); if (bad) return bad; await A.step(12); const was = still(await A.state()); await hand.up(s); await again(b); const f = (await A.two()).friend; if (f.tap !== null || f.use) return { phantom: f }; if (was !== want) return { want, was };
      await A.step(24); return still(await A.state()) === was || Rules.LEVELS[n].foes ? null : { moved: 'again' };
    });
  }
  for (const how of ['reloads', 'leaves', 'loses the line, then reloads,']) await scene(`the friend's page ${how} with a press not used yet, and comes back: nothing moves that nobody pressed`, 1, walk, async ({ s, hand }) => {
    const was = still(await A.state()), k = count('k'); b.hold(); await hand.down(s); await counted('k', k); await hand.up(s); b.free();
    if (how === 'leaves') await leavePause(B); else if (how === 'reloads') await B.open(b.url);
    else { await must('the press was not heard', A.until('window.__cc.two.friend?.tap != null'), A, B); b.cut(); await must('nobody waits', A.on('wait'), A, B); await B.send('Page.navigate', { url: 'about:blank' }); b.mend(); await B.open(b.url); }
     await must('nobody waits', A.on('wait'), A, B); await A.ev('window.__cc.step(24), true'); await join(B, code); await both('they did not meet again'); await fresh(); const f = (await A.two()).friend;
    if (f.tap !== null || f.use) return { phantom: f }; await A.step(24); return still(await A.state()) === was ? null : { moved: true };
  });
  await scene("a player has the pause panel up when the other's line drops: the panel comes back by itself, and its Leave leaves", 1, walk, async () => {
    await B.press('Escape'); await must('no pause', B.on('pause'), B); a.cut(); await must('the friend did not see it', B.on('wait'), A, B); const shown = await B.ev(`!!document.querySelector('#leaveBtn')?.getBoundingClientRect().width`);
    a.mend(); await must('never back together', B.until(`['play', 'pause'].includes(window.__cc.two.screen)`, 120000), A, B); const t = await B.two(); if (t.screen !== 'pause' || !t.paused) return { backOn: t };
    await leavePause(B); return shown ? { leaveShownWhileWaiting: shown } : await A.on('wait') ? null : await A.two();
  });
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
  const leave = leavePause;
  const has = async (C, g) => { const t = await C.two(); return t.sid === g.sid && t.at === 'play' && puzzle(await C.state()) === g.P; };
  // the one with the cube shows pictures, says it is safe, and it is
  const waits = async (C, g, code) => { if (!(await C.on('wait', 20000))) return { wanted: 'wait', two: await C.two(), text: await C.text() }; const t = await C.two(); return await has(C, g) && t.code && (code === undefined || (JSON.stringify(t.code) === JSON.stringify(g.code)) === code) && /cube is safe/.test(await C.text()) ? null : { two: t, text: await C.text(), S: await C.state() }; };
  // both in play, the same puzzle, one leader, two players, and the next moves work
  const goes = async (g, leader) => {
    if (!(await A.on('play', 20000)) || !(await B.on('play', 20000))) return { wanted: 'play', A: await A.two(), B: await B.two() }; const [x, y] = [await A.two(), await B.two()], L = x.own ? A : B, F = x.own ? B : A;
    if (x.own === y.own || x.me === y.me || (leader && leader !== L) || !(await has(A, g)) || !(await has(B, g))) return { x, y, A: await A.state(), B: await B.state() };
    await L.ev('window.__cc.manual(true), true'); await F.ev('window.__cc.manual(true), true'); return play(L, F, x.me === 0 ? [A, B] : [B, A], 1, { from: 6, to: 9 });
  };
  const scene = async (name, f) => { const t0 = Date.now(); let bad; try { bad = await f(); } catch (e) { if (e instanceof CantJudge) throw e; bad = String(e?.message || e); } ok(name, !bad, bad); console.log(`  ... ${name.slice(0, 90)}: ${bad ? 'FAIL' : 'ok'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); await A.send('Page.navigate', { url: 'about:blank' }); await B.send('Page.navigate', { url: 'about:blank' }); };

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

  // the real page as it was with five, ten and fifteen levels, against this one, each way round
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-two-old-'));
  try {
    fs.copyFileSync(page, path.join(dir, 'cube-cooperation.html')); const Q = await startRelay(0, [], dir), old = Q.url.replace('cube-cooperation', 'old'), says = (C) => C.until(`/different copies of the game. Refresh the page on both/.test(document.getElementById('twoIn').innerText)`);
    for (const [is, at] of [['five', undefined], ['ten', TEN], ['fifteen', FIFTEEN]]) for (const [what, u1, u2] of [['joins', Q.url, old], ['is waiting', old, Q.url]]) { fs.writeFileSync(path.join(dir, 'old.html'), oldPage(at)); await A.open(u1); await B.open(u2); await join(B, await host(A)); ok(`a device still on the ${is}-level page ${what}: both are told to refresh, and nothing starts`, await says(A) && await says(B) && !(await B.two()).sid, [await A.text(), await B.text()]); }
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
  await must('the stand-in was not let in', A.on('pick'), A); await A.ev('window.__cc.manual(true), window.__cc.start(0), true'); let n = 0; const run = (await A.two()).run, st = (o = {}) => ({ t: 'st', n: ++n, run, d: null, g: false, k: 0, kd: 0, u: 0, stop: false, ...o });
  w.put(st()); await A.until('window.__cc.two.friend.n === 1'); const S0 = pick(await A.state());
  for (const m of wreck) w.put(m ?? 'null');
  for (const o of [{ d: 9 }, { d: -1 }, { d: '0' }, { d: 1.5 }, { d: {} }, { g: 1 }, { k: 'x' }, { k: -1 }, { k: null }, { kd: 4, k: 1 }, { kg: 1 }, { kg: 'x' }, { kg: null }, { u: 'x' }, { u: -1 }, { u: null }, { run: 'x' }, { stop: 'no' }, { n: 1e300 }, { n: -5 }, { n: null }, { n: 1e9 }]) { w.put({ ...st({ k: 1, d: 0 }), ...o }); await sleep(12); }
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
  for (const [what, n1] of [['ice', /~/], ['a spring', /j/], ['teleporters', /t/], ['a platform', null], ['gravity', /g/], ['an enemy', /[345]/]].map(([w2, re]) => [w2, Rules.LEVELS.findIndex((D) => (re ? re.test(D.map.join('')) : D.lifts?.length))])) {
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
    if (Z.foes.length) { const F0 = T1.foes[0], away = Z.foes[0].cells.find((i) => Math.abs(i % Z.w - F0.i % Z.w) + Math.abs(Math.floor(i / Z.w) - Math.floor(F0.i / Z.w)) > 1), kind = Object.values(Z.stands)[0], none = [1, 2, 3].find((k) => !Object.values(Z.stands).includes(k));
      for (const v of [null, undefined, [], 'x', [...T1.foes, F0]]) w3((s) => { s.foes = v; }); for (const v of [-1, 9, '1', null, undefined, 1]) w3((s) => { s.oops = v; });
      for (const o of [{ i: P0 }, { i: -1 }, { i: '3' }, { to: P0 }, { to: away }, { k: 99 }, { back: 1 }, { w: -1 }, { w: 9 }, { how: 9 }, { how: '1' }, { left: 5 }, { how: kind, left: 0 }, { how: kind, left: 999 }, { how: none, left: 5 }]) w3((s) => { Object.assign(s.foes[0], o); });
      for (const o of [{ item: 9 }, { item: '1' }, { item: none }, { item: null }, { use: 1 }, { use: true }, { caught: 1 }, { caught: true }, { help: 1 }, { help: -1 }, { grace: 99 }, { grace: -1 }, { grace: null }, { item: undefined }, { caught: undefined }]) w3((s) => { Object.assign(s.players[0], o); }); }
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
    let ticks = 0, refused = null; const hows = new Set(), met = new Set(), M = Rules.start(q), starts = [JSON.stringify(M)];
    for (const s of await planFor(q)) { for (let t = 0; t < 12; t++) Rules.step(M, input(s, t)); if (!M.won) starts.push(JSON.stringify(M)); }
    for (let g = 0; g < 100 && !refused; g++) { const S = JSON.parse(starts[Math.floor(rnd() * starts.length)]), I = [{}, {}], f = 0.02 + 0.1 * rnd(); for (let t = 0; t < 1000 && !S.won && !refused; t++, ticks++) { for (const p of [0, 1]) if (rnd() < f) I[p] = { dir: rnd() < 0.15 ? null : Math.floor(rnd() * 4), grab: rnd() < 0.3, use: rnd() < 0.3 }; Rules.step(S, I); bodies(S).forEach((o) => hows.add(o.how)); for (const k in FOES) if (S.foes && FOES[k](S)) met.add(k); const c = clean(JSON.parse(JSON.stringify({ ...S, level: undefined, events: undefined })), q); if (!c || pick(c) !== pick(S)) refused = { t, S: JSON.stringify(S), c }; } }
    ok(`level ${q + 1}: all ${ticks} states of random play pass the check unchanged (ways of moving seen: ${[...hows].sort().join(' ')}${met.size ? '; also ' + [...met].join(', ') : ''})`, !refused, refused);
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
        const g = await C.ev(`(() => { const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }; return { f: window.__cc.floor, pads: window.__cc.pads, hint: box(document.getElementById('hint')), pause: box(document.getElementById('pauseBtn')), ask: box(document.getElementById('hintBtn')) }; })()`), F = { x: g.f.x0, y: g.f.y0, w: g.f.x1 - g.f.x0, h: g.f.y1 - g.f.y0 };
        const mine = g.pads[me]?.zone, friends = g.pads[1 - me]?.zone, bits = [F, mine, g.pause, g.hint, g.ask], inside = (b) => b && b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
        if (friends?.w || !bits.every(inside) || bits.some((a, i) => bits.slice(i + 1).some((b) => !apart(a, b))) || Math.min(g.pause.w, g.pause.h, g.ask.w, g.ask.h) < 44 || F.w < 250) bad.push({ at, F, g }); if (KIND[at] && (n === 0 || n === 3 || n >= 5)) await C.shot(`${KIND[at]}-${C.name}-level-${n + 1}`);
        if (n === 5) { const long = await C.ev(`window.__cc.hintTexts.map((text) => { window.__cc.hintSay(text); const r = document.getElementById('hint').getBoundingClientRect(); return { text, x: r.x, y: r.y, w: r.width, h: r.height }; })`), over = long.filter((b) => !inside(b) || [F, mine, g.pause, g.ask].some((q) => !apart(b, q))); if (long.length < 5 || over.length) bad.push({ at, over: over.slice(0, 2) }); } }      // and the longest things the hint button can say
      ok(`level ${n + 1} (${C.name}): one stick, for its own player, clear of the room, the hint, its button and pause, at all ${SIZES.length} sizes`, !bad.length, bad.slice(0, 2)); }
  }
  for (const [C, D] of [[A, B], [B, A]]) { await C.tap('#pauseBtn'); await C.on('pause'); await D.on('rest'); await each('pause', [C], ['pause'], '#pause'); await each('resting', [D], ['rest'], '#two'); await C.tap('#resumeBtn'); await A.on('play'); await B.on('play'); }

  const V = [[0, -30], [30, 0], [0, 30], [-30, 0]], held = new Map(), pressed = new Set();
  const fingers = (C) => ({
    down: async (s) => { const me = C === A ? 0 : 1, pad = async () => (await C.ev('window.__cc.pads'))[me];
      if (s.use) { await C.until(`!!window.__cc.pads[${me}].use`); const u = (await pad()).use; if (!u) return; if (!pressed.has(C)) { pressed.add(C); await C.shot(`touch-use-${C.name}`); } await C.touch('touchStart', [[6, ...mid(u)]]); return; }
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

// ---- hints (#452)
async function runHints(ok, A, B, R) {
  const Rules = loadRules(), at = (name) => Rules.LEVELS.findIndex((L) => L.name === name), copy = (x) => JSON.parse(JSON.stringify(x)), gist = (h) => h && JSON.stringify([h.p, h.what, h.path]);
  const now = (C) => C.ev('window.__cc.hint'), shown = (C) => C.ev(`document.getElementById('hint').classList.contains('on') ? document.getElementById('hint').textContent : ''`);
  const askOn = async (C, how) => { if (how === 'key') await C.press('KeyH'); else await C.tap('#hintBtn'); await C.until('!window.__cc.hint.want && !!window.__cc.hint.text', 90000); return now(C); };
  // an old save on the device that leads: what is open there is open to both
  await A.open(R.url); await A.ev(`localStorage.setItem('${SAVE}', ${JSON.stringify(JSON.stringify({ done: Array.from({ length: 15 }, (_, n) => n === 5), colours: [0, 1], sound: false }))}), true`);
  await together(A, B, R.url); const open = await A.ev(`[...document.querySelectorAll('#twoIn .lv')].map((b) => (b.disabled ? '-' : b.querySelector('svg') ? '*' : 'o')).join('')`);
  ok('a save from before, with only Slip and Slide finished: it is finished in its new place, and what was open is open', open === 'o-----o--*o-----', open);

  const shots = { [at('Ice Friends')]: 'hint-level-6', [at('Bubble Trouble')]: 'hint-enemies' };
  for (const n of [0, 2, at('Ice Friends'), at('Slip and Slide'), at('Bubble Trouble'), at('Cube Masters')]) {
    const beats = n === at('Slip and Slide') ? (await stuckOnSlip(Rules, n)).beats : wanders(Rules, n, 1, 5 + n, 90, true)[0].beats, wrong = [];
    for (const [k, way] of [[], beats].entries()) {
      await begin(A, B, n); const lost = way.length ? await play(A, B, [A, B], n, { beats: way, to: way.length, hands: (C) => byKeys(C, 1), mishaps: true }) : null; if (lost) { wrong.push(['the way there', lost]); continue; }
      let S = await A.state(); for (let t = 0; t < 90 && !S.won && !(atRest(Rules, S) && S.players.every((P) => !P.zap)); t++) { await A.step(1); S = await A.state(); } await same(A, B);
      const want = await ask(Rules, S), before = [pick(S), await A.save(), await B.save()], sent = [A, B].map((C) => C.sent.filter((m) => /hint/i.test(m)).length);
      for (const [C, me, how] of [[A, 0, k ? 'key' : 'tap'], [B, 1, k ? 'tap' : 'key']]) {
        const D = C === A ? B : A, h = await askOn(C, how); if (shots[n] && !k) await C.shot(`${shots[n]}-${C.name}`);
        if (!h.leg || gist(h.leg) !== gist(want) || !h.drawn) wrong.push([C.name, k, 'not the next step from here', h, want]);
        else if (!(h.leg.p === me ? /^You\b/ : /^Your friend\b/).test(h.text) || await shown(C) !== h.text) wrong.push([C.name, k, 'does not say who', h.text, await shown(C)]);
        if (D === B && (await now(D)).live) wrong.push([C.name, k, 'shown on the other device too']);
      }
      const after = [pick(await A.state()), await A.save(), await B.save()]; if (JSON.stringify(after) !== JSON.stringify(before) || await same(A, B)) wrong.push([k, 'asking changed something', before, after]);
      if ([A, B].some((C, i) => C.sent.filter((m) => /hint/i.test(m)).length !== sent[i])) wrong.push([k, 'asking sent something']);
    }
    ok(`level ${n + 1}: the leader and the friend each get the right next step, from the start and from ${n === at('Slip and Slide') ? 'where somebody got stuck' : 'the middle'}; each in their own words; nothing moved, saved or sent`, !wrong.length, wrong.slice(0, 2));
  }
  for (const n of [at('Ice Friends'), at('Shields Up')]) {
    await begin(A, B, n); const M = Rules.start(n); let bad = null, count = 0;
    while (!bad && !M.won && count < 60) {
      const C = count % 2 ? B : A, h = await askOn(C, count % 4 < 2 ? 'key' : 'tap'); count++; if (!h.leg) { bad = h; break; }
      const way = doLeg(Rules, copy(M), h.leg); if (typeof way === 'string') { bad = way; break; }
      for (const [i, s] of way.entries()) { if (s) bad ??= await beat(A, B, [A, B][s.p], byKeys([A, B][s.p], i), s); else await A.step(12); for (let t = 0; t < 12; t++) Rules.step(M, [0, 1].map((p) => (s?.p === p ? (s.use ? { use: !t } : { dir: t ? null : s.dir, grab: s.grab }) : {}))); if (bad) break; }
      for (let t = 0; t < 60 && !M.won && !atRest(Rules, M); t++) { Rules.step(M, [{}, {}]); await A.step(1); }
      bad ??= await same(A, B); if (!bad && cells(await A.state()) !== cells(M)) bad = { page: await A.state(), M };
      if (!bad && !M.won && !(await C.until('!window.__cc.hint.leg', 3000))) bad = { asked: gist(h.leg), stays: await now(C), cells: cells(M) };
    }
    if (M.won) await A.step(2); ok(`level ${n + 1}: doing just what the hints say, each device asking in turn (${count}), gets both out, and each hint goes once it is done`, !bad && M.won && await A.on('done') && await B.on('done'), bad);
  }
  // nothing to say: each is told what they can do. (Without the known ways out, or it has the answer at once. The search is made from the page's own text)
  for (const C of [A, B]) await C.ev(`(() => { const e = document.getElementById('cube-hints'); e.textContent = e.textContent.replace('const ROUTES = {', 'const ROUTES = {}, OLD_ROUTES = {'); return true; })()`);
  await begin(A, B, 0); for (const [C, re] of [[A, /can't work this one out.*Tap Pause, then Restart level/], [B, /can't work this one out.*Ask your friend to restart/]]) { await C.ev('window.__cc.hintLimits(1, 1), true'); const h = await askOn(C, 'tap'); ok(`${C.name}: when there is no answer it says so, and what this player can do`, !h.leg && re.test(h.text), h); await C.ev('window.__cc.hintLimits(1.5e6, 20000), true'); }
  // a hint on one device goes when the other's player moves
  await begin(A, B, 0); const h = await askOn(B, 'key'), C = h.leg?.p ? A : B, S0 = await A.state(), other = 1 - h.leg.p, dir = [0, 1, 2, 3].find((d) => { const T = copy(S0); for (let t = 0; t < 12; t++) Rules.step(T, [0, 1].map((p) => (p === other ? { dir: t ? null : d } : {}))); return cells(T) !== cells(S0); });
  const moved = await beat(A, B, [A, B][other], byKeys([A, B][other], 1), { p: other, dir, grab: false }); ok('a hint goes when the other player walks off', !moved && !!h.leg && await B.until('!window.__cc.hint.leg', 5000), [moved, await now(B), C.name]);
  // in real time, asked while a friend pauses: gone, and nothing is stuck
  await begin(A, B, 1, false); await askOn(B, 'key'); await A.press('Escape'); await B.on('rest'); ok('a pause on the other device takes it away', await B.until('!window.__cc.hint.live', 5000), await now(B)); await A.press('Escape'); ok('... and after it the friend can ask again', await A.on('play') && await B.on('play') && !!(await askOn(B, 'tap')).leg, await now(B));
}

// ---- focus (#408)
async function runFocus(ok, A, B, R) {
  await together(A, B, R.url); await begin(A, B, 0); await stopRelayWait(R); await must('the line did not drop', A.on('back'), A, B); await must('the line did not drop', B.on('back'), A, B);
  const at = (C) => C.ev(`document.activeElement.closest('#twoIn button')?.dataset.a ?? document.activeElement.tagName`);
  await A.press('Tab'); ok('Tab reaches Leave while the page looks for the friend', await at(A) === 'leave', await at(A));
  const again = (C) => C.until(`/Is the game server still running/.test(document.getElementById('twoIn').innerText)`, 60000); if (!ok('after a few tries both pages change what they say', await again(A) && await again(B), [await A.two(), await B.two()])) return;
  ok('  and the focus is still on Leave, for the one who put it there', await at(A) === 'leave', await at(A)); ok('  and nowhere for the one who did not', await at(B) === 'BODY', await at(B));
  await A.press('Enter'); ok('  where Enter leaves', await A.on('title'), await A.two());
}

async function main() {
  const all = [], unfinished = [], jobs = { levels: runLevels, live: runLive, things: runThings, foes: runFoes, drop: runDrop, press: runPress, alone: runAlone, focus: runFocus, doors: runDoors, junk: runJunk, seat: runSeat, hints: runHints, touch: runTouch };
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
