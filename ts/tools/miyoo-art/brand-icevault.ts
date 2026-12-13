/**
 * Icevault's six rules parts: glacier ice. White crystals, icicles and frost
 * set them apart from the scrap parts that share the brand's blue blocks.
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

const t = BRANDS.Icevault;
const FROST = '#f2fcff';
const ICE = '#bdeaff';
const DEEP = '#173f63';
const SIDES = [-1, 1] as const;

/** A crystal from the middle of its base at `base` to a point at `tip`, `half` wide. */
function shard(base: Point, tip: Point, half: number, fill = FROST): string {
  const length = Math.hypot(tip[0] - base[0], tip[1] - base[1]) || 1;
  return poly([along(base, tip, 0, half), tip, along(base, tip, 0, -half)], fill, 2.2)
    + line(base, along(base, tip, 1 - 5 / length), t.mid, 1.6);
}

/** A tall helm under a cap of frost, with icicles for a beard. */
function rimeHelm(): string {
  return neck(t)
    + SIDES.map((s) => shard([s * 28, -6], [s * 47, -32], 8, ICE)).join('')
    + path(
      'M -32 13 L -32 -12 Q -30 -42 0 -45 Q 30 -42 32 -12 L 32 13 Z', SHADE, [-32, -45, 32, 13],
    )
    + [-24, -12, 12, 24].map((x, i) => shard([x, 12], [x, i % 3 ? 33 : 26], 5.5)).join('')
    + path(
      'M -31 -16 Q -28 -44 0 -46 Q 28 -44 31 -16 Q 23 -27 17 -17 Q 9 -31 2 -21 Q -6 -32 -12 -18 '
      + 'Q -20 -29 -31 -16 Z', FROST,
    )
    + poly([[-26, -9], [26, -9], [24, 2], [5, 2], [4, 11], [-4, 11], [-5, 2], [-24, 2]], INK, 2)
    + SIDES.map((s) => poly([[s * 21, -6], [s * 6, -3], [s * 19, -1]], t.glow, 0)).join('');
}

/** A ribcage of ice inside a jagged block, with crystals off both shoulders. */
function glacierChest(): string {
  return SIDES.map((s) => shard([s * 40, -34], [s * 62, -56], 11, ICE)
    + shard([s * 30, -40], [s * 37, -62], 8)).join('')
    + poly([
      [-40, -44], [-16, -52], [0, -42], [16, -52], [40, -44], [52, -20], [36, 2], [42, 20], [22, 30],
      [14, 46], [-14, 46], [-22, 30], [-42, 20], [-36, 2], [-52, -20],
    ], SHADE)
    + SIDES.map((s) => [[-9, 36], [5, 31], [19, 26]].map(([y, reach]) => poly([
      [s * 8, y - 4], [s * reach, y - 9], [s * (reach - 8), y + 1], [s * 8, y + 4],
    ], FROST, 2)).join('')).join('')
    + poly(ngon([0, -27], 14, 6, 0), DEEP, 2.5)
    + poly(ngon([0, -27], 8, 6, 0), t.glow, 2);
}

/** A frozen beam for a forearm, ending in a block with three spikes. */
const frostMaul: ArmChange = {
  over: ({ elbow, wrist }) => poly([
    along(elbow, wrist, 0.08, 13), along(elbow, wrist, 0.92, 13),
    along(elbow, wrist, 0.92, -13), along(elbow, wrist, 0.08, -13),
  ], ICE)
    + stroke(`M ${along(elbow, wrist, 0.2, 7).join(' ')} L ${along(elbow, wrist, 0.5, -3).join(' ')} `
      + `L ${along(elbow, wrist, 0.8, 5).join(' ')}`, t.dark, 2.5),
  hand: () => [-11, 0, 11].map((x) => shard([x, 20], [x, 35], 6)).join('')
    + poly(superellipse([0, 11], 21, 13, 6), SHADE)
    + line([-16, 5], [16, 5], FROST, 4)
    + [-10, 10].map((x) => circle([x, 15] as Point, 3, DEEP, 0)).join(''),
};

/** A giant's fist: four thick fingers and a thumb, with frost on the knuckles. */
const jotunFist: ArmChange = {
  hand: (_, side) => poly(superellipse([-side * 21, 15], 8, 11, 2.6), SHADE)
    + poly(superellipse([0, 9], 23, 15, 3.4), SHADE)
    + [-16.5, -5.5, 5.5, 16.5].map((x) => poly(superellipse([x, 24], 6, 9.5, 3), SHADE)).join('')
    + [-16.5, -5.5, 5.5, 16.5].map((x) => poly(ngon([x, 18], 4.5, 4), FROST, 1.6)).join(''),
};

/** Icicles hung from the knee, over a broad snowshoe. */
const frostStride: LegChange = {
  over: (_, side, { knee }) => poly(ngon(add(knee, [side * 2, -1]), 17, 6, 0), SHADE)
    + [-11, 0, 11].map((x, i) => shard(add(knee, [x, 5]), add(knee, [x, i === 1 ? 31 : 23]), 6)).join(''),
  foot: (_, side, foot) => {
    const middle = add(foot, [side * 4, 13]);
    return poly(superellipse(middle, 32, 9, 2.2), ICE)
      + [-18, -6, 6].map((x) => line(add(middle, [x, -5]), add(middle, [x + 12, 5]), t.dark, 2.5)
        + line(add(middle, [x, 5]), add(middle, [x + 12, -5]), t.dark, 2.5)).join('');
  },
};

/** A tracked foot whose white lugs print the ground. */
const rimeTread: LegChange = {
  over: (_, side, { knee, foot }) => shard(along(knee, foot, 0.55, 0), add(knee, [side * 31, 2]), 10, ICE),
  foot: (_, side, foot) => {
    const middle = add(foot, [side * 4, 8]);
    return poly(superellipse(middle, 30, 11, 3.5), DEEP)
      + [-16, 0, 16].map((x) => circle(add(middle, [x, -1]), 5.5, t.mid, 2)).join('')
      + [-23, -9, 5, 19].map((x) => poly([
        add(middle, [x - 5, 7]), add(middle, [x + 5, 7]), add(middle, [x + 5, 14]), add(middle, [x - 5, 14]),
      ], FROST, 2)).join('');
  },
};

/** By the part's id in `games/chimera_scrapyard/data.yaml`. */
export const ICEVAULT_PARTS: Record<string, Part> = {
  Icevault_head: { ...headPart('Icevault', t), draw: rimeHelm },
  Icevault_chest: { ...chestPart('Icevault', t), draw: () => built(t, glacierChest(), [30, -27]) },
  Icevault_left_arm: armPart('left_arm', 'Icevault', t, frostMaul),
  Icevault_right_arm: armPart('right_arm', 'Icevault', t, jotunFist),
  Icevault_left_leg: legPart('left_leg', 'Icevault', t, frostStride),
  Icevault_right_leg: legPart('right_leg', 'Icevault', t, rimeTread),
};
