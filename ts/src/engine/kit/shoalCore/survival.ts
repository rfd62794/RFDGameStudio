// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE SURVIVAL (L2): the one preset for the survival and growth pass, so the numbers are easy to tune. Everything here is opt-in:
// createGame({ seed, tier, ...SURVIVAL }). Without these options the core behaves as before (the golden vectors stay byte-identical).
// STARTING VALUES from the controller (2026-12-20), tuned once against the headless survival simulation (ts/tests/test_kit_shoalCore_survival.ts
// and ts/tools/shoal-survival-report.ts). NOT play-tested by the owner yet. Katamari-style feel: small food stops mattering as you grow,
// yesterday's danger becomes today's snack, the level seems to shrink around you. No names, art or text copied from any game.
import { WORLD_BANDS } from './world'
import { DODGE } from './dodge'
import type { ChaseTuning, GameOptions, GrowthTuning, LureTuning, MagnetTuning, PreyTuning, WorldTuning } from './types'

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

export const SURVIVAL_MAGNET: MagnetTuning = { reach: 1.5, maxSpeed: 1.6 }

/**
 * The lure, reworked 2026-12-20 after the owner's note ("it should work better when you're still ... draw fish in from a wide area ... idling at a short
 * distance, or sensing danger and turning away ... make gathering bigger food easier, but not simple"). STARTING VALUES, NOT play-tested: tuned once
 * against ts/tests/_shared/shoalLureSim.ts. The lure must never feed a player who does nothing: a fish idles outside bite range and only a lunge reaches it.
 */
export const SURVIVAL_LURE: LureTuning = {
  buildS: 2.5, // seconds standing still for the glow to go from 0 to full ("a couple of seconds")
  fadeS: 0.5, // seconds of swimming for a full glow to go out ("shrinks quickly")
  stillFrac: 0.1, // below this share of top speed the player counts as still (the glow builds)
  moveFrac: 0.25, // above this share it counts as swimming (the glow shrinks); in between the glow holds, so a slow aim does not lose it
  dashOutS: 1.5, // the glow is out for this long after a dash starts
  reachMin: 5, // reach in units with no glow (short)
  reachMax: 20, // reach in units at full glow (wide, but not the whole level: the pond is 70 wide)
  synReach: 1.3, // Lantern Hunter: the reach is 30% farther
  synBuild: 0.7, // Lantern Hunter: the glow builds 30% faster
  synFollowers: 1, // Lantern Hunter: one more fish can follow at a time
  followers: 3, // at most this many fish follow the glow at once
  joinGapS: 0.8, // seconds between one fish joining and the next (they do not all come at once)
  minGlow: 0.2, // no fish joins until the glow is at least this strong
  noticeShy: 0.45, // the shyest fish notices the glow only inside this share of the reach; the boldest from the whole reach
  comeSpeed: 1.8, // units per second a fish comes in at: an easy pace (a fleeing minnow swims about 2.3, the player 5.5)
  orbitSpeed: 0.45, // units per second a circling fish drifts around the player
  dropMul: 1.25, // a fish is let go when it is farther than the reach x this (the glow shrank away from it)
  gapBold: 0.6, // units outside bite range a bold fish idles at
  gapShy: 3, // units outside bite range a shy fish idles at
  dangerGap: 0.25, // a fish senses danger when the player is this close to bite range, so it is always startled before it can be eaten by drifting
  nudgeBold: 0.55, // fish at least this bold come nearer now and then
  nudgeEveryS: 8, // seconds between those moments
  nudgeS: 1.4, // seconds each lasts
  nudgeFrac: 0.4, // the gap shrinks to this share of itself, but never below the danger gap + 0.15
  senseR: 8, // within this many units a fish reads the player's speed and turning as danger
  fastFrac: 0.35, // swimming faster than this share of top speed (or a dash) is danger
  turnLimit: 1.3, // turning more than this many radians within turnWindowS (about 75 degrees) is danger
  turnWindowS: 0.5, // the turning is summed over about this long
  alarmR: 8, // an eaten fish startles followers within this many units
  hesitateShy: 0.2, // seconds a shy fish is held still before it flees (it reacts fast)
  hesitateBold: 0.5, // seconds a bold fish is held still (it is slow to believe it: a lunge can catch it)
  fleeS: 2.5, // seconds a startled fish flees at the ordinary flee speed
  waryS: 14, // seconds it then ignores the glow
  sightBoost: 0.5, // hunters notice a glowing fish from this much farther at full glow (x glow); a weak glow adds less
  text: 'Hold still and your light grows, and fish swim over to look. Stay calm: if you swim fast, turn hard or get too close, they dart away. Swimming dims the light and a dash puts it out. Careful: hunters can see a bright light from far away.',
  synergyText: 'Lure + Swift Fins: the light grows faster, shines farther and calls one more fish.',
}

/** calmer prey (owner's playtest 2026-12-20: "a bit too fast to catch"): flee and wander speed x0.72, so the 3.0 + 0.8 x size flee is 2.16 + 0.58 x size and the 2.6 wander is 1.87 */
export const SURVIVAL_PREY: PreyTuning = { speedScale: 0.72 }

export const SURVIVAL_DODGE = DODGE

export type SurvivalPreset = Required<Pick<GameOptions, 'chase' | 'world' | 'growth' | 'magnet' | 'lure' | 'dodge' | 'prey'>>
export const SURVIVAL: SurvivalPreset = { chase: SURVIVAL_CHASE, world: SURVIVAL_WORLD, growth: SURVIVAL_GROWTH, magnet: SURVIVAL_MAGNET, lure: SURVIVAL_LURE, dodge: SURVIVAL_DODGE, prey: SURVIVAL_PREY }
