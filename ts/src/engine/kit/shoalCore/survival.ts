// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE SURVIVAL (L2): the one preset for the survival and growth pass, so the numbers are easy to tune. Everything here is opt-in:
// createGame({ seed, tier, ...SURVIVAL }). Without these options the core behaves as before (the golden vectors stay byte-identical).
// STARTING VALUES from the controller (2026-12-20), tuned once against the headless survival simulation (ts/tests/test_kit_shoalCore_survival.ts
// and ts/tools/shoal-survival-report.ts). NOT play-tested by the owner yet. Katamari-style feel: small food stops mattering as you grow,
// yesterday's danger becomes today's snack, the level seems to shrink around you. No names, art or text copied from any game.
import { WORLD_BANDS } from './world'
import { DODGE } from './dodge'
import type { ChaseTuning, GameOptions, GrowthTuning, LureTuning, MagnetTuning, PreyTuning, SpinyTuning, WorldTuning } from './types'

export const SURVIVAL_CHASE: ChaseTuning = {
  noticeS: { pond: 1.2, reef: 1.0, ocean: 0.8 },
  sightScale: { pond: 0.6, reef: 0.7, ocean: 0.8 },
  turnRate: 1.3,
  speedRatio: { pond: 0.82, reef: 0.88, ocean: 0.94 },
  giveUpS: { pond: 2.5, reef: 3, ocean: 3.5 },
  cooldownS: { pond: 7, reef: 6, ocean: 5 },
  leash: 1.5,
  maxChasers: { pond: 1, reef: 2, ocean: 2 },
}

export const SURVIVAL_WORLD: WorldTuning = {
  size: { pond: { r: 70, floor: 0.6, top: 18 }, reef: { r: 90, floor: 0.6, top: 24 }, ocean: { r: 110, floor: 0.6, top: 30 } },
  // the studio's depth bands, with the deep hunters allowed higher so a level's food and its hunters share the water
  bands: { ...WORLD_BANDS.bands, abyss_eel: [0, 0.5], abyss_stalker: [0, 0.65], reef_turtle: [0.2, 0.85], koi: [0.3, 0.9] },
  // hunter counts are at or below today's (pond 15, reef 7, ocean 5 big creatures); food and prey rise with the area. Pellets are 1.5x the first pass (72 / 84 / 92 before 2026-12-20's playtest), 108 / 126 / 138;
  // the view draws up to 200 pellets and 60 of a fish kind, so every count stays inside them. A third of the food sits in grounds (it was 85%) and the rest is spread: each scattered pellet takes the farthest of 24 spots from the food already there.
  pop: {
    pond: { morsel: 108, minnow: 26, snail: 10, frog: 5, bottom_feeder: 3, turtle: 2, koi: 2 },
    reef: { plankton: 126, reef_minnow: 28, clownfish: 14, reef_turtle: 3, reef_shark: 3 },
    ocean: { glow_mote: 138, lantern_prey: 28, glow_jelly: 10, abyss_eel: 3, abyss_stalker: 2 },
  },
  covers: { pond: 14, reef: 14, ocean: 14 },
  layout: {
    pond: {
      dens: ['frog', 'bottom_feeder', 'turtle', 'koi'], sanctuaries: { count: 3, r: [7, 8.5], ring: 0.5 },
      dens_n: 3, denR: [8, 10], richR: [6, 8], meadows: 4, meadowR: [8, 10], foodShare: 0.35, preyShare: 0.6, sanctuaryFood: 2, spread: 24,
    },
    reef: {
      dens: ['reef_turtle', 'reef_shark'], sanctuaries: { count: 4, r: [7.5, 9], ring: 0.5 },
      dens_n: 3, denR: [9, 11], richR: [6.5, 8.5], meadows: 5, meadowR: [8.5, 10.5], foodShare: 0.35, preyShare: 0.6, sanctuaryFood: 2, spread: 24,
    },
    ocean: {
      dens: ['abyss_eel', 'abyss_stalker'], sanctuaries: { count: 5, r: [8, 9], ring: 0.48 },
      dens_n: 3, denR: [10, 12], richR: [7, 9], meadows: 6, meadowR: [9, 11], foodShare: 0.35, preyShare: 0.6, sanctuaryFood: 2, spread: 24,
    },
  },
}

