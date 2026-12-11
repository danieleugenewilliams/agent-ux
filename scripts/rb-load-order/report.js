'use strict';
// the last deferred script: the expectations, shown on the page and kept in window.__lo.results
window.__lo.log.push('report');
(() => {
  const L = window.__lo, at = L.at, order = () => L.log.filter((x) => x !== 'report' && x !== 'domcontentloaded').join(' ');
  const rows = [
    ['an inline classic script runs while the page is still being read', L.log[0] === 'inline:loading'],
    ['the bootstrap module, deferred scripts and the module file run in document order (inline, the import-mapped file, bootstrap, a, b, module, c), after the page is read', order() === 'inline:loading dep boot a b m c', order()],
    ['a deferred classic script right after the bootstrap module (whose import through the import map is a separate file) reads, at load, what the module put on globalThis; so does one after the module file', at.a?.seesD === true && at.c?.seesD === true, JSON.stringify({ a: at.a?.seesD, c: at.c?.seesD })],
    ['a deferred script runs once the whole page is read (it sees the last element)', at.a?.parsed === true && at.a?.state === 'interactive', JSON.stringify(at.a)],
    ['a later classic script uses an earlier one\'s const, let, class and function at load', at.b?.seesA === true],
    ['a top-level const is not a window property; a top-level function is', at.b?.constOnWindow === false && at.b?.fnOnWindow === true, JSON.stringify(at.b)],
    ['the module sees the classic scripts\' names', at.m?.seesA === true && at.m?.seesB === true],
    ['the module runs strict and keeps its own names', at.m?.own === true && at.m?.strict === true],
    ['a classic script after the module cannot see the module\'s names', at.c?.seesModule === false && at.c?.seesA === true, JSON.stringify(at.c)],
    ['a script that redeclares a top-level name fails as a whole (SyntaxError, none of it runs) and the rest still run', !L.log.includes('clash-ran') && L.errors.some((e) => /^clash\.js: SyntaxError/.test(e)) && L.log.includes('c'), JSON.stringify(L.errors)],
    ['no other script failed', L.errors.filter((e) => !/^clash\.js:/.test(e)).length === 0, JSON.stringify(L.errors)],
  ];
  const out = document.getElementById('out');
  const show = () => {
    out.textContent = '';
    for (const [what, pass, got] of rows) {
      const li = document.createElement('li'); li.innerHTML = `<span class="${pass ? 'pass' : 'fail'}">${pass ? 'PASS' : 'FAIL'}</span> `;
      li.append(what + (pass || got == null ? '' : ' (got ' + got + ')')); out.append(li);
    }
    const n = rows.filter((r) => r[1]).length;
    document.getElementById('sum').innerHTML = `<span class="${n === rows.length ? 'pass' : 'fail'}">${n} of ${rows.length} pass</span>`;
    L.results = rows.map(([name, pass, got]) => ({ name, pass: !!pass, got: pass ? undefined : got }));
  };
  document.getElementById('ua').textContent = navigator.userAgent;
  // (DOMContentLoaded comes once every deferred script and the module have run)
  // (b.js's dynamic import() settles on its own time, maybe after DOMContentLoaded: waited for, at most 5 s)
  document.addEventListener('DOMContentLoaded', async () => {
    rows.push(['DOMContentLoaded fires after every deferred script and the module', L.log.indexOf('domcontentloaded') > L.log.indexOf('report'), L.log.join(' ')]);
    const dyn = await Promise.race([L.dyn || Promise.resolve({ error: 'b.js started no import()' }), new Promise((r) => setTimeout(() => r({ error: 'import() did not settle in 5 s' }), 5000))]);
    rows.push(['a classic script\'s dynamic import() of the bare name resolves through the import map, to the same module the bootstrap imported', dyn.same === true && dyn.value === 'dep-1', JSON.stringify(dyn)]);
    rows.push(['the import-mapped file runs once (for the bootstrap and the import() both)', L.log.filter((x) => x === 'dep').length === 1, L.log.join(' ')]);
    show(); L.done = true;
  });
})();
