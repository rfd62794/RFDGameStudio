// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// SHOAL CORE WORLD (L2): the opt-in world option: per-tier world size, per-species depth bands and area zones. Pure data and maths.
// STARTING VALUES chosen by the controller on 2026-12-19 from the owner's request ("scale the levels up slightly, and force certain
// predators, prey, or species, to stay within certain depth bands as well as area types"). Untested in play. With no `world` option
// the core keeps the one WORLD cylinder and free placement.
import type { Cover, Ground, GroundKind, LayoutTuning, Sanctuary, TierId, WorldDims, WorldTuning, Zone } from './types'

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

// ---- survival layout: sanctuaries, feeding grounds and hunter dens (opt-in, WorldTuning.layout) ----------------------------------------
export interface Layout { sanctuaries: Sanctuary[]; grounds: Ground[] }

/** a point in a disc, area-uniform (two draws: angle first, then radius) */
function inDisc(R: () => number, cx: number, cz: number, r: number): [number, number] {
  const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r
  return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]
}
const keepIn = (x: number, z: number, lim: number): [number, number] => { const d = Math.hypot(x, z); return d > lim ? [x * lim / d, z * lim / d] : [x, z] }

/**
 * Build one level's layout. Draw order is fixed (all draws come from the game's own seeded R, only on the opt-in path): the sanctuary ring
 * (start angle, then per sanctuary radius jitter, angle jitter, size), the dens (per den: angle jitter, distance, size, then retries), a rich
 * food ground beside each den, then the meadows beside sanctuaries. Sanctuary 0 is always on the player start (0, 0).
 */
export function makeLayout(t: LayoutTuning, w: WorldDims, R: () => number): Layout {
  const lim = (r: number) => w.r - r - 3
  const sanctuaries: Sanctuary[] = [{ id: 0, x: 0, z: 0, r: t.sanctuaries.r[0] + (t.sanctuaries.r[1] - t.sanctuaries.r[0]) * R() }]
  const n = t.sanctuaries.count, off = R() * Math.PI * 2
  for (let i = 1; i < n; i++) {
    const a = off + ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2 + (R() - 0.5) * 0.4
    const d = w.r * t.sanctuaries.ring * (0.92 + 0.16 * R()), r = t.sanctuaries.r[0] + (t.sanctuaries.r[1] - t.sanctuaries.r[0]) * R()
    const [x, z] = keepIn(Math.cos(a) * d, Math.sin(a) * d, lim(r))
    sanctuaries.push({ id: i, x, z, r })
  }
  const grounds: Ground[] = []
  const farFromSanc = (x: number, z: number, r: number, gap: number) => sanctuaries.every((s) => Math.hypot(x - s.x, z - s.z) >= s.r + r + gap)
  const farFromGround = (x: number, z: number, r: number, gap: number, kinds?: GroundKind[]) =>
    grounds.every((g) => (kinds && !kinds.includes(g.kind)) || Math.hypot(x - g.x, z - g.z) >= g.r + r + gap)
  const dn = t.dens_n, doff = R() * Math.PI * 2
  for (let i = 0; i < dn; i++) {
    const r = t.denR[0] + (t.denR[1] - t.denR[0]) * R()
    let x = 0, z = 0
    for (let tries = 0; tries < 60; tries++) {
      const a = doff + (i / dn) * Math.PI * 2 + (R() - 0.5) * (0.5 + tries * 0.05), d = w.r * (0.45 + 0.35 * R());
      [x, z] = keepIn(Math.cos(a) * d, Math.sin(a) * d, lim(r))
      if (farFromSanc(x, z, r, 16) && farFromGround(x, z, r, 10)) break
    }
    grounds.push({ id: grounds.length, kind: 'den', x, z, r })
    // rich food beside the den: it sits inside the den's patrol area, so the best food is in hunter sight
    const rr = t.richR[0] + (t.richR[1] - t.richR[0]) * R()
    let fx = x, fz = z, a2 = R() * Math.PI * 2
    for (let tries = 0; tries < 40; tries++) {
      const d = r * 0.5 + rr * 0.2;
      [fx, fz] = keepIn(x + Math.cos(a2) * d, z + Math.sin(a2) * d, lim(rr))
      if (farFromSanc(fx, fz, rr, 10)) break
      a2 += 0.7
    }
    grounds.push({ id: grounds.length, kind: 'rich', x: fx, z: fz, r: rr })
  }
  for (let i = 0; i < t.meadows; i++) {
    const s = sanctuaries[i % sanctuaries.length], r = t.meadowR[0] + (t.meadowR[1] - t.meadowR[0]) * R()
    let x = s.x, z = s.z, a = R() * Math.PI * 2
    for (let tries = 0; tries < 40; tries++) {
      const d = s.r + r + 10 + 12 * R();
      [x, z] = keepIn(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, lim(r))
      if (farFromSanc(x, z, r, 6) && farFromGround(x, z, r, 4)) break
      a += 0.9
    }
    grounds.push({ id: grounds.length, kind: 'meadow', x, z, r })
  }
  return { sanctuaries, grounds }
}

