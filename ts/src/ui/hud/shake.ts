// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Screen shake for a canvas or a camera offset. Generalized from:
//   - rfd62794/RFDGameStudio ts/src/games/coin_pusher_arcade/components/render.ts
//     and logic/physics.ts (@d733ab45; MIT, same author)
// Coin pusher uses an impulse of 6 / 10 / 18 px, decays by * 0.88 per tick, and
// floors out below 0.2. This helper keeps that feel, adds a dt-based tick, and
// goes still when the player prefers reduced motion.
// See docs/design/studio-component-harvest.md (H4).

/** Apply an impulse: the new amount is the larger of the current shake and `strength`. */
export function impulse(current: number, strength: number): number {
  const c = +current || 0;
  const s = +strength || 0;
  if (!(s > 0)) return c > 0 ? c : 0;
  return s > c ? s : c;
}

/**
 * Per-frame decay, Coin Pusher style: multiply by `factor` (default 0.88) and
 * drop to 0 once the next amount is below `floor` (default 0.2). The snap is
 * intended: it ends the shake cleanly, as Coin Pusher does, with no long tail.
 */
export function tick(amount: number, factor = 0.88, floor = 0.2): number {
  const a = +amount || 0;
  if (!(a > 0)) return 0;
  const next = a * factor;
  return next < floor ? 0 : next;
}

/**
 * Time-based decay: roughly matches `tick` at 60 fps when `perSecond` is 8
 * (0.88 ^ 60 ≈ e^-7.7, close enough for a short bump). `dt` is seconds.
 */
export function tickDt(amount: number, dt: number, perSecond = 8, floor = 0.2): number {
  const a = +amount || 0;
  if (!(a > 0)) return 0;
  const t = +dt || 0;
  if (!(t > 0)) return a;
  const next = a * Math.exp(-perSecond * t);
  return next < floor ? 0 : next;
}

export interface ShakeOffset {
  dx: number;
  dy: number;
}

/**
 * A translation to apply under `ctx.save` / a camera. Zero when amount is 0.
 * Pass a seeded `rng` in tests; defaults to Math.random (range -0.5 .. 0.5, times amount).
 */
export function offset(amount: number, rng: () => number = Math.random): ShakeOffset {
  const a = +amount || 0;
  if (!(a > 0)) return { dx: 0, dy: 0 };
  return { dx: (rng() - 0.5) * a, dy: (rng() - 0.5) * a };
}

/** True when the user has asked the OS / browser to cut motion. */
export function prefersReducedMotion(win?: Pick<Window, 'matchMedia'> | null): boolean {
  try {
    return !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * One helper a game can hold: `add` an impulse, `step` each frame, `offset` to draw.
 * When reduced motion is on, add() is ignored and offset is always 0.
 */
export function createShake(opts: { reducedMotion?: boolean; factor?: number; floor?: number } = {}) {
  let amount = 0;
  const factor = opts.factor ?? 0.88;
  const floor = opts.floor ?? 0.2;
  const reduced = () => !!opts.reducedMotion;
  return {
    amount: () => amount,
    add(strength: number) {
      if (reduced()) return amount;
      amount = impulse(amount, strength);
      return amount;
    },
    step() {
      amount = tick(amount, factor, floor);
      return amount;
    },
    stepDt(dt: number) {
      amount = tickDt(amount, dt, 8, floor);
      return amount;
    },
    offset(rng?: () => number) {
      if (reduced()) return { dx: 0, dy: 0 };
      return offset(amount, rng ?? Math.random);
    },
    reset() {
      amount = 0;
    },
  };
}
