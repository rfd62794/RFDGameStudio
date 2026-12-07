/**
 * Trueflame's six rules parts: fire. Every one carries a flame, a furnace
 * mouth or forge iron, so none reads as a scrap part that shares its shapes.
 */
import type { ArmChange } from './arms';
import { neck } from './heads';
import { ankle, type LegChange } from './legs';
import { BRANDS } from './palettes';
import { armPart, chestPart, headPart, legPart, type Part } from './parts';
import {
  INK, SHADE, add, along, circle, line, path, poly, stroke, superellipse, type Point,
} from './shapes';
import { built } from './torsos';

const t = BRANDS.Trueflame;
const FIRE = '#ff8f2f';
const IRON = '#515768';
const IRON_LIGHT = '#aab3c4';
const LEATHER = '#a8492c';
const SIDES = [-1, 1] as const;

/** A flame standing on `[x, y]`, `w` to each side and `h` high. */
function flame([x, y]: Point, w: number, h: number): string {
  const tongue = (scale: number, colour: string, width: number) => poly([
    [-1, -0.2], [-0.8, -0.62], [-0.4, -0.42], [0, -1], [0.38, -0.5], [0.8, -0.72], [1, -0.2],
    [0.55, 0.05], [-0.55, 0.05],
  ].map(([dx, dy]) => [x + dx * w * scale, y + dy * h * scale] as Point), colour, width);
  return tongue(1, FIRE, 2.2) + tongue(0.55, t.glow, 0);
}

/** One great lens under a crest of fire. */
function cyclopsVisor(): string {
  return neck(t)
    + flame([0, -21], 15, 27)
    + SIDES.map((s) => poly([[s * 22, -14], [s * 44, -34], [s * 40, -6], [s * 28, 4]], SHADE)).join('')
    + poly(superellipse([0, 0], 32, 27, 2.8), SHADE)
    + poly([[-31, -12], [-14, -22], [14, -22], [31, -12], [18, -11], [0, -17], [-18, -11]], t.dark, 2)
    + circle([0, 0], 17, INK)
    + circle([0, 0], 12.5, FIRE, 0)
    + circle([0, 0], 7, t.glow, 0)
    + circle([-3, -3], 2.8, '#ffffff', 0)
    + [-8, 0, 8].map((x) => line([x, 20], [x, 24], INK, 3)).join('');
}

/** An anvil across the shoulders, with the forge burning under it. */
function anvilCore(): string {
  return path(
    'M -66 -38 L -42 -48 L 48 -48 L 50 -18 L 22 -12 Q 12 4 34 26 L 36 44 L -36 44 L -34 26 '
    + 'Q -12 4 -22 -12 L -42 -20 Q -54 -28 -66 -38 Z', SHADE, [-66, -48, 50, 44],
  )
    + poly([[-42, -47], [48, -47], [48, -39], [-46, -39]], IRON_LIGHT, 2)
    + [-30, 38].map((x) => circle([x, -29] as Point, 4, IRON, 2)).join('')
    + path('M -19 28 L -19 -6 Q -19 -26 0 -26 Q 19 -26 19 -6 L 19 28 Z', INK)
    + flame([0, 25], 15, 42)
    + [-9, 0, 9].map((x) => line([x, 8], [x, 28], IRON, 3.5)).join('')
    + line([-20, 28], [20, 28], IRON, 5);
}

/** A hammer-face knuckle, with the forge flaring off the elbow. */
const forgeFist: ArmChange = {
  behind: (_, { elbow }) => flame(add(elbow, [-6, -2]), 11, 30),
  over: ({ elbow, wrist }) => line(along(elbow, wrist, 0.62, -12), along(elbow, wrist, 0.62, 12), INK, 10)
    + line(along(elbow, wrist, 0.62, -12), along(elbow, wrist, 0.62, 12), IRON_LIGHT, 6),
  hand: () => poly(superellipse([0, 11], 19, 15, 5), SHADE)
    + [-12, 0, 12].map((x) => poly(superellipse([x, 26], 6, 7, 4), IRON_LIGHT)).join('')
    + stroke('M -12 6 L -4 12 L 3 5 L 12 11', t.glow, 3),
};

/** A hammer head with one eye in it. */
const cyclopsHammer: ArmChange = {
  hand: () => line([0, 0], [0, 15], INK, 13) + line([0, 0], [0, 15], IRON_LIGHT, 8)
    + poly(superellipse([0, 22], 24, 12.5, 6), IRON)
    + SIDES.map((s) => poly(superellipse([s * 21, 22], 5, 13.5, 5), IRON_LIGHT)).join('')
    + circle([0, 22], 9, INK)
    + circle([0, 22], 6, FIRE, 0)
    + circle([0, 22], 2.8, t.glow, 0),
};

/** A bellows round the thigh. */
const bellows: LegChange = {
  over: (_, __, { hip, knee }) => {
    const folds = [0.16, 0.28, 0.4, 0.52, 0.64, 0.76, 0.88];
    const width = (i: number) => (i % 2 ? 12 : 20);
    const edge = (side: 1 | -1) => folds.map((at, i) => along(hip, knee, at, side * width(i)));
    return poly([...edge(1), ...edge(-1).reverse()], LEATHER)
      + [1, 3, 5].map((i) => line(
        along(hip, knee, folds[i], -10), along(hip, knee, folds[i], 10), INK, 2.5,
      )).join('')
      + [0, 2, 4, 6].map((i) => line(
        along(hip, knee, folds[i], -15), along(hip, knee, folds[i], 15), t.light, 3,
      )).join('');
  },
};

/** An anvil for a foot, its horn turned outwards. */
const anvilFoot: LegChange = {
  over: (_, side, joints) => {
    const heel = ankle(side, joints);
    return flame(add(heel, [side * 9, 2]), 8, 22);
  },
  foot: (_, side, [x, y]) => poly([
    [x - side * 22, y - 11], [x + side * 17, y - 11], [x + side * 38, y - 7], [x + side * 18, y - 1],
    [x + side * 8, y + 2], [x + side * 10, y + 6], [x + side * 21, y + 9], [x + side * 22, y + 14],
    [x - side * 22, y + 14], [x - side * 21, y + 9], [x - side * 10, y + 6], [x - side * 9, y + 1],
    [x - side * 22, y - 2],
  ], IRON)
    + line([x - side * 19, y - 8], [x + side * 17, y - 8], IRON_LIGHT, 3),
};

/** By the part's id in `games/chimera_scrapyard/data.yaml`. */
export const TRUEFLAME_PARTS: Record<string, Part> = {
  Trueflame_head: { ...headPart('Trueflame', t), draw: cyclopsVisor },
  Trueflame_chest: { ...chestPart('Trueflame', t), draw: () => built(t, anvilCore(), [30, -27]) },
  Trueflame_left_arm: armPart('left_arm', 'Trueflame', t, forgeFist),
  Trueflame_right_arm: armPart('right_arm', 'Trueflame', t, cyclopsHammer),
  Trueflame_left_leg: legPart('left_leg', 'Trueflame', t, bellows),
  Trueflame_right_leg: legPart('right_leg', 'Trueflame', t, anvilFoot),
};
