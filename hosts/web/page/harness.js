// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Web harness page (ADR-035 step 2): runs the browser WASI build of the shared
// host on a canvas. The host does the game; this page only feeds it files and
// presses and keeps the timing `hosts/core/src/runner.rs` defines (the module
// reports those constants through web_timing). Keys come from the device
// profile hosts/pc/profiles/miyoo-mini-plus.yaml; on-screen buttons send the
// same intents for touch. Saves use the device's file names and bytes under
// /saves/<game>/ and persist in the browser's localStorage.

import { WASI, File, Directory, PreopenDirectory, ConsoleStdout } from '/vendor/browser_wasi_shim/index.js';

const W = 640;
const H = 480;
// Same order as INTENTS in hosts/web/src/browser.rs.
const INTENTS = ['focus_up', 'focus_down', 'focus_left', 'focus_right', 'select', 'confirm',
  'cancel', 'tab_prev', 'tab_next', 'open_menu', 'start', 'home'];
const SAVE_PREFIX = 'rfd-web-harness:save:';
const isSaveName = (name) => name.endsWith('.save') || name.endsWith('.save.bad') || name.endsWith('.save.bak');
// Larger than any handheld save; refuses a file picked by mistake.
const MAX_SAVE_BYTES = 1024 * 1024;
const params = new URLSearchParams(location.search);

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const image = ctx.createImageData(W, H);
const startPanel = document.getElementById('start');
const playButton = document.getElementById('play');
const gameSelect = document.getElementById('game');
const errorBox = document.getElementById('error');

export const state = {
  ready: false,
  loading: false,
  playing: false,
  frames: 0,
  game: params.get('game') || 'chimera_scrapyard',
  seed: params.get('seed'),
  dev: params.get('dev') === '1',
  reloads: 0,
  quits: 0,
  lastError: '',
  storageWarning: '',
};
window.__harness = state;

let wasmModule = null;
let ex = null;
let memory = null;
let repoDir = null;
let savesDir = null;
let manifestFiles = [];
let timing = { reveal: 70, delay: 400, every: 150, poll: 200 };
const queue = [];
let confirmHeld = false;
const hooks = { beforeStart: [], idle: [] };
export { hooks };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

function showError(message) {
  state.lastError = message;
  errorBox.textContent = message;
  errorBox.hidden = !message;
}

function lastWasmError() {
  const ptr = ex.web_error_ptr();
  const len = ex.web_error_len();
  return new TextDecoder().decode(new Uint8Array(memory.buffer, ptr, len));
}

// ---- in-memory filesystem -------------------------------------------------

function dirAt(root, parts, create = true) {
  let dir = root;
  for (const part of parts) {
    let next = dir.contents.get(part);
    if (!next) {
      if (!create) return null;
      next = new Directory(new Map());
      dir.contents.set(part, next);
    }
    dir = next;
  }
  return dir;
}

export function putFile(root, relPath, bytes) {
  const parts = relPath.split('/');
  const name = parts.pop();
  dirAt(root, parts).contents.set(name, new File(bytes));
}

const MAX_CONCURRENT_FETCHES = 6;
const FETCH_MAX_ATTEMPTS = 4;
const FETCH_RETRY_BASE_MS = 150;

function isRetryableStatus(status) {
  return status === 408 || status === 429 || status >= 500;
}

export async function fetchRepoFile(relPath, options = {}) {
  const cache = (options.fresh || state.dev) ? 'no-store' : 'default';
  const maxAttempts = Math.max(1, options.maxAttempts ?? FETCH_MAX_ATTEMPTS);
  const retryBaseMs = Math.max(0, options.retryBaseMs ?? FETCH_RETRY_BASE_MS);
  const fetchImpl = options.fetchImpl || fetch;
  let lastError = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetchImpl('/files/' + relPath, { cache });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      lastError = new Error(`${relPath}: ${res.status}`);
      if (!isRetryableStatus(res.status) || attempt + 1 >= maxAttempts) throw lastError;
    } catch (e) {
      // Permanent HTTP errors thrown above should not be retried.
      if (e === lastError) throw e;
      lastError = new Error(`${relPath}: ${(e && e.message) || e}`);
      if (attempt + 1 >= maxAttempts) throw lastError;
    }
    const backoff = retryBaseMs * (2 ** attempt) + Math.floor(Math.random() * 50);
    if (backoff > 0) await sleep(backoff);
  }
  throw lastError;
}

