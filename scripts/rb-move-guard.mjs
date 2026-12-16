#!/usr/bin/env node
// Robot Battle #342: the split of robot-battle.html into robot-battle/*.js and .css is a pure move. No browser: this reads files
// and git only. scripts/rb-split.json (the manifest) says what each split file holds; see its "about".
//
//   manifest - the manifest reads: every file under robot-battle/ (by path, in load order, with a whole ?v), no range outside the
//              origin page or overlapping another; every .js and .css file in robot-battle/ is in it and every one in it exists.
//              Before the split (origin null) there are no split files and the page loads none.
//   move     - byte-identical: each split file is exactly the origin page's lines it lists (a .js file after its first line,
//              which must be 'use strict';), and the page is exactly the origin page minus those lines and the dropped ones,
//              plus the split files' tags (in the manifest's order, each with its ?v) and the added lines. Any edit beyond a
//              move fails. (Skipped before the split.) #360: the added lines are matched in the manifest's order, each at the
//              first page line after the one before it, so a line the page already holds (a bare </script>) is taken from
//              where the page adds it; they must stand in the page in that order.
//              #383: no added line is an origin line (only the bootstrap's bare <script type="module"> and </script> may be),
//              so a game statement can't move, or be copied, through dropped plus added.
//   tags     - where each split file's tag sits (#350): every file in the manifest has exactly one tag in the page, the tags
//              stand in the manifest's order, and each .js file loads as a plain classic script (defer or blocking, not async,
//              not a module) whose tag comes before the game module's (the first module script that isn't the bootstrap, whose
//              lines are all page lines the move check took as added lines, #360), so it runs before the game does. With only
//              the bootstrap left, no file has a game module to come before. Every local script and stylesheet the page loads
//              is a file in git that Pages publishes (no path part starting with _ or .), so none is a 404 there (#368;
//              scripts/rb-split-404.mjs pins what the page does if one is).
//   version  - against --base (default origin/main): a split file that changed carries a higher ?v than the base's manifest
//              gave it, so a device with the old file cached (Pages caches for about 10 minutes) asks for the new one.
//   load     - the order things run in at load. The page's scripts in the order the browser runs them (inline classic scripts
//              while the page is read, then deferred scripts and modules in document order). Each top-level statement that runs
//              at load, and every top-level name it needs then (following direct calls into top-level functions and methods of
//              top-level objects, and #381 a class's static methods in a third reading only, see MODES): a name declared in a script that runs later fails, as does a classic script using a name
//              only a module declares (a module's names are its own; classic scripts share one global scope). --list prints
//              every load-time statement and what it needs. A name a classic script uses (not at load) that only a module
//              declares passes only if the module bridges it (below). A global a script sets as it loads (window.X =,
//              globalThis.X =, self.X =, or Object/Reflect.defineProperty on one of them, with a literal name) declares X too
//              (#368), and so does one set inside a function a top-level statement calls at load, followed down its calls the
//              way the needs are (#371; never through a setter an assignment runs or a callback another function calls,
//              such as forEach's, which stay out of scope, #378). A function's parameter list (its default values) is read
//              without its body's names in scope, as it runs (#378), and every load, bridge, clash and tests check is also
//              made exactly as main made it, with the body's names in scope (see MODES). #381: a third reading is the engine
//              reading that also follows a class's static methods (obj.m()), which main never did. A check fails if any
//              reading fails it, and the first two are main's two readings unchanged, so the guard is never looser than main on
//              any input (Decision C): the third can only add failures. What the guard reports rather than fails on is read
//              one way: --list, the rows count and the dup check's count of global names come from the engine reading (the
//              first of MODES), and the tests section's uses is the union of all three.
//              A window, globalThis or self that the code binds itself to a provably new value (a local const self = {}) is not the global object, and only then: never with a with
//              or an eval in reach, and never for a parameter, which always counts as the global object, as before #371
//              (Daniel's option J; see globalsOf). No global name is declared in two scripts: classic scripts' top-level names and those globals (a
//              second const, let or class throws and its whole script fails; a second var, function or window.X quietly
//              replaces the first), which the move check can't see once a split file is edited for real under a re-cut
//              origin. A global a
//              classic script sets never stands in for a name a module declares: such a use still fails (the classic script's X
//              would be window.X, not the module's X), and the module's name counts against the classic global as a second
//              declaration of it.
//   bridge   - #342's temporary bridge (Daniel's option 2): while the game is part module, part classic split files, the module
//              publishes each module name a split file still uses on globalThis, one line each, right after its imports:
//              Object.defineProperty(globalThis, 'X', { get: () => X, configurable: true }); (a getter, so it's always X's current
//              value; configurable, so the later slice that moves X's declaration into a classic file can declare it). The
//              manifest's bridged list names them. Every Object.defineProperty on globalThis in a module is such a line, for a
//              name that module declares, and a module's Reflect.defineProperty on globalThis is never one (it fails quietly
//              where Object.defineProperty throws), so it fails as an odd line; the module publishes exactly the bridged list; no classic script declares a bridged name or
//              assigns to one (a getter can't be set); and every bridged name is used by a split file, so the list only shrinks
//              and is empty by slice 10. A classic script still can't use a bridged name at load (load, above): the module, and
//              so the bridge, runs after it.
//   clash    - every string the rb-* checks evaluate in the page: none declares a game name at its top level (once the game
//              is classic scripts, a top-level const, let, function or class with a game global's name would throw), nor a
//              global a script sets (window.TouchPad, window.__rb).
//   tests    - those strings use no game name they don't declare themselves, apart from the ones listed in the manifest's
//              testGlobals (as they stood before the split): tests keep to window.__rb.
//
// Usage:  node scripts/rb-move-guard.mjs [--base REF] [--page path/to/robot-battle.html] [--manifest path] [--list] [--json]
// Node 22+. The JavaScript parser is the one inside Node (acorn), so this runs itself again with --expose-internals.
// Exit 0 only if every check passes; 1 on a failed check; 2 if it could not run.
import { spawnSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.execArgv.includes('--expose-internals')) {
  const r = spawnSync(process.execPath, ['--expose-internals', '--no-warnings', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status ?? 2);
}
const require = createRequire(import.meta.url);
let acorn;
try { acorn = require('internal/deps/acorn/acorn/dist/acorn'); } catch (e) { console.error('this Node has no internal acorn: ' + e.message); process.exit(2); }

const args = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let baseRef = 'origin/main', pagePath = null, manifestPath = path.join(repo, 'scripts/rb-split.json'), list = false, json = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--base') baseRef = args[++i];
  else if (args[i] === '--page') pagePath = path.resolve(args[++i]);
  else if (args[i] === '--manifest') manifestPath = path.resolve(args[++i]);
  else if (args[i] === '--list') list = true;
  else if (args[i] === '--json') json = true;
  else if (args[i] === '-h' || args[i] === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]); process.exit(0); }
  else { console.error('unknown argument: ' + args[i]); process.exit(2); }
}
const M = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
pagePath ||= path.join(repo, M.page || 'robot-battle.html');
const pageDir = path.dirname(pagePath);
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
const gitShow = (ref, f) => { try { return git('show', `${ref}:${f}`); } catch { return null; } };

const results = [];
const section = (name) => { const out = { name, checks: [] }; results.push(out); return (what, pass, got) => { out.checks.push({ name: what, pass: !!pass, got: pass ? undefined : got }); return !!pass; }; };

