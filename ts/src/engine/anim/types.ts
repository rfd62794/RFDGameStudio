// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
export const PROFILES = ['humanoid', 'quadruped', 'bird', 'fish', 'serpent', 'blob', 'prop'] as const;
export type Profile = (typeof PROFILES)[number];

export type Role = string;

export const FIXED_ROLES = [
  'core', 'head', 'jaw', 'arm_l', 'arm_r', 'hand_l', 'hand_r',
  'leg_l', 'leg_r', 'leg_fl', 'leg_fr', 'leg_bl', 'leg_br',
  'tail', 'wing_l', 'wing_r', 'fin', 'lid',
] as const;

export function isValidRole(role: string): boolean {
  return (FIXED_ROLES as readonly string[]).includes(role) || /^segment_[1-9]\d*$/.test(role);
}

export const REQUIRED_CLIPS = [
  'idle', 'walk', 'enter', 'attack_melee', 'attack_ranged', 'guard',
  'skill', 'hit', 'part_destroyed', 'faint', 'victory',
] as const;
export const PROP_REQUIRED_CLIPS = ['idle', 'open', 'close', 'shake'] as const;

export function requiredClipsFor(profile: Profile): readonly string[] {
  return profile === 'prop' ? PROP_REQUIRED_CLIPS : REQUIRED_CLIPS;
}

export interface Vec3 { x: number; y: number; z: number }

export interface JointShape {
  kind: 'ellipse' | 'rect';
  w: number;
  h: number;
  dx?: number;
  dy?: number;
  fill?: string;
}

export interface Joint {
  id: string;
  role: Role;
  parent: string | null;
  /** rest position of this joint's pivot, relative to the parent pivot (design units; root: absolute in the design box) */
  pivot: { x: number; y: number; z?: number };
  /** rest-pose end point of the part, relative to its own pivot; used for bounds checks */
  tip?: { x: number; y: number };
  /** optional simple drawing used by the preview only */
  shape?: JointShape;
}

export interface Rig {
  id: string;
  profile: Profile;
  /** design box, origin top-left, y down */
  box: { w: number; h: number };
  /** joints listed parents-first; list order is draw order */
  joints: Joint[];
}

export type Ease = 'linear' | 'in' | 'out' | 'inOut' | 'hold' | 'overshoot';

export const CHANNELS = ['rotate', 'rotateX', 'rotateY', 'x', 'y', 'z', 'scale'] as const;
export type Channel = (typeof CHANNELS)[number];

export type Keyframe = { t: number; ease?: Ease } & Partial<Record<Channel, number>>;
export interface Wave { amp: number; cycles: number; phase?: number; jitter?: number }
export type WaveSet = Partial<Record<Channel, Wave>>;

export interface ClipEvent { t: number; name: string }

export interface Clip {
  clip: string;
  duration: number;
  loop: boolean;
  /** one-shot clips only: the mixer keeps the final pose until cleared */
  holdEnd?: boolean;
  tracks?: Record<Role, Keyframe[]>;
  waves?: Record<Role, WaveSet>;
  events?: ClipEvent[];
}

export interface ClipSet {
  profile: Profile;
  clips: Record<string, Clip>;
  /** names with no sensible clip for this profile, mapped to the nearest one */
  aliases?: Record<string, string>;
}

export interface JointPose {
  rotate: Vec3;
  translate: Vec3;
  scale: Vec3;
  visible: boolean;
}

export type Pose = Record<string, JointPose>;

export type PartState = 'ok' | 'drooped' | 'hidden';
export type PartStates = Partial<Record<Role, PartState>>;
