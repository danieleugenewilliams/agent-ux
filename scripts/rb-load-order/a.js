'use strict';
// a deferred classic script: declares top-level names the later scripts use
const A_CONST = { n: 1 };
let aLet = 2;
class AThing { constructor() { this.v = A_CONST.n + aLet; } }
function aFn() { return 'a'; }
window.__lo.log.push('a');
window.__lo.at.a = { parsed: !!document.getElementById('last'), state: document.readyState };
