// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import { add3, sub3, scale3, dot3, cross3, length3Sq, length3, dist3Sq, distance3, normalize3, limitVector3, lerp3 } from '../src/engine/shared/math3';
import { normalize, limitVector, lerp, distance } from '../src/engine/shared/math';

describe('shared math3 (vec3 helpers)', () => {
  it('add3 / sub3 / scale3', () => {
    expect(add3(1, 2, 3, 4, 5, 6)).toEqual([5, 7, 9]);
    expect(sub3(4, 5, 6, 1, 2, 3)).toEqual([3, 3, 3]);
    expect(scale3(1, -2, 3, 2)).toEqual([2, -4, 6]);
  });

  it('dot3 and orthogonality', () => {
    expect(dot3(1, 2, 3, 4, 5, 6)).toBe(32);
    expect(dot3(1, 0, 0, 0, 1, 0)).toBe(0);
  });

  it('cross3 follows the right-hand rule and is anti-commutative', () => {
    expect(cross3(1, 0, 0, 0, 1, 0)).toEqual([0, 0, 1]);
    expect(cross3(0, 1, 0, 0, 0, 1)).toEqual([1, 0, 0]);
    expect(cross3(0, 0, 1, 1, 0, 0)).toEqual([0, 1, 0]);
    expect(cross3(0, 1, 0, 1, 0, 0)).toEqual([0, 0, -1]);
    const [x, y, z] = cross3(1, 2, 3, 4, 5, 6);
    expect([x, y, z]).toEqual([-3, 6, -3]);
    expect(dot3(x, y, z, 1, 2, 3)).toBe(0);
    expect(dot3(x, y, z, 4, 5, 6)).toBe(0);
  });

  it('length3Sq / length3 / dist3Sq / distance3 (golden 2-3-6-7 and 1-2-2-3)', () => {
    expect(length3Sq(2, 3, 6)).toBe(49);
    expect(length3(2, 3, 6)).toBe(7);
    expect(length3(1, 2, 2)).toBe(3);
    expect(dist3Sq(1, 1, 1, 3, 4, 7)).toBe(49);
    expect(distance3(1, 1, 1, 3, 4, 7)).toBe(7);
    expect(distance3(5, 5, 5, 5, 5, 5)).toBe(0);
  });

  it('normalize3 is zero-safe and unit length', () => {
    expect(normalize3(0, 0, 0)).toEqual([0, 0, 0]);
    expect(normalize3(0, 0, 5)).toEqual([0, 0, 1]);
    const [x, y, z] = normalize3(2, 3, 6);
    expect(x).toBeCloseTo(2 / 7, 15);
    expect(y).toBeCloseTo(3 / 7, 15);
    expect(z).toBeCloseTo(6 / 7, 15);
    expect(length3(x, y, z)).toBeCloseTo(1, 15);
    expect(Object.is(normalize3(0, 0, 0)[0], 0)).toBe(true);
  });

  it('limitVector3 clamps length and leaves short vectors untouched', () => {
    expect(limitVector3(2, 3, 6, 7)).toEqual([2, 3, 6]);
    expect(limitVector3(2, 3, 6, 14)).toEqual([2, 3, 6]);
    const [x, y, z] = limitVector3(20, 30, 60, 7);
    expect(length3(x, y, z)).toBeCloseTo(7, 12);
    expect(x / z).toBeCloseTo(1 / 3, 12);
    expect(limitVector3(0, 0, 0, 5)).toEqual([0, 0, 0]);
  });

  it('lerp3 clamps t to [0, 1] like math.lerp', () => {
    expect(lerp3(0, 0, 0, 10, 20, 30, 0.5)).toEqual([5, 10, 15]);
    expect(lerp3(0, 0, 0, 10, 20, 30, 0)).toEqual([0, 0, 0]);
    expect(lerp3(0, 0, 0, 10, 20, 30, 1)).toEqual([10, 20, 30]);
    expect(lerp3(0, 0, 0, 10, 20, 30, 1.5)).toEqual([10, 20, 30]);
    expect(lerp3(0, 0, 0, 10, 20, 30, -2)).toEqual([0, 0, 0]);
  });

  it('with z = 0 agrees bit-for-bit with the 2D helpers (compat2d)', () => {
    for (const [x, y] of [[3, 4], [0.1, 0.7], [-5.5, 2.25], [1e-9, 3e-9], [1e6, -1e6]]) {
      const n2 = normalize(x, y), n3 = normalize3(x, y, 0);
      expect([n3[0], n3[1], n3[2]]).toEqual([n2[0], n2[1], 0]);
      const l2 = limitVector(x, y, 2), l3 = limitVector3(x, y, 0, 2);
      expect([l3[0], l3[1]]).toEqual(l2);
      expect(distance3(x, y, 0, 1, 1, 0)).toBe(distance(x, y, 1, 1));
      expect(lerp3(x, y, 0, 9, 9, 0, 0.3)[0]).toBe(lerp(x, 9, 0.3));
    }
  });

  it('is deterministic: a fixed fold is bit-repeatable', () => {
    const run = () => {
      let px = 0.1, py = 0.2, pz = 0.3, acc = 0;
      for (let i = 1; i <= 1000; i++) {
        const [nx, ny, nz] = normalize3(px + i, py - i * 0.5, pz + 1);
        const [cx, cy, cz] = cross3(nx, ny, nz, 0.3, 0.4, 0.5);
        [px, py, pz] = lerp3(px, py, pz, cx, cy, cz, 0.25);
        acc += dot3(px, py, pz, nx, ny, nz) + distance3(px, py, pz, nx, ny, nz);
      }
      return acc;
    };
    const a = run();
    expect(Object.is(a, run())).toBe(true);
    expect(Number.isFinite(a)).toBe(true);
  });
});
