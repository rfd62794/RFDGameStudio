#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Local server for the web harness page (ADR-035 step 2). It listens on
// 127.0.0.1 only and serves the page, the browser WASI module, the WASI shim and
// the repository's own game, screen and sprite files, read in place (no copies).
//
//   node hosts/web/scripts/serve.js [--port 8765] [--wasm hosts/web/out/web-host-browser.wasm] [--root DIR]
//
// Step 3: the manifest carries each file's size and mtime, so a page in live
// reload mode (?dev=1) sees an edit to game data, rules, screen scripts or
// sprites and loads just that file, with no Rust build. --root serves another
// checkout or a copy (the tests use one).

const fs = require('fs');
const http = require('http');
const path = require('path');

const WEB = path.resolve(__dirname, '..');
const REPO_DEFAULT = path.resolve(WEB, '..', '..');
let REPO = REPO_DEFAULT;
// What the host reads at run time, from the repository root. The game folder
// itself is added per request; nothing else in the repository is served.
const SHARED_ROOTS = ['engine', 'hosts/miyoo/screens', 'hosts/miyoo/sprites', 'hosts/pc/profiles'];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
};

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

/** Games the device screens can show: one screen script per game. */
function games() {
  const dir = path.join(REPO, 'hosts/miyoo/screens');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.lua'))
    .map((f) => f.slice(0, -4))
    .filter((g) => fs.existsSync(path.join(REPO, 'games', g)))
    .sort();
}

const SKIP_DIRS = new Set(['__pycache__', 'docs']);
const SKIP_EXTS = new Set(['.md', '.py', '.pyc', '.pyo']);

/** Excludes non-runtime docs, Python caches/sources, and hidden files from the manifest. */
function isRuntimeFile(relPath) {
  const parts = relPath.split('/');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part || part.startsWith('.')) return false;
    if (i < parts.length - 1 && SKIP_DIRS.has(part.toLowerCase())) return false;
  }
  const ext = path.extname(parts[parts.length - 1]).toLowerCase();
  return !SKIP_EXTS.has(ext);
}

function walk(rel, out) {
  const abs = path.join(REPO, rel);
  if (!fs.existsSync(abs)) return;
  const stat = fs.statSync(abs);
  const posix = rel.split(path.sep).join('/');
  if (stat.isFile()) {
    if (isRuntimeFile(posix)) {
      out.push({ path: posix, size: stat.size, mtime: Math.floor(stat.mtimeMs) });
    }
    return;
  }
  for (const name of fs.readdirSync(abs).sort()) {
    if (name.startsWith('.') || SKIP_DIRS.has(name.toLowerCase())) continue;
    walk(path.join(rel, name), out);
  }
}

function manifest(game) {
  const files = [];
  for (const root of [...SHARED_ROOTS, path.join('games', game)]) walk(root, files);
  return { game, games: games(), files };
}

/**
 * Resolves `rel` (already URL-decoded, "/"-separated) under `base`, or returns
 * null. Refuses anything that is not plain relative path segments: backslashes
 * (a separator on Windows), drive letters and other colons, NUL, a "." or ".."
 * or empty segment, names Windows would trim ("dir." or "dir "), and any
 * percent escape left after the one decode (a double-encoded separator). It then
 * resolves and checks containment with the path API's own `relative`, which
 * knows drive letters and case rules on Windows; `api` is injectable so the
 * tests run the Windows rules on any OS.
 */
function contain(base, rel, api = path) {
  if (typeof rel !== 'string' || rel === '' || rel.length > 1024) return null;
  if (/[\\\0:*?"<>|]|%/.test(rel)) return null;
  const parts = rel.split('/');
  for (const part of parts) {
    if (part === '' || part === '.' || part === '..') return null;
    if (/[. ]$/.test(part)) return null;
  }
  const root = api.resolve(base);
  const full = api.resolve(root, ...parts);
  const back = api.relative(root, full);
  if (back === '' || back.startsWith('..') || api.isAbsolute(back)) return null;
  return full;
}

/** Same, and a symlink inside `base` may not lead out of it. */
function containReal(base, rel) {
  const full = contain(base, rel);
  if (!full) return null;
  try {
    const real = fs.realpathSync(full);
    const root = fs.realpathSync(base);
    const back = path.relative(root, real);
    if (back.startsWith('..') || path.isAbsolute(back)) return null;
  } catch {
    // Missing files are answered 404 by the reader.
  }
  return full;
}

/** A repository path the page may read: under a served root, no escape. */
function allowed(rel) {
  const full = containReal(REPO, rel);
  if (!full) return null;
  const clean = rel;
  const ok = SHARED_ROOTS.some((r) => clean.startsWith(r + '/')) || /^games\/[a-z0-9_]+\//.test(clean);
  return ok ? full : null;
}

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function file(res, abs) {
  fs.readFile(abs, (err, data) => {
    if (err) return send(res, 404, 'not found');
    send(res, 200, data, TYPES[path.extname(abs)] || 'application/octet-stream');
  });
}

function createServer(options = {}) {
  if (options.root) REPO = path.resolve(options.root);
  const wasm = path.resolve(options.wasm || path.join(WEB, 'out', 'web-host-browser.wasm'));
  const shim = path.join(WEB, 'node_modules', '@bjorn3', 'browser_wasi_shim', 'dist');
  return http.createServer((req, res) => {
    let url;
    let p;
    try {
      url = new URL(req.url, 'http://127.0.0.1');
      p = decodeURIComponent(url.pathname);
    } catch {
      return send(res, 400, 'bad request');
    }
    if (p === '/' || p === '/index.html') return file(res, path.join(WEB, 'page', 'index.html'));
    if (p.startsWith('/page/')) {
      const abs = containReal(path.join(WEB, 'page'), p.slice('/page/'.length));
      if (!abs) return send(res, 403, 'not served');
      return file(res, abs);
    }
    if (p.startsWith('/vendor/browser_wasi_shim/')) {
      const abs = containReal(shim, p.slice('/vendor/browser_wasi_shim/'.length));
      if (!abs) return send(res, 403, 'not served');
      return file(res, abs);
    }
    if (p === '/web-host-browser.wasm') return file(res, wasm);
    if (p === '/files/manifest.json') {
      const game = url.searchParams.get('game') || 'chimera_scrapyard';
      if (!games().includes(game)) return send(res, 404, 'no such game');
      return send(res, 200, JSON.stringify(manifest(game)), TYPES['.json']);
    }
    if (p.startsWith('/files/')) {
      const abs = allowed(p.slice('/files/'.length));
      if (!abs) return send(res, 403, 'not served');
      return file(res, abs);
    }
    send(res, 404, 'not found');
  });
}

if (require.main === module) {
  const port = Number(arg('--port', '8765'));
  const server = createServer({ wasm: arg('--wasm'), root: arg('--root') });
  server.listen(port, '127.0.0.1', () => {
    console.log(`web harness: http://127.0.0.1:${server.address().port}/`);
  });
}

module.exports = { createServer, manifest, games, SHARED_ROOTS, contain, allowed, isRuntimeFile };
