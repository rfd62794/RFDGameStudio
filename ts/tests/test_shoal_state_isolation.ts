// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- documents the sim's module-level state (fixed in S3D-2).
// @vitest-environment node
//
// KNOWN FAILING TODAY, on purpose. shoalSimulation.ts keeps module-level state (nextIdCounter,
// currentPrng, wanderTargets, _fsmDisabled, a hard-coded CONFIG), so two sims alive in one page
// share it and interleaving them changes both. Shoal 3D needs re-entrant sims (step S3D-2).
// This test uses it.fails: it PASSES while the bug exists and turns RED the moment S3D-2 fixes
// it, which is the signal to change it to a plain it(). No issue tracker entry: S3D-2 is the owner.
import { describe, it, expect } from 'vitest';
import { createShoalSimulation } from '../src/games/shoal/simulation';
import { DT, checkpointOf } from './_shared/shoalGolden';

const SPAWN = { initialFish: 40, initialSharks: 6, initialAlgaeHubs: 5 };
const TICKS = 300;

function runAlone(seed: number): string {
  const sim = createShoalSimulation();
  let rs = sim.initGame(seed, SPAWN);
  for (let i = 0; i < TICKS; i++) rs = sim.tickGame(DT, null);
  return checkpointOf(TICKS, rs).hash;
}

describe('Shoal state isolation (known failing until S3D-2)', () => {
  it('baseline: one sim alone is repeatable', () => {
    expect(runAlone(11)).toBe(runAlone(11));
  });

  it.fails('two interleaved sims each equal the same sim run alone', () => {
    const aloneA = runAlone(11);
    const aloneB = runAlone(22);
    const a = createShoalSimulation();
    const b = createShoalSimulation();
    let ra = a.initGame(11, SPAWN);
    let rb = b.initGame(22, SPAWN);
    for (let i = 0; i < TICKS; i++) {
      ra = a.tickGame(DT, null);
      rb = b.tickGame(DT, null);
    }
    expect(checkpointOf(TICKS, ra).hash).toBe(aloneA);
    expect(checkpointOf(TICKS, rb).hash).toBe(aloneB);
  });
});
