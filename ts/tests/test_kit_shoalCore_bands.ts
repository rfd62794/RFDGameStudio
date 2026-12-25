// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core opt-in world option (per-tier size, depth bands, area zones). Values are starting values chosen on 2026-12-19, untested in play.
// Default behaviour must not change: the golden replay covers that; here we also check the default snapshot shape and world size.
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { CHASE_FAIR, createGame, inZone, snapshot, STEP, WORLD, WORLD_BANDS, WORLD_SIZES } from '../src/engine/kit/shoalCore'
import type { Game, TierId } from '../src/engine/kit/shoalCore'

const TIERS: TierId[] = ['pond', 'reef', 'ocean']
const band = (g: Game, kind: string): [number, number] => {
  const w = g.worldDims(), b = (WORLD_BANDS.bands as Record<string, [number, number]>)[kind], H = w.top - w.floor
  return [w.floor + b[0] * H, w.floor + b[1] * H]
}
const outside = (g: Game, kind: string, y: number) => { const [lo, hi] = band(g, kind), H = g.worldDims().top - g.worldDims().floor; return Math.max(lo - y, y - hi, 0) / H }

describe('shoalCore world: defaults unchanged', () => {
  it('without the option the world is the one WORLD cylinder and the snapshot has no world field', () => {
    for (const t of TIERS) { const g = createGame({ seed: 5, tier: t }); expect(g.worldDims()).toEqual(WORLD); expect(g.worldOn).toBe(false); expect('world' in snapshot(g)).toBe(false) }
  })
  it('an empty world record keeps the tier size and adds no band or zone', () => {
    const g = createGame({ seed: 5, world: {} }); expect(g.worldDims()).toEqual(WORLD); expect('world' in snapshot(g)).toBe(true)
  })
})

describe('shoalCore world: WORLD_BANDS', () => {
  it('uses the tier size and reports it in the snapshot', () => {
    for (const t of TIERS) { const g = createGame({ seed: 5, tier: t, world: WORLD_BANDS }); expect(g.worldDims()).toEqual(WORLD_SIZES[t]); expect(snapshot(g).world).toEqual(WORLD_SIZES[t]) }
  })
  it('every creature spawns inside its band and zone, across seeds and tiers', () => {
    for (const t of TIERS) for (const seed of [1, 2, 'x']) {
      const g = createGame({ seed, tier: t, world: WORLD_BANDS }), w = g.worldDims()
      for (const c of g.creatures) {
        if (WORLD_BANDS.bands?.[c.kind]) expect(outside(g, c.kind, c.y), `${t}/${seed} ${c.kind} y=${c.y}`).toBeLessThan(0.01)
        const zs = WORLD_BANDS.zones?.[c.kind]
        if (zs) expect(zs.some((z) => inZone(z, c.x, c.z, w.r, g.covers, 0.5)), `${t}/${seed} ${c.kind} at ${c.x.toFixed(1)},${c.z.toFixed(1)}`).toBe(true)
        expect(Math.hypot(c.x, c.z)).toBeLessThanOrEqual(w.r)
      }
    }
  })
  it('over 60 s of play nothing strays more than 0.1 of the column outside its band, and everyone stays in the water volume', () => {
    for (const t of TIERS) {
      const g = createGame({ seed: 11, tier: t, world: WORLD_BANDS, chase: CHASE_FAIR }), w = g.worldDims()
      g.player.hp = 1e6; let worst = 0
      for (let i = 1; i <= 3600; i++) {
        g.step({}, STEP)
        if (i % 30 === 0) for (const c of g.creatures) {
          if (c.eaten || !WORLD_BANDS.bands?.[c.kind]) continue
          worst = Math.max(worst, outside(g, c.kind, c.y))
          expect(Math.hypot(c.x, c.z)).toBeLessThanOrEqual(w.r + 1e-6)
          expect(c.y).toBeLessThanOrEqual(w.top); expect(c.y).toBeGreaterThanOrEqual(w.floor)
        }
      }
      expect(worst, t).toBeLessThanOrEqual(0.1 + 0.02)
    }
  })
  it('a chaser stops at its band margin while the player sits beyond it, reads the player as lost, and cannot bite', () => {
    const g = createGame({ seed: 3, world: WORLD_BANDS }); g.grace = 0; g.creatures = []; g.player.hp = 1e6
    g.player.x = 0; g.player.z = 0; g.player.y = 14.8
    const c = g.spawnOne('koi', { x: 4, y: 10, z: 0 })
    const [, hi] = band(g, 'koi'), margin = 0.1 * (g.worldDims().top - g.worldDims().floor)
    for (let i = 1; i <= 600; i++) { g.step({}, STEP); g.player.y = 14.8; expect(c.y).toBeLessThanOrEqual(hi + margin + 0.1) }
    expect(g.stats.bites).toBe(0); expect(c.state).toBe('lost')
    // inside its reach the same chaser does bite
    const h = createGame({ seed: 3, world: WORLD_BANDS }); h.grace = 0; h.creatures = []; h.player.hp = 1e6; h.player.y = 11
    h.spawnOne('koi', { x: 4, y: 10, z: 0 })
    for (let i = 1; i <= 600; i++) { h.step({}, STEP); h.player.y = 11 }
    expect(h.stats.bites).toBeGreaterThan(0)
  })
  it('a chaser that does not live in the shallows leaves a chase there after 2 s', () => {
    const g = createGame({ seed: 3, world: WORLD_BANDS }); g.grace = 0; g.creatures = []; g.player.hp = 1e6
    g.player.x = 33; g.player.z = 0; g.player.y = 10
    const c = g.spawnOne('koi', { x: 25, y: 10, z: 0 }); let calm = -1
    for (let i = 1; i <= 900; i++) { g.step({}, STEP); g.player.x = 33; g.player.z = 0; if (calm < 0 && (c.calmT ?? 0) > 0) calm = i * STEP }
    expect(calm).toBeGreaterThan(0); expect(calm).toBeLessThan(6)
  })
  it('player and creatures are bounded by the tier radius, and the reef really is bigger than the old cylinder', () => {
    const g = createGame({ seed: 4, tier: 'reef', world: WORLD_BANDS }); g.player.hp = 1e6; let far = 0
    for (let i = 1; i <= 2400; i++) { g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP); far = Math.max(far, Math.hypot(g.player.x, g.player.z)); expect(Math.hypot(g.player.x, g.player.z)).toBeLessThanOrEqual(42) }
    expect(far).toBeGreaterThan(WORLD.r + 1)
  })
  it('covers scale with the tier radius', () => {
    const g = createGame({ seed: 4, tier: 'ocean', world: WORLD_BANDS })
    const rs = g.covers.map((c) => Math.hypot(c.x, c.z)); expect(Math.max(...rs)).toBeGreaterThan(27); expect(Math.max(...rs)).toBeLessThanOrEqual(27 * 46 / 34 + 1e-6)
  })
  it('is deterministic for the same seed and options', () => {
    const run = () => { const g = createGame({ seed: 9, world: WORLD_BANDS, chase: CHASE_FAIR }); g.player.hp = 1e6; for (let i = 0; i < 1800; i++) g.step({ dir: { x: Math.cos(i / 90), y: 0, z: Math.sin(i / 90) }, throttle: 0.8 }, STEP); return JSON.stringify(snapshot(g)) }
    expect(run()).toBe(run())
  })
})
