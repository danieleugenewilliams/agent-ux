'use strict';
// ===========================================================================
// Fix it or take the parts. A downed robot nearby shows a prompt: 🔧 opens
// the Quick Fix (drag each wire to the port of the same colour and shape),
// 🔩 opens the parts picker (choose up to takeMaxOf(r) of its parts; the
// rest is scrapped with the robot). A fixed robot gets a name, glows steady and
// joins the squad. Players, the prompt's buttons and __rb.choose / __rb.wire all
// go through chooseFor / connectWire / pickPart / takeParts. While either panel
// is open, h.repair = { r, kind: 'fix' | 'parts', ... } and the robot's clock holds.
// ===========================================================================
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// plugs[i] and ports[j] are indexes into WIRE_COLORS; link[i] is the port plug i is in (-1 = loose).
// burnt[i]: plug i is charred and won't go in until it's patched (patchWire); scrub[i]: taps left to
// strip it clean without a part.
// facts[i] (math wiring only, set when the Quick Fix opens): plug i's fact; null in colour wiring.
// typed[i] (math wiring only): plug i's fact is answered by typing it (setFacts), not by matching.
function makeWires(n, burnt = 0) {
  const plugs = shuffle(WIRE_COLORS.map((_, i) => i)).slice(0, n);
  let ports = shuffle(plugs.slice());
  for (let t = 0; t < 10 && n > 1 && ports.every((c, i) => c === plugs[i]); t++) ports = shuffle(ports);   // never straight across
  const bad = new Set(shuffle(plugs.map((_, i) => i)).slice(0, burnt));
  return { plugs, ports, link: plugs.map(() => -1), burnt: plugs.map((_, i) => bad.has(i)), scrub: plugs.map(() => FAULTS.scrub), facts: null, typed: plugs.map(() => false) };
}
// ---- Math wiring. The plugs keep their colours (each wire's cable), and plug i belongs in the port whose
// colour matches, as in colour wiring; but the ports show only answers (the answer of the plug that
// belongs there), so the facts are the only way to tell. No two answers on a board are the same.
const isMath = () => wiringMode() === 'math';
const STAGE_RANK = { new: 0, learning: 1, known: 2, mastered: 3 };
// the tracker picks one fact per plug, each one's answer different from every other on the board; a
// burnt plug gets the most familiar of them, the bigger product breaking a tie.
// Matched vs typed (M3): a New fact is matched, plug to port (its answer is on the board to learn from);
// a Learning, Known or Mastered fact is typed (recall), and so is a burnt plug's. Which is which is
// decided here, once per board: a miss that drops a fact to New doesn't turn its plug into a matched one.
// P3-1, from wave 1 (r.board): the wave's band picks the facts (warm: every wire; stretch: one wire, the rest
// today's pick), and a matched (New) fact always has at least 3 answer ports showing: decoys near its answer
// (setDecoys). Wave 0 boards are as before.
function setFacts(r) {
  const W = r.wires, picked = [], n = W.plugs.length, band = r.board?.band;
  // no plug straight across from its own port (with 2 or more), so where a port sits says nothing:
  // reshuffle, and if that keeps failing, rotate by one
  const across = (p) => p.some((c, i) => c === W.plugs[i]);
  for (let t = 0; t < 30 && n > 1 && across(W.ports); t++) W.ports = shuffle(W.ports.slice());
  if (n > 1 && across(W.ports)) W.ports = W.plugs.slice(1).concat(W.plugs[0]);
  for (let i = 0; i < W.plugs.length; i++) {
    const taken = new Set(picked.map((f) => f.answer));
    const clash = [];
    for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (taken.has(a * b)) clash.push(makeFact('×', a, b).key);
    for (const g of DIV_FACTS) if (taken.has(g.answer)) clash.push(g.key);   // (#142: and the ÷ facts with an answer already on it)
    const opts = { exclude: clash, ops: ['×'] };
    if (band === 'warm' || (band === 'stretch' && i === 0)) opts.band = band;
    // #142: a ÷ fact at most 1 wire in 3 (Facts.pickWire) and at most 1 a board (a board has up to 4 wires), the rest as before
    if (picked.some((g) => g.op === '÷')) opts.noDiv = true;
    let f = Facts.rec ? Facts.pickWire(opts) : null;
    if (!f || taken.has(f.answer)) {                     // nothing left on the child's open steps: any 1–9 fact with a new answer
      const free = []; for (let a = 1; a <= 9; a++) for (let b = a; b <= 9; b++) if (!taken.has(a * b)) free.push(makeFact('×', a, b));
      const g = free[Math.floor(Math.random() * free.length)]; f = { ...g, stage: Facts.rec ? Facts.stage(g.key) : 'new', why: 'board' };
    }
    picked.push({ op: f.op, a: f.a, b: f.b, key: f.key, answer: f.answer, stage: f.stage });
  }
  const order = picked.slice().sort((x, y) => STAGE_RANK[y.stage] - STAGE_RANK[x.stage] || y.answer - x.answer);
  const burnt = W.plugs.map((_, i) => i).filter((i) => W.burnt[i]), rest = W.plugs.map((_, i) => i).filter((i) => !W.burnt[i]);
  W.facts = []; [...burnt, ...rest].forEach((i, k) => { W.facts[i] = order[k]; });
  W.typed = W.facts.map((f) => f.stage !== 'new');
  W.missed = false;                                      // a miss on these facts (kept across tries: see fastRepair)
  // which way round a fact is shown (7 × 8 or 8 × 7) is random, so both get practised (#142: a ÷ fact is never turned round)
  W.facts.forEach((f) => { f.flip = f.op === '÷' ? false : Math.random() < 0.5; });
  if (r.board) setDecoys(W);
}
// No free answers (from wave 1): while any plug is matched (a New fact), the board shows at least 3 answers to
// choose from: decoy ports with answers near a matched fact's (7 × 6 = 42: 48 and 36, the table's neighbours),
// taken in turn from each matched fact. Every answer on the board stays distinct (the ❓ ones too). Then the ports
// are shuffled again, none straight across from its own plug.
function setDecoys(W) {
  W.decoys = []; W.ports = W.ports.filter((c) => c < DECOY);
  const matched = W.facts.filter((f, i) => !W.typed[i]);
  if (matched.length) {
    const used = new Set(W.facts.map((f) => f.answer));
    const near = matched.map((f) => {
      const out = [];
      // #142: a ÷ fact's decoys are answers near its own (54 ÷ 6 = 9: 8 and 7), never products that would give it away
      if (f.op === '÷') { for (const d of [-1, 1, -2, 2, -3, 3, -4, 4]) if (f.answer + d >= 1 && f.answer + d <= 9) out.push(f.answer + d); return out; }
      for (const [a, b] of [[f.a, f.b + 1], [f.a, f.b - 1], [f.a + 1, f.b], [f.a - 1, f.b], [f.a, f.b + 2], [f.a, f.b - 2], [f.a + 2, f.b], [f.a - 2, f.b], [f.a + 1, f.b + 1], [f.a - 1, f.b - 1]])
        if (a >= 1 && a <= 9 && b >= 1 && b <= 9) out.push(a * b);
      return out;
    });
    for (let k = 0; matched.length + W.decoys.length < 3 && k < 40; k++) {
      const v = near[k % near.length].find((x) => !used.has(x));
      if (v == null) continue;
      used.add(v); W.decoys.push(v);
    }
  }
  W.ports = W.ports.concat(W.decoys.map((_, k) => DECOY + k));
  const across = (p) => p.some((c, i) => c === W.plugs[i]);
  W.ports = shuffle(W.ports.slice());
  for (let t = 0; t < 30 && W.ports.length > 1 && across(W.ports); t++) W.ports = shuffle(W.ports.slice());
  for (let t = 0; t < W.ports.length && W.ports.length > 1 && across(W.ports); t++) W.ports = W.ports.slice(1).concat(W.ports[0]);
}
// plug i is answered by typing (math wiring): its fact is typed (W.typed), or it's burnt, and it isn't in yet
const typedPlug = (W, i) => !!W.facts && W.link[i] < 0 && (W.burnt[i] || !!W.typed?.[i]);
// the answer port j shows: the answer of the plug that belongs in it (null in colour wiring); a typed
// plug's port shows ❓ until it's answered, so a typed answer can't be found by elimination and copied
// (a decoy port shows its decoy answer, and is never hidden)
const portAnswer = (W, j) => (W.ports[j] >= DECOY ? W.decoys[W.ports[j] - DECOY] : W.facts ? W.facts[W.plugs.indexOf(W.ports[j])].answer : null);
const portHidden = (W, j) => W.ports[j] < DECOY && typedPlug(W, W.plugs.indexOf(W.ports[j]));
const factText = (f) => factStr(f, f.flip);   // (#142: 54 ÷ 6 too)
// a new try at the board (the Quick Fix opening): the clock starts, and the answers so far are cleared
// (a miss isn't: W.missed stays, so leaving after a miss and coming back can't earn a fast repair)
function startBoard(r) {
  const W = r.wires;
  W.t0 = W.last = Facts.now(); W.log = []; W.show = null;
}
// Record an answer on the board: plug i's fact, answered `value`. Thinking time counts: an answer is
// timed from when the board was last free to be answered (W.last: the board opening, or the board's
// previous answer, right or wrong, whichever is later) to the drop or ✔, however long the plug was
// held; so studying the board for 10 s and dragging in 0.5 s is 10.5 s. ms overrides it (tests).
// Through Facts.answer, so it lands in the child's record and that day's practice time.
function recordAnswer(r, i, value, ms) {
  const W = r.wires, now = Facts.now(), f = W.facts[i];
  const t = ms ?? Math.max(0, now - W.last);
  W.last = now;
  const res = Facts.answer(f, value, t);
  W.log.push({ plug: i, key: f.key, value, right: res.right, fast: res.fast, ms: Math.round(t) });
  if (res.right && res.fast) Sparks.burst(r.pos.x, r.pos.y + 3.4, r.pos.z, MATHFIX.sparks, SPARK_GLINT, 7);   // fast: extra gold sparks
  if (res.polished) { Sparks.burst(r.pos.x, r.pos.y + 4.4, r.pos.z, MATHFIX.sparks, SPARK_GLINT, 9); if (!Game.manual) Sfx.find(); }   // #115: a ⭐ polished: a small cheer
  if (!res.right) {                                       // a miss: the plug shows its right answer for a moment
    W.missed = true;
    const until = performance.now() + MATHFIX.show;
    W.show = { plug: i, until };
    setTimeout(() => { if (W.show?.until === until) { W.show = null; if (FixUI.mode === 'wires' && FixUI.r === r) FixUI.renderWires(); } }, MATHFIX.show + 20);
  }
  return res;
}
// was this repair fast: every fact answered right first time, on this try or an earlier one (a 🔌 swap
// answers none), under FACT.fast on average
function fastRepair(W) {
  const L = W.log || [];
  if (!W.facts || W.missed || !L.length || L.some((e) => !e.right)) return false;
  return L.reduce((s, e) => s + e.ms, 0) / L.length < FACT.fast;
}
function randomName() {
  const used = new Set(Game.robots.map((r) => r.name));
  const free = ROBOT_NAMES.filter((n) => !used.has(n));
  return (free.length ? free : ROBOT_NAMES)[Math.floor(Math.random() * (free.length || ROBOT_NAMES.length))];
}
const flatDist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
// The downed robot player h is close enough to deal with (nearest first)
function promptRobot(h) {
  let best = null, bd = REPAIR.promptRange;
  if (h.mech.state === 'down') return null;
  for (const r of Game.robots) { if (r.state !== 'down' || r.repairBy) continue; const d = flatDist(r, h.mech); if (d < bd) { bd = d; best = r; } }
  return best;
}
// choice: 'fix' opens the Quick Fix, 'parts' opens the parts picker.
// name: what to call it once fixed; leave it out and a random one is filled in
// (and the player is offered the chance to type their own).
// picks: with 'parts', a list of part ids takes those straight away (no picker).
function chooseFor(h, r, choice, name, picks) {
  if (!h || !r) return { ok: false, why: 'no robot' };
  if (h.mech.state === 'down') return { ok: false, why: 'powered down' };
  if (r.state !== 'down') return { ok: false, why: 'not down' };
  if (flatDist(r, h.mech) > REPAIR.promptRange) return { ok: false, why: 'too far' };
  if (r.repairBy && r.repairBy !== h) return { ok: false, why: 'busy' };
  if (r.net) return Two.want(h, r, choice, name, picks);   // #167 slice 7: asked of the friend's page
  if (choice === 'parts') {
    if (ROBOT_TYPES[r.type].noParts) return { ok: false, why: 'no parts' };   // #121: a clone drops no part
    if (picks !== undefined) return takeParts(h, r, picks);
    if (h.repair) cancelRepair(h);
    h.repair = { r, kind: 'parts', picks: [], cur: 0 };
    r.repairBy = h;
    if (h.idx === 0) FixUI.openPicker(r);
    return { ok: true };
  }
  if (choice !== 'fix') return { ok: false, why: 'fix or parts' };
  if (h.repair) cancelRepair(h);
  const typed = typeof name === 'string' && name.trim() !== '';
  const mate = Game.squad.includes(r);                  // #59: a powered-down squadmate: a rescue (it keeps its name, its place)
  const own = !ROBOT_TYPES[r.type].noSquad;              // #121: a clone takes no squad place: no name, nobody goes home
  h.repair = { r, kind: 'fix', name: mate ? r.name : typed ? name.trim().slice(0, 12) : own ? randomName() : null, askName: !typed && !mate && own, home: null, rescue: mate };
  r.repairBy = h; r.wires.link.fill(-1);
  // math wiring: the tracker picks the board's facts the first time it's opened (leaving and coming back
  // keeps them); colour wiring has none
  if (isMath()) { if (!r.wires.facts) setFacts(r); }
  else { r.wires.facts = null; r.wires.ports = r.wires.ports.filter((c) => c < DECOY); r.wires.decoys = null; }   // colour wiring: no decoys
  dealPuzzles(r);                                        // P3-1: the board's puzzles, dealt the first time it opens
  startBoard(r);
  // the squad is full: first ask which squadmate goes home (kind 'home'; the robot's clock holds)
  if (Game.squad.length >= REPAIR.squadMax && !mate && own) {
    h.repair.kind = 'home'; h.repair.cur = 0;
    if (h.idx === 0) FixUI.openHome(r);
    return { ok: true, ask: 'home' };
  }
  if (h.idx === 0) FixUI.openWires(r);
  return { ok: true };
}
// Pick the squadmate who goes home to make room, then wire the new robot up. It only goes
// home when the fix is done (fixRobot): backing out of the Quick Fix keeps the squad as it was.
function chooseHome(h, mate) {
  const rp = h.repair;
  if (!rp || rp.kind !== 'home') return { ok: false, why: 'not asking' };
  if (!mate || !Game.squad.includes(mate) || (mate.leader && mate.leader !== h)) return { ok: false, why: 'not in squad' };
  rp.kind = 'fix'; rp.home = mate;
  startBoard(rp.r);                                      // the board opens now: its clock starts here
  if (!Game.manual) Sfx.click();
  if (h.idx === 0) FixUI.openWires(rp.r);
  return { ok: true, home: mate.id };
}
// A squadmate goes home: it beams away in a column of light and leaves the squad (and the
// meadow); the squadmates left close up their places beside the leader.
function sendHome(r) {
  const i = Game.squad.indexOf(r); if (i < 0) return false;
  Game.squad.splice(i, 1);
  Game.squad.forEach((q, k) => { q.ai.slot = k; });
  for (let y = 0; y < 10; y += 2) Sparks.burst(r.pos.x, r.pos.y + y, r.pos.z, 10, SPARK_ZAP, 3);
  Impacts.flash(new V3(r.pos.x, r.pos.y + 3, r.pos.z), 4);
  removeRobot(r);
  if (!Game.manual) Sfx.home();
  Squad.gone(r, 'home');                                 // #58: and out of the saved squad, for good
  return true;
}
// ===========================================================================
// #58: the saved squad. A robot fixed into the squad is a recruit (r.saved false, a chevron on its chip). It earns its
// saved place, becoming a squadbot (r.saved true), when a wave after the one it was recruited in (r.recruitWave) clears
// with it in the squad and running (Squad.earn, from Waves.check). #190 (Daniel's option E): in the endless world there
// are no waves, so a robot fixed into the squad there is a squadbot at once (no recruit stage, no chevron), saved
// straight away with wave 0. Only squadbots are saved, in the child's record
// (fillSquad), each with its own id (r.uid). The save is written when one earns its place (or is fixed in the world), at each wave's end, when one
// is upgraded or mended, when one powers down or is rescued, when one leaves the squad, on pause, on a child switch, and
// when the page is hidden or closed. Guest's squad is never saved.
// What leaves the saved squad for good (Squad.gone, written straight away): destroyMate (its rescue clock ran out:
// 'time'; its parts were taken: 'parts'), sendHome ('home'), and a squadbot that was powered down on its rescue clock
// when the game reloaded ('reload', #76 question 6). Each goes in the record's squadGone, so no merge brings it back.
// ===========================================================================
const Squad = {
  // the record the live squad belongs to: whoever is playing's (null for Guest, nobody, or while Facts.as has another
  // child's record out)
  rec() { const C = Game.child; return C && !C.guest && Facts.child === C && Facts.rec ? fillSquad(Facts.rec) : null; },
  newId() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); },
  // a live squadbot as it's saved
  entry(r) {
    return { id: r.uid, type: r.type, name: r.name, gold: !!r.gold, glow: isHex(r.ownGlow ?? r.glowColor) ? r.ownGlow ?? r.glowColor : null, upg: { plating: r.upg?.plating || 0, job: r.upg?.job || 0 },
      health: Math.round(r.health * 1000) / 1000, damage: Object.fromEntries(AREAS.map((a) => [a, Math.round(r.damage[a] * 1000) / 1000])), down: r.state === 'down', at: r.recruitAt || 0, wave: r.recruitWave || 0 };
  },
  // write the live squad's squadbots into the record and save it. Returns whether it wrote
  sync() {
    const rec = this.rec(); if (!rec) return false;
    rec.squad = Game.squad.filter((r) => r.saved && r.uid).map((r) => this.entry(r)).slice(0, REPAIR.squadMax);
    Facts.save();
    return true;
  },
  // squadmate r has left the squad for good (how: 'time' | 'parts' | 'home'): a squadbot goes in squadGone; then the save
  gone(r, how) {
    const rec = this.rec(); if (!rec) return false;
    if (r.saved && r.uid && !rec.squadGone.some((g) => g.id === r.uid)) { rec.squadGone.push({ id: r.uid, how, at: Facts.now() }); rec.squadGone = rec.squadGone.slice(-SQUAD_SAVE.goneMax); }
    return this.sync();
  },
  // a wave is cleared: every recruit running in the squad that was recruited in an earlier wave has earned its place.
  // end = the wave has just cleared (its end: the save is written even if nobody earned). Returns the ids that earned
  earn(end) {
    const got = [];
    for (const r of Game.squad) if (!r.saved && r.state === 'ally' && Game.wave > (r.recruitWave ?? 0)) { r.saved = true; got.push(r.id); }
    if (got.length || end) this.sync();
    return got;
  },
  // take the live squad out of the meadow without it being destroyed or sent home (a child switch, a restore): keep(r)
  // says which stay. Any Quick Fix or parts pick under way is dropped first
  clear(keep = () => false) {
    for (const h of Game.humans) if (h.repair) cancelRepair(h);
    for (const r of Game.squad.filter((q) => !keep(q))) { Game.squad.splice(Game.squad.indexOf(r), 1); if (r.repairBy) cancelRepair(r.repairBy); removeRobot(r); }
    Game.squad.forEach((q, k) => { q.ai.slot = k; });
    updateHud.squadKey = null;
  },
  // bring whoever is playing's saved squad into the meadow beside the mech. A squadbot saved powered down is lost
  // ('reload'). One already in the meadow (the same id) isn't brought twice. Returns the robots brought
  bring() {
    const rec = this.rec(), out = []; if (!rec || !Game.humans[0]) return out;
    let lost = false;
    for (const e of rec.squad) {
      if (Game.squad.some((q) => q.uid === e.id)) continue;
      if (e.down) { rec.squadGone.push({ id: e.id, how: 'reload', at: Facts.now() }); lost = true; continue; }
      if (Game.squad.length >= REPAIR.squadMax) break;
      out.push(reviveMate(e));
    }
    if (lost) { rec.squadGone = rec.squadGone.slice(-SQUAD_SAVE.goneMax); this.sync(); }
    if (out.length) squadGlow();
    updateHud.squadKey = null;
    return out;
  },
  // the saved squad as the record on this device holds it (for __rb.squadSave): null for Guest or nobody
  saved() {
    const C = Game.child; if (!C || C.guest) return null;
    const r = store.get('facts.' + C.id, null); if (!Facts.valid(r, C)) return null;
    const f = fillSquad(JSON.parse(JSON.stringify(r)));
    return { child: C.id, squad: f.squad, gone: f.squadGone, raw: { squad: r.squad ?? null, squadGone: r.squadGone ?? null } };
  },
};
// the squad's damage saved when the page is hidden or closed (a reload, a tab shut)
document.addEventListener('visibilitychange', () => { if (document.hidden) Squad.sync(); });
addEventListener('pagehide', () => Squad.sync());
// #58: a saved squadbot back in the meadow, as fixRobot leaves a squadmate (without the board, the sounds or the name
// panel): its own id, name, colour, gold, upgrades (squadEnergy: its energy with them) and damage, beside and behind the mech
function reviveMate(e) {
  const p = Game.humans[0].mech, T = ROBOT_TYPES[e.type], k = Game.squad.length;
  let x = p.pos.x, z = p.pos.z;
  for (let t = 0; t < 12; t++) {
    const a = p.legHeading + Math.PI + (k - 1) * 0.7 + (t ? (Math.random() - 0.5) * 1.6 : 0), d = 7 + (t ? Math.random() * 4 : 0);
    x = p.pos.x - Math.sin(a) * d; z = p.pos.z - Math.cos(a) * d;
    if (!obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5)) break;
  }
  const r = spawnRobot(e.type, x, z);
  if (T.flies) { r.lift = T.alt; r.pos.y += T.alt; r.orbitA = 0; }
  if (e.glow) setGlowColor(r, e.glow);
  r.uid = e.id; r.saved = true; r.recruitWave = e.wave; r.recruitAt = e.at;
  r.gold = e.gold; r.downs = 1;                          // (it was beaten once, to be fixed: it drops no repair kit again)
  r.upg = { plating: e.upg.plating, job: e.upg.job };
  r.maxHealth = squadEnergy(r);
  r.state = 'ally'; r.leader = Game.humans[0];
  r.harm = {}; for (const a of AREAS) r.damage[a] = e.damage[a] || 0;
  r.health = clamp(e.health, 1, r.maxHealth);
  r.ai = { think: 0, mode: 'follow', slot: k };
  r.input.throttle = r.input.turn = 0; r.input.boost = false; r.input.attack = false;
  r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow;
  setRobotName(r, e.name);
  Game.squad.push(r);
  r.ownGlow = r.glowColor;
  return r;
}
function cancelRepair(h) {
  const rp = h.repair; if (!rp) return;
  rp.r.repairBy = null; h.repair = null;
  if (h.idx === 0 && (FixUI.mode === 'wires' || FixUI.mode === 'parts' || FixUI.mode === 'home')) FixUI.close();
}
// In the picker: tap a part to pick it, tap again to put it back. A pick past
// the robot's take limit (takeMaxOf: 2, or 1 for a drone) is refused (buzz, the tiles shake).
function pickPart(h, id) {
  const rp = h.repair; if (!rp || rp.kind !== 'parts') return 'not taking';
  if (!rp.r.parts.includes(id)) return 'not on this robot';
  const i = rp.picks.indexOf(id);
  if (i >= 0) { rp.picks.splice(i, 1); if (!Game.manual) Sfx.click(); return 'off'; }
  if (rp.picks.length >= takeMaxOf(rp.r)) { if (!Game.manual) Sfx.buzz(); return 'full'; }
  rp.picks.push(id);
  if (!Game.manual) Sfx.plug();
  return 'on';
}
// One wire: plug index -> port index. A wire in the wrong colour buzzes, sparks
// and springs back out; the robot stays down. The last right wire fixes it.
// Math wiring: dropping plug i on port j answers plug i's fact with port j's answer, recorded with its
// time (recordAnswer; ms overrides the time, for tests). A wrong one is a miss: the plug shows its
// right answer for a moment. A typed plug (or a burnt one) and its port (❓) can't be answered by a wire.
function connectWire(h, r, plug, port, ms) {
  const W = r.wires;
  if (!h.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  if (!(plug >= 0 && plug < W.plugs.length && port >= 0 && port < W.ports.length)) return 'no such wire';
  if (W.link[plug] >= 0 || W.link.includes(port)) return 'taken';
  if (W.burnt[plug]) {                                   // a charred plug won't go in: patch it first
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 8, SPARK_HOT, 4);
    if (!Game.manual) Sfx.buzz();
    return 'burnt';
  }
  if (typedPlug(W, plug)) { if (!Game.manual) Sfx.buzz(); return 'typed'; }   // tap it and type the answer
  if (W.facts && portHidden(W, port)) { if (!Game.manual) Sfx.buzz(); return 'hidden'; }
  if (W.facts) recordAnswer(r, plug, portAnswer(W, port), ms);
  if (W.plugs[plug] !== W.ports[port]) {
    r.wrongWires++;
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 12, SPARK_ZAP, 5);
    if (!Game.manual) Sfx.buzz();
    return 'wrong';
  }
  W.link[plug] = port;
  Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 6, SPARK_ZAP, 3);
  if (!Game.manual) Sfx.plug();
  if (boardDone(r)) fixRobot(h, r);
  return 'ok';
}
// A burnt plug: a 🔌 from the bag swaps in a new wire at once ('new'); with no 🔌, each tap
// strips some char off ('scrub', FAULTS.scrub taps) until it's clean ('clean'). Either way the
// plug then goes in like any other. Math wiring has no scrubbing: with no 🔌 the plug's fact is
// typed in instead ('type': typeAnswer), and a right answer snaps it into its port.
function patchWire(h, r, plug) {
  const W = r.wires;
  if (!h.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  if (!(plug >= 0 && plug < W.plugs.length)) return 'no such wire';
  if (!W.burnt[plug]) return 'not burnt';
  if (W.facts && !(Game.bag.wiring > 0)) return 'type';
  if (Game.bag.wiring > 0) {
    Game.bag.wiring--; if (!Game.bag.wiring) delete Game.bag.wiring;
    W.burnt[plug] = false;
    Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 14, SPARK_MEND, 4);
    if (!Game.manual) Sfx.mendParts();
    return 'new';
  }
  W.scrub[plug]--;
  Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 6, SPARK_HOT, 3);
  if (W.scrub[plug] > 0) { if (!Game.manual) Sfx.scrub(); return 'scrub'; }
  W.burnt[plug] = false;
  if (!Game.manual) Sfx.plug();
  return 'clean';
}
// Math wiring, a typed plug (a Learning / Known / Mastered fact, or a burnt plug): type its fact. Right:
// any char is gone and the wire snaps into its port ('ok'; the last one fixes the robot). Wrong: a miss
// (as a wrong wire is: recorded, re-queued by the tracker), the plug shows its right answer for a moment
// and stays loose ('wrong'). Recorded like a wire (recordAnswer), timed the same way.
function typeAnswer(h, r, plug, value, ms) {
  const W = r.wires;
  if (!h.repair || h.repair.r !== r || h.repair.kind !== 'fix') return 'not fixing';
  if (!W.facts) return 'not math';
  if (!(plug >= 0 && plug < W.plugs.length)) return 'no such wire';
  if (W.link[plug] >= 0) return 'taken';
  if (!typedPlug(W, plug)) return 'not typed';
  if (value === '' || value == null) return 'empty';
  const res = recordAnswer(r, plug, Number(value), ms);
  if (!res.right) {
    r.wrongWires++;
    Sparks.burst(r.pos.x, r.pos.y + 3, r.pos.z, 12, SPARK_ZAP, 5);
    if (!Game.manual) Sfx.buzz();
    return 'wrong';
  }
  W.burnt[plug] = false;
  W.link[plug] = W.ports.indexOf(W.plugs[plug]);
  Sparks.burst(r.pos.x, r.pos.y + 3.2, r.pos.z, 14, SPARK_MEND, 4);
  if (!Game.manual) Sfx.plug();
  if (boardDone(r)) fixRobot(h, r);
  return 'ok';
}
function fixRobot(h, r) {
  const rp = h.repair; h.repair = null; r.repairBy = null;
  // P3-1: the fix's time, from the board opening (this try) to the reboot, with its slot counts (Game.fixes keeps them all)
  const B = r.board, W = r.wires, now = Facts.now();
  Game.lastFix = { ms: Math.max(0, Math.round(now - (W.t0 ?? now))), math: W.plugs.length, puzzles: B?.puzzles?.length ?? 0, types: B?.puzzles?.map((q) => q.type) ?? [],
    wrong: B?.puzzles?.reduce((s, q) => s + q.wrong, 0) ?? 0, wiring: W.facts ? 'math' : 'colour', wave: Game.wave, band: B?.band ?? null, target: B?.target ?? null, at: now };
  Game.fixes.push(Game.lastFix);
  if (B) Facts.addFix(Game.lastFix.ms);                  // #48: a ramp fix's time, in the child's record (wave 0 writes nothing)
  if (Game.squad.includes(r)) { rescueMate(r); if (h.idx === 0) FixUI.close(); return; }   // #59: a rescued squadmate
  Two.fixed(r);
  World.beat(r);                                         // #198: a world robot fixed: gone for good, saved (before Squad.sync)
  if (ROBOT_TYPES[r.type].vanish) { cloneFixed(h, r); return; }                           // #121: a clone vanishes
  if (ROBOT_TYPES[r.type].boss) { bossFixed(h, r); return; }                              // #122: the Knight: its part and trophy
  // the squad was full: the one picked goes home now (#59: unless the squad has lost one since, a downed squadmate's clock
  // running out mid-fix, so there's room already)
  if (rp.home && Game.squad.length >= REPAIR.squadMax) sendHome(rp.home);
  // a fast math repair: it comes back gold, with more health, and the wave's clear screen gets a 🌟
  r.gold = fastRepair(r.wires);
  // a squadmate is tougher than the glitched robot it was: ALLY.energy × its type's energy (not the wave's toughened one)
  r.maxHealth = Math.round(ROBOT_TYPES[r.type].health * ALLY.energy);
  if (r.gold) { r.maxHealth = Math.round(r.maxHealth * MATHFIX.health); setGlowColor(r, MATHFIX.gold); Game.waveStats.fast++; }
  r.state = 'ally'; r.health = r.maxHealth; r.leader = h;
  r.harm = {}; for (const a of AREAS) r.damage[a] = 0;   // #59: no damage yet (its harm as a squadmate sets the board if it powers down)
  r.upg = { plating: 0, job: 0 };                        // G3: its own garage upgrades start at none
  // #58: a recruit, until it earns its place; #190: in the world a squadbot at once (no waves to earn it in)
  r.uid = Squad.newId(); r.saved = !!Game.world; r.recruitWave = Game.wave; r.recruitAt = Facts.now();
  r.ai = { think: 0, mode: 'follow', slot: Game.squad.length };
  r.input.throttle = r.input.turn = 0; r.input.boost = false; r.input.attack = false;
  r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow;   // its own colour (or gold), held steady (the glitch flicker is gone)
  setRobotName(r, rp.name);
  Game.squad.push(r);
  if (r.saved) Squad.sync();                             // #190: a world squadbot saved straight away (Guest: nothing)
  r.ownGlow = r.glowColor; squadGlow();                  // G4: gold plating's glow on the newcomer too
  Sparks.burst(r.pos.x, r.pos.y + 3.5, r.pos.z, 50, SPARK_ZAP, 9);
  if (!Game.manual) Sfx.fixed();
  if (h.idx === 0) { if (rp.askName) FixUI.openName(r); else FixUI.close(); }
  Game.waveStats.fixed++; Waves.check();
}
// G3: a squadmate's energy with its plating: its squadmate energy (ALLY.energy × its type's, × MATHFIX.health if
// gold), SQUAD_UP.energy more a level, worked out unrounded and rounded once
const squadEnergy = (r) => Math.round(ROBOT_TYPES[r.type].health * ALLY.energy * (r.gold ? MATHFIX.health : 1) * (1 + SQUAD_UP.energy * (r.upg?.plating || 0)));
// what squadmate r's upgrades do now: energy, and its job (ram damage, rifle range m, scout range m or chain bounces)
function squadEffects(r) {
  const J = SQUAD_JOB[r.type];
  const job = { ram: ramDamage(r), range: r3(sniperRange(r)), scout: r3(scoutRange(r)), chain: bounceChain(r), kick: flankDmg(r), link: r3(linkRange(r)) }[J.what];   // (#120: kick, the flanker's; #123: link, the satellite's range)
  return { maxHealth: r.maxHealth, job: { what: J.what, value: job } };
}
function setRobotName(r, name) {
  r.name = name;
  const md = r.model;
  if (!md.label) {
    md.label = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false, transparent: true }));
    md.label.scale.set(5, 1.25, 1); md.label.position.y = md.barY + 1.1; md.label.renderOrder = 7; md.root.add(md.label);
  }
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.font = '900 72px "Titan One", "Asap", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#14182a'; g.strokeText(name, 256, 66);
  g.fillStyle = r.glowColor || ALLY.color; g.fillText(name, 256, 66);     // in its glow colour, like its HUD tag
  md.label.material.map?.dispose(); md.label.material.map = new THREE.CanvasTexture(c); md.label.material.map.colorSpace = THREE.SRGBColorSpace; md.label.material.needsUpdate = true;
}
// Take the picked parts (ids from r.parts) into the bag; the rest is scrapped
// with the robot. Every check runs before anything changes, so a refusal leaves
// the robot down where it was and the bag as it was.
function takeParts(h, r, picks) {
  if (!Array.isArray(picks) || !picks.length) return { ok: false, why: 'pick a part' };
  if (picks.length > takeMaxOf(r)) return { ok: false, why: 'too many', max: takeMaxOf(r) };
  if (new Set(picks).size !== picks.length) return { ok: false, why: 'same part twice' };
  if (!picks.every((id) => r.parts.includes(id))) return { ok: false, why: 'not on this robot' };
  if (r.repairBy) cancelRepair(r.repairBy);
  Two.fixed(r);
  if (!Game.squad.includes(r)) World.beat(r);            // #198: a world robot taken apart: gone for good, saved
  for (const id of picks) { Game.bag[id] = (Game.bag[id] || 0) + 1; Garage.collect(id, r.type); }
  // a part that `unlocks` a weapon (the Sniper's 🔭 scope: the rail gun) makes it selectable
  const unlocked = picks.map((id) => PARTS[id].unlocks).filter((w) => w && WEAPON[w] && !Game.unlocked.has(w));
  for (const w of unlocked) unlockWeapon(w);
  destroyMate(r, 'parts');                               // #59: a powered-down squadmate taken apart is destroyed (gone for good)
  removeRobot(r);
  Game.waveStats.taken++; Waves.check();
  Sparks.burst(r.pos.x, r.pos.y + 2.5, r.pos.z, 45, SPARK_HOT, 8);
  if (!Game.manual) Sfx.salvage();
  return { ok: true, took: picks.slice(), scrapped: r.parts.filter((id) => !picks.includes(id)), unlocked };
}
function unlockWeapon(w) {
  Game.unlocked.add(w);
  updateHud.newWpn = w;                                  // its slot pulses on the HUD
  if (!Game.manual) Sfx.newWeapon();
}
// Take a robot out of the meadow for good (taken apart, or sent home), and free what it built:
// its own materials, every mesh geometry (each robot builds fresh ones) and its sprite materials;
// the cached mat() materials and three's shared sprite geometry stay
function removeRobot(r) {
  const i = Game.robots.indexOf(r); if (i >= 0) Game.robots.splice(i, 1);
  freeModel(r.model);
}
function freeModel(md) {
  scene.remove(md.root);
  md.glow.dispose(); md.armour.dispose(); md.label?.material.map?.dispose(); md.treads?.tex.dispose();   // (#121: a clone's tracks)
  md.root.traverse((o) => { if (o.isMesh) { if (!o.geometry.userData.shared) o.geometry.dispose(); } else if (o.isSprite) o.material.dispose(); });   // (#124: a model's geometry is shared)
}
// #124: robot r, built in code because its model wasn't in yet when it came (a squad restored as the pilot is picked, a
// fast first wave), puts its model on once it is: the same glow colour and name tag, the code-built one freed
function reskin(r) {
  const T = ROBOT_TYPES[r.type], old = r.model, md = T.build(T.paint);
  if (!md.model) { freeModel(md); return; }
  md.root.position.copy(old.root.position); md.root.rotation.copy(old.root.rotation); md.root.visible = old.root.visible;
  freeModel(old); scene.add(md.root); r.model = md;
  setGlowColor(r, r.glowColor);
  if (r.name) setRobotName(r, r.name);
}
// A squadmate's brain: the same 20 Hz think and the same input fields as a
// glitched robot, but it walks to its slot beside and behind its leader.
function allyAI(r, dt) {
  const inp = r.input, lead = r.leader?.mech || Game.humans[0]?.mech;
  inp.boost = false; inp.attack = false;
  if (!lead) { inp.throttle = inp.turn = 0; return; }
  const [sx, sb] = SQUAD_SLOTS[r.ai.slot % SQUAD_SLOTS.length], h = lead.legHeading;
  // #270: its leader near a tower (byTower), or was within the last SQUAD_REJOIN s (rejoin): for the walk round the
  // leader's side (below)
  const byTower = Game.world && !!World.inTower(lead.pos.x, lead.pos.z, -SQUAD_TOWER_NEAR);
  r.ai.offTower = byTower ? 0 : (r.ai.offTower ?? Infinity) + dt;
  const rejoin = Game.world && r.ai.offTower < SQUAD_REJOIN;
  // #270: settled where it rocked (below), it stays put, facing the way its leader faces, until its leader walks on or
  // turns (its slot moves), or it's moved off the spot
  const hold = r.ai.hold;
  if (hold && (Math.hypot(lead.pos.x - hold.lx, lead.pos.z - hold.lz) > 1.5 || Math.abs(wrapAngle(h - hold.lh)) > 0.5 || Math.hypot(r.pos.x - hold.x, r.pos.z - hold.z) > 2)) {
    // (and on from a hold away from a tower, it walks round the leader's side for SQUAD_REJOIN s too (below): held in front
    // of player 1 out in the open, player 1 turning on 0.6 rad left it in front still, and it rocked and was held again,
    // 15 m off its slot. Decision (a): back in its slot once player 1 walks on or turns)
    r.ai.hold = null; if (!byTower) r.ai.offTower = 0;
  }
  if (r.ai.hold) { inp.throttle = 0; inp.turn = clamp(-wrapAngle(h - r.legHeading) * 2.5, -1, 1); inp.aimYaw = r.legHeading; r.ai.mode = 'idle'; return; }
  const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
  let tx = lead.pos.x + rx * sx - fx * sb, tz = lead.pos.z + rz * sx - fz * sb;
  // #245: in the world, a slot that falls in a tower its leader isn't in moves in towards the leader until it's clear of
  // the tower's walls (it can't stand in there, and World.round leaves alone a tower its target is in); with the leader
  // right by the wall, all the way in to the leader. (Leaving out "right by" too left a Charger's slot in the tower with
  // player 1 3 m out from its wall: hand-back 2)
  // #262: with the leader in a tower, its slot comes in towards the leader until it's in that tower, clear of its walls
  // by as much (outside it, or in among its wall circles, it stood behind the wall from its leader)
  const pad = -(r.spec.radius + 1.5), lt = Game.world && World.inTower(lead.pos.x, lead.pos.z, 0);
  let pulled = false;
  for (let k = 0; Game.world && k < 12; k++) {
    if (lt) { if (World.inTower(tx, tz, -pad) === lt) break; }
    else if (!World.inTower(tx, tz, pad)) break;
    tx += (lead.pos.x - tx) / (12 - k); tz += (lead.pos.z - tz) / (12 - k); pulled = true;
  }
  // #262 (#284's review): one doorway for the squad. Outside its leader's tower, a mate gives the door to a squadmate
  // further in than it is (in the doorway, or just past it or in front of it) and waits at its own spot out in front of the
  // door (World.doorWait) instead, settled there. Every mate made for the one spot in front of the door, and the first one
  // in stopped in the doorway, so the later ones drove circles round that spot for good
  const wait = lt && !World.inTower(r.pos.x, r.pos.z, 0) && World.doorAhead(r, lt, Game.squad.filter((q) => q !== r && q.state === 'ally' && (q.leader?.mech || Game.humans[0]?.mech) === lead));
  // (its spot on the side of the door its slot is on, from where the leader faces, so it doesn't cross the doorway's lane)
  if (wait) { const side = Math.sign((sx || SQUAD_SLOTS[0][0]) * (rx * -lt.nz + rz * lt.nx)) || 1, w = World.doorWait(lt, r.ai.slot, r.spec.radius, side); tx = w.x; tz = w.z; pulled = false; }
  const dx = tx - r.pos.x, dz = tz - r.pos.z, dist = Math.hypot(dx, dz);
  // #304: where its leader last turned round (0.5 rad or more). Decision (a) lets it be parked off its slot after player 1
  // turns round, until player 1 moves 1.5 m. Walked on past that and still more than 6 m from its slot (far; the slot as
  // pulled in above, so a mate stuck behind player 1 in a doorway with its slot in the tower is as before), it isn't held
  // (below) and goes round its leader when its leader is in its way (r.ai.orbit, below): a Ninja left in front of player 1 by a tower door
  // after player 1 turned round and walked out rocked again at the next stop, still by the tower, and was held 12-14 m off
  let tn = r.ai.turnAt;
  if (!tn || Math.abs(wrapAngle(h - tn.h)) >= 0.5) tn = r.ai.turnAt = { x: lead.pos.x, z: lead.pos.z, h };
  const far = Game.world && dist > 6 && Math.hypot(lead.pos.x - tn.x, lead.pos.z - tn.z) > 1.5;
  // #304 (PR #309's reviews): the way it goes round its leader while far (r.ai.orbit, below), kept until it isn't far any
  // more or its leader walks on 1 m or turns 0.3 rad
  const ob0 = r.ai.orbit;
  if (ob0 && (!far || Math.hypot(lead.pos.x - ob0.lx, lead.pos.z - ob0.lz) > 1 || Math.abs(wrapAngle(h - ob0.lh)) > 0.3)) r.ai.orbit = null;
  // #245: a slot pulled in inside the back-off ring (the leader by a wall) can't be reached without coming nose to nose,
  // so follow pulled the mate in and back-off pushed it out for ever. At the ring with its pulled slot inside it, it's in
  // its slot. (Only a pulled slot: every other slot is as before, the meadow's included)
  // Not while it's more than 1.5 m inside a tower its leader isn't in: out of the door first (wayOut, below), or it went
  // idle in there (hand-back 2). On the doorstep it can stop: player 1 stood 3 m out from the door leaves no room past
  const ring = MECH.radius + r.spec.radius + 2.5, mt = Game.world && World.inTower(r.pos.x, r.pos.z, 0), stuckIn = !!mt && mt !== lt;
  const deep = stuckIn && World.inTower(r.pos.x, r.pos.z, 1.5) === mt;
  // #262: with the leader in a tower, only from in there or from in front of its door (not from behind its wall)
  const inLead = !lt || mt === lt || World.doorLined(r.pos.x, r.pos.z, lt, r.spec.radius);
  const atRing = pulled && !deep && inLead && Math.hypot(tx - lead.pos.x, tz - lead.pos.z) < ring && Math.hypot(lead.pos.x - r.pos.x, lead.pos.z - r.pos.z) < ring + 1;
  // #317: a slot pulled in off a tower's wall, its leader and itself outside every tower: within 3 m of it, it's in its slot.
  // By the wall, a Ninja came within 2-3 m of it and missed the 1.5 m ring; round's corner then sent it off 8-11 m and
  // back, round and round, settling only after 30-40 s or never (the slot is a stand-in by the wall already)
  // Only with the tower in its way there (World.round has a corner for it): stopped 3 m short with the way clear, the first
  // mate stood in the others' way, and a Charger went round them by the doorway for 17 s (PR #334's review)
  const near = pulled && !lt && !mt && dist < 3 && !!World.round(r, { pos: { x: tx, z: tz } });
  let err;
  if (dist < 1.5 || atRing || near) { inp.throttle = 0; err = wrapAngle(h - r.legHeading); r.ai.mode = 'idle'; }   // in its slot: face the way the leader faces
  else {
    // walk round the leader and the other squadmates, not through them
    const bodies = [{ x: lead.pos.x, z: lead.pos.z, r: MECH.radius + 1.5 }, ...Game.squad.filter((q) => q !== r).map((q) => ({ x: q.pos.x, z: q.pos.z, r: q.spec.radius + 0.5 }))];
    // #245: a tower between it and its slot: round it by a corner first (World.round, as a Bouncer chasing its foe does,
    // #231), and out of the door first from inside a tower its leader isn't in (World.wayOut). It steered straight at the
    // slot, so with the leader past a tower it stood behind the tower's wall
    // #262: its leader in a tower (its slot in there too, above): in at that tower's door (World.wayIn). round leaves alone a
    // tower its target is in, so it steered straight at the slot and pushed on the wall, turning back and forth
    let via = !Game.world ? null : stuckIn ? World.wayOut(r.pos.x, r.pos.z, r.spec.radius)
      : lt && !wait ? World.wayIn(r.pos.x, r.pos.z, lt, r.spec.radius) : World.round(r, { pos: { x: tx, z: tz } });
    // #270 (PR #294's review): just after its leader was near a tower (rejoin, not byTower: with the leader still near one, it
    // brought new rocking at the door in 3 of 144 cases), with the leader close and between it and its
    // slot: round the leader's side first, outside the back-off ring. Mates may stop in front of player 1 by a tower; player 1
    // turning round and walking on past one left it ahead with its slot behind player 1, out in the open, and it walked at
    // player 1, backed off at the ring and came on again for good (held there, before: 12 m off its slot)
    // #304 (PR #309's reviews): far (above), round its leader instead, on a circle just outside the back-off ring (r.ai.orbit),
    // when its way to its slot (or to round's corner of a tower) runs into its leader: a step at a time round the circle,
    // the way that's shorter unless the circle that way runs into a tower (then the other way; and if both do, the way whose
    // circle is clear of towers as far as where its way on would be clear), until its way on is clear of its leader (by
    // more than it took to start). The way round is kept (above), so it doesn't swap from one side to the
    // other as it goes. Walking round the side as just after a tower, worked out afresh each step, the spot by the leader's
    // side fell in front of the tower when player 1 stood a few metres out with its back to it: round's corner then took
    // it off the other way, and back, and it never settled (70 throttle flips in 120 s); or it came nose to nose with
    // player 1, backed off and came on again, 14 m off its slot. Not on its way out of or into a tower (wayOut, wayIn)
    let side = false, orbit = false;
    const touch = MECH.radius + r.spec.radius + 0.5;
    if (far && !stuckIn && !(lt && !wait)) {
      const g = via || { x: tx, z: tz }, ex = g.x - r.pos.x, ez = g.z - r.pos.z, ed = Math.hypot(ex, ez) || 1;
      const px = lead.pos.x - r.pos.x, pz = lead.pos.z - r.pos.z, along = (px * ex + pz * ez) / (ed * ed), cr = Math.abs(ex * pz - ez * px) / ed;
      let ob = r.ai.orbit;
      if (along > 0 && along < 1 && cr < touch + (ob ? 1.5 : 0.5)) {
        const R = ring + 1.5, am = Math.atan2(-px, -pz), d = wrapAngle(Math.atan2(g.x - lead.pos.x, g.z - lead.pos.z) - am);
        // (clear that way: no step round the circle in a tower all the way to the spot by the leader its way on points at;
        // or, failing both ways, (part) no step in a tower as far as the spot from where its way on is clear of its leader)
        const clear = (s, part) => { const span = s * d > 0 ? Math.abs(d) : 2 * Math.PI - Math.abs(d);
          for (let a = 0.3; a < span; a += 0.3) {
            const vx = lead.pos.x + Math.sin(am + s * a) * R, vz = lead.pos.z + Math.cos(am + s * a) * R;
            if (World.inTower(vx, vz, pad)) return false;
            if (!part) continue;
            const wx = g.x - vx, wz = g.z - vz, wd = Math.hypot(wx, wz) || 1, qx = lead.pos.x - vx, qz = lead.pos.z - vz, al = (qx * wx + qz * wz) / (wd * wd);
            if (!(al > 0 && al < 1 && Math.abs(wx * qz - wz * qx) / wd < touch + 1.5)) return true;
          }
          return true; };
        if (!ob) { const s0 = Math.sign(d) || Math.sign(sx) || 1, s = clear(s0) ? s0 : clear(-s0) ? -s0 : clear(s0, true) ? s0 : clear(-s0, true) ? -s0 : 0;
          if (s) ob = r.ai.orbit = { s, lx: lead.pos.x, lz: lead.pos.z, lh: h }; }
        if (ob) { const q = am + ob.s * 0.7; via = { x: lead.pos.x + Math.sin(q) * R, z: lead.pos.z + Math.cos(q) * R }; orbit = true; }
      } else if (ob) r.ai.orbit = null;
    }
    if (!orbit && rejoin && !byTower && !via) {
      const px = lead.pos.x - r.pos.x, pz = lead.pos.z - r.pos.z, along = (px * dx + pz * dz) / (dist * dist), cr = (dx * pz - dz * px) / dist;
      if (along > 0 && along < 1 && Math.abs(cr) < ring + 0.5 && Math.hypot(px, pz) < ring + 4) {
        const s = -Math.sign(cr) || Math.sign(sx) || 1;
        via = { x: lead.pos.x - dz / dist * s * (ring + 1.5), z: lead.pos.z + dx / dist * s * (ring + 1.5) }; side = true;
      }
    }
    const gx = via ? via.x - r.pos.x : dx, gz = via ? via.z - r.pos.z : dz;
    const raw = wrapAngle(Math.atan2(-gx, -gz) - r.legHeading);
    // (#304: going round its leader, not bent off it (the circle keeps clear of it); and turned the way it's going when that's
    // well off its nose, or when a squadmate or a wall bent it in at its leader: bent straight ahead, nose to nose with
    // player 1, it backed off and came on again for good)
    err = avoid(r, raw, via ? Math.hypot(gx, gz) : dist, orbit ? bodies.slice(1) : bodies, !via || side || orbit);   // (round's corner, not bent off the wall circles: #231)
    if (orbit) { const ox = lead.pos.x - r.pos.x, oz = lead.pos.z - r.pos.z, oh = r.legHeading + err, ux = -Math.sin(oh), uz = -Math.cos(oh);
      if (Math.abs(raw) > 1.2 || (ox * ux + oz * uz > 0 && Math.abs(ox * uz - oz * ux) < touch && Math.hypot(ox, oz) < ring + 1)) err = raw; }
    // #262: off to its spot by the door, it turns that way first. Facing in at the door, the door's wall circles, player 1
    // and the mate in the doorway bent it straight back in, so it pushed in at player 1 and backed off for good
    if (wait && Math.abs(raw) > 1.2) err = raw;
    inp.throttle = Math.abs(err) > 1.3 ? 0.2 : clamp(dist / 6, 0.25, 1);
    inp.boost = dist > 14 && Math.abs(err) < 0.4;                        // sprint to catch up
    // nose to nose with the leader: back off instead of shoving the mech. (On its way out of a tower, only when it's about
    // to touch: the back-off ring held it 3-4 m inside the door behind player 1 standing just out of it, hand-back 2. #262:
    // nor on its way to its spot by the door, past player 1 standing just inside it: it went forward and back for good)
    const lx = lead.pos.x - r.pos.x, lz = lead.pos.z - r.pos.z, ld = Math.hypot(lx, lz) || 1;
    // #270: in the world, between touching and the back-off ring, only when the way it's steering runs into the leader: its
    // way to its slot passing beside the leader, it backed off at the ring, came on again and backed off for good
    // (anywhere in the world, as settling below: Daniel's decision (a), 2026-12-03. The meadow is as before)
    const hd = r.legHeading + err, ux = -Math.sin(hd), uz = -Math.cos(hd);
    const into = !Game.world || ld < touch || (lx * ux + lz * uz > 0 && Math.abs(lx * uz - lz * ux) < touch);
    if (ld < (stuckIn || wait ? touch : ring) && into && (-lx * Math.sin(r.legHeading) - lz * Math.cos(r.legHeading)) / ld > 0.3) { inp.throttle = -0.6; inp.boost = false; }
    r.ai.mode = 'follow';
    // #270: by a tower, with its leader standing still, follow and back off could take turns for good: pushing past a
    // leader standing in the doorway it was stuck behind, or at the back-off ring with its way to its slot past the leader,
    // forward and back 20-60 times in 20 s. Its throttle flipped between forward and back 4 times in any 8 s while its leader
    // stayed put (not 1 m on, not turned) and it stayed within 3.5 m: it settles there (r.ai.hold, above). Anywhere in the
    // world, out in the open too, where the same rocking came after player 1 turned round: Daniel's decision (a), 2026-12-03.
    // There it may be held in front of player 1 or on the wrong side until player 1 walks on 1.5 m or turns 0.5 rad. (The
    // meadow is as before). Not while it walks round player 1's side just after a tower, or after a hold out in the open
    // (rejoin, away from a tower): held then, a mate still working round player 1 after a walk out of a tower was parked
    // 5-12 m off its slot with player 1 8 m on (3 of 392 walk-on legs; finding 1 of PR #294's first review again)
    if (Game.world && !(rejoin && !byTower) && !far) {
      let k = r.ai.rock;
      if (!k || Math.hypot(lead.pos.x - k.lx, lead.pos.z - k.lz) > 1 || Math.abs(wrapAngle(h - k.lh)) > 0.3 || Math.hypot(r.pos.x - k.x, r.pos.z - k.z) > 3.5)
        k = r.ai.rock = { t: 0, f: [], last: 0, x: r.pos.x, z: r.pos.z, lx: lead.pos.x, lz: lead.pos.z, lh: h };
      const sg = inp.throttle > 0.05 ? 1 : inp.throttle < -0.05 ? -1 : 0;
      k.t += dt; if (sg && k.last && sg !== k.last) k.f.push(k.t); if (sg) k.last = sg;
      while (k.f.length && k.f[0] < k.t - 8) k.f.shift();
      if (k.f.length >= 4) { r.ai.hold = { x: r.pos.x, z: r.pos.z, lx: lead.pos.x, lz: lead.pos.z, lh: h }; r.ai.rock = null; inp.throttle = 0; inp.boost = false; r.ai.mode = 'idle'; }
    } else r.ai.rock = null;
  }
  inp.turn = clamp(-err * 2.5, -1, 1);
  inp.aimYaw = r.legHeading;
}

