// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE types (L0 contracts): the shapes that cross a module boundary in the Shoal Evolve core. Types only, no runtime code.

export type Vec3 = { x: number; y: number; z: number }
export type Rgb = [number, number, number]

export type TierId = 'pond' | 'reef' | 'ocean'
export type TraitId = 'swift_fins' | 'wide_jaws' | 'spiny_shell' | 'bio_lure'
export type SynergyId = 'tide_runner' | 'fortress' | 'lantern_hunter' | 'reef_guardian'
export type GeneKey = 'elongation' | 'bulk' | 'finSweep' | 'shellWeight' | 'jawWidth' | 'lureGlow'
export type PalKey = 'primary' | 'accent' | 'belly'

/** the continuous morph genome: six proportion genes plus three palette colours (0..1 rgb) */
export type Genome = Record<GeneKey, number> & Record<PalKey, Rgb>
export type GeneHints = Partial<Record<GeneKey, number>>

export interface Trait { name: string; cost: number; text: string; morph: GeneHints }
export interface Synergy { name: string; traits: TraitId[]; text: string }
export interface Palette { primary: string; accent: string; belly: string }
export interface Species {
  name: string; size: number; growth: number; dna: number; food?: boolean; slow?: boolean; palette: Palette; hint: GeneHints
}
export interface TierDef {
  startSize: number; ascendSize?: number; apexSize?: number; pop: Record<string, number>; cover: string; coverCount: number
}

export type Relation = 'food' | 'prey' | 'threat' | 'neutral'
export type Mode = 'play' | 'dead' | 'victory'

export interface Creature {
  id: number; kind: string; x: number; y: number; z: number; yaw: number; pitch: number; size: number; state: string
  wanderT: number; tx: number; ty: number; tz: number; bob: number; respawn: number; eaten: boolean
  wx?: number; wy?: number; wz?: number
  /** opt-in fair chase only (see chase.ts): the creature's real heading (unit vector), seconds of continuous chase, seconds of cooldown left. Unset on the default path. */
  hx?: number; hy?: number; hz?: number; chaseT?: number; calmT?: number
  /** opt-in world option only: seconds a chaser has spent in the shallows */
  shalT?: number
  /** opt-in survival only: seconds the hunter has spent noticing the player, whether it is in a chase now, a lure wake-up timer, its home ground id */
  noticeT?: number; engaged?: boolean; wakeT?: number; home?: number
  /** opt-in dodge only: seconds the hunter still keeps its line after being dodged, seconds its turn is still limited after that, seconds before it can be fooled again */
  overT?: number; recT?: number; waryT?: number
  /** opt-in lure only (see lure.ts): the fish's lure state, and its timer (idle clock while coming or idling; seconds left while startled or wary) */
  lure?: LureState; lureT?: number
  /** opt-in spiny only: seconds it still swims away after biting a spiny player, the calm it gets after that, hits taken, seconds until the hits are forgotten, seconds it still shows as just hurt */
  deterT?: number; spinyLock?: boolean; afterCalm?: number; hits?: number; hitT?: number; hurtT?: number
  /** opt-in prey tiring only: seconds of fleeing in a row so far, seconds since it last fled */
  fleeT?: number; restT?: number
}
/** a prey's state toward the lure: drawn in, idling just out of bite range, startled (held still, then fleeing) or wary of the glow for a while; unset = not involved */
export type LureState = 'coming' | 'idling' | 'startled' | 'wary'
export interface Cover { id: number; kind: string; x: number; y: number; z: number; r: number; rot: number }

export interface Player {
  x: number; y: number; z: number; yaw: number; pitch: number; vx: number; vy: number; vz: number
  baseSize: number; growth: number; dna: number; hp: number; traits: TraitId[]
  invuln: number; dash: number; dashCd: number; stamina: number; hidden: boolean; biteAnim: number; hurtAnim: number; turn: number
  genome: Genome; target: Genome; morphFlash: number
}
export interface Stats { eaten: number; bites: number; evolutions: number; ascensions: number; meals: Record<string, number> }