// ---- the page's scripts, in the order the browser runs them
const html = fs.readFileSync(pagePath, 'utf8');
const lineAt = (i) => html.slice(0, i).split('\n').length;
function scriptsOf(htmlText, dir) {
  const units = [], re = /<script([^>]*)>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(htmlText))) {
    const attrs = m[1];
    if (/importmap|application\/json/.test(attrs)) continue;
    const module = /type=["']?module/.test(attrs), src = /\bsrc=["']?([^"'\s>]+)/.exec(attrs)?.[1] ?? null;
    if (src && /^(https?:)?\/\//i.test(src)) continue;
    const u = { module, src, async: /\basync\b/.test(attrs), defer: module || (!!src && /\bdefer\b/.test(attrs)), at: lineAt(m.index + m[0].indexOf('>') + 1) };
    if (src) { const f = path.join(dir, src.replace(/[?#].*$/, '')); u.label = src.replace(/[?#].*$/, ''); u.text = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; u.line0 = 1; }
    else { u.label = `${path.basename(pagePath)} ${module ? 'module' : 'script'} at line ${u.at}`; u.text = m[2]; u.line0 = u.at; }
    units.push(u);
  }
  // (inline and blocking classic scripts while the page is read; deferred classic scripts and modules after, in document order)
  return [...units.filter((u) => !u.defer && !u.async), ...units.filter((u) => u.defer && !u.async), ...units.filter((u) => u.async)];
}
const parse = (text, module) => acorn.parse(text, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script', locations: true, allowHashBang: true });

// ---- scope-aware walking: the free names a piece of code uses, the top-level functions it calls, the methods it calls on
// top-level objects (obj.m(...), or this.m(...) inside one of obj's methods) and the classes it news
function bound(p, out = []) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') for (const q of p.properties) bound(q.type === 'RestElement' ? q.argument : q.value, out);
  else if (p.type === 'ArrayPattern') for (const q of p.elements) bound(q, out);
  else if (p.type === 'RestElement') bound(p.argument, out);
  else if (p.type === 'AssignmentPattern') bound(p.left, out);
  return out;
}
const isFn = (n) => n && (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'FunctionDeclaration');
// var declarations anywhere in a function body (not crossing into nested functions)
function varsIn(node, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const n of node) varsIn(n, out); return out; }
  if (isFn(node) || node.type === 'ClassExpression' || node.type === 'ClassDeclaration') return out;
  if (node.type === 'VariableDeclaration' && node.kind === 'var') for (const d of node.declarations) bound(d.id, [...[]]).forEach((n) => out.add(n));
  for (const k in node) if (k !== 'loc' && node[k] && typeof node[k] === 'object') varsIn(node[k], out);
  return out;
}
// let, const, class and function declared directly in a list of statements
function lexIn(stmts, out = new Set()) {
  for (const s of stmts) {
    if (s.type === 'VariableDeclaration') for (const d of s.declarations) bound(d.id).forEach((n) => out.add(n));
    else if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id) out.add(s.id.name);
  }
  return out;
}
function fnScope(fn) {
  const s = new Set(); for (const p of fn.params) bound(p).forEach((n) => s.add(n));
  if (fn.type === 'FunctionExpression' && fn.id) s.add(fn.id.name);
  if (fn.body.type === 'BlockStatement') { varsIn(fn.body.body).forEach((n) => s.add(n)); lexIn(fn.body.body).forEach((n) => s.add(n)); }
  return s;
}
// #378: the scope a function's parameter list runs in: its parameters and (a function expression) its own name, not its body's
// names. A default value or a destructured key's expression can't see the body's var, let, const, function or class (with an
// expression in the list, the body's names live in a scope of their own), so a free name there stays free.
function paramScope(fn) {
  const s = new Set(); for (const p of fn.params) bound(p).forEach((n) => s.add(n));
  if (fn.type === 'FunctionExpression' && fn.id) s.add(fn.id.name);
  return s;
}
// walk(node, scopes, opts, out): opts.deep: go into every nested function (else only into ones called on the spot); opts.self:
// the top-level object `this` is inside a method being followed; opts.asMain: read parameter lists with the body's names in
// scope, as main did before #378 (the second of the readings every check is made under: see MODES; #381's third, 0, is falsy and reads them as the engine does). out: { refs: Set,
// calls: Set, mcalls: [[obj, prop]], news: Set }
function walk(node, scopes, opts, out) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) walk(n, scopes, opts, out); return; }
  const free = (name) => !scopes.some((s) => s.has(name));
  const fnBody = (fn, self = opts.self) => { const sc = [...scopes, fnScope(fn)], psc = opts.asMain ? sc : [...scopes, paramScope(fn)]; for (const p of fn.params) walkPattern(p, psc, opts, out); walk(fn.body, sc, { ...opts, self: fn.type === 'ArrowFunctionExpression' ? opts.self : self }, out); };
  switch (node.type) {
    case 'Identifier': if (free(node.name)) out.refs.add(node.name); return;
    case 'MemberExpression': walk(node.object, scopes, opts, out); if (node.computed) walk(node.property, scopes, opts, out); return;
    case 'Property': if (node.computed) walk(node.key, scopes, opts, out); walk(node.value, scopes, opts, out); return;
    case 'PropertyDefinition': if (node.computed) walk(node.key, scopes, opts, out); if (node.value && (node.static || opts.deep)) walk(node.value, scopes, opts, out); return;
    case 'MethodDefinition': if (node.computed) walk(node.key, scopes, opts, out); if (opts.deep) fnBody(node.value); return;
    case 'StaticBlock': walk(node.body, [...scopes, lexIn(node.body)], opts, out); return;
    case 'VariableDeclaration': for (const d of node.declarations) { walkPattern(d.id, scopes, opts, out); walk(d.init, scopes, opts, out); } return;
    case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': if (opts.deep) fnBody(node); return;
    case 'ClassDeclaration': case 'ClassExpression': walk(node.superClass, scopes, opts, out); walk(node.body.body, node.id ? [...scopes, new Set([node.id.name])] : scopes, opts, out); return;
    case 'LabeledStatement': walk(node.body, scopes, opts, out); return;
    case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': case 'Super': case 'ThisExpression': case 'Literal': case 'TemplateElement': case 'PrivateIdentifier': return;
    case 'BlockStatement': case 'Program': case 'StaticBlockBody': walk(node.body, [...scopes, lexIn(node.body)], opts, out); return;
    case 'SwitchStatement': walk(node.discriminant, scopes, opts, out); { const sc = [...scopes, lexIn(node.cases.flatMap((c) => c.consequent))]; for (const c of node.cases) { walk(c.test, sc, opts, out); walk(c.consequent, sc, opts, out); } } return;
    case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': { const d = node.init || node.left, sc = d && d.type === 'VariableDeclaration' && d.kind !== 'var' ? [...scopes, new Set(d.declarations.flatMap((x) => bound(x.id)))] : scopes;
      for (const k of ['init', 'test', 'update', 'left', 'right', 'body']) walk(node[k], sc, opts, out); return; }
    case 'CatchClause': { const sc = [...scopes, new Set(bound(node.param))]; walk(node.body, sc, opts, out); return; }
    case 'CallExpression': case 'NewExpression': {
      const c = node.callee;
      if (isFn(c)) fnBody(c);   // (called on the spot: it runs now)
      else if (c.type === 'MemberExpression' && isFn(c.object) && !c.computed && /^(call|apply)$/.test(c.property.name)) fnBody(c.object);
      else walk(c, scopes, opts, out);
      if (c.type === 'Identifier' && free(c.name)) (node.type === 'NewExpression' ? out.news : out.calls).add(c.name);
      if (c.type === 'MemberExpression' && !c.computed && c.property.type === 'Identifier') {
        if (c.object.type === 'Identifier' && free(c.object.name)) out.mcalls.push([c.object.name, c.property.name]);
        else if (c.object.type === 'ThisExpression' && opts.self) out.mcalls.push([opts.self, c.property.name]);
      }
      walk(node.arguments, scopes, opts, out); return;
    }
    default: for (const k in node) if (k !== 'loc' && k !== 'type' && node[k] && typeof node[k] === 'object') walk(node[k], scopes, opts, out);
  }
}
// a pattern being declared: only its default values and computed keys are code that runs
function walkPattern(p, scopes, opts, out) {
  if (!p) return;
  if (p.type === 'AssignmentPattern') { walkPattern(p.left, scopes, opts, out); walk(p.right, scopes, opts, out); }
  else if (p.type === 'ObjectPattern') for (const q of p.properties) { if (q.type === 'RestElement') walkPattern(q.argument, scopes, opts, out); else { if (q.computed) walk(q.key, scopes, opts, out); walkPattern(q.value, scopes, opts, out); } }
  else if (p.type === 'ArrayPattern') for (const q of p.elements) walkPattern(q, scopes, opts, out);
  else if (p.type === 'RestElement') walkPattern(p.argument, scopes, opts, out);
}
const newOut = () => ({ refs: new Set(), calls: new Set(), mcalls: [], news: new Set() });