// Glow is gameplay, so it's simulated (and testable), not just drawn.
// Glitched: jumps between near-dark and far past the bloom threshold, faster
// when winding up or charging. Down: dark, then blinks as the reboot nears.
function robotGlow(r, dt) {
  if (r.state === 'glitched') {
    const T = ROBOT_TYPES[r.type];
    r.glowMode = 'flicker';
    (T.flicker || glitchFlicker)(r, dt, T.hot(r));
  } else if (r.state === 'ally') { r.glowMode = 'steady'; r.glow = r.gold ? MATHFIX.glow : ALLY.glow; }
  else if (r.downT > ROBOT.warnTime || r.repairBy) { r.glowMode = 'off'; r.glow = 0.03; }
  else { r.glowMode = 'blink'; const hz = 1.5 + (ROBOT.warnTime - r.downT) * 1.5; r.glow = Math.sin(r.t * hz * Math.PI * 2) > 0.3 ? 3.5 : 0.03; }
}

// The glitched flicker (the Charger's, the drones' and the Bouncer's): jumps between
// near-dark and far past the bloom threshold, faster when it's about to attack.
function glitchFlicker(r, dt, hot) {
  r.flickT -= dt;
  if (r.flickT <= 0) {
    const u = Math.random();
    r.flickT = hot ? 0.03 + Math.random() * 0.05 : 0.04 + Math.random() * 0.14;
    r.glow = u < 0.3 ? 0.04 : u < 0.42 ? 0.6 : hot ? 6 + Math.random() * 2 : 2.8 + Math.random() * 2.4;
  }
}
// The Sniper's tell: its eye stutters in pairs (blink-blink, pause), twice as fast while
// it aims, and every so often a pair drops out
function stutterGlow(r, dt, hot) {
  const P = hot ? 0.45 : 0.9, u = (r.t % P) / P, cyc = Math.floor(r.t / P);
  const skip = (cyc * 7919 + r.id * 104729) % 5 === 0;
  r.glow = !skip && (u < 0.12 || (u > 0.24 && u < 0.36)) ? (hot ? 6.5 : 4.5) : 0.05;
}

