// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- golden vectors pin the Shoal sim's behaviour.
// @vitest-environment node
//
// Replays fixed seeds x scenarios against tests/golden/shoal_golden.json using BOTH the
// source sim and the built headless bundle. A mismatch names the first differing checkpoint.
// Regenerate on purpose with: npx vite-node tools/gen-shoal-golden.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createShoalSimulation } from '../src/games/shoal/simulation';
import {
  GOLDEN_PATH_FROM_TS, SCENARIOS, SEEDS, CHECKPOINTS, DT, firstDifference, recordRun,
  type GoldenFile, type HeadlessFactory,
} from './_shared/shoalGolden';
import { loadShoalSimBundle } from './_shared/shoalSimBundle';

const golden = JSON.parse(readFileSync(resolve(__dirname, '..', GOLDEN_PATH_FROM_TS), 'utf8')) as GoldenFile;

function replayAgainstGolden(label: string, make: HeadlessFactory): void {
  for (const scenario of SCENARIOS) {
    for (const seed of SEEDS) {
      it(label + ': ' + scenario.name + ' seed ' + seed + ' matches the golden vectors', () => {
        const want = golden.runs.find((r) => r.scenario === scenario.name && r.seed === seed);
        expect(want, 'golden run missing; regenerate the fixture').toBeDefined();
        const got = recordRun(make, seed, scenario);
        expect(got.checkpoints).toHaveLength(want!.checkpoints.length);
        for (let i = 0; i < got.checkpoints.length; i++) {
          const diff = firstDifference(want!.checkpoints[i], got.checkpoints[i]);
          if (diff) throw new Error(label + ' ' + scenario.name + ' seed ' + seed + ' tick ' + want!.checkpoints[i].tick + ' differs: ' + diff);
        }
      }, 60000);
    }
  }
}

describe('Shoal golden vectors', () => {
  it('fixture covers every scenario x seed x checkpoint, with the shared recipe constants', () => {
    expect(golden.version).toBe(1);
    expect(golden.dt).toBe(DT);
    expect(golden.seeds).toEqual(SEEDS);
    expect(golden.checkpoints).toEqual(CHECKPOINTS);
    expect(golden.runs).toHaveLength(SCENARIOS.length * SEEDS.length);
    for (const run of golden.runs) expect(run.checkpoints.map((c) => c.tick)).toEqual(CHECKPOINTS);
  });

  describe('source sim', () => {
    replayAgainstGolden('source', createShoalSimulation);
  });

  describe('built bundle', () => {
    let bundleFactory: HeadlessFactory;
    beforeAll(async () => {
      bundleFactory = (await loadShoalSimBundle()).createShoalSimulation;
    }, 120000);
    replayAgainstGolden('bundle', () => bundleFactory());
  });

  describe('determinism', () => {
    it('the same seed twice in one process gives identical checkpoints', () => {
      const scenario = SCENARIOS[0];
      expect(recordRun(createShoalSimulation, 7, scenario)).toEqual(recordRun(createShoalSimulation, 7, scenario));
    }, 60000);

    it('different seeds give different reefs', () => {
      const scenario = SCENARIOS[0];
      const a = recordRun(createShoalSimulation, 7, scenario).checkpoints[3].hash;
      const b = recordRun(createShoalSimulation, 8, scenario).checkpoints[3].hash;
      expect(a).not.toBe(b);
    }, 60000);

    it('run order does not matter: reversed order reproduces the fixture', () => {
      for (const scenario of [...SCENARIOS].reverse()) {
        const seed = SEEDS[1];
        const want = golden.runs.find((r) => r.scenario === scenario.name && r.seed === seed)!;
        expect(recordRun(createShoalSimulation, seed, scenario)).toEqual(want);
      }
    }, 120000);
  });
});