export type GameEvent =
  | { type: 'eat'; kind: string; x: number; y: number; z: number }
  | { type: 'bite'; kind: string }
  | { type: 'dead' }
  | { type: 'apex' }
  | { type: 'dash' }
  | { type: 'dodge'; kind: DodgeKind }
  | { type: 'evolve'; id: TraitId }
  | { type: 'ascend'; tier: TierId }
  /** Spiny Shell with the `spiny` option: a hunter that bit the player was hurt. `hits` is its count now (0 when beaten), `toBeat` the count that beats it (undefined: this size is only ever hurt), `deterS` the seconds it swims away */
  | { type: 'spiny'; id: number; kind: string; x: number; y: number; z: number; hits: number; toBeat?: number; deterS: number; beaten: boolean }

/** the four dodge directions: left and right are a fast turn to that side (180 degrees by default, 90 with turnAngle PI / 2), up and down a half loop that way */
export type DodgeKind = 'left' | 'right' | 'up' | 'down'
export interface Input { dir?: Vec3; throttle?: number; dash?: boolean; dodge?: DodgeKind }
/** opt-in tuning for how threats chase (all fields optional; an empty record is today's behaviour). Presets: CHASE_FAIR, CHASE_CLASSIC. */
export type PerTier<T> = T | Partial<Record<TierId, T>>
export interface ChaseTuning {
  /** max heading change while chasing, rad/s; undefined or Infinity = instant homing */
  turnRate?: number
  /** cap chase speed at this ratio x the player's current full-throttle, non-dash speed (one number, or per tier); undefined = no cap */
  speedRatio?: PerTier<number>
  /** seconds of continuous chase without reaching bite range before giving up; undefined = never (a number, or per tier) */
  giveUpS?: PerTier<number>
  /** seconds after giving up before the same creature may chase again (default 0) (a number, or per tier) */
  cooldownS?: PerTier<number>
  /** survival: seconds a hunter that sees the player only turns toward it ('notice') before it chases; undefined = no notice stage */
  noticeS?: PerTier<number>
  /** survival: fraction of today's aggro range (8 + 3 x size) at which a hunter sees the player (default 1) */
  sightScale?: PerTier<number>
  /** survival: a chasing hunter drops the chase beyond this many times its sight range (undefined = sight range itself) */
  leash?: number
  /** survival: at most this many hunters chase at once (undefined = no limit) */
  maxChasers?: PerTier<number>
}
/** opt-in growth by volume: newSize = cbrt(size^3 + k x foodSize^3), one meal capped, easing off to a per-level maximum size */
export interface GrowthTuning {
  k: PerTier<number>
  /** one meal adds at most this fraction of the current size */
  capFrac: number
  /** each tier's maximum size */
  maxSize: Record<TierId, number>
  /** growth eases off over the last fraction of maxSize (0.1 = the last 10 percent) */
  easeFrac: number
  /** a meal's gain never eases below this share (so the cap is reached) */
  easeFloor?: number
  /** stamina a meal restores (food, prey) */
  stamina?: [number, number]
}
/** opt-in prey speed: the flee and wander speed of prey (and of smaller creatures that swim) is multiplied by speedScale (1 = today's 3.0 + 0.8 x size and 2.6) */
export interface PreyTuning {
  speedScale: number
  /** a little bite grace for prey: the bite range is this many times wider ahead and to the sides in the player's heading (straight behind and above/below: 1; behind and to the side the sideways part is still widened) */
  grace?: { ahead: number; side: number }
  /** prey tire: after fleeing for burstS seconds in a row its flee speed eases down to tireScale times, and it recovers after restS seconds without fleeing */
  burstS?: number; tireScale?: number; restS?: number
  /** the flee range is this share of today's (6 + 2 x player size): prey notices a little later */
  noticeScale?: number
}
/**
 * opt-in Spiny Shell bite-back (only for a player that has the trait): a hunter that bites the player is hurt (one hit), turns away for `deterS`
 * seconds and cannot bite, then stays calm for calmRatio x the level's chase cooldown (about half the usual) before it may notice the player again.
 * Hits: each hunter counts the hits it took (forgotten after healS seconds without one). A hunter smaller than `beaten[i].below` is beaten
 * after `beaten[i].hits` hits (first matching entry); a larger one is only ever hurt and deterred. A beaten hunter swims away for beatenFleeS
 * seconds, cannot bite, stays calm for beatenCalmS seconds and starts again with no hits. Nothing dies and nothing drops.
 */