// ---- the game's units and their top-level names
const units = scriptsOf(html, pageDir);
const parseErr = [];
for (const [i, u] of units.entries()) {
  u.i = i;
  if (u.text == null) { parseErr.push(`${u.label}: no such file`); continue; }
  try { u.ast = parse(u.text, u.module); } catch (e) { parseErr.push(`${u.label}: ${e.message}`); continue; }
  u.decls = new Map();
  for (const s of u.ast.body) {
    const add = (name, kind, node) => u.decls.set(name, { name, kind, node, unit: u, line: u.line0 + s.loc.start.line - 1, stmt: s });
    if (s.type === 'ImportDeclaration') for (const sp of s.specifiers) add(sp.local.name, 'import', sp);
    else if (s.type === 'FunctionDeclaration') add(s.id.name, 'function', s);
    else if (s.type === 'ClassDeclaration') add(s.id.name, 'class', s);
    else if (s.type === 'VariableDeclaration') for (const d of s.declarations) for (const n of bound(d.id)) add(n, s.kind, d);
  }
}
// #368: a name a script puts on the global object as it loads also declares it, for every script that runs after: window.X =,
// globalThis.X = or self.X = (also inside an if, a block or a function called on the spot), and Object.defineProperty or
// Reflect.defineProperty on window, globalThis or self with a literal name. #371: also inside a function that runs at load
// because a top-level statement calls it (a top-level function, or a const or let function, in this script or another classic
// script, or for a module its own; a method of a top-level object; a class's constructor; #381: a class's static method, in
// the third reading only, see MODES and methodOf), and so on down every call it makes
// at load, the way the load check follows them. Such a global is the calling script's, set at the calling statement's line.
// (Object.assign(window, ...), names built at run time, an alias of the global object (const w = window; w.X = 1) and calls
// through anything else, such as a callback, an alias or a function declared inside another (a local f() called in an IIFE),
// are not seen; nothing in the game does any of them. #378 keeps two of these out of scope by name, each pinned as a known
// miss in scripts/rb-move-guard-selftest.json: a setter run by an assignment (const o = { set p(v) { window.X = 1; } };
// o.p = 0;) and a callback another function runs at load ([0].forEach(() => { window.X = 1; })). Following callbacks in
// general would also follow an addEventListener('load', ...) handler, which #370 keeps allowed.)
// #378: a function's parameters are read in their own scope (paramShadow, paramScope): a default value can't see the body's
// var, let, const, function or class, so (function (a = self.X = 1) { var self = {}; })() sets the global X. With asMain
// (see MODES) they are read as main read them instead (fnShadow, fnScope, and asMain on every walk), so u.globalsMain is
// exactly main's u.globals, entry for entry. Each: { name, kind: 'global', how, node, unit, line, stmt, bridge }, where
// bridge marks a module's Object.defineProperty(globalThis, ...) line at its top level (the bridge check reads those; a
// Reflect line is never a bridge, so it counts as a global the module sets).
//
// #371, the one narrow exception: window, globalThis or self is not the global object where the code walked binds that name
// itself to something provably new, so a local `const self = {}; self.X = 1;` declares nothing. Provably new: a const, let or
// var (or a function or class declaration of that name) whose value is an object, array, function, class, literal or template,
// in a function, block or module scope, with nothing in that scope ever assigning to the name again. Anything else still counts
// as the global object: a binding to another name (const self = globalThis), to this, to a call or a new, a destructured, catch
// or loop binding, any reassignment, and a classic script's own top-level binding of the name (that is a global binding every
// classic script shares, so it stays counted). Also any binding whose scope holds a with statement or a call to eval anywhere
// in it (eval('self = window') rebinds it at run time, a with's object can stand in for it), and any use inside a with.
// A parameter named window, globalThis or self is always the global object, whatever the function is called with, as on main
// (Daniel's option J on #376): arguments[0] = window, f.arguments and g.caller.arguments can rebind a parameter at run time in
// ways no syntactic scan of the page can rule out. Where in doubt, the name is the global object: this rule may only make the
// guard stricter.
const GLOBAL_OBJ = /^(window|globalThis|self)$/;
const freshValue = (e) => !!e && ['ObjectExpression', 'ArrayExpression', 'FunctionExpression', 'ArrowFunctionExpression', 'ClassExpression', 'TemplateLiteral'].includes(e.type)
  || (e?.type === 'Literal');
