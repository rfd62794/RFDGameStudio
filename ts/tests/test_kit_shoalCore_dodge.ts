// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core opt-in dodge: a quick flip to face the other way (left/right: 180 degree turn; up/down: half loop). Starting values
// (25 stamina, 1.5 s cooldown, 0.35 s) are in dodge.ts, not play-tested. Default behaviour is covered by the golden replay.
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { createGame, snapshot, STEP, SURVIVAL, DODGE, TIERS } from '../src/engine/kit/shoalCore'
import type { DodgeKind, Game, GameOptions, TierId } from '../src/engine/kit/shoalCore'
import { runCell } from './_shared/shoalDodgeSim'
import type { Place, Policy } from './_shared/shoalDodgeSim'

const KINDS: DodgeKind[] = ['left', 'right', 'up', 'down']
const mk = (extra: GameOptions = {}, tier: TierId = 'pond'): Game => { const g = createGame({ seed: 7, tier, ...SURVIVAL, ...extra }); g.grace = 1e6; g.creatures = []; g.player.hp = 1e6; return g }
const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a }
const FWD = { dir: { x: 1, y: 0, z: 0 }, throttle: 1 }
/** swim along +x for a moment so there is a heading and a speed to flip */
function cruise(g: Game, s = 1) { for (let i = 0; i < s / STEP; i++) g.step(FWD, STEP) }
function flip(g: Game, k: DodgeKind, input: object = {}) { g.step({ dodge: k, ...input }, STEP); const out = [{ x: g.player.x, y: g.player.y, z: g.player.z, yaw: g.player.yaw, pitch: g.player.pitch, d: g.dodgeInfo() }]
  for (let i = 0; i < 40 && g.dodgeInfo()?.kind; i++) { g.step(input, STEP); out.push({ x: g.player.x, y: g.player.y, z: g.player.z, yaw: g.player.yaw, pitch: g.player.pitch, d: g.dodgeInfo() }) } return out }

describe('dodge: nothing changes without the option', () => {
  it('no option: a dodge request is ignored, no event, no stamina spent, no dodge block in the snapshot', () => {
    const a = createGame({ seed: 3 }), b = createGame({ seed: 3 }); a.grace = b.grace = 0
    for (let i = 0; i < 300; i++) { a.step({ ...FWD, dodge: KINDS[i % 4] }, STEP); b.step(FWD, STEP); expect(a.events.some((e) => e.type === 'dodge')).toBe(false) }
    expect(JSON.stringify(snapshot(a))).toBe(JSON.stringify(snapshot(b))); expect(snapshot(a).player.dodge).toBeUndefined(); expect(a.dodgeOn).toBe(false); expect(a.dodgeInfo()).toBeUndefined()
  })
  it('the survival options without the dodge key behave exactly as before, and with it the flip is the only difference', () => {
    const { dodge: _d, ...rest } = SURVIVAL; void _d
    const a = createGame({ seed: 3, ...rest }), b = createGame({ seed: 3, ...SURVIVAL })
    for (let i = 0; i < 400; i++) { a.step(FWD, STEP); b.step(FWD, STEP) }
    const sa = snapshot(a), sb = snapshot(b); expect(sb.player.dodge).toMatchObject({ kind: null, ready: true }); delete sb.player.dodge; expect(sb).toEqual(sa)
  })
})

