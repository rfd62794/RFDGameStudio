// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// First-minutes coach: one line at a time, plus a one-shot hint. Generalized from:
//   - rfd62794/elderichor games/ready-hands/src/coach.js (@595e3ca, PR #367; MIT, same author)
//   - rfd62794/elderichor games/lantern-run/src/hints.js and games/herding/src/hints.js
//   - rfd62794/RFDGameStudio ts/src/games/dissonance/components/FirstCombatHint.tsx (@d733ab45)
// Pure: it reads a memory of what the player has already done and answers with a
// key (or null). The page looks the line up in its own text table. See
// docs/design/studio-component-harvest.md (H3).

import { loadSave, writeSave } from '../../engine/shared/persistence';

export interface CoachStep<C, S> {
  key: string;
  when: (ctx: C, seen: S) => boolean;
}

export function createCoach<C, S extends object>(opts: {
  memory: () => S;
  /** Called every `next`, so the memory can notice movement, a first swing, etc. */
  note?: (ctx: C, seen: S) => void;
  steps: CoachStep<C, S>[];
}) {
  let seen = opts.memory();
  return {
    seen: () => seen,
    /** Feed it every frame (cheap). Returns the key of the line to show, or null. */
    next(ctx: C): string | null {
      opts.note?.(ctx, seen);
      for (const step of opts.steps) {
        if (step.when(ctx, seen)) return step.key;
      }
      return null;
    },
    reset() {
      seen = opts.memory();
    },
  };
}

/**
 * A single hint that shows until the player dismisses it, then stays dismissed
 * on this device (Dissonance FirstCombatHint). Storage may be missing or throw.
 */
export function createOnceHint(key: string) {
  const load = () => loadSave<unknown>(key) === true;
  return {
    seen: load,
    dismiss() {
      writeSave(key, true);
    },
    reset() {
      writeSave(key, false);
    },
  };
}
