// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE DATA (L0): the numbers and words of Shoal Evolve (the rules read them, they hold no logic): tier names, world size, traits and
// their morph nudges, synergies, species with palettes and proportion hints, and each tier's population and growth targets.
// Pure data: no DOM, no three.js, no randomness.
import type { Palette, Species, Synergy, SynergyId, TierDef, TierId, Trait, TraitId } from './types'

export const STEP = 1 / 60
export const TIERS: TierId[] = ['pond', 'reef', 'ocean']
export const TIER_NAMES: Record<TierId, string> = {
  pond: 'Tier 1 \u00b7 Gentle Pond', reef: 'Tier 2 \u00b7 Sunlit Reef', ocean: 'Tier 3 \u00b7 Surreal Ocean',
}
export const WORLD = { r: 34, floor: 0.6, top: 13.5 }

export const TRAITS: Record<TraitId, Trait> = {
  swift_fins: {
    name: 'Swift Fins', cost: 6, text: '+speed and faster dash recharge. Sleek side and tail fins.',
    morph: { elongation: 0.18, finSweep: 0.45, bulk: -0.06 },
  },
  wide_jaws: {
    name: 'Wide Jaws', cost: 6, text: 'Eat slightly larger prey, wider bite. Snapping crab-like claws and jaw plates.',
    morph: { jawWidth: 0.55, bulk: 0.08 },
  },
  spiny_shell: {
    name: 'Spiny Shell', cost: 7, text: '+2 max hearts and lighter bites. Armoured crab-like shell plates and dorsal spines.',
    morph: { shellWeight: 0.6, bulk: 0.22, elongation: -0.08 },
  },
  bio_lure: {
    name: 'Bioluminescent Lure', cost: 7, text: 'Draws smaller prey closer and lights deep water. Glowing lantern crest.',
    morph: { lureGlow: 1, elongation: 0.05 },
  },
}
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[]

// Everything-Is-Crab style stacking: traits combine into named synergies with a small joyful bonus.
export const SYNERGIES: Record<SynergyId, Synergy> = {
  tide_runner: { name: 'Tide Runner', traits: ['swift_fins', 'wide_jaws'], text: 'Swift Fins + Wide Jaws: snapping dash, +10% speed.' },
  fortress: { name: 'Fortress', traits: ['spiny_shell', 'wide_jaws'], text: 'Spiny Shell + Wide Jaws: crab armour, bites hurt 25% less.' },
  lantern_hunter: { name: 'Lantern Hunter', traits: ['bio_lure', 'swift_fins'], text: 'Lure + Swift Fins: prey are drawn from farther away.' },
  reef_guardian: { name: 'Reef Guardian', traits: ['spiny_shell', 'bio_lure'], text: 'Spiny Shell + Lure: +1 max heart.' },
}
export const SYNERGY_IDS = Object.keys(SYNERGIES) as SynergyId[]

