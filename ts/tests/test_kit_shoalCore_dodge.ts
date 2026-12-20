// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: Shoal Core opt-in dodge: a quick flip to face the other way (left/right: 180 degree turn; up/down: half loop). Starting values
// (25 stamina, 1.5 s cooldown, 0.35 s) are in dodge.ts, not play-tested. Default behaviour is covered by the golden replay.
// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { createGame, snapshot, STEP, SURVIVAL, DODGE, TIERS } from '../src/engine/kit/shoalCore'
import type { DodgeKind, Game, GameOptions, TierId } from '../src/engine/kit/shoalCore'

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
  it('starting values: 25 stamina, 1.5 s cooldown, 0.35 s, in one tunable place, part of the survival preset', () => {
    expect(DODGE).toEqual({ cost: 25, cooldownS: 1.5, durationS: 0.35 }); expect(SURVIVAL.dodge).toBe(DODGE)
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
  it('it takes the duration, about 0.35 s', () => {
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
  it('being bitten to death during a flip ends it the same step', () => {
    const g = mk(); g.grace = 0; g.player.hp = 1; g.player.x = 40; g.player.z = 40; g.player.y = 7; g.player.stamina = 100
    const c = g.spawnOne('koi', { x: g.player.x + 0.5, y: 7, z: g.player.z }); c.wanderT = 1e6; c.wx = c.wy = c.wz = 0
    g.step({ dodge: 'left' }, STEP); g.step({}, STEP); expect(g.mode).toBe('dead'); expect(g.dodgeInfo()?.kind).toBeNull(); expect(g.dodgeInfo()?.cd).toBe(0)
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
