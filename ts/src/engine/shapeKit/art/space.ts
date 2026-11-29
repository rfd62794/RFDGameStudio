/** Affine transforms in asset space (x right, y up, z toward the viewer). */

import type { JointPose, Vec, Vec3 } from './types';

/** Row-major 3x4 matrix. */
export type Mat = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

export const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export const vec3 = (v?: Vec): Vec3 => [v?.[0] ?? 0, v?.[1] ?? 0, v?.[2] ?? 0];

export function multiply(a: Mat, b: Mat): Mat {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      let v = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
      if (c === 3) v += a[r * 4 + 3];
      out.push(v);
    }
  }
  return out as unknown as Mat;
}

export function apply(m: Mat, p: Vec3): Vec3 {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}

export const translate = (v: Vec3): Mat => [1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2]];

export const scaling = (x: number, y = x, z = x): Mat => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];

/** Rotation in degrees, applied x then y then z. */
export function rotation(r: number | Vec3): Mat {
  const [rx, ry, rz] = (typeof r === 'number' ? [0, 0, r] : r).map(d => (d * Math.PI) / 180);
  const x: Mat = [1, 0, 0, 0, 0, Math.cos(rx), -Math.sin(rx), 0, 0, Math.sin(rx), Math.cos(rx), 0];
  const y: Mat = [Math.cos(ry), 0, Math.sin(ry), 0, 0, 1, 0, 0, -Math.sin(ry), 0, Math.cos(ry), 0];
  const z: Mat = [Math.cos(rz), -Math.sin(rz), 0, 0, Math.sin(rz), Math.cos(rz), 0, 0, 0, 0, 1, 0];
  return multiply(z, multiply(y, x));
}

/** Local transform of a joint: place, then pose about the joint. */
export function jointMatrix(at: Vec, pose?: JointPose): Mat {
  const [mx, my, mz] = vec3(pose?.move);
  const [x, y, z] = vec3(at);
  let m = translate([x + mx, y + my, z + mz]);
  if (pose?.rotate !== undefined) m = multiply(m, rotation(pose.rotate));
  if (pose?.scale !== undefined) {
    const [sx, sy] = typeof pose.scale === 'number' ? [pose.scale, pose.scale] : pose.scale;
    m = multiply(m, scaling(sx, sy, sx));
  }
  return m;
}

/** Average length change of the matrix, used to scale radii. */
export function uniformScale(m: Mat): number {
  return Math.cbrt(Math.abs(
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[1] * (m[4] * m[10] - m[6] * m[8]) +
    m[2] * (m[4] * m[9] - m[5] * m[8]),
  ));
}
