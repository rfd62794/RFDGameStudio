// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE AI (L2): the creatures of Shoal Evolve. Relations (food, prey, threat, neutral) by size, the safe-start rules (predators pushed
// out of aggro range and an opening or respawn grace period), wandering, the per-creature step (flee, lure, patrol, chase) and the contact
// skirmish (the player eats, or is bitten). createAi(g, ctx) binds them to one game `g` (read live: g.player, g.creatures and g.grace change)
// and to the core's helpers in ctx. The order of every random draw is the core's. No DOM, no three.js, no randomness of its own.
import { SPECIES, WORLD } from './data'
import { clamp, lerp } from './genome'
import { chaseActive, ratioFor, rotateToward, stepChaseTimers } from './chase'
import type { AiCtx, Creature, Game, Player, Relation } from './types'

export const GRACE_START = 15
export const GRACE_RESPAWN = 5

export interface Ai {
  relation(c: Creature): Relation
  isPredator(c: Creature): boolean
  safeRadius(c: Creature): number
  pushSafe(c: Creature): void
  safeStart(grace: number): void
  wander(c: Creature, dt: number): void
  creatureStep(c: Creature, dt: number, p: Player, ps: number, lure: boolean): void
  skirmish(c: Creature, p: Player, ps: number): void
  stepCreatures(dt: number): void
}

