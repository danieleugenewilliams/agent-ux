#!/usr/bin/env node
// #371: self-tests for scripts/rb-move-guard.mjs's global-name checks. Each case in scripts/rb-move-guard-selftest.json is a page
// of inline scripts; this writes it and an empty manifest (origin null) to a temporary folder, runs the guard on it with --json,
// and checks what the guard's load section says: the duplicate-name check and the at-load check pass or fail as the case says,
// and a failure names the case's name. Only those checks are read (a made-up page can trip others, such as tests).
// #360: a case with an origin is a cut page instead. Its origin page is committed to a throwaway git repo (os.tmpdir) that also
// holds a copy of the guard under scripts/ (the guard reads the origin with git, from the folder above its own), then the cut
// page, its split files and a manifest naming that commit are written there and the guard runs on them. Its move and tags
// checks are read: move (the page is byte-identical), added (every added line is in the page) and beforeGame (each split .js
// tag comes before the game module; with no game module the guard names that check differently, and either name counts).
// #381: a page-of-scripts case can also load split files (a script with src instead of code, its text in files) and give the
// manifest a bridged list; each such case gets a folder of its own. Its bridge check that every bridged name is used by a split
// file is read as used.
// #383: a cut-page case can read copied, the move check that no added line is an origin line (bare <script type="module">
// and </script> aside), and moveAll, every check in the move section at once: it passes when all of them pass, and fails
// when one does (a failure's report is the failing checks, names and got). Cases that must pass read moveAll, so a guard
// without the copied check (main's) still reads them.
// Usage:  node scripts/rb-move-guard-selftest.mjs [--guard path/to/rb-move-guard.mjs] [--json]
// Exit 0 only if every case is as expected; 1 if any isn't; 2 if it could not run.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let guard = path.join(here, 'rb-move-guard.mjs'), json = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--guard') guard = path.resolve(args[++i]);
  else if (args[i] === '--json') json = true;
  else { console.error('unknown argument: ' + args[i]); process.exit(2); }
}
const { cases } = JSON.parse(fs.readFileSync(path.join(here, 'rb-move-guard-selftest.json'), 'utf8'));
const CHECKS = { dup: ['load', 'no global name is declared in two scripts'], atload: ['load', 'each of the '],
  move: ['move', 'the page is byte-identical'], added: ['move', 'every added line is in the page'],
  beforeGame: ['tags', "each split .js file's tag comes before the game module", 'no game module in the page'],
  used: ['bridge', 'every bridged name is used by a split file'], copied: ['move', 'no added line is an origin line'], moveAll: ['move'] };
const sh = (cwd, ...a) => { const r = spawnSync('git', ['-C', cwd, '-c', 'user.name=selftest', '-c', 'user.email=selftest@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(`git ${a.join(' ')}: ${r.stderr}`); process.exit(2); } return r.stdout.trim(); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-guard-selftest-'));
const out = [];
try {
  for (const [i, c] of cases.entries()) {
    let page = path.join(tmp, `case${i}.html`), manifest = path.join(tmp, `case${i}.json`), runGuard = guard;
    if (c.origin) {
      const dir = path.join(tmp, `repo${i}`); fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
      runGuard = path.join(dir, 'scripts', 'rb-move-guard.mjs'); fs.copyFileSync(guard, runGuard);
      page = path.join(dir, 'page.html'); manifest = path.join(dir, 'manifest.json');
      sh(tmp, 'init', '-q', dir); fs.writeFileSync(page, c.origin.join('\n') + '\n'); sh(dir, 'add', 'page.html'); sh(dir, 'commit', '-q', '-m', 'origin');
      const origin = sh(dir, 'rev-parse', 'HEAD');
      fs.writeFileSync(page, c.page.join('\n') + '\n');
      for (const [f, text] of Object.entries(c.files || {})) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); sh(dir, 'add', f); }
      fs.writeFileSync(manifest, JSON.stringify({ origin, page: 'page.html', testGlobals: {}, ...c.manifest }));
    } else {
      if (c.files) { const dir = path.join(tmp, `case${i}`); page = path.join(dir, 'page.html'); manifest = path.join(dir, 'manifest.json');
        for (const [f, text] of Object.entries(c.files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } }
      const tags = c.scripts.map((s) => (s.src ? `<script defer src="${s.src}"></script>` : `<script${s.module ? ' type="module"' : ''}>\n${s.code}\n</script>`)).join('\n');
      fs.writeFileSync(page, `<!doctype html>\n<html><head><meta charset="utf-8"></head><body>\n${tags}\n</body></html>\n`);
      fs.writeFileSync(manifest, JSON.stringify({ origin: null, page: path.basename(page), files: [], dropped: [], added: [], testGlobals: {}, ...(c.bridged ? { bridged: c.bridged } : {}) }));
    }
    const r = spawnSync(process.execPath, [runGuard, '--page', page, '--manifest', manifest, '--json'], { encoding: 'utf8', maxBuffer: 64e6 });
    let res; try { res = JSON.parse(r.stdout); } catch { console.error(`case ${i} (${c.name}): the guard gave no JSON (exit ${r.status}): ${(r.stderr || r.stdout).slice(0, 800)}`); process.exit(2); }
    const sec = (n) => res.results.find((x) => x.name === n)?.checks ?? [], load = sec('load');
    const parsed = load[0]?.pass === true;
    const bad = [];
    if (!parsed) bad.push(`the page's scripts don't parse: ${JSON.stringify(load[0]?.got)}`);
    for (const e of c.expect) {
      const [where, ...names] = CHECKS[e.check], all = sec(where), failing = all.filter((x) => !x.pass);
      const ck = names.length ? all.find((x) => names.some((n) => x.name.startsWith(n)))
        : all.length ? { pass: failing.length === 0, got: failing.map((x) => ({ name: x.name, got: x.got })) } : undefined;
      if (!ck) { bad.push(`no ${e.check} check in the guard's output`); continue; }
      if (ck.pass !== e.pass) bad.push(`${e.check}: ${ck.pass ? 'PASS' : 'FAIL ' + JSON.stringify(ck.got)}, want ${e.pass ? 'PASS' : 'FAIL'}`);
      else if (!e.pass && e.names && !JSON.stringify(ck.got).includes(e.names)) bad.push(`${e.check}: fails, but doesn't name ${e.names}: ${JSON.stringify(ck.got)}`);
    }
    out.push({ group: c.group, name: c.name, pass: bad.length === 0, bad });
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
const failed = out.filter((x) => !x.pass);
if (json) console.log(JSON.stringify({ guard, cases: out, failed: failed.length }, null, 1));
else {
  for (const x of out) { console.log(`${x.pass ? 'PASS' : 'FAIL'}  [${x.group}] ${x.name}`); for (const b of x.bad) console.log('        ' + b.slice(0, 600)); }
  console.log(`${path.relative(process.cwd(), guard) || guard}\n${out.length - failed.length}/${out.length} cases as expected: ${failed.length ? 'FAIL' : 'PASS'}`);
}
process.exit(failed.length ? 1 : 0);
