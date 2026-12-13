'use strict';
// ===========================================================================
// Tuning. Metres and seconds. The mech is heavy: it gathers speed slowly,
// tops out, and every footfall lands with a thud and a camera shake.
// ===========================================================================
const SIM_HZ = 60, DT = 1 / SIM_HZ, MAX_STEPS = 8;
const MECH = {
  topSpeed: 5.5,      // forward cap (m/s)
  backSpeed: 2.4,     // reverse cap
  accel: 1.9,         // m/s^2 speeding up
  brake: 3.4,         // m/s^2 slowing down
  legTurn: 0.95,      // rad/s the legs can turn
  torsoTurn: 2.4,     // rad/s the torso can swing to the aim
  stride: 3.2,        // metres per footfall
  radius: 2.3,
};
const WORLD_R = 115;
// G1 tougher mechs: 150 (was 100). Enemy damage is unchanged, so a full-speed Charger ram (20) takes
// 8 to power it down (was 5) and a Sniper round (12) 13 (was 9). Starting values, tuned at the playtest.
const MECH_HEALTH = 150;
// Weapons. The cannon fires bullets; punch and kick are melee swings that land
// at `strike` seconds in. Punch follows the torso, kick follows the legs.
// The cannon fires short bursts while fire is held: `burst` rounds `cool` apart,
// then a `rest`. That keeps the old 10 dmg / 0.16 s rate (62.5 a second).
const WEAPON = {
  gun:   { ic: 'gun', dmg: 10, cool: 0.075, burst: 3, rest: 0.33, speed: 280, range: 95, push: 0.8 },
  punch: { ic: 'punch', dmg: 22, cool: 0.55, strike: 0.16, dur: 0.5, reach: 3.4, arc: 0.85, push: 6 },
  kick:  { ic: 'boot', dmg: 34, cool: 0.9, strike: 0.32, dur: 0.85, reach: 3.2, arc: 0.7, push: 12 },
  // The electromagnetic pulse (a starting weapon, from the left-arm pod): a crackling ball that
  // does little damage but loads `shock` into a robot's electronics. At ROBOT.shockMax it shuts
  // down mostly intact. Shock drains at ROBOT.shockFade a second, so it takes hits close together.
  em:    { ic: 'em', dmg: 4, cool: 0.5, speed: 90, range: 55, push: 0.4, shock: 40 },
  // The rail gun (locked until a part that `unlocks: 'rail'` is taken): fire starts a `charge`,
  // then one long straight shot that passes through every robot along it (`range` metres, or
  // until it meets the ground, a rock or a tree), then `cool`.
  rail:  { ic: 'rail', dmg: 60, cool: 1.6, charge: 0.8, range: 140, push: 3, locked: true },
};
const WEAPONS = ['gun', 'punch', 'kick', 'em', 'rail'];
const AIM_ASSIST = 0.2;      // rad: the cannon locks onto a robot this close to the torso aim
// Robots' own attacks. They aren't player weapons (no slot, no __rb.fire), but they land
// through the same hitRobot / hurtMech paths and count in a robot's `hits` by key.
// dmg is what a glitched robot does to a player; allyDmg what a squadmate does to a robot.
const ROBOT_HITS = {
  snipe: { dmg: 12, allyDmg: 20, speed: 130, range: 100, push: 1.5 },   // a Sniper's round: slower than the cannon, so it can be dodged
  zap:   { dmg: 3, push: 0 },                                          // a drone diving in
  stomp: { dmg: 8, combo: 5, allyDmg: 18, push: 4 },                   // a Bouncer landing; each bounce before it adds `combo`
  ram:   { allyDmg: 20, push: 8 },                                     // G3: a squadmate Charger ramming a robot (ALLY_RAM)
  // #120: a glitched Ninja's combo kicks and a minion's kick (NINJA.kick.dmg / NINJA.minion.dmg), and a squadmate
  // flanker's kick on a robot (NINJA.flank.allyDmg; a fixed minion's NINJA.flank.mini.allyDmg)
  nkick: { push: 3 },
  flank: { push: 5 },
  // #121: a clone's attacks: the player's own weapons, as the clone fires them at a player or a squadmate (their damage is
  // the player's × COPIER.clone.dmg; their knock-back the weapon's × COPIER.clone.push)
  cgun: { push: WEAPON.gun.push * 0.5 }, cem: { push: WEAPON.em.push * 0.5 }, crail: { push: WEAPON.rail.push * 0.5 },
  cpunch: { push: WEAPON.punch.push * 0.5 }, ckick: { push: WEAPON.kick.push * 0.5 },
  // #122: the Knight's sword swipe and its axe throw, on a player or a squadmate (their damage and knock-back: KNIGHT.sword /
  // KNIGHT.axe)
  sword: { push: 10 }, axe: { push: 6 },
  // #141: the Centipede's laser, crunch and dig (their damage and knock-back: CENTIPEDE.laser / .crunch / .dig)
  laser: { push: 3 }, crunch: { push: 9 }, dig: { push: 8 },
  // #355: Razor's stomp shockwave, its gun rounds (Bullets: their speed, range and damage) and its smash (their damage and
  // knock-back: RAZOR.stomp / .shoot / .smash)
  rstomp: { push: 12 }, rshot: { dmg: 30, speed: 70, range: 95, push: 5 }, rsmash: { push: 6 },
};
const ROBOT = {
  downTime: 12,              // seconds a beaten robot stays powered down
  warnTime: 3,               // ...the last of which it blinks before rebooting
  rebootHealth: 0.5,         // fraction of health it comes back with
  alert: 10,                 // seconds a hit robot hunts its attacker, however far away
  shockMax: 100,             // electromagnetic shock that shuts a robot down
  shockFade: 20,             // shock drained a second
};
// Damage affects repair. Each robot remembers how it was beaten: the damage it took since it
// last booted, by weapon (r.harm). When it powers down that sets its faults:
//   wear  = sum of harm[w] * weight[w] / maxHealth  (an electromagnetic shutdown halves it: `em`)
//   wires = 1 + round(wear * 2), from 1 to 4      (plugs to connect in the Quick Fix)
//   burnt = 1 at wear >= burnt[0], 2 at >= burnt[1] (charred plugs: a 🔌 from the bag swaps one,
//           or `scrub` taps strip it clean, so a fix never needs a part)
// e.g. bullets 1.4 -> 4 wires + 1 burnt; a kick 1.6 -> 4 + 1; setup 1 -> 3 + 0 (as before faults);
// a punch 0.6 -> 2 + 0; a pure electromagnetic shutdown 0 -> 1 wire.
const FAULTS = {
  weight: { em: 0, punch: 0.6, setup: 1, gun: 1.4, snipe: 1.4, kick: 1.6, stomp: 1.6, rail: 2, flank: 1.6,   // (#120: a flanker's kick, as a kick)
    cgun: 1.4, cpunch: 0.6, ckick: 1.6, crail: 2, cem: 0,   // (#121: a clone's hits on a squadmate, as the weapon's own)
    sword: 1.4, axe: 1.6,                                   // (#122: the Knight's, on a squadmate: a cut, and a blow to the legs)
    laser: 2, crunch: 1.4, dig: 1.6,                        // (#141: the Centipede's: a burn like a rail shot, a cut, and a blow from under)
    rstomp: 1.6, rshot: 1.4, rsmash: 1.6 },                 // (#355: Razor's: a blow to the legs, rounds, and a blow like a kick)
  em: 0.5, burnt: [1.2, 1.8], scrub: 3,
};
// Fix it or take the parts. A downed robot within promptRange shows the choice.
// While a player has a robot's Quick Fix open its reboot clock holds (the world
// keeps running); walking past keepRange drops the repair and the clock runs again.
// Taking parts: the player picks up to takeMax of the robot's parts; the rest is scrapped.
const REPAIR = { wires: 3, promptRange: 11, keepRange: 16, squadMax: 3, takeMax: 2 };
// Every kind of part, by id. A robot type lists the ids it is built from
// (ROBOT_TYPES[type].parts); the same kind from two robot types stacks in the bag.
// `fixes` is what the part can mend on the player's own mech (read by self-repair,
// e.g. armour for hull damage). A type-only part can later carry `unlocks: '<weapon>'`.
const PARTS = {
  armour:  { icon: '🛡️', ic: 'armour', hex: '#8a5cff', fixes: 'hull' },     // armour plate
  battery: { icon: '🔋', ic: 'battery', hex: '#3ee07a', fixes: 'power' },
  motor:   { icon: '⚙️', ic: 'motor', hex: '#ff8a1f', fixes: 'legs' },     // leg motor
  wiring:  { icon: '🔌', ic: 'wiring', hex: '#56B4E9', fixes: 'wiring' },
  ram:     { icon: '🐏', ic: 'ram', hex: '#c9ced8', fixes: null },        // the Charger's ram
  scope:   { icon: '🔭', ic: 'scope', hex: '#ff5fa2', fixes: null, unlocks: 'rail' },   // the Sniper's scope; only a Sniper carries one
  rotor:   { icon: '🌀', ic: 'rotor', hex: '#ffd83d', fixes: null },        // a drone's rotor
  spring:  { icon: '➰', ic: 'spring', hex: '#9f7bff', fixes: null },        // the Bouncer's coil spring
  jetboots: { icon: '🥷', ic: 'jetboots', hex: '#a6e22e', fixes: null },     // #120: the Ninja's jet boots
  // #122: the Knight's sword, its rare part: only fixing the Knight gives one (it isn't among the parts it can be taken apart
  // for). A trophy for the 🏆 wall: it buys nothing yet
  sword: { icon: '⚔️', ic: 'sword', hex: '#ffd21f', fixes: null },
  // #123: the satellite's solar panel, its own part (it carries one; taking a beaten satellite apart gets it). A fixed
  // satellite's 🤖 job boost costs them (SQUAD_JOB.satellite)
  solar: { icon: '🔆', ic: 'solar', hex: '#3f8cff', fixes: null },
  // #141: the Centipede's saw (its serrated CRUNCH blade), its rare part: only fixing the Centipede gives one (Q4 A). A trophy
  // for the 🏆 wall: it buys nothing yet
  saw: { icon: '🪚', ic: 'saw', hex: '#ff7a1a', fixes: null },
  // #355: Razor's saw blade (one of its spinning discs), its rare part: only fixing Razor gives one. A trophy for the 🏆 wall:
  // it buys nothing yet
  blade: { icon: '💿', ic: 'blade', hex: '#e0283c', fixes: null },
};
// Getting hearts back. Damage lands in areas of the mech (AREAS); its health is
// always maxHealth minus the damage in every area, so every heal mends areas too
// (B2: except after a leg swap onto a smaller shape or, #68, a switch to a child with less energy, which can leave more damage than that: see applyUpgrades).
//  - parts: fast. One part mends up to `part` health in the area its `fixes` names.
//  - ally: slower. A squadmate within allyRange mends allyRate health a second while
//    no glitched robot is within safeRange (a powered-down mech is mended regardless).
//  - kit: fastest. Walking onto a kit mends `kit` health at once; it's used up.
//    `kits` lie tucked beside trees; a robot drops one the first time it's beaten.
const AREAS = ['hull', 'legs', 'power', 'wiring'];
const AREA_IC = { hull: 'torso', legs: 'legs', power: 'power', wiring: 'wire' };   // I1: each area's icon
// where each kind of hit lands: a Sniper's round on the hull, a drone's zap in the power and
// wiring (so 🔋 and 🔌 have something to mend), a Bouncer's stomp mostly in the legs
// (#120: a Ninja's or a minion's kick mostly in the legs too)
// (#121: a clone's kick mostly in the legs, its pulse in the power and wiring; its rounds, rail and punch on the hull)
const HIT_AREAS = { hit: { hull: 1 }, ram: { hull: 0.5, legs: 0.5 }, snipe: { hull: 1 }, zap: { power: 0.5, wiring: 0.5 }, stomp: { hull: 0.4, legs: 0.6 }, nkick: { hull: 0.4, legs: 0.6 }, flank: { hull: 0.4, legs: 0.6 },
  ckick: { hull: 0.4, legs: 0.6 }, cem: { power: 0.5, wiring: 0.5 },
  axe: { hull: 0.3, legs: 0.7 },   // (#122: the Knight's axe comes along the ground: mostly the legs; its sword, the hull)
  laser: { hull: 0.5, power: 0.5 }, crunch: { hull: 0.7, legs: 0.3 }, dig: { hull: 0.3, legs: 0.7 },   // (#141: the Centipede's: its laser burns, its dig comes up from under)
  rstomp: { hull: 0.2, legs: 0.8 }, rshot: { hull: 1 }, rsmash: { hull: 0.6, legs: 0.4 } };   // (#355: Razor's: its stomp's shockwave along the ground, its rounds, its smash)
