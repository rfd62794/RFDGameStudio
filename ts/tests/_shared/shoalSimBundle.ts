// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- builds and loads the headless Shoal bundle for tests.
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import type { HeadlessFactory } from './shoalGolden';

const TS_ROOT = resolve(__dirname, '..', '..');

export interface BuiltBundle {
  file: string;
  code: string;
  bytes: number;
  gzipBytes: number;
}

let cached: Promise<BuiltBundle> | null = null;

/** Build vite.shoal-sim.config.ts into a fresh temp folder (memoised per test file). */
export function buildShoalSimBundle(): Promise<BuiltBundle> {
  if (!cached) {
    cached = (async () => {
      const outDir = mkdtempSync(join(tmpdir(), 'shoal-sim-'));
      await build({
        configFile: join(TS_ROOT, 'vite.shoal-sim.config.ts'),
        build: { outDir, emptyOutDir: true },
      });
      const file = join(outDir, 'shoal-sim.js');
      const code = readFileSync(file, 'utf8');
      return { file, code, bytes: statSync(file).size, gzipBytes: gzipSync(code).length };
    })();
  }
  return cached;
}

export interface BundleModule {
  SIM_API: number;
  createShoalSimulation: HeadlessFactory;
}

export async function loadShoalSimBundle(): Promise<BundleModule> {
  const built = await buildShoalSimBundle();
  return (await import(/* @vite-ignore */ pathToFileURL(built.file).href)) as BundleModule;
}
