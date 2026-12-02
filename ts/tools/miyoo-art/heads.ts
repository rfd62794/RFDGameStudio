/** One head for each brand, drawn about its own middle (0, 0), facing front. */
import type { Brand } from './palettes';
import {
  INK, SHADE, circle, curve, line, path, poly, rivet, stroke, superellipse, taper,
  type Palette, type Point,
} from './shapes';

const SIDES = [-1, 1] as const;

function trueflame(t: Palette): string {
  const horns = SIDES.map((s) => poly([[s * 16, -16], [s * 46, -46], [s * 30, -4]], SHADE)).join('');
  const eyes = SIDES.map((s) => poly([[s * 18, -7], [s * 3, 0], [s * 17, 3]], t.glow, 2)).join('');
  return horns
    + poly([[-26, -20], [0, -32], [26, -20], [20, 14], [0, 28], [-20, 14]], SHADE)
    + eyes;
}

function icevault(t: Palette): string {
  const crest = [18, 30, 18].map((h, i) => {
    const x = (i - 1) * 17;
    return poly([[x - 8, -22], [x - 3, -22 - h], [x + 4, -17 - h], [x + 8, -22]], t.light, 2.5);
  }).join('');
  return crest
    + poly(superellipse([0, 0], 33, 25, 4.5), SHADE)
    + poly(superellipse([0, -2], 23, 7, 3), INK, 2)
    + [-11, 0, 11].map((x) => circle([x, -2], 3.2, t.glow, 0)).join('')
    + line([-14, 13], [14, 13], t.dark, 4);
}

function quicksilver(t: Palette): string {
  return line([14, -22], [31, -47], t.mid, 4)
    + circle([31, -47], 5, t.glow, 2)
    + poly(superellipse([0, 0], 27, 27, 2), SHADE)
    + stroke('M -22 -3 Q 0 9 22 -3', INK, 11)
    + stroke('M -19 -2 Q 0 8 19 -2', t.glow, 4);
}

/** A cut gem with one long lens. */
function prismworks(t: Palette): string {
  const shards = SIDES.map((s) => poly([[s * 24, -14], [s * 42, -30], [s * 33, 4]], t.light, 2.5)).join('');
  return shards
    + poly([[0, -42], [26, -22], [32, 6], [15, 27], [-15, 27], [-32, 6], [-26, -22]], SHADE)
    + poly([[0, -42], [14, -16], [-14, -16]], t.light, 2)
    + poly([[-30, -2], [0, -13], [30, -2], [0, 9]], INK, 2)
    + poly([[-18, -2], [0, -7], [18, -2], [0, 3]], t.glow, 0)
    + stroke('M -15 27 L -6 14 L 6 14 L 15 27', t.dark, 3);
}

/** A grown shell: a dome with feelers and a pair of jaws. */
function mirefaith(t: Palette): string {
  const feelers = SIDES.map((s) => curve([s * 14, -24], [s * 22, -50], [s * 40, -40], t.mid, 4)
    + circle([s * 40, -40], 4.5, t.glow, 2)).join('');
  const jaws = SIDES.map((s) => path(
    `M ${s * 22} 6 Q ${s * 40} 20 ${s * 12} 34 Q ${s * 22} 20 ${s * 12} 14 Z`, t.light,
  )).join('');
  const eyes = SIDES.map((s) => circle([s * 12, -5], 8, INK, 2) + circle([s * 11, -5], 3.5, t.glow, 0)).join('');
  return feelers + jaws + poly(superellipse([0, -4], 30, 26, 2.4), SHADE) + eyes
    + poly([[0, 5], [5, 13], [-5, 13]], INK, 2);
}

/** A diving helmet: dome, rim and a round port. */
function tidalcapital(t: Palette): string {
  return poly(superellipse([0, -37], 8, 7, 3), t.dark)
    + path('M -34 12 C -34 -22 -20 -34 0 -34 C 20 -34 34 -22 34 12 Z', SHADE, [-34, -34, 34, 12])
    + circle([0, -7], 15, t.dark, 3)
    + circle([0, -7], 8.5, t.glow, 2)
    + poly(superellipse([0, 15], 43, 9, 3.2), SHADE)
    + [-28, -10, 10, 28].map((x) => rivet([x, 15] as Point, 2.6, t.light, 2)).join('');
}

const DRAW: Record<Brand, (t: Palette) => string> = {
  Trueflame: trueflame,
  Icevault: icevault,
  Quicksilver: quicksilver,
  Prismworks: prismworks,
  Mirefaith: mirefaith,
  Tidalcapital: tidalcapital,
};

/** The head's own neck, short, down onto the neck every torso has. */
export function neck(t: Palette): string {
  return poly(taper([0, 12], [0, 22], 9, 9), t.mid) + line([-8, 25], [8, 25], t.dark, 3);
}

export function head(brand: Brand, t: Palette): string {
  return neck(t) + DRAW[brand](t);
}

