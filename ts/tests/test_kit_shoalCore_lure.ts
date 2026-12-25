// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core opt-in lure (2026-12-20): a glow that builds while the player is still, prey that comes closer in small numbers and idles just out of
// bite range, danger that startles it, a held breath before it flees, and wariness afterwards. Every number under test is a starting value of
// SURVIVAL_LURE (survival.ts), not play-tested. Default behaviour is covered by the golden replay (test_kit_shoalCore_golden.ts).
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { boldness, createGame, snapshot, SPECIES, STEP, SURVIVAL, SURVIVAL_LURE, TIERS } from '../src/engine/kit/shoalCore'
import type { Creature, Game, TierId } from '../src/engine/kit/shoalCore'
import { BOT_SIZE, lureGame, runLure } from './_shared/shoalLureSim'

const T = SURVIVAL_LURE
const mk = (tier: TierId = 'pond', seed: number | string = 3, extra: object = {}): Game => createGame({ seed, tier, ...SURVIVAL, ...extra })
const GROW = (tier: TierId, size: number) => (size - ({ pond: 0.48, reef: 0.95, ocean: 1.6 } as Record<TierId, number>)[tier]) / 0.05
/** an empty arena far from every sanctuary: no creatures, no grace, a player with the lure (and any other traits) at pond size 0.9 */
function arena(tier: TierId = 'pond', seed: number | string = 3, traits: ('bio_lure' | 'swift_fins' | 'wide_jaws')[] = ['bio_lure']) {
  const g = mk(tier, seed); g.grace = 0; g.creatures = []; g.player.hp = 1e6
  let best = { x: 0, z: 0, d: -1 }
  for (let x = -g.worldDims().r + 10; x <= g.worldDims().r - 10; x += 4) for (let z = -g.worldDims().r + 10; z <= g.worldDims().r - 10; z += 4) {
    const d = Math.min(...g.sanctuaries.map((s) => Math.hypot(x - s.x, z - s.z) - s.r))
    if (Math.hypot(x, z) < g.worldDims().r - 12 && d > best.d) best = { x, z, d }
  }
  g.player.x = best.x; g.player.z = best.z; g.player.y = 7
  g.debug({ growth: GROW(tier, BOT_SIZE[tier]), traits })
  return g
}
/** a fish that stays where it is unless the lure or a flee moves it */
const fish = (g: Game, kind: string, d: number, ang = 0): Creature => {
  const c = g.spawnOne(kind, { x: g.player.x + Math.cos(ang) * d, y: g.player.y, z: g.player.z + Math.sin(ang) * d }); c.wx = 0; c.wy = 0; c.wz = 0; c.wanderT = 1e6
  return c
}
/** a minnow whose boldness is at least `lo` and at most `hi` (spawns until the id fits, and drops the ones that do not) */
const fishBold = (g: Game, lo: number, hi: number, d: number, ang = 0, kind = 'minnow'): Creature => {
  for (let i = 0; i < 400; i++) { const c = fish(g, kind, d, ang); const b = boldness(c.id); if (b >= lo && b <= hi) return c; g.creatures.pop() }
  throw new Error('no id with that boldness')
}
const run = (g: Game, s: number, f?: () => void) => { for (let i = 0; i < Math.round(s / STEP); i++) { g.step({}, STEP); f?.() } }
const dist = (g: Game, c: Creature) => Math.hypot(g.player.x - c.x, g.player.y - c.y, g.player.z - c.z)
const bite = (g: Game, c: Creature) => g.playerSize() * 1.25 + c.size * 0.8
/** the distance the bite rule measures (the prey bite grace stretches it ahead and to the sides in the player's heading; the same formula as ai.ts) */
const eatDist = (g: Game, c: Creature, ox = c.x - g.player.x, oy = c.y - g.player.y, oz = c.z - g.player.z): number => {
  const p = g.player, k = SURVIVAL.prey.grace!, cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw)
  const f = ox * cy * cp + oy * sp + oz * sy * cp, sd = -ox * sy + oz * cy, u = -ox * cy * sp + oy * cp - oz * sy * sp
  return Math.hypot(f >= 0 ? f / k.ahead : f, sd / k.side, u)
}
/** move the player along the line to the fish until the bite distance to it is `want` units */
const approach = (g: Game, c: Creature, want: number): void => {
  const ox = c.x - g.player.x, oy = c.y - g.player.y, oz = c.z - g.player.z, k = want / eatDist(g, c)
  g.player.x = c.x - ox * k; g.player.y = c.y - oy * k; g.player.z = c.z - oz * k
}

