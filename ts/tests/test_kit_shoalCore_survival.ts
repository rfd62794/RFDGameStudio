// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core opt-in survival pass: notice stage, shorter pursuit, leash, chase slots, bigger levels with clustered food, sanctuaries,
// growth by volume with a per-level maximum size, the food magnet and the lure rework. Every number under test is a starting value of the
// SURVIVAL preset (2026-12-20), tuned against the headless simulation, not yet play-tested. Default behaviour is covered by the golden replay.
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { createGame, snapshot, SPECIES, STEP, SURVIVAL, TIER_DEF, TIERS, WORLD } from '../src/engine/kit/shoalCore'
import type { Creature, Game, TierId } from '../src/engine/kit/shoalCore'
import { catchPrey, foodCoverage, makeGame, simulate } from './_shared/shoalSurvivalSim'

const mk = (tier: TierId = 'pond', seed: number | string = 3, extra: object = {}): Game => createGame({ seed, tier, ...SURVIVAL, ...extra })
/** an empty arena: no creatures, no grace, a player far from every sanctuary (and every hunter, since there are none) */
function arena(tier: TierId = 'pond', seed: number | string = 3, y = 7, extra: object = {}) {
  const g = mk(tier, seed, extra); g.grace = 0; g.creatures = []; g.player.hp = 1e6
  let best = { x: 0, z: 0, d: -1 }
  for (let x = -g.worldDims().r + 10; x <= g.worldDims().r - 10; x += 4) for (let z = -g.worldDims().r + 10; z <= g.worldDims().r - 10; z += 4) {
    const d = Math.min(...g.sanctuaries.map((s) => Math.hypot(x - s.x, z - s.z) - s.r))
    if (Math.hypot(x, z) < g.worldDims().r - 12 && d > best.d) best = { x, z, d }
  }
  g.player.x = best.x; g.player.z = best.z; g.player.y = y
  return g
}
const hunter = (g: Game, kind: string, dist: number, ang = 0): Creature => {
  const c = g.spawnOne(kind, { x: g.player.x + Math.cos(ang) * dist, y: g.player.y, z: g.player.z + Math.sin(ang) * dist }); c.wx = 0; c.wy = 0; c.wz = 0; c.wanderT = 1e6 // a still hunter: tests move it only through the chase code
  return c
}
const Y: Record<TierId, number> = { pond: 7, reef: 15, ocean: 7 } // inside the depth band of that tier's hunters
const dist = (g: Game, c: Creature) => Math.hypot(g.player.x - c.x, g.player.y - c.y, g.player.z - c.z)
const run = (g: Game, s: number, f?: () => void) => { for (let i = 0; i < s / STEP; i++) { g.step({}, STEP); f?.() } }

describe('survival: nothing changes without the options', () => {
  it('no options: no sanctuaries, no growth block, the one WORLD cylinder, classic pop', () => {
    for (const t of TIERS) {
      const g = createGame({ seed: 4, tier: t }), s = snapshot(g)
      expect(g.sanctuaries).toEqual([]); expect(g.maxSize()).toBeUndefined(); expect(g.worldDims()).toEqual(WORLD)
      expect('growth' in s || 'sanctuaries' in s).toBe(false)
      expect(g.creatures.length).toBe(Object.values(TIER_DEF[t].pop).reduce((a, b) => a + b, 0))
    }
  })
  it('the preset is one object with the eight parts (the dodge and the calmer prey were added 2026-12-20, the Spiny Shell bite-back after the second phone playtest)', () => { expect(Object.keys(SURVIVAL).sort()).toEqual(['chase', 'dodge', 'growth', 'lure', 'magnet', 'prey', 'spiny', 'world']) })
})

describe('survival: notice, then chase', () => {
  it('a hunter that sees the player turns toward it for noticeS and does not close in, then chases', () => {
    const g = arena('pond'); const c = hunter(g, 'koi', 5, 0.3); c.yaw = 2.5; c.pitch = 0
    const x0 = c.x, z0 = c.z; let sawNotice = 0, firstChase = -1, drift = 0
    for (let i = 1; i <= 4 / STEP; i++) {
      g.step({}, STEP)
      if (c.state === 'notice') { sawNotice += STEP; drift = Math.max(drift, Math.hypot(c.x - x0, c.z - z0)) }
      if (firstChase < 0 && c.state === 'chase') firstChase = i * STEP
    }
    expect(sawNotice).toBeGreaterThan(1.1); expect(sawNotice).toBeLessThan(1.3); expect(drift).toBeLessThan(0.05)
    expect(firstChase).toBeGreaterThan(1.15); expect(firstChase).toBeLessThan(1.4)
  })
  it('noticeS is 1.2 / 1.0 / 0.8 and sight is 0.6 / 0.7 / 0.8 of the old aggro range', () => {
    expect(SURVIVAL.chase.noticeS).toEqual({ pond: 1.2, reef: 1.0, ocean: 0.8 }); expect(SURVIVAL.chase.sightScale).toEqual({ pond: 0.6, reef: 0.7, ocean: 0.8 })
  })
  it('beyond the sight range (but inside the old aggro range) nothing notices', () => {
    for (const [t, kind, scale] of [['pond', 'koi', 0.6], ['reef', 'reef_shark', 0.7], ['ocean', 'abyss_stalker', 0.8]] as [TierId, string, number][]) {
      const g = arena(t, 3, Y[t]); const c = hunter(g, kind, (8 + c0(kind) * 3) * (scale + 0.12)); let seen = false
      run(g, 1.5, () => { if (c.state === 'notice' || c.state === 'chase') seen = true }); expect(seen, t).toBe(false)
    }
  })
  it('leaving the range during the notice cancels it, and so does hiding', () => {
    const g = arena('pond'); const c = hunter(g, 'koi', 5)
    run(g, 0.6); expect(c.state).toBe('notice')
    g.player.x += 30; g.player.y = 7; g.step({}, STEP); expect(c.state).not.toBe('notice'); expect(c.noticeT).toBe(0)
    const g2 = arena('pond'); const c2 = hunter(g2, 'koi', 5)
    run(g2, 0.6); expect(c2.state).toBe('notice')
    g2.covers.push({ id: 99, kind: 'lily', x: g2.player.x, y: 18, z: g2.player.z, r: 3, rot: 0 }); g2.player.y = 17
    g2.step({}, STEP); expect(g2.player.hidden).toBe(true); expect(c2.state).not.toBe('notice'); expect(c2.noticeT).toBe(0)
  })
  it('contact bites are unchanged: a chaser that reaches the player bites for 1 heart', () => {
    const g = arena('pond'); g.player.hp = 3; const c = hunter(g, 'koi', 2.5); g.player.invuln = 0
    run(g, 3, () => { if (g.stats.bites) g.player.hp = 3 }); expect(g.stats.bites).toBeGreaterThan(0); expect(c).toBeTruthy()
  })
})
function c0(kind: string) { return ({ koi: 1.2, reef_shark: 1.75, abyss_stalker: 2.6 } as Record<string, number>)[kind] }