export type Role = 'food' | 'den' | 'prey'
export interface Spot { x: number; z: number; home?: number }

/**
 * Where a creature of this role goes. Food: foodShare in a ground (rich food weighs 3x per area (a meadow 0.35x), rich prey 2x, so the best food is beside the hunters),
 * else scattered. Dens: 90% inside a den. Prey: preyShare in a meadow or rich ground. Scattered spots avoid the sanctuaries.
 * Draws: one share draw, then ground pick, then angle and radius.
 */
export function pickSpot(role: Role, t: LayoutTuning, lay: Layout, w: WorldDims, R: () => number, taken?: { x: number; z: number }[]): Spot {
  const share = role === 'food' ? t.foodShare : role === 'den' ? 0.9 : t.preyShare
  const pool = lay.grounds.filter((g) => (role === 'den' ? g.kind === 'den' : g.kind !== 'den'))
  if (pool.length && R() < share) {
    const wt = (g: Ground) => g.r * g.r * (g.kind === 'rich' ? (role === 'food' ? 3 : 2) : role === 'food' ? 0.35 : 1)
    let u = R() * pool.reduce((s, g) => s + wt(g), 0), g = pool[pool.length - 1]
    for (const q of pool) { u -= wt(q); if (u <= 0) { g = q; break } }
    const [x, z] = inDisc(R, g.x, g.z, g.r * 0.95)
    return { x, z, home: g.id }
  }
  const scatter = (): Spot => {
    for (let i = 0; i < 12; i++) {
      const [x, z] = inDisc(R, 0, 0, w.r - 3)
      if (lay.sanctuaries.every((s) => Math.hypot(x - s.x, z - s.z) > s.r + 1.5)) return { x, z }
    }
    const [x, z] = inDisc(R, 0, 0, w.r - 3)
    return { x, z }
  }
  if (taken && t.spread && t.spread > 1) { // spread: the best of `spread` candidates, the one farthest (top view) from the food already placed
    let best = scatter(), bd = -1
    for (let k = 0; k < t.spread; k++) {
      const c = k === 0 ? best : scatter(); let d = Infinity
      for (const o of taken) { const q = (c.x - o.x) ** 2 + (c.z - o.z) ** 2; if (q < d) d = q }
      if (d > bd) { bd = d; best = c }
    }
    return best
  }
  return scatter()
}

/** push a point out of every sanctuary (radially, to its edge plus margin); returns the outward direction when it moved */
export function pushOutOfSanctuaries(x: number, z: number, sanc: Sanctuary[], margin: number): { x: number; z: number; nx: number; nz: number } | undefined {
  for (const s of sanc) {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz)
    if (d < s.r + margin) {
      const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0
      return { x: s.x + nx * (s.r + margin), z: s.z + nz * (s.r + margin), nx, nz }
    }
  }
  return undefined
}