// #167 slice 8: where a player's weapon lands on the friend's mech in a Battle (the rounds, rail and punch on the hull)
const BATTLE_AREAS = { gun: 'hit', rail: 'hit', punch: 'hit', kick: 'nkick', em: 'cem' };
const HEAL = { part: 25, allyRate: 5, allyRange: 15, safeRange: 30, kit: 75, kitReach: 3.5, kits: 6 };
const HEAL_IC = { parts: 'wrench', ally: 'robot', kit: 'kit', reboot: 'wiring' };   // I1: each heal's icon (the HUD's +N pop)
// G2: mech upgrades, bought in the garage's 🦾 tab. Each costs UPGRADE.cost of its part per level, taken
// from the bag (the same bag self-repair spends), and each shows on the mech. id = the part it costs.
//   armour  🛡️ +25 energy a level (150 → 250)          motor  ⚙️ +8% top speed a level
//   battery 🔋 weapons recharge 10% faster a level     wiring 🔌 self-repair mends 10 more a part, a level
//   spring  ➰ level 1 adds a jump, level 2 higher      ram    🐏 the kick does 25% more damage a level
//   jetboots 🥷 (#120) NINJA.boots: the kick +15% and top speed +6% a level (added to the ram plate's and the motors')
//   (#120: the jet boots count toward no body section's tier (BODY_SECTIONS): adding their levels to a section's total
//   would lower the tier a record already shows)
// fx = what a level does, as an icon (shown on its card). Saved per child in rec.garage.upgrades.
const UPGRADES = [
  { id: 'armour', name: 'Armour plating', max: 4, fxIc: '{energy}+25', alias: ['armor', 'plating', 'energy'] },
  { id: 'motor', name: 'Leg motors', max: 3, fxIc: '{speed}+8%', alias: ['motors', 'legs', 'speed'] },
  { id: 'battery', name: 'Power cells', max: 3, fxIc: '{timer}+10%', alias: ['cells', 'power', 'recharge'] },
  { id: 'wiring', name: 'Wiring harness', max: 2, fxIc: '{wrench}+10', alias: ['harness', 'mend'] },
  { id: 'spring', name: 'Spring legs', max: 2, fxIc: '{jump}', alias: ['springs', 'jump'] },
  { id: 'ram', name: 'Ram plate', max: 2, fxIc: '{boot}+25%', alias: ['ramplate', 'kick'] },
  // #120: the Ninja's jet boots: kick and speed (NINJA.boots), after the others so every card keeps its place
  { id: 'jetboots', name: 'Jet boots', max: 2, fxIc: '{boot}{speed}', alias: ['boots', 'jet boots', 'jet-boots', 'ninja'] },
];
// jump: how high each spring level jumps (m; level 0 can't); gravity pulls the mech back down (m/s²). #46: gravity was
// 22; lighter, the same heights hang longer, so a running jump carries the mech further (level 1 over a fence: #46)
const UPGRADE = { cost: 2, energy: 25, speed: 0.08, recharge: 0.1, mend: 10, kick: 0.25, jump: [0, 2.6, 4.2], gravity: 12 };
const upgradeOf = (n) => { const s = String(n ?? '').toLowerCase(); return UPGRADES.find((U) => U.id === s || U.alias.includes(s) || U.name.toLowerCase() === s || PARTS[U.id].icon === n) || null; };
// G4: advanced parts. Every 9 facts Mastered (of the 45) unlocks one that no robot drops (at = the milestone). They're
// latched per child in rec.garage.unlocks (ids, in this order): a fact slipping back from Mastered never takes one
// away, and a parent's reset keeps them (it keeps the garage). rec.garage.fresh = ones earned but not yet cheered in
// the garage. Guest earns none. What each does (ADV):
//   chrome ✨  energy: +25 energy past the armour cap, and a mirror finish
//   jets   🚀  jet: a second jump in mid-air (rising `jet` m from wherever it fires), with a flame burst (flame s). #70: with
//              no spring legs, the jump button gives one jet-powered jump of `jet` m instead. Either way × the leg shape's jump
//   fusion ⚡  recharge: weapons recharge 20% faster (added to the power cells' 10% a level), and the core glows
//   shield 🛡️  shield: a bubble that blocks the next 3 hits, back to 3 each wave
//   gold   👑  gold: the gold crown, a look (#72: no energy, and it can be switched off in 🎨): the whole mech turns gold,
//              and squadmates glow gold. Its id stays 'gold' (what every saved record holds)
// toast: how long the in-play toast stays (ms); cheer: how long the garage's cheer stays (ms)
const ADVANCED = [
  { id: 'chrome', icon: '✨', ic: 'sparkle', name: 'Chrome plating', at: 9, hex: '#dfe7f2', fxIc: '{energy}+25' },
  { id: 'jets', icon: '🚀', ic: 'rocket', name: 'Jump jets', at: 18, hex: '#ff6a2a', fxIc: '{jump}{jump}' },
  { id: 'fusion', icon: '⚡', ic: 'fusion', name: 'Fusion core', at: 27, hex: '#3ff0ff', fxIc: '{timer}+20%' },
  { id: 'shield', icon: '🛡️', ic: 'shield', name: 'Shield emitter', at: 36, hex: '#56B4E9', fxIc: '{bubble}×3' },
  { id: 'gold', icon: '👑', ic: 'crown', name: 'Gold crown', at: 45, hex: '#ffc21a', fxIc: '{crown}' },
];
const ADV = { energy: 25, jet: 2.6, flame: 0.6, recharge: 0.2, shield: 3, gold: '#ffc21a', goldTrim: '#ffe27a', goldFrame: '#b8860b', toast: 3500, cheer: 4500 };
// #72 (#67 item 1): the plating metals, a ladder, each stronger than the last (Dad: the boys know from Minecraft that gold is
// weak). Each comes with the advanced part of its milestone (with = that part's id: latched with it, so a fact slipping back
// never takes a metal away, and a record that already holds the part gets the metal on load). Carbon Alloy (alien tech) needs
// the 👑 (all 45 Mastered) and every leg shape built, whichever comes last. Chrome keeps its id ('chrome', the ✨ part's own).
// Only the best metal earned gives energy (past the armour cap, as chrome did): its bonus replaces the lower ones. Any metal
// earned can be picked in 🎨 for its look (rec.garage.metal; null = the best earned). Plating covers the frame, the trim and the
// joints; paint stays on the body panels. col / metal / rough = its look; wear = how it wears from realism tier 3 (B1):
// scuff (chrome dulls), scratch (gold), rust (iron, at the edges), brushed (steel), chip (carbon chips to a glowing under-layer)
const METALS = [
  { id: 'chrome', ic: 'sparkle', name: 'Chrome', at: 9, with: 'chrome', energy: 25, col: '#e4ebf5', metal: 0.95, rough: 0.08, wear: 'scuff' },
  { id: 'goldplate', ic: 'goldbar', name: 'Gold', at: 18, with: 'jets', energy: 35, col: '#e9b42a', metal: 0.85, rough: 0.24, wear: 'scratch' },
  { id: 'iron', ic: 'ironbar', name: 'Iron', at: 27, with: 'fusion', energy: 50, col: '#585c64', metal: 0.6, rough: 0.58, wear: 'rust' },
  { id: 'steel', ic: 'steelbar', name: 'Steel', at: 36, with: 'shield', energy: 65, col: '#a2aab8', metal: 0.9, rough: 0.34, wear: 'brushed' },
  { id: 'carbon', ic: 'carbon', name: 'Carbon Alloy', at: 45, with: 'gold', shapes: true, energy: 80, col: '#2a2e38', metal: 0.45, rough: 0.3, wear: 'chip', glow: '#3ff0ff' },
];
// glow: Carbon Alloy's seams from tier 1 and its chips from tier 3 (× the mech's glow, so it darkens on a power-down)
const METAL = { seam: 0.7, chip: 1.5, rust: '#9a4a22' };
const metalOf = (n) => { const s = String(n ?? '').toLowerCase(); return METALS.find((M) => M.id === s || M.name.toLowerCase() === s || M.ic === s) || null; };
// every unlock id a record can hold, in order: the advanced parts, then the metals that aren't one of them
const UNLOCK_IDS = [...ADVANCED.map((A) => A.id), ...METALS.map((M) => M.id).filter((id) => !ADVANCED.some((A) => A.id === id))];
// an advanced part or (#72) a metal, by id, icon or name (the part first: 'chrome' is both, and 'gold' is the 👑)
const advOf = (n) => { const s = String(n ?? '').toLowerCase(); return ADVANCED.find((A) => A.id === s || A.icon === n || A.name.toLowerCase() === s) || METALS.find((M) => M.id === s || M.name.toLowerCase() === s) || null; };
// #72: every leg shape built (the Walker is free), for Carbon Alloy
const legsAll = (g) => LEG_SHAPES.every((S) => !S.part || (Array.isArray(g?.body?.unlocked) && g.body.unlocked.includes(S.id)));
// #72: whether garage g has earned metal M (from what it has latched: the part it comes with, and Carbon's leg shapes)
const metalEarned = (M, g) => Array.isArray(g?.unlocks) && g.unlocks.includes(M.with) && (!M.shapes || legsAll(g));
// #72: the metals garage g holds (METALS order), the best of them, the one shown (the pick if it's held, else the best) and
// the energy the best gives
function metalsOf(g) {
  const un = Array.isArray(g?.unlocks) ? g.unlocks : [], earned = METALS.filter((M) => un.includes(M.id)), best = earned[earned.length - 1] ?? null;
  const pick = earned.find((M) => M.id === g?.metal) ?? null, shown = pick ?? best;
  return { earned: earned.map((M) => M.id), best: best?.id ?? null, shown: shown?.id ?? null, picked: pick?.id ?? null, bonus: best?.energy ?? 0,
    crown: { got: un.includes('gold'), on: un.includes('gold') && g?.crown !== false } };
}
// B2 body shop: leg shapes, swapped in the garage's 🦿 tab (free, instant). Each unlocked when the trophy wall's lifetime count
// of its part reached `need` (#89: now each is built instead, BUILDS; part / need stay for the one-time latch), and changes the mech's stats by these multipliers (or,
// for energy, adds; after the 250 armour cap, as chrome does). Stats multiply: the base mech × the shape × the G2 level, so a
// paid upgrade never vanishes on a shape. Starting values, tuned at the playtest.
//   energy     added to max energy          topSpeed × top speed       accel    × how fast it speeds up
//   legTurn    × how fast the legs turn     turnSlow  how much the legs' turn slows at top speed (0.3 = as built)
//   jump       × how high a jump goes       kick      × the kick's damage
//   walkDamage × what walking into a tree, rock or fence does to it    push  × the knock-back it takes
// Only the player's mech wears a shape; squadmates keep their robot type's look. Saved per child in rec.garage.body.
const LEG_SHAPES = [
  { id: 'walker', icon: '🦵', ic: 'walker', name: 'Walker', part: null, need: 0 },
  { id: 'hopper', icon: '🦘', ic: 'hopper', name: 'Hopper', part: 'spring', need: 6, energy: -15, topSpeed: 1.05, jump: 1.4, kick: 1.15 },
  { id: 'spider', icon: '🕷️', ic: 'spider', name: 'Spider', part: 'motor', need: 6, legTurn: 2, turnSlow: 0, accel: 1.2, topSpeed: 0.9, jump: 0.8 },
  { id: 'tracks', icon: '🚜', ic: 'tracks', name: 'Tracks', part: 'ram', need: 6, energy: 50, walkDamage: 2, push: 0.5, topSpeed: 0.8, accel: 0.75, legTurn: 0.8, jump: 0.5 },
];
const SHAPE_FX = { energy: 0, topSpeed: 1, accel: 1, legTurn: 1, turnSlow: 0.3, jump: 1, kick: 1, walkDamage: 1, push: 1 };
// #91: the Spider Mk II, the 6-legged advanced build. Not a fifth leg shape: an upgrade of the Spider, built once the Spider
// is, after which the Spider card switches between 4 and 6 legs (rec.garage.body.spiderLegs, per child). With 6 on, these
// go on top of the Spider's own trade-off: energy added, accel multiplied. Everything else (the turning, the kick, walking
// into things) stays the Spider's. Starting values, tuned at the playtest.
const SPIDER_MK2 = { energy: 15, accel: 1.15 };
// the build projects that upgrade a shape (BUILDS has their recipes): of = the shape they upgrade, legs = its leg count once on
const BUILD_UPS = [{ id: 'mk2', of: 'spider', icon: '🕷️', ic: 'spider', name: 'Spider Mk II', legs: 6 }];
// the Spider's legs by index, as LEG_KITS.spider builds them: front left, front right, back left, back right (#91: and the
// Mk II's middle left, middle right)
const LEGS6 = ['FL', 'FR', 'BL', 'BR', 'ML', 'MR'];
// B3 (#42): the torso and arm shapes, swapped in the 🦿 tab the same way. Today's 🟠 Dome and 🔫 Cannon-and-pod stay free and
// keep the id 'standard' (what every saved record already holds); each new one is a build project (BUILDS), and changes the
// mech by these (energy adds, after the armour cap as the legs' does; the rest multiply). Starting values, tuned at the playtest.
//   torso: energy   added to max energy        torsoTurn × how fast the torso swings to the aim    topSpeed × top speed
//   arms:  punch    × the punch's damage       punchPush × the punch's knock-back
//          gunRange × the cannon's range (and its lock-on reach)   roundSpeed × how fast its rounds fly
//          recharge { weapon: × how fast that weapon's cooldown runs down } (the cannon 'gun', the 🧲 pod 'em')
// part = the colour of its card (and the part the old table unlocked it with: no trophy latch for these, nothing was earned)
const TORSO_SHAPES = [
  { id: 'standard', icon: '🟠', ic: 'torso', name: 'Dome', part: null, need: 0, alias: ['dome'] },
  { id: 'brute', icon: '📦', ic: 'brute', name: 'Brute', part: 'armour', need: 0, energy: 25, torsoTurn: 0.8 },
  { id: 'wedge', icon: '🔺', ic: 'wedge', name: 'Wedge', part: 'rotor', need: 0, energy: -10, torsoTurn: 1.4, topSpeed: 1.05 },
];
const ARM_SHAPES = [
  { id: 'standard', icon: '🔫', ic: 'arm', name: 'Cannon and pod', part: null, need: 0, alias: ['cannon', 'cannon-and-pod', 'cannon & pod'] },
  { id: 'fists', icon: '🤜', ic: 'fists', name: 'Heavy fists', part: 'wiring', need: 0, punch: 1.3, punchPush: 1.5, recharge: { gun: 0.9, em: 0.9 } },
  { id: 'barrels', icon: '🎯', ic: 'barrels', name: 'Long barrels', part: 'scope', need: 0, gunRange: 1.25, roundSpeed: 1.25, punch: 0.7 },
];
const TORSO_FX = { energy: 0, torsoTurn: 1, topSpeed: 1 };
const ARM_FX = { punch: 1, punchPush: 1, gunRange: 1, roundSpeed: 1 };
// the sections a shape can be picked for: the legs (B2), the torso and the arms (B3)
const BODY_SHAPES = { legs: LEG_SHAPES, torso: TORSO_SHAPES, arms: ARM_SHAPES };
const legShapeOf = (n) => { const s = String(n ?? '').toLowerCase(); return LEG_SHAPES.find((S) => S.id === s || S.icon === n || S.name.toLowerCase() === s) || null; };
// #42: a shape of section sec by id, icon, name or alias (the legs as legShapeOf)
const shapeOf = (sec, n) => { if (sec === 'legs') return legShapeOf(n); const s = String(n ?? '').toLowerCase();
  return BODY_SHAPES[sec]?.find((S) => S.id === s || S.icon === n || S.name.toLowerCase() === s || S.alias?.includes(s)) || null; };