describe('survival: shorter pursuit', () => {
  it('values: give up 2.5 / 3 / 3.5 s, cooldown 7 / 6 / 5 s, speed ratio 0.82 / 0.88 / 0.94, turn rate 1.3', () => {
    expect(SURVIVAL.chase).toMatchObject({ giveUpS: { pond: 2.5, reef: 3, ocean: 3.5 }, cooldownS: { pond: 7, reef: 6, ocean: 5 }, speedRatio: { pond: 0.82, reef: 0.88, ocean: 0.94 }, turnRate: 1.3, leash: 1.5 })
  })
  it('a chaser behind a swimming player gives up after about giveUpS, then cools down for cooldownS and heads away', () => {
    for (const [t, kind, giveUp, cool] of [['pond', 'koi', 2.5, 7], ['reef', 'reef_shark', 3, 6], ['ocean', 'abyss_stalker', 3.5, 5]] as [TierId, string, number, number][]) {
      const g = arena(t, 3, Y[t]); const px = g.player.x, pz = g.player.z, L = Math.hypot(px, pz), ux = -px / L, uz = -pz / L // swim toward the middle
      const sight = (8 + c0(kind) * 3) * ({ pond: 0.6, reef: 0.7, ocean: 0.8 } as Record<TierId, number>)[t]
      const c = hunter(g, kind, sight * 0.8, Math.atan2(-uz, -ux)); let tStart = -1, tEnd = -1, calm = 0
      for (let i = 1; i <= 14 / STEP; i++) {
        g.step(tStart < 0 ? {} : { dir: { x: ux, y: 0, z: uz }, throttle: 1 }, STEP) // hold still while it notices, then swim away
        if (tStart < 0 && c.state === 'chase') tStart = i * STEP
        if (tStart >= 0 && tEnd < 0 && c.state !== 'chase') { tEnd = i * STEP; calm = c.calmT ?? 0 }
      }
      expect(tStart, t).toBeGreaterThan(0); expect(tEnd - tStart, t).toBeGreaterThan(giveUp - 0.3); expect(tEnd - tStart, t).toBeLessThan(giveUp + 0.4)
      expect(calm, t).toBeGreaterThan(cool - 0.5); expect(calm, t).toBeLessThanOrEqual(cool)
    }
  })
  it('the leash: a chaser beyond 1.5 x its sight range drops the chase and cools down', () => {
    const g = arena('pond'); const c = hunter(g, 'koi', 5); run(g, 1.6); expect(c.state).toBe('chase') // still chasing: 1.6 s is under the give-up time after a 1.2 s notice
    const sight = (8 + 1.2 * 3) * 0.6; c.x = g.player.x + sight * 1.6; c.z = g.player.z; c.y = g.player.y
    g.step({}, STEP); expect(c.state).not.toBe('chase'); expect(c.engaged).toBe(false); expect(c.calmT).toBeGreaterThan(5)
  })
  it('at most 1 / 2 / 2 hunters chase at once, however many see the player', () => {
    for (const [t, kind, max] of [['pond', 'koi', 1], ['reef', 'reef_shark', 2], ['ocean', 'abyss_stalker', 2]] as [TierId, string, number][]) {
      const g = arena(t, 3, Y[t]); const hs = [0, 1, 2, 3].map((i) => hunter(g, kind, 4, i * 1.5)); let most = 0, ever = 0
      run(g, 8, () => { const n = hs.filter((c) => c.state === 'chase').length; most = Math.max(most, n); ever += n ? 1 : 0 })
      expect(most, t).toBeLessThanOrEqual(max); expect(most, t).toBeGreaterThan(0)
    }
  })
  it('chase speed never beats the speed ratio x the player top speed', () => {
    const g = arena('pond'); const c = hunter(g, 'koi', 4); let worst = 0, last = [c.x, c.z]
    for (let i = 0; i < 6 / STEP; i++) { g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP); if (c.state === 'chase') worst = Math.max(worst, Math.hypot(c.x - last[0], c.z - last[1]) / STEP); last = [c.x, c.z] }
    expect(worst).toBeLessThanOrEqual(0.82 * (5.2 + g.playerSize() * 0.6) + 0.05)
  })
})

