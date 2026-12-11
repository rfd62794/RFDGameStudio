/**
 * One leg for each brand, drawn from hip to knee to foot. A brand's foot hangs a
 * fixed way below its foot joint (`drop`), so placing that joint `drop` above
 * the floor stands any leg on the same floor.
 */
import type { Brand } from './palettes';
import type { Side } from './arms';
import {
  SHADE, add, along, circle, line, ngon, poly, superellipse, taper,
  type Palette, type Point,
} from './shapes';

export interface LegJoints { hip: Point; knee: Point; foot: Point }

export interface Leg {
  /** Standing: the knee as (outward from the middle, height), the foot outward. */
  stance: { knee: Point; foot: number };
  drop: number;
  limb(t: Palette, side: Side, j: LegJoints): string;
  foot(t: Palette, side: Side, foot: Point): string;
  /** Points along the shin for the line from the name: standing, and crouched. */
  shin(side: Side, j: LegJoints): [Point, Point];
}

const straightShin = (_: Side, { knee, foot }: LegJoints): [Point, Point] =>
  [along(knee, foot, 0.5), along(knee, foot, 0.75)];

/** The extra joint of Trueflame's backward leg. */
export function ankle(side: Side, { knee, foot }: LegJoints): Point {
  const [x, y] = along(knee, foot, 0.53, side * 16);
  return [x, Math.min(y, foot[1])];
}

const trueflame: Leg = {
  stance: { knee: [44, 220], foot: 42 },
  drop: 14,
  limb: (t, side, j) => {
    const mid = ankle(side, j);
    return poly(taper(j.hip, j.knee, 14, 9), SHADE)
      + poly(taper(j.knee, mid, 9, 6), SHADE)
      + poly(taper(mid, j.foot, 7, 6), SHADE)
      + circle(j.knee, 7, t.dark)
      + circle(mid, 5, t.dark);
  },
  foot: (t, _, [x, y]) => [-17, 0, 17]
    .map((off) => poly([[x - 6, y - 3], [x + off, y + 14], [x + 6, y - 3]], t.glow, 2))
    .join(''),
  shin: (side, j) => [along(j.knee, ankle(side, j), 0.5), along(ankle(side, j), j.foot, 0.55)],
};

const icevault: Leg = {
  stance: { knee: [32, 236], foot: 38 },
  drop: 22,
  limb: (t, _, { hip, knee, foot }) => poly(taper(hip, knee, 17, 14), SHADE)
    + poly(taper(knee, foot, 15, 19), SHADE)
    + poly(ngon(knee, 13, 6, 0), t.dark),
  foot: (t, side, foot) => poly(superellipse(add(foot, [side * 4, 11]), 29, 11, 4), t.dark),
  shin: straightShin,
};

const quicksilver: Leg = {
  stance: { knee: [31, 231], foot: 36 },
  drop: 24,
  limb: (t, _, { hip, knee, foot }) => poly(taper(hip, knee, 10, 6), SHADE)
    + poly(taper(knee, foot, 6, 4), SHADE)
    + circle(knee, 6, t.glow, 2),
  foot: (t, _, foot) => {
    const hub = add(foot, [0, 8]);
    return circle(hub, 16, t.dark) + circle(hub, 6, t.light, 2)
      + Array.from({ length: 6 }, (_unused, k) => {
        const a = (k * Math.PI) / 3;
        return line(
          add(hub, [7 * Math.cos(a), 7 * Math.sin(a)]), add(hub, [14 * Math.cos(a), 14 * Math.sin(a)]),
          t.mid, 2.5,
        );
      }).join('');
  },
  shin: straightShin,
};

/** A blunt six-sided crystal that runs a little past both its joints. */
function crystal(a: Point, b: Point, half: number): Point[] {
  return [
    along(a, b, -0.08, 8), along(a, b, 0.45, half), along(a, b, 1.1, 8),
    along(a, b, 1.1, -8), along(a, b, 0.55, -half), along(a, b, -0.08, -8),
  ];
}

const prismworks: Leg = {
  stance: { knee: [31, 232], foot: 36 },
  drop: 16,
  limb: (t, _, { hip, knee, foot }) => poly(crystal(hip, knee, 15), SHADE)
    + poly(crystal(knee, foot, 13), SHADE)
    + poly(ngon(knee, 12, 4), t.light),
  foot: (t, _, [x, y]) => poly([[x - 24, y + 16], [x, y - 8], [x + 24, y + 16]], SHADE)
    + poly([[x - 8, y + 11], [x, y + 2], [x + 8, y + 11]], t.glow, 2),
  shin: straightShin,
};

const mirefaith: Leg = {
  stance: { knee: [35, 233], foot: 38 },
  drop: 18,
  limb: (t, _, { hip, knee, foot }) => poly(taper(hip, knee, 9, 15), SHADE)
    + poly(taper(knee, foot, 12, 7), SHADE)
    + circle(knee, 6, t.glow, 2),
  foot: (t, _, [x, y]) => poly(superellipse([x, y + 9], 20, 9, 2.4), t.dark)
    + line([x, y + 7], [x, y + 16], t.light, 3),
  shin: straightShin,
};

const tidalcapital: Leg = {
  stance: { knee: [30, 236], foot: 37 },
  drop: 14,
  limb: (t, _, { hip, knee, foot }) => poly(taper(hip, knee, 11, 9), SHADE)
    + poly(taper(knee, foot, 9, 12), SHADE)
    + [0.35, 0.65]
      .map((at) => line(along(knee, foot, at, -10), along(knee, foot, at, 10), t.dark, 4))
      .join('')
    + circle(knee, 9, t.dark),
  foot: (_, side, [x, y]) => poly([
    [x - side * 9, y - 5], [x + side * 9, y - 5], [x + side * 34, y + 14], [x + side * 18, y + 9],
    [x + side * 8, y + 14], [x - side * 3, y + 9], [x - side * 15, y + 14],
  ], SHADE),
  shin: straightShin,
};

export const LEGS: Record<Brand, Leg> = {
  Trueflame: trueflame,
  Icevault: icevault,
  Quicksilver: quicksilver,
  Prismworks: prismworks,
  Mirefaith: mirefaith,
  Tidalcapital: tidalcapital,
};

export interface LegChange {
  /** Drawn over the limb. */
  over?(t: Palette, side: Side, j: LegJoints): string;
  /** Replaces the brand's foot. */
  foot?(t: Palette, side: Side, foot: Point): string;
}

export function leg(brand: Brand, t: Palette, side: Side, j: LegJoints, change: LegChange = {}): string {
  const { limb, foot } = LEGS[brand];
  return limb(t, side, j)
    + (change.over?.(t, side, j) ?? '')
    + (change.foot ?? foot)(t, side, j.foot)
    + circle(j.hip, 7, t.dark);
}
