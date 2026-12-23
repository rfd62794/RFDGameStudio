// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: seeded headless simulation of Shoal Core with a simple bot, for the survival pass. Used by test_kit_shoalCore_survival.ts and by
// tools/shoal-survival-report.ts (the before/after table). No randomness of its own: the bot is deterministic, the core is seeded.
import { createGame, SURVIVAL, TIER_DEF, TRAIT_IDS } from '../../src/engine/kit/shoalCore'
import type { Creature, Game, GameOptions, Input, TierId, TraitId } from '../../src/engine/kit/shoalCore'

export type BotKind = 'careful' | 'careless'
export interface SimOpts { seed: number | string; tier: TierId; rules: 'classic' | 'survival'; bot: BotKind; lure?: boolean; /** traits the player has from the start (the Spiny Shell runs) */ traits?: TraitId[]; maxS?: number; dt?: number; hp?: number; preset?: Partial<typeof SURVIVAL> }
export interface Counters {
  t: number; chases: number; chaseS: number; chasedS: number; bites: number; eaten: number; pellets: number; deaths: number; notices: number
  gainFood: number; gainPrey: number
  /** spiny bite-backs (a hunter hurt and deterred) and hunters beaten */
  deters: number; beaten: number
}
export interface SimResult {
  opts: SimOpts; creatures: number; tAscend?: number; tMax?: number; endSize: number; maxSize?: number
  /** counters over the journey to the ascend size (or to the end of the run when it never got there) */
  c: Counters; head: { food: number; prey: number }; tail: { food: number; prey: number }; maxSizeSeen: number; minutes: number
}
const blank = (): Counters => ({ t: 0, chases: 0, chaseS: 0, chasedS: 0, bites: 0, eaten: 0, pellets: 0, deaths: 0, notices: 0, gainFood: 0, gainPrey: 0, deters: 0, beaten: 0 })

export function makeGame(o: Pick<SimOpts, 'seed' | 'tier' | 'rules' | 'preset'>): Game {
  const opt: GameOptions = o.rules === 'survival' ? { seed: o.seed, ...SURVIVAL, ...o.preset } : { seed: o.seed }
  const g = createGame({ ...opt, tier: 'pond' })
  if (o.tier !== 'pond') g.debug({ tier: o.tier })
  return g
}

const sub = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const len = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z) || 1e-9

/** one bot decision. careful: eats away from hunters, runs to a sanctuary when hunted, dashes when chased close. careless: nearest edible, ignores hunters. */
export function botInput(g: Game, kind: BotKind): Input {
  const p = g.player
  const live = g.creatures.filter((c) => !c.eaten)
  const edible = live.filter((c) => { const r = g.relation(c); return r === 'food' || r === 'prey' })
  const threats = live.filter((c) => g.relation(c) === 'threat')
  if (kind === 'careful') {
    const hunted = threats.filter((c) => c.state === 'chase' || c.state === 'notice' || len(sub(p, c)) < (8 + 3 * c.size) * 0.7)
    if (hunted.length) {
      const sanc = g.sanctuaries.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
      if (sanc && Math.hypot(sanc.x - p.x, sanc.z - p.z) < sanc.r * 0.6) return { dir: { x: 0, y: 0, z: 0 } }
      let ax = 0, ay = 0, az = 0
      for (const c of hunted) { const d = sub(p, c), l = len(d); ax += d.x / l; ay += d.y / l; az += d.z / l }
      const l0 = len({ x: ax, y: ay, z: az }); ax /= l0; ay /= l0; az /= l0
      if (sanc && Math.hypot(sanc.x - p.x, sanc.z - p.z) < 45) { const d = sub({ x: sanc.x, y: p.y, z: sanc.z }, p), l = len(d); ax += d.x / l * 1.5; az += d.z / l * 1.5 }
      const close = hunted.some((c) => c.state === 'chase' && len(sub(p, c)) < 4)
      return { dir: { x: ax, y: ay * 0.3, z: az }, throttle: 1, dash: close }
    }
  }
  let best: Creature | undefined, bs = Infinity
  for (const c of edible) {
    const d = len(sub(c, p))
    let score = d
    // the careless bot forages the rich grounds (the best food, beside the hunters) and ignores hunters; in a classic world it takes the nearest
    if (kind === 'careless' && g.grounds.length && !g.grounds.some((q) => q.kind !== 'meadow' && Math.hypot(c.x - q.x, c.z - q.z) < q.r + 6)) score += 80
    if (kind === 'careful') for (const t of threats) if (len(sub(c, t)) < (8 + 3 * t.size)) { score += 60; break }
    if (score < bs) { bs = score; best = c }
  }
  if (best) { const d = sub(best, p); return { dir: d, throttle: 1 } }
  const gr = g.grounds.find((q) => q.kind === 'meadow') ?? { x: 0, z: 0 }
  return { dir: { x: gr.x - p.x, y: 0, z: gr.z - p.z }, throttle: 1 }
}

