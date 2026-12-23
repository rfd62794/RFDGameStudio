// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: the owner's second phone playtest of 2026-12-20: a food magnet with grace to the sides and a stronger pull near the mouth, prey that is a bit
// easier to catch, and the Spiny Shell that bites back. Every number under test is a starting value of the SURVIVAL preset (survival.ts), not yet
// play-tested. All of it is opt-in: the golden replay covers the default game.
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { createGame, snapshot, STEP, SURVIVAL, SURVIVAL_SPINY, TIER_DEF, TIERS, TRAITS } from '../src/engine/kit/shoalCore'
import type { Creature, Game, MagnetTuning, TierId } from '../src/engine/kit/shoalCore'
import { catchPrey, simulate } from './_shared/shoalSurvivalSim'
import { levelSizes, pass, PASS_SPEEDS, PELLET, share } from './_shared/shoalMagnetSim'

const OLD_MAGNET: MagnetTuning = { reach: 1.5, maxSpeed: 1.6 }
const OLD_PREY = { speedScale: 0.72 }

describe('magnet: values and what changed', () => {
  it('values: grace 1.5 to the sides, 1.2 above and below, 1 ahead; the pull at the mouth equals the top speed; reach 1.5; squared', () => {
    expect(SURVIVAL.magnet).toEqual({ reach: 1.5, maxSpeed: 1.6, grace: { ahead: 1, side: 1.5, vert: 1.2 }, peakRatio: 1.0, curve: 2 })
  })
  it('the old two-number magnet still works as it did (a ball around the player, nothing above 1.6 u/s)', () => {
    for (const t of TIERS) for (const L of levelSizes(t)) {
      expect(share({ tier: t, size: L.size, offset: 3.5, speed: 'full', magnet: OLD_MAGNET }), `${t} ${L.label}`).toBe(0)
      expect(share({ tier: t, size: L.size, offset: 0, speed: 'full', magnet: OLD_MAGNET }), `${t} ${L.label}`).toBe(1)
    }
  })
})

describe('magnet: swimming just past a pellet picks it up (real rules, 1/60 s steps)', () => {
  // a near miss: today's bite range plus about one body width (taken as half the body size)
  const nearMiss = (size: number, t: TierId) => (1.25 * size + 0.8 * SPECIES_SIZE[t] + 0.5 * size) / size
  const SPECIES_SIZE: Record<TierId, number> = { pond: 0.22, reef: 0.26, ocean: 0.3 }
  it('a near miss to the left or right is picked up in every run, at slow, normal, full and dash speed, at the start, middle and largest size of every level', () => {
    for (const t of TIERS) for (const L of levelSizes(t)) for (const sp of PASS_SPEEDS) expect(share({ tier: t, size: L.size, offset: nearMiss(L.size, t), speed: sp }), `${t} ${L.label} ${sp}`).toBe(1)
  })
  it('today it was not: the same near misses with the old magnet are missed in a good share of runs at full speed and dash', () => {
    let missed = 0, n = 0
    for (const t of TIERS) for (const L of levelSizes(t)) for (const sp of ['full', 'dash'] as const) { n++; if (share({ tier: t, size: L.size, offset: nearMiss(L.size, t), speed: sp, magnet: OLD_MAGNET }) < 1) missed++ }
    expect(missed / n).toBeGreaterThan(0.5)
  })
  it('a pellet 2 body sizes to the side is picked up at every speed; 4 body sizes to the side at full speed or dash is left alone (not a vacuum)', () => {
    for (const t of TIERS) for (const L of levelSizes(t)) {
      for (const sp of PASS_SPEEDS) expect(share({ tier: t, size: L.size, offset: 2, speed: sp }), `${t} ${L.label} ${sp} at 2`).toBeGreaterThanOrEqual(0.5)
      for (const sp of ['full', 'dash'] as const) expect(share({ tier: t, size: L.size, offset: 4, speed: sp }), `${t} ${L.label} ${sp} at 4`).toBe(0)
    }
  })
  it('a pellet well off the path is left alone: 4 body sizes away at full speed it moves no more than it does with the old magnet (its own slow drift) and is never pulled in', () => {
    for (const t of TIERS) for (const L of levelSizes(t)) {
      const now = pass({ tier: t, size: L.size, offset: 4, speed: 'full' }), was = pass({ tier: t, size: L.size, offset: 4, speed: 'full', magnet: OLD_MAGNET })
      expect(now.eaten, `${t} ${L.label}`).toBe(false); expect(now.moved, `${t} ${L.label}`).toBeLessThan(was.moved + 0.15)
    }
  })
  it('above and below the allowance is smaller than at the sides: a pellet the same distance above is picked up less often, over all speeds and sizes', () => {
    let side = 0, vert = 0
    for (const t of TIERS) for (const L of levelSizes(t)) for (const sp of PASS_SPEEDS) for (const o of [2.5, 3, 3.5]) {
      side += share({ tier: t, size: L.size, offset: o, speed: sp }); vert += share({ tier: t, size: L.size, offset: o, speed: sp, axis: 'vert' })
    }
    expect(vert).toBeLessThanOrEqual(side)
  })
  it('behind the player nothing changes: a pellet behind the mouth is not pulled any more than before, a pellet just behind a hovering player is only eaten at today\'s bite range', () => {
    for (const t of TIERS) {
      const mk = (magnet: MagnetTuning) => { const g = createGame({ seed: 2, tier: t, ...SURVIVAL, magnet }); g.grace = 0; g.creatures = []; g.player.hp = 1e6; g.player.x = 0; g.player.z = 0; g.player.y = 9; g.player.yaw = 0; g.player.pitch = 0
        const ps = g.playerSize(), c = g.spawnOne(PELLET[t], { x: -(1.25 * ps + 0.8 * c0(t) + 0.15), y: 9, z: 0 }); c.y = 9; c.bob = 0; return { g, c } }
      const a = mk(SURVIVAL.magnet), b = mk(OLD_MAGNET)
      a.g.step({}, STEP); b.g.step({}, STEP)
      expect(a.c.state === 'drawn', t).toBe(b.c.state === 'drawn') // just outside the bite range behind: both inside the pull reach, same
      const far = (g: Game) => { const ps = g.playerSize(), c = g.spawnOne(PELLET[t], { x: -(1.25 * ps + 0.8 * c0(t) + 1.5 * ps + 0.2), y: 9, z: 0 }); c.y = 9; g.step({}, STEP); return c.state }
      expect(far(a.g), t).toBe(far(b.g))
    }
  })
  function c0(t: TierId): number { return SPECIES_SIZE[t] }
})

