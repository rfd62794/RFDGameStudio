// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: seeded chase scenarios for the Shoal Core dodge: ONE hunter that is already chasing, placed behind a bot player in open water (or near a
// wall or a corner), a policy for the player (stand, flee, dash, dodge ...) and a count of bites. Used by tools/shoal-dodge-report.ts (the
// before/after table) and by test_kit_shoalCore_dodge_sim.ts (the targets, with few seeds). The bot is deterministic and the core is seeded:
// no randomness of its own beyond a tiny seeded generator for positions. A bot, not a person: compare rows with each other.
import { createGame, SURVIVAL, SPECIES, STEP, bandY } from '../../src/engine/kit/shoalCore'
import type { DodgeKind, Game, GameOptions, Input, TierId } from '../../src/engine/kit/shoalCore'

export type Policy = 'stand' | 'flee' | 'dash' | 'dodgeLR' | 'dodgeUD' | 'dodgePass' | 'standDodge' | 'fleeDodge'
export type Place = 'open' | 'wall' | 'corner'
export interface Scenario { tier: TierId; kind: string; gap: number; place: Place; policy: Policy; seed: number; seconds?: number; /** a hunter that always comes back (the 30 s rows): when it loses interest or drifts more than 9 away it is put 7.5 away at a new bearing, chasing again, with its memory of dodges kept */ relentless?: boolean; options?: Partial<GameOptions>; /** called after every step (debugging) */ onStep?: (g: Game, hunter: Game['creatures'][number]) => void }
export interface Run {
  bites: number; bitten: boolean; firstBite?: number; dodges: number
  /** distance to the hunter 2 s after the first dodge (or 2 s after the start when the policy never dodged) */
  gap2?: number
}

export const POLICIES: { id: Policy; label: string }[] = [
  { id: 'stand', label: 'stand still' },
  { id: 'flee', label: 'flee straight' },
  { id: 'dash', label: 'flee, dash when the hunter is closer than 4' },
  { id: 'dodgeLR', label: 'flee, dodge left/right when closer than 3' },
  { id: 'dodgeUD', label: 'flee, dodge up/down when closer than 3' },
  { id: 'dodgePass', label: 'dodge, then swim past the hunter at 35 degrees' },
  { id: 'standDodge', label: 'stand still, dodge left/right whenever ready' },
  { id: 'fleeDodge', label: 'flee, dodge left/right whenever ready' },
]

function rng(seed: number): () => number { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const distToSegment = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
  const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2))
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t))
}

/** the start of a scenario: where the player is, which way it faces (and flees), and where the hunter is */
export function startOf(g: Game, o: Scenario): { px: number; pz: number; yaw: number; y: number } {
  const R = rng(o.seed * 31 + 7), w = g.worldDims(), band = bandY(SURVIVAL.world, o.kind, w)
  const y = band ? (band[0] + band[1]) / 2 : (w.floor + w.top) / 2
  let best = { px: 0, pz: 0, yaw: 0, score: Infinity }
  for (let k = 0; k < 400; k++) {
    let px: number, pz: number, yaw: number
    if (o.place === 'open') { // inside the middle of the world, fleeing along a line of open water
      const a = R() * Math.PI * 2, rho = (0.1 + 0.3 * R()) * w.r; px = Math.cos(a) * rho; pz = Math.sin(a) * rho; yaw = R() * Math.PI * 2
    } else { // 8 from the wall (a corner: 5), fleeing straight at it
      const a = R() * Math.PI * 2, rho = w.r - (o.place === 'wall' ? 8 : 5); px = Math.cos(a) * rho; pz = Math.sin(a) * rho; yaw = a
    }
    // the line of water the bot may use: 70 behind it, and ahead of it up to the wall (open water: 70 ahead too)
    const hx = Math.cos(yaw), hz = Math.sin(yaw)
    const ax = px - hx * 70, az = pz - hz * 70, bx = px + hx * (o.place === 'open' ? 70 : 10), bz = pz + hz * (o.place === 'open' ? 70 : 10)
    let score = 0
    for (const s of g.sanctuaries) { const d = distToSegment(s.x, s.z, ax, az, bx, bz); if (d < s.r + 14) score += 1 + (s.r + 14 - d) }
    for (const c of g.covers) { const d = distToSegment(c.x, c.z, ax, az, bx, bz); if (d < c.r + 3) score += 1 + (c.r + 3 - d) }
    if (score < best.score) best = { px, pz, yaw, score }
    if (score === 0) break
  }
  return { px: best.px, pz: best.pz, yaw: best.yaw, y }
}

