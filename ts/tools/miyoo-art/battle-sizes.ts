/** The three battle sprite sizes and the stances the game packages from each. */
import type { BattleStanceName } from './battle-stances';

export interface BattleSize {
  id: 's55' | 's75' | 's100';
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
  s55: {
    id: 's55', scale: 0.55, canvas: { width: 264, height: 198 }, origin: [132, 188],
    outline: 1.6, ink: 1.45, plain: true,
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
  s55: ['guard', 'jab', 'cross', 'kick', 'ram', 'duck', 'hit', 'down', 'triumph'],
  s75: ['guard', 'jab', 'cross', 'kick', 'ram', 'struck'],
  s100: [],
};
