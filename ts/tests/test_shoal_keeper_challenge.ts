// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Deterministic keeper challenge: a seeded clock reaches an ending and scores survival.

import { describe, it, expect } from 'vitest';
import { evaluateKeeper, keeperScore, runKeeperClock, KEEPER_SECONDS, KEEPER_SEED } from '../src/games/shoal/keeperChallenge';
import { DEFAULTS, make, step, frac } from '../src/engine/kit/speed-lever';
import { createRegistry, createStore, createMemoryBackend, clean } from '../src/engine/kit/savefile/index.mjs';

describe('shoal keeper challenge', () => {
  it('a seeded 180-second clock reaches a survival ending', () => {
    const result = runKeeperClock(
      KEEPER_SECONDS,
      () => 12,
      (t) => 4 + Math.floor(t / 60),
      4,
    );
    expect(result.ended).toBe(true);
    expect(result.reason).toBe('time');
    expect(result.won).toBe(true);
    expect(result.score).toBe(keeperScore(12, 7, 4));
    expect(KEEPER_SEED).toBe(1803);
  });

  it('ends early when no fish remain', () => {
    const result = evaluateKeeper({ fish: 0, algae: 3, algaeStart: 4, elapsed: 20 });
    expect(result.ended).toBe(true);
    expect(result.reason).toBe('collapse');
    expect(result.won).toBe(false);
  });

  it('speed-lever raises pace and savefile keeps the best score', () => {
    const lever = make(1);
    const cfg = { ...DEFAULTS, min: 0.5, max: 2 };
    step(lever, { ramp: 1 }, 0.5, cfg);
    expect(lever.pace).toBeGreaterThan(1);
    expect(frac(lever, cfg)).toBeGreaterThan(0);

    const registry = createRegistry();
    const game = registry.register({
      id: 'shoal_keeper',
      version: 1,
      defaults: () => ({ bestScore: 0, lastScore: 0, runs: 0 }),
      validate: (d: Record<string, unknown>) => ({
        bestScore: clean.number(d.bestScore, { min: 0, int: true }),
        lastScore: clean.number(d.lastScore, { min: 0, int: true }),
        runs: clean.number(d.runs, { min: 0, int: true }),
      }),
    });
    const store = createStore({ backend: createMemoryBackend(), game });
    store.save({ bestScore: 120, lastScore: 120, runs: 1 });
    expect(store.load().data.bestScore).toBe(120);
  });
});
