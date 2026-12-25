// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// new: seeded headless bots for the Shoal Core lure (used by test_kit_shoalCore_lure.ts). Two bots and a still player, in a survival level with
// the hunters taken out (so the rate of eating prey is the only thing measured; the hunters' sight of the glow is tested on its own).
// No randomness of its own: the bots are deterministic, the core is seeded.
import { createGame, SPECIES, SURVIVAL, TIER_DEF } from '../../src/engine/kit/shoalCore'
import type { Creature, Game, Input, LureTuning, TierId } from '../../src/engine/kit/shoalCore'

export type LureBot = 'still' | 'chase' | 'chaseBig' | 'waitLunge'
export interface LureRun { eaten: number; prey: number; pellets: number; preyMass: number; big: number; seconds: number; lunges: number }
/** the player's size for the bot runs: a size with plenty of prey it can eat in each level */
export const BOT_SIZE: Record<TierId, number> = { pond: 0.9, reef: 1.45, ocean: 2.3 }
const FOOD = new Set(['morsel', 'plankton', 'glow_mote'])

/** a survival level with no hunters (and no grace), the player at the start, hearts to spare, the lure trait (or not) and a given size */
export function lureGame(tier: TierId, seed: number | string, o: { lure: boolean; hunters?: boolean; size?: number; traits?: ('bio_lure' | 'swift_fins' | 'wide_jaws')[]; tuning?: Partial<LureTuning> }): Game {
  const g = createGame({ seed, tier: 'pond', ...SURVIVAL, lure: { ...SURVIVAL.lure, ...o.tuning } })
  if (tier !== 'pond') g.debug({ tier })
  g.grace = 0; g.player.hp = 1e6
  const size = o.size ?? BOT_SIZE[tier]
  g.debug({ growth: (size - TIER_DEF[tier].startSize) / 0.05, traits: o.traits ?? (o.lure ? ['bio_lure'] : []) })
  if (!o.hunters) g.creatures = g.creatures.filter((c) => { const r = g.relation(c); return r === 'food' || r === 'prey' }) // the hunters (and anything that could bite at this size) are taken out
  return g
}

const sub = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const len = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z) || 1e-9
/** a fish counts as bigger prey when it is at least this share of the player's size */
export const BIG_FRAC = 0.5
export const isPrey = (g: Game, c: Creature): boolean => !c.eaten && !FOOD.has(c.kind) && g.relation(c) === 'prey'

/** how far a bot sees (a phone's view of the water): it chases only fish inside this */
export const SIGHT = 15
/** seconds the wait bot holds at a stop before it moves on to the next stop */
export const WAIT_S = 14
/** seconds a lunge lasts */
export const LUNGE_S = 2.5
/**
 * The bots (no randomness; the same tour of the stops for both). chase: swims at the nearest fish it can eat inside SIGHT (chaseBig: only at
 * bigger ones); with none in view it swims on to the next stop. waitLunge: holds still where it is; once a bigger fish idles in the glow (or three fish do, or one has
 * idled for 4 s) it dashes at the bigger fish (else the nearest) and swims on at it for 1.2 s, then waits again; after WAIT_S seconds with nobody following it moves
 * to the next stop. still: never moves, never presses anything.
 */
export function runLure(g: Game, bot: LureBot, seconds: number, o: { dt?: number; enterDens?: boolean } = {}): LureRun {
  const dt = o.dt ?? 1 / 30
  const b = makeBot(g, bot, { ...o, dt }), r = b.run
  r.seconds = seconds
  for (let i = 0; i < seconds / dt; i++) b.tick()
  return r
}