describe('lure: the glow builds when still, shrinks when moving, goes out on a dash', () => {
  it('no option: no lureInfo, no snapshot field, no creature field, even with the trait', () => {
    const g = createGame({ seed: 5 }); g.debug({ traits: ['bio_lure'] }); run(g, 5)
    expect(g.lureInfo()).toBeUndefined(); expect(g.lureOn).toBe(false)
    const s = snapshot(g); expect('lure' in s.player).toBe(false); expect(s.creatures.some((c) => 'lure' in c)).toBe(false)
    expect(g.creatures.some((c) => c.lure !== undefined || c.lureT !== undefined)).toBe(false)
  })
  it('standing still the glow builds from 0 to 1 in buildS seconds and the reach grows from reachMin to reachMax', () => {
    const g = arena(); const info = g.lureInfo()!
    expect(info.glow).toBe(0); run(g, T.buildS / 2); expect(info.glow).toBeGreaterThan(0.45); expect(info.glow).toBeLessThan(0.55)
    expect(info.reach).toBeGreaterThan(T.reachMin + (T.reachMax - T.reachMin) * 0.45); expect(info.reach).toBeLessThan(T.reachMin + (T.reachMax - T.reachMin) * 0.55)
    run(g, T.buildS); expect(info.glow).toBe(1); expect(info.reach).toBeCloseTo(T.reachMax, 6)
    expect(T.buildS).toBeGreaterThanOrEqual(1.5); expect(T.buildS).toBeLessThanOrEqual(3.5) // "a couple of seconds"
  })
  it('the reach is short with no glow and wide, but not the whole level, at full glow', () => {
    for (const t of TIERS) { const g = arena(t); expect(g.lureInfo()!.reach).toBeLessThanOrEqual(T.reachMin + 1e-9); run(g, 4); expect(g.lureInfo()!.reach).toBeLessThan(g.worldDims().r / 2) }
    expect(T.reachMax).toBeGreaterThanOrEqual(3 * T.reachMin)
  })
  it('swimming makes it shrink quickly: a full glow is gone in about fadeS seconds of swimming', () => {
    const g = arena(); run(g, 4); expect(g.lureInfo()!.glow).toBe(1)
    let t = 0; while (g.lureInfo()!.glow > 0 && t < 3) { g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP); t += STEP }
    expect(t).toBeLessThan(T.fadeS + 0.5); expect(t).toBeGreaterThan(0.1); expect(T.fadeS).toBeLessThan(T.buildS / 3) // shrinks much faster than it builds
  })
  it('a slow aim (a quarter throttle) keeps the glow, it does not shrink', () => {
    const g = arena(); run(g, 4)
    for (let i = 0; i < 90; i++) g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 0.25 }, STEP)
    expect(g.lureInfo()!.glow).toBeGreaterThan(0.95)
  })
  it('a dash puts it out and keeps it out for dashOutS, then it builds again', () => {
    const g = arena(); run(g, 4); expect(g.lureInfo()!.glow).toBe(1)
    g.step({ dir: { x: 1, y: 0, z: 0 }, dash: true }, STEP); expect(g.lureInfo()!.glow).toBe(0)
    let outFor = 0; while (g.lureInfo()!.glow === 0 && outFor < 5) { g.step({}, STEP); outFor += STEP }
    expect(outFor).toBeGreaterThan(T.dashOutS - 0.1 + 0.42 - 0.5) // out for the dash itself and dashOutS after
    expect(outFor).toBeLessThan(T.dashOutS + 0.6); run(g, T.buildS + 0.1); expect(g.lureInfo()!.glow).toBe(1)
  })
  it('without the trait there is no glow at all, and a trait gained later starts it', () => {
    const g = arena('pond', 3, []); run(g, 5); expect(g.lureInfo()!.glow).toBe(0); expect(g.lureInfo()!.reach).toBeLessThanOrEqual(T.reachMin + 1e-9)
    g.debug({ traits: ['bio_lure'] }); run(g, 5); expect(g.lureInfo()!.glow).toBe(1)
  })
  it('Lantern Hunter (Lure + Swift Fins): builds faster, reaches farther, calls one more fish', () => {
    const a = arena(), b = arena('pond', 3, ['bio_lure', 'swift_fins'])
    run(a, 1.5); run(b, 1.5); expect(b.lureInfo()!.glow).toBeGreaterThan(a.lureInfo()!.glow + 0.1)
    run(a, 4); run(b, 4); expect(b.lureInfo()!.reach).toBeCloseTo(T.reachMax * T.synReach, 6); expect(a.lureInfo()!.reach).toBeCloseTo(T.reachMax, 6)
    const many = (g: Game) => { for (let i = 0; i < 12; i++) fish(g, 'minnow', 8 + i * 0.5, i); let max = 0; run(g, 20, () => { max = Math.max(max, g.lureInfo()!.followers) }); return max }
    const c = arena(), d = arena('pond', 3, ['bio_lure', 'swift_fins'])
    expect(many(c)).toBe(T.followers); expect(many(d)).toBe(T.followers + T.synFollowers)
  })
})

