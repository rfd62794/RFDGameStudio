// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/bestRecord: one-number best score, lower-is-better, the rounds record, corrupt storage, no storage.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createBestScore, createBestRecord, createRoundsRecord } from '../src/ui/hud/bestRecord';
import { saveKey } from '../src/engine/shared/saveNamespace';

beforeEach(() => localStorage.clear());

describe('createBestScore', () => {
  it('starts at 0 and keeps only improvements', () => {
    const b = createBestScore(saveKey('demo', 'best'));
    expect(b.load()).toBe(0);
    expect(b.record(40)).toEqual({ best: 40, isNew: true });
    expect(b.record(25)).toEqual({ best: 40, isNew: false });
    expect(b.record(40)).toEqual({ best: 40, isNew: false });
    expect(b.record(41)).toEqual({ best: 41, isNew: true });
    expect(createBestScore(saveKey('demo', 'best')).load()).toBe(41);
  });
  it('lowerIsBetter keeps the smallest positive number', () => {
    const b = createBestScore('t', { lowerIsBetter: true });
    expect(b.record(90)).toEqual({ best: 90, isNew: true });
    expect(b.record(120)).toEqual({ best: 90, isNew: false });
    expect(b.record(61)).toEqual({ best: 61, isNew: true });
  });
  it('ignores NaN, zero, negatives and a corrupt stored value', () => {
    const b = createBestScore('k');
    localStorage.setItem('k', '"not a number"');
    expect(b.load()).toBe(0);
    expect(b.record(NaN)).toEqual({ best: 0, isNew: false });
    expect(b.record(-3)).toEqual({ best: 0, isNew: false });
    localStorage.setItem('k', '{broken');
    expect(b.load()).toBe(0);
    expect(b.record(5).isNew).toBe(true);
  });
  it('does not throw when storage is unavailable (sandboxed page)', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    const b = createBestScore('k');
    expect(b.load()).toBe(0);
    expect(() => b.record(9)).not.toThrow();
    spy.mockRestore();
    set.mockRestore();
  });
});

describe('createBestRecord', () => {
  it('sanitizes what storage returns and resets', () => {
    const r = createBestRecord<{ wave: number }>({
      key: 'w',
      empty: () => ({ wave: 0 }),
      sanitize: (raw) => ({ wave: Number.isInteger((raw as { wave?: unknown })?.wave) ? (raw as { wave: number }).wave : 0 }),
      merge: (prev, run) => ({ isNew: (run as number) > prev.wave, next: { wave: Math.max(prev.wave, run as number) } }),
    });
    localStorage.setItem('w', JSON.stringify({ wave: 'x' }));
    expect(r.load()).toEqual({ wave: 0 });
    expect(r.record(7)).toEqual({ best: { wave: 7 }, isNew: true });
    expect(r.record(3).isNew).toBe(false);
    r.reset();
    expect(r.load()).toEqual({ wave: 0 });
  });
});

describe('createRoundsRecord (the Ready Hands shape)', () => {
  it('counts runs and wins, caps held at the total, and flags a new best', () => {
    const r = createRoundsRecord('rh', 7);
    expect(r.record({ held: 3, won: false })).toMatchObject({ isNew: true, best: { held: 3, wins: 0, runs: 1 } });
    expect(r.record({ held: 2, won: false })).toMatchObject({ isNew: false, best: { held: 3, runs: 2 } });
    expect(r.record({ held: 99, won: true })).toMatchObject({ isNew: true, best: { held: 7, wins: 1, runs: 3 } });
  });
  it('repairs a hand-edited record', () => {
    localStorage.setItem('rh', JSON.stringify({ held: 500, wins: -1, runs: 'a' }));
    expect(createRoundsRecord('rh', 7).load()).toEqual({ held: 7, wins: 0, runs: 0 });
  });
});
