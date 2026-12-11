'use strict';
// another deferred classic script: at load, uses a.js's names (one global scope for classic scripts); and a dynamic import()
// of the bare specifier 'dep', which only the page's import map resolves (as the GLTFLoader import will from a classic file)
const bSeesA = typeof A_CONST === 'object' && aLet === 2 && new AThing().v === 3 && aFn() === 'a';
window.__lo.log.push('b');
window.__lo.at.b = { seesA: bSeesA, constOnWindow: 'A_CONST' in window, fnOnWindow: typeof window.aFn === 'function' };
window.__lo.dyn = import('dep').then(
  (ns) => ({ same: ns === globalThis.D, value: ns.DEP_VALUE }),
  (e) => ({ error: (e && e.name) + ': ' + (e && e.message) }));
