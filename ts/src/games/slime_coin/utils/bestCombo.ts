// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Best combo lives on the arcade shell savefile, under progress.bestCombo.

import { loadArcadeRecord, noteProgress, noteScore } from '../../../../../packages/arcade-shell/src/saves';

export const BEST_COMBO_KEY = 'bestCombo';

export function loadBestCombo(): number {
  try {
    const stored = loadArcadeRecord('slime_coin').progress[BEST_COMBO_KEY];
    return typeof stored === 'number' && Number.isFinite(stored) && stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
}

export function recordBestCombo(combo: number): number {
  try {
    return noteProgress('slime_coin', BEST_COMBO_KEY, combo).best;
  } catch {
    return loadBestCombo();
  }
}

export function recordShellScore(score: number): void {
  try {
    noteScore('slime_coin', score);
  } catch {
    /* the run still ends if the shell savefile is unavailable */
  }
}