// #42: the section a (new) shape id is for: 'legs' | 'torso' | 'arms' (the 'standard' ones are in both torso and arms: null)
const secOfShape = (id) => (legShapeOf(id) ? 'legs' : ['torso', 'arms'].find((k) => id !== 'standard' && BODY_SHAPES[k].some((S) => S.id === id)) ?? null);
// #70: what the garage's cheer shows for id: a G4 advanced part (at = its milestone), or a body shape
// built (#67 item 14: the legs, and B3's torso and arm shapes; sec = its section). null for anything else
const unlockOf = (id) => {
  const A = ADVANCED.find((q) => q.id === id) ?? METALS.find((q) => q.id === id); if (A) return { id, ic: A.ic, name: A.name, at: A.at, sec: null };   // (#72: or a metal)
  const sec = secOfShape(id), S = sec && shapeOf(sec, id);
  return S?.part ? { id, ic: S.ic, name: S.name, at: null, sec } : null;
};
// #42: a torso's and an arm set's trade-off, every key filled in (the arm's recharge as { gun, em, rail, punch, kick })
const torsoFx = (id) => { const S = shapeOf('torso', id) || TORSO_SHAPES[0]; return Object.fromEntries(Object.entries(TORSO_FX).map(([k, v]) => [k, S[k] ?? v])); };
const armFx = (id) => { const S = shapeOf('arms', id) || ARM_SHAPES[0]; return { ...Object.fromEntries(Object.entries(ARM_FX).map(([k, v]) => [k, S[k] ?? v])), recharge: Object.fromEntries(WEAPONS.map((w) => [w, S.recharge?.[w] ?? 1])) }; };
// (#91: six = the Spider wearing its Mk II's 6 legs: SPIDER_MK2 on top)
const shapeFx = (id, six = false) => {
  const S = legShapeOf(id) || LEG_SHAPES[0], fx = Object.fromEntries(Object.entries(SHAPE_FX).map(([k, v]) => [k, S[k] ?? v]));
  if (six && S.id === 'spider') { fx.energy += SPIDER_MK2.energy; fx.accel *= SPIDER_MK2.accel; }
  return fx;
};
// #91: a build project by id, icon or name: a leg shape (LEG_SHAPES) or an upgrade of one (BUILD_UPS, e.g. 'mk2')
// #42: or a torso or arm shape (its 'standard' one is no project: it's free)
const buildProjOf = (n) => { const s = String(n ?? '').toLowerCase(); return BUILD_UPS.find((U) => U.id === s || U.name.toLowerCase() === s) || legShapeOf(n)
  || [...TORSO_SHAPES, ...ARM_SHAPES].find((S) => S.part && (S.id === s || S.icon === n || S.name.toLowerCase() === s)) || null; };