// a ring champion whose ring is out of the loaded chunks (never a squadmate's: a fixed champion in the squad goes where
// the squad goes). Only a won ring keeps its champion then (#201, #218): ringGone takes any other ring's with its chunk
function ringUnloaded(r) { return !!r.ring && !!Game.world && !Game.squad.includes(r) && !World.rings.has(r.ring); }
// #230: a won ring's champion left glitched holds still while its ring is away (as #201 holds a downed one's clock): its
// brain off (tick) and its legs stopped, so it's still inside the ropes, where ringTick last held it, when the ring loads
function ringHeld(r) { return r.state === 'glitched' && ringUnloaded(r); }

function robotTick(r, dt) {
  if (r.net) { Two.puppetTick(r, dt); return; }          // #167 slice 7
  const T = ROBOT_TYPES[r.type];
  r.t += dt;
  if (r.state === 'down') {
    r.input.throttle = r.input.turn = 0; r.input.boost = false;
    // the clock holds while someone is fixing it, and (#201) while a ring champion's ring is out of the loaded chunks:
    // a champion beaten and left behind is still down, to fix or salvage, when the player comes back (never a squadmate's:
    // a fixed champion downed in the squad has its rescue clock as any squadmate has)
    if (!r.repairBy && !ringUnloaded(r)) r.downT -= dt;
    if (r.downT <= 0) { if (Game.squad.includes(r)) { destroyMate(r, 'time'); return; } reboot(r); }   // (#59: a squadmate nobody rescued is gone)
  }
  if (ringHeld(r)) { r.input.throttle = r.input.turn = 0; r.input.boost = r.input.attack = false; r.speed = r.turnVel = 0; r.push.set(0, 0, 0); }   // #230
  // a Bouncer mid-hop moves itself along its arc; everything else walks (or flies) like a mech
  const mx0 = r.pos.x, mz0 = r.pos.z;
  if (T.move?.(r, dt)) { if (Game.world && r.type === 'ninja') World.cpKeep(r, mx0, mz0); }   // #271: a Ninja's dash stops at a checkpoint's safe zone
  else {
    const x0 = r.pos.x, z0 = r.pos.z;
    mechTick(r, dt);
    if (Game.world) World.keepOut(r, x0, z0);   // #217: a roaming robot doesn't wander in through a tower's door
    if (Game.world) World.cpKeep(r, x0, z0);   // #271 (choice 1 C): nor into a checkpoint's safe zone
    if (T.tick) T.tick(r, dt); else r.lift = Math.max(0, r.lift - 14 * dt);   // drones hold their height; anything else drops to the ground
    r.pos.y += r.lift;
  }
  robotGlow(r, dt);
  // electromagnetic shock drains away; while it's loaded the robot crackles blue
  if (r.shock > 0) {
    r.shock = Math.max(0, r.shock - ROBOT.shockFade * dt);
    if (Math.random() < r.shock / ROBOT.shockMax * 0.5) Sparks.burst(r.pos.x + (Math.random() - 0.5) * 2, r.pos.y + ROBOT_TYPES[r.type].hitY + (Math.random() - 0.5) * 2, r.pos.z + (Math.random() - 0.5) * 2, 2, SPARK_ZAP, 3);
  }
  // sparks: a glitched robot spits them often, a downed one now and then (#59: and a hurt squadmate, under
  // MATE_DOWN.hurt of its energy, spits hot ones as often as a glitched robot)
  r.sparkT -= dt;
  if (r.sparkT <= 0) {
    const g = r.state === 'glitched', hurt = r.state === 'ally' && r.health < r.maxHealth * MATE_DOWN.hurt, h = r.legHeading, [bw, bd, by, br] = T.sparkBox, sn = T.sparkN ?? 1;
    r.sparkT = g || hurt ? 0.2 + Math.random() * 0.7 : 0.8 + Math.random() * 1.6;
    const lx = (Math.random() - 0.5) * bw, lz = (Math.random() - 0.5) * bd, y = r.pos.y + by + Math.random() * br;
    Sparks.burst(r.pos.x + lx * Math.cos(h) + lz * Math.sin(h), y, r.pos.z - lx * Math.sin(h) + lz * Math.cos(h), Math.max(1, Math.round((g || hurt ? 4 + Math.floor(Math.random() * 6) : r.gold ? 5 : 2) * sn)), r.gold && !hurt ? SPARK_GLINT : g && Math.random() < 0.5 ? SPARK_ZAP : SPARK_HOT, g || hurt ? 6 : 3);
    const k = loud(r.pos); if (g && k > 0) Sfx.zap(k);
  }
  r.hitFlash = Math.max(0, r.hitFlash - dt * 6);
}