describe('dodge: the numbers', () => {
  it('starting values: 25 stamina, 1.5 s cooldown, 0.35 s, and the flip, push and hunter numbers, in one tunable place, part of the survival preset', () => {
    expect(DODGE).toEqual({
      cost: 25, cooldownS: 1.5, durationS: 0.35, flipSpeed: 2, push: { s: 0.3, boost: 1.2, angle: 0.5 },
      hunters: { range: 4, commitS: 0.9, recoverS: 1.5, turnRate: 0.9, waryS: 4 },
    }); expect(SURVIVAL.dodge).toBe(DODGE)
    const g = mk(); expect(g.dodgeInfo()).toMatchObject({ cost: 25, cooldownS: 1.5, ready: true, kind: null })
  })
  it('a dodge costs exactly the stamina, starts the cooldown, and announces itself once', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP)
    expect(g.player.stamina).toBeCloseTo(75 + 20 * STEP, 5); expect(g.events.filter((e) => e.type === 'dodge')).toEqual([{ type: 'dodge', kind: 'left' }])
    expect(g.dodgeInfo()?.cd).toBeGreaterThan(1.4)
  })
  it('too little stamina: nothing happens and nothing is spent', () => {
    const g = mk(); cruise(g); g.player.stamina = 24.9; const yaw = g.player.yaw
    g.step({ ...FWD, dodge: 'right' }, STEP)
    expect(g.dodgeInfo()?.kind).toBeNull(); expect(g.events.some((e) => e.type === 'dodge')).toBe(false); expect(g.dodgeInfo()?.cd).toBe(0)
    expect(g.player.stamina).toBeCloseTo(24.9 + 20 * STEP, 5); expect(Math.abs(g.player.yaw - yaw)).toBeLessThan(0.1)
    g.player.stamina = 25; g.step({ dodge: 'right' }, STEP); expect(g.dodgeInfo()?.kind).toBe('right') // exactly the cost is enough
  })
  it('on cooldown: nothing happens and nothing is spent; after 1.5 s it works again', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; flip(g, 'left')
    for (let i = 0; i < 0.5 / STEP; i++) g.step(FWD, STEP) // ~0.5 s after the start of the flip it is still cooling down
    g.player.stamina = 100; g.step({ ...FWD, dodge: 'right' }, STEP)
    expect(g.dodgeInfo()?.kind).toBeNull(); expect(g.player.stamina).toBeCloseTo(100, 5); expect(g.dodgeInfo()?.ready).toBe(false)
    for (let i = 0; i < 1.5 / STEP; i++) g.step(FWD, STEP)
    g.step({ dodge: 'right' }, STEP); expect(g.dodgeInfo()?.kind).toBe('right')
  })
  it('a second request while a flip is running is ignored', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); const s = g.player.stamina
    g.step({ dodge: 'up' }, STEP); g.step({ dodge: 'down' }, STEP); expect(g.dodgeInfo()?.kind).toBe('left'); expect(g.player.stamina).toBeGreaterThanOrEqual(s)
  })
  it('a dodge adds no invulnerability', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.player.invuln = 0; g.step({ dodge: 'up' }, STEP); expect(g.player.invuln).toBe(0)
    for (let i = 0; i < 30; i++) { g.step({}, STEP); expect(g.player.invuln).toBe(0) }
  })
  it('a hunter that reaches a flipping player outside a safe area still bites', () => {
    const g = mk(); g.grace = 0; g.player.hp = 3; g.player.x = 40; g.player.z = 40; g.player.y = 7; g.player.yaw = 0; g.player.stamina = 100
    const c = g.spawnOne('koi', { x: g.player.x + 0.5, y: 7, z: g.player.z }); c.wanderT = 1e6; c.wx = c.wy = c.wz = 0
    g.step({ dodge: 'left' }, STEP); g.step({}, STEP); expect(g.stats.bites).toBeGreaterThan(0)
  })
})

describe('dodge: the flip', () => {
  it('it takes the duration, about 0.35 s (the push after it is on top of that)', () => {
    for (const k of KINDS) { const g = mk(); cruise(g); g.player.stamina = 100; const n = flip(g, k).length; expect(n * STEP, k).toBeGreaterThan(0.33); expect(n * STEP, k).toBeLessThan(0.39) }
  })
  it('left and right: a 180 degree turn to that side, ending level and facing the opposite way, heading reversed', () => {
    for (const [k, sign] of [['right', 1], ['left', -1]] as [DodgeKind, number][]) {
      const g = mk(); cruise(g); g.player.stamina = 100; const y0 = g.player.yaw, vx0 = g.player.vx
      const f = flip(g, k); expect(f.some((q) => sign * wrap(q.yaw - y0) > 1.2 && sign * wrap(q.yaw - y0) < 3.14 - 0.2), k).toBe(true) // it really goes to that side
      expect(Math.abs(wrap(g.player.yaw - (y0 + Math.PI))), k).toBeLessThan(1e-6); expect(g.player.pitch, k).toBe(0)
      expect(vx0).toBeGreaterThan(3) // it was swimming along +x
    }
    const g = mk(); cruise(g); g.player.stamina = 100; flip(g, 'right'); expect(g.player.vx).toBeLessThan(-3) // the swim direction really reversed
  })
  it('up and down: a half loop that way, over the vertical, ending level, upright and facing the opposite way', () => {
    for (const [k, sign] of [['up', 1], ['down', -1]] as [DodgeKind, number][]) {
      const g = mk({}, 'pond'); g.player.y = 9; cruise(g, 0.3); g.player.stamina = 100; g.player.y = 9; g.player.pitch = 0; const y0 = g.player.yaw, ys = g.player.y
      const f = flip(g, k)
      expect(Math.max(...f.map((q) => sign * q.pitch)), k).toBeGreaterThan(Math.PI - 0.1) // the nose goes all the way round
      expect(f.some((q) => sign * q.pitch > Math.PI / 2 - 0.2 && sign * q.pitch < Math.PI / 2 + 0.2), k).toBe(true) // through the vertical
      expect(Math.abs(wrap(g.player.yaw - (y0 + Math.PI))), k).toBeLessThan(1e-6); expect(g.player.pitch, k).toBe(0)
      expect(Math.sign(Math.max(...f.map((q) => sign * (q.y - ys)))), k).toBe(1) // it climbs (or dives) first
      const roll = f.map((q) => q.d?.roll ?? 0); expect(Math.abs(roll[roll.length - 2]), k).toBeGreaterThan(2.5) // the half roll that ends upright
      expect(g.dodgeInfo()?.roll).toBe(0) // and the flip is over
    }
  })
  it('steering input during a flip is ignored; the heading is the flip\'s own', () => {
    const a = mk(), b = mk(); cruise(a); cruise(b); a.player.stamina = b.player.stamina = 100
    flip(a, 'left'); flip(b, 'left', { dir: { x: 0, y: 1, z: -1 }, throttle: 1 })
    expect(b.player.yaw).toBeCloseTo(a.player.yaw, 9); expect(b.player.x).toBeCloseTo(a.player.x, 9); expect(b.player.y).toBeCloseTo(a.player.y, 9)
  })
  it('it is deterministic: two games with the same inputs end identical', () => {
    const run = () => { const g = mk(); cruise(g); g.player.stamina = 100; flip(g, 'down'); for (let i = 0; i < 200; i++) g.step(i % 50 === 0 ? { dodge: KINDS[(i / 50) % 4] } : FWD, STEP); return JSON.stringify(snapshot(g)) }
    expect(run()).toBe(run())
  })
  it('the snapshot carries the dodge block and survives a JSON round trip', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'up' }, STEP); const s = snapshot(g)
    expect(s.player.dodge).toMatchObject({ kind: 'up', cost: 25, cooldownS: 1.5, ready: false }); expect(JSON.parse(JSON.stringify(s))).toEqual(s)
  })
})

