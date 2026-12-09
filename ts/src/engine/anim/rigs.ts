// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { Joint, JointShape, Profile, Rig } from './types';

const BOX = { w: 100, h: 100 };

function j(
  id: string, role: string, parent: string | null, x: number, y: number,
  tip: [number, number], shape: JointShape,
): Joint {
  return { id, role, parent, pivot: { x, y }, tip: { x: tip[0], y: tip[1] }, shape };
}
const ell = (w: number, h: number, dx: number, dy: number, fill: string): JointShape => ({ kind: 'ellipse', w, h, dx, dy, fill });
const box = (w: number, h: number, dx: number, dy: number, fill: string): JointShape => ({ kind: 'rect', w, h, dx, dy, fill });

const humanoid: Rig = {
  id: 'demo_humanoid', profile: 'humanoid', box: BOX,
  joints: [
    j('core', 'core', null, 50, 54, [0, 14], box(22, 30, -11, -16, '#5b7fc7')),
    j('leg_l', 'leg_l', 'core', -6, 14, [0, 26], box(8, 26, -4, 0, '#3d5a99')),
    j('leg_r', 'leg_r', 'core', 6, 14, [0, 26], box(8, 26, -4, 0, '#3d5a99')),
    j('arm_l', 'arm_l', 'core', -12, -12, [0, 16], box(7, 16, -3.5, 0, '#7a9be0')),
    j('hand_l', 'hand_l', 'arm_l', 0, 16, [0, 5], ell(7, 7, 0, 2, '#f0c9a0')),
    j('head', 'head', 'core', 0, -16, [0, -16], ell(18, 18, 0, -9, '#f0c9a0')),
    j('arm_r', 'arm_r', 'core', 12, -12, [0, 16], box(7, 16, -3.5, 0, '#7a9be0')),
    j('hand_r', 'hand_r', 'arm_r', 0, 16, [0, 5], ell(7, 7, 0, 2, '#f0c9a0')),
  ],
};

const quadruped: Rig = {
  id: 'demo_quadruped', profile: 'quadruped', box: BOX,
  joints: [
    j('core', 'core', null, 50, 52, [0, 12], ell(56, 26, 0, 0, '#a8744a')),
    j('leg_bl', 'leg_bl', 'core', -20, 8, [0, 28], box(8, 28, -4, 0, '#7d5334')),
    j('leg_br', 'leg_br', 'core', -12, 10, [0, 28], box(8, 28, -4, 0, '#7d5334')),
    j('tail', 'tail', 'core', -28, -4, [-18, -8], box(20, 5, -20, -2.5, '#7d5334')),
    j('leg_fl', 'leg_fl', 'core', 14, 10, [0, 28], box(8, 28, -4, 0, '#7d5334')),
    j('leg_fr', 'leg_fr', 'core', 22, 8, [0, 28], box(8, 28, -4, 0, '#7d5334')),
    j('head', 'head', 'core', 28, -8, [14, -2], ell(18, 14, 8, 0, '#c08a5c')),
    j('jaw', 'jaw', 'head', 8, 4, [10, 2], box(12, 4, 0, 0, '#8c5e3c')),
  ],
};

const bird: Rig = {
  id: 'demo_bird', profile: 'bird', box: BOX,
  joints: [
    j('core', 'core', null, 50, 50, [0, 14], ell(34, 28, 0, 0, '#d9534f')),
    j('leg_l', 'leg_l', 'core', -4, 12, [0, 22], box(3, 22, -1.5, 0, '#f0ad4e')),
    j('leg_r', 'leg_r', 'core', 6, 12, [0, 22], box(3, 22, -1.5, 0, '#f0ad4e')),
    j('tail', 'tail', 'core', -16, 2, [-16, 6], box(18, 7, -18, -3, '#a83a37')),
    j('wing_l', 'wing_l', 'core', -2, -8, [-6, 20], ell(10, 24, -4, 10, '#b84440')),
    j('head', 'head', 'core', 14, -12, [8, -12], ell(14, 14, 3, -6, '#e0605c')),
    j('wing_r', 'wing_r', 'core', 2, -8, [6, 20], ell(10, 24, 4, 10, '#b84440')),
  ],
};

const fish: Rig = {
  id: 'demo_fish', profile: 'fish', box: BOX,
  joints: [
    j('core', 'core', null, 50, 50, [0, 0], ell(48, 26, 0, 0, '#3aa6b9')),
    j('tail', 'tail', 'core', -22, 0, [-16, 0], box(18, 20, -18, -10, '#2a7f8e')),
    j('fin', 'fin', 'core', 0, -12, [0, -12], box(14, 12, -7, -12, '#2a7f8e')),
    j('head', 'head', 'core', 20, 0, [10, 0], ell(18, 18, 6, 0, '#4fbad0')),
    j('jaw', 'jaw', 'head', 8, 4, [8, 3], box(10, 4, 0, 0, '#2a7f8e')),
  ],
};

const serpentJoints: Joint[] = [
  j('core', 'core', null, 70, 56, [0, 0], ell(16, 14, 0, 0, '#5da35d')),
];
['segment_1', 'segment_2', 'segment_3', 'segment_4'].forEach((id, i) => {
  serpentJoints.push(j(id, id, i === 0 ? 'core' : `segment_${i}`, -12, 0, [-6, 0], ell(14 - i, 12 - i, -6, 0, i % 2 ? '#4a8c4a' : '#5da35d')));
});
serpentJoints.push(j('tail', 'tail', 'segment_4', -12, 0, [-12, 0], ell(14, 5, -7, 0, '#3f7a3f')));
serpentJoints.push(j('head', 'head', 'core', 10, -2, [8, 0], ell(16, 12, 4, 0, '#6cb86c')));
serpentJoints.push(j('jaw', 'jaw', 'head', 6, 4, [8, 2], box(10, 3, 0, 0, '#3f7a3f')));
const serpent: Rig = { id: 'demo_serpent', profile: 'serpent', box: BOX, joints: serpentJoints };

const blob: Rig = {
  id: 'demo_blob', profile: 'blob', box: BOX,
  joints: [
    j('core', 'core', null, 50, 62, [0, 0], ell(48, 36, 0, 0, '#8fd18f')),
    j('head', 'head', 'core', 0, -14, [0, -6], ell(14, 12, 0, -3, '#a9e0a9')),
    j('lid', 'lid', 'head', 0, -2, [0, -4], box(16, 5, -8, -5, '#5ea35e')),
    j('jaw', 'jaw', 'core', 0, 10, [0, 6], box(22, 5, -11, 0, '#4f8d4f')),
  ],
};

const prop: Rig = {
  id: 'demo_prop', profile: 'prop', box: BOX,
  joints: [
    j('core', 'core', null, 50, 66, [0, 12], box(46, 28, -23, -14, '#9c6b3a')),
    j('lid', 'lid', 'core', -23, -14, [46, 0], box(46, 8, 0, -8, '#c08a50')),
  ],
};

export const DEMO_RIGS: Record<Profile, Rig> = { humanoid, quadruped, bird, fish, serpent, blob, prop };
