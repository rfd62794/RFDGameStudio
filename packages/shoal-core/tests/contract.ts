// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shoal Core implements @rfd/core-contract: same seed and inputs twice, snapshot/restore, golden defaults unchanged.
import { describe, it, expect } from 'vitest';
import { checkDeterminism, type CoreContract } from '../../core-contract/src/index';
import { createGame, snapshot, shoalCoreContract, STEP } from '../src/index';
import type { GameEvent, Input, ShoalCoreConfig, ShoalCoreSnapshot, ShoalCoreState } from '../src/index';

const _implements: CoreContract<ShoalCoreState, ShoalCoreConfig, Input, GameEvent, never, ShoalCoreSnapshot> = shoalCoreContract;
void _implements;

const INPUTS: Input[] = Array.from({ length: 180 }, (_, i) => ({
  dir: { x: Math.sin(i / 50), y: 0.3 * Math.sin(i / 90), z: Math.cos(i / 70) },
  throttle: 1,
  dash: i % 97 === 0,
}));

describe('Shoal Core implements the core contract', () => {
  it('create, step, snapshot and restore rebuild the same renderer view', () => {
    let state = shoalCoreContract.create(42, { tier: 'pond' });
    for (const input of INPUTS) state = shoalCoreContract.step(state, input, STEP).state;
    const snap = shoalCoreContract.snapshot(state);
    const restored = shoalCoreContract.restore(snap);
    expect(shoalCoreContract.snapshot(restored).view).toEqual(snap.view);
    expect(snapshot(restored.game)).toEqual(snapshot(state.game));
  });

  it('checkDeterminism passes for the same seed and inputs', () => {
    expect(checkDeterminism(shoalCoreContract, 7, INPUTS, STEP, { tier: 'reef' })).toEqual({ ok: true });
  });

  it('the contract path with no extra config matches createGame defaults', () => {
    const direct = createGame({ seed: 1 });
    let state = shoalCoreContract.create(1);
    for (let i = 0; i < 120; i++) {
      direct.step({}, STEP);
      state = shoalCoreContract.step(state, {}, STEP).state;
    }
    expect(snapshot(state.game)).toEqual(snapshot(direct));
  });
});
