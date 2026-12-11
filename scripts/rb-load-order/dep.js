// the file the import map names 'dep' (as the bootstrap's 'three' and addons): a module, run once however often imported
export const DEP_VALUE = 'dep-1';
export function depFn() { return DEP_VALUE; }
window.__lo.log.push('dep');
