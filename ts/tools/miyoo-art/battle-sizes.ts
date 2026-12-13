/** The three battle sprite sizes and the stances the game packages from each. */
import type { BattleStanceName } from './battle-stances';

export interface BattleSize {
  id: 's65' | 's75' | 's100';
  scale: number;
  canvas: { width: number; height: number };
  origin: [number, number];
  outline: number;
  ink: number;
  plain: boolean;
}

export const DESIGN = {
  x: -112,
  y: -40,
  width: 480,
  height: 360,
  floor: [128, 302] as [number, number],
};

export const BATTLE_SIZES: Record<BattleSize['id'], BattleSize> = {
  // The wide fight shot. Was s55 (0.55); the owner's Miyoo playtest
  // (2026-12-03) asked for fighters 15-25% bigger, so 0.65 (+18%).
  s65: {
    id: 's65', scale: 0.65, canvas: { width: 312, height: 234 }, origin: [156, 222],
    outline: 1.8, ink: 1.3, plain: true,
  },
  s75: {
    id: 's75', scale: 0.75, canvas: { width: 360, height: 270 }, origin: [180, 257],
    outline: 2, ink: 1.2, plain: false,
  },
  s100: {
    id: 's100', scale: 1, canvas: { width: 480, height: 360 }, origin: [240, 342],
    outline: 2.5, ink: 1, plain: false,
  },
};

export const USED_STANCES: Record<BattleSize['id'], BattleStanceName[]> = {
  s65: ['guard', 'jab', 'cross', 'kick', 'ram', 'duck', 'hit', 'down', 'triumph'],
  s75: ['guard', 'jab', 'cross', 'kick', 'ram', 'struck'],
  s100: [],
};
