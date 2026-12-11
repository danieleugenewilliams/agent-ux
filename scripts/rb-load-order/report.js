'use strict';
// the last deferred script: the expectations, shown on the page and kept in window.__lo.results
window.__lo.log.push('report');
(() => {
  const L = window.__lo, at = L.at, order = () => L.log.filter((x) => x !== 'report' && x !== 'domcontentloaded').join(' ');
  const rows = [
    ['an inline classic script runs while the page is still being read', L.log[0] === 'inline:loading'],
    ['deferred scripts and the module run in document order (inline, a, b, module, c), after the page is read', order() === 'inline:loading a b m c', order()],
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
  document.addEventListener('DOMContentLoaded', () => {
    rows.push(['DOMContentLoaded fires after every deferred script and the module', L.log.indexOf('domcontentloaded') > L.log.indexOf('report'), L.log.join(' ')]);
    show(); L.done = true;
  });
})();