export interface SpinyTuning {
  deterS: number; calmRatio: number; healS: number
  beaten: { below: number; hits: number }[]; beatenFleeS: number; beatenCalmS: number
  /** the turn away: radians per second, and the share of its chase speed it swims at */
  turnRate: number; speed: number
  /** how long a snapshot shows the hunter as just hurt (seconds) */
  hurtShowS: number
  /** the trait's text with the bite-back, in plain words */
  text: string
}
/** opt-in food magnet: food the player can eat drifts in when close */
export interface MagnetTuning {
  reach: number; maxSpeed: number
  /** grace in the player's own heading: the pull reach and the bite range of a pellet are this many times wider ahead, to the left and right, and above and below (straight behind: 1, today's; behind and to the side the sideways part is still widened, see the contract). Absent = a ball around the player, as before. */
  grace?: { ahead: number; side: number; vert: number }
  /** the pull at the mouth is at least this many times the player's top speed (full throttle, no dash), so a pellet beside the mouth gets in before the player is past; absent = maxSpeed alone */
  peakRatio?: number
  /** the pull grows with closeness to this power (default 2) */
  curve?: number
}
/** opt-in dodge: a quick turn (a half turn by default, see turnAngle) or a loop. A request with too little stamina or during the cooldown does nothing and costs nothing. */
export interface DodgeTuning {
  /** stamina spent when a dodge starts */
  cost: number
  /** seconds from the start of one dodge until the next may start */
  cooldownS: number
  /** seconds the flip takes */
  durationS: number
  /** left and right only: the angle of the turn in radians, 0 < turnAngle <= PI. Default (absent) is PI, a half turn: a fast 180 degree flip. A quarter turn (PI / 2) ends exactly 90 degrees from where it began. Up and down are always half loops. */
  turnAngle?: number
  /** how fast the flip carries the player, as a share of its top speed (default 1) */
  flipSpeed?: number
  /** the exit: after the flip a short push along the new heading, turned `angle` back against the turn (for a half turn: so the player and the hunter pass each other; for a quarter turn: toward the heading the player had, away from a hunter that was behind) */
  push?: { /** seconds */ s: number; /** share of the top speed */ boost: number; /** radians off the line back to the hunter (left/right: sideways; up/down: up or down) */ angle: number }
  /** hunters that chase close behind when the dodge starts commit to their line and swim past (all fields needed; absent = hunters are unaffected) */
  hunters?: {
    /** a hunter in a chase this close (units, centre to centre) is fooled, whichever way the player faces */
    range: number
    /** seconds it keeps its heading and speed */
    commitS: number
    /** then for this many seconds its turn rate is at most `turnRate` (radians per second) */
    recoverS: number; turnRate: number
    /** from the start of the commit it cannot be fooled again for this many seconds (so dodging over and over does not shake it off) */
    waryS: number
  }
}
/** what the HUD and the renderer need about the dodge (only with the dodge option) */
export interface DodgeInfo {
  /** the dodge in progress, or null (also null during the push after the flip) */
  kind: DodgeKind | null
  /** 0..1 through the push after the flip (0 when none is running) */
  push: number
  /** 0..1 through the flip (0 when none is running) */
  t: number
  /** roll in radians the renderer adds while flipping (a bank for a turn, in proportion to its angle; a half roll in the second half of a loop so the loop ends upright) */
  roll: number
  /** seconds of cooldown left, the cooldown and cost (from the tuning) and whether a dodge could start right now */
  cd: number; cooldownS: number; cost: number; ready: boolean
}
/** opt-in lure (numbers and one comment each: SURVIVAL_LURE in survival.ts) */
export interface LureTuning {
  buildS: number; fadeS: number; stillFrac: number; moveFrac: number; dashOutS: number; reachMin: number; reachMax: number
  synReach: number; synBuild: number; synFollowers: number
  followers: number; joinGapS: number; minGlow: number; noticeShy: number; comeSpeed: number; orbitSpeed: number; dropMul: number
  gapBold: number; gapShy: number; dangerGap: number; nudgeBold: number; nudgeEveryS: number; nudgeS: number; nudgeFrac: number
  senseR: number; fastFrac: number; turnLimit: number; turnWindowS: number; alarmR: number
  hesitateShy: number; hesitateBold: number; fleeS: number; waryS: number; sightBoost: number
  text: string; synergyText: string
}
/** the glow for a renderer: strength 0..1, current reach in units, how many fish are following it */
export interface LureInfo { glow: number; reach: number; followers: number }
/** where creatures may live (see world.ts). Fractions of the water column: 0 = floor, 1 = surface. */
export type Zone = 'shallows' | 'open' | 'heart' | 'cover'
export interface WorldDims { r: number; floor: number; top: number }
/** opt-in world tuning: per-tier size, per-species depth bands and area zones. An empty record changes nothing. Preset: WORLD_BANDS. */
export interface WorldTuning {
  size?: Partial<Record<TierId, WorldDims>>
  bands?: Record<string, [number, number]>
  zones?: Record<string, Zone[]>
  /** survival: per-tier population override (replaces TIER_DEF.pop) */
  pop?: Partial<Record<TierId, Record<string, number>>>
  /** survival: per-tier number of cover pieces (replaces TIER_DEF.coverCount) */
  covers?: Partial<Record<TierId, number>>
  /** survival: sanctuaries, feeding grounds and hunter dens per tier; with it the creatures are placed in clusters */
  layout?: Partial<Record<TierId, LayoutTuning>>
}
export interface LayoutTuning {
  /** species that live in dens (hunters) */
  dens: string[]
  /** sanctuary count (the first sits on the start), radius range, and the distance of the ring of the others from the middle (fraction of world radius) */
  sanctuaries: { count: number; r: [number, number]; ring: number }
  /** hunter dens (each gets a rich food ground beside it) and plain meadows; radius ranges */
  dens_n: number; denR: [number, number]; richR: [number, number]; meadows: number; meadowR: [number, number]
  /** share of food (and of prey) placed in grounds; the rest is scattered */
  foodShare: number; preyShare: number
  /** pellets placed inside each sanctuary */
  sanctuaryFood: number
  /** optional: scattered food (the share outside the grounds) takes the best of this many candidate spots, the one farthest from the food already there, so the water has no big empty stretch. Absent = a plain random spot (today's draws). */
  spread?: number
}
export type GroundKind = 'meadow' | 'rich' | 'den'
export interface Ground { id: number; kind: GroundKind; x: number; z: number; r: number }
export interface Sanctuary { id: number; x: number; z: number; r: number }
export interface GameOptions {
  seed?: number | string; tier?: string; chase?: ChaseTuning; world?: WorldTuning; growth?: GrowthTuning; magnet?: MagnetTuning; lure?: LureTuning; dodge?: DodgeTuning; prey?: PreyTuning; spiny?: SpinyTuning
}
/** what the HUD needs about growth (only with the growth option) */
export interface GrowthInfo {
  size: number; start: number; goal: number; maxSize: number
  /** 0..1 from the start size to the ascend (or apex) size, and from the start size to the maximum */
  toGoal: number; toMax: number
  goalReached: boolean; atMax: boolean
}
export interface DebugOptions {
  tier?: TierId; growth?: number; dna?: number; hp?: number; traits?: TraitId[]; clearCreatures?: boolean; grace?: number
}