// A charging robot that reaches a mech rams it. Checked before the bodies are
// pushed apart, with a reach past that separation distance. (#59: a squadmate on the ground gets rammed too.)
function rams() {
  for (const r of Game.robots) {
    if (r.state !== 'glitched' || r.net || r.ai.mode !== 'charge' || r.speed < 5) continue;
    for (const m of [...Game.mechs, ...Game.squad]) {
      if (m.type && (m.state !== 'ally' || m.air || ROBOT_TYPES[m.type].flies)) continue;
      const dx = m.pos.x - r.pos.x, dz = m.pos.z - r.pos.z, d = Math.hypot(dx, dz) || 1;
      if (m.state === 'down' || d > (m.type ? m.spec.radius : MECH.radius) + r.spec.radius + 0.6) continue;
      const k = clamp(r.speed / r.spec.boostSpeed, 0, 1);
      hurtMech(m, Math.round(10 + 10 * k) * linkHit(r), 'ram');   // (#123: × a satellite's link)
      const kb = m.fx?.push ?? 1;   // (B2: × the leg shape's knock-back)
      m.push.x += dx / d * 7 * k * kb; m.push.z += dz / d * 7 * k * kb;
      r.push.x -= dx / d * 8; r.push.z -= dz / d * 8; r.speed = 0;     // it bounces off
      r.ai.mode = 'recover'; r.ai.t = 1.6;
      Sparks.burst(r.pos.x + dx / d * 2.5, r.pos.y + 2.2, r.pos.z + dz / d * 2.5, 30, SPARK_HOT, 9);
      if (!Game.manual) Sfx.ram();
      break;
    }
  }
}
// Keep bodies apart: a light robot gives way to a heavy mech. A Bouncer mid-hop is above
// it all; a drone keeps its height (lift) as it's nudged. #280: so does a body in a jump (a mech's spring legs or jets, a
// clone's jump: its hop, rise()). A jump that can clear the other (hopOver: its peak gets the feet over the other's top, the
// peak test #46's jumpPass makes for a prop) goes by jumpPass's rule: in the air beside it, rising, it isn't pushed (the way
// over); with the feet above its top it passes over it untouched; with the feet below its top over its footprint (its own
// radius round the centre: rising into it, coming down onto it) or coming down beside it, the two are eased apart on its
// arc: what came closer since the last tick is pushed apart as ever, and the overlap left shrinks by SEP_EASE m/s, so the
// one that gives way slides out from under rather than jumping; if a third body or a wall holds the other back, the jumper
// takes the rest itself (at most SEP_EASE m/s). Landing still inside the other (eased: the pairs it's been over or beside
// in the air), they're eased apart the same until clear. A jump that can't
// clear it is pushed apart as ever, still on its arc. (Was: every push put a jumping mech's feet back on the ground, and the
// next tick's mechTick put it back up on its arc; then, in #288's review: passing over it whole, it came down through the
// robot's body and landed inside it, and the push popped the robot up to 3.2 m aside in one tick.) (#236: a roaming robot, or any glitched Bouncer, pushed in through a tower's door is put
// back, as keepOut puts back a step: a Charger beside a roaming Bouncer at a door shoved it inside, past keepOut)
function separate(dt = 1 / 60) {
  const bodies = [...Game.mechs.map((m) => [m, MECH.radius, m.peer ? 1e-4 : 0.2]), ...Game.robots.filter((r) => !r.air && !r.under && !(ROBOT_TYPES[r.type].high && r.lift > SATELLITE.reach)).map((r) => [r, r.spec.radius, r.net ? 1e-4 : ROBOT_TYPES[r.type].weight ?? 0.8])];   // (#122: a Knight's own; #123: a satellite up in the sky is over it all; #141: the Centipede underground is under it all)
  const was = Game.world ? bodies.map(([B]) => [B.pos.x, B.pos.z]) : null;
  const here = new Set(bodies.map(([B]) => B)), ease = [], shoved = [];
  for (const [B] of bodies) if (B.eased) for (const Y of B.eased.keys()) if (!here.has(Y)) B.eased.delete(Y);   // (#280: gone, or up or under now)
  for (let a = 0; a < bodies.length; a++) for (let b = a + 1; b < bodies.length; b++) {
    const [A, ra, wa] = bodies[a], [B, rb, wb] = bodies[b];
    const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d = Math.hypot(dx, dz) || 1e-3, min = ra + rb;
    if (d >= min) { A.eased?.delete(B); B.eased?.delete(A); continue; }
    // #280: a jump that can clear the other (X over Y), or a pair one of them was over or beside in the air (eased: how far
    // they were still overlapping after last tick's push, so the easing never lets them come closer)
    const X = hopOver(A, B) ? A : hopOver(B, A) ? B : null, Y = X === A ? B : A;
    const J = X || (A.eased?.has(B) ? A : B.eased?.has(A) ? B : null), E = J && (J.eased ||= new Map()), k = J === A ? B : A;
    let o = min - d;
    if (E) {
      const left = E.get(k) ?? o;
      if (X && (groundH(X.pos.x, X.pos.z) + X.hop.y >= groundH(Y.pos.x, Y.pos.z) + sepTop(Y)            // feet above its top: over it
        || d >= (X === A ? rb : ra) && !(X.hop.v < 0))) { E.set(k, o); continue; }                       // beside it, rising: the way over
      // (#288's second review: SEP_EASE·dt nearer clear than last tick each tick, whatever came closer since, a walk
      // included: was at most that in all, so a held walk took most of it. Checked again after every push below: ease)
      const T = Math.max(0, Math.min(o, left) - SEP_EASE * dt); o -= T; E.set(k, T); ease.push([J, k, min, T, J === A ? wa : wb]);
    }
    let sa = wa / (wa + wb), sb = wb / (wa + wb);
    // #296 (Daniel's yes: item 2): a jump still in the air takes none of the push off a robot it's coming down on (or
    // beside); the robot slides out from under it all, so the jump lands where its arc goes. Its small share each tick
    // held it back, and a running jump onto a downed Charger came down about 1.3 m short of where it lands with nothing
    // there. A robot held back (a rock, a tower's wall, a second robot behind it) still leaves the jumper the rest, eased
    // (below). (Not off a two-player peer's robot: its host moves it)
    if (E && J.hop?.y > 0 && k.type && !k.net) { sa = J === A ? 0 : 1; sb = 1 - sa; }
    A.pos.x -= dx / d * o * sa; A.pos.z -= dz / d * o * sa; B.pos.x += dx / d * o * sb; B.pos.z += dz / d * o * sb;
    A.pos.y = groundH(A.pos.x, A.pos.z) + rise(A); B.pos.y = groundH(B.pos.x, B.pos.z) + rise(B);
    // (#296: how far a player's mech was pushed back off a downed robot here, in case the robot turns out pinned: below)
    if (was && !E) { const M = !A.type ? A : !B.type ? B : null, Q = M === A ? B : A, s = M === A ? -o * sa : o * sb;
      if (M && !M.peer && Q.type && Q.state === 'down' && !Q.net) shoved.push([M, Q, dx / d * s, dz / d * s, min]); }
  }
  // #296: a robot a jump is coming down on (or landed in: eased) is held off rocks and props too, as off a tower's walls,
  // so the jumper takes the rest itself (below): a Hopper 2 jump onto a downed Charger with a rock just behind it pushed it
  // up to 1.15 m into the rock. A downed robot is held off them too, anywhere in the world (#303's first review: it has no
  // walk to take it back out, so a mech's push on a doorstep crowd left it 0.1 to 0.16 m into a rock beside the door)
  const held = new Set(ease.map((e) => e[1])), pinned = new Set();
  if (was) bodies.forEach(([B, rb], i) => {
    if (!B.type) return;
    const px = B.pos.x, pz = B.pos.z, t = World.inTower(px, pz, 0);
    if (!World.keepOut(B, was[i][0], was[i][1])) { offWalls(B, rb, held.has(B) || B.state === 'down'); return; }
    // #259: put back, it gives way sideways along the doorstep instead (its push in turned along the door face), so a mech
    // driving straight in at a robot dead centre on the doorstep slides past it: the push there had nothing sideways in it,
    // the robot was put back every tick and the mech never got in. Away from whatever pushed it, else away from the
    // doorway's middle. The spot must be outside every tower and no further into a mech than where it was put back; else
    // a half or a quarter of the way, else it stays put back. #283 (Daniel's pick B): a crowd across the doorstep let it
    // through too. It was moved only to a spot no further into any other body or wall circle (#278's review), so three or
    // four downed robots side by side boxed the middle one in and player 1 was still outside after 10 s. Now the robot it
    // gives way into is shoved on along the door face ahead of it (and the one beyond that), and one that meets a wall
    // circle slides round the outside of it, away from the tower, instead of stopping (giveWay). (Not a two-player peer's
    // robot: its host moves it)
    const ux = -t.nz, uz = t.nx, dx = px - B.pos.x, dz = pz - B.pos.z, inw = -(dx * t.nx + dz * t.nz), side = dx * ux + dz * uz;
    if (!B.net && inw > 1e-6) {
      const s = Math.sign(side) || Math.sign((B.pos.x - t.x) * ux + (B.pos.z - t.z) * uz) || 1, k = side + s * inw;
      let gave = false; for (const f of [1, 0.5, 0.25]) if (giveWay(bodies, i, k * f, t)) { gave = true; break; }
      // (#296's first review: pinned only touching one of this tower's wall circles. A robot that couldn't give way for
      // any other reason, mid-doorway with a neighbour against the mech, was pinned too; the mech sank into it, and then
      // #278's rule refused every neighbour's give-way, so six Bouncers across a 16 or 20 m doorstep locked solid)
      if (!gave && obstacles.some((o) => o.wall && Math.abs(o.x - t.x) <= t.w / 2 + 1 && Math.abs(o.z - t.z) <= t.w / 2 + 1 && Math.hypot(o.x - B.pos.x, o.z - B.pos.z) < o.r + rb + 0.05)) pinned.add(B);
    }
    B.pos.y += rise(B);
  }); else for (const [B, rb] of bodies) if (B.type && held.has(B)) offWalls(B, rb, true);
  // #296 (Daniel's yes, item 5): a downed robot pinned on a doorstep (put back off the doorway, with no way to give way
  // along it, and touching one of the tower's wall circles: wedged at a corner) doesn't push player 1's mech back off it until the mech is PIN_SINK m
  // into it. Driving in stop-start (the stick pushed and released every 0.75 s), the mech never got above ~1.4 m/s; each
  // push took it ~0.27 m further between two Bouncers wedged at the doorway's corners, and once it stopped they pushed it
  // all the way back out again, so player 1 was still outside after 30 s. A held drive already sinks ~0.2 m into them
  // going through. The robot itself is never moved further into the mech (#278).
  // (#296's second review: only while the mech is squeezed between it and something else that holds, on its far side: another
  // pinned robot or a wall circle (squeezed). That is the gap PIN_SINK lets a mech through, between two Bouncers wedged at
  // a 12 m doorway's corners. A downed Knight wedged at a 16 or 20 m corner, a Minion on the doorstep's other side, left a
  // gap far too narrow to squeeze through; pinned, the Knight held the mech 0.25 m into it instead of pushing it round,
  // and player 1 was still out after 80 s where main gets in at ~31 s)
  // (#296's third review: the push-back is capped at this tick's push, so PIN_SINK is how far the push itself may take the
  // mech in, not a bound on how deep it ends up: a third body, or the other pinned robot, can leave it deeper, as on main.
  // Pushed out to PIN_SINK the whole way instead, the mech between two downed Snipers wedged at a 12 m doorway's corners
  // was pushed out of each one into the other, tick after tick, and player 1 was still out after 80 s where main gets in at
  // ~12.5 s)
  const rOf = new Map(bodies.map(([B, r]) => [B, r]));
  const squeezed = (M, Q) => {
    const qx = Q.pos.x - M.pos.x, qz = Q.pos.z - M.pos.z, qd = Math.hypot(qx, qz) || 1e-3, rm = rOf.get(M);
    const far = (x, z, r) => { const ex = x - M.pos.x, ez = z - M.pos.z, d = Math.hypot(ex, ez); return d > 1e-3 && d < rm + r + 0.05 && (ex * qx + ez * qz) / (d * qd) < -PIN_FAR; };
    for (const Z of pinned) if (Z !== Q && far(Z.pos.x, Z.pos.z, rOf.get(Z))) return true;
    return obstacles.some((o) => o.wall && far(o.x, o.z, o.r));
  };
  for (const [M, Q, x, z, min] of shoved) if (pinned.has(Q) && squeezed(M, Q)) {
    M.pos.x -= x; M.pos.z -= z;
    const ex = M.pos.x - Q.pos.x, ez = M.pos.z - Q.pos.z, d = Math.hypot(ex, ez) || 1e-3, o = Math.min(min - d - PIN_SINK, Math.hypot(x, z));   // (never further back than this tick's push)
    if (o > 0) { M.pos.x += ex / d * o; M.pos.z += ez / d * o; }
    M.pos.y = groundH(M.pos.x, M.pos.z) + rise(M);
  }
  // #280 (#288's second review): an eased pair still further in than its push left it (the other was pushed back into it
  // by a third body, or put back off a tower's walls: a downed robot with another just behind it gave way ~0.08 m a tick
  // and the mech stood up to 3 m inside it for over a second): the jumper takes the rest itself, at most SEP_EASE·dt a
  // tick over all its pairs, on its arc. (Not a two-player peer's mech or robot: its own screen or its host moves it)
  const took = new Map();
  for (const [J, Y, min, T, w] of ease) {
    const dx = J.pos.x - Y.pos.x, dz = J.pos.z - Y.pos.z, d = Math.hypot(dx, dz);
    let o = min - d; const c = Math.min(o - T, SEP_EASE * dt - (took.get(J) || 0));
    if (w > 1e-3 && d > 1e-3 && c > 1e-9) {
      const x0 = J.pos.x, z0 = J.pos.z;
      J.pos.x += dx / d * c; J.pos.z += dz / d * c; J.pos.y = groundH(J.pos.x, J.pos.z) + rise(J); took.set(J, (took.get(J) || 0) + c); o -= c;
      // #296: a jumping robot (a Copier clone) is put back off a tower's walls and rocks after this move too, and never
      // moved in through a door (this pass runs after keepOut and offWalls)
      if (J.type && !J.net) {
        offWalls(J, J.spec.radius, true);
        if (Game.world && World.inTower(J.pos.x, J.pos.z, 0) && !World.inTower(x0, z0, 0)) { J.pos.x = x0; J.pos.z = z0; J.pos.y = groundH(x0, z0) + rise(J); }
        o = min - Math.hypot(J.pos.x - Y.pos.x, J.pos.z - Y.pos.z);
      }
    }
    if (J.eased?.has(Y)) J.eased.set(Y, Math.max(0, o));
  }
}
// #283 (Daniel's pick B): body bodies[i] (a robot put back off tower t's doorway) gives way k m along t's door face
// (separate()). A downed world robot it would go further into is shoved on along the face ahead of it, just clear, and
// that one shoves the next the same way; each slides round the outside of a wall circle it meets (rollWalls). None may end
// in a tower, go further into any other body (a mech, a robot that's up, a squadmate, a two-player peer's robot, a flier)
// or be shoved twice; else nothing moves and it returns false
function giveWay(bodies, i, k, t) {
  const ux = -t.nz, uz = t.nx, moved = [], seen = new Set();
  const go = (j, k) => {
    const [B, rb] = bodies[j], x0 = B.pos.x, z0 = B.pos.z;
    if (seen.has(B)) return false; seen.add(B);
    const p = rollWalls(x0, z0, x0 + ux * k, z0 + uz * k, rb, t); if (!p || World.inTower(p[0], p[1], 0)) return false;
    moved.push([B, x0, z0, B.pos.y]); B.pos.x = p[0]; B.pos.z = p[1]; B.pos.y = groundH(p[0], p[1]) + (j === i ? 0 : rise(B));
    for (let c = 0; c < bodies.length; c++) {
      const [C, rc] = bodies[c], min = rb + rc; if (c === j) continue;
      const ex = C.pos.x - p[0], ez = C.pos.z - p[1], d = Math.hypot(ex, ez);
      if (d >= min - 1e-6 || min - d <= min - Math.hypot(C.pos.x - x0, C.pos.z - z0) + 1e-6) continue;   // (no further into it)
      if (!C.type || C.net || C.state !== 'down' || Game.squad.includes(C) || ROBOT_TYPES[C.type].flies) return false;
      const a = ex * ux + ez * uz, b = ex * t.nx + ez * t.nz, dir = Math.sign(a) || Math.sign(k), need = dir * Math.sqrt(Math.max(0, min * min - b * b)) - a;
      if (need * dir > 1e-6 && !go(c, need)) return false;
    }
    return true;
  };
  if (go(i, k)) return true;
  for (let j = moved.length - 1; j >= 0; j--) { const [B, x, z, y] = moved[j]; B.pos.x = x; B.pos.z = z; B.pos.y = y; }
  return false;
}
// #283 (Daniel's pick B): a robot of radius rb stepping from (x0, z0) to (x, z) along tower t's door face: where it ends,
// sliding round the outside of a wall circle it would go into (round its curve as far as the step was long, the way away
// from the tower) instead of stopping, then out of any other wall circle straight away from its middle; null if it can't.
// #296: a rock or a prop's circle the same as a wall circle (a test rock 1.5 m beside a door corner had downed robots
// slid 0.14 to 0.37 m into it, back and forth)
function rollWalls(x0, z0, x, z, rb, t) {
  const L = Math.hypot(x - x0, z - z0), near = obstacles.filter((o) => Math.hypot(o.x - x0, o.z - z0) < o.r + rb + L + 2);
  for (const o of near) {
    const min = o.r + rb;
    if (Math.hypot(x - o.x, z - o.z) >= min - 1e-9) continue;
    const ax = x0 - o.x, az = z0 - o.z, a0 = Math.hypot(ax, az); if (a0 < 1e-6) return null;
    let best = null;
    for (const sg of [1, -1]) {
      const th = sg * L / min, c = Math.cos(th), s = Math.sin(th), qx = o.x + (ax * c - az * s) / a0 * min, qz = o.z + (ax * s + az * c) / a0 * min;
      const out = (qx - t.x) * t.nx + (qz - t.z) * t.nz;
      if (!best || out > best[2]) best = [qx, qz, out];
    }
    x = best[0]; z = best[1]; break;
  }
  // (#296, Daniel's pick: the tower's wall wins. The last two passes are over its wall circles alone, so with no room between a
  // rock and a wall circle it ends out of the wall circle, in the rock if it must)
  for (let pass = 0; pass < 4; pass++) for (const o of near) {
    if (pass >= 2 && !o.wall) continue;
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), min = o.r + rb;
    if (d < min - 1e-9) { if (d < 1e-6) return null; x = o.x + dx / d * min; z = o.z + dz / d * min; }
  }
  return [x, z];
}
// #280: how high body b is over the ground under it: a drone's or satellite's lift, plus a jump's height (a mech's or a
// clone's hop; a two-player peer's mech carries its friend's hop)
const rise = (b) => (b.lift || 0) + (b.hop?.y > 0 ? b.hop.y : 0);
// #280: the top of body b for something jumping over it: a robot's head (ROBOT_TYPES.top), a mech's head as a Bouncer lands
// on it (landY's 7.8), and the same 7.8 for a type with none (the clone, a mech's body; a drone or a satellite low enough to
// push, which no jump clears)
const sepTop = (b) => (b.type ? ROBOT_TYPES[b.type].top : null) ?? 7.8;
// #280: how fast (m/s) two bodies a jump has been over or beside are eased apart (separate(): ~0.2 m a tick at 60 a second,
// so neither jumps aside)
const SEP_EASE = 12;
// #296 (item 5): how far (m) a player's push may take its mech into a downed robot pinned on a doorstep before the robot
// pushes it back (separate(): the push-back is never more than that tick's push, so the mech can end deeper when another
// body pushes it in; a held drive through two Bouncers wedged at a 12 m doorway's corners already goes ~0.2 m in)
const PIN_SINK = 0.25;
// #296 (the second review): how far round the far side of the mech (the cosine against the pinned robot's way, negated)
// the other body that holds must be for the mech to count as squeezed (separate(): 0.5, over 120 degrees from it; 0.4 to
// 0.7 all give the same times on the 12 m Bouncer rows; at 0.5, Knight crowds too wide to squeeze past, stuck on main too, never pin)
const PIN_FAR = 0.5;
// #280: whether body a is in a jump whose peak gets its feet over body b's top (separate(): it goes over b by jumpPass's rule)
const hopOver = (a, b) => { const J = a.hop; if (!(J?.y > 0)) return false; return (J.v > 0 ? J.y + J.v * J.v / (2 * UPGRADE.gravity) : J.peak) >= sepTop(b); };
// #259 (#278's review): a world robot the pushing apart left in a tower's wall circle is moved straight out of it, unless
// that puts it in a tower. A mech sliding past robots on a doorstep shoved a downed one aside into the doorway's corner circle
// (0.13 to 0.16 m in), and a downed robot has no walk to take it back out. (Not a two-player peer's robot: its host moves
// it; nor a flier that's up: #306, a downed Satellite slid along a 12 m tower's door face 3 to 4 m off its middle line went
// 0.09 to 0.12 m into a corner circle, so a downed flier is moved out too). #296: out of rocks' and props' circles there too (wedged between a rock and a door's corner circle it
// was put back into the rock), as mechTick moves a robot out of them; and with `rocks`, anywhere (the meadow included)
function offWalls(B, rb, rocks = false) {
  if (B.net || ROBOT_TYPES[B.type].flies && B.state !== 'down' || !rocks && !World.inTower(B.pos.x, B.pos.z, -(WORLD.inside.wallR + rb))) return;   // (near a tower's walls only)
  const x0 = B.pos.x, z0 = B.pos.z;
  // (#296, Daniel's pick: the tower's wall wins. The last two passes are over the wall circles near alone, so a downed Knight
  // or Charger wedged between a rock and a door's corner circle with no room ends out of the wall circle, in the rock if it must)
  const walls = [], push = (o) => {
    const dx = B.pos.x - o.x, dz = B.pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + rb;
    if (d < min && d > 1e-6) { B.pos.x = o.x + dx / d * min; B.pos.z = o.z + dz / d * min; }
  };
  for (let pass = 0; pass < 2; pass++) for (const o of obstacles) {
    if (!pass && o.wall && Math.abs(o.x - x0) < o.r + rb + 8 && Math.abs(o.z - z0) < o.r + rb + 8) walls.push(o);
    push(o);
  }
  for (let pass = 0; pass < 2; pass++) for (const o of walls) push(o);
  if (B.pos.x === x0 && B.pos.z === z0) return;
  if (Game.world && World.inTower(B.pos.x, B.pos.z, 0)) { B.pos.x = x0; B.pos.z = z0; return; }
  B.pos.y = groundH(B.pos.x, B.pos.z) + rise(B);   // (#296: a jumping clone keeps its height)
}