// names among window, globalThis and self that some assignment, update or for-in/of in node (at any depth) writes. A with
// statement or a call to the identifier eval anywhere in node (in a nested function too) counts as writing all three: a with's
// object can stand in for the name, and a direct eval can assign to it (even in strict code and in a module).
function reassigned(node, out = new Set()) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const n of node) reassigned(n, out); return out; }
  if (node.type === 'WithStatement' || ((node.type === 'CallExpression' || node.type === 'NewExpression') && node.callee.type === 'Identifier' && node.callee.name === 'eval')) ['window', 'globalThis', 'self'].forEach((n) => out.add(n));
  const t = node.type === 'AssignmentExpression' ? node.left : node.type === 'UpdateExpression' ? node.argument : (node.type === 'ForInStatement' || node.type === 'ForOfStatement') && node.left.type !== 'VariableDeclaration' ? node.left : null;
  if (t) for (const n of t.type === 'Identifier' ? [t.name] : bound(t)) if (GLOBAL_OBJ.test(n)) out.add(n);
  for (const k in node) if (k !== 'loc' && node[k] && typeof node[k] === 'object') reassigned(node[k], out);
  return out;
}
// a scope's bindings of window, globalThis and self: Map name -> fresh (true: provably a new value; false: anything else).
// decls: [name, fresh] pairs; owner: the node whose code could reassign them.
// (#378: reassigned(owner) is worked out once per owner node and kept. A module's whole top level is the owner for each of its
// statements, and every check now runs under each of MODES, so working it out each time took over a minute on the real page.)
const reassignedSeen = new WeakMap();
function shadowScope(decls, owner) {
  if (!reassignedSeen.has(owner)) reassignedSeen.set(owner, reassigned(owner));
  const m = new Map(), re = reassignedSeen.get(owner);
  for (const [n, fresh] of decls) if (GLOBAL_OBJ.test(n)) m.set(n, (m.has(n) ? m.get(n) : true) && fresh && !re.has(n));
  return m;
}
const declPairs = (d) => (d.id.type === 'Identifier' ? [[d.id.name, freshValue(d.init)]] : bound(d.id).map((n) => [n, false]));
// var declarations in a function body, not crossing into nested functions, as [name, fresh] pairs
function varPairs(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { for (const n of node) varPairs(n, out); return out; }
  if (isFn(node) || node.type === 'ClassExpression' || node.type === 'ClassDeclaration') return out;
  if (node.type === 'VariableDeclaration' && node.kind === 'var') for (const d of node.declarations) out.push(...declPairs(d));
  for (const k in node) if (k !== 'loc' && node[k] && typeof node[k] === 'object') varPairs(node[k], out);
  return out;
}
// let, const, function and class declared directly in a list of statements, as [name, fresh] pairs
function lexPairs(stmts) {
  const out = [];
  for (const s of stmts) {
    if (s.type === 'VariableDeclaration' && s.kind !== 'var') for (const d of s.declarations) out.push(...declPairs(d));
    else if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id) out.push([s.id.name, true]);
  }
  return out;
}
// a function's scope. Its parameters (and a parameter's default or destructured names) are never fresh (option J, above).
function fnShadow(fn) {
  const pairs = fn.params.flatMap((p) => bound(p)).map((n) => [n, false]);
  if (fn.type === 'FunctionExpression' && fn.id) pairs.push([fn.id.name, true]);
  if (fn.body.type === 'BlockStatement') pairs.push(...varPairs(fn.body.body), ...lexPairs(fn.body.body));
  return shadowScope(pairs, fn);
}
// #378: the scope its parameter list runs in (see paramScope): the parameters, never fresh, and a function expression's own name.
// A parameter that shares the function's name is a parameter, so not fresh. The body's names are listed too, but never fresh:
// a default can't see the body's binding, but this way a fresh binding further out (an enclosing const self = {}, or the
// function's own name) never shows through, so this reading counts at least the sets main's fnShadow did. That is extra
// strictness only: what keeps the guard never looser than main is the second reading, exactly as main's (MODES, below).
function paramShadow(fn) {
  const pairs = fn.params.flatMap((p) => bound(p)).map((n) => [n, false]);
  if (fn.type === 'FunctionExpression' && fn.id) pairs.push([fn.id.name, true]);
  if (fn.body.type === 'BlockStatement') pairs.push(...[...varPairs(fn.body.body), ...lexPairs(fn.body.body)].map(([n]) => [n, false]));
  return shadowScope(pairs, fn);
}
// #378, Decision C: the guard must never be looser than main on any input. Reading a parameter list in its own scope (above) is
// how the engine runs it, but it changes more than it adds: it finds more refs, calls and sets, and a check can fail on fewer of
// those (every bridged name is used), or the first set of a name can now come from an earlier statement and stand in for a later
// declaration (the at-load check). So every check below is made under each of MODES, and fails if any fails: once as
// the engine reads parameter lists (asMain false) and once exactly as main read them (asMain true: the body's names in scope,
// fnScope and fnShadow, everywhere main used them). With asMain true each check is main's check, so it fails wherever main's
// fails, whatever the other readings find.
// #381: a third reading, 0: the engine reading (0 is falsy, so it reads parameter lists as asMain false does) that also follows
// obj.m() into a class's static method m (methodOf), with its own globals (u.globalsS). The first two stay exactly as they were,
// and every check fails if any of the three fails it, so the third can only add failures. Following static methods in the
// engine reading itself would loosen it: a set followed into one can come first and stand in for a later declaration (the
// at-load check), and an at-load need that only the engine reading has (a default the body's var hides) then has nothing left
// to catch it.
const MODES = [false, true, 0];
const pScope = (fn, asMain) => (asMain ? fnScope(fn) : paramScope(fn));
const pShadow = (fn, asMain) => (asMain ? fnShadow(fn) : paramShadow(fn));
// is this identifier the global object here: window, globalThis or self, with no scope walked binding it to a fresh value
// (the innermost binding decides; a binding that isn't provably fresh still counts as the global object)
const isGlobalObj = (id, scopes) => {
  if (id?.type !== 'Identifier' || !GLOBAL_OBJ.test(id.name)) return false;
  for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(id.name)) return !scopes[i].get(id.name);
  return true;
};
// a method called as obj.m() (or this.m() inside one of obj's methods) on a top-level name: obj's m, where obj is a const or let
// object literal; #381: in the third reading only (asMain 0, see MODES), also a class's static method m, where obj is a class
// declaration or a const or let class expression. Main never followed a static method, and main's two readings stay exactly as
// they were: a set followed into one in either of them could come first and stand in for a later declaration of the name (the
// at-load check, as #380's L1 did), so that reading would pass what main fails and nothing else would catch it.
function methodOf(d, prop, asMain) {
  const O = d && (d.kind === 'const' || d.kind === 'let') && d.node.init?.type === 'ObjectExpression' ? d.node.init : null;
  if (O) return O.properties.find((q) => q.type === 'Property' && !q.computed && (q.key.name ?? q.key.value) === prop && isFn(q.value))?.value ?? null;
  const C = asMain !== 0 || !d ? null : d.kind === 'class' ? d.node : (d.kind === 'const' || d.kind === 'let') && d.node.init?.type === 'ClassExpression' ? d.node.init : null;
  return C?.body.body.find((m) => m.type === 'MethodDefinition' && m.static && m.kind === 'method' && !m.computed && m.key.type !== 'PrivateIdentifier' && (m.key.name ?? m.key.value) === prop)?.value ?? null;
}
function globalsOf(u, asMain) {
  const out = new Map();
  const key = (k) => (k?.type === 'Literal' && typeof k.value === 'string' ? k.value : null);
  // the module's own top level is a scope of its own; a classic script's is the shared global one, never counted (above)
  const topOf = (unit) => (unit.module ? [shadowScope(unit.ast.body.flatMap((s) => (s.type === 'VariableDeclaration' ? s.declarations.flatMap(declPairs) : (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id ? [[s.id.name, true]] : s.type === 'ImportDeclaration' ? s.specifiers.map((sp) => [sp.local.name, false]) : [])), unit.ast)] : []);
  // the global sets in node, run at load (into functions only where they are called on the spot), with the scopes around it
  const sets = (node, scopes, s, via) => (function w(n, sc) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const x of n) w(x, sc); return; }
    if (isFn(n) || n.type === 'ClassDeclaration' || n.type === 'ClassExpression') return;   // (not run at load, unless called on the spot: below)
    let name = null, how = null;
    if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && isGlobalObj(n.left.object, sc)) {
      name = n.left.computed ? key(n.left.property) : n.left.property.name; how = `${n.left.object.name}.${name} =`;
    }
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.object.type === 'Identifier' && /^(Object|Reflect)$/.test(n.callee.object.name)
      && n.callee.property.name === 'defineProperty' && isGlobalObj(n.arguments[0], sc)) {
      name = key(n.arguments[1]); how = `${n.callee.object.name}.defineProperty(${n.arguments[0].name}, '${name}')`;
    }
    if (name != null && !out.has(name)) out.set(name, { name, kind: 'global', how: via ? `${how} (in ${via}, called at load)` : how, node: n, unit: u, line: u.line0 + s.loc.start.line - 1, stmt: s, bridge: !via && u.module && isDefineGlobal(s) && s.expression === n });
    if (n.type === 'CallExpression' || n.type === 'NewExpression') {
      const c = n.callee;
      const f = isFn(c) ? c : c.type === 'MemberExpression' && isFn(c.object) && !c.computed && /^(call|apply)$/.test(c.property.name) ? c.object : null;
      if (f) { w(f.params, [...sc, pShadow(f, asMain)]); w(f.body, [...sc, fnShadow(f)]); }
    }
    let inner = sc;
    if (n.type === 'BlockStatement' || n.type === 'StaticBlock') inner = [...sc, shadowScope(lexPairs(n.body), n)];
    else if (n.type === 'SwitchStatement') { w(n.discriminant, sc); w(n.cases, [...sc, shadowScope(lexPairs(n.cases.flatMap((x) => x.consequent)), n)]); return; }
    else if ((n.type === 'ForStatement' || n.type === 'ForInStatement' || n.type === 'ForOfStatement') && (n.init || n.left)?.type === 'VariableDeclaration' && (n.init || n.left).kind !== 'var') inner = [...sc, shadowScope((n.init || n.left).declarations.flatMap((d) => bound(d.id).map((x) => [x, false])), n)];
    else if (n.type === 'CatchClause') inner = [...sc, shadowScope(bound(n.param).map((x) => [x, false]), n)];
    // (inside a with, its object may hold any of the three names: none is fresh there, whatever binds it further out)
    else if (n.type === 'WithStatement') { w(n.object, sc); w(n.body, [...sc, new Map([['window', false], ['globalThis', false], ['self', false]])]); return; }
    for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') w(n[k], inner);
  })(node, scopes);
  // where a name called at load from unit u leads: u's own top-level name, then (from any script) a classic script's
  const lookup = (name) => (u.decls.has(name) ? u.decls.get(name) : units.find((x) => x.decls && !x.module && x.decls.has(name))?.decls.get(name) ?? null);
  const fnOf = (d) => (!d ? null : d.kind === 'function' ? d.node : (d.kind === 'const' || d.kind === 'let') && isFn(d.node.init) ? d.node.init : null);
  for (const s of u.ast.body) {
    sets(s, topOf(u), s, null);
    // #371: the functions this statement calls at load, and every one they call in turn (as the load check follows them)
    if (s.type === 'FunctionDeclaration' || s.type === 'ImportDeclaration') continue;
    const first = newOut();
    if (s.type === 'ClassDeclaration') walk({ type: 'ClassExpression', id: null, superClass: s.superClass, body: s.body }, [new Set()], { asMain }, first);
    else walk(s, [new Set()], { asMain }, first);
    const seen = new Set(), queue = [];
    const follow = (o) => {
      for (const n of o.calls) { const d = lookup(n), f = fnOf(d); if (f && !seen.has(f)) { seen.add(f); queue.push([f, null, d.unit, `${n}()`]); } }
      for (const [obj, prop] of o.mcalls) { const d = lookup(obj), f = methodOf(d, prop, asMain); if (f && !seen.has(f)) { seen.add(f); queue.push([f, obj, d.unit, `${obj}.${prop}()`]); } }
      for (const n of o.news) { const d = lookup(n); if (d?.kind !== 'class') continue; const ctor = d.node.body.body.find((m) => m.kind === 'constructor');
        if (ctor && !seen.has(ctor.value)) { seen.add(ctor.value); queue.push([ctor.value, null, d.unit, `new ${n}()`]); } }
    };
    follow(first);
    while (queue.length) {
      const [fn, self, home, via] = queue.shift(), o = newOut();
      sets(fn.params, [...topOf(home), pShadow(fn, asMain)], s, via); sets(fn.body, [...topOf(home), fnShadow(fn)], s, via);
      for (const p of fn.params) walkPattern(p, [new Set(), pScope(fn, asMain)], { asMain }, o); walk(fn.body, [new Set(), fnScope(fn)], { self, asMain }, o);
      follow(o);
    }
  }
  return out;
}
// (#371: every unit's names are read first, so a global set inside a function another script declares is seen)
for (const u of units) if (u.ast) { u.globals = globalsOf(u, false); u.globalsMain = globalsOf(u, true); u.globalsS = globalsOf(u, 0); }
const globalsIn = (u, asMain) => (asMain === 0 ? u.globalsS : asMain ? u.globalsMain : u.globals);
// a classic script's top-level name (let, const, class, function, var); a global a classic script sets (#368); a module's own
// top-level name; a global a module sets (not a bridge line), which every script sees once the module has run
const classicDecl = (name) => { for (const u of units) if (u.decls && !u.module && u.decls.has(name)) return u.decls.get(name); return null; };
const classicGlobal = (name, asMain = false) => { for (const u of units) { const g = globalsIn(u, asMain); if (g && !u.module && g.has(name)) return g.get(name); } return null; };
const moduleDecl = (name) => { for (const u of units) if (u.decls && u.module && u.decls.has(name)) return u.decls.get(name); return null; };
const moduleGlobal = (name, asMain = false) => { for (const u of units) { const g = globalsIn(u, asMain); if (g && u.module && g.get(name) && !g.get(name).bridge) return g.get(name); } return null; };
// where a name used in unit u resolves: its own module's names, then the shared global scope of classic scripts. #368: only
// where that finds nothing, and no module declares the name, a global a classic script or a module sets. So a global never
// stands in for a module's name (a use of it from a classic script still fails), and every name resolved before still
// resolves to the same declaration.
const resolve = (u, name, asMain = false) => (u.module && u.decls?.has(name) ? u.decls.get(name) : classicDecl(name))
  ?? (moduleDecl(name) ? null : classicGlobal(name, asMain) ?? moduleGlobal(name, asMain));
