// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core opt-in fair chase (turn limit, speed cap, give-up and cooldown). Default behaviour must not change (the classic trajectory below
// was recorded from origin/main BEFORE ai.ts was touched). Values under test are starting values from the 2026-12-19 research, untested in play.
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { CHASE_CLASSIC, CHASE_FAIR, createGame, rotateToward, STEP } from '../src/engine/kit/shoalCore'
import type { ChaseTuning, Creature, Game } from '../src/engine/kit/shoalCore'

type V3 = [number, number, number]
const angle = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))
const head = (c: Creature): V3 => [c.hx as number, c.hy as number, c.hz as number]

function setup(chase: ChaseTuning | undefined, player: { x: number; z: number }, creature: { x: number; z: number; size?: number }, seed = 7) {
  const g = createGame({ seed, chase }); g.grace = 0; g.creatures = []
  g.player.x = player.x; g.player.z = player.z; g.player.y = 7; g.player.hp = 1e6
  const c = g.spawnOne('koi', { x: creature.x, y: 7, z: creature.z })
  if (creature.size) c.size = creature.size
  return { g, c }
}
const dist = (g: Game, c: Creature) => Math.hypot(g.player.x - c.x, g.player.y - c.y, g.player.z - c.z)

describe('shoalCore fair chase: defaults unchanged', () => {
  // recorded from origin/main (89e7a682) code: koi chasing a circling player, seed 7, one sample per second (c.x, c.y, c.z, p.x, p.z)
  const BASELINE = [2.774445, 7, 1.418357, 2.773543, 1.416914, 3.099549, 7, 5.889712, 2.848502, 6.428126, -0.181548, 7, 9.033111, -2.398792, 9.733805,
    -4.444835, 7, 7.852856, -5.963045, 6.137612, -4.934313, 7, 3.480287, -3.899272, 1.512719]
  const trajectory = (chase?: ChaseTuning) => {
    const g = createGame({ seed: 7, chase }); g.grace = 0; g.creatures = []
    const c = g.spawnOne('koi', { x: 6, y: 7, z: 2 }); const out: number[] = []
    for (let i = 1; i <= 300; i++) {
      g.step({ dir: { x: Math.cos(i / 50), y: 0, z: Math.sin(i / 50) }, throttle: 1 }, 1 / 60)
      if (i % 60 === 0) out.push(+c.x.toFixed(6), +c.y.toFixed(6), +c.z.toFixed(6), +g.player.x.toFixed(6), +g.player.z.toFixed(6))
    }
    return { out, state: c.state, fields: Object.keys(c).sort() }
  }
  it('no option, CHASE_CLASSIC and an empty record all reproduce the pre-change trajectory and add no creature fields', () => {
    for (const chase of [undefined, CHASE_CLASSIC, {}]) {
      const t = trajectory(chase)
      expect(t.out).toEqual(BASELINE); expect(t.state).toBe('chase')
      expect(t.fields).not.toContain('hx'); expect(t.fields).not.toContain('chaseT'); expect(t.fields).not.toContain('calmT')
    }
  })
  it('CHASE_FAIR changes the trajectory (the option is live)', () => { expect(trajectory(CHASE_FAIR).out).not.toEqual(BASELINE) })
  it('two runs with the same seed and options are identical', () => { expect(trajectory(CHASE_FAIR)).toEqual(trajectory(CHASE_FAIR)) })
})

describe('shoalCore fair chase: rotateToward', () => {
  it('turns by exactly the cap, reaches the target when close, and handles antiparallel deterministically', () => {
    const r = rotateToward([1, 0, 0], [0, 0, 1], 0.2)
    expect(angle([1, 0, 0], r)).toBeCloseTo(0.2, 9); expect(Math.hypot(...r)).toBeCloseTo(1, 9)
    expect(rotateToward([1, 0, 0], [0, 0, 1], 2)).toEqual([0, 0, 1])
    const a = rotateToward([1, 0, 0], [-1, 0, 0], 0.3), b = rotateToward([1, 0, 0], [-1, 0, 0], 0.3)
    expect(a).toEqual(b); expect(angle([1, 0, 0], a)).toBeCloseTo(0.3, 9)
    const v = rotateToward([0, 1, 0], [0, -1, 0], 0.3); expect(angle([0, 1, 0], v)).toBeCloseTo(0.3, 9)
  })
})

