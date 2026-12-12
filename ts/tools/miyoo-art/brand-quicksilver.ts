/**
 * Quicksilver's six rules parts: couriers. Swept blades, wings, straps, a
 * parcel and a spring, in silver and bright teal.
 */
import type { ArmChange } from './arms';
import { neck } from './heads';
import type { LegChange } from './legs';
import { BRANDS } from './palettes';
import { armPart, chestPart, headPart, legPart, type Part } from './parts';
import {
  INK, SHADE, add, along, circle, line, ngon, path, poly, stroke, superellipse, type Point,
} from './shapes';
import { built } from './torsos';

const t = BRANDS.Quicksilver;
const SILVER = '#eef4fb';
const TEAL = '#2fd6b0';
const PAPER = '#fff1cc';
const SEAL = '#ff6a55';
const SIDES = [-1, 1] as const;

/** A fan of swept blades over a pointed helm with a chevron visor. */
function heraldCrest(): string {
  return neck(t)
    + SIDES.map((s) => poly([[s * 17, -13], [s * 46, -31], [s * 25, -1]], SILVER)
      + poly([[s * 8, -20], [s * 31, -45], [s * 21, -11]], TEAL)).join('')
    + poly([[-7, -20], [0, -48], [7, -20]], SILVER)
    + poly([[-25, -16], [0, -29], [25, -16], [28, 6], [12, 22], [0, 28], [-12, 22], [-28, 6]], SHADE)
    + poly([[-24, -10], [0, 2], [24, -10], [22, 2], [0, 15], [-22, 2]], INK, 2)
    + stroke('M -19 -3 L 0 8 L 19 -3', t.glow, 4)
    + circle([0, -17], 5, t.glow, 2);
}

/** Crossed straps over an open frame: a harness, not armour. */
function swiftHarness(): string {
  const strap = (a: Point, b: Point) => line(a, b, INK, 15) + line(a, b, SILVER, 10)
    + line(a, b, TEAL, 2.5);
  return SIDES.map((s) => [0, 1].map((k) => poly([
    [s * 28, -8 + k * 16], [s * (62 - k * 10), 6 + k * 22], [s * 20, 8 + k * 16],
  ], TEAL)).join('')).join('')
    + poly([[-9, -22], [9, -22], [13, 40], [-13, 40]], t.dark)
    + poly([[-44, -40], [-18, -48], [18, -48], [44, -40], [32, -17], [-32, -17]], SHADE)
    + strap([-31, -33], [17, 36])
    + strap([31, -33], [-17, 36])
    + poly(ngon([0, -1], 17, 4), SHADE)
    + poly(ngon([0, -1], 8, 4), t.glow, 2);
}

/** Three long curved blades. */
const swiftTalon: ArmChange = {
  behind: (_, { elbow }) => poly([add(elbow, [4, -6]), add(elbow, [-18, -24]), add(elbow, [-6, 6])], TEAL),
  hand: () => [
    'M -13 3 Q -29 17 -17 35 Q -17 20 -4 11 Z',
    'M -4 6 Q -11 23 3 36 Q 0 22 7 9 Z',
    'M 6 5 Q 9 21 20 29 Q 20 14 14 2 Z',
  ].map((d) => path(d, SILVER)).join('')
    + poly(superellipse([0, 4], 15, 7, 4), TEAL),
};

/** A sealed letter held out in a clamp, with speed stripes up the arm. */
const couriersArm: ArmChange = {
  over: ({ elbow, wrist }) => [0.3, 0.52, 0.74].map((at) => line(
    along(elbow, wrist, at, -9), along(elbow, wrist, at + 0.1, 9), TEAL, 4,
  )).join(''),
  hand: () => poly([[-23, 6], [23, 6], [23, 33], [-23, 33]], PAPER, 2.5)
    + stroke('M -22 7 L 0 22 L 22 7', INK, 2.5)
    + circle([0, 22], 6, SEAL, 2)
    + poly(superellipse([0, 3], 13, 6, 4), t.dark),
};

/** A feathered wing off each heel, over the brand's wheel. */
const wingedHeel: LegChange = {
  foot: (_, side, foot) => {
    const hub = add(foot, [0, 8]);
    const feathers: [Point, Point, Point][] = [
      [[2, -10], [36, -30], [18, -2]],
      [[4, -4], [37, -14], [18, 5]],
      [[5, 3], [34, 2], [15, 11]],
    ];
    return circle(hub, 16, t.dark) + circle(hub, 8, t.mid, 2) + circle(hub, 4, t.glow, 2)
      + feathers.map((points) => poly(points.map(([x, y]) => add(hub, [side * x, y])), SILVER)).join('');
  },
};

/** A coil sprung between the shin and a flat pad. */
const coil: LegChange = {
  over: (_, __, { knee, foot }) => circle(along(knee, foot, 0.28), 8, t.dark) + circle(
    along(knee, foot, 0.28), 4, t.glow, 0,
  ),
  foot: (_, __, [x, y]) => {
    const turns = `M ${x - 15} ${y - 9} L ${x + 15} ${y - 3} L ${x - 15} ${y + 3} `
      + `L ${x + 15} ${y + 9} L ${x - 15} ${y + 15}`;
    return stroke(turns, INK, 10) + stroke(turns, TEAL, 5)
      + poly(superellipse([x, y - 11], 14, 5, 4), SILVER)
      + poly(superellipse([x, y + 19], 24, 5, 4), SILVER);
  },
};

/** By the part's id in `games/chimera_scrapyard/data.yaml`. */
export const QUICKSILVER_PARTS: Record<string, Part> = {
  Quicksilver_head: { ...headPart('Quicksilver', t), draw: heraldCrest },
  Quicksilver_chest: { ...chestPart('Quicksilver', t), draw: () => built(t, swiftHarness(), [27, -29]) },
  Quicksilver_left_arm: armPart('left_arm', 'Quicksilver', t, swiftTalon),
  Quicksilver_right_arm: armPart('right_arm', 'Quicksilver', t, couriersArm),
  Quicksilver_left_leg: legPart('left_leg', 'Quicksilver', t, wingedHeel),
  Quicksilver_right_leg: legPart('right_leg', 'Quicksilver', t, coil),
};
