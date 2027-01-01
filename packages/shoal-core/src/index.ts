// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE barrel and package entry. Runtime imports stay inside this folder (seededRandom is vendored here).
// The export names are a superset of the classic core's public API (STEP, TIERS, TIER_NAMES, WORLD, TRAITS, TRAIT_IDS, SYNERGIES,
// SYNERGY_IDS, SPECIES, TIER_DEF, BASE_GENOME, GENE_KEYS, hex, sizeOf, hash, createGame, snapshot), so a consumer pinned to this bundle
// keeps working unchanged. Removing or renaming a name bumps SHOAL_CORE_API.

export const SHOAL_CORE_API = 1

export { STEP, TIERS, TIER_NAMES, WORLD, TRAITS, TRAIT_IDS, SYNERGIES, SYNERGY_IDS, SPECIES, TIER_DEF } from './data'
export { BASE_GENOME, GENE_KEYS, PAL_KEYS, GENE_RANGE, hex, clamp, lerp, blend, applyTraitMorph, ease } from './genome'
export { GRACE_START, GRACE_RESPAWN, createAi } from './ai'
export { CHASE_FAIR, CHASE_CLASSIC, rotateToward, chaseNow } from './chase'
export { SURVIVAL, SURVIVAL_CHASE, SURVIVAL_WORLD, SURVIVAL_GROWTH, SURVIVAL_MAGNET, SURVIVAL_LURE, SURVIVAL_DODGE, SURVIVAL_PREY, SURVIVAL_SPINY } from './survival'
export { DODGE, DODGE_HALF_TURN, DODGE_KINDS, isDodgeKind, dodgeEase, dodgeRoll, dodgeTurnAngle, dodgeTurnRate } from './dodge'
export { WORLD_BANDS, WORLD_SIZES, inZone, bandY, makeLayout } from './world'
export { createGame, snapshot, sizeOf } from './game'
export { hash, makeRng } from './rng'
export { create as createCore, step as stepCore, snapshot as snapshotCore, restore as restoreCore, shoalCoreContract } from './contract'
export type { ShoalCoreConfig, ShoalCoreState, ShoalCoreSnapshot } from './contract'
export type * from './types'
