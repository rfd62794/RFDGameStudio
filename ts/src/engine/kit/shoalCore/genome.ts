// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE GENOME (L0): the parametric morph genome (Jade Cocoon style continuous body plus painterly palette). Eating a prey type blends
// the palette and proportion hints of the player's TARGET genome toward that prey; choosing an evolution moves the target; the shown genome
// eases toward the target over ~0.8 s. Pure functions over a player object, no state of their own. No DOM, no three.js, no randomness.
import { SPECIES, TRAITS } from './data'
import type { GeneKey, Genome, PalKey, Player, Rgb, TraitId } from './types'

type Shaped = Pick<Player, 'genome' | 'target' | 'morphFlash'>

export function hex(h: string): Rgb {
  h = h.replace('#', '')
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
}
export const BASE_GENOME = (): Genome => ({
  elongation: 1, bulk: 1, finSweep: 0.1, shellWeight: 0, jawWidth: 0.1, lureGlow: 0,
  primary: hex('#4fb3a5'), accent: hex('#f2c14e'), belly: hex('#f6efd8'),
})
export const GENE_KEYS: GeneKey[] = ['elongation', 'bulk', 'finSweep', 'shellWeight', 'jawWidth', 'lureGlow']
export const PAL_KEYS: PalKey[] = ['primary', 'accent', 'belly']
export const GENE_RANGE: Record<GeneKey, [number, number]> = {
  elongation: [0.7, 1.6], bulk: [0.7, 1.7], finSweep: [0, 1], shellWeight: [0, 1], jawWidth: [0, 1], lureGlow: [0, 1],
}
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** eating `kind` pulls the player's target palette and proportions toward that prey */
export function blend(player: Shaped, kind: string): void {
  const S = SPECIES[kind], t = player.target
  const k = S.food ? 0.05 : 0.14
  for (const key of PAL_KEYS) for (let i = 0; i < 3; i++) t[key][i] = lerp(t[key][i], hex(S.palette[key])[i], k)
  for (const [key, v] of Object.entries(S.hint || {}) as [GeneKey, number][]) t[key] = clamp(t[key] + v * 0.6, GENE_RANGE[key][0], GENE_RANGE[key][1])
}
/** an evolution moves the player's target proportions */
export function applyTraitMorph(player: Shaped, id: TraitId): void {
  const t = player.target
  for (const [key, v] of Object.entries(TRAITS[id].morph) as [GeneKey, number][]) t[key] = clamp(t[key] + v, GENE_RANGE[key][0], GENE_RANGE[key][1])
}
/** the shown genome eases toward the target (~0.8 s to settle), and the morph flash fades */
export function ease(player: Shaped, dt: number): void {
  const p = player, rate = 1 - Math.exp(-dt / 0.24) // 95% at 0.72 s
  for (const key of GENE_KEYS) p.genome[key] = lerp(p.genome[key], p.target[key], rate)
  for (const key of PAL_KEYS) for (let i = 0; i < 3; i++) p.genome[key][i] = lerp(p.genome[key][i], p.target[key][i], rate)
  p.morphFlash = Math.max(0, p.morphFlash - dt / 0.8)
}
