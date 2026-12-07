// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/shake: impulse, per-frame and dt decay, offset, reduced motion.
import { describe, it, expect } from 'vitest';
import { impulse, tick, tickDt, offset, prefersReducedMotion, createShake } from '../src/ui/hud/shake';

describe('impulse', () => {
  it('keeps the larger of the current amount and the new strength', () => {
    expect(impulse(0, 10)).toBe(10);
    expect(impulse(18, 6)).toBe(18);
    expect(impulse(6, 18)).toBe(18);
    expect(impulse(4, 0)).toBe(4);
    expect(impulse(NaN, 8)).toBe(8);
  });
});

describe('tick (Coin Pusher * 0.88, floor 0.2)', () => {
  it('decays and floors out', () => {
    expect(tick(10)).toBeCloseTo(8.8);
    expect(tick(0.2)).toBe(0);
    expect(tick(0)).toBe(0);
  });
  it('snaps to 0 once the next value is below the floor (Coin Pusher feel)', () => {
    // 0.21 * 0.88 = 0.1848 < 0.2, so it stops dead instead of trailing off.
    expect(tick(0.21)).toBe(0);
    // Just above the floor after decay: 0.25 * 0.88 = 0.22 stays.
    expect(tick(0.25)).toBeCloseTo(0.22);
    // 0.22 * 0.88 = 0.1936 < 0.2: this is the last step before stillness.
    expect(tick(0.22)).toBe(0);
    // A custom floor and factor are honoured.
    expect(tick(1, 0.5, 0.4)).toBe(0.5);
    expect(tick(0.7, 0.5, 0.4)).toBe(0);
  });
});

describe('tickDt', () => {
  it('is unchanged at dt 0 and reaches 0 after a long step', () => {
    expect(tickDt(10, 0)).toBe(10);
    expect(tickDt(10, 4)).toBe(0);
  });
  it('also snaps to 0 below the floor', () => {
    // 0.21 * e^-0.8 ~ 0.094 < 0.2
    expect(tickDt(0.21, 0.1)).toBe(0);
    expect(tickDt(1, 0.1)).toBeCloseTo(Math.exp(-0.8));
  });
});

describe('offset', () => {
  it('is zero when there is no shake, and scales with a seeded rng', () => {
    expect(offset(0)).toEqual({ dx: 0, dy: 0 });
    const rng = () => 1; // 1 - 0.5 = 0.5
    expect(offset(10, rng)).toEqual({ dx: 5, dy: 5 });
  });
});

describe('prefersReducedMotion', () => {
  it('reads matchMedia and never throws', () => {
    expect(prefersReducedMotion(undefined)).toBe(false);
    expect(prefersReducedMotion({ matchMedia: () => ({ matches: true } as MediaQueryList) })).toBe(true);
    expect(prefersReducedMotion({ matchMedia: () => { throw new Error('no'); } })).toBe(false);
  });
});

describe('createShake', () => {
  it('adds, steps, and reports an offset', () => {
    const s = createShake();
    s.add(10);
    expect(s.amount()).toBe(10);
    expect(s.offset(() => 1)).toEqual({ dx: 5, dy: 5 });
    s.step();
    expect(s.amount()).toBeCloseTo(8.8);
    s.reset();
    expect(s.amount()).toBe(0);
  });
  it('does not move when reduced motion is on (phone / tablet / desktop)', () => {
    const s = createShake({ reducedMotion: true });
    s.add(18);
    expect(s.amount()).toBe(0);
    expect(s.offset(() => 1)).toEqual({ dx: 0, dy: 0 });
  });
});