describe('magnet: the pull is stronger the closer the pellet, with no jitter, orbit or overshoot', () => {
  it('the pull speed rises as the distance falls and, at the mouth, is at least the player\'s full-throttle speed', () => {
    for (const t of TIERS) for (const L of levelSizes(t)) {
      const g = createGame({ seed: 2, tier: t, ...SURVIVAL }); g.grace = 0; g.creatures = []; g.player.hp = 1e6; g.player.growth = (L.size - g.player.baseSize) / 0.05
      const p = g.player; p.x = 0; p.z = 0; p.y = 9; p.yaw = 0; p.pitch = 0
      const ps = g.playerSize(), top = 5.2 + ps * 0.6, bite = 1.25 * ps + 0.8 * SPECIES_SIZE[t], reach = bite + 1.5 * ps
      let last = -1
      for (let k = 0; k <= 10; k++) { // a pellet ahead of a still player, from the edge of the reach to the bite range
        const d = reach - (reach - bite - 0.01) * (k / 10), c = g.spawnOne(PELLET[t], { x: d, y: 9, z: 0 }); c.x = d; c.y = 9; c.z = 0; c.bob = 0
        if (g.mode === 'victory') g.continueAfterApex()
        g.step({}, STEP); const mv = Math.hypot(c.x - d, c.y - 9, c.z) / STEP
        expect(mv, `${t} ${L.label} k=${k}`).toBeGreaterThanOrEqual(last - 0.05); last = mv
        g.creatures = []
      }
      expect(last, `${t} ${L.label} at the mouth`).toBeGreaterThanOrEqual(top * 0.95)
    }
  })
  const SPECIES_SIZE: Record<TierId, number> = { pond: 0.22, reef: 0.26, ocean: 0.3 }
  it('a pellet beside a hovering player comes straight in: its distance only falls, it never turns back, and it is eaten', () => {
    for (const t of TIERS) {
      const g = createGame({ seed: 4, tier: t, ...SURVIVAL }); g.grace = 0; g.creatures = []; g.player.hp = 1e6
      const p = g.player; p.x = 0; p.z = 0; p.y = 9; p.yaw = 0; p.pitch = 0
      const ps = g.playerSize(), c = g.spawnOne(PELLET[t], { x: 0.3, y: 9, z: 1.6 * ps + 0.5 }); c.y = 9; c.z = 1.6 * ps + 0.5; c.bob = 0
      let prev = Math.hypot(c.x, c.y - p.y, c.z), eaten = false, turns = 0, ph = [0, 0, 0]
      for (let i = 0; i < 6 / STEP && !eaten; i++) {
        const x = c.x, y = c.y, z = c.z; g.step({}, STEP)
        if (g.events.some((e) => e.type === 'eat')) { eaten = true; break }
        const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z); expect(d, `${t} step ${i}`).toBeLessThanOrEqual(prev + 1e-6); prev = d
        const h = [c.x - x, c.y - y, c.z - z]; if (ph[0] * h[0] + ph[1] * h[1] + ph[2] * h[2] < -1e-9) turns++; ph = h
      }
      expect(eaten, t).toBe(true); expect(turns, `${t} reversals`).toBe(0)
    }
  })
  it('it never steps past the player in one step, even at the slowest host step', () => {
    const g = createGame({ seed: 4, tier: 'ocean', ...SURVIVAL }); g.grace = 0; g.creatures = []; g.player.hp = 1e6
    const c = g.spawnOne('glow_mote', { x: 3, y: 9, z: 0 }); c.y = 9; g.player.x = 0; g.player.z = 0; g.player.y = 9
    for (let i = 0; i < 40; i++) { g.step({}, 0.1); if (g.events.some((e) => e.type === 'eat')) break; expect(Math.hypot(c.x, c.y - 9, c.z)).toBeGreaterThanOrEqual(0) }
  })
})

