// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: the escape comparison for the angle of a left or right dodge (turnAngle): ONE hunter that is already chasing, placed at a bearing and a
// gap from a player that is swimming at full speed, a player that dodges at once (or never) and then keeps swimming along the way it faces, and
// "caught" = at least one bite within 5 s. Used by tools/shoal-dodge-angle-report.ts (the table) and test_kit_shoalCore_dodge.ts (fixed seeds).
// A bot, not a person: compare rows with each other. The core is seeded; no randomness beyond a tiny seeded generator for the start jitter.
import { createGame, SURVIVAL, STEP } from '../../src/engine/kit/shoalCore'
import type { DodgeKind, DodgeTuning, GameOptions, TierId } from '../../src/engine/kit/shoalCore'
import { bitingKinds, startOf } from './shoalDodgeSim'

export type Mode = 'none' | 'half' | 'quarter'
/** where the hunter is, as an angle from the way the player swims (PI = straight behind, +-30 degrees either side of that, 90 degrees = from the side) */
export const BEARINGS: { id: string; rad: number }[] = [
  { id: 'behind', rad: Math.PI }, { id: 'behind+30', rad: Math.PI - Math.PI / 6 }, { id: 'behind-30', rad: -Math.PI + Math.PI / 6 }, { id: 'side right', rad: Math.PI / 2 }, { id: 'side left', rad: -Math.PI / 2 },
]
export const GAPS = [1.5, 2.5, 4]
/** what the player does after the dodge: `ahead` swims the way the fish faces (no further steering); `away` swims straight away from the hunter (the turn rate still limits how fast it comes round) */
export type After = 'ahead' | 'away'
export interface EscapeScenario { after?: After; tier: TierId; kind: string; gap: number; bearing: number; mode: Mode; side: 'left' | 'right'; seed: number; seconds?: number; dodge?: DodgeTuning }
function rng(seed: number): () => number { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/** the dodge numbers the half turn had before the quarter turn (PR 444 and 445, written out so the baseline cannot drift when the preset is tuned) */
export const HALF_TURN_BEFORE: DodgeTuning = { cost: 25, cooldownS: 1.5, durationS: 0.35, flipSpeed: 2, push: { s: 0.3, boost: 1.2, angle: 0.5 }, hunters: { range: 4, commitS: 0.9, recoverS: 1.5, turnRate: 0.9, waryS: 4 }, turnAngle: Math.PI }
/** the dodge of a mode: `half` is the old half turn with its old numbers, `quarter` the preset (or `quarter` numbers given) */
export const tuningFor = (mode: Mode, quarter: DodgeTuning = SURVIVAL.dodge): DodgeTuning => (mode === 'half' ? HALF_TURN_BEFORE : { ...quarter, turnAngle: Math.PI / 2 })

/** true when the hunter bit the player within `seconds` (default 5) */
export function escapeRun(o: EscapeScenario): { caught: boolean; firstBite?: number } {
  const options: Partial<GameOptions> = o.mode === 'none' ? {} : { dodge: tuningFor(o.mode, o.dodge) }
  const g = createGame({ seed: o.seed, tier: 'pond', ...SURVIVAL, ...options })
  if (o.tier !== 'pond') g.debug({ tier: o.tier })
  g.creatures = []; g.grace = 0; g.player.hp = 1e9; g.player.invuln = 0
  const st = startOf(g, { tier: o.tier, kind: o.kind, gap: o.gap, place: 'open', policy: 'flee', seed: o.seed }), p = g.player
  p.x = st.px; p.z = st.pz; p.y = st.y; p.yaw = st.yaw; p.pitch = 0
  const J = rng(o.seed * 17 + 3), lat = (J() * 2 - 1) * 0.9, dy = (J() * 2 - 1) * 1.0, v0 = 0.6 + 0.4 * J()
  const top = (5.2 + g.playerSize() * 0.6) * v0; p.vx = Math.cos(st.yaw) * top; p.vz = Math.sin(st.yaw) * top
  const b = st.yaw + o.bearing, bx = Math.cos(b), bz = Math.sin(b)
  const c = g.spawnOne(o.kind, { x: st.px + bx * o.gap - bz * lat, y: st.y + dy, z: st.pz + bz * o.gap + bx * lat })
  if (g.relation(c) !== 'threat') return { caught: false }
  c.engaged = true; c.calmT = 0; c.chaseT = 0; c.state = 'chase'; c.yaw = b + Math.PI
  { const ex = p.x - c.x, ey = p.y - c.y, ez = p.z - c.z, el = Math.hypot(ex, ey, ez) || 1; c.hx = ex / el; c.hy = ey / el; c.hz = ez / el }
  const steps = Math.round((o.seconds ?? 5) / STEP); let firstBite: number | undefined, last = 0
  const kind: DodgeKind = o.side
  for (let i = 0; i < steps; i++) {
    // the player keeps swimming the way it faces (before the dodge: the way it was going), at full speed
    let dx = Math.cos(p.yaw), dz = Math.sin(p.yaw)
    if (o.after === 'away' && i > 0) { const ax = p.x - c.x, az = p.z - c.z, l = Math.hypot(ax, az) || 1; dx = ax / l; dz = az / l }
    const inp = { dir: { x: dx, y: 0, z: dz }, throttle: 1, ...(i === 0 && o.mode !== 'none' ? { dodge: kind } : {}) }
    g.step(inp, STEP)
    if (g.stats.bites > last) { last = g.stats.bites; if (firstBite === undefined) firstBite = g.time }
  }
  return { caught: firstBite !== undefined, firstBite }
}

const kindCache = new Map<string, string[]>()
/** the hunter kinds of a tier that really bite (at least 5% of 40 runs of a player standing still, hunter 1.5 behind: the same rule as the dodge report) */
export function hunterKinds(tier: TierId): string[] {
  const hit = kindCache.get(tier); if (hit) return hit
  const kinds = bitingKinds(tier, Array.from({ length: 40 }, (_, i) => i + 1)).filter((k) => k.share >= 0.05).map((k) => k.kind)
  kindCache.set(tier, kinds); return kinds
}

/** the bearings are 150 and 210 degrees (30 off straight behind): the hunter is only a little to one side, so `centre` is only exactly behind */
export interface Tally { n: number; caught: number }
/** share caught over every (kind, gap, bearing, both dodge sides, seed) that matches `filter` */
export function tally(mode: Mode, after: After, tiers: TierId[], seeds: number[], filter: (k: { tier: TierId; kind: string; gap: number; bearing: string; side: string; rel: 'away' | 'toward' | 'centre' }) => boolean = () => true, dodge?: DodgeTuning): Tally {
  const t: Tally = { n: 0, caught: 0 }
  for (const tier of tiers) for (const kind of hunterKinds(tier)) for (const gap of GAPS) for (const br of BEARINGS) for (const side of ['left', 'right'] as const) {
    const sn = Math.sin(br.rad), rel = Math.abs(sn) < 1e-9 ? 'centre' : (side === 'right') === (sn > 0) ? 'toward' : 'away' // the hunter is on the right when sin(bearing) > 0
    if (!filter({ tier, kind, gap, bearing: br.id, side, rel })) continue
    for (const seed of seeds) { const r = escapeRun({ tier, kind, gap, bearing: br.rad, mode, side, seed, dodge, after }); t.n++; t.caught += r.caught ? 1 : 0 }
  }
  return t
}