/** the bot as an object: tick() chooses an input, steps the game one dt and counts what was eaten (run: the running totals) */
export function makeBot(g: Game, bot: LureBot, o: { dt: number; enterDens?: boolean }): { run: LureRun; tick(): void } {
  const dt = o.dt, dens = g.grounds.filter((q) => q.kind === 'den')
  const r: LureRun = { eaten: 0, prey: 0, pellets: 0, preyMass: 0, big: 0, seconds: 0, lunges: 0 }
  const bigSize = g.playerSize() * BIG_FRAC
  // the stops: a spot 13 units from each hunter den toward the middle of the level (bigger prey lives in the dens; both bots visit them in the same order)
  const tour = g.grounds.filter((q) => q.kind === 'den').map((q) => { const l = Math.hypot(q.x, q.z) || 1; return { x: q.x - q.x / l * 13, z: q.z - q.z / l * 13 } })
  let lungeT = 0, target: Creature | undefined, waited = 0, oneIdleS = 0, dashed = false, stop = 0, travelling = false
  const p = g.player
  if (tour[0]) { p.x = tour[0].x; p.z = tour[0].z } // every bot starts at the first stop
  /** the chase bots keep out of the dens unless told otherwise (hunters live there); the wait bot never goes near one */
  const inDen = (c: Creature): boolean => dens.some((q) => Math.hypot(c.x - q.x, c.z - q.z) < q.r + 4)
  const nearestPrey = (bigOnly: boolean): Creature | undefined => {
    let best: Creature | undefined, bd = SIGHT
    for (const c of g.creatures) if (isPrey(g, c) && (!bigOnly || c.size >= bigSize) && (o.enterDens || !inDen(c))) { const d = len(sub(c, p)); if (d < bd) { bd = d; best = c } }
    return best
  }
  /** swim toward the next stop; true while still on the way */
  const travel = (): Input | undefined => {
    const q = tour[stop % tour.length]; if (!q) return undefined
    const d = { x: q.x - p.x, y: 0, z: q.z - p.z }
    if (len(d) < 6) { stop++; return undefined }
    return { dir: d, throttle: 1 }
  }
  const tick = (): void => {
    let inp: Input = {}
    if (bot === 'chase' || bot === 'chaseBig') {
      const t = nearestPrey(bot === 'chaseBig'); inp = t ? { dir: sub(t, p), throttle: 1 } : travel() ?? {}
    } else if (bot === 'waitLunge') {
      if (lungeT > 0) { // the lunge: a dash at the target, then on at whichever startled or idling fish is nearest (within 8 units)
        lungeT -= dt
        if (target && target.eaten) { target = undefined; let bd = 8; for (const c of g.creatures) if (!c.eaten && (c.lure === 'startled' || c.lure === 'idling') && len(sub(c, p)) < bd) { bd = len(sub(c, p)); target = c } }
        if (target) { const d = sub(target, p); inp = { dir: d, throttle: 1, dash: !dashed && len(d) > 1.5 && p.stamina >= 30 }; if (inp.dash) dashed = true }
      } else {
        let idle: Creature | undefined, idleN = 0, bd = Infinity, follow = 0
        for (const c of g.creatures) {
          if (c.eaten) continue
          if (c.lure === 'coming' || c.lure === 'idling') follow++
          if (c.lure === 'idling') { idleN++; const d = len(sub(c, p)) - (c.size >= bigSize ? 100 : 0); if (d < bd) { bd = d; idle = c } } // aims at a bigger fish first, else the nearest
        }
        oneIdleS = idleN >= 1 ? oneIdleS + dt : 0
        if (idle && (idle.size >= bigSize || idleN >= 3 || oneIdleS > 4)) { target = idle; lungeT = LUNGE_S; dashed = false; r.lunges++; oneIdleS = 0; waited = 0; travelling = false }
        else if (travelling) { const t = travel(); if (t) inp = t; else { travelling = false; waited = 0 } }
        else { waited += dt; if (!follow && waited > WAIT_S) travelling = true }
      }
    }
    g.step(inp, dt)
    for (const e of g.events) {
      if (e.type !== 'eat') continue
      r.eaten++
      if (FOOD.has(e.kind)) r.pellets++; else { r.prey++; r.preyMass += SPECIES[e.kind].size; if (SPECIES[e.kind].size >= bigSize) r.big++ }
    }
  }
  return { run: r, tick }
}
