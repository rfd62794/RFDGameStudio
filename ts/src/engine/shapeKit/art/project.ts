/**
 * Carries the authored view's surface detail into a projection: textures are
 * stretched onto the turned form, and eyes are set on the face of the head.
 * Flat patches and markings belong to one view and are not carried over.
 */

import { projectForm } from './forms2d';
import { multiply, type Mat } from './space';
import { isTexture } from './textures';
import type { Box, Form3D, Part, View } from './types';

/**
 * A matrix for the detail layers of a form: the authored front plane mapped from
 * the form's authored outline box onto its box in the projection.
 */
export function detailMatrix(
  form: Form3D, authored: Mat, projected: Mat, origin: readonly [number, number],
): Mat {
  const from = projectForm(form, authored, origin).box;
  const to = projectForm(form, projected, origin).box;
  const sx = (to[2] - to[0]) / Math.max(1, from[2] - from[0]);
  const sy = (to[3] - to[1]) / Math.max(1, from[3] - from[1]);
  // Boxes are in screen space; asset space has y up.
  const ax = from[0] - origin[0];
  const ay = origin[1] - from[3];
  const bx = to[0] - origin[0];
  const by = origin[1] - to[3];
  const map: Mat = [sx, 0, 0, bx - ax * sx, 0, sy, 0, by - ay * sy, 0, 0, 0, 0];
  return multiply(map, authored);
}

export const carriesOver = (part: Part): boolean =>
  part.form !== undefined || (part.view2d !== undefined && isTexture(part.view2d));

export interface EyePlace {
  x: number;
  y: number;
  r: number;
  /** -1..1, which way the pupil looks. */
  look: [number, number];
}

/**
 * Where eyes go in a projected view, in screen space, given the box of the forms
 * they sit on. Nothing shows from behind; from the side one eye leads; from the
 * front both do.
 */
export function eyePlaces(view: View, head: Box, y: number, r: number): EyePlace[] {
  if (view === 'back') return [];
  const [x0, y0, x1, y1] = head;
  const width = x1 - x0;
  const cy = Math.min(y1 - r, Math.max(y0 + r, y));
  const size = Math.min(r, width * 0.3);
  if (view === 'front') {
    const centre = (x0 + x1) / 2;
    const spread = Math.max(size * 1.05, width * 0.24);
    return [
      { x: centre - spread, y: cy, r: size, look: [0.15, -0.1] },
      { x: centre + spread, y: cy, r: size, look: [-0.15, -0.1] },
    ];
  }
  const lead = view === 'left' ? -1 : 1;
  const x = lead < 0 ? x0 + size * 1.5 : x1 - size * 1.5;
  return [{ x, y: cy, r: size, look: [lead * 0.35, -0.1] }];
}