export async function loadManifest(game) {
  const res = await fetch('/files/manifest.json?game=' + encodeURIComponent(game), { cache: 'no-store' });
  if (!res.ok) throw new Error('manifest: ' + res.status);
  return res.json();
}

export async function loadRepo(game, options = {}) {
  const manifest = options.manifest || await loadManifest(game);
  manifestFiles = manifest.files;
  const root = new Directory(new Map());
  const files = manifest.files;
  const total = files.length;
  const concurrency = Math.max(1, Math.min(options.concurrency ?? MAX_CONCURRENT_FETCHES, total || 1));
  const fetcher = options.fetchFile || ((p) => fetchRepoFile(p));
  let nextIndex = 0;
  let done = 0;
  let firstError = null;
  const workers = Array.from({ length: concurrency }, async () => {
    while (!firstError && nextIndex < total) {
      const f = files[nextIndex++];
      try {
        const bytes = await fetcher(f.path);
        if (firstError) return;
        putFile(root, f.path, bytes);
        done++;
        options.onProgress?.(done, total);
      } catch (e) {
        if (!firstError) firstError = e;
        return;
      }
    }
  });
  await Promise.all(workers);
  if (firstError) throw firstError;
  return { root, manifest };
}

export function manifestEntries() {
  return manifestFiles;
}

export function repoRoot() {
  return repoDir;
}

// ---- saves ----------------------------------------------------------------

function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function unb64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// Browser storage can fail (full, blocked, or holding a damaged value). A save
// problem must never stop the game: failures are noted in state.storageWarning
// and play goes on, as the host does when a save cannot be written.
function storageProblem(what, e) {
  state.storageWarning = what + ': ' + ((e && e.name) || e);
  console.warn('[harness] ' + state.storageWarning);
}

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    storageProblem('browser storage cannot be read', e);
    return null;
  }
}

/** Writes one value; false (and a warning) when the browser refuses it. */
function storageSet(key, text) {
  try {
    localStorage.setItem(key, text);
    return true;
  } catch (e) {
    storageProblem('saves are not being kept in this browser', e);
    return false;
  }
}

function storageKeys(prefix) {
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
  } catch (e) {
    storageProblem('browser storage cannot be read', e);
  }
  return keys;
}

/** Decodes a stored save; null when the stored text is not base64. */
function decodeStored(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 !== 0) return null;
  try {
    return unb64(text);
  } catch {
    return null;
  }
}

export function storedSaves(game) {
  const out = {};
  const prefix = SAVE_PREFIX + game + '/';
  for (const key of storageKeys(prefix)) {
    const bytes = decodeStored(storageGet(key));
    if (bytes === null) {
      console.warn('[harness] ignoring unreadable stored save', key.slice(prefix.length));
      continue;
    }
    out[key.slice(prefix.length)] = bytes;
  }
  return out;
}

export function storeSave(game, name, bytes) {
  return storageSet(SAVE_PREFIX + game + '/' + name, b64(bytes));
}

function buildSaves(game) {
  const root = new Directory(new Map());
  const dir = dirAt(root, [game]);
  for (const [name, bytes] of Object.entries(storedSaves(game))) dir.contents.set(name, new File(bytes));
  return root;
}

/** Makes localStorage match /saves/<game>/*.{save,save.bad,save.bak} as the
 * host last left it: copies the host's save files — including the
 * <kind>.save.bad / <kind>.save.bak copies it keeps for recovery, so the only
 * recoverable copy is not lost on reload — and drops a stored save the host no
 * longer has. Only called while this host runs or as it quits; the prune is
 * skipped when no host is playing (an import can land between quit and the
 * next begin). */
