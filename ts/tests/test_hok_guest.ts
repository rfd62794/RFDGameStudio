// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  newGuestState, assign, collect, buyMultiplier, guestDuration, remainingSeconds, loadGuest, saveGuest,
  guestRequested, GUEST_STORAGE_KEY,
} from '../src/games/house_of_kings_collab/lib/guestKingdom';
import { TASK_TIERS, multiplierForLevel, costForLevel } from '../src/games/house_of_kings_collab/lib/kingdomRules';

describe('House of Kings guest kingdom', () => {
  it('runs the core loop with the published tier rules, 10x faster', () => {
    expect(guestDuration('quick')).toBe(9);
    let s = newGuestState();
    s = assign(s, 'quick', 0);
    expect(s.actionsRemaining).toBe(19);
    expect(() => assign(s, 'quick', 0)).toThrow(/already/);
    expect(remainingSeconds(s, 4000)).toBe(5);
    expect(() => collect(s, 4000)).toThrow(/5s remaining/);
    const r = collect(s, 9000);
    expect(r.gold).toBe(10);
    expect(r.contribution).toBe(5);
    expect(r.state.gold).toBe(50);
    expect(r.state.task).toBeNull();
  });

  it('buys the multiplier at the server cost and applies it to the next reward', () => {
    let s = { ...newGuestState(), gold: 50 };
    s = buyMultiplier(s);
    expect(s.gold).toBe(0);
    expect(s.multiplierLevel).toBe(1);
    expect(() => buyMultiplier(s)).toThrow(/Needs 57 gold/);
    s = assign(s, 'extended', 0);
    expect(collect(s, 48_000).gold).toBe(82); // floor(75 * 1.1)
  });

  it('persists to session storage and tolerates corrupt data', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveGuest(store, { ...newGuestState(), gold: 77 });
    expect(loadGuest(store).gold).toBe(77);
    m.set(GUEST_STORAGE_KEY, '{nope');
    expect(loadGuest(store).gold).toBe(newGuestState().gold);
    expect(loadGuest(null).gold).toBe(newGuestState().gold);
  });

  it('opens from ?guest=1 only', () => {
    expect(guestRequested('?guest=1')).toBe(true);
    expect(guestRequested('?guest=0')).toBe(false);
    expect(guestRequested('')).toBe(false);
  });

  it('keeps guest rules and UI free of Firebase and services/api imports', () => {
    const hokDir = resolve(__dirname, '../src/games/house_of_kings_collab');
    const guestModules = [
      readFileSync(resolve(hokDir, 'lib/kingdomRules.ts'), 'utf8'),
      readFileSync(resolve(hokDir, 'lib/guestKingdom.ts'), 'utf8'),
      readFileSync(resolve(hokDir, 'components/GuestKingdom.tsx'), 'utf8'),
    ];
    for (const src of guestModules) {
      expect(src).not.toMatch(/from\s+['"][^'"]*services\/api['"]/);
      expect(src).not.toMatch(/from\s+['"][^'"]*lib\/firebase['"]/);
      expect(src).not.toMatch(/from\s+['"]firebase\//);
    }
    const apiSrc = readFileSync(resolve(hokDir, 'services/api.ts'), 'utf8');
    expect(apiSrc).toMatch(/from\s+['"]\.\.\/lib\/kingdomRules['"]/);
    expect(TASK_TIERS.quick.baseGold).toBe(10);
    expect(multiplierForLevel(2)).toBeCloseTo(1.2);
    expect(costForLevel(0)).toBe(50);
  });
});
