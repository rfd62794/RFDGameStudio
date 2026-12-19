// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE WORLD (L2): the opt-in world option: per-tier world size, per-species depth bands and area zones. Pure data and maths.
// STARTING VALUES chosen by the controller on 2026-12-19 from the owner's request ("scale the levels up slightly, and force certain
// predators, prey, or species, to stay within certain depth bands as well as area types"). Untested in play. With no `world` option
// the core keeps the one WORLD cylinder and free placement.
import type { Cover, TierId, WorldDims, WorldTuning, Zone } from './types'

/** pond 38/15, reef 42/18, ocean 46/22 (radius / surface height; the floor stays 0.6) */
export const WORLD_SIZES: Record<TierId, WorldDims> = {
  pond: { r: 38, floor: 0.6, top: 15 }, reef: { r: 42, floor: 0.6, top: 18 }, ocean: { r: 46, floor: 0.6, top: 22 },
}

export const WORLD_BANDS: WorldTuning = {
  size: WORLD_SIZES,
  bands: {
    morsel: [0.75, 1], minnow: [0.45, 0.95], frog: [0.7, 1], koi: [0.4, 0.85], turtle: [0.25, 0.8], snail: [0, 0.12], bottom_feeder: [0, 0.25],
    plankton: [0.5, 1], reef_minnow: [0.35, 0.9], clownfish: [0.05, 0.4], reef_turtle: [0.3, 0.85], reef_shark: [0.45, 0.95],
    glow_mote: [0.2, 0.9], lantern_prey: [0.3, 0.8], glow_jelly: [0.5, 1], abyss_eel: [0, 0.3], abyss_stalker: [0, 0.45],
  },
  zones: {
    frog: ['shallows', 'cover'], snail: ['shallows', 'cover'], clownfish: ['shallows', 'cover'],
    koi: ['open'], reef_shark: ['open'], abyss_stalker: ['open'],
    bottom_feeder: ['heart', 'open'], abyss_eel: ['heart', 'open'],
  },
}

/** fractions of the radius: shallows = outer 30%, heart = inner 25%, open = the middle */
export function zoneRadii(z: Exclude<Zone, 'cover'>, R: number): [number, number] {
  return z === 'shallows' ? [0.7 * R, R - 3] : z === 'heart' ? [0, 0.25 * R] : [0.25 * R, 0.7 * R]
}

export function inZone(z: Zone, x: number, zc: number, R: number, covers: Cover[], eps = 0): boolean {
  if (z === 'cover') return covers.some((cv) => Math.hypot(x - cv.x, zc - cv.z) <= cv.r + eps)
  const r = Math.hypot(x, zc), [lo, hi] = zoneRadii(z, R)
  return r >= lo - eps && (z === 'shallows' || r <= hi + eps)
}

/** band edges as heights, or undefined when the species has none */
export function bandY(t: WorldTuning | undefined, kind: string, w: WorldDims): [number, number] | undefined {
  const b = t?.bands?.[kind]; if (!b) return undefined
  const H = w.top - w.floor
  return [w.floor + b[0] * H, w.floor + b[1] * H]
}