describe('dodge: the edges of the world', () => {
  const within = (g: Game) => { const w = g.worldDims(), p = g.player; expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(w.r - g.playerSize() * 0.6 + 1e-6); expect(p.y).toBeGreaterThanOrEqual(w.floor + g.playerSize() * 0.36 - 1e-6); expect(p.y).toBeLessThanOrEqual(w.top - g.playerSize() * 0.24 + 1e-6) }
  it('at the world edge, facing out or along it, no kind passes the edge, in every tier', () => {
    for (const t of TIERS) for (const k of KINDS) for (const yaw of [0, Math.PI / 2, 0.4]) {
      const g = mk({}, t); const r = g.worldDims().r - 0.5; g.player.x = r; g.player.z = 0; g.player.y = 7; g.player.yaw = yaw; g.player.stamina = 100
      g.step({ dodge: k, ...FWD }, STEP); within(g)
      for (let i = 0; i < 60; i++) { g.step(FWD, STEP); within(g) }
    }
  })
  it('on the floor and under the surface, no kind goes through them', () => {
    for (const k of KINDS) for (const y of [0.7, 17.5]) { // pond: floor 0.6, top 18
      const g = mk(); g.player.x = 0; g.player.z = 30; g.player.y = y; g.player.yaw = 0; g.player.stamina = 100; g.step({ dodge: k }, STEP); within(g)
      for (let i = 0; i < 40; i++) { g.step({}, STEP); within(g) }
    }
  })
  it('a flip that ends against the edge still ends level', () => {
    const g = mk(); const r = g.worldDims().r - 0.5; g.player.x = r; g.player.z = 0; g.player.y = 7; g.player.yaw = 0; g.player.stamina = 100
    const f = flip(g, 'left', FWD); expect(f.length).toBeGreaterThan(5); expect(g.dodgeInfo()?.kind).toBeNull(); expect(Math.hypot(g.player.x, g.player.z)).toBeLessThanOrEqual(r + 1e-6)
  })
})

