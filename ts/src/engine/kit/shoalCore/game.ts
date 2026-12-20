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
import { dodgeEase, dodgeRoll, dodgeSign, isDodgeKind, isLoop } from './dodge'
import type { Creature, WorldDims, DebugOptions, DodgeInfo, DodgeKind, Game, GameOptions, GrowthInfo, Input, LayoutTuning, Player, Sanctuary, Snapshot, SynergyId, TierId, TraitId, Vec3 } from './types'

export const sizeOf = (p: Pick<Player, 'baseSize' | 'growth'>): number => p.baseSize + p.growth * 0.05

export function createGame({ seed = 1, tier = 'pond', chase, world, growth, magnet, lure, dodge }: GameOptions = {}): Game {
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
  g.worldOn = !!world; g.growthOn = !!growth; g.magnetOn = !!magnet; g.lureOn = !!lure; g.dodgeOn = !!dodge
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
  function placeFor(kind: string): Vec3 & { home?: number } {
    if (!layout || !layoutT) return place()
    const sp = pickSpot(roleOf(kind), layoutT, layout, worldDims(), R)
    return { x: sp.x, z: sp.z, y: rand(worldDims().floor + 0.8, worldDims().top - 0.8), home: sp.home }
  }
  g.sanctuaryAt = sanctuaryAt; g.maxSize = maxSize; g.growthInfo = growthInfo
  g.traitText = (id) => (lure && id === 'bio_lure' ? lure.text : TRAITS[id as TraitId].text)
  g.synergyText = (id) => (lure && id === 'lantern_hunter' ? lure.synergyText : SYNERGIES[id as SynergyId].text)
  g.playerSize = psize
  g.maxHp = maxHp
  g.synergies = synergies
  g.eatRatio = eatRatio

  /** dodge option: the flip in progress (start heading kept) and the cooldown left. Reset on death, respawn, a new level and a restart. */
  let flip: { kind: DodgeKind; t: number; yaw0: number; pitch0: number } | undefined, dodgeCd = 0
  const clearDodge = (): void => { flip = undefined; dodgeCd = 0 }
  const wrapPi = (a: number): number => { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a }
  function dodgeInfo(): DodgeInfo | undefined {
    if (!dodge) return undefined
    const t = flip ? flip.t : 0
    return { kind: flip ? flip.kind : null, t, roll: flip ? dodgeRoll(flip.kind, t) : 0, cd: dodgeCd, cooldownS: dodge.cooldownS, cost: dodge.cost, ready: g.mode === 'play' && !flip && dodgeCd <= 0 && g.player.stamina >= dodge.cost }
  }
  g.dodgeInfo = dodgeInfo
  /** a request starts a flip only with the stamina and no cooldown running (otherwise nothing happens and nothing is spent); then the flip moves the heading */
  function stepDodge(want: unknown, dt: number): boolean {
    if (!dodge) return false
    const p = g.player
    dodgeCd = Math.max(0, dodgeCd - dt)
    if (!flip && isDodgeKind(want) && dt > 0 && dodgeCd <= 0 && p.stamina >= dodge.cost) {
      p.stamina -= dodge.cost; dodgeCd = dodge.cooldownS
      flip = { kind: want, t: 0, yaw0: p.yaw, pitch0: p.pitch }
      g.events.push({ type: 'dodge', kind: want })
    }
    if (!flip) return false
    flip.t = Math.min(1, flip.t + dt / Math.max(1e-3, dodge.durationS))
    applyFlip()
    return true
  }
  /** the heading at the flip's progress: a turn swings the yaw by 180 degrees and levels the pitch; a loop swings the pitch a half circle (the climb or dive passes the vertical) */
  function applyFlip(): void {
    if (!flip) return
    const p = g.player, e = dodgeEase(flip.t), s = dodgeSign(flip.kind)
    if (flip.t >= 1) { p.yaw = wrapPi(flip.yaw0 + Math.PI); p.pitch = 0; return }
    if (isLoop(flip.kind)) { p.yaw = flip.yaw0; p.pitch = flip.pitch0 + (s * Math.PI - flip.pitch0) * e } else { p.yaw = flip.yaw0 + s * Math.PI * e; p.pitch = flip.pitch0 * (1 - e) }
    p.turn = isLoop(flip.kind) ? 0 : s * 2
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
    if (S.food) { const q = layout ? placeFor(c.kind) : place(); if (layout) c.home = (q as { home?: number }).home; c.x = q.x; c.z = q.z; c.y = c.kind === 'morsel' ? rand(worldDims().top - 3.5, worldDims().top - 0.4) : q.y; if (world) settle(c) }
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
    R, place, rand, bounds, psize, has, syn, eatRatio, eat, chase, playerTopSpeed, world: worldDims, worldTuning: world, settle,
    lureTuning: lure, magnet, sanctuaryAt, sanctuaries: () => g.sanctuaries, grounds: () => g.grounds, placeFor: world?.layout ? placeFor : undefined,
  })
  g.relation = ai.relation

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
    let throttle = 0
    const flipping = stepDodge(input.dodge, dt) // dodge option only: a flip in progress takes the steering for its duration
    if (flipping) throttle = 1
    else if (input.dir && (input.dir.x || input.dir.y || input.dir.z)) {
      const L = Math.hypot(input.dir.x, input.dir.y, input.dir.z) || 1
      const dx = input.dir.x / L, dy = input.dir.y / L, dz = input.dir.z / L
      const wantYaw = Math.atan2(dz, dx), wantPitch = Math.asin(clamp(dy, -1, 1))
      let d = wantYaw - p.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI
      const turnRate = 1 - Math.exp(-dt * 12)
      p.yaw += d * turnRate; p.turn = lerp(p.turn, d, 0.2)
      p.pitch = lerp(p.pitch, wantPitch, turnRate)
      throttle = clamp(input.throttle ?? Math.min(1, L), 0.25, 1)
    } else { throttle = 0; p.turn = lerp(p.turn, 0, 0.1) } // no input: hover in place (a drifting idle player would swim into distant predators)
    if (input.dash && p.dashCd <= 0 && p.stamina >= 30) { p.dash = 0.42; p.dashCd = 0.5; p.stamina -= 30; g.events.push({ type: 'dash' }) }
    const regen = has('swift_fins') ? 30 : 20
    if (p.dash <= 0) p.stamina = Math.min(100, p.stamina + regen * dt)
    const speed = playerTopSpeed() * throttle * (p.dash > 0 ? 2.3 : 1)
    const fx = Math.cos(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = Math.sin(p.yaw) * Math.cos(p.pitch)
    const acc = 1 - Math.exp(-dt * 6)
    if (flipping) { p.vx = fx * speed; p.vy = fy * speed; p.vz = fz * speed } // the flip carries the player along its own heading
    else { p.vx = lerp(p.vx, fx * speed, acc); p.vy = lerp(p.vy, fy * speed, acc); p.vz = lerp(p.vz, fz * speed, acc) }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
    bounds(p, psize() * 0.6)
    if (flipping) { applyFlip(); if (flip && flip.t >= 1) { flip = undefined; p.turn = 0 } } // the world edge may turn the heading inward; a flip keeps its own heading (the position is still clamped)
    p.hidden = inCover()

    const ps = psize()
    ai.stepCreatures(dt)
    if (dodge && g.mode !== 'play') clearDodge() // bitten to death this step
    // ascend readiness
    const D = TIER_DEF[g.tier]
    if (g.tier !== 'ocean') g.ascendReady = ps >= (D.ascendSize as number)
    else if (!g.apex && ps >= (D.apexSize as number)) { g.apex = true; g.mode = 'victory'; g.events.push({ type: 'apex' }) }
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
      ...(g.sanctuaries.length ? { safeId: g.sanctuaryAt()?.id } : {}), ...(g.dodgeOn ? { dodge: g.dodgeInfo() } : {}),
      stamina: p.stamina, hidden: p.hidden, invuln: p.invuln, traits: p.traits, synergies: g.synergies(), genome: p.genome, target: p.target,
      morphFlash: p.morphFlash,
    },
    creatures: g.creatures.filter((c) => !c.eaten).map((c) => ({
      id: c.id, kind: c.kind, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, size: c.size, state: c.state, relation: g.relation(c),
    })),
    covers: g.covers, stats: g.stats, ...(g.worldOn ? { world: g.worldDims() } : {}),
    ...(g.sanctuaries.length ? { sanctuaries: g.sanctuaries, grounds: g.grounds } : {}), ...(g.growthOn ? { growth: g.growthInfo() } : {}),
  }))
}
