'use strict';
// the first deferred classic script after the bootstrap module: at load, reads what the module put on globalThis (as tuning.js
// on will use THREE); declares top-level names the later scripts use
const aSeesD = typeof D === 'object' && D !== null && D.DEP_VALUE === 'dep-1' && D.depFn() === 'dep-1';
const A_CONST = { n: 1 };
let aLet = 2;
class AThing { constructor() { this.v = A_CONST.n + aLet; } }
function aFn() { return 'a'; }
window.__lo.log.push('a');
window.__lo.at.a = { parsed: !!document.getElementById('last'), state: document.readyState, seesD: aSeesD };
