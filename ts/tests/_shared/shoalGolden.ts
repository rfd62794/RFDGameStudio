// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal 3D step S3D-1 -- shared recipe for the Shoal golden vectors.
/**
 * One place that defines which reefs are replayed, which ticks are recorded, and how a
 * RenderState is reduced to numbers and a hash. The generator (tools/gen-shoal-golden.ts)
 * and the tests (test_shoal_golden.ts) both use it, so they can never drift apart.
 *
 * Sim shape: only what the headless contract exposes (see simulation/index.ts).
 */
import type { InputState, RenderState } from '../../src/games/shoal/types';

export const GOLDEN_PATH_FROM_TS = 'tests/golden/shoal_golden.json';
export const GOLDEN_VERSION = 1;
export const DT = 0.05; // as in test_shoal_headless.ts
export const SEEDS = [1, 941965238, 20261212];
export const CHECKPOINTS = [0, 60, 600, 2000];
export const TICKS = CHECKPOINTS[CHECKPOINTS.length - 1];
export const SAMPLE_COUNT = 5;

export interface ScenarioDef {
  name: string;
  fish: number;
  sharks: number;
  hubs: number;
  /** Scripted player input, keyed by tick number (1-based, the tick being run). */
  inputs?: Record<number, InputState>;
}

// The four title-screen scenarios, plus one that drives every player tool.
export const SCENARIOS: ScenarioDef[] = [
  { name: 'balanced', fish: 60, sharks: 8, hubs: 6 },
  { name: 'sparse', fish: 30, sharks: 4, hubs: 4 },
  { name: 'frenzy', fish: 50, sharks: 16, hubs: 5 },
  { name: 'lush', fish: 70, sharks: 4, hubs: 10 },
  {
    name: 'tools',
    fish: 40, sharks: 6, hubs: 5,
    inputs: {
      10: { tool: 'fish', x: 300, y: 200, clicked: true },
      20: { tool: 'shark', x: 700, y: 400, clicked: true },
      30: { tool: 'algae', x: 900, y: 300, clicked: true },
      40: { tool: 'cull', x: 300, y: 200, clicked: true },
      50: { tool: 'cull', x: 700, y: 400, clicked: true },
    },
  },
];

/** The slice of the sim API the golden recipe needs (the built bundle satisfies it too). */
export interface HeadlessSim {
  initGame(seed?: number, spawn?: { initialFish?: number; initialSharks?: number; initialAlgaeHubs?: number }): RenderState;
  tickGame(dt: number, input: InputState | null): RenderState;
}
export type HeadlessFactory = () => HeadlessSim;

export interface CreatureSample { id: string; x: number; depth: number; angle: number; hunger: number | null; }
export interface Checkpoint {
  tick: number;
  tick_count: number;
  counts: { fish: number; sharks: number; algae: number; chunks: number };
  hash: string;
  fish: CreatureSample[];
  sharks: CreatureSample[];
}
export interface GoldenRun { seed: number; scenario: string; checkpoints: Checkpoint[]; }
export interface GoldenFile { version: number; dt: number; seeds: number[]; checkpoints: number[]; runs: GoldenRun[]; }

/** Round to 3 decimals; -0 becomes 0 so the text is stable. */
export function r3(n: number): number {
  const v = Math.round(n * 1000) / 1000;
  return Object.is(v, -0) ? 0 : v;
}

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Hash of every creature, nodule and chunk position (rounded), colours and ids included. */
export function hashRenderState(rs: RenderState): string {
  const parts: string[] = [];
  for (const c of rs.fish) parts.push('f', c.id, c.color, String(r3(c.x)), String(r3(c.depth)), String(r3(c.angle)), String(r3(c.hunger ?? 0)));
  for (const c of rs.sharks) parts.push('s', c.id, c.color, String(r3(c.x)), String(r3(c.depth)), String(r3(c.angle)), String(r3(c.hunger ?? 0)));
  for (const a of rs.algae) {
    parts.push('a', a.id, String(r3(a.x)), String(r3(a.depth)));
    for (const n of a.nodules) parts.push(String(r3(n.x)), String(r3(n.depth)));
  }
  for (const k of rs.chunks) parts.push('c', String(r3(k.x)), String(r3(k.depth)), String(r3(k.decay_ratio)));
  return fnv1a(parts.join('|'));
}

function sample(list: RenderState['fish']): CreatureSample[] {
  return list.slice(0, SAMPLE_COUNT).map((c) => ({
    id: c.id, x: r3(c.x), depth: r3(c.depth), angle: r3(c.angle), hunger: c.hunger === undefined ? null : r3(c.hunger),
  }));
}

export function checkpointOf(tick: number, rs: RenderState): Checkpoint {
  return {
    tick,
    tick_count: rs.tick_count,
    counts: { fish: rs.stats.fish_count, sharks: rs.stats.shark_count, algae: rs.stats.algae_count, chunks: rs.stats.chunk_count },
    hash: hashRenderState(rs),
    fish: sample(rs.fish),
    sharks: sample(rs.sharks),
  };
}

/** Replay one reef with a fresh sim and record the checkpoints. */
export function recordRun(make: HeadlessFactory, seed: number, scenario: ScenarioDef): GoldenRun {
  const sim = make();
  let rs = sim.initGame(seed, { initialFish: scenario.fish, initialSharks: scenario.sharks, initialAlgaeHubs: scenario.hubs });
  const checkpoints: Checkpoint[] = [checkpointOf(0, rs)];
  for (let tick = 1; tick <= TICKS; tick++) {
    rs = sim.tickGame(DT, scenario.inputs?.[tick] ?? null);
    if (CHECKPOINTS.includes(tick)) checkpoints.push(checkpointOf(tick, rs));
  }
  return { seed, scenario: scenario.name, checkpoints };
}

export function recordAll(make: HeadlessFactory): GoldenFile {
  const runs: GoldenRun[] = [];
  for (const scenario of SCENARIOS) for (const seed of SEEDS) runs.push(recordRun(make, seed, scenario));
  return { version: GOLDEN_VERSION, dt: DT, seeds: SEEDS, checkpoints: CHECKPOINTS, runs };
}

export function serializeGolden(golden: GoldenFile): string {
  return JSON.stringify(golden, null, 1) + '\n';
}

/** First difference between two checkpoints, or null when they match. */
export function firstDifference(want: Checkpoint, got: Checkpoint): string | null {
  const w = JSON.stringify(want);
  const g = JSON.stringify(got);
  if (w === g) return null;
  for (const key of Object.keys(want) as (keyof Checkpoint)[]) {
    if (JSON.stringify(want[key]) !== JSON.stringify(got[key])) {
      return key + ': want ' + JSON.stringify(want[key]) + ' got ' + JSON.stringify(got[key]);
    }
  }
  return 'unknown difference';
}
