#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Runs the step-1 WASI build with the repository and scratch folders preopened.
// The module remains a plain WASI preview1 binary; this file only supplies the
// host filesystem doors Node's WASI implementation requires.

const fs = require('fs');
const path = require('path');
const { WASI } = require('wasi');

async function runWasi(wasmPath, args, options = {}) {
  const preopens = options.preopens || { '/repo': '/repo', '/work': '/work' };
  const wasi = new WASI({
    version: 'preview1',
    args: [path.basename(wasmPath), ...args],
    env: {},
    preopens,
    returnOnExit: true,
  });
  const wasm = await WebAssembly.compile(fs.readFileSync(wasmPath));
  const instance = await WebAssembly.instantiate(wasm, {
    wasi_snapshot_preview1: wasi.wasiImport,
  });
  return wasi.start(instance);
}

async function main() {
  const [wasmPath, ...args] = process.argv.slice(2);
  if (!wasmPath) {
    console.error('usage: node run-wasi.js <module.wasm> [host args...]');
    process.exitCode = 2;
    return;
  }
  process.exitCode = await runWasi(wasmPath, args);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error && error.stack ? error.stack : String(error));
    process.exitCode = 1;
  });
}

module.exports = { runWasi };
