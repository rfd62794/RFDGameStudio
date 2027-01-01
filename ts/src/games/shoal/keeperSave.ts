// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Keeper challenge best score, stored through the crossed savefile kit.

import { createRegistry, createStore, createLocalBackend, createMemoryBackend, clean } from '../../engine/kit/savefile/index.mjs';

export interface KeeperSave {
  bestScore: number;
  lastScore: number;
  runs: number;
}

const registry = createRegistry();
const game = registry.register({
  id: 'shoal_keeper',
  version: 1,
  defaults: () => ({ bestScore: 0, lastScore: 0, runs: 0 }),
  validate: (d: Record<string, unknown>) => ({
    bestScore: clean.number(d.bestScore, { min: 0, int: true }),
    lastScore: clean.number(d.lastScore, { min: 0, int: true }),
    runs: clean.number(d.runs, { min: 0, int: true }),
  }),
});

function backend() {
  try {
    if (typeof localStorage !== 'undefined') return createLocalBackend(() => localStorage);
  } catch {
    /* memory fallback */
  }
  return createMemoryBackend();
}

export function loadKeeperSave(): KeeperSave {
  const store = createStore({ backend: backend(), game });
  return store.load().data as KeeperSave;
}

export function saveKeeperResult(score: number): KeeperSave {
  const store = createStore({ backend: backend(), game });
  const prev = store.load().data as KeeperSave;
  const next = {
    bestScore: Math.max(prev.bestScore, score),
    lastScore: score,
    runs: prev.runs + 1,
  };
  store.save(next);
  return next;
}
