// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core crossing (C1) -- the headless core bundle must run with no DOM, keep the classic core's public API, and match the kit source.
// @vitest-environment node
//
// Builds vite.shoal-core.config.ts, checks the code for browser globals, loads it in a plain node context (no window, no document), checks
// the export names against the classic core's CORE keys, replays a golden subset against the BUILT bundle, and records its size.
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { GOLDEN_PATH_FROM_TS, recordRun } from './_shared/shoalCoreGolden';

// Measured on the first C1 build (spec section 7 defaults: 64 KiB and 20 KiB gzip). Raise only on purpose.
export const BUNDLE_BUDGET_BYTES = 64 * 1024;
export const BUNDLE_BUDGET_GZIP_BYTES = 20 * 1024;

const FORBIDDEN = [
  'document', 'window', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'navigator',
  'HTMLElement', 'HTMLCanvasElement', 'OffscreenCanvas', 'AudioContext', 'indexedDB', 'Path2D', 'ResizeObserver',
];
// the classic core's public API (ElderIchor spec section 7): the bundle's exports must be a superset of it
const CORE_KEYS = [
  'STEP', 'TIERS', 'TIER_NAMES', 'WORLD', 'TRAITS', 'TRAIT_IDS', 'SYNERGIES', 'SYNERGY_IDS', 'SPECIES', 'TIER_DEF',
  'BASE_GENOME', 'GENE_KEYS', 'hex', 'sizeOf', 'hash', 'createGame', 'snapshot',
];

describe('Shoal core headless bundle', () => {
  let code = '', file = '', bytes = 0, gz = 0;
  beforeAll(async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'shoal-core-'));
    await build({ configFile: resolve(__dirname, '..', 'vite.shoal-core.config.ts'), build: { outDir, emptyOutDir: true } });
    file = join(outDir, 'shoal-core.js'); code = readFileSync(file, 'utf8'); bytes = statSync(file).size; gz = gzipSync(code).length;
  }, 120000);

  it('is one ES module file with no imports left over', () => {
    expect(code).not.toMatch(/^\s*import\s/m);
    expect(code).not.toMatch(/\brequire\(/);
    expect(code).toMatch(/export\s*\{/);
  });

  it('contains no DOM or browser-storage identifiers', () => {
    const hits = FORBIDDEN.filter((word) => new RegExp('(^|[^A-Za-z0-9_$.])' + word + '(?![A-Za-z0-9_$])').test(code));
    expect(hits, 'browser globals found in the bundle').toEqual([]);
  });

  it('exports a superset of the classic core API plus SHOAL_CORE_API, and runs where window and document do not exist', async () => {
    const g = globalThis as Record<string, unknown>;
    expect(typeof g.window).toBe('undefined');
    expect(typeof g.document).toBe('undefined');
    const mod = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Record<string, unknown>;
    for (const k of CORE_KEYS) expect(mod[k], k).toBeDefined();
    expect(mod.SHOAL_CORE_API).toBe(1);
    const game = (mod.createGame as typeof import('../src/engine/kit/shoalCore').createGame)({ seed: 1 });
    game.step({});
    expect(game.tick).toBe(1);
  });

  it('replays the golden lifecycle runs (seed 42, all tiers) on the BUILT bundle', async () => {
    const mod = await import(/* @vite-ignore */ pathToFileURL(file).href);
    const golden = JSON.parse(readFileSync(resolve(__dirname, '..', GOLDEN_PATH_FROM_TS), 'utf8')) as { runs: Array<ReturnType<typeof recordRun>> };
    for (const tier of ['pond', 'reef', 'ocean']) {
      const want = golden.runs.find((r) => r.script === 'lifecycle' && r.seed === 42 && r.tier === tier);
      const got = recordRun(mod, 'lifecycle', 42, tier);
      expect(got.trace, tier).toBe(want!.trace);
      expect(got.checkpoints, tier).toEqual(want!.checkpoints);
      expect(got.actions, tier).toEqual(want!.actions);
    }
  }, 120000);

  it('stays inside the size budget (records size and gzip size)', () => {
    console.log('shoal-core bundle: ' + bytes + ' bytes, ' + gz + ' bytes gzip');
    expect(bytes).toBeLessThanOrEqual(BUNDLE_BUDGET_BYTES);
    expect(gz).toBeLessThanOrEqual(BUNDLE_BUDGET_GZIP_BYTES);
  });
});