export function createAi(g: Game, ctx: AiCtx): Ai {
  const { R, place, bounds, psize, has, syn, eatRatio, eat } = ctx
  const chaseOn = chaseActive(ctx.chase), tune = ctx.chase ?? {}

  function relation(c: Creature): Relation {
    const S = SPECIES[c.kind], ps = psize()
    if (S.food) return 'food'
    if (c.size <= ps * eatRatio()) return 'prey'
    if (c.size >= ps * 1.18) return 'threat'
    return 'neutral'
  }

  /** a threat bites the player inside this distance (also the 'contact' that resets the give-up timer) */
  const reach = (c: Creature, ps: number) => ps * 0.7 + c.size * 0.75
  const aggroRange = (c: Creature) => 8 + c.size * 3
  /** a predator is any creature that cannot be eaten right now and is not food (threats, and neutrals that become threats) */
  function isPredator(c: Creature): boolean { const rel = relation(c); return rel === 'threat' || rel === 'neutral' }
  /** safe horizontal radius for a predator around the player: at least its aggro range + 10 (about 22-26) */
  function safeRadius(c: Creature): number { return Math.max(24, aggroRange(c) + 12) }
  /** move a predator out to its safe radius around the player (deterministic: keeps its angle, or picks one from its id) */
  function pushSafe(c: Creature): void {
    const p = g.player, dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), R0 = safeRadius(c)
    if (d >= R0) return
    const a = d > 1e-3 ? Math.atan2(dz, dx) : (c.id * 2.399963) % (Math.PI * 2)
    c.x = p.x + Math.cos(a) * R0; c.z = p.z + Math.sin(a) * R0
    const lim = WORLD.r - 1.5
    let rr = Math.hypot(c.x, c.z)
    if (rr > lim) {
      c.x *= lim / rr; c.z *= lim / rr
      if (Math.hypot(c.x - p.x, c.z - p.z) < R0) {
        const t = a + Math.PI / 2
        c.x = p.x + Math.cos(t) * R0; c.z = p.z + Math.sin(t) * R0; rr = Math.hypot(c.x, c.z)
        if (rr > lim) { c.x *= lim / rr; c.z *= lim / rr }
      }
    }
    c.state = 'patrol'; c.wanderT = 0
  }
  function safeStart(grace: number): void { for (const c of g.creatures) if (!c.eaten && isPredator(c)) pushSafe(c); g.grace = grace }

  function wander(c: Creature, dt: number): void {
    c.wanderT -= dt
    if (c.wanderT <= 0 || c.wx === undefined) {
      c.wanderT = 2 + R() * 3; const a = R() * Math.PI * 2
      c.wx = Math.cos(a); c.wz = Math.sin(a); c.wy = (R() - 0.5) * (c.kind === 'snail' ? 0 : 0.5)
      // gentle pull back toward the middle
      const r = Math.hypot(c.x, c.z); if (r > WORLD.r * 0.8) { c.wx -= c.x / r; c.wz -= c.z / r }
    }
    if (c.kind === 'snail') c.y = lerp(c.y, WORLD.floor + 0.4, 0.05)
  }

  /** contact: the player eats food and prey in bite range, and a threat in reach bites the player */
  function skirmish(c: Creature, p: Player, ps: number): void {
    const d2 = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)
    const bite = ps * 1.25 + c.size * 0.8 + (has('wide_jaws') ? ps * 0.35 : 0)
    const rel2 = relation(c)
    if ((rel2 === 'food' || rel2 === 'prey') && d2 < bite) { eat(c); return }
    if (rel2 === 'threat' && d2 < reach(c, ps) && p.invuln <= 0 && !p.hidden && g.grace <= 0) {
      const dmg = (has('spiny_shell') ? 0.5 : 1) * (syn('fortress') ? 0.75 : 1)
      p.hp = Math.max(0, p.hp - dmg); p.invuln = 1.4; p.hurtAnim = 0.4; g.stats.bites++
      const kx = (p.x - c.x) / (d2 || 1), ky = (p.y - c.y) / (d2 || 1), kz = (p.z - c.z) / (d2 || 1)
      p.vx += kx * 9; p.vy += ky * 5; p.vz += kz * 9
      g.events.push({ type: 'bite', kind: c.kind })
      if (p.hp <= 0) { g.mode = 'dead'; g.events.push({ type: 'dead' }) }
    }
  }

  /** opt-in fair chase for one threat: timers, give-up, turn limit and speed cap. Uses no randomness of its own. Returns dir (unit or zero) and speed. */
  function fairThreat(c: Creature, dt: number, p: Player, ps: number, d: [number, number, number], dist: number, aggro: number) {
    const want = dist < aggro && !p.hidden && g.grace <= 0
    const T = stepChaseTimers(c.chaseT ?? 0, c.calmT ?? 0, want, dist < reach(c, ps), dt, tune)
    c.chaseT = T.chaseT; c.calmT = T.calmT
    if (T.chase) {
      const tx = d[0] / dist, ty = d[1] / dist, tz = d[2] / dist
      let h: [number, number, number] = [tx, ty, tz]
      if (tune.turnRate !== undefined && Number.isFinite(tune.turnRate)) {
        const cp = Math.cos(c.pitch)
        const h0: [number, number, number] = c.hx === undefined ? [Math.cos(c.yaw) * cp, Math.sin(c.pitch), Math.sin(c.yaw) * cp] : [c.hx, c.hy as number, c.hz as number]
        h = rotateToward(h0, [tx, ty, tz], tune.turnRate * dt)
      }
      let sp = 3.6 + c.size * 0.9
      const ratio = ratioFor(tune, g.tier), top = ctx.playerTopSpeed
      if (ratio !== undefined && top) sp = Math.min(sp, ratio * top())
      c.state = 'chase'
      return { dir: h, sp }
    }
    if (T.gaveUp) { c.wx = -d[0] / dist; c.wy = -d[1] / dist * 0.5; c.wz = -d[2] / dist; c.wanderT = Math.max(tune.cooldownS ?? 0, 1) }
    wander(c, dt)
    c.state = (p.hidden || g.grace > 0 || T.calmT > 0) && dist < aggro ? 'lost' : 'patrol'
    return { dir: [c.wx as number, c.wy as number, c.wz as number] as [number, number, number], sp: 2.6 }
  }

  /** one creature for one step: respawn when eaten, else choose a heading (food drifts, prey flees or is lured, threats patrol or chase), move, contact */
  function creatureStep(c: Creature, dt: number, p: Player, ps: number, lure: boolean): void {
    const S = SPECIES[c.kind]
    if (c.eaten) {
      c.respawn -= dt
      if (c.respawn <= 0) {
        const q = place(); c.x = q.x; c.y = q.y; c.z = q.z; c.eaten = false; c.state = 'wander'
        if (chaseOn) { c.chaseT = 0; c.calmT = 0; c.hx = undefined }
        if (isPredator(c)) pushSafe(c)
      }
      return
    }
    const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, dist = Math.hypot(dx, dy, dz) || 1e-6
    const rel = relation(c)
    let sp = S.food ? 0.15 : S.slow ? 1.1 : 2.6, dirx = 0, diry = 0, dirz = 0
    c.bob += dt
    if (S.food) {
      dirx = Math.sin(c.bob * 0.7) * 0.3; dirz = Math.cos(c.bob * 0.5) * 0.3; diry = Math.sin(c.bob) * 0.2
      if (lure && dist < (syn('lantern_hunter') ? 10 : 7)) { dirx += dx / dist; diry += dy / dist; dirz += dz / dist; sp = 1.4 }
    } else if (rel === 'prey' || rel === 'food') {
      const lureR = syn('lantern_hunter') ? 16 : 12
      const fleeR = lure && dist < lureR ? 0 : 6 + ps * 2 // the lure mesmerises smaller prey: they drift in instead of fleeing
      if (dist < fleeR && !p.hidden) {
        dirx = -dx / dist; diry = -dy / dist * 0.5; dirz = -dz / dist; sp = 3.0 + c.size * 0.8; c.state = 'flee'
        if (c.kind === 'snail') sp = 1.6
      } else {
        wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number; c.state = 'wander'
        if (lure && dist < lureR && !p.hidden) { dirx = dx / dist; diry = dy / dist; dirz = dz / dist; sp = 2.2; c.state = 'lured' }
      }
    } else if (rel === 'threat') {
      const aggro = 8 + c.size * 3
      if (g.grace > 0 && dist < safeRadius(c) + 1) { // opening grace: predators keep their distance
        dirx = -dx / dist; diry = 0; dirz = -dz / dist; sp = 2.4; c.state = 'patrol'
      } else if (chaseOn) {
        const f = fairThreat(c, dt, p, ps, [dx, dy, dz], dist, aggro)
        dirx = f.dir[0]; diry = f.dir[1]; dirz = f.dir[2]; sp = f.sp
      } else if (dist < aggro && !p.hidden && g.grace <= 0) {
        dirx = dx / dist; diry = dy / dist; dirz = dz / dist; sp = 3.6 + c.size * 0.9; c.state = 'chase'
      } else {
        wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number
        c.state = (p.hidden || g.grace > 0) && dist < aggro ? 'lost' : 'patrol'
      }
    } else { wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number; c.state = 'wander' }
    if (chaseOn && rel !== 'threat' && c.chaseT) c.chaseT = 0 // a creature that stopped being a threat forgets its chase
    const dl = Math.hypot(dirx, diry, dirz)
    if (dl > 1e-4) {
      dirx /= dl; diry /= dl; dirz /= dl
      if (chaseOn && c.calmT !== undefined) { c.hx = dirx; c.hy = diry; c.hz = dirz } // fair-chase threats remember the heading they actually moved along
      c.x += dirx * sp * dt; c.y += diry * sp * dt; c.z += dirz * sp * dt
      const wy = Math.atan2(dirz, dirx); let dd = wy - c.yaw; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI
      c.yaw += dd * Math.min(1, dt * 6); c.pitch = lerp(c.pitch, Math.asin(clamp(diry, -1, 1)), Math.min(1, dt * 6))
    }
    bounds(c, 0.6)
    skirmish(c, p, ps)
  }

  /** every creature, one step (the player has already moved) */
  function stepCreatures(dt: number): void {
    const p = g.player, ps = psize(), lure = has('bio_lure')
    for (const c of g.creatures) creatureStep(c, dt, p, ps, lure)
  }

  return { relation, isPredator, safeRadius, pushSafe, safeStart, wander, creatureStep, skirmish, stepCreatures }
}