describe('dodge: with a dash, in a safe area, paused, and on death or a new level', () => {
  it('during a dash: it works, the dash goes on, the stamina is only spent for what was asked', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ ...FWD, dash: true }, STEP); expect(g.player.dash).toBeGreaterThan(0); const s = g.player.stamina
    g.step({ ...FWD, dodge: 'right' }, STEP); expect(g.dodgeInfo()?.kind).toBe('right'); expect(g.player.stamina).toBeCloseTo(s - 25, 5); expect(g.player.dash).toBeGreaterThan(0.2)
    for (let i = 0; i < 40; i++) { g.step({}, STEP); expect(Number.isFinite(g.player.x + g.player.y + g.player.z)).toBe(true) }
    const g2 = mk(); cruise(g2); g2.player.stamina = 40; g2.step({ ...FWD, dash: true }, STEP); g2.step({ dodge: 'left' }, STEP); expect(g2.dodgeInfo()?.kind).toBeNull() // 10 left after the dash
  })
  it('inside a sanctuary it works the same', () => {
    const g = mk(); cruise(g, 0.2); const s = g.sanctuaries[0]; g.player.x = s.x; g.player.z = s.z; g.player.stamina = 100; expect(g.sanctuaryAt()).toBeTruthy()
    g.step({ dodge: 'up' }, STEP); expect(g.dodgeInfo()?.kind).toBe('up'); expect(g.player.stamina).toBeLessThan(80)
  })
  it('paused (the host does not step): the flip and the cooldown do not advance; a zero-length step starts nothing', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); const before = g.dodgeInfo(), pos = [g.player.x, g.player.yaw]
    for (let i = 0; i < 100; i++) g.step({ dodge: 'right' }, 0)
    expect(g.dodgeInfo()).toEqual(before); expect([g.player.x, g.player.yaw]).toEqual(pos)
    const h = mk(); cruise(h); h.player.stamina = 100; h.step({ dodge: 'left' }, 0); expect(h.dodgeInfo()?.kind).toBeNull(); expect(h.player.stamina).toBe(100)
  })
  it('death ends the flip and the cooldown; a request while dead does nothing; the respawn starts clean', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); g.mode = 'dead'; g.step({ dodge: 'right' }, STEP)
    expect(g.dodgeInfo()).toMatchObject({ kind: null, cd: 0, ready: false }); expect(g.player.stamina).toBeGreaterThan(70)
    expect(g.respawnTier()).toBe(true); expect(g.dodgeInfo()).toMatchObject({ kind: null, cd: 0, ready: true }); expect(g.player.stamina).toBe(100)
  })
  it('a respawn clears a flip that is still running (no step in between), and the stamina starts full', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); expect(g.dodgeInfo()?.kind).toBe('left'); g.mode = 'dead'
    expect(g.respawnTier()).toBe(true); expect(g.dodgeInfo()).toMatchObject({ kind: null, push: 0, cd: 0, ready: true })
  })
  it('being bitten to death during a flip ends it the same step', () => {
    const g = mk(); g.grace = 0; g.player.hp = 1; g.player.x = 40; g.player.z = 40; g.player.y = 7; g.player.stamina = 100
    const c = g.spawnOne('koi', { x: g.player.x + 0.5, y: 7, z: g.player.z }); c.wanderT = 1e6; c.wx = c.wy = c.wz = 0
    g.step({ dodge: 'left' }, STEP); expect(g.mode).toBe('dead'); expect(g.dodgeInfo()).toMatchObject({ kind: null, push: 0, cd: 0 }) // right after the step that killed, not one step later
  })
  it('victory (and a request while not playing) does nothing', () => {
    const g = mk(); g.mode = 'victory'; g.player.stamina = 100; g.step({ dodge: 'up' }, STEP); expect(g.dodgeInfo()?.kind).toBeNull(); expect(g.player.stamina).toBe(100)
  })
  it('a level change ends the flip and the cooldown', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); g.debug({ tier: 'reef' }); expect(g.dodgeInfo()).toMatchObject({ kind: null, cd: 0 })
    g.step({ dodge: 'down' }, STEP); g.restartRun(); expect(g.dodgeInfo()).toMatchObject({ kind: null, cd: 0, ready: true })
    const h = mk(); h.debug({ growth: 1e4 }); h.step({}, STEP); expect(h.ascendReady).toBe(true); h.player.stamina = 100; h.step({ dodge: 'left' }, STEP); expect(h.ascend()).toBe(true); expect(h.dodgeInfo()).toMatchObject({ kind: null, cd: 0 })
  })
  it('junk requests are ignored', () => {
    const g = mk(); g.player.stamina = 100; for (const v of ['', 'forward', 'LEFT', 1, null, {}, true]) g.step({ dodge: v as unknown as DodgeKind }, STEP); expect(g.dodgeInfo()?.kind).toBeNull(); expect(g.player.stamina).toBe(100)
  })
})

// ---- the hunters, the push, the exit and the rest of the review's list -------------------------------------------------------------------------------

/** a player cruising along +x in open water at the middle of the pond, and one chasing koi `gap` behind it (all other creatures gone, no sanctuary near) */
function chase(gap: number, extra: GameOptions = {}, kind = 'koi') {
  const g = mk(extra); g.grace = 0; for (const s of g.sanctuaries) { s.x = 1e4; s.z = 1e4 }
  const p = g.player; p.x = 0; p.z = 0; p.y = 9; p.yaw = 0; p.vx = 5.5; p.stamina = 100
  const c = g.spawnOne(kind, { x: -gap, y: 9, z: 0 }); c.engaged = true; c.calmT = 0; c.chaseT = 0; c.state = 'chase'; c.hx = 1; c.hy = 0; c.hz = 0
  return { g, c, p }
}
const skidOf = (g: Game, id: number) => snapshot(g).creatures.find((q) => q.id === id)?.skid
const dist = (g: Game, c: { x: number; y: number; z: number }) => Math.hypot(c.x - g.player.x, c.y - g.player.y, c.z - g.player.z)

