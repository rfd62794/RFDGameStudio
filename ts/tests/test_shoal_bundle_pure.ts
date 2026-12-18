// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- the headless bundle must run with no DOM.
// @vitest-environment node
//
// Builds vite.shoal-sim.config.ts, checks the code for browser globals, loads it in a plain
// node context (no window, no document), and records its size against a budget.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildShoalSimBundle, loadShoalSimBundle, type BuiltBundle } from './_shared/shoalSimBundle';

// Measured on the first S3D-1 build (see docs/demos/shoal/SIM_EXPORT.md). Raise only on purpose.
export const BUNDLE_BUDGET_BYTES = 64 * 1024;
export const BUNDLE_BUDGET_GZIP_BYTES = 20 * 1024;

const FORBIDDEN = [
  'document', 'window', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'navigator',
  'HTMLElement', 'HTMLCanvasElement', 'OffscreenCanvas', 'AudioContext', 'indexedDB', 'Path2D', 'ResizeObserver',
];

describe('Shoal headless bundle', () => {
  let built: BuiltBundle;
  beforeAll(async () => { built = await buildShoalSimBundle(); }, 120000);

  it('is one ES module file with no imports left over', () => {
    expect(built.code).not.toMatch(/^\s*import\s/m);
    expect(built.code).not.toMatch(/\brequire\(/);
    expect(built.code).toMatch(/export\s*\{/);
  });

  it('contains no DOM or browser-storage identifiers', () => {
    const hits = FORBIDDEN.filter((word) => new RegExp('(^|[^A-Za-z0-9_$.])' + word + '(?![A-Za-z0-9_$])').test(built.code));
    expect(hits, 'browser globals found in the bundle').toEqual([]);
  });

  it('loads and runs where window and document do not exist', async () => {
    const g = globalThis as Record<string, unknown>;
    expect(typeof g.window).toBe('undefined');
    expect(typeof g.document).toBe('undefined');
    const mod = await loadShoalSimBundle();
    expect(mod.SIM_API).toBe(1);
    const sim = mod.createShoalSimulation();
    const first = sim.initGame(5, { initialFish: 10, initialSharks: 2, initialAlgaeHubs: 2 });
    expect(first.fish.length).toBe(10);
    const next = sim.tickGame(0.05, null);
    expect(next.tick_count).toBe(1);
  });

  it('stays inside the size budget (records size and gzip size)', () => {
    console.log('shoal-sim bundle: ' + built.bytes + ' bytes, ' + built.gzipBytes + ' bytes gzip');
    expect(built.bytes).toBeLessThanOrEqual(BUNDLE_BUDGET_BYTES);
    expect(built.gzipBytes).toBeLessThanOrEqual(BUNDLE_BUDGET_GZIP_BYTES);
  });
});
