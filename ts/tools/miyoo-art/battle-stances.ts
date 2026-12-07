/**
 * The fighting stances as joint coordinates on the wide battle design canvas.
 * The figure faces right. Arm vectors are screen vectors from joint to joint;
 * leg vectors are added to each brand's own standing knee and foot unless the
 * stance names fixed canvas points.
 */
import type { Slot } from './parts';
import type { Point } from './shapes';

export type BattleStanceName =
  | 'guard' | 'jab' | 'cross' | 'kick' | 'ram' | 'duck' | 'hit' | 'struck' | 'down' | 'triumph';

type SideName = 'left' | 'right';

interface ArmShift {
  elbow: Point;
  wrist: Point;
}

interface LegShift {
  knee: Point;
  foot: Point;
  /** The points are canvas points, not offsets from the brand's standing leg. */
  fixed?: boolean;
}

export interface BattleStance {
  torso: { at: Point; turn: number; yaw: number };
  head: { turn: number; shift: Point };
  arms: Record<SideName, ArmShift>;
  legs: Record<SideName, LegShift>;
  order: Slot[];
  shadow: { x: number; half: number };
}

const ORDERS: Record<string, Slot[]> = {
  S: ['left_leg', 'right_leg', 'chest', 'left_arm', 'right_arm', 'head'],
  H: ['left_leg', 'right_leg', 'chest', 'head', 'left_arm', 'right_arm'],
  C: ['left_leg', 'right_leg', 'right_arm', 'chest', 'head', 'left_arm'],
  R: ['left_arm', 'left_leg', 'right_leg', 'chest', 'head', 'right_arm'],
  D: ['right_arm', 'right_leg', 'left_arm', 'chest', 'left_leg', 'head'],
  K: ['right_arm', 'left_leg', 'right_leg', 'chest', 'left_arm', 'head'],
};

const stance = (
  torso: [number, number, number, number?],
  head: [number, number, number],
  leftArm: [number, number, number, number],
  rightArm: [number, number, number, number],
  leftLeg: [number, number, number, number],
  rightLeg: [number, number, number, number],
  order: keyof typeof ORDERS,
  shadow: [number, number],
): BattleStance => ({
  torso: { at: [torso[0], torso[1]], turn: torso[2], yaw: torso[3] ?? 1 },
  head: { turn: head[0], shift: [head[1], head[2]] },
  arms: {
    left: { elbow: [leftArm[0], leftArm[1]], wrist: [leftArm[2], leftArm[3]] },
    right: { elbow: [rightArm[0], rightArm[1]], wrist: [rightArm[2], rightArm[3]] },
  },
  legs: {
    left: { knee: [leftLeg[0], leftLeg[1]], foot: [leftLeg[2], leftLeg[3]] },
    right: { knee: [rightLeg[0], rightLeg[1]], foot: [rightLeg[2], rightLeg[3]] },
  },
  order: ORDERS[order],
  shadow: { x: shadow[0], half: shadow[1] },
});

export const BATTLE_STANCES: Record<BattleStanceName, BattleStance> = {
  guard: stance(
    [122, 150, 5, 0.9], [5, 4, 4],
    [-26, 34, 24, -32], [30, 36, 14, -40],
    [-16, 8, -18, 0], [18, 6, 22, 0],
    'H', [130, 106],
  ),
  jab: stance(
    [142, 148, 9, 0.86], [7, 6, 3],
    [-24, 34, 22, -30], [48, -14, 46, -12],
    [-8, 10, -20, 0], [28, 8, 34, 0],
    'H', [140, 112],
  ),
  cross: stance(
    [170, 160, 18, 0.66], [12, 8, -2],
    [54, 18, 62, -4], [26, 44, 8, -14],
    [16, 18, -14, 0], [50, 14, 46, 0],
    'C', [155, 122],
  ),
  /** A right-leg front kick; the same pose serves either leg's move. */
  kick: stance(
    [132, 152, 7, 0.9], [6, 5, 2],
    [-24, 32, 22, -32], [28, 32, 12, -38],
    [-18, 10, -16, 0], [38, -8, 82, -72],
    'H', [138, 112],
  ),
  ram: stance(
    [152, 176, 26, 0.9], [14, 4, 6],
    [-44, 4, -24, -36], [38, 20, 44, -10],
    [-8, 26, -46, 0], [54, 22, 46, 0],
    'R', [140, 128],
  ),
  duck: stance(
    [134, 194, 14, 0.94], [8, 8, 14],
    [-28, 28, 24, -30], [24, 32, 6, -40],
    [-30, 28, -20, 0], [34, 26, 22, 0],
    'H', [132, 112],
  ),
  hit: stance(
    [102, 150, -20], [-30, -6, 5],
    [-36, 26, -34, 4], [44, -4, 26, -32],
    [-30, 10, -34, 0], [14, -6, 18, -26],
    'S', [112, 108],
  ),
  struck: stance(
    [112, 150, -12], [-26, -4, 2],
    [-38, 14, -32, -16], [-26, 32, -30, 14],
    [-24, 8, -26, 0], [8, 2, 8, 0],
    'K', [118, 104],
  ),
  down: {
    ...stance(
      [124, 244, -86, 0.9], [-68, -12, 14],
      [-40, -14, -42, -6], [40, -14, 36, 22],
      [0, 0, 0, 0], [0, 0, 0, 0],
      'D', [136, 172],
    ),
    legs: {
      left: { fixed: true, knee: [232, 276], foot: [290, 302] },
      right: { fixed: true, knee: [218, 196], foot: [252, 302] },
    },
  },
  triumph: stance(
    [128, 140, 0], [-9, 0, 0],
    [-36, 22, 8, 34], [27, -17, 1, -40],
    [-11, 0, -20, 0], [11, 0, 20, 0],
    'S', [128, 112],
  ),
};

export const STANCE_NAMES = Object.keys(BATTLE_STANCES) as BattleStanceName[];