describe('dodge: a hunter chasing close behind commits, swims past, and has to turn round', () => {
  it('it keeps its line for 0.9 s, then comes round at a limited rate, and the snapshot says so', () => {
    const { g, c } = chase(2.5); g.step({ dodge: 'right' }, STEP)
    expect(c.overT).toBeCloseTo(0.9 - STEP, 6); expect(skidOf(g, c.id)).toBe('past'); const h = [c.hx, c.hy, c.hz]
    for (let i = 0; i < 0.8 / STEP; i++) g.step({}, STEP)
    expect([c.hx, c.hy, c.hz]).toEqual(h) // never turned while it kept its line
    for (let i = 0; i < 0.2 / STEP; i++) g.step({}, STEP)
    expect(skidOf(g, c.id)).toBe('turn'); expect(c.recT).toBeGreaterThan(0)
    const a0 = Math.atan2(c.hz as number, c.hx as number); let worst = 0, prev = a0, turned = 0
    for (let i = 0; i < 1.4 / STEP; i++) { g.step({}, STEP); if ((c.recT ?? 0) <= 0) break; const a = Math.atan2(c.hz as number, c.hx as number); worst = Math.max(worst, Math.abs(wrap(a - prev)) / STEP); turned += Math.abs(wrap(a - prev)); prev = a }
    expect(turned).toBeGreaterThan(0.5) // it really was turning round
    expect(worst).toBeLessThanOrEqual(0.9 + 1e-6) // turning at most 0.9 rad/s while it recovers (the survival chase alone allows 1.3)
  })
  it('after the dodge the gap 2 s later is clearly larger than without it', () => {
    for (const k of KINDS) {
      const a = chase(2.5), b = chase(2.5); a.g.step({ dodge: k }, STEP); b.g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP)
      for (let i = 0; i < 2 / STEP; i++) { a.g.step({ dir: { x: -1, y: 0, z: 0 }, throttle: 1 }, STEP); b.g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP) }
      expect(dist(a.g, a.c), k).toBeGreaterThan(dist(b.g, b.c) + 2.5)
    }
  })
  it('the player and the hunter pass each other: a koi 2.5 behind never touches a player who dodges, from any heading', () => {
    for (const yaw of [0, 1, -2.3, 3, Math.PI / 2]) for (const k of KINDS) {
      const { g, c, p } = chase(2.5); p.yaw = yaw; p.vx = Math.cos(yaw) * 5.5; p.vz = Math.sin(yaw) * 5.5
      c.x = -Math.cos(yaw) * 2.5; c.z = -Math.sin(yaw) * 2.5; c.hx = Math.cos(yaw); c.hz = Math.sin(yaw)
      g.step({ dodge: k }, STEP); let closest = 99
      for (let i = 0; i < 2 / STEP; i++) { g.step({}, STEP); closest = Math.min(closest, dist(g, c)) }
      expect(g.stats.bites, `${k} at yaw ${yaw}`).toBe(0); expect(closest, `${k} at yaw ${yaw}`).toBeGreaterThan(1.24)
    }
  })
  it('a hunter that really touches the player still bites: no invulnerability', () => {
    const { g, c } = chase(0.6); g.player.hp = 3; g.step({ dodge: 'left' }, STEP); expect(c.overT).toBeGreaterThan(0.8); expect(g.stats.bites).toBe(1); expect(g.player.invuln).toBeCloseTo(1.4, 5)
  })
  it('a hunter that is far away, not chasing, only noticing, calm or an ordinary creature is not touched', () => {
    const far = chase(4.5), notice = chase(2.5), calm = chase(2.5), patrol = chase(2.5), prey = chase(2.5, {}, 'minnow')
    notice.c.engaged = false; notice.c.state = 'notice'; notice.c.noticeT = 0.5; calm.c.engaged = false; calm.c.state = 'patrol'; calm.c.calmT = 5
    patrol.c.engaged = false; patrol.c.state = 'patrol'
    for (const q of [far, notice, calm, patrol, prey]) { q.g.step({ dodge: 'left' }, STEP); expect(q.c.overT ?? 0).toBe(0); expect(skidOf(q.g, q.c.id)).toBeUndefined() }
    const all = chase(3.9); all.g.step({ dodge: 'left' }, STEP); expect(all.c.overT).toBeGreaterThan(0) // just inside the range
  })
  it('without the push and hunter numbers the dodge is only the flip: hunters behave exactly as with no dodge at all', () => {
    const plain = { cost: 25, cooldownS: 1.5, durationS: 0.35 }
    const a = chase(2.5, { dodge: plain }); a.g.step({ dodge: 'left' }, STEP)
    expect(a.g.dodgeInfo()?.kind).toBe('left'); expect(a.c.overT ?? 0).toBe(0); expect(a.c.waryT ?? 0).toBe(0); expect(skidOf(a.g, a.c.id)).toBeUndefined()
    const c = a.c, b = chase(2.5, { dodge: plain }); b.g.step({ dodge: 'left' }, STEP); expect([c.x, c.y, c.z]).toEqual([b.c.x, b.c.y, b.c.z]) // and it is the same every time
  })
  it('dodging again at once does not fool the same hunter again: it is wary for 4 s from the first dodge', () => {
    const { g, c } = chase(2.5); g.step({ dodge: 'left' }, STEP); expect(c.overT).toBeGreaterThan(0)
    for (let i = 0; i < 1.5 / STEP; i++) g.step({}, STEP)
    c.engaged = true; c.state = 'chase'; c.x = g.player.x - 2; c.z = g.player.z; g.player.stamina = 100
    g.step({ dodge: 'right' }, STEP); expect(g.dodgeInfo()?.kind).toBe('right'); expect(c.overT ?? 0).toBe(0) // the dodge happened, the hunter was not fooled
    for (let i = 0; i < 3 / STEP; i++) g.step({}, STEP) // 4.5 s after the first dodge
    c.engaged = true; c.state = 'chase'; c.x = g.player.x - 2; c.z = g.player.z; g.player.stamina = 100
    g.step({ dodge: 'left' }, STEP); expect(c.overT).toBeGreaterThan(0.8) // ready for it again
  })
  it('a far hunter and a dodge leave every other creature exactly as without the dodge', () => {
    const a = chase(30), b = chase(30); b.g.player.stamina = 100; a.c.engaged = b.c.engaged = false; a.c.state = b.c.state = 'patrol' // an ordinary wandering hunter far away
    for (let i = 0; i < 240; i++) { a.g.step(i === 0 ? { dodge: 'left' } : { dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP); b.g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: 1 }, STEP) }
    expect(snapshot(a.g).creatures).toEqual(snapshot(b.g).creatures)
  })
  it('death, a respawn and a new level make a dodged hunter itself again', () => {
    const { g, c } = chase(2.5); g.step({ dodge: 'left' }, STEP); expect(c.waryT).toBeGreaterThan(0); g.mode = 'dead'; g.respawnTier()
    expect([c.overT ?? 0, c.recT ?? 0, c.waryT ?? 0]).toEqual([0, 0, 0])
  })
})