export const SURVIVAL_GROWTH: GrowthTuning = {
  k: { pond: 0.4, reef: 0.45, ocean: 0.35 },
  capFrac: 0.08,
  // a little above ascendSize (pond 1.12, reef 1.85) and above apexSize for the ocean (2.75)
  maxSize: { pond: 1.25, reef: 2.05, ocean: 3.05 },
  easeFrac: 0.1,
  easeFloor: 0.1,
  stamina: [3, 6],
}

/**
 * food magnet. Owner's phone playtest 2026-12-20: "I end up swimming just next to food and missing it, so especially on left/right side, a bit of grace,
 * but also slightly stronger as you get closer." (it was { reach: 1.5, maxSpeed: 1.6 }: a ball around the player and a pull far below the swimming speed.)
 * Measured by tests/_shared/shoalMagnetSim.ts (docs/SHOAL_SURVIVAL_REPORT.md):
 *   grace.side 1.5, vert 1.2, ahead 1  the bite range and the pull reach are 1.5x wider to the left and right, 1.2x above and below, today's ahead; straight behind: today's. In between it fades: only the forward axis stays plain behind the mouth, so the sideways reach is 1.5x at 90 degrees from the heading, 1.31x at 120, 1.18x at 135, 1.08x at 150, 1.02x at 165 (calculated)
 *   peakRatio 1.0   the pull at the mouth equals the player's top speed (full throttle), so a pellet beside the mouth gets in before the player is past (was 1.6 u/s of about 5.5)
 *   reach 1.5, curve 2  unchanged: the pull still starts at bite + 1.5 body sizes and grows with the square of closeness, so a pellet well off the path (about 3.5 body sizes or more) stays
 */
export const SURVIVAL_MAGNET: MagnetTuning = { reach: 1.5, maxSpeed: 1.6, grace: { ahead: 1, side: 1.5, vert: 1.2 }, peakRatio: 1.0, curve: 2 }

/** The lure, reworked 2026-12-20 (owner: works better when still, draws fish in wide, idle, startle). STARTING VALUES, not play-tested; tuned once against tests/_shared/shoalLureSim.ts. It must never feed a player who does nothing: fish idle outside bite range. */
export const SURVIVAL_LURE: LureTuning = {
  buildS: 2.5, // seconds still for the glow to reach full
  fadeS: 0.5, // seconds of swimming to lose a full glow
  stillFrac: 0.1, // under this share of top speed = still (builds)
  moveFrac: 0.25, // over this = swimming (shrinks); between: holds, so a slow aim keeps it
  dashOutS: 1.5, // seconds out after a dash
  reachMin: 5, // reach (units) with no glow
  reachMax: 20, // reach at full glow (wide, not the whole level)
  synReach: 1.3, // Lantern Hunter: reach x
  synBuild: 0.7, // Lantern Hunter: build time x
  synFollowers: 1, // Lantern Hunter: extra followers
  followers: 3, // fish following at once
  joinGapS: 0.8, // seconds between two joining
  minGlow: 0.2, // glow needed to join
  noticeShy: 0.45, // the shyest notices inside this share of the reach, the boldest the whole reach
  comeSpeed: 1.8, // units/s coming in: an easy pace (a fleeing minnow ~2.3, the player 5.5)
  orbitSpeed: 0.45, // units/s circling
  dropMul: 1.25, // let go beyond reach x this
  gapBold: 0.6, // idle gap outside bite range, boldest
  gapShy: 3, // idle gap, shyest
  dangerGap: 0.25, // startled when the player is this close to bite range
  nudgeBold: 0.55, // bold enough to come nearer now and then
  nudgeEveryS: 8, // seconds between nudges
  nudgeS: 1.4, // seconds each lasts
  nudgeFrac: 0.4, // gap shrinks to this share (floor: danger gap + 0.15)
  senseR: 8, // units within which speed and turning are danger
  fastFrac: 0.35, // faster than this share of top speed (or a dash) is danger
  turnLimit: 1.3, // radians turned within turnWindowS that is danger (~75 degrees)
  turnWindowS: 0.5, // seconds the turning is summed over
  alarmR: 8, // an eaten fish startles followers within this
  hesitateShy: 0.2, // held still before fleeing, shy (quick)
  hesitateBold: 0.5, // held still, bold (a lunge can catch it)
  fleeS: 2.5, // seconds fleeing at the ordinary flee speed
  waryS: 14, // seconds it then ignores the glow
  sightBoost: 0.5, // hunters see a glow this much farther at full glow (x glow)
  text: 'Hold still and your light grows, and fish swim over to look. Stay calm: if you swim fast, turn hard or get too close, they dart away. Swimming dims the light and a dash puts it out. Careful: hunters can see a bright light from far away.',
  synergyText: 'Lure + Swift Fins: the light grows faster, shines farther and calls one more fish.',
}