// ===========================================================================
// A squadmate mends its leader: a steady cyan beam from its core to the mech,
// with green sparks where it lands. Slow, and only while no glitched robot is
// within HEAL.safeRange (a powered-down mech is mended regardless).
// ===========================================================================
function allyMend(h, dt) {
  const m = h.mech; h.beam = null;
  if (m.health >= m.maxHealth) return;
  if (m.state !== 'down' && Game.robots.some((r) => r.state === 'glitched' && flatDist(r, m) < HEAL.safeRange)) return;
  let best = null, bd = HEAL.allyRange;
  for (const r of Game.squad) { if (r.state !== 'ally' || (r.leader && r.leader !== h)) continue; const d = flatDist(r, m); if (d < bd) { bd = d; best = r; } }
  if (!best) return;
  h.beam = best;
  healMech(m, HEAL.allyRate * dt, 'ally');
  h.beamSnd -= dt;
  if (h.beamSnd <= 0) {
    h.beamSnd = 0.7;
    Sparks.burst(m.pos.x, m.pos.y + 5, m.pos.z, 8, SPARK_MEND, 4);
    if (!Game.manual) Sfx.mendAlly();
  }
}
const Beams = {
  list: [],
  init() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); geo.translate(0, 0.5, 0);   // a unit tube from y = 0 to 1
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 3.4, 3.4), toneMapped: false });
    const sheath = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.8, 1.4), toneMapped: false, transparent: true, opacity: 0.45, depthWrite: false });
    this.mk = () => { const g = new THREE.Group(), c = new THREE.Mesh(geo, core), s = new THREE.Mesh(geo, sheath); c.scale.set(0.07, 1, 0.07); g.add(c, s); g.visible = false; scene.add(g); return { g, s }; };
  },
  sync() {
    const a = new V3(), b = new V3(), d = new V3();
    Game.humans.forEach((h, i) => {
      const B = this.list[i] || (this.list[i] = this.mk()), r = h.beam;
      B.g.visible = !!r; if (!r) return;
      const m = h.mech;
      a.set(r.pos.x, r.pos.y + ROBOT_TYPES[r.type].beamY, r.pos.z); b.set(m.pos.x, m.pos.y + 5 - m.slump, m.pos.z);
      d.subVectors(b, a); const len = d.length();
      B.g.position.copy(a); B.g.quaternion.setFromUnitVectors(UP, d.normalize()); B.g.scale.set(1, len, 1);
      const w = 0.2 + 0.07 * Math.sin(Game.ticks * 0.6); B.s.scale.set(w, 1, w);
    });
  },
};
// Each tick for a player's mech: the reboot clock while it's down (or an early
// wake once a squadmate has mended it far enough), its lights, a squadmate's
// mending and any kit it walks onto.
function playerTick(h, dt) {
  const m = h.mech;
  if (m.state === 'down' && !(Two.round && h.idx === 0)) {   // (#167 slice 8: a Battle round's reboot waits for its winner screen)
    m.downT -= dt;
    if (m.downT <= 0 || m.health >= m.maxHealth * PLAYER.wakeHealth) rebootMech(m);
  }
  if (m.state === 'down') m.glow = m.downT > PLAYER.warnTime ? 0.03 : Math.sin(Game.ticks * DT * (1.5 + (PLAYER.warnTime - m.downT) * 1.5) * Math.PI * 2) > 0.3 ? 1 : 0.03;
  else m.glow = 1;
  m.slump = approach(m.slump, m.state === 'down' ? 1 : 0, dt * 1.6);
  allyMend(h, dt);
  Kits.check(h);
  Hidden.check(h);
}

