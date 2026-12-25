// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE GAME (L3/L4 for now): the renderer-agnostic game of Shoal Evolve. Pure simulation and rules: eat, survive, grow, evolve, ascend
// Pond -> Sunlit Reef -> Surreal Ocean; the parametric morph genome; stackable trait synergies. ZERO coupling: no three.js, no DOM, no browser
// globals, no storage, no clock, seeded randomness only. Fixed 1/60 s steps.
//   createGame({ seed, tier }) -> game; game.step(input, dt) with input { dir: {x,y,z}, throttle, dash }
//   game.evolve(id), game.ascend(), game.respawnTier(), game.restartRun(), game.canEvolve(), game.playerSize(), game.relation(c)
//   snapshot(game) -> plain JSON state for any renderer
// This file still holds the player step, the actions, spawning and the snapshot together; the layer split (spawn, player, snapshot) is
// the studio's later refactor steps and does not change behaviour.
import { createAi, GRACE_RESPAWN, GRACE_START } from './ai'
import { SPECIES, STEP, SYNERGIES, SYNERGY_IDS, TIERS, TIER_DEF, TRAITS, TRAIT_IDS, WORLD } from './data'
import { applyTraitMorph, BASE_GENOME, blend, clamp, ease, lerp } from './genome'
import { makeRng } from './rng'
import { bandY, makeLayout, pickSpot, zoneRadii } from './world'
import type { Layout, Role } from './world'
import { perTier } from './chase'
import { checkDodgeTuning, dodgeEase, dodgeRoll, dodgeSign, dodgeTurnAngle, isDodgeKind, isLoop } from './dodge'
import type { Creature, WorldDims, DebugOptions, DodgeInfo, DodgeKind, Game, GameOptions, GrowthInfo, Input, LayoutTuning, Player, Sanctuary, Snapshot, SynergyId, TierId, TraitId, Vec3 } from './types'

export const sizeOf = (p: Pick<Player, 'baseSize' | 'growth'>): number => p.baseSize + p.growth * 0.05

