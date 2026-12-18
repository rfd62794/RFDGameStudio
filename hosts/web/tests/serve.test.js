#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Path-containment tests for scripts/serve.js. No browser needed.
//  - the containment function under the POSIX rules and the Windows rules
//    (path.win32), so drive letters and backslashes are checked on any OS;
//  - the running server, with raw request lines (no client-side normalising):
//    encoded and double-encoded dots and separators, backslashes, drive
//    letters, NUL, and a symlink that leaves the served folder.
//
//   node hosts/web/tests/serve.test.js

const assert = require('assert');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { createServer, contain, allowed, manifest, isRuntimeFile } = require('../scripts/serve.js');

const evil = [
  '../x', '..', 'a/../../x', 'a/..', './a', 'a/./b', 'a//b', '/a', '//a', 'a/',
  '..\\x', 'a\\..\\..\\x', '\\a', '\\\\host\\share\\x', 'a\\b',
  'C:/x', 'C:\\x', 'c:x', 'a/C:/x', 'a:b', 'D:', 'a/b:stream',
  'a\0b', 'a%00b', '%2e%2e/x', 'a/%2e%2e/x', 'a%2fb', 'a%5cb', '%252e%252e/x', 'a/%252e%252e/x',
  'a/..%5cx', 'dir./x', 'dir /x', 'a/b.', 'a/b ', 'a/con*', 'a/x?y', 'a/x"y', 'a/<x>', 'a|b', '',
];
const good = ['a', 'a/b', 'a/b/c.png', 'games/chimera_scrapyard/data.yaml', 'hosts/miyoo/sprites/title/backdrop.png'];

for (const [name, api, base] of [['posix', path.posix, '/srv/repo'], ['win32', path.win32, 'C:\\srv\\repo']]) {
  for (const rel of evil) assert.strictEqual(contain(base, rel, api), null, `${name}: should refuse ${JSON.stringify(rel)}`);
  for (const rel of good) {
    const got = contain(base, rel, api);
    assert(got && api.relative(base, got) === rel.split('/').join(api.sep), `${name}: should allow ${rel} (got ${got})`);
  }
}
// What `allowed` adds: only the served roots.
for (const rel of ['package.json', 'hosts/web/scripts/serve.js', 'hosts/core/Cargo.toml', '.git/config', 'games/UPPER/x', 'games/../hosts/core/Cargo.toml']) {
  assert.strictEqual(allowed(rel), null, 'allowed() should refuse ' + rel);
}
assert(allowed('games/chimera_scrapyard/data.yaml'), 'allowed() should serve a game file');
assert(allowed('hosts/pc/profiles/miyoo-mini-plus.yaml'), 'allowed() should serve the profile');

function raw(port, target) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1', () => sock.write(`GET ${target} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n`));
    let out = '';
    sock.on('data', (d) => (out += d));
    sock.on('end', () => resolve(out));
    sock.on('error', reject);
    sock.setTimeout(5000, () => { sock.destroy(); reject(new Error('timeout')); });
  });
}
const status = (res) => Number((res.match(/^HTTP\/1\.1 (\d+)/) || [])[1]);

async function main() {
  const server = createServer({ wasm: path.join(__dirname, '..', 'package.json') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const secret = 'SECRET-' + process.pid;
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'serve-test-'));
  fs.writeFileSync(path.join(outside, 'secret.txt'), secret);
  const link = path.join(__dirname, '..', 'page', '.test-link');
  try {
    const attacks = [
      '/files/../package.json', '/files/%2e%2e/package.json', '/files/%2e%2e%2fpackage.json', '/files/games/%2e%2e/%2e%2e/package.json',
      '/files/games/chimera_scrapyard/..%5c..%5cpackage.json', '/files/games%5cchimera_scrapyard%5cdata.yaml',
      '/files/%252e%252e/package.json', '/files/hosts/miyoo/screens/%252e%252e/%252e%252e/core/Cargo.toml',
      '/files/C:/Windows/win.ini', '/files/C%3a/Windows/win.ini', '/files/C:%5cWindows%5cwin.ini', '/files/%5c%5chost%5cshare%5cx',
      '/files/games/chimera_scrapyard/%00.png', '/files/games/chimera_scrapyard/data.yaml%00.png',
      '/page/..%5c..%5cpackage.json', '/page/%2e%2e/package.json', '/page/../package.json', '/page/..%2fpackage.json', '/page/C:/x',
      '/vendor/browser_wasi_shim/..%5c..%5cpackage.json', '/vendor/browser_wasi_shim/%2e%2e/%2e%2e/package.json', '/vendor/browser_wasi_shim/..%2f..%2fpackage.json',
      '/files/%', '/files/%zz', '/page/%E0%A4%A',
    ];
    for (const target of attacks) {
      const res = await raw(port, target);
      const code = status(res);
      assert([400, 403, 404].includes(code), `${target} -> ${code}`);
      assert(!res.includes('rfdstudio-web-harness') && !res.includes('"scripts"') && !res.includes('[package]'), `${target} leaked a file`);
    }
    // A symlink inside a served folder must not lead out of it.
    fs.symlinkSync(outside, link);
    const viaLink = await raw(port, '/page/.test-link/secret.txt');
    assert(!viaLink.includes(secret), 'a symlink led out of the served folder');
    // The ordinary requests still work.
    assert.strictEqual(status(await raw(port, '/')), 200);
    assert.strictEqual(status(await raw(port, '/page/harness.js')), 200);
    assert.strictEqual(status(await raw(port, '/files/games/chimera_scrapyard/data.yaml')), 200);
    assert.strictEqual(status(await raw(port, '/files/manifest.json')), 200);
  } finally {
    fs.rmSync(link, { force: true });
    fs.rmSync(outside, { recursive: true, force: true });
    server.close();
  }
  // Runtime manifest excludes docs/README.md, Python sources/caches, and dotfiles.
  assert.strictEqual(isRuntimeFile('hosts/miyoo/sprites/README.md'), false);
  assert.strictEqual(isRuntimeFile('hosts/miyoo/sprites/docs/notes.txt'), false);
  assert.strictEqual(isRuntimeFile('engine/__init__.py'), false);
  assert.strictEqual(isRuntimeFile('engine/__pycache__/resolver.cpython-312.pyc'), false);
  assert.strictEqual(isRuntimeFile('hosts/miyoo/sprites/.DS_Store'), false);
  assert.strictEqual(isRuntimeFile('games/chimera_scrapyard/VERSION'), true);
  assert.strictEqual(isRuntimeFile('hosts/miyoo/sprites/layout.json'), true);
  const repoRoot = path.resolve(__dirname, '..', '..', '..');
  const m = manifest('chimera_scrapyard');
  assert(m.files.length > 0, 'manifest should list runtime files');
  for (const f of m.files) {
    assert(isRuntimeFile(f.path), `non-runtime file leaked into manifest: ${f.path}`);
    assert(!f.path.toLowerCase().endsWith('.md'), `markdown file in manifest: ${f.path}`);
    assert(fs.existsSync(path.join(repoRoot, f.path)), `manifest entry missing on disk: ${f.path}`);
  }
  console.log(`serve check: ${evil.length * 2} refused paths x2 rules, ${good.length * 2} allowed paths, server attacks refused, symlink escape refused`);
}

main().catch((e) => { console.error(e && e.message || e); process.exitCode = 1; });