const isProj = (S) => !!S && !!(S.part || S.of);
// #89: every new shape is a build project. A blueprint is a list of steps, done in order: 'parts' (drag these parts from the
// bag onto their spots on the frame on the lift; spent at once, never given back) or 'job' (a Quick Fix–style board in the
// child's own setting, math wiring or colour wiring, with the real idea behind the shape). A wrong move on a job buzzes and
// costs nothing. The last step done unlocks the shape and puts it on. Saved per child in rec.garage.body.builds =
// { [shape]: { parts: { id: n }, step: k } } (n = how many of that part are in, k = steps done). #90: the harder shapes take
// more steps: Hopper 3, Tracks 4, Spider 5. A recipe can have more than one parts step; each adds to the parts needed.
//   jobs (BUILD_JOBS deals and checks each board):
//   'stiffness' = pick the spring that lands a test jump on the pad (stiffer jumps higher), `rounds` pads in a row
//   'mount'     = wire each leg's spring to its motor
//   'gear'      = (#90) pick the gear for a pushing test: low gear = strong and slow, high gear = fast and weak. The right
//                 one is the fastest gear still strong enough for the load (too high a gear stalls, too low is slow)
//   'tension'   = (#90) tighten each tread (the left, then the right) by as much as it sags: too loose slips, too tight jams
//   'legwire'   = (#90) wire each of the 4 legs' motors to the controller
//   'gait'      = (#90) which leg steps with this one so it never tips over: its diagonal partner (the same side tips it
//                 sideways, the same end tips it forward or back)
//   'balance'   = (#90) share the leg motors' load between the 2 batteries so each carries half
// #91: the Spider Mk II (BUILD_UPS) is built the same way, on the same jobs, each told about its 6 legs by its step:
//   legwire legs = which legs' motors to wire (the two new ones, ML and MR, a hip and a knee motor each)
//   gait    tripod = the 6-leg tripod gait: front and back on one side step with the middle on the other (two partners)
//   balance motors = how many leg motors share the 2 batteries (6)
// #42: the torso and arm shapes, on the same system; harder shapes take more steps (Long barrels 2, Heavy fists 3, Wedge 3,
// Brute 4). Their jobs:
//   'sights'   = line up the sights: pick the scope whose sight line is at the target's height, so barrel and scope point
//                along one line to it (too high a scope aims 'high', too low 'low')
//   'pressure' = hydraulic pressure: a bigger piston pushes harder but moves slower. Pick the smallest piston strong enough
//                for the load (too small is 'weak', too big is 'slow')
//   'valves'   = wire each fist's two valves (push and return) to the pump
//   'rotors'   = pair the rotors: one rotor spins one way; pick the one that spins the other way as fast, so their twists
//                cancel and the torso doesn't turn (the same way: 'twist'; the other way but not as fast: 'drift')
//   'trim'     = trim for a level hover: the drone leans to one side by so much; pick the trim weight that evens it (too
//                much tips it 'over' the other way, too little leaves it 'under')
//   'spread'   = spread the armour's weight: the plates' weights shared between the front and the back so each end carries
//                half and the centre of mass sits over the legs (the balance job's board: 'over' / 'uneven')
// #102: in math wiring every job needs the times facts. The port shows the job's test (the pad's height, the load, the leg
// stepping, the rotor spinning, the seam welded ...) and its answer; each plug shows only its fact, so only the facts say
// which plug is right (the picture never does). Balance and spread: each load is a fact's answer. Every link answers the
// plug's fact in the facts tracker, as a Quick Fix wire does. Colour wiring is unchanged.
//   'weld'     = weld the plates in order: a seam is welded; weld the one across from it next, so the heat pulls both sides
//                evenly (a seam beside it 'warp's the plate). Round 2 asks about the other pair of seams
const BUILDS = {
  hopper: [
    { kind: 'parts', parts: { spring: 4, motor: 2, armour: 2 } },
    { kind: 'job', job: 'stiffness', ic: 'jump' },
    { kind: 'job', job: 'mount', ic: 'wire' },
  ],
  tracks: [
    { kind: 'parts', parts: { ram: 6, motor: 4, armour: 2 } },
    { kind: 'job', job: 'gear', ic: 'motor' },
    { kind: 'parts', parts: { wiring: 2 } },
    { kind: 'job', job: 'tension', ic: 'tracks' },
  ],
  spider: [
    { kind: 'parts', parts: { motor: 6, armour: 2 } },
    { kind: 'job', job: 'legwire', ic: 'brain' },
    { kind: 'parts', parts: { wiring: 4, battery: 2 } },
    { kind: 'job', job: 'gait', ic: 'walker' },
    { kind: 'job', job: 'balance', ic: 'battery' },
  ],
  mk2: [
    { kind: 'parts', parts: { motor: 4, armour: 2 } },
    { kind: 'job', job: 'legwire', ic: 'brain', legs: [4, 5, 4, 5] },   // (each new leg's hip motor, then its knee motor)
    { kind: 'parts', parts: { wiring: 4, battery: 2 } },
    { kind: 'job', job: 'gait', ic: 'walker', tripod: true },
    { kind: 'job', job: 'balance', ic: 'battery', motors: 6 },
  ],
  // #42: the torso and arm shapes (recipes from the issue's latest comment; starting values, tuned at the playtest)
  barrels: [
    { kind: 'parts', parts: { scope: 2, wiring: 2, battery: 2 } },
    { kind: 'job', job: 'sights', ic: 'aim' },
  ],
  fists: [
    { kind: 'parts', parts: { wiring: 4, motor: 4, armour: 2 } },
    { kind: 'job', job: 'pressure', ic: 'punch' },
    { kind: 'job', job: 'valves', ic: 'wire' },
  ],
  wedge: [
    { kind: 'parts', parts: { rotor: 6, wiring: 2, motor: 2 } },
    { kind: 'job', job: 'rotors', ic: 'rotor' },
    { kind: 'job', job: 'trim', ic: 'drone' },
  ],
  brute: [
    { kind: 'parts', parts: { armour: 6, battery: 2 } },
    { kind: 'job', job: 'spread', ic: 'armour' },
    { kind: 'parts', parts: { wiring: 2 } },
    { kind: 'job', job: 'weld', ic: 'flame' },
  ],
};
const BUILD = { rounds: 2, cheer: 3200 };
// where each spot sits on a shape's frame, in the order its part fills them: [leg, the leg's piece it hangs on, how far out
// to the side, up, back]. Legs: 0 left, 1 right; the Spider's 0 front left, 1 front right, 2 back left, 3 back right (its
// legs are each turned to point out, so "out" is along the leg on both sides)
const BUILD_SPOTS = {
  hopper: {
    spring: [[0, 'knee', 0.9, -0.1], [1, 'knee', 0.9, -0.1], [0, 'ankle', 0.95, -0.6], [1, 'ankle', 0.95, -0.6]],
    motor: [[0, 'hip', 1.1, 0.6], [1, 'hip', 1.1, 0.6]],
    armour: [[0, 'thighPlate', 1.9, -0.3], [1, 'thighPlate', 1.9, -0.3]],
  },
  tracks: {
    // (#90: chosen so no two spots of one parts step overlap on the lift at 1280×800, 390×844 or 844×390)
    ram: [[0, 'blade', 0.9, 0.2, -0.3], [1, 'blade', 0.9, 0.2, -0.3], [0, 'unit', 1.2, -0.9, -1.2], [1, 'unit', 1.2, -0.9, -1.2], [0, 'unit', 1.4, 0, -1.5], [1, 'unit', 1.4, 0, -1.5]],
    motor: [[0, 'hip', 1.2, 0.5], [1, 'hip', 1.2, 0.5], [0, 'unit', 1.2, 0, 1.75], [1, 'unit', 1.2, 0, 1.75]],   // (the hips, then the drive wheels)
    armour: [[0, 'hip', 1.3, -1.3, -0.4], [1, 'hip', 1.3, -1.3, -0.4]],
    wiring: [[0, 'hip', 1.0, -1.5], [1, 'hip', 1.0, -1.5]],
  },
  spider: {
    motor: [[0, 'knee', 0.5, 0.3], [1, 'knee', 0.5, 0.3], [2, 'knee', 0.5, 0.3], [3, 'knee', 0.5, 0.3], [0, 'foot', 0, 0.9, -0.4], [1, 'foot', 0, 0.9, -0.4]],   // (each leg's knee, then the front claws)
    armour: [[2, 'knee', 0.5, -1.9], [3, 'knee', 0.5, -1.9]],
    wiring: [[0, 'hip', 0.6, -1.0], [1, 'hip', 0.6, -1.0], [2, 'hip', 0.6, -1.0], [3, 'hip', 0.6, -1.0]],
    battery: [[2, 'knee', 0.5, -2.6], [3, 'knee', 0.5, -2.6]],
  },
  // #91: the Mk II's spots are all on its two new legs, 4 middle left and 5 middle right (the first four are built already)
  mk2: {
    motor: [[4, 'coxa', 0.6, 0.6], [5, 'coxa', 0.6, 0.6], [4, 'knee', 0.5, 0.3], [5, 'knee', 0.5, 0.3]],   // (each new leg's hip, then its knee)
    armour: [[4, 'knee', 0.5, -1.9], [5, 'knee', 0.5, -1.9]],
    wiring: [[4, 'hip', 0.6, -0.6], [5, 'hip', 0.6, -0.6], [4, 'knee', 0.5, -1.0], [5, 'knee', 0.5, -1.0]],
    battery: [[4, 'knee', 0.5, -2.8], [5, 'knee', 0.5, -2.8]],
  },
  // #42: a torso's or an arm set's spots are on a named anchor of its piece (torsoPiece / armsPiece): [anchor, x, y, z]. The
  // torso's anchor is 'torso' (its own frame: x right, y up, z back); the arms' are 'L' and 'R', each arm's forearm (z forward
  // along it is negative), and 'Ls' / 'Rs', the shoulders
  brute: {
    armour: [['torso', -1.25, 1.2, -1.45], ['torso', 1.25, 1.2, -1.45], ['torso', -1.85, 0.6, -0.4], ['torso', 1.85, 0.6, -0.4], ['torso', -1.85, 0.6, 0.9], ['torso', 1.85, 0.6, 0.9]],
    battery: [['torso', -0.6, 2.05, 1.3], ['torso', 0.6, 2.05, 1.3]],
    wiring: [['torso', -1.5, 1.65, 0.3], ['torso', 1.5, 1.65, 0.3]],
  },
  // (#42: wedge, fists and barrels chosen so no two spots of one parts step overlap on the lift at 1280×800, 390×844 or
  // 844×390, searched over their turn on the lift too)
  wedge: {
    rotor: [['torso', -1.9, 0.9, 1.2], ['torso', 1.55, 1.3, 0.6], ['torso', -1.2, 1.0, -0.6], ['torso', 1.2, 1.0, -0.6], ['torso', -1.7, 0.7, -0.1], ['torso', 1.7, 0.7, -0.1]],
    wiring: [['torso', -0.5, 2.0, 1.3], ['torso', 0.5, 2.0, 1.3]],
    motor: [['torso', -0.4, -0.1, -1.6], ['torso', 0.4, -0.1, -1.6]],
  },
  fists: {
    wiring: [['Ls', 0, -0.6, 1.2], ['Rs', 0, -0.6, 1.2], ['Ls', -0.45, -0.6, -0.8], ['Rs', 0.45, -0.6, -0.8]],   // (behind each shoulder, then up each arm's piston)
    motor: [['Ls', -0.45, -2.5, 0.45], ['Rs', 0.45, -2.5, 0.45], ['Ls', -0.45, -1.7, -2.05], ['Rs', 0.45, -1.7, -2.05]],   // (each elbow, then each fist)
    armour: [['Ls', 0, 1.2, -0.3], ['Rs', 0, 1.2, -0.3]],
  },
  barrels: {
    scope: [['Rs', 0.3, -1.5, -3.5], ['Ls', -0.3, -1.5, -2.3]],   // (on the long barrel, and on the long 🧲 emitter)
    wiring: [['Ls', 0, -0.4, 1.0], ['Rs', 0, -0.4, 1.0]],
    battery: [['Ls', -0.3, -2.3, 0.3], ['Rs', 0.3, -2.2, -1.0]],
  },
};
// (#90) how far each frame is turned from straight on, on the lift (radians): the Tracks and Spider further than the Hopper,
// so the spots on their back wheels and back legs show beside the front ones
// (#42: the torsos and arm sets a little turned, so their spots on both sides and front and back show)
const BUILD_TURN = { hopper: 0.25, tracks: 0.9, spider: 0.5, mk2: 0, brute: 0.55, wedge: 0.7, fists: 0.65, barrels: 0.75 };   // (#91: the Mk II straight on: its new legs reach out either side)
const buildOf = (id) => BUILDS[id] ?? null;
// the parts a build needs in all by the end of step i (counted across its parts steps, so a later parts step adds to them)
function buildNeed(id, upTo = Infinity) {
  const out = {}; (buildOf(id) || []).forEach((st, i) => { if (st.kind === 'parts' && i <= upTo) for (const [p, n] of Object.entries(st.parts)) out[p] = (out[p] || 0) + n; });
  return out;
}
// a garage's body shop record, made with ||= the first time it's read (so a record saved before B2 keeps everything else, and
// valid() and v are untouched), and kept sane: unlocked = known shapes, equipped = a known shape that's unlocked (the walker
// otherwise). #89: shapes unlock only by being built now. The first time a record is read under #89 (no b.trophyLatch yet),
// any shape whose part count on the trophy wall had already reached its old `need` latches as unlocked, once (the flag), so
// what a child had already earned stays theirs. builds kept to known shapes with a recipe, counts whole and in range.
function bodyRec(g) {
  g.body ||= { legs: 'walker', torso: 'standard', arms: 'standard', unlocked: [] };
  if (typeof g.body !== 'object') g.body = { legs: 'walker', torso: 'standard', arms: 'standard', unlocked: [] };
  const b = g.body, un = Array.isArray(b.unlocked) ? b.unlocked : [];
  const old = !b.trophyLatch;   // #89: the one-time latch from the old trophy counts
  b.unlocked = LEG_SHAPES.filter((S) => S.part && (un.includes(S.id) || (old && (g.trophies?.[S.part]?.n || 0) >= S.need))).map((S) => S.id);
  // #42: and the torso and arm shapes built (no trophy latch: nothing for them had been earned)
  for (const S of [...TORSO_SHAPES, ...ARM_SHAPES]) if (S.part && un.includes(S.id)) b.unlocked.push(S.id);
  b.trophyLatch = true;
  b.builds ||= {};
  if (typeof b.builds !== 'object' || Array.isArray(b.builds)) b.builds = {};
  for (const k of Object.keys(b.builds)) {
    const B = b.builds[k], R = buildOf(k);
    if (!R || !B || typeof B !== 'object') { delete b.builds[k]; continue; }
    const need = buildNeed(k), parts = {};
    for (const [p, n] of Object.entries(need)) { const v = clamp(Math.floor(Number(B.parts?.[p]) || 0), 0, n); if (v) parts[p] = v; }
    B.parts = parts; B.step = clamp(Math.floor(Number(B.step) || 0), 0, R.length);
  }
  if (!LEG_SHAPES.some((S) => S.id === b.legs && (!S.part || b.unlocked.includes(S.id)))) b.legs = 'walker';
  for (const k of ['torso', 'arms']) if (!BODY_SHAPES[k].some((S) => S.id === b[k] && (!S.part || b.unlocked.includes(S.id)))) b[k] = 'standard';   // (#42: built ones only)
  // #91: the Spider's legs, 4 or 6: 6 only once its Mk II is built (that build's last step done)
  b.spiderLegs = b.spiderLegs === 6 && upBuilt(b, 'mk2') ? 6 : 4;
  // #43: tier-ups. tierSeen = each section's tier when last checked: the first time a record is read under #43 it's the
  // tiers the record already earns, so what was earned before brings no burst of old tier-ups. tierUps = each one queued
  // { sec, from, to, why, played }: every one not yet played, and the last 20 played
  const ids = BODY_SECTIONS.map((S) => S.id), tier = (v) => (Number.isInteger(v) && v >= 0 && v <= BODY.max ? v : null);
  if (!b.tierSeen || typeof b.tierSeen !== 'object') b.tierSeen = Body.rule(g);
  else { let R = null; for (const k of ids) if (tier(b.tierSeen[k]) == null) b.tierSeen[k] = (R ||= Body.rule(g))[k]; }
  const ups = (Array.isArray(b.tierUps) ? b.tierUps : []).filter((u) => u && ids.includes(u.sec) && tier(u.from) != null && tier(u.to) != null && u.from < u.to)
    .map((u) => ({ sec: u.sec, from: u.from, to: u.to, why: typeof u.why === 'string' ? u.why : null, played: !!u.played }));
  const played = ups.filter((u) => u.played);
  b.tierUps = played.length > 20 ? ups.filter((u) => !u.played || played.indexOf(u) >= played.length - 20) : ups;
  return b;
}
// #91: whether body record b has built upgrade project id (BUILD_UPS): the shape it upgrades unlocked, and every step done.
// Kept as the build's step, so a reload, a child of their own and a backup's merge (the step, the further) all come for free.
function upBuilt(b, id) {
  const U = BUILD_UPS.find((q) => q.id === id), R = buildOf(id);
  return !!U && !!R && Array.isArray(b.unlocked) && b.unlocked.includes(U.of) && (Number(b.builds?.[id]?.step) || 0) >= R.length;
}
// a garage's upgrade levels, every upgrade listed, each a whole number from 0 to its max
const upLevels = (g) => Object.fromEntries(UPGRADES.map((U) => [U.id, clamp(Math.floor(Number(g?.upgrades?.[U.id]) || 0), 0, U.max)]));
// G3: squadmate upgrades, bought in the garage's 🤖 tab. Each squadmate has two, each with `max` levels at `cost` parts a
// level, from the bag. They belong to that squadmate (r.upg) and go with it when it's sent home. The squad isn't
// saved, so neither are they.
//   plating 🛡️ (armour)      +25% energy a level, on its squadmate energy (gold included)
//   job     its own part      its squad job gets stronger a level:
//           🐏 Charger  ram damage +25% (20 → 25 → 30)       🔭 Sniper  rifle range +25% (70 → 87.5 → 105 m)
//           🐝 drone    scout range +25% (70 → 87.5 → 105 m)  🦘 Bouncer chain +1 bounce (4 → 5 → 6)
//           🥷 Ninja / minion (#120) flank kick +25% (12 → 15 → 18; a minion's 6 → 7.5 → 9)
const SQUAD_UP = { cost: 2, max: 2, energy: 0.25, range: 0.25, scout: 0.25, ram: 0.25, chain: 1, kick: 0.25, link: 0.25 };   // (#120: kick, the flanker's; #123: link, the satellite's range)
const SQUAD_UPS = [
  { id: 'plating', name: 'Plating', alias: ['armor', 'plate', 'energy'] },   // (a part id or icon works too: squadBuy)
  { id: 'job', name: 'Job boost', alias: ['boost', 'jobboost'] },
];
// each type's job: the part its boost costs and what a level does, as an icon
const SQUAD_JOB = {
  charger: { part: 'ram', fxIc: '{smash}+25%', what: 'ram' },
  sniper: { part: 'scope', fxIc: '{aim}+25%', what: 'range' },
  drone: { part: 'rotor', fxIc: '{radar}+25%', what: 'scout' },
  bouncer: { part: 'spring', fxIc: '{link}+1', what: 'chain' },
  // #120: the flanker (a fixed Ninja, and a fixed minion's smaller kick): its kick damage +25% a level, paid in 🥷 jet boots
  ninja: { part: 'jetboots', fxIc: '{boot}+25%', what: 'kick' },
  minion: { part: 'jetboots', fxIc: '{boot}+25%', what: 'kick' },
  // #123: the booster (a fixed satellite): its link range +25% a level, paid in 🔆 solar panels
  satellite: { part: 'solar', fxIc: '{satellite}+25%', what: 'link' },
};
const squadUpOf = (n) => { const s = String(n ?? '').toLowerCase(); return SQUAD_UPS.find((U) => U.id === s || U.name.toLowerCase() === s || U.alias.includes(s)) || null; };
const squadPart = (r, id) => (id === 'plating' ? 'armour' : SQUAD_JOB[r.type].part);
const jobLv = (r) => r.upg?.job || 0;
// G3: a squadmate Charger's ram (its squad job): it winds up and charges a glitched robot on the ground near its
// leader, ROBOT_HITS.ram.allyDmg a hit (× its job boost). reach: how far it looks for one; lead: how near its leader that one must be
const ALLY_RAM = { reach: 30, lead: 35, windup: 0.5, charge: 2.0, recover: 1.0, cool: 3.0, minSpeed: 5 };
// G3: paint (the 🎨 tab). Free. Body and trim colours from PALETTE, and a decal (DECALS). Saved per child in
// rec.garage.paint as { body, trim, decal }; null = the mech as built (PAINT's orange and yellow, no decal).
const PALETTE = ['#ff8a1f', '#ffd83d', '#ff4d5e', '#ff5fa2', '#a77bff', '#4f9dff', '#3ff0ff', '#3ee07a', '#e8ecf4', '#3a4157'];
const DECALS = [
  { id: 'none', icon: '🚫', ic: 'none', name: 'No decal' },
  { id: 'stars', icon: '⭐', ic: 'star', name: 'Stars' },
  { id: 'flames', icon: '🔥', ic: 'flame', name: 'Flames' },
  { id: 'stripes', icon: '🏁', ic: 'flag', name: 'Stripes' },
  { id: 'emblem', icon: '🛡️', ic: 'emblem', name: "Pilot's emblem" },
];
const paintColour = (c) => { if (Number.isInteger(c)) return PALETTE[c] ?? null; const s = String(c ?? '').toLowerCase(); return PALETTE.includes(s) ? s : null; };
const decalOf = (d) => (Number.isInteger(d) ? DECALS[d] : DECALS.find((D) => D.id === String(d ?? '').toLowerCase() || D.icon === d)) || null;
// At 0 hearts the mech powers down like a robot: dark, no moving, aiming or firing,
// and glitched robots leave it alone. It reboots after downTime with rebootHealth,
// or sooner once a squadmate has mended it up to wakeHealth. No game over.
const PLAYER = { downTime: 8, warnTime: 3, rebootHealth: 0.4, wakeHealth: 0.25 };
// Wire colours: Okabe-Ito colour-blind-safe hues, each with its own shape too
const WIRE_COLORS = [
  { color: 'yellow', hex: '#F0E442', shape: 'triangle' },
  { color: 'blue',   hex: '#56B4E9', shape: 'square' },
  { color: 'red',    hex: '#D55E00', shape: 'circle' },
  { color: 'pink',   hex: '#CC79A7', shape: 'star' },
];
const SHAPE_SVG = {
  triangle: '<polygon points="20,5 35,33 5,33"/>',
  square: '<rect x="7" y="7" width="26" height="26" rx="3"/>',
  circle: '<circle cx="20" cy="20" r="14"/>',
  star: '<polygon points="20,3 25,14.5 37,15.5 28,23.5 30.5,35.5 20,29 9.5,35.5 12,23.5 3,15.5 15,14.5"/>',
};
// a squadmate's steady glow level (in its own colour); color: the fallback for its name label
// energy: a fixed robot comes back with this × its robot type's energy (a Charger squadmate: 150)
const ALLY = { glow: 2.6, color: '#3ff0ff', energy: 1.5 };
// #59: glitched robots hit squadmates the way they hit a player's mech (the same hits, in the same damage areas).
// At 0 a squadmate powers down where it stands and a rescue clock starts: `time` seconds (the clock holds while
// someone is fixing it). Fix it with the Quick Fix and it's back in its place with `rescue` × its energy, its
// name and upgrades kept. Take its parts, or let the clock run out, and it's destroyed: gone from the squad for good.
// It doesn't hold up the wave's clear (#76, Dad: no): the wave clears around it and its clock runs on through the
// clear screen and into the next wave. Till then it's still in the squad (it counts toward the cap) and can be rescued.
// hurt: under this fraction of its energy it spits sparks like a glitched robot (the hurt look, with its health bar).
const MATE_DOWN = { time: 30, rescue: 0.5, hurt: 0.5 };
// Math wiring (the child's Quick Fix setting): each plug is a fact the tracker picks, each port an answer.
// A right answer quicker than FACT.fast (3 s) throws `sparks` extra gold sparks. A repair whose every fact
// was right first time, under FACT.fast on average, is a fast repair: the robot comes back gold (its glow
// becomes `gold`, held at `glow`) with `health` × its health, and the wave's clear screen gets a 🌟.
// show: how long (ms) a plug shows its right answer after a wrong wire or a wrong typed answer.
const MATHFIX = { show: 1500, gold: '#ffc21a', glow: 3.4, health: 1.25, sparks: 26 };
// ---- P3-1: the fix ramp. From wave 1 a Quick Fix is a board of slots: math wires (colour wires in colour wiring) and
// puzzle cards, done in any order; the robot reboots as a squadmate once every slot is done. The wave decides the
// counts (PACE: the last band whose `from` the wave has reached), not the faults. band = how the tracker picks the
// facts (Facts.next's band); target = the fix time (ms, board open to reboot) the playtest judges, not a check.
// A 🧲 shutdown takes one slot off: a puzzle while there are 2, otherwise a math wire, never below 1 and 1.
// Wave 0 (manual setup before any wave) keeps the fault-driven board of before, burnt plugs and all.
// #48: sizes = each puzzle's size in the band: 🔥's segments, 🔍's part tiles, 🧠's tiles (4 = the three plus the 🛡️ decoy).
const PACE = [
  { from: 1, band: 'warm', math: 1, puzzles: 2, target: 15000, sizes: { break: 4, part: 3, chain: 3 } },
  { from: 3, band: 'mix', math: 2, puzzles: 1, target: 15000, sizes: { break: 5, part: 3, chain: 3 } },
  { from: 5, band: 'stretch', math: 3, puzzles: 1, target: 20000, sizes: { break: 6, part: 4, chain: 4 } },
];
// The robotics puzzles, by type. Each is built from a fault the robot really has:
//   break 🔥 Find the break: a loop 🔋 → `segs` wire segments → ⚙️ with one segment charred (burnt wires) or
//            loose (none burnt); tap it to splice it, the loop lights and the motor spins. A circuit is a closed loop.
//   part  🔍 What broke?: the robot shows a symptom of how it was beaten and `tiles` of its own parts; tap the
//            part that fixes it. What each part does.
//   chain 🧠 Sense, think, act (#48): a 🧲 shutdown scrambled the robot's controller. Tiles 👁️ sensor, 🧠 controller,
//            ⚙️ motor (and from wave 5 a 🛡️ decoy), shuffled; tap them in order. Each right tap lights the next arrow along
//            the chain and the robot's eye, then head, then legs twitch; a wrong tap buzzes and the chain starts again.
//            Every robot senses, decides, then acts.
// Which fills a slot: on a 🧲 board the first slot is 🧠; every other slot takes 🔥 or 🔍, the one this child saw least
// recently (a tie: 🔥 if wires burnt, else 🔍), never one twice. segs / tiles: the wave-1 sizes (PACE's sizes rule).
const PUZZLES = {
  break: { ic: 'flame', name: 'Find the break', segs: 4 },
  part: { ic: 'search', name: 'What broke?', tiles: 3 },
  chain: { ic: 'brain', name: 'Sense, think, act', tiles: 3 },
};
// 🧠's tiles (not parts: they never go in the bag). order = the chain, sensor first; decoy = the extra tile from wave 5
const CHAIN = { tiles: { sensor: { ic: 'eye', hex: '#4fc3ff' }, controller: { ic: 'brain', hex: '#ff7ad9' }, motor: { ic: 'motor', hex: '#ff8a1f' }, shield: { ic: 'armour', hex: '#8a5cff' } },
  order: ['sensor', 'controller', 'motor'], decoy: 'shield' };