describe('lure: prey comes closer, a few at a time, each with its own boldness', () => {
  it('boldness is from the id alone: the same every time, spread over 0..1', () => {
    expect(boldness(7)).toBe(boldness(7)); const bs = Array.from({ length: 200 }, (_, i) => boldness(i + 1))
    expect(Math.min(...bs)).toBeGreaterThanOrEqual(0); expect(Math.max(...bs)).toBeLessThan(1)
    expect(bs.filter((b) => b < 0.3).length).toBeGreaterThan(30); expect(bs.filter((b) => b > 0.7).length).toBeGreaterThan(30)
  })
  it('prey the player can eat, the bigger ones included, notices the glow and comes in at an easy pace (not faster than comeSpeed)', () => {
    const g = arena(); const small = fish(g, 'minnow', 9), big = fish(g, 'frog', 9, 2) // a frog (0.62) is 69% of this player
    expect(SPECIES.frog.size / g.playerSize()).toBeGreaterThan(0.6)
    let max = 0, px = small.x, pz = small.z; const xs: number[] = []
    run(g, 12, () => { if (small.lure === 'coming') { max = Math.max(max, Math.hypot(small.x - px, small.z - pz) / STEP); xs.push(1) } px = small.x; pz = small.z })
    expect(small.lure === 'idling' || small.lure === 'coming').toBe(true); expect(big.lure === 'idling' || big.lure === 'coming').toBe(true)
    expect(dist(g, small)).toBeLessThan(9 - 3); expect(dist(g, big)).toBeLessThan(9 - 3)
    expect(max).toBeLessThanOrEqual(T.comeSpeed + 0.05); expect(max).toBeGreaterThan(T.comeSpeed * 0.5); expect(xs.length).toBeGreaterThan(30)
  })
  it('hunters, other threats and pellets are not called', () => {
    const g = arena(); const koi = fish(g, 'koi', 8), pellet = fish(g, 'morsel', 9, 1); run(g, 8)
    expect(koi.lure).toBeUndefined(); expect(pellet.lure).toBeUndefined()
  })
  it('a fish only notices inside the reach: with no glow (short reach) a fish at 15 does nothing; at full glow it comes', () => {
    const g = arena(); const c = fishBold(g, 0.9, 1, 15); run(g, 0.3); expect(c.lure).toBeUndefined()
    run(g, 6); expect(c.lure).toBeDefined(); expect(dist(g, c)).toBeLessThan(15)
  })
  it('nothing joins until the glow is at least minGlow, and a moving player calls nothing', () => {
    const g = arena(); const c = fishBold(g, 0.9, 1, 4.5)
    for (let i = 0; i < 200; i++) g.step({ dir: { x: 0, y: 0, z: 1 }, throttle: 1 }, STEP); expect(c.lure === undefined || c.lure === 'startled' || c.lure === 'wary').toBe(true)
    const h = arena(); const d = fishBold(h, 0.9, 1, 4.5); let first = -1
    for (let i = 1; i <= 120 && first < 0; i++) { h.step({}, STEP); if (d.lure) first = h.lureInfo()!.glow }
    expect(first).toBeGreaterThanOrEqual(T.minGlow - 1e-6)
  })
  it('only a few follow at once (followers), however many are in reach, and they do not all join in the same moment', () => {
    const g = arena(); for (let i = 0; i < 14; i++) fish(g, 'minnow', 5 + i * 0.4, i * 0.9)
    let max = 0; const joinT: number[] = []; const was = new Set<number>(); let t = 0
    run(g, 25, () => {
      t += STEP; max = Math.max(max, g.lureInfo()!.followers)
      for (const c of g.creatures) if ((c.lure === 'coming' || c.lure === 'idling') && !was.has(c.id)) { was.add(c.id); joinT.push(t) }
    })
    expect(max).toBe(T.followers); expect(joinT.length).toBeGreaterThanOrEqual(T.followers)
    for (let i = 1; i < joinT.length; i++) expect(joinT[i] - joinT[i - 1]).toBeGreaterThanOrEqual(T.joinGapS - 0.05)
    expect(g.creatures.filter((c) => c.lure === 'coming' || c.lure === 'idling').length).toBeLessThanOrEqual(T.followers)
  })
  it('a shy fish needs the glow to be nearer than a bold one does (noticeShy)', () => {
    const near = (lo: number, hi: number) => { const g = arena(); const c = fishBold(g, lo, hi, 13); run(g, 1.7); return c.lure !== undefined } // reach at 1.7 s is about 15: a bold fish notices from the whole reach, a shy one only from 45%
    expect(near(0.9, 1)).toBe(true); expect(near(0, 0.1)).toBe(false)
  })
})

