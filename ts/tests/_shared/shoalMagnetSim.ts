// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: the real-rules measurement behind the food magnet numbers (owner playtest 2026-12-20). A player swims straight past one pellet at a
// side (or up/down) offset, at slow, normal, full and dash speed, in the real game with the real step (1/60 s); the answer is whether it was eaten.
import { createGame, SURVIVAL, TIER_DEF } from '../../src/engine/kit/shoalCore'
import type { GameOptions, MagnetTuning, TierId } from '../../src/engine/kit/shoalCore'

export const PELLET: Record<TierId, string> = { pond: 'morsel', reef: 'plankton', ocean: 'glow_mote' }
export type PassSpeed = 'slow' | 'normal' | 'full' | 'dash'
export const PASS_SPEEDS: PassSpeed[] = ['slow', 'normal', 'full', 'dash']
const THROTTLE: Record<PassSpeed, number> = { slow: 0.25, normal: 0.6, full: 1, dash: 1 }
export type PassAxis = 'side' | 'vert' | 'behind'

export interface PassOpts {
  tier: TierId; size: number; offset: number /** in body sizes (the player's size) */; speed: PassSpeed; axis?: PassAxis; seed?: number; sign?: 1 | -1
  preset?: Partial<typeof SURVIVAL>; magnet?: MagnetTuning
}
export interface PassResult { eaten: boolean; /** closest the pellet came to the player, in units */ minGap: number; /** most the pellet moved from where it started, in units */ moved: number }

/** one pass: true when the pellet was eaten. The player swims along +x, the pellet lies `offset` body sizes to its side (z), above (y) or, for 'behind', that far behind the track's start. */
export function pass(o: PassOpts): PassResult {
  const opt: GameOptions = { seed: o.seed ?? 1, tier: o.tier, ...SURVIVAL, ...o.preset, ...(o.magnet ? { magnet: o.magnet } : {}) }
  const g = createGame(opt); g.grace = 0; g.creatures = []; g.player.hp = 1e6
  const p = g.player, w = g.worldDims()
  p.growth = (o.size - p.baseSize) / 0.05
  const ps = g.playerSize(), top = (5.2 + ps * 0.6)
  const band = SURVIVAL.world.bands?.[PELLET[o.tier]] ?? [0.3, 0.7] // the pellet's own depth band: outside it the pellet would drift to it
  const y = w.floor + (w.top - w.floor) * (band[0] + band[1]) / 2, sgn = o.sign ?? 1, ax = o.axis ?? 'side'
  p.x = -14; p.z = 0; p.y = y; p.yaw = 0; p.pitch = 0
  const v = top * THROTTLE[o.speed] * (o.speed === 'dash' ? 2.3 : 1); p.vx = v; p.vy = 0; p.vz = 0
  const off = o.offset * ps
  const c = g.spawnOne(PELLET[o.tier], { x: 0, y: y + (ax === 'vert' ? sgn * off : 0), z: ax === 'side' ? sgn * off : 0 })
  c.bob = 0; c.x = 0; c.y = y + (ax === 'vert' ? sgn * off : 0); c.z = ax === 'side' ? sgn * off : 0 // (a pond morsel is born at a random height)
  if (ax === 'behind') { c.x = p.x - off; c.y = y; c.z = 0 }
  const x0 = c.x, y0 = c.y, z0 = c.z
  let eaten = false, minGap = Infinity, moved = 0
  const n = Math.ceil(((ax === 'behind' ? 8 : 28) / Math.max(v, 0.5)) * 60) + 30
  for (let i = 0; i < n && !eaten; i++) {
    if (o.speed === 'dash') p.dash = 1
    if (g.mode === 'victory') g.continueAfterApex()
    g.step({ dir: { x: 1, y: 0, z: 0 }, throttle: THROTTLE[o.speed] }, 1 / 60)
    if (g.events.some((e) => e.type === 'eat' && e.kind === c.kind)) { eaten = true; break }
    minGap = Math.min(minGap, Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)); moved = Math.max(moved, Math.hypot(c.x - x0, c.y - y0, c.z - z0))
  }
  return { eaten, minGap, moved }
}

/** share of passes eaten over seeds x both sides */
export function share(o: Omit<PassOpts, 'seed' | 'sign'>, seeds = [1, 2, 3, 4]): number {
  let n = 0, k = 0
  for (const s of seeds) for (const sign of [1, -1] as const) { n++; if (pass({ ...o, seed: s, sign }).eaten) k++ }
  return k / n
}

/** start, middle and largest size of a level (the growth maximum is the largest) */
export function levelSizes(t: TierId): { label: string; size: number }[] {
  const s = TIER_DEF[t].startSize, m = SURVIVAL.growth.maxSize[t]
  return [{ label: 'start', size: s }, { label: 'middle', size: (s + m) / 2 }, { label: 'largest', size: m }]
}
