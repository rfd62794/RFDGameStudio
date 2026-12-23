// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE RNG (L0): seeded randomness only. The generator is the studio's shared mulberry32 (imported from shared/seededRandom directly,
// never the shared barrel); the golden replay proves it matches the sequence the classic core produced. `hash` is FNV-1a, the core's own
// string-seed hash (it differs from shared hashStringToSeed, so it stays here and is part of the public API).
import { mulberry32 } from '../../shared/seededRandom'

export function hash(s: unknown): number {
  let h = 2166136261
  const str = String(s)
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

export function makeRng(seed: number | string): () => number {
  return mulberry32(typeof seed === 'number' ? seed : hash(seed))
}
