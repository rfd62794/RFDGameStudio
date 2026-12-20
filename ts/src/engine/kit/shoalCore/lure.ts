// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE LURE (L2): the opt-in Bioluminescent Lure. The glow builds while the player is still, shrinks when swimming and goes out on a dash;
// its reach grows with it. Prey the player can eat notices the glow, comes closer at an easy pace (a few at a time, each fish with its own
// boldness taken from its id), idles just out of bite range, and is startled by danger: the player too close, moving fast, turning hard, or one
// of them being eaten. A startled fish hesitates for a moment, flees, and then stays wary of the glow for a while. No randomness of its own and
// no allocation per step: all state is a few numbers here and a few optional fields on creatures. The numbers are SURVIVAL_LURE (survival.ts).
// Without the `lure` option nothing in this file runs (the golden vectors stay byte-identical).
import { SYNERGIES } from './data'
import type { Creature, Game, LureInfo, LureTuning, TraitId } from './types'

/** a heading (unit vector) and a speed, written in place so a step allocates nothing */
export interface LureOut { x: number; y: number; z: number; sp: number }

export interface LureFx {
  /** live values for the renderer and the snapshot (the same object every time) */
  readonly info: LureInfo
  /** once per step, after the player has moved and before the creatures: the glow, the reach, the follower count and the danger signs */
  step(dt: number): void
  /** one swimming prey (or food that swims) for one step. true = it is steered by the lure (heading and speed in `out`, c.state set); false = the normal flee and wander rules */
  fish(c: Creature, dt: number, ps: number, dx: number, dy: number, dz: number, dist: number, out: LureOut): boolean
  /** a fish was eaten: followers near it are startled */
  eaten(c: Creature): void
  /** a respawn or a new level: the glow, the timers and every fish's lure state start fresh */
  reset(): void
}

/** a fish's boldness, 0..1, from its id alone (an integer hash: the same on every machine, no random draw) */
export function boldness(id: number): number {
  let h = Math.imul(id ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const wrapPi = (a: number): number => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a }

export function createLure(g: Game, T: LureTuning, d: { has: (t: TraitId) => boolean; topSpeed: () => number }): LureFx {
  const info: LureInfo = { glow: 0, reach: T.reachMin, followers: 0 }
  const lhTraits = SYNERGIES.lantern_hunter.traits
  const hunter = (): boolean => { for (let i = 0; i < lhTraits.length; i++) if (!d.has(lhTraits[i])) return false; return true } // Lantern Hunter, without allocating
  let outT = 0, joinCd = 0, turnAcc = 0, alarm = false, maxF = T.followers, prevYaw = 0, prevPitch = 0, fresh = true

  /** the player's bite range for this creature (the same formula as the contact rule) */
  const bite = (c: Creature, ps: number): number => ps * 1.25 + c.size * 0.8 + (d.has('wide_jaws') ? ps * 0.35 : 0)
  const following = (c: Creature): boolean => c.lure === 'coming' || c.lure === 'idling'

  function startle(c: Creature): void {
    c.lure = 'startled'; c.state = 'flee'
    c.lureT = T.fleeS + T.hesitateShy + (T.hesitateBold - T.hesitateShy) * boldness(c.id) // the first hesitateS of it is the held breath
    if (info.followers > 0) info.followers--
  }

  function step(dt: number): void {
    const p = g.player, top = d.topSpeed() || 1, trait = d.has('bio_lure'), lh = trait && hunter()
    if (fresh) { prevYaw = p.yaw; prevPitch = p.pitch; fresh = false }
    const vs = Math.hypot(p.vx, p.vy, p.vz) / top
    // how much the player has turned lately: a leaky sum over about turnWindowS seconds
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

  function fish(c: Creature, dt: number, ps: number, dx: number, dy: number, dz: number, dist: number, out: LureOut): boolean {
    const p = g.player, bold = boldness(c.id)
    let L = c.lure
    if (L === 'wary') { c.lureT = (c.lureT as number) - dt; if (c.lureT <= 0) c.lure = undefined; return false }
    if (L === 'startled') {
      c.lureT = (c.lureT as number) - dt
      if (c.lureT <= 0) { c.lure = 'wary'; c.lureT = T.waryS; return false }
      out.x = -dx / dist; out.y = -dy / dist * 0.5; out.z = -dz / dist
      out.sp = c.lureT > T.fleeS ? 0 : (c.kind === 'snail' ? 1.6 : 3.0 + c.size * 0.8) // held still, then the ordinary flee speed (the calmer-prey scale applies on top)
      c.state = 'flee'; return true
    }
    if (p.hidden || !d.has('bio_lure')) { if (L) { c.lure = undefined; if (info.followers > 0) info.followers-- } return false }
    const b = bite(c, ps)
    if (L === undefined) {
      if (info.glow < T.minGlow || joinCd > 0 || info.followers >= maxF) return false
      if (dist > info.reach * (T.noticeShy + (1 - T.noticeShy) * bold) || dist < b + T.dangerGap) return false
      c.lure = L = 'coming'; c.lureT = 0; info.followers++; joinCd = T.joinGapS
    }
    // danger: the player is too close, or (within senseR) moving fast, dashing or turning hard
    if (dist < b + T.dangerGap || (dist < T.senseR && alarm)) { startle(c); return fish(c, dt, ps, dx, dy, dz, dist, out) }
    let gap = T.gapShy + (T.gapBold - T.gapShy) * bold // a bold fish idles closer
    if (bold >= T.nudgeBold && (c.lureT as number) > 0 && ((c.lureT as number) + c.id * 1.7) % T.nudgeEveryS < T.nudgeS) gap = Math.max(T.dangerGap + 0.15, gap * T.nudgeFrac) // now and then a bold one comes nearer
    const idleD = b + gap
    if (dist > Math.max(info.reach * T.dropMul, idleD + 2)) { c.lure = undefined; if (info.followers > 0) info.followers--; return false } // the glow shrank away from it
    c.state = 'lured'
    const rx = dx / dist, ry = dy / dist, rz = dz / dist
    if (L === 'coming') {
      if (dist <= idleD + 0.05) { c.lure = 'idling'; c.lureT = 0.001 }
      out.x = rx; out.y = ry; out.z = rz; out.sp = T.comeSpeed; return true
    }
    c.lureT = (c.lureT as number) + dt
    const e = dist - idleD, k = Math.max(-1, Math.min(1, e * 1.2)) * T.comeSpeed // hold the distance: ease in or out
    const h = Math.hypot(rx, rz), s = (c.id % 2 ? 1 : -1) * (c.id % 3 ? T.orbitSpeed : T.orbitSpeed * 0.2) // most circle the glow, some hang in it
    const tx = h > 1e-3 ? -rz / h * s : s, tz = h > 1e-3 ? rx / h * s : 0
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
    info.glow = 0; info.reach = T.reachMin; info.followers = 0; outT = 0; joinCd = 0; turnAcc = 0; alarm = false; fresh = true
    for (const c of g.creatures) { c.lure = undefined; c.lureT = undefined }
  }

  return { info, step, fish, eaten, reset }
}