export function simulate(o: SimOpts): SimResult {
  const dt = o.dt ?? 1 / 30, maxS = o.maxS ?? 900
  const g = makeGame(o)
  if (o.lure) g.debug({ traits: ['bio_lure'] })
  if (o.traits) { g.debug({ traits: o.traits }); g.player.hp = g.maxHp() }
  if (o.hp) { g.player.hp = o.hp }
  const D = TIER_DEF[o.tier], goal = (D.ascendSize ?? D.apexSize) as number
  const mx = g.maxSize()
  let C = blank(), frozen: Counters | undefined, tAscend: number | undefined, tMax: number | undefined
  const wasChase = new Map<number, number>(), wasNotice = new Set<number>()
  const meals: { t: number; food: boolean; gain: number }[] = []
  let prev = g.playerSize(), maxSeen = prev
  const steps = Math.floor(maxS / dt)
  for (let i = 0; i < steps; i++) {
    const inp = botInput(g, o.bot)
    g.step(inp, dt)
    if (g.mode === 'dead') { C.deaths++; g.respawnTier() }
    if (g.mode === 'victory') g.continueAfterApex()
    for (const c of g.creatures) {
      if (c.eaten) { wasChase.delete(c.id); wasNotice.delete(c.id); continue }
      if (c.state === 'chase') { if (!wasChase.has(c.id)) { C.chases++; wasChase.set(c.id, 0) } wasChase.set(c.id, (wasChase.get(c.id) as number) + dt); C.chaseS += dt }
      else wasChase.delete(c.id)
      if (c.state === 'notice') { if (!wasNotice.has(c.id)) { C.notices++; wasNotice.add(c.id) } } else wasNotice.delete(c.id)
    }
    if ([...wasChase.keys()].length) C.chasedS += dt
    for (const e of g.events) {
      if (e.type === 'bite') C.bites++
      if (e.type === 'eat') C.eaten++
      if (e.type === 'spiny') { C.deters++; if (e.beaten) C.beaten++ }
    }
    // growth bookkeeping: attribute this step's size gain to the meals eaten in it (one meal per step in practice)
    const s = g.playerSize()
    if (s > prev + 1e-9) {
      const eats = g.events.filter((e) => e.type === 'eat') as { kind: string }[]
      const foodN = eats.filter((e) => isFood(e.kind)).length
      const share = eats.length ? foodN / eats.length : 0
      C.gainFood += (s - prev) * share; C.gainPrey += (s - prev) * (1 - share)
      meals.push({ t: g.time, food: share >= 0.5, gain: s - prev })
    }
    for (const e of g.events) if (e.type === 'eat' && isFood(e.kind)) C.pellets++
    prev = s; if (s > maxSeen) maxSeen = s
    C.t = g.time
    if (tAscend === undefined && s >= goal) { tAscend = g.time; frozen = { ...C } }
    if (mx !== undefined && tMax === undefined && s >= mx - 1e-4) { tMax = g.time; break }
    if (mx === undefined && tAscend !== undefined) break
  }
  const c = frozen ?? { ...C }, tEnd = tAscend ?? g.time
  const win = (a: number, b: number) => {
    let f = 0, pr = 0; for (const m of meals) if (m.t >= a && m.t <= b) { if (m.food) f += m.gain; else pr += m.gain }
    return { food: f, prey: pr }
  }
  const pct = (w: { food: number; prey: number }) => ({ food: w.food, prey: w.prey })
  return { opts: o, creatures: g.creatures.length, tAscend, tMax, endSize: g.playerSize(), maxSize: mx, c, head: pct(win(0, tEnd * 0.2)), tail: pct(win(tEnd * 0.8, tEnd)), maxSizeSeen: maxSeen, minutes: tEnd / 60 }
}
const FOOD_KINDS = new Set(['morsel', 'plankton', 'glow_mote'])
function isFood(kind: string): boolean { return FOOD_KINDS.has(kind) }
export { TRAIT_IDS }