function syncRobotModel(r, dt) {
  const md = r.model, S = r.spec, T = ROBOT_TYPES[r.type];
  const jit = T.tell === 'jolt' && r.state === 'glitched' && r.glow > 5 ? 0.08 : 0;   // a Charger jolts when the glitch spikes
  md.root.position.set(r.pos.x + (Math.random() - 0.5) * jit, r.pos.y, r.pos.z + (Math.random() - 0.5) * jit);
  md.root.rotation.y = r.legHeading;
  const k = clamp(Math.abs(r.speed) / S.topSpeed, 0, 1);
  if (!T.mechModel) for (const L of md.legs) L.hip.rotation.x = Math.sin(r.phase + L.ph) * 0.55 * k;   // (#121: a clone's legs are its leg piece's)
  const mode = r.state === 'down' ? (r.repairBy ? 'repair' : 'down') : r.ai.mode;
  T.pose(r, md, dt, mode);
  md.glow.emissiveIntensity = r.glow * r.glowK;
  md.armour.emissiveIntensity = Math.max(r.hitFlash * 0.8, T.flash?.(r) ?? 0);   // (#120: a Ninja's tell flashes it too)
  const f = r.health / r.maxHealth, up = r.state !== 'down';
  md.back.visible = up; md.fill.visible = up && f > 0;
  if (f > 0) { md.fill.scale.x = md.barW * f; md.fill.center.x = 0.5 / f; md.fill.material.color.setHSL(0.33 * f, 0.85, 0.55); }
  const icon = mode === 'repair' ? ({ parts: 'bolt', home: 'home' }[r.repairBy.repair?.kind] || 'wrench') : mode === 'down' ? (r.downT > ROBOT.warnTime ? 'sleep' : 'warn')
    : r.state === 'glitched' && T.hot(r) ? 'alert' : r.state === 'ally' && mode === 'scout' ? 'search' : null;
  md.icon.visible = !!icon;
  if (icon) { md.icon.material.map = iconTex(icon); md.icon.position.y = md.iconY + Math.sin(r.t * 6) * 0.15; }
}
// Each type's own animation on top of the shared walk. mode: its ai mode, or 'down' / 'repair'.
function chargerPose(r, md, dt, mode) {
  if (mode === 'windup') md.legs[0].hip.rotation.x = Math.sin(r.t * 16) * 0.6;   // paws the ground
  const pose = mode === 'windup' ? [-0.35, 0.12, 0] : mode === 'charge' ? [-0.15, 0.1, 0] : mode === 'down' || mode === 'repair' ? [-0.9, 0.18, 0.32] : [0, 0, 0];
  md.body.position.y = damp(md.body.position.y, pose[0], 8, dt);
  md.body.rotation.x = damp(md.body.rotation.x, pose[1], 8, dt);
  md.body.rotation.z = damp(md.body.rotation.z, pose[2], 4, dt);
}
// The Sniper: the head turns to its aim; powered down, its stilts fold. While it aims, the
// laser runs out to the target, red and shaking when glitched, steady cyan in the squad.
function sniperPose(r, md, dt, mode) {
  md.head.rotation.y = wrapAngle(r.torsoYaw - r.legHeading);
  const down = mode === 'down' || mode === 'repair';
  md.body.position.y = damp(md.body.position.y, down ? -2.3 : 0, 6, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.25 : 0, 6, dt);
  const t = !down && r.ai.aimT > 0 ? r.ai.aimAt : null;
  md.laser.visible = !!t;
  if (!t) return;
  const ty = aimPoint(t).y, d = Math.hypot(t.pos.x - r.pos.x, t.pos.z - r.pos.z), g = r.state === 'glitched';
  md.laser.scale.z = Math.max(1, d - 3);
  md.laser.rotation.x = Math.atan2(ty - (r.pos.y + 5.25), Math.max(1, d - 3));
  md.laser.rotation.y = g ? (Math.random() - 0.5) * 0.04 : 0;
  md.laserMat.color.setRGB(g ? 3 : 0.4, g ? 0.3 : 2.6, g ? 0.6 : 3);
  md.laserMat.opacity = 0.45 + 0.45 * Math.sin(r.t * 30) ** 2;
}
// A drone: rotors spin (and sputter in a lurch), it tips into its flight, and lies tilted when down
function dronePose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  const spin = down ? 0 : r.sputter > 0 ? 6 + Math.random() * 20 : 45;
  for (const p of md.rotors) p.rotation.y += spin * dt;
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0 : -clamp(r.speed / r.spec.topSpeed, -1, 1) * 0.35, 6, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.5 : 0, 6, dt);
}
// The Bouncer: the spring squashes to crouch and land, stretches on the way up, and its
// walk is a run of little hops. In the air it flips once per hop.
function bouncerPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair', A = r.air;
  const sq = down ? 0.35 : mode === 'crouch' ? 0.45 : A ? (A.u < 0.5 ? 1.35 : 1.35 - (A.u - 0.5) * 1.2) : mode === 'land' ? 0.6
    : 0.85 + 0.25 * Math.abs(Math.sin(r.phase));
  md.springK = damp(md.springK ?? 1, sq, 14, dt);
  md.spring.scale.y = md.springK; md.top.position.y = 1.5 * md.springK;
  const walk = !A && !down && mode !== 'crouch' && mode !== 'land' ? Math.abs(Math.sin(r.phase)) * 0.5 * clamp(Math.abs(r.speed) / r.spec.topSpeed, 0, 1) : 0;
  md.body.position.y = walk;
  md.top.rotation.x = A ? -Math.min(A.u, 1) * Math.PI * 2 : damp(wrapAngle(md.top.rotation.x), 0, 10, dt);
  md.top.rotation.z = damp(md.top.rotation.z, down ? 0.5 : 0, 6, dt);
}