describe('lure: they idle just out of bite range, and now and then a bold one comes nearer', () => {
  it('every idling fish stays outside bite range + the danger gap for a minute, and a still player eats none of them', () => {
    const g = arena(); const fs = [fishBold(g, 0, 0.2, 8, 0), fishBold(g, 0.4, 0.6, 8, 2), fishBold(g, 0.9, 1, 8, 4)]
    let min = Infinity, idleSeen = 0
    run(g, 60, () => { for (const c of fs) if (c.lure === 'idling') { idleSeen++; min = Math.min(min, eatDist(g, c) - bite(g, c)) } })
    expect(idleSeen).toBeGreaterThan(300); expect(min).toBeGreaterThan(T.dangerGap); expect(g.stats.eaten).toBe(0)
    for (const c of fs) expect(c.lure).toBe('idling')
  })
  it('the distance depends on boldness: a shy fish idles farther than a bold one, and both are close (a few units)', () => {
    const g = arena(); const shy = fishBold(g, 0, 0.1, 8, 0), bold = fishBold(g, 0.9, 1, 8, 3); run(g, 10)
    const ds = eatDist(g, shy) - bite(g, shy), db = eatDist(g, bold) - bite(g, bold)
    expect(ds).toBeGreaterThan(db + 1); expect(ds).toBeLessThan(T.gapShy + 0.7); expect(db).toBeGreaterThan(T.dangerGap)
    expect(shy.state).toBe('lured'); expect(bold.state).toBe('lured')
  })
  it('they circle or hang in the light (they keep moving a little, and keep their distance)', () => {
    const g = arena(); const c = fishBold(g, 0.4, 1, 8); run(g, 8); const x0 = c.x, z0 = c.z, d0 = dist(g, c); run(g, 6)
    expect(Math.hypot(c.x - x0, c.z - z0)).toBeGreaterThan(0.3); expect(Math.abs(dist(g, c) - d0)).toBeLessThan(1.2)
  })
  it('now and then a bold fish comes nearer (to nudgeFrac of its gap), a shy one never does', () => {
    const g = arena(); const bold = fishBold(g, 0.8, 1, 8), shy = fishBold(g, 0, 0.3, 8, 3); let minB = Infinity, maxB = 0, minS = Infinity, maxS = 0
    run(g, 40, () => { if (bold.lure === 'idling') { const d = eatDist(g, bold) - bite(g, bold); minB = Math.min(minB, d); maxB = Math.max(maxB, d) } if (shy.lure === 'idling') { const d = eatDist(g, shy) - bite(g, shy); minS = Math.min(minS, d); maxS = Math.max(maxS, d) } })
    expect(maxB - minB).toBeGreaterThan(0.2); expect(minB).toBeGreaterThan(T.dangerGap + 0.05); expect(maxS - minS).toBeLessThan(0.6)
  })
  it('wide jaws bring the bite range out, and the fish keep out of it', () => {
    const g = arena('pond', 3, ['bio_lure', 'wide_jaws']); const c = fishBold(g, 0, 1, 8); let min = Infinity
    run(g, 20, () => { if (c.lure === 'idling') min = Math.min(min, eatDist(g, c) - (g.playerSize() * 1.6 + c.size * 0.8)) })
    expect(min).toBeGreaterThan(T.dangerGap - 0.05); expect(g.stats.eaten).toBe(0)
  })
})

