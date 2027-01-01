// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Ledger day-end autosave and best result, both on the arcade shell savefile.

import {
  clearArcadeRun,
  loadArcadeRecord,
  loadArcadeRun,
  noteScore,
  saveArcadeRecord,
  saveArcadeRun,
} from '@arcade-shell/saves';
import type { Category, GameLog, Good, Lot, MarketState, ShopTier } from './types';

export const BEST_RESULT_KEY = 'bestResult';

export type LedgerRunSave = {
  day: number;
  timeOfDay: number;
  isDayActive: boolean;
  capital: number;
  debt: number;
  graceDaysRemaining: number;
  shopTier: ShopTier;
  inventory: Good[];
  lots: Lot[];
  market: Record<Category, MarketState>;
  history: GameLog[];
  runStatus: 'playing' | 'won' | 'lost';
  defeatReason: 'bankrupt' | 'unpaid';
  repaidToday: number;
  isLockedOut: boolean;
  salesToday: number;
  purchasesToday: number;
  upgradesSpentToday: number;
  showDayEndSummary: boolean;
  spawnedMidday1: boolean;
  spawnedMidday2: boolean;
  activeNews: { message: string; category: Category | null; trend: 'boom' | 'bust' | null } | null;
  dailyReport: {
    day: number;
    sales: number;
    purchases: number;
    interestAccrued: number;
    interestPaid: number;
    upgradesSpent: number;
  } | null;
};

export function ledgerResult(capital: number, debt: number): number {
  return Math.round(capital - debt);
}

export function loadBestResult(): number | null {
  try {
    const stored = loadArcadeRecord('ledger').progress[BEST_RESULT_KEY];
    return typeof stored === 'number' && Number.isFinite(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function recordBestResult(capital: number, debt: number): number | null {
  const result = ledgerResult(capital, debt);
  try {
    const previous = loadBestResult();
    if (previous === null || result > previous) {
      const current = loadArcadeRecord('ledger');
      saveArcadeRecord('ledger', { progress: { ...current.progress, [BEST_RESULT_KEY]: result } });
    }
    noteScore('ledger', Math.max(0, result));
    return loadBestResult();
  } catch {
    return loadBestResult();
  }
}

export function loadLedgerRun(): LedgerRunSave | null {
  try {
    const snapshot = loadArcadeRun('ledger');
    if (!snapshot || snapshot.runStatus !== 'playing' || typeof snapshot.day !== 'number') return null;
    return snapshot as unknown as LedgerRunSave;
  } catch {
    return null;
  }
}

export function saveLedgerRun(snapshot: LedgerRunSave): void {
  try {
    saveArcadeRun('ledger', snapshot as unknown as Record<string, unknown>);
  } catch {
    /* the day still ends if the shell savefile is unavailable */
  }
}

export function clearLedgerRun(): void {
  try {
    clearArcadeRun('ledger');
  } catch {
    /* restart still works without the shell savefile */
  }
}