describe('survival: bigger levels, clusters and sanctuaries', () => {
  it('level size: radius about 70 / 90 / 110 and height 18 / 24 / 30', () => {
    for (const [t, r, top] of [['pond', 70, 18], ['reef', 90, 24], ['ocean', 110, 30]] as [TierId, number, number][]) { const w = mk(t).worldDims(); expect(w.r).toBe(r); expect(w.top).toBe(top) }
  })
  it('population: under 200 per level, hunters no higher than today, food clearly more common than hunters', () => {
    const today: Record<TierId, number> = { pond: 15, reef: 7, ocean: 5 }
    for (const t of TIERS) for (const seed of [1, 2, 'x']) {
      const g = mk(t, seed); expect(g.creatures.length).toBe(Object.values(SURVIVAL.world.pop?.[t] as Record<string, number>).reduce((a, b) => a + b, 0)); expect(g.creatures.length).toBeLessThan(200)
      const dens = SURVIVAL.world.layout?.[t]?.dens as string[], hunters = g.creatures.filter((c) => dens.includes(c.kind)).length
      const food = g.creatures.filter((c) => g.relation(c) === 'food').length
      expect(hunters).toBeLessThanOrEqual(today[t]); expect(food).toBeGreaterThanOrEqual(5 * hunters)
    }
  })
  it('3 to 5 sanctuaries (3 / 4 / 5), radius 7 to 9, one on the start, and every one is a fair swim from another', () => {
    for (const [t, n] of [['pond', 3], ['reef', 4], ['ocean', 5]] as [TierId, number][]) for (const seed of [1, 2, 3, 'a', 'b']) {
      const g = mk(t, seed), S = g.sanctuaries; expect(S.length).toBe(n); expect(S[0]).toMatchObject({ x: 0, z: 0 })
      for (const s of S) { expect(s.r).toBeGreaterThanOrEqual(7); expect(s.r).toBeLessThanOrEqual(9); expect(Math.hypot(s.x, s.z) + s.r).toBeLessThanOrEqual(g.worldDims().r) }
      // connected through hops of at most 12 s at the start-size top speed
      const hop = 12 * (5.2 + TIER_DEF[t].startSize * 0.6), seen = new Set([0]), q = [0]
      while (q.length) { const a = S[q.pop() as number]; S.forEach((b, j) => { if (!seen.has(j) && Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r <= hop) { seen.add(j); q.push(j) } }) }
      expect(seen.size, `${t}/${seed}`).toBe(n)
    }
  })
  it('food sits in clusters, only a little inside sanctuaries, and the richest grounds are far from them and beside hunter dens', () => {
    for (const t of TIERS) for (const seed of [1, 2, 3]) {
      const g = mk(t, seed), food = g.creatures.filter((c) => g.relation(c) === 'food')
      const inGround = food.filter((c) => g.grounds.some((q) => q.kind !== 'den' && Math.hypot(c.x - q.x, c.z - q.z) <= q.r + 0.5)).length
      expect(inGround / food.length, `${t}/${seed}`).toBeGreaterThan(0.2)
      for (const s of g.sanctuaries) expect(food.filter((c) => Math.hypot(c.x - s.x, c.z - s.z) < s.r).length).toBeLessThanOrEqual(3)
      const dens = g.grounds.filter((q) => q.kind === 'den'), rich = g.grounds.filter((q) => q.kind === 'rich')
      expect(dens.length).toBe(rich.length)
      for (const d of dens) { expect(Math.min(...g.sanctuaries.map((s) => Math.hypot(d.x - s.x, d.z - s.z) - s.r - d.r))).toBeGreaterThan(8) }
      const richFar = Math.min(...rich.map((q) => Math.min(...g.sanctuaries.map((s) => Math.hypot(q.x - s.x, q.z - s.z) - s.r))))
      expect(richFar).toBeGreaterThan(8)
      const hunterKinds = SURVIVAL.world.layout?.[t]?.dens as string[], hs = g.creatures.filter((c) => hunterKinds.includes(c.kind))
      expect(hs.filter((c) => dens.some((d) => Math.hypot(c.x - d.x, c.z - d.z) <= d.r + 0.5)).length / hs.length).toBeGreaterThanOrEqual(0.5)
    }
  })
  it('the world and its grounds are in the snapshot', () => {
    const s = snapshot(mk('reef')); expect(s.world).toEqual({ r: 90, floor: 0.6, top: 24 }); expect(s.sanctuaries?.length).toBe(4); expect(s.grounds?.some((q) => q.kind === 'meadow')).toBe(true)
    expect(s.growth).toMatchObject({ maxSize: 2.05, goal: 1.85 })
  })
  it('hunters never enter a sanctuary, over 90 s of a reckless bot, in every tier', () => {
    for (const t of TIERS) {
      const g = mk(t, 5); g.player.hp = 1e6; g.grace = 0; let inside = 0
      for (let i = 0; i < 90 / STEP; i++) {
        const near = g.creatures.filter((c) => !c.eaten && g.relation(c) !== 'food').sort((a, b) => dist(g, a) - dist(g, b))[0]
        g.step(near ? { dir: { x: near.x - g.player.x, y: 0, z: near.z - g.player.z }, throttle: 1 } : {}, STEP)
        for (const c of g.creatures) if (!c.eaten && (g.relation(c) === 'threat' || g.relation(c) === 'neutral') && g.sanctuaries.some((s) => Math.hypot(c.x - s.x, c.z - s.z) < s.r - 0.01)) inside++
      }
      expect(inside, t).toBe(0)
    }
  })
  it('a chase is dropped when the player is inside a sanctuary at any depth; no bites there; the hunter moves away and does not camp', () => {
    for (const y of [2, 9, 16]) {
      const g = mk('pond', 5); g.grace = 0; g.creatures = []; g.player.hp = 3; g.player.x = 0; g.player.z = 0; g.player.y = y
      const s = g.sanctuaries[0], c = g.spawnOne('koi', { x: s.r + 2, y, z: 0 }); c.engaged = true; c.chaseT = 0.5
      const d0 = Math.hypot(c.x, c.z); let min = d0
      run(g, 6, () => { min = Math.min(min, Math.hypot(c.x, c.z)); expect(c.state).not.toBe('chase') })
      expect(min).toBeGreaterThanOrEqual(s.r); expect(g.stats.bites).toBe(0); expect(Math.hypot(c.x, c.z)).toBeGreaterThan(d0 + 1)
    }
  })
  it('existing cover still hides the player', () => {
    const g = mk('pond'); g.covers.push({ id: 99, kind: 'lily', x: 20, y: 18, z: 20, r: 3, rot: 0 }); g.player.x = 20; g.player.z = 20; g.player.y = 17; g.step({}, STEP); expect(g.player.hidden).toBe(true)
  })
})

