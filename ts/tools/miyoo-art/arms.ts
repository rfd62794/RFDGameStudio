/**
 * One arm for each brand, drawn from joint to joint. A hand is drawn hanging
 * below the wrist and turns with the forearm.
 */
import type { Brand } from './palettes';
import {
  SHADE, add, along, circle, curve, line, ngon, placed, poly, superellipse, taper,
  type Palette, type Point,
} from './shapes';

export interface ArmJoints { shoulder: Point; elbow: Point; wrist: Point }

/** -1 for the arm on the left of the screen, 1 for the right. */
export type Side = -1 | 1;

interface Arm {
  /** Radii at the shoulder, the elbow (upper), the elbow (lower) and the wrist. */
  thick: [number, number, number, number];
  /** What caps the shoulder and dresses the limb. */
  over(t: Palette, side: Side, j: ArmJoints): string;
  /** The hand, about the wrist at (0, 0), fingers down. */
  hand(t: Palette, side: Side): string;
  /** Replaces the two plain segments. */
  limb?(t: Palette, j: ArmJoints): string;
}

const SIDES = [-1, 1] as const;

const trueflame: Arm = {
  thick: [12, 9, 10, 6],
  over: (t, side, { shoulder, elbow }) => poly([
    along(shoulder, elbow, -0.35, side * 4),
    along(shoulder, elbow, 0.35, side * -20),
    along(shoulder, elbow, 0.45, 0),
  ], t.mid),
  hand: (t) => [-13, 0, 13]
    .map((off) => poly([[-5 + off * 0.3, 0], [off, 27], [5 + off * 0.3, 0]], t.glow, 2))
    .join(''),
};

const icevault: Arm = {
  thick: [17, 15, 18, 14],
  over: (_, side, { shoulder }) => poly(superellipse(add(shoulder, [side * 3, -4]), 23, 20, 3.5), SHADE),
  hand: (t) => poly(superellipse([0, 10], 19, 18, 4), t.dark)
    + [-8, 0, 8].map((k) => line([k, 17], [k, 25], t.light, 4)).join(''),
};

const quicksilver: Arm = {
  thick: [8, 6, 6, 5],
  over: (_, __, { shoulder }) => circle(shoulder, 13, SHADE),
  hand: (t) => SIDES.map((d) => curve([0, 0], [d * 17, 11], [d * 4, 27], t.light, 4)).join(''),
};

/** Four-sided crystals ending in a blade. */
const prismworks: Arm = {
  thick: [0, 0, 0, 0],
  limb: (t, { shoulder, elbow, wrist }) => poly(taper(shoulder, elbow, 9, 8, 2), SHADE)
    + poly([elbow, along(elbow, wrist, 0.6, 14), wrist, along(elbow, wrist, 0.4, -14)], SHADE)
    + poly(ngon(elbow, 11, 4), t.dark),
  over: (_, __, { shoulder }) => poly(ngon(shoulder, 16, 6, 0), SHADE),
  hand: (t) => poly([[-10, 2], [0, -6], [10, 2], [0, 31]], t.light)
    + poly([[-3, 3], [0, -1], [3, 3], [0, 20]], t.glow, 0),
};

/** A swollen forearm with hooked claws. */
const mirefaith: Arm = {
  thick: [9, 6, 6, 13],
  over: (t, _, { shoulder, elbow, wrist }) => poly(superellipse(shoulder, 17, 14, 2.2), SHADE)
    + circle(along(shoulder, elbow, 0.6), 4, t.glow, 2)
    + circle(along(elbow, wrist, 0.72, 3), 5, t.glow, 2),
  hand: (t, side) => curve([side * 7, 6], [side * 22, 18], [side * 3, 31], t.light, 5)
    + curve([-side * 7, 6], [-side * 17, 17], [-side * 4, 24], t.light, 4),
};

/** Ringed tubing and a crab's pincer. */
const tidalcapital: Arm = {
  thick: [9, 8, 8, 13],
  over: (t, _, { shoulder, elbow }) => [0.4, 0.68]
    .map((at) => line(along(shoulder, elbow, at, -9), along(shoulder, elbow, at, 9), t.dark, 4))
    .join('')
    + circle(shoulder, 15, SHADE)
    + circle(shoulder, 10, 'none', 2),
  hand: () => poly([[-5, -4], [-23, 8], [-21, 25], [-8, 36], [-11, 22], [-3, 13]], SHADE)
    + poly([[5, -4], [22, 7], [18, 26], [7, 31], [10, 21], [3, 13]], SHADE),
};

const ARMS: Record<Brand, Arm> = {
  Trueflame: trueflame,
  Icevault: icevault,
  Quicksilver: quicksilver,
  Prismworks: prismworks,
  Mirefaith: mirefaith,
  Tidalcapital: tidalcapital,
};

const bearing = ([ax, ay]: Point, [bx, by]: Point) => (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;

/** How far, in degrees, the hand turns from the way it hangs when standing. */
export function handTurn(side: Side, { elbow, wrist }: ArmJoints): number {
  return bearing(elbow, wrist) - bearing([0, 0], [side * 6, 42]);
}

export interface ArmChange {
  /** Drawn first, behind the arm. */
  behind?(t: Palette, j: ArmJoints): string;
  /** Drawn over the arm. */
  over?(j: ArmJoints): string;
  /** Replaces the brand's hand. */
  hand?(t: Palette, side: Side): string;
}

export function arm(brand: Brand, t: Palette, side: Side, j: ArmJoints, change: ArmChange = {}): string {
  const { thick, over, hand, limb } = ARMS[brand];
  const { shoulder, elbow, wrist } = j;
  const segments = limb
    ? limb(t, j)
    : poly(taper(shoulder, elbow, thick[0], thick[1]), SHADE)
      + circle(elbow, thick[1] * 0.75, t.dark)
      + poly(taper(elbow, wrist, thick[2], thick[3]), SHADE);
  return (change.behind?.(t, j) ?? '')
    + segments
    + over(t, side, j)
    + (change.over?.(j) ?? '')
    + placed(wrist, handTurn(side, j), () => (change.hand ?? hand)(t, side))
    + circle(shoulder, 6, t.glow, 2);
}

