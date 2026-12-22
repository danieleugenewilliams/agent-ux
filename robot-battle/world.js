'use strict';
// ===========================================================================
// #167 slice 1: the endless world, a mode next to the waves (WorldPick on the pilot pick). The mech drives through
// seeded chunks that never end: six places (mountains, a city, a junkyard, a desert, snowy mountains and caves), parts
// lying on the ground and glitched robots roaming. No waves: a beaten robot is fixed into the squad (cap 3) or taken
// apart as ever, its board set for wave 1 (fixWave). Every chunk's random numbers come from (seed, cx, cz), never from a
// shared stream, so a chunk is the same whatever order the chunks load in (Wild World's way). The parts found go in the
// bag and the trophies as a meadow find does (Garage.collect(part, 'meadow')). #189: and each one's key goes in a saved
// child's record (world.taken, World.take), so it never comes back after a reload. #190: a robot fixed into the squad
// here is saved straight away, in the record's squad as a waves squadbot is (fixRobot). #200: a boxing ring won goes in the
// record too (world.rings, World.ringWin), so it pays once, even after a reload. #198: and so do the robots beaten here
// (world.gone, World.beat) and the props smashed (world.broken, World.smashed): neither comes back after a reload. Nothing
// else here is saved.
// ===========================================================================
const WORLD = {
  seed: 167, chunk: 96, seg: 24,               // 96 m chunks on a 4 m grid
  load: 2, keep: 3,                            // chunks within 2 of a player load (5 x 5); past 3 they go
  cell: 260, blend: 80,                        // place cells (m) and the blend at their borders
  start: 28, startBlend: 30, startClear: 50,   // the start: flat out to 28 m, blended by 58 m, nothing standing within 50 m
  fog: [50, 175],                              // (the meadow's is 60-210: the loaded edge is at least 192 m off)
  // #194 (Daniel's 1A): from the mode's Ninja level (NINJA.from, level 3 at 300 m; Easy's MODES.easy.ninja, level 6 at 750 m)
  // a Ninja crew is one more type in a chunk's seeded pick (World.robotTypes), so about 1 in 5 robot chunks out there: the
  // waves' minions (minionsFor the level: 2, then 3 from NINJA.more, level 5 at 600 m). The pick is made by the level of
  // the spot the robot comes out at, so no crew stands nearer. `crewRoom`: m kept clear round the spot in a chunk that
  // reaches that level (World.crewMay; its minions stand 4 m behind the Ninja), as a boss's `clear`
  robots: { chance: 0.5, cap: 8, types: ['charger', 'sniper', 'bouncer', 'drone'], away: 75, roam: 40, crewRoom: 8 },
  parts: { n: 1, junkyard: 2 },
  // #191 (Daniel's A then v): repair kits out in the world. One kit in every chunk, at a seeded spot a mech can stand on (as
  // its part is), and both more kits and stronger kits farther out, by the level (World.level). Starting values, tuned at
  // the playtest:
  //   n:     the kits every chunk has (A: one in every chunk)
  //   more:  on top of those, one extra kit by a seeded roll per chunk (World.kitsAt: the same chunks after a reload) under
  //          more × (level − 1) at the chunk's middle, at most max: the chance rises with the level, the way the boss chance
  //          does (0 at level 1, max by level 21, 3 km out, where robot toughness tops out too)
  //   mend:  a world kit mends HEAL.kit × World.tough(level at the kit): it grows with the level the way robot toughness does
  //          (75 at level 1, +10% a level, 3x by 3 km). A kit a world robot drops mends by the level that robot came out at
  //   tries: random spots tried before a scan of the chunk, so every chunk gets its kit
  // A kit picked up isn't saved: it comes back when its chunk loads again (the parts as they were before #189)
  kits: { n: 1, more: 0.03, max: 0.6, tries: 40 },
  // #197 (Daniel's D: both B and C): the parts on the ground give more farther out, by the level at the chunk's middle
  // (World.partsAt; the same levels that make robots tougher, one every 150 m):
  //   every / most:  B: one extra part in a chunk for every `every` levels (600 m) past the start, at most `most` extra (so
  //                  up to 4 in a chunk, 5 in a junkyard, from level 13, 1.8 km out). The chunk's first part (first two in
  //                  a junkyard) is at the same spot, with the same key, as before; the extras come after it ('cx,cz:p1'..)
  //   rareFrom / rare / rareMax:  C: from level rareFrom (750 m out) each ground part (the extras too) may be one of the
  //                  rarer parts a boxing ring pays (`kinds`), the chance rare × (level − rareFrom + 1): 5% at level 6,
  //                  rising 5% a level to at most rareMax, 50% at level 15 (2.1 km). Its own seeded roll per part, so a
  //                  part's spot is as before; only its kind may change
  partsFar: { every: 4, most: 3, rareFrom: 6, rare: 0.05, rareMax: 0.5, kinds: ['ram', 'scope', 'rotor', 'spring', 'jetboots', 'solar'] },
  city: { block: 48, street: 14 },
  cave: { chance: 0.75, hw: 7, back: 28, roof: 12, wall: 6, top: 18, flat: 30, blend: 8, keep: 0.2 },   // (#247 keep: World.sync's margin, m)
  // #167 slice 6 (the boys' "the farther you go the darker it gets"; Q7: "the mech gets headlights so the boys can still see
  // deep in, with the light shrinking as it gets darker"): depth 0 at a cave's door to 1 as far back as a mech gets, by how
  // far in player 1's mech is (World.depthAt). At the deepest:
  //   sun / sky / air: how much is left of the sun, of the light from the sky, and of the sky's and the haze's own colours
  //   far:       where the haze is thick (m; at the door it's the world's own, fog[1])
  //   on:        the headlights are full on by this depth (from off at the door, as the dark comes)
  //   reach / wide / beam: the headlights' reach (m), half-width (rad) and strength: all shrink as it gets darker, never to
  //              nothing [at the door, deepest]
  //   lamp:      the two lamps on the front of the torso (its own frame); the light comes from `high` m over and `rear` m
  //              behind them, so it lights the mech too and stays wide on a near wall; ahead: the beam meets the ground that far out (m) with the aim
  //              level, and goes up and down with it; fall: how fast the light falls off (0: evenly lit
  //              to the edge of its reach, so neither the mech nor a near wall is dazzling);
  //              under: the camera is all the way under the roof with the mech this far in (m)
  dark: { sun: 0.04, sky: 0.3, air: 0.015, far: 70, on: 0.3, reach: [60, 34], wide: [1.05, 0.82], beam: [8.5, 6.5], soft: 0.6, fall: 0, lamp: [0.95, 0.75, -1.75], high: 3, rear: 7, under: 12, ahead: 16 },
  // #167 slice 2 (Q2: "robot toughness and bosses scale with distance"; the boys' "the farther out you go in the world the
  // harder it gets", and their drawing 3: a small building, a bigger one with a few robots, then a huge satellite boss linked
  // to a crowd of robots). Every number here is a starting value, tuned at the playtest. Distance from the start stands in
  // for the wave, for toughness, bosses and the facts asked at a fix (World.level; nothing of it is saved):
  //   step:    a level every `step` m out: level 1 within `step` m of the start, level 2 out to 2 × step, and so on
  //   tough:   × a world robot's health: 1 + tough × (level - 1), at most toughMax (level 21, 3 km out, at 150 m a level);
  //            × the mode's health on top (Waves.health: Hard's 1.25), as a wave's robots are. Its own curve, not the
  //            waves' (Waves.tough tops out at 1.4 by wave 6), so it keeps getting harder for 3 km
  //   boss:    from level `from` (BOSS_WAVE.every: where the waves' first boss comes) a chunk may be a boss's in place of its
  //            roaming robot: a seeded roll per chunk (World.bossAt: the same chunks after a reload) under chance + more ×
  //            (level - from), at most max. The boss, the Knight, the Centipede or Razor (seeded: #363, a third each), is as tough as its level. With it,
  //            from the level the mode's satellite comes on (Normal's SATELLITE.from, wave 5; Easy's 7), a satellite that links
  //            to it, and from level from + escorts.every, escorts round it (one more each escorts.every levels, at most
  //            escorts.max): the drawing's crowd. At most `cap` boss groups out at once (inside robots.cap)
  //   bar:     m: the boss bar shows for a world boss this near player 1 (a far one in a loaded chunk doesn't keep it up)
  //   facts:   #193 (Daniel's C and (ii)): the band (PACE's warm / mix / stretch) the tracker picks a roaming robot's facts
  //            by, from the level it came out at (r.wlevel, as its toughness): the last whose `from` it has reached. Warm out
  //            to 1 km (levels 1-7), mix 1-2 km (levels 8-14), stretch from level 15 (2,100 m) on, spread over toughness's
  //            3 km. Only the facts step up: the board keeps wave 1's shape (fixWave: 1 math wire + 2 puzzles, small
  //            puzzles, 15 s) everywhere, and a world boss keeps its own boss board (bossPlan), band and all
  harder: { step: 150, tough: 0.1, toughMax: 3, bar: 110,
    facts: [{ from: 1, band: 'warm' }, { from: 8, band: 'mix' }, { from: 15, band: 'stretch' }],
    boss: { from: BOSS_WAVE.every, chance: 0.12, more: 0.03, max: 0.35, cap: 2, types: ['knight', 'centipede', 'razor'], clear: 9,
      escorts: { every: 2, max: 3, types: ['charger', 'sniper', 'bouncer'], ring: 10 } } },
  // #167 slice 3: boxing / battle rings (Q4 (e): "the boxing/battle rings out in the world (page 1)"). The boys' page 1 is a
  // "Boxing or Battle Ring" with a robot holding a sword and fists inside the ropes, and their pick: "an arena you step into
  // for a fight, and winning it gives a lot of parts". So: a ring is a square of canvas with a post at each corner and three
  // ropes a side; inside it waits its champion, the robot with the sword in its fist (the Knight). Step in through the
  // ropes (or hit it) and the fight starts: the ropes glow red, a bell rings, and the champion can't leave the ring. Beat
  // it and the ring pays out a lot of parts at once, into the bag and the trophies; then fix it on its board or take it apart
  // as ever. Every number is a starting value, tuned at the playtest:
  //   chance:  a chunk's own seeded roll (World.ringAt: the same chunks after a reload), never a chunk with a cave or a boss
  //   away:    m: no ring this near the start; and never nearer than the boss level (WORLD.harder.boss.from): its champion
  //            is a boss (the Knight, its sword its rare part), so rings come no nearer than bosses do (World.ringAway)
  //   half:    m: half the ring's side (the posts at its corners); flat/blend: the ground flattened round its middle, as a
  //            cave's (flat past the corners and the 4 m ground grid, so the canvas lies flat on it)
  //   tough:   the champion's health: the Knight's × tough × the toughness of the ring's level (World.tough) × the mode's,
  //            so it's always far tougher than a roaming robot there (a Knight is 500 to a Charger's 100)
  //   pay:     the parts it pays: n, one more each `every` levels past 1, at most max, seeded from `pool` (every part a robot
  //            that isn't a boss can be taken apart for; a boss's rare part still comes only from fixing the boss)
  rings: { chance: 0.1, away: 160, half: 14, flat: 26, blend: 7, type: 'knight', tough: 0.6, ropes: [1.9, 3.3, 4.7], post: 5.6,
    pay: { n: 6, every: 2, max: 12, pool: ['armour', 'battery', 'motor', 'wiring', 'ram', 'scope', 'rotor', 'spring', 'jetboots', 'solar'] } },
  // #167 slice 4: city insides (the boys' "make it so that you can go inside the buildings and add some people in every
  // building"; Q6: "friendly people who just live there (they wave, robots leave them alone)"). Every city tower has a door
  // on one of its four sides (each side faces a street), seeded per block, and drives in. Its walls block as lines of
  // overlapping circles along its four faces (none in the doorway), so nothing squeezes through a wall; the tower goes
  // see-through while a mech is in it or at its door (as a cave's roof does). Inside: a lit floor, lamps, a lift on the back
  // wall and its people. The people aren't robots, props or obstacles: nothing targets them, nothing hurts them, the aim
  // never locks onto them; they step out of the way of a mech or a robot, turn to a mech that comes near and wave. No robot
  // comes out, or roams to, inside a tower. Nothing here is saved. Starting values, tuned at the playtest:
  //   door / doorH: the doorway's width (m, between the wall circles each side of it: a mech is 4.6 m across) and height.
  //   #208 (Daniel's pick A): 11 m on the 16 m and 20 m towers; a 12 m tower gets the widest door that fits between its
  //   corner circles, 12 - 2 x wallR = 9.8 m (World.doorW)
  //   wallR / wallGap: the wall circles' radius and the most m between their middles (overlapping: no gap anywhere)
  //   people: [fewest, most] in a tower; wave: m: a person waves at a mech this near; edge: m they keep off the walls
  //   pad / padBlend (#208): the ground under a tower is flattened to its floor, out pad m past its walls (a whole 4 m grid
  //   cell, so no cell along a wall still slopes inside), then blended back to the hillside over padBlend m
  //   doorClear (#296, Daniel's pick C): no rock, tree, cactus or junk pile within this many m of a doorway (the opening
  //   between its corner circles, out in front of it and round its ends), so the doorstep slide (#283) never has one to push a
  //   downed robot into (World.nearDoor, dropDoorsteps). 8 m: the #283 (B) crowds' far edges reached 5.5 m from the doorway
  //   with four downed Bouncers and 7.5 m with four Chargers; it takes out about one prop for every 25 towers (33 over 831)
  inside: { door: 11, doorH: 9, wallR: 1.1, wallGap: 2, people: [2, 4], wave: 12, edge: 1.4, shown: 60, ghost: 3, pad: 4, padBlend: 8, doorClear: 8 },
  // #167 slice 5: climbing the mountains (the boys' "make it so that you can climb the mountain"; their drawing 5: a tall
  // mountain, a player at its foot saying "Wow!"). A player's mech climbs any slope: it is never stopped, only slowed, and
  // on a steep one it leans in and clambers (its own footfall sound). Down a slope it goes a little faster. The ground's
  // heights are as they were (nothing moved: parts, kits, rings and caves stand where they stood). The robots move as
  // before. Every mountain or snowy-mountain top high enough has a summit flag with a beacon over it; climb to it and the
  // flag goes up gold, with sparks and a fanfare. A summit reached is kept for the run only, as a ring won is: nothing here
  // is saved. Starting values, tuned at the playtest:
  //   grade:   the slope along the way the mech is going, read over `span` m each side of it (rise / run)
  //   up:      uphill, the walk × 1 / (1 + up × grade), never less than `floor` (so no slope ever holds a mech still)
  //   down:    downhill, the walk × 1 + down × fall, at most `fast`
  //   steep:   uphill steeper than this grade (about 27°): the mech clambers (leans in, the clamber footfall); `ease`: how
  //            fast it goes into and out of that pose (per s)
  //   summit:  min: m: a top lower than this has no flag; place: only a mountains or snow chunk's; reach: m: a mech this
  //            near its flag (and no more than `below` m under it) has climbed it; edge: grid cells: a chunk's highest
  //            point must be this far inside it (a top on the chunk's edge is no summit: it slopes up into the next chunk)
  climb: { span: 2, up: 0.85, floor: 0.45, down: 0.25, fast: 1.15, steep: 0.5, ease: 6,
    summit: { min: 24, reach: 6, below: 3, edge: 1, pole: 7 } },
  // #255 (the boys' note on #167: "can you make it so that there are checkpoints and when you get knocked down you go to
  // them?"; Daniel: "yes to checkpoints"): a checkpoint post stands in every other chunk, in a checkerboard (chunks whose
  // cx + cz is a multiple of `grid`), so one is never much more than 100 m away. Its spot is the nearest to the chunk's
  // middle, on a `scan` m grid out to `out` m, that a mech can stand on: off the start (`from` m), out of caves, towers
  // and ring floors, `clear` m from the chunk's parts, kits and summit, clear of its own obstacles (out to 36 m keeps it 12 m in from the edge). It uses no random numbers
  // and adds no obstacle, and is placed after everything else in the chunk (before the props smashed are taken out), so
  // nothing else moves and it stands at the same spot every time its chunk loads. No post in a boss's chunk. Drive within
  // `reach` m of a post (powered up) and it's that player's checkpoint: its light goes green, a toast and a chime. When
  // the mech is knocked down in the world, it powers down where it fell as ever, and when it reboots it comes back at the
  // last checkpoint it reached (one touched again becomes the last), its squad beside it. Before any checkpoint it
  // reboots where it fell, as before. Each player has their own (two players: each page its own mech's). Kept for the
  // run only, as a summit climbed is: nothing is saved. Starting values, tuned at the playtest
  // #271: back: m: the mech reboots this far from its post, on the first side of it (+z, -z, +x, -x) that is clear of the
  // chunk's obstacles, towers and caves and no steeper than climb.steep (a spot with no such side is no post's).
  // flat (Daniel's 2026-12-02 choice 2 B): a post stands only on ground no steeper than climb.steep (the clamber slope),
  // its grade the steepest of four ways across it over climb.span m each side; a steeper spot is skipped for the next
  // nearest, and a chunk with no flat spot out to `out` m gets no post. safe (choice 1 C): m: a safe zone round each
  // post: a glitched robot's step (a walk, a Ninja's dash) that would take it nearer a post inside this loses its inward
  // part (cpKeep: it slides round the edge; a chasing robot stops there), as keepOut keeps roaming robots out of a tower's
  // door; one that's in there anyway walks straight out (cpLeave); a Bouncer's hop stops at the edge; none comes out in
  // one, and none roams to a spot in one
  checkpoints: { grid: 2, scan: 6, out: 36, from: 60, clear: 8, reach: 6, post: 4.4, toast: 2600, back: 3, flat: true, safe: 15 },
};
const PLACES = ['mountains', 'city', 'junkyard', 'desert', 'snow', 'cave'];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];   // #167 slice 4: a tower's four faces' outward normals (its door is on one)
const PL = Object.fromEntries(PLACES.map((p, i) => [p, i]));