describe('lure: danger startles a fish, it holds still a moment, flees, and stays wary', () => {
  /** an arena with one idling fish of the given boldness range (and the player at rest) */
  const idle = (lo = 0, hi = 1, extra = 0) => { const g = arena(); const c = fishBold(g, lo, hi, 7); const o = extra ? fish(g, 'minnow', 12, 3) : undefined; run(g, 14); expect(c.lure).toBe('idling'); return { g, c, o } }
  it('the player too close (inside bite range + dangerGap) startles it', () => {
    const { g, c } = idle(); approach(g, c, bite(g, c) + T.dangerGap * 0.5); g.step({}, STEP)
    expect(c.lure).toBe('startled'); expect(g.stats.eaten).toBe(0)
  })
  it('the player moving fast near it startles it; moving fast far away does not (senseR), and a slow swim does not', () => {
    const a = idle(); a.g.step({ dir: { x: 0, y: 0, z: -1 }, throttle: 1 }, STEP); for (let i = 0; i < 10; i++) a.g.step({ dir: { x: 0, y: 0, z: -1 }, throttle: 1 }, STEP)
    expect(a.c.lure).toBe('startled')
    const b = idle(); for (let i = 0; i < 60; i++) b.g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 0.25 }, STEP); expect(b.c.lure).toBe('idling')
    const f = arena(); const far = fish(f, 'minnow', 14); far.lure = 'coming'; far.lureT = 0 // coming from far away, beyond senseR
    for (let i = 0; i < 20; i++) f.step({ dir: { x: 0, y: 0, z: 1 }, throttle: 1 }, STEP); expect(far.lure).not.toBe('startled')
  })
  it('a dash startles it', () => { const { g, c } = idle(); g.step({ dir: { x: 0, y: 0, z: -1 }, dash: true }, STEP); g.step({}, STEP); expect(c.lure).toBe('startled') })
  it('turning hard startles it (about 75 degrees within half a second); a gentle turn does not', () => {
    const a = idle(); a.g.player.yaw += 1.6; a.g.step({}, STEP); expect(a.c.lure).toBe('startled')
    const b = idle(); b.g.player.yaw += 0.5; b.g.step({}, STEP); run(b.g, 1); b.g.player.yaw += 0.5; b.g.step({}, STEP); expect(b.c.lure).toBe('idling')
  })
  it('when one of them is eaten the others near it are startled; one far from it is not', () => {
    const g = arena(); const a = fishBold(g, 0.3, 1, 7, 0), b = fishBold(g, 0.3, 1, 7, 2.1), far = fishBold(g, 0.3, 1, 7, 4.2)
    run(g, 14); expect(a.lure).toBe('idling'); expect(b.lure).toBe('idling'); expect(far.lure).toBe('idling')
    far.x = g.player.x + 14; far.z = g.player.z; far.y = g.player.y // swimming 14 units off, farther than alarmR from the fish about to be eaten
    const prey = fish(g, 'minnow', 0.4, 5); g.step({}, STEP); expect(g.stats.eaten).toBe(1); expect(prey.eaten).toBe(true)
    expect(a.lure).toBe('startled'); expect(b.lure).toBe('startled'); expect(far.lure).toBe('idling')
  })
  it('eating a pellet does not alarm them', () => {
    const { g, c } = idle(); const m = fish(g, 'morsel', 0.4, 5); m.y = g.player.y; g.step({}, STEP); expect(g.stats.eaten).toBeGreaterThanOrEqual(1); expect(c.lure).toBe('idling')
  })
  it('hesitation: a startled fish holds still (a short, readable moment: 0.2 s if shy to 0.5 s if bold), then flees at the flee speed', () => {
    for (const [lo, hi, want] of [[0, 0.1, T.hesitateShy + (T.hesitateBold - T.hesitateShy) * 0.05], [0.9, 1, T.hesitateShy + (T.hesitateBold - T.hesitateShy) * 0.95]] as const) {
      const { g, c } = idle(lo, hi); const b = boldness(c.id)
      approach(g, c, bite(g, c) + T.dangerGap * 0.5); g.step({}, STEP)
      expect(c.lure).toBe('startled'); expect(c.state).toBe('flee')
      let held = 0, x = c.x, z = c.z, still = true, speed = 0
      for (let i = 0; i < 90; i++) { g.step({}, STEP); const s = Math.hypot(c.x - x, c.z - z) / STEP; x = c.x; z = c.z; if (still && s < 0.01) held += STEP; else { still = false; speed = Math.max(speed, s) } }
      const exp = T.hesitateShy + (T.hesitateBold - T.hesitateShy) * b
      expect(held, `boldness ${b.toFixed(2)} ~ ${want.toFixed(2)}`).toBeGreaterThan(exp - 0.06); expect(held).toBeLessThan(exp + 0.06)
      expect(speed).toBeGreaterThan(2); expect(speed).toBeLessThan(3.2 * SURVIVAL.prey.speedScale + 0.8) // the ordinary flee speed (3.0 + 0.8 x size) x the calmer-prey scale
      expect(held).toBeGreaterThanOrEqual(0.15); expect(held).toBeLessThanOrEqual(0.55)
    }
  })
  it('a startled fish flees away from the player, then is wary: it ignores the glow for waryS seconds, then comes again', () => {
    const { g, c } = idle(0.3, 1); const d0 = dist(g, c)
    g.player.yaw += 1.6; g.step({}, STEP); expect(c.lure).toBe('startled')
    run(g, T.hesitateBold + T.fleeS + 0.05); expect(c.lure).toBe('wary'); expect(dist(g, c)).toBeGreaterThan(d0 + 2)
    const t0 = g.time; run(g, 4) // the glow is back at full, the fish is in reach, and it does not come
    expect(g.lureInfo()!.glow).toBe(1); expect(c.lure).toBe('wary'); expect(dist(g, c)).toBeLessThan(g.lureInfo()!.reach)
    run(g, T.waryS - 4 - 0.5 - (g.time - t0 - 4)); expect(c.lure).toBe('wary')
    run(g, 1.5); expect(c.lure === undefined || c.lure === 'coming').toBe(true)
    run(g, 20); expect(c.lure === 'coming' || c.lure === 'idling').toBe(true)
  })
  it('a well-aimed dash catches one or two of a group; a clumsy swim scatters them all and catches next to none', () => {
    const group = (g: Game, spread: number) => [fishBold(g, 0, 1, 7, 0), fishBold(g, 0, 1, 7, spread), fishBold(g, 0, 1, 7, 2 * spread)]
    let aimed = 0, n = 0, clumsy = 0, scattered = 0, m = 0
    for (const spread of [2.1, 0.7]) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = arena('pond', seed); const fs = group(g, spread); run(g, 16)
      const idling = fs.filter((c) => c.lure === 'idling'); expect(idling.length, `seed ${seed}`).toBe(3)
      const t = idling.slice().sort((a, b) => dist(g, a) - dist(g, b))[0]; let dashed = false
      for (let i = 0; i < 90; i++) { g.step({ dir: { x: t.x - g.player.x, y: t.y - g.player.y, z: t.z - g.player.z }, throttle: 1, dash: !dashed }, STEP); dashed = true }
      aimed += g.stats.eaten; n++; expect(g.stats.eaten, `spread ${spread} seed ${seed}`).toBeGreaterThanOrEqual(1); expect(g.stats.eaten, `spread ${spread} seed ${seed}`).toBeLessThanOrEqual(2)
      const h = arena('pond', seed); const hs = group(h, spread); run(h, 16)
      for (let i = 0; i < 6; i++) h.step({ dir: { x: Math.cos(0.7), y: 0, z: Math.sin(0.7) }, throttle: 1 }, STEP) // a clumsy swim in no particular direction
      scattered += hs.filter((c) => c.lure === 'startled').length; m++; run(h, 1); clumsy += h.stats.eaten
    }
    expect(aimed / n).toBeGreaterThanOrEqual(1); expect(aimed / n).toBeLessThanOrEqual(2); expect(scattered / m).toBe(3); expect(clumsy / m).toBeLessThan(0.5)
  })
})