export function createGame({ seed = 1, tier = 'pond', chase, world, growth, magnet, lure, dodge, prey, spiny }: GameOptions = {}): Game {
  if (dodge) checkDodgeTuning(dodge) // a NaN or negative tuning would make a flip that never ends: fail at once and loudly
  const R = makeRng(seed)
  let nextId = 1
  const g = {
    seed, time: 0, tick: 0, tier: tier as TierId, mode: 'play', // play | dead | victory
    player: null, creatures: [], covers: [], events: [],
    stats: { eaten: 0, bites: 0, evolutions: 0, ascensions: 0, meals: {} },
    grace: 0, // opening/respawn grace: while > 0 predators neither aggro nor bite the player
    apex: false, ascendReady: false, sanctuaries: [], grounds: [],
  } as unknown as Game

  function newPlayer(): Player {
    return {
      x: 0, y: 7, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0,
      baseSize: TIER_DEF.pond.startSize, growth: 0, dna: 0, hp: 3, traits: [],
      invuln: 0, dash: 0, dashCd: 0, stamina: 100, hidden: false, biteAnim: 0, hurtAnim: 0, turn: 0,
      genome: BASE_GENOME(), target: BASE_GENOME(), morphFlash: 0,
    }
  }
  g.player = newPlayer()

  /** the active tier's water volume: the one place the core reads the world size from */
  const worldDims = (): WorldDims => (world?.size?.[g.tier] ?? WORLD)
  const psize = () => g.player.baseSize + g.player.growth * 0.05
  const has = (t: TraitId) => g.player.traits.includes(t)
  const eatRatio = () => (has('wide_jaws') ? 1.12 : 0.92)
  const synergies = (): SynergyId[] => SYNERGY_IDS.filter((s) => SYNERGIES[s].traits.every(has))
  const syn = (s: SynergyId) => synergies().includes(s)
  const maxHp = () => 3 + (has('spiny_shell') ? 2 : 0) + (syn('reef_guardian') ? 1 : 0)
  /** the player's top speed at full throttle without a dash: the one formula the player step and the chase speed cap share */
  const playerTopSpeed = () => (5.2 + psize() * 0.6) * (has('swift_fins') ? 1.25 : 1) * (syn('tide_runner') ? 1.1 : 1)
  g.worldOn = !!world; g.growthOn = !!growth; g.magnetOn = !!magnet; g.lureOn = !!lure; g.dodgeOn = !!dodge; g.spinyOn = !!spiny
  /** survival layout of the active tier (sanctuaries, feeding grounds, dens); undefined without a world layout */
  let layout: Layout | undefined, layoutT: LayoutTuning | undefined
  const sanctuaryAt = (): Sanctuary | undefined => g.sanctuaries.find((s) => Math.hypot(g.player.x - s.x, g.player.z - s.z) < s.r)
  const maxSize = (): number | undefined => (growth ? growth.maxSize[g.tier] : undefined)
  const goalSize = (): number => (TIER_DEF[g.tier].ascendSize ?? TIER_DEF[g.tier].apexSize) as number
  function growthInfo(): GrowthInfo | undefined {
    const mx = maxSize(); if (mx === undefined) return undefined
    const s = psize(), st = TIER_DEF[g.tier].startSize, goal = goalSize()
    return { size: s, start: st, goal, maxSize: mx, toGoal: clamp((s - st) / (goal - st), 0, 1), toMax: clamp((s - st) / (mx - st), 0, 1), goalReached: s >= goal, atMax: s >= mx - 1e-4 }
  }
  /** growth option: no length of play may pass the level's maximum size */
  function capSize(): void {
    const mx = maxSize(); if (mx === undefined) return
    const p = g.player; if (p.baseSize + p.growth * 0.05 > mx) p.growth = (mx - p.baseSize) / 0.05 - 1e-9
  }
  /** growth by volume: newSize = cbrt(size^3 + k x foodSize^3), one meal capped, easing off over the last easeFrac of the maximum */
  function growBy(foodSize: number): void {
    if (!growth) return
    const p = g.player, s = psize(), mx = growth.maxSize[g.tier]
    const k = perTier(growth.k, g.tier) ?? 1
    const gain = Math.min(Math.cbrt(s * s * s + k * foodSize ** 3) - s, growth.capFrac * s)
    const ease = clamp((mx - s) / (growth.easeFrac * mx), growth.easeFloor ?? 0.1, 1)
    p.growth = (Math.min(mx, s + gain * ease) - p.baseSize) / 0.05
    capSize()
  }
  const roleOf = (kind: string): Role => (SPECIES[kind].food ? 'food' : layoutT?.dens.includes(kind) ? 'den' : 'prey')
  function placeFor(kind: string, except?: Creature): Vec3 & { home?: number } {
    if (!layout || !layoutT) return place()
    const role = roleOf(kind)
    const sp = pickSpot(role, layoutT, layout, worldDims(), R, role === 'food' && layoutT.spread ? g.creatures.filter((c) => SPECIES[c.kind].food && c !== except) : undefined)
    return { x: sp.x, z: sp.z, y: rand(worldDims().floor + 0.8, worldDims().top - 0.8), home: sp.home }
  }
  g.sanctuaryAt = sanctuaryAt; g.maxSize = maxSize; g.growthInfo = growthInfo
  g.traitText = (id) => (lure && id === 'bio_lure' ? lure.text : spiny && id === 'spiny_shell' ? spiny.text : TRAITS[id as TraitId].text)
  g.synergyText = (id) => (lure && id === 'lantern_hunter' ? lure.synergyText : SYNERGIES[id as SynergyId].text)
  g.playerSize = psize
  g.maxHp = maxHp
  g.synergies = synergies
  g.eatRatio = eatRatio

  /**
   * dodge option: the flip in progress (start heading kept; `el` = seconds since it started: the flip itself, then the push) and the cooldown left.
   * Reset on death, respawn, a new level, a restart and when the mode leaves play.
   */
  let flip: { kind: DodgeKind; el: number; yaw0: number; pitch0: number } | undefined, dodgeCd = 0
  const clearDodge = (): void => { flip = undefined; dodgeCd = 0 }
  const wrapPi = (a: number): number => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a }
  const flipDur = (): number => Math.max(1e-3, dodge ? dodge.durationS : 1)
  const pushDur = (): number => (dodge?.push ? dodge.push.s : 0)
  const turnAngle = (): number => dodgeTurnAngle(dodge)
  /** where a left or right dodge that began facing yaw0 ends: yaw0 + a half turn (written as before) or yaw0 + sign x turnAngle */
  const turnEnd = (yaw0: number, s: number): number => { const a = turnAngle(); return wrapPi(a === Math.PI ? yaw0 + Math.PI : yaw0 + s * a) }
  function dodgeInfo(): DodgeInfo | undefined {
    if (!dodge) return undefined
    const dur = flipDur(), flying = !!flip && flip.el < dur, t = flying && flip ? flip.el / dur : 0, pd = pushDur()
    return {
      kind: flying && flip ? flip.kind : null, push: flip && !flying && pd > 0 ? Math.min(1, (flip.el - dur) / pd) : 0, t, roll: flying && flip ? dodgeRoll(flip.kind, t, turnAngle()) : 0,
      cd: dodgeCd, cooldownS: dodge.cooldownS, cost: dodge.cost, ready: g.mode === 'play' && !flip && dodgeCd <= 0 && g.player.stamina >= dodge.cost,
    }
  }
  g.dodgeInfo = dodgeInfo
  /** a request starts a flip only with the stamina and no cooldown running (otherwise nothing happens and nothing is spent). Returns true while a flip or its push runs. */
  function stepDodge(want: unknown, dt: number): boolean {
    if (!dodge) return false
    const p = g.player, d = Number.isFinite(dt) && dt > 0 ? dt : 0 // a negative or NaN step never winds the flip or the cooldown back
    dodgeCd = Math.max(0, dodgeCd - d)
    if (!flip && isDodgeKind(want) && d > 0 && dodgeCd <= 0 && p.stamina >= dodge.cost) {
      p.stamina -= dodge.cost; dodgeCd = dodge.cooldownS
      flip = { kind: want, el: 0, yaw0: p.yaw, pitch0: p.pitch }
      g.events.push({ type: 'dodge', kind: want })
      ai.dodgeStarted() // hunters chasing close behind commit to their line (they read the heading the player had before the flip)
    }
    return !!flip
  }
  /**
   * the flip at `el` seconds in: the body's heading (yaw, pitch) and the direction it swims (dirYaw, dirPitch) with its speed (a share of the top speed).
   * A turn swings the yaw by `turnAngle` (default 180 degrees) and levels the pitch; a loop swings the pitch a half circle (the climb or dive passes the
   * vertical). After a loop the body faces the opposite way, level; after a turn it is `turnAngle` round, level. The push goes a little back against
   * the turn (for a loop: up or down).
   */
  function flipHeading(f: { kind: DodgeKind; yaw0: number; pitch0: number }, el: number): { yaw: number; pitch: number; dirYaw: number; dirPitch: number; speed: number; turn: number } {
    const dur = flipDur(), s = dodgeSign(f.kind), loop = isLoop(f.kind), push = dodge?.push
    if (el >= dur) {
      const yaw = loop ? wrapPi(f.yaw0 + Math.PI) : turnEnd(f.yaw0, s), a = push ? push.angle : 0
      return { yaw, pitch: 0, dirYaw: loop ? yaw : yaw - s * a, dirPitch: loop ? s * a : 0, speed: push ? push.boost : 1, turn: 0 }
    }
    const e = dodgeEase(el / dur), speed = dodge?.flipSpeed ?? 1
    if (loop) { const pitch = f.pitch0 + (s * Math.PI - f.pitch0) * e; return { yaw: f.yaw0, pitch, dirYaw: f.yaw0, dirPitch: pitch, speed, turn: 0 } }
    const A = turnAngle(), yaw = f.yaw0 + s * A * e, pitch = f.pitch0 * (1 - e)
    return { yaw, pitch, dirYaw: yaw, dirPitch: pitch, speed, turn: s * 2 * (A / Math.PI) }
  }
  /** the body's heading at the flip's progress (what a renderer shows) */
  function applyFlip(): void {
    if (!flip) return
    const p = g.player, dur = flipDur()
    if (flip.el >= dur) { p.yaw = isLoop(flip.kind) ? wrapPi(flip.yaw0 + Math.PI) : turnEnd(flip.yaw0, dodgeSign(flip.kind)); p.pitch = 0; p.turn = 0; return }
    const h = flipHeading(flip, flip.el); p.yaw = h.yaw; p.pitch = h.pitch; p.turn = h.turn
  }
  /**
   * Moves the player along the flip and then the push for `dt` seconds, in steps of at most STEP, so the path does not depend on the host's step length
   * (the heading is read in the middle of each sub-step). Returns the seconds left over when the push ended inside this step.
   */
  function swimFlip(dt: number): number {
    const p = g.player, f = flip
    if (!f) return dt
    const dur = flipDur(), total = dur + pushDur(), top = playerTopSpeed() * (p.dash > 0 ? 2.3 : 1), m = psize() * 0.6
    let left = dt
    while (left > 1e-12 && flip) {
      const end = f.el < dur ? dur : total, h = Math.min(left, STEP, end - f.el)
      const hd = flipHeading(f, f.el + h / 2), sp = top * hd.speed
      p.vx = Math.cos(hd.dirYaw) * Math.cos(hd.dirPitch) * sp; p.vy = Math.sin(hd.dirPitch) * sp; p.vz = Math.sin(hd.dirYaw) * Math.cos(hd.dirPitch) * sp
      const q = { x: p.x + p.vx * h, y: p.y + p.vy * h, z: p.z + p.vz * h }
      bounds(q, m) // (a bare point: the edge neither turns the player nor draws a random number during a flip)
      p.x = q.x; p.y = q.y; p.z = q.z
      f.el = f.el + h >= end - 1e-9 ? end : f.el + h; left -= h
      applyFlip()
      if (f.el >= total - 1e-9) { flip = undefined; p.turn = 0 }
    }
    return Math.max(0, left)
  }

  function rand(a: number, b: number): number { return a + (b - a) * R() }
  function place(margin = 3): Vec3 {
    const a = R() * Math.PI * 2, r = Math.sqrt(R()) * (worldDims().r - margin)
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: rand(worldDims().floor + 0.8, worldDims().top - 0.8) }
  }

  function spawnOne(kind: string, near?: Vec3): Creature {
    const S = SPECIES[kind], p = near || (layout ? placeFor(kind) : place())
    const c: Creature = {
      id: nextId++, kind, x: p.x, y: kind === 'snail' ? worldDims().floor + 0.4 : p.y, z: p.z, yaw: R() * Math.PI * 2, pitch: 0, size: S.size,
      state: 'wander', wanderT: 0, tx: 0, ty: 0, tz: 0, bob: R() * 6.28, respawn: 0, eaten: false,
    }
    if (layout && !near) c.home = (p as { home?: number }).home
    if (S.food) c.y = kind === 'morsel' ? rand(worldDims().top - 3.5, worldDims().top - 0.4) : c.y
    g.creatures.push(c)
    if (world && !near && g.covers.length) settle(c)
    return c
  }

  function eat(c: Creature): void {
    const S = SPECIES[c.kind], p = g.player
    if (growth) { growBy(c.size); p.stamina = Math.min(100, p.stamina + (growth.stamina ? growth.stamina[S.food ? 0 : 1] : 0)) } else p.growth += S.growth
    p.dna += S.dna; p.hp = Math.min(maxHp(), p.hp + 0.34); p.biteAnim = 0.25
    g.stats.eaten++; g.stats.meals[c.kind] = (g.stats.meals[c.kind] || 0) + 1
    blend(p, c.kind)
    g.events.push({ type: 'eat', kind: c.kind, x: c.x, y: c.y, z: c.z })
    if (S.food) { const q = layout ? placeFor(c.kind, c) : place(); if (layout) c.home = (q as { home?: number }).home; c.x = q.x; c.z = q.z; c.y = c.kind === 'morsel' ? rand(worldDims().top - 3.5, worldDims().top - 0.4) : q.y; if (world) settle(c) }
    else { c.eaten = true; c.respawn = 5; c.state = 'gone' }
  }

  function bounds(o: { x: number; y: number; z: number; yaw?: number }, m = 0.5): void {
    const r = Math.hypot(o.x, o.z), lim = worldDims().r - m
    if (r > lim) { o.x *= lim / r; o.z *= lim / r; if (o.yaw !== undefined) o.yaw = Math.atan2(-o.z, -o.x) + rand(-0.4, 0.4) }
    o.y = clamp(o.y, worldDims().floor + m * 0.6, worldDims().top - m * 0.4)
  }

  /**
   * opt-in world only: put a creature inside its band and zone. Draw order, all AFTER the creature's own spawn draws: (1) zone pick, only
   * when the species has 2+ zones; (2) cover pick, then angle, then radius, for a cover zone, or one radius draw for a ring zone (the angle
   * it already has is kept); (3) one draw for the height inside the band. Species with neither a band nor zones draw nothing.
   */
  function settle(c: Creature): void {
    const w = worldDims(), zs = world?.zones?.[c.kind], by = bandY(world, c.kind, w)
    if (zs && zs.length) {
      const z = zs.length > 1 ? zs[Math.min(zs.length - 1, Math.floor(R() * zs.length))] : zs[0]
      if (z === 'cover' && g.covers.length) {
        const cv = g.covers[Math.min(g.covers.length - 1, Math.floor(R() * g.covers.length))], a = R() * Math.PI * 2, rr = Math.sqrt(R()) * cv.r * 0.9
        c.x = cv.x + Math.cos(a) * rr; c.z = cv.z + Math.sin(a) * rr
      } else {
        const [lo, hi] = zoneRadii(z === 'cover' ? 'shallows' : z, w.r), a = Math.atan2(c.z, c.x), rr = lo + (hi - lo) * R()
        c.x = Math.cos(a) * rr; c.z = Math.sin(a) * rr
      }
    }
    if (by) c.y = by[0] + (by[1] - by[0]) * R()
  }

  // creatures: relations, safe starts, wandering, steps and contact (ai.ts)
  const ai = createAi(g, {
    R, place, rand, bounds, psize, has, syn, eatRatio, eat, chase, dodgeTuning: dodge, playerTopSpeed, world: worldDims, worldTuning: world, settle,
    lureTuning: lure, magnet, prey, spiny, sanctuaryAt, sanctuaries: () => g.sanctuaries, grounds: () => g.grounds, placeFor: world?.layout ? placeFor : undefined,
  })
  g.relation = ai.relation; g.lureInfo = () => ai.lure?.info

  function buildTier(tier: TierId): void {
    g.tier = tier; g.creatures = []; g.covers = []
    if (dodge) clearDodge()
    const D = TIER_DEF[tier]
    layoutT = world?.layout?.[tier]; layout = layoutT ? makeLayout(layoutT, worldDims(), R) : undefined
    g.sanctuaries = layout?.sanctuaries ?? []; g.grounds = layout?.grounds ?? []
    const pop = world?.pop?.[tier] ?? D.pop, inSanc = layoutT ? layoutT.sanctuaryFood * g.sanctuaries.length : 0
    for (const [kind, n] of Object.entries(pop)) {
      const sanctuaryFood = SPECIES[kind].food ? Math.min(n, inSanc) : 0 // a little food sits inside the sanctuaries
      for (let i = 0; i < n - sanctuaryFood; i++) spawnOne(kind)
      for (let i = 0; i < sanctuaryFood; i++) {
        const s = g.sanctuaries[i % g.sanctuaries.length], a = R() * Math.PI * 2, d = Math.sqrt(R()) * s.r * 0.8
        spawnOne(kind, { x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, y: rand(worldDims().floor + 0.8, worldDims().top - 0.8) })
      }
    }
    const coverCount = world?.covers?.[tier] ?? D.coverCount
    for (let i = 0; i < coverCount; i++) {
      const a = (i / coverCount) * Math.PI * 2 + R() * 0.5, r = (9 + R() * 18) * (world ? worldDims().r / WORLD.r : 1)
      const surface = D.cover === 'lily'
      g.covers.push({
        id: i, kind: D.cover, x: Math.cos(a) * r, z: Math.sin(a) * r, y: surface ? worldDims().top : worldDims().floor,
        r: surface ? 2.6 + R() * 1.0 : 2.4 + R() * 0.8, rot: R() * 6.28,
      })
    }
    const p = g.player
    p.x = 0; p.z = 0; p.y = 7; p.yaw = 0; p.pitch = 0; p.vx = p.vy = p.vz = 0
    // keep the start safe: every predator starts well outside its aggro range, plus an opening grace period
    if (world) for (const c of g.creatures) settle(c)
    ai.safeStart(GRACE_START)
    g.ascendReady = false
  }

  function inCover(): boolean {
    const p = g.player
    for (const cv of g.covers) {
      const d = Math.hypot(cv.x - p.x, cv.z - p.z)
      if (d > cv.r) continue
      if (cv.kind === 'lily' ? p.y > worldDims().top - 3.2 : p.y < worldDims().floor + 4.2) return true
    }
    return false
  }

  // step
  function step(input: Input = {}, dt: number = STEP): Game {
    g.events = []
    g.time += dt; g.tick++
    if (g.mode === 'play') g.grace = Math.max(0, g.grace - dt)
    const p = g.player
    ease(p, dt)
    if (g.mode !== 'play') { if (dodge) clearDodge(); return g }
    p.invuln = Math.max(0, p.invuln - dt); p.biteAnim = Math.max(0, p.biteAnim - dt); p.hurtAnim = Math.max(0, p.hurtAnim - dt)
    p.dash = Math.max(0, p.dash - dt); p.dashCd = Math.max(0, p.dashCd - dt)
    capSize()

    // steering: input.dir is a world-space desired direction (already camera-relative from the page), input.throttle 0..1
    /** the player's own steering for `d` seconds: turns toward input.dir, returns the throttle */
    const steer = (d0: number): number => {
      if (input.dir && (input.dir.x || input.dir.y || input.dir.z)) {
        const L = Math.hypot(input.dir.x, input.dir.y, input.dir.z) || 1
        const dx = input.dir.x / L, dy = input.dir.y / L, dz = input.dir.z / L
        const wantYaw = Math.atan2(dz, dx), wantPitch = Math.asin(clamp(dy, -1, 1))
        let d = wantYaw - p.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI
        const turnRate = 1 - Math.exp(-d0 * 12)
        p.yaw += d * turnRate; p.turn = lerp(p.turn, d, 0.2)
        p.pitch = lerp(p.pitch, wantPitch, turnRate)
        return clamp(input.throttle ?? Math.min(1, L), 0.25, 1)
      }
      p.turn = lerp(p.turn, 0, 0.1); return 0 // no input: hover in place (a drifting idle player would swim into distant predators)
    }
    /** swim for `d` seconds at this throttle along the current heading */
    const swim = (throttle: number, d: number): void => {
      const speed = playerTopSpeed() * throttle * (p.dash > 0 ? 2.3 : 1)
      const fx = Math.cos(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = Math.sin(p.yaw) * Math.cos(p.pitch)
      const acc = 1 - Math.exp(-d * 6)
      p.vx = lerp(p.vx, fx * speed, acc); p.vy = lerp(p.vy, fy * speed, acc); p.vz = lerp(p.vz, fz * speed, acc)
      p.x += p.vx * d; p.y += p.vy * d; p.z += p.vz * d
      bounds(p, psize() * 0.6)
    }
    const regen = has('swift_fins') ? 30 : 20
    const flipping = stepDodge(input.dodge, dt) // dodge option only: a flip (and its push) in progress takes the steering for its duration
    if (!flipping) {
      const throttle = steer(dt)
      if (input.dash && p.dashCd <= 0 && p.stamina >= 30) { p.dash = 0.42; p.dashCd = 0.5; p.stamina -= 30; g.events.push({ type: 'dash' }) }
      if (p.dash <= 0) p.stamina = Math.min(100, p.stamina + regen * dt)
      swim(throttle, dt)
    } else { // no new dash during a flip (a dash that was already running goes on); stamina refills as usual
      if (p.dash <= 0) p.stamina = Math.min(100, p.stamina + regen * dt)
      const rest = swimFlip(dt)
      if (rest > 1e-9) swim(steer(rest), rest) // the flip ended inside a long step: the rest of the step is ordinary swimming
    }
    p.hidden = inCover()

    const ps = psize()
    ai.stepCreatures(dt)
    // ascend readiness
    const D = TIER_DEF[g.tier]
    if (g.tier !== 'ocean') g.ascendReady = ps >= (D.ascendSize as number)
    else if (!g.apex && ps >= (D.apexSize as number)) { g.apex = true; g.mode = 'victory'; g.events.push({ type: 'apex' }) }
    if (dodge && g.mode !== 'play') clearDodge() // bitten to death or the apex reached this step: nothing carries on into a later mode
    return g
  }

  // actions
  function canEvolve(): boolean { return g.mode === 'play' && TRAIT_IDS.some((t) => !has(t) && g.player.dna >= TRAITS[t].cost) }
  function evolve(id: string): boolean {
    const t = id as TraitId
    if (!TRAITS[t] || has(t) || g.player.dna < TRAITS[t].cost || g.mode !== 'play') return false
    g.player.dna -= TRAITS[t].cost; g.player.traits.push(t); applyTraitMorph(g.player, t)
    g.player.morphFlash = 1; g.stats.evolutions++
    if (t === 'spiny_shell') g.player.hp = Math.min(maxHp(), g.player.hp + 2)
    g.events.push({ type: 'evolve', id: t })
    return true
  }
  function ascend(): boolean {
    if (!g.ascendReady || g.tier === 'ocean' || g.mode !== 'play') return false
    const next = TIERS[TIERS.indexOf(g.tier) + 1]
    const p = g.player
    p.baseSize = TIER_DEF[next].startSize; p.growth = 0; p.hp = maxHp(); p.invuln = 2
    buildTier(next); g.stats.ascensions++
    g.events.push({ type: 'ascend', tier: next })
    return true
  }
  function respawnTier(): boolean {
    if (g.mode !== 'dead') return false
    if (dodge) clearDodge()
    const p = g.player; p.hp = maxHp(); p.invuln = 3; p.x = 0; p.z = 0; p.y = 7; p.vx = p.vy = p.vz = 0; p.stamina = 100
    ai.safeStart(GRACE_RESPAWN)
    g.mode = 'play'; return true
  }
  function restartRun(): boolean {
    g.player = newPlayer(); g.stats = { eaten: 0, bites: 0, evolutions: 0, ascensions: 0, meals: {} }; g.apex = false; g.mode = 'play'
    buildTier('pond'); return true
  }
  function continueAfterApex(): void { if (g.mode === 'victory') g.mode = 'play' }

  // test/debug helpers (deterministic; used by tests and screenshot capture)
  function debug(o: DebugOptions = {}): void {
    const p = g.player
    if (o.tier && o.tier !== g.tier) { p.baseSize = TIER_DEF[o.tier].startSize; p.growth = 0; buildTier(o.tier) }
    if (o.growth !== undefined) { p.growth = o.growth; capSize() }
    if (o.dna !== undefined) p.dna = o.dna
    if (o.hp !== undefined) p.hp = o.hp
    if (o.traits) for (const t of o.traits) if (!has(t)) { p.traits.push(t); applyTraitMorph(p, t) }
    if (o.clearCreatures) g.creatures = []
    if (o.grace !== undefined) g.grace = o.grace
  }

  const first = TIERS.includes(tier as TierId) ? (tier as TierId) : 'pond'
  if (growth) g.player.baseSize = TIER_DEF[first].startSize // growth option: a level starts at its own start size
  buildTier(first)
  return Object.assign(g, { worldDims, step, evolve, ascend, respawnTier, restartRun, canEvolve, continueAfterApex, debug, spawnOne, inCover })
}

