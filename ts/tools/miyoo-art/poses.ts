/**
 * The three poses as joint coordinates, and where each part lands in one of
 * them. All brands share the shoulders, hips and head, so any chimera fits
 * together in any pose.
 *
 * Coordinates are design units on a 256 x 320 canvas, the Miyoo's "hero" size,
 * so one unit is one pixel there.
 */
import { handTurn, type ArmJoints, type Side } from './arms';
import { LEGS, type LegJoints } from './legs';
import type { ArmPart, LegPart, Part, Slot } from './parts';
import { add, along, begin, placed, rotate, type Point } from './shapes';
import { HIPS, NECK, SHOULDERS } from './torsos';

export const CANVAS = { width: 256, height: 320 };
/** The floor every foot stands on. */
export const GROUND = 302;
/** No part comes nearer than this to the edge of the canvas. */
export const MARGIN = 8;
const MIDDLE = CANVAS.width / 2;

/** Back to front. Arms join the torso at its edge, so they leave the chest clear. */
export const DRAW_ORDER: Slot[] = ['left_leg', 'right_leg', 'chest', 'left_arm', 'right_arm', 'head'];
export const REVEAL_ORDER: Slot[] = ['head', 'chest', 'left_arm', 'right_arm', 'left_leg', 'right_leg'];
/** The names of these slots go left of the figure, the others right. */
export const LEFT_COLUMN: Slot[] = ['head', 'left_arm', 'left_leg'];

type SideName = 'left' | 'right';

/** The elbow measured from the shoulder and the wrist from the elbow: outward, down. */
interface ArmPose { elbow: Point; wrist: Point }

interface LegPose {
  /** Added to the brand's standing knee: outward, down. */
  knee: Point;
  /** Added to how far out the brand's standing foot is. */
  foot: number;
}

export interface Pose {
  torso: { at: Point; turn: number };
  head: { turn: number; shift: Point };
  arms: Record<SideName, ArmPose>;
  legs: Record<SideName, LegPose>;
  /** Colour of the ring on the floor. */
  floor: string;
  crouched: boolean;
  /** Where the chest's line ends, if not at the torso's usual point. */
  chestLabel?: Point;
  /** How far above or below its anchor a name would like to be. */
  nameShift: Partial<Record<Slot, number>>;
}

const HANG: ArmPose = { elbow: [26, 41], wrist: [4, 41] };

export const POSES: Record<'idle' | 'beaten' | 'triumph', Pose> = {
  /** Standing, arms held away from the body. */
  idle: {
    torso: { at: [MIDDLE, 140], turn: 0 },
    head: { turn: 0, shift: [0, 0] },
    arms: { left: HANG, right: HANG },
    legs: { left: { knee: [0, 0], foot: 0 }, right: { knee: [0, 0], foot: 0 } },
    floor: '#6d869d',
    crouched: false,
    nameShift: { chest: -48 },
  },
  /** The player won: knees buckled, slumped to one side, head hanging, arms limp. */
  beaten: {
    torso: { at: [MIDDLE - 7, 174], turn: -11 },
    head: { turn: -24, shift: [-8, 12] },
    arms: { left: { elbow: [18, 36], wrist: [8, 32] }, right: { elbow: [24, 36], wrist: [2, 32] } },
    legs: { left: { knee: [24, 22], foot: 20 }, right: { knee: [22, 20], foot: 16 } },
    floor: '#43c466',
    crouched: true,
    nameShift: { head: -22, chest: -56 },
  },
  /** The player lost: wide stance, one arm thrust high, the other on the hip. */
  triumph: {
    torso: { at: [MIDDLE, 140], turn: 0 },
    head: { turn: -9, shift: [0, 0] },
    arms: { left: { elbow: [36, 22], wrist: [-8, 34] }, right: { elbow: [27, -17], wrist: [1, -40] } },
    legs: { left: { knee: [11, 0], foot: 20 }, right: { knee: [11, 0], foot: 20 } },
    floor: '#f0503f',
    crouched: false,
    chestLabel: [24, -26],
    nameShift: { chest: 34 },
  },
};

/** Where a point of the torso is, in a pose. */
function onTorso({ torso }: Pose, point: Point): Point {
  return add(torso.at, rotate(point, torso.turn));
}

const sideOf = (slot: Slot): SideName => (slot.startsWith('left') ? 'left' : 'right');
const isArm = (part: Part): part is ArmPart => part.slot === 'left_arm' || part.slot === 'right_arm';
const outwards = (side: SideName): Side => (side === 'left' ? -1 : 1);

function armJoints(pose: Pose, side: SideName): ArmJoints {
  const out = outwards(side);
  const { elbow: [ex, ey], wrist: [wx, wy] } = pose.arms[side];
  const shoulder = onTorso(pose, SHOULDERS[side]);
  const elbow = add(shoulder, [out * ex, ey]);
  return { shoulder, elbow, wrist: add(elbow, [out * wx, wy]) };
}

function legJoints(pose: Pose, part: LegPart): LegJoints {
  const side = sideOf(part.slot);
  const out = outwards(side);
  const { stance, drop } = LEGS[part.brand];
  const { knee, foot } = pose.legs[side];
  // The brand's standing knee height was drawn for a floor a little lower down.
  const ky = stance.knee[1] - 5 + knee[1];
  return {
    hip: onTorso(pose, HIPS[side]),
    knee: [MIDDLE + out * (stance.knee[0] + knee[0]), ky],
    foot: [MIDDLE + out * (stance.foot + foot), GROUND - drop],
  };
}

export interface Placed {
  content: string;
  /** Named points on the part, in design units; `label` ends the line from its name. */
  anchors: Record<string, Point> & { label: Point };
  /** The joint the part turns about. */
  pivot: Point;
}

/** `part` in `pose`. */
export function place(part: Part, pose: Pose): Placed {
  begin(part.surface);
  if (part.slot === 'head') {
    const centre = add(onTorso(pose, [0, -76]), pose.head.shift);
    const on = (point: Point) => add(centre, rotate(point, pose.head.turn));
    const neck = on([0, 26]);
    return {
      content: placed(centre, pose.head.turn, () => part.draw()),
      anchors: { label: on([-20, 2]), neck },
      pivot: neck,
    };
  }
  if (part.slot === 'chest') {
    let label: Point = [0, 0];
    const content = placed(pose.torso.at, pose.torso.turn, () => {
      const drawn = part.draw();
      label = drawn.label;
      return drawn.content;
    });
    const neck = onTorso(pose, NECK);
    return {
      content,
      anchors: {
        label: onTorso(pose, pose.chestLabel ?? label),
        neck,
        shoulder_left: onTorso(pose, SHOULDERS.left),
        shoulder_right: onTorso(pose, SHOULDERS.right),
        hip_left: onTorso(pose, HIPS.left),
        hip_right: onTorso(pose, HIPS.right),
      },
      pivot: neck,
    };
  }
  if (isArm(part)) {
    const side = sideOf(part.slot);
    const joints = armJoints(pose, side);
    return {
      content: part.draw(joints),
      anchors: {
        label: along(joints.elbow, joints.wrist, 0.45),
        ...joints,
        hand: add(joints.wrist, rotate([0, 14], handTurn(outwards(side), joints))),
      },
      pivot: joints.shoulder,
    };
  }
  const joints = legJoints(pose, part);
  const [standing, crouched] = LEGS[part.brand].shin(outwards(sideOf(part.slot)), joints);
  return {
    content: part.draw(joints),
    anchors: {
      label: pose.crouched ? crouched : standing,
      ...joints,
      ground: [joints.foot[0], GROUND],
    },
    pivot: joints.hip,
  };
}
