// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core crossing (C1) -- the golden replay. tests/golden/shoal_core_golden.json was recorded from the classic JS core (ElderIchor
// agents/lib/shoal-evolve-*.js at e956321e) BEFORE this TypeScript port existed. If a run below fails, the port is wrong, not the vectors.
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as core from '../src/engine/kit/shoalCore';
import { CHECK_EVERY, GOLDEN_PATH_FROM_TS, SCRIPTS, SEEDS, TIER_IDS, recordRun } from './_shared/shoalCoreGolden';

type Run = ReturnType<typeof recordRun>;
const golden = JSON.parse(readFileSync(resolve(__dirname, '..', GOLDEN_PATH_FROM_TS), 'utf8')) as {
  recipe: { seeds: unknown[]; tiers: string[]; scripts: Record<string, number>; checkEvery: number }; runs: Run[]
};

describe('Shoal core golden replay (kit source vs the classic core)', () => {
  it('the fixture carries the recipe constants and every script x seed x tier run', () => {
    expect(golden.recipe.seeds).toEqual(SEEDS);
    expect(golden.recipe.tiers).toEqual(TIER_IDS);
    expect(golden.recipe.scripts).toEqual(SCRIPTS);
    expect(golden.recipe.checkEvery).toBe(CHECK_EVERY);
    expect(golden.runs).toHaveLength(Object.keys(SCRIPTS).length * SEEDS.length * TIER_IDS.length);
  });

  it('the recorded runs cover every event type, every mode and every action', () => {
    const events = new Set<string>(), modes = new Set<string>(), actions = new Set<string>();
    for (const r of golden.runs) {
      Object.keys(r.events).forEach((e) => events.add(e)); Object.keys(r.modes).forEach((m) => modes.add(m));
      for (const a of r.actions) { actions.add(a.split(':')[0]); for (const m of a.matchAll(/"type":"(\w+)"/g)) events.add(m[1]); }
    }
    expect([...events].sort()).toEqual(['apex', 'ascend', 'bite', 'dash', 'dead', 'eat', 'evolve']);
    expect([...modes].sort()).toEqual(['dead', 'play', 'victory']);
    expect([...actions].sort()).toEqual(['ascend', 'continue', 'evolve', 'respawn', 'restart']);
  });

  for (const script of Object.keys(SCRIPTS)) {
    for (const seed of SEEDS) {
      for (const tier of TIER_IDS) {
        it(`${script} seed ${seed} ${tier}: ${SCRIPTS[script]} steps, every checkpoint, the rolling trace, events and actions match`, () => {
          const want = golden.runs.find((r) => r.script === script && r.seed === seed && r.tier === tier);
          expect(want, 'golden run missing; the fixture is stale').toBeDefined();
          const got = recordRun(core, script, seed, tier);
          expect(got.steps).toBe(want!.steps);
          for (let i = 0; i < got.checkpoints.length; i++) expect(got.checkpoints[i], `checkpoint ${i} (step ${want!.checkpoints[i].step})`).toEqual(want!.checkpoints[i]);
          expect(got.checkpoints).toHaveLength(want!.checkpoints.length);
          expect(got.trace, 'the rolling hash over every step differs').toBe(want!.trace);
          expect(got.events).toEqual(want!.events);
          expect(got.modes).toEqual(want!.modes);
          expect(got.actions).toEqual(want!.actions);
          expect(got.final).toEqual(want!.final);
        }, 120000);
      }
    }
  }
});
