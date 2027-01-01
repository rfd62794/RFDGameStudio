// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import {
  createRegistry,
  createStore,
  createLocalBackend,
  createMemoryBackend,
  clean,
} from "../vendor/elderichor/savefile/src/index.mjs";
import type { ArcadePrefs, ArcadeProgress } from "./types";

const registry = createRegistry();
const games = new Map<string, ReturnType<typeof registry.register>>();
const runs = new Map<string, ReturnType<typeof registry.register>>();

function backend() {
  try {
    if (typeof localStorage !== "undefined") return createLocalBackend(() => localStorage);
  } catch {
    /* storage blocked */
  }
  return createMemoryBackend();
}

function gameHandle(gameId: string) {
  const id = gameId.replace(/-/g, "_");
  const existing = games.get(id);
  if (existing) return existing;
  const handle = registry.register({
    id,
    version: 1,
    defaults: () => ({
      plays: 0,
      bestScore: 0,
      unlocks: [] as string[],
      progress: {} as Record<string, number>,
      volume: 0.8,
      scanlines: true,
      pauseKey: "Escape",
      confirmKey: "Enter",
    }),
    validate: (d: Record<string, unknown>) => ({
      plays: clean.number(d.plays, { min: 0, int: true }) ?? 0,
      bestScore: clean.number(d.bestScore, { min: 0, int: true }) ?? 0,
      unlocks: Array.isArray(d.unlocks) ? d.unlocks.filter((x) => typeof x === "string") : [],
      progress: d.progress && typeof d.progress === "object" ? (d.progress as Record<string, number>) : {},
      volume: clean.number(d.volume, { min: 0, max: 1 }) ?? 0.8,
      scanlines: d.scanlines !== false,
      pauseKey: typeof d.pauseKey === "string" && d.pauseKey ? d.pauseKey : "Escape",
      confirmKey: typeof d.confirmKey === "string" && d.confirmKey ? d.confirmKey : "Enter",
    }),
  });
  games.set(id, handle);
  return handle;
}

function storeFor(gameId: string) {
  return createStore({ backend: backend(), game: gameHandle(gameId) });
}

export function loadArcadeRecord(gameId: string): ArcadeProgress & ArcadePrefs {
  const { data } = storeFor(gameId).load();
  return data as ArcadeProgress & ArcadePrefs;
}

export function saveArcadeRecord(gameId: string, patch: Partial<ArcadeProgress & ArcadePrefs>) {
  const store = storeFor(gameId);
  const current = store.load().data as ArcadeProgress & ArcadePrefs;
  return store.save({ ...current, ...patch });
}

export function notePlay(gameId: string) {
  const current = loadArcadeRecord(gameId);
  const unlocks = current.unlocks.includes("first_play") ? current.unlocks : [...current.unlocks, "first_play"];
  return saveArcadeRecord(gameId, { plays: current.plays + 1, unlocks });
}

export function noteScore(gameId: string, score: number) {
  const current = loadArcadeRecord(gameId);
  if (score <= current.bestScore) return { ok: true, saved: true };
  const unlocks = current.unlocks.includes("first_score") ? current.unlocks : [...current.unlocks, "first_score"];
  return saveArcadeRecord(gameId, { bestScore: Math.floor(score), unlocks });
}

/** Raise one named progress value, such as a best combo, and keep the rest of the record. */
export function noteProgress(gameId: string, key: string, value: number) {
  const current = loadArcadeRecord(gameId);
  const next = Math.floor(value);
  const previous = current.progress[key];
  if (!Number.isFinite(next) || (typeof previous === 'number' && next <= previous)) {
    return { ok: true, saved: true, best: typeof previous === 'number' ? previous : 0 };
  }
  saveArcadeRecord(gameId, { progress: { ...current.progress, [key]: next } });
  return { ok: true, saved: true, best: next };
}

function runHandle(gameId: string) {
  const id = `${gameId.replace(/-/g, "_")}_run`;
  const existing = runs.get(id);
  if (existing) return existing;
  const handle = registry.register({
    id,
    version: 1,
    defaults: () => ({ present: false, snapshot: {} as Record<string, unknown> }),
    validate: (d: Record<string, unknown>) => ({
      present: d.present === true,
      snapshot: d.snapshot && typeof d.snapshot === "object" && !Array.isArray(d.snapshot)
        ? (d.snapshot as Record<string, unknown>)
        : {},
    }),
  });
  runs.set(id, handle);
  return handle;
}

function runStore(gameId: string) {
  return createStore({ backend: backend(), game: runHandle(gameId) });
}

export function loadArcadeRun(gameId: string): Record<string, unknown> | null {
  const { data } = runStore(gameId).load();
  const record = data as { present?: boolean; snapshot?: Record<string, unknown> };
  if (!record.present || !record.snapshot) return null;
  return record.snapshot;
}

export function saveArcadeRun(gameId: string, snapshot: Record<string, unknown>) {
  return runStore(gameId).save({ present: true, snapshot });
}

export function clearArcadeRun(gameId: string) {
  return runStore(gameId).save({ present: false, snapshot: {} });
}