// glow: how long (ms) the right answer glows after a wrong tap; done: how long a solved card shows before the board;
// hint: the first-time hint's length (ms): a hand taps the right answer once, the first time a child meets a type (#48)
const PUZZLE = { glow: 1200, done: 700, hint: 2000 };
// #48: fix times for the playtest: each ramp fix's time is kept per day in the child's record for `days` days, and the
// parent view shows today's median beside today's minutes (the targets: PACE's 15 s and 20 s)
const FIXTIME = { days: 14 };
// the median of a list of numbers (the mean of the middle two for an even count, rounded); null for none
function median(a) { if (!a?.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2); }
// 🔍's symptoms: how the robot was beaten -> what it shows, and the parts that fix it (the first one it has is right).
// Kick, stomp, punch (and a squadmate's ram) leave it limping; rounds leave holes; the rail gun drains it; anything
// else (setup damage, an electromagnet) leaves its wiring sparking.
const SYMPTOMS = {
  limp: { ic: 'limp', parts: ['motor', 'rotor'], by: ['kick', 'stomp', 'punch', 'ram', 'nkick', 'flank', 'ckick', 'cpunch', 'axe', 'dig', 'rstomp', 'rsmash'] },   // (#120: a Ninja's kicks too; #121: a clone's; #122: the Knight's axe; #141: the Centipede's dig; #355: Razor's stomp and smash)
  holes: { ic: 'holes', parts: ['armour', 'rotor'], by: ['gun', 'snipe', 'cgun', 'sword', 'crunch', 'rshot'] },   // (#122: and its sword's cuts; #141: the Centipede's saw; #355: Razor's rounds)
  drained: { ic: 'drained', parts: ['battery', 'wiring'], by: ['rail', 'crail', 'laser'] },   // (#141: and the Centipede's laser)
  sparks: { ic: 'power', parts: ['wiring', 'battery'], by: ['setup', 'em', 'cem'] },
};
const symptomOf = (how) => Object.keys(SYMPTOMS).find((k) => SYMPTOMS[k].by.includes(how)) || 'sparks';
// a decoy port (math wiring, from wave 1): W.ports holds DECOY + k, and W.decoys[k] is the answer it shows
const DECOY = 100;
// where squadmates walk, in the leader's frame: [right, behind] metres
const SQUAD_SLOTS = [[-6, 7], [6, 7], [0, 12]];
// #270 (PR #294's review): a squadmate's leader this near a tower's walls (m out past them, or in it): near a tower, for
// SQUAD_REJOIN below
const SQUAD_TOWER_NEAR = 10;
// #270 (PR #294's review): for this long (s) after its leader was last that near a tower, a squadmate with its leader
// between it and its slot walks round the leader's side to it (allyAI)
const SQUAD_REJOIN = 8;
const ROBOT_NAMES = ['Bolt', 'Sprocket', 'Rusty', 'Zippy', 'Clank', 'Gizmo', 'Sparky', 'Dynamo', 'Piston', 'Cog', 'Nugget', 'Turbo', 'Pixel', 'Rivet', 'Widget', 'Boomer'];
// The pilots: the family. Each one is a colour and a helmet portrait (their initial on the visor,
// an emblem under it), drawn by pilotFace(). The colour and emblem are placeholders the family
// can swap here. Picking one on the title screen starts the game.
const PILOTS = [
  { id: 'othello', name: 'Othello', hex: '#ff4d5e', emblemIc: 'star' },
  { id: 'korra',   name: 'Korra',   hex: '#a77bff', emblemIc: 'flame' },
  { id: 'beau',    name: 'Beau',    hex: '#4f9dff', emblemIc: 'gem' },
  { id: 'sneezy',  name: 'Sneezy',  hex: '#3ee07a', emblemIc: 'swirl' },
  { id: 'nala',    name: 'Nala',    hex: '#ff5fa2', emblemIc: 'moon' },
  { id: 'thunder', name: 'Thunder', hex: '#ffd83d', emblemIc: 'power' },
];
// a pilot by id or name (any case), or by index
const pilotOf = (p) => (Number.isInteger(p) ? PILOTS[p] : PILOTS.find((q) => q.id === String(p).toLowerCase() || q.name.toLowerCase() === String(p).toLowerCase())) || null;
// Every robot gets a random glow colour (the family's rule: the colour means nothing; a glitched
// robot's glow flickers and a fixed one's holds steady). Bright hues only, and each is scaled to the
// same brightness (glowK, from GLOW_LUM), so the flicker and the steady glow read the same in any colour.
const GLOW_COLORS = ['#ff2f5b', '#ff7a1a', '#ffd21a', '#a6ff2e', '#2eff7a', '#2effe0', '#3fb4ff', '#c06bff', '#ff4de1'];
const GLOW_LUM = 0.4;
// Smashables: trees, big rocks and fence sections. A player's attacks wear their hp down (damage as
// dealt to a robot, times `weapon[w]`: the electromagnet is electronic and does nothing to wood or
// stone), and so does a player's mech walking into one: `walk` hp a second pushing in at top speed,
// less when slower, none under walkMin m/s. A jump whose feet clear one sails over it whole, and one that comes
// down on it, or lands still within its walking reach, crushes it (jumpPass). Broken stays broken: it leaves `obstacles`, so it no
// longer blocks anything or stops a round, and it never grows back.
const PROP = {
  tree:  { hp: 60, walk: 50 },
  rock:  { hp: 90, walk: 30 },
  fence: { hp: 20, walk: 400 },     // a fence section goes as soon as a mech leans on it
  walkMin: 1.5, weapon: { em: 0 },
};
// Hidden parts: typed parts half-hidden in the grass round the meadow (seeded, so they're in the
// same places every visit). Only a glint now and then gives one away, until a squadmate drone
// scouts it and marks it. Walking over one puts it in the bag, once.
// (Never the 🔭 scope: only a Sniper carries one, and it unlocks the rail gun.)
const HIDDEN = { n: 8, reach: 3.5, kinds: ['armour', 'battery', 'motor', 'wiring'] };
// Waves. Wave 1 is the opening spawn (a Charger, a Sniper, a drone swarm and a Bouncer). From
// wave 2 the same four come in from the meadow's edge (r = edge, on the far side from the player),
// plus one more robot per wave from `extras` (at most extraMax), and every glitched robot in it has
// tough × (wave − 1) more health (at most toughMax ×). Stars on the clear screen: ⭐ for clearing,
// ⭐ for fixing at least one robot that wave, ⭐ for never being powered down that wave.
const WAVE = { edge: 100, arc: 2.8, inner: [35, 60], keepOff: 45, base: ['charger', 'sniper', 'bouncer', 'drone'], extras: ['charger', 'sniper', 'bouncer'], extraMax: 6, tough: 0.08, toughMax: 1.4 };
// #120 (#117 N1, a child's Q1 A / Q2 A / Q3 A): the Ninja and its minions. Every number here is a starting value, tuned at the
// playtest. ROBOT_TYPES.ninja / .minion, the wave list, the glitched brains, the squad job and the 🥷 jet boots all read it.
//   from / minions / more: from wave `from` a Ninja and its minions replace the last extra robot of the wave (one crew a wave):
//            minions[0] of them from wave `from`, minions[1] from wave `more`. Waves 1–2 are as they were
//   ninja:   its energy, and how fast it walks (topSpeed) and dashes (dash.speed). A glitched Ninja keeps `keep` metres off
//            (circling), then: tell (`tell.in` s: it stops, flashes white and its glow strobes, the ❗) → dash in (at most
//            dash.inT s, ends once it's within kick reach) → kick combo (kick.hits kicks, kick.gap s apart, the first at
//            kick.first; each kick.dmg if the target is within reach, the last one knocking it back kick.push) → tell (`tell.out` s) → dash away (dash.outT s) →
//            back to circling for `cool` s. A dash in that misses (the target got away) recovers for `recover` s first.
//            reach: a kick lands within the two bodies' radii + reach (more than separate()'s gap, so it can land)
//   minion:  small, grey, slower and weaker. It walks with its Ninja, and once it's on someone it winds up (`windup` s, its
//            ❗: it wobbles) and gives one kick of `dmg`, then waits `cool` s. One part each (takeMax 1), and no repair kit
//   flank:   a fixed Ninja's squad job (the flanker): when a glitched robot on the ground is within `lead` m of its leader
//            and `reach` m of it, it runs round behind that robot (the far side from the leader, `behind` m past its edge),
//            kicks it `hits` times (`allyDmg` each, × its job boost: SQUAD_UP.kick a level), then comes back; `cool` s
//            before the next, `give` s to get round before it gives up. A fixed minion does the same job with mini = its own numbers
//   boots:   the 🥷 jet boots, a mech upgrade in the garage's 🦾 tab (2 jet boots a level, max 2): each level `kick` more kick
//            damage and `speed` more top speed, added to the 🐏 ram plate's and ⚙️ motors' own
const NINJA = {
  from: 3, minions: [2, 3], more: 5,
  ninja: { health: 60, topSpeed: 8, notice: 60, keep: 15, cool: 1.8, recover: 0.6, reach: 1.1 },
  tell: { in: 0.7, out: 0.35 },
  dash: { speed: 24, inT: 0.8, outT: 0.5 },
  kick: { hits: 3, dmg: 5, first: 0.12, gap: 0.24, push: 3 },
  minion: { health: 25, topSpeed: 4.2, notice: 45, windup: 0.45, dmg: 3, push: 1.5, cool: 1.6, reach: 0.9, follow: 5 },
  flank: { lead: 30, reach: 40, behind: 0.6, hits: 2, allyDmg: 12, gap: 0.3, cool: 2.5, give: 6, mini: { hits: 1, allyDmg: 6, give: 9 } },
  boots: { kick: 0.15, speed: 0.06 },
};
// #121 (#117 N2, a child's Q4 B / Q5 50% / Q6 B / Q7): the copier saucer and the clone it makes. Every number here is a
// starting value, tuned at the playtest. Waves.copier, the Copier, ROBOT_TYPES.clone and its brain all read it.
//   wave:   one copier a wave on waves `from`, from + every, from + 2 × every … (4, 6, 8, 10 …), at most one a wave. Waves.copier(n)
//           is the only place this is asked, so a boss-wave switch (N3's BOSS_WAVE.copier) goes in there. Boss waves get one too
//           (Dad, #117: no boss-wave exception)
//   saucer: `arrive` s after the wave comes in it flies in from the meadow's edge (at `speed` m/s, `fly` m up) to `alt` m over
//           player 1's mech, and scans it for `scan` s with a beam (Q4 B: it can't be stopped). Its shield stops every round
//           and pulse that reaches it (`shield` m round it), the whole time it's in the meadow, so it's never hit. Then it
//           moves `drop` m off, prints the clone there with its beam for `print` s, and flies off out of the meadow
//   clone:  the player's legs, torso, arms, upgrades, weapons and paint, with glitch-red eyes (`eyes`). (Q5) `health` × the
//           player's max energy and `dmg` × the player's damage with each weapon, as it is at the scan's end (its rounds and
//           blows knock back `push` × the weapon's). Its brain: `boot` s still once it's printed; keeps `keep` m off
//           (circling), a cannon burst every `gunRest` s within `gunRange` × the cannon's range (`spread` rad off), a pulse
//           every `emCool` s within `emRange` m, a rail shot every `railCool` s within `railRange` m (the aim fixed as it
//           charges, so it can be dodged), and a rush in to punch or kick every `meleeCool` s (a `windup` s wind-up first,
//           the ❗; it gives up after `rushT` s). With spring legs or jump jets it jumps every `jumpCool` s (± `jumpVar`)
//   (Q6 B) fixed, it powers down and vanishes: no part, no kit, no squad place. It counts as fixed in the wave's stats
//   #222 in the world's city it flies over the towers: wherever it flies (in, over the mech, to the drop, out), it keeps
//           `roof` m over the roof of any tower within its shield's reach (+ 1 m) of its path for the next `ahead` m, climbing
//           straight up first when one comes up ahead, so it never passes through a tower (and scans a mech inside one
//           from over its roof)
//   #233 dropSpot's last fallback, with the mech inside a tower: `out` m out past that tower's door wall, in the street
const COPIER = {
  wave: { from: 4, every: 2 },
  arrive: 6, speed: 24, fly: 16, alt: 10.5, scan: 3.5, shield: 3.4, drop: 15, print: 1.2, roof: 9, ahead: 40, out: 6,
  clone: { health: 0.5, dmg: 0.5, push: 0.5, eyes: '#ff2f5b', boot: 1.6,
    keep: 16, gunRange: 0.8, gunRest: 1.3, spread: 0.03, emCool: 5, emRange: 45, railCool: 7, railRange: 90,
    meleeCool: 5, windup: 0.4, rushT: 4, jumpCool: 6, jumpVar: 3 },
};
// #122 (#117 N3, a child's Q8 A / Q9 A / Q10 A): boss waves and the Knight. Every number here is a starting value, tuned at the
// playtest. Waves (boss, list, copier, satellite), ROBOT_TYPES.knight, its brain, its axes (Axes), its fix board (bossPlan),
// the boss bar and the 🏆 latch all read them.
// BOSS_WAVE: every `every`th wave (5, 10, 15 …) is a boss wave: the wave's normal robots plus its boss (the Knight; #141: the
// Knight and the Centipede in turn; #355: the Knight, the Centipede and Razor in turn, Waves.bossOf). What a
// boss wave keeps of the normal wave is one switch a line, all on as the child chose (Dad, #117: no boss-wave exception), so
// dropping one later is a one-line change:
//   extras     the robots past WAVE.base's four, with the Ninja crew that takes the last extra's place (from wave NINJA.from)
//   satellite  N4's satellite (#123: SATELLITE.from on, so wave 5 is its first, and it links to the Knight)
//   copier     N2's copier on its waves (COPIER.wave: 10, 20 … are boss waves too)
const BOSS_WAVE = {
  every: 5,
  extras: true,
  satellite: true,
  copier: true,
};
// KNIGHT: a child's Knight (the PDF on #117, page 3). Big, yellow and slow to turn (legTurn), so circling it works.
//   health × the wave's toughness (Waves.tough), like every wave robot; notice: how near before it comes for you; scale: its
//           size against a mech's (its model is built at a mech's size, then grown; radius is its body's)
//   sword:  up close (within reach m past the two bodies' edges, and within arc rad of where it faces) it stops and raises its
//           sword for `windup` s (the ❗, the blade glowing: it doesn't turn while it does), then swipes: `dmg` and a `push`
//           knock-back on every running mech or ground squadmate still in reach and arc; then `cool` s before the next
//   axe:    at range (min to max m, facing within `aim` rad) it raises its axe for `windup` s (the ❗), then throws it straight
//           along the ground at `speed` m/s: a spinning axe `y` m up, `h` m tall at its top. It hits the first running mech or
//           ground squadmate whose body it reaches (`r` m past the body's edge) while that one's feet are lower than `h`
//           (so a jump clears it) for `dmg` and a `push`; a tree or a rock stops it, and it drops after `range` m. A new
//           axe grows back in its hand `back` s later; `cool` s between throws
//   heavy:  weight (separate(): a mech pushes it this much, a robot's is 0.8), shockK (× the 🧲's shock, so pulses alone take
//           far longer to shut it down) and pushK (× the knock-back of the player's hits)
//   board:  beaten, its fix board is the wave's (fixPlan) with `math` more math wires (at most the 4 wire colours) and `puzzles`
//           more puzzle cards (each type once: at most 2, a 🧲 board 3); its target time grows with the slots. It stays
//           powered down `downTime` s (a big board takes longer to reach and fix)
//   fixed:  it gives its rare part (`part`: the ⚔️ sword) and the Knight trophy (the record's garage.bosses.knight, latched
//           with ||= and never lowered), and it doesn't join the squad: it powers up gold and marches off home (it vanishes)
//   name:   the boss bar's name for it
const KNIGHT = {
  name: 'Knight', health: 500, scale: 1.3, topSpeed: 3.2, legTurn: 0.5, radius: 3.9, notice: 95, downTime: 40,
  weight: 0.15, shockK: 0.35, pushK: 0.3,
  sword: { reach: 3.2, arc: 0.9, windup: 0.85, swing: 0.3, dmg: 22, push: 10, cool: 1.8 },
  axe: { min: 14, max: 60, aim: 0.12, windup: 0.8, speed: 17, range: 75, y: 0.55, h: 1.0, r: 0.7, dmg: 18, push: 6, back: 2.5, cool: 4.5 },
  board: { math: 1, puzzles: 1 },
  part: 'sword',
};
// #141 (#117 N6, the children's Q1 A / Q2 A / Q3 A / Q4 A): a child's centipede, the second boss. Every number here is a
// starting value, tuned at the playtest. Waves.bossOf, ROBOT_TYPES.centipede, its brain (centipedeAI), its moves (centStep),
// its hit shape (centBalls), its fix board (bossPlan) and the 🏆 latch read them.
//   Q1 A: it alternates with the Knight on the boss waves (#355: and Razor, the three in turn: the Knight on 5, 20, 35 …, the
//   Centipede on 10, 25, 40 …, Razor on 15, 30, 45 …: bossOf)
//   scale:  its size against the model's (a child's model is about 5 m long and 3 m to its antenna tips in Blender; ×3 here, so it
//           rears up past a mech's head); radius: its front's body circle (what pushes against a mech)
//   hit:    its hit shape, in the model's metres (× scale): a ball on its head, its neck and its front segment ([forward, up,
//           radius]), and one on each of its 8 tail segments (`seg` m apart, `tailY` up, radius `tail[i]`), the tail's balls
//           following the tail's wave as it walks. Rounds, the rail, punches and kicks land on any of them
//   Q3 A, the coordinator's three moves, each after a wind-up (the ❗, it rears up and its armour pulses red, and it doesn't
//   turn), then on the move's own clock (centStep), as the poses' timeline has it:
//   laser:  `windup` s, then two red beams straight ahead from its laser lenses (`beam` s into the move, `r` m thick × scale);
//           at `at` s it hits the first running mech or ground squadmate whose body's near edge is within `reach` m of its
//           front (measured from r.pos along where it faces, and within `wide` m to the side of the body's edge): `dmg`. A
//           tree or a rock in front of the body stops it. It fires when a target is `min` m off or more, facing within `aim`
//   crunch: `windup` s, then its neck lunges, the saw swings across and its mandibles bite: at `at` s every running mech or
//           ground squadmate within `reach` m past the two bodies' edges and `arc` rad of where it faces takes `dmg`
//   dig:    `windup` s (it scoops at the ground), then the move on the timeline's DIG clock: it scoops down and is under by
//           0.5 s (the timeline's lift −3 m × scale puts it all under the floor), then tunnels at `speed` m/s to where its
//           target stood the moment it went under (that spot is locked: a homing dig could never miss), a moving dirt trail
//           over it the whole way (Q2 A's tell: a puff of dirt every `trail` s; the clock holds at 0.5 however long that takes). There it pops up (the clock
//           runs on from 1.05: lift +0.5 m × scale), and at 1.15 every running mech or ground squadmate within `reach` m of
//           the pop point (to the body's edge) whose feet are lower than `feet` m (a jump clears it) takes `dmg`; done at
//           1.5. Chosen at `min` to `max` m off. Q2 A: from going under to popping up nothing can hit it (rounds and blows
//           pass over it, the 🧲 can't shock it, nothing locks on to it)
//   cool:   s from a move's end to that move again
//   heavy, board, downTime: as the Knight's (Q4 A: beaten like the Knight); fixed it gives its rare part (`part`: the 🪚 saw)
//           and the Centipede trophy (garage.bosses.centipede, latched with ||=), and doesn't join the squad
const CENTIPEDE = {
  name: 'Centipede', health: 500, scale: 3, topSpeed: 4, legTurn: 0.7, radius: 2.4, notice: 95, downTime: 40,
  weight: 0.15, shockK: 0.35, pushK: 0.3,
  hit: { head: [0.28, 2.03, 0.62], neck: [0.12, 1.17, 0.5], body: [0, 0.45, 0.46], seg: 0.56, tailY: 0.42, tail: [0.44, 0.43, 0.42, 0.41, 0.4, 0.38, 0.36, 0.34] },
  laser: { windup: 0.85, reach: 18, wide: 0.6, at: 0.15, beam: [0.1, 0.55], dur: 0.75, r: 0.06, dmg: 14, push: 3, min: 5, aim: 0.15, cool: 3.2 },
  crunch: { windup: 0.85, reach: 2.8, arc: 0.9, at: 0.38, dur: 0.8, dmg: 20, push: 9, cool: 2 },
  dig: { windup: 0.85, speed: 9, reach: 3, feet: 1, dmg: 22, push: 8, min: 10, max: 34, trail: 0.07, cool: 7 },
  board: { math: 1, puzzles: 1 },
  part: 'saw',
};
// #355: Razor, the third boss (one of the boys' drawings): big, with a jagged, angular body, four long pointed blade legs, two
// long arms up and out each ending in a spiky gun, and three spinning saw discs on its body (one on top like a head, one each
// side). Built as drawn, the numbers literal (the boys' picks: a far stomp, a hard-hitting shot, a smash that throws you up);
// tuned at the playtest. Waves.bossOf, ROBOT_TYPES.razor, its brain (razorAI), its moves, its fix board (bossPlan) and the 🏆
// latch read them.
//   the rotation: the Knight on 5, 20, 35 …, the Centipede on 10, 25, 40 …, Razor on 15, 30, 45 … (bossOf)
//   scale:  its size against the model's (about 5.7 m to its gun tips in Blender; × scale here, so it towers over the Knight);
//           radius: its body circle (what pushes against a mech)
//   Each move starts with a wind-up (the ❗, its armour pulsing red, its saws spinning faster; it stops and doesn't turn), then:
//   stomp:  `windup` s (its front blade legs rise), then it slams them down and a shockwave rings out along the ground at
//           `speed` m/s to `reach` m (its far reach). As the ring passes each running mech or ground squadmate whose feet
//           are lower than `feet` m (a jump clears it), it takes `dmg` and is pushed out (`push`). Chosen within `max` m
//   shoot:  `windup` s (its guns swing down to aim), then both guns fire a round (ROBOT_HITS.rshot: `dmg` each, its speed
//           and range) from their muzzles at its target's middle; chosen `min` m off or more, facing within `aim` rad
//   smash:  `windup` s (both arms up over its head), then it smashes them down: every running mech or ground squadmate within
//           `reach` m past the two bodies' edges and `arc` rad of where it faces takes `dmg`, and a player's mech is thrown
//           `launch` m up into the air (a squadmate only pushed)
//   cool:   s from a move to that move again
//   heavy, board, downTime: as the Knight's; fixed it gives its rare part (`part`: the 💿 saw blade) and the Razor trophy
//           (garage.bosses.razor, latched with ||=), and doesn't join the squad
const RAZOR = {
  name: 'Razor', health: 500, scale: 2.4, topSpeed: 3, legTurn: 0.6, radius: 4.2, notice: 95, downTime: 40,
  weight: 0.15, shockK: 0.35, pushK: 0.3,
  stomp: { windup: 0.9, speed: 24, reach: 30, band: 2.5, feet: 1, dmg: 18, push: 12, max: 26, cool: 6 },
  shoot: { windup: 0.85, min: 9, aim: 0.15, dmg: 30, recoil: 0.45, cool: 3.5 },
  smash: { windup: 0.8, reach: 3, arc: 1.0, swing: 0.3, dmg: 16, push: 6, launch: 9, cool: 2.5 },
  board: { math: 1, puzzles: 1 },
  part: 'blade',
};
// #123 (#117 N4, a child's Q11): the satellite (the boys' drawing, page 1: a round body between two long solar-panel wings, "makes
// enemies stronger", "off the ground"). Every number here is a starting value, tuned at the playtest.
//   from:     every wave from this one brings one satellite (one at a time), boss waves too (BOSS_WAVE.satellite), so wave 5's
//             links to the Knight
//   health:   × the wave's toughness, like every wave robot
//   alt:      how high it floats (m over the ground: a drone flies at 5.2, the copier at 10.5); allyAlt: as a squadmate
//   reach:    punches and kicks can't touch it while it's higher than this (m: it's only in reach once it's down)
//   keep:     it hangs back, never nearer the closest player than this (m, along the ground), over the robots it boosts
//   topSpeed: m/s, slow
//   link:     visible beams to up to `max` robots within `range` m of it (along the ground, nearest first; a boss always
//             first): glitched robots when it's glitched, squadmates once it's fixed (its job boost: SQUAD_UP.link more
//             range a level). A linked robot hits `dmg` × harder and its glowing shield takes `take` × of every hit that lands
//             on it (not the 🧲's shock). The links drop the moment it's beaten (or a linked robot is)
//   lockPitch: the cannon's lock-on takes it over a robot on the ground or at drone height when the aim is tipped up this
//             far (rad); with nothing else in the lock-on's cone it's locked anyway
//   part:     its own part, the 🔆 solar panel
const SATELLITE = {
  from: 5, health: 60, alt: 13, allyAlt: 10, reach: 3, keep: 22, topSpeed: 4.5,
  link: { range: 30, max: 4, dmg: 1.5, take: 0.5 },
  lockPitch: 0.12,
  part: 'solar',
};
// #132 (Dad's and the children's answers, 2026-10-25): Easy, Normal and Hard. Each saved child picks theirs on the pilot
// pick (rec.mode; a new child, an old record and anything unknown: Normal); Guest can pick too, unsaved. A run keeps the mode
// it started with (Game.mode, latched by startGame). Every number of every mode is here, so a wave list or a multiplier is
// a one-line change. Waves (list, satellite, copier, spawn), the copier's clone and the mode chip (ModePick) read it.
//   order:     the chip's cycle (a tap, ▼ / S or the d-pad's down: the next one)
//   waves:     wave n's robots, written out, in place of Normal's rules on that wave (no extras, Ninja crew, copier or
//              satellite but what's listed). 'boss' is that wave's boss (Waves.bossOf), so a later boss (#141) slots in there.
//              Wave 5 here is the boss alone, whatever BOSS_WAVE says (which still holds on every wave not written out)
//   extras:    from the first wave not written out, Normal's extra robots × this, rounded down (the Ninja crew still takes the
//              last one's place)
//   ninja, copier, satellite: the first wave each can come on (Normal's rules after that); null: Normal's own (NINJA.from,
//              COPIER.wave.from, SATELLITE.from)
//   health:    × every glitched robot's health a wave brings (the satellite, the bosses and the copier's clone too), on top of
//              the wave's toughness (Waves.tough is untouched). Squadmates aren't glitched: a fix sets their own
//   bars, hex: the chip's look (1, 2 or 3 bars lit, in this colour); name: its label, for screen readers
const MODES = {
  order: ['easy', 'normal', 'hard'],
  easy: { name: 'Easy', bars: 1, hex: '#3ee07a', health: 1, extras: 0.5, ninja: 6, copier: 6, satellite: 7,
    waves: { 1: ['drone'], 2: ['drone', 'charger'], 3: ['drone', 'charger', 'bouncer'], 4: ['drone', 'charger', 'bouncer', 'sniper'], 5: ['boss'] } },
  normal: { name: 'Normal', bars: 2, hex: '#ffd83d', health: 1, extras: 1, ninja: null, copier: null, satellite: null, waves: {} },
  hard: { name: 'Hard', bars: 3, hex: '#ff4d5e', health: 1.25, extras: 1, ninja: null, copier: null, satellite: null, waves: {} },
};
const modeOf = (m) => (MODES.order.includes(m) ? m : 'normal');
// #124 (#117 N5, Dad's option (a)): the boys' Blender models, slimmed for phones (models/robot-battle/*-lo.glb), worn by the
// five new robots in place of the ones built in code. Look only: no hitbox, number or brain changes. Models.load fetches them
// in the background at boot (never on file://); a robot spawned before its model is in, or whose model failed (offline, a
// 404), is built in code as before. Each model is anchored (`anchor`: its body joint's height in the file, put at the
// robot's origin; 0 = feet on the ground) and grown (`scale`) so its head is where the code-built one's is: the Knight's
// helm top at ROBOT_TYPES.knight.top, the Ninja's and the minion's head tops at their code-built ones' (just under `top`),
// the satellite's wing span and dish tip (beamY) and the copier's rim (3.3 m) as built in code. `joints`: the nodes the
// poses turn (MODEL_POSES); `keep`: meshes left whole to move on their own (the sword's glowing blade, the Ninja's side
// blades, the copier's ring of lights); `drop`: what the game doesn't use (the Knight's spear: its axe goes in that hand,
// at `axeAt`). hud: the health bar's height and width (robotHud), as built in code. rough / metal: the one body material's
// (metalness ≤ 0.35, or with no environment map the models go near-black)
const MODELS = {
  dir: 'models/robot-battle/',
  rough: 0.42, metal: 0.2,
  knight: { file: 'knight-lo.glb', scale: 3.83, anchor: 0, hud: [10.4 * KNIGHT.scale, 5],
    joints: ['J_Body', 'J_Head', 'J_Hip_L', 'J_Hip_R', 'J_Knee_L', 'J_Knee_R', 'J_Ankle_L', 'J_Ankle_R', 'J_Shoulder_L', 'J_Shoulder_R', 'J_Elbow_L', 'J_Elbow_R', 'J_Wrist_L', 'J_Wrist_R'],
    keep: { SwordBlade: 'edge' }, drop: ['Spear'], axeAt: [-0.12, 0, 0] },
  ninja: { file: 'ninja-lo.glb', scale: 1.82, anchor: 0, hud: [6.5, 3],
    joints: ['NJ_Body', 'NJ_Head', 'NJ_Shoulder_L', 'NJ_Shoulder_R', 'NJ_Elbow_L', 'NJ_Elbow_R', 'NJ_Hip_L', 'NJ_Hip_R', 'NJ_Knee_L', 'NJ_Knee_R'],
    keep: { NJ_FinL: 'body', NJ_FinR: 'body' } },
  minion: { file: 'sprinter-lo.glb', scale: 1.32, anchor: 0, hud: [3.9, 1.8],
    joints: ['SprinterA_Body', 'SprinterA_Head', 'SprinterA_Hip_L', 'SprinterA_Hip_R', 'SprinterA_Knee_L', 'SprinterA_Knee_R'] },
  satellite: { file: 'satellite-lo.glb', scale: 2.0, anchor: 6, hud: [3.4, 3.4],
    joints: ['SAT_Body', 'SAT_Panel_L', 'SAT_Panel_R'] },
  copier: { file: 'copier-lo.glb', scale: 2.6, anchor: 3,
    joints: ['CP_Body'], keep: Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['CP_Light' + i, 'lamp'])), drop: ['CP_Beam'] },
  // #141: a child's centipede, anchored at its feet and grown CENTIPEDE.scale (its hit shape is CENTIPEDE.hit, the same for
  // the code-built one). Its joints include mesh nodes the poses turn themselves (its 16 legs and 2 mandibles: Models.prep
  // gives each a pivot of its own, its rest turn kept), and `anchors` are meshes whose place the game needs (its laser
  // lenses, where the beams leave from)
  centipede: { file: 'centipede-lo.glb', scale: CENTIPEDE.scale, anchor: 0, hud: [3.4 * CENTIPEDE.scale, 5],
    joints: ['CE_Body', 'CE_Neck_1', 'CE_Neck_2', 'CE_Head', ...['Shoulder', 'Elbow', 'Wrist'].flatMap((j) => ['CE_' + j + '_L', 'CE_' + j + '_R']),
      ...Array.from({ length: 8 }, (_, i) => 'CE_Tail_' + (i + 1)), ...['L', 'R'].flatMap((s) => Array.from({ length: 8 }, (_, i) => `CE_Leg_${i + 1}_${s}`)), 'CE_Mandible_L', 'CE_Mandible_R'],
    anchors: ['CE_LaserLens_L', 'CE_LaserLens_R'] },
  // #355: Razor (one of the boys' drawings, modelled as the #124 robots were), anchored at its blade tips and grown RAZOR.scale.
  // Its three saw discs are `keep` meshes, each on a pivot of its own at its middle, so razorPose spins them (the head's on
  // its z, facing forward; the side ones' on x); its gun muzzles are `anchors`, where its rounds leave from
  razor: { file: 'razor-lo.glb', scale: RAZOR.scale, anchor: 0, hud: [6.4 * RAZOR.scale, 6],
    joints: ['RZ_Body', 'RZ_Shoulder_L', 'RZ_Shoulder_R', 'RZ_Elbow_L', 'RZ_Elbow_R', 'RZ_Hip_FL', 'RZ_Hip_FR', 'RZ_Hip_BL', 'RZ_Hip_BR'],
    keep: { RZ_Saw_Head: 'body', RZ_Saw_L: 'body', RZ_Saw_R: 'body' }, anchors: ['RZ_Muzzle_L', 'RZ_Muzzle_R'] },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const approach = (a, b, max) => (a < b ? Math.min(b, a + max) : Math.max(b, a - max));
const turnToward = (a, b, max) => wrapAngle(a + clamp(wrapAngle(b - a), -max, max));
const $ = (id) => document.getElementById(id);
