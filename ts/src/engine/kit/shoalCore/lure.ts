// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE LURE (L2): the opt-in Bioluminescent Lure (numbers: SURVIVAL_LURE in survival.ts). A glow that builds while the player is still; edible prey
// comes in a few at a time, idles out of bite range, is startled by danger, hesitates, flees and stays wary. No randomness, no allocation per step.
import { SYNERGIES } from './data'
import type { Creature, Game, LureInfo, LureTuning, TraitId } from './types'

/** a heading and a speed, written in place */
export interface LureOut { x: number; y: number; z: number; sp: number }

export interface LureFx {
  readonly info: LureInfo
  /** once per step, after the player moved, before the creatures */
  step(dt: number): void
  /** one swimming prey for one step; true = steered by the lure (heading and speed in `out`), false = the ordinary rules */
  fish(c: Creature, dt: number, ps: number, dx: number, dy: number, dz: number, dist: number, eatD: number, out: LureOut): boolean
  /** a fish was eaten: followers near it are startled */
  eaten(c: Creature): void
  /** a respawn or a new level */
  reset(): void
}

/** boldness 0..1 from the id alone (an integer hash, no random draw) */
export function boldness(id: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

export function createLure(g: Game, T: LureTuning, d: { has: (t: TraitId) => boolean; topSpeed: () => number }): LureFx {
  const info: LureInfo = { glow: 0, reach: T.reachMin, followers: 0 }
  const lhTraits = SYNERGIES.lantern_hunter.traits
  const hunter = (): boolean => { for (let i = 0; i < lhTraits.length; i++) if (!d.has(lhTraits[i])) return false; return true }
  let outT = 0, joinCd = 0, turnAcc = 0, alarm = false, maxF = T.followers, prevYaw = 0, prevPitch = 0

  const bite = (c: Creature, ps: number): number => ps * 1.25 + c.size * 0.8 + (d.has('wide_jaws') ? ps * 0.35 : 0)
  const following = (c: Creature): boolean => c.lure === 'coming' || c.lure === 'idling'

  function startle(c: Creature): void {
    c.lure = 'startled'; c.state = 'flee'
    c.lureT = T.fleeS + T.hesitateShy + (T.hesitateBold - T.hesitateShy) * boldness(c.id)
    if (info.followers > 0) info.followers--
  }

  function step(dt: number): void {
    const p = g.player, top = d.topSpeed() || 1, trait = d.has('bio_lure'), lh = trait && hunter()
    const vs = Math.hypot(p.vx, p.vy, p.vz) / top
    turnAcc = turnAcc * Math.max(0, 1 - dt / T.turnWindowS) + Math.abs(wrapPi(p.yaw - prevYaw)) + Math.abs(p.pitch - prevPitch)
    prevYaw = p.yaw; prevPitch = p.pitch
    alarm = vs > T.fastFrac || p.dash > 0 || turnAcc > T.turnLimit
    if (p.dash > 0) outT = T.dashOutS; else outT = Math.max(0, outT - dt)
    if (!trait || outT > 0) info.glow = 0
    else if (vs < T.stillFrac) info.glow = Math.min(1, info.glow + dt / (T.buildS * (lh ? T.synBuild : 1)))
    else if (vs > T.moveFrac) info.glow = Math.max(0, info.glow - dt / T.fadeS)
    info.reach = (T.reachMin + (T.reachMax - T.reachMin) * info.glow) * (lh ? T.synReach : 1)
    maxF = T.followers + (lh ? T.synFollowers : 0)
    joinCd = Math.max(0, joinCd - dt)
    let n = 0
    for (const c of g.creatures) if (!c.eaten && following(c)) n++
    info.followers = n
  }

  function fish(c: Creature, dt: number, ps: number, dx: number, dy: number, dz: number, dist: number, eatD: number, out: LureOut): boolean {
    const p = g.player, bold = boldness(c.id)
    let L = c.lure
    if (L === 'wary') { c.lureT = (c.lureT as number) - dt; if (c.lureT <= 0) c.lure = undefined; return false }
    if (L === 'startled') {
      c.lureT = (c.lureT as number) - dt
      if (c.lureT <= 0) { c.lure = 'wary'; c.lureT = T.waryS; return false }
      out.x = -dx / dist; out.y = -dy / dist * 0.5; out.z = -dz / dist
      out.sp = c.lureT > T.fleeS ? 0 : (c.kind === 'snail' ? 1.6 : 3.0 + c.size * 0.8)
      c.state = 'flee'; return true
    }
    if (p.hidden || !d.has('bio_lure')) { if (L) { c.lure = undefined; if (info.followers > 0) info.followers-- } return false }
    const b = bite(c, ps)
    if (L === undefined) {
      if (info.glow < T.minGlow || joinCd > 0 || info.followers >= maxF) return false
      if (dist > info.reach * (T.noticeShy + (1 - T.noticeShy) * bold) || eatD < b + T.dangerGap) return false
      c.lure = L = 'coming'; c.lureT = 0; info.followers++; joinCd = T.joinGapS
    }
      if (eatD < b + T.dangerGap || (dist < T.senseR && alarm)) { startle(c); return fish(c, dt, ps, dx, dy, dz, dist, eatD, out) }
    let gap = T.gapShy + (T.gapBold - T.gapShy) * bold // a bold fish idles closer
    if (bold >= T.nudgeBold && (c.lureT as number) > 0 && ((c.lureT as number) + c.id * 1.7) % T.nudgeEveryS < T.nudgeS) gap = Math.max(T.dangerGap + 0.15, gap * T.nudgeFrac)
    const idleD = (b + gap) * dist / Math.max(eatD, 1e-6)
    if (dist > Math.max(info.reach * T.dropMul, idleD + 2)) { c.lure = undefined; if (info.followers > 0) info.followers--; return false }
    c.state = 'lured'
    const rx = dx / dist, ry = dy / dist, rz = dz / dist
    if (L === 'coming') {
      if (dist <= idleD + 0.05) { c.lure = 'idling'; c.lureT = 0.001 }
      out.x = rx; out.y = ry; out.z = rz; out.sp = T.comeSpeed; return true
    }
    c.lureT = (c.lureT as number) + dt
    const e = dist - idleD, k = Math.max(-1, Math.min(1, e * 1.2)) * T.comeSpeed
    const h = Math.hypot(rx, rz) || 1, s = (c.id % 2 ? 1 : -1) * (c.id % 3 ? T.orbitSpeed : T.orbitSpeed * 0.2)
    const tx = -rz / h * s, tz = rx / h * s
    const vx = rx * k + tx, vy = ry * k + Math.sin(c.lureT * 0.9 + c.id) * 0.12, vz = rz * k + tz, vl = Math.hypot(vx, vy, vz)
    if (vl < 1e-4) { out.x = rx; out.y = ry; out.z = rz; out.sp = 0 } else { out.x = vx / vl; out.y = vy / vl; out.z = vz / vl; out.sp = vl }
    return true
  }

  function eaten(c: Creature): void {
    c.lure = undefined
    for (const q of g.creatures) {
      if (q === c || q.eaten || !following(q)) continue
      if (Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) < T.alarmR) startle(q)
    }
  }

  function reset(): void {
    info.glow = 0; info.reach = T.reachMin; info.followers = 0; outT = 0; joinCd = 0; turnAcc = 0; alarm = false; prevYaw = g.player.yaw; prevPitch = g.player.pitch
    for (const c of g.creatures) c.lure = c.lureT = undefined
  }

  return { info, step, fish, eaten, reset }
}