/** A plain, renderer-agnostic snapshot (JSON-safe) for any renderer: 3D uses x/y/z, a top-down 2D view uses x/z with y as depth. */
export function snapshot(g: Game): Snapshot {
  const p = g.player
  return JSON.parse(JSON.stringify({
    tier: g.tier, mode: g.mode, time: g.time, apex: g.apex, ascendReady: g.ascendReady, canEvolve: g.canEvolve(),
    player: {
      x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, size: g.playerSize(), growth: p.growth, dna: p.dna, hp: p.hp, maxHp: g.maxHp(),
      ...(g.sanctuaries.length ? { safeId: g.sanctuaryAt()?.id } : {}), ...(g.dodgeOn ? { dodge: g.dodgeInfo() } : {}), ...(g.lureOn ? { lure: g.lureInfo() } : {}),
      stamina: p.stamina, hidden: p.hidden, invuln: p.invuln, traits: p.traits, synergies: g.synergies(), genome: p.genome, target: p.target,
      morphFlash: p.morphFlash,
    },
    creatures: g.creatures.filter((c) => !c.eaten).map((c) => ({
      id: c.id, kind: c.kind, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, size: c.size, state: c.state, relation: g.relation(c),
      ...(g.dodgeOn && c.overT ? { skid: 'past' as const } : g.dodgeOn && c.recT ? { skid: 'turn' as const } : {}), ...(g.lureOn && c.lure ? { lure: c.lure } : {}),
      ...(g.spinyOn ? { ...(c.deterT ? { deter: c.deterT } : {}), ...(c.hits ? { hits: c.hits } : {}), ...(c.hurtT ? { hurt: c.hurtT } : {}) } : {}),
    })),
    covers: g.covers, stats: g.stats, ...(g.worldOn ? { world: g.worldDims() } : {}),
    ...(g.sanctuaries.length ? { sanctuaries: g.sanctuaries, grounds: g.grounds } : {}), ...(g.growthOn ? { growth: g.growthInfo() } : {}),
  }))
}
