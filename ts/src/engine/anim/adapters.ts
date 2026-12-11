// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { worldMatrices, worldAngleZ, type Mat4 } from './math';
import { localMatrix } from './math';
import type { Pose, Rig } from './types';

const r = (n: number, d = 3) => {
  const f = 10 ** d;
  const v = Math.round(n * f) / f;
  return Object.is(v, -0) ? 0 : v;
};

export interface SvgJointTransform {
  /** SVG transform attribute value; draw the part with its pivot at the origin */
  transform: string;
  visible: boolean;
}

/**
 * Flat SVG transforms: one `matrix()` per joint, in root (design box) coordinates.
 * Draw each part in its own group with its pivot at (0,0).
 * Uses the screen axis rotation and the x/y translations; z is ignored.
 */
export function svgWorldTransforms(rig: Rig, pose: Pose): Record<string, SvgJointTransform> {
  const w = worldMatrices(rig, pose);
  const out: Record<string, SvgJointTransform> = {};
  for (const j of rig.joints) {
    const m = w[j.id];
    out[j.id] = {
      transform: `matrix(${r(m[0])} ${r(m[1])} ${r(m[4])} ${r(m[5])} ${r(m[12], 2)} ${r(m[13], 2)})`,
      visible: pose[j.id].visible,
    };
  }
  return out;
}

/**
 * Nested SVG transforms: put each joint's `<g>` inside its parent's `<g>`.
 * The child's pivot offset is part of its own transform.
 */
export function svgLocalTransforms(rig: Rig, pose: Pose): Record<string, SvgJointTransform> {
  const out: Record<string, SvgJointTransform> = {};
  for (const j of rig.joints) {
    const m: Mat4 = localMatrix(j, pose[j.id]);
    out[j.id] = {
      transform: `matrix(${r(m[0])} ${r(m[1])} ${r(m[4])} ${r(m[5])} ${r(m[12], 2)} ${r(m[13], 2)})`,
      visible: pose[j.id].visible,
    };
  }
  return out;
}

/**
 * Input shape for box-model style hosts: a bone list, parents first.
 * Position is parent-local; rotation is a quaternion [x, y, z, w] (euler order Z*Y*X applied to the local frame).
 */
export interface BoneInput {
  id: string;
  parent: string | null;
  role: string;
  restPosition: [number, number, number];
}

export interface BoneTransform {
  id: string;
  parent: string | null;
  position: [number, number, number];
  rotation: [number, number, number, number];
  scale: [number, number, number];
  visible: boolean;
}

export function boneInputs(rig: Rig): BoneInput[] {
  return rig.joints.map((j) => ({ id: j.id, parent: j.parent, role: j.role, restPosition: [j.pivot.x, j.pivot.y, j.pivot.z ?? 0] }));
}

function eulerZYXToQuat(xd: number, yd: number, zd: number): [number, number, number, number] {
  const hx = (xd * Math.PI) / 360, hy = (yd * Math.PI) / 360, hz = (zd * Math.PI) / 360;
  const cx = Math.cos(hx), sx = Math.sin(hx), cy = Math.cos(hy), sy = Math.sin(hy), cz = Math.cos(hz), sz = Math.sin(hz);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

/** Local bone transforms (position includes the rest offset), ready to assign to a bone hierarchy. */
export function boneTransforms(rig: Rig, pose: Pose): BoneTransform[] {
  return rig.joints.map((j) => {
    const p = pose[j.id];
    const q = eulerZYXToQuat(p.rotate.x, p.rotate.y, p.rotate.z);
    return {
      id: j.id,
      parent: j.parent,
      position: [r(j.pivot.x + p.translate.x), r(j.pivot.y + p.translate.y), r((j.pivot.z ?? 0) + p.translate.z)],
      rotation: [r(q[0], 5), r(q[1], 5), r(q[2], 5), r(q[3], 5)],
      scale: [r(p.scale.x), r(p.scale.y), r(p.scale.z)],
      visible: p.visible,
    };
  });
}

export { worldAngleZ };
