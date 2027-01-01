// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE seededRandom: the same mulberry32 the studio keeps in ts/src/engine/shared/seededRandom.ts.
// Vendored here so @rfd/shoal-core has no import outside this package. The golden replay proves the sequence is unchanged.

/**
 * Standard mulberry32 PRNG.
 * Deterministic: the same seed always produces the same sequence.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