/**
 * easier prey. Owner 2026-12-20: "a bit too fast to catch" (flee and wander x0.72), then, after the second phone playtest the same day, "Prey fish are still a bit hard to catch".
 * What made it hard (tests/_shared/shoalSurvivalSim.ts catchPrey, steering 1.9 rad/s, 0.35 s throttle ramp): a thumb rarely holds full throttle, and at 0.65 to 0.8 the player
 * out-swims a fleeing fish by only 1 to 2 units a second, so a chase lasts 4 to 6 s. The turn away is not the problem (a fish flees straight away from the player and never
 * jinks) and the edge helps the player. So, in this order of preference (fair, not just slower):
 *   noticeScale 0.75   it notices at 75% of the old range (6 + 2 x size): a later reaction, it still darts when you come close
 *   burstS 0.9, tireScale 0.5, restS 5   a short burst, then it tires to 50% of its flee speed (it keeps swimming and still looks alive); fresh again after 5 s without fleeing
 *   grace 1.3 ahead, 1.6 to the sides   a little bite grace (straight behind and above/below: today's; behind and to the side the sideways part is still widened)
 *   speedScale 0.72   unchanged (it was 1 before the first playtest): growth must not become trivial, so the speed is not lowered again
 */
export const SURVIVAL_PREY: PreyTuning = { speedScale: 0.72, noticeScale: 0.75, grace: { ahead: 1.3, side: 1.6 }, burstS: 0.9, tireScale: 0.5, restS: 5 }

/**
 * the Spiny Shell bites back (owner 2026-12-20: "the Spiny Shells should cause Damage when attacked, and cause a brief Deter Attack effect to predators, causing them to swim away,
 * but less wait on potentially attacking again"). Starting values, not play-tested; only for a player that has the trait.
 *   deterS 1.2        the hunter that bit turns (at 3.5 rad/s) and swims away at its chase speed for 1.2 s and cannot bite; the player's own bite protection (1.4 s) is the same length
 *   calmRatio 0.5     then it waits half of today's cooldown (7 / 6 / 5 s: 3.5 / 3 / 2.5 s) before it may notice the player again, then the usual notice time: a short break, not long safety
 *   beaten            a hunter under size 1.0 (frog, bottom feeder, turtle) is beaten after 3 hits, one under 1.5 (koi, sea turtle) after 4; bigger ones (shark, eel, stalker) only hurt
 *   beatenFleeS 3, beatenCalmS 20, healS 25   a beaten hunter swims off for 3 s and leaves the player alone for 20 s; hits are forgotten after 25 s without one
 */
export const SURVIVAL_SPINY: SpinyTuning = {
  deterS: 1.2, calmRatio: 0.5, healS: 25, beaten: [{ below: 1.0, hits: 3 }, { below: 1.5, hits: 4 }], beatenFleeS: 3, beatenCalmS: 20, turnRate: 3.5, speed: 1, hurtShowS: 0.6,
  text: '+2 max hearts and lighter bites. Hunters that bite you get hurt and back off for a moment.',
}

export const SURVIVAL_DODGE = DODGE

export type SurvivalPreset = Required<Pick<GameOptions, 'chase' | 'world' | 'growth' | 'magnet' | 'lure' | 'dodge' | 'prey' | 'spiny'>>
export const SURVIVAL: SurvivalPreset = { chase: SURVIVAL_CHASE, world: SURVIVAL_WORLD, growth: SURVIVAL_GROWTH, magnet: SURVIVAL_MAGNET, lure: SURVIVAL_LURE, dodge: SURVIVAL_DODGE, prey: SURVIVAL_PREY, spiny: SURVIVAL_SPINY }