/** the game object: the plain state record plus the methods (and the documented test seam: spawnOne, creatures, grace, debug) */
export interface Game {
  seed: number | string; time: number; tick: number; tier: TierId; mode: Mode
  player: Player; creatures: Creature[]; covers: Cover[]; events: GameEvent[]; stats: Stats
  grace: number; apex: boolean; ascendReady: boolean
  playerSize(): number; maxHp(): number; synergies(): SynergyId[]; eatRatio(): number; relation(c: Creature): Relation
  step(input?: Input, dt?: number): Game
  evolve(id: string): boolean; ascend(): boolean; respawnTier(): boolean; restartRun(): boolean
  canEvolve(): boolean; continueAfterApex(): void; debug(o?: DebugOptions): void
  spawnOne(kind: string, near?: Vec3): Creature; inCover(): boolean
  /** the active tier's water volume; always WORLD unless GameOptions.world sets per-tier sizes */
  worldDims(): WorldDims
  /** true when GameOptions.world was given */
  worldOn: boolean
  /** survival: safe areas, feeding grounds (meadows, rich food) and hunter dens (empty without a world layout) */
  sanctuaries: Sanctuary[]; grounds: Ground[]
  /** the sanctuary the player is in (any depth) or undefined */
  sanctuaryAt(): Sanctuary | undefined
  /** the level's maximum size, or undefined without the growth option */
  maxSize(): number | undefined
  growthInfo(): GrowthInfo | undefined
  /** the dodge's state for the HUD and the renderer, or undefined without the dodge option */
  dodgeInfo(): DodgeInfo | undefined
  /** the lure option's glow (0..1), reach and follower count, or undefined without the option; the same object every call */
  lureInfo(): LureInfo | undefined
  /** text of a trait and of a synergy, reflecting the lure option */
  traitText(id: string): string
  synergyText(id: string): string
  /** true when each of these options was given */
  growthOn: boolean; magnetOn: boolean; lureOn: boolean; dodgeOn: boolean; spinyOn: boolean
}

