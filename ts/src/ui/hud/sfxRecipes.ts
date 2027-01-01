// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Ready Hands procedural SFX recipes, as SfxEngine event defs. Generalized from:
//   - rfd62794/elderichor games/ready-hands/src/sound.js RECIPES + GAP (@595e3ca, PR #367; MIT, same author)
// Mapped onto ts/src/engine/shared/sfx (already on main) so Ready Hands does not keep a
// second AudioContext stack. Noise bursts that used a lo/hi band become a bandpass at
// the geometric mean. See docs/design/studio-component-harvest.md (H8).

import { BUILTIN_SFX_EVENTS } from '../../engine/shared/sfx/events';
import type { SfxEventDef, SfxNote } from '../../engine/shared/sfx/types';

const tone = (
  type: OscillatorType,
  from: number,
  to: number,
  dur: number,
  vol: number,
  at = 0,
): SfxNote => ({ type, from, to, dur, vol, at });

const noise = (dur: number, vol: number, lo: number, hi: number, at = 0): SfxNote => ({
  kind: 'noise',
  dur,
  vol,
  at,
  filterType: 'bandpass',
  filterFreq: Math.sqrt(lo * hi),
  filterQ: 0.7,
});

/** Named events a game can pass to `sfx.play(name)` after registering them. */
export const HARVEST_SFX: Record<string, SfxEventDef> = {
  start:   [tone('triangle', 330, 495, 0.18, 0.5), tone('triangle', 495, 660, 0.22, 0.5, 0.12)],
  pick:    [noise(0.07, 0.55, 1800, 5200), tone('square', 420, 190, 0.09, 0.22)],
  chop:    [noise(0.06, 0.4, 500, 2400), tone('triangle', 190, 80, 0.12, 0.6)],
  rustle:  [noise(0.1, 0.28, 2500, 7000)],
  slash:   [noise(0.14, 0.5, 700, 6000), tone('sawtooth', 520, 180, 0.1, 0.1)],
  hit:     [noise(0.05, 0.5, 900, 4000), tone('square', 240, 90, 0.08, 0.25)],
  down:    [tone('triangle', 300, 70, 0.28, 0.5), noise(0.18, 0.4, 300, 3000)],
  crumble: [noise(0.22, 0.5, 200, 2600), tone('triangle', 140, 55, 0.2, 0.45)],
  coin:    [tone('sine', 988, 988, 0.07, 0.35), tone('sine', 1319, 1319, 0.14, 0.35, 0.06)],
  hurt:    [tone('sawtooth', 210, 85, 0.26, 0.45), noise(0.12, 0.3, 200, 1500)],
  campHit: [tone('sine', 95, 42, 0.34, 0.9), noise(0.16, 0.5, 120, 1200)],
  feed:    [noise(0.5, 0.5, 300, 1800), tone('triangle', 220, 440, 0.4, 0.3), tone('sine', 880, 1320, 0.18, 0.25, 0.25)],
  night:   [tone('sawtooth', 110, 98, 1.1, 0.32), tone('sawtooth', 165, 147, 1.1, 0.18), tone('sine', 55, 55, 1.3, 0.5)],
  dusk:    [tone('triangle', 392, 330, 0.5, 0.35), tone('triangle', 330, 262, 0.7, 0.35, 0.3)],
  dawn:    [tone('sine', 523, 523, 0.3, 0.4), tone('sine', 659, 659, 0.3, 0.4, 0.18), tone('sine', 784, 784, 0.5, 0.4, 0.36)],
  win:     [tone('triangle', 523, 523, 0.22, 0.5), tone('triangle', 659, 659, 0.22, 0.5, 0.16), tone('triangle', 784, 784, 0.22, 0.5, 0.32), tone('triangle', 1047, 1047, 0.7, 0.55, 0.48), tone('sine', 1568, 1568, 0.7, 0.2, 0.48)],
  lose:    [tone('triangle', 392, 330, 0.35, 0.5), tone('triangle', 311, 262, 0.35, 0.5, 0.28), tone('triangle', 220, 147, 0.9, 0.5, 0.56)],
  tap:     [tone('sine', 600, 520, 0.05, 0.25)],
};

/** Seconds before the same sound may play again (Ready Hands GAP table). */
export const HARVEST_SFX_GAP: Record<string, number> = {
  pick: 0.05, chop: 0.05, rustle: 0.05, slash: 0.04, hit: 0.04,
  coin: 0.06, hurt: 0.15, campHit: 0.15, down: 0.06, crumble: 0.06,
};

/** Minimal registration surface satisfied by `SfxEngine`. */
export interface HarvestSfxRegistry {
  register(name: string, def: SfxEventDef): void;
  has?(name: string): boolean;
}

export interface RegisterHarvestSfxOptions {
  /** Overwrite built-in or already-registered event names (default: false). */
  overwrite?: boolean;
}

function isSfxRegistry(
  target: HarvestSfxRegistry | Record<string, SfxEventDef>,
): target is HarvestSfxRegistry {
  return typeof (target as HarvestSfxRegistry).register === 'function';
}

function isBuiltinSfxName(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(BUILTIN_SFX_EVENTS, name);
}

/**
 * Register Ready Hands recipes onto a `SfxEngine` (or `{ register, has? }`
 * registry), or merge them into a plain event map. Built-in (`hit`, `coin`,
 * `win`, `lose`) and already-registered names are preserved by default; pass
 * `{ overwrite: true }` to replace them.
 */
export function registerHarvestSfx<T extends HarvestSfxRegistry>(
  target: T,
  options?: RegisterHarvestSfxOptions,
): T;
export function registerHarvestSfx(
  events: Record<string, SfxEventDef>,
  options?: RegisterHarvestSfxOptions,
): Record<string, SfxEventDef>;
export function registerHarvestSfx(
  target: HarvestSfxRegistry | Record<string, SfxEventDef>,
  options: RegisterHarvestSfxOptions = {},
): HarvestSfxRegistry | Record<string, SfxEventDef> {
  const overwrite = options.overwrite === true;
  if (isSfxRegistry(target)) {
    for (const [name, def] of Object.entries(HARVEST_SFX)) {
      if (!overwrite) {
        const exists = target.has ? target.has(name) : isBuiltinSfxName(name);
        if (exists) continue;
      }
      target.register(name, def);
    }
    return target;
  }

  return overwrite ? { ...target, ...HARVEST_SFX } : { ...HARVEST_SFX, ...target };
}
