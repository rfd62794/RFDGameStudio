// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { Joint, JointPose, Pose, Rig } from './types';

/** column-major 4x4 */
export type Mat4 = number[];

export const identity = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

const rad = (d: number) => (d * Math.PI) / 180;

/** local transform: translate(pivot + translate) * Rz * Ry * Rx * scale */
export function localMatrix(joint: Joint, p: JointPose): Mat4 {
  const cx = Math.cos(rad(p.rotate.x)), sx = Math.sin(rad(p.rotate.x));
  const cy = Math.cos(rad(p.rotate.y)), sy = Math.sin(rad(p.rotate.y));
  const cz = Math.cos(rad(p.rotate.z)), sz = Math.sin(rad(p.rotate.z));
  // R = Rz * Ry * Rx
  const r00 = cz * cy, r01 = cz * sy * sx - sz * cx, r02 = cz * sy * cx + sz * sx;
  const r10 = sz * cy, r11 = sz * sy * sx + cz * cx, r12 = sz * sy * cx - cz * sx;
  const r20 = -sy, r21 = cy * sx, r22 = cy * cx;
  const { x: sX, y: sY, z: sZ } = p.scale;
  const tx = joint.pivot.x + p.translate.x;
  const ty = joint.pivot.y + p.translate.y;
  const tz = (joint.pivot.z ?? 0) + p.translate.z;
  return [
    r00 * sX, r10 * sX, r20 * sX, 0,
    r01 * sY, r11 * sY, r21 * sY, 0,
    r02 * sZ, r12 * sZ, r22 * sZ, 0,
    tx, ty, tz, 1,
  ];
}

/** world matrix for every joint (parents are listed first) */
export function worldMatrices(rig: Rig, pose: Pose): Record<string, Mat4> {
  const out: Record<string, Mat4> = {};
  for (const j of rig.joints) {
    const local = localMatrix(j, pose[j.id]);
    out[j.id] = j.parent ? mul(out[j.parent], local) : local;
  }
  return out;
}

export function transformPoint(m: Mat4, x: number, y: number, z = 0): [number, number, number] {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

export function worldPivot(m: Mat4): [number, number, number] {
  return [m[12], m[13], m[14]];
}

/** accumulated z rotation in degrees (2D angle of the world x axis) */
export function worldAngleZ(m: Mat4): number {
  return (Math.atan2(m[1], m[0]) * 180) / Math.PI;
}
