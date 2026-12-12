#!/usr/bin/env node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Step-1 proof for ADR-035: run chimera_scrapyard with one seed and script on
// the Linux PC host and on the WASI build, then compare decoded RGB pixels.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const { runWasi } = require('./run-wasi');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(left, up, upperLeft) {
  const estimate = left + up - upperLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceUp = Math.abs(estimate - up);
  const distanceUpperLeft = Math.abs(estimate - upperLeft);
  if (distanceLeft <= distanceUp && distanceLeft <= distanceUpperLeft) return left;
  return distanceUp <= distanceUpperLeft ? up : upperLeft;
}

function decodeRgbPng(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`${file}: not a PNG`);
  }
  let at = 8;
  let header = null;
  const idat = [];
  while (at + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('ascii', at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (at + 12 + length > bytes.length) throw new Error(`${file}: truncated ${type}`);
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        compression: data[10],
        filter: data[11],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    at += 12 + length;
  }
  if (!header) throw new Error(`${file}: no IHDR`);
  const { width, height, bitDepth, colorType, compression, filter, interlace } = header;
  if (bitDepth !== 8 || colorType !== 2 || compression !== 0 || filter !== 0 || interlace !== 0) {
    throw new Error(`${file}: expected non-interlaced 8-bit RGB PNG, got depth ${bitDepth}, type ${colorType}, interlace ${interlace}`);
  }
  const bytesPerPixel = 3;
  const stride = width * bytesPerPixel;
  const packed = zlib.inflateSync(Buffer.concat(idat));
  const expected = height * (1 + stride);
  if (packed.length !== expected) {
    throw new Error(`${file}: inflated ${packed.length} bytes, expected ${expected}`);
  }
  const rgb = Buffer.alloc(width * height * bytesPerPixel);
  let sourceAt = 0;
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const kind = packed[sourceAt];
    const row = packed.subarray(sourceAt + 1, sourceAt + 1 + stride);
    const current = Buffer.alloc(stride);
    sourceAt += 1 + stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= bytesPerPixel ? current[x - bytesPerPixel] : 0;
      const up = previous[x];
      const upperLeft = x >= bytesPerPixel ? previous[x - bytesPerPixel] : 0;
      let value;
      if (kind === 0) value = row[x];
      else if (kind === 1) value = row[x] + left;
      else if (kind === 2) value = row[x] + up;
      else if (kind === 3) value = row[x] + Math.floor((left + up) / 2);
      else if (kind === 4) value = row[x] + paeth(left, up, upperLeft);
      else throw new Error(`${file}: unknown row filter ${kind} on row ${y}`);
      current[x] = value & 0xff;
    }
    current.copy(rgb, y * stride);
    previous = current;
  }
  return { width, height, rgb };
}

function pngs(dir) {
  return fs.readdirSync(dir).filter((name) => name.endsWith('.png')).sort();
}

function compareFrameDirs(pcDir, webDir) {
  const pcNames = pngs(pcDir);
  const webNames = pngs(webDir);
  if (JSON.stringify(pcNames) !== JSON.stringify(webNames)) {
    throw new Error(`frame names differ: pc=${pcNames.join(',')} web=${webNames.join(',')}`);
  }
  if (pcNames.length === 0) throw new Error('no frames were written');
  const changed = [];
  for (const name of pcNames) {
    const pc = decodeRgbPng(path.join(pcDir, name));
    const web = decodeRgbPng(path.join(webDir, name));
    if (pc.width !== web.width || pc.height !== web.height) {
      changed.push(`${name}: size ${pc.width}x${pc.height} vs ${web.width}x${web.height}`);
      continue;
    }
    if (!pc.rgb.equals(web.rgb)) {
      const stride = pc.width * 3;
      let at = 0;
      while (at < pc.rgb.length && pc.rgb[at] === web.rgb[at]
        && pc.rgb[at + 1] === web.rgb[at + 1] && pc.rgb[at + 2] === web.rgb[at + 2]) {
        at += 3;
      }
      const pixel = at / 3;
      changed.push(`${name}: first differing pixel ${pixel % pc.width},${Math.floor(pixel / pc.width)}`);
    }
  }
  if (changed.length) {
    throw new Error(`pixels differ in ${changed.length} frame(s): ${changed.join('; ')}`);
  }
  return pcNames;
}

function runNative(binary, args) {
  const run = spawnSync(binary, args, { encoding: 'utf8' });
  if (run.error) throw run.error;
  if (run.status !== 0) {
    throw new Error(`${binary} exited ${run.status}\nstdout:\n${run.stdout}\nstderr:\n${run.stderr}`);
  }
  return run;
}

async function main() {
  const seed = process.argv[2] || '7';
  const script = process.argv[3] || 'confirm,confirm';
  const pcHost = process.env.PC_HOST || '/opt/rfd-web/pc-host';
  const wasm = process.env.WEB_WASM || '/opt/rfd-web/web-host.wasm';
  const out = process.env.PROOF_OUT || '/work/proof';
  const pcDir = path.join(out, 'pc');
  const webDir = path.join(out, 'web');
  fs.rmSync(pcDir, { recursive: true, force: true });
  fs.rmSync(webDir, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  const shared = [
    '--root', '/repo',
    '--game', 'chimera_scrapyard',
    '--headless',
    '--seed', seed,
    '--script', script,
  ];
  const pcRun = runNative(pcHost, [...shared, '--frames', pcDir]);
  process.stdout.write(pcRun.stdout);
  process.stderr.write(pcRun.stderr);

  const code = await runWasi(wasm, [...shared, '--frames', webDir]);
  if (code !== 0) throw new Error(`WASI host exited ${code}`);

  const names = compareFrameDirs(pcDir, webDir);
  console.log(`web proof: ${names.length} frames pixel-identical for seed ${seed}, script ${script}`);
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exitCode = 1;
});