describe('lure: the cost, hunters see a glow from farther, hiding and safe areas as before', () => {
  const hunter = (g: Game, d: number) => { const c = g.spawnOne('koi', { x: g.player.x + d, y: g.player.y, z: g.player.z }); c.wx = 0; c.wy = 0; c.wz = 0; c.wanderT = 1e6; return c }
  const sees = (still: number, d: number, traits: ('bio_lure')[] = ['bio_lure']) => { const g = arena('pond', 3, traits); run(g, still); const c = hunter(g, d); let seen = false; run(g, 0.4, () => { if (c.state === 'notice' || c.state === 'chase') seen = true }); return seen }
  const sight0 = (8 + 1.2 * 3) * (SURVIVAL.chase.sightScale as { pond: number }).pond // a koi's sight of a plain player
  it('a hunter sees a still, glowing player from farther than a plain one, and a moving one is as plain as without the lure', () => {
    const d = sight0 * (1 + T.sightBoost * 0.8)
    expect(sees(5, d)).toBe(true); expect(sees(5, d, [] as never)).toBe(false)
    const g = arena(); run(g, 5); for (let i = 0; i < 40; i++) g.step({ dir: { x: 0, y: 0, z: 1 }, throttle: 1 }, STEP)
    const c = hunter(g, d); let seen = false; g.player.vx = g.player.vy = g.player.vz = 0; for (let i = 0; i < 20; i++) { g.step({ dir: { x: 0, y: 0, z: 1 }, throttle: 1 }, STEP); if (c.state === 'notice') seen = true }
    expect(seen).toBe(false)
  })
  it('a strong glow is seen from farther than a weak one', () => {
    const d = sight0 * (1 + T.sightBoost * 0.55)
    expect(sees(T.buildS * 0.25, d)).toBe(false); expect(sees(T.buildS, d)).toBe(true)
    expect(sees(T.buildS, sight0 * (1 + T.sightBoost) + 0.6)).toBe(false) // not beyond the full boost
  })
  it('a hidden player calls nobody and is not seen; the fish that were coming lose interest', () => {
    const g = arena(); const c = fishBold(g, 0.8, 1, 8); run(g, 10); expect(c.lure).toBeDefined()
    g.covers.push({ id: 99, kind: 'lily', x: g.player.x, y: 18, z: g.player.z, r: 3, rot: 0 }); g.player.y = 17; g.step({}, STEP); expect(g.player.hidden).toBe(true)
    g.step({}, STEP); expect(c.lure).toBeUndefined()
    const h = hunter(g, 6); run(g, 1); expect(h.state).not.toBe('notice'); expect(h.state).not.toBe('chase')
    const g2 = arena(); g2.covers.push({ id: 99, kind: 'lily', x: g2.player.x, y: 18, z: g2.player.z, r: 3, rot: 0 }); g2.player.y = 17; const f = fishBold(g2, 0.9, 1, 4.5); run(g2, 8); expect(f.lure).toBeUndefined()
  })
  it('a player inside a sanctuary is not seen by hunters, however bright the glow', () => {
    const g = arena(); const s = g.sanctuaries[0]; g.player.x = s.x; g.player.z = s.z; run(g, 5); expect(g.lureInfo()!.glow).toBe(1); expect(g.sanctuaryAt()).toBeDefined()
    const h = hunter(g, 6); run(g, 1); expect(h.state).not.toBe('notice'); expect(h.state).not.toBe('chase'); expect(g.stats.bites).toBe(0)
  })
})