// #342 bridge: the module lines that publish a name on globalThis (any Object.defineProperty(globalThis, ...) at a module's
// top level), each with whether it has the one allowed shape: ('X', { get: () => X, configurable: true }), nothing else
const bridges = [];
for (const u of units) {
  if (!u.ast || !u.module) continue;
  const body = u.ast.body, firstRun = body.findIndex((s) => s.type !== 'ImportDeclaration' && !isDefineGlobal(s));
  for (const [k, s] of body.entries()) {
    if (!isDefineGlobal(s, true)) continue;
    const [, key, desc] = s.expression.arguments, name = key?.type === 'Literal' && typeof key.value === 'string' ? key.value : null;
    const props = desc?.type === 'ObjectExpression' ? desc.properties : [], prop = (n) => props.find((p) => p.type === 'Property' && !p.computed && p.kind === 'init' && (p.key.name ?? p.key.value) === n);
    const get = prop('get')?.value, conf = prop('configurable')?.value;
    const reflect = s.expression.callee.object.name !== 'Object';
    const shape = !reflect && name != null && s.expression.arguments.length === 3 && props.length === 2 && get?.type === 'ArrowFunctionExpression' && get.params.length === 0
      && get.body.type === 'Identifier' && get.body.name === name && conf?.type === 'Literal' && conf.value === true;
    bridges.push({ unit: u, name, shape, reflect, early: firstRun < 0 || k < firstRun, line: u.line0 + s.loc.start.line - 1 });
  }
}
// Object.defineProperty(globalThis|window|self, ...) as a statement; with orReflect, Reflect.defineProperty too (#368: the bridge
// check walks those so a Reflect line fails as odd; it is never a bridge line, and, as on main, it ends the run of bridge
// lines after the imports, so every bridge line after it is late)
function isDefineGlobal(s, orReflect = false) {
  const c = s.type === 'ExpressionStatement' && s.expression.type === 'CallExpression' ? s.expression : null, f = c?.callee;
  return !!c && f.type === 'MemberExpression' && !f.computed && f.object.type === 'Identifier' && (f.object.name === 'Object' || (orReflect && f.object.name === 'Reflect')) && f.property.name === 'defineProperty'
    && c.arguments[0]?.type === 'Identifier' && /^(globalThis|window|self)$/.test(c.arguments[0].name);
}
const bridgedList = Array.isArray(M.bridged) ? M.bridged : [];
// published: bridged by the manifest and by a well-formed, early line in a module that declares the name
const published = new Set(bridges.filter((b) => b.shape && b.early && b.unit.decls.has(b.name) && bridgedList.includes(b.name)).map((b) => b.name));
const gameNames = new Set(units.flatMap((u) => (u.decls ? [...u.decls.values()].filter((d) => d.kind !== 'import').map((d) => d.name) : [])));
// (#368: the globals the scripts set, window.TouchPad and window.__rb among them. clash counts them as game names: a test string
// declaring one at its top level would shadow it. tests doesn't: window.__rb is the hook every test is meant to use.)
const globalNames = new Set(MODES.flatMap((m) => units.flatMap((u) => (globalsIn(u, m) ? [...globalsIn(u, m).values()].filter((d) => !d.bridge).map((d) => d.name) : []))));

// what a top-level statement of unit u needs at load: the names its running parts use, and everything the functions and
// methods it calls on the spot use in turn
function loadNeeds(u, s, asMain) {
  const top = [u.module ? new Set() : new Set()];
  const out = newOut();
  if (s.type === 'FunctionDeclaration' || s.type === 'ImportDeclaration') return null;
  if (s.type === 'ClassDeclaration') walk({ type: 'ClassExpression', id: null, superClass: s.superClass, body: s.body }, top, { asMain }, out);
  else walk(s, top, { asMain }, out);
  const seen = new Set(), queue = [];
  const fnOf = (d) => (!d ? null : d.kind === 'function' ? d.node : (d.kind === 'const' || d.kind === 'let') && isFn(d.node.init) ? d.node.init : null);
  const follow = (o) => {
    for (const n of o.calls) { const d = resolve(u, n, asMain), f = fnOf(d); if (f && !seen.has(f)) { seen.add(f); queue.push([f, null, d.unit]); } }
    for (const [obj, prop] of o.mcalls) { const d = resolve(u, obj, asMain), f = methodOf(d, prop, asMain); if (f && !seen.has(f)) { seen.add(f); queue.push([f, obj, d.unit]); } }
    for (const n of o.news) { const d = resolve(u, n, asMain); if (d?.kind !== 'class') continue; const ctor = d.node.body.body.find((m) => m.kind === 'constructor');
      if (ctor && !seen.has(ctor.value)) { seen.add(ctor.value); queue.push([ctor.value, null, d.unit]); } }
  };
  follow(out);
  const needs = new Set(out.refs);
  while (queue.length) {
    const [fn, self] = queue.shift(), o = newOut();
    for (const p of fn.params) walkPattern(p, [new Set(), pScope(fn, asMain)], { asMain }, o); walk(fn.body, [new Set(), fnScope(fn)], { self, asMain }, o);
    o.refs.forEach((n) => needs.add(n)); follow(o);
  }
  return [...needs].filter((n) => gameNames.has(n) || moduleDecl(n) || classicDecl(n) || classicGlobal(n, asMain) || moduleGlobal(n, asMain)).sort();
}