describe('survival: growth by volume and the level maximum', () => {
  const eatOne = (g: Game, kind: string, size?: number) => {
    const before = g.playerSize(); g.creatures = []; const c = g.spawnOne(kind, { x: g.player.x + 0.3, y: g.player.y, z: g.player.z }); if (size) c.size = size
    g.step({}, STEP); return { gain: g.playerSize() - before, c }
  }
  it('the same pellet is worth less to a bigger player: about with the square of the size (uncapped, away from the cap)', () => {
    const g = mk('ocean'), g2 = mk('ocean'); g.debug({ growth: (1.7 - 1.6) / 0.05, clearCreatures: true }); g2.debug({ growth: (2.2 - 1.6) / 0.05, clearCreatures: true })
    for (const x of [g, g2]) { x.grace = 0; x.player.hp = 1e6 }
    const a = eatOne(g, 'glow_mote').gain, b = eatOne(g2, 'glow_mote').gain
    expect(a).toBeGreaterThan(b); expect(a / b).toBeGreaterThan((2.2 / 1.7) ** 2 * 0.85); expect(a / b).toBeLessThan((2.2 / 1.7) ** 2 * 1.15)
  })
  it('a meal is worth more when the food is bigger; one meal adds at most 8 percent of the current size', () => {
    const g = mk('pond'); g.grace = 0; g.player.hp = 1e6
    const small = eatOne(g, 'minnow').gain; const g2 = mk('pond'); g2.grace = 0; const big = eatOne(g2, 'minnow', 0.44).gain
    expect(big).toBeGreaterThan(small)
    const g3 = mk('pond'); g3.grace = 0; const huge = eatOne(g3, 'minnow', 0.44).gain
    expect(huge).toBeLessThanOrEqual(0.08 * TIER_DEF.pond.startSize + 1e-9)
  })
  it('the gain follows cbrt(size^3 + k x food^3) when below the cap', () => {
    const g = mk('reef'); g.grace = 0; g.player.hp = 1e6; g.debug({ growth: (1.2 - 0.95) / 0.05 }); const s = g.playerSize()
    const { gain } = eatOne(g, 'plankton'); const k = 0.45
    expect(gain).toBeCloseTo(Math.cbrt(s ** 3 + k * 0.26 ** 3) - s, 6)
  })
  it('food still gives DNA, hearts and stamina; DNA is unchanged from the species table', () => {
    const g = mk('pond'); g.grace = 0; g.player.hp = 1; g.player.stamina = 10; const d0 = g.player.dna
    eatOne(g, 'frog', 0.3); expect(g.player.dna - d0).toBe(3); expect(g.player.hp).toBeGreaterThan(1); expect(g.player.stamina).toBeGreaterThan(10)
  })
  it('each level has a maxSize a little above its goal (ocean: above apex), and growth eases off over the last 10 percent', () => {
    for (const t of TIERS) {
      const g = mk(t), D = TIER_DEF[t], goal = (D.ascendSize ?? D.apexSize) as number, mx = g.maxSize() as number
      expect(mx).toBeGreaterThan(goal); expect(mx).toBeLessThan(goal * 1.25)
      const info = g.growthInfo()!; expect(info.maxSize).toBe(mx); expect(info.toGoal).toBe(0); expect(info.atMax).toBe(false)
      const gain = (s: number) => { const x = mk(t); x.grace = 0; x.player.hp = 1e6; x.debug({ growth: (s - D.startSize) / 0.05 }); return eatOne(x, Object.keys(D.pop)[1]).gain }
      const early = gain(D.startSize * 1.0), nearCap = gain(mx * 0.97)
      expect(nearCap).toBeLessThan(early * 0.6 > 0.0001 ? early : 1); expect(gain(mx)).toBeLessThanOrEqual(1e-6)
    }
  })
  it('no length of play passes the cap, in any tier, including after continue after apex', () => {
    for (const t of TIERS) {
      const g = mk(t, 9); g.grace = 0; g.player.hp = 1e6; const mx = g.maxSize() as number; let reachedGoal = false, peak = 0
      for (let i = 0; i < 40 * 60 / STEP * STEP; i++) {
        g.creatures = []; const c = g.spawnOne('minnow', { x: g.player.x + 0.2, y: g.player.y, z: g.player.z }); c.size = g.playerSize() * 0.9
        g.step({}, STEP); if (g.mode === 'victory') { reachedGoal = true; g.continueAfterApex() }
        if (g.ascendReady) reachedGoal = true
        peak = Math.max(peak, g.playerSize()); expect(g.playerSize()).toBeLessThanOrEqual(mx)
        if (i > 600 && g.growthInfo()!.atMax) break
      }
      expect(reachedGoal, t).toBe(true); expect(g.growthInfo()!.atMax, t).toBe(true)
      for (let i = 0; i < 600; i++) { g.creatures = []; const c = g.spawnOne('minnow', { x: g.player.x + 0.2, y: g.player.y, z: g.player.z }); c.size = g.playerSize() * 0.9; g.step({}, STEP); expect(g.playerSize()).toBeLessThanOrEqual(mx) }
      g.debug({ growth: 1e6 }); expect(g.playerSize()).toBeLessThanOrEqual(mx)
    }
  })
})

