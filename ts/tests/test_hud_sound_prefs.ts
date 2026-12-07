// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/soundPrefs: persist mute + volume, accept old boolean / on-off values, talk to an engine.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  sanitizeSoundPrefs, loadSoundPrefs, writeSoundPrefs, createSoundPrefs, soundPrefsKey,
} from '../src/ui/hud/soundPrefs';

beforeEach(() => localStorage.clear());

describe('sanitizeSoundPrefs', () => {
  it('reads the new shape, a raw boolean, and Ready Hands on/off', () => {
    expect(sanitizeSoundPrefs(null)).toEqual({ muted: false, volume: 1 });
    expect(sanitizeSoundPrefs(true)).toEqual({ muted: true, volume: 1 });
    expect(sanitizeSoundPrefs('off')).toEqual({ muted: true, volume: 1 });
    expect(sanitizeSoundPrefs('on')).toEqual({ muted: false, volume: 1 });
    expect(sanitizeSoundPrefs({ muted: true, volume: 0.4 })).toEqual({ muted: true, volume: 0.4 });
    expect(sanitizeSoundPrefs({ on: false, master: 0.5 })).toEqual({ muted: true, volume: 0.5 });
    expect(sanitizeSoundPrefs({ volume: 2 })).toEqual({ muted: false, volume: 1 });
  });
});

describe('createSoundPrefs', () => {
  it('persists a toggle and applies it to an engine', () => {
    const applied: { muted?: boolean; volume?: number } = {};
    const p = createSoundPrefs('k', {
      setMuted: (m) => { applied.muted = m; },
      setVolume: (v) => { applied.volume = v; },
    });
    expect(p.load()).toEqual({ muted: false, volume: 1 });
    expect(p.toggle()).toEqual({ muted: true, volume: 1 });
    expect(applied).toEqual({ muted: true, volume: 1 });
    expect(loadSoundPrefs('k').muted).toBe(true);
    expect(p.setMuted(false).muted).toBe(false);
    expect(p.setVolume(0.2).volume).toBe(0.2);
  });
  it('does not throw when storage is missing', () => {
    const orig = globalThis.localStorage;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).localStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() {}, clear() {} };
    const p = createSoundPrefs('k');
    expect(p.load()).toEqual({ muted: false, volume: 1 });
    expect(() => p.toggle()).not.toThrow();
    globalThis.localStorage = orig;
  });
  it('uses the namespaced prefs key', () => {
    expect(soundPrefsKey('slime_coin')).toBe('rfd:slime_coin:prefs:save');
  });
  it('writeSoundPrefs merges', () => {
    writeSoundPrefs('k', { muted: true });
    expect(writeSoundPrefs('k', { volume: 0.3 })).toEqual({ muted: true, volume: 0.3 });
  });
});
