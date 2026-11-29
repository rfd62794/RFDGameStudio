/**
 * Maths texture form types. Each one produces many marks as a single path, so a
 * whole texture costs one shape. Coordinates are asset space (y up).
 */

import { fmt, type Pt } from '../../artGen/primitives';
import { S, boxOf } from './shapes';
import type { Shape, View2D } from './types';

export type TextureView = Extract<View2D, {
  type: 'scales' | 'feathers' | 'tufts' | 'dots' | 'speckle' | 'stripes' | 'bricks' | 'grain' | 'hexes';
}>;

export interface TextureResult {
  /** line: stroke the path; flat: fill it. */
  kind: 'line' | 'flat';
  shape: Shape;
  width: number;
}

export type Project = (x: number, y: number) => Pt;

const TEXTURES = new Set([
  'scales', 'feathers', 'tufts', 'dots', 'speckle', 'stripes', 'bricks', 'grain', 'hexes',
]);

export const isTexture = (v: View2D): v is TextureView => TEXTURES.has(v.type);

type Cmd = [string, ...Pt[]];

function build(commands: Cmd[], project: Project): Shape {
  const all: Pt[] = [];
  let d = '';
  for (const [letter, ...points] of commands) {
    const screen = points.map(([x, y]) => project(x, y));
    all.push(...screen);
    d += letter + screen.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(' ');
  }
  return { d, box: boxOf(all) };
}

/** Offset rows of cells covering an area; used by scales and feathers. */
function rows(
  area: readonly [number, number, number, number], stepX: number, stepY: number,
  cell: (x: number, y: number) => void,
): void {
  const [x0, y0, x1, y1] = area;
  let row = 0;
  for (let y = Math.max(y0, y1); y >= Math.min(y0, y1); y -= stepY, row++) {
    for (let x = x0 + (row % 2 ? stepX / 2 : 0); x <= x1; x += stepX) cell(x, y);
  }
}

/** Points spread evenly along a polyline, ends included. */
function along(points: readonly (readonly number[])[], count: number): Pt[] {
  const lengths = points.slice(1).map((p, i) =>
    Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const out: Pt[] = [];
  for (let i = 0; i < count; i++) {
    let left = count === 1 ? total / 2 : (total * i) / (count - 1);
    let k = 0;
    while (k < lengths.length - 1 && left > lengths[k]) {
      left -= lengths[k];
      k += 1;
    }
    const t = lengths[k] ? Math.min(1, left / lengths[k]) : 0;
    out.push([
      points[k][0] + (points[k + 1][0] - points[k][0]) * t,
      points[k][1] + (points[k + 1][1] - points[k][1]) * t,
    ]);
  }
  return out;
}

export function texture(
  view: TextureView, project: Project, scale: number, rng: () => number,
): TextureResult {
  const cmds: Cmd[] = [];
  const line = (width: number): TextureResult => ({
    kind: 'line', shape: build(cmds, project), width: width * scale,
  });

  switch (view.type) {
    case 'scales': {
      const s = view.size;
      rows(view.area, s, s * 0.7, (x, y) => {
        cmds.push(['M', [x - s / 2, y]], ['Q', [x, y - s * 0.9], [x + s / 2, y]]);
      });
      return line(view.width ?? 1.2);
    }
    case 'feathers': {
      const s = view.size;
      rows(view.area, s * 1.15, s * 0.95, (x, y) => {
        cmds.push(
          ['M', [x - s * 0.45, y + s * 0.25]],
          ['Q', [x - s * 0.3, y - s * 0.15], [x, y - s * 0.4]],
          ['Q', [x + s * 0.3, y - s * 0.15], [x + s * 0.45, y + s * 0.25]],
        );
      });
      return line(view.width ?? 1.4);
    }
    case 'tufts': {
      const turn = ((view.turn ?? -90) * Math.PI) / 180;
      for (const [x, y] of along(view.points, view.count)) {
        const s = view.size * (0.75 + rng() * 0.5);
        const a = turn + (rng() - 0.5) * 0.35;
        const tip: Pt = [x + Math.cos(a) * s, y + Math.sin(a) * s];
        const side: Pt = [-Math.sin(a) * s * 0.42, Math.cos(a) * s * 0.42];
        cmds.push(['M', [x + side[0], y + side[1]]], ['L', tip], ['L', [x - side[0], y - side[1]]]);
      }
      return line(view.width ?? 1.4);
    }
    case 'dots':
    case 'speckle': {
      const marks: [number, number, number][] = [];
      if (view.type === 'dots') {
        const pts = view.count ? along(view.points, view.count) : view.points.map(p => [p[0], p[1]] as Pt);
        for (const [x, y] of pts) marks.push([x, y, view.r]);
      } else {
        const [x0, y0, x1, y1] = view.area;
        for (let i = 0; i < view.count; i++) {
          marks.push([
            x0 + rng() * (x1 - x0), y0 + rng() * (y1 - y0),
            view.r[0] + rng() * (view.r[1] - view.r[0]),
          ]);
        }
      }
      const shapes = marks.map(([x, y, r]) => {
        const [sx, sy] = project(x, y);
        return S.circle(sx, sy, r * scale);
      });
      return { kind: 'flat', shape: S.many(shapes), width: 0 };
    }
    case 'stripes': {
      const [x0, y0, x1, y1] = view.area;
      const turn = ((view.turn ?? 0) * Math.PI) / 180;
      const lean = Math.tan(turn) * (y1 - y0);
      for (let i = 0; i < view.count; i++) {
        const x = x0 + ((x1 - x0) * (i + 0.5)) / view.count;
        const half = view.width / 2;
        cmds.push(
          ['M', [x - half - lean / 2, y0]], ['L', [x + half - lean / 2, y0]],
          ['L', [x + lean / 2 + half * 0.3, y1]], ['L', [x + lean / 2 - half * 0.3, y1]], ['Z'],
        );
      }
      return { kind: 'flat', shape: build(cmds, project), width: 0 };
    }
    case 'bricks': {
      const [x0, y0, x1, y1] = view.area;
      const [w, h] = view.size;
      let row = 0;
      for (let y = y0; y < y1; y += h, row++) {
        if (y > y0) cmds.push(['M', [x0, y]], ['L', [x1, y]]);
        for (let x = x0 + (row % 2 ? w / 2 : w); x < x1; x += w) {
          cmds.push(['M', [x, y]], ['L', [x, Math.min(y1, y + h)]]);
        }
      }
      return line(view.width ?? 1.6);
    }
    case 'grain': {
      const [x0, y0, x1, y1] = view.area;
      for (let i = 0; i < view.count; i++) {
        const y = y0 + ((y1 - y0) * (i + 0.5)) / view.count;
        const a = x0 + rng() * (x1 - x0) * 0.3;
        const b = x1 - rng() * (x1 - x0) * 0.3;
        const wobble = (rng() - 0.5) * ((y1 - y0) / view.count);
        cmds.push(['M', [a, y]], ['Q', [(a + b) / 2, y + wobble], [b, y]]);
      }
      return line(view.width ?? 1.2);
    }
    case 'hexes': {
      const r = view.r;
      rows(view.area, r * Math.sqrt(3), r * 1.5, (x, y) => {
        const pts: Pt[] = [0, 1, 2, 3].map(k => {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          return [x + r * Math.cos(a), y + r * Math.sin(a)] as Pt;
        });
        cmds.push(['M', pts[0]], ['L', pts[1]], ['L', pts[2]], ['L', pts[3]]);
      });
      return line(view.width ?? 1);
    }
  }
}
