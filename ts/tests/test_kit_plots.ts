// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { hexPlot, openGates, type Off } from '../src/engine/kit/plots';

// assertions need a distance; the five axial helpers stay private to plots.ts
const parity = (z: number) => ((z % 2) + 2) % 2
const dist = (a: Off, b: Off) => {
  const dq = (a.x - (a.z - parity(a.z)) / 2) - (b.x - (b.z - parity(b.z)) / 2)
  const dr = a.z - b.z
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}
const key = (t: Off) => `${t.x},${t.z}`
const setOf = (ts: Off[]) => new Set(ts.map(key))

describe('engine kit: plots', () => {
  it("counts: r = 2 is 19/12/7/6, r = 4 is 61/24/37/6, r = 0 is the one-tile lot", () => {
    const c = { x: 10, z: 10 }
    let p = hexPlot(c, 2)
    expect(p.kind).toBe("hex")
    expect(p.tiles().length).toBe(19)
    expect(p.boundary().length).toBe(12)
    expect(p.interior().length).toBe(7)
    expect(p.gates().length).toBe(6)
    p = hexPlot(c, 4)
    expect(p.tiles().length).toBe(61)
    expect(p.boundary().length).toBe(24)
    expect(p.interior().length).toBe(37)
    expect(p.gates().length).toBe(6)
    p = hexPlot(c, 0)
    expect(p.tiles()).toStrictEqual([c])
    expect(p.interior()).toStrictEqual([c])
    expect(p.boundary()).toStrictEqual([])
    expect(p.gates()).toStrictEqual([])
  })

  it("odd, negative and non-integer radii throw", () => {
    for (const r of [1, 3]) expect(() => hexPlot({ x: 0, z: 0 }, r), `odd r=${r}`).toThrow(RangeError)
    expect(() => hexPlot({ x: 0, z: 0 }, -2), "negative r").toThrow(RangeError)
    expect(() => hexPlot({ x: 0, z: 0 }, 2.5), "non-integer r").toThrow(RangeError)
  })

  it("every gate is a boundary tile at distance r, not a corner, r from the next gate", () => {
    const c = { x: 7, z: 9 }
    for (const r of [2, 4]) {
      const p = hexPlot(c, r), fence = p.boundary(), gates = p.gates()
      const fenceSet = setOf(fence)
      expect(new Set(gates.map(key)).size, "the 6 gates are distinct").toBe(6)
      for (let i = 0; i < 6; i++) {
        expect(fenceSet.has(key(gates[i])), `gate ${i} is in boundary()`).toBeTruthy()
        expect(gates[i], `gate ${i} is the centre tile of side ${i}`).toStrictEqual(fence[i * r + r / 2])
        expect(dist(gates[i], c), `gate ${i} at distance r`).toBe(r)
        const idx = fence.findIndex((t) => key(t) === key(gates[i]))
        expect(idx % r, `gate ${i} is not a corner`).not.toBe(0)
        expect(dist(gates[i], gates[(i + 1) % 6]), `gates ${i} and ${(i + 1) % 6} are r apart`).toBe(r)
      }
    }
  })

  it("interior() is spiral(centre, r - 1); tiles() = boundary + interior, no duplicates", () => {
    const c = { x: 3, z: -4 }
    for (const r of [2, 4]) {
      const p = hexPlot(c, r)
      const all = p.tiles(), fence = p.boundary(), inside = p.interior()
      expect(setOf(all).size, "tiles() has no duplicates").toBe(all.length)
      const inSet = setOf(inside), fenceSet = setOf(fence)
      expect(inside.length, "spiral(centre, r - 1) count").toBe(3 * (r - 1) * (r - 1) + 3 * (r - 1) + 1)
      for (const t of all) {
        const d = dist(t, c)
        expect(d <= r, "every tile within distance r").toBeTruthy()
        expect(inSet.has(key(t)), `interior = tiles inside r (${key(t)})`).toBe(d < r)
        expect(fenceSet.has(key(t)), `boundary = tiles at exactly r (${key(t)})`).toBe(d === r)
      }
      expect(all.length, "tiles = boundary + interior").toBe(fence.length + inside.length)
    }
  })

  it("golden fixture: hexPlot({x:0,z:0}, 2) in odd-r coordinates", () => {
    const p = hexPlot({ x: 0, z: 0 }, 2)
    expect(p.tiles()).toStrictEqual([
      { x: 0, z: 0 },
      { x: -1, z: 1 }, { x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: -1 }, { x: -1, z: 0 },
      { x: -1, z: 2 }, { x: 0, z: 2 }, { x: 1, z: 2 }, { x: 1, z: 1 }, { x: 2, z: 0 }, { x: 1, z: -1 },
      { x: 1, z: -2 }, { x: 0, z: -2 }, { x: -1, z: -2 }, { x: -2, z: -1 }, { x: -2, z: 0 }, { x: -2, z: 1 },
    ])
    expect(p.gates()).toStrictEqual([
      { x: 0, z: 2 }, { x: 1, z: 1 }, { x: 1, z: -1 }, { x: 0, z: -2 }, { x: -2, z: -1 }, { x: -2, z: 1 },
    ])
  })

  it("a centre on an even row and on an odd row gives the same counts, all tiles within r", () => {
    for (const c of [{ x: 5, z: 4 }, { x: 5, z: 5 }]) {
      const p = hexPlot(c, 4)
      expect(p.tiles().length).toBe(61)
      expect(p.boundary().length).toBe(24)
      expect(p.interior().length).toBe(37)
      expect(p.gates().length).toBe(6)
      for (const t of p.tiles()) expect(dist(t, c) <= 4, `tile ${key(t)} within 4 of ${key(c)}`).toBeTruthy()
      for (const g of p.gates()) expect(dist(g, c)).toBe(4)
    }
  })

  it("openGates: all six closed throws; five closed returns the one left", () => {
    const p = hexPlot({ x: 0, z: 0 }, 2)
    expect(() => openGates(p, [0, 1, 2, 3, 4, 5])).toThrow(RangeError)
    expect(openGates(p, [0, 1, 2, 3, 4])).toStrictEqual([p.gates()[5]])
    expect(openGates(p, []), "nothing closed: all six open").toStrictEqual(p.gates())
  })

  it("determinism: two calls return equal arrays", () => {
    const a = hexPlot({ x: 8, z: 11 }, 4), b = hexPlot({ x: 8, z: 11 }, 4)
    expect(a.tiles()).toStrictEqual(b.tiles())
    expect(a.boundary()).toStrictEqual(b.boundary())
    expect(a.gates()).toStrictEqual(b.gates())
    expect(a.interior()).toStrictEqual(b.interior())
  })
})
