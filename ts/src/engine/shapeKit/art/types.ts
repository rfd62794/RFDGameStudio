/**
 * Data shapes of the art library. An asset is a data file (YAML, compiled to
 * these plain objects); code only implements form types and renderers.
 *
 * Asset space: x to the right, y up, z toward the viewer, in design units.
 * The 2D renderer is an orthographic front view of that space.
 */

import type { Pt } from '../../artGen/primitives';

/** Quality tier: 0 mark, 1 flat, 2 shaded, 3 detailed, 4 showcase. */
export type Tier = 0 | 1 | 2 | 3 | 4;

export const TIERS: readonly Tier[] = [0, 1, 2, 3, 4];
export const TIER_NAMES: Record<Tier, string> = {
  0: 'q0 mark', 1: 'q1 flat', 2: 'q2 shaded', 3: 'q3 detailed', 4: 'q4 showcase',
};
export type TierName = 'q0' | 'q1' | 'q2' | 'q3' | 'q4';

export type ArtKind =
  | 'humanoid' | 'part' | 'creature' | 'prop' | 'structure' | 'nature' | 'item' | 'icon' | 'tile'
  | 'texture';

export type Vec = readonly number[];
export type Vec3 = [number, number, number];

/** Forms with both a 2D and a 3D meaning. */
export type Form3D =
  | { type: 'box'; at?: Vec; size: Vec3; turn?: number; round?: number }
  | { type: 'ellipsoid'; at?: Vec; size: Vec3; turn?: number; power?: number }
  | { type: 'taper'; points: Vec[]; radii: number[]; smooth?: boolean }
  | { type: 'extrude'; at?: Vec; points: Vec[]; depth: number; smooth?: boolean; tension?: number }
  | { type: 'lathe'; at?: Vec; profile: Vec[]; smooth?: boolean };

/** Flat layers: outlines, patches and detail a projection cannot give. */
export type View2D =
  | { type: 'poly'; points: Vec[]; smooth?: boolean; tension?: number }
  | { type: 'oval'; at: Vec; size: Vec; turn?: number }
  | { type: 'ngon'; at: Vec; r: number; n: number; turn?: number; scale?: Vec }
  | { type: 'star'; at: Vec; r: [number, number]; n: number; turn?: number }
  | { type: 'line'; points: Vec[]; width: number; smooth?: boolean; ink?: boolean }
  | { type: 'eye'; at: Vec; r: number; iris?: string; look?: Vec; style?: 'round' | 'slit' | 'dot' }
  | { type: 'glow'; at: Vec; r: number }
  | { type: 'scales'; area: [number, number, number, number]; size: number; width?: number }
  | { type: 'feathers'; area: [number, number, number, number]; size: number; width?: number }
  | { type: 'tufts'; points: Vec[]; count: number; size: number; turn?: number; width?: number }
  | { type: 'dots'; points: Vec[]; r: number; count?: number }
  | { type: 'speckle'; area: [number, number, number, number]; count: number; r: [number, number] }
  | { type: 'stripes'; area: [number, number, number, number]; count: number; width: number; turn?: number }
  | { type: 'bricks'; area: [number, number, number, number]; size: [number, number]; width?: number }
  | { type: 'grain'; area: [number, number, number, number]; count: number; width?: number }
  | { type: 'hexes'; area: [number, number, number, number]; r: number; width?: number }
  /** A texture file tiled across the part this layer is clipped to. */
  | { type: 'fill'; texture: string; scale?: number };

export interface Repeat {
  count: number;
  /** Offset added per copy. */
  step?: Vec;
  /** Degrees turned per copy, about `pivot`. */
  turn?: number;
  pivot?: Vec;
  /** Size factor per copy, about `pivot`. */
  scale?: number;
}

export interface Part {
  id: string;
  joint?: string;
  /** Joint the mirrored copy hangs from; it must sit at the mirrored place. */
  mirror_joint?: string;
  form?: Form3D;
  view2d?: View2D;
  /** Reuse another asset by id. */
  use?: {
    asset: string;
    at?: Vec;
    scale?: number;
    flip?: boolean;
    turn?: number;
    /** Palette variant of the reused asset. */
    variant?: string;
  };
  /** Palette role or #rrggbb. */
  paint?: string;
  /** -1..1: darken (negative) or lighten (positive) the paint. */
  tone?: number;
  tier?: TierName;
  max_tier?: TierName;
  /** Single colour: no cel shading. */
  flat?: boolean;
  /** Thin inner outline. */
  edge?: boolean;
  /** Part of the thick outer silhouette line. */
  sil?: boolean;
  /** Keeps one shadow shape at q1. */
  major?: boolean;
  opacity?: number;
  /** Also draw a copy mirrored across the joint's x = 0. */
  mirror?: boolean;
  /** Tone shift of the mirrored copy. */
  mirror_tone?: number;
  repeat?: Repeat;
  /** Poses the part appears in (default all). */
  in?: string[];
  /** Poses the part is hidden in. */
  out?: string[];
  /** Layers clipped to this part (textures and markings). */
  tex?: Part[];
}

