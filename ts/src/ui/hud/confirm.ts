// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Two-press confirm for a destructive control (New Run, Restart). Generalized from:
//   - rfd62794/RFDGameStudio examples/systemic-extract/src/game/restart-confirm.ts
//     (@d733ab45; MIT, same author)
// A single accidental tap on a phone must not throw a run away: the first press
// arms the prompt, only a second press before the timeout actually confirms.
// See docs/design/studio-component-harvest.md (H5).

export type ConfirmPrompt = 'idle' | 'armed';
export type ConfirmEvent = 'press' | 'timeout' | 'cancel';

export function nextConfirm(
  state: ConfirmPrompt,
  event: ConfirmEvent,
): { state: ConfirmPrompt; confirmed: boolean } {
  if (event === 'timeout' || event === 'cancel') {
    return { state: 'idle', confirmed: false };
  }
  if (state === 'armed') {
    return { state: 'idle', confirmed: true };
  }
  return { state: 'armed', confirmed: false };
}

export interface ConfirmHandle {
  state: () => ConfirmPrompt;
  /** First press arms; second press before timeout confirms and returns true. */
  press: () => boolean;
  cancel: () => void;
  /** Call from the game's timer when `armedUntil` elapses, or use `watch(now)`. */
  timeout: () => void;
  /** If armed and `now` (ms) is past the deadline, return to idle. */
  watch: (now: number) => void;
  /** Epoch ms when the armed window ends, or 0 when idle. */
  armedUntil: () => number;
}

/** Default window: 2 seconds, long enough to read "Tap again" on a phone. */
export const CONFIRM_WINDOW_MS = 2000;

export function createConfirm(opts: { windowMs?: number; now?: () => number } = {}): ConfirmHandle {
  const windowMs = opts.windowMs ?? CONFIRM_WINDOW_MS;
  const now = opts.now ?? (() => Date.now());
  let state: ConfirmPrompt = 'idle';
  let until = 0;
  const apply = (event: ConfirmEvent) => {
    const next = nextConfirm(state, event);
    state = next.state;
    until = state === 'armed' ? now() + windowMs : 0;
    return next.confirmed;
  };
  return {
    state: () => state,
    press: () => apply('press'),
    cancel: () => { apply('cancel'); },
    timeout: () => { apply('timeout'); },
    watch(t: number) {
      if (state === 'armed' && t >= until) apply('timeout');
    },
    armedUntil: () => until,
  };
}
