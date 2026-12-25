/** The battle sprite sizes and the stances the game packages from each, read from battle-sizes.json (the one place to change them). */
import data from './battle-sizes.json';
import type { BattleStanceName } from './battle-stances';

export interface BattleSize {
  id: string;
  scale: number;
  canvas: { width: number; height: number };
  origin: [number, number];
  outline: number;
  ink: number;
  plain: boolean;
}

export const DESIGN = {
  x: data.design.x,
  y: data.design.y,
  width: data.design.width,
  height: data.design.height,
  floor: data.design.floor as [number, number],
};

type Entry = { scale: number; outline: number; ink: number; plain: boolean; stances: string[] };

function derive(id: string, e: Entry): BattleSize {
  const [fx, fy] = DESIGN.floor;
  return {
    id,
    scale: e.scale,
    canvas: { width: Math.round(DESIGN.width * e.scale), height: Math.round(DESIGN.height * e.scale) },
    origin: [Math.round((fx - DESIGN.x) * e.scale), Math.round((fy - DESIGN.y) * e.scale)],
    outline: e.outline,
    ink: e.ink,
    plain: e.plain,
  };
}

const entries = data.sizes as Record<string, Entry>;

export const BATTLE_SIZES: Record<string, BattleSize> = Object.fromEntries(
  Object.entries(entries).map(([id, e]) => [id, derive(id, e)]),
);

export const USED_STANCES: Record<string, BattleStanceName[]> = Object.fromEntries(
  Object.entries(entries).map(([id, e]) => [id, e.stances as BattleStanceName[]]),
);
