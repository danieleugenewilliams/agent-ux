// the module: runs in document order with the deferred scripts; sees classic scripts' names; its own names stay its own
const MODULE_ONLY = 42;
window.__lo.log.push('m');
window.__lo.at.m = { seesA: typeof A_CONST === 'object' && aFn() === 'a', seesB: bSeesA === true, own: MODULE_ONLY === 42, strict: (function () { return this === undefined; })() };
