'use strict';
// declares a name a.js already declared: this whole file fails (a SyntaxError, so none of it runs) and the others carry on
window.__lo.log.push('clash-ran');
const A_CONST = 'again';