describe('dodge: the path, the push and the exit', () => {
  const displacement = (dt: number, yaw: number, k: DodgeKind = 'right') => {
    const g = mk(); g.player.x = 0; g.player.z = 0; g.player.y = 9; g.player.yaw = yaw; g.player.vx = Math.cos(yaw) * 5.5; g.player.vz = Math.sin(yaw) * 5.5; g.player.stamina = 100
    const n = Math.round(0.65 / dt); for (let i = 0; i < n; i++) g.step(i === 0 ? { dodge: k } : {}, dt)
    const dx = g.player.x, dz = g.player.z // in the frame of the start heading
    return { along: dx * Math.cos(yaw) + dz * Math.sin(yaw), side: -dx * Math.sin(yaw) + dz * Math.cos(yaw), y: g.player.y, yaw: g.player.yaw, kind: g.dodgeInfo()?.kind }
  }
  it('the path does not depend on the length of the host\'s step (60 Hz, 15 Hz, 7.7 Hz, 3 Hz, one step)', () => {
    for (const k of KINDS) {
      const ref = displacement(STEP, 0, k)
      for (const dt of [0.065, 0.13, 0.325, 0.65]) { const d = displacement(dt, 0, k); expect(Math.abs(d.along - ref.along), `${k} dt ${dt}`).toBeLessThan(0.2); expect(Math.abs(d.side - ref.side), `${k} dt ${dt}`).toBeLessThan(0.2); expect(Math.abs(d.y - ref.y), `${k} dt ${dt}`).toBeLessThan(0.2) }
    }
  })
  it('the path is the same from every heading (rotated)', () => {
    const ref = displacement(STEP, 0, 'right')
    for (const yaw of [1, -2.3, 3.1, Math.PI / 2, -Math.PI / 2]) { const d = displacement(STEP, yaw, 'right'); expect(d.along).toBeCloseTo(ref.along, 6); expect(d.side).toBeCloseTo(ref.side, 6); expect(Math.abs(wrap(d.yaw - (yaw + Math.PI)))).toBeLessThan(1e-6) }
  })
  it('a right turn carries the player to the right, a left turn to the left, by about 2 units, and the exit is on the same side', () => {
    const r = displacement(STEP, 0, 'right'), l = displacement(STEP, 0, 'left')
    expect(r.side).toBeGreaterThan(1.5); expect(l.side).toBeLessThan(-1.5); expect(r.side).toBeCloseTo(-l.side, 6)
    const g = mk(); g.player.y = 9; cruise(g, 0.3); g.player.stamina = 100; const x0 = g.player.x, z0 = g.player.z; g.player.vx = 5.5
    flip(g, 'right'); const vSide = g.player.vz, vBack = g.player.vx // the velocity the flip leaves with (at the end of the flip, before the push settles)
    expect(vBack).toBeLessThan(0); expect(vSide).toBeGreaterThanOrEqual(0); void x0; void z0
  })
  it('the exit is a short push at 1.2 times the top speed along the new heading, 0.5 rad to the side, then steering is free again', () => {
    const g = mk(); g.player.y = 9; g.player.x = 0; g.player.z = 0; g.player.yaw = 0; g.player.vx = 5.5; g.player.stamina = 100
    g.step({ dodge: 'right' }, STEP); let sawPush = false
    for (let i = 0; i < 80; i++) {
      g.step({}, STEP); const d = g.dodgeInfo() as NonNullable<ReturnType<Game['dodgeInfo']>>
      if (d.push > 0) { sawPush = true; expect(d.kind).toBeNull(); const v = Math.hypot(g.player.vx, g.player.vz); expect(v).toBeCloseTo((5.2 + 0.48 * 0.6) * 1.2, 2); expect(Math.atan2(g.player.vz, g.player.vx)).toBeCloseTo(Math.PI - 0.5, 3) }
    }
    expect(sawPush).toBe(true); expect(g.dodgeInfo()).toMatchObject({ kind: null, push: 0 })
    const h = mk(); h.player.y = 9; h.player.stamina = 100; h.step({ dodge: 'up' }, STEP)
    for (let i = 0; i < 0.35 / STEP + 2; i++) h.step({}, STEP)
    expect(h.player.vy).toBeGreaterThan(0.5) // a loop pushes a little up, not sideways
  })
  it('flips that start with the nose up or down end level, and a turn from a climb eases the pitch to level', () => {
    for (const pitch0 of [0.6, -0.5]) for (const k of KINDS) {
      const g = mk(); g.player.y = 9; g.player.x = 0; g.player.z = 0; g.player.pitch = pitch0; g.player.stamina = 100
      const f = flip(g, k); expect(g.player.pitch, `${k} ${pitch0}`).toBe(0); expect(f[0].pitch, `${k} ${pitch0}`).not.toBe(0)
      if (k === 'left' || k === 'right') { const ps = f.map((q) => Math.abs(q.pitch)); for (let i = 1; i < ps.length; i++) expect(ps[i], `${k} ${pitch0}`).toBeLessThanOrEqual(ps[i - 1] + 1e-9) }
    }
  })
  it('a loop does not swing the yaw, and a turn does not swing the pitch, while it runs', () => {
    const a = mk(); a.player.y = 9; a.player.stamina = 100; const y0 = a.player.yaw; for (const q of flip(a, 'up').slice(0, -1)) expect(q.yaw).toBeCloseTo(y0, 9)
    const b = mk(); b.player.y = 9; b.player.stamina = 100; for (const q of flip(b, 'left').slice(0, -1)) expect(q.pitch).toBeCloseTo(0, 9)
  })
  it('the world edge never turns a flip inward and draws no random numbers: the heading follows the flip all the way', () => {
    const g = mk(); const r = g.worldDims().r - 0.5; g.player.x = r; g.player.z = 0; g.player.y = 7; g.player.yaw = 0; g.player.stamina = 100
    const f = flip(g, 'right', FWD); const y0 = 0
    f.slice(0, -1).forEach((q, i) => { const t = Math.min(1, (i + 1) * STEP / 0.35), e = t * t * (3 - 2 * t); expect(q.yaw, `step ${i}`).toBeCloseTo(y0 + Math.PI * e, 6) })
    const h = mk(), twin = mk(); h.player.x = r; h.player.z = 0; h.player.y = 7; h.player.stamina = 100; twin.player.y = 7
    flip(h, 'left', FWD); expect(h.spawnOne('morsel').y).toBeCloseTo(twin.spawnOne('morsel').y, 9) // the next random draw is the one a game that never touched the edge makes
  })
  it('the cooldown counts from the start of the flip, not from its end', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP)
    for (let i = 0; i < 1.4 / STEP; i++) g.step({}, STEP); g.player.stamina = 100
    g.step({ dodge: 'right' }, STEP); expect(g.dodgeInfo()?.kind).toBeNull() // 1.42 s after the start: still cooling down
    for (let i = 0; i < 0.12 / STEP; i++) g.step({}, STEP); g.player.stamina = 100
    g.step({ dodge: 'right' }, STEP); expect(g.dodgeInfo()?.kind).toBe('right') // 1.55 s after the start: the flip's own 0.65 s are not added on
  })
  it('a dash cannot start during a flip or its push; one that was running goes on; afterwards a dash works', () => {
    const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); const s = g.player.stamina
    g.step({ dash: true }, STEP); expect(g.player.dash).toBe(0); expect(g.player.stamina).toBeGreaterThan(s - 1); expect(g.events.some((e) => e.type === 'dash')).toBe(false)
    for (let i = 0; i < 0.5 / STEP; i++) { g.step({ dash: true }, STEP); expect(g.player.dash, `step ${i}`).toBe(0) }
    for (let i = 0; i < 0.5 / STEP; i++) g.step({}, STEP); g.player.stamina = 100; g.step({ dash: true }, STEP); expect(g.player.dash).toBeGreaterThan(0)
  })
  it('victory in the same step clears the flip and the cooldown, and continuing the game carries nothing over', () => {
    const g = mk({}, 'ocean'); g.player.y = 12; g.player.stamina = 100; g.debug({ growth: 1e5 })
    g.step({ dodge: 'left' }, STEP); expect(g.mode).toBe('victory'); expect(g.dodgeInfo()).toMatchObject({ kind: null, push: 0, cd: 0 })
    g.continueAfterApex(); const yaw = g.player.yaw; g.step({}, STEP); expect(g.player.yaw).toBe(yaw); expect(g.dodgeInfo()).toMatchObject({ kind: null, cd: 0, ready: true })
  })
})

