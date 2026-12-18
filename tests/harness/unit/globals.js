const store = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = store(); globalThis.sessionStorage = store();
globalThis.location = { hash: "#/", search: "" };
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, appendChild() {}, setAttribute() {} }), body: { appendChild() {} }, documentElement: { dataset: {} } };
globalThis.window = globalThis; globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.console = globalThis.console || { log: print, error: print };
globalThis.window = globalThis.window || globalThis;
for (const o of [globalThis.window, globalThis.document]) if (o && !o.addEventListener) o.addEventListener = () => {};
