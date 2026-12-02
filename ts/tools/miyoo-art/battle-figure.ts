/** Places the twelve registered parts in the wide battle stances. */
import { handTurn, type ArmJoints, type Side } from './arms';
import type { BattleStance } from './battle-stances';
import { LEGS, type LegJoints } from './legs';
import type { ArmPart, LegPart, Part, Slot } from './parts';
import {
  add, along, begin, placed, placedSquash, rotate, type Point, type Surface,
} from './shapes';
import { HIPS, SHOULDERS } from './torsos';

const MIDDLE = 128;
const FLOOR = 302;

type SideName = 'left' | 'right';

export interface BattlePlaced {
  content: string;
  anchors: Record<string, Point>;
}

/** Where a point of the yaw-squashed torso is, in design units. */
function onTorso({ torso }: BattleStance, point: Point): Point {
  return add(torso.at, rotate([point[0] * torso.yaw, point[1]], torso.turn));
}

const sideOf = (slot: Slot): SideName => (slot.startsWith('left') ? 'left' : 'right');
const isArm = (part: Part): part is ArmPart => part.slot === 'left_arm' || part.slot === 'right_arm';
const outwards = (side: SideName): Side => (side === 'left' ? -1 : 1);

function armJoints(stance: BattleStance, side: SideName): ArmJoints {
  const shift = stance.arms[side];
  const shoulder = onTorso(stance, SHOULDERS[side]);
  const elbow = add(shoulder, shift.elbow);
  return { shoulder, elbow, wrist: add(elbow, shift.wrist) };
}

function legJoints(stance: BattleStance, part: LegPart): LegJoints {
  const side = sideOf(part.slot);
  const out = outwards(side);
  const { stance: standing, drop } = LEGS[part.brand];
  const shift = stance.legs[side];
  const hip = onTorso(stance, HIPS[side]);
  if (shift.fixed) {
    return { hip, knee: shift.knee, foot: [shift.foot[0], shift.foot[1] - drop] };
  }
  return {
    hip,
    knee: [
      MIDDLE + out * standing.knee[0] + shift.knee[0],
      standing.knee[1] - 5 + shift.knee[1],
    ],
    foot: [
      MIDDLE + out * standing.foot + shift.foot[0],
      FLOOR - drop + shift.foot[1],
    ],
  };
}

/** `part` in `stance`, drawn with the surface and ink rules of one output size. */
export function placeBattle(
  part: Part,
  stance: BattleStance,
  surface: Surface,
  ink: number,
  details: boolean,
): BattlePlaced {
  begin(surface, ink, details);
  if (part.slot === 'head') {
    const centre = add(onTorso(stance, [0, -76]), stance.head.shift);
    return {
      content: placed(centre, stance.head.turn, () => part.draw()),
      anchors: { middle: centre },
    };
  }
  if (part.slot === 'chest') {
    const content = placedSquash(stance.torso.at, stance.torso.turn, stance.torso.yaw, () => part.draw().content);
    return { content, anchors: { middle: onTorso(stance, [0, 0]) } };
  }
  if (isArm(part)) {
    const side = sideOf(part.slot);
    const joints = armJoints(stance, side);
    return {
      content: part.draw(joints),
      anchors: {
        middle: along(joints.shoulder, joints.wrist, 0.5),
        hand: add(joints.wrist, rotate([0, 14], handTurn(outwards(side), joints))),
      },
    };
  }
  const joints = legJoints(stance, part);
  return {
    content: part.draw(joints),
    anchors: {
      middle: along(joints.hip, joints.foot, 0.55),
      foot: joints.foot,
    },
  };
}

/** A soft oval shadow for one stance, centred and widened from its table entry. */
export function battleShadow(stance: BattleStance): string {
  const { x, half } = stance.shadow;
  return `<ellipse cx="${x}" cy="${FLOOR + 4}" rx="${half}" ry="13" fill="#05080b" fill-opacity="0.52"/>`
    + `<ellipse cx="${x}" cy="${FLOOR + 2}" rx="${Math.round(half * 0.72)}" ry="7" fill="#05080b" fill-opacity="0.28"/>`;
}
