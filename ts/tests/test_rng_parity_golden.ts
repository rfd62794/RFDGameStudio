// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildGolden, serializeGolden, GOLDEN_PATH_FROM_ROOT, RefRng } from './helpers/rngParityGolden';
import { mulberry32 } from '../src/engine/shared/seededRandom';
import { fnv1aHash } from '../src/engine/paperDoll/techniqueUtils';

const ROOT = resolve(__dirname, '..', '..');
const committed = readFileSync(resolve(ROOT, GOLDEN_PATH_FROM_ROOT), 'utf8');

describe('rng parity golden (TS side of the Lua parity gate)', () => {
  it('committed fixture equals a fresh TypeScript generation byte for byte', () => {
    expect(committed).toBe(serializeGolden());
  });

  it('u32 streams are the canonical mulberry32 output', () => {
    for (const s of buildGolden().streams) {
      const g = mulberry32(s.seed);
      for (const u of s.u32) expect(u).toBe(g() * 4294967296);
    }
  });

  it('string seeds go through FNV-1a then mulberry32', () => {
    for (const s of buildGolden().string_streams) {
      expect(s.seed_u32).toBe(fnv1aHash(s.seed));
      const g = mulberry32(fnv1aHash(s.seed));
      for (const u of s.u32) expect(u).toBe(g() * 4294967296);
    }
  });

  it('RefRng state model matches the mulberry32 counter', () => {
    const r = new RefRng(42);
    for (let i = 0; i < 3; i++) r.next();
    expect(r.state()).toBe(((42 + 3 * 0x6d2b79f5) % 4294967296));
  });
});