// palette: primary (back), accent (pattern), belly. hint: proportion nudges.
const C = (primary: string, accent: string, belly: string): Palette => ({ primary, accent, belly })
export const SPECIES: Record<string, Species> = {
  // Tier 1 Gentle Pond
  morsel: { name: 'Algae Morsel', size: 0.22, growth: 0.45, dna: 1, food: true, palette: C('#6fae4a', '#b9d96a', '#e6f2b0'), hint: {} },
  minnow: {
    name: 'Minnow', size: 0.36, growth: 0.8, dna: 2, palette: C('#9fbf62', '#6f8f4a', '#eef3e0'),
    hint: { elongation: 0.06, bulk: -0.04 },
  },
  snail: {
    name: 'Pond Snail', size: 0.34, growth: 0.7, dna: 2, slow: true, palette: C('#b5793a', '#e0b36a', '#a08a66'),
    hint: { bulk: 0.06, shellWeight: 0.05 },
  },
  frog: {
    name: 'Frog', size: 0.62, growth: 1.3, dna: 3, palette: C('#4caf50', '#2e7d32', '#d9efb0'),
    hint: { elongation: 0.05, bulk: -0.02, finSweep: 0.06 },
  },
  bottom_feeder: {
    name: 'Bottom Feeder', size: 0.8, growth: 1.6, dna: 3, palette: C('#8a6234', '#b98a4a', '#e2c48c'),
    hint: { bulk: 0.05, jawWidth: 0.06 },
  },
  turtle: {
    name: 'Painted Turtle', size: 0.98, growth: 2.0, dna: 4, palette: C('#3f7a3a', '#c9482f', '#d8c58a'),
    hint: { bulk: 0.1, shellWeight: 0.12 },
  },
  koi: {
    name: 'Koi', size: 1.2, growth: 2.4, dna: 5, palette: C('#f28c28', '#c8341f', '#fbf6ec'),
    hint: { elongation: 0.06, finSweep: 0.08 },
  },
  // Tier 2 Sunlit Reef
  plankton: { name: 'Plankton', size: 0.26, growth: 0.5, dna: 1, food: true, palette: C('#ffd27a', '#ff9f6e', '#fff1cf'), hint: {} },
  reef_minnow: {
    name: 'Reef Minnow', size: 0.55, growth: 0.9, dna: 2, palette: C('#3fb7c9', '#f4d35e', '#eafcff'),
    hint: { elongation: 0.05 },
  },
  clownfish: {
    name: 'Clownfish', size: 0.8, growth: 1.4, dna: 3, palette: C('#f27a1a', '#fff4e6', '#ffd2a6'),
    hint: { bulk: 0.04 },
  },
  reef_turtle: {
    name: 'Sea Turtle', size: 1.25, growth: 2.0, dna: 4, palette: C('#3f8f6a', '#d9b46a', '#efe2b8'),
    hint: { bulk: 0.1, shellWeight: 0.12 },
  },
  reef_shark: {
    name: 'Reef Shark', size: 1.75, growth: 3.0, dna: 6, palette: C('#6d7f8c', '#3d4c57', '#e8eef0'),
    hint: { elongation: 0.08, jawWidth: 0.06 },
  },
  // Tier 3 Surreal Ocean
  glow_mote: {
    name: 'Glow Mote', size: 0.3, growth: 0.55, dna: 1, food: true, palette: C('#7df9ff', '#c4b5fd', '#e8ffff'),
    hint: { lureGlow: 0.04 },
  },
  lantern_prey: {
    name: 'Lantern Swimmer', size: 0.85, growth: 1.1, dna: 3, palette: C('#2a7f9e', '#7df9ff', '#b8a6ff'),
    hint: { lureGlow: 0.08, elongation: 0.04 },
  },
  glow_jelly: {
    name: 'Glow Jelly', size: 1.25, growth: 1.6, dna: 4, slow: true, palette: C('#b07cff', '#ff8ad8', '#f3e8ff'),
    hint: { bulk: 0.08, lureGlow: 0.06 },
  },
  abyss_eel: {
    name: 'Abyss Eel', size: 1.9, growth: 2.4, dna: 5, palette: C('#3b2f6b', '#5ef2d0', '#8f7fd6'),
    hint: { elongation: 0.12 },
  },
  abyss_stalker: {
    name: 'Abyssal Stalker', size: 2.6, growth: 3.5, dna: 7, palette: C('#1d1a3a', '#ff5fa2', '#6a5acd'),
    hint: { jawWidth: 0.1, lureGlow: 0.06 },
  },
}

export const TIER_DEF: Record<TierId, TierDef> = {
  pond: {
    startSize: 0.48, ascendSize: 1.12,
    pop: { morsel: 26, minnow: 12, snail: 6, frog: 6, bottom_feeder: 3, turtle: 3, koi: 3 },
    cover: 'lily', coverCount: 9,
  },
  reef: {
    startSize: 0.95, ascendSize: 1.85,
    pop: { plankton: 26, reef_minnow: 12, clownfish: 7, reef_turtle: 4, reef_shark: 3 },
    cover: 'coral', coverCount: 8,
  },
  ocean: {
    startSize: 1.6, apexSize: 2.75,
    pop: { glow_mote: 26, lantern_prey: 12, glow_jelly: 6, abyss_eel: 3, abyss_stalker: 2 },
    cover: 'seafan', coverCount: 8,
  },
}
