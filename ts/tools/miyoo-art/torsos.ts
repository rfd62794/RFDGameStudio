/**
 * One torso for each brand, drawn about its own middle (0, 0): neck at the top,
 * shoulders at (+-54, -30), hips at (+-17, 46). Each carries bars out to its
 * joints, so a limb of any brand meets it.
 */
import type { Brand } from './palettes';
import {
  INK, SHADE, circle, curve, line, ngon, path, poly, rivet, stroke, superellipse, taper,
  type Palette, type Point,
} from './shapes';

export const NECK: Point = [0, -48];
export const SHOULDERS = { left: [-54, -30] as Point, right: [54, -30] as Point };
export const HIPS = { left: [-17, 46] as Point, right: [17, 46] as Point };

interface Torso {
  draw(t: Palette): string;
  /** Where the line from the name ends: upper chest, on the right. */
  label: Point;
}

const SIDES = [-1, 1] as const;

function frame(t: Palette): string {
  return poly(taper([0, -56], [0, -38], 11, 13), t.mid)
    + SIDES.map((s) => poly(taper([s * 18, -31], [s * 52, -30], 12, 11), t.mid)).join('');
}

/** The hip block, drawn over the torso: every leg comes out of it. */
function pelvis(t: Palette): string {
  return poly(taper(HIPS.left, HIPS.right, 12, 12), t.mid)
    + [HIPS.left, HIPS.right].map((hip) => circle(hip, 6, t.dark)).join('');
}

const trueflame: Torso = {
  label: [24, -26],
  draw: (t) => poly([[-46, -44], [46, -44], [26, 22], [16, 46], [-16, 46], [-26, 22]], SHADE)
    + [17, 11, 5].map((r, i) => poly(
      ngon([0, -8 + i * 3], r, 3, -Math.PI / 2, 0.85, 1.25), [t.dark, t.glow, '#ffffff'][i], 2,
    )).join('')
    + SIDES.map((s) => [0, 1, 2].map((k) => {
      const y = 10 + k * 9;
      return line([s * (22 - k * 4), y], [s * (8 - k), y + 5], INK, 3);
    }).join('')).join(''),
};

const icevault: Torso = {
  label: [24, -26],
  draw: (t) => poly(superellipse([0, -6], 52, 40, 4.5), SHADE)
    + poly(superellipse([0, 40], 30, 14, 3), t.dark)
    + poly(ngon([0, -8], 19, 6, 0), t.dark, 2.5)
    + poly(ngon([0, -8], 11, 6, 0), t.glow, 2)
    + SIDES.map((s) => [0, 1, 2].map((k) => rivet([s * 38, -28 + k * 22], 3.5, t.light, 2)).join('')).join(''),
};

export const QUICKSILVER_OUTLINE = 'M -34 -40 Q 0 -54 34 -40 Q 30 2 13 20 L 19 46 L -19 46 '
  + 'L -13 20 Q -30 2 -34 -40 Z';

const quicksilver: Torso = {
  label: [22, -30],
  draw: (t) => path(QUICKSILVER_OUTLINE, SHADE, [-34, -48, 34, 46])
    + circle([0, -16], 14, t.dark, 2.5)
    + circle([0, -16], 7, t.glow, 2)
    + [0, 1, 2].map((k) => line([-11, 20 + k * 9], [11, 20 + k * 9], t.dark, 3.5)).join(''),
};

/** A cut stone: broad facets round a diamond. */
const prismworks: Torso = {
  label: [26, -26],
  draw: (t) => poly([[-38, -46], [0, -56], [38, -46], [52, -14], [20, 46], [-20, 46], [-52, -14]], SHADE)
    + SIDES.map((s) => poly([[s * 38, -46], [s * 14, -12], [s * 52, -14]], t.mid, 2)).join('')
    + poly([[0, -56], [14, -12], [-14, -12]], t.light, 2)
    + poly([[-14, -12], [14, -12], [0, 40]], t.dark, 2)
    + poly([[0, -26], [11, -12], [0, 6], [-11, -12]], t.glow, 2),
};

/** An open ribcage under a shoulder plate. */
const mirefaith: Torso = {
  label: [24, -31],
  draw: (t) => poly(superellipse([0, 4], 8, 44, 3), t.dark)
    + [[-14, 40], [3, 35], [20, 27]].map(([y, reach]) => SIDES.map((s) => curve(
      [s * 4, y], [s * (reach + 14), y - 8], [s * reach, y + 13], t.light, 7,
    )).join('')).join('')
    + poly(superellipse([0, -32], 46, 15, 2.6), SHADE)
    + circle([0, -30], 7, t.glow, 2)
    + poly(superellipse([0, 42], 27, 10, 2.4), SHADE),
};

/** A barrel shell with a scalloped hem and a wide port. */
const tidalcapital: Torso = {
  label: [24, -26],
  draw: (t) => path(
    'M -32 -46 Q 0 -54 32 -46 Q 54 -14 40 22 Q 34 34 24 28 Q 18 46 8 38 Q 0 50 -8 38 '
    + 'Q -18 46 -24 28 Q -34 34 -40 22 Q -54 -14 -32 -46 Z', SHADE, [-48, -50, 48, 46],
  )
    + stroke('M -40 -22 Q 0 -8 40 -22', t.dark, 5)
    + stroke('M -42 12 Q 0 26 42 12', t.dark, 5)
    + circle([0, -6], 17, t.dark, 3)
    + circle([0, -6], 10, t.glow, 2),
};

const TORSOS: Record<Brand, Torso> = {
  Trueflame: trueflame,
  Icevault: icevault,
  Quicksilver: quicksilver,
  Prismworks: prismworks,
  Mirefaith: mirefaith,
  Tidalcapital: tidalcapital,
};

/** A torso `body` between the bars to the joints and the hip block, so any limb meets it. */
export function built(t: Palette, body: string, label: Point): { content: string; label: Point } {
  return { content: frame(t) + body + pelvis(t), label };
}

/** `extra` is drawn on the torso, under the hip block. */
export function torso(brand: Brand, t: Palette, extra = ''): { content: string; label: Point } {
  const { draw, label } = TORSOS[brand];
  return built(t, draw(t) + extra, label);
}
