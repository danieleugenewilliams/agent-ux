'use strict';
// a deferred classic script after the module file: the module's names are out of its reach; the bootstrap's globalThis value isn't
window.__lo.log.push('c');
window.__lo.at.c = { seesModule: typeof MODULE_ONLY !== 'undefined', seesA: typeof A_CONST === 'object', seesD: typeof D === 'object' && D !== null && D.DEP_VALUE === 'dep-1' };
