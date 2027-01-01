// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import { checkDeterminism, type CoreContract } from '../src/index';

interface CounterState { seed: number; n: number; log: number[] }
interface CounterSnap { seed: number; n: number; log: number[] }

const counter: CoreContract<CounterState, undefined, number, never, never, CounterSnap> = {
  create(seed) {
    return { seed: Number(seed), n: Number(seed), log: [] };
  },
  step(state, inputs) {
    const n = state.n + inputs;
    return { state: { seed: state.seed, n, log: [...state.log, inputs] }, events: [], intents: [] };
  },
  snapshot(state) {
    return { seed: state.seed, n: state.n, log: [...state.log] };
  },
  restore(snap) {
    return { seed: snap.seed, n: snap.n, log: [...snap.log] };
  },
};

describe('@rfd/core-contract', () => {
  it('create, step, snapshot and restore round-trip a tiny core', () => {
    const created = counter.create(3);
    const stepped = counter.step(created, 4, 1);
    expect(stepped.state.n).toBe(7);
    expect(stepped.events).toEqual([]);
    expect(stepped.intents).toEqual([]);
    const snap = counter.snapshot(stepped.state);
    expect(counter.restore(snap)).toEqual(stepped.state);
  });

  it('checkDeterminism accepts a seeded core and reports a mismatch', () => {
    expect(checkDeterminism(counter, 3, [1, 2, 3], 1)).toEqual({ ok: true });
    const broken: typeof counter = {
      ...counter,
      create(seed) {
        return { seed: Number(seed), n: Math.random(), log: [] };
      },
    };
    const result = checkDeterminism(broken, 3, [1], 1);
    expect(result.ok).toBe(false);
  });
});