describe('dodge: invalid numbers and steps', () => {
  const ok = { cost: 25, cooldownS: 1.5, durationS: 0.35 }
  it('createGame rejects a tuning with a NaN, negative, infinite or missing number, naming the field', () => {
    const bad: [string, object][] = [
      ['cost', { ...ok, cost: NaN }], ['cost', { ...ok, cost: -50 }], ['cost', { ...ok, cost: 101 }], ['cost', {}], ['cooldownS', { ...ok, cooldownS: NaN }], ['cooldownS', { ...ok, cooldownS: -1 }],
      ['durationS', { ...ok, durationS: NaN }], ['durationS', { ...ok, durationS: 0 }], ['durationS', { ...ok, durationS: Infinity }], ['flipSpeed', { ...ok, flipSpeed: 0 }],
      ['push.s', { ...ok, push: { s: -1, boost: 1, angle: 0.5 } }], ['push.angle', { ...ok, push: { s: 0.3, boost: 1, angle: NaN } }], ['hunters.range', { ...DODGE, hunters: { ...DODGE.hunters, range: NaN } }],
      ['hunters.turnRate', { ...DODGE, hunters: { ...DODGE.hunters, turnRate: 0 } }], ['hunters.waryS', { ...DODGE, hunters: { ...DODGE.hunters, waryS: -1 } }],
    ]
    for (const [name, d] of bad) expect(() => createGame({ seed: 1, dodge: d as never }), name).toThrow(new RegExp(`dodge\\.${name.replace('.', '\\.')}`))
    expect(() => createGame({ seed: 1, dodge: ok })).not.toThrow(); expect(() => createGame({ seed: 1, dodge: DODGE })).not.toThrow(); expect(() => createGame({ seed: 1 })).not.toThrow()
  })
  it('a negative, zero or NaN step never winds the flip or the cooldown back', () => {
    for (const bad of [-1, -0.2, NaN, 0]) {
      const g = mk(); cruise(g); g.player.stamina = 100; g.step({ dodge: 'left' }, STEP); for (let i = 0; i < 5; i++) g.step({}, STEP)
      const before = JSON.stringify(g.dodgeInfo()); g.step({}, bad); expect(JSON.stringify(g.dodgeInfo()), `dt ${bad}`).toBe(before)
    }
  })
})

