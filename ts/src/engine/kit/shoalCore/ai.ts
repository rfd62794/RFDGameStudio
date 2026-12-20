// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE AI (L2): the creatures of Shoal Evolve. Relations (food, prey, threat, neutral) by size, the safe-start rules (predators pushed
// out of aggro range and an opening or respawn grace period), wandering, the per-creature step (flee, lure, patrol, chase) and the contact
// skirmish (the player eats, or is bitten). createAi(g, ctx) binds them to one game `g` (read live: g.player, g.creatures and g.grace change)
// and to the core's helpers in ctx. The order of every random draw is the core's. No DOM, no three.js, no randomness of its own.
import { SPECIES, WORLD } from './data'
import { createLure } from './lure'
import type { LureFx, LureOut } from './lure'
import { clamp, lerp } from './genome'
import { bandY, pushOutOfSanctuaries, zoneRadii } from './world'
import { chaseActive, chaseNow, rotateToward, stepChaseTimers } from './chase'
import type { AiCtx, Creature, Game, Player, Relation, Sanctuary, WorldDims } from './types'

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
  /** the player has just started a dodge: hunters chasing close behind commit to their line (dodge option only); returns how many were fooled */
  dodgeStarted(): number
  /** the lure option's glow and fish rules (lure.ts); undefined without the option */
  lure: LureFx | undefined
}

