#!/usr/bin/env node
// Robot Battle: run the checks a change needs, up to two at a time (#342, "Faster checks").
//
// Picks the checks from the files that differ from the base (git: the merge-base with --base, to the files as they stand
// here, uncommitted and untracked ones too), prints what it picked and why, runs them, and prints one summary. FILES below
// is the map: each file of the game, the checks that cover it, and why. It leans to too many: a file that isn't in the map,
// robot-battle.html, the shared core and shared scripts run everything ("everything" is every scripts/rb-*.mjs but LEFT_OUT).
//
// One thing isn't taken literally: every edit to a split file also bumps its ?v=N in robot-battle.html and v in
// scripts/rb-split.json (rb-move-guard fails if it doesn't). A robot-battle.html whose only differences are the ?v=N of
// split files that changed too counts as part of those files' change. Anything else in it runs everything.
//
// The long suites are split by their own --run / --size / --logic / --touch into one job a section, so the jobs share the time
// out. The sections are read from the suite's own source: if its list can't be read, the suite runs whole. Each job has the
// suite's own time limit, unchanged, for its section. The second and later jobs start only while the 1-minute load is under
// BUSY (twice this machine's cores): on a machine that is busy already, two suites at once make each other reach their time
// limits, so there it runs one at a time.
// The two sections that compare frame times (centipede and razor, perf) run by themselves, after the rest.
//
// rb-no-names' real section is left out: it checks backups of real saves, which this script never reads.
//
// The map is checked against the checks' own source each time (USES below): a check that looks at the saved record, fixes a
// robot, plays in the world and so on, but isn't in the entry of the file that does it, is a gap, and then everything runs.
//
// Results: pass (exit 0 and a result line that says PASS, with at least one check counted;
// rb-jump-sweep and check-html.sh print no count, so their own result lines are matched whole), FAIL, TIMED OUT, CRASHED
// (anything else: killed, could not finish, no result line) and not run. Exit 0 only if every job picked passed; 1 if not;
// 2 if it could not start; 130 if stopped (Ctrl-C). Each job has its own headless Chrome (the suites start them, muted) and its
// own temporary folder. On every way out this stops the jobs it started, by process id, and any process they left behind.
//
// Usage:
//   node scripts/rb-changed.mjs                      # what differs from origin/main, up to 2 jobs at a time
//   node scripts/rb-changed.mjs --dry-run            # only print what it would run, and why
//   node scripts/rb-changed.mjs --base REF --jobs 1  # against another base; always one at a time
//   node scripts/rb-changed.mjs --dry-run --base REF --head REF   # what a past change would have run (dry run only)
//   node scripts/rb-changed.mjs --checks wave-picker,world-kits   # these checks, whatever changed (--checks all: everything)
//   node scripts/rb-changed.mjs --logs DIR           # keep every job's output there (else only when something didn't pass)
//   node scripts/rb-changed.mjs --self-check         # check the map and the runner; no browser, a few seconds
// Run git fetch first, so that origin/main is main. Node 22+. No packages.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const self = fileURLToPath(import.meta.url), repo = path.resolve(path.dirname(self), '..');
const PAGE = 'robot-battle.html', MANIFEST = 'scripts/rb-split.json', ME = 'rb-changed';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = () => Math.round(os.loadavg()[0] * 10) / 10;
const BUSY = 2 * os.cpus().length;   // see above: at this load or over, no second job is started

// ---------------------------------------------------------------------------------------------------------------- the map
const ALL = 'everything';
// never run by this script, and why
const LEFT_OUT = {
  'rb-perf': 'a measurement (frame times to read against another build), not a pass or fail check: run it by hand',
};
// with any change to a file of the game: what is pinned about the files themselves
const ALWAYS = ['check-html', 'move-guard', 'split-404', 'no-names:names'];
// the checks on real backups (rb-saves-compat's folder of them, rb-no-names' real section) are Daniel's: this script never runs them
const WORLD = ['world', 'world-battle', 'world-cave', 'world-checkpoints', 'world-city', 'world-climb', 'world-crews', 'world-harder',
  'world-kits', 'world-parts', 'world-ramp', 'world-rings', 'world-saved', 'world-squad-saved', 'world-stay-gone', 'world-two', 'razor-world'];
// every check that plays the game. A new check goes in here, or in an entry below, or in LEFT_OUT: until it does, everything runs
const GAME = ['boss-bar-layout', 'boss-trophy', 'centipede', 'division', 'fact-progress', 'jump-sweep', 'modes', 'no-names', 'razor',
  'saves-compat', 'wave-picker', 'wiring-lock', ...WORLD];
