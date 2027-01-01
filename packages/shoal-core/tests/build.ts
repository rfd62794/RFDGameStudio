// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// The package build must emit plain ES modules that Node can load, keep the classic public API, and match a golden subset.
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GOLDEN_PATH, recordRun } from './goldenRecipe';

const ROOT = resolve(__dirname, '..');
const DIST = join(ROOT, 'dist');
const CORE_KEYS = [
  'STEP', 'TIERS', 'TIER_NAMES', 'WORLD', 'TRAITS', 'TRAIT_IDS', 'SYNERGIES', 'SYNERGY_IDS', 'SPECIES', 'TIER_DEF',
  'BASE_GENOME', 'GENE_KEYS', 'hex', 'sizeOf', 'hash', 'createGame', 'snapshot',
];
const FORBIDDEN = [
  'document', 'window', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'navigator',
  'HTMLElement', 'HTMLCanvasElement', 'OffscreenCanvas', 'AudioContext', 'indexedDB', 'Path2D', 'ResizeObserver',
];

function walkJs(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkJs(full));
    else if (full.endsWith('.js')) out.push(full);
  }
  return out;
}

describe('Shoal core package build', () => {
  beforeAll(() => {
    execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'pipe' });
  }, 120000);

  it('emits one ES module per source file, with .js import specifiers and no leftover bare imports', () => {
    const files = walkJs(DIST).map((f) => f.slice(DIST.length + 1)).sort();
    expect(files).toContain('index.js');
    expect(files.length).toBeGreaterThanOrEqual(7);
    for (const file of walkJs(DIST)) {
      const code = readFileSync(file, 'utf8');
      expect(code).not.toMatch(/\brequire\(/);
      const specs = [...code.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const s of specs) expect(s.startsWith('./') && s.endsWith('.js'), file + ' import ' + s).toBe(true);
    }
  });

  it('built modules contain no DOM or browser-storage identifiers', () => {
    const code = walkJs(DIST).map((f) => readFileSync(f, 'utf8')).join('\n');
    const hits = FORBIDDEN.filter((word) => new RegExp('(^|[^A-Za-z0-9_$.])' + word + '(?![A-Za-z0-9_$])').test(code));
    expect(hits, 'browser globals found in the build').toEqual([]);
  });

  it('loads in Node, exports the classic API plus SHOAL_CORE_API, and steps a game', async () => {
    const mod = (await import(/* @vite-ignore */ pathToFileURL(join(DIST, 'index.js')).href)) as Record<string, unknown>;
    for (const k of CORE_KEYS) expect(mod[k], k).toBeDefined();
    expect(mod.SHOAL_CORE_API).toBe(1);
    const game = (mod.createGame as typeof import('../src/index').createGame)({ seed: 1 });
    game.step({});
    expect(game.tick).toBe(1);
  });

  it('replays the golden lifecycle runs (seed 42, all tiers) on the built modules', async () => {
    const mod = await import(/* @vite-ignore */ pathToFileURL(join(DIST, 'index.js')).href);
    const golden = JSON.parse(readFileSync(resolve(ROOT, GOLDEN_PATH), 'utf8')) as { runs: Array<ReturnType<typeof recordRun>> };
    for (const tier of ['pond', 'reef', 'ocean']) {
      const want = golden.runs.find((r) => r.script === 'lifecycle' && r.seed === 42 && r.tier === tier);
      const got = recordRun(mod, 'lifecycle', 42, tier);
      expect(got.trace, tier).toBe(want!.trace);
      expect(got.checkpoints, tier).toEqual(want!.checkpoints);
      expect(got.actions, tier).toEqual(want!.actions);
    }
  }, 120000);
});