// ---- manifest
{
  const ok = section('manifest');
  ok('the manifest reads (origin, page, files, dropped, added, testGlobals)', ('origin' in M) && Array.isArray(M.files) && Array.isArray(M.dropped) && Array.isArray(M.added) && M.testGlobals && typeof M.testGlobals === 'object', Object.keys(M));
  const listed = M.files.map((f) => f.path);
  const onDisk = (() => { try { return fs.readdirSync(path.join(pageDir, 'robot-battle')).filter((f) => /\.(js|css)$/.test(f)).map((f) => 'robot-battle/' + f).sort(); } catch { return []; } })();
  ok(`every .js and .css file in robot-battle/ is in the manifest (${onDisk.length} on disk)`, onDisk.every((f) => listed.includes(f)), onDisk.filter((f) => !listed.includes(f)));
  ok(`every file the manifest lists exists (${listed.length} listed)`, listed.every((f) => fs.existsSync(path.join(pageDir, f))), listed.filter((f) => !fs.existsSync(path.join(pageDir, f))));
  ok('each file: a path in robot-battle/ ending .js or .css, listed once, a whole ?v of 1 or more, line ranges [from, to]', M.files.every((f) => /^robot-battle\/[\w-]+\.(js|css)$/.test(f.path) && Number.isInteger(f.v) && f.v >= 1 && Array.isArray(f.from) && f.from.length > 0
    && f.from.every((r) => Array.isArray(r) && r.length === 2 && Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 1 && r[1] >= r[0])) && new Set(listed).size === listed.length, M.files.map((f) => f.path));
  if (M.origin == null) {
    ok('before the split (origin null): no file listed, none dropped or added', M.files.length === 0 && M.dropped.length === 0 && M.added.length === 0, M.files.length);
    ok('before the split: nothing is bridged', !(M.bridged?.length), M.bridged);
    ok('before the split: the page loads no robot-battle/ file', !/(src|href)=["']?robot-battle\//.test(html), 'a robot-battle/ tag');
  } else {
    ok('origin is a commit this repo has', gitShow(M.origin, M.page || 'robot-battle.html') != null, M.origin);
  }
}

// ---- move
// (#360: the page lines, 1-based, the move check took as added lines; the tags check reads them to find the bootstrap. Empty
// before the split, or if the origin can't be read, so no module is the bootstrap then.)
const addedAt = new Set();
{
  const ok = section('move');
  if (M.origin == null) ok('before the split: nothing has moved, so nothing to compare (passes)', true);
  else {
    const oh = gitShow(M.origin, M.page || 'robot-battle.html');
    if (ok('the origin page reads from git', oh != null, M.origin)) {
      const L = oh.split('\n'), take = new Array(L.length + 1).fill(null);
      const firstDiff = (a, b) => { const x = a.split('\n'), y = b.split('\n'); for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) return { line: i + 1, got: x[i]?.slice(0, 160), want: y[i]?.slice(0, 160) }; return null; };
      let clash = [];
      for (const [who, ranges] of [...M.files.map((f) => [f.path, f.from]), ['dropped', M.dropped]]) for (const [a, b] of ranges) for (let l = a; l <= b; l++) { if (l > L.length) clash.push(`${who}: line ${l} is past the origin's end`); else if (take[l]) clash.push(`line ${l}: ${take[l]} and ${who}`); else take[l] = who; }
      ok('no range runs past the origin page or overlaps another', clash.length === 0, clash.slice(0, 5));
      for (const f of M.files) {
        let text = null; try { text = fs.readFileSync(path.join(pageDir, f.path), 'utf8'); } catch {}
        if (!ok(`${f.path}: reads`, text != null)) continue;
        if (f.path.endsWith('.js')) { if (!ok(`${f.path}: its first line is 'use strict';`, text.startsWith("'use strict';\n"), text.split('\n')[0])) continue; text = text.slice("'use strict';\n".length); }
        const want = f.from.map(([a, b]) => L.slice(a - 1, b).join('\n')).join('\n') + '\n';
        ok(`${f.path}: byte-identical to the origin's lines ${f.from.map(([a, b]) => a + '-' + b).join(', ')}`, text === want, firstDiff(text, want));
      }
      // the page: drop each split file's tag (in order, with its ?v) and each added line, then it must be the origin minus the moved lines.
      // #360: the added lines are taken in the manifest's order, each at the first page line after the last one taken (a pointer
      // into the list, not the first match anywhere), so a line the origin also holds, such as a bare </script>, is taken where
      // the page adds it. A page passes only if it is the origin minus the moved lines, plus the tags and the added lines merged
      // in, in the manifest's order: what main's first-match reading checked, plus the order. The byte-identical check below is
      // unchanged, so a line taken from the wrong place still fails it. The only pages that pass here and failed on main are
      // correct ones main misread by taking an added line from the wrong place (#360's case).
      const H = html.split('\n'), keep = [], tags = [];
      let next = 0;
      const tagRe = /^\s*(?:<script defer src="(robot-battle\/[\w-]+\.js)\?v=(\d+)"><\/script>|<link rel="stylesheet" href="(robot-battle\/[\w-]+\.css)\?v=(\d+)">)\s*$/;
      for (const [i, line] of H.entries()) {
        const t = tagRe.exec(line);
        if (t) { tags.push({ path: t[1] || t[3], v: Number(t[2] || t[4]) }); continue; }
        if (next < M.added.length && line === M.added[next]) { next++; addedAt.add(i + 1); continue; }
        keep.push(line);
      }
      ok(`the page's split-file tags are the manifest's files, in its order, each with its ?v (${tags.length} tags)`, tags.map((t) => t.path + '?v=' + t.v).join() === M.files.map((f) => f.path + '?v=' + f.v).join(), tags);
      ok(`every added line is in the page, in the manifest's order (${M.added.length} lines)`, next === M.added.length, next < M.added.length ? { first: next + 1, line: M.added[next].slice(0, 160), unmatched: M.added.length - next } : undefined);
      const want = L.filter((_, i) => !take[i + 1]).join('\n'), got = keep.join('\n');
      ok('the page is byte-identical to the origin page minus the moved and dropped lines (tags and added lines aside)', got === want, firstDiff(got, want));
      // #383: an added line is the page's own addition, never an origin line. Without this a manifest could drop a game
      // statement (or leave it in place) and list the same text in added, inside the bootstrap or among the bridge lines, and
      // the check above would pass: the statement would have moved without a split file's byte-identical check seeing it. Only
      // the bootstrap's two tag lines, exactly <script type="module"> and </script>, may equal an origin line. Every origin
      // line counts, not only the dropped ones (a kept line listed again in added is a copy of a game statement), and the
      // match is exact: an origin line padded with spaces, or a bare tag with spaces, still fails.
      const originLines = new Set(L), tagLines = new Set(['<script type="module">', '</script>']);
      const copied = M.added.map((a, i) => ({ i, a })).filter(({ a }) => !tagLines.has(a) && originLines.has(a)).map(({ i, a }) => `added[${i}]: ${a.slice(0, 160)}`);
      ok(`no added line is an origin line, a bare <script type="module"> or </script> aside (${M.added.length} lines)`, copied.length === 0, copied.slice(0, 5));
    }
  }
}

// ---- tags (#350): the move check strips split-file tags wherever they stand, so it can't see one that has slid after the
// game module (a deferred classic script after the module runs after it, and the game boots without it). This reads the
// tags' positions in the page itself, from the manifest's list, so it covers every file split later.
{
  const ok = section('tags');
  // every script and stylesheet tag in the page, with its offset, outside HTML comments (comments blanked, offsets kept)
  function pageTags(text) {
    const t = text.replace(/<!--[\s\S]*?-->/g, (c) => ' '.repeat(c.length)), out = [];
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script>|<link\b([^>]*)>/gi; let m;
    while ((m = re.exec(t))) {
      const script = m[1] !== undefined, attrs = script ? m[1] : m[3];
      const ref = (script ? /\bsrc=["']?([^"'\s>]+)/i : /\bhref=["']?([^"'\s>]+)/i).exec(attrs)?.[1] ?? null;
      out.push({ at: m.index, line: lineAt(m.index), end: lineAt(m.index + m[0].length), script, attrs, path: ref ? ref.replace(/[?#].*$/, '') : null,
        module: script && /\btype=["']?module\b/i.test(attrs), stylesheet: !script && /\brel=["']?stylesheet\b/i.test(attrs) });
    }
    return out;
  }
  // the game module is the first module script that isn't the bootstrap. The bootstrap (#342 Decision A: it puts THREE and the
  // addons on globalThis, ahead of the split tags) is the page's own addition, so every line of it, tag to tag, is one of the
  // manifest's added lines; the game module holds origin lines (or is a src= file), so it never is. #360: an added line is one
  // the move check took as added, by its place in the page (addedAt), not any line whose text is in the added list: the game
  // module's own first line, <script type="module">, is also the bootstrap's, and an origin module made only of lines that
  // happen to match added ones is still the game module. A src= module is never the bootstrap (the bootstrap stays inline;
  // a later slice that moves it into a file must tell it apart here). This only ever finds fewer bootstraps than the
  // text-only reading did, so the game module is the same one or an earlier one: never looser.
  const pageLines = html.split('\n');
  const isBootstrap = (t) => !t.path && pageLines.slice(t.line - 1, t.end).every((l, k) => !l.trim() || addedAt.has(t.line + k));
  const all = pageTags(html), modules = all.filter((t) => t.module), gameModule = modules.find((t) => !isBootstrap(t));
  const found = M.files.map((f) => ({ f, tags: all.filter((t) => t.path === f.path && (f.path.endsWith('.js') ? t.script : t.stylesheet)) }));
  const count = found.filter((x) => x.tags.length !== 1).map((x) => `${x.f.path}: ${x.tags.length} tags${x.tags.length ? ' (lines ' + x.tags.map((t) => t.line).join(', ') + ')' : ''}`);
  ok(`each of the manifest's ${M.files.length} files has exactly one tag in the page`, count.length === 0, count);
  const placed = found.filter((x) => x.tags.length).map((x) => ({ path: x.f.path, line: x.tags[0].line, at: x.tags[0].at }));
  const byPage = [...placed].sort((a, b) => a.at - b.at).map((x) => x.path), byManifest = placed.map((x) => x.path);
  ok('the tags stand in the manifest\'s order', byPage.join() === byManifest.join(), placed.map((x) => `${x.path} at line ${x.line}`));
  const js = found.filter((x) => x.f.path.endsWith('.js')).flatMap((x) => x.tags.map((t) => ({ path: x.f.path, t })));
  const shape = js.filter(({ t }) => t.module || /\basync\b/i.test(t.attrs)).map(({ path: p, t }) => `${p} at line ${t.line}: ${t.attrs.trim()}`);
  ok(`each split .js file loads as a classic script, not async or a module (${js.length} tags)`, shape.length === 0, shape);
  const late = js.filter(({ t }) => gameModule && t.at > gameModule.at).map(({ path: p, t }) => `${p} at line ${t.line}, after the game module at line ${gameModule.line}`);
  const boots = modules.filter(isBootstrap).map((t) => t.line);
  // #368: a file the page loads that isn't in git, or that Pages (Jekyll) leaves out (a path part starting with _ or .), is a 404
  // on Pages; a .js 404 stops the game from starting (scripts/rb-split-404.mjs pins what the page does then). git ls-files
  // reads the index, so a new file passes once it's added.
  const local = all.filter((t) => t.path && (t.script || t.stylesheet) && !/^([a-z][\w+.-]*:|\/\/)/i.test(t.path));
  let tracked = null; try { tracked = new Set(execFileSync('git', ['-C', pageDir, 'ls-files', '--full-name', '-z', '--', ...new Set(local.map((t) => t.path))], { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').split('\0').filter(Boolean)); } catch {}
  const prefix = (() => { try { return execFileSync('git', ['-C', pageDir, 'rev-parse', '--show-prefix'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim(); } catch { return ''; } })();
  const missing = local.filter((t) => !fs.existsSync(path.join(pageDir, t.path)) || !tracked?.has(path.posix.normalize(prefix + t.path)) || t.path.split('/').some((p) => /^[_.]/.test(p) && p !== '.' && p !== '..'))
    .map((t) => `${t.path} at line ${t.line}: ${!fs.existsSync(path.join(pageDir, t.path)) ? 'no such file' : !tracked?.has(path.posix.normalize(prefix + t.path)) ? 'not in git' : 'a path part starting with _ or ., which Pages leaves out'}`);
  ok(`every local script and stylesheet the page loads is a file in git that Pages publishes (${local.length}), so none is a 404 there`, missing.length === 0, missing);
  ok(gameModule ? `each split .js file's tag comes before the game module (line ${gameModule.line}${boots.length ? `; the bootstrap at line ${boots.join(', ')} is not it` : ''}), so it runs before the game`
    : `no game module in the page (${boots.length ? `only the bootstrap, at line ${boots.join(', ')}` : 'no module at all'}), so no split tag can come after it`, late.length === 0, late);
}

// ---- version
{
  const ok = section('version');
  let baseOk = true; try { git('rev-parse', '--verify', baseRef + '^{commit}'); } catch { baseOk = false; }
  if (!ok(`the base (${baseRef}) is a commit`, baseOk, baseRef)) { /* (reported) */ }
  else {
    let BM = { files: [] }; try { BM = JSON.parse(gitShow(baseRef, 'scripts/rb-split.json') || '{"files":[]}'); } catch {}
    const bump = [];
    for (const f of M.files) {
      const was = gitShow(baseRef, f.path); if (was == null) continue;
      let now = null; try { now = fs.readFileSync(path.join(pageDir, f.path), 'utf8'); } catch {}
      const bv = (BM.files || []).find((x) => x.path === f.path)?.v ?? 0;
      if (now !== was && !(f.v > bv)) bump.push(`${f.path}: changed since ${baseRef} but still ?v=${f.v} (the base had ?v=${bv})`);
    }
    ok(`each split file changed since ${baseRef} has a higher ?v (${M.files.length} files)`, bump.length === 0, bump);
  }
}

// ---- load
{
  const ok = section('load');
  ok(`every script the page runs parses (${units.length}: ${units.map((u) => u.label.replace(path.basename(pagePath) + ' ', '')).join(', ')})`, parseErr.length === 0, parseErr);
  // (#378: under each of MODES, its own needs resolved against its own globals; --list and the count show the first)
  const rows = [], bad = [];
  for (const m of MODES) for (const u of units) {
    if (!u.ast) continue;
    for (const s of u.ast.body) {
      const needs = loadNeeds(u, s, m); if (!needs || !needs.length) continue;
      const line = u.line0 + s.loc.start.line - 1;
      if (m === MODES[0]) rows.push({ unit: u.label, line, kind: s.type === 'VariableDeclaration' ? s.kind + ' ' + s.declarations.map((d) => bound(d.id).join(',')).join(',') : s.type, needs });
      for (const n of needs) {
        const d = resolve(u, n, m);
        if (!d) { if (moduleDecl(n)) bad.push(`${u.label}:${line}: needs ${n} at load, which only a module declares (a classic script can't see it)`); continue; }
        if (d.unit.i > u.i) bad.push(`${u.label}:${line}: needs ${n} at load, declared in ${d.unit.label}, which runs later`);
        else if (d.unit === u && d.kind !== 'function' && d.kind !== 'var' && d.kind !== 'import' && d.stmt.start > s.start) bad.push(`${u.label}:${line}: needs ${n} at load, declared further down (line ${d.line})`);
      }
    }
  }
  ok(`each of the ${rows.length} top-level statements that run at load needs only names declared before it runs`, bad.length === 0, [...new Set(bad)].slice(0, 20));
  // a classic script's code at any depth (not only at load) can't reach a module's names
  const cross = [];
  for (const m of MODES) for (const u of units) {
    if (!u.ast || u.module) continue;
    const o = newOut(); walk(u.ast, [], { deep: true, asMain: m }, o);
    for (const n of o.refs) if (!classicDecl(n) && moduleDecl(n) && !published.has(n)) cross.push(`${u.label}: uses ${n}, which only a module declares (and it isn't bridged)`);
  }
  // #368: one declaration per global name. Classic scripts share one global scope: a const, let or class declared again in a
  // later script (or a var or function there clashing with one) throws, and the whole later script fails; a var or function
  // declared twice, or a global set again by window.X =, quietly replaces the first. A global a module sets (window.X =, not a
  // bridge line) is in that scope too. The move check can't see this once a split file is edited for real (a re-cut origin).
  // (#378: under each of MODES; a name that fails under the first is reported as the first has it)
  let owners = null; const twiceBy = new Map();
  for (const m of MODES) {
    const own = new Map();
    for (const u of units) {
      if (!u.ast) continue;
      const mine = new Map();
      if (!u.module) for (const d of u.decls.values()) mine.set(d.name, d);
      for (const d of globalsIn(u, m).values()) if (!d.bridge && !mine.has(d.name)) mine.set(d.name, d);
      for (const d of mine.values()) { if (!own.has(d.name)) own.set(d.name, []); own.get(d.name).push(d); }
    }
    // a module's own top-level name and a global a classic script sets under it are two values under one name (#368)
    for (const u of units) if (u.ast && u.module) for (const d of u.decls.values()) if (d.kind !== 'import' && own.get(d.name)?.some((o) => o.kind === 'global' && !o.unit.module)) own.get(d.name).push(d);
    for (const ds of own.values()) if (ds.length > 1 && !twiceBy.has(ds[0].name)) twiceBy.set(ds[0].name, `${ds[0].name}: ${ds.map((d) => `${d.unit.label}:${d.line} (${d.kind === 'global' ? d.how : d.kind})`).join(', ')}`);
    owners ??= own;
  }
  const twice = [...twiceBy.values()];
  ok(`no global name is declared in two scripts (${owners.size} global names: each classic script's top-level names and every window.X or defineProperty global, and a module's names against the classic ones, ${units.filter((u) => u.ast && !u.module).length} classic scripts)`, twice.length === 0, twice.slice(0, 20));
  ok(`no classic script uses a name only a module declares, unless the module bridges it (${units.filter((u) => !u.module).length} classic, ${units.filter((u) => u.module).length} module, ${published.size} bridged)`, cross.length === 0, [...new Set(cross)].slice(0, 40));
  if (list && !json) { console.log('load-time statements (unit:line kind: what each needs at load)'); for (const r of rows) console.log(`  ${r.unit}:${r.line} ${r.kind.slice(0, 60)}: ${r.needs.join(' ')}`); }
  results.at(-1).rows = rows.length;
}

// ---- bridge
{
  const ok = section('bridge');
  const B = M.bridged;
  ok(`the manifest's bridged is a list of names, each once (${Array.isArray(B) ? B.length : 'none'})`, B === undefined || (Array.isArray(B) && B.every((n) => typeof n === 'string' && /^[A-Za-z_$][\w$]*$/.test(n)) && new Set(B).size === B.length), B);
  const odd = bridges.filter((b) => !b.shape).map((b) => `${b.unit.label}:${b.line}: ${b.name ?? '(no name)'}`);
  ok(`every Object.defineProperty on globalThis in a module is a bridge line: ('X', { get: () => X, configurable: true }) and nothing else, and none is a Reflect.defineProperty (${bridges.length} lines)`, odd.length === 0, odd);
  const late = bridges.filter((b) => !b.early).map((b) => `${b.unit.label}:${b.line}: ${b.name}`);
  ok('the bridge lines come right after the module\'s imports, before any statement that runs at load', late.length === 0, late);
  const undeclared = bridges.filter((b) => b.name != null && !b.unit.decls.has(b.name)).map((b) => `${b.unit.label}:${b.line}: ${b.name}`);
  ok('each bridged name is one the module declares at its top level', undeclared.length === 0, undeclared);
  const pub = bridges.filter((b) => b.name != null && !b.reflect).map((b) => b.name), twice = pub.filter((n, i) => pub.indexOf(n) !== i);
  const unlisted = pub.filter((n) => !bridgedList.includes(n)), unpublished = bridgedList.filter((n) => !pub.includes(n));
  ok(`the module publishes exactly the manifest's bridged list, each name once (${pub.length} published, ${bridgedList.length} listed)`, unlisted.length === 0 && unpublished.length === 0 && twice.length === 0, { unlisted, unpublished, twice });
  const classic = units.filter((u) => u.ast && !u.module), split = classic.filter((u) => u.src && /^robot-battle\//.test(u.label));
  const declAny = (n) => classicDecl(n) ?? MODES.map((m) => classicGlobal(n, m)).find(Boolean) ?? null;
  const declared = bridgedList.filter((n) => declAny(n)).map((n) => `${n} (${declAny(n).unit.label})`);
  ok('no classic script declares a bridged name (once one does, it has left the module and its bridge line goes)', declared.length === 0, declared);
  // (#378: a name is used only if it is used under each of MODES. Reading a parameter list in its own scope finds more uses,
  // which alone could pass a bridged name main calls stale.)
  const usedBy = MODES.map(() => new Set()), sets = [];
  for (const u of split) {
    MODES.forEach((m, i) => { const o = newOut(); walk(u.ast, [], { deep: true, asMain: m }, o); o.refs.forEach((n) => usedBy[i].add(n)); });
    (function w(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(w);
      const t = n.type === 'AssignmentExpression' ? n.left : n.type === 'UpdateExpression' ? n.argument : null;
      if (t?.type === 'Identifier' && bridgedList.includes(t.name)) sets.push(`${u.label}: assigns ${t.name}`);
      for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') w(n[k]); })(u.ast);
  }
  const stale = bridgedList.filter((n) => usedBy.some((used) => !used.has(n)));
  ok(`every bridged name is used by a split file, so the list only shrinks (${split.length} split scripts)`, stale.length === 0, stale);
  ok('no split file assigns to a bridged name (a getter has no setter)', sets.length === 0, sets);
}

// ---- clash and tests: the strings the rb-* checks evaluate in the page
{
  const okC = section('clash'), okT = section('tests');
  const files = fs.readdirSync(path.join(repo, 'scripts')).filter((f) => /^rb-.*\.mjs$/.test(f)).sort();
  let parsed = 0, skipped = 0; const clashes = [], uses = {};
  for (const f of files) {
    const src = fs.readFileSync(path.join(repo, 'scripts', f), 'utf8');
    let ast; try { ast = parse(src, true); } catch (e) { skipped++; continue; }
    // string constants (texts spliced into other strings as ${NAME}) and which names are spliced
    const consts = new Map(), spliced = new Set(), strs = [];
    const textOf = (n, ph) => {
      if (n.type === 'Literal' && typeof n.value === 'string') return n.value;
      const raw = n.type === 'TaggedTemplateExpression' && n.tag.type === 'MemberExpression' && n.tag.object.name === 'String' && n.tag.property.name === 'raw';
      const t = n.type === 'TaggedTemplateExpression' ? (raw ? n.quasi : null) : n.type === 'TemplateLiteral' ? n : null; if (!t) return null;
      let s = ''; t.quasis.forEach((q, i) => { s += raw ? q.value.raw : q.value.cooked ?? q.value.raw; const e = t.expressions[i]; if (e) s += e.type === 'Identifier' && consts.has(e.name) ? consts.get(e.name).text : ph; });
      return s;
    };
    (function scan(node, parent, key) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) scan(n, parent, key); return; }
      if (node.type === 'TemplateLiteral') for (const e of node.expressions) if (e.type === 'Identifier') spliced.add(e.name);
      if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init && (node.init.type === 'TemplateLiteral' || node.init.type === 'TaggedTemplateExpression' || (node.init.type === 'Literal' && typeof node.init.value === 'string'))) consts.set(node.id.name, { node: node.init });
      if (node.type === 'TemplateLiteral' && !(parent?.type === 'TaggedTemplateExpression')) strs.push({ node, parent, key });
      if (node.type === 'TaggedTemplateExpression' || (node.type === 'Literal' && typeof node.value === 'string' && node.value.length >= 12)) strs.push({ node, parent, key });
      for (const k in node) if (k !== 'loc' && node[k] && typeof node[k] === 'object') scan(node[k], node, k);
    })(ast, null, null);
    for (const [, c] of consts) c.text = textOf(c.node, '0') ?? '';
    for (const c of consts.values()) c.text = textOf(c.node, '0') ?? '';   // (a second pass: constants spliced into constants)
    const names = new Set();
    for (const { node, parent } of strs) {
      // (a constant that is only ever spliced into other strings is checked where it's spliced, not alone)
      const asConst = [...consts].find(([, c]) => c.node === node)?.[0]; if (asConst && spliced.has(asConst)) continue;
      // (a body handed to a js(...) helper runs inside the helper's own function: not at the top level)
      const wrapped = parent?.type === 'CallExpression' && ((parent.callee.type === 'MemberExpression' && parent.callee.property.name === 'js') || parent.callee.name === 'js');
      let prog = null;
      for (const ph of ['0', '', '0;']) { const t = textOf(node, ph); if (t == null || !/[;(){}=]/.test(t)) break; try { prog = acorn.parse(t, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true }); break; } catch {} }
      if (!prog) continue;
      parsed++;
      if (!wrapped) for (const s of prog.body) {
        const ds = s.type === 'VariableDeclaration' ? s.declarations.flatMap((d) => bound(d.id)) : (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id ? [s.id.name] : [];
        for (const n of ds) if (gameNames.has(n) || globalNames.has(n)) clashes.push(`${f}:${node.loc.start.line}: declares ${n} at its top level`);
      }
      for (const m of MODES) { const o = newOut(); walk(prog, [], { deep: true, asMain: m }, o); for (const n of o.refs) if (gameNames.has(n)) names.add(n); }
    }
    if (names.size) uses[f] = [...names].sort();
  }
  okC(`no string the rb-* checks evaluate declares a game name at its top level (${files.length} files, ${parsed} strings that parse as code, ${gameNames.size} game names and ${globalNames.size} globals the scripts set)`, clashes.length === 0, clashes.slice(0, 20));
  const extra = Object.entries(uses).flatMap(([f, ns]) => ns.filter((n) => !(M.testGlobals[f] || []).includes(n)).map((n) => `${f}: ${n}`));
  okT(`the strings use no game name they don't declare, beyond the manifest's testGlobals (${Object.values(uses).flat().length} uses in ${Object.keys(uses).length} files, all listed)`, extra.length === 0, extra.slice(0, 30));
  results.at(-1).uses = uses;
  if (skipped) okT(`every rb-* check parses (${skipped} did not)`, false, skipped);
}

const all = results.flatMap((r) => r.checks), failed = all.filter((c) => !c.pass);
if (json) console.log(JSON.stringify({ page: pagePath, base: baseRef, origin: M.origin, results, failed: failed.length }, null, 1));
else {
  for (const r of results) {
    const bad = r.checks.filter((c) => !c.pass);
    console.log(`${r.name}: ${r.checks.length - bad.length}/${r.checks.length} pass${bad.length ? '  FAIL' : ''}`);
    for (const c of bad) console.log('  FAIL ' + c.name + '\n       ' + JSON.stringify(c.got)?.slice(0, 1500));
  }
  console.log(`${path.relative(repo, pagePath) || pagePath}\n${all.length - failed.length}/${all.length} checks pass: ${failed.length ? 'FAIL' : 'PASS'}`);
}
process.exit(failed.length ? 1 : 0);
