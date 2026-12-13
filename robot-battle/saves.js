'use strict';
// #224: a write that fails (storage full, or turned off) isn't dropped silently: its key and value wait in store.unsaved, and
// the parent view says progress isn't saving while any wait. Per key, not one flag: when storage is full a small write (the
// sound switch) can still work while a fact record keeps failing. Each write that works tries the waiting ones again, so a key
// written once (who's playing) doesn't keep the warning up after space is freed. set returns whether it saved
// #242: while the profile list waits (Profiles.read uses it), a profile made since exists only in that list. Its record
// (facts.<id>) and a pick of it (child) wait with it and never go to disk before it: when storage is nearly full a small
// write can work while the list's fails, and a record or pick left on disk for a profile disk's list lacks makes every
// backup of this device refused. held says whether k waits for the list; set tries the waiting list first, every time
const store = {
  unsaved: new Map(),
  get(k, d) { try { const v = localStorage.getItem('robotbattle.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  // #258: k as this device has it: a value waiting in unsaved (newer than disk's, or the only one: a profile made while the
  // list waits has nothing on disk) over disk's. A copy, as a read from disk is, so changing it doesn't change what waits
  read(k, d) { return this.unsaved.has(k) ? JSON.parse(JSON.stringify(this.unsaved.get(k))) : this.get(k, d); },
  // (on disk: in disk's list; with no list, or one that can't be read, a record of theirs on disk is what makes them a profile)
  held(k, v) {
    if (k === 'profiles' || !this.unsaved.has('profiles')) return false;
    const id = k === 'child' ? v : k.startsWith('facts.') ? k.slice(6) : null;
    if (typeof id !== 'string' || id === 'guest') return false;
    try {
      const raw = localStorage.getItem('robotbattle.profiles'); let list = null;
      if (raw != null) { try { list = JSON.parse(raw); } catch (e) {} }
      if (Array.isArray(list)) return !list.some((p) => p && p.id === id);
      return localStorage.getItem('robotbattle.facts.' + id) == null;
    } catch (e) { return true; }
  },
  put(k, v) {
    if (this.held(k, v)) { this.unsaved.set(k, v); return false; }
    try { localStorage.setItem('robotbattle.' + k, JSON.stringify(v)); this.unsaved.delete(k); return true; } catch (e) { this.unsaved.set(k, v); return false; }
  },
  set(k, v) {
    if (k !== 'profiles' && this.unsaved.has('profiles')) this.put('profiles', this.unsaved.get('profiles'));   // (the list first)
    if (!this.put(k, v)) return false;
    for (const [k2, v2] of [...this.unsaved]) this.put(k2, v2);
    return true;
  },
};
// ===========================================================================
// Storage D1 (#69): back up and restore. Backup is plain data and rules: no DOM, and it reads no live game state
// (everything comes in as arguments), so D4's import into the server can use validate / merge / plan as they are.
// Only Backup.apply writes to storage, and only after a choice: the parent view's ✔ Restore, or __rb.restore with one.
// A backup file: { app: 'robot-battle', format: 2, exported: ISO time, device: a short label, data: { key: value } }.
// data holds every robotbattle.* key in storage (the key without the prefix, the value parsed). On main today that's
// facts.<child> (each child's record: the fact tracker, the garage with its trophies, upgrades, paint, unlocks and body,
// #58's saved squad: squad and squadGone, #189's world parts picked up: world.taken, #200's rings won: world.rings, and #198's world robots beaten and props
// smashed: world.gone and world.broken) and the settings child (who
// played last) and pilot (the last pilot). The bag and the meadow aren't saved by the game, so they aren't in a backup.
// (#189: world.taken rides inside the record, not in a key of its own, because validate restores only records and the two
// settings: a key of its own would be skipped, and a restore would bring the parts farm back. The format stays 2.) Guest is never in one: facts.guest is
// dropped, and so is child = 'guest'.
// #58 (#80 answer 3): format 2 is the format with the saved squad in it. A format-1 file (made before #58) still
// restores: its records just have no squad, so Keep the best keeps this device's squad as it is.
// ===========================================================================
// rise: the counts (Backup.count) that only ever go up with play, so a restore that lowers one says so. (Known and
// Learning aren't among them: a fact moving on to Mastered leaves them.)
const BACKUP = { app: 'robot-battle', format: 2, prefix: 'robotbattle.', maxBytes: 5e6, choices: ['device', 'backup', 'best'],
  rise: ['mastered', 'answered', 'step', 'parts', 'upgrades', 'unlocks', 'shapes', 'minutes', 'waves'] };   // (#129: waves = the best wave cleared)
// keys that would reach an object's prototype rather than be its own (a hand-edited file could carry one)
const ownKeys = (o) => (o && typeof o === 'object' ? Object.keys(o).filter((k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype') : []);
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
// the same value, whatever order its keys are in
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : isObj(v) ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v) ?? 'null');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const Backup = {
  // the child a facts.<id> key belongs to (Guest included, so the caller can drop it); null for any other key
  // (#49: or a profile the backup brings that isn't on this device: one of incoming, Backup.incoming's list)
  kidOf(key, incoming = []) { const m = /^facts\.(.+)$/.exec(key); return m ? CHILDREN.find((C) => C.id === m[1]) || incoming.find((C) => C.id === m[1]) || { id: m[1], unknown: true } : null; },
  // #49: the profiles in a backup's data (its robotbattle.profiles) that this device doesn't have (by id), as CHILDREN-like
  // entries ({ id, name, ic, hex, ladder, wiring, created, incoming: true }). #161: a file made before #49 has no list: its
  // records that aren't this device's get profiles made from them (Profiles.fromRecords: a plain name no profile here has)
  incoming(data) {
    const recs = {};
    if (isObj(data) && data.profiles == null) for (const k of ownKeys(data)) { const m = /^facts\.(.+)$/.exec(k); if (m && !CHILDREN.some((C) => C.id === m[1])) recs[m[1]] = data[k]; }
    const list = isObj(data) && data.profiles == null ? Profiles.fromRecords(recs, CHILDREN.filter((C) => !C.guest).map((C) => C.name)) : Profiles.cleanList(isObj(data) ? data.profiles : null);
    return list.filter((p) => !CHILDREN.some((C) => C.id === p.id))
      .map((p) => ({ id: p.id, name: p.name, ic: p.icon, hex: p.hex, ladder: p.ladder, wiring: p.wiring, created: p.created, incoming: true }));
  },
  // a key Guest owns: its record, or the who-played-last setting when that was Guest
  guestKey(key, v) { return this.kidOf(key)?.guest || (key === 'child' && !!childOf(v)?.guest); },
  // the export object from a storage snapshot ({ key without the prefix: raw string }). A value that won't parse is left
  // out (the game reads it as nothing too). meta: { exported, device }
  make(raw, meta = {}) {
    const data = {};
    for (const k of ownKeys(raw).sort()) {
      let v; try { v = JSON.parse(raw[k]); } catch (e) { continue; }
      if (this.guestKey(k, v)) continue;
      data[k] = v;
    }
    return { app: BACKUP.app, format: BACKUP.format, exported: meta.exported ?? null, device: meta.device ?? null, data };
  },
  // why child C's record r can't be restored (null: it can). Deeper than Facts.valid: every fact entry has a stage, and
  // the parts the merge reads are the shape it expects. A fact key the game doesn't ask (say a ×12 from some older
  // version) is kept and carried along, as the game itself keeps it; only a key that would reach the prototype is refused.
  checkRec(r, C) {
    if (!isObj(r)) return `${C.name}'s record is empty`;
    if (r.v !== 1) return `${C.name}'s record is a version this game doesn't know (v ${r.v})`;
    if (!Facts.valid(r, C)) return `${C.name}'s record is damaged`;
    for (const k of Object.keys(r.facts)) {
      const e = r.facts[k];
      if (!ownKeys({ [k]: 1 }).length) return `${C.name}'s record has a damaged fact (${k})`;
      if (!isObj(e) || !STAGES.includes(e.s)) return `${C.name}'s record has a damaged fact (${String(k).slice(0, 20)})`;
      for (const a of ['ms', 'hist', 'days']) if (e[a] != null && !Array.isArray(e[a])) return `${C.name}'s record has a damaged fact (${k})`;
      for (const n of ['n', 'right', 'last', 'due']) if (e[n] != null && !Number.isFinite(e[n])) return `${C.name}'s record has a damaged fact (${k})`;
    }
    if (!r.inPlay.every((k) => typeof k === 'string')) return `${C.name}'s record is damaged`;
    if (r.opened != null && !Array.isArray(r.opened)) return `${C.name}'s record is damaged`;
    for (const f of ['practice', 'cheered', 'hints', 'fixMs', 'puzzles', 'garage']) if (r[f] != null && !isObj(r[f])) return `${C.name}'s record is damaged`;
    const g = r.garage;
    if (g) {
      for (const f of ['trophies', 'upgrades', 'body']) if (g[f] != null && !isObj(g[f])) return `${C.name}'s garage is damaged`;
      for (const f of ['unlocks', 'fresh']) if (g[f] != null && !Array.isArray(g[f])) return `${C.name}'s garage is damaged`;
      if (g.paint != null && !isObj(g.paint)) return `${C.name}'s garage is damaged`;
      for (const k of ownKeys(g.trophies)) if (!isObj(g.trophies[k]) || !Number.isFinite(g.trophies[k].n ?? 0)) return `${C.name}'s garage is damaged`;
    }
    // #58: the saved squad, when the record has one (a record saved before #58 has none): lists of entries
    for (const f of ['squad', 'squadGone']) if (r[f] != null && (!Array.isArray(r[f]) || !r[f].every(isObj))) return `${C.name}'s squad is damaged`;
    return null;
  },
  // check a backup (the file's text, or the object) before anything is written: { ok, why, kids: { id: record },
  // settings: { child, pilot }, skipped: [keys this game doesn't restore], meta: { exported, device } }. Any problem refuses
  // the whole file: a record that can't be read is never half-restored.
  validate(input) {
    const no = (why) => ({ ok: false, why });
    let obj = input;
    if (typeof input === 'string') {
      if (input.length > BACKUP.maxBytes) return no("it's far too big to be a Robot Battle backup");
      try { obj = JSON.parse(input); } catch (e) { return no("it isn't a backup file (it can't be read)"); }
    }
    if (!isObj(obj)) return no("it isn't a backup file");
    if (obj.app !== BACKUP.app) return no("it isn't a Robot Battle backup");
    if (!Number.isInteger(obj.format) || obj.format < 1) return no("it doesn't say which backup format it is");
    if (obj.format > BACKUP.format) return no(`a newer version of the game made it (format ${obj.format}); this game reads format ${BACKUP.format}`);
    if (!isObj(obj.data)) return no('it has no progress in it');
    const kids = {}, settings = {}, skipped = [], incoming = this.incoming(obj.data);
    if (obj.data.profiles != null && !Array.isArray(obj.data.profiles)) return no('its list of players is damaged');
    for (const k of Object.keys(obj.data)) {
      const v = obj.data[k], K = this.kidOf(k, incoming);
      if (this.guestKey(k, v)) continue;                       // Guest's: never restored
      if (K?.unknown) return no(`it has a record for "${String(K.id).slice(0, 20)}", who isn't in this game`);
      if (K) { const why = this.checkRec(v, K); if (why) return no(why); kids[K.id] = v; }
      else if (k === 'child') { if (typeof v !== 'string' || !(childOf(v) || incoming.some((C) => C.id === v))) return no('its last player is damaged'); settings.child = v; }
      else if (k === 'profiles') continue;                     // #49: the players: incoming (the ones this device doesn't have)
      else if (k === 'pilot') { if (typeof v !== 'string') return no('its last pilot is damaged'); settings.pilot = v; }
      else skipped.push(k);
    }
    if (!Object.keys(kids).length) return no("it has nobody's progress in it");
    if (Profiles.count() + incoming.length > PROFILE.max) return no(`it would make more than ${PROFILE.max} players on this device (it brings ${incoming.length} new: ${incoming.map((C) => C.name).join(', ')})`);
    return { ok: true, kids, settings, skipped, incoming, meta: { exported: typeof obj.exported === 'string' ? obj.exported : null, device: typeof obj.device === 'string' ? obj.device : null, format: obj.format } };
  },
  // "keep the best" of two records of one child: dev (this device's) and bak (the backup's), both passing checkRec.
  // Never lowers anything either side has. Pure: a new record; neither input is changed. merge(r, r) is r.
  //   facts     every fact either has. On both: the stronger stage wins (a tie: the later answered); its entry comes whole
  //             (its stage, streak, fast days, review box and due date belong together), then last answered = the later,
  //             answers n = the more, and right = the right count of the entry with more answers (so right ≤ n)
  //   step      the higher; opened = every step's opening, the earliest of each
  //   inPlay    this device's New facts in play, then the backup's, at most FACT.newMax (more if the device already has more)
  //   practice  each day's minutes: the more (never added: a backup restored twice mustn't count twice)
  //   fixMs     each day's fix times: the longer list
  //   cheered, hints  every one either has, the earliest time
  //   puzzles   the one further along (higher seq), whole
  //   created   the earlier; v, child, ladder, wiring, last: this device's (wiring is a setting, not progress)
  //   #129 waves  best: the higher (a record without the field counts as 0)
  //   #132 mode  this device's (a record without the field: Normal): it's a setting, not progress, as wiring is
  //   #142 division  this device's (no field: on), as wiring; the ÷ facts are facts (above); divPlay: this device's
//   #189 world  taken: every world part either side has picked up (worldUnion); only when either side has the field
  //   #200 world  rings: every ring either side has won (worldRingsUnion); only when either side has the list
  //   #198 world  gone, broken: every world robot either side has beaten, every prop either side has smashed
  //             (worldListUnion); each only when either side has that list
  //   garage    trophies: each part's count and each source's count, the more; upgrades: each level, the higher;
  //             unlocks and body.unlocked: everything either has; fresh: an unlock still waits for its cheer only if
  //             every side that has it hasn't cheered it yet; paint and the equipped shapes: this device's (the backup's
  //             if this device has none); #89 body.builds: per shape each part's count and the step, the more;
  //             body.trophyLatch: done if either has done it; #91 the Mk II's build is one of body.builds (so it's
  //             built if either side's is), and body.spiderLegs, the 4 / 6 switch, is an equipped shape's: this device's
  //   #58 squadGone  every squadbot gone for good on either side (the earliest time each), the last SQUAD_SAVE.goneMax
  //   #58 squad      the squadbots either side has, less any gone for good on either side: this device's first, in its
  //             order, then the backup's that this device hasn't, in theirs, at most REPAIR.squadMax (so this device's
  //             squad is never cut for the backup's). One on both sides (the same id): this device's (its name, health and
  //             damage: where it is now), with each upgrade the higher and gold if either is gold. A format-1 file has no
  //             squad, so this device's squad stays as it is
  //   anything else (a field a later slice adds): this device's, the backup's where this device has none
  merge(dev, bak) {
    const out = clone(dev), b = clone(bak);
    for (const k of ownKeys(b)) if (out[k] === undefined) out[k] = b[k];
    // facts
    // (this device's record passed only Facts.valid, as the game loads it: an odd part of it is kept or outvoted, never thrown)
    const rank = (e) => STAGES.indexOf(e.s), F = {}, arr = (a) => (Array.isArray(a) ? a : []);
    for (const k of new Set([...ownKeys(dev.facts), ...ownKeys(bak.facts)])) {
      const x = dev.facts[k], y = bak.facts[k];
      if (!isObj(x) || !isObj(y)) { F[k] = clone(isObj(y) && !isObj(x) ? y : x ?? y); continue; }
      const win = rank(y) > rank(x) || (rank(y) === rank(x) && num(y.last) > num(x.last)) ? y : x, e = clone(win);
      if (x.last != null || y.last != null) e.last = Math.max(num(x.last), num(y.last));
      const more = num(y.n) > num(x.n) ? y : x;
      if (x.n != null || y.n != null) { e.n = num(more.n); e.right = num(more.right); }
      F[k] = e;
    }
    out.facts = F;
    // the ladder
    // (#161: the same ladder whatever id each side saved it under: today's, or the one from before #161)
    const steps = ladderSteps(out.ladder).length;
    out.step = clamp(Math.max(dev.step, ladderId(bak.ladder) === ladderId(dev.ladder) ? bak.step : 1), 1, steps);
    const op = new Map();
    for (const o of [...arr(dev.opened), ...arr(bak.opened)]) if (isObj(o) && Number.isInteger(o.step) && (!op.has(o.step) || num(o.at) < num(op.get(o.step).at))) op.set(o.step, clone(o));
    out.opened = [...op.values()].sort((p, q) => p.step - q.step);
    const ip = [...dev.inPlay]; for (const k of bak.inPlay.filter((q) => typeof q === 'string')) if (!ip.includes(k) && ip.length < FACT.newMax) ip.push(k);
    out.inPlay = ip;
    // by the day, and by the name
    const byKey = (p, q, pick) => {
      const P = isObj(p) ? p : {}, Q = isObj(q) ? q : {}, o = {};
      for (const k of new Set([...ownKeys(P), ...ownKeys(Q)])) o[k] = k in P && k in Q ? pick(P[k], Q[k]) : clone(k in P ? P[k] : Q[k]);
      return o;
    };
    if (dev.practice || bak.practice) out.practice = byKey(dev.practice, bak.practice, (p, q) => Math.max(num(p), num(q)));
    if (dev.fixMs || bak.fixMs) out.fixMs = byKey(dev.fixMs, bak.fixMs, (p, q) => clone((Array.isArray(q) ? q.length : 0) > (Array.isArray(p) ? p.length : 0) ? q : p));
    for (const f of ['cheered', 'hints']) if (dev[f] || bak[f]) out[f] = byKey(dev[f], bak[f], (p, q) => Math.min(num(p), num(q)));
    if (dev.puzzles || bak.puzzles) out.puzzles = clone(num(bak.puzzles?.seq) > num(dev.puzzles?.seq) ? bak.puzzles : dev.puzzles);
    if (dev.created != null && bak.created != null) out.created = Math.min(num(dev.created), num(bak.created));
    // #129: the waves cleared: the higher best (its other fields: this device's, the backup's where this device has none)
    if (dev.waves != null || bak.waves != null) out.waves = { ...(isObj(bak.waves) ? clone(bak.waves) : {}), ...(isObj(dev.waves) ? clone(dev.waves) : {}), best: Math.max(waveBest(dev), waveBest(bak)) };
    // #189: the world parts picked up: both sides' (a part picked up on either device stays picked up)
    if (isObj(dev.world) || isObj(bak.world)) out.world = { ...(isObj(bak.world) ? clone(bak.world) : {}), ...(isObj(dev.world) ? clone(dev.world) : {}), taken: worldUnion(dev, bak) };
    // #200: the rings won: both sides' (a ring won on either device stays won)
    if (Array.isArray(dev.world?.rings) || Array.isArray(bak.world?.rings)) out.world.rings = worldRingsUnion(dev, bak);
    // #198: the robots beaten and the props smashed: both sides' (beaten or smashed on either device stays gone)
    for (const f of Object.keys(WORLD_LISTS)) if (Array.isArray(dev.world?.[f]) || Array.isArray(bak.world?.[f])) out.world[f] = worldListUnion(dev, bak, f);
    // #132: the mode: this device's (not the backup's where this device has none: no field there is Normal)
    if (dev.mode != null || bak.mode != null) out.mode = modeOf(dev.mode);
    // #142: division: this device's setting (a setting, as wiring; no field here is on, so not the backup's off over it)
    if (dev.division === false) out.division = false; else delete out.division;
    // #58: the saved squad
    if (dev.squad != null || bak.squad != null || dev.squadGone != null || bak.squadGone != null) Object.assign(out, this.mergeSquad(dev, bak));
    // the garage
    const gd = isObj(dev.garage) ? dev.garage : blankGarage(), gb = isObj(bak.garage) ? bak.garage : blankGarage(), g = out.garage = clone(gd);
    for (const k of ownKeys(gb)) if (g[k] === undefined) g[k] = clone(gb[k]);
    g.trophies = byKey(gd.trophies, gb.trophies, (p, q) => {
      if (!isObj(p) || !isObj(q)) return clone(isObj(p) ? p : q);
      const t = clone(p); t.n = Math.max(num(p.n), num(q.n));
      t.from = byKey(p.from, q.from, (u, w) => Math.max(num(u), num(w)));
      return t;
    });
    g.upgrades = byKey(gd.upgrades, gb.upgrades, (p, q) => Math.max(num(p), num(q)));
    // #122: the boss trophies: one either side has is kept (both: the one won first)
    if (isObj(gd.bosses) || isObj(gb.bosses)) g.bosses = byKey(isObj(gd.bosses) ? gd.bosses : {}, isObj(gb.bosses) ? gb.bosses : {}, (p, q) => clone(isObj(q) && (!isObj(p) || num(q.at) < num(p.at)) ? q : p));
    g.paint = clone(gd.paint ?? gb.paint ?? null);
    const und = arr(gd.unlocks), unb = arr(gb.unlocks);
    g.unlocks = [...new Set([...und, ...unb])];
    g.fresh = g.unlocks.filter((id) => (!und.includes(id) || arr(gd.fresh).includes(id)) && (!unb.includes(id) || arr(gb.fresh).includes(id)));
    if (isObj(gd.body) || isObj(gb.body)) {
      g.body = clone(isObj(gd.body) ? gd.body : gb.body);
      g.body.unlocked = [...new Set([...arr(gd.body?.unlocked), ...arr(gb.body?.unlocked)])];
      // #89: build projects: per shape, each part's count the more and the step the further along (parts spent on either
      // side stay spent); the one-time trophy latch is done if either side has done it
      const bd = isObj(gd.body?.builds) ? gd.body.builds : null, bbk = isObj(gb.body?.builds) ? gb.body.builds : null;
      if (bd || bbk) g.body.builds = byKey(bd, bbk, (p, q) => (!isObj(p) || !isObj(q) ? clone(isObj(p) ? p : q)
        : { parts: byKey(p.parts, q.parts, (u, w) => Math.max(num(u), num(w))), step: Math.max(num(p.step), num(q.step)) }));
      if (gd.body?.trophyLatch || gb.body?.trophyLatch) g.body.trophyLatch = true;
      // #70: a shape built waits for its cheer the same way: only if every side that has it hasn't cheered it yet
      const bud = arr(gd.body?.unlocked), bub = arr(gb.body?.unlocked);
      for (const id of g.body.unlocked) if ((!bud.includes(id) || arr(gd.fresh).includes(id)) && (!bub.includes(id) || arr(gb.fresh).includes(id))) g.fresh.push(id);
    }
    // the advanced parts the merged facts have earned (Facts.latch's rule: picking the child would latch them anyway, and
    // the summary should show them now), waiting for their cheer
    // (#72: and the metals they and the merged leg shapes have earned; the metal picked is the device's, else the backup's,
    // as clone(gd) and the fill-in above give it, and the 👑's switch likewise)
    // (the 👑's switch is saved only when off, so a device with the 👑 on has none, and the fill-in above would take a
    // backup's off over it: the device's, when the device has the 👑)
    if (arr(gd.unlocks).includes('gold')) { if (gd.crown === false) g.crown = false; else delete g.crown; }
    const n = this.count(out).mastered;
    if (!Array.isArray(g.fresh)) g.fresh = [];
    latchInto(g, n);
    return fillGarage(out);
  },
  // #58: the squad part of merge(dev, bak): { squad, squadGone }, by merge's rule (pure)
  mergeSquad(dev, bak) {
    const d = fillSquad({ squad: clone(dev.squad), squadGone: clone(dev.squadGone) }), b = fillSquad({ squad: clone(bak.squad), squadGone: clone(bak.squadGone) });
    const G = new Map();
    for (const g of [...d.squadGone, ...b.squadGone]) if (!G.has(g.id) || g.at < G.get(g.id).at) G.set(g.id, g);
    const squadGone = [...G.values()].sort((p, q) => p.at - q.at).slice(-SQUAD_SAVE.goneMax), gone = new Set(G.keys()), squad = [];
    for (const e of d.squad) {
      if (gone.has(e.id)) continue;
      const o = b.squad.find((q) => q.id === e.id);
      if (o) { e.upg = { plating: Math.max(e.upg.plating, o.upg.plating), job: Math.max(e.upg.job, o.upg.job) }; e.gold = e.gold || o.gold; }
      squad.push(e);
    }
    for (const e of b.squad) if (!gone.has(e.id) && !squad.some((q) => q.id === e.id) && squad.length < REPAIR.squadMax) squad.push(e);
    return { squad: squad.slice(0, REPAIR.squadMax), squadGone };
  },
  // #58: Use the backup's record r, but destroyed is final: a squadbot gone for good on this device (here) stays gone. A
  // backup record from before #58 (a format-1 file: no squad in it) says nothing about the squad, so this device's
  // squad and its gone list are kept as they are
  keepGone(r, here) {
    if (isObj(r) && r.squad == null && r.squadGone == null && isObj(here) && (here.squad != null || here.squadGone != null)) {
      const out = clone(r); if (here.squad != null) out.squad = clone(here.squad); if (here.squadGone != null) out.squadGone = clone(here.squadGone); return out;
    }
    if (!isObj(here) || !Array.isArray(here.squadGone) || !here.squadGone.length) return r;
    const out = clone(r), m = this.mergeSquad({ squad: [], squadGone: here.squadGone }, out);
    out.squadGone = m.squadGone; out.squad = (Array.isArray(out.squad) ? fillSquad({ squad: clone(out.squad), squadGone: m.squadGone }).squad : []);
    return out;
  },
  // #115 (Dad's Option B): Use the backup's record r, but a ⭐ once earned is kept: every fact Mastered in this device's
  // record (here, as the game would load it: keepStars first) that isn't Mastered in r, or isn't in r at all, comes from
  // this device whole (its stage, fast days, review box, due, counts and any polish mark belong together) and leaves the
  // New facts in play. A fact Mastered on both sides is the backup's, as before. Then the advanced parts and metals the
  // Mastered count has earned are latched (latchInto: never takes one away); one this device had already cheered isn't
  // cheered again. Everything else is r's. Pure: a new record (or r itself when nothing changes)
  keepMastered(r, here) {
    if (!isObj(r) || !isObj(r.facts) || !isObj(here) || !isObj(here.facts)) return r;
    const h = clone(here); Facts.keepStars(h);
    const keep = ownKeys(h.facts).filter((k) => isObj(h.facts[k]) && h.facts[k].s === 'mastered' && r.facts[k]?.s !== 'mastered');
    if (!keep.length) return r;
    const out = clone(r);
    for (const k of keep) out.facts[k] = clone(h.facts[k]);
    if (Array.isArray(out.inPlay)) out.inPlay = out.inPlay.filter((k) => !keep.includes(k));
    fillGarage(out);
    const g = out.garage, gd = isObj(here.garage) ? here.garage : {}, und = Array.isArray(gd.unlocks) ? gd.unlocks : [], fd = Array.isArray(gd.fresh) ? gd.fresh : [];
    const got = latchInto(g, this.count(out).mastered);
    g.fresh = g.fresh.filter((id) => !(got.includes(id) && und.includes(id) && !fd.includes(id)));
    // nor are the cheers the kept ⭐s already had here: a table this device cheered that is all Mastered again keeps its
    // cheer time (or its cheer would play again on the next answer), and a section's tier this device has already shown
    // stays seen (or the latched parts' tier bonus would toast again at load; a tier above the rule just moves seen down)
    out.cheered = isObj(out.cheered) ? out.cheered : {};
    if (isObj(h.cheered)) for (const t of ownKeys(h.cheered)) if (!(t in out.cheered) && Facts.tableDone(out, Number(t))) out.cheered[t] = h.cheered[t];
    const sh = gd.body?.tierSeen, so = g.body?.tierSeen;
    if (isObj(sh) && isObj(so)) for (const k of ownKeys(sh)) if (Number.isInteger(sh[k]) && !(so[k] >= sh[k])) so[k] = sh[k];
    return fillGarage(out);
  },
  // #129: Use the backup's record r, but a wave once cleared stays cleared (as keepMastered keeps the ⭐s): this device's best
  // (0 if its record has no waves field) when it is higher than r's. Pure: a new record (or r itself when nothing changes)
  keepWaves(r, here) {
    if (!isObj(r) || !isObj(here) || waveBest(here) <= waveBest(r)) return r;
    const out = clone(r);
    out.waves = { ...(isObj(out.waves) ? out.waves : {}), best: waveBest(here) };
    return out;
  },
  // #189: Use the backup's record r, but a world part once picked up stays picked up (as keepWaves keeps the best wave):
  // this device's keys that r hasn't are added to r's list. #200: and a ring once won stays won, the same way (its list
  // only when this device has rings r hasn't). #198: and a world robot beaten or a prop smashed stays gone, the same way.
  // Pure: a new record (or r itself when nothing changes)
  keepTaken(r, here) {
    if (!isObj(r) || !isObj(here)) return r;
    const have = new Set(worldTaken(r)), won = new Set(worldRings(r));
    const parts = !worldTaken(here).every((k) => have.has(k)), rings = !worldRings(here).every((k) => won.has(k));
    const lists = Object.keys(WORLD_LISTS).filter((f) => { const get = WORLD_LISTS[f][0], s = new Set(get(r)); return !get(here).every((k) => s.has(k)); });
    if (!parts && !rings && !lists.length) return r;
    const out = clone(r);
    if (parts) out.world = { ...(isObj(out.world) ? out.world : {}), taken: worldUnion(r, here) };
    if (rings) out.world = { ...(isObj(out.world) ? out.world : {}), rings: worldRingsUnion(r, here) };
    for (const f of lists) out.world = { ...(isObj(out.world) ? out.world : {}), [f]: worldListUnion(r, here, f) };
    return out;
  },
  // #132: Use the backup's record r, but this device's mode (a setting, not progress: no field here is Normal). Pure
  keepMode(r, here) {
    if (!isObj(r) || !isObj(here) || (r.mode == null && here.mode == null) || r.mode === modeOf(here.mode)) return r;
    return { ...clone(r), mode: modeOf(here.mode) };
  },
  // #152 (Dad's decision): Use the backup's record r, but this device's Quick Fix wiring (math or colour: a setting, not
  // progress, as keepMode's mode; a parent chose it on purpose). Pure: r itself when they already match
  keepWiring(r, here) {
    if (!isObj(r) || !isObj(here) || !['math', 'colour'].includes(here.wiring) || r.wiring === here.wiring) return r;
    return { ...clone(r), wiring: here.wiring };
  },
  // what a record holds, for the summary (straight from the record: nothing is loaded or saved)
  count(r) {
    if (!r) return null;
    const goal = Facts.goal(r), st = Object.fromEntries(STAGES.map((s) => [s, 0]));
    goal.forEach((k) => st[r.facts[k]?.s ?? 'new']++);
    const g = r.garage || {};
    return {
      mastered: st.mastered, known: st.known, learning: st.learning, goal: goal.size, answered: ownKeys(r.facts).filter((k) => num(r.facts[k]?.n) > 0).length,
      step: r.step, unlocks: Array.isArray(g.unlocks) ? g.unlocks.length : 0, shapes: Array.isArray(g.body?.unlocked) ? g.body.unlocked.length : 0,
      parts: ownKeys(g.trophies).reduce((t, k) => t + num(g.trophies[k]?.n), 0), upgrades: ownKeys(g.upgrades).reduce((t, k) => t + num(g.upgrades[k]), 0),
      minutes: Math.round(ownKeys(r.practice).reduce((t, k) => t + num(r.practice[k]), 0) / 6e3) / 10,
      squad: Array.isArray(r.squad) ? r.squad.length : 0,   // #58: squadbots saved (not in BACKUP.rise: one can be destroyed)
      waves: waveBest(r),                                    // #129: the best wave cleared
    };
  },
  // a choice per child: 'device' (keep this device's), 'backup' (use the backup's) or 'best' (keep the best). choices is
  // one of those for everyone, or { childId: choice }; a child left out gets 'best'
  choiceFor(choices, id) { const c = typeof choices === 'string' ? choices : isObj(choices) ? choices[id] : null; return BACKUP.choices.includes(c) ? c : c == null ? 'best' : null; },
  // the writes a restore would make, and a summary per child. v = validate()'s result; dev = this device's
  // { kids: { id: record or null }, settings: { child, pilot }, waiting: [keys waiting in store.unsaved] (#258; optional) }. Pure: nothing is written. A setting is only filled
  // in where this device has none (it's this device's choice, not progress). Only what changes is written.
  plan(v, choices, dev) {
    if (!v?.ok) return { ok: false, why: v?.why ?? 'nothing to restore' };
    const writes = [], kids = [];
    // #49: a profile the backup brings that this device doesn't have is added (after this device's, in the backup's order);
    // one whose name a profile here already has (another device's "Max") gets a number on its name ("Max 2")
    const inc = (v.incoming || []).map((C) => ({ ...C })), names = new Set(CHILDREN.filter((q) => !q.guest).map((q) => q.name.toLowerCase()));
    for (const C of inc) {
      let nm = C.name;
      for (let n = 2; names.has(nm.toLowerCase()); n++) nm = C.name.slice(0, PROFILE.nameMax - String(n).length - 1).trim() + ' ' + n;
      if (nm !== C.name) C.renamed = C.name;
      C.name = nm; names.add(nm.toLowerCase());
    }
    if (inc.length) writes.push({ key: 'profiles', value: [...Profiles.list(), ...inc.map((C) => ({ id: C.id, name: C.name, icon: C.ic, hex: C.hex, ladder: C.ladder, wiring: C.wiring, created: C.created }))] });
    for (const C of [...CHILDREN.filter((q) => !q.guest), ...inc]) {
      const bak = v.kids[C.id] ?? null, here = dev.kids[C.id] ?? null;
      if (!bak && !here && !C.incoming) continue;
      const choice = this.choiceFor(choices, C.id);
      if (!choice) return { ok: false, why: `no such choice for ${C.name}: ${JSON.stringify(isObj(choices) ? choices[C.id] : choices)}` };
      // (#58: Use the backup still keeps this device's destroyed squadbots gone: keepGone; #115: and its ⭐s: keepMastered;
      // #129: and its best wave cleared: keepWaves; #132: and its mode: keepMode; #152: and its Quick Fix wiring: keepWiring;
      // #189: and the world parts it has picked up: keepTaken)
      const res = !bak || choice === 'device' ? here : !here ? bak : choice === 'backup' ? this.keepTaken(this.keepWiring(this.keepMode(this.keepWaves(this.keepMastered(this.keepGone(bak, here), here), here), here), here), here) : this.merge(here, bak);
      // (#258: a record of this device's that is only waiting in store.unsaved is written too, even when the backup changes
      // nothing in it, so a restore that says it worked leaves it on disk, with the waiting list if it needs one)
      const write = !!bak && (canon(res) !== canon(here) || !!dev.waiting?.includes('facts.' + C.id));
      if (write) writes.push({ key: 'facts.' + C.id, value: res });
      const a = this.count(here), z = this.count(res);
      const lower = a && z ? BACKUP.rise.filter((k) => z[k] < a[k]) : [];
      kids.push({ child: C.id, name: C.name, ic: C.ic, hex: C.hex, newProfile: !!C.incoming, renamed: C.renamed ?? null, choice, inBackup: !!bak || !!C.incoming, write, device: a, backup: this.count(bak), result: z, lower });
    }
    for (const k of ['child', 'pilot']) if (v.settings[k] != null && dev.settings[k] == null) writes.push({ key: k, value: v.settings[k] });
    // #242: while the profile list waits (store.unsaved: storage was full), a profile made since is in CHILDREN but not in
    // disk's list, so a record or pick of it written alone would be an orphan on disk (every backup refused after a reload).
    // When a write is one store.held would hold, the waiting list is written first, in the same all-or-nothing writes: they
    // all reach disk together, or none do. (Writes only for profiles already in disk's list go alone, as before)
    if (!writes.some((w) => w.key === 'profiles') && writes.some((w) => store.held(w.key, w.value))) writes.unshift({ key: 'profiles', value: store.unsaved.get('profiles') });
    return { ok: true, writes, summary: { kids, settings: { ...v.settings }, skipped: [...v.skipped], meta: { ...v.meta }, writes: writes.map((w) => w.key), added: inc.map((C) => C.id) } };
  },
  // ---- the parts that touch the browser (D4 has its own) ----
  // every robotbattle.* key in storage, raw: { key without the prefix: string }
  raw() {
    const out = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(BACKUP.prefix)) out[k.slice(BACKUP.prefix.length)] = localStorage.getItem(k); } } catch (e) {}
    return out;
  },
  // this device's side of a restore: each child's saved record (null only if there's none, or the game itself wouldn't
  // load it: a record the game plays from every day is never treated as missing). #258: a record or setting waiting in
  // store.unsaved (saves failing) is this device's, as Backup.now takes it, so a restore merges with it instead of replacing it
  device() {
    const kids = {};
    for (const C of CHILDREN.filter((q) => !q.guest)) { const r = store.read('facts.' + C.id, null); kids[C.id] = Facts.valid(r, C) ? r : null; }
    return { kids, settings: { child: store.read('child', null), pilot: store.read('pilot', null) }, waiting: [...store.unsaved.keys()] };
  },
  // a short name for this device and browser, for the file
  deviceName() {
    const ua = navigator.userAgent || '';
    const dev = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android'
      : /CrOS/.test(ua) ? 'Chromebook' : /Mac/.test(ua) ? 'Mac' : /Win/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'device';
    const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'browser';
    return dev + ' · ' + br;
  },
  // the backup of this device, now (whoever is playing saved first). #240: a write that's waiting in store.unsaved (storage
  // full or turned off) goes in over what's on disk, so the backup holds the latest progress, not the last that saved
  now() {
    Squad.sync(); Facts.save();
    const raw = this.raw();
    for (const [k, v] of store.unsaved) raw[k] = JSON.stringify(v);
    return this.make(raw, { exported: new Date().toISOString(), device: this.deviceName() });
  },
  // the file's name: robot-battle-backup-<today's date>.json (the real date, not the tracker's test clock)
  fileName() { return `robot-battle-backup-${Facts.date(Date.now())}.json`; },
  // write every change, or none: each key's old value is kept first, and if any write fails (storage full or blocked)
  // the ones already made are put back. Then each is read back to be sure.
  apply(writes) {
    const old = [];
    try {
      for (const w of writes) { const k = BACKUP.prefix + w.key; old.push([k, localStorage.getItem(k)]); localStorage.setItem(k, JSON.stringify(w.value)); }
      for (const w of writes) if (localStorage.getItem(BACKUP.prefix + w.key) !== JSON.stringify(w.value)) throw new Error('read back differs');
    } catch (e) {
      try { for (const [k, v] of old.reverse()) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } } catch (e2) {}
      return { ok: false, why: "this browser wouldn't save it (storage is full or turned off), so nothing was changed" };
    }
    for (const w of writes) store.unsaved.delete(w.key);   // (#224: written now)
    // (#242: with the list on disk now, a record or pick that waited for it can go too, as store.set's retry would)
    if (writes.some((w) => w.key === 'profiles')) for (const [k, v] of [...store.unsaved]) store.put(k, v);
    return { ok: true };
  },
  // check, plan and (with a choice) write a restore: __rb.restore and the parent view's ✔ both come here. choices left
  // out = a preview: the summary, and nothing is written. Whoever is playing is reloaded from what was written.
  restore(input, choices, write = choices != null) {
    // (#49: the players as saved now: one another tab added is this device's, not one the backup brings, and isn't dropped
    // from the list a restore writes)
    if (Profiles.read().map((p) => p.id).join() !== Profiles.list().map((p) => p.id).join()) { const was = Title.tiles()[Title.kid]; Profiles.load(); Title.drawKids(was); Title.draw(); }
    const v = this.validate(input);
    if (!v.ok) return { ok: false, why: v.why, summary: null };
    Squad.sync(); Facts.save();
    const p = this.plan(v, choices, this.device());
    if (!p.ok) return { ok: false, why: p.why, summary: null };
    if (!write) return { ok: true, preview: true, summary: p.summary };
    const res = this.apply(p.writes);
    if (!res.ok) return { ok: false, why: res.why, summary: p.summary };
    if (p.writes.some((w) => w.key === 'profiles')) { const was = Title.tiles()[Title.kid]; Profiles.load(); Title.drawKids(was); Title.draw(); }   // #49: the players it brought
    const C = Facts.child;
    if (C && !C.guest && p.writes.some((w) => w.key === 'facts.' + C.id)) {
      Facts.load(C); applyUpgrades({ swap: true });
      // #58: the squad as restored: its squadbots back from the record (recruits, and one down on its rescue clock, stay as they are)
      // (the restored squadbots come first: a recruit, newest first, then a powered-down squadbot the restored record
      // doesn't have, makes room for one that the cap would leave out of the meadow, because the next save writes the
      // squad from the meadow and would drop it from the record for good)
      if (Game.child === C) {
        Squad.clear((r) => !r.saved || r.state === 'down');
        const S = Squad.rec()?.squad ?? [], want = S.filter((e) => !e.down && !Game.squad.some((q) => q.uid === e.id)).length;
        const spare = [...Game.squad.filter((r) => !r.saved).reverse(), ...Game.squad.filter((r) => r.saved && !S.some((e) => e.id === r.uid))];
        const go = spare.slice(0, Math.max(0, Game.squad.length + want - REPAIR.squadMax));
        if (go.length) Squad.clear((r) => !go.includes(r));
        Squad.bring();
      }
    }
    return { ok: true, summary: p.summary };
  },
};