// ---- seeded noise (Wild World's) ----
function wHash(a, b, c) {
  let h = (Math.imul(a | 0, 0x27d4eb2d) + Math.imul(b | 0, 0x165667b1) + Math.imul(c | 0, 0x9e3779b1) + Math.imul(WORLD.seed, 0x85ebca77)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
  return h >>> 0;
}
const wHash3 = (a, b, c) => wHash(a, b, c) / 4294967296;
function wRng(s0) { let s = s0 >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wSmooth = (t) => t * t * (3 - 2 * t);
function wNoise(x, z, salt) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = wSmooth(x - ix), fz = wSmooth(z - iz);
  const a = wHash3(ix, iz, salt), b = wHash3(ix + 1, iz, salt), c = wHash3(ix, iz + 1, salt), d = wHash3(ix + 1, iz + 1, salt);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
function wFbm(x, z, salt, oct = 3) { let s = 0, amp = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { s += amp * wNoise(x * f, z * f, salt + o * 17); n += amp; amp *= 0.5; f *= 2.03; } return s / n; }

const World = {
  chunks: new Map(),          // 'cx,cz' -> the loaded chunk
  broken: new Set(),          // the props smashed (their keys): a chunk loaded again leaves them out
  taken: new Set(),           // the ground parts picked up this session (their keys): never back (#189: and the saved ones)
  saved: null,                // #189: { rec, arr, set }: whoever is playing's world.taken as a set, made again when it changes
  gone: new Set(),            // the robots beaten and fixed or taken apart (their keys): never back (#198: and the saved ones)
  savedLists: {},             // #198: f -> { rec, arr, set }: whoever is playing's world.gone / world.broken as a set (savedOf)
  live: new Map(),            // key -> the robots out from that chunk (a drone swarm is one entry)
  vh: new Map(), caves: new Map(), blocks: new Map(),
  plans: new Map(),           // #208: the seeded tower spots of each chunk looked at (cityPlan)
  sweepT: 0, ghosts: [],
  lvl: 0,                     // #167 slice 2: player 1's level (World.level), as the HUD shows it
  copied: new Set(),          // #194: the levels the Copier has come for this run (copierCheck); never saved
  rings: new Map(),           // #167 slice 3: 'cx,cz' -> the loaded chunk's ring (ringFor)
  ringSpots: new Map(),       // the seeded ring of each chunk looked at (ringAt; null: none)
  ringsWon: new Set(),        // the rings won this run (their keys): each pays once and its champion never comes back (#200: and the saved ones)
  savedRings: null,           // #200: { rec, arr, set }: whoever is playing's world.rings as a set, made again when it changes
  summits: new Map(),         // #167 slice 5: 'cx,cz' -> the loaded chunk's summit flag (summitFor)
  summitSpots: new Map(),     // the seeded summit of each chunk looked at (summitAt; null: none)
  summitsUp: new Set(),       // the summits climbed this run (their keys): the flag stays up gold
  cps: new Map(),             // #255: 'cx,cz' -> the loaded chunk's checkpoint post (cpFor)
  cpReached: new Set(),       // #255: the checkpoints reached this run (their keys): their light stays green
  // ---- places: jittered cells; every 2 x 3 block of cells holds all six, in a seeded order, warped so borders wander ----
  block(si, sj) {
    const k = si * 65536 + sj; let o = this.blocks.get(k);
    if (!o) { o = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = Math.floor(wHash3(si * 7 + i, sj, 13) * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } if (this.blocks.size > 4096) this.blocks.clear(); this.blocks.set(k, o); }
    return o;
  },
  cellPlace(i, j) { const si = Math.floor(i / 2), sj = Math.floor(j / 3); return this.block(si, sj)[(i - si * 2) * 3 + (j - sj * 3)]; },
  // { b: the place, b2: the nearest other place, e: 0 at the border .. 1 well inside }
  placeRaw(x, z) {
    const C = WORLD.cell, wx = x + 80 * (wNoise(x / 100, z / 100, 21) - 0.5), wz = z + 80 * (wNoise(x / 100, z / 100, 22) - 0.5);
    const i0 = Math.floor(wx / C), j0 = Math.floor(wz / C);
    let d1 = 1e9, b1 = 0, d2 = 1e9, b2 = -1; const cand = [];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const i = i0 + di, j = j0 + dj, px = (i + 0.2 + 0.6 * wHash3(i, j, 11)) * C, pz = (j + 0.2 + 0.6 * wHash3(i, j, 12)) * C;
      const d = Math.hypot(wx - px, wz - pz), b = this.cellPlace(i, j); cand.push(d, b);
      if (d < d1) { d1 = d; b1 = b; }
    }
    for (let k = 0; k < cand.length; k += 2) if (cand[k + 1] !== b1 && cand[k] < d2) { d2 = cand[k]; b2 = cand[k + 1]; }
    if (b2 < 0) return { b: b1, b2: b1, e: 1 };
    return { b: b1, b2, e: clamp((d2 - d1) / WORLD.blend, 0, 1) };
  },
  place(x, z) { return this.inCave(x, z) ? 'cave' : PLACES[this.placeRaw(x, z).b]; },
  // each place's own ground
  placeH(b, x, z) {
    if (b === PL.mountains) return 2 + 95 * Math.max(0, wFbm(x / 130, z / 130, 41, 4) - 0.4);
    if (b === PL.city) return 0.8 + 0.5 * wFbm(x / 220, z / 220, 42);
    if (b === PL.junkyard) return 1 + 3.2 * wFbm(x / 22, z / 22, 43, 2);
    if (b === PL.desert) { const n = wFbm(x / 70, z / 95, 44), r = 1 - Math.abs(2 * n - 1); return 1.4 + 6 * r * r; }
    if (b === PL.snow) return 3 + 130 * Math.max(0, wFbm(x / 140, z / 140, 45, 4) - 0.38);
    return 1.5 + 9 * wFbm(x / 45, z / 45, 46, 3);   // cave country: rocky hills
  },
  baseH(x, z) {
    const { b, b2, e } = this.placeRaw(x, z);
    let h = lerp(this.placeH(b, x, z), this.placeH(b2, x, z), 0.5 * (1 - wSmooth(e)));
    const r = Math.hypot(x, z);
    if (r < WORLD.start + WORLD.startBlend) h = lerp(1, h, wSmooth(clamp((r - WORLD.start) / WORLD.startBlend, 0, 1)));
    return h;
  },
  // ---- caves: a walk-in rock hall, at most one per cave-country chunk. In its own frame (origin: the middle of the
  // doorway, +lz out of the door) the hall is |lx| < hw from the door (lz 0) back to lz = -back, under a roof; the
  // ground round it is flattened to its floor (the shell is built, the terrain can't be carved) ----
  cave(cx, cz) {
    const key = cx * 65536 + cz; if (this.caves.has(key)) return this.caves.get(key);
    let c = null; const R = wRng(wHash(cx, cz, 404)), K = WORLD.cave;
    if (R() < K.chance) {
      const edge = K.flat + K.blend + 1, C = WORLD.chunk, mx = cx * C + edge + R() * (C - 2 * edge), mz = cz * C + edge + R() * (C - 2 * edge), ry = R() * Math.PI * 2;
      const pl = this.placeRaw(mx, mz);
      if (pl.b === PL.cave && pl.e > 0.45 && Math.hypot(mx, mz) > WORLD.startClear + K.flat + K.blend) {
        // (mx, mz): the hall's middle; the door is back/2 in front of it, along the cave's +lz
        const cs = Math.cos(ry), sn = Math.sin(ry), y = this.baseH(mx, mz), off = K.back / 2;
        c = { cx, cz, ry, cs, sn, y, mx, mz, x: mx + off * sn, z: mz + off * cs };
      }
    }
    if (this.caves.size > 8192) this.caves.clear();
    this.caves.set(key, c); return c;
  },
  caveAt(x, z) { return this.cave(Math.floor(x / WORLD.chunk), Math.floor(z / WORLD.chunk)); },
  // #167 slice 6: how deep in a cave (x, z) is: 0 at its door and anywhere out of one, 1 as far back as a mech gets
  depthAt(x, z) { const c = this.inCave(x, z); return c ? clamp(-this.local(c, x, z)[1] / (WORLD.cave.back - MECH.radius), 0, 1) : 0; },
  local(c, x, z) { const dx = x - c.x, dz = z - c.z; return [dx * c.cs - dz * c.sn, dx * c.sn + dz * c.cs]; },
  toWorld(c, lx, lz) { return [c.x + lx * c.cs + lz * c.sn, c.z - lx * c.sn + lz * c.cs]; },
  inCave(x, z, m = 0) { const c = this.caveAt(x, z); if (!c) return null; const [lx, lz] = this.local(c, x, z); return Math.abs(lx) < WORLD.cave.hw - m && lz > -WORLD.cave.back + m && lz < 0.5 ? c : null; },
  rawH(x, z) {
    const h = this.towerPad(x, z, this.baseH(x, z)), c = this.caveAt(x, z); if (!c) return this.ringH(x, z, h);   // (#208: a tower's floor; #167 slice 3: a ring's floor, and a cave chunk has none)
    const K = WORLD.cave, d = Math.hypot(x - c.mx, z - c.mz); if (d >= K.flat + K.blend) return h;
    return lerp(c.y, h, wSmooth(clamp((d - K.flat) / K.blend, 0, 1)));
  },
  // #208: chunk (cx, cz)'s city blocks, from its own seeded numbers (never the load order), in the order city() builds
  // them: each block's tower middle, width, height, colour and sign roll; pad: a tower can stand there (the place, the roll,
  // clear of the start, the chunk's cave and its ring; only what's already standing near can still put it off, in city()),
  // and y: its floor, the ground at its middle. Clear of a cave or ring means its whole flattened square (its walls and
  // the pad past them, to the square's corners) stays out of that floor's blend, so neither pulls the tower's floor off
  // level. The tower's own blend can still reach a little way onto that flat floor: it runs padBlend m past the square, so
  // along the square's diagonal it can come within about 21.7 m of a ring's middle (inside its 26 m floor) and 26.7 m of a
  // cave's (inside its 30 m). That does no harm: rawH lays the cave's or ring's floor over towerPad's ground, so the flat
  // floor wins there. (A tower's middle is at least 17 m in
  // from its chunk's edge and its square reaches at most 14 m, and a cave or ring stays in its own chunk, so only the
  // chunk's own two matter.)
  cityPlan(cx, cz) {
    const k = cx * 65536 + cz; let P = this.plans.get(k); if (P) return P;
    const C = WORLD.chunk, B = WORLD.city.block, st = WORLD.city.street, R = wRng(wHash(cx, cz, 505)), cave = this.cave(cx, cz), ring = this.ringAt(cx, cz);
    P = [];
    for (let bi = 0; bi < C / B; bi++) for (let bj = 0; bj < C / B; bj++) {
      const x = cx * C + bi * B + (B + st) / 2, z = cz * C + bj * B + (B + st) / 2, roll = R(), w = 12 + Math.floor(R() * 3) * 4, hgt = 20 + Math.floor(R() * 6) * 8, m = Math.floor(R() * 3), sign = R();
      const pl = this.placeRaw(x, z), q = (w / 2 + WORLD.inside.pad) * Math.SQRT2, K = WORLD.cave, G = WORLD.rings;
      const pad = pl.b === PL.city && pl.e >= 0.4 && roll <= 0.9 && Math.hypot(x, z) > WORLD.startClear
        && (!cave || Math.hypot(x - cave.mx, z - cave.mz) > K.flat + K.blend + q) && (!ring || Math.hypot(x - ring.x, z - ring.z) > G.flat + G.blend + q);
      P.push({ x, z, w, hgt, m, sign, pad, y: pad ? this.baseH(x, z) : 0 });
    }
    if (this.plans.size > 8192) this.plans.clear();
    this.plans.set(k, P); return P;
  },
  // #208: the ground h at (x, z) flattened to the floor of a tower spot near (its block or one round it), so the mech
  // inside stands on the floor its people stand on: flat out to WORLD.inside.pad past its walls, then blended back
  towerPad(x, z, h) {
    const I = WORLD.inside, B = WORLD.city.block, n = WORLD.chunk / B, bx = Math.floor(x / B), bz = Math.floor(z / B);
    for (let i = bx - 1; i <= bx + 1; i++) for (let j = bz - 1; j <= bz + 1; j++) {
      const ci = Math.floor(i / n), cj = Math.floor(j / n), p = this.cityPlan(ci, cj)[(i - ci * n) * n + (j - cj * n)];
      if (!p.pad) continue;
      const d = Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) - p.w / 2 - I.pad;
      if (d < I.padBlend) return d <= 0 ? p.y : lerp(p.y, h, wSmooth(d / I.padBlend));
    }
    return h;
  },
  // the vertex heights, cached; the ground exactly as the chunk's mesh draws it (the same two triangles a grid cell)
  vert(i, j) { const k = i * 1048576 + j; let v = this.vh.get(k); if (v === undefined) { if (this.vh.size > 400000) this.vh.clear(); v = this.rawH(i * 4, j * 4); this.vh.set(k, v); } return v; },
  h(x, z) {
    const gx = x / 4, gz = z / 4, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    if (fx + fz <= 1) { const a = this.vert(i, j); return a + (this.vert(i + 1, j) - a) * fx + (this.vert(i, j + 1) - a) * fz; }
    const d = this.vert(i + 1, j + 1); return d + (this.vert(i, j + 1) - d) * (1 - fx) + (this.vert(i + 1, j) - d) * (1 - fz);
  },
  // where a roaming robot heads next: somewhere near its home (the spot it came out at)
  // (#167 slice 4: never inside a tower: robots leave the people there alone)
  roamSpot(home) {
    const o = home || Game.humans[0]?.mech.pos || { x: 0, z: 0 };
    let s = null;
    for (let t = 0; t < 8; t++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * WORLD.robots.roam;
      s = { x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d };
      if (!this.inTower(s.x, s.z, -4) && !this.cpIn(s.x, s.z, 2)) return s;   // (#271: nor in a checkpoint's safe zone)
    }
    return { x: o.x, z: o.z };
  },
  // #217: robots leave the towers alone. A roaming robot's step that would take it in past a tower's walls (in through its
  // door: the walls stop it anywhere else) is undone, and it picks somewhere else to go. Chasing a player it still follows
  // them in; once it gives up it comes back out (wayOut). (#236, A1: but never a Bouncer, whatever it's doing: one hopping at
  // the door, knocked over the doorstep as it landed, was inside and stomped the player there)
  // (#244: nor a downed world Bouncer: one pushed in over the doorstep rebooted in there and stomped the player)
  // (#283: nor a downed world robot of any kind, whatever its brain was doing when it went down: player 1 driving past a
  // downed Charger, Copier clone or Knight on a doorstep pushed it in, and left it up to 0.53 m into a wall circle. A downed
  // squadmate may go in with its squad)
  keepOut(r, x0, z0) {
    const down = r.state === 'down' && !Game.squad.includes(r);
    if ((r.state !== 'glitched' && !down) || (r.ai?.mode !== 'roam' && r.type !== 'bouncer' && !down) || !this.inTower(r.pos.x, r.pos.z, 0) || this.inTower(x0, z0, 0)) return false;
    if (r.type === 'bouncer' && !down) { r.ai.door = this.inTower(r.pos.x, r.pos.z, 0); r.ai.doorT = 4; }   // (#236: offDoor)
    r.pos.x = x0; r.pos.z = z0; r.pos.y = groundH(x0, z0); r.speed = 0;
    r.ai.wp = null; if (r.swarm != null && Game.swarms[r.swarm]) Game.swarms[r.swarm].wp = null;
    return true;
  },
  // #217: a glitched robot inside a tower that has noticed a foe outside it (not in this same tower) heads out of the door
  // first, instead of its brain pushing it on the wall towards them (a Charger by the back wall with a player behind it
  // stalked there for good); once out, its brain has it again. One with its foe in the tower with it fights on as before
  leave(r) {
    if (r.state !== 'glitched') return false;
    const t = this.inTower(r.pos.x, r.pos.z, 0); if (!t) return false;
    const f = nearestFoe(r); if (!engaged(r, f) || this.inTower(f.pos.x, f.pos.z, 0) === t) return false;
    const out = this.wayOut(r.pos.x, r.pos.z, r.spec.radius);
    steer(r, out.x, out.z, 0.7);
    r.input.boost = false; r.input.attack = false; r.input.aimYaw = r.legHeading;
    return true;
  },
  // #236: a Bouncer keepOut has put back at a tower's door, its foe outside that tower: it backs straight off the doorstep,
  // turning round, until it's clear of the doorway's wall circles (4 s at most), and only then goes for its foe as before.
  // Heading for World.round's corner from there, avoid() bent it off those circles to face in at the door, and keepOut undid
  // every step: it stood on the door plane for good, its foe outside. true while it's backing off. One whose foe is in the
  // tower stays at the door, hopping there (A1)
  offDoor(r, f, dt) {
    const ai = r.ai, t = ai.door; if (!t) return false;
    ai.doorT -= dt;
    const b = (r.pos.x - t.x) * t.nx + (r.pos.z - t.z) * t.nz - t.w / 2;
    if (ai.doorT <= 0 || b < -0.5 || b > WORLD.inside.wallR + r.spec.radius + 2 || (Math.abs(f.pos.x - t.x) < t.w / 2 && Math.abs(f.pos.z - t.z) < t.w / 2)) { ai.door = null; return false; }
    const err = wrapAngle(Math.atan2(-t.nx, -t.nz) - r.legHeading);
    r.input.throttle = Math.cos(err); r.input.turn = clamp(-err * 2.5, -1, 1);
    return true;
  },
  // #217: the way out for a robot inside a tower (its chunk loaded round it, a chase that ended in there, a hop that came
  // down in there): first to the middle of the doorway from inside, then out through it into the street; null if it's not
  // in one. (Heading straight for somewhere outside, it would only push on a wall.) Lined up against this tower's own
  // doorway (#208: t.doorW, 9.8 m on a 12 m tower), so it never heads out pressed against a corner wall circle
  wayOut(x, z, rad = 2) {
    const t = this.inTower(x, z, 0); if (!t) return null;
    const half = t.w / 2, a = (x - t.x) * -t.nz + (z - t.z) * t.nx, b = (x - t.x) * t.nx + (z - t.z) * t.nz;
    const lined = Math.abs(a) < Math.max(0.5, (t.doorW ?? this.doorW(t.w)) / 2 - rad - 0.5) && b > half - 4;
    const ob = lined ? half + 6 : half - 2.5;
    return { x: t.x + t.nx * ob, z: t.z + t.nz * ob };
  },
  // #262: is a body of radius rad at (x, z) in front of tower t's door (or in its doorway), lined up to go straight in
  doorLined(x, z, t, rad = 2) {
    const a = (x - t.x) * -t.nz + (z - t.z) * t.nx, b = (x - t.x) * t.nx + (z - t.z) * t.nz;
    return Math.abs(a) < Math.max(0.5, (t.doorW ?? this.doorW(t.w)) / 2 - rad - 0.5) && b > t.w / 2 - rad - 1;
  },
  // #262: the way in for a squadmate whose leader is in tower t: null once it's in there past the doorway (straight for its
  // slot). Lined up with the door (or in the tower by a wall), straight in through the doorway to a spot just past it;
  // otherwise to a spot out in front of the door, by World.round's corners when the tower is in the way. (wayOut's twin)
  wayIn(x, z, t, rad = 2) {
    const half = t.w / 2, a = (x - t.x) * -t.nz + (z - t.z) * t.nx, b = (x - t.x) * t.nx + (z - t.z) * t.nz;
    const lim = Math.max(0.5, (t.doorW ?? this.doorW(t.w)) / 2 - rad - 0.5), at = (A, B) => ({ x: t.x - t.nz * A + t.nx * B, z: t.z + t.nx * A + t.nz * B });
    const inside = Math.abs(a) < half && Math.abs(b) < half;
    if (inside && b < half - rad - 1) return null;
    if (inside || this.doorLined(x, z, t, rad)) return at(clamp(a, -lim, lim), half - rad - 3);
    const out = at(0, half + rad + 4);
    return this.round({ pos: { x, z }, spec: { radius: rad } }, { pos: out }) || out;
  },
  // #262 (#284's review): is another of its squadmates qs (in the same leader's tower t's doorway, just past it or just in
  // front of it) further in through t's door than squadmate r is outside it: then r gives it the door
  doorAhead(r, t, qs) {
    const half = t.w / 2, dw = t.doorW ?? this.doorW(t.w), b = (x, z) => (x - t.x) * t.nx + (z - t.z) * t.nz, a = (x, z) => (x - t.x) * -t.nz + (z - t.z) * t.nx;
    const mine = b(r.pos.x, r.pos.z);
    return qs.some((q) => { const qa = a(q.pos.x, q.pos.z), qb = b(q.pos.x, q.pos.z), rad = q.spec.radius;
      return Math.abs(qa) < dw / 2 + 1 && qb > half - rad - 4 && qb < half + rad + 3 && qb < mine; });
  },
  // #262 (#284's review): where a squadmate of radius rad in squad slot `slot` waits out in front of tower t's door while
  // another has it: off to one side of the doorway's lane (side: -1 or 1 along the door; slot 2 further out than 0 and 1),
  // so a mate inside can still come out; or, if a tower is in the way there, the other side or straight out
  doorWait(t, slot, rad = 2, side = 1) {
    const half = t.w / 2, s = (t.doorW ?? this.doorW(t.w)) / 2 + rad + 1.5;
    const at = (A, B) => ({ x: t.x - t.nz * A + t.nx * B, z: t.z + t.nx * A + t.nz * B });
    const A = side * s, B = slot % 3 === 2 ? half + 2 * rad + 6 : half + rad + 2;
    for (const p of [at(A, B), at(-A, B), at(0, half + rad + 6)]) if (!this.inTower(p.x, p.z, -rad - 1)) return p;
    return at(0, half + rad + 6);
  },
  // #305: a hop keeps off the towers' wall circles on its way, not only out of the towers (hopStop). A hop runs in a straight
  // line on the ground from where it took off to where it comes down, and the walls stand far higher than any hop, but
  // hopStop only stopped a way that went into a tower's square: a wild hop (the 15% misbounce, off in any direction) from a
  // doorstep along the door face, outside the square but closer to it than a wall circle and the body's radius, went
  // through the doorway's corner and the front wall up to 2.3 m into their circles (a live Bouncer on a doorstep, #259's
  // check). For a hop from (x0, z0) to `to` by a body of radius rad: the spot 0.05 m back along its way from the first wall
  // circle it goes into, or null when its way is clear. A circle it already overlaps at
  // take-off holds it only if the hop heads further into it. (Only hop() and bouncerFly use it: the brain's choice of
  // whether to hop still goes by hopStop)
  hopWalls(x0, z0, to, rad = 2) {
    const dx = to.x - x0, dz = to.z - z0, a = dx * dx + dz * dz;
    let tu = Infinity;
    if (a > 1e-9) for (const o of obstacles) {
      if (!o.wall) continue;
      const m = o.r + rad - 0.005;   // (a hop grazing it, as one walking beside a wall is left by offWalls, goes on)
      if (Math.min(x0, to.x) > o.x + m || Math.max(x0, to.x) < o.x - m || Math.min(z0, to.z) > o.z + m || Math.max(z0, to.z) < o.z - m) continue;
      const fx = x0 - o.x, fz = z0 - o.z, b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - m * m;
      if (c <= 0) { if (b < 0) tu = 0; continue; }   // (overlapping it at take-off: held only when heading further in)
      const disc = b * b - 4 * a * c; if (disc < 0) continue;
      const u = (-b - Math.sqrt(disc)) / (2 * a); if (u >= 0 && u <= 1) tu = Math.min(tu, Math.max(0, u - 0.05 / Math.sqrt(a)));
    }
    return tu === Infinity ? null : { x: x0 + dx * tu, z: z0 + dz * tu };
  },
  // where along (x0, z0) -> (x1, z1) (0 to 1) it first comes within H of (cx, cz) on both axes, or null
  segHit(x0, z0, x1, z1, cx, cz, H) {
    let lo = 0, hi = 1;
    for (const [p, d, c] of [[x0, x1 - x0, cx], [z0, z1 - z0, cz]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p - c) >= H) return null; continue; }
      let u0 = (c - H - p) / d, u1 = (c + H - p) / d; if (u0 > u1) [u0, u1] = [u1, u0];
      lo = Math.max(lo, u0); hi = Math.min(hi, u1); if (lo > hi) return null;
    }
    return lo;
  },
  // #236 (Daniel's pick A): a hop keeps out of the towers. Hops had no wall checks: a stomp's spring off player 1's head
  // behind a tower carried a Bouncer over the back wall and down inside. For a hop from (x0, z0) to (x1, z1) by a body of
  // radius rad: when its way goes into a loaded tower it didn't start in, the spot it comes down instead, stopped at that
  // tower's wall (the first one on its way), clear of its wall circles; null when its way is clear. A hop that starts in
  // a tower (one that followed a player in) is left alone in there
  hopStop(x0, z0, x1, z1, rad = 2) {
    const wr = WORLD.inside.wallR, home = this.inTower(x0, z0, 0);
    let tu = Infinity;
    for (const ch of this.chunks.values()) for (const t of ch.towers) {
      if (t === home || this.segHit(x0, z0, x1, z1, t.x, t.z, t.w / 2) == null) continue;   // (not into this one)
      const u = this.segHit(x0, z0, x1, z1, t.x, t.z, t.w / 2 + wr + rad + 0.3); if (u < tu) tu = u;
    }
    return tu === Infinity ? null : { x: x0 + (x1 - x0) * tu, z: z0 + (z1 - z0) * tu };
  },
  // #231: the way round a tower for a robot outside it chasing a foe who isn't in it: when the straight line to the foe
  // crosses a loaded tower (its walls, their wall circles and the robot's body), a corner of that tower just past its wall
  // circles, on the shortest way round (corner to corner) of the ones it can head straight for; null when the way is clear (or it's in a tower:
  // wayOut). A Bouncer heading straight for a player behind a 12 m tower went in at its door, came back out (leave) and in
  // again, 19 times a minute, and never got round. One whose foe is in the tower still follows them in (#217)
  round(r, f) {
    if (!f) return null;
    const x = r.pos.x, z = r.pos.z, fx = f.pos.x, fz = f.pos.z, rad = r.spec?.radius ?? 2, wr = WORLD.inside.wallR;
    if (this.inTower(x, z, 0)) return null;
    const hit = this.segHit;
    let t = null, tu = Infinity;
    for (const ch of this.chunks.values()) for (const q of ch.towers) {
      if (Math.abs(q.x - fx) < q.w / 2 && Math.abs(q.z - fz) < q.w / 2) continue;   // (its foe in there: in after them)
      const u = hit(x, z, fx, fz, q.x, q.z, q.w / 2 + wr + rad + 0.3); if (u != null && u < tu) { tu = u; t = q; }
    }
    if (!t) return null;
    const half = t.w / 2 + wr, E = half + rad + 1.5, Hb = t.w / 2 + wr + rad + 0.3;
    // the corners in order round the tower (each one's neighbours are the ones before and after it), and from each the
    // shortest way on to the foe: straight there when that leg is clear of the tower, otherwise along a side to the next
    // corner and on from there. (Scoring a corner by its straight line to the foe, through the tower when the foe stood
    // close behind it, kept a Bouncer circling a front corner for a minute: #238's review)
    const P = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => ({ x: t.x + sx * E, z: t.z + sz * E }));
    const ok = P.map((p) => !this.inTower(p.x, p.z, -rad));
    const toF = P.map((p, i) => ok[i] && hit(p.x, p.z, fx, fz, t.x, t.z, Hb) == null ? Math.hypot(fx - p.x, fz - p.z) : Infinity);
    const nxt = P.map(() => -1);
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 4; i++) if (ok[i]) for (const j of [(i + 1) % 4, (i + 3) % 4]) {
      if (!ok[j]) continue;
      const d = Math.hypot(P[j].x - P[i].x, P[j].z - P[i].z) + toF[j]; if (d < toF[i]) { toF[i] = d; nxt[i] = j; }
    }
    // what it can head straight for from here: the square its walls fill, less as far as it is in among the wall circles
    // (stood in the door's mouth); then the shortest way on from the corner
    const out = Math.max(Math.abs(x - t.x), Math.abs(z - t.z)) - half, Hs = half + Math.min(rad + 0.3, out - 0.05);
    let best = -1, bd = Infinity, any = -1, ad = Infinity;
    for (let i = 0; i < 4; i++) {
      if (!ok[i] || toF[i] === Infinity) continue;
      const d = Math.hypot(P[i].x - x, P[i].z - z) + toF[i];
      if (d < ad) { ad = d; any = i; }
      if (hit(x, z, P[i].x, P[i].z, t.x, t.z, Hs) == null && d < bd) { bd = d; best = i; }
    }
    let i = best >= 0 ? best : any;
    if (i < 0) return null;
    // already at that corner: on to where its way goes next (the next corner, or null: straight for the foe as before),
    // not round and round the corner
    if (Math.hypot(P[i].x - x, P[i].z - z) < 2.5) { if (nxt[i] < 0) return null; i = nxt[i]; }
    return { x: P[i].x, z: P[i].z };
  },

  // ---- going in: the meadow is put away (its ground, grass, props, kits and hidden parts), the fog drawn in, and the
  // chunks round the start loaded at once ----
  enter() {
    if (Game.world) return;
    Game.world = true;
    for (const o of [Meadow.ground, Meadow.grass, Meadow.flowers, ...(Meadow.pebbles || [])]) if (o) scene.remove(o);
    for (const p of Props.list) { scene.remove(p.root); if (p.debris) scene.remove(p.debris); }
    Props.list.length = 0; obstacles.length = 0;
    for (const k of Kits.list) scene.remove(k.g); Kits.list.length = 0;
    this.lvl = 0; this.copied.clear();   // (#194: the Copier's levels: this run's)
    this.cpReached.clear(); for (const h of Game.humans) h.checkpoint = null;   // (#255: the checkpoints: this run's)
    for (const q of Hidden.list) scene.remove(q.g); Hidden.list.length = 0;
    scene.fog.near = WORLD.fog[0]; scene.fog.far = WORLD.fog[1];
    this.darkMake();   // #167 slice 6
    this.update(true);
    for (const m of Game.mechs) m.pos.y = groundH(m.pos.x, m.pos.z);
    for (const r of Game.robots) r.pos.y = groundH(r.pos.x, r.pos.z) + (r.lift || 0);
  },
  // ---- chunks ----
  key: (cx, cz) => cx + ',' + cz,
  // the chunks wanted (within WORLD.load of a player), loading the nearest first: all at once (now) or one a tick
  update(now = false) {
    const C = WORLD.chunk, at = Game.humans.map((h) => [Math.floor(h.mech.pos.x / C), Math.floor(h.mech.pos.z / C)]);
    if (!at.length) return;
    const want = [];
    for (const [ax, az] of at) for (let dx = -WORLD.load; dx <= WORLD.load; dx++) for (let dz = -WORLD.load; dz <= WORLD.load; dz++) {
      const cx = ax + dx, cz = az + dz; if (!this.chunks.has(this.key(cx, cz))) want.push([cx, cz, dx * dx + dz * dz]);
    }
    want.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz] of now ? want : want.slice(0, 1)) if (!this.chunks.has(this.key(cx, cz))) this.load(cx, cz);
    for (const [k, ch] of this.chunks) if (at.every(([ax, az]) => Math.max(Math.abs(ch.cx - ax), Math.abs(ch.cz - az)) > WORLD.keep)) this.unload(k);
  },
  load(cx, cz) {
    const ch = { cx, cz, key: this.key(cx, cz), group: new THREE.Group(), props: [], obs: [], parts: [], kits: [], towers: [], caves: [] };
    this.chunks.set(ch.key, ch);
    ch.ground = this.groundMesh(cx, cz); ch.group.add(ch.ground);
    this.fill(ch);
    this.ringFor(ch);   // #167 slice 3: its boxing ring and champion, if it has one (after the parts: their placing is as before)
    this.summitFor(ch);   // #167 slice 5: its summit flag, if its top is one (nothing else moves: it's on no random numbers)
    this.cpFor(ch);   // #255: its checkpoint post, if it has one (last: nothing else moves, and before the props smashed go)
    this.dropBroken(ch);   // #198: the props smashed (this session, or saved) go now the chunk is built, so nothing else moves
    if (this.savedOf('gone').has(ch.key + ':r')) this.gone.add(ch.key + ':r');   // #198: its robot, beaten and saved
    scene.add(ch.group);
    this.robotsFor(ch);
    this.dropDoorsteps(ch);   // #296 (Daniel's pick C): no prop by a doorway (after everything else, its robot too, so nothing else moves)
    return ch;
  },
  unload(k) {
    const ch = this.chunks.get(k); if (!ch) return;
    this.ringGone(ch);   // #167 slice 3
    if (ch.summit) { ch.summit.mark.material.dispose(); this.summits.delete(ch.summit.s.key); }   // #167 slice 5
    if (ch.cp) { ch.cp.mark.material.dispose(); this.cps.delete(ch.cp.key); }   // #255
    for (const p of ch.props) {
      if (p.broken) this.broken.add(p.wkey);
      for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
      const i = Props.list.indexOf(p); if (i >= 0) Props.list.splice(i, 1);
      scene.remove(p.root); if (p.debris) scene.remove(p.debris);
    }
    for (const o of ch.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
    for (const q of ch.parts) {
      if (q.found) this.taken.add(q.wkey);
      scene.remove(q.g); q.mark.material.dispose();
      const i = Hidden.list.indexOf(q); if (i >= 0) Hidden.list.splice(i, 1);
    }
    for (const k of ch.kits) {   // #191: its kits go (one picked up is gone already); they come again when it loads again
      const i = Kits.list.indexOf(k); if (i >= 0) Kits.list.splice(i, 1);
      scene.remove(k.g); k.mark.material.dispose();
    }
    for (const k of ch.drops || []) {   // #206: kits its robots dropped go too, for good
      const i = Kits.list.indexOf(k); if (i >= 0) Kits.list.splice(i, 1);
      scene.remove(k.g); k.mark.material.dispose();
    }
    scene.remove(ch.group); ch.ground.geometry.dispose();
    this.ghosts = this.ghosts.filter((g) => g.ch !== ch);
    this.chunks.delete(k);
  },
  // the ground: a vertex-coloured grid (each place its own colours; the city's streets)
  groundMesh(cx, cz) {
    const C = WORLD.chunk, S = WORLD.seg, n = S + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx = [];
    const c1 = new THREE.Color(), c2 = new THREE.Color(), i0 = cx * S, j0 = cz * S;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const i = i0 + a, j = j0 + b, x = i * 4, z = j * 4, y = this.vert(i, j), v = (a * n + b) * 3;
      pos[v] = x - cx * C; pos[v + 1] = y; pos[v + 2] = z - cz * C;
      const P = this.placeRaw(x, z);
      this.tint(P.b, x, y, z, c1); this.tint(P.b2, x, y, z, c2); c1.lerp(c2, 0.5 * (1 - wSmooth(P.e)));
      if (Math.hypot(x, z) < WORLD.start + WORLD.startBlend) c1.lerp(c2.set('#9a9a86'), 0.5 * (1 - wSmooth(clamp((Math.hypot(x, z) - WORLD.start) / WORLD.startBlend, 0, 1))));
      col[v] = c1.r; col[v + 1] = c1.g; col[v + 2] = c1.b;
    }
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
      // the same triangles World.h reads: (i, j) (i+1, j) (i, j+1) and (i+1, j+1) (i, j+1) (i+1, j)
      const p00 = a * n + b, p10 = (a + 1) * n + b, p01 = a * n + b + 1, p11 = (a + 1) * n + b + 1;
      idx.push(p00, p01, p10, p11, p10, p01);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mats().ground); m.position.set(cx * C, 0, cz * C); m.receiveShadow = true;
    return m;
  },
  tint(b, x, y, z, c) {
    const n = wNoise(x / 9, z / 9, 61);
    if (b === PL.mountains) { c.set('#5f9a3e').lerp(W_COL.dirt, clamp((y - 6) / 14, 0, 1)).lerp(W_COL.rock, clamp((y - 16) / 14, 0, 1)); }
    else if (b === PL.city) {
      const B = WORLD.city.block, st = WORLD.city.street, mx = ((x % B) + B) % B, mz = ((z % B) + B) % B;
      if (mx < st || mz < st) c.set((mx > st / 2 - 1 && mx < st / 2 + 1) || (mz > st / 2 - 1 && mz < st / 2 + 1) ? '#c9b24a' : '#4a4d55');   // a street (a yellow line down its middle)
      else c.set('#9a9890');                                                                                                            // a pavement
      return;
    } else if (b === PL.junkyard) c.set('#7d5a3c').lerp(W_COL.rust, n * 0.7);
    else if (b === PL.desert) c.set('#e3c47e').lerp(W_COL.sandDark, n * 0.45);
    else if (b === PL.snow) { c.set('#7d8a92').lerp(W_COL.snow, clamp((y - 6) / 10, 0, 1)); }
    else c.set('#5a5560').lerp(W_COL.cave, n * 0.6);
    c.offsetHSL(0, 0, (n - 0.5) * 0.06);
  },
  // shared materials and geometries (built once: a chunk's props reuse them, so loading and unloading leaks nothing)
  mats() {
    if (this.M) return this.M;
    const winTex = (wall, lit, dark) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
      x.fillStyle = wall; x.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j * 3) % 4 === 1 ? dark : lit; x.fillRect(4 + i * 32, 6 + j * 32, 22, 20); }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const tower = (wall, lit, dark) => { const t = winTex(wall, lit, dark); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.5, metalness: 0.3 }); };
    const towers = [tower('#5d6878', '#bfe6ff', '#26354a'), tower('#8a7f72', '#ffe2a0', '#3a3530'), tower('#3d4656', '#7fd8ff', '#1c2433')];
    const ghost = (m) => { const g = m.clone(); g.transparent = true; g.opacity = 0.28; g.depthWrite = false; return g; };
    const rockM = mat('#6a6470', { roughness: 0.95, metalness: 0, flatShading: true });
    this.M = { ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), towers, towerGhosts: towers.map(ghost), caveRock: rockM, caveGhost: ghost(rockM) };
    const rock = (k) => { const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const f = 0.78 + 0.35 * Math.abs(Math.sin(p.getX(i) * 3.1 + p.getY(i) * 5.3 + p.getZ(i) * 2.7 + k)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.7, p.getZ(i) * f); }
      g.computeVertexNormals(); return g; };
    this.G = { box: new THREE.BoxGeometry(1, 1, 1), rocks: [rock(1.3), rock(4.1), rock(7.7)],
      stump: new THREE.CylinderGeometry(0.544, 0.6, 1, 7), trunk: new THREE.CylinderGeometry(0.3, 0.5, 1, 7), cone: new THREE.ConeGeometry(1, 1, 8),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 8), ball: new THREE.IcosahedronGeometry(1, 1), tyre: new THREE.TorusGeometry(0.8, 0.32, 6, 12), towers: new Map() };
    for (const g of [this.G.box, ...this.G.rocks, this.G.stump, this.G.trunk, this.G.cone, this.G.cyl, this.G.ball, this.G.tyre]) g.userData.shared = true;
    return this.M;
  },
  // a tower's box, its windows one to every 4 m (a size is built once and shared)
  towerGeo(w, hgt) {
    const k = w + 'x' + hgt; let g = this.G.towers.get(k);
    if (!g) {
      g = new THREE.BoxGeometry(w, hgt, w); const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const face = Math.floor(i / 4); if (face === 2 || face === 3) uv.setXY(i, 0.02, 0.02); else uv.setXY(i, uv.getX(i) * w / 8, uv.getY(i) * hgt / 8); }
      g.translate(0, hgt / 2, 0); this.G.towers.set(k, g);
    }
    return g;
  },
  mesh(geo, m, x, y, z, sx, sy, sz, parent) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy ?? sx, sz ?? sx); o.castShadow = true; parent.add(o); return o; },

  // ---- what stands in a chunk: the props by place, the city's towers, a cave, then the parts on the ground ----
  fill(ch) {
    this.mats();
    const C = WORLD.chunk, R = wRng(wHash(ch.cx, ch.cz, 101)), x0 = ch.cx * C, z0 = ch.cz * C;
    const cave = this.cave(ch.cx, ch.cz), ring = this.ringAt(ch.cx, ch.cz);   // (#167 slice 3: nothing stands on a ring's floor)
    if (cave) this.addCave(ch, cave);
    const clear = (x, z, r) => Math.hypot(x, z) > WORLD.startClear && (!cave || Math.hypot(x - cave.mx, z - cave.mz) > WORLD.cave.flat + 2 + r)
      && (!ring || Math.hypot(x - ring.x, z - ring.z) > WORLD.rings.flat + r)
      && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 1.5) && !this.inTower(x, z, -(r + 1.5));   // (#167 slice 4: nor in a tower)
    this.city(ch, clear);
    for (let k = 0; k < 26; k++) {
      const x = x0 + R() * C, z = z0 + R() * C, pick = R(), s = 0.8 + R() * 0.7, wkey = ch.key + ':' + k;
      const P = this.placeRaw(x, z); if (P.e < 0.15 && R() < 0.5) continue;
      const b = P.b;
      if (b === PL.city) { if (pick < 0.12 && clear(x, z, 2)) this.addRock(ch, wkey, x, z, 0.6 + s * 0.4, '#8e8b84'); continue; }
      if (b === PL.mountains) { if (pick < 0.5 && clear(x, z, 2)) this.addPine(ch, wkey, x, z, s, false); else if (pick < 0.7 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.3, '#8a8f99'); }
      else if (b === PL.snow) { if (pick < 0.45 && clear(x, z, 2)) this.addPine(ch, wkey, x, z, s, true); else if (pick < 0.65 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.3, '#c9d3dc'); }
      else if (b === PL.junkyard) { if (pick < 0.55 && clear(x, z, 3)) this.addJunk(ch, wkey, x, z, s, R); else if (pick < 0.7 && clear(x, z, 2)) this.addRock(ch, wkey, x, z, 0.8 + s, '#8a5a3a'); }
      else if (b === PL.desert) { if (pick < 0.3 && clear(x, z, 2)) this.addCactus(ch, wkey, x, z, s, R); else if (pick < 0.42 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.2, '#c98d5a'); }
      else if (pick < 0.4 && clear(x, z, 3)) this.addRock(ch, wkey, x, z, 1 + s * 1.5, '#6c6672');
    }
    // parts on the ground: one a chunk (two in a junkyard), each at a seeded spot a mech can stand on, never twice.
    // #197: and more of them farther out, some of them rarer (World.partsAt). The kind is still drawn from RP for every part
    // (so every spot is where it was); a rare one swaps it for a rare kind on its own roll (RR)
    const RP = wRng(wHash(ch.cx, ch.cz, 202)), PA = this.partsAt(ch.cx, ch.cz), RR = wRng(wHash(ch.cx, ch.cz, 203)), F = WORLD.partsFar;
    const n = PA.n;
    ch.partSpots = [];   // #205: every part's seeded spot, picked up or not (the kits keep clear of these, so they never move)
    for (let k = 0; k < n; k++) {
      const wkey = ch.key + ':p' + k, rare = RR() < PA.chance, rarePick = RR();
      const part = rare ? F.kinds[Math.floor(rarePick * F.kinds.length)] : HIDDEN.kinds[Math.floor(RP() * HIDDEN.kinds.length)];
      if (rare) RP();   // (the common kind's draw, unused: the spots after it stay where they were)
      let at = null;
      for (let t = 0; t < 12 && !at; t++) { const x = x0 + 6 + RP() * (C - 12), z = z0 + 6 + RP() * (C - 12); if (Math.hypot(x, z) > 20 && !this.inCave(x, z, -2) && !this.inTower(x, z, -2) && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 0.5)) at = [x, z]; }   // (#167 slice 4: not in a tower)
      if (at) ch.partSpots.push(at);
      if (!at || this.isTaken(wkey)) continue;
      const q = Hidden.add(at[0], at[1], part); q.wkey = wkey; ch.parts.push(q);
    }
    this.kitsFor(ch);   // #191: its repair kits (after the parts, on their own random numbers: the parts' placing is as before)
  },
  // #197: the parts on the ground in chunk (cx, cz), by the level at its middle: { level, base (one; two in a junkyard),
  // extra (one every WORLD.partsFar.every levels past 1, at most most), n (base + extra), chance (each part's chance of being
  // a rarer one: 0 before rareFrom, then rare × (level − rareFrom + 1), at most rareMax) }
  partsAt(cx, cz) {
    const F = WORLD.partsFar, C = WORLD.chunk, level = this.level((cx + 0.5) * C, (cz + 0.5) * C);
    const base = this.placeRaw((cx + 0.5) * C, (cz + 0.5) * C).b === PL.junkyard ? WORLD.parts.junkyard : WORLD.parts.n;
    const extra = Math.min(F.most, Math.floor((level - 1) / F.every));
    const chance = level < F.rareFrom ? 0 : Math.min(F.rareMax, F.rare * (level - F.rareFrom + 1));
    return { level, base, extra, n: base + extra, chance };
  },
  // #191: how many repair kits chunk (cx, cz) has: WORLD.kits.n, and one more under the chance at the level of its middle.
  // Its own seeded roll (never the load order): { n, level, chance }
  kitsAt(cx, cz) {
    const K = WORLD.kits, C = WORLD.chunk, level = this.level((cx + 0.5) * C, (cz + 0.5) * C);
    const chance = Math.min(K.max, K.more * (level - 1)), R = wRng(wHash(cx, cz, 909));
    return { n: K.n + (R() < chance ? 1 : 0), level, chance };
  },
  // #191: what a world kit at (x, z) mends: HEAL.kit grown with the level there, as robot toughness grows
  kitMend(x, z) { return Math.round(HEAL.kit * this.tough(this.level(x, z))); },
  // #191: the chunk's kits, each at a seeded spot a mech can stand on (as a part's, off a ring's floor and away from the parts).
  // #205: away from the parts' spots, a part picked up or not, so a kit is at the same spot whether its chunk's part is taken
  kitsFor(ch) {
    const C = WORLD.chunk, x0 = ch.cx * C, z0 = ch.cz * C, R = wRng(wHash(ch.cx, ch.cz, 910)), ring = this.ringAt(ch.cx, ch.cz);
    const ok = (x, z) => Math.hypot(x, z) > 20 && !this.inCave(x, z, -2) && !this.inTower(x, z, -2) && (!ring || Math.hypot(x - ring.x, z - ring.z) > WORLD.rings.flat)
      && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 1.5)
      && ch.partSpots.every(([px, pz]) => Math.hypot(px - x, pz - z) > 8) && ch.kits.every((k) => Math.hypot(k.x - x, k.z - z) > 20);
    const { n } = this.kitsAt(ch.cx, ch.cz);
    for (let i = 0; i < n; i++) {
      let at = null;
      for (let t = 0; t < WORLD.kits.tries && !at; t++) { const x = x0 + 6 + R() * (C - 12), z = z0 + 6 + R() * (C - 12); if (ok(x, z)) at = [x, z]; }
      // (none found: the chunk scanned on a 6 m grid from a seeded corner, so a crowded chunk still gets its kit)
      const o = Math.floor(R() * 16);
      for (let j = 0; j < 256 && !at; j++) { const g = (j + o) % 256, x = x0 + 3 + (g % 16) * 6, z = z0 + 3 + Math.floor(g / 16) * 6; if (ok(x, z)) at = [x, z]; }
      if (!at) continue;
      const k = Kits.add(at[0], at[1], 'world'); k.wkey = ch.key + ':k' + i; k.level = this.level(at[0], at[1]); k.mend = this.kitMend(at[0], at[1]);
      ch.kits.push(k);
    }
  },
  addPine(ch, wkey, x, z, s, snowy) {
    const G = this.G, t = new THREE.Group(); t.position.set(x, this.h(x, z) - 0.2, z);
    const bark = mat('#6a4528', { roughness: 0.9, metalness: 0 });
    this.mesh(G.stump, bark, 0, 0.5 * s, 0, s, s, s, t);
    const top = new THREE.Group(); top.position.y = s; t.add(top);
    this.mesh(G.trunk, bark, 0, 1.5 * s, 0, s, 3 * s, s, top);
    const greens = snowy ? ['#2c5a3a', '#e8f2f8', '#f4fbff'] : ['#2c6e34', '#35803c', '#41923f'];
    for (let k = 0; k < 3; k++) this.mesh(G.cone, mat(greens[k], { roughness: 0.85, metalness: 0, flatShading: true }), 0, (2.2 + k * 1.6) * s, 0, (2.6 - k * 0.7) * s, 3 * s, (2.6 - k * 0.7) * s, top);
    ch.group.add(t);
    const p = Props.add('tree', x, z, [{ x, z, r: 0.8 * s, h: 5 }], { root: t, top, s }); p.wkey = wkey; ch.props.push(p);
  },
  addCactus(ch, wkey, x, z, s, R) {
    const G = this.G, t = new THREE.Group(); t.position.set(x, this.h(x, z) - 0.2, z);
    const green = mat('#3f8f4a', { roughness: 0.8, metalness: 0, flatShading: true });
    this.mesh(G.cyl, green, 0, 0.5 * s, 0, 0.55 * s, s, 0.55 * s, t);
    const top = new THREE.Group(); top.position.y = s; t.add(top);
    this.mesh(G.cyl, green, 0, 1.6 * s, 0, 0.5 * s, 3.2 * s, 0.5 * s, top);
    this.mesh(G.ball, green, 0, 3.2 * s, 0, 0.5 * s, 0.5 * s, 0.5 * s, top);
    for (const side of [-1, 1]) if (R() < 0.8) {
      const y = (1.2 + R() * 1.2) * s;
      this.mesh(G.cyl, green, side * 0.8 * s, y, 0, 0.32 * s, 0.32 * s, 0.32 * s, top).rotation.z = Math.PI / 2;
      this.mesh(G.cyl, green, side * 1.05 * s, y + 0.6 * s, 0, 0.3 * s, 1.3 * s, 0.3 * s, top);
    }
    ch.group.add(t);
    const p = Props.add('tree', x, z, [{ x, z, r: 0.7 * s, h: 4 }], { root: t, top, s }); p.wkey = wkey; ch.props.push(p);
  },
  addRock(ch, wkey, x, z, s, col) {
    const r = new THREE.Mesh(this.G.rocks[Math.floor(wHash3(Math.round(x), Math.round(z), 5) * 3)], mat(col, { roughness: 0.95, metalness: 0, flatShading: true }));
    r.scale.setScalar(s); r.rotation.y = wHash3(Math.round(x), Math.round(z), 6) * 6; r.position.set(x, this.h(x, z) + s * 0.25, z); r.castShadow = r.receiveShadow = true;
    ch.group.add(r);
    const p = Props.add('rock', x, z, [{ x, z, r: s * 0.95, h: s * 1.1 }], { root: r, s, col }); p.wkey = wkey; ch.props.push(p);
  },
  // a junk pile: scrap boxes and a tyre or two in a heap (it crumbles to rust-coloured rubble, as a rock does)
  addJunk(ch, wkey, x, z, s, R) {
    const G = this.G, g = new THREE.Group(); g.position.set(x, this.h(x, z), z);
    const cols = ['#8a5a3a', '#6f7a84', '#a8673a', '#5a6470', '#b8a04a'];
    for (let k = 0; k < 5; k++) {
      const b = this.mesh(G.box, mat(cols[k], { roughness: 0.8, metalness: 0.5 }), (R() - 0.5) * 2.4 * s, (0.4 + k * 0.35) * s, (R() - 0.5) * 2.4 * s, (0.8 + R() * 1.2) * s, (0.5 + R() * 0.7) * s, (0.8 + R()) * s, g);
      b.rotation.set((R() - 0.5) * 0.6, R() * 3, (R() - 0.5) * 0.6);
    }
    for (let k = 0; k < 2; k++) { const t = this.mesh(G.tyre, mat('#22252b', { roughness: 0.9, metalness: 0 }), (R() - 0.5) * 3 * s, 0.35 * s, (R() - 0.5) * 3 * s, s, s, s, g); t.rotation.x = Math.PI / 2 + (R() - 0.5) * 0.5; }
    ch.group.add(g);
    const p = Props.add('rock', x, z, [{ x, z, r: 1.7 * s, h: 2.2 * s }], { root: g, s: 1.6 * s, col: '#8a5a3a' }); p.wkey = wkey; ch.props.push(p);
  },
  // the city: a tower in each block, tall with lots of windows, signs or screens on poles on the roofs, and an antenna
  // on the chunk's tallest tower. A tower can't be smashed. #167 slice 4: its walls block (kind 'rock') but its doorway
  // doesn't: a mech drives in, to the people inside (towerInside)
  city(ch, clear) {
    const B = WORLD.city.block, M = this.M, G = this.G;
    const built = [];
    for (const { x: cx, z: cz, w, hgt, m, sign, pad } of this.cityPlan(ch.cx, ch.cz)) {   // (#208: the seeded spots; the ground under each flattened)
      if (!pad || !clear(cx, cz, w * 0.75)) continue;
      const y = Math.min(this.h(cx - w / 2, cz - w / 2), this.h(cx + w / 2, cz - w / 2), this.h(cx - w / 2, cz + w / 2), this.h(cx + w / 2, cz + w / 2)) - 2;
      const t = new THREE.Mesh(this.towerGeo(w, hgt + 2), M.towers[m]); t.position.set(cx, y, cz); t.castShadow = t.receiveShadow = true; ch.group.add(t);
      const top = y + hgt + 2, tw = { ch, mesh: t, m, x: cx, z: cz, r: w * 0.72, top, extra: [] };
      // a sign or a screen on poles on the roof
      if (sign < 0.75) {
        const hex = ['#ff3d6e', '#3ff0ff', '#ffd21f', '#7cff6b'][Math.floor(sign * 16) % 4], pole = mat('#3a3f4a', { roughness: 0.6, metalness: 0.6 });
        const sw = w * 0.7, ph = 3;
        for (const s of [-1, 1]) this.mesh(G.cyl, pole, cx + s * sw * 0.4, top + ph / 2, cz, 0.18, ph, 0.18, ch.group);
        tw.extra.push(this.mesh(G.box, mat('#1a1d26', { roughness: 0.5 }), cx, top + ph + 1.4, cz, sw, 2.8, 0.4, ch.group));
        tw.extra.push(this.mesh(G.box, glowMat(hex, 1.6), cx, top + ph + 1.4, cz + 0.22, sw * 0.9, 2.3, 0.05, ch.group));
      }
      tw.w = w; tw.hgt = hgt;
      this.towerInside(ch, tw, Math.floor(cx / B), Math.floor(cz / B));   // #167 slice 4: its walls, door, inside and people
      ch.towers.push(tw); built.push(tw);
    }
    // the antenna on the tallest
    const tall = built.reduce((a, t) => (!a || t.top > a.top ? t : a), null);
    if (tall) {
      const steel = mat('#c8ccd4', { roughness: 0.4, metalness: 0.8 });
      this.mesh(G.cyl, steel, tall.x + 2, tall.top + 6, tall.z - 2, 0.22, 12, 0.22, ch.group);
      this.mesh(G.cyl, steel, tall.x + 2, tall.top + 3, tall.z - 2, 0.9, 0.25, 0.9, ch.group);
      this.mesh(G.ball, glowMat('#ff2a2a', 3), tall.x + 2, tall.top + 12.3, tall.z - 2, 0.4, 0.4, 0.4, ch.group);
      tall.antenna = true;
    }
  },
  // ---- #167 slice 4: city insides (WORLD.inside). A tower's door is on one of its four sides (tw.side: its outward
  // normal SIDES[side]), from its own seeded numbers (block bx, bz: never the load order); its walls block as lines of
  // overlapping circles along the faces, with none across the doorway; inside are its floor, lamps, a lift on the back wall
  // (shown only while the tower is see-through) and its people ----
  towerInside(ch, tw, bx, bz) {
    const I = WORLD.inside, G = this.G, R = wRng(wHash(bx, bz, 515)), w = tw.w, half = w / 2, D = this.doorW(w);
    const side = Math.floor(R() * 4), [nx, nz] = SIDES[side], tx = -nz, tz = nx, y0 = this.h(tw.x, tw.z);
    Object.assign(tw, { key: ch.key + ':t' + bx + ',' + bz, side, nx, nz, y0, doorW: D, people: [], inside: false });
    // the walls: each face a line of circles, from corner to corner, evenly spaced at most wallGap apart; the door's face
    // in two lines, either side of the doorway (their edges D apart). A face's last corner is the next face's first, so
    // it's left to that one (end: false). #208: on a 12 m tower the doorway runs corner to corner, so the lines either
    // side of it are only the corner (s0 = s1): the first corner circle once, the other corner left to the next face
    const line = (fx, fz, s0, s1, end = true) => {
      const n = s1 - s0 < 1e-6 ? 0 : Math.max(1, Math.ceil((s1 - s0) / I.wallGap));
      for (let k = 0; k <= (end ? n : n - 1); k++) {
        const s = n ? s0 + (s1 - s0) * k / n : s0, o = { x: tw.x + fx * half + (-fz) * s, z: tw.z + fz * half + fx * s, r: I.wallR, h: tw.hgt + 2, kind: 'rock', prop: null, wall: true };
        obstacles.push(o); ch.obs.push(o);
      }
    };
    SIDES.forEach(([fx, fz], i) => {
      if (i !== side) line(fx, fz, -half, half, false);
      else { line(fx, fz, -half, Math.max(-half, -(D / 2 + I.wallR))); line(fx, fz, Math.min(half, D / 2 + I.wallR), half, false); }
    });
    // the doorway: a warm lit panel on the face (put away while the tower is see-through), a glowing frame round it and an
    // awning over it, so it reads as a way in from down the street
    const M = this.insideMats(), yaw = Math.atan2(nx, nz), fx0 = tw.x + nx * half, fz0 = tw.z + nz * half;
    const door = new THREE.Group(); door.position.set(fx0, y0, fz0); door.rotation.y = yaw; ch.group.add(door);
    tw.doorPanel = this.mesh(G.box, M.lobby, 0, I.doorH / 2, 0.06, D, I.doorH, 0.2, door);
    for (const s of [-1, 1]) this.mesh(G.box, M.frame, s * (D / 2 + 0.2), I.doorH / 2, 0.2, 0.4, I.doorH + 0.4, 0.3, door);
    this.mesh(G.box, M.frame, 0, I.doorH + 0.2, 0.2, D + 0.8, 0.4, 0.3, door);
    this.mesh(G.box, M.awning[tw.m], 0, I.doorH + 0.9, 1.2, D + 2, 0.35, 2.4, door);
    // inside (in the tower's own frame: +z out of the door): the floor, lamps under the next floor up, the lift
    const inner = new THREE.Group(); inner.position.set(tw.x, y0, tw.z); inner.rotation.y = yaw; inner.visible = false; ch.group.add(inner);
    this.mesh(G.box, M.floor, 0, -0.15, 0, w - 0.4, 0.4, w - 0.4, inner).castShadow = false;
    const L = I.doorH + 2;
    for (const [lx, lz] of [[-w / 4, -w / 4], [w / 4, -w / 4], [-w / 4, w / 4], [w / 4, w / 4]]) this.mesh(G.box, M.lamp, lx, L, lz, 2.2, 0.2, 2.2, inner).castShadow = false;
    this.mesh(G.box, M.lift, 0, 3.2, -(half - 0.35), 3.4, 6.4, 0.3, inner);
    this.mesh(G.box, M.liftGap, 0, 3.2, -(half - 0.5), 0.12, 6.2, 0.1, inner);
    this.mesh(G.box, M.button, 2.3, 3, -(half - 0.45), 0.35, 0.35, 0.12, inner);
    tw.inner = inner;
    // its people: fewest to most of them, each at a seeded spot off the walls, out of the way in from the door and apart
    const n = I.people[0] + Math.floor(R() * (I.people[1] - I.people[0] + 1)), m = half - I.edge, spots = [];
    for (let t = 0; t < 40 && spots.length < n; t++) {
      const a = (R() * 2 - 1) * m, b = (R() * 2 - 1) * m;   // a: across the door, b: out towards it
      if (Math.abs(a) < D / 2 && b > -m * 0.3) continue;   // (the way in from the door is kept clear)
      if (spots.some(([p, q]) => Math.hypot(p - a, q - b) < 2.2)) continue;
      spots.push([a, b]);
    }
    for (let t = 0; spots.length < n && t < n; t++) spots.push([(t % 2 ? 1 : -1) * m, -m + t]);   // (a crowded tower: along the back)
    spots.forEach(([a, b], k) => {
      const x = tw.x + tx * a + nx * b, z = tw.z + tz * a + nz * b;
      tw.people.push(this.person(ch, x, z, y0, R, yaw, tw.key, k));
    });
  },
  // a friendly person: legs, a shirt, arms that swing from the shoulders (the right one waves), a head with eyes and hair.
  // All shared geometries and cached materials (nothing to dispose)
  person(ch, x, z, y, R, yaw, tkey, k) {
    const G = this.G, P = this.insideMats().people, pick = (a) => a[Math.floor(R() * a.length)];
    const shirt = pick(P.shirts), skin = pick(P.skins), pants = pick(P.pants), hair = pick(P.hair);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; ch.group.add(g);
    for (const s of [-1, 1]) this.mesh(G.box, pants, s * 0.16, 0.48, 0, 0.26, 0.96, 0.3, g);
    this.mesh(G.cyl, shirt, 0, 1.36, 0, 0.36, 0.84, 0.27, g);
    this.mesh(G.ball, skin, 0, 2.02, 0, 0.27, 0.29, 0.27, g);
    this.mesh(G.ball, hair, 0, 2.16, -0.03, 0.28, 0.17, 0.28, g);
    for (const s of [-1, 1]) this.mesh(G.ball, P.eye, s * 0.1, 2.06, 0.24, 0.045, 0.045, 0.03, g);
    const arm = (s) => { const pv = new THREE.Group(); pv.position.set(s * 0.47, 1.72, 0); g.add(pv); this.mesh(G.box, shirt, 0, -0.38, 0, 0.16, 0.78, 0.16, pv); this.mesh(G.ball, skin, 0, -0.82, 0, 0.11, 0.11, 0.11, pv); return pv; };
    return { g, armR: arm(1), armL: arm(-1), home: { x, z }, x, z, yaw, face: yaw, wave: 0, t: R() * 6, key: tkey + ':' + k };
  },
  insideMats() {
    if (this.IM) return this.IM;
    const soft = (c, e = 0.12) => mat(c, { roughness: 0.75, metalness: 0, emissive: c, emissiveIntensity: e });
    this.IM = { lobby: mat('#ffe3a3', { emissive: '#ffd27a', emissiveIntensity: 0.7, roughness: 0.4, metalness: 0 }), frame: glowMat('#7cff6b', 1.4),
      awning: [soft('#3f8cff', 0.2), soft('#e8473c', 0.2), soft('#ffc21a', 0.2)], floor: soft('#e6d6ae', 0.35), lamp: glowMat('#fff6dd', 2.2),
      lift: mat('#c8ccd4', { roughness: 0.35, metalness: 0.8 }), liftGap: mat('#2a2e38', { roughness: 0.6 }), button: glowMat('#3ff0ff', 2),
      people: { shirts: ['#e8473c', '#3f8cff', '#3fbf6a', '#ffc21a', '#b46be0', '#ff8a1f', '#f4f4f4'].map((c) => soft(c)), skins: ['#f1c9a5', '#e0b48f', '#d9a479', '#a8714a', '#7a4e30'].map((c) => soft(c, 0.1)),
        pants: ['#2d3550', '#4a3a2a', '#22252b', '#56606e'].map((c) => soft(c, 0.05)), hair: ['#2a1d14', '#5a3a1e', '#d9b45a', '#111111', '#9a9a9a'].map((c) => soft(c, 0.05)), eye: mat('#14182a', { roughness: 0.4 }) } };
    return this.IM;
  },
  // the loaded tower at (x, z) (m: that far in from its walls; negative: out past them), or null. The chunk's and its
  // neighbours' (a wide margin reaches over a chunk's edge)
  inTower(x, z, m = 0) {
    const C = WORLD.chunk, cx = Math.floor(x / C), cz = Math.floor(z / C);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const ch = this.chunks.get(this.key(cx + dx, cz + dz)); if (!ch) continue;
      for (const t of ch.towers) { const H = t.w / 2 - m; if (Math.abs(x - t.x) < H && Math.abs(z - t.z) < H) return t; }
    }
    return null;
  },
  // every tick, the towers near a player: is a mech in it or at its door (it goes see-through: sync), and its people: out of
  // the way of a mech or a robot, home again when it's clear, turning to a mech that comes near and waving at it
  peopleTick(dt) {
    const I = WORLD.inside, hs = Game.humans.filter((h) => h.mech.state !== 'down');
    const bodies = [...Game.mechs.map((m) => ({ p: m.pos, r: MECH.radius })), ...Game.robots.filter((r) => !r.air && !ROBOT_TYPES[r.type]?.flies).map((r) => ({ p: r.pos, r: r.spec?.radius ?? 2 }))];
    for (const ch of this.chunks.values()) for (const t of ch.towers) {
      t.inside = Game.humans.some((h) => this.inTower(h.mech.pos.x, h.mech.pos.z, -I.ghost) === t);
      if (!Game.humans.some((h) => Math.hypot(h.mech.pos.x - t.x, h.mech.pos.z - t.z) < I.shown)) continue;
      const lim = t.w / 2 - 0.6;
      for (const q of t.people) {
        q.t += dt;
        // out of the way: pushed clear of any body standing on it (kept inside the walls), else back home at a walk
        let pushed = false;
        for (const b of bodies) {
          const dx = q.x - b.p.x, dz = q.z - b.p.z, d = Math.hypot(dx, dz), need = b.r + 0.8;
          if (d < need) { const k = d > 1e-3 ? need / d : 1; q.x = b.p.x + (d > 1e-3 ? dx * k : need); q.z = b.p.z + (d > 1e-3 ? dz * k : 0); pushed = true; }
        }
        q.x = clamp(q.x, t.x - lim, t.x + lim); q.z = clamp(q.z, t.z - lim, t.z + lim);
        // (pinned against a wall with a body still on it: out along the wall instead)
        if (pushed) for (const b of bodies) {
          const dx = q.x - b.p.x, dz = q.z - b.p.z, need = b.r + 0.8; if (dx * dx + dz * dz >= need * need) continue;
          if (Math.abs(q.x - t.x) >= lim - 1e-6) q.z = clamp(b.p.z + Math.sign(dz || 1) * Math.sqrt(Math.max(0, need * need - dx * dx)), t.z - lim, t.z + lim);
          else if (Math.abs(q.z - t.z) >= lim - 1e-6) q.x = clamp(b.p.x + Math.sign(dx || 1) * Math.sqrt(Math.max(0, need * need - dz * dz)), t.x - lim, t.x + lim);
        }
        if (!pushed && bodies.every((b) => Math.hypot(q.home.x - b.p.x, q.home.z - b.p.z) > b.r + 2)) {
          const dx = q.home.x - q.x, dz = q.home.z - q.z, d = Math.hypot(dx, dz), s = Math.min(d, 1.4 * dt);
          if (d > 1e-3) { q.x += dx / d * s; q.z += dz / d * s; }
        }
        // a mech near: turn to it and wave; none: face the door, arms down
        let near = null, nd = I.wave;
        for (const h of hs) { const d = Math.hypot(h.mech.pos.x - q.x, h.mech.pos.z - q.z); if (d < nd) { nd = d; near = h.mech; } }
        const want = near ? Math.atan2(near.pos.x - q.x, near.pos.z - q.z) : Math.atan2(t.nx, t.nz);
        const da = wrapAngle(want - q.face); q.face = wrapAngle(q.face + clamp(da, -5 * dt, 5 * dt));
        q.wave = near ? Math.min(1, q.wave + 3 * dt) : Math.max(0, q.wave - 2 * dt);
        q.g.position.set(q.x, t.y0 + 0.05 + (q.wave > 0 ? Math.abs(Math.sin(q.t * 4.5)) * 0.06 * q.wave : 0), q.z); q.g.rotation.y = q.face;
        q.armR.rotation.z = q.wave * (2.5 + 0.45 * Math.sin(q.t * 9));
        q.armL.rotation.z = -0.08 - 0.05 * Math.sin(q.t * 1.3);
      }
    }
  },
  // #208: a w m tower's doorway (m between the wall circles either side): WORLD.inside.door, or on a tower too narrow
  // for it, the widest that fits between its corner circles
  doorW(w) { const I = WORLD.inside; return Math.min(I.door, w - 2 * I.wallR); },
  // #296 (Daniel's pick C): the side a tower spot's door is on (towerInside's first draw from its block's own numbers)
  doorSide(bx, bz) { return Math.floor(wRng(wHash(bx, bz, 515))() * 4); },
  // #296 (Daniel's pick C): is a circle of radius r at (x, z) within WORLD.inside.doorClear of a tower's doorway (measured
  // from the opening between its corner circles: out in front of it and round its two ends). From the seeded tower spots
  // (cityPlan, as towerPad reads them) of its block and the blocks round it, never the loaded towers, so the answer is the
  // same whichever chunk loads first
  nearDoor(x, z, r) {
    const I = WORLD.inside, B = WORLD.city.block, n = WORLD.chunk / B, bx = Math.floor(x / B), bz = Math.floor(z / B);
    for (let i = bx - 1; i <= bx + 1; i++) for (let j = bz - 1; j <= bz + 1; j++) {
      const ci = Math.floor(i / n), cj = Math.floor(j / n), p = this.cityPlan(ci, cj)[(i - ci * n) * n + (j - cj * n)];
      if (!p.pad) continue;
      const [nx, nz] = SIDES[this.doorSide(i, j)], a = (x - p.x) * -nz + (z - p.z) * nx, b = (x - p.x) * nx + (z - p.z) * nz - p.w / 2;
      if (Math.hypot(Math.max(0, Math.abs(a) - this.doorW(p.w) / 2), b) < I.doorClear + r) return true;   // from the doorway's line, its ends included
    }
    return false;
  },
  // #296 (Daniel's pick C): a built chunk's props near a doorway (nearDoor) are taken out, as dropBroken takes out the ones
  // smashed: everything is placed first, so every other prop, part, kit and robot stands where it always did (skipping
  // one while placing would shift the seeded numbers of every prop after it). Not counted as smashed
  dropDoorsteps(ch) {
    for (const p of ch.props.filter((q) => q.obs.some((o) => this.nearDoor(o.x, o.z, o.r)))) {
      for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
      const i = Props.list.indexOf(p); if (i >= 0) Props.list.splice(i, 1);
      p.root.parent?.remove(p.root);
      ch.props.splice(ch.props.indexOf(p), 1);
      (ch.doorDropped ||= []).push(p.wkey);
    }
  },
  // what the hooks see of a tower
  towerState(t) {
    const M = this.M;
    return { key: t.key, x: r3(t.x), z: r3(t.z), w: t.w, side: t.side, door: { x: r3(t.x + t.nx * t.w / 2), z: r3(t.z + t.nz * t.w / 2), nx: t.nx, nz: t.nz, width: r3(t.doorW) },
      inside: t.inside, ghost: t.mesh.material !== M.towers[t.m], innerShown: !!t.inner.visible, panelShown: !!t.doorPanel.visible,
      people: t.people.map((q) => ({ key: q.key, x: r3(q.x), z: r3(q.z), home: { x: r3(q.home.x), z: r3(q.home.z) }, wave: r3(q.wave), face: r3(q.face), shown: !!q.g.visible })) };
  },
  // a cave: rock walls each side and at the back, a roof over the hall (how dark it is inside: darkSync)
  addCave(ch, c) {
    const K = WORLD.cave, G = this.G, M = this.M, g = new THREE.Group(), y = c.y - 1;
    g.position.set(c.x, y, c.z); g.rotation.y = c.ry;
    const T = K.wall, D = K.back + T, H = K.top;
    const parts = [
      this.mesh(G.box, M.caveRock, -(K.hw + T / 2), H / 2, -D / 2, T, H, D, g),
      this.mesh(G.box, M.caveRock, K.hw + T / 2, H / 2, -D / 2, T, H, D, g),
      this.mesh(G.box, M.caveRock, 0, H / 2, -(K.back + T / 2), 2 * K.hw, H, T, g),
      this.mesh(G.box, M.caveRock, 0, K.roof + (H - K.roof) / 2, -K.back / 2, 2 * K.hw, H - K.roof, K.back, g),
    ];
    // rough rock heaped over the shell, so it reads as a hill
    for (let k = 0; k < 5; k++) { const r = this.mesh(G.rocks[k % 3], M.caveRock, (k - 2) * 5, H + 1, -D / 2 + ((k * 7) % 5 - 2) * 3, 7, 5, 7, g); parts.push(r); }
    for (const p of parts) p.receiveShadow = true;
    ch.group.add(g);
    // the walls block as lines of circles (3 m apart, overlapping)
    const add = (lx, lz) => { const [x, z] = this.toWorld(c, lx, lz), o = { x, z, r: T / 2, h: H, kind: 'rock', prop: null }; obstacles.push(o); ch.obs.push(o); };
    for (let lz = -T / 2; lz >= -D; lz -= 3) { add(-(K.hw + T / 2), lz); add(K.hw + T / 2, lz); }
    for (let lx = -K.hw; lx <= K.hw; lx += 3) add(lx, -(K.back + T / 2));
    ch.caves.push({ ch, c, parts, D, W: K.hw + T });
  },
  // ---- robots: about half the chunks away from the start have one (a drone swarm counts as one), of a seeded type,
  // roaming near where it came out; at most WORLD.robots.cap out at once. One that's beaten and fixed or taken apart never
  // comes back; one left glitched far behind goes, and comes again when its chunk loads again.
  // #167 slice 2: each is as tough as the level where it comes out (World.level), and from WORLD.harder.boss.from a chunk may
  // be a boss's (World.bossAt): its boss group in place of the roaming robot ----
  robotsFor(ch) {
    const RW = WORLD.robots, C = WORLD.chunk, R = wRng(wHash(ch.cx, ch.cz, 303)), key = ch.key + ':r', B = this.bossAt(ch.cx, ch.cz);
    // (#194: the pick is drawn as before, and mapped over the types the spot's level has (robotTypes) once the spot is found)
    const roll = R(), pick = R(), may = !B && this.crewMay(ch.cx, ch.cz);
    if ((!B && roll >= RW.chance) || ch.ring || this.gone.has(key) || this.live.has(key) || Game.robots.some((r) => r.net && r.wkey === key) || this.live.size >= RW.cap || !Game.humans[0]) return;
    if (B && [...this.live.values()].filter((l) => l.boss).length >= WORLD.harder.boss.cap) return;
    const room = B ? WORLD.harder.boss.clear : may ? RW.crewRoom : 4;
    let at = null;
    for (let t = 0; t < 10 && !at; t++) {
      const x = ch.cx * C + 10 + R() * (C - 20), z = ch.cz * C + 10 + R() * (C - 20);
      if (Math.hypot(x, z) < RW.away || this.inCave(x, z, -4 - (B || may ? room : 0)) || this.inTower(x, z, -4 - (B ? room + WORLD.harder.boss.escorts.ring : may ? room : 0)) || Game.mechs.some((m) => Math.hypot(m.pos.x - x, m.pos.z - z) < 45)) continue;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + room)) continue;
      if (this.cpIn(x, z, 4)) continue;   // (#271: never in a checkpoint's safe zone: its own post is up already, cpFor)
      at = [x, z];
    }
    if (!at) return;
    const lv = this.level(at[0], at[1]), k = this.tough(lv) * Waves.health(), types = this.robotTypes(lv), type = types[Math.floor(pick * types.length)], crew = type === 'ninja';
    const list = B ? this.bossGroup(ch, B, at[0], at[1]) : [].concat(spawn(type, at[0], at[1], crew ? minionsFor(lv) : undefined) || []);   // (#194: a crew's minions by its level)
    for (const r of list) { r.home = { x: at[0], z: at[1] }; r.wkey = key; r.wlevel = lv; r.pos.y = groundH(r.pos.x, r.pos.z) + (r.lift || 0); if (k !== 1) r.health = r.maxHealth = Math.round(r.maxHealth * k); }
    if (B) list.boss = B.type;
    this.live.set(key, list);
  },
  // #167 slice 2: the level at a spot (1 at the start, one more every WORLD.harder.step m out) and the toughness it gives
  level(x, z) { return 1 + Math.floor(Math.hypot(x, z) / WORLD.harder.step); },
  tough(lv) { const H = WORLD.harder; return Math.min(H.toughMax, 1 + H.tough * (Math.max(1, lv) - 1)); },
  // #193: the band a roaming robot's facts are picked by at level lv (WORLD.harder.facts)
  band(lv) { const F = WORLD.harder.facts, l = Math.max(1, Math.floor(Number(lv) || 1)); return (F.filter((b) => l >= b.from).pop() || F[0]).band; },
  // is chunk (cx, cz) a boss's? Its own seeded roll (never the load order or how many are out), under the chance at the level
  // of its middle: { type, level } or null
  bossAt(cx, cz) {
    const H = WORLD.harder.boss, C = WORLD.chunk, lv = this.level((cx + 0.5) * C, (cz + 0.5) * C);
    if (lv < H.from) return null;
    const R = wRng(wHash(cx, cz, 606)), roll = R(), pick = R();
    if (roll >= Math.min(H.max, H.chance + H.more * (lv - H.from))) return null;
    return { type: H.types[Math.floor(pick * H.types.length)], level: lv };
  },
  // a boss group at (x, z): the boss; its satellite from the mode's satellite level (it links to the boss); its escorts
  bossGroup(ch, B, x, z) {
    const E = WORLD.harder.boss.escorts, R = wRng(wHash(ch.cx, ch.cz, 607)), out = [], M = MODES[Waves.mode()];
    const boss = spawn(B.type, x, z); if (boss) out.push(boss);
    if (B.level >= (M.satellite ?? SATELLITE.from)) { const a = R() * Math.PI * 2, s = spawn('satellite', x + Math.cos(a) * 8, z + Math.sin(a) * 8); if (s) out.push(s); }
    const n = Math.min(E.max, Math.max(0, Math.floor((B.level - WORLD.harder.boss.from) / E.every)));
    for (let i = 0; i < n; i++) {
      const t = E.types[Math.floor(R() * E.types.length)], a = (i / n) * Math.PI * 2 + R();
      out.push(...[].concat(spawn(t, x + Math.cos(a) * E.ring, z + Math.sin(a) * E.ring) || []));
    }
    return out;
  },
  // #194 (1A): the first level a Ninja crew can come out at in the mode the run follows (Normal and Hard: NINJA.from, 3; Easy 6)
  crewFrom() { return MODES[Waves.mode()].ninja ?? NINJA.from; },
  // can chunk (cx, cz) have a Ninja crew? If its farthest point from the start is at crewFrom or past it (its robot's spot
  // then keeps WORLD.robots.crewRoom clear)
  crewMay(cx, cz) {
    const C = WORLD.chunk, far = (c) => Math.max(Math.abs(c * C), Math.abs((c + 1) * C));
    return this.level(far(cx), far(cz)) >= this.crewFrom();
  },
  // the types a roaming robot coming out at level lv is picked from: WORLD.robots.types, and the Ninja crew as one more from
  // crewFrom (about 1 in 5 there)
  robotTypes(lv) { const T = WORLD.robots.types; return lv >= this.crewFrom() ? T.concat('ninja') : T; },
  // #194 (2A / 3A): does reaching level lv send the Copier? From COPIER.wave.from (4, at 450 m; Easy's MODES.easy.copier, 6,
  // at 750 m) every COPIER.wave.every levels (4, 6, 8 …), as the waves have it. Its own rule (Waves.copier's written-out
  // waves and boss waves are the waves')
  copierAt(lv) { const W = COPIER.wave, M = MODES[Waves.mode()]; return Number.isInteger(lv) && lv >= W.from && lv >= (M.copier ?? W.from) && (lv - W.from) % W.every === 0; },
  // player 1 has reached level lv: the first time this run on a copier level, the Copier flies in to them (as on a copier
  // wave, COPIER.arrive s on). Once a level a run: back over a level line it doesn't come again. Nothing is saved: after a
  // reload it can come again
  copierCheck(lv) {
    if (this.copied.has(lv) || !this.copierAt(lv)) return null;
    this.copied.add(lv);
    const c = Copier.launch(); c.level = lv;
    return c;
  },
  // every 2 s: a robot fixed or taken apart is gone for good; a group still glitched far past the loaded chunks goes
  sweep() {
    const far = (WORLD.keep + 0.5) * WORLD.chunk;
    for (const [key, list] of this.live) {
      const left = list.filter((r) => Game.robots.includes(r) && !r.net && r.state !== 'ally' && !Game.squad.includes(r));
      if (!left.length) { this.gone.add(key); this.live.delete(key); continue; }
      if (left.every((r) => r.state === 'glitched' && !r.repairBy && Game.humans.every((h) => Math.hypot(h.mech.pos.x - r.pos.x, h.mech.pos.z - r.pos.z) > far))) {
        const some = left.length < list.length;
        for (const r of left) if (!Two.hand(r)) removeRobot(r);   // (#167 slice 7: near the friend, it's theirs now)
        const sw = left[0].swarm; if (sw != null && !Game.robots.some((r) => r.swarm === sw)) delete Game.swarms[sw];
        if (some) this.gone.add(key);   // (some of it beaten: what's left doesn't come back whole)
        this.live.delete(key);
      }
    }
    // #194: a Copier's clone left glitched far behind goes too, as a roaming robot does (it isn't a chunk's: it never comes back)
    for (const r of Game.robots.filter((q) => q.clone && !q.net && !q.wkey && q.state === 'glitched' && !q.repairBy)) if (Game.humans.every((h) => Math.hypot(h.mech.pos.x - r.pos.x, h.mech.pos.z - r.pos.z) > far) && !Two.hand(r)) removeRobot(r);
  },
  // #189: whoever is playing's saved world parts (worldTaken of their record) as a set, made again when the list changes
  savedSet() {
    const r = Facts.rec, arr = isObj(r?.world) ? r.world.taken : null;
    if (!this.saved || this.saved.rec !== r || this.saved.arr !== arr) this.saved = { rec: r, arr, set: new Set(worldTaken(r)) };
    return this.saved.set;
  },
  // a ground part already picked up: this session (by anyone, Guest too) or, saved, by whoever is playing
  isTaken(wkey) { return this.taken.has(wkey) || this.savedSet().has(wkey); },
  // #189: a ground part picked up: never back this session, and for a saved child never back after a reload either: its
  // key goes in their record's world.taken (a new list each time, so savedSet sees it). The caller saves (Garage.collect)
  take(wkey) {
    this.taken.add(wkey);
    const C = Facts.child, r = Facts.rec; if (!r || !C || C.guest) return;
    const t = worldTaken(r); if (t.includes(wkey)) return;
    t.push(wkey); r.world = { ...(isObj(r.world) ? r.world : {}), taken: t.slice(-WORLD_SAVE.takenMax) };
  },
  // #200: whoever is playing's saved rings won (worldRings of their record) as a set, made again when the list changes
  savedRingSet() {
    const r = Facts.rec, arr = isObj(r?.world) ? r.world.rings : null;
    if (!this.savedRings || this.savedRings.rec !== r || this.savedRings.arr !== arr) this.savedRings = { rec: r, arr, set: new Set(worldRings(r)) };
    return this.savedRings.set;
  },
  // a ring already won: this run (by anyone, Guest too) or, saved, by whoever is playing
  ringIsWon(key) { return this.ringsWon.has(key) || this.savedRingSet().has(key); },
  // #200: a ring won: won for the run, and for a saved child won after a reload too: its key goes in their record's
  // world.rings (a new list each time, so savedRingSet sees it). The caller saves (ringWin's payout, Garage.collect)
  winRing(key) {
    this.ringsWon.add(key);
    const C = Facts.child, r = Facts.rec; if (!r || !C || C.guest) return;
    const t = worldRings(r); if (t.includes(key)) return;
    t.push(key); r.world = { ...(isObj(r.world) ? r.world : {}), rings: t.slice(-WORLD_SAVE.ringsMax) };
  },
  // #198: whoever is playing's saved world.gone or world.broken (f) as a set, made again when the list changes
  savedOf(f) {
    const r = Facts.rec, arr = isObj(r?.world) ? r.world[f] : null, c = this.savedLists[f];
    if (!c || c.rec !== r || c.arr !== arr) this.savedLists[f] = { rec: r, arr, set: new Set(WORLD_LISTS[f][0](r)) };
    return this.savedLists[f].set;
  },
  // #198: key in a saved child's record's world[f] (a new list each time, so savedOf sees it), saved at once. Guest: nothing
  remember(f, key) {
    const C = Facts.child, r = Facts.rec; if (!r || !C || C.guest) return;
    const t = WORLD_LISTS[f][0](r); if (t.includes(key)) return;
    t.push(key); r.world = { ...(isObj(r.world) ? r.world : {}), [f]: t.slice(-WORLD_SAVE[WORLD_LISTS[f][1]]) };
    Facts.save();
  },
  // a prop smashed: this session (by anyone, Guest too) or, saved, by whoever is playing
  isBroken(wkey) { return this.broken.has(wkey) || this.savedOf('broken').has(wkey); },
  // #198: a world prop smashed (Props.smash): never back this session, and for a saved child never after a reload either
  smashed(wkey) { this.broken.add(wkey); this.remember('broken', wkey); },
  // #198: world robot r fixed or taken apart (fixRobot, takeParts): its key (its whole group's: what's left doesn't come
  // back whole, as sweep has it) is gone for good this session, and for a saved child after a reload too. Only a chunk's
  // roaming robot (in live): a ring's champion has world.rings
  beat(r) {
    if (!Game.world || !r?.wkey || !this.live.has(r.wkey)) return;
    this.gone.add(r.wkey); this.remember('gone', r.wkey);
  },
  // #198: a built chunk's props already smashed are taken out (built first, so the props after them, the parts, the ring
  // and the kits stand where they always do), as unload takes props out
  dropBroken(ch) {
    for (const p of ch.props.filter((q) => this.isBroken(q.wkey))) {
      p.broken = true;
      for (const o of p.obs) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); }
      const i = Props.list.indexOf(p); if (i >= 0) Props.list.splice(i, 1);
      p.root.parent?.remove(p.root);
      ch.props.splice(ch.props.indexOf(p), 1);
    }
  },
  // the ground parts found so far (those picked up in the loaded chunks counted in at once)
  foundN() { for (const ch of this.chunks.values()) for (const q of ch.parts) if (q.found) this.taken.add(q.wkey); return this.taken.size; },
  tick(dt) {
    this.update(false);
    this.foundN();
    // #167 slice 2: player 1's level, on the HUD's wave chip (Waves.draw); it pulses on the way out to a higher one
    const p = Game.humans[0]?.mech.pos;
    if (p) { const lv = this.level(p.x, p.z); if (lv !== this.lvl) { if (this.lvl && lv > this.lvl) updateHud.newWave = true; this.lvl = lv; Waves.draw(); this.copierCheck(lv); } }   // (#194: the Copier)
    this.sweepT -= dt; if (this.sweepT <= 0) { this.sweepT = 2; this.sweep(); }
    this.ringTick(dt);   // #167 slice 3
    this.summitTick(dt);   // #167 slice 5
    this.cpTick(dt);   // #255
    this.peopleTick(dt);   // #167 slice 4
  },
  // drawn: a tower or a cave between the camera and the mech (or round the camera) goes see-through; a mech inside a cave's
  // hall, only the walls or roof in the way
  sync() {
    const h = Game.humans[0]; if (!h) return;
    const c = h.rig.cam.position, p = h.mech.pos, M = this.M; if (!M) return;
    const cuts = (x, z, r) => {
      if (Math.hypot(c.x - x, c.z - z) < r) return true;
      const sx = p.x - c.x, sz = p.z - c.z, L2 = sx * sx + sz * sz || 1, t = clamp(((x - c.x) * sx + (z - c.z) * sz) / L2, 0, 1);
      return Math.hypot(c.x + sx * t - x, c.z + sz * t - z) < r;
    };
    for (const ch of this.chunks.values()) {
      for (const t of ch.towers) {
        // (#167 slice 4: and while a mech is in it or at its door, so its insides and its people show; they're drawn only then)
        const ghost = t.inside || (c.y < t.top + 2 && cuts(t.x, t.z, t.r + 1));
        t.mesh.material = ghost ? M.towerGhosts[t.m] : M.towers[t.m];
        t.inner.visible = ghost; t.doorPanel.visible = !ghost;
        for (const q of t.people) q.g.visible = ghost;
      }
      for (const cv of ch.caves) {
        // (#247: the same cave by its chunk, not the same object: World.caves clears itself now and then and makes it anew)
        const inside = Game.humans.some((q) => { const k = this.inCave(q.mech.pos.x, q.mech.pos.z); return !!k && k.cx === cv.c.cx && k.cz === cv.c.cz; });
        // (#167 slice 6: a mech inside: only the walls (or the roof, with the rock on it) in the camera's way; the rest stay
        // solid, so the headlights have walls to shine on and the open air doesn't show through.
        // #247: judged from the camera before its shake (h.rig.steady), with a margin: a box that went see-through stays so
        // until the view clears it by WORLD.cave.keep m more, so footfalls can't flick it back and forth)
        const ghost = !inside && cuts(cv.c.mx, cv.c.mz, cv.W + 2), s = h.rig.steady || c;
        const hide = inside ? cv.parts.slice(0, 4).map((m, i) => this.inWay(cv.c, m, s, p, cv.hid?.[i] ? WORLD.cave.keep : 0)) : null;
        cv.hid = hide;
        cv.parts.forEach((m, i) => { m.material = ghost || hide?.[Math.min(i, 3)] ? M.caveGhost : M.caveRock; });
      }
    }
    this.darkSync();   // #167 slice 6
  },
  // ---- #167 slice 6: the dark in the caves, and the headlights (WORLD.dark). It's player 1's view that darkens (the daylight,
  // the sky and the haze together), by how deep in a cave the mech is, so nothing is kept and walking out is full daylight
  // again. The headlights' light is in the scene for the whole world run, at 0 out of a cave: a light coming and going would
  // rebuild every material at the cave's door ----
  darkMake() {
    if (this.DK) return;
    const D = WORLD.dark, U = Meadow.sky.material.uniforms, lamp = () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3, 2.4), toneMapped: false, fog: false }));
      m.visible = false; scene.add(m); return m;
    };
    const beam = new THREE.SpotLight('#fff0cc', 0, D.reach[0], D.wide[0], D.soft, D.fall);
    scene.add(beam, beam.target);
    this.DK = { beam, lamps: [lamp(), lamp()], hemi: Meadow.hemi.intensity, sun: Meadow.sun.intensity, fog: scene.fog.color.clone(), sky: ['top', 'mid', 'bot'].map((k) => [U[k].value, U[k].value.clone()]), depth: 0, v: new THREE.Vector3() };
  },
  // is cave c's box m (a wall, or its roof) on the way from the camera (a) to over the mech (at b), or round the camera?
  // (more: m more all round, #247's margin for a box already see-through)
  inWay(c, m, a, b, more = 0) {
    const [ax, az] = this.local(c, a.x, a.z), [bx, bz] = this.local(c, b.x, b.z), A = [ax, a.y - (c.y - 1), az], B = [bx, b.y + 6.2 - (c.y - 1), bz];
    const O = m.position.toArray(), S = m.scale.toArray(); let t0 = 0, t1 = 1;
    for (let i = 0; i < 3; i++) {
      const lo = O[i] - S[i] / 2 - 0.25 - more, hi = O[i] + S[i] / 2 + 0.25 + more, d = B[i] - A[i];
      if (Math.abs(d) < 1e-6) { if (A[i] < lo || A[i] > hi) return false; continue; }
      const u = (lo - A[i]) / d, v = (hi - A[i]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 <= t1;
  },
  darkSync() {
    const K = this.DK, D = WORLD.dark, m = Game.humans[0]?.mech; if (!K || !m) return;
    const d = K.depth = this.depthAt(m.pos.x, m.pos.z), mix = ([a, b]) => lerp(a, b, d);
    // the daylight goes by the same share each metre in, so each step in is darker than the last
    const air = Math.pow(D.air, d);
    Meadow.hemi.intensity = K.hemi * Math.pow(D.sky, d); Meadow.sun.intensity = K.sun * Math.pow(D.sun, d);
    scene.fog.color.copy(K.fog).multiplyScalar(air); scene.fog.far = mix([WORLD.fog[1], D.far]);
    for (const [c, c0] of K.sky) c.copy(c0).multiplyScalar(air);
    const T = m.model?.torso, on = T && d > 0 ? wSmooth(clamp(d / D.on, 0, 1)) * Math.max(0.4, m.glow ?? 1) : 0;   // (a mech that's down: dimmed, not out)
    K.beam.intensity = mix(D.beam) * on; K.beam.distance = mix(D.reach); K.beam.angle = mix(D.wide);
    for (const l of K.lamps) l.visible = on > 0.05;
    if (!on) return;
    T.updateWorldMatrix(true, false);
    const [lx, ly, lz] = D.lamp;
    K.lamps.forEach((l, i) => l.position.copy(T.localToWorld(K.v.set(i ? lx : -lx, ly, lz))));
    K.beam.position.copy(T.localToWorld(K.v.set(0, ly + D.high, lz + D.rear)));
    K.beam.target.position.set(m.pos.x - Math.sin(m.torsoYaw) * D.ahead, m.pos.y + 1.2 + Math.tan(m.aimPitch || 0) * D.ahead, m.pos.z - Math.cos(m.torsoYaw) * D.ahead);
    K.beam.target.updateMatrixWorld();
  },
  darkState() {
    const K = this.DK; if (!K) return null;
    return { depth: r3(K.depth), hemi: Meadow.hemi.intensity, sun: Meadow.sun.intensity, fog: '#' + scene.fog.color.getHexString(), far: scene.fog.far, sky: K.sky.map(([c]) => '#' + c.getHexString()),
      beam: r3(K.beam.intensity), reach: r3(K.beam.distance), wide: r3(K.beam.angle), lamps: K.lamps.filter((l) => l.visible).length };
  },
  // ---- #167 slice 3: boxing / battle rings (WORLD.rings). A ring chunk has no roaming robot (robotsFor): its champion
  // stands in for it. #200: a ring won stays won: for the run (anyone, Guest too), and for a saved child after a reload too
  // (world.rings in their record, World.winRing), so its champion pays once ----
  // chunk (cx, cz)'s ring, from its own seeded numbers only (never the load order): { cx, cz, key, x, z, y, level, pay } or null
  ringAt(cx, cz) {
    const k = cx * 65536 + cz; if (this.ringSpots.has(k)) return this.ringSpots.get(k);
    const G = WORLD.rings, C = WORLD.chunk, R = wRng(wHash(cx, cz, 808));
    let g = null;
    if (R() < G.chance) {
      const edge = G.flat + G.blend + 1, x = cx * C + edge + R() * (C - 2 * edge), z = cz * C + edge + R() * (C - 2 * edge);
      if (Math.hypot(x, z) > this.ringAway() && !this.cave(cx, cz) && !this.bossAt(cx, cz)) {
        const level = this.level(x, z), P = G.pay, n = Math.min(P.max, P.n + Math.floor((level - 1) / P.every)), pay = [];
        for (let i = 0; i < n; i++) pay.push(P.pool[Math.floor(R() * P.pool.length)]);
        g = { cx, cz, key: this.key(cx, cz), x, z, y: this.baseH(x, z), level, pay };
      }
    }
    if (this.ringSpots.size > 8192) this.ringSpots.clear();
    this.ringSpots.set(k, g); return g;
  },
  // how near the start a ring can be: WORLD.rings.away, and no nearer than the boss level's ring (its champion is a boss)
  ringAway() { const H = WORLD.harder; return Math.max(WORLD.rings.away, (H.boss.from - 1) * H.step); },
  // the ground flattened to a ring's floor round its middle (as a cave's is), h the ground there without it
  ringH(x, z, h) {
    const g = this.ringAt(Math.floor(x / WORLD.chunk), Math.floor(z / WORLD.chunk)); if (!g) return h;
    const G = WORLD.rings, d = Math.hypot(x - g.x, z - g.z); if (d >= G.flat + G.blend) return h;
    return lerp(g.y, h, wSmooth(clamp((d - G.flat) / G.blend, 0, 1)));
  },
  // inside ring g's ropes (m: that far in from them)
  inRing(g, x, z, m = 0) { const H = WORLD.rings.half - m; return Math.abs(x - g.x) < H && Math.abs(z - g.z) < H; },
  // shared ring materials (built once): the canvas and its apron, the red and blue corner posts, the ropes red, white and
  // blue while it waits, all red while it's fought in, all gold once it's won
  ringMats() {
    if (this.RM) return this.RM;
    const m = (c) => mat(c, { roughness: 0.6, metalness: 0.2 });
    this.RM = { canvas: mat('#2f63c9', { roughness: 0.85, metalness: 0 }), apron: mat('#1d2a4a', { roughness: 0.9, metalness: 0 }), posts: [m('#d8323c'), m('#2f6fe0')],
      ropes: [glowMat('#ff3d4e', 0.5), glowMat('#ffffff', 0.35), glowMat('#3f8cff', 0.5)], fight: glowMat('#ff2a2a', 2.2), won: glowMat('#ffd21f', 1.8) };
    return this.RM;
  },
  // build chunk ch's ring (if it has one): the canvas on the flattened ground, a post at each corner (each blocks, as a
  // tree does), three ropes a side (a mech steps through them), a gold beacon over it with the ring's icon until it's won;
  // then its champion, unless it's been won this run (#201: a won ring's champion left down there is its champion again;
  // #218: so is one that rebooted there and was left glitched)
  ringFor(ch) {
    const g = this.ringAt(ch.cx, ch.cz); if (!g) return;
    const G = WORLD.rings, M = this.ringMats(), S = this.G, H = G.half, grp = new THREE.Group();
    grp.position.set(g.x, g.y, g.z); ch.group.add(grp);
    this.mesh(S.box, M.apron, 0, -0.32, 0, 2 * H + 1.6, 0.6, 2 * H + 1.6, grp).receiveShadow = true;
    this.mesh(S.box, M.canvas, 0, -0.2, 0, 2 * H, 0.5, 2 * H, grp).receiveShadow = true;
    const ropes = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
      this.mesh(S.cyl, M.posts[i % 2], sx * H, G.post / 2, sz * H, 0.32, G.post, 0.32, grp);
      this.mesh(S.ball, M.posts[i % 2], sx * H, G.post, sz * H, 0.5, 0.5, 0.5, grp);
      const o = { x: g.x + sx * H, z: g.z + sz * H, r: 0.6, h: G.post, kind: 'rock', prop: null }; obstacles.push(o); ch.obs.push(o);
    });
    G.ropes.forEach((y, k) => {
      for (const s of [-1, 1]) {
        ropes.push({ k, m: this.mesh(S.box, M.ropes[k], 0, y, s * H, 2 * H, 0.16, 0.16, grp) });
        ropes.push({ k, m: this.mesh(S.box, M.ropes[k], s * H, y, 0, 0.16, 0.16, 2 * H, grp) });
      }
    });
    const { beam, mark } = Beacon.add(grp, '#ffd21f', 'ring', 17); beam.scale.set(3, 1.2, 3); mark.scale.set(3.4, 3.4, 1);
    const ring = { g, ch, grp, ropes, beacon: beam, mark, t: 0, state: this.ringIsWon(g.key) ? 'won' : 'wait', champ: null, paid: null };
    ch.ring = ring; this.rings.set(g.key, ring);
    if (ring.state !== 'won') this.ringChamp(ring); else ring.champ = Game.robots.find((r) => r.ring === g.key && r.state !== 'ally' && !Game.squad.includes(r)) || null;
    this.ringLook(ring);
  },
  // the ring's champion: the robot with the sword in its fist, in the middle of the ring, waiting (ringWait: its brain off,
  // it stands still) till someone steps in or hits it. Far tougher than the ring's level's roaming robots (WORLD.rings.tough)
  ringChamp(ring) {
    if (ring.champ || !Game.humans[0]) return;
    const f = Game.robots.find((q) => q.net && q.ring === ring.g.key); if (f) { ring.champ = f; return; }   // #167 slice 7: the friend's page has it
    const G = WORLD.rings, g = ring.g, r = spawn(G.type, g.x, g.z); if (!r) return;
    r.health = r.maxHealth = Math.round(r.maxHealth * G.tough * this.tough(g.level) * Waves.health());
    r.home = { x: g.x, z: g.z }; r.wkey = g.key + ':ring'; r.wlevel = g.level; r.ring = g.key; r.ringWait = true;
    r.input.throttle = r.input.turn = 0; r.input.boost = false;
    r.pos.y = groundH(r.pos.x, r.pos.z);
    ring.champ = r;
  },
  // the ropes' colours for the ring's state
  ringLook(ring) {
    const M = this.ringMats();
    for (const q of ring.ropes) q.m.material = ring.state === 'fight' ? M.fight : ring.state === 'won' ? M.won : M.ropes[q.k];
  },
  // the fight starts: the champion wakes, the ropes glow red, the bell
  ringFight(ring) {
    ring.state = 'fight'; if (ring.champ) ring.champ.ringWait = false;
    this.ringLook(ring);
    if (!Game.manual) Sfx.bell();
  },
  // the champion beaten: the ring pays out its parts at once (into the bag and the trophies, as a part found does), the
  // ropes go gold and the beacon off. Once: it never pays again (#200: for a saved child, not after a reload either. Its
  // key goes in the record first, so the payout's Facts.save saves it with the parts)
  ringWin(ring) {
    const g = ring.g; ring.state = 'won'; this.winRing(g.key);
    for (const part of g.pay) { Game.bag[part] = (Game.bag[part] || 0) + 1; Garage.collect(part, 'meadow'); }
    updateHud.partPop = (updateHud.partPop || []).concat(g.pay);   // each +1 and its icon drop out of the 🔩 count
    ring.paid = g.pay.slice();
    this.ringLook(ring);
    for (let k = 0; k < 6; k++) Sparks.burst(g.x + (Math.random() - 0.5) * 16, g.y + 2 + Math.random() * 4, g.z + (Math.random() - 0.5) * 16, 24, SPARK_GLINT, 7);
    Impacts.flash(new V3(g.x, g.y + 4, g.z), 6);
    if (!Game.manual) { Sfx.bell(); Sfx.find(); }
  },
  ringTick(dt) {
    for (const ring of this.rings.values()) {
      const g = ring.g, r = ring.champ, there = !!r && Game.robots.includes(r);
      ring.t += dt; Beacon.show(ring, ring.state !== 'won', ring.t);
      if (ring.state === 'wait' && there && (r.downs > 0 || r.health < r.maxHealth || r.shock > 0
        || Game.mechs.some((m) => m.state !== 'down' && this.inRing(g, m.pos.x, m.pos.z)))) this.ringFight(ring);
      if (ring.state === 'fight' && r && r.downs > 0) this.ringWin(ring);
      // the champion can't leave the ring while it's up (its body inside the ropes)
      if (there && r.state === 'glitched') {
        const m = WORLD.rings.half - r.spec.radius - 0.3;
        r.pos.x = clamp(r.pos.x, g.x - m, g.x + m); r.pos.z = clamp(r.pos.z, g.z - m, g.z + m);
      }
    }
  },
  // chunk ch going: its champion goes too (a fight left unfinished starts again from the start when the chunk comes back).
  // #201: not a champion beaten and still down: it stays where it fell, its down clock held (robotTick) till its chunk is
  // back, so it's there to fix or salvage (as a roaming robot left down is) and ringFor picks it up again.
  // #218: nor one beaten that has rebooted (its down time ran out with the ring still loaded) and is glitched again: a won
  // ring keeps its champion whatever state it's in, and ringFor picks it up again (held inside the ropes, as ever)
  ringGone(ch) {
    const ring = ch.ring; if (!ring) return;
    const r = ring.champ; if (r && Game.robots.includes(r) && r.state !== 'ally' && ring.state !== 'won' && !r.net && !Two.hand(r)) removeRobot(r);
    ring.mark.material.dispose();
    this.rings.delete(ring.g.key);
  },
  // what the hooks see of a ring
  ringState(ring) {
    const g = ring.g, r = ring.champ, there = !!r && Game.robots.includes(r);
    return { key: g.key, x: r3(g.x), z: r3(g.z), y: r3(g.y), level: g.level, state: ring.state, pay: g.pay.slice(), paid: ring.paid ? ring.paid.length : 0,
      champ: there ? { id: r.id, type: r.type, state: r.state, wait: !!r.ringWait, health: r3(r.health), max: r.maxHealth, x: r3(r.pos.x), z: r3(r.pos.z) } : null,
      beacon: !!ring.beacon.visible, ropes: ring.ropes[0].m.material === this.ringMats().fight ? 'fight' : ring.ropes[0].m.material === this.ringMats().won ? 'won' : 'idle' };
  },
  // ---- #167 slice 5: summits (WORLD.climb.summit). A mountains or snowy-mountains chunk whose highest ground point is
  // well inside it (so it's a real top, not a slope climbing on into the next chunk) and at least summit.min high has a
  // summit: a cairn, a pole and a red flag, a beacon over it. It comes from the ground's heights only (never the load
  // order, and no random numbers: nothing else in the chunk moves). Climb to it and the flag goes up the pole, gold, with
  // sparks and a fanfare. Nothing is saved: a summit climbed stays climbed for the run, as a robot beaten does ----
  // chunk (cx, cz)'s summit: { cx, cz, key, x, z, y, place, level } or null
  summitAt(cx, cz) {
    const k = cx * 65536 + cz; if (this.summitSpots.has(k)) return this.summitSpots.get(k);
    const S = WORLD.climb.summit, n = WORLD.seg, i0 = cx * n, j0 = cz * n;
    let top = -Infinity, ti = 0, tj = 0, edge = -Infinity;
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) {
      const y = this.vert(i0 + a, j0 + b), inside = a >= S.edge && a <= n - S.edge && b >= S.edge && b <= n - S.edge;
      if (!inside) edge = Math.max(edge, y); else if (y > top) { top = y; ti = i0 + a; tj = j0 + b; }
    }
    let s = null;
    const x = ti * 4, z = tj * 4, b = this.placeRaw(x, z).b;
    if (top > edge && top >= S.min && (b === PL.mountains || b === PL.snow) && !this.ringAt(cx, cz) && !this.cave(cx, cz))
      s = { cx, cz, key: this.key(cx, cz), x, z, y: top, place: PLACES[b], level: this.level(x, z) };
    if (this.summitSpots.size > 8192) this.summitSpots.clear();
    this.summitSpots.set(k, s); return s;
  },
  // shared summit materials: the pole, the cairn's stones, the flag red till it's climbed, then gold
  summitMats() {
    if (this.SM) return this.SM;
    this.SM = { pole: mat('#c9ced6', { roughness: 0.4, metalness: 0.7 }), stone: mat('#7c7a80', { roughness: 0.95, metalness: 0, flatShading: true }),
      flag: glowMat('#ff3d4e', 0.6), up: glowMat('#ffd21f', 1.6) };
    return this.SM;
  },
  // build chunk ch's summit (if it has one): a cairn, the pole, the flag (low on the pole till it's climbed) and the beacon
  summitFor(ch) {
    const s = this.summitAt(ch.cx, ch.cz); if (!s) return;
    const S = WORLD.climb.summit, M = this.summitMats(), G = this.G, grp = new THREE.Group();
    grp.position.set(s.x, s.y, s.z); ch.group.add(grp);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; this.mesh(G.rocks[i % 3], M.stone, Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9, 0.7, 0.7, 0.7, grp); }
    this.mesh(G.rocks[1], M.stone, 0, 0.8, 0, 0.6, 0.6, 0.6, grp);
    this.mesh(G.cyl, M.pole, 0, S.pole / 2, 0, 0.12, S.pole, 0.12, grp);
    this.mesh(G.ball, M.up, 0, S.pole + 0.15, 0, 0.25, 0.25, 0.25, grp);
    const flag = new THREE.Group(); grp.add(flag); flag.userData.cloth = this.mesh(G.box, M.flag, 1.2, 0, 0, 2.3, 1.4, 0.08, flag);   // (it turns on the pole)
    const { beam, mark } = Beacon.add(grp, '#ffd21f', 'summit', 15); beam.scale.set(3, 1.1, 3); mark.scale.set(3.2, 3.2, 1);
    const sm = { s, ch, grp, flag, beacon: beam, mark, t: 0, up: this.summitsUp.has(s.key), lift: this.summitsUp.has(s.key) ? 1 : 0 };
    ch.summit = sm; this.summits.set(s.key, sm);
    this.summitLook(sm);
  },
  // the flag: low on the pole and red till it's climbed; then up the pole (lift 0..1) and gold
  summitLook(sm) {
    const S = WORLD.climb.summit; sm.flag.userData.cloth.material = sm.up ? this.summitMats().up : this.summitMats().flag;
    sm.flag.position.y = lerp(1.6, S.pole - 0.8, sm.lift);
  },
  // a player's mech at a summit (within reach of its flag, and not far under it): the flag goes up, once a run
  summitTick(dt) {
    const S = WORLD.climb.summit;
    for (const sm of this.summits.values()) {
      const s = sm.s; sm.t += dt;
      Beacon.show(sm, !sm.up, sm.t);
      sm.flag.rotation.y = Math.sin(sm.t * 2.2) * 0.25;   // it flaps
      if (!sm.up && Game.humans.some((h) => h.mech.state !== 'down' && Math.hypot(h.mech.pos.x - s.x, h.mech.pos.z - s.z) < S.reach && h.mech.pos.y > s.y - S.below)) this.summitUp(sm);
      if (sm.up && sm.lift < 1) { sm.lift = Math.min(1, sm.lift + dt / 1.2); this.summitLook(sm); }
    }
  },
  summitUp(sm) {
    const s = sm.s; sm.up = true; this.summitsUp.add(s.key); this.summitLook(sm); Two.did('summit', { k: s.key });
    for (let k = 0; k < 5; k++) Sparks.burst(s.x + (Math.random() - 0.5) * 8, s.y + 2 + Math.random() * 5, s.z + (Math.random() - 0.5) * 8, 22, SPARK_GLINT, 6);
    Impacts.flash(new V3(s.x, s.y + 5, s.z), 5);
    if (!Game.manual) Sfx.summit();
  },
  summitState(sm) {
    const s = sm.s; return { key: s.key, x: r3(s.x), z: r3(s.z), y: r3(s.y), place: s.place, level: s.level, up: sm.up, lift: r3(sm.lift), beacon: !!sm.beacon.visible, flagY: r3(sm.flag.position.y) };
  },
  // ---- #255: checkpoints (WORLD.checkpoints). A post with a lamp and a flag in every other chunk; reach one and it's your
  // checkpoint; knocked down, the mech reboots there (rebootMech -> cpBack). Nothing is saved ----
  // the spots tried round a chunk's middle, nearest first (ties in a fixed order): the same list every time
  cpOffsets() {
    if (this.cpOff) return this.cpOff;
    const P = WORLD.checkpoints, n = Math.floor(P.out / P.scan), out = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) out.push([i * P.scan, j * P.scan]);
    out.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || a[0] - b[0] || a[1] - b[1]);
    return (this.cpOff = out);
  },
  // loaded chunk ch's checkpoint spot: { key, x, z, level } or null (none in this chunk)
  cpAt(ch) {
    const P = WORLD.checkpoints, C = WORLD.chunk;
    if ((((ch.cx + ch.cz) % P.grid) + P.grid) % P.grid || this.bossAt(ch.cx, ch.cz)) return null;
    const cave = this.cave(ch.cx, ch.cz), ring = this.ringAt(ch.cx, ch.cz), sm = this.summitAt(ch.cx, ch.cz), mx = (ch.cx + 0.5) * C, mz = (ch.cz + 0.5) * C;
    const own = [...ch.obs, ...ch.props.flatMap((p) => p.obs || [])];   // (this chunk's obstacles: its walls and rocks, and its props')
    const ok = (x, z) => Math.hypot(x, z) > P.from && !this.inCave(x, z, -4) && (!cave || Math.hypot(x - cave.mx, z - cave.mz) > WORLD.cave.flat + 4)
      && !this.inTower(x, z, -4) && (!ring || Math.hypot(x - ring.x, z - ring.z) > WORLD.rings.flat + 4) && (!sm || Math.hypot(x - sm.x, z - sm.z) > P.clear)
      && own.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 1.5)
      && (ch.partSpots || []).every(([px, pz]) => Math.hypot(px - x, pz - z) > P.clear) && ch.kits.every((k) => Math.hypot(k.x - x, k.z - z) > P.clear);
    // #271: flat enough (choice 2 B), and the spot it reboots on (back m off, the first side that's clear and flat)
    const flat = (x, z) => !P.flat || this.cpGrade(x, z) <= WORLD.climb.steep;
    const free = (x, z) => own.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + MECH.radius + 0.5) && !this.inTower(x, z, -2) && !this.inCave(x, z, -2) && flat(x, z);
    for (const [dx, dz] of this.cpOffsets()) {
      const x = mx + dx, z = mz + dz; if (!ok(x, z) || !flat(x, z)) continue;
      const b = [[0, P.back], [0, -P.back], [P.back, 0], [-P.back, 0]].find(([bx, bz]) => free(x + bx, z + bz));
      if (b) return { key: ch.key, x, z, bx: x + b[0], bz: z + b[1], level: this.level(x, z) };
    }
    return null;
  },
  // #271: the ground's grade at (x, z): the steepest of four ways across it (along x, along z and the two diagonals), each
  // the rise over climb.span m either side, as climbTick measures a mech's way
  cpGrade(x, z) {
    const s = WORLD.climb.span, d = Math.SQRT1_2; let g = 0;
    for (const [a, b] of [[1, 0], [0, 1], [d, d], [d, -d]]) g = Math.max(g, Math.abs(this.h(x + a * s, z + b * s) - this.h(x - a * s, z - b * s)) / (2 * s));
    return g;
  },
  // #271 (choice 1 C): the loaded post whose safe zone (WORLD.checkpoints.safe m, plus m) (x, z) is in, or null
  cpIn(x, z, m = 0) {
    const S = WORLD.checkpoints.safe + m;
    for (const c of this.cps.values()) if (Math.hypot(x - c.x, z - c.z) < S) return c;
    return null;
  },
  // #271 (choice 1 C): a glitched robot's step from (x0, z0) that ends inside a post's safe zone, nearer the post than it
  // started (or than the zone's edge, from outside it), loses only its inward part: it's put back out at that distance on
  // its new bearing from the post, so it slides round the zone rather than going in, and keeps turning and walking (a chasing
  // one stops at the edge). Its waypoint is dropped only when that's in a zone; roaming, it heads round the zone when its
  // way there crosses it. An obstacle's push wins when the spot it'd go back to is in a rock or wall: it's left where mechTick put it. From
  // outside (or within 1.5 m of the edge) only up to 1.5 m in, so a robot walking along a rock's face by the edge can't edge in a push at a time; from deeper in at any depth
  // (second review: one walking out pressed on a rock between it and the edge was put back into that rock every tick, for
  // good; in there its brain is off, so only a push moves it inwards, and cpLeave takes it round the rock). Never a
  // squadmate, a puppet (the friend's page runs it) or a downed robot. true if it was put back. (Not a push in separate(): a
  // player driving to the post would be held off it by a robot put back in front of them; cpLeave walks a robot pushed in
  // back out.)
  cpKeep(r, x0, z0) {
    if (r.state !== 'glitched' || r.net || Game.squad.includes(r)) return false;
    // (third review: nor one cpLeave is walking out of a tower's door, on its way there: that way may lie nearer the post)
    if (r.ai?.cpOut?.door && this.inTower(x0, z0, 0)) return false;
    const c = this.cpIn(r.pos.x, r.pos.z); if (!c) return false;
    const d = Math.hypot(r.pos.x - c.x, r.pos.z - c.z), d0 = Math.min(Math.hypot(x0 - c.x, z0 - c.z), WORLD.checkpoints.safe);
    if (d >= d0 - 1e-6) return false;
    let ux = r.pos.x - c.x, uz = r.pos.z - c.z, u = d;
    if (u < 1e-6) { ux = x0 - c.x; uz = z0 - c.z; u = Math.hypot(ux, uz) || 1; }
    let k = d0, x = c.x + ux / u * k, z = c.z + uz / u * k;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r.spec.radius - 1e-3)) {
      // (the obstacle wins, but only so far: never more than 1.5 m in past the edge that way, so a robot walking along a
      // rock's face by the edge can't edge in a push at a time)
      const edge = WORLD.checkpoints.safe - 1.5; if (d0 < edge || d >= edge) return false;
      k = edge; x = c.x + ux / u * k; z = c.z + uz / u * k;
    }
    r.pos.x = x; r.pos.z = z; r.pos.y = groundH(x, z);
    // (a roaming one whose way to its waypoint lies across the zone heads round the zone instead, to a spot 6 m past the edge
    // 0.8 rad on round towards that waypoint's side (or the nearest such spot that it has a clear line to, a rock on the
    // edge in the way; that way round first): else it slid on round the edge, pressed on it, for the 25 s it gives a
    // waypoint, and its next one, round its home on the far side, was across too)
    const across = (w) => { const sx = w.x - x, sz = w.z - z, L2 = sx * sx + sz * sz || 1, t = clamp(((c.x - x) * sx + (c.z - z) * sz) / L2, 0, 1); return Math.hypot(x + sx * t - c.x, z + sz * t - c.z) < WORLD.checkpoints.safe; };
    const round = (w) => {
      const a = Math.atan2(z - c.z, x - c.x), s = wrapAngle(Math.atan2(w.z - c.z, w.x - c.x) - a) < 0 ? -1 : 1, S = WORLD.checkpoints.safe;
      let first = null;
      for (const side of [s, -s]) for (const [b, R] of [[0.8, S + 6], [0.6, S + 9], [1.1, S + 6], [0.4, S + 12]]) {
        const p = { x: c.x + Math.cos(a + side * b) * R, z: c.z + Math.sin(a + side * b) * R }; first ||= p;
        if (this.cpRoom(x, z, p.x, p.z, r.spec.radius + 1) >= 0) return p;
      }
      return first;
    };
    const roaming = r.ai?.mode === 'roam';
    if (r.ai?.wp) { if (roaming && across(r.ai.wp)) { r.ai.wp = round(r.ai.wp); r.ai.wpT = 25; } else if (this.cpIn(r.ai.wp.x, r.ai.wp.z)) r.ai.wp = null; }
    const sw = r.swarm != null && Game.swarms[r.swarm]; if (sw?.wp) { if (roaming && across(sw.wp)) sw.wp = round(sw.wp); else if (this.cpIn(sw.wp.x, sw.wp.z)) sw.wp = null; }
    r.cpKept = (r.cpKept || 0) + 1;
    return true;
  },
  // #271 (choice 1 C): a glitched robot inside a post's safe zone (pushed in, tunnelled in, or there before the post's chunk
  // loaded) walks out, to a few m past the edge, as leave() walks one out of a tower; it doesn't attack on its way out (a
  // Sniper pushed in by the post doesn't camp it), and its brain has it again once it's out. true while it's walking out
  // (its brain is skipped). A hair inside the edge, where cpKeep and cpHopStop leave one, doesn't count. Its way out (second
  // review): the nearest bearing to straight out whose line to past the edge clears every rock and wall (cpWay), kept till
  // it's out; when it's got no nearer that way's end in 1.5 s (2.5 s for a new way, to turn; wedged between two rocks), the
  // next clear bearing round from that. Steered straight at it, not bent by avoid() (its bends cancel out between two rocks)
  cpLeave(r) {
    if (r.state !== 'glitched' || r.net || Game.squad.includes(r) || r.air || !r.ai) return false;
    const ai = r.ai, c = this.cpIn(r.pos.x, r.pos.z, -1e-3);
    if (!c) { if (ai.cpOut) { ai.cpOut = null; ai.wp = null; } ai.cpNoDoor = false; return false; }   // (out: its brain picks where to go next)
    // (third review: one in a tower whose corner reaches into the zone heads out of the tower's door first, as leave() does;
    // every bearing from in there ends in the tower or hits its wall, so it leaned on the wall for good. Once out of the
    // tower, if it's still in the zone, it walks out of that as below. Getting no nearer the door's way as below (something
    // in the doorway), it takes the ways out of the zone in turn instead, till it's out of the zone)
    const out = !ai.cpNoDoor && this.inTower(r.pos.x, r.pos.z, 0) && this.wayOut(r.pos.x, r.pos.z, r.spec.radius);
    let o = ai.cpOut;
    if (out) { if (!o?.door || o.c !== c || Math.hypot(o.x - out.x, o.z - out.z) > 0.1) o = { c, k: -1, x: out.x, z: out.z, best: Math.hypot(out.x - r.pos.x, out.z - r.pos.z), t: 2.5, door: true }; }
    else if (o && (o.c !== c || o.door)) o = null;
    if (o) { const g = Math.hypot(o.x - r.pos.x, o.z - r.pos.z); o.t -= 0.05; if (g < o.best - 0.5) { o.best = g; o.t = 1.5; } else if (o.t <= 0) { if (o.door) ai.cpNoDoor = true; o = this.cpWay(r, c, o.k + 1, o.m); } }
    if (!o) o = this.cpWay(r, c, 0);
    ai.cpOut = o; ai.wp = null; if (ai.aimT) ai.aimT = 0;
    const dx = o.x - r.pos.x, dz = o.z - r.pos.z, err = wrapAngle(Math.atan2(-dx, -dz) - r.legHeading);
    r.input.throttle = Math.abs(err) > 1.2 ? 0.15 : 0.8; r.input.turn = clamp(-err * 2.5, -1, 1);
    r.input.boost = false; r.input.attack = false; r.input.aimYaw = r.legHeading;
    r.cpLeft = (r.cpLeft || 0) + 1;
    return true;
  },
  // #271 (second review): robot r's way out of post c's safe zone: the from-th clear bearing (from 0, the nearest to straight
  // out from the post, then 30 degrees either side, 60, 90, and on round) whose line from r to safe + 3 m out on it misses every
  // obstacle by r's radius plus half a metre (cpRoom: any it's already that close to only if the line doesn't take it any
  // closer) and doesn't end in a tower or cave. Past the last clear one it starts again from the first; none clear, the clearest
  cpWay(r, c, from, was) {
    const S = WORLD.checkpoints.safe + 3, R = r.spec.radius + 0.5, px = r.pos.x, pz = r.pos.z;
    let ux = px - c.x, uz = pz - c.z; const u = Math.hypot(ux, uz);
    if (u < 1e-3) { ux = -Math.sin(r.legHeading); uz = -Math.cos(r.legHeading); } else { ux /= u; uz /= u; }
    const ways = [], back = [], all = [];
    for (let i = 0; i < 12; i++) {
      const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a), wx = ux * ca - uz * sa, wz = ux * sa + uz * ca;
      // (the spot S m out from the post along that bearing's line from the robot)
      const b = (px - c.x) * wx + (pz - c.z) * wz, q = (px - c.x) ** 2 + (pz - c.z) ** 2, t = -b + Math.sqrt(Math.max(0, b * b - q + S * S));
      const x = px + wx * t, z = pz + wz * t, g = this.cpRoom(px, pz, x, z, R);
      if (g >= 0) (i < 7 ? ways : back).push({ x, z }); all.push({ x, z, g });
    }
    // (a bearing more than 90 degrees off straight out takes it nearer the post: cpKeep keeps only its sideways part, so it
    // slides round the zone; only when nothing outwards is clear. None clear at all: every bearing in turn, the clearest
    // first (third review: it took the clearest one alone, every time, and a Knight among rocks, or a robot behind a
    // tower's wall, leaned on the same spot for good))
    // (coming to that from a clear way, it starts at the clearest, not at the count it had got to)
    all.sort((a, b) => b.g - a.g);
    const m = ways.length ? 'ways' : back.length ? 'back' : 'all', W = m === 'ways' ? ways : m === 'back' ? back : all;
    const k = (m === 'all' && was !== 'all' ? 0 : from) % W.length, w = W[k];
    return { c, k, m, x: w.x, z: w.z, best: Math.hypot(w.x - px, w.z - pz), t: 2.5 };
  },
  // #271 (second review): how clear the line from (px, pz) to (x, z) is for a body R m round: under 0 when it comes within R
  // of an obstacle, or nearer one it's already that close to than it is now, or ends in a tower or cave
  cpRoom(px, pz, x, z, R) {
    if (this.inTower(x, z, -1) || this.inCave(x, z, -1)) return -100;
    const sx = x - px, sz = z - pz, L2 = sx * sx + sz * sz || 1, L = Math.sqrt(L2); let g = Infinity;
    for (const o of obstacles) {
      const ox = o.x - px, oz = o.z - pz; if (Math.abs(ox) > L + o.r + R || Math.abs(oz) > L + o.r + R) continue;
      const t = clamp((ox * sx + oz * sz) / L2, 0, 1), m = Math.hypot(ox - sx * t, oz - sz * t);
      g = Math.min(g, m - Math.min(o.r + R, Math.hypot(ox, oz) - 0.05));
    }
    return g;
  },
  // #271 (choice 1 C): a glitched Bouncer's hop from (x0, z0) to (x1, z1) that goes into a post's safe zone: the spot at its
  // edge where it comes down instead (hopStop's way at a tower); one that starts in a zone comes down where it is unless the
  // hop takes it further out. null when its way is clear
  cpHopStop(r, x0, z0, x1, z1) {
    if (r.state !== 'glitched' || r.net || Game.squad.includes(r)) return null;
    const S = WORLD.checkpoints.safe; let tu = Infinity;
    for (const c of this.cps.values()) {
      const d0 = Math.hypot(x0 - c.x, z0 - c.z);
      // (one stood on the edge, where the last hop put it, counts as in: the line's way in there works out a hair before
      // its start, u < 0, and its next hop went straight in)
      if (d0 < S + 1e-3) { if (Math.hypot(x1 - c.x, z1 - c.z) < d0) tu = 0; continue; }
      const dx = x1 - x0, dz = z1 - z0, fx = x0 - c.x, fz = z0 - c.z, A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), Cc = fx * fx + fz * fz - S * S, D = B * B - 4 * A * Cc;
      if (A < 1e-9 || D < 0) continue;
      const u = (-B - Math.sqrt(D)) / (2 * A); if (u >= 0 && u <= 1 && u < tu) tu = u;
    }
    return tu === Infinity ? null : { x: x0 + (x1 - x0) * tu, z: z0 + (z1 - z0) * tu };
  },
  cpMats() {
    if (this.CM) return this.CM;
    this.CM = { post: mat('#c9ced6', { roughness: 0.4, metalness: 0.7 }), base: mat('#4a5266', { roughness: 0.7, metalness: 0.5 }),
      off: glowMat('#3fb4ff', 1.2), on: glowMat('#3dff7a', 1.8) };
    return this.CM;
  },
  // build chunk ch's checkpoint post (if it has one): a base, the post, its lamp and flag (blue till it's reached, then
  // green), and a beacon over it till it's reached
  cpFor(ch) {
    const c = this.cpAt(ch); if (!c) return;
    const P = WORLD.checkpoints, M = this.cpMats(), G = this.G, grp = new THREE.Group(), y = this.h(c.x, c.z);
    grp.position.set(c.x, y, c.z); ch.group.add(grp);
    this.mesh(G.cyl, M.base, 0, 0.15, 0, 2.2, 0.3, 2.2, grp);
    this.mesh(G.cyl, M.post, 0, P.post / 2, 0, 0.16, P.post, 0.16, grp);
    const lamp = this.mesh(G.ball, M.off, 0, P.post + 0.3, 0, 0.55, 0.55, 0.55, grp);
    const flag = this.mesh(G.box, M.off, 0.85, P.post - 0.6, 0, 1.5, 0.9, 0.08, grp);
    const { beam, mark } = Beacon.add(grp, '#3fb4ff', 'flag', 12); beam.scale.set(2.2, 1, 2.2); mark.scale.set(2.6, 2.6, 1);
    const cp = { ...c, y, ch, grp, lamp, flag, beacon: beam, mark, t: 0, on: null };
    ch.cp = cp; this.cps.set(c.key, cp);
    this.cpLook(cp);
  },
  cpLook(cp) {
    const on = this.cpReached.has(cp.key); if (cp.on === on) return; cp.on = on;
    const m = on ? this.cpMats().on : this.cpMats().off; cp.lamp.material = m; cp.flag.material = m; Beacon.show(cp, !on, cp.t);
  },
  // a running player's mech within reach of a post: it's that player's checkpoint now
  cpTick(dt) {
    const P = WORLD.checkpoints;
    for (const cp of this.cps.values()) {
      cp.t += dt; Beacon.show(cp, !this.cpReached.has(cp.key), cp.t);
      cp.flag.rotation.y = Math.sin(cp.t * 2.2) * 0.25;
      const cur = Game.humans.some((h) => h.checkpoint?.key === cp.key); cp.lamp.scale.setScalar(0.55 * (cur ? 1 + 0.15 * Math.sin(cp.t * 5) : 1));
      for (const h of Game.humans) if (h.mech.state !== 'down' && h.checkpoint?.key !== cp.key && Math.hypot(h.mech.pos.x - cp.x, h.mech.pos.z - cp.z) < P.reach) this.cpReach(h, cp);
    }
  },
  cpReach(h, cp) {
    h.checkpoint = { key: cp.key, x: cp.x, z: cp.z, bx: cp.bx, bz: cp.bz }; h.cpN = (h.cpN || 0) + 1;
    this.cpReached.add(cp.key); this.cpLook(cp);
    Sparks.burst(cp.x, cp.y + WORLD.checkpoints.post, cp.z, 30, SPARK_GLINT, 6); Impacts.flash(new V3(cp.x, cp.y + 3, cp.z), 3);
    if (h.idx === 0) cpToast();
    if (!Game.manual) Sfx.checkpoint();
  },
  // player h's mech, rebooting in the world with a checkpoint reached: it comes back there, its squad beside and behind it
  // (as Two.beside brings a squad along), the chunks round it loaded at once
  cpBack(h) {
    const k0 = h.checkpoint, m = h.mech; if (!k0) return false;
    const c = { x: k0.bx ?? k0.x, z: k0.bz ?? k0.z + WORLD.checkpoints.back };   // (beside the post, not in it: #271: on its clear, flat side, cpAt's)
    m.pos.set(c.x, 0, c.z); this.update(true);
    m.pos.y = groundH(c.x, c.z); m.hop = null; m.speed = 0; m.turnVel = 0; m.push.set(0, 0, 0);
    Game.squad.forEach((r, k) => {
      let x = c.x, z = c.z;
      for (let t = 0; t < 12; t++) {
        const a = m.legHeading + Math.PI + (k - 1) * 0.7 + (t ? (Math.random() - 0.5) * 1.6 : 0), d = 7 + (t ? Math.random() * 4 : 0);
        x = c.x - Math.sin(a) * d; z = c.z - Math.cos(a) * d;
        if (!obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5) && !this.inTower(x, z, -2) && !this.inCave(x, z)) break;
      }
      r.pos.set(x, groundH(x, z) + (r.lift || 0), z); r.speed = 0; r.push?.set(0, 0, 0);
    });
    if (h.rig) h.rig.snap = true;
    h.cpBacks = (h.cpBacks || 0) + 1;
    return true;
  },
  cpState(cp) { return { key: cp.key, x: r3(cp.x), z: r3(cp.z), bx: r3(cp.bx), bz: r3(cp.bz), y: r3(cp.y), level: cp.level, reached: this.cpReached.has(cp.key), lamp: cp.on ? 'green' : 'blue', beacon: !!cp.beacon.visible }; },
  // what the hooks see
  status() {
    const glitched = Game.robots.filter((r) => r.wkey && r.state === 'glitched').length, p = Game.humans[0]?.mech.pos;
    return { on: !!Game.world, pick: WorldPick.on, shown: WorldPick.shown, chunks: this.chunks.size, live: this.live.size, glitched, worldRobots: Game.robots.filter((r) => r.wkey).length,
      robots: Game.robots.length, found: this.foundN(), broken: this.broken.size, gone: this.gone.size, obstacles: obstacles.length, props: Props.list.length, hidden: Hidden.list.length,
      parts: Hidden.list.filter((q) => q.wkey && !q.found).map((q) => ({ x: r3(q.x), z: r3(q.z), part: q.part, wkey: q.wkey })),
      kits: [...this.chunks.values()].flatMap((ch) => ch.kits.filter((k) => Kits.list.includes(k)).map((k) => ({ x: r3(k.x), z: r3(k.z), wkey: k.wkey, level: k.level, mend: k.mend }))),   // #191
      saved: worldTaken(Facts.rec).length,   // #189: the world parts whoever is playing has picked up, saved in their record
      goneSaved: worldGone(Facts.rec).length, brokenSaved: worldBroken(Facts.rec).length,   // #198: robots beaten, props smashed, saved
      propKeys: Props.list.filter((q) => q.wkey).map((q) => q.wkey),   // #198: the world props standing (their keys)
      towers: [...this.chunks.values()].reduce((n, ch) => n + ch.towers.length, 0), antennas: [...this.chunks.values()].reduce((n, ch) => n + ch.towers.filter((t) => t.antenna).length, 0),
      caves: [...this.chunks.values()].reduce((n, ch) => n + ch.caves.length, 0),
      // #167 slice 4: the people in the loaded towers, and the tower player 1 is in (or at the door of), if any
      people: [...this.chunks.values()].reduce((n, ch) => n + ch.towers.reduce((k, t) => k + t.people.length, 0), 0),
      inTower: p ? this.inTower(p.x, p.z, -WORLD.inside.ghost)?.key ?? null : null,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, place: p ? this.place(p.x, p.z) : null, at: p ? { x: r3(p.x), z: r3(p.z) } : null,
      fog: [scene.fog.near, scene.fog.far], meadow: !!Meadow.ground?.parent,
      dark: this.darkState(),   // #167 slice 6: player 1's depth in a cave, the daylight left, the headlights
      // #167 slice 2: player 1's level and its toughness; the boss groups out
      level: p ? this.level(p.x, p.z) : null, tough: p ? r3(this.tough(this.level(p.x, p.z)) * Waves.health()) : null,
      bosses: [...this.live.entries()].filter(([, l]) => l.boss).map(([key, l]) => ({ key, type: l.boss, n: l.length, ids: l.map((r) => r.id) })),
      // #194: the Ninja crews out (the Ninja, its minions, the level it came out at); the levels the Copier has come for this run
      crews: [...this.live.entries()].filter(([, l]) => l[0]?.type === 'ninja').map(([key, l]) => ({ key, level: l[0].wlevel, minions: l.filter((r) => r.type === 'minion').length, ids: l.map((r) => r.id) })),
      copied: [...this.copied].sort((a, b) => a - b),
      // #167 slice 3: the rings loaded, and how many won this run
      rings: [...this.rings.values()].map((g) => this.ringState(g)), ringsWon: this.ringsWon.size,
      ringsSaved: worldRings(Facts.rec).length,   // #200: the rings whoever is playing has won, saved in their record
      // #167 slice 5: the summits loaded and how many climbed this run; player 1 on the slopes (grade along its way, × its
      // walk, clambering 0..1)
      summits: [...this.summits.values()].map((sm) => this.summitState(sm)), summitsUp: this.summitsUp.size,
      // #255: the checkpoint posts loaded, how many reached this run, and player 1's checkpoint (null: none yet)
      checkpoints: [...this.cps.values()].map((c) => this.cpState(c)), cpReached: this.cpReached.size,
      checkpoint: Game.humans[0]?.checkpoint ? { ...Game.humans[0].checkpoint } : null,
      climb: Game.humans[0] ? { grade: r3(Game.humans[0].mech.grade || 0), k: r3(Game.humans[0].mech.climbK ?? 1), on: r3(Game.humans[0].mech.climb || 0), y: r3(Game.humans[0].mech.pos.y) } : null };
  },
};
const W_COL = { dirt: new THREE.Color('#7a6a4a'), rock: new THREE.Color('#8a8a8e'), rust: new THREE.Color('#a8673a'), sandDark: new THREE.Color('#c9a35e'), snow: new THREE.Color('#f4f8fb'), cave: new THREE.Color('#3e3a44') };
// the found count (the HUD's and the pause menu's): found / all in the meadow; in the endless world, how many found
// #255: the checkpoint toast (player 1's): the flag, then the word, for WORLD.checkpoints.toast ms
function cpToast() {
  const el = $('cpToast'); clearTimeout(cpToast.t);
  el.innerHTML = `<span class="ic">${icon('flag')}</span><span>Checkpoint!</span>`;
  el.classList.add('on'); cpToast.t = setTimeout(() => el.classList.remove('on'), WORLD.checkpoints.toast);
  cpToast.n = (cpToast.n || 0) + 1; cpPlace();
}
// #271: the checkpoint toast sits just below the aim reticle; while the friend's toast is up and reaches down that far (a
// long two-line message on a short or narrow screen), it sits just below that instead, so the two never cover each other
function cpPlace() {
  const el = $('cpToast'), tw = $('twToast'); if (!el) return; el.style.top = '';
  if (!el.classList.contains('on') || !tw?.classList.contains('on')) return;
  const b = Math.ceil(tw.getBoundingClientRect().bottom) + 8; if (el.getBoundingClientRect().top < b) el.style.top = b + 'px';
}
const foundText = () => Game.world ? String(World.foundN()) : `${Hidden.list.filter((q) => q.found).length}/${Hidden.list.length}`;