const but = (...skip) => { for (const c of skip) if (!GAME.includes(c)) throw new Error(`${c} isn't in GAME`); return GAME.filter((c) => !skip.includes(c)); };   // all of GAME but these
const G = 'robot-battle/';
// each file of the game (scripts/rb-split.json's list): [its checks, why]
const FILES = {
  [G + 'style.css']: [ALL, 'every screen is laid out by it'],
  [G + 'touchpad.js']: [ALL, 'the touch controller is up in every touch run, and engine.js and play.js read it each frame'],
  [G + 'tuning.js']: [ALL, 'shared core: the numbers every other file reads (WEAPON, PARTS, MECH, WAVE, WORLD ...)'],
  [G + 'icons.js']: [ALL, 'every screen, sprite and table draws its icons'],
  [G + 'saves.js']: [but('jump-sweep', 'boss-bar-layout', 'razor-world', 'world-ramp'),
    'the store and the backups: every check that looks at the storage keys or the saved record, or restores a backup. Left: four that only put made-up profiles in an empty store to start from, and check nothing saved'],
  [G + 'math.js']: [but('razor-world'),
    'the facts, profiles and records (trophies, squad, waves, the world\'s lists), and the seeded random numbers the meadow and the props use: every check that answers a fact or looks at the saved record. Left: razor-world, Razor\'s moves and look in the world, which answers no fact and checks nothing saved'],
  [G + 'engine.js']: [ALL, 'shared core: the renderer, the camera, the keys, Game'],
  [G + 'meadow.js']: [ALL, 'shared core: groundH, the obstacles and the props are under everything that moves'],
  [G + 'mech.js']: [ALL, 'shared core: every run drives a mech'],
  [G + 'title.js']: [ALL, 'every run starts through it (the pilots, the wave, mode and world picks, startGame)'],
  [G + 'combat.js']: [ALL, 'shared core: every hit, on robots, mechs and props'],
  [G + 'models.js']: [['centipede', 'razor', 'razor-world', 'boss-bar-layout', 'world-two', 'world-battle'],
    'the .glb models load only over http (never on file://): the two that check the models themselves, and the four others that fight, lay out or play beside the robots over http. rb-no-names and rb-saves-compat serve the game over http too, but check names and saves, nothing a model changes; rb-split-404 does, and runs with every file'],
  [G + 'squad.js']: [ALL, 'shared core: playerTick, the beams and the squad run in every frame'],
  [G + 'robots.js']: [ALL, 'shared core: the robots, their brains and the bosses are in every run'],
  [G + 'pickups.js']: [['modes', 'centipede', 'razor', 'jump-sweep', 'boss-trophy', 'wave-picker', ...WORLD],
    'the kits, beacons and hidden parts: world.js, waves.js, robots.js and two-player.js place, drop and take them, in the world and in waves. Left: those that check no kit, beacon or hidden part, and no part picked up (rb-wiring-lock only looks whether the bag\'s panel is up)'],
  [G + 'world.js']: [[...WORLD, 'boss-bar-layout', 'razor', 'boss-trophy', 'saves-compat'],
    'the endless world: every check that plays in it or reads what it saves. The rest play waves, where its code is behind Game.world'],
  [G + 'panels.js']: [ALL, 'FixUI: the engine\'s keys, play.js\'s pad and pause, and nearly every check fixes a robot or closes a panel through it'],
  [G + 'progress.js']: [ALL, 'it holds the HUD (updateHud, the boss bar) as well as the progress grid, parent view and backups'],
  [G + 'garage.js']: [['boss-trophy', 'modes', 'centipede', 'razor', 'wiring-lock', 'division', 'no-names', 'saves-compat', 'jump-sweep',
    'wave-picker', 'world', 'world-ramp', 'world-harder', 'world-parts', 'world-rings', 'world-saved', 'world-squad-saved', 'world-stay-gone', 'world-two', 'world-battle'],
    'the garage, trophies and upgrades: every check that opens it, takes a robot apart, or wins or saves a part or a trophy; and mech.js reads its upgrades (jump-sweep, world-battle)'],
  [G + 'play.js']: [ALL, 'shared core: the main loop, the input and the pause menu'],
  [G + 'two-player.js']: [[...WORLD, 'boss-bar-layout', 'boss-trophy', 'razor:world', 'jump-sweep'],
    'two players is in the world only (Two.may), and hooks what is taken, smashed, fixed, won and put away there: every check that plays in the world (rb-razor\'s world section), and jump-sweep for the hits. Left: those that only play waves'],
  [G + 'waves.js']: [but('fact-progress', 'no-names', 'jump-sweep'),
    'the waves: every check that picks, clears or checks a wave, or fixes a robot or takes one apart (Waves.check counts it), or plays in the world, whose robots take their health from it. Left: three that start a run at most, and check nothing about its wave'],
  [G + 'boot.js']: [ALL, 'shared core: window.__rb, which every check drives the game through, and the start of the game'],
};
// what a check's own source shows it uses: a check that matches must be in that file's entry, or the map has a gap (see
// mapProblems). It finds what is written in the check, not everything it runs: the entries above name more than this does
const SAVED = /Object\.keys\(localStorage\)|localStorage\.(?:key|getItem)\(|\bFacts\.(?:rec|peek)\b|\bR\.(?:backup|restore)\(/;
const PLAYS_WORLD = /\bR\.World\b|\bworldGo\(|\bR\.world/;
const USES = {
  [G + 'saves.js']: [SAVED, 'looks at the storage keys or the saved record'],
  [G + 'math.js']: [new RegExp(SAVED.source + '|\\.facts\\b|\\bFacts\\.'), 'looks at the saved record or answers a fact'],
  [G + 'models.js']: [/\bR\.models\(|\bModels\.|\bMODELS\b/, 'checks the models'],
  [G + 'pickups.js']: [/\.bag\b|\bKits\b|\bHidden\b|\.kits\b|\.hidden(?:Found)?\b/, 'looks at the kits, the hidden parts or the bag'],
  [G + 'world.js']: [PLAYS_WORLD, 'plays in the world'],
  [G + 'garage.js']: [/\.bag\b|\bR\.(?:garage|upgrade|paint|plating|build)\(|\bGarage\b|\.trophies\b|\bchoose\([^)]*'parts'/, 'opens the garage, or takes a part or a trophy'],
  [G + 'two-player.js']: [new RegExp(PLAYS_WORLD.source + '|\\bR\\.(?:two|net|twoStatus|twoPage)\\b'), 'plays in the world or with two players'],
  [G + 'waves.js']: [new RegExp(PLAYS_WORLD.source + /|\bchoose\([^)]*'(?:fix|parts)'|\bR\.(?:nextWave|waveTo|waves|waveList|bossWaves)\(|\bWaves\b|\bG\.wave\b/.source), 'plays a wave or in the world, or fixes a robot or takes one apart'],
};
// other files the checks read (repo path, or a folder ending in /): [its checks, why]
const OTHERS = {
  'scripts/ww-relay.mjs': [ALL, 'shared script: world-battle runs it, and the other two-player checks copy its rules'],
  'scripts/check-html.sh': [['check-html'], 'its own check'],
  'scripts/rb-load-order/': [['load-order'], 'the page rb-load-order serves; nothing else reads it'],
  'scripts/rb-saves-fixtures.json': [['saves-compat'], 'its fixtures; nothing else reads them'],
  'scripts/rb-move-guard-selftest.json': [['move-guard-selftest'], 'its cases; nothing else reads them'],
  'models/robot-battle/': [ALL, 'the robots\' models'],
};
// files no Robot Battle check depends on (no-names scans scripts/, wild-world.html and cube-cooperation.html as well: see plan)
const NOT_ROBOT_BATTLE = [
  /^(cowboy-duel|cube-cooperation|family-knockout|neon-dash|ocean|ocean-scene-v1|wild-world)\.html$/,
  /^scripts\/(cc|fk|nd|ow|ww)-[^/]*$/, /^docs\//, /^\.claude\//, /^\.github\//, /^\.gitignore$/, /^\.mcp\.json$/, /^[^/]+\.(md|png|jpg)$/,
];

// ---------------------------------------------------------------------------------------------------- the checks and jobs
// every scripts/rb-*.mjs there is, but this one: read from the folder, so a new one is in "everything" at once
const listChecks = (dir = path.join(repo, 'scripts')) => fs.readdirSync(dir).filter((f) => /^rb-.*\.mjs$/.test(f) && f !== ME + '.mjs').map((f) => f.slice(3, -4)).sort();
const SPLIT = ['centipede', 'division', 'wiring-lock', 'modes', 'wave-picker', 'razor', 'no-names', 'world-city'];
const ALONE = ['centipede:perf', 'razor:perf'];   // they compare frame times with main's: another job at once would spoil them
const FIRST = ['world-city:logic', 'centipede:logic', 'razor:logic', 'division:logic', 'wiring-lock:logic', 'modes:logic', 'wave-picker:logic', 'world-checkpoints'];   // the longest

// a split suite's sections, from its own source: [{ name, args }], or null when its list isn't written the way we know
// (then it runs whole). The whole line that picks the runs must match, so a suite that changes how it picks them isn't guessed at
function sectionsOf(src) {
  const list = (s) => (s && /^(?:'[^']+'(?:, )?)*$/.test(s.replace(/,\s*$/, '')) ? [...s.matchAll(/'([^']+)'/g)].map((m) => m[1]) : null);
  if ((src.match(/^const runs = /gm) || []).length !== 1) return null;
  // (rb-world-city: two parts, no sizes)
  if (/^const runs = logicOnly && !touchOnly \? \['logic'\] : touchOnly && !logicOnly \? \['touch'\] : \['logic', 'touch'\];/m.test(src)) return ['logic', 'touch'].map((name) => ({ name, args: ['--' + name] }));
  const sizes = list(/^const SIZES = \[([^\]]*)\];/m.exec(src)?.[1]); if (!sizes?.length) return null;
  let m, runs, arg;
  if ((m = /^const runs = logicOnly \? \['logic'\] : sizes\.length \? sizes : \['logic', \.\.\.SIZES\];/m.exec(src))) { runs = ['logic', ...sizes]; arg = (r) => (r === 'logic' ? ['--logic'] : ['--size', r]); }
  else if ((m = /^const runs = picked\.length \? picked : \[((?:'[^']+', )*)\.\.\.SIZES\];/m.exec(src))) { runs = [...list(m[1].trim()), ...sizes]; arg = (r) => ['--run', r]; }
  else if ((m = /^const runs = \(picked\.length \? picked : \[((?:'[^']+', )*)\.\.\.SIZES\]\)\.flatMap\(\(r\) => \(\/\^sweep-\(mouse\|touch\)\$\/\.test\(r\) \? SCREENS\.map\(\(q\) => r \+ ':' \+ q\) : \[r\]\)\);/m.exec(src))) {
    const screens = list(/^const SCREENS = \[([^\]]*)\];/m.exec(src)?.[1]); if (!screens?.length) return null;
    runs = [...list(m[1].trim()), ...sizes].flatMap((r) => (/^sweep-(mouse|touch)$/.test(r) ? screens.map((q) => r + ':' + q) : [r])); arg = (r) => ['--run', r];
  } else return null;
  return new Set(runs).size === runs.length ? runs.map((name) => ({ name, args: arg(name) })) : null;
}
// sections never run, and why (with no backup rb-no-names would only say it skipped this one, with no check counted)
const LEFT_SECTIONS = { 'no-names:real': 'it checks backups of real saves, which this script never reads' };
const leftSections = (checks) => Object.entries(LEFT_SECTIONS).filter(([s]) => checks.includes(s.split(':')[0])).map(([s, why]) => ({ check: 'rb-' + s, why: 'left out: ' + why }));
const readCheck = (c) => { try { return fs.readFileSync(path.join(repo, `scripts/rb-${c}.mjs`), 'utf8'); } catch { return ''; } };

// the jobs for a list of checks ('modes', or one section: 'no-names:names'): { name, cmd, args, alone }, longest first
function jobsFor(checks, base) {
  const jobs = [], notes = [];
  const add = (name, args, cmd = process.execPath) => { if (!jobs.some((j) => j.name === name)) jobs.push({ name, cmd, args, alone: ALONE.includes(name) }); };
  for (const c of checks) {
    const [suite, only] = [c.split(':')[0], c.split(':').slice(1).join(':')], file = path.join(repo, `scripts/rb-${suite}.mjs`);
    if (suite === 'check-html') add(suite, [path.join(repo, 'scripts/check-html.sh'), path.join(repo, PAGE)], '/bin/bash');
    else if (suite === 'self-check') add(suite, [self, '--self-check']);
    else if (suite === 'move-guard' || suite === 'saves-compat') add(suite, [file, '--base', base]);
    else if (SPLIT.includes(suite)) {
      const S = sectionsOf(readCheck(suite)), pick = S?.filter((s) => (!only || s.name === only) && !LEFT_SECTIONS[`${suite}:${s.name}`]);
      if (pick?.length) for (const s of pick) add(`${suite}:${s.name}`, [file, ...s.args]);
      else { notes.push(`rb-${suite}: its sections can't be read from its source any more, so it runs whole${leftSections([suite]).map((s) => ` (but not ${s.check}, which it skips without a backup)`).join('')}`); add(suite, [file]); }
    } else add(suite, [file]);
  }
  // a suite that runs whole covers its sections
  const whole = new Set(jobs.map((j) => j.name)), kept = jobs.filter((j) => !j.name.includes(':') || !whole.has(j.name.split(':')[0]));
  const rank = (j) => (FIRST.includes(j.name) ? FIRST.indexOf(j.name) : 99);
  return { jobs: kept.sort((a, b) => a.alone - b.alone || rank(a) - rank(b)), notes };
}

// ------------------------------------------------------------------------------------------------------------ picking
// is the page's only difference the ?v=N of split files that changed as well?
function onlyBumps(before, after, changed) {
  if (before == null || after == null) return false;
  const norm = (t) => changed.filter((f) => FILES[f]).reduce((s, f) => s.replace(new RegExp(`(["'])${f.replace(/[.]/g, '\\.')}\\?v=\\d+\\1`, 'g'), `$1${f}?v=*$1`), t);
  return norm(before) === norm(after);
}
// does the manifest still name the same files in the same order, and the same names shared? (where each was cut from, and v, only the guard reads)
function sameFiles(before, after) {
  const key = (t) => { const M = JSON.parse(t); return JSON.stringify([M.page, M.files.map((f) => f.path), M.bridged, M.testGlobals]); };
  try { return key(before) === key(after); } catch { return false; }
}

// what is wrong with a map, for the files and checks there are: [] is right
function mapProblems({ files = FILES, others = OTHERS, leftOut = LEFT_OUT, always = ALWAYS, splitFiles, checks, read = readCheck }) {
  const bad = [], known = new Set([...checks, 'check-html']);
  const each = (e) => (e === ALL ? [] : e);
  for (const f of splitFiles) if (!files[f]) bad.push(`${f} is a split file with no entry in the map`);
  for (const f of Object.keys(files)) if (!splitFiles.includes(f)) bad.push(`${f} is in the map, but isn't a split file`);
  for (const [f, e] of [...Object.entries(files), ...Object.entries(others)]) {
    if (!Array.isArray(e) || !e[1]) bad.push(`${f} gives no reason`);
    for (const c of each(e[0])) if (!known.has(c.split(':')[0])) bad.push(`${f} names ${c}, which isn't a check there is`);
    if (each(e[0]).some((c) => leftOut['rb-' + c])) bad.push(`${f} names a check that is left out`);
  }
  for (const c of always) if (!known.has(c.split(':')[0])) bad.push(`${c}, run with every file, isn't a check there is`);
  for (const [c, why] of Object.entries(leftOut)) { if (!checks.includes(c.slice(3))) bad.push(`${c} is left out, but isn't there`); if (!why) bad.push(`${c} is left out with no reason`); }
  // what each check's source uses (its comments and the made-up profiles' line aside)
  for (const c of checks.filter((c) => GAME.includes(c))) {
    const src = read(c).split('\n').filter((l) => !/^\s*\/\/|^const KIDS_JS = /.test(l)).join('\n');
    for (const [f, [re, what]] of Object.entries(USES)) { const e = files[f]?.[0], m = re.exec(src); if (m && e && e !== ALL && !e.some((x) => x.split(':')[0] === c)) bad.push(`rb-${c} ${what} (${m[0]}), but ${f} doesn't run it`); }
  }
  // named by an entry (or run with every file), not only part of "everything"
  const by = new Set(always.map((c) => c.split(':')[0]));
  for (const e of [...Object.values(files), ...Object.values(others)]) for (const c of each(e[0])) by.add(c.split(':')[0]);
  for (const c of checks) if (!by.has(c) && !leftOut['rb-' + c]) bad.push(`rb-${c} is in no entry of the map, and isn't left out`);
  return bad;
}

// the plan for a list of changed files: { rows: [{ file, checks, why }], checks, everything, problems, skipped }.
// bump: the page's only difference is its changed files' ?v=N; same: the manifest's list of files is as it was
function plan({ changed, bump = false, same = false, checks, splitFiles, map = {} }) {
  const files = map.files ?? FILES, others = map.others ?? OTHERS, leftOut = map.leftOut ?? LEFT_OUT, always = map.always ?? ALWAYS;
  const every = [...checks.filter((c) => !leftOut['rb-' + c]), 'check-html', 'self-check'];
  const rows = [], add = (file, list, why) => rows.push({ file, checks: [...new Set(list)], all: list === every, why });
  const give = (e) => (e === ALL ? every : [...e, ...always]);
  for (const f of changed) {
    const entry = Object.hasOwn(files, f) ? files[f] : null, check = /^scripts\/rb-(.+)\.mjs$/.exec(f)?.[1];
    const other = Object.keys(others).find((k) => (k.endsWith('/') ? f.startsWith(k) : f === k));
    if (entry) add(f, give(entry[0]), entry[1]);
    else if (f === PAGE) { if (bump) add(f, always, 'only the ?v=N of the split files that changed'); else add(f, every, 'the page itself changed'); }
    else if (f === MANIFEST) { if (same) add(f, ['move-guard', 'move-guard-selftest', 'split-404'], 'the split\'s list, naming the same files: only these read it'); else add(f, every, 'the list of split files changed'); }
    else if (f === `scripts/${ME}.mjs`) add(f, ['self-check', 'move-guard', 'no-names:names'], 'this script: its own check, and the two that read every script');
    else if (check && checks.includes(check)) {
      if (leftOut['rb-' + check]) add(f, ['move-guard', 'no-names:names'], `left out (${leftOut['rb-' + check]}); only the two checks that read every script`);
      else if (check === 'move-guard') add(f, ['move-guard', 'move-guard-selftest', 'no-names:names'], 'a changed check runs itself, and the two that read every script; rb-move-guard-selftest is the check on this one');
      else add(f, [check, 'move-guard', 'no-names:names'], 'a changed check runs itself, and the two that read every script');
    } else if (other) add(f, others[other][0] === ALL ? every : [...others[other][0], ...(f.startsWith('scripts/') ? ['no-names:names'] : [])], others[other][1]);
    else if (NOT_ROBOT_BATTLE.some((re) => re.test(f))) {
      if (f.startsWith('scripts/') || f === 'wild-world.html' || f === 'cube-cooperation.html') add(f, ['no-names:names'], 'not Robot Battle, but rb-no-names reads it for names');
      else add(f, [], 'not Robot Battle: no check reads it');
    } else add(f, every, 'not in the map');
  }
  const problems = mapProblems({ files, others, leftOut, always, splitFiles, checks });
  if (problems.length && rows.some((r) => r.checks.length)) add('(the map)', every, 'it doesn\'t match the files and checks there are: ' + problems.join('; '));
  const picked = [...new Set(rows.flatMap((r) => r.checks))], full = new Set(picked.filter((c) => !c.includes(':')));
  const list = picked.filter((c) => !c.includes(':') || !full.has(c.split(':')[0]));
  const ran = new Set(list.map((c) => c.split(':')[0]));
  const skipped = checks.filter((c) => !ran.has(c)).map((c) => ({ check: 'rb-' + c, why: leftOut['rb-' + c] ? 'left out: ' + leftOut['rb-' + c] : 'not picked: nothing that changed needs it' })).concat(leftSections(list));
  return { rows, checks: list, everything: rows.some((r) => r.all), problems, skipped };
}

// ------------------------------------------------------------------------------------------------------------- running
// how a job ended. Only exit 0 with a result line that says PASS and counts a check is a pass
function judge({ code, signal, out, stopped, overdue }) {
  if (stopped) return { result: 'STOPPED', detail: 'stopped before it finished' };
  const counts = [...out.matchAll(/(\d+)\/(\d+) (?:checks )?(?:pass|cases as expected)\b[^\n]*/g)].at(-1), n = counts ? `${counts[1]}/${counts[2]}` : '';
  if (overdue) return { result: 'TIMED OUT', n, detail: overdue };
  const late = /hard timeout:[^\n]*|did not finish: over [\d.]+ min: killed/.exec(out)?.[0];
  if (code === 124 || (code !== 0 && late)) return { result: 'TIMED OUT', n, detail: late || 'exit 124' };
  if (code === 0) {
    if (counts && +counts[1] === +counts[2] && +counts[2] > 0 && /: PASS\s*$/.test(counts[0])) return { result: 'pass', n };
    if (/^[1-9]\d* run\(s\), all identical: PASS\s*$/m.test(out)) return { result: 'pass', n: '' };   // rb-jump-sweep: no count
    if (/^ok {2}robot-battle\.html |^ok {2}\S*\/robot-battle\.html /m.test(out) && !/^FAIL/m.test(out)) return { result: 'pass', n: '' };   // check-html.sh
    return { result: 'CRASHED', n, detail: 'exit 0, but no result line that says PASS with a check counted' };
  }
  if (code === 1 && (/: FAIL\s*$/m.test(out) || /^FAIL {2}\S*robot-battle\.html /m.test(out))) return { result: 'FAIL', n, detail: 'a check failed' };
  return { result: 'CRASHED', n, detail: signal ? `killed (${signal})` : `exit ${code}, could not finish` };
}

// the processes there are now: at (id -> its start time, so an id used again by another process isn't taken for it), and
// tree(pid): that process and every one under it, by parent id, as a Map like at
function processes() {
  const r = spawnSync('ps', ['-axo', 'pid=,ppid=,lstart='], { encoding: 'utf8', maxBuffer: 1 << 26 }), kids = new Map(), at = new Map();
  for (const l of (r.stdout || '').split('\n')) { const m = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(l); if (m) { at.set(+m[1], m[3]); if (!kids.has(+m[2])) kids.set(+m[2], []); kids.get(+m[2]).push(+m[1]); } }
  const tree = (pid, out = new Map()) => { if (at.has(pid) && !out.has(pid)) { out.set(pid, at.get(pid)); for (const k of kids.get(pid) || []) tree(k, out); } return out; };
  return { at, tree };
}
const killIf = (seen) => { if (!seen.size) return; const { at } = processes(); for (const [p, when] of seen) if (at.get(p) === when) { try { process.kill(p, 'SIGKILL'); } catch {} } };

// runs jobs, n at a time (the ones marked alone last, one by one); resolves to a result a job, in the jobs' order
// every suite stops itself at its own limit; LAST_RESORT is past the longest of those, for one too stuck to do that
const LAST_RESORT_MS = 75 * 60 * 1000;
async function runJobs(jobs, { n = 2, busy = Infinity, logs, say = console.log, lastResort = LAST_RESORT_MS, grace = 10000 }) {
  const live = new Map(), results = new Map(); let stopping = null, peak = load(), most = 0;
  const look = () => { const { tree } = processes(); for (const [pid, L] of live) for (const [p, when] of tree(pid)) L.seen.set(p, when); };   // what each job has started so far
  const watch = setInterval(() => { peak = Math.max(peak, load()); if (live.size) look(); }, 3000);
  const stopAll = async (why) => {
    if (stopping) return; stopping = why;
    look(); const all = [...live.values()];   // before the signal: a process whose parent has gone can't be found by it
    // a Ctrl-C in a terminal has reached the suites as well: let them close their Chromes before a second signal
    if (why === 'SIGINT') for (const end = Date.now() + 2000; live.size && Date.now() < end;) await sleep(50);
    for (const [pid, L] of live) { L.stopped = true; try { process.kill(pid, 'SIGTERM'); } catch {} }
    const end = Date.now() + grace; while (live.size && Date.now() < end) await sleep(50);
    for (const L of all) killIf(L.seen); const last = Date.now() + 3000; while (live.size && Date.now() < last) await sleep(50);
  };
  const codes = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 }, handlers = {};
  for (const s of Object.keys(codes)) process.on(s, handlers[s] = () => { process.exitCode = codes[s]; say(`\n${s}: stopping ${live.size} job(s)`); stopAll(s); });
  const onExit = () => { for (const pid of live.keys()) { try { process.kill(pid, 'SIGTERM'); } catch {} } };   // the last way out (an error in this script)
  process.on('exit', onExit);

  const one = (job) => new Promise((resolve) => {
    const log = path.join(logs, job.name.replace(/[^\w.-]+/g, '_') + '.log'), fd = fs.openSync(log, 'w'), t0 = Date.now(), l0 = load();
    // straight to a file: a suite that calls process.exit loses nothing it printed
    const p = spawn(job.cmd, job.args, { cwd: repo, stdio: ['ignore', fd, fd] }); fs.closeSync(fd);
    const L = { seen: new Map(), stopped: false, overdue: null }; if (p.pid) live.set(p.pid, L); most = Math.max(most, live.size);
    const timer = setTimeout(async () => { L.overdue = `over ${Math.round(lastResort / 6000) / 10} min, past its own limit: killed`; look(); try { p.kill('SIGTERM'); } catch {} await sleep(grace); if (live.has(p.pid)) killIf(L.seen); }, lastResort);
    let done = false;
    const end = async (code, signal, err) => {
      if (done) return; done = true; clearTimeout(timer);
      if (signal) await sleep(500);
      killIf(L.seen);   // whatever it left running (a suite that was killed had no chance to close its Chrome)
      live.delete(p.pid);
      const out = fs.readFileSync(log, 'utf8') + (err ? `\n${err}` : ''), r = { name: job.name, s: (Date.now() - t0) / 1000, load: [l0, load()], log, out, ...judge({ code, signal, out, stopped: L.stopped, overdue: L.overdue }) };
      results.set(job, r); say(`${line(r)}${r.detail ? '  ' + r.detail : ''}`); resolve();
    };
    p.on('error', (e) => end(null, null, e.message)); p.on('exit', (code, signal) => end(code, signal));
  });
  try {
    const pool = async (list, k) => { const q = [...list]; await Promise.all(Array.from({ length: Math.min(k, q.length) }, async () => {
      while (q.length && !stopping) { if (live.size && load() >= busy) await sleep(1000); else await one(q.shift()); }
    })); };
    await pool(jobs.filter((j) => !j.alone), n); await pool(jobs.filter((j) => j.alone), 1);
    while (stopping && live.size) await sleep(50);
  } finally { clearInterval(watch); process.off('exit', onExit); for (const s of Object.keys(codes)) process.off(s, handlers[s]); }
  return { results: jobs.map((j) => results.get(j) || { name: j.name, result: 'not run', detail: `stopped (${stopping}) before it started` }), peak, most, stopped: stopping };
}
const mins = (s) => (s < 90 ? `${s.toFixed(1)} s` : `${(s / 60).toFixed(1)} min`);
const line = (r) => `${r.result.padEnd(9)} ${r.name.padEnd(28)} ${(r.n || '').padStart(9)} ${r.s == null ? '' : mins(r.s).padStart(9)}${r.load ? `   load ${r.load[0]} -> ${r.load[1]}` : ''}`;
// 0 only if there are results and every one is a pass
const exitCode = (results) => (results.length > 0 && results.every((r) => r.result === 'pass') ? 0 : 1);

function summary({ results, peak, most }, skipped, wall, n) {
  const count = (k) => results.filter((r) => r.result === k).length, kinds = ['pass', 'FAIL', 'TIMED OUT', 'CRASHED', 'STOPPED', 'not run'];
  console.log(`\nSummary (${n === 1 ? 'one at a time' : `up to ${n} at a time, most at once ${most}`}, ${mins(wall)}, highest load ${peak})`);
  for (const r of results) console.log('  ' + line(r));
  for (const r of results.filter((x) => x.result !== 'pass')) {
    console.log(`\n${r.result}  ${r.name}: ${r.detail || ''}${r.log ? `\n  its output: ${r.log}` : ''}`);
    const bad = (r.out || '').split('\n').filter((l) => /^\s*(FAIL\b|page error|\S+: did not finish|hard timeout)/i.test(l)); for (const l of bad.slice(0, 8)) console.log('  ' + l.slice(0, 300)); if (bad.length > 8) console.log(`  ... and ${bad.length - 8} more`);
  }
  console.log('\nChecks not run:'); for (const s of skipped) console.log(`  ${s.check}: ${s.why}`); if (!skipped.length) console.log('  none');
  console.log(`\n${kinds.map((k) => `${count(k)} ${k}`).join(', ')}: ${exitCode(results) ? 'NOT PASSED' : 'PASS'}`);
}

// ----------------------------------------------------------------------------------------------------------- self-check
async function selfCheck() {
  const out = [], ok = (name, pass, got) => { out.push(!!pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : '\n        ' + JSON.stringify(got)?.slice(0, 600)}`); };
  const checks = listChecks(), M = JSON.parse(fs.readFileSync(path.join(repo, MANIFEST), 'utf8')), splitFiles = M.files.map((f) => f.path);
  const at = { checks, splitFiles }, P = (changed, o = {}) => plan({ changed, ...at, ...o }), every = checks.filter((c) => !LEFT_OUT['rb-' + c]);
  const isAll = (p) => p.everything && every.every((c) => p.checks.includes(c));
  // the map
  let bad = mapProblems(at); ok(`the map has every split file (${splitFiles.length}) and every rb-*.mjs (${checks.length}, ${Object.keys(LEFT_OUT).length} left out)`, bad.length === 0 && splitFiles.length > 0, bad);
  const without = (o, k) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k));
  bad = mapProblems({ ...at, files: without(FILES, G + 'garage.js') }); ok('a map with garage.js taken out is caught', bad.some((b) => b.includes('garage.js')), bad);
  bad = mapProblems({ ...at, checks: [...checks, 'brand-new'] }); ok('a new check nobody put in the map is caught', bad.some((b) => b.includes('rb-brand-new')) && P([G + 'world.js'], { checks: [...checks, 'brand-new'] }).checks.includes('brand-new'), bad);
  bad = mapProblems({ ...at, checks: checks.filter((c) => c !== 'world-kits') }); ok('an entry naming a check that is gone is caught', bad.some((b) => b.includes('world-kits')), bad);
  bad = mapProblems({ ...at, leftOut: {} }); ok('a check neither in the map nor left out (rb-perf, its reason taken out) is caught', bad.some((b) => b.includes('perf')), bad);
  let p = P([G + 'garage.js'], { map: { files: without(FILES, G + 'pickups.js') } }); ok('with the map wrong, a change that would run a few checks runs everything', isAll(p), p.checks);
  // what the checks' source uses
  const real = mapProblems(at).filter((b) => b.includes("doesn't run it")); ok(`every check whose source uses a file of the map is in its entry (${Object.keys(USES).length} files)`, real.length === 0, real);
  for (const [f, c] of [['saves.js', 'world-battle'], ['saves.js', 'world-cave'], ['saves.js', 'world-city'], ['math.js', 'world-battle'], ['math.js', 'world-cave'], ['math.js', 'world-city'], ['math.js', 'world-climb'], ['math.js', 'boss-bar-layout'],
    ['garage.js', 'wave-picker'], ['garage.js', 'world'], ['garage.js', 'world-ramp'], ['pickups.js', 'wave-picker'], ['waves.js', 'world-battle'], ['waves.js', 'world-stay-gone'], ['two-player.js', 'world-harder'], ['two-player.js', 'boss-trophy'], ['two-player.js', 'razor:world'], ['waves.js', 'world-parts'], ['waves.js', 'world-saved']]) {
    const files = { ...FILES, [G + f]: [FILES[G + f][0].filter((x) => x !== c), FILES[G + f][1]] }; bad = mapProblems({ ...at, files });
    ok(`${f} runs ${c}; with it taken out the gap is caught, and everything runs`, P([G + f]).checks.includes(c) && bad.length === 1 && bad[0].startsWith(`rb-${c.split(':')[0]} `) && isAll(P([G + f], { map: { files } })), bad);
  }
  // what runs everything
  for (const f of [G + 'brand-new.js', 'scripts/brand-new.mjs', 'brand-new.html', 'constructor', PAGE, MANIFEST, 'scripts/ww-relay.mjs', G + 'engine.js', G + 'play.js', G + 'boot.js', G + 'style.css', 'models/robot-battle/knight-lo.glb']) ok(`${f} runs everything`, isAll(P([f])), P([f]).checks);
  ok('an unknown file with a small change still runs everything', isAll(P([G + 'garage.js', G + 'brand-new.js'])));
  // what doesn't
  p = P([G + 'world.js', PAGE, MANIFEST], { bump: true, same: true }); ok('world.js with its ?v=N runs the world checks, not everything', !p.everything && WORLD.every((c) => p.checks.includes(c)) && !p.checks.includes('division'), p.checks);
  ok('every split file runs the checks on the files themselves', splitFiles.every((f) => ALWAYS.every((c) => { const q = P([f]).checks; return q.includes(c) || q.includes(c.split(':')[0]); })));
  ok('a changed check runs itself', every.every((c) => P([`scripts/rb-${c}.mjs`]).checks.includes(c)));
  p = P(['scripts/rb-move-guard.mjs']); ok('a changed rb-move-guard runs its self-test too', ['move-guard', 'move-guard-selftest', 'no-names:names'].every((c) => p.checks.includes(c)) && p.checks.length === 3, p.checks);
  const twice = [...splitFiles, PAGE, MANIFEST, ...Object.keys(OTHERS), ...checks.concat(ME).map((c) => `scripts/rb-${c}.mjs`)].filter((f) => P([f]).rows.some((r) => new Set(r.checks).size !== r.checks.length)); ok('no row names a check twice', twice.length === 0, twice);
  ok('wild-world.html and cube-cooperation.html each run the names scan, and only that', ['wild-world.html', 'cube-cooperation.html'].every((f) => P([f]).checks.join() === 'no-names:names'));
  p = P(['ocean.html', 'README.md']); ok('another game\'s page picks nothing', p.checks.length === 0, p.checks);
  ok('files not run are named with why', P([G + 'world.js']).skipped.some((s) => s.check === 'rb-perf' && /left out/.test(s.why)) && P([G + 'world.js']).skipped.some((s) => s.check === 'rb-division'));
  // the ?v=N rule
  const page = '<link href="robot-battle/style.css?v=4">\n<script defer src="robot-battle/garage.js?v=1"></script>\n<script defer src="robot-battle/world.js?v=1"></script>\n', b1 = page.replace('garage.js?v=1', 'garage.js?v=2');
  ok('the page with only garage.js\'s ?v=N changed, garage.js changed too: part of that change', onlyBumps(page, b1, [G + 'garage.js', PAGE]));
  ok('... garage.js not changed, another file\'s ?v=N, or one more character: the page changed', !onlyBumps(page, b1, [PAGE]) && !onlyBumps(page, b1.replace('world.js?v=1', 'world.js?v=2'), [G + 'garage.js']) && !onlyBumps(page, b1 + ' ', [G + 'garage.js']) && !onlyBumps(page, b1.replace('defer ', ''), [G + 'garage.js']) && !onlyBumps(null, b1, [G + 'garage.js']));
  const mj = (o) => JSON.stringify({ page: PAGE, files: [{ path: 'a', v: 1 }, { path: 'b', v: 1 }], bridged: [], testGlobals: {}, ...o });
  ok('the manifest: a new v is the same list; a file more, another order or broken JSON is not', sameFiles(mj(), mj({ files: [{ path: 'a', v: 2 }, { path: 'b', v: 1 }] })) && !sameFiles(mj(), mj({ files: [{ path: 'a' }] })) && !sameFiles(mj(), mj({ files: [{ path: 'b' }, { path: 'a' }] })) && !sameFiles(mj(), '{'));
  // the sections
  for (const s of SPLIT) { const S = sectionsOf(readCheck(s)); ok(`rb-${s}'s sections are read from its source (${S?.length ?? 0})`, S?.length > 1, S); }
  ok('a suite that picks its runs another way isn\'t split', sectionsOf(readCheck('modes').replace('const runs = logicOnly', 'const runs = extra.length ? extra : logicOnly')) === null && sectionsOf(readCheck('division').replace("'logic', ...SIZES", "'logic', ...MORE, ...SIZES")) === null);
  const city = readCheck('world-city'), cityJobs = jobsFor(['world-city'], 'origin/main').jobs;
  ok('rb-world-city is two jobs, logic (--logic) and touch (--touch), and not whole as well', cityJobs.map((j) => [j.name, ...j.args.slice(1)].join(' ')).join() === 'world-city:logic --logic,world-city:touch --touch', cityJobs);
  ok('... and with a third part in its list it isn\'t split', sectionsOf(city) !== null && sectionsOf(city.replace(": ['logic', 'touch'];", ": ['logic', 'touch', 'more'];")) === null);
  const J = jobsFor(every, 'origin/main'), noJob = FIRST.concat(ALONE).filter((n) => !J.jobs.some((j) => j.name === n)); ok('every job named as one of the longest, or as run alone, is a job', noJob.length === 0, noJob);
  ok(`everything is ${J.jobs.length} jobs, every check in it, the frame-time sections alone and last`, every.every((c) => J.jobs.some((j) => j.name.split(':')[0] === c)) && J.jobs.slice(-2).every((j) => j.alone) && J.notes.length === 0, J.notes);
  ok('no job is given a backup, or a folder of them', !J.jobs.some((j) => j.args.some((a) => /^--backups?\b/.test(a))));
  ok('rb-no-names\' real section is there but never a job (not even by name), and is named as left out', sectionsOf(readCheck('no-names')).some((s) => s.name === 'real') && !J.jobs.some((j) => j.name === 'no-names' || j.name === 'no-names:real') && !P([G + 'saves.js']).checks.includes('no-names:real')
    && P([G + 'saves.js']).skipped.some((s) => s.check === 'rb-no-names:real' && /left out/.test(s.why)) && /left out/.test(spawnSync(process.execPath, [self, '--checks', 'no-names:real', '--dry-run'], { encoding: 'utf8' }).stderr));
  // a suite run by hand: nothing checked is no pass (#449). No browser: each stops before it, and CHROME is a program that only fails
  const ask = (c, ...a) => { const r = spawnSync(process.execPath, [path.join(repo, `scripts/rb-${c}.mjs`), ...a], { encoding: 'utf8', timeout: 60000, env: { ...process.env, CHROME: '/usr/bin/false' } }); return { code: r.status, out: r.stdout, err: r.stderr }; };
  const named = checks.filter((c) => readCheck(c).includes("'--only'")); ok(`there are suites that take --only (${named.join(', ')})`, named.length > 0);
  for (const c of named) {
    const first = /^const RUNS = \{\n(?:\s*\/\/[^\n]*\n)*\s*(?:async )?(\w+)/m.exec(readCheck(c))?.[1], tries = ['no-such-run', `${first},no-such-run`, 'constructor', ''].map((n) => [n, ask(c, '--only', n)]);
    ok(`rb-${c} --only: an unknown name, one beside a good one (${first}), 'constructor' and an empty one: exit 2, saying so and naming the runs`, first && tries.every(([n, r]) => r.code === 2 && r.err.includes(`no such run: ${JSON.stringify(n.split(',').at(-1))}.`) && r.err.includes(`The runs are: ${first}, `) && !/PASS/.test(r.out)), tries);
  }
  const skip = ask('no-names', '--run', 'real'); ok('rb-no-names --run real with no backup: skipped, nothing counted, exit 2', skip.code === 2 && /^real: SKIPPED/m.test(skip.out) && /^0\/0 .*NOTHING CHECKED$/m.test(skip.out), skip);
  // the runner, on made-up jobs
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-changed-self-'));
  try {
    const fake = (name, code) => ({ name, cmd: process.execPath, args: ['-e', code] }), good = fake('good', "console.log('x\\n3/3 checks pass: PASS')");
    const T = [
      [good, 'pass'], [fake('fails', "console.log('2/3 checks pass: FAIL'); process.exit(1)"), 'FAIL'],
      [fake('times-out', "console.error('hard timeout: over 15 min; closing Chrome'); process.exit(124)"), 'TIMED OUT'],
      [fake('times-out-2', "console.error('hard timeout: over 5 min; closing Chrome'); process.exit(2)"), 'TIMED OUT'],
      [fake('run-times-out', "console.log('names: did not finish: over 5 min: killed\\n9/9 checks pass, 1 run(s) did not finish: FAIL'); process.exit(2)"), 'TIMED OUT'],
      [fake('unfinished', "console.log('9/9 checks pass, 1 run(s) did not finish: FAIL'); process.exit(2)"), 'CRASHED'],
      [fake('throws', "throw new Error('no Chrome found')"), 'CRASHED'], [fake('killed', "process.kill(process.pid, 'SIGKILL')"), 'CRASHED'],
      [fake('no-checks', "console.log('0/0 checks pass: PASS')"), 'CRASHED'], [fake('silent', ''), 'CRASHED'],
      [{ name: 'missing', cmd: path.join(tmp, 'nothing-here'), args: [] }, 'CRASHED'],
    ];
    const R = await runJobs(T.map((t) => t[0]), { n: 3, logs: tmp, say() {} });
    T.forEach(([job, want], i) => { const r = R.results[i], c = exitCode([R.results[0], r]); ok(`a job that is "${job.name}" is ${want}, exit ${want === 'pass' ? 0 : 1}`, r.result === want && c === (want === 'pass' ? 0 : 1), [r.result, r.detail, c]); });
    const three = () => [1, 2, 3].map((i) => fake('busy' + i, "setTimeout(() => console.log('1/1 checks pass: PASS'), 400)"));
    const B = await runJobs(three(), { n: 3, busy: 0, logs: tmp, say() {} }), F = await runJobs(three(), { n: 3, logs: tmp, say() {} });
    ok('on a busy machine jobs run one at a time, all of them; on a quiet one, 3 at once', B.most === 1 && exitCode(B.results) === 0 && F.most === 3 && exitCode(F.results) === 0, [B.most, F.most]);
    ok('no jobs at all is not a pass', exitCode([]) !== 0);
    const stuck = await runJobs([fake('stuck', "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)")], { n: 1, logs: tmp, say() {}, lastResort: 600, grace: 500 });
    ok('a job stuck past its own limit is killed, and TIMED OUT', stuck.results[0].result === 'TIMED OUT', stuck.results[0]);
    // stopped part way: a job that ignores SIGTERM and has a process of its own
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
      const pids = path.join(tmp, sig + '.pids'), drv = path.join(tmp, sig + '.mjs'), kid = "process.on('SIGTERM', () => {}); process.on('SIGINT', () => {}); setInterval(() => {}, 1000);";
      const parent = `const c = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(kid)}]); require('fs').writeFileSync(${JSON.stringify(pids)}, process.pid + ' ' + c.pid); ${kid}`;
      fs.writeFileSync(drv, `import { runJobs, exitCode } from ${JSON.stringify(pathToFileURL(self).href)};\nconst r = await runJobs([{ name: 'a', cmd: process.execPath, args: ['-e', ${JSON.stringify(parent)}] }, { name: 'b', cmd: process.execPath, args: ['-e', ''] }], { n: 1, logs: ${JSON.stringify(tmp)}, grace: 600 });\nconsole.log(r.results.map((x) => x.result).join()); process.exit(process.exitCode || exitCode(r.results));\n`);
      const d = spawn(process.execPath, [drv], { stdio: ['ignore', 'pipe', 'pipe'] }); let text = ''; d.stdout.on('data', (x) => { text += x; }); d.stderr.on('data', (x) => { text += x; });
      const gone = new Promise((r) => d.on('exit', (c) => r(c)));
      for (let i = 0; i < 100 && !(fs.existsSync(pids) && fs.readFileSync(pids, 'utf8').includes(' ')); i++) await sleep(50);
      const ids = fs.readFileSync(pids, 'utf8').split(' ').map(Number); await sleep(200); const before = ids.every(alive); d.kill(sig);
      const code = await Promise.race([gone, sleep(10000).then(() => 'still running')]); await sleep(200); const left = ids.filter(alive); for (const x of left) process.kill(x, 'SIGKILL');
      ok(`${sig} part way: the job and the process it started are both gone, the rest isn't run, exit ${code}`, before && left.length === 0 && /STOPPED,not run/.test(text) && code > 0, { before, left, code, text });
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const n = out.filter(Boolean).length; console.log(`rb-changed self-check\n${n}/${out.length} checks pass: ${n === out.length ? 'PASS' : 'FAIL'}`);
  return n === out.length ? 0 : 1;
}

// ---------------------------------------------------------------------------------------------------------------- main
const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
const show = (ref, f) => { try { return git('show', `${ref}:${f}`); } catch { return null; } };
const here = (f) => { try { return fs.readFileSync(path.join(repo, f), 'utf8'); } catch { return null; } };

async function main() {
  const o = { base: 'origin/main', head: null, jobs: 2, dry: false, checks: null, logs: null }, args = process.argv.slice(2);
  const usage = (m) => { console.error(m + ' (--help for the options)'); return 2; };
  for (let i = 0; i < args.length; i++) {
    const a = args[i], val = () => { const v = args[++i]; if (v == null || v.startsWith('--')) throw new Error(`${a} needs a value`); return v; };
    try {
      if (a === '-h' || a === '--help') { console.log(fs.readFileSync(self, 'utf8').split('\nimport ')[0]); return 0; }
      else if (a === '--self-check') return await selfCheck();
      else if (a === '--dry-run') o.dry = true; else if (a === '--base') o.base = val(); else if (a === '--head') o.head = val();
      else if (a === '--jobs') { o.jobs = Number(val()); if (!Number.isInteger(o.jobs) || o.jobs < 1) throw new Error('--jobs needs a whole number, 1 or more'); }
      else if (a === '--checks') o.checks = val().split(','); else if (a === '--logs') o.logs = path.resolve(val()); else throw new Error(`no such option: ${a}`);
    } catch (e) { return usage(e.message); }
  }
  if (o.head && !o.dry) return usage('--head is for --dry-run only: the checks run the files as they stand here, not another commit\'s');
  const checks = listChecks(); let list, skipped, everything = false;
  if (o.checks) {
    const all = checks.filter((c) => !LEFT_OUT['rb-' + c]); list = o.checks.includes('all') ? [...all, 'check-html', 'self-check'] : o.checks.map((c) => c.replace(/^rb-/, ''));
    const no = list.filter((c) => ![...all, 'check-html', 'self-check'].includes(c.split(':')[0]) || (c.includes(':') && !sectionsOf(readCheck(c.split(':')[0]))?.some((s) => s.name === c.split(':').slice(1).join(':'))));
    const real = list.filter((c) => LEFT_SECTIONS[c]); if (real.length) return usage(`${real.map((c) => `${c} is left out: ${LEFT_SECTIONS[c]}`).join('; ')}`);
    if (no.length) return usage(`no such check to run: ${no.join(', ')}`);
    console.log(`Checks asked for by name (not picked from what changed): ${o.checks.join(', ')}`);
    skipped = checks.filter((c) => !list.some((x) => x.split(':')[0] === c)).map((c) => ({ check: 'rb-' + c, why: LEFT_OUT['rb-' + c] ? 'left out: ' + LEFT_OUT['rb-' + c] : 'not asked for' })).concat(leftSections(list));
  } else {
    let from, changed;
    try {
      from = git('merge-base', o.base, o.head || 'HEAD').trim();
      const z = (s) => s.split('\0').filter(Boolean);
      changed = z(git('diff', '--name-only', '--no-renames', '-z', from, ...(o.head ? [o.head] : []), '--'));
      if (!o.head) changed = [...new Set([...changed, ...z(git('ls-files', '--others', '--exclude-standard', '-z'))])];
    } catch (e) { return usage(`can't read what changed from ${o.base}: ${String(e.stderr || e.message).trim().split('\n')[0]}`); }
    const now = (f) => (o.head ? show(o.head, f) : here(f)), M = (() => { try { return JSON.parse(now(MANIFEST)).files.map((f) => f.path); } catch { return []; } })();
    const P = plan({ changed: changed.sort(), checks, splitFiles: M, bump: onlyBumps(show(from, PAGE), now(PAGE), changed), same: sameFiles(show(from, MANIFEST), now(MANIFEST)) });
    console.log(`Changed from ${o.base} (at ${from.slice(0, 7)})${o.head ? ` to ${o.head}` : ', uncommitted files too'}: ${changed.length} file(s)`);
    for (const r of P.rows) console.log(`  ${r.file}\n      why: ${r.why}\n      runs: ${r.all ? 'everything' : r.checks.join(', ') || 'nothing'}`);
    ({ checks: list, skipped, everything } = P);
    if (!list.length) { console.log('\nNothing to run: no Robot Battle check depends on what changed. No check was run.'); return 0; }
  }
  const { jobs, notes } = jobsFor(list, o.base); for (const x of notes) console.log(`note: ${x}`);
  const bySuite = new Map(); for (const j of jobs) { const [s, ...r] = j.name.split(':'); if (!bySuite.has(s)) bySuite.set(s, []); if (r.length) bySuite.get(s).push(r.join(':')); }
  console.log(`\n${everything ? 'Everything' : 'Picked'}: ${bySuite.size} checks in ${jobs.length} jobs, ${o.jobs === 1 ? 'one at a time' : `up to ${o.jobs} at a time (one at a time while the load is ${BUSY} or more; it is ${load()})`}`);
  for (const [s, r] of bySuite) console.log(`  ${s}${r.length ? `: ${r.join(' ')}` : ''}`);
  if (o.dry) { console.log('\nChecks not run:'); for (const s of skipped) console.log(`  ${s.check}: ${s.why}`); console.log('\nDry run: nothing was run.'); return 0; }
  if (load() > 40) console.log(`note: the load is ${load()} already: the suites may be slow enough to reach their time limits`);
  const logs = o.logs || fs.mkdtempSync(path.join(os.tmpdir(), 'rb-changed-')); fs.mkdirSync(logs, { recursive: true });
  console.log('');
  const t0 = Date.now(), R = await runJobs(jobs, { n: o.jobs, busy: BUSY, logs });
  summary(R, skipped, (Date.now() - t0) / 1000, o.jobs);
  const code = exitCode(R.results); if (!code && !o.logs) fs.rmSync(logs, { recursive: true, force: true }); else console.log(`every job's output: ${logs}`);
  return process.exitCode || code;
}

export { runJobs, exitCode };
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(self)) process.exit(await main());