// ---- 2026-12-20 playtest numbers: how evenly the food lies, and how long a prey takes to catch ----
export interface FoodCoverage { pellets: number; maxNearest: number; meanNearest: number; within12: number }
/** top view (x, z): the farthest any spot of the water is from the nearest pellet, and the average number of pellets within 12 units of a spot. Spots: a 3-unit grid inside the wall (radius - 3). */
export function foodCoverage(g: Game, step = 3, reach = 12): FoodCoverage {
  const food = g.creatures.filter((c) => !c.eaten && g.relation(c) === 'food' && FOOD_KINDS.has(c.kind)), R = g.worldDims().r - 3
  let max = 0, sum = 0, n = 0, near = 0
  for (let x = -R; x <= R; x += step) for (let z = -R; z <= R; z += step) {
    if (Math.hypot(x, z) > R) continue
    let m = Infinity, k = 0
    for (const c of food) { const d = Math.hypot(c.x - x, c.z - z); if (d < m) m = d; if (d <= reach) k++ }
    if (m > max) max = m; sum += m; near += k; n++
  }
  return { pellets: food.length, maxNearest: max, meanNearest: sum / n, within12: near / n }
}
export interface CatchResult { tries: number; caught: number; meanS: number; maxS: number; /** mean seconds of the runs that did catch it */ caughtMeanS: number }
/** a bot at full throttle, no dash, aims straight at one prey that starts `dist` units away (just outside its flee range), in an empty level; seconds until it is eaten (capped) */
export function catchPrey(o: { seed: number | string; tier: TierId; kind: string; rules: 'classic' | 'survival'; preset?: SimOpts['preset']; dist?: number; angles?: number; capS?: number; maxTurn?: number; /** seconds the throttle takes to rise from 0 to 1 (a thumb) */ ramp?: number; /** the throttle the thumb holds (default 1, full) */ throttle?: number; /** player size (default: the level's start size) */ size?: number; /** start just outside the prey's flee range (6 + 2 x size) plus this much, instead of `dist` */ edge?: number }): CatchResult {
  let dist = o.dist ?? 9; const angles = o.angles ?? 8, cap = o.capS ?? 40, dt = 1 / 30
  let caught = 0, total = 0, maxS = 0, doneT = 0
  for (let k = 0; k < angles; k++) {
    const g = makeGame({ seed: o.seed, tier: o.tier, rules: o.rules, preset: o.preset }); g.grace = 0; g.creatures = []; g.player.hp = 1e6
    if (o.size !== undefined) g.player.growth = (o.size - g.player.baseSize) / 0.05
    if (o.edge !== undefined) dist = 6 + 2 * g.playerSize() + o.edge
    const R = g.worldDims().r, a = (k / angles) * Math.PI * 2 + 0.3, p = g.player
    p.x = 0; p.z = 0; p.y = (g.worldDims().floor + g.worldDims().top) / 2
    const c = g.spawnOne(o.kind, { x: Math.cos(a) * dist, y: p.y, z: Math.sin(a) * dist })
    p.yaw = a + Math.PI / 2   // facing sideways to it: the turn is part of the chase
    let t = 0, done = false, hy = p.yaw, hp = 0
    const turn = (cur: number, goal: number, max: number) => { let d = goal - cur; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return cur + Math.max(-max, Math.min(max, d)) }
    for (; t < cap && !done; t += dt) {
      let d = { x: c.x - p.x, y: c.y - p.y, z: c.z - p.z }
      if (o.maxTurn) { // a steering limit (rad/s): the bot's heading turns at most this fast toward the prey, as a thumb's gentle turn does
        const l = Math.hypot(d.x, d.y, d.z) || 1e-9
        hy = turn(hy, Math.atan2(d.z, d.x), o.maxTurn * dt); hp = turn(hp, Math.asin(d.y / l), o.maxTurn * dt)
        d = { x: Math.cos(hy) * Math.cos(hp), y: Math.sin(hp), z: Math.sin(hy) * Math.cos(hp) }
      }
      g.step({ dir: d, throttle: (o.throttle ?? 1) * (o.ramp ? Math.min(1, t / o.ramp) : 1) }, dt)
      if (g.events.some((e) => e.type === 'eat')) done = true
      if (Math.hypot(p.x, p.z) > R - 2) break
    }
    total += t; if (t > maxS) maxS = t; if (done) { caught++; doneT += t }
  }
  return { tries: angles, caught, meanS: total / angles, maxS, caughtMeanS: caught ? doneT / caught : NaN }
}
