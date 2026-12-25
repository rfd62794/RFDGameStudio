// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { Ease } from './types';

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function ease(kind: Ease | undefined, u: number): number {
  const x = clamp01(u);
  switch (kind) {
    case 'in': return x * x;
    case 'out': return 1 - (1 - x) * (1 - x);
    case 'inOut': return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
    case 'hold': return x >= 1 ? 1 : 0;
    case 'overshoot': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const y = x - 1;
      return 1 + c3 * y * y * y + c1 * y * y;
    }
    case 'linear':
    default: return x;
  }
}
