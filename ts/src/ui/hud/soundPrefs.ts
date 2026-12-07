// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Persisted mute (and later volume) for a game. Generalized from:
//   - rfd62794/RFDGameStudio ts/src/games/dissonance/utils/soundPrefs.ts (@d733ab45)
//   - rfd62794/elderichor games/ready-hands/src/sound.js setMuted / storage (@595e3ca, PR #367)
//   - rfd62794/elderichor agents/lib/sound.js configure + bcl-sound (main @f0efa80)
// All MIT, same author. Does not open an AudioContext — call SfxEngine.setMuted / unlock
// separately (ts/src/engine/shared/sfx). See docs/design/studio-component-harvest.md (H6).

import { loadSave, writeSave } from '../../engine/shared/persistence';
import { saveKey } from '../../engine/shared/saveNamespace';

export interface SoundPrefs {
  muted: boolean;
  /** Master volume 0..1; default 1. */
  volume: number;
}

const DEFAULTS: SoundPrefs = { muted: false, volume: 1 };

function clampVol(v: unknown, fallback = 1): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

/** Accept the new { muted, volume } shape, a raw boolean (Dissonance), or "on"/"off" (Ready Hands). */
export function sanitizeSoundPrefs(raw: unknown): SoundPrefs {
  if (raw === true || raw === 'off') return { muted: true, volume: 1 };
  if (raw === false || raw === 'on' || raw == null) return { ...DEFAULTS };
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    return { muted: o.muted === true || o.on === false, volume: clampVol(o.volume ?? o.master, 1) };
  }
  return { ...DEFAULTS };
}

export function loadSoundPrefs(key: string): SoundPrefs {
  return sanitizeSoundPrefs(loadSave<unknown>(key));
}

export function writeSoundPrefs(key: string, prefs: Partial<SoundPrefs>): SoundPrefs {
  const next = { ...loadSoundPrefs(key), ...prefs };
  next.muted = !!next.muted;
  next.volume = clampVol(next.volume, 1);
  writeSave(key, next);
  return next;
}

/** Canonical key for new games: rfd:<gameId>:prefs:save. */
export function soundPrefsKey(gameId: string): string {
  return saveKey(gameId, 'prefs');
}

/** A tiny handle a header toggle can hold. Optional `engine` is any SfxEngine-like object. */
export function createSoundPrefs(
  key: string,
  engine?: { setMuted?(m: boolean): void; setVolume?(v: number): void },
) {
  const apply = (p: SoundPrefs) => {
    engine?.setMuted?.(p.muted);
    engine?.setVolume?.(p.volume);
    return p;
  };
  apply(loadSoundPrefs(key));
  return {
    load: () => loadSoundPrefs(key),
    setMuted(muted: boolean) {
      return apply(writeSoundPrefs(key, { muted: !!muted }));
    },
    toggle() {
      const p = loadSoundPrefs(key);
      return apply(writeSoundPrefs(key, { muted: !p.muted }));
    },
    setVolume(volume: number) {
      return apply(writeSoundPrefs(key, { volume }));
    },
  };
}
