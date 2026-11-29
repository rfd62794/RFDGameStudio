/** Screen-space shape builders: each returns path data plus a bounding box. */

import {
  chainPoints, fmt, polygonPath, smoothClosedPath, smoothOpenPath, ngonPoints, starPoints,
  type Pt,
} from '../../artGen/primitives';
import type { Box, Shape } from './types';

export function boxOf(points: readonly Pt[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const r = (n: number) => Math.round(n * 10) / 10;
  return [r(x0), r(y0), r(x1), r(y1)];
}

function shapeOf(d: string, points: readonly Pt[]): Shape {
  return { d, box: boxOf(points) };
}

export const S = {
  poly(points: readonly Pt[]): Shape {
    return shapeOf(polygonPath(points), points);
  },
  /** Closed curve through the points. */
  blob(points: readonly Pt[], tension = 1): Shape {
    return shapeOf(smoothClosedPath(points, tension), points);
  },
  oval(cx: number, cy: number, rx: number, ry: number, turnDeg = 0): Shape {
    const a = (turnDeg * Math.PI) / 180;
    const dx = rx * Math.cos(a);
    const dy = rx * Math.sin(a);
    const d =
      `M${fmt(cx - dx)} ${fmt(cy - dy)}` +
      `A${fmt(rx)} ${fmt(ry)} ${fmt(turnDeg)} 1 0 ${fmt(cx + dx)} ${fmt(cy + dy)}` +
      `A${fmt(rx)} ${fmt(ry)} ${fmt(turnDeg)} 1 0 ${fmt(cx - dx)} ${fmt(cy - dy)}Z`;
    const hw = Math.hypot(rx * Math.cos(a), ry * Math.sin(a));
    const hh = Math.hypot(rx * Math.sin(a), ry * Math.cos(a));
    return { d, box: boxOf([[cx - hw, cy - hh], [cx + hw, cy + hh]]) };
  },
  circle(cx: number, cy: number, r: number): Shape {
    return S.oval(cx, cy, r, r);
  },
  ngon(cx: number, cy: number, r: number, n: number, turn: number, sx = 1, sy = 1): Shape {
    return S.poly(ngonPoints(cx, cy, r, n, turn, sx, sy));
  },
  star(cx: number, cy: number, outer: number, inner: number, n: number, turn: number): Shape {
    return S.poly(starPoints(cx, cy, outer, inner, n, turn));
  },
  /** Jointed tapered limb: one outline through all joints. */
  limb(joints: readonly Pt[], radii: readonly number[], smooth = true): Shape {
    return S.poly(chainPoints(joints, radii, smooth));
  },
  /** Open curve for strokes. */
  curve(points: readonly Pt[]): Shape {
    return shapeOf(smoothOpenPath(points), points);
  },
  /** Open straight segments for strokes. */
  path(points: readonly Pt[]): Shape {
    return shapeOf(`M${points.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}`, points);
  },
  /** Several separate open paths in one entry. */
  many(shapes: readonly Shape[]): Shape {
    return {
      d: shapes.map(s => s.d).join(''),
      box: boxOf(shapes.flatMap(s => [[s.box[0], s.box[1]], [s.box[2], s.box[3]]] as Pt[])),
    };
  },
};