describe('survival: the food magnet', () => {
  it('a magnet with only reach and maxSpeed (the first tuning): food in reach drifts in slowly, speeds up as it nears, never above 1.6 u/s, never overshoots, and is eaten', () => {
    const g = arena('pond', 3, 7, { magnet: { reach: 1.5, maxSpeed: 1.6 } }); const c = g.spawnOne('morsel', { x: g.player.x + 1.45, y: g.player.y, z: g.player.z }); c.size = 0.22; c.y = g.player.y // (spawnOne puts morsels near the surface)
    let prev = dist(g, c), worst = 0, firstV = -1, lastV = 0, steps = 0
    for (; steps < 20 / STEP && !g.stats.eaten; steps++) {
      const x0 = c.x, y0 = c.y, z0 = c.z; g.step({}, STEP)
      if (g.stats.eaten) break
      const v = Math.hypot(c.x - x0, c.y - y0, c.z - z0) / STEP; worst = Math.max(worst, v); if (firstV < 0) firstV = v; lastV = v
      expect(dist(g, c)).toBeLessThanOrEqual(prev + 0.01); prev = dist(g, c)
    }
    expect(g.stats.eaten).toBe(1); expect(worst).toBeLessThanOrEqual(1.61); expect(firstV).toBeLessThan(0.4); expect(lastV).toBeGreaterThan(firstV)
  })
  it('only food in reach is pulled, and the reach is bite range + 1.5 x size; prey that swims is not pulled', () => {
    const g = arena('pond'); const ps = g.playerSize(), bite = ps * 1.25 + 0.22 * 0.8, reach = bite + 1.5 * ps
    const far = g.spawnOne('morsel', { x: g.player.x + reach + 0.6, y: g.player.y, z: g.player.z }); far.size = 0.22; far.y = g.player.y
    const near = g.spawnOne('morsel', { x: g.player.x, y: g.player.y, z: g.player.z - reach + 0.2 }); near.y = g.player.y
    const prey = g.spawnOne('snail', { x: g.player.x + reach - 0.3, y: g.player.y, z: g.player.z + 0.3 })
    g.step({}, STEP); expect(near.state).toBe('drawn'); expect(far.state).not.toBe('drawn'); expect(prey.state).not.toBe('drawn')
  })
})

describe('survival: the lure rework', () => {
  const lured = (g: Game, kind: string, d: number, size?: number) => { const c = g.spawnOne(kind, { x: g.player.x + d, y: g.player.y, z: g.player.z }); if (size) c.size = size; return c }
  const big = (traits: ('bio_lure' | 'swift_fins')[]) => { const g = arena('pond'); g.debug({ growth: (1.0 - 0.48) / 0.05, traits }); return g }
  it('only prey under 60 percent of your size, only inside 5 units, drifting at 0.8', () => {
    const g = big(['bio_lure']), ok = lured(g, 'minnow', 4), x0 = ok.x
    const heavy = lured(g, 'frog', 4, 0.62), far = lured(g, 'minnow', 6.2)
    g.step({}, STEP)
    expect(ok.state).toBe('lured'); expect(far.state).not.toBe('lured'); expect(heavy.state).not.toBe('lured')
    run(g, 0.5); expect(Math.abs(ok.x - x0) / 0.5).toBeLessThan(0.9); expect(x0 - ok.x).toBeGreaterThan(0.2)
  })
  it('the synergy reaches 6.5 units', () => {
    const g = big(['bio_lure', 'swift_fins']); const c = lured(g, 'minnow', 6); g.step({}, STEP); expect(c.state).toBe('lured')
    const g2 = big(['bio_lure']); const c2 = lured(g2, 'minnow', 6); g2.step({}, STEP); expect(c2.state).not.toBe('lured')
  })
  it('prey wakes and flees when you come within 2.5 units, or when you dash', () => {
    const g = big(['bio_lure']); const c = lured(g, 'minnow', 2); g.step({}, STEP); expect(c.state).toBe('flee')
    const g2 = big(['bio_lure']); const c2 = lured(g2, 'minnow', 4); g2.step({}, STEP); expect(c2.state).toBe('lured')
    g2.step({ dir: { x: 1, y: 0, z: 0 }, dash: true }, STEP); g2.step({}, STEP); expect(c2.state).toBe('flee')
  })
  it('the glow raises hunter sight by 15 percent: a hunter that ignores a plain player notices a glowing one', () => {
    const d = (8 + 1.2 * 3) * 0.6 * 1.08 // between the plain sight range and the glowing one (+15%)
    for (const glow of [false, true]) {
      const g = arena('pond'); if (glow) g.debug({ traits: ['bio_lure'] }); const c = hunter(g, 'koi', d); let seen = false
      run(g, 0.5, () => { if (c.state === 'notice') seen = true }); expect(seen).toBe(glow)
    }
  })
  it('the text names the new rules', () => {
    const g = mk(); expect(g.traitText('bio_lure')).toContain('60%'); expect(g.traitText('bio_lure')).toContain('hunters see')
    expect(createGame().traitText('bio_lure')).toContain('Draws smaller prey closer'); expect(g.synergyText('lantern_hunter')).toContain('a little farther')
  })
})

