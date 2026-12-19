// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core crossing (C1) -- the golden-replay recipe, a line-for-line TypeScript copy of ElderIchor's
// games/shoal-evolve/test/golden/recipe.mjs (which recorded tests/golden/shoal_core_golden.json from the classic JS core).
// It runs against any object with the core's public API, so it replays the kit source and the built bundle alike.
import type { Game, Input } from '../../src/engine/kit/shoalCore';

type Core = typeof import('../../src/engine/kit/shoalCore');
type Log = Array<Array<string | number | boolean>>;

export const SEEDS: Array<number | string> = [1, 7, 42, 1337, 'shoal-evolve'];
export const TIER_IDS = ['pond', 'reef', 'ocean'];
export const SCRIPTS: Record<string, number> = { circle: 1500, idle: 1200, hunt: 3000, lifecycle: 3600 };
export const CHECK_EVERY = 300;
export const GOLDEN_PATH_FROM_TS = 'tests/golden/shoal_core_golden.json';

const r3 = (n: number) => { const v = Math.round(n * 1000) / 1000; return Object.is(v, -0) ? 0 : v; };
const rounded = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === 'number' ? r3(x) : x));
const fnvUpdate = (h: number, s: string) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const FNV0 = 0x811c9dc5;
const hex8 = (h: number) => h.toString(16).padStart(8, '0');

function nearest(g: Game, want: (r: string) => boolean) {
  const p = g.player; let best = null, bd = 1e9;
  for (const c of g.creatures) {
    if (c.eaten || !want(g.relation(c))) continue;
    const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best && { c: best, d: bd };
}
function huntInput(g: Game, i: number): Input {
  const p = g.player, thr = nearest(g, (r) => r === 'threat'), prey = nearest(g, (r) => r === 'prey' || r === 'food');
  if (thr && thr.d < 9) return { dir: { x: p.x - thr.c.x, y: p.y - thr.c.y, z: p.z - thr.c.z }, throttle: 1, dash: i % 45 === 0 };
  if (prey) return { dir: { x: prey.c.x - p.x, y: prey.c.y - p.y, z: prey.c.z - p.z }, throttle: 1, dash: prey.d > 6 && i % 120 === 0 };
  return {};
}
const KILLER: Record<string, string> = { pond: 'koi', reef: 'reef_shark', ocean: 'abyss_stalker' };

/** one scripted run as a generator: it yields the game after every step; `log` collects the results of the actions it takes */
export function* drive(core: Core, script: string, seed: number | string, tier: string, log: Log): Generator<Game> {
  const g = core.createGame({ seed, tier });
  let deadFor = 0, wonFor = 0;
  // an action runs between steps, so its events are logged here (the next step() clears g.events before anyone could see them)
  const act = (name: string, i: number, fn: () => unknown) => { const n = g.events.length, r = fn(); log.push([name, i, r as string | number | boolean, JSON.stringify(g.events.slice(n))]); };
  for (let i = 0; i < SCRIPTS[script]; i++) {
    let input: Input = {};
    if (script === 'circle') input = { dir: { x: Math.sin(i / 50), y: 0.3 * Math.sin(i / 90), z: Math.cos(i / 70) }, throttle: 1, dash: i % 97 === 0 };
    if (script === 'hunt' || script === 'lifecycle') {
      if (script === 'lifecycle' && i === 0) g.debug({ dna: 60 });
      if (script === 'lifecycle' && i > 0 && i % 600 === 0 && g.mode === 'play') {
        const D = core.TIER_DEF[g.tier], goal = (D.ascendSize ?? D.apexSize) as number;
        g.debug({ growth: (goal - g.player.baseSize) / 0.05 + 0.5 });
      }
      if (script === 'lifecycle' && i === 2200) {
        // a threat at the player's side, mid-depth (never under cover), the player at its tier's starting size
        g.debug({ growth: 0, hp: 0.2, grace: 0, clearCreatures: true }); Object.assign(g.player, { invuln: 0, y: 7 });
        g.spawnOne(KILLER[g.tier], { x: g.player.x + 1, y: 7, z: g.player.z });
      }
      if (g.mode === 'play') {
        if (i % 120 === 0 && g.canEvolve()) { const id = core.TRAIT_IDS.find((t) => !g.player.traits.includes(t) && g.player.dna >= core.TRAITS[t].cost) as string; act('evolve', i, () => g.evolve(id)); }
        if (g.ascendReady) act('ascend', i, () => g.ascend());
        input = huntInput(g, i);
      }
      if (g.mode === 'dead' && ++deadFor === 30) { act('respawn', i, () => g.respawnTier()); deadFor = 0; }
      if (g.mode === 'victory' && ++wonFor === 60) { act('continue', i, () => g.continueAfterApex()); wonFor = 0; }
    }
    if (script === 'lifecycle' && i === 3300) act('restart', i, () => g.restartRun());
    g.step(input, core.STEP);
    yield g;
  }
}

/** run one script and return its golden entry */
export function recordRun(core: Core, script: string, seed: number | string, tier: string) {
  const log: Log = [], checkpoints: Array<{ step: number; snapshot: string; mode: string; tier: string }> = [];
  const events: Record<string, number> = {}, modes: Record<string, number> = {};
  let trace = FNV0, i = 0, last: Game | null = null;
  for (const g of drive(core, script, seed, tier, log)) {
    i++; last = g;
    const snap = rounded(core.snapshot(g));
    const ev = JSON.stringify(g.events.map((e) => { const o = e as Record<string, unknown>; return { ...e, x: o.x === undefined ? undefined : r3(o.x as number), y: o.y === undefined ? undefined : r3(o.y as number), z: o.z === undefined ? undefined : r3(o.z as number) }; }));
    trace = fnvUpdate(fnvUpdate(trace, snap), ev);
    for (const e of g.events) events[e.type] = (events[e.type] || 0) + 1;
    modes[g.mode] = (modes[g.mode] || 0) + 1;
    if (i % CHECK_EVERY === 0) checkpoints.push({ step: i, snapshot: hex8(fnvUpdate(FNV0, snap)), mode: g.mode, tier: g.tier });
  }
  const s = (last as Game).stats;
  return {
    script, seed, tier, steps: i, checkpoints, trace: hex8(trace), events, modes,
    actions: log.map((a) => a.join(':')), final: { eaten: s.eaten, bites: s.bites, evolutions: s.evolutions, ascensions: s.ascensions },
  };
}

export function recordAll(core: Core) {
  const runs = [];
  for (const script of Object.keys(SCRIPTS)) for (const seed of SEEDS) for (const tier of TIER_IDS) runs.push(recordRun(core, script, seed, tier));
  return runs;
}