export function createAi(g: Game, ctx: AiCtx): Ai {
  const { R, place, bounds, psize, has, syn, eatRatio, eat } = ctx
  const worldTune = ctx.worldTuning, worldOn = !!worldTune
  const W = (): WorldDims => (ctx.world ? ctx.world() : WORLD)
  // the fair-chase code path also carries the opt-in world rules for threats (an empty chase record behaves like the classic chase there)
  const chaseOn = chaseActive(ctx.chase) || worldOn, tune = ctx.chase ?? {}
  const lureT = ctx.lureTuning, magnet = ctx.magnet, preyT = ctx.prey, spinyT = ctx.spiny
  const dodgeH = ctx.dodgeTuning?.hunters
  const lureM = lureT && ctx.playerTopSpeed ? createLure(g, lureT, { has, topSpeed: ctx.playerTopSpeed }) : undefined
  const lureOut: LureOut = { x: 0, y: 0, z: 0, sp: 0 }
  const sancs = (): Sanctuary[] => (ctx.sanctuaries ? ctx.sanctuaries() : [])
  const safeNow = (): boolean => !!(ctx.sanctuaryAt && ctx.sanctuaryAt())
  /** number of hunters in a chase this step (survival maxChasers); recounted at the start of every step and raised as chases begin */
  let chasersNow = 0
  const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  /** distance from the player to a creature measured in the player's own heading, with grace per axis: `ka` ahead, `ks` to the left and right, `kv` above and below; only the forward axis is left plain behind the mouth, so a point behind and to the side is still widened on its sideways part */
  function graced(p: Player, c: Creature, ka: number, ks: number, kv: number): number {
    const ox = c.x - p.x, oy = c.y - p.y, oz = c.z - p.z, cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw)
    const f = ox * cy * cp + oy * sp + oz * sy * cp, s = -ox * sy + oz * cy, u = -ox * cy * sp + oy * cp - oz * sy * sp
    return Math.hypot(f >= 0 ? f / ka : f, s / ks, u / kv)
  }
  const magG = magnet?.grace, preyG = preyT?.grace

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
  function safeRadius(c: Creature): number { return Math.max(worldOn && !sancs().length ? 24 * W().r / WORLD.r : 24, aggroRange(c) + 12) }
  /** move a predator out to its safe radius around the player (deterministic: keeps its angle, or picks one from its id) */
  function pushSafe(c: Creature): void {
    const p = g.player, dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), R0 = safeRadius(c)
    if (d >= R0) return
    const a = d > 1e-3 ? Math.atan2(dz, dx) : (c.id * 2.399963) % (Math.PI * 2)
    c.x = p.x + Math.cos(a) * R0; c.z = p.z + Math.sin(a) * R0
    const lim = W().r - 1.5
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
    const o = pushOutOfSanctuaries(c.x, c.z, sancs(), c.size * 0.6 + 0.5); if (o) { c.x = o.x; c.z = o.z }
  }
  function safeStart(grace: number): void {
    for (const c of g.creatures) {
      if (!c.eaten && isPredator(c)) pushSafe(c)
      if (c.engaged || c.noticeT) { c.engaged = false; c.noticeT = 0; c.chaseT = 0 } // a respawn or a new level starts calm
      if (c.overT || c.recT || c.waryT) { c.overT = 0; c.recT = 0; c.waryT = 0 } // and a hunter that was just dodged is itself again
      if (c.deterT || c.hits || c.hurtT) { c.deterT = 0; c.afterCalm = 0; c.hits = 0; c.hitT = 0; c.hurtT = 0 }
      if (c.spinyLock) c.spinyLock = false // and one the shell hurt is whole again
      if (chaseOn && (c.state === 'chase' || c.state === 'notice')) c.state = 'patrol' // and its label says so until the next step
    }
    g.grace = grace
    lureM?.reset()
  }

  function wander(c: Creature, dt: number): void {
    c.wanderT -= dt
    if (c.wanderT <= 0 || c.wx === undefined) {
      c.wanderT = 2 + R() * 3; const a = R() * Math.PI * 2
      c.wx = Math.cos(a); c.wz = Math.sin(a); c.wy = (R() - 0.5) * (c.kind === 'snail' ? 0 : 0.5)
      // gentle pull back toward the middle
      const r = Math.hypot(c.x, c.z); if (r > W().r * 0.8) { c.wx -= c.x / r; c.wz -= c.z / r }
    }
    if (c.kind === 'snail') c.y = lerp(c.y, W().floor + 0.4, 0.05)
  }

  /** hits that beat a hunter of this size, or undefined when a hunter this big is only ever hurt */
  function hitsToBeat(size: number): number | undefined { return spinyT?.beaten.find((b) => size < b.below)?.hits }
  /** spiny option: the hunter that just bit a spiny player is hurt (one hit), starts swimming away and cannot bite; beaten after enough hits. It then rests for a shorter time than after a give-up. */
  function spinyHit(c: Creature): void {
    const T = spinyT as NonNullable<typeof spinyT>, need = hitsToBeat(c.size)
    const hits = (c.hits ?? 0) + 1, beaten = need !== undefined && hits >= need
    c.hits = beaten ? 0 : hits; c.hitT = T.healS; c.hurtT = T.hurtShowS
    c.deterT = beaten ? T.beatenFleeS : T.deterS
    c.afterCalm = beaten ? T.beatenCalmS : T.calmRatio * (chaseNow(tune, g.tier).cooldownS || 3)
    c.engaged = false; c.noticeT = 0; c.chaseT = 0; c.overT = 0; c.recT = 0
    // a hurt hunter may not bite by contact either, until it has been calm and has shown the normal notice and started a new chase (only where there is a notice to show)
    c.spinyLock = chaseNow(tune, g.tier).noticeS !== undefined
    if (c.calmT === undefined) c.calmT = 0
    g.events.push({ type: 'spiny', id: c.id, kind: c.kind, x: c.x, y: c.y, z: c.z, hits: c.hits, toBeat: need, deterS: c.deterT, beaten })
  }
  /** spiny option: one step of a deterred hunter: it turns away from the player (limited turn) and swims off; when the time is up it is calm for afterCalm seconds */
  function deterStep(c: Creature, dt: number, d: [number, number, number], dist: number): { dir: [number, number, number]; sp: number } {
    const T = spinyT as NonNullable<typeof spinyT>
    const cp = Math.cos(c.pitch)
    const h0: [number, number, number] = c.hx === undefined ? [Math.cos(c.yaw) * cp, Math.sin(c.pitch), Math.sin(c.yaw) * cp] : [c.hx, c.hy as number, c.hz as number]
    const away: [number, number, number] = [-d[0] / dist, -d[1] / dist * 0.3, -d[2] / dist]
    const dir = rotateToward(h0, away, T.turnRate * dt)
    c.deterT = Math.max(0, (c.deterT as number) - dt); c.state = 'deter'; c.engaged = false; c.chaseT = 0; c.noticeT = 0
    if (c.deterT <= 0) { // the time is up: it keeps swimming away and may not notice the player for a while
      c.calmT = c.afterCalm ?? 0; c.afterCalm = 0
      c.wx = away[0]; c.wy = away[1]; c.wz = away[2]; c.wanderT = Math.max(c.calmT, 2)
    }
    let sp = 3.6 + c.size * 0.9; const top = ctx.playerTopSpeed, N = chaseNow(tune, g.tier)
    if (N.ratio !== undefined && top) sp = Math.min(sp, N.ratio * top())
    return { dir, sp: sp * T.speed }
  }

  /** contact: the player eats food and prey in bite range, and a threat in reach bites the player */
  function skirmish(c: Creature, p: Player, ps: number): void {
    const d2 = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)
    const bite = ps * 1.25 + c.size * 0.8 + (has('wide_jaws') ? ps * 0.35 : 0)
    const rel2 = relation(c)
    // opt-in grace: a pellet (magnet.grace) or a prey (prey.grace) is bitten inside the bite range stretched to the sides (and above and below) in the player's heading
    const dBite = rel2 === 'food' && magG ? graced(p, c, magG.ahead, magG.side, magG.vert) : rel2 === 'prey' && preyG ? graced(p, c, preyG.ahead, preyG.side, 1) : d2
    if ((rel2 === 'food' || rel2 === 'prey') && Math.min(d2, dBite) < bite) { eat(c); if (lureM && !SPECIES[c.kind].food) lureM.eaten(c); return }
    if (rel2 === 'threat' && (c.deterT ?? 0) <= 0 && !c.spinyLock && d2 < reach(c, ps) && reachable(c, p) && p.invuln <= 0 && !p.hidden && g.grace <= 0 && !safeNow()) {
      const dmg = (has('spiny_shell') ? 0.5 : 1) * (syn('fortress') ? 0.75 : 1)
      p.hp = Math.max(0, p.hp - dmg); p.invuln = 1.4; p.hurtAnim = 0.4; g.stats.bites++
      const kx = (p.x - c.x) / (d2 || 1), ky = (p.y - c.y) / (d2 || 1), kz = (p.z - c.z) / (d2 || 1)
      p.vx += kx * 9; p.vy += ky * 5; p.vz += kz * 9
      g.events.push({ type: 'bite', kind: c.kind })
      if (spinyT && has('spiny_shell')) spinyHit(c)
      if (p.hp <= 0) { g.mode = 'dead'; g.events.push({ type: 'dead' }) }
    }
  }

  /** opt-in world only: height range (band edge +- 0.1 of the column) a chaser will follow the player through; undefined = unlimited */
  function reachY(c: Creature): [number, number] | undefined {
    const w = W(), b = bandY(worldTune, c.kind, w); if (!b) return undefined
    const m = 0.1 * (w.top - w.floor); return [b[0] - m, b[1] + m]
  }
  /** false when the player sits beyond the chaser's depth margin (then it cannot bite either) */
  function reachable(c: Creature, p: Player): boolean {
    if (!worldOn) return true
    const r = reachY(c); return !r || (p.y >= r[0] && p.y <= r[1])
  }
  /** opt-in world only: a soft vertical push back toward the band, and a soft radial push back toward the allowed zones (no teleport) */
  function steerHome(c: Creature, dir: [number, number, number]): [number, number, number] {
    const w = W(), H = w.top - w.floor, b = bandY(worldTune, c.kind, w)
    let [x, y, z] = dir
    const hg = c.home !== undefined && ctx.grounds ? ctx.grounds()[c.home] : undefined
    if (hg) { // clustered creatures stay near the ground they were born in (hunters in their den, prey in their meadow)
      const hd = Math.hypot(c.x - hg.x, c.z - hg.z), lim = hg.r * (hg.kind === 'den' ? 1.5 : 1.3)
      if (hd > lim) { const k = Math.min(1, (hd - lim) / hg.r) * 1.6 + 0.3; x += (hg.x - c.x) / hd * k; z += (hg.z - c.z) / hd * k }
    }
    if (b) {
      const lo = b[0] + 0.03 * H, hi = b[1] - 0.03 * H
      if (c.y < lo) y += Math.min(1, (lo - c.y) / (0.15 * H)) * 1.2
      else if (c.y > hi) y -= Math.min(1, (c.y - hi) / (0.15 * H)) * 1.2
    }
    const zs = worldTune?.zones?.[c.kind]
    if (zs && zs.length) {
      const r = Math.hypot(c.x, c.z) || 1e-6
      let best: [number, number] | undefined, bd = Infinity
      for (const zn of zs) {
        if (zn === 'cover') {
          for (const cv of g.covers) { const d = Math.hypot(cv.x - c.x, cv.z - c.z); if (d <= cv.r * 0.9) return [x, y, z]; if (d < bd) { bd = d; best = [(cv.x - c.x) / (d || 1), (cv.z - c.z) / (d || 1)] } }
        } else {
          const [lo, hi] = zoneRadii(zn, w.r)
          if (r >= lo && r <= hi) return [x, y, z]
          const d = r < lo ? lo - r : r - hi
          if (d < bd) { bd = d; const sgn = r < lo ? 1 : -1; best = [sgn * c.x / r, sgn * c.z / r] }
        }
      }
      if (best) { const k = Math.min(1, bd / (0.1 * w.r)) * 1.2; x += best[0] * k; z += best[1] * k }
    }
    return [x, y, z]
  }
  /** opt-in world: after a chaser moved, keep it out of cover discs (unless it lives there) and out of the shallows after 2 s (unless it lives there) */
  function limitChaser(c: Creature, ox: number, oz: number, dt: number): void {
    const zs = worldTune?.zones?.[c.kind] ?? []
    if (!zs.includes('cover')) {
      const inside = (x: number, z: number) => g.covers.some((cv) => Math.hypot(x - cv.x, z - cv.z) <= cv.r)
      if (inside(c.x, c.z) && !inside(ox, oz)) { c.x = ox; c.z = oz }
    }
    if (!zs.includes('shallows') && !sancs().length) { // (with a survival layout the sanctuaries are the safe places, not the rim)
      const w = W()
      if (Math.hypot(c.x, c.z) >= zoneRadii('shallows', w.r)[0]) {
        c.shalT = (c.shalT ?? 0) + dt
        if (c.shalT >= 2) { c.shalT = 0; c.chaseT = 0; c.calmT = chaseNow(tune, g.tier).cooldownS || 3 }
      } else c.shalT = 0
    }
  }

  /**
   * opt-in fair chase for one threat: timers, give-up, turn limit and speed cap. Uses no randomness of its own. Returns dir (unit or zero) and speed.
   * Survival adds: a sight range (a share of the aggro range, wider with the lure's glow); a 'notice' stage (it turns toward the player and
   * holds still for noticeS seconds; leaving range, hiding, or a sanctuary cancels it); a leash (the chase ends beyond leash x sight and the
   * hunter cools down); a limit on how many hunters chase at once; and a sanctuary rule (the player inside one, at any depth, is not seen).
   * A hunter that loses the player heads away from it for a while (it never camps at the edge).
   */
  function fairThreat(c: Creature, dt: number, p: Player, ps: number, d: [number, number, number], dist: number, aggro: number) {
    const N = chaseNow(tune, g.tier), surv = N.noticeS !== undefined
    if (c.calmT === undefined) c.calmT = 0 // (marks a fair-chase hunter: it now remembers its real heading, also while noticing)
    // dodge option: a hunter that was dodged keeps its line for overT seconds, then comes round at a limited rate for recT seconds, and stays wary for waryT
    const committed = (c.overT ?? 0) > 0
    if (dodgeH) {
      if (c.waryT) c.waryT = Math.max(0, c.waryT - dt)
      if (c.overT) { c.overT = Math.max(0, c.overT - dt); if (!c.overT) c.recT = dodgeH.recoverS } else if (c.recT) c.recT = Math.max(0, c.recT - dt)
    }
    const sight = aggro * N.sightScale * (lureM && lureT ? 1 + lureT.sightBoost * lureM.info.glow : 1)
    const wasOn = !!c.engaged
    const range = wasOn && N.leash !== undefined ? N.leash * sight : sight
    const safe = safeNow(), see = !p.hidden && g.grace <= 0 && !safe
    const want = dist < range && see
    const can = reachable(c, p)
    const slot = N.maxChasers === undefined || chasersNow < N.maxChasers
    if (surv && !wasOn) {
      if ((c.calmT ?? 0) <= 0 && want) {
        c.noticeT = (c.noticeT ?? 0) + dt
        if (c.noticeT >= (N.noticeS as number)) {
          c.noticeT = 0
          if (slot) { c.engaged = true; c.spinyLock = false; chasersNow++ } else c.calmT = 1.5 // no free chase slot: it loses interest for a moment
        } else { // noticing: it turns toward the player and holds its place
          const cp = Math.cos(c.pitch)
          const h0: [number, number, number] = c.hx === undefined ? [Math.cos(c.yaw) * cp, Math.sin(c.pitch), Math.sin(c.yaw) * cp] : [c.hx, c.hy as number, c.hz as number]
          c.state = 'notice'
          return { dir: rotateToward(h0, [d[0] / dist, d[1] / dist, d[2] / dist], (N.turnRate !== undefined && Number.isFinite(N.turnRate) ? N.turnRate : 2) * dt), sp: 0, chasing: false }
        }
      } else c.noticeT = 0
    }
    const wantChase = want && (surv ? !!c.engaged : wasOn || slot)
    const T = stepChaseTimers(c.chaseT ?? 0, c.calmT ?? 0, wantChase, can && dist < reach(c, ps), dt, N)
    c.chaseT = T.chaseT; c.calmT = T.calmT
    if (T.chase) {
      if (!c.engaged) { c.engaged = true; c.spinyLock = false; chasersNow++ }
      // beyond its depth margin a chaser aims at the nearest height it may follow to (it stops at the margin) and reads the player as 'lost'
      let dl = dist
      if (!can) { const r = reachY(c) as [number, number]; d = [d[0], clampN(p.y, r[0], r[1]) - c.y, d[2]]; dl = Math.hypot(d[0], d[1], d[2]) || 1e-6 }
      const tx = d[0] / dl, ty = d[1] / dl, tz = d[2] / dl
      let h: [number, number, number] = [tx, ty, tz]
      const slowTurn = dodgeH && (c.recT ?? 0) > 0 ? dodgeH.turnRate : undefined // after being dodged: at most this many radians per second
      const limited = N.turnRate !== undefined && Number.isFinite(N.turnRate)
      if (limited || slowTurn !== undefined || committed) {
        const cp = Math.cos(c.pitch)
        const h0: [number, number, number] = c.hx === undefined ? [Math.cos(c.yaw) * cp, Math.sin(c.pitch), Math.sin(c.yaw) * cp] : [c.hx, c.hy as number, c.hz as number]
        h = committed ? h0 : rotateToward(h0, [tx, ty, tz], Math.min(limited ? (N.turnRate as number) : Infinity, slowTurn ?? Infinity) * dt)
      }
      let sp = 3.6 + c.size * 0.9
      const top = ctx.playerTopSpeed
      if (N.ratio !== undefined && top) sp = Math.min(sp, N.ratio * top())
      c.state = can ? 'chase' : 'lost'
      return { dir: h, sp, chasing: true }
    }
    let away = T.gaveUp
    if (surv && wasOn) { // the chase ended: out of reach, hidden, in a sanctuary, or out of patience
      c.engaged = false; away = true
      if (dist >= range && see && !T.gaveUp) c.calmT = N.cooldownS // dropped by the leash: it cools down like a give-up
    }
    if (away) { c.wx = -d[0] / dist; c.wy = -d[1] / dist * 0.5; c.wz = -d[2] / dist; c.wanderT = Math.max(N.cooldownS, surv ? 3 : 1) }
    wander(c, dt)
    c.state = (p.hidden || g.grace > 0 || safe || (c.calmT ?? 0) > 0) && dist < sight ? 'lost' : 'patrol'
    return { dir: [c.wx as number, c.wy as number, c.wz as number] as [number, number, number], sp: 2.6, chasing: false }
  }

  /** one creature for one step: respawn when eaten, else choose a heading (food drifts, prey flees or is lured, threats patrol or chase), move, contact */
  function creatureStep(c: Creature, dt: number, p: Player, ps: number, lure: boolean): void {
    const S = SPECIES[c.kind]
    if (c.eaten) {
      c.respawn -= dt
      if (c.respawn <= 0) {
        const q = ctx.placeFor ? ctx.placeFor(c.kind) : place(); c.x = q.x; c.y = q.y; c.z = q.z; c.eaten = false; c.state = 'wander'
        if (ctx.placeFor) c.home = (q as { home?: number }).home
        if (chaseOn) { c.chaseT = 0; c.calmT = 0; c.hx = undefined; c.shalT = 0; c.engaged = false; c.noticeT = 0; if (dodgeH) c.overT = c.recT = c.waryT = undefined; c.deterT = c.afterCalm = c.hits = c.hitT = c.hurtT = c.spinyLock = undefined }
        if (worldOn && ctx.settle) ctx.settle(c)
        if (isPredator(c)) pushSafe(c)
      }
      return
    }
    const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, dist = Math.hypot(dx, dy, dz) || 1e-6
    const rel = relation(c)
    if (spinyT) { // hits are forgotten after a while, and the just-hurt flash runs out
      if (c.hurtT) c.hurtT = Math.max(0, c.hurtT - dt)
      if (c.hitT) { c.hitT = Math.max(0, c.hitT - dt); if (!c.hitT) c.hits = 0 }
    }
    let sp = S.food ? 0.15 : S.slow ? 1.1 : 2.6, dirx = 0, diry = 0, dirz = 0, chasing = false
    const ox = c.x, oz = c.z
    c.bob += dt
    if (S.food) {
      dirx = Math.sin(c.bob * 0.7) * 0.3; dirz = Math.cos(c.bob * 0.5) * 0.3; diry = Math.sin(c.bob) * 0.2
      if (magnet) {
        // food magnet: food drifts toward the player from bite range + reach x size, slowly at first and faster as it nears (never a vacuum).
        // With grace the range is measured in the player's heading (wider to the sides); with peakRatio the pull at the mouth beats the player's own speed.
        const bite = ps * 1.25 + c.size * 0.8 + (has('wide_jaws') ? ps * 0.35 : 0), reachD = bite + magnet.reach * ps
        const de = magG ? Math.min(dist, graced(p, c, magG.ahead, magG.side, magG.vert)) : dist
        if (de < reachD) {
          const peak = Math.max(magnet.maxSpeed, (magnet.peakRatio ?? 0) * (ctx.playerTopSpeed ? ctx.playerTopSpeed() : 0))
          const t = clamp((reachD - de) / (reachD - bite), 0, 1), v = 0.15 + (peak - 0.15) * Math.pow(t, magnet.curve ?? 2)
          const wl = Math.hypot(dirx, diry, dirz) || 1, w = 0.15 * (1 - t) / wl
          const vx = dirx * w + dx / dist * v, vy = diry * w + dy / dist * v, vz = dirz * w + dz / dist * v, vl = Math.hypot(vx, vy, vz) || 1
          dirx = vx / vl; diry = vy / vl; dirz = vz / vl; sp = magG ? Math.min(vl, dist / dt) : vl; c.state = 'drawn' // (never past the player in one step)
        } else if (c.state === 'drawn') c.state = 'wander'
      } else if (lure && !lureT && dist < (syn('lantern_hunter') ? 10 : 7)) { dirx += dx / dist; diry += dy / dist; dirz += dz / dist; sp = 1.4 }
    } else if (rel === 'prey' || rel === 'food') {
      if (lureT) { // the reworked lure (lure.ts): prey the glow has called comes in and idles; startled and wary prey, and any other, swims by the ordinary rules
        if (lureM && lureM.fish(c, dt, ps, dx, dy, dz, dist, preyG ? Math.min(dist, graced(p, c, preyG.ahead, preyG.side, 1)) : dist, lureOut)) { dirx = lureOut.x; diry = lureOut.y; dirz = lureOut.z; sp = lureOut.sp }
        else if (dist < (6 + ps * 2) * (preyT?.noticeScale ?? 1) && !p.hidden) {
          dirx = -dx / dist; diry = -dy / dist * 0.5; dirz = -dz / dist; sp = 3.0 + c.size * 0.8; c.state = 'flee'
          if (c.kind === 'snail') sp = 1.6
        } else { wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number; c.state = 'wander' }
      } else {
      const lureR = syn('lantern_hunter') ? 16 : 12
      const fleeR = lure && dist < lureR ? 0 : 6 + ps * 2 // the lure mesmerises smaller prey: they drift in instead of fleeing
      if (dist < fleeR && !p.hidden) {
        dirx = -dx / dist; diry = -dy / dist * 0.5; dirz = -dz / dist; sp = 3.0 + c.size * 0.8; c.state = 'flee'
        if (c.kind === 'snail') sp = 1.6
      } else {
        wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number; c.state = 'wander'
        if (lure && dist < lureR && !p.hidden) { dirx = dx / dist; diry = dy / dist; dirz = dz / dist; sp = 2.2; c.state = 'lured' }
      }
      }
    } else if (rel === 'threat') {
      const aggro = 8 + c.size * 3
      if ((c.deterT ?? 0) > 0) { // hurt by a spiny shell: it turns and swims away, and cannot bite
        const f = deterStep(c, dt, [dx, dy, dz], dist); dirx = f.dir[0]; diry = f.dir[1]; dirz = f.dir[2]; sp = f.sp
      } else if (g.grace > 0 && dist < safeRadius(c) + 1) { // opening grace: predators keep their distance
        dirx = -dx / dist; diry = 0; dirz = -dz / dist; sp = 2.4; c.state = 'patrol'
      } else if (chaseOn) {
        const f = fairThreat(c, dt, p, ps, [dx, dy, dz], dist, aggro)
        dirx = f.dir[0]; diry = f.dir[1]; dirz = f.dir[2]; sp = f.sp; chasing = f.chasing
      } else if (dist < aggro && !p.hidden && g.grace <= 0) {
        dirx = dx / dist; diry = dy / dist; dirz = dz / dist; sp = 3.6 + c.size * 0.9; c.state = 'chase'
      } else {
        wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number
        c.state = (p.hidden || g.grace > 0) && dist < aggro ? 'lost' : 'patrol'
      }
    } else { wander(c, dt); dirx = c.wx as number; diry = c.wy as number; dirz = c.wz as number; c.state = 'wander' }
    if (chaseOn && rel !== 'threat' && (c.chaseT || c.engaged || c.noticeT)) { c.chaseT = 0; c.engaged = false; c.noticeT = 0 } // a creature that stopped being a threat forgets its chase
    if (worldOn && chasing) { // a chaser never leaves its depth margin, even when its turn limit swings it round the player
      const r = reachY(c)
      if (r && ((c.y >= r[1] && diry > 0) || (c.y <= r[0] && diry < 0))) diry = 0
    }
    if (worldOn && !chasing) { // opt-in world: stay in band and zone (soft pushes; fleeing and lured prey only stop at their band edge)
      if (c.state === 'flee' || c.state === 'lured') {
        const b = bandY(worldTune, c.kind, W())
        if (b && ((c.y >= b[1] && diry > 0) || (c.y <= b[0] && diry < 0))) diry = 0
      } else if (c.state !== 'notice' && c.state !== 'drawn') [dirx, diry, dirz] = steerHome(c, [dirx, diry, dirz])
      if (c.shalT) c.shalT = 0
    }
    if (preyT && !S.food && (rel === 'prey' || rel === 'food') && (c.state === 'flee' || c.state === 'wander')) { // opt-in calmer prey: fleeing and wandering fish are slower
      sp *= preyT.speedScale
      if (preyT.burstS !== undefined) { // and they tire: a burst of burstS seconds of fleeing, then the flee speed eases down to tireScale times over 0.6 s; after restS seconds of not fleeing they are fresh
        if (c.state === 'flee') { c.fleeT = (c.fleeT ?? 0) + dt; c.restT = 0; sp *= 1 - (1 - (preyT.tireScale ?? 1)) * clamp(((c.fleeT as number) - preyT.burstS) / 0.6, 0, 1) }
        else if (c.fleeT) { c.restT = (c.restT ?? 0) + dt; if (c.restT >= (preyT.restS ?? 0)) { c.fleeT = 0; c.restT = 0 } }
      }
    }
    const dl = Math.hypot(dirx, diry, dirz)
    if (dl > 1e-4) {
      dirx /= dl; diry /= dl; dirz /= dl
      if (chaseOn && c.calmT !== undefined) { c.hx = dirx; c.hy = diry; c.hz = dirz } // fair-chase threats remember the heading they actually moved along
      c.x += dirx * sp * dt; c.y += diry * sp * dt; c.z += dirz * sp * dt
      const wy = Math.atan2(dirz, dirx); let dd = wy - c.yaw; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI
      c.yaw += dd * Math.min(1, dt * 6); c.pitch = lerp(c.pitch, Math.asin(clamp(diry, -1, 1)), Math.min(1, dt * 6))
    }
    if (worldOn && chasing) limitChaser(c, ox, oz, dt)
    if (rel === 'threat' || rel === 'neutral') { // hunters never enter a sanctuary: a hunter that reaches the edge turns away from it
      const o = pushOutOfSanctuaries(c.x, c.z, sancs(), c.size * 0.6 + 0.5)
      if (o) { c.x = o.x; c.z = o.z; c.wx = o.nx; c.wz = o.nz; c.wy = 0; c.wanderT = 2.5 }
    }
    bounds(c, 0.6)
    skirmish(c, p, ps)
  }

  /**
   * dodge option: a hunter that is in a chase, can reach the player, is within `range` (whichever way the player faces) and is not wary commits to
   * its current line. No invulnerability: a
   * committed hunter that touches the player still bites. Hunters that are far away, noticing, giving up or not chasing are not touched.
   */
  function dodgeStarted(): number {
    if (!dodgeH || !chaseOn) return 0
    const p = g.player
    let n = 0
    for (const c of g.creatures) {
      if (c.eaten || !c.engaged || c.state !== 'chase' || (c.waryT ?? 0) > 0 || relation(c) !== 'threat') continue
      if (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) > dodgeH.range) continue
      c.overT = dodgeH.commitS; c.recT = 0; c.waryT = dodgeH.waryS; n++
    }
    return n
  }

  /** every creature, one step (the player has already moved) */
  function stepCreatures(dt: number): void {
    const p = g.player, ps = psize(), lure = has('bio_lure')
    chasersNow = 0
    for (const c of g.creatures) if (c.engaged && !c.eaten) chasersNow++
    lureM?.step(dt)
    for (const c of g.creatures) creatureStep(c, dt, p, ps, lure)
  }

  return { relation, isPredator, safeRadius, pushSafe, safeStart, wander, creatureStep, skirmish, stepCreatures, dodgeStarted, lure: lureM }
}