describe('lure: it must never feed a player who does nothing', () => {
  it('a player who never moves eats no fish and next to nothing else in five minutes, in every level, with the lure and without', () => {
    for (const t of TIERS) for (const lure of [true, false]) {
      let fishEaten = 0, total = 0
      for (const seed of [1, 2]) {
        const g = mk(t, seed); g.player.hp = 1e6; g.debug({ traits: lure ? ['bio_lure'] : [] }); g.debug({ growth: GROW(t, BOT_SIZE[t]) })
        run(g, 300, () => { for (const e of g.events) if (e.type === 'eat') { total++; if (!['morsel', 'plankton', 'glow_mote'].includes(e.kind)) fishEaten++ } })
      }
      expect(fishEaten, `${t} lure=${lure}`).toBe(0); expect(total, `${t} lure=${lure}`).toBeLessThanOrEqual(2 * 3)
    }
  })
  it('the same in open water away from the sanctuaries, with plenty of fish around it (no hunters): fish gather but none is eaten', () => {
    for (const t of TIERS) {
      const g = arena(t, 3, ['bio_lure']); const r = g.worldDims().r
      for (let i = 0; i < 40; i++) { const kind = { pond: 'minnow', reef: 'reef_minnow', ocean: 'lantern_prey' }[t]; fish(g, kind, 8 + (i * 0.7) % (r / 3), i * 0.9) }
      let followers = 0; run(g, 300, () => { followers = Math.max(followers, g.lureInfo()!.followers) })
      expect(followers, t).toBeGreaterThanOrEqual(2); expect(g.stats.eaten, t).toBe(0)
    }
  })
})

