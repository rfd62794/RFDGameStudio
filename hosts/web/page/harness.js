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
const params = new URLSearchParams(location.search);

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
const image = ctx.createImageData(W, H);
const startPanel = document.getElementById('start');
const gameSelect = document.getElementById('game');
const errorBox = document.getElementById('error');

export const state = {
  ready: false,
  playing: false,
  frames: 0,
  game: params.get('game') || 'chimera_scrapyard',
  seed: params.get('seed'),
  dev: false,
  quits: 0,
  lastError: '',
};
window.__harness = state;

let wasmModule = null;
let ex = null;
let memory = null;
let repoDir = null;
let savesDir = null;
let manifestFiles = [];
let knownSaves = new Set(); // save names the running host's folder has held
const SAVE_FAILED = 'Saves could not be stored in this browser (storage full or blocked).';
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

export async function fetchRepoFile(relPath) {
  const res = await fetch('/files/' + relPath, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${relPath}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function loadManifest(game) {
  const res = await fetch('/files/manifest.json?game=' + encodeURIComponent(game), { cache: 'no-store' });
  if (!res.ok) throw new Error('manifest: ' + res.status);
  return res.json();
}

async function loadRepo(game) {
  const manifest = await loadManifest(game);
  manifestFiles = manifest.files;
  const root = new Directory(new Map());
  const queueFiles = [...manifest.files];
  const workers = Array.from({ length: 8 }, async () => {
    while (queueFiles.length) {
      const f = queueFiles.shift();
      putFile(root, f.path, await fetchRepoFile(f.path));
    }
  });
  await Promise.all(workers);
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

export function storedSaves(game) {
  const out = {};
  const prefix = SAVE_PREFIX + game + '/';
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key.startsWith(prefix)) continue;
    const name = key.slice(prefix.length);
    try {
      out[name] = unb64(localStorage.getItem(key));
    } catch {
      // Left in storage: the player may still recover it.
      showError('A stored save could not be read and was skipped: ' + name);
    }
  }
  return out;
}

export function storeSave(game, name, bytes) {
  try {
    localStorage.setItem(SAVE_PREFIX + game + '/' + name, b64(bytes));
    return true;
  } catch {
    showError(SAVE_FAILED);
    return false;
  }
}

function buildSaves(game) {
  const root = new Directory(new Map());
  const dir = dirAt(root, [game]);
  for (const [name, bytes] of Object.entries(storedSaves(game))) dir.contents.set(name, new File(bytes));
  return root;
}

/** A save, or a damaged one the host set aside (`<kind>.save.bad`). */
const isSave = (name) => /\.save(\.bad)?$/.test(name);

/** Copies /saves/<game>/ saves written by the host into localStorage, and
 * drops the ones the host deleted. A refused write is shown, never thrown. */
export function persistSaves() {
  const dir = savesDir && savesDir.contents.get(state.game);
  if (!dir || !dir.contents) return 0;
  const prefix = SAVE_PREFIX + state.game + '/';
  let n = 0;
  const unstored = new Set();
  for (const [name, inode] of dir.contents) {
    if (!isSave(name) || !inode.data) continue;
    knownSaves.add(name);
    const text = b64(inode.data);
    try {
      if (localStorage.getItem(prefix + name) !== text) localStorage.setItem(prefix + name, text);
      n++;
    } catch {
      unstored.add(name);
    }
  }
  // After the writes: a damaged save keeps its stored copy until .bad is in.
  for (const name of knownSaves) {
    if (dir.contents.has(name) || unstored.has(name + '.bad')) continue;
    localStorage.removeItem(prefix + name);
    knownSaves.delete(name);
  }
  if (unstored.size) showError(SAVE_FAILED);
  else if (state.lastError === SAVE_FAILED) showError('');
  return n;
}

// ---- host -----------------------------------------------------------------

async function startHost() {
  showError('');
  for (const hook of hooks.beforeStart) await hook();
  const savesRoot = buildSaves(state.game);
  const loaded = savesRoot.contents.get(state.game).contents;
  knownSaves = new Set(loaded.keys());
  state.restored = Object.fromEntries([...loaded].map(([name, f]) => [name, b64(f.data)]));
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

async function play() {
  state.playing = true;
  startPanel.hidden = true;
  queue.length = 0;
  let repeat = null;
  let nextPoll = performance.now() + timing.poll;
  await settle();
  while (state.playing) {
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
  if (state.playing) return;
  try {
    if (!repoDir || state.loadedGame !== state.game) {
      repoDir = (await loadRepo(state.game)).root;
      state.loadedGame = state.game;
    }
    await startHost();
    play().catch((e) => showError(String(e && e.stack || e)));
  } catch (e) {
    showError(String(e && e.message || e));
    startPanel.hidden = false;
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
