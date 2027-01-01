// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Seeded randomness for AntSim Redux. Same contract as the crossed ant-rules setRandom.

let source: () => number = Math.random;

export function setRandom(fn: (() => number) | null): void {
  source = typeof fn === 'function' ? fn : Math.random;
}

export function random(): number {
  return source();
}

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
