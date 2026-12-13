'use strict';
// Seeded random so the meadow is the same every visit
let seed = 1337;
const srand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const srange = (a, b) => a + (b - a) * srand();

// ===========================================================================
// Math: who's playing, and the fact tracker. Nothing here touches three.js or
// the DOM: Facts is plain data and rules, so it can be tested on its own and the
// wiring (M2), typed recall (M3) and the progress grid (M4) all read it.
//
// A fact is { op, a, b }, an unordered pair: 7×8 and 8×7 are one fact, stored smaller
// factor first, keyed op + a + ',' + b ('×7,8'). Only '×' exists (factors 1–9, 45 facts);
// the op is in the key so another operation could be added to OPS later without
// re-keying anyone's record.
// ===========================================================================
// The children. Progress belongs to the child, not the pilot, and is saved per child;
// Guest saves nothing. wiring: each child's default Quick Fix setting ('math' or 'colour'). #134: only a parent changes it, in the
// parent view (Progress.act 'wiring'); nothing a child reaches does. Guest is always on colour.
// #49: anyone can make a profile now. The profiles are saved as robotbattle.profiles: [{ id, name, icon, hex, ladder,
// wiring, created }], in the order they were made, at most PROFILE.max. CHILDREN is that list (each entry with its icon as
// ic, as the rest of the game reads it) plus Guest, last. CHILDREN and its entries are the same objects for the whole page
// (childOf, Facts.peek and Facts.as compare by identity): a new profile is spliced in before Guest, never a new array.
// #161: nothing is seeded. A device that has never played opens to Guest and ➕, and kids and parents make their own profiles.
// A device from before #49 (records robotbattle.facts.<id>, no list) gets its profiles made from those records the first
// time it opens (Profiles.fromRecords: each record's own id, ladder and wiring, a plain name, "Player 1" on), and that list
// is saved once, so nothing is orphaned and nothing is moved or rewritten. Once the list exists it's only ever read, so a
// profile removed (#50) stays removed.
// A new profile: a random id ('p_' + base36: a name can't hold '_', so an id is never some other profile's name), the ladder
// the maker picked (#161: 'start', ×1 and ×2 first, or 'check', the quick check) and math wiring. A name: 1–10
// letters, digits or spaces, not "Guest", not one already used (any case). PROFILE.icons / colors: what the maker offers
// (16 icons from the icon set, 10 colours). PROFILE.player: the plain name a profile made from a record gets ("Player 1").
const PROFILE = {
  max: 12, nameMax: 10, ladder: 'start', wiring: 'math', player: 'Player',
  icons: ['bow', 'sun', 'moon', 'star', 'rocket', 'robot', 'flame', 'gem', 'shield', 'bolt', 'swirl', 'flag', 'trophy', 'dice', 'spider', 'sparkle'],
  colors: ['#3fb4ff', '#ff8a1f', '#ff4d5e', '#ffd83d', '#4cd964', '#b06bff', '#ff6ec7', '#3ff0ff', '#b8f04a', '#c8834a'],
};
const GUEST = { id: 'guest', name: 'Guest', hex: '#c9d2e3', ic: 'smile', ladder: 'start', wiring: 'colour', guest: true };
const CHILDREN = [GUEST];
// a CHILDREN entry from an entry, an index (a tile's place), an id or a name (any case); ids are looked for first
const childOf = (c) => {
  if (c == null) return null;
  if (CHILDREN.includes(c)) return c;
  if (Number.isInteger(c)) return CHILDREN[c] || null;
  const s = String(c).toLowerCase();
  return CHILDREN.find((q) => q.id === s) || CHILDREN.find((q) => q.name.toLowerCase() === s) || null;
};
const Profiles = {
  // a name as typed, tidied: spaces at the ends dropped and runs of them made one
  tidy(name) { return String(name ?? '').replace(/\s+/g, ' ').trim(); },
  okName(name) { return new RegExp(`^[\\p{L}\\p{N} ]{1,${PROFILE.nameMax}}$`, 'u').test(name); },
  // one saved entry, checked: the entry as it should be kept, or null if it can't be one
  clean(p) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !/^[a-z0-9_]{1,40}$/.test(p.id) || p.id === GUEST.id) return null;
    const name = this.tidy(p.name);
    if (!this.okName(name) || name.toLowerCase() === GUEST.name.toLowerCase()) return null;
    const hex = typeof p.hex === 'string' && /^#[0-9a-f]{6}$/i.test(p.hex) ? p.hex.toLowerCase() : PROFILE.colors[0];
    return { id: p.id, name, icon: typeof p.icon === 'string' && ICONS[p.icon] ? p.icon : PROFILE.icons[0], hex,
      ladder: ladderId(p.ladder) ? p.ladder : PROFILE.ladder, wiring: ['math', 'colour'].includes(p.wiring) ? p.wiring : PROFILE.wiring, created: Number.isFinite(p.created) ? p.created : 0 };
  },
  // a list, checked: each entry clean, ids and names once each (any case), at most PROFILE.max
  cleanList(list) {
    const out = [];
    for (const p of Array.isArray(list) ? list : []) {
      const q = this.clean(p);
      if (q && out.length < PROFILE.max && !out.some((o) => o.id === q.id || o.name.toLowerCase() === q.name.toLowerCase())) out.push(q);
    }
    return out;
  },
  // #161: profiles made from records alone (a device from before #49, a list that can't be read, a backup with no list):
  // recs = { id: record } (ids Guest's and damaged ones left out by the caller). Each gets its record's id, ladder and wiring
  // (the defaults where the record has none it reads), an icon and a colour of its own, and a plain name: PROFILE.player
  // and the first number no profile in taken (names, any case) has, oldest record first. Nothing is saved here
  fromRecords(recs, taken = []) {
    const used = new Set(taken.map((n) => String(n).toLowerCase())), out = [];
    const ids = Object.keys(recs).filter((id) => /^[a-z0-9_]{1,40}$/.test(id) && id !== GUEST.id)
      .sort((a, b) => (Number(recs[a]?.created) || 0) - (Number(recs[b]?.created) || 0) || (a < b ? -1 : a > b ? 1 : 0));
    let n = 1;
    for (const id of ids) {
      while (used.has(`${PROFILE.player} ${n}`.toLowerCase())) n++;
      const r = recs[id] && typeof recs[id] === 'object' ? recs[id] : {}, name = `${PROFILE.player} ${n}`, i = out.length;
      used.add(name.toLowerCase());
      out.push({ id, name, icon: PROFILE.icons[i % PROFILE.icons.length], hex: PROFILE.colors[i % PROFILE.colors.length], ladder: ladderId(r.ladder) ? r.ladder : PROFILE.ladder,
        wiring: ['math', 'colour'].includes(r.wiring) ? r.wiring : PROFILE.wiring, created: Number.isFinite(r.created) ? r.created : 0 });
    }
    return this.cleanList(out);
  },
  // every record in storage: { id: the record as saved (null if it can't be read) }, Guest's left out
  records() {
    const recs = {};
    try { for (let i = 0; i < localStorage.length; i++) { const m = /^robotbattle\.facts\.([a-z0-9_]+)$/.exec(localStorage.key(i) || ''); if (m && m[1] !== GUEST.id) recs[m[1]] = store.get('facts.' + m[1], null); } } catch (e) {}
    return recs;
  },
  // the saved list. None yet: made from the records here (#161: none on a fresh device, so only Guest and ➕; a device from
  // before #49 gets a profile per record), saved once when there were any. One that can't be read: made from the records
  // the same way, not written until something changes. #242: a list waiting in store.unsaved (saves failing) is the list:
  // it's newer than disk, so a profile removed while saves fail stays removed and one made then stays in the list
  read() {
    if (store.unsaved.has('profiles')) return this.cleanList(store.unsaved.get('profiles'));
    let raw = null; try { raw = localStorage.getItem('robotbattle.profiles'); } catch (e) {}
    if (raw == null) { const list = this.fromRecords(this.records()); if (list.length) store.set('profiles', list); return list; }
    let v = null; try { v = JSON.parse(raw); } catch (e) {}
    if (Array.isArray(v)) return this.cleanList(v);
    return this.fromRecords(this.records());
  },
  // the list as saved now: the profiles in CHILDREN (Guest left out)
  list() { return CHILDREN.filter((C) => !C.guest).map((C) => ({ id: C.id, name: C.name, icon: C.ic, hex: C.hex, ladder: C.ladder, wiring: C.wiring, created: C.created })); },
  // CHILDREN from list: the entries already there kept (the same objects, brought up to date), new ones made, the rest dropped
  sync(list) {
    const keep = new Map(CHILDREN.map((C) => [C.id, C])), out = [];
    for (const p of list) { const C = keep.get(p.id) || {}; Object.assign(C, { id: p.id, name: p.name, hex: p.hex, ic: p.icon, ladder: p.ladder, wiring: p.wiring, created: p.created }); out.push(C); }
    CHILDREN.splice(0, CHILDREN.length, ...out, GUEST);
  },
  load() { this.sync(this.read()); return CHILDREN; },
  save() { store.set('profiles', this.list()); },
  count() { return CHILDREN.length - 1; },
  full() { return this.count() >= PROFILE.max; },
  // why name can't be a new profile's name (null: it can)
  nameWhy(name) {
    const n = this.tidy(name);
    if (!n) return 'no name';
    if (n.toLowerCase() === GUEST.name.toLowerCase()) return 'reserved';
    if (!this.okName(n)) return 'bad name';
    if (CHILDREN.some((C) => !C.guest && C.name.toLowerCase() === n.toLowerCase())) return 'name taken';
    return null;
  },
  // an icon and a colour nobody has yet (the first free of each in PROFILE's order; the least used once all are taken)
  suggest() {
    const used = (k, v) => CHILDREN.filter((C) => !C.guest && C[k] === v).length;
    const least = (arr, k) => arr.reduce((b, v) => (used(k, v) < used(k, b) ? v : b), arr[0]);
    return { icon: least(PROFILE.icons, 'ic'), color: least(PROFILE.colors, 'hex') };
  },
  // a new id: random, never Guest's or one in use (here, or in taken: ids about to be added)
  newId(taken = []) {
    for (;;) { const id = 'p_' + Math.random().toString(36).slice(2, 8); if (id.length > 4 && !CHILDREN.some((C) => C.id === id) && !taken.includes(id)) return id; }
  },
  // icon: a name in PROFILE.icons or an index into it; color: a hex in PROFILE.colors or an index
  iconOf(i) { return Number.isInteger(i) ? PROFILE.icons[i] ?? null : PROFILE.icons.includes(i) ? i : null; },
  colorOf(c) { const h = typeof c === 'string' ? c.toLowerCase() : c; return Number.isInteger(h) ? PROFILE.colors[h] ?? null : PROFILE.colors.includes(h) ? h : null; },
  // make one (icon / color left out: suggested): { ok, id, name, icon, color } or { ok: false, why: 'full' | 'no name' |
  // 'reserved' | 'name taken' | 'bad name' (a character that isn't a letter, digit or space, or too long) | 'no such icon' |
  // 'no such color' | 'no such ladder' }. ladder: 'start' or 'check' (#161: the maker's choice; left out, PROFILE.ladder).
  // It's saved at once; its record is made the first time it plays (Facts.load), on that ladder.
  add(name, icon, color, ladder) {
    // (the list as saved now first: one another tab added since this page read it must not be written over, which would
    // leave its record with no profile, and every backup of this device refused for it)
    this.load();
    if (this.full()) return { ok: false, why: 'full' };
    const why = this.nameWhy(name); if (why) return { ok: false, why };
    const s = this.suggest(), ic = icon == null ? s.icon : this.iconOf(icon), hex = color == null ? s.color : this.colorOf(color);
    if (!ic) return { ok: false, why: 'no such icon' };
    if (!hex) return { ok: false, why: 'no such color' };
    const lad = ladder == null ? PROFILE.ladder : Object.hasOwn(LADDERS, ladder) ? ladder : null;
    if (!lad) return { ok: false, why: 'no such ladder' };
    const p = { id: this.newId(), name: this.tidy(name), icon: ic, hex, ladder: lad, wiring: PROFILE.wiring, created: Date.now() };
    this.sync([...this.list(), p]); this.save();
    return { ok: true, id: p.id, name: p.name, icon: ic, color: hex, ladder: lad };
  },
  // #161: profile id's ladder to ladder ('start' or 'check'), as the parent view's switch sets it: the list (re-read first,
  // so another tab's profile is kept) and their record, which keeps every fact's progress (Facts.setLadder). The same
  // ladder writes nothing. { ok, id, ladder, changed } or { ok: false, why }
  setLadder(id, ladder) {
    if (!Object.hasOwn(LADDERS, ladder ?? '')) return { ok: false, why: 'no such ladder' };
    this.load();
    const C = CHILDREN.find((q) => !q.guest && q.id === String(id ?? '').toLowerCase());
    if (!C) return { ok: false, why: 'no such child' };
    const was = ladderId(C.ladder);
    if (was !== ladder) { C.ladder = ladder; this.save(); }
    const rec = Facts.as(C, () => Facts.setLadder(ladder));
    return { ok: true, id: C.id, ladder, changed: was !== ladder || !!rec };
  },
  // #50: id is still in the saved list (a list that's missing or can't be read: yes, as read() would rebuild it from the
  // records). Facts.save asks first, so a page left open on a profile removed elsewhere can't write its record back.
  // #242: a list waiting in store.unsaved is asked instead of disk, so a profile made while saves fail has its record kept
  // waiting too (and in a backup made then)
  saved(id) {
    if (store.unsaved.has('profiles')) { const w = store.unsaved.get('profiles'); return Array.isArray(w) && w.some((p) => p && p.id === id); }
    let v = null; try { const raw = localStorage.getItem('robotbattle.profiles'); if (raw == null) return true; v = JSON.parse(raw); } catch (e) { return true; }
    return !Array.isArray(v) || v.some((p) => p && p.id === id);
  },
  // #50: a parent removes profile id (the parent view's 🗑️ Remove, once confirmed). Deleted: that profile from
  // robotbattle.profiles and its record robotbattle.facts.<id>; robotbattle.child too when it was the last player (so the
  // title starts on Guest). Nothing else is touched. Playing as them: play carries on as Guest first (pickChild swaps the
  // record mid-game, as switching child does), so nothing writes their record back. The record goes before the list does:
  // a profile left with no record plays blank, but a record left with no profile would make every backup refused.
  // The list is re-read first (another tab's profile is kept). Removing everyone saves [], so the list is never made again.
  // Returns { ok, id, name, wasLast, wasPlaying } or { ok: false, why }
  remove(id) {
    this.load();
    const C = CHILDREN.find((q) => !q.guest && q.id === String(id ?? '').toLowerCase());
    if (!C) return { ok: false, why: String(id ?? '').toLowerCase() === GUEST.id ? 'guest keeps nothing' : 'no such child' };
    const wasLast = store.get('child', null) === C.id, picked = Game.child === C, wasPlaying = picked && !!Game.pilot;
    // (picked on the pilot pick, not playing yet: back to who's playing, with their squad gone from the meadow)
    if (picked) { pickChild('guest'); if (!Game.pilot) pickChild(null); }
    else if (Facts.child === C) Facts.load(GUEST);   // (back on who's playing after picking them: their record let go too)
    try { localStorage.removeItem('robotbattle.facts.' + C.id); } catch (e) {}
    store.unsaved.delete('facts.' + C.id);   // (#224: gone, so it isn't waiting to save)
    let left = null; try { left = localStorage.getItem('robotbattle.facts.' + C.id); } catch (e) {}
    if (left != null) return { ok: false, why: "this browser wouldn't delete it, so nothing was changed" };
    if (wasLast || picked) { try { localStorage.removeItem('robotbattle.child'); } catch (e) {} }
    // (#240: a waiting 'child' write goes only when it names them, or is the Guest pick made just above for them, so the next
    // write that works doesn't put them back. A different player's waiting pick is kept even when disk names them as last:
    // disk is out of date while saves fail, and that player is still here)
    const waiting = store.unsaved.get('child');
    if (waiting === C.id || (picked && waiting === GUEST.id)) store.unsaved.delete('child');
    this.sync(this.list().filter((p) => p.id !== C.id)); this.save();
    return { ok: true, id: C.id, name: C.name, wasLast, wasPlaying };
  },
};
// fast: an answer under this (ms) counts toward Known and Mastered; slow: a Mastered fact answered
// slower than this drops to Known. reviewDays: the spacing of Known / Mastered reviews. missBack: a
// missed fact comes back this soon (ms). newMax: New facts in play at once. familiar: the share of picks
// that are Learning / Known / Mastered facts. open: the share of a step's facts that must be Known (or
// Mastered) before the next step opens. keepTimes / keepHist: answer times / right-wrong kept per fact.
// practiceCap: the most one answer adds to the day's practice time (a walk away isn't practice).
const FACT = { fast: 3000, slow: 6000, reviewDays: [1, 3, 7, 14], missBack: 2 * 60e3, newMax: 3, familiar: 0.75, open: 0.8, keepTimes: 10, keepHist: 20, practiceCap: 30e3 };
const DAY_MS = 864e5;
const STAGES = ['new', 'learning', 'known', 'mastered'];
// The ladders: plain data, in order. A step is { op, tables, range, kind }: every fact pairing one of
// `tables` with each number in `range` ([lo, hi]); no tables = every pair within range.
// kind 'check': a quick sort of facts the child may already know (a right first answer under 3 s goes
// straight to Known); the step is done once every fact in it has been answered. kind 'steady': the same
// facts again, the slow ones mixed in, until every one is Known. Any other step is done when FACT.open
// of its facts are Known (or Mastered).
// Once the last step is done the child is in maintenance: spaced reviews, plus whatever isn't Known yet.
// #161: the two ladders, by what they do: start (×1 and ×2 first, a table or two at a time) and check (a quick check of
// every fact, then the slow ones until steady). A profile or record saved before #161 names its ladder by an older id;
// ladderId maps it as it's read (LADDER_OLD, keyed by a hash of the old id), and the record itself keeps the id it has, so
// nothing the player hasn't touched is rewritten. Every lookup goes through ladderId / ladderSteps.
const LADDERS = {
  start: [
    { op: '×', tables: [1, 2], range: [1, 9] },
    { op: '×', tables: [5], range: [1, 9] },
    { op: '×', tables: [3, 4], range: [1, 9] },
    { op: '×', tables: [9], range: [1, 9] },
    { op: '×', tables: [6], range: [1, 9] },
    { op: '×', tables: [7, 8], range: [1, 9] },
  ],
  check: [
    { op: '×', range: [1, 9], kind: 'check' },
    { op: '×', range: [1, 9], kind: 'steady' },
  ],
};
// a short hash of a string (32-bit FNV-1a, base 36)
const idHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
// the ladder ids saved before #161, by hash: the quick-check ladder's, then the one starting at ×1 and ×2
const LADDER_OLD = { '1pg53w2': 'check', '10kxt4a': 'start' };
// a ladder id as saved (today's, or one from before #161) -> 'start' | 'check', or null if it isn't one
const ladderId = (id) => (typeof id !== 'string' ? null : Object.hasOwn(LADDERS, id) ? id : LADDER_OLD[idHash(id)] ?? null);
// the steps of a saved ladder id (undefined if it isn't one)
const ladderSteps = (id) => LADDERS[ladderId(id)];
// #161: how the maker and the parent view show each ladder: its icon first, then its words (and the parent view's line)
const LADDER_LOOK = {
  start: { ic: 'play', name: 'Start from the beginning', hint: 'A few tables at a time, ×1 and ×2 first.' },
  check: { ic: 'timer', name: 'Quick check: already knows some facts', hint: 'A quick check of every fact, then the slow ones until steady.' },
};
Profiles.load();   // #49: CHILDREN = the saved profiles (#161: none on a fresh device; a device from before #49 gets its records'), then Guest
// The operations, and the spellings answer() / nextFact() accept for them. #142: '÷', the division partners of the 81
// ordered pairs: a ÷ b with b (the divisor) 1–9 and the answer a / b 1–9 (54 ÷ 6 = 9). A ÷ fact is ordered (54 ÷ 6 and
// 54 ÷ 9 are two facts) and keyed '÷' + dividend + ',' + divisor ('÷54,6'), in rec.facts beside the × facts, so × progress
// is never touched by it (and a record with ÷ facts is still a record main's code reads: every entry the same shape)
const OPS = { '×': { calc: (a, b) => a * b, lo: 1, hi: 9 }, '÷': { calc: (a, b) => a / b, lo: 1, hi: 9 } };
const OP_ALIAS = { x: '×', X: '×', '*': '×', '×': '×', '÷': '÷', '/': '÷', ':': '÷' };
// a fact from (op, a, b), or null if it isn't one (factors 1–9; #142: a ÷ fact's divisor and answer 1–9)
function makeFact(op, a, b) {
  op = OP_ALIAS[op]; a = Number(a); b = Number(b);
  const O = OPS[op];
  if (!O || !Number.isInteger(a) || !Number.isInteger(b)) return null;
  if (op === '÷') {
    if (b < O.lo || b > O.hi || a % b !== 0 || a / b < O.lo || a / b > O.hi) return null;
    return { op, a, b, key: op + a + ',' + b, answer: a / b };
  }
  if (a < O.lo || b < O.lo || a > O.hi || b > O.hi) return null;
  if (a > b) [a, b] = [b, a];
  return { op, a, b, key: op + a + ',' + b, answer: O.calc(a, b) };
}
// #142: the ÷ fact q·d ÷ d = q (divisor d, answer q), and a ÷ fact's × partner (54 ÷ 6: 6 × 9)
const divFact = (q, d) => makeFact('÷', q * d, d);
const partnerOf = (f) => (f?.op === '÷' ? makeFact('×', f.answer, f.b) : null);
// every ÷ fact, divisor 1–9 then answer 1–9 (81)
const DIV_FACTS = (() => { const out = []; for (let d = 1; d <= 9; d++) for (let q = 1; q <= 9; q++) out.push(divFact(q, d)); return out; })();
// a fact as a child reads it: 7 × 8 (flip: 8 × 7), 54 ÷ 6 (never flipped)
const factStr = (f, flip) => (f.op === '÷' ? `${f.a} ÷ ${f.b}` : flip ? `${f.b} × ${f.a}` : `${f.a} × ${f.b}`);
// a fact from a key ('×7,8'), an object ({ op, a, b }; op defaults to '×') or nothing
const factOf = (f) => (f == null ? null : typeof f === 'string' ? makeFact(f[0], ...f.slice(1).split(',')) : makeFact(f.op ?? '×', f.a, f.b));
// every fact in a ladder step, in order, once each
function stepFacts(st) {
  const [lo, hi] = st.range, out = new Map(), nums = [];
  for (let m = lo; m <= hi; m++) nums.push(m);
  for (const n of st.tables ?? nums) for (const m of nums) { const f = makeFact(st.op, n, m); if (f && !out.has(f.key)) out.set(f.key, f); }
  return [...out.values()];
}
// The tracker for whoever is playing. rec is that child's record, saved under robotbattle.facts.<id>:
//   { v, child, ladder, step (steps 1..step are open), opened: [{ step, at, by: 'start'|'auto'|'parent' }],
//     wiring: 'math'|'colour', inPlay: [keys of the New facts being taught, at most FACT.newMax],
//     facts: { key: entry }, practice: { 'YYYY-MM-DD': ms answering }, last: the last key picked, created,
//     cheered: { table: when its cheer played } (M4: each table's cheer plays once),
//     #48, added with ||= when first written (so valid() and v are untouched): hints: { puzzle type: when its first-time
//     hint played }, fixMs: { 'YYYY-MM-DD': [each ramp fix's ms, board open to reboot] } for the last FIXTIME.days days }
// An entry (made on a fact's first answer, or when it comes into play):
//   { op, a, b, s: stage, streak: right in a row, n: answers, right, ms: [recent times], hist: [1 right / 0 wrong],
//     days: [day numbers with a right answer under 3 s], missDay: the day of its last miss (or too-slow
//     answer), which doesn't count again; due: next review / miss return (epoch ms, 0 = none);
//     box: index into FACT.reviewDays; miss: due is a miss coming back; last: when it was last answered;
//     #115, only on a Mastered fact, written when it slips and deleted when it's cleared: polish: when it slipped (a miss,
//     or a right answer slower than FACT.slow). A ⭐ once earned is kept: a Mastered fact never drops a stage; it gets
//     polish instead, is asked like a Known fact while it has it, and one fast right answer clears it }
// Times are the tracker's clock: now() = Date.now() + offset, which __rb.clock(ms) moves for tests.
// G1: the garage's part of a child's record (saved with it, so Guest's is never kept). trophies: every part
// ever collected, by type: n = how many, from = where they came from (a robot type, or 'meadow' for a
// hidden part), so the wall keeps a part found even after it's spent from the bag. upgrades, paint and
// unlocks are for G2–G4. Added with ||= on load, so a record saved before G1 keeps everything else.
const blankGarage = () => ({ trophies: {}, upgrades: {}, paint: null, unlocks: [], fresh: [] });
function fillGarage(r) {
  const g = r.garage = r.garage && typeof r.garage === 'object' ? r.garage : blankGarage();
  if (!g.trophies || typeof g.trophies !== 'object') g.trophies = {};
  if (!g.upgrades || typeof g.upgrades !== 'object') g.upgrades = {};
  // G2: levels kept to whole numbers in range (a level of 0 isn't written)
  for (const [k, v] of Object.entries(upLevels(g))) { if (v) g.upgrades[k] = v; else delete g.upgrades[k]; }
  // G3: paint kept only as palette colours and a known decal; anything else is the mech as built (null)
  const p = g.paint;
  g.paint = p && typeof p === 'object' && paintColour(p.body) && paintColour(p.trim) && decalOf(p.decal) ? { body: paintColour(p.body), trim: paintColour(p.trim), decal: decalOf(p.decal).id } : null;
  // G4: unlocks kept as known advanced-part ids, once each, in ADVANCED order; fresh only ever holds unlocked ones
  // (#72: and the metals', after them: UNLOCK_IDS)
  const ids = UNLOCK_IDS, un = Array.isArray(g.unlocks) ? g.unlocks : [];
  g.unlocks = ids.filter((id) => un.includes(id));
  bodyRec(g);   // B2: the body shop (equipped and unlocked shapes)
  // #70: and the body shapes built with the garage shut (their cheer waits too): only ones unlocked, once each
  const fr = Array.isArray(g.fresh) ? g.fresh : [];
  g.fresh = [...ids.filter((id) => fr.includes(id) && g.unlocks.includes(id)), ...g.body.unlocked.filter((id) => fr.includes(id))];
  // #72: the metal picked for its look: one this record holds, or null (the best held). The 👑's switch: false = off; left
  // out = on (so a record saved before #72 looks as it did)
  if (!METALS.some((M) => M.id === g.metal && g.unlocks.includes(M.id))) g.metal = null;
  if (g.crown !== false) delete g.crown;
  // #122: the boss trophies (bosses: { type: { at, wave } }, latched by Garage.latchBoss): kept only as an object of objects.
  // #195: one won in the endless world is { at, world: true, level, dist } instead (bossWhere). A trophy saved before #195 is
  // kept as it was: one won in the world then says wave 0, the same as a Knight dropped in by hand

  if (g.bosses != null) {
    if (typeof g.bosses !== 'object' || Array.isArray(g.bosses)) delete g.bosses;
    else for (const k of Object.keys(g.bosses)) if (!g.bosses[k] || typeof g.bosses[k] !== 'object' || Array.isArray(g.bosses[k])) delete g.bosses[k];
  }
  return r;
}
// #58: the saved squad, in the child's record (added with ||= the first time it's read, so valid() and v are untouched and
// a record saved before #58 keeps everything else): squad = the squadbots, each { id (its own, kept for good: not the
// meadow's robot id, which starts again each session), type, name, gold, glow (its own colour), upg: { plating, job },
// health, damage: { area: amount }, down (powered down on its rescue clock when it was saved), at (when it was recruited),
// wave (the wave it was recruited in) }, at most REPAIR.squadMax; squadGone = the squadbots gone for good, { id, how:
// 'time' | 'parts' (destroyMate) | 'home' (sendHome) | 'reload' (down when the game reloaded), at }, the last
// SQUAD_SAVE.goneMax, so a backup's merge can never bring one back. Anything that isn't that shape is dropped.
const SQUAD_SAVE = { goneMax: 60 };
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
function squadEntry(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id || !ROBOT_TYPES[e.type]) return null;
  const n = (v, lo = 0) => (Number.isFinite(v) ? Math.max(lo, v) : lo), lv = (v) => clamp(Math.floor(n(v)), 0, SQUAD_UP.max);
  const name = typeof e.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 12) : 'Robot';
  return { id: e.id.slice(0, 40), type: e.type, name, gold: !!e.gold, glow: isHex(e.glow) ? e.glow : null,
    upg: { plating: lv(e.upg?.plating), job: lv(e.upg?.job) }, health: n(e.health), damage: Object.fromEntries(AREAS.map((a) => [a, n(e.damage?.[a])])),
    down: !!e.down, at: n(e.at), wave: Math.floor(n(e.wave)) };
}
function fillSquad(r) {
  r.squad ||= []; r.squadGone ||= [];
  const gone = (Array.isArray(r.squadGone) ? r.squadGone : []).filter((g) => g && typeof g === 'object' && typeof g.id === 'string' && g.id);
  r.squadGone = gone.slice(-SQUAD_SAVE.goneMax).map((g) => ({ id: g.id.slice(0, 40), how: typeof g.how === 'string' ? g.how : 'gone', at: Number.isFinite(g.at) ? g.at : 0 }));
  const out = [], ids = new Set(r.squadGone.map((g) => g.id));
  for (const e of Array.isArray(r.squad) ? r.squad : []) { const q = squadEntry(e); if (q && !ids.has(q.id) && out.length < REPAIR.squadMax) { ids.add(q.id); out.push(q); } }
  r.squad = out;
  return r;
}
// #129: the waves a saved child has cleared, in their record: waves = { best: the highest wave whose clear screen they've
// reached (0: none) }. Added the first time it's read (a record saved before #129 loads with best 0), so valid() and v are
// untouched; best is kept to a whole number 0..99 (START_WAVE's range) and only ever latched up (Facts.clearedWave). Any
// other field in it (a later slice's) is kept as it is. Guest's record never gets one.
const WAVES_MAX = 99;
const waveBest = (r) => { const n = Number(isObj(r?.waves) ? r.waves.best : 0); return Number.isFinite(n) ? clamp(Math.floor(n), 0, WAVES_MAX) : 0; };
function fillWaves(r) {
  const best = waveBest(r);
  if (!isObj(r.waves)) r.waves = {};
  r.waves.best = best;
  return r;
}
// #189: the world parts a saved child has picked up, in their record: world = { taken: [each part's key, 'cx,cz:pk'] }, so
// a part picked up in the endless world never comes back, after a reload or a restore (it went in their trophies). Added
// only at the child's first world pickup (World.take): a record from before #189, or one that has never been in the world,
// has no field and loads exactly as it is. Read through worldTaken: strings only, each once, the last WORLD_SAVE.takenMax
// (a generous bound, about 120 kB, so the record can never fill the browser's storage). Any other field in it (a later
// slice's) is kept as it is. Guest's record never gets one.
// #200: and the boxing rings they have won, in the same field: world.rings = [each ring's key, 'cx,cz'], so a ring won
// stays won after a reload or a restore and its champion never pays again (its parts went in their trophies). Added only
// at the child's first ring won (World.ringWin), as world.taken is at the first pickup: a record without it (from before
// #200, or one that has never won a ring) loads exactly as it is. Read through worldRings, as worldTaken (the last
// WORLD_SAVE.ringsMax: far more rings than a child could win, about 20 kB)
// #198 (Daniel's A): and the world robots they have beaten and the props they have smashed, in the same field, so neither
// comes back after a reload or a restore (and a robot fixed into a saved squadbot can't be fixed into a second one):
// world.gone = [each beaten robot's key, 'cx,cz:r': the chunk's robot, or its whole group, beaten once any of it is fixed
// or taken apart] and world.broken = [each smashed prop's key, 'cx,cz:k']. Each added only at the child's first (World.beat,
// World.smashed), as world.taken is: a record without them (from before #198) loads exactly as it is, and anything beaten
// or smashed before then comes back once more. Read through worldGone / worldBroken, as worldTaken: the last
// WORLD_SAVE.goneMax (about 45 kB) and the last WORLD_SAVE.brokenMax (about 110 kB; past it the oldest smashed props grow
// back). All four lists at their bounds come to about 300 kB a child
const WORLD_SAVE = { takenMax: 10000, ringsMax: 2000, goneMax: 3000, brokenMax: 8000 };
const worldList = (r, f, max) => { const t = isObj(r?.world) && Array.isArray(r.world[f]) ? r.world[f] : []; return [...new Set(t.filter((k) => typeof k === 'string' && k.length <= 40))].slice(-max); };
const worldTaken = (r) => worldList(r, 'taken', WORLD_SAVE.takenMax);
const worldRings = (r) => worldList(r, 'rings', WORLD_SAVE.ringsMax);
const worldGone = (r) => worldList(r, 'gone', WORLD_SAVE.goneMax);
const worldBroken = (r) => worldList(r, 'broken', WORLD_SAVE.brokenMax);
// both records' lists as one (a's, then b's that a hasn't), for a backup's restore
const worldUnion = (a, b) => [...new Set([...worldTaken(a), ...worldTaken(b)])].slice(-WORLD_SAVE.takenMax);
const worldRingsUnion = (a, b) => [...new Set([...worldRings(a), ...worldRings(b)])].slice(-WORLD_SAVE.ringsMax);
// #198: the same for world.gone and world.broken (f: 'gone' | 'broken')
const WORLD_LISTS = { gone: [worldGone, 'goneMax'], broken: [worldBroken, 'brokenMax'] };
const worldListUnion = (a, b, f) => { const [get, max] = WORLD_LISTS[f]; return [...new Set([...get(a), ...get(b)])].slice(-WORLD_SAVE[max]); };
// G4 / #72: latch into garage g what Mastered count n has earned: every advanced part whose milestone n has reached, then
// every metal its part (and, for Carbon Alloy, the leg shapes) has earned. Never takes one away. The new ones also go in
// g.fresh, for the garage's cheer; a new metal is the one shown (g.metal back to the best). Returns the ids newly latched.
function latchInto(g, n) {
  const got = [], add = (id) => { if (!g.unlocks.includes(id)) { g.unlocks.push(id); g.fresh.push(id); got.push(id); } };
  for (const A of ADVANCED) if (n >= A.at) add(A.id);
  for (const M of METALS) if (metalEarned(M, g)) add(M.id);
  if (got.some((id) => METALS.some((M) => M.id === id))) g.metal = null;
  return got;
}
const Facts = {
  child: null, rec: null, offset: 0, rand: Math.random, onCheer: null, onUnlock: null,
  now() { return Date.now() + this.offset; },
  // a day number: local calendar days, so "different days" means different dates on the family's clock
  day(t = this.now()) { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS); },
  date(t = this.now()) { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; },
  blank(C) { const now = this.now(); return { v: 1, child: C.id, ladder: C.ladder, step: 1, opened: [{ step: 1, at: now, by: 'start' }], wiring: C.wiring, inPlay: [], facts: {}, practice: {}, last: null, created: now, cheered: {}, garage: blankGarage() }; },
  valid(r, C) { return !!r && r.v === 1 && r.child === C.id && !!ladderSteps(r.ladder) && Number.isInteger(r.step) && r.step >= 1 && r.step <= ladderSteps(r.ladder).length && r.facts && typeof r.facts === 'object' && Array.isArray(r.inPlay); },
  // pick who's playing: their saved record (a fresh one if there's none, or it can't be read); Guest's is never saved.
  // #258: one waiting in store.unsaved (saves failing) is their record, so picking them again doesn't start them blank
  load(c) {
    const C = childOf(c); if (!C) return null;
    let r = C.guest ? null : store.read('facts.' + C.id, null);
    if (!this.valid(r, C)) r = this.blank(C);
    r.practice ||= {}; r.opened ||= []; r.cheered ||= {}; fillGarage(r);   // a record saved before G1 gets an empty garage
    r.puzzles ||= { seq: 0, seen: {} };                                   // P3-1: when each puzzle type was last seen
    fillSquad(r);                                                         // #58: the saved squad (none before #58)
    if (!C.guest) this.keepStars(r);                                      // #115: stars a cheered table shows were earned
    if (!C.guest) fillWaves(r);                                           // #129: the waves cleared (best 0 before #129)
    r.mode = modeOf(r.mode);                                              // #132: Easy, Normal or Hard (Normal before #132)
    this.child = C; this.rec = r; this.divGap = 2;   // (#142: a ÷ wire may come first)
    this.advance(); const got = this.latch(); this.save();   // G4: a record already past a milestone gets its part now (cheered in the garage)
    // #43: and any tier rise this record holds that hasn't been checked: a milestone just latched, or a backup's merge (which
    // takes the higher upgrades and the unlocks of both sides); its toast waits for play. A record already checked: nothing
    Body.tierCheck(got.length ? 'facts' : 'load');
    return r;
  },
  // G4: latch the advanced parts whoever is playing has earned: every ADVANCED part whose milestone their Mastered
  // count has reached. Never takes one away. Guest (and nobody) earns none. The new ones also go in garage.fresh, for
  // the cheer the next time the garage opens. Returns the ids newly earned. The caller saves.
  latch() {
    if (!this.rec || !this.child || this.child.guest) return [];
    const g = fillGarage(this.rec).garage, n = this.mastery()?.mastered ?? 0, got = latchInto(g, n);   // (#72: and the metals)
    if (got.length) fillGarage(this.rec);   // back in ADVANCED order
    return got;
  },
  // (#50: not for a profile removed from the saved list since, say in another tab: its record stays deleted)
  save() { if (this.rec && this.child && !this.child.guest && Profiles.saved(this.child.id)) store.set('facts.' + this.child.id, this.rec); },
  get steps() { return this.rec ? ladderSteps(this.rec.ladder) : []; },
  get curStep() { return this.steps[this.rec.step - 1]; },
  // the last step is open and done: spaced reviews from here on
  get maintaining() { return !!this.rec && this.rec.step === this.steps.length && this.stepDone(this.rec.step); },
  // every open fact by key, in ladder order
  open() {
    const out = new Map();
    this.steps.slice(0, this.rec.step).forEach((st) => stepFacts(st).forEach((f) => { if (!out.has(f.key)) out.set(f.key, f); }));
    return out;
  },
  stage(key) { return this.rec.facts[key]?.s ?? 'new'; },
  entry(f) {
    return (this.rec.facts[f.key] ||= { op: f.op, a: f.a, b: f.b, s: 'new', streak: 0, n: 0, right: 0, ms: [], hist: [], days: [], missDay: null, due: 0, box: 0, miss: false, last: 0 });
  },
  // a step is done: a check once every fact in it is answered; steady once all are Known; otherwise once FACT.open of them are Known or Mastered
  stepDone(i) {
    const st = this.steps[i - 1], fs = stepFacts(st);
    if (st.kind === 'check') return fs.every((f) => (this.rec.facts[f.key]?.n || 0) > 0);
    return fs.filter((f) => ['known', 'mastered'].includes(this.stage(f.key))).length >= (st.kind === 'steady' ? 1 : FACT.open) * fs.length;
  },
  // open the next step while the current one is done
  advance() {
    while (this.rec.step < this.steps.length && this.stepDone(this.rec.step)) { this.rec.step++; this.rec.opened.push({ step: this.rec.step, at: this.now(), by: 'auto' }); }
  },
  // ---- M4: the grid, the parent view, the ⭐ badge and the table cheer. These read any child's record, not
  // only whoever is playing, and reading never writes.
  // child c's record without loading it: the live one if c is playing, else the saved one (a blank one if
  // there's none, or for Guest). Nothing is saved, and who's playing doesn't change.
  peek(c) {
    const C = childOf(c); if (!C) return null;
    if (C === this.child && this.rec) return this.rec;
    const r = C.guest ? null : store.read('facts.' + C.id, null);   // (#258: one waiting to save, as load takes)
    const out = this.valid(r, C) ? r : this.blank(C);
    out.practice ||= {}; out.opened ||= []; out.cheered ||= {}; fillGarage(out);
    out.puzzles ||= { seq: 0, seen: {} }; fillSquad(out); if (!C.guest) { this.keepStars(out); fillWaves(out); } out.mode = modeOf(out.mode);   // (#115, #129, #132: as load will; not saved here)
    return out;
  },
  // #129: the highest wave child c (whoever is playing if left out) has cleared: 0 for none, and always 0 for Guest. Never writes
  waveBest(c) { const C = c == null ? this.child : childOf(c); return C && !C.guest ? waveBest(this.peek(C)) : 0; },
  // #129: wave n's clear screen has shown for whoever is playing: their best is latched up to n (never lowered) and saved.
  // Guest records nothing, nor does a page opened with ?wave=N (WAVE_JUMP); Waves.draw asks only for a wave that came out
  // in play (Waves.counts). Only a wave this child could have reached counts: one up to best + 1, the picker's range (play
  // from a pick always is; a child swapped in mid-run by a hook isn't handed the waves another child played). Returns
  // whether best rose
  clearedWave(n) {
    const C = this.child, r = this.rec;
    if (!C || C.guest || !r || WAVE_JUMP || !Number.isInteger(n) || n < 1) return false;
    fillWaves(r);
    if (n > r.waves.best + 1) return false;
    const was = r.waves.best; r.waves.best = Math.min(WAVES_MAX, Math.max(was, n));
    if (r.waves.best === was) return false;
    this.save(); return true;
  },
  // run fn with child c as the tracker's child (on the live record if c is playing; otherwise on their saved
  // record, which fn's own save() writes back), then put whoever is playing back
  as(c, fn) {
    const C = childOf(c); if (!C) return { ok: false, why: 'no such child' };
    if (C === this.child && this.rec) return fn();
    const keep = [this.child, this.rec], r = this.peek(C);
    this.child = C; this.rec = r;
    try { return fn(); } finally { [this.child, this.rec] = keep; }
  },
  // every fact on a record's ladder, by key (the goal: 45, every fact with factors 1–9)
  goal(rec = this.rec) { const out = new Set(); (ladderSteps(rec?.ladder) || []).forEach((st) => stepFacts(st).forEach((f) => out.add(f.key))); return out; },
  // facts Mastered out of the goal, for child c (whoever is playing if c is left out). The ⭐ badge, the
  // parent view and the garage (#31) read this. Never writes; null for nobody.
  mastery(c) {
    const C = c == null ? this.child : childOf(c), rec = C && this.peek(C); if (!rec) return null;
    const g = this.goal(rec); let m = 0, p = 0;
    g.forEach((k) => { if (rec.facts[k]?.s === 'mastered') { m++; if (rec.facts[k].polish) p++; } });
    return { child: C.id, mastered: m, goal: g.size, polish: p };   // (#115: polish = how many of them need a polish)
  },
  // a fact's typical time (ms): the median of its last FACT.keepTimes answer times, counting only the right
  // answers among them when there is at least one (a quick wrong guess isn't "fast"); null if never answered
  typical(e) {
    if (!e || !e.ms?.length) return null;
    const h = e.hist.slice(-e.ms.length), right = e.ms.filter((_, i) => h[i] === 1);
    const t = (right.length ? right : e.ms).slice().sort((x, y) => x - y), n = t.length;
    return Math.round(n % 2 ? t[(n - 1) / 2] : (t[n / 2 - 1] + t[n / 2]) / 2);
  },
  // the 9×9 grid of stages: rows[a-1][b-1] is a × b's stage (b × a is the same fact, so the grid is symmetric)
  grid(rec = this.rec) {
    const O = OPS['×'], rows = [];
    for (let a = O.lo; a <= O.hi; a++) { const row = []; for (let b = O.lo; b <= O.hi; b++) row.push(rec.facts[makeFact('×', a, b).key]?.s ?? 'new'); rows.push(row); }
    return rows;
  },
  // every fact of table t (t × 1 … t × 9) is Mastered
  tableDone(rec, t) { const O = OPS['×']; for (let n = O.lo; n <= O.hi; n++) if (rec.facts[makeFact('×', t, n).key]?.s !== 'mastered') return false; return true; },
  // the n slowest facts answered so far, slowest first, by typical time (a tie: the less often right first)
  // (#142: of one op's facts, '×' by default; op '÷' the division facts)
  slowest(rec = this.rec, n = 10, op = '×') {
    return Object.entries(rec.facts).filter(([key, e]) => e.n > 0 && key[0] === op).map(([key, e]) => ({ key, op, a: e.a, b: e.b, s: e.s, ms: this.typical(e), n: e.n, right: e.right }))
      .sort((x, y) => y.ms - x.ms || x.right / x.n - y.right / y.n).slice(0, n);
  },
  // #48: a fix's time (ms, board open to reboot) goes in today's list; days older than FIXTIME.days go
  addFix(ms) {
    if (!this.rec) return;
    const F = (this.rec.fixMs ||= {}), k = this.date(), d0 = new Date(this.now()); d0.setHours(12, 0, 0, 0); d0.setDate(d0.getDate() - (FIXTIME.days - 1));
    (F[k] ||= []).push(Math.max(0, Math.round(ms)));
    const oldest = this.date(d0.getTime());
    for (const key of Object.keys(F)) if (key < oldest) delete F[key];
    this.save();
  },
  // fix times on each of the last n days, oldest first, ending today: { date, n, median (ms; null with no fixes) }
  fixDays(rec = this.rec, n = FIXTIME.days) { return this.days(rec, n).map(({ date }) => { const a = rec?.fixMs?.[date] || []; return { date, n: a.length, median: median(a) }; }); },
  // time answering on each of the last n days, oldest first, ending today (the tracker's clock): { date, ms, wd }
  days(rec = this.rec, n = 14) {
    const out = [], d0 = new Date(this.now()); d0.setHours(12, 0, 0, 0);
    for (let i = n - 1; i >= 0; i--) { const d = new Date(d0); d.setDate(d0.getDate() - i); const k = this.date(d.getTime()); out.push({ date: k, ms: rec.practice?.[k] || 0, wd: d.getDay() }); }
    return out;
  },
  // a parent resets child c: their record starts again from blank (the Quick Fix setting is kept: it's a
  // setting, not progress, and so is #132's mode; so is the garage: trophies and upgrades earned stay earned; #58: and so is the saved squad,
  // which the squad in the meadow would write back anyway). Only that child's record is touched; Guest has none.
  reset(c) {
    const C = childOf(c); if (!C || C.guest) return { ok: false, why: C ? 'guest keeps nothing' : 'no such child' };
    const was = this.peek(C), r = this.blank(C); r.wiring = was.wiring; r.mode = modeOf(was.mode); r.garage = was.garage; r.squad = was.squad; r.squadGone = was.squadGone;
    if (was.division === false) r.division = false;   // (#142: a setting too)
    if (C === this.child && this.rec) { this.rec = r; this.advance(); this.save(); } else if (Profiles.saved(C.id)) store.set('facts.' + C.id, r);
    return { ok: true, child: C.id };
  },
  // a parent opens steps early, up to step n (M4's "open next step" button); never closes one
  openStep(n) {
    if (!this.rec) return { ok: false, why: 'nobody playing' };
    n = Math.round(Number(n));
    if (!(n >= 1 && n <= this.steps.length)) return { ok: false, why: 'no such step', steps: this.steps.length };
    while (this.rec.step < n) { this.rec.step++; this.rec.opened.push({ step: this.rec.step, at: this.now(), by: 'parent' }); }
    this.save();
    return { ok: true, step: this.rec.step };
  },
  // the Quick Fix setting of whoever is the tracker's child (#134: the parent view's switch, through Facts.as; and the hook).
  // Guest keeps colour wiring
  setWiring(mode) {
    if (!this.rec || this.child?.guest || !['math', 'colour'].includes(mode)) return false;
    this.rec.wiring = mode; this.save(); return true;
  },
  // #161: the ladder of whoever is the tracker's child, 'start' or 'check' (the parent view's switch, through Facts.as). The
  // same ladder (whatever id the record saved it under) changes nothing and writes nothing. Another one: every fact keeps its
  // progress, and the new ladder starts at step 1 and opens each step its facts already pass (advance), so a child who
  // knows the early tables moves straight on. Guest has none to change. Returns whether the record changed.
  // The ladder left keeps its place (rec.ladderWas[its id] = { step, opened }), so switching back brings back every step
  // it had open, a parent's openings included: a switch and a switch back loses nothing
  setLadder(id) {
    if (!this.rec || this.child?.guest || !Object.hasOwn(LADDERS, id) || ladderId(this.rec.ladder) === id) return false;
    const was = this.rec.ladderWas && typeof this.rec.ladderWas === 'object' && !Array.isArray(this.rec.ladderWas) ? { ...this.rec.ladderWas } : {};
    const from = ladderId(this.rec.ladder); if (from) was[from] = { step: this.rec.step, opened: this.rec.opened };
    const back = was[id]; delete was[id];
    this.rec.ladderWas = was; this.rec.ladder = id;
    if (back && Number.isInteger(back.step) && back.step >= 1 && back.step <= LADDERS[id].length && Array.isArray(back.opened)) { this.rec.step = back.step; this.rec.opened = back.opened; }
    else { this.rec.step = 1; this.rec.opened = [{ step: 1, at: this.now(), by: 'parent' }]; }
    this.advance(); this.save(); return true;
  },
  // ---- #142: division. A child's ÷ facts are the 81 partners of the × facts (DIV_FACTS), kept in rec.facts under their own
  // '÷' keys, so a ÷ answer never touches a × entry. The switch is rec.division: on unless it's false (so every record from
  // before #142, and every new one, is on), and always off for Guest. Only a parent changes it (the parent view, as wiring).
  // A ÷ fact opens once its × partner is Known (or Mastered); one already answered stays open (its progress is its own).
  // Its New facts being taught are rec.divPlay (at most FACT.newMax, apart from the × facts' inPlay), added the first time
  // a ÷ fact is taught. The stage rules are answer()'s, the same as ×.
  divOn(r = this.rec, C = r === this.rec ? this.child : childOf(r?.child)) { return !!r && !!C && !C.guest && r.division !== false; },
  setDivision(on) {
    if (!this.rec || this.child?.guest || typeof on !== 'boolean') return false;
    if (on) delete this.rec.division; else this.rec.division = false;
    this.save(); return true;
  },
  // a ÷ fact (key) is open on record r: its × partner is Known or Mastered, or it has been answered
  divOpenKey(k, r = this.rec) {
    const f = factOf(k); if (!f || f.op !== '÷' || !r) return false;
    return (r.facts?.[k]?.n || 0) > 0 || ['known', 'mastered'].includes(r.facts?.[partnerOf(f).key]?.s);
  },
  // every open ÷ fact on record r, by key (in DIV_FACTS order)
  divOpen(r = this.rec) { const out = new Map(); for (const f of DIV_FACTS) if (this.divOpenKey(f.key, r)) out.set(f.key, f); return out; },
  // the ÷ counts for record r: open, and the stages of all 81 (a fact not open is New)
  divCounts(r = this.rec) {
    const st = Object.fromEntries(STAGES.map((s) => [s, 0])); let polish = 0;
    for (const f of DIV_FACTS) { const e = r?.facts?.[f.key]; st[STAGES.includes(e?.s) ? e.s : 'new']++; if (e?.s === 'mastered' && e.polish) polish++; }
    return { open: this.divOpen(r).size, goal: DIV_FACTS.length, stages: st, mastered: st.mastered, polish };
  },
  // The next ÷ fact for a wire (whoever is playing), or null when none is waiting: a ÷ miss coming back first, then a
  // review that's due (Known / Mastered), then a Learning fact or a New one being taught (rec.divPlay, topped up from the
  // open New facts not yet seen, then the ones seen). A Known or Mastered ÷ fact with no review due isn't asked: it waits
  // for its review. opts.exclude as next().
  nextDiv(opts = {}) {
    if (!this.divOn()) return null;
    const now = this.now(), R = this.rec, F = R.facts, open = this.divOpen();
    const ex = new Set((opts.exclude || []).map((x) => factOf(x)?.key));
    const keys = [...open.keys()].filter((k) => !ex.has(k));
    const waiting = (k) => F[k]?.miss && F[k].due > now;
    const out = (k, why) => { R.last = k; this.save(); const f = open.get(k); return { op: f.op, a: f.a, b: f.b, key: k, answer: f.answer, stage: this.stage(k), why }; };
    const back = keys.filter((k) => F[k]?.miss && F[k].due <= now).sort((x, y) => F[x].due - F[y].due);
    if (back.length) return out(back[0], 'miss');
    const due = keys.filter((k) => ['known', 'mastered'].includes(F[k]?.s) && F[k].due > 0 && F[k].due <= now && !waiting(k)).sort((x, y) => F[x].due - F[y].due);
    if (due.length) return out(due[0], 'review');
    // the New ÷ facts in play: kept to open New ones, then topped up
    const ip = R.divPlay = (Array.isArray(R.divPlay) ? R.divPlay : []).filter((k) => open.has(k) && this.stage(k) === 'new');
    if (ip.length < FACT.newMax) {
      const fresh = [...open.keys()].filter((k) => this.stage(k) === 'new' && !ip.includes(k) && !(F[k]?.n > 0));
      while (ip.length < FACT.newMax && fresh.length) ip.push(fresh.splice(Math.floor(this.rand() * fresh.length), 1)[0]);
      const seen = [...open.keys()].filter((k) => this.stage(k) === 'new' && !ip.includes(k));
      while (ip.length < FACT.newMax && seen.length) ip.push(seen.shift());
    }
    const pool = [...keys.filter((k) => this.stage(k) === 'learning' && !waiting(k)), ...ip.filter((k) => !ex.has(k) && !waiting(k))];
    if (!pool.length) return null;
    const l = pool.length > 1 ? pool.filter((k) => k !== R.last) : pool, k = l[Math.floor(this.rand() * l.length)];
    return out(k, this.stage(k) === 'new' ? 'new' : 'learning');
  },
  // a wire's fact in the Quick Fix (math wiring): a ÷ fact at most 1 in any 3 wires in a row (and setFacts: 1 a board) (divGap: the wires since the
  // last ÷ one, for whoever is playing; not saved, so it starts again on a reload), and only while one is waiting
  // (nextDiv); otherwise next(opts), the × facts as before. A child with division off, or Guest, gets × only, and
  // nothing about ÷ is read or drawn for them
  divGap: 2,
  // (opts.noDiv: not a ÷ fact this time: the board has one already)
  pickWire(opts = {}) {
    const d = this.divOn() && this.divGap >= 2 && !opts.noDiv ? this.nextDiv({ exclude: opts.exclude }) : null;
    if (d) { this.divGap = 0; return d; }
    if (this.divOn()) this.divGap++;
    return this.next(opts);
  },
  // #132: whoever is playing's mode (MODES), saved in their record (Guest's record is never saved, so theirs lasts until
  // Guest is picked again or the page reloads)
  setMode(m) {
    if (!this.rec || !MODES.order.includes(m)) return false;
    this.rec.mode = m; this.save(); return true;
  },
  // move a fact down a stage (a miss below Mastered; #115: a Mastered fact slips instead, and never drops): it keeps the fast days that
  // stage starts with (Learning 1, Known 2), and today no longer counts, so it climbs back on a later day
  demote(e, today) {
    const i = STAGES.indexOf(e.s);
    if (i > 0) e.s = STAGES[i - 1];
    const keep = { new: 0, learning: 1, known: 2 }[e.s];
    const before = e.days.filter((d) => d < today);
    e.days = keep ? before.slice(-keep) : [];
    e.missDay = today;
    if (e.s === 'known') e.box = 0;
  },
  // #115: a Mastered fact slips (a miss, or answered too slowly): it stays Mastered (its ⭐ and gold cell, every count),
  // but its review box resets and it needs a polish, so practice brings it back sooner. today no longer counts as a fast day
  slip(e, today, now) {
    e.days = e.days.filter((d) => d < today); e.missDay = today; e.box = 0;
    e.polish = now;
  },
  // the first answer to fact key on record r is a quick check's: never answered, and r's current step is a
  // 'check' step holding it. answer() asks this, so progress() reads it the same way (r needn't be whoever is playing)
  checkFirst(r, key) {
    const st = ladderSteps(r?.ladder)?.[(r?.step ?? 0) - 1];
    const e = r?.facts?.[key];
    return (e ? e.n === 0 : true) && st?.kind === 'check' && stepFacts(st).some((q) => q.key === key);
  },
  // #133: where a fact is and what it takes to go on, read straight from its entry e (none = never answered) on day
  // `today`. Pure: never writes. It follows answer() exactly, and the rules don't change:
  //   New -> Learning: 2 right in a row (streak). Learning -> Known: right under FACT.fast on 2 different days (days).
  //   Known -> Mastered: on 3 different days. A day counts once; a miss (or a too-slow ⭐) stops today counting (missDay),
  //   and below Mastered drops a stage, keeping that stage's starting days (demote). A quick check's first fast answer
  //   (o.check: checkFirst) goes straight to Known. A ⭐ needing a polish shines again on 1 fast answer, any day.
  // { stage, next (the stage after it; null when Mastered), need: { kind: 'streak' | 'days' | 'check' | 'polish', have,
  //   want } (null: Mastered, nothing needed), today: 'counted' (a fast day today already) | 'blocked' (a miss today:
  //   it can't count until tomorrow) | 'open' (a fast right answer today counts), todayCounted, toMastered (fast days still
  //   to come to ⭐, counting today's if it's open: 0 when Mastered), polish }
  progress(e, today = this.day(), o = {}) {
    const s = STAGES.includes(e?.s) ? e.s : 'new', days = Array.isArray(e?.days) ? e.days : [];
    const counted = days.includes(today), blocked = !counted && e?.missDay != null && !(today > e.missDay);
    const polish = s === 'mastered' && !!e?.polish;
    const need = o.check && s === 'new' ? { kind: 'check', have: 0, want: 1 }
      : s === 'new' ? { kind: 'streak', have: e?.streak || 0, want: 2 }
      : s === 'learning' ? { kind: 'days', have: days.length, want: 2 }
      : s === 'known' ? { kind: 'days', have: days.length, want: 3 }
      : polish ? { kind: 'polish', have: 0, want: 1 } : null;
    const next = need?.kind === 'check' ? 'known' : s === 'mastered' ? null : STAGES[STAGES.indexOf(s) + 1];
    return { stage: s, next, need, today: counted ? 'counted' : blocked ? 'blocked' : 'open', todayCounted: counted, toMastered: s === 'mastered' ? 0 : Math.max(0, 3 - days.length), polish };
  },
  // #133: progress() for fact key on record r (whoever is playing's if left out), today on the tracker's clock
  progressOf(key, r = this.rec) { return r ? this.progress(r.facts?.[key], this.day(), { check: this.checkFirst(r, key) }) : null; },
  // #115: the facts on record r that need a polish (Mastered and slipped), by key
  polished(r = this.rec, op = null) { return new Set(ownKeys(r?.facts || {}).filter((k) => r.facts[k]?.s === 'mastered' && r.facts[k].polish && (!op || k[0] === op))); },   // (#142: op: one op's only)
  // #115: stars from before #115. A table's cheer plays only once all nine of its facts are Mastered (rec.cheered[t] is
  // when it did), so a fact of a cheered table that is below Mastered now slipped under the old rule: its ⭐ comes back,
  // with a polish mark. Nothing else is guessed. Idempotent (load and peek both run it); returns the keys restored
  keepStars(r) {
    const out = [], O = OPS['×'];
    if (!r || !isObj(r.cheered) || !isObj(r.facts)) return out;
    for (const t of ownKeys(r.cheered).map(Number)) {
      if (!(t >= O.lo && t <= O.hi && Number.isInteger(t))) continue;
      for (let n = O.lo; n <= O.hi; n++) {
        const k = makeFact('×', t, n).key, e = r.facts[k];
        if (isObj(e) && STAGES.includes(e.s) && e.s !== 'mastered') { e.s = 'mastered'; e.polish ||= r.cheered[t] || 1; out.push(k); }
      }
    }
    if (out.length && Array.isArray(r.inPlay)) r.inPlay = r.inPlay.filter((k) => !out.includes(k));
    return out;
  },
  // record an answer: value given for fact f in ms milliseconds
  answer(f, value, ms) {
    if (!this.rec) return { ok: false, why: 'nobody playing' };
    f = factOf(f); if (!f) return { ok: false, why: 'not a fact' };
    ms = Math.max(0, Number(ms) || 0);
    const now = this.now(), today = this.day(now), e = this.entry(f), from = e.s;
    const right = value !== '' && value != null && Number(value) === f.answer, fast = right && ms < FACT.fast;
    // the quick check: the first answer to a fact in a 'check' step sorts it at once
    const check = this.checkFirst(this.rec, f.key);   // (#133: progress() asks the same)
    e.n++; e.last = now;
    e.ms.push(Math.round(ms)); if (e.ms.length > FACT.keepTimes) e.ms.shift();
    e.hist.push(right ? 1 : 0); if (e.hist.length > FACT.keepHist) e.hist.shift();
    const dk = this.date(now); this.rec.practice[dk] = (this.rec.practice[dk] || 0) + Math.min(ms, FACT.practiceCap);
    const review = (step) => { e.box = clamp(e.box + step, 0, FACT.reviewDays.length - 1); e.due = now + FACT.reviewDays[e.box] * DAY_MS; };
    if (right) {
      e.right++; e.streak++;
      const wasMiss = e.miss; e.miss = false;
      const reviewDue = !wasMiss && e.due > 0 && e.due <= now;
      if (fast && (e.missDay == null || today > e.missDay) && !e.days.includes(today)) e.days.push(today);
      if (check) {
        if (fast) { e.s = 'known'; e.box = 0; e.due = now + FACT.reviewDays[0] * DAY_MS; } else e.s = 'learning';
      } else if (e.s === 'mastered' && ms > FACT.slow) {
        this.slip(e, today, now); review(0);   // #115: the ⭐ stays; its review box resets (back tomorrow)
      } else {
        // climb as far as the answers so far allow (2 right in a row; fast on 2 days; fast on a 3rd day)
        for (;;) {
          if (e.s === 'new' && e.streak >= 2) e.s = 'learning';
          else if (e.s === 'learning' && e.days.length >= 2) { e.s = 'known'; e.box = 0; e.due = now + FACT.reviewDays[0] * DAY_MS; }
          else if (e.s === 'known' && e.days.length >= 3) { e.s = 'mastered'; review(1); }
          else break;
        }
        if (e.s === from) {
          if ((e.s === 'known' || e.s === 'mastered') && (reviewDue || wasMiss)) review(reviewDue ? 1 : 0);
          else if (e.s === 'new' || e.s === 'learning') e.due = 0;
        }
      }
    } else {
      e.streak = 0;
      if (e.s === 'mastered') this.slip(e, today, now); else this.demote(e, today);   // #115: a Mastered fact keeps its ⭐
      e.miss = true; e.due = now + FACT.missBack;   // it comes back in a couple of minutes
    }
    // #115: a fact that needed a polish, answered right under FACT.fast, shines again (the caller can cheer it)
    const polished = !!(e.polish && fast && e.s === 'mastered');
    if (polished || (e.polish && e.s !== 'mastered')) delete e.polish;
    // the New facts in play: a fact that moved up leaves; one that dropped to New joins (it's being taught),
    // and if that's one too many the newest that hasn't been missed steps back out
    // (#142: a ÷ fact's in its own list, rec.divPlay, so the × facts being taught are as they were)
    const ip = f.op === '÷' ? (this.rec.divPlay = Array.isArray(this.rec.divPlay) ? this.rec.divPlay : []) : this.rec.inPlay;
    if (e.s !== 'new') { const i = ip.indexOf(f.key); if (i >= 0) ip.splice(i, 1); }
    else if (!ip.includes(f.key)) {
      ip.push(f.key);
      while (ip.length > FACT.newMax) { const j = ip.findLastIndex((k) => k !== f.key && !this.rec.facts[k]?.miss); ip.splice(j >= 0 ? j : 0, 1); }
    }
    // the table cheer (M4): this answer's tables (7 × 8: ×7 and ×8) that are now all Mastered and haven't
    // cheered yet. Recorded in the record, so each table cheers once per child.
    const cheer = [], ch = (this.rec.cheered ||= {});
    if (f.op === '×') for (const t of new Set([f.a, f.b])) if (!(t in ch) && this.tableDone(this.rec, t)) { ch[t] = now; cheer.push(t); }   // (#142: × tables only)
    const unlocked = this.latch();   // G4: a milestone reached (Mastered count) unlocks its advanced part, for good
    this.advance(); this.save();
    if (cheer.length) this.onCheer?.(cheer, this.child);
    if (unlocked.length) this.onUnlock?.(unlocked, this.child);
    return { ok: true, op: f.op, a: f.a, b: f.b, key: f.key, value, answer: f.answer, right, fast, ms, from, to: e.s, due: e.due, step: this.rec.step, cheer, unlocked, polish: !!e.polish, polished };
  },
  // The next fact to ask. opts.exclude: facts already on the board (keys or { op, a, b }); opts.ops: only
  // these ops (what the asking UI can show). A missed fact whose couple of minutes are up comes first;
  // then about 3 in 4 are familiar (Learning, Known, Mastered; due reviews first, then weighted toward
  // the shakier stages), the rest New, from at most FACT.newMax in play. During a check step familiar
  // facts are asked only when a review is due, so a child isn't drilled on what he just showed he knows.
  next(opts = {}) {
    if (!this.rec) return null;
    const now = this.now(), open = this.open(), R = this.rec, F = R.facts;
    const ex = new Set((opts.exclude || []).map((x) => factOf(x)?.key));
    const ops = opts.ops ? new Set([].concat(opts.ops).map((o) => OP_ALIAS[o])) : null;
    const ok = (k) => !ex.has(k) && (!ops || ops.has(open.get(k).op));
    const waiting = (k) => F[k]?.miss && F[k].due > now;
    const keys = [...open.keys()].filter(ok);
    const out = (k, why) => { R.last = k; this.save(); const f = open.get(k); return { op: f.op, a: f.a, b: f.b, key: k, answer: f.answer, stage: this.stage(k), why }; };
    const pickR = (list) => { const l = list.length > 1 ? list.filter((k) => k !== R.last) : list; return l[Math.floor(this.rand() * l.length)]; };
    // 1. a miss coming back
    const back = keys.filter((k) => F[k]?.miss && F[k].due <= now).sort((x, y) => F[x].due - F[y].due);
    if (back.length) return out(back[0], 'miss');
    // 2. top up the New facts in play: from a step a parent opened early first (the newest such step), so
    // "open next step" brings its facts in straight away; then from the earliest open step
    R.inPlay = R.inPlay.filter((k) => open.has(k) && this.stage(k) === 'new');
    if (R.inPlay.length < FACT.newMax) {
      const early = R.opened.filter((o) => o.by === 'parent' && o.step <= R.step).map((o) => o.step).reverse();
      const order = [...new Set([...early, ...this.steps.slice(0, R.step).map((_, i) => i + 1)])];
      for (const st of order.map((i) => this.steps[i - 1])) {
        const fresh = stepFacts(st).map((f) => f.key).filter((k) => this.stage(k) === 'new' && !R.inPlay.includes(k) && !(F[k]?.n > 0) && (!ops || ops.has(open.get(k).op)));
        while (R.inPlay.length < FACT.newMax && fresh.length) R.inPlay.push(fresh.splice(Math.floor(this.rand() * fresh.length), 1)[0]);
        if (R.inPlay.length >= FACT.newMax) break;
      }
      // then New facts already seen (missed in a check, or demoted), once the unseen ones run out
      const seen = [...open.keys()].filter((k) => this.stage(k) === 'new' && !R.inPlay.includes(k));
      while (R.inPlay.length < FACT.newMax && seen.length) R.inPlay.push(seen.shift());
    }
    const fresh = R.inPlay.filter((k) => ok(k) && !waiting(k));
    const fam = keys.filter((k) => this.stage(k) !== 'new' && !waiting(k));
    const due = fam.filter((k) => F[k].due > 0 && F[k].due <= now && ['known', 'mastered'].includes(F[k].s)).sort((x, y) => F[x].due - F[y].due);
    // P3-1: the wave's band (opts.band) changes only what it prefers; a miss coming back has already gone first.
    // 'warm' (waves 1–2): a familiar fact, Known or Mastered first, then Learning, fastest typical time first (not the
    // one just asked, while there's another); with nothing familiar, a New fact. During a check step it asks as
    // today, so it never re-drills what the child just sorted. 'stretch' (asked for one wire a board, from wave 5): the
    // slowest Learning or Known fact by typical time, or else a New fact from the newest open step. 'mix': today's pick.
    const typ = (k) => this.typical(F[k]) ?? Infinity;
    // #115: a Mastered fact that needs a polish is asked as a Known one is (as it was when a slip dropped it to Known)
    const ps = (k) => (F[k].s === 'mastered' && F[k].polish ? 'known' : F[k].s);
    if (opts.band === 'warm' && this.curStep.kind !== 'check') {
      const l = fam.length > 1 ? fam.filter((k) => k !== R.last) : fam, fast = (x, y) => typ(x) - typ(y);
      const pick = l.filter((k) => ['known', 'mastered'].includes(F[k].s)).sort(fast)[0] ?? l.filter((k) => F[k].s === 'learning').sort(fast)[0];
      if (pick) return out(pick, 'warm');
      if (fresh.length) return out(pickR(fresh), 'new');
    }
    if (opts.band === 'stretch') {
      const slow = fam.filter((k) => ['learning', 'known'].includes(ps(k))).sort((x, y) => typ(y) - typ(x));
      if (slow.length) return out(slow[0], 'stretch');
      const top = stepFacts(this.steps[R.step - 1]).map((f) => f.key).filter((k) => ok(k) && this.stage(k) === 'new' && !waiting(k));
      const pick = top.find((k) => R.inPlay.includes(k)) ?? (top.length ? top[Math.floor(this.rand() * top.length)] : null);
      if (pick) { if (!R.inPlay.includes(pick) && R.inPlay.length < FACT.newMax) R.inPlay.push(pick); return out(pick, 'stretch'); }
    }
    // maintenance (the ladder is done): reviews when they're due, then whatever isn't Known yet, and
    // only if nothing else is left the Known / Mastered fact whose review is nearest
    if (this.maintaining) {
      if (due.length) return out(due[0], 'review');
      const shaky = [...fresh, ...fam.filter((k) => F[k].s === 'learning')];
      if (shaky.length) return out(pickR(shaky), 'practice');
      const soon = fam.filter((k) => k !== R.last || fam.length === 1).sort((x, y) => (F[x].due || Infinity) - (F[y].due || Infinity));
      if (soon.length) return out(soon[0], 'extra');
    }
    const checking = this.curStep.kind === 'check';
    const familiar = checking ? due.length > 0 || !fresh.length : fam.length > 0 && (!fresh.length || this.rand() < FACT.familiar);
    if (familiar && due.length) return out(due[0], 'review');
    if (familiar && fam.length) {
      const w = { learning: 3, known: 2, mastered: 1 }, l = fam.length > 1 ? fam.filter((k) => k !== R.last) : fam;
      let t = this.rand() * l.reduce((s, k) => s + w[ps(k)], 0);
      for (const k of l) { t -= w[ps(k)]; if (t <= 0) return out(k, 'familiar'); }
      return out(l[l.length - 1], 'familiar');
    }
    if (fresh.length) return out(pickR(fresh), checking ? 'check' : 'new');
    // nothing else: a miss that isn't back yet, or anything open
    return keys.length ? out(pickR(keys), 'rest') : null;
  },
  // counts for the HUD / tests: stages of the open facts, the step's progress
  summary() {
    if (!this.rec) return null;
    const open = [...this.open().keys()], cnt = Object.fromEntries(STAGES.map((s) => [s, 0]));
    open.forEach((k) => cnt[this.stage(k)]++);
    const st = this.curStep, fs = stepFacts(st);
    return {
      child: this.child.id, guest: !!this.child.guest, wiring: this.rec.wiring, track: ladderId(this.rec.ladder), step: this.rec.step,   // (#161: track = 'start' | 'check')
      steps: this.steps.length, maintaining: this.maintaining,
      ladder: this.steps.map((s, i) => ({ step: i + 1, op: s.op, tables: s.tables ?? null, range: [...s.range], kind: s.kind ?? null, facts: stepFacts(s).length, open: i < this.rec.step })),
      open: open.length, stages: cnt, inPlay: [...this.rec.inPlay],
      current: { kind: st.kind ?? null, facts: fs.length, known: fs.filter((f) => ['known', 'mastered'].includes(this.stage(f.key))).length, answered: fs.filter((f) => this.rec.facts[f.key]?.n > 0).length },
      now: this.now(), day: this.day(), today: this.rec.practice[this.date()] || 0,
      // #142: division: on or off, the ÷ facts open, the stages of all 81, and the New ones being taught
      div: { on: this.divOn(), ...this.divCounts(), inPlay: [...(Array.isArray(this.rec.divPlay) ? this.rec.divPlay : [])] },
    };
  },
};