export function runScenario(o: Scenario): Run {
  const g = createGame({ seed: o.seed, tier: 'pond', ...SURVIVAL, ...o.options })
  if (o.tier !== 'pond') g.debug({ tier: o.tier })
  g.creatures = []; g.grace = 0; g.player.hp = 1e9; g.player.invuln = 0
  const S = SPECIES[o.kind], w = g.worldDims()
  const st = startOf(g, o), p = g.player
  const hx = Math.cos(st.yaw), hz = Math.sin(st.yaw)
  p.x = st.px; p.z = st.pz; p.yaw = st.yaw; p.pitch = 0
  let py = st.y
  if (o.place === 'corner') { const band = bandY(SURVIVAL.world, o.kind, w); const m = 0.1 * (w.top - w.floor); py = Math.min(w.top - 1.2, band ? band[1] + m - 1.5 : w.top - 1.2) }
  p.y = py
  // every seed varies the start a little (a hunter is never exactly in line): the hunter is up to 0.9 to the side and 1 up or down, the player starts at 60 to 100% of its speed
  const J = rng(o.seed * 17 + 3), lat = (J() * 2 - 1) * 0.9, dy = (J() * 2 - 1) * 1.0, v0 = 0.6 + 0.4 * J()
  // the flee rows start already swimming away at full speed (the hunter came up behind a swimming player); the stand rows start at rest
  if (o.policy !== 'stand' && o.policy !== 'standDodge') { const top = (5.2 + g.playerSize() * 0.6) * v0; p.vx = hx * top; p.vz = hz * top }
  const c = g.spawnOne(o.kind, { x: st.px - hx * o.gap - hz * lat, y: (o.place === 'corner' ? py - 2 : py) + dy, z: st.pz - hz * o.gap + hx * lat })
  if (g.relation(c) !== 'threat') return { bites: 0, bitten: false, dodges: 0 }
  c.engaged = true; c.calmT = 0; c.chaseT = 0; c.state = 'chase'; c.yaw = st.yaw
  { const ex = p.x - c.x, ey = p.y - c.y, ez = p.z - c.z, el = Math.hypot(ex, ey, ez) || 1; c.hx = ex / el; c.hy = ey / el; c.hz = ez / el } // heading at the player
  void S
  const J2 = rng(o.seed * 13 + 5)
  const seconds = o.seconds ?? 12, steps = Math.round(seconds / STEP)
  let bites = 0, firstBite: number | undefined, dodges = 0, dodgeT: number | undefined, gap2: number | undefined, side = 0, passT = -1
  const dist = (): number => Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z)
  const away = (): { x: number; y: number; z: number } => { const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1e-6; return { x: dx / l, y: o.place === 'corner' ? dy / (Math.hypot(dx, dy, dz) || 1) : 0, z: dz / l } }
  const dodgeNow = (kind: DodgeKind): Input => { dodges++; if (dodgeT === undefined) dodgeT = g.time; return { dodge: kind } }
  const ready = (): boolean => !!g.dodgeInfo()?.ready
  let lastBites = 0
  for (let i = 0; i < steps; i++) {
    let inp: Input = {}
    const d = dist(), fl: Input = { dir: away(), throttle: 1 }
    switch (o.policy) {
      case 'stand': break
      case 'flee': inp = fl; break
      case 'dash': inp = { ...fl, dash: d < 4 }; break
      case 'dodgeLR': inp = d < 3 && ready() ? { ...fl, ...dodgeNow(side++ % 2 ? 'left' : 'right') } : fl; break
      case 'dodgeUD': inp = d < 3 && ready() ? { ...fl, ...dodgeNow(side++ % 2 ? 'down' : 'up') } : fl; break
      case 'dodgePass': {
        if (d < 3 && ready() && passT < 0) { inp = dodgeNow(side++ % 2 ? 'left' : 'right'); passT = g.time }
        else if (passT >= 0 && g.time - passT < 1) { // after the flip: swim past the hunter, 35 degrees off the line to it
          const a = Math.atan2(c.z - p.z, c.x - p.x) + (side % 2 ? -1 : 1) * 0.61; inp = { dir: { x: Math.cos(a), y: 0, z: Math.sin(a) }, throttle: 1 }
        } else inp = fl
        break
      }
      case 'standDodge': inp = ready() ? dodgeNow(side++ % 2 ? 'left' : 'right') : {}; break
      case 'fleeDodge': inp = ready() ? { ...fl, ...dodgeNow(side++ % 2 ? 'left' : 'right') } : fl; break
    }
    if (o.relentless && (c.state !== 'chase' || dist() > 9)) {
      const a = J2() * Math.PI * 2; c.x = p.x + Math.cos(a) * 7.5; c.z = p.z + Math.sin(a) * 7.5; c.y = p.y
      c.engaged = true; c.chaseT = 0; c.calmT = 0; c.noticeT = 0; c.state = 'chase'; c.overT = 0; c.recT = 0; c.hx = -Math.cos(a); c.hy = 0; c.hz = -Math.sin(a)
    }
    g.step(inp, STEP)
    o.onStep?.(g, c)
    if (g.stats.bites > lastBites) { bites += g.stats.bites - lastBites; lastBites = g.stats.bites; if (firstBite === undefined) firstBite = g.time }
    const ref = dodgeT ?? 0
    if (gap2 === undefined && g.time - ref >= 2 - 1e-9 && (dodgeT !== undefined || o.policy === 'stand' || o.policy === 'flee' || o.policy === 'dash')) gap2 = dist()
  }
  return { bites, bitten: bites > 0, firstBite, dodges, gap2 }
}