describe('shoalCore fair chase: behaviour with CHASE_FAIR (pond)', () => {
  it('a chaser behind a player swimming straight at full throttle never closes the gap and gives up near 4 s', () => {
    // size 4 so its uncapped chase speed (7.2) beats the player's 5.5: only the speed cap keeps the gap open (aggro range 20)
    const { g, c } = setup(CHASE_FAIR, { x: -16, z: 0 }, { x: -21, z: 0, size: 4 })
    c.yaw = 0
    let gave = -1, prev = 0
    for (let i = 1; i <= 360; i++) {
      g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP)
      const d = dist(g, c), t = i * STEP
      if (t > 1 && c.state === 'chase') expect(d, 't=' + t.toFixed(2)).toBeGreaterThanOrEqual(prev - 1e-9)
      if (t > 1) prev = d
      if (gave < 0 && t > 1 && c.state !== 'chase') gave = t
    }
    expect(g.stats.bites).toBe(0)
    expect(gave).toBeGreaterThan(3.9); expect(gave).toBeLessThan(4.2)
    // without the cap the same chaser closes in
    const u = setup({ turnRate: 1.5 }, { x: -16, z: 0 }, { x: -21, z: 0, size: 4 }); u.c.yaw = 0
    const d0 = dist(u.g, u.c)
    for (let i = 1; i <= 120; i++) u.g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP)
    expect(dist(u.g, u.c)).toBeLessThan(d0)
  })

  it('does not chase again for 3 s after giving up, even though the player stays in range', () => {
    const { g, c } = setup(CHASE_FAIR, { x: -16, z: 0 }, { x: -21, z: 0, size: 4 })
    c.yaw = 0
    let gave = -1, again = -1
    for (let i = 1; i <= 900; i++) {
      const t = i * STEP
      g.step(gave < 0 ? { dir: { x: 1, y: 0, z: 0 }, throttle: 1 } : {}, STEP) // swim until it gives up, then hover in place
      if (gave < 0 && t > 1 && c.state !== 'chase') gave = t
      else if (gave >= 0) {
        if (again < 0 && c.state === 'chase') again = t
        if (again < 0) expect(dist(g, c), 'still in aggro range at t=' + t.toFixed(2)).toBeLessThan(20)
      }
    }
    expect(gave).toBeGreaterThan(3.9); expect(gave).toBeLessThan(4.2)
    expect(again - gave).toBeGreaterThan(2.9); expect(again - gave).toBeLessThan(3.3)
  })

  it('a chaser facing away needs at least pi/1.5 s to turn around, and never turns faster than turnRate per step', () => {
    const { g, c } = setup(CHASE_FAIR, { x: 6, z: 0 }, { x: 0, z: 0, size: 2 })
    c.yaw = Math.PI; c.hx = -1; c.hy = 0; c.hz = 0
    let prev: V3 = [-1, 0, 0], turned = -1
    for (let i = 1; i <= 360; i++) {
      g.step({}, STEP)
      if (c.state !== 'chase') break
      const h = head(c)
      expect(angle(prev, h)).toBeLessThanOrEqual(CHASE_FAIR.turnRate as number * STEP + 1e-6)
      prev = h
      const dx = g.player.x - c.x, dy = g.player.y - c.y, dz = g.player.z - c.z, dl = Math.hypot(dx, dy, dz)
      if (turned < 0 && angle(h, [dx / dl, dy / dl, dz / dl]) < 0.05) turned = i * STEP
    }
    expect(turned).toBeGreaterThan((Math.PI - 0.05) / 1.5 - 0.02)
    expect(turned).toBeLessThan(4)
  })

  it('a player circling inside the chaser turn radius is not caught in 10 s (classic homing does catch it)', () => {
    const bites = (chase?: ChaseTuning) => {
      const { g } = setup(chase, { x: 0, z: 0 }, { x: 5, z: 0, size: 1.2 })
      g.player.hp = 1e6
      for (let i = 1; i <= 600; i++) { const a = i * STEP * 2.6; g.step({ dir: { x: -Math.sin(a), y: 0, z: Math.cos(a) }, throttle: 1 }, STEP) }
      return g.stats.bites
    }
    expect(bites(CHASE_FAIR)).toBe(0)
    expect(bites(undefined)).toBeGreaterThan(0)
  })
})
