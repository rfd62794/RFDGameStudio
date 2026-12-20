// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE CHASE (L2): the opt-in "fair chase" tuning for threats, plus the two small pure helpers behind it (rotate a heading toward a
// target by a capped angle; advance the give-up and cooldown timers). Pure maths: no randomness, no DOM, no clock.
// Default behaviour is untouched: with no `chase` option (or CHASE_CLASSIC) the AI takes its original code path, byte for byte.
import type { ChaseTuning } from './types'

/**
 * Today's behaviour: instant homing, no speed cap, no give-up. Passing it is the same as passing nothing.
 */
export const CHASE_CLASSIC: ChaseTuning = {}

/**
 * Fair chase for phones and casual play. STARTING VALUES from the Shoal Evolve touch/camera/predator research of 2026-12-19
 * (ElderIchor docs/research): inferred from shipped games and steering-behaviour practice, NOT yet play-tested. Expect to retune.
 *   turnRate 1.5 rad/s      a predator needs about 2.1 s to turn right around, so a player can cut across its path
 *   speedRatio              chase speed capped at 0.90 (pond) / 0.95 (reef) / 1.00 (ocean) of the player's full-throttle, non-dash speed
 *   giveUpS 4, cooldownS 3  after 4 s of chase without reaching bite range it gives up, and cannot aggro again for 3 s
 */
export const CHASE_FAIR: ChaseTuning = { turnRate: 1.5, speedRatio: { pond: 0.9, reef: 0.95, ocean: 1.0 }, giveUpS: 4, cooldownS: 3 }

/** true when any chase rule is set (an empty record, CHASE_CLASSIC, keeps the original code path) */
export function chaseActive(t?: ChaseTuning): boolean {
  if (!t) return false
  return (t.turnRate !== undefined && Number.isFinite(t.turnRate)) || t.speedRatio !== undefined || t.giveUpS !== undefined || (t.cooldownS ?? 0) !== 0
    || t.noticeS !== undefined || t.sightScale !== undefined || t.leash !== undefined || t.maxChasers !== undefined
}

/** a plain number, or a per-tier record, resolved for one tier (undefined when the record has no entry) */
export function perTier(v: number | Partial<Record<string, number>> | undefined, tier: string): number | undefined {
  return typeof v === 'number' ? v : v === undefined ? undefined : v[tier]
}

/** the tuning with every per-tier value resolved for `tier` (numbers only): what the timers and the AI read each step */
export interface ChaseNow {
  turnRate?: number; ratio?: number; giveUpS?: number; cooldownS: number; noticeS?: number; sightScale: number; leash?: number; maxChasers?: number
}
export function chaseNow(t: ChaseTuning, tier: string): ChaseNow {
  return {
    turnRate: t.turnRate, ratio: perTier(t.speedRatio, tier), giveUpS: perTier(t.giveUpS, tier), cooldownS: perTier(t.cooldownS, tier) ?? 0,
    noticeS: perTier(t.noticeS, tier), sightScale: perTier(t.sightScale, tier) ?? 1, leash: t.leash, maxChasers: perTier(t.maxChasers, tier),
  }
}

/** the speed ratio for a tier, or undefined for no cap */
export function ratioFor(t: ChaseTuning, tier: string): number | undefined { return perTier(t.speedRatio, tier) }

/**
 * Rotate unit vector `h` toward unit vector `t` by at most `maxAng` radians (3D). Returns a unit vector; `t` itself when within reach.
 * Antiparallel (h = -t): the turn axis is deterministic (h x up, or h x +x when h is near vertical).
 */
export function rotateToward(h: [number, number, number], t: [number, number, number], maxAng: number): [number, number, number] {
  const dot = Math.max(-1, Math.min(1, h[0] * t[0] + h[1] * t[1] + h[2] * t[2]))
  if (Math.acos(dot) <= maxAng) return [t[0], t[1], t[2]]
  let ux = t[0] - h[0] * dot, uy = t[1] - h[1] * dot, uz = t[2] - h[2] * dot
  let ul = Math.hypot(ux, uy, uz)
  if (ul < 1e-6) { // antiparallel: any perpendicular will do, but it must always be the same one
    const ax = Math.abs(h[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    ux = h[1] * ax[2] - h[2] * ax[1]; uy = h[2] * ax[0] - h[0] * ax[2]; uz = h[0] * ax[1] - h[1] * ax[0]; ul = Math.hypot(ux, uy, uz) || 1
  }
  ux /= ul; uy /= ul; uz /= ul
  const c = Math.cos(maxAng), s = Math.sin(maxAng)
  const rx = h[0] * c + ux * s, ry = h[1] * c + uy * s, rz = h[2] * c + uz * s, rl = Math.hypot(rx, ry, rz) || 1
  return [rx / rl, ry / rl, rz / rl]
}

export interface ChaseTimers { chaseT: number; calmT: number; chase: boolean; gaveUp: boolean }

/**
 * Advance one creature's chase timers by `dt`. `want` = it would chase now (in range, player visible, grace over); `contact` = it is within
 * bite range this step. While calm (cooldown running) it never chases. chaseT counts continuous chase time without contact and resets on
 * contact or when the chase stops; reaching giveUpS ends the chase (`gaveUp`) and starts the cooldown.
 */
export function stepChaseTimers(chaseT: number, calmT: number, want: boolean, contact: boolean, dt: number, tune: { giveUpS?: number; cooldownS?: number }): ChaseTimers {
  if (calmT > 0) { calmT = Math.max(0, calmT - dt); if (calmT > 0) return { chaseT: 0, calmT, chase: false, gaveUp: false } }
  if (!want) return { chaseT: 0, calmT: 0, chase: false, gaveUp: false }
  chaseT = contact ? 0 : chaseT + dt
  if (tune.giveUpS !== undefined && chaseT >= tune.giveUpS) return { chaseT: 0, calmT: tune.cooldownS ?? 0, chase: false, gaveUp: true }
  return { chaseT, calmT: 0, chase: true, gaveUp: false }
}