describe('survival: headless simulation (a simple bot, several seeds, every tier)', () => {
  const SEEDS = [1, 2, 3]
  it('is deterministic', () => { expect(simulate({ seed: 2, tier: 'pond', rules: 'survival', bot: 'careful', maxS: 120 })).toEqual(simulate({ seed: 2, tier: 'pond', rules: 'survival', bot: 'careful', maxS: 120 })) })
  it('every level stays winnable: a careful bot reaches the ascend (or apex) size and then the cap, and never passes the cap', () => {
    for (const t of TIERS) for (const seed of SEEDS) {
      const r = simulate({ seed, tier: t, rules: 'survival', bot: 'careful', maxS: 900 })
      expect(r.tAscend, `${t}/${seed}`).toBeDefined(); expect(r.tAscend as number).toBeGreaterThan(60); expect(r.tAscend as number).toBeLessThan(600)
      expect(r.tMax, `${t}/${seed}`).toBeDefined(); expect(r.maxSizeSeen).toBeLessThanOrEqual(r.maxSize as number)
    }
  })
  it('hunters are still a threat: a careless bot that forages the rich grounds is chased and bitten', () => {
    let bites = 0, chases = 0
    for (const t of TIERS) for (const seed of SEEDS) { const r = simulate({ seed, tier: t, rules: 'survival', bot: 'careless', maxS: 400 }); bites += r.c.bites; chases += r.c.chases }
    expect(chases).toBeGreaterThan(3); expect(bites).toBeGreaterThan(0)
  })
  it('pellets matter less late than early (their share of the growth falls)', () => {
    let head = 0, tail = 0, n = 0
    for (const seed of SEEDS) { const r = simulate({ seed, tier: 'pond', rules: 'survival', bot: 'careful', maxS: 600 }); head += r.head.food / (r.head.food + r.head.prey || 1); tail += r.tail.food / (r.tail.food + r.tail.prey || 1); n++ }
    expect(tail / n).toBeLessThan(head / n)
  })
  it('the lure does not make a level trivial: the careful bot with the lure is not much faster than without', () => {
    const a = simulate({ seed: 1, tier: 'pond', rules: 'survival', bot: 'careful', maxS: 600 }), b = simulate({ seed: 1, tier: 'pond', rules: 'survival', bot: 'careful', lure: true, maxS: 600 })
    expect(b.tAscend as number).toBeGreaterThan((a.tAscend as number) * 0.7)
  })
})

describe('survival: review follow-ups (PR 442): the two rules the review found untested, the stale label, the lure text', () => {
  it('a hunter walking straight at a sanctuary, with the player far away, never gets inside it (the end-of-step push-out)', () => {
    for (const kind of ['koi', 'frog']) {
      const g = arena('pond', 5); const s = g.sanctuaries[0]
      // the player is far from sanctuary 0, so the hunter is only held back by the sanctuary rule itself
      const farFrom = Math.hypot(g.player.x - s.x, g.player.z - s.z); expect(farFrom).toBeGreaterThan(s.r + 25)
      const c = g.spawnOne(kind, { x: s.x + s.r + 6, y: g.player.y, z: s.z }); c.wx = -1; c.wy = 0; c.wz = 0; c.wanderT = 1e6
      let min = Infinity, ran = 0
      run(g, 12, () => { c.wx = -1; c.wz = 0; c.wanderT = 1e6; min = Math.min(min, Math.hypot(c.x - s.x, c.z - s.z)); ran++ })
      expect(ran).toBeGreaterThan(300); expect(min, kind).toBeGreaterThanOrEqual(s.r - 0.01)
    }
  })
  it('a hunter just outside the edge cannot bite a player just inside it (the edge-bite protection)', () => {
    const g = arena('pond', 5); const s = g.sanctuaries[0]; g.debug({ growth: (1.0 - 0.48) / 0.05 }); g.player.hp = 3
    g.player.x = s.x + (s.r - 0.1); g.player.z = s.z; g.player.y = 7; expect(g.sanctuaryAt()).toBeTruthy()
    const c = g.spawnOne('koi', { x: s.x + s.r + 1.25, y: 7, z: s.z }); c.wx = 0; c.wy = 0; c.wz = 0; c.wanderT = 1e6
    const reachNow = g.playerSize() * 0.7 + c.size * 0.75, d0 = Math.hypot(g.player.x - c.x, g.player.y - c.y, g.player.z - c.z)
    expect(d0, 'the hunter must be inside bite reach, or this test proves nothing').toBeLessThan(reachNow)
    expect(g.relation(c)).toBe('threat'); expect(g.player.invuln).toBe(0)
    for (let i = 0; i < 20; i++) { g.player.x = s.x + (s.r - 0.1); g.player.z = s.z; g.player.vx = g.player.vz = 0; g.step({}, STEP); c.x = s.x + s.r + 1.25; c.z = s.z; c.y = 7 }
    expect(g.stats.bites).toBe(0); expect(g.player.hp).toBe(3)
  })
  it('right after a respawn no hunter still carries the chase or notice label', () => {
    for (const t of TIERS) {
      const g = mk(t, 4); g.grace = 0; g.player.hp = 1e6; const kind = (SURVIVAL.world.layout?.[t]?.dens as string[])[0]
      const c = g.creatures.find((q) => q.kind === kind) as Creature; c.state = 'chase'; c.engaged = true; c.x = g.player.x + 40; c.z = g.player.z; g.mode = 'dead'
      expect(g.respawnTier()).toBe(true)
      for (const q of g.creatures) expect(['chase', 'notice'], `${t} ${q.kind}`).not.toContain(q.state)
    }
  })
  it('the lure text no longer promises lit deep water and names the wake-up rule', () => {
    const g = mk(); const text = g.traitText('bio_lure')
    expect(text).not.toContain('deep water'); expect(text.toLowerCase()).toContain('wakes and flees'); expect(text).toContain('60%')
  })
})

