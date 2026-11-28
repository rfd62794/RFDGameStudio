// Pure hex Plot geometry behind the PlotShape interface.
// Ported from the author's own private project.
// This file carries its own copy of the five axial helpers it needs:
// odd-r offset { x, z }, pointy-top. Everything above the Plot works on tile
// sets, never on hex specifics: this file is the only place hex maths lives
// for Plots.

export type Off = { x: number; z: number } // game tile, odd-r offset

type Axial = { q: number; r: number }

const parity = (z: number) => ((z % 2) + 2) % 2 // odd-r row parity, negative-safe
const toAxial = (t: Off): Axial => ({ q: t.x - (t.z - parity(t.z)) / 2, r: t.z })
const fromAxial = (a: Axial): Off => ({ x: a.q + (a.r - parity(a.r)) / 2, z: a.r })

// six axial directions, fixed order, E first
const DIRS: readonly Axial[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
]

const ring = (c: Off, k: number): Off[] => {
  if (k === 0) return [{ ...c }]
  const a = toAxial(c)
  let cur = { q: a.q + k * DIRS[4].q, r: a.r + k * DIRS[4].r }
  const out: Off[] = []
  for (let side = 0; side < 6; side++)
    for (let j = 0; j < k; j++) {
      out.push(fromAxial(cur))
      cur = { q: cur.q + DIRS[side].q, r: cur.r + DIRS[side].r }
    }
  return out
}

const spiral = (c: Off, r: number): Off[] => {
  const out: Off[] = [{ ...c }]
  for (let k = 1; k <= r; k++) out.push(...ring(c, k))
  return out
}

export interface PlotShape {
  readonly kind: string // "hex" for the only implementation now
  tiles(): Off[] // every tile of the Plot, deterministic order
  boundary(): Off[] // the fence ring
  gates(): Off[] // the Gate tiles, a subset of boundary(), in side order 0..5
  interior(): Off[] // tiles() minus boundary()
}

// r must be an even integer >= 0 (a side has a single centre tile only when r
// is even). r = 0 is the degenerate one-tile Plot: an unfenced house lot.
export function hexPlot(centre: Off, r: number): PlotShape {
  if (!Number.isInteger(r) || r < 0 || r % 2 !== 0)
    throw new RangeError(`hexPlot: radius must be an even integer >= 0, got ${r}`)
  const all = r === 0 ? [{ ...centre }] : spiral(centre, r)
  const fence = r === 0 ? [] : ring(centre, r)
  const gateTiles = r === 0 ? [] : [0, 1, 2, 3, 4, 5].map((i) => fence[i * r + r / 2])
  const inside = r === 0 ? [{ ...centre }] : spiral(centre, r - 1)
  const copy = (ts: Off[]) => ts.map((t) => ({ ...t }))
  return {
    kind: "hex",
    tiles: () => copy(all),
    boundary: () => copy(fence),
    gates: () => copy(gateTiles),
    interior: () => copy(inside),
  }
}

// Gates minus the closed side indexes; closing a gate turns it into plain
// fence. Throws if none would stay open: at least one gate must stay open.
export function openGates(shape: PlotShape, closed: readonly number[]): Off[] {
  const open = shape.gates().filter((_, i) => !closed.includes(i))
  if (open.length === 0) throw new RangeError("openGates: at least one gate must stay open")
  return open
}
