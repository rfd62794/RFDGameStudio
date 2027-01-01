// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// @vitest-environment node
// Seeded two-colony contest: same seed, same ant counts, and a run reaches an ending.

import { describe, it, expect } from 'vitest';
import { mulberry32, setRandom } from '../../examples/antsim-redux/src/random';
import { Simulation } from '../../examples/antsim-redux/src/simulation';
import { CONTEST_SEED, evaluateContest } from '../../examples/antsim-redux/src/contest';
import { setRandom as setAntRulesRandom, Simulation as AntRulesSimulation } from '../src/engine/kit/ant-rules/ant-sim.js';
import { createRegistry, createStore, createMemoryBackend, clean } from '../src/engine/kit/savefile/index.mjs';
import { DEFAULTS, make, step } from '../src/engine/kit/speed-lever';

function runSeeded(ticks: number) {
  setRandom(mulberry32(CONTEST_SEED));
  const sim = new Simulation({ width: 900, height: 800 });
  for (let i = 0; i < ticks; i++) sim.tick();
  return {
    player: sim.colonies[0].ants.length,
    rival: sim.colonies[1].ants.length,
    food: sim.colonies[0].nest.foodStore,
  };
}

describe('antsim colony contest', () => {
  it('the same seed reproduces the same colony counts', () => {
    expect(runSeeded(40)).toEqual(runSeeded(40));
  });

  it('a seeded contest reaches an ending', () => {
    setRandom(mulberry32(CONTEST_SEED));
    const sim = new Simulation({ width: 900, height: 800 });
    let result = evaluateContest({
      playerAnts: sim.colonies[0].ants.length,
      rivalAnts: sim.colonies[1].ants.length,
      ticks: 0,
    });
    for (let i = 0; i < 20000 && !result.ended; i++) {
      sim.tick();
      result = evaluateContest({
        playerAnts: sim.colonies[0].ants.length,
        rivalAnts: sim.colonies[1].ants.length,
        ticks: sim.tickCount,
      });
    }
    expect(result.ended).toBe(true);
    expect(result.winner === 'player' || result.winner === 'rival' || result.winner === 'draw').toBe(true);
  });

  it('crossed ant-rules stay bit-identical under the same seed', () => {
    const run = () => {
      setAntRulesRandom(mulberry32(CONTEST_SEED));
      const sim = new AntRulesSimulation({ width: 900, height: 800 });
      for (let i = 0; i < 30; i++) sim.tick();
      return [sim.colonies[0].ants.length, sim.colonies[1].ants.length, sim.tickCount];
    };
    expect(run()).toEqual(run());
  });

  it('savefile stores the contest result and speed-lever changes pace', () => {
    const registry = createRegistry();
    const game = registry.register({
      id: 'antsim_redux',
      version: 1,
      defaults: () => ({ winner: 0, playerAnts: 0, rivalAnts: 0 }),
      validate: (d: Record<string, unknown>) => ({
        winner: clean.number(d.winner, { min: 0, int: true }),
        playerAnts: clean.number(d.playerAnts, { min: 0, int: true }),
        rivalAnts: clean.number(d.rivalAnts, { min: 0, int: true }),
      }),
    });
    const store = createStore({ backend: createMemoryBackend(), game });
    store.save({ winner: 1, playerAnts: 100, rivalAnts: 80 });
    expect(store.load().data.playerAnts).toBe(100);

    const lever = make(1);
    step(lever, { ramp: 1 }, 0.4, { ...DEFAULTS, min: 1, max: 5 });
    expect(lever.pace).toBeGreaterThan(1);
  });
});