/** the helpers the core hands the creature module (see ai.ts) */
export interface AiCtx {
  R: () => number
  place: (margin?: number) => Vec3
  rand: (a: number, b: number) => number
  bounds: (o: { x: number; y: number; z: number; yaw?: number }, m?: number) => void
  psize: () => number
  has: (t: TraitId) => boolean
  syn: (s: SynergyId) => boolean
  eatRatio: () => number
  eat: (c: Creature) => void
  /** opt-in chase tuning (GameOptions.chase); absent = the original chase */
  chase?: ChaseTuning
  /** the player's full-throttle, non-dash top speed right now (the same formula the player step uses) */
  playerTopSpeed?: () => number
  /** the active tier's world size (default: the one WORLD constant) */
  world?: () => WorldDims
  /** opt-in world tuning (GameOptions.world) */
  worldTuning?: WorldTuning
  /** move a creature into its band and zone (opt-in world only); extra draws come after the creature's existing ones */
  settle?: (c: Creature) => void
  /** survival: the lure rework, the safe areas and the chase slot count (see ai.ts) */
  lureTuning?: LureTuning
  magnet?: MagnetTuning
  prey?: PreyTuning
  spiny?: SpinyTuning
  sanctuaryAt?: () => Sanctuary | undefined
  sanctuaries?: () => Sanctuary[]
  /** opt-in dodge tuning (GameOptions.dodge): what a dodge does to hunters */
  dodgeTuning?: DodgeTuning
  grounds?: () => Ground[]
  /** survival: where a respawned creature of this kind goes */
  placeFor?: (kind: string) => Vec3
}

export interface SnapshotCreature {
  id: number; kind: string; x: number; y: number; z: number; yaw: number; pitch: number; size: number; state: string; relation: Relation
  /** only with the dodge option and only while it applies: 'past' = swimming on along its line after a dodge, 'turn' = coming round at a limited rate */
  skid?: 'past' | 'turn'
  /** only with the lure option and only while the fish is involved: coming, idling, startled or wary */
  lure?: LureState
  /** only with the spiny option: seconds the hunter still swims away from a spiny bite (state 'deter'), the hits it has taken, and seconds it still shows as just hurt; each only while above 0 */
  deter?: number; hits?: number; hurt?: number
}
/** a plain, renderer-agnostic, JSON-safe view of the game: 3D reads x/y/z, a top-down 2D view reads x/z with y as depth */
export interface Snapshot {
  tier: TierId; mode: Mode; time: number; apex: boolean; ascendReady: boolean; canEvolve: boolean
  player: {
    x: number; y: number; z: number; yaw: number; pitch: number; size: number; growth: number; dna: number; hp: number; maxHp: number
    stamina: number; hidden: boolean; invuln: number; traits: TraitId[]; synergies: SynergyId[]; genome: Genome; target: Genome; morphFlash: number
    /** only with a world layout: the sanctuary id the player is in */
    safeId?: number
    /** only with the dodge option */
    dodge?: DodgeInfo
    /** only with the lure option: glow 0..1, reach, followers */
    lure?: LureInfo
  }
  creatures: SnapshotCreature[]; covers: Cover[]; stats: Stats
  /** only present when GameOptions.world is set: the active tier's water volume (radius, floor and surface heights) */
  world?: WorldDims
  /** only present with a world layout (survival): safe areas, feeding grounds and hunter dens */
  sanctuaries?: Sanctuary[]; grounds?: Ground[]
  /** only present with the growth option: size meter and maximum */
  growth?: GrowthInfo
}