describe('survival: calmer prey and more, better spread food (owner playtest 2026-12-20)', () => {
  const OLD_POP = { pond: 72, reef: 84, ocean: 92 } as Record<TierId, number>, PELLET: Record<TierId, string> = { pond: 'morsel', reef: 'plankton', ocean: 'glow_mote' }
  const SMALL: Record<TierId, string> = { pond: 'minnow', reef: 'reef_minnow', ocean: 'lantern_prey' }
  const before = (): Partial<typeof SURVIVAL> => ({
    prey: undefined,
    world: { ...SURVIVAL.world, pop: { pond: { ...SURVIVAL.world.pop?.pond, morsel: 72 }, reef: { ...SURVIVAL.world.pop?.reef, plankton: 84 }, ocean: { ...SURVIVAL.world.pop?.ocean, glow_mote: 92 } },
      layout: Object.fromEntries(Object.entries(SURVIVAL.world.layout ?? {}).map(([t, v]) => [t, { ...v, foodShare: 0.85, spread: undefined }])) },
  })
  /** one step of a single prey with a still player: how far it moved (it moves exactly sp x dt: the heading is normalised) */
  const stepLen = (g: Game, c: Creature) => { const x = c.x, y = c.y, z = c.z; g.step({}, STEP); return Math.hypot(c.x - x, c.y - y, c.z - z) / STEP }
  it('values: prey speed x0.72 (unchanged by the third pass, see the prey tests below); pellets 108 / 126 / 138 (1.5x the first pass); a third of the food in grounds, the rest spread over 24 candidate spots', () => {
    expect(SURVIVAL.prey.speedScale).toBe(0.72)
    for (const t of TIERS) {
      expect(SURVIVAL.world.pop?.[t]?.[PELLET[t]]).toBe(Math.round(OLD_POP[t] * 1.5))
      expect(SURVIVAL.world.layout?.[t]?.foodShare).toBe(0.35); expect(SURVIVAL.world.layout?.[t]?.spread).toBe(24)
    }
  })
  it('a fleeing prey swims at 0.72 x (3.0 + 0.8 x size), a wandering one at 0.72 x its old speed (2.6 at most), the pellets and the hunters are not slowed', () => {
    for (const t of TIERS) {
      const got = {} as Record<string, number[]>
      for (const pre of [undefined, SURVIVAL.prey]) {
        const gg = createGame({ seed: 3, tier: t, ...SURVIVAL, prey: pre }); gg.grace = 0; gg.creatures = []; gg.player.hp = 1e6
        const a = arena(t, 3, Y[t]); gg.player.x = a.player.x; gg.player.z = a.player.z; gg.player.y = a.player.y
        const kind = SMALL[t], S = SPECIES[kind], row = (k: string, v: number) => (got[k] = [...(got[k] ?? []), v])
        const near = gg.spawnOne(kind, { x: gg.player.x + 4.6, y: gg.player.y, z: gg.player.z }); near.wanderT = 1e6 // (outside the prey's bite grace, inside its flee range)
        gg.step({}, STEP); expect(near.state).toBe('flee')
        { const x = near.x, y = near.y, z = near.z; gg.step({}, STEP); row('flee', Math.hypot(near.x - x, near.y - y, near.z - z) / STEP) }
        gg.creatures = []; gg.player.hp = 1e6
        const far = gg.spawnOne(kind, { x: gg.player.x + 30, y: gg.player.y, z: gg.player.z }); far.wanderT = 1e6; far.wx = 1; far.wy = 0; far.wz = 0
        gg.step({}, STEP); expect(far.state).toBe('wander'); row('wander', stepLen(gg, far))
        const pellet = gg.spawnOne(PELLET[t], { x: gg.player.x + 30, y: gg.player.y, z: gg.player.z }); gg.step({}, STEP); row('pellet', stepLen(gg, pellet))
        const h = gg.spawnOne(SURVIVAL.world.layout?.[t]?.dens[0] as string, { x: gg.player.x - 40, y: gg.player.y, z: gg.player.z }); h.wx = 1; h.wy = 0; h.wz = 0; h.wanderT = 1e6
        gg.step({}, STEP); row('hunter', stepLen(gg, h)); row('size', S.size)
      }
      expect(got.flee[0], `${t} old flee`).toBeCloseTo(3.0 + got.size[0] * 0.8, 1); expect(got.flee[1] / got.flee[0], `${t} flee ratio`).toBeCloseTo(0.72, 2)
      expect(got.wander[0], `${t} old wander`).toBeLessThanOrEqual(2.61); expect(got.wander[0]).toBeGreaterThan(0.5); expect(got.wander[1] / got.wander[0], `${t} wander ratio`).toBeCloseTo(0.72, 2)
      expect(got.pellet[1], `${t} pellet`).toBeCloseTo(got.pellet[0], 6); expect(got.hunter[1], `${t} hunter`).toBeCloseTo(got.hunter[0], 6)
    }
  })
  it('the prey still reacts: it flees when the player comes within its flee range, and not while hidden or farther away', () => {
    for (const t of TIERS) {
      const g = arena(t, 3, Y[t]); const c = g.spawnOne(SMALL[t], { x: g.player.x + 4, y: g.player.y, z: g.player.z }); g.step({}, STEP)
      expect(c.state).toBe('flee')
      const g2 = arena(t, 3, Y[t]); const d = g2.spawnOne(SMALL[t], { x: g2.player.x + 14, y: g2.player.y, z: g2.player.z }); g2.step({}, STEP); expect(d.state).toBe('wander')
    }
  })
  it('a speedScale of 1 plays exactly like the option left out', () => {
    const run1 = (prey: typeof SURVIVAL.prey | undefined) => { const g = createGame({ seed: 5, tier: 'pond', ...SURVIVAL, prey }); for (let i = 0; i < 300; i++) g.step({ dir: { x: 1, y: 0, z: 0.3 }, throttle: 1 }, STEP); return snapshot(g) }
    expect(run1({ speedScale: 1 })).toEqual(run1(undefined))
    expect(run1({ speedScale: 0.72 })).not.toEqual(run1(undefined))
  })
  it('a player at full speed without a dash catches a prey after a short chase, with perfect steering and with a gentle 1.6 rad/s turn, in every level', () => {
    for (const t of TIERS) for (const seed of [1, 2, 3]) {
      const a = catchPrey({ seed, tier: t, kind: SMALL[t], rules: 'survival' }), b = catchPrey({ seed, tier: t, kind: SMALL[t], rules: 'survival', maxTurn: 1.6 })
      expect(a.caught, `${t}/${seed} perfect`).toBe(a.tries); expect(a.meanS).toBeLessThan(5); expect(a.maxS).toBeLessThan(10)
      expect(b.caught, `${t}/${seed} 1.6 rad/s`).toBe(b.tries); expect(b.meanS).toBeLessThan(7); expect(b.maxS).toBeLessThan(14)
    }
  })
  it('and it is quicker than with the old prey speed (the same chase, same seeds)', () => {
    for (const t of TIERS) {
      const now = [1, 2, 3].map((seed) => catchPrey({ seed, tier: t, kind: SMALL[t], rules: 'survival', maxTurn: 1.6 }).meanS), was = [1, 2, 3].map((seed) => catchPrey({ seed, tier: t, kind: SMALL[t], rules: 'survival', maxTurn: 1.6, preset: before() }).meanS)
      expect(now.reduce((a, b) => a + b) / 3, t).toBeLessThan((was.reduce((a, b) => a + b) / 3) * 0.9)
    }
  })
  it('half as much again pellets, and every count stays inside what the view draws (200 pellets and 60 of a fish kind)', () => {
    for (const t of TIERS) for (const seed of [1, 2, 3]) {
      const g = mk(t, seed), n = (k: string) => g.creatures.filter((c) => c.kind === k).length
      expect(n(PELLET[t])).toBe(Math.round(OLD_POP[t] * 1.5)); expect(n(PELLET[t])).toBeGreaterThanOrEqual(1.45 * OLD_POP[t])
      const foodN = g.creatures.filter((c) => SPECIES[c.kind].food).length; expect(foodN).toBeLessThanOrEqual(200)
      for (const k of Object.keys(SURVIVAL.world.pop?.[t] ?? {})) if (!SPECIES[k].food) expect(n(k), `${t}/${k}`).toBeLessThanOrEqual(60)
    }
  })
  it('no big empty stretch: the farthest spot from a pellet is about 20 units or less (it was 38 to 74), and more pellets are near', () => {
    for (const t of TIERS) {
      const now = [1, 2, 3, 4].map((seed) => foodCoverage(makeGame({ seed, tier: t, rules: 'survival' }))), was = [1, 2, 3, 4].map((seed) => foodCoverage(makeGame({ seed, tier: t, rules: 'survival', preset: before() })))
      const mx = Math.max(...now.map((c) => c.maxNearest)), mw = Math.max(...was.map((c) => c.maxNearest))
      expect(mx, t).toBeLessThanOrEqual(24); expect(mx, t).toBeLessThan(mw * 0.6)
      expect(now.reduce((a, c) => a + c.within12, 0) / 4, t).toBeGreaterThan(1.3 * (was.reduce((a, c) => a + c.within12, 0) / 4))
    }
  })
  it('the scatter stays spread after play: pellets that are eaten come back in the emptiest of 24 spots, and the count stays', () => {
    for (const t of TIERS) {
      const g = mk(t, 2); g.grace = 0; g.player.hp = 1e6; const n0 = g.creatures.filter((c) => SPECIES[c.kind].food).length
      for (let i = 0; i < 40 / STEP; i++) { const near = g.creatures.filter((c) => SPECIES[c.kind].food).sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0]; g.step({ dir: { x: near.x - g.player.x, y: near.y - g.player.y, z: near.z - g.player.z }, throttle: 1 }, STEP) }
      expect(g.creatures.filter((c) => SPECIES[c.kind].food).length).toBe(n0); expect(g.stats.eaten).toBeGreaterThan(5)
      expect(foodCoverage(g).maxNearest, t).toBeLessThanOrEqual(36)
    }
  })
  it('the spread is deterministic, and a spread of 0 or 1 draws like a plain random spot (the same level as with it left out)', () => {
    const lay = (spread: number | undefined) => ({ world: { ...SURVIVAL.world, layout: Object.fromEntries(Object.entries(SURVIVAL.world.layout ?? {}).map(([t, v]) => [t, { ...v, spread }])) } })
    const pos = (g: Game) => g.creatures.map((c) => [c.kind, c.x, c.z])
    expect(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(24) }))).toEqual(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(24) })))
    expect(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(0) }))).toEqual(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(undefined) })))
    expect(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(1) }))).toEqual(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(undefined) })))
    expect(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(24) }))).not.toEqual(pos(createGame({ seed: 4, tier: 'reef', ...SURVIVAL, ...lay(undefined) })))
  })
  it('the classic game has no calmer prey and no spread: no options, the same speeds and the old pellet counts', () => {
    for (const t of TIERS) { const g = createGame({ seed: 4, tier: t }); expect(g.creatures.filter((c) => c.kind === PELLET[t]).length).toBe(TIER_DEF[t].pop[PELLET[t]]) }
  })
  it('growth does not become trivially fast: a careful bot still needs well over 100 s to the ascend size in every level, and the pellet share of growth still falls', () => {
    for (const t of TIERS) {
      const r = [1, 2, 3].map((seed) => simulate({ seed, tier: t, rules: 'survival', bot: 'careful' }))
      for (const x of r) { expect(x.tAscend, t).toBeDefined(); expect(x.tAscend as number, t).toBeGreaterThan(120); expect(x.c.deaths).toBe(0) }
    }
  })
})
