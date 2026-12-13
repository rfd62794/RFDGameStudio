// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// TypeScript reference for the Lua Framework.rng parity gate (RNG Option 2).
// Every value here comes from the canonical TS generators; the Lua port in
// engine/framework/rng.lua must reproduce them bit for bit.
import { mulberry32, hashStringToSeed } from '../../src/engine/shared/seededRandom';
import { fnv1aHash } from '../../src/engine/paperDoll/techniqueUtils';

const TWO32 = 4294967296;
const GOLDEN = 0x6d2b79f5;

/** Framework.rng semantics driven by the TS mulberry32. */
export class RefRng {
  readonly seedU32: number;
  private draws = 0;
  private readonly gen: () => number;
  constructor(seed: number | string) {
    this.seedU32 = typeof seed === 'string' ? fnv1aHash(seed) : seed >>> 0;
    this.gen = mulberry32(typeof seed === 'string' ? this.seedU32 : seed);
  }
  next(): number { this.draws++; return this.gen(); }
  nextU32(): number { return this.next() * TWO32; }
  int(lo: number, hi: number): number { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: T[]): T | null { return list.length === 0 ? null : list[this.int(1, list.length) - 1]; }
  shuffle<T>(list: T[]): T[] {
    for (let i = list.length; i >= 2; i--) {
      const j = this.int(1, i);
      const tmp = list[i - 1]; list[i - 1] = list[j - 1]; list[j - 1] = tmp;
    }
    return list;
  }
  /** The Lua state {s = n} after the draws so far. */
  state(): number { return (this.seedU32 + this.draws * GOLDEN) % TWO32; }
}

export const NUMBER_SEEDS = [0, 1, 42, 7, 9, 12345, 123456789, 2147483647, 2147483648, 4294967295, 4294967296, -1, -7.5, 0.5, 1e12, 0xdeadbeef];
export const STRING_INPUTS = ['', 'a', 'foobar', 'dragon', 'seed:42', 'shoal:2026-12-12', 'Élder Ichor', 'naïve café', '\u{1F409} dragon', '日本語'];

export function buildGolden() {
  const streams = NUMBER_SEEDS.map((seed) => { const r = new RefRng(seed); return { seed, u32: Array.from({ length: 24 }, () => r.nextU32()) }; });
  const string_streams = STRING_INPUTS.map((seed) => { const r = new RefRng(seed); return { seed, seed_u32: r.seedU32, u32: Array.from({ length: 12 }, () => r.nextU32()) }; });
  const fnv1a = STRING_INPUTS.map((input) => ({ input, hash: fnv1aHash(input) }));
  const hash_string_to_seed = STRING_INPUTS.map((input) => ({ input, hash: hashStringToSeed(input) }));
  const int = [
    { seed: 42, lo: 1, hi: 6, n: 30 },
    { seed: 9, lo: 1, hi: 6, n: 30 },
    { seed: 2026, lo: 0, hi: 999999, n: 20 },
    { seed: 4294967295, lo: -5, hi: 5, n: 20 },
    { seed: 1, lo: 1, hi: 2147483647, n: 10 },
    { seed: 3, lo: 10, hi: 10, n: 5 },
  ].map((c) => { const r = new RefRng(c.seed); return { ...c, values: Array.from({ length: c.n }, () => r.int(c.lo, c.hi)) }; });
  const chance = [{ seed: 7, p: 0.3, n: 30 }, { seed: 42, p: 0.5, n: 30 }, { seed: 0, p: 0.9, n: 30 }]
    .map((c) => { const r = new RefRng(c.seed); return { ...c, values: Array.from({ length: c.n }, () => r.chance(c.p)) }; });
  const pick = [{ seed: 9, list: ['a', 'b', 'c'], n: 12 }, { seed: 42, list: [10, 20, 30, 40, 50, 60, 70], n: 12 }, { seed: 1, list: [] as unknown[], n: 1 }]
    .map((c) => { const r = new RefRng(c.seed); return { ...c, values: Array.from({ length: c.n }, () => r.pick(c.list as unknown[])) }; });
  const shuffle = [{ seed: 9, list: [1, 2, 3, 4, 5] }, { seed: 42, list: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }, { seed: 'dragon', list: ['a', 'b', 'c', 'd', 'e', 'f'] }, { seed: 5, list: [1] }]
    .map((c) => { const r = new RefRng(c.seed); return { ...c, result: r.shuffle([...c.list] as unknown[]) }; });
  // Mixed call order on one stream: each call type advances the same state.
  const mr = new RefRng(31337);
  const mixed = { seed: 31337, ops: [] as { op: string; value: unknown }[], state: 0 };
  for (let i = 0; i < 8; i++) {
    mixed.ops.push({ op: 'u32', value: mr.nextU32() });
    mixed.ops.push({ op: 'int1_100', value: mr.int(1, 100) });
    mixed.ops.push({ op: 'chance0.25', value: mr.chance(0.25) });
    mixed.ops.push({ op: 'pick_abcd', value: mr.pick(['a', 'b', 'c', 'd']) });
  }
  mixed.state = mr.state();
  const determinism = [2147483647, 42, 'dragon'].map((seed) => {
    const r = new RefRng(seed); let fold = 0;
    for (let i = 0; i < 1000; i++) fold = (fold * 31 + r.nextU32()) % TWO32;
    return { seed, draws: 1000, fold, state: r.state() };
  });
  return {
    _about: 'Generated from TypeScript (authoritative) by ts/tools/gen-rng-parity-golden.ts; do not hand-edit. Checked fresh by ts/tests/test_rng_parity_golden.ts and replayed on Lua 5.3/5.4/fengari by tests/test_rng_parity.py against engine/framework/rng.lua. u32 = mulberry32() * 2^32.',
    streams, string_streams, fnv1a, hash_string_to_seed, int, chance, pick, shuffle, mixed, determinism,
  };
}

export const GOLDEN_PATH_FROM_ROOT = 'tests/fixtures/rng_parity_golden.json';
export function serializeGolden(): string { return JSON.stringify(buildGolden(), null, 2) + '\n'; }