/**
 * What a joint is for, so animation can attach by role. `_l` and `_r` are the
 * subject's own left and right.
 */
export type JointRole =
  | 'core' | 'head' | 'jaw' | 'arm_l' | 'arm_r' | 'hand_l' | 'hand_r' | 'leg_l' | 'leg_r'
  | 'leg_fl' | 'leg_fr' | 'leg_bl' | 'leg_br' | 'tail' | 'wing_l' | 'wing_r' | 'fin' | 'lid'
  | `segment_${number}`;

/** The body plan an animation set is written for. */
export type Profile = 'humanoid' | 'quadruped' | 'bird' | 'fish' | 'serpent' | 'blob' | 'prop';

export interface Joint {
  parent?: string;
  /** Pivot, relative to the parent joint. Parts of the joint rotate about it. */
  at: Vec;
  role?: JointRole;
}

/** A posed joint in screen space, for hosts that animate the shape list. */
export interface JointInfo {
  /** Path through reused assets, for example "arm_left/elbow". */
  id: string;
  parent?: string;
  role?: JointRole;
  pivot: Pt;
}

export interface JointPose {
  /** Degrees about z (a number) or about [x, y, z]. */
  rotate?: number | Vec3;
  move?: Vec;
  /** One factor, or [x, y] for squash and stretch. */
  scale?: number | [number, number];
}

export type Palette = Record<string, string>;

/** q4 backing: which particles float around the subject. */
export type Particles = 'spark' | 'leaf' | 'bubble' | 'ember' | 'snow' | 'none';

export interface Provenance {
  method: 'code';
  ai_image_model: false;
  author: string;
  licence: string;
}

export type View = 'front' | 'left' | 'right' | 'back';

/** How a view was obtained, best first. */
export type ViewSource = 'authored' | 'projected' | 'mirrored' | 'fallback';

export interface ViewSpec {
  /** Authored layers that replace the asset's own for this view. */
  parts?: Part[];
  /** Ids of the asset's own parts drawn on top of the authored layers. */
  reuse?: string[];
  /** Joints that sit elsewhere in this view; names and roles stay the same. */
  joints?: Record<string, Joint>;
  /** Declare that this view is the mirror of the facing view (symmetric assets only). */
  mirror?: boolean;
  /** false: the projection of the 3D forms is not good enough to use. */
  project?: boolean;
}

export interface ViewsDef {
  /** The view the asset's own layers draw (default front). */
  facing?: View;
  /** Left and right halves match, so a side view may be mirrored. */
  symmetric?: boolean;
  front?: ViewSpec;
  left?: ViewSpec;
  right?: ViewSpec;
  back?: ViewSpec;
}

/** One compiled asset file. */
export interface AssetDef {
  asset: string;
  version: number;
  kind: ArtKind;
  name: string;
  body_plan: string;
  profile: Profile;
  tags?: string[];
  seed: number;
  design: { width: number; height: number; origin: [number, number] };
  /** Named points in asset space; `pivot` defaults to the origin. */
  anchors?: Record<string, Vec>;
  /** Line width multiplier; default follows the design size. */
  line?: number;
  ground?: { rx: number; ry?: number; at?: Vec };
  particles?: Particles;
  /** The two or three palette roles q0 is allowed to use. */
  mark: string[];
  palettes: Record<string, Palette>;
  skeleton?: Record<string, Joint>;
  parts: Part[];
  views?: ViewsDef;
  poses: Record<string, Record<string, JointPose>>;
  provenance: Provenance;
}

/** [x0, y0, x1, y1] in screen (SVG) units. */
export type Box = readonly [number, number, number, number];

export interface Shape {
  d: string;
  box: Box;
}

/**
 * One entry of a resolved 2D shape list, in SVG coordinates with colours
 * resolved. A host without the form code can draw this list directly.
 */
export interface Op {
  /** form: shaded volume; flat: single colour; line: stroke; glow: soft light. */
  k: 'form' | 'flat' | 'line' | 'glow';
  d: string;
  box: Box;
  /** #rrggbb */
  c: string;
  /** Lowest and highest tier that draw this entry. */
  min: Tier;
  max: Tier;
  /** Id of the joint the entry hangs from. */
  j: string;
  /** Stroke width of a line. */
  w?: number;
  o?: number;
  edge?: boolean;
  sil?: boolean;
  ink?: boolean;
  major?: boolean;
  /** form, flat: entries clipped to this shape. */
  tex?: Op[];
}

export interface Drawing {
  asset: string;
  pose: string;
  variant: string;
  view: View;
  viewSource: ViewSource;
  width: number;
  height: number;
  /** Line width unit in design units. */
  unit: number;
  ground?: Shape;
  particles: Particles;
  seed: number;
  /** Colours q0 may use. */
  mark: string[];
  anchors: Record<string, Pt>;
  profile: Profile;
  joints: JointInfo[];
  ops: Op[];
}
