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
}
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
  | { type: 'evolve'; id: TraitId }
  | { type: 'ascend'; tier: TierId }

export interface Input { dir?: Vec3; throttle?: number; dash?: boolean }
export interface GameOptions { seed?: number | string; tier?: string }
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
}

export interface SnapshotCreature {
  id: number; kind: string; x: number; y: number; z: number; yaw: number; pitch: number; size: number; state: string; relation: Relation
}
/** a plain, renderer-agnostic, JSON-safe view of the game: 3D reads x/y/z, a top-down 2D view reads x/z with y as depth */
export interface Snapshot {
  tier: TierId; mode: Mode; time: number; apex: boolean; ascendReady: boolean; canEvolve: boolean
  player: {
    x: number; y: number; z: number; yaw: number; pitch: number; size: number; growth: number; dna: number; hp: number; maxHp: number
    stamina: number; hidden: boolean; invuln: number; traits: TraitId[]; synergies: SynergyId[]; genome: Genome; target: Genome; morphFlash: number
  }
  creatures: SnapshotCreature[]; covers: Cover[]; stats: Stats
}
