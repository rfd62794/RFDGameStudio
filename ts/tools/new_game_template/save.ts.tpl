// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * Best-score save. Uses the shared save helpers: a namespaced key
 * (rfd:__ID__:best:save) and a versioned envelope, so a later change to the
 * shape can add a migration instead of breaking players' saves.
 */
import { loadSave, writeSave } from '../../engine/shared/persistence';
import { saveKey } from '../../engine/shared/saveNamespace';

export const BEST_KEY = saveKey('__ID__', 'best');
const VERSION = 1;

export function loadBest(): number {
  const v = loadSave<number>(BEST_KEY, { version: VERSION });
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Saves the score if it beats the stored best. Returns the best after the call. */
export function recordScore(score: number): number {
  const best = loadBest();
  if (score > best) {
    writeSave(BEST_KEY, score, { version: VERSION });
    return score;
  }
  return best;
}
