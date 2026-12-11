'use strict';
// another deferred classic script: at load, uses a.js's names (one global scope for classic scripts)
const bSeesA = typeof A_CONST === 'object' && aLet === 2 && new AThing().v === 3 && aFn() === 'a';
window.__lo.log.push('b');
window.__lo.at.b = { seesA: bSeesA, constOnWindow: 'A_CONST' in window, fnOnWindow: typeof window.aFn === 'function' };