// #120: the Ninja crouches and its blades shiver while it tells, leans hard into a dash, swings a leg up for each kick
// (r.kickT: a kick just thrown, kept as the pose's own clock) and slumps when it's down; a minion wobbles as it winds up
function ninjaPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.kickT = Math.max(0, (r.kickT || 0) - dt);
  md.body.position.y = damp(md.body.position.y, down ? -1.0 : mode === 'tell' ? -0.3 : 0, 10, dt);
  md.body.rotation.x = damp(md.body.rotation.x, down ? 0.3 : mode === 'dash' ? -0.5 : 0, 12, dt);
  md.body.rotation.z = damp(md.body.rotation.z, down ? 0.45 : 0, 6, dt);
  for (const b of md.blades) b.rotation.x = mode === 'tell' ? Math.sin(r.t * 40) * 0.25 : 0;
  if (md.gl) {
    // #124: the model: its walk and run (a dash is a run), its GUARD crouch while it tells, and each kick its KICK from
    // the chamber to the hit key (kickT), the other leg every other kick
    const P = MODEL_POSES.ninja; let tgt, k = 12;
    if (down) tgt = P.stance;
    else if (r.kickT > 0) { tgt = tlAt(P.tl.KICK, 0.15 + 0.3 * (1 - r.kickT / 0.22)); if ((r.nj?.tries ?? r.fl?.kicks ?? 0) % 2) tgt = pmirror(tgt); k = 30; }
    else if (mode === 'tell') { tgt = P.guard; k = 20; }
    else tgt = modelGait(r, P, mode === 'dash' ? 1 : undefined);
    modelPose(md, tgt, k, dt);
  } else if (r.kickT > 0 && !down) md.legs[(r.nj?.tries ?? r.fl?.kicks ?? 0) % 2].hip.rotation.x = 1.35 * Math.sin(Math.PI * r.kickT / 0.22);
}
function minionPose(r, md, dt, mode) {
  const down = mode === 'down' || mode === 'repair';
  r.kickT = Math.max(0, (r.kickT || 0) - dt);
  md.body.position.y = damp(md.body.position.y, down ? -0.5 : 0, 10, dt);
  md.body.rotation.z = down ? damp(md.body.rotation.z, 0.5, 6, dt) : mode === 'windup' ? Math.sin(r.t * 26) * 0.22 : damp(md.body.rotation.z, 0, 10, dt);
  if (md.gl) {
    // #124: the Sprinter model: its walk and run; through the wind-up (it still wobbles) its kick leg draws back to KICK's
    // chamber, and the kick goes from there to the hit key (kickT)
    const P = MODEL_POSES.minion; let tgt, k = 12;
    if (down) tgt = P.stance;
    else if (r.kickT > 0) { tgt = tlAt(P.tl.KICK, 0.12 + 0.28 * (1 - r.kickT / 0.22)); k = 30; }
    else if (mode === 'windup') { tgt = tlAt(P.tl.KICK, 0.12 * clamp(1 - r.ai.t / NINJA.minion.windup, 0, 1)); k = 20; }
    else tgt = modelGait(r, P);
    modelPose(md, tgt, k, dt);
  } else if (r.kickT > 0 && !down) md.legs[0].hip.rotation.x = 1.2 * Math.sin(Math.PI * r.kickT / 0.22);
}

