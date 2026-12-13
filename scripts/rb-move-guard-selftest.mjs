#!/usr/bin/env node
// #371: self-tests for scripts/rb-move-guard.mjs's global-name checks. Each case in scripts/rb-move-guard-selftest.json is a page
// of inline scripts; this writes it and an empty manifest (origin null) to a temporary folder, runs the guard on it with --json,
// and checks what the guard's load section says: the duplicate-name check and the at-load check pass or fail as the case says,
// and a failure names the case's name. Only those checks are read (a made-up page can trip others, such as tests).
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
const CHECKS = { dup: 'no global name is declared in two scripts', atload: 'each of the ' };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rb-guard-selftest-'));
const out = [];
try {
  for (const [i, c] of cases.entries()) {
    const page = path.join(tmp, `case${i}.html`), manifest = path.join(tmp, `case${i}.json`);
    const tags = c.scripts.map((s) => `<script${s.module ? ' type="module"' : ''}>\n${s.code}\n</script>`).join('\n');
    fs.writeFileSync(page, `<!doctype html>\n<html><head><meta charset="utf-8"></head><body>\n${tags}\n</body></html>\n`);
    fs.writeFileSync(manifest, JSON.stringify({ origin: null, page: path.basename(page), files: [], dropped: [], added: [], testGlobals: {} }));
    const r = spawnSync(process.execPath, [guard, '--page', page, '--manifest', manifest, '--json'], { encoding: 'utf8', maxBuffer: 64e6 });
    let res; try { res = JSON.parse(r.stdout); } catch { console.error(`case ${i} (${c.name}): the guard gave no JSON (exit ${r.status}): ${(r.stderr || r.stdout).slice(0, 800)}`); process.exit(2); }
    const load = res.results.find((x) => x.name === 'load')?.checks ?? [];
    const parsed = load[0]?.pass === true;
    const bad = [];
    if (!parsed) bad.push(`the page's scripts don't parse: ${JSON.stringify(load[0]?.got)}`);
    for (const e of c.expect) {
      const ck = load.find((x) => x.name.startsWith(CHECKS[e.check]));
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
