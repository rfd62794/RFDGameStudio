// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Best-run / best-score record store. Generalised from three hand-rolled copies:
//   - elderichor games/ready-hands/src/best.js        (@595e3ca, PR #367; MIT, same author)
//   - ts/src/games/slime_coin/utils/bestScore.ts       (RFDGameStudio @d733ab45)
//   - ts/src/games/chimera_wilds record                (RFDGameStudio @d733ab45)
// See docs/design/studio-component-harvest.md. Storage goes through the shared engine/shared/persistence helpers,
// so a sandboxed page with no localStorage (iframe, playground) just does not keep the record: nothing throws.
import { loadSave, writeSave } from '../../engine/shared/persistence';

export interface BestRecordOptions<T> {
  /** localStorage key; use saveKey(gameId, 'best') for new games (rfd:<id>:best:save) */
  key: string;
  /** a record with nothing in it yet */
  empty: () => T;
  /** repair whatever came out of storage (missing, corrupt, hand-edited) into a valid T */
  sanitize: (raw: unknown) => T;
  /** fold a finished run into the record; `isNew` says whether the headline number improved */
  merge: (prev: T, run: unknown) => { next: T; isNew: boolean };
}

export interface BestRecord<T> {
  load: () => T;
  /** note a finished run; returns the record after the run plus whether it set a new best */
  record: (run: unknown) => { best: T; isNew: boolean };
  reset: () => void;
}

/** A best record of any shape. Reads never throw; a bad stored value becomes `sanitize(raw)`. */
export function createBestRecord<T>(o: BestRecordOptions<T>): BestRecord<T> {
  const load = (): T => {
    const raw = loadSave<unknown>(o.key);
    return raw === null ? o.empty() : o.sanitize(raw);
  };
  return {
    load,
    record(run) {
      const { next, isNew } = o.merge(load(), run);
      writeSave(o.key, next);
      return { best: next, isNew };
    },
    reset() {
      writeSave(o.key, o.empty());
    },
  };
}

export interface BestScore {
  load: () => number;
  /** persists only when the score beats the stored best (or, with lowerIsBetter, undercuts it) */
  record: (score: number) => { best: number; isNew: boolean };
}

/**
 * The common case: one number. `lowerIsBetter` is for times and move counts. A stored value that is not a finite
 * number > 0 counts as "no best yet".
 */
export function createBestScore(key: string, opts: { lowerIsBetter?: boolean } = {}): BestScore {
  const lower = !!opts.lowerIsBetter;
  const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const load = () => {
    const raw = loadSave<unknown>(key);
    return valid(raw) ? raw : 0;
  };
  return {
    load,
    record(score) {
      const prev = load();
      if (!valid(score)) return { best: prev, isNew: false };
      const better = prev === 0 || (lower ? score < prev : score > prev);
      if (!better) return { best: prev, isNew: false };
      writeSave(key, score);
      return { best: score, isNew: true };
    },
  };
}

/**
 * The Ready Hands shape: nights held (capped at `total`), wins and runs, every counter an integer in 0..9999.
 * Kept as a ready-made `createBestRecord` for "survive N rounds" demos.
 */
export interface RoundsRecord {
  held: number;
  wins: number;
  runs: number;
}
export function createRoundsRecord(key: string, total: number): BestRecord<RoundsRecord> {
  const clean = (raw: unknown): RoundsRecord => {
    const v: RoundsRecord = { held: 0, wins: 0, runs: 0 };
    const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    for (const k of Object.keys(v) as (keyof RoundsRecord)[]) {
      const n = s[k];
      if (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 9999) v[k] = n;
    }
    v.held = Math.min(v.held, total);
    return v;
  };
  return createBestRecord<RoundsRecord>({
    key,
    empty: () => clean(null),
    sanitize: clean,
    merge(prev, run) {
      const r = run as { held: number; won?: boolean };
      const held = Math.max(0, Math.min(Math.floor(+r.held || 0), total));
      return {
        isNew: held > prev.held,
        next: { held: Math.max(prev.held, held), runs: Math.min(prev.runs + 1, 9999), wins: Math.min(prev.wins + (r.won ? 1 : 0), 9999) },
      };
    },
  });
}