describe('dodge: the targets against the chase simulation (few seeds; the full table is tools/shoal-dodge-report.ts)', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1)
  const share = (kind: string, tier: TierId, gap: number, place: Place, policy: Policy) => runCell({ tier, kind, gap, place, policy }, seeds).bitten / seeds.length
  it('pond koi: dodging 2.5 behind is bitten less than standing still, no more than fleeing, as rarely as dashing', () => {
    const d = share('koi', 'pond', 2.5, 'open', 'dodgeLR'), f = share('koi', 'pond', 2.5, 'open', 'flee'), s = share('koi', 'pond', 2.5, 'open', 'stand'), h = share('koi', 'pond', 2.5, 'open', 'dash')
    expect(d).toBeLessThan(s - 0.2); expect(d).toBeLessThanOrEqual(f + 0.001); expect(d).toBeLessThanOrEqual(h + 0.1)
  })
  it('pond koi: 8 from the wall, the dodge is clearly better than fleeing straight', () => {
    expect(share('koi', 'pond', 2.5, 'wall', 'dodgeLR')).toBeLessThan(share('koi', 'pond', 2.5, 'wall', 'flee') - 0.2)
  })
  it('pond koi: 2 s after the start the gap is clearly larger with the dodge', () => {
    const g2 = (pol: Policy) => { const c = runCell({ tier: 'pond', kind: 'koi', gap: 2.5, place: 'open', policy: pol }, seeds); return c.gap2 / c.gap2N }
    expect(g2('dodgeLR')).toBeGreaterThan(g2('flee') + 2)
  })
  it('dodging whenever ready for 30 s without moving on still gets the player caught in a fair share of the runs (a hunter that arrives from 6 away, one that gives up as usual and one that always comes back)', () => {
    for (const relentless of [false, true]) {
      const c = runCell({ tier: 'pond', kind: 'koi', gap: 6, place: 'open', policy: 'standDodge', seconds: 30, relentless }, seeds)
      expect(c.bitten / c.n, `relentless ${relentless}`).toBeGreaterThanOrEqual(0.2)
    }
  })
})