export function persistSaves() {
  const dir = savesDir && savesDir.contents.get(state.game);
  if (!dir || !dir.contents) return 0;
  const prefix = SAVE_PREFIX + state.game + '/';
  const present = new Set();
  let n = 0;
  let allWritten = true;
  for (const [name, inode] of dir.contents) {
    if (!isSaveName(name) || !inode.data) continue;
    present.add(name);
    const key = prefix + name;
    const text = b64(inode.data);
    if (storageGet(key) !== text && !storageSet(key, text)) allWritten = false;
    n++;
  }
  // If a write failed (storage full), keep what is stored rather than drop it.
  if (allWritten && state.playing) {
    for (const key of storageKeys(prefix)) {
      const name = key.slice(prefix.length);
      if (!isSaveName(name) || present.has(name)) continue;
      try {
        localStorage.removeItem(key);
      } catch (e) {
        storageProblem('a removed save could not be dropped', e);
      }
    }
  }
  return n;
}

// ---- host -----------------------------------------------------------------

async function startHost() {
  showError('');
  for (const hook of hooks.beforeStart) await hook();
  const savesRoot = buildSaves(state.game);
  const args = ['web-host-browser', '--root', '/repo', '--game', state.game, '--saves', '/saves'];
  if (state.seed) args.push('--seed', String(state.seed));
  if (state.dev) args.push('--dev');
  const fds = [
    new File(new Uint8Array()),
    ConsoleStdout.lineBuffered((line) => console.log('[host]', line)),
    ConsoleStdout.lineBuffered((line) => console.warn('[host]', line)),
    new PreopenDirectory('/repo', repoDir.contents),
    new PreopenDirectory('/saves', savesRoot.contents),
  ];
  savesDir = fds[4].dir;
  const wasi = new WASI(args, [], fds, { debug: false });
  const instance = await WebAssembly.instantiate(wasmModule, { wasi_snapshot_preview1: wasi.wasiImport });
  wasi.initialize(instance);
  ex = instance.exports;
  memory = ex.memory;
  timing = { reveal: ex.web_timing(0), delay: ex.web_timing(1), every: ex.web_timing(2), poll: ex.web_timing(3) };
  if (ex.web_start() !== 0) throw new Error(lastWasmError());
}