export interface Cell { n: number; bites: number; bitten: number; first: number; firstN: number; gap2: number; gap2N: number; dodges: number }
export function runCell(o: Omit<Scenario, 'seed'>, seeds: number[]): Cell {
  const c: Cell = { n: seeds.length, bites: 0, bitten: 0, first: 0, firstN: 0, gap2: 0, gap2N: 0, dodges: 0 }
  for (const seed of seeds) {
    const r = runScenario({ ...o, seed })
    c.bites += r.bites; c.bitten += r.bitten ? 1 : 0; c.dodges += r.dodges
    if (r.firstBite !== undefined) { c.first += r.firstBite; c.firstN++ }
    if (r.gap2 !== undefined) { c.gap2 += r.gap2; c.gap2N++ }
  }
  return c
}
export const fmt = (c: Cell): string => `${(c.bites / c.n).toFixed(2)} / ${Math.round(100 * c.bitten / c.n)}%`
/** which hunter kinds of a tier really bite a player standing still 1.5 behind them (at least 5% of the runs) */
export function bitingKinds(tier: TierId, seeds: number[], options?: Partial<GameOptions>): { kind: string; share: number }[] {
  const pop = Object.keys((SURVIVAL.world.pop as Record<string, Record<string, number>>)[tier])
  const out: { kind: string; share: number }[] = []
  for (const kind of pop) {
    const probe = createGame({ seed: 1, tier: 'pond', ...SURVIVAL }); if (tier !== 'pond') probe.debug({ tier })
    const c = probe.spawnOne(kind); if (probe.relation(c) !== 'threat') continue
    const cell = runCell({ tier, kind, gap: 1.5, place: 'open', policy: 'stand', options }, seeds)
    out.push({ kind, share: cell.bitten / cell.n })
  }
  return out
}
