// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Loads page/harness.js in Node with just enough of a browser around it for
// tests: DOM elements, localStorage, fetch, the WASI shim and a wasm module
// that does nothing. Each boot() is a fresh copy of the page.

const fs = require('fs');
const path = require('path');

const PREFIX = 'rfd-web-harness:save:chimera_scrapyard/';
const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'page', 'harness.js'), 'utf8');

const SHIM = `
export class File { constructor(data) { this.data = data; } }
export class Directory { constructor(contents) { this.contents = contents instanceof Map ? contents : new Map(contents); } }
export class PreopenDirectory { constructor(name, contents) { this.dir = new Directory(contents); (globalThis.__preopens ||= {})[name] = this.dir; } }
export const ConsoleStdout = { lineBuffered: () => ({}) };
export class WASI { constructor() { this.wasiImport = {}; } initialize() {} }
`;
const dataUrl = (code) => 'data:text/javascript,' + encodeURIComponent(code);

function element() {
  const el = {
    hidden: false, value: '', textContent: '', checked: false, dataset: {},
    addEventListener() {}, appendChild() {}, append() {}, focus() {}, click() {}, remove() {},
    querySelector: () => element(),
    getContext: () => ({ createImageData: () => ({ data: new Uint8ClampedArray(640 * 480 * 4) }), putImageData() {} }),
  };
  return el;
}

async function until(done, what, ms = 2000) {
  const end = Date.now() + ms;
  while (!done()) {
    if (Date.now() > end) throw new Error('timed out: ' + what);
    await new Promise((r) => setTimeout(r, 5));
  }
}

let copy = 0;

/** `options.fetch(url)` may answer a request itself; `options.files` is the manifest. */
async function boot(stored = {}, options = {}) {
  const store = new Map(Object.entries(stored));
  const storage = {
    full: false,
    get length() { return store.size; },
    key: (i) => [...store.keys()][i] ?? null,
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem(k, v) {
      if (storage.full) throw new Error('QuotaExceededError');
      store.set(k, String(v));
    },
    removeItem: (k) => store.delete(k),
  };
  const elements = new Map();
  const byId = (id) => elements.get(id) || elements.set(id, element()).get(id);
  const files = options.files || [];
  const reply = (body) => ({ ok: true, status: 200, arrayBuffer: async () => body, json: async () => body });
  Object.assign(globalThis, {
    location: { search: '', href: 'http://127.0.0.1/' },
    history: { replaceState() {} },
    localStorage: storage,
    window: { addEventListener() {} },
    document: { getElementById: byId, createElement: element, querySelectorAll: () => [], body: element() },
    requestAnimationFrame: (f) => setTimeout(f, 2),
    fetch: async (url) => {
      const own = options.fetch && options.fetch(url);
      if (own) return own;
      if (url.startsWith('/files/manifest.json')) return reply({ games: ['chimera_scrapyard'], files: files.slice() });
      return reply(new ArrayBuffer(0));
    },
  });
  const fn = () => 0;
  const exports = {
    memory: { buffer: new ArrayBuffer(640 * 480 * 4) },
    web_timing: () => 1, web_start: fn, web_draw: fn, web_refresh: fn, web_reveal: fn, web_apply: () => 1,
    web_wants_hold: fn, web_wants_tick: fn, web_tick: fn, web_poll: fn, web_error_ptr: fn, web_error_len: fn,
  };
  WebAssembly.compile = async () => ({});
  WebAssembly.instantiate = async () => ({ exports });

  const source = SOURCE.replace("'/vendor/browser_wasi_shim/index.js'", () => JSON.stringify(dataUrl(SHIM)));
  const h = await import(dataUrl(`${source}\n// copy ${++copy}`));
  await until(() => h.state.ready, 'page ready');
  const saves = () => globalThis.__preopens['/saves'].contents.get('chimera_scrapyard').contents;
  const { File } = await import(dataUrl(SHIM));
  return {
    h, store, storage, saves,
    write: (name, data) => saves().set(name, new File(data)),
    stop: () => { h.state.playing = false; },
  };
}

module.exports = { boot, until, PREFIX };