function present(shown) {
  const ptr = ex.web_draw(shown);
  const px = new Uint32Array(memory.buffer, ptr, W * H);
  const d = image.data;
  for (let i = 0, j = 0; i < px.length; i++, j += 4) {
    const p = px[i];
    d[j] = (p >>> 16) & 255;
    d[j + 1] = (p >>> 8) & 255;
    d[j + 2] = p & 255;
    d[j + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

function check(result) {
  if (result < 0) showError(lastWasmError());
  return result;
}

// runner::play's loop, one step per browser frame.
async function settle() {
  check(ex.web_refresh());
  const steps = check(ex.web_reveal());
  for (let shown = 1; shown <= steps; shown++) {
    present(shown);
    await sleep(timing.reveal);
  }
  present(0);
  state.frames++;
}

let generation = 0;

async function play() {
  const mine = ++generation;
  state.playing = true;
  startPanel.hidden = true;
  queue.length = 0;
  let repeat = null;
  let nextPoll = performance.now() + timing.poll;
  await settle();
  while (state.playing && mine === generation) {
    const now = performance.now();
    if (!(ex.web_wants_hold() && confirmHeld)) repeat = null;
    let changed = false;
    if (queue.length) {
      const intent = queue.shift();
      const holds = ex.web_wants_hold() === 1;
      const r = check(ex.web_apply(INTENTS.indexOf(intent)));
      if (r === 0) return quit();
      if (intent === 'confirm') repeat = holds ? now + timing.delay : null;
      changed = true;
    } else if (repeat !== null && now >= repeat && confirmHeld) {
      if (check(ex.web_apply(INTENTS.indexOf('confirm'))) === 0) return quit();
      repeat = now + timing.every;
      changed = true;
    } else if (state.dev && now >= nextPoll) {
      nextPoll = now + timing.poll;
      for (const hook of hooks.idle) await hook();
      changed = ex.web_poll() === 1;
    } else if (ex.web_wants_tick() === 1) {
      check(ex.web_tick());
      changed = true;
    }
    if (changed) {
      persistSaves();
      await settle();
    } else {
      await nextFrame();
    }
  }
}

function quit() {
  persistSaves();
  state.playing = false;
  state.quits++;
  startPanel.hidden = false;
  document.getElementById('play').focus();
}

export async function begin() {
  if (state.playing || state.loading) return;
  state.loading = true;
  if (playButton) {
    playButton.disabled = true;
    playButton.textContent = 'Loading…';
  }
  try {
    if (!repoDir || state.loadedGame !== state.game) {
      repoDir = (await loadRepo(state.game, {
        onProgress: (done, total) => {
          if (playButton) playButton.textContent = `Loading… ${done}/${total}`;
        },
      })).root;
      state.loadedGame = state.game;
    }
    await startHost();
    play().catch((e) => showError(String(e && e.stack || e)));
  } catch (e) {
    showError(String(e && e.message || e));
    startPanel.hidden = false;
  } finally {
    state.loading = false;
    if (playButton) {
      playButton.disabled = false;
      playButton.textContent = 'Play';
    }
  }
}

export function press(intent) {
  if (!state.playing) return;
  queue.push(intent);
}

// ---- input ----------------------------------------------------------------

// minifb key names used by the profile -> KeyboardEvent.code.
function keyCode(name) {
  const named = { Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight', Space: 'Space',
    Enter: 'Enter', Escape: 'Escape', LeftCtrl: 'ControlLeft', RightCtrl: 'ControlRight',
    LeftShift: 'ShiftLeft', RightShift: 'ShiftRight', LeftAlt: 'AltLeft', RightAlt: 'AltRight',
    Tab: 'Tab', Backspace: 'Backspace' };
  if (named[name]) return named[name];
  if (/^[A-Z]$/.test(name)) return 'Key' + name;
  if (/^[0-9]$/.test(name)) return 'Digit' + name;
  return name;
}

export function parseProfileKeys(text) {
  const keys = {};
  let inKeys = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '');
    if (/^keys:\s*$/.test(line)) { inKeys = true; continue; }
    if (inKeys && /^\S/.test(line)) inKeys = false;
    const m = inKeys && line.match(/^\s+([A-Za-z0-9]+):\s*([a-z_]+)\s*$/);
    if (m) keys[keyCode(m[1])] = m[2];
  }
  return keys;
}

async function setupKeys() {
  const text = new TextDecoder().decode(await fetchRepoFile('hosts/pc/profiles/miyoo-mini-plus.yaml'));
  const keys = parseProfileKeys(text);
  state.keys = keys;
  const confirmKeys = Object.keys(keys).filter((k) => keys[k] === 'confirm');
  document.getElementById('keys-hint').textContent =
    'Keys: arrows move, ' + confirmKeys.join('/') + ' = A. Touch: use the buttons.';
  window.addEventListener('keydown', (e) => {
    if (startPanel.hidden === false) return;
    const intent = keys[e.code];
    if (!intent) return;
    e.preventDefault();
    if (intent === 'confirm') {
      if (e.repeat) return; // held A repeats by runner.rs timing, not the OS's
      confirmHeld = true;
    }
    press(intent);
  });
  window.addEventListener('keyup', (e) => {
    if (keys[e.code] === 'confirm') confirmHeld = false;
  });
}

function setupPad() {
  for (const btn of document.querySelectorAll('#pad button[data-intent]')) {
    const intent = btn.dataset.intent;
    const up = () => {
      btn.classList.remove('down-now');
      if (intent === 'confirm') confirmHeld = false;
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      btn.classList.add('down-now');
      if (intent === 'confirm') confirmHeld = true;
      press(intent);
    });
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

async function main() {
  setupPad();
  try {
    const [bytes, manifest] = await Promise.all([
      fetch('/web-host-browser.wasm').then((r) => {
        if (!r.ok) throw new Error('web-host-browser.wasm: ' + r.status + ' (build it: hosts/web/scripts/build-browser.sh)');
        return r.arrayBuffer();
      }),
      loadManifest(state.game),
    ]);
    wasmModule = await WebAssembly.compile(bytes);
    for (const g of manifest.games) {
      const opt = document.createElement('option');
      opt.value = opt.textContent = g;
      gameSelect.appendChild(opt);
    }
    gameSelect.value = state.game;
    await setupKeys();
  } catch (e) {
    showError(String(e && e.message || e));
    return;
  }
  gameSelect.addEventListener('change', () => { state.game = gameSelect.value; });
  document.getElementById('play').addEventListener('click', () => begin());
  state.ready = true;
  if (params.get('autostart') === '1') begin();
}

main();

// ---- step 3: live reload and save transfer ---------------------------------

let nextScan = 0;
let marker = 0;
const SCAN_EVERY = 500;

/** Loads changed or new repository files into the running module's filesystem
 * and writes the host's reload marker, so Host::poll reloads with no Rust build. */
export async function scanForChanges() {
  const now = performance.now();
  if (now < nextScan || !repoDir) return 0;
  nextScan = now + SCAN_EVERY;
  try {
    return await scanOnce();
  } catch (e) {
    // A file can vanish between the manifest and its fetch (editors save by
    // rename). Skip this scan and try again on the next one; play goes on.
    console.warn('[harness] live reload scan skipped:', (e && e.message) || e);
    return 0;
  }
}

async function scanOnce() {
  const manifest = await loadManifest(state.game);
  const before = new Map(manifestFiles.map((f) => [f.path, f]));
  const changed = manifest.files.filter((f) => {
    const old = before.get(f.path);
    return !old || old.mtime !== f.mtime || old.size !== f.size;
  });
  if (!changed.length) return 0;
  for (const f of changed) putFile(repoDir, f.path, await fetchRepoFile(f.path, { fresh: true }));
  manifestFiles = manifest.files;
  marker++;
  putFile(repoDir, 'reload', new TextEncoder().encode(String(marker) + ' ' + changed.map((f) => f.path).join(' ')));
  state.reloads++;
  console.log('[harness] live reload:', changed.map((f) => f.path).join(', '));
  return changed.length;
}
hooks.idle.push(scanForChanges);

function download(name, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Saves leave as the device's own files: <kind>.save, same bytes. */
export function exportSaves() {
  // Only a running host owns the saves folder. After a quit, or after an
  // import on the start panel, the folder is the old host's copy, and writing
  // it back would overwrite what was imported.
  if (state.playing) persistSaves();
  const saves = storedSaves(state.game);
  for (const [name, bytes] of Object.entries(saves)) download(name, bytes);
  return Object.keys(saves);
}

/** A handheld's <kind>.save files come in as they are; the game starts again on them. */
export async function importSaves(files) {
  const names = [];
  const refused = [];
  for (const file of files) {
    if (!/^[a-z0-9_]+\.save$/.test(file.name)) continue;
    if (file.size > MAX_SAVE_BYTES) {
      refused.push(file.name);
      continue;
    }
    if (storeSave(state.game, file.name, new Uint8Array(await file.arrayBuffer()))) names.push(file.name);
    else refused.push(file.name);
  }
  if (refused.length) {
    state.storageWarning = 'not imported: ' + refused.join(', ');
    console.warn('[harness] ' + state.storageWarning);
  }
  if (names.length && state.playing) {
    state.playing = false;
    await sleep(50);
    await begin();
  }
  return names;
}

function setupTools() {
  const tools = document.getElementById('tools');
  tools.hidden = false;
  const live = document.createElement('label');
  live.innerHTML = '<input type="checkbox" id="live"> Live reload';
  const exp = document.createElement('button');
  exp.type = 'button';
  exp.id = 'export-saves';
  exp.textContent = 'Export saves';
  const imp = document.createElement('label');
  imp.innerHTML = 'Import saves <input type="file" id="import-saves" accept=".save" multiple hidden>';
  tools.append(live, exp, imp);
  const box = live.querySelector('input');
  box.checked = state.dev;
  box.addEventListener('change', () => {
    state.dev = box.checked;
    const u = new URL(location.href);
    if (state.dev) u.searchParams.set('dev', '1'); else u.searchParams.delete('dev');
    history.replaceState(null, '', u);
    // --dev is a start flag: start again so the host watches its marker.
    if (state.playing) { state.playing = false; setTimeout(() => begin(), 50); }
  });
  exp.addEventListener('click', () => exportSaves());
  imp.querySelector('input').addEventListener('change', (e) => importSaves([...e.target.files]));
}
setupTools();
window.__harnessTools = { exportSaves, importSaves, scanForChanges };