describe('lure: a bot that waits, aims and lunges, against one that chases (several seeds)', () => {
  const SEEDS = [1, 2, 3, 4, 5, 6]
  const avg = (bot: 'chase' | 'waitLunge', lure: boolean, tier: TierId = 'pond', secs = 240, seeds = SEEDS) => {
    let prey = 0, big = 0, mass = 0
    for (const s of seeds) { const r = runLure(lureGame(tier, s, { lure }), bot, secs); prey += r.prey; big += r.big; mass += r.preyMass }
    const m = secs / 60 * seeds.length; return { prey: prey / m, big: big / m, mass: mass / m }
  }
  it('is deterministic', () => { expect(runLure(lureGame('pond', 2, { lure: true }), 'waitLunge', 60)).toEqual(runLure(lureGame('pond', 2, { lure: true }), 'waitLunge', 60)) })
  it('a still bot eats no fish in any level, with or without the lure', () => {
    for (const t of TIERS) for (const lure of [true, false]) expect(runLure(lureGame(t, 1, { lure }), 'still', 120).prey, `${t} ${lure}`).toBe(0)
  })
  it('waiting and lunging with the lure gathers prey (bigger ones too) much faster than waiting and lunging without it', () => {
    const w = avg('waitLunge', true), n = avg('waitLunge', false)
    console.log('waitLunge pond: lure', w, 'no lure', n)
    expect(w.prey).toBeGreaterThan(2 * (n.prey + 0.1)); expect(w.big).toBeGreaterThan(n.big)
  })
  it('chasing is not changed by the lure (the glow stays out while swimming): the same rate with and without', () => {
    const a = avg('chase', false, 'pond', 120, [1, 2, 3]), b = avg('chase', true, 'pond', 120, [1, 2, 3]); expect(b.prey).toBe(a.prey); expect(b.big).toBe(a.big)
  })
  it('over the three levels the waiting bot with the lure gathers a fair share of the chasing bot\'s bigger prey (at least 40%), and fewer fish overall in each: chasing is not pointless', () => {
    let wb = 0, cb = 0
    for (const t of TIERS) {
      const w = avg('waitLunge', true, t, 200, [1, 2, 3, 4]), c = avg('chase', false, t, 200, [1, 2, 3, 4])
      console.log(`${t} per minute, chase (no lure):`, c, 'wait + lure:', w)
      wb += w.big; cb += c.big; expect(w.prey, `${t} all prey`).toBeLessThan(c.prey)
    }
    expect(wb).toBeGreaterThan(0.4 * cb)
  })
})

describe('lure: the renderer fields, the text, determinism', () => {
  it('the game object, the snapshot player and the snapshot creatures carry the glow, the reach and each fish\'s lure state', () => {
    const g = arena(); const a = fishBold(g, 0.5, 1, 7), b = fishBold(g, 0, 0.4, 9, 2); run(g, 6)
    const s = snapshot(g); expect(s.player.lure).toEqual({ glow: g.lureInfo()!.glow, reach: g.lureInfo()!.reach, followers: g.lureInfo()!.followers })
    expect(s.player.lure!.glow).toBe(1); expect(s.player.lure!.reach).toBeCloseTo(T.reachMax, 6)
    const states = s.creatures.map((c) => c.lure).filter(Boolean); expect(states.length).toBeGreaterThanOrEqual(1)
    for (const st of states) expect(['coming', 'idling', 'startled', 'wary']).toContain(st)
    g.player.yaw += 1.6; g.step({}, STEP); expect(snapshot(g).creatures.some((c) => c.lure === 'startled')).toBe(true); void a; void b
    expect(g.lureInfo()).toBe(g.lureInfo()) // the same live object every time: no allocation per step
  })
  it('the trait text is short, plain, and says how to use it; so is the synergy text', () => {
    const g = mk(); const t = g.traitText('bio_lure'), s = g.synergyText('lantern_hunter')
    expect(t.length).toBeLessThan(260); expect(t.toLowerCase()).toContain('hold still'); expect(t.toLowerCase()).toContain('dash'); expect(t.toLowerCase()).toContain('hunters')
    expect(t).not.toMatch(/\d/); expect(t).not.toContain('deep water')
    const words = t.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean); expect(Math.max(...words.map((w) => w.length))).toBeLessThanOrEqual(8)
    expect(words.reduce((n, w) => n + w.length, 0) / words.length).toBeLessThan(5)
    expect(s.length).toBeLessThan(140); expect(s).toContain('Swift Fins')
    expect(createGame().traitText('bio_lure')).toContain('Draws smaller prey closer') // without the option the classic text stays
  })
  it('the same seed and the same moves give the same game, every time', () => {
    const play = () => { const g = arena('pond', 7); for (let i = 0; i < 12; i++) fishBold(g, 0, 1, 6 + i, i); const log: unknown[] = []
      for (let i = 0; i < 1500; i++) { g.step(i % 400 > 300 ? { dir: { x: 1, y: 0, z: 0.3 }, throttle: 1, dash: i % 400 === 320 } : {}, STEP); if (i % 100 === 0) log.push(snapshot(g)) } return log }
    expect(play()).toEqual(play())
  })
  it('a respawn or a new level starts the lure fresh', () => {
    const g = arena(); fishBold(g, 0.8, 1, 6); run(g, 6); expect(g.lureInfo()!.glow).toBe(1)
    g.mode = 'dead'; expect(g.respawnTier()).toBe(true); expect(g.lureInfo()!.glow).toBe(0); expect(g.lureInfo()!.followers).toBe(0); expect(g.creatures.every((c) => c.lure === undefined)).toBe(true)
  })
})