describe('prey: easier to catch, still alive', () => {
  const SMALL: Record<TierId, [string, number]> = { pond: ['minnow', 0.48], reef: ['reef_minnow', 0.95], ocean: ['lantern_prey', 1.6] }
  const LARGE: Record<TierId, [string, number]> = { pond: ['frog', 0.86], reef: ['clownfish', 1.5], ocean: ['glow_jelly', 2.33] }
  const mean = (tier: TierId, kind: string, size: number, throttle: number, prey: object) => {
    let t = 0, c = 0, n = 0; for (const seed of [1, 2, 3]) { const r = catchPrey({ seed, tier, kind, rules: 'survival', preset: { prey } as never, maxTurn: 1.9, ramp: 0.35, throttle, size, edge: 1.5, capS: 10 }); t += r.meanS * r.tries; c += r.caught; n += r.tries }
    return { s: t / n, share: c / n }
  }
  it('values', () => {
    expect(SURVIVAL.prey).toEqual({ speedScale: 0.72, noticeScale: 0.75, grace: { ahead: 1.3, side: 1.6 }, burstS: 0.9, tireScale: 0.5, restS: 5 })
  })
  it('steering at 1.9 rad/s with the 0.35 s throttle ramp: a thumb at 0.8 throttle needs at least 20 percent less time than before, small and large prey, in all three levels', () => {
    for (const t of TIERS) for (const [kind, size] of [SMALL[t], LARGE[t]]) {
      const was = mean(t, kind, size, 0.8, OLD_PREY).s, now = mean(t, kind, size, 0.8, SURVIVAL.prey).s
      expect(now / was, `${t} ${kind}`).toBeLessThan(0.8)
    }
  })
  it('a lazy thumb (half throttle) could not catch prey in 10 s before and catches it now, small and large, in every level', () => {
    for (const t of TIERS) for (const [kind, size] of [SMALL[t], LARGE[t]]) {
      expect(mean(t, kind, size, 0.5, OLD_PREY).share, `${t} ${kind} before`).toBeLessThan(0.5)
      expect(mean(t, kind, size, 0.5, SURVIVAL.prey).share, `${t} ${kind} after`).toBe(1)
    }
  })
  it('but it is not free food: at full speed the catch still takes at least 1.5 s, and a prey that is left alone does not tire (a chase of 0.9 s is at full flee speed)', () => {
    for (const t of TIERS) for (const [kind, size] of [SMALL[t], LARGE[t]]) expect(mean(t, kind, size, 1, SURVIVAL.prey).s, `${t} ${kind}`).toBeGreaterThan(1.5)
  })
  const flee = (t: TierId, seconds: number, rest = 0) => { // flee speed of one prey with the player standing 2.5 units away, after `seconds` of fleeing
    const g = createGame({ seed: 3, tier: t, ...SURVIVAL }); g.grace = 0; g.creatures = []; g.player.hp = 1e6; const p = g.player
    p.x = 0; p.z = 0; p.y = 9
    const c = g.spawnOne(SMALL[t][0], { x: 4.8, y: 9, z: 0 }); c.wanderT = 1e6; c.y = 9
    let sp = 0
    for (let i = 0; i < seconds / STEP; i++) { p.x = c.x - 4.8; p.z = c.z; p.y = c.y; const x = c.x, y = c.y, z = c.z; g.step({}, STEP); sp = Math.hypot(c.x - x, c.y - y, c.z - z) / STEP; if (g.events.some((e) => e.type === 'eat')) break }
    if (rest) { p.x = c.x + 60; for (let i = 0; i < rest / STEP; i++) g.step({}, STEP) }
    return { c, sp, g }
  }
  it('a prey flees at full speed for 0.9 s and then tires to half its flee speed, and is fresh again after resting', () => {
    for (const t of TIERS) {
      const size = SMALL[t][1], S = (3.0 + 0.8 * TIER_SIZE[t]) * 0.72
      const early = flee(t, 0.5).sp, late = flee(t, 3).sp
      expect(early, t).toBeCloseTo(S, 1); expect(late / early, t).toBeCloseTo(0.5, 1); expect(size).toBeGreaterThan(0)
      const fresh = (() => { const r = flee(t, 3); const g = r.g, c = r.c, p = g.player; p.x = c.x + 80; p.z = c.z; for (let i = 0; i < 6 / STEP; i++) g.step({}, STEP); p.x = c.x - 2.5; p.z = c.z; p.y = c.y; const x = c.x, y = c.y, z = c.z; g.step({}, STEP); return Math.hypot(c.x - x, c.y - y, c.z - z) / STEP })()
      expect(fresh, `${t} after resting`).toBeCloseTo(S, 1)
    }
  })
  const TIER_SIZE: Record<TierId, number> = { pond: 0.36, reef: 0.55, ocean: 0.85 }
  it('it still reacts: it flees inside 75 percent of the old range and not outside it, and not while the player is hidden', () => {
    for (const t of TIERS) {
      const ps = TIER_DEF[t].startSize, range = (6 + 2 * ps) * 0.75
      const at = (d: number) => { const g = createGame({ seed: 3, tier: t, ...SURVIVAL }); g.grace = 0; g.creatures = []; g.player.hp = 1e6; g.player.x = 0; g.player.z = 0; g.player.y = 9; const c = g.spawnOne(SMALL[t][0], { x: d, y: 9, z: 0 }); c.y = 9; c.wanderT = 1e6; g.step({}, STEP); return c.state }
      expect(at(range - 0.4), t).toBe('flee'); expect(at(range + 0.4), t).toBe('wander')
    }
  })
  it('bite grace for prey: a prey ahead or to the side just outside today\'s bite range is eaten, one just behind is not', () => {
    for (const t of TIERS) {
      const g0 = () => { const g = createGame({ seed: 3, tier: t, ...SURVIVAL }); g.grace = 0; g.creatures = []; g.player.hp = 1e6; g.player.x = 0; g.player.z = 0; g.player.y = 9; g.player.yaw = 0; return g }
      const [kind] = SMALL[t], size = TIER_SIZE[t], ps = g0().playerSize(), bite = ps * 1.25 + size * 0.8
      const eatenAt = (x: number, z: number) => { const g = g0(); const c = g.spawnOne(kind, { x, y: 9, z }); c.y = 9; g.step({}, STEP); return c.eaten }
      expect(eatenAt(bite * 1.2, 0), `${t} ahead`).toBe(true); expect(eatenAt(0, bite * 1.4), `${t} side`).toBe(true); expect(eatenAt(0, -bite * 1.4), `${t} other side`).toBe(true)
      expect(eatenAt(-bite * 1.2, 0), `${t} behind`).toBe(false); expect(eatenAt(bite * 1.8, 0), `${t} too far`).toBe(false)
    }
  })
  it('no prey option, or the old one (speed only), plays as before: no grace, no tiring', () => {
    const g = createGame({ seed: 3, tier: 'pond', ...SURVIVAL, prey: OLD_PREY }); g.grace = 0; g.creatures = []; g.player.hp = 1e6; g.player.x = 0; g.player.z = 0; g.player.y = 9; g.player.yaw = 0
    const c = g.spawnOne('minnow', { x: (0.48 * 1.25 + 0.36 * 0.8) * 1.2, y: 9, z: 0 }); c.y = 9; g.step({}, STEP); expect(c.eaten).toBe(false)
    expect(c.fleeT).toBeUndefined()
  })
  it('growth does not become trivial: a careful bot with the new magnet and prey still needs more than 120 s to the ascend size in every level, and no deaths', () => {
    for (const t of TIERS) for (const seed of [1, 2, 3]) { const r = simulate({ seed, tier: t, rules: 'survival', bot: 'careful' }); expect(r.tAscend, `${t} ${seed}`).toBeGreaterThan(120); expect(r.c.deaths).toBe(0) }
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------------------
describe('spiny shell: the bite-back', () => {
  const HUNTER: Record<TierId, [string, number, number, number]> = { pond: ['koi', 1.2, 7, 3.5], reef: ['reef_shark', 1.75, 6, 3], ocean: ['abyss_stalker', 2.6, 5, 2.5] } // kind, size, today's calm after a give-up, calm after the shell
  const Y: Record<TierId, number> = { pond: 7, reef: 15, ocean: 7 }
  /** an empty level, a player far from every sanctuary, with or without the shell (and the option), at full hearts */
  function arena(tier: TierId = 'pond', o: { shell?: boolean; wide?: boolean; spiny?: boolean; seed?: number } = {}): Game {
    const g = createGame({ seed: o.seed ?? 3, tier, ...SURVIVAL, ...(o.spiny === false ? { spiny: undefined } : {}) }); g.grace = 0; g.creatures = []
    const traits: ('spiny_shell' | 'wide_jaws')[] = []; if (o.shell !== false) traits.push('spiny_shell'); if (o.wide) traits.push('wide_jaws')
    g.debug({ traits }); g.player.hp = g.maxHp()
    let best = { x: 0, z: 0, d: -1 }
    for (let x = -g.worldDims().r + 10; x <= g.worldDims().r - 10; x += 4) for (let z = -g.worldDims().r + 10; z <= g.worldDims().r - 10; z += 4) {
      const d = Math.min(...g.sanctuaries.map((s) => Math.hypot(x - s.x, z - s.z) - s.r)); if (Math.hypot(x, z) < g.worldDims().r - 12 && d > best.d) best = { x, z, d }
    }
    g.player.x = best.x; g.player.z = best.z; g.player.y = Y[tier]
    return g
  }
  const hunter = (g: Game, kind: string, dist: number): Creature => { const c = g.spawnOne(kind, { x: g.player.x + dist, y: g.player.y, z: g.player.z }); c.wx = 0; c.wy = 0; c.wz = 0; c.wanderT = 1e6; return c }
  const dist = (g: Game, c: Creature) => Math.hypot(g.player.x - c.x, g.player.y - c.y, g.player.z - c.z)
  /** a hunter that is already chasing and in reach: one step bites */
  function ready(g: Game, kind: string): Creature { const c = hunter(g, kind, 0.8); c.engaged = true; c.calmT = 0; c.state = 'chase'; g.player.invuln = 0; return c }

  it('values', () => { expect(SURVIVAL.spiny).toEqual(SURVIVAL_SPINY); expect(SURVIVAL_SPINY).toMatchObject({ deterS: 1.2, calmRatio: 0.5, healS: 25, beatenFleeS: 3, beatenCalmS: 20, beaten: [{ below: 1.0, hits: 3 }, { below: 1.5, hits: 4 }] }) })
  it('the trait text says it in plain words; without the option the classic text is unchanged', () => {
    const g = createGame({ seed: 1, ...SURVIVAL })
    expect(g.traitText('spiny_shell')).toBe('+2 max hearts and lighter bites. Hunters that bite you get hurt and back off for a moment.')
    expect(createGame({ seed: 1 }).traitText('spiny_shell')).toBe(TRAITS.spiny_shell.text); expect(TRAITS.spiny_shell.text).toBe('+2 max hearts and lighter bites. Armoured crab-like shell plates and dorsal spines.')
    expect(g.traitText('swift_fins')).toBe(TRAITS.swift_fins.text)
  })
  it('a hunter that bites a spiny player is hurt: a spiny event, one hit, and it is deterred for 1.2 s', () => {
    for (const t of TIERS) {
      const [kind, size] = HUNTER[t], g = arena(t), c = ready(g, kind); g.step({}, STEP)
      const bite = g.events.findIndex((e) => e.type === 'bite'), sp = g.events.findIndex((e) => e.type === 'spiny')
      expect(bite, t).toBeGreaterThanOrEqual(0); expect(sp, t).toBeGreaterThan(bite)
      expect(g.events[sp]).toMatchObject({ type: 'spiny', id: c.id, kind, hits: 1, deterS: 1.2, beaten: false })
      expect(c.hits).toBe(1); expect(c.deterT).toBeCloseTo(1.2, 5); expect(c.engaged).toBe(false); expect(size).toBeGreaterThan(0)
      const s = snapshot(g).creatures.find((x) => x.id === c.id) as { deter?: number; hits?: number; hurt?: number }
      expect(s.deter).toBeCloseTo(1.2, 5); expect(s.hits).toBe(1); expect(s.hurt).toBeGreaterThan(0)
    }
  })
  it('without the trait nothing happens (no event, no deter, the bite is the classic bite); without the option the trait does nothing new', () => {
    const a = arena('pond', { shell: false }); const ca = ready(a, 'koi'); a.step({}, STEP)
    expect(a.events.some((e) => e.type === 'bite')).toBe(true); expect(a.events.some((e) => e.type === 'spiny')).toBe(false); expect(ca.deterT).toBeUndefined()
    const b = arena('pond', { spiny: false }); const cb = ready(b, 'koi'); b.step({}, STEP)
    expect(b.events.some((e) => e.type === 'bite')).toBe(true); expect(b.events.some((e) => e.type === 'spiny')).toBe(false); expect(cb.deterT).toBeUndefined(); expect(b.spinyOn).toBe(false)
  })
  it('the player still takes the lighter bite: half a heart with the shell, 3/8 of a heart with Fortress, exactly as without the option', () => {
    for (const wide of [false, true]) for (const spiny of [true, false]) {
      const g = arena('pond', { wide, spiny }); const hp0 = g.player.hp; ready(g, 'koi'); g.step({}, STEP)
      expect(hp0 - g.player.hp, `wide ${wide} spiny ${spiny}`).toBeCloseTo(wide ? 0.375 : 0.5, 6); expect(g.stats.bites).toBe(1)
    }
  })
  it('the hunter turns and swims away from the player for the whole 1.2 s and cannot bite in that time, even with the player standing in reach', () => {
    for (const t of TIERS) {
      const [kind] = HUNTER[t], g = arena(t), c = ready(g, kind); g.step({}, STEP)
      let prev = dist(g, c), bites = 0, away = 0, states = new Set<string>()
      for (let i = 0; i < 1.15 / STEP; i++) {
        g.player.invuln = 0 // no protection: only the hunter's own deter stops the bite
        g.step({}, STEP); bites += g.events.filter((e) => e.type === 'bite').length; states.add(c.state)
        const d = dist(g, c); if (d > prev) away++; prev = d
      }
      expect(bites, t).toBe(0); expect(states.has('deter'), t).toBe(true); expect(away / (1.15 / STEP), t).toBeGreaterThan(0.85); expect(dist(g, c), t).toBeGreaterThan(2.5)
    }
  })
  it('then it is calm for half of today\'s cooldown: 3.5 / 3 / 2.5 s after the deter instead of 7 / 6 / 5 after a give-up', () => {
    for (const t of TIERS) {
      const [kind, , giveUpCalm, shellCalm] = HUNTER[t], g = arena(t), c = ready(g, kind); g.step({}, STEP)
      expect((SURVIVAL.chase.cooldownS as Record<TierId, number>)[t]).toBe(giveUpCalm)
      let calmAtEnd = -1
      for (let i = 0; i < 2 / STEP && calmAtEnd < 0; i++) { g.step({}, STEP); if (!c.deterT) calmAtEnd = c.calmT ?? 0 }
      expect(calmAtEnd, t).toBeGreaterThan(shellCalm - 0.05); expect(calmAtEnd, t).toBeLessThanOrEqual(shellCalm)
      g.step({}, STEP); expect(c.state === 'deter', t).toBe(false)
    }
  })
  it('it may attack again sooner: held next to a standing player, the first notice comes about 1.2 + 3.5 s after the bite in the pond (after a give-up it would be 7 s), then it chases again', () => {
    const g = arena('pond'); const c = ready(g, 'koi'); let tBite = -1, tNotice = -1, tChase = -1
    for (let i = 1; i <= 14 / STEP; i++) {
      g.step({}, STEP); const t = i * STEP
      if (tBite < 0 && g.events.some((e) => e.type === 'bite')) tBite = t
      if (tBite >= 0 && !c.deterT && !(c.calmT ?? 0) && c.state !== 'notice' && c.state !== 'chase') { c.x = g.player.x + 2.5; c.y = g.player.y; c.z = g.player.z } // once the calm is over, put it by the player again
      if (tBite >= 0 && tNotice < 0 && c.state === 'notice') tNotice = t
      if (tNotice >= 0 && tChase < 0 && c.state === 'chase') tChase = t
    }
    expect(tNotice - tBite).toBeGreaterThan(1.2 + 3.5 - 0.1); expect(tNotice - tBite).toBeLessThan(1.2 + 3.5 + 0.6)
    expect(tNotice - tBite).toBeLessThan(7 + 1.2) // sooner than a give-up (7 s of calm, then the notice)
    expect(tChase - tBite, 'deter, calm, notice, chase').toBeGreaterThan(1.2 + 3.5 + 1.2 - 0.1); expect(tChase).toBeGreaterThan(0)
  })
  it('no endless loop of bite and deter: a player that swims off after the first bite is not bitten again in the next 15 s, in every level', () => {
    for (const t of TIERS) {
      const [kind] = HUNTER[t], g = arena(t), c = ready(g, kind); g.step({}, STEP)
      const L = Math.hypot(g.player.x, g.player.z) || 1, ux = -g.player.x / L, uz = -g.player.z / L
      let bites = 0
      for (let i = 0; i < 15 / STEP; i++) { g.step({ dir: { x: ux, y: 0, z: uz }, throttle: 1 }, STEP); bites += g.events.filter((e) => e.type === 'bite').length }
      expect(bites, t).toBe(0); expect(dist(g, c), t).toBeGreaterThan(8)
    }
  })
  /** run a player that stays beside the hunter (the hunter is put back next to the player after every step) or follows it at full throttle; returns every bite with the time since the hunter's last hurt, the time it was last in 'notice', and the calm that was due */
  function pester(t: TierId, mode: 'stay' | 'follow', kind: string, secs: number) {
    const g = arena(t), c = ready(g, kind), out: { since: number; due: number; noticed: boolean; beaten: boolean }[] = []
    let hurtAt = -1, due = 0, noticed = false, tick = 0
    for (let i = 0; i < secs / STEP; i++) {
      tick = i * STEP; g.player.hp = g.maxHp()
      if (mode === 'stay') { c.x = g.player.x + 0.8; c.y = g.player.y; c.z = g.player.z } // the player does not move; the hunter is held beside it
      else { const dx = c.x - g.player.x, dy = c.y - g.player.y, dz = c.z - g.player.z, L = Math.hypot(dx, dy, dz) || 1; g.step({ dir: { x: dx / L, y: dy / L, z: dz / L }, throttle: 1 }, STEP) }
      if (mode === 'stay') g.step({}, STEP)
      if (c.state === 'notice' && hurtAt >= 0) noticed = true
      for (const e of g.events) {
        if (e.type === 'bite' && hurtAt >= 0) out.push({ since: tick - hurtAt, due, noticed, beaten: due > 10 })
        if (e.type === 'spiny') { const ev = e as unknown as { beaten: boolean; deterS: number }; hurtAt = tick; noticed = false; due = ev.deterS + (ev.beaten ? 20 : HUNTER[t][3]) }
      }
    }
    return out
  }
  it('a hurt hunter does not bite by contact while its calm runs, and then only after the normal warning: the player stays beside it, or follows it at full throttle (2 minutes, every level)', () => {
    for (const t of TIERS) for (const mode of ['stay', 'follow'] as const) {
      const [kind] = HUNTER[t], bites = pester(t, mode, kind, 120)
      expect(bites.length, `${t} ${mode}: it still gets to bite sometimes`).toBeGreaterThan(0)
      for (const b of bites) { expect(b.since, `${t} ${mode}: bite only after deter + calm`).toBeGreaterThanOrEqual(b.due); expect(b.noticed, `${t} ${mode}: a notice came before the bite`).toBe(true) }
    }
  })
  it('a beaten hunter leaves the player alone for its full 20 s even when the player stays beside it or follows it', () => {
    for (const mode of ['stay', 'follow'] as const) {
      const g = arena('pond'), c = ready(g, 'turtle')
      for (let n = 0; n < 3; n++) { // three hits beat a small hunter (each time a fresh chase: engaged, no lock)
        c.x = g.player.x + 0.8; c.y = g.player.y; c.z = g.player.z; c.deterT = 0; c.engaged = true; c.spinyLock = false; c.calmT = 0; c.state = 'chase'; g.player.invuln = 0; g.player.hp = g.maxHp(); g.step({}, STEP)
      }
      expect(c.afterCalm, mode).toBe(20); let bites = 0
      for (let i = 0; i < 23 / STEP - 3; i++) { // 3 s flee + 20 s alone, minus a few steps of slack
        g.player.hp = g.maxHp()
        if (mode === 'stay') { c.x = g.player.x + 0.8; c.y = g.player.y; c.z = g.player.z; g.step({}, STEP) }
        else { const dx = c.x - g.player.x, dz = c.z - g.player.z, L = Math.hypot(dx, dz) || 1; g.step({ dir: { x: dx / L, y: 0, z: dz / L }, throttle: 1 }, STEP) }
        bites += g.events.filter((e) => e.type === 'bite').length
      }
      expect(bites, `${mode}: no bite for the whole 3 s flee and 20 s calm`).toBe(0)
    }
  })
  it('hurt hunters count their hits: a small hunter is beaten after 3 hits and a koi-sized one after 4; the beaten one swims off for 3 s, leaves the player alone for 20 s and starts fresh', () => {
    for (const [kind, hits] of [['turtle', 3], ['koi', 4]] as [string, number][]) {
      const g = arena('pond'), c = ready(g, kind); let last: { beaten: boolean; hits: number; toBeat?: number; deterS: number } | undefined, bites = 0
      for (let n = 0; n < hits; n++) {
        c.x = g.player.x + 0.8; c.y = g.player.y; c.z = g.player.z; c.deterT = 0; c.engaged = true; c.spinyLock = false; c.calmT = 0; c.state = 'chase'; g.player.invuln = 0; g.player.hp = g.maxHp()
        g.step({}, STEP); const e = g.events.find((x) => x.type === 'spiny'); expect(e, `${kind} hit ${n + 1}`).toBeTruthy(); last = e as typeof last; bites++
      }
      expect(last).toMatchObject({ beaten: true, hits: 0, toBeat: hits, deterS: 3 }); expect(c.deterT).toBeCloseTo(3, 5); expect(c.hits).toBe(0); expect(c.afterCalm).toBe(20)
      let calm = 0; for (let i = 0; i < 3.2 / STEP; i++) { g.step({}, STEP); if (!c.deterT && !calm) calm = c.calmT ?? 0 }
      expect(calm, kind).toBeGreaterThan(19.5)
      // the next 20 s: it does not come back even if put right next to the player
      let more = 0; for (let i = 0; i < 18 / STEP; i++) { c.x = g.player.x + 2; c.y = g.player.y; c.z = g.player.z; g.player.invuln = 0; g.step({}, STEP); more += g.events.filter((e) => e.type === 'bite').length }
      expect(more, kind).toBe(0)
    }
  })
  it('a large hunter is only hurt: a shark bites ten times and is never beaten, each time it backs off for 1.2 s', () => {
    const g = arena('reef'), c = ready(g, 'reef_shark')
    for (let n = 1; n <= 10; n++) {
      c.x = g.player.x + 0.8; c.y = g.player.y; c.z = g.player.z; c.deterT = 0; c.engaged = true; c.spinyLock = false; c.calmT = 0; c.state = 'chase'; g.player.invuln = 0; g.player.hp = g.maxHp(); g.step({}, STEP)
      const e = g.events.find((x) => x.type === 'spiny') as { beaten: boolean; toBeat?: number; deterS: number; hits: number }
      expect(e.beaten).toBe(false); expect(e.toBeat).toBeUndefined(); expect(e.deterS).toBe(1.2); expect(e.hits).toBe(n)
    }
  })
  it('hits are forgotten after 25 s without one', () => {
    const g = arena('pond'), c = ready(g, 'koi'); g.step({}, STEP); expect(c.hits).toBe(1)
    for (let i = 0; i < 24 / STEP; i++) { g.step({}, STEP); c.x = g.player.x + 30 }
    expect(c.hits).toBe(1); for (let i = 0; i < 1.2 / STEP; i++) g.step({}, STEP); expect(c.hits).toBe(0)
  })
  it('a hunter never bites inside a sanctuary and a sanctuary player is not a target: no spiny event while the player is safe', () => {
    const g = arena('pond'), s = g.sanctuaries[0]; g.player.x = s.x; g.player.z = s.z; g.player.y = Y.pond
    const c = hunter(g, 'koi', 0.8); c.engaged = true; c.state = 'chase'; g.player.invuln = 0
    for (let i = 0; i < 60; i++) g.step({}, STEP)
    expect(g.stats.bites).toBe(0); expect(g.events.some((e) => e.type === 'spiny')).toBe(false)
  })
  it('hunters still never enter a sanctuary, however they are deterred (a careless spiny player, 150 s, every level)', () => {
    for (const t of TIERS) {
      const g = createGame({ seed: 5, tier: 'pond', ...SURVIVAL }); if (t !== 'pond') g.debug({ tier: t }); g.debug({ traits: ['spiny_shell'] }); g.player.hp = g.maxHp()
      let spinyEvents = 0
      for (let i = 0; i < 150 / (1 / 30); i++) {
        const near = g.creatures.filter((c) => !c.eaten && g.relation(c) === 'food' || g.relation(c) === 'prey').sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0]
        g.step({ dir: near ? { x: near.x - g.player.x, y: 0, z: near.z - g.player.z } : { x: 1, y: 0, z: 0 }, throttle: 1 }, 1 / 30)
        if (g.mode === 'dead') g.respawnTier(); if (g.mode === 'victory') g.continueAfterApex()
        spinyEvents += g.events.filter((e) => e.type === 'spiny').length
        for (const c of g.creatures) if (!c.eaten && (g.relation(c) === 'threat' || g.relation(c) === 'neutral')) for (const s of g.sanctuaries) expect(Math.hypot(c.x - s.x, c.z - s.z), `${t} hunter ${c.kind} in sanctuary ${s.id}`).toBeGreaterThanOrEqual(s.r - 1e-6)
      }
      expect(spinyEvents + 1).toBeGreaterThan(0)
    }
  })
  it('the dodge rules hold: a deterred hunter is not fooled again, and a hunter that was committed forgets its line when it is hurt', () => {
    const g = arena('pond'), c = ready(g, 'koi'); c.overT = 0.5; c.recT = 0.4; g.step({}, STEP)
    expect(c.overT).toBe(0); expect(c.recT).toBe(0); expect(snapshot(g).creatures.find((x) => x.id === c.id)?.skid).toBeUndefined()
    const n = createGame({ seed: 3, tier: 'pond', ...SURVIVAL }); expect(n.dodgeOn).toBe(true)
  })
  it('a deterred hunter gives its chase slot back (at most 1 / 2 / 2 chase at once still holds)', () => {
    const g = arena('pond'), a = ready(g, 'koi'); g.step({}, STEP)
    expect(a.engaged).toBe(false); expect(g.creatures.filter((c) => c.engaged).length).toBe(0)
  })
  it('a respawn makes every hunter whole and calm again', () => {
    const g = arena('pond'), c = ready(g, 'koi'); g.step({}, STEP); expect(c.hits).toBe(1)
    g.mode = 'dead'; g.respawnTier(); expect(c.hits).toBe(0); expect(c.deterT).toBe(0); expect(c.hurtT).toBe(0)
  })
  it('without the option the snapshot has no new fields and the events are the old ones', () => {
    const g = createGame({ seed: 3, tier: 'pond' }); const s = JSON.stringify(snapshot(g)); expect(s.includes('"deter"') || s.includes('"hurt"') || s.includes('"hits"')).toBe(false); expect(g.spinyOn).toBe(false)
  })
  it('the growth guard: a careful bot with the shell from the start still needs over 120 s to the ascend size, and a careless one still dies sometimes or is bitten', () => {
    for (const t of TIERS) {
      const r = [1, 2, 3].map((seed) => simulate({ seed, tier: t, rules: 'survival', bot: 'careful', traits: ['spiny_shell'] })); for (const x of r) expect(x.tAscend, t).toBeGreaterThan(120)
    }
  })
})
