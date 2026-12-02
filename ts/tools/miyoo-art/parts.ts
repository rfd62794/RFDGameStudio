/**
 * The twelve Chimera Wilds parts: each is a brand's head, torso, arm or leg,
 * with its own colours or extra shapes so that the part looks like its name.
 * The plain parts are scrap: duller, patched and scratched.
 */
import { arm, type ArmChange, type ArmJoints } from './arms';
import { head, neck } from './heads';
import { ankle, leg, type LegChange, type LegJoints } from './legs';
import { BRANDS, SURFACES, type Brand } from './palettes';
import {
  INK, SHADE, add, along, circle, clipped, line, poly, rivet, stroke, superellipse,
  type Palette, type Point, type Surface,
} from './shapes';
import { QUICKSILVER_OUTLINE, torso } from './torsos';

export type Slot = 'head' | 'chest' | 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg';

interface Made { slot: Slot; brand: Brand; palette: Palette; surface: Surface }
export interface HeadPart extends Made { slot: 'head'; draw(): string }
export interface ChestPart extends Made { slot: 'chest'; draw(): { content: string; label: Point } }
export interface ArmPart extends Made { slot: 'left_arm' | 'right_arm'; draw(j: ArmJoints): string }
export interface LegPart extends Made { slot: 'left_leg' | 'right_leg'; draw(j: LegJoints): string }
export type Part = HeadPart | ChestPart | ArmPart | LegPart;

const PATCH = '#8f897c';
const STEEL = '#d5dee7';
const HAZARD = '#f6bb2c';

/** A welded plate with three rivets, in a box of about 20 by 20 round `at`. */
function patch([x, y]: Point): string {
  return poly([[x - 10, y - 8], [x + 8, y - 11], [x + 11, y + 7], [x - 7, y + 10]], PATCH, 2)
    + [[-5, -4], [4, -6], [5, 4]].map(([dx, dy]) => rivet([x + dx, y + dy], 1.8, INK, 0)).join('');
}

/** A jagged crack or gouge through the points. */
function gouge(points: Point[]): string {
  return stroke(`M ${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ')}`, INK, 3);
}

/** A patch and a gouge on the limb piece from `a` to `b`. */
function wear(a: Point, b: Point): string {
  return patch(along(a, b, 0.5)) + gouge([along(a, b, 0.72, -7), along(a, b, 0.8, 1), along(a, b, 0.76, 7)]);
}

export type Extra = () => string;
const nothing: Extra = () => '';

export function headPart(brand: Brand, palette: Palette, extra: Extra = nothing): HeadPart {
  const surface = SURFACES[brand];
  return { slot: 'head', brand, palette, surface, draw: () => head(brand, palette) + extra() };
}

export function chestPart(brand: Brand, palette: Palette, extra: Extra = nothing): ChestPart {
  return {
    slot: 'chest',
    brand,
    palette,
    surface: SURFACES[brand],
    draw: () => torso(brand, palette, extra()),
  };
}

export function armPart(
  slot: ArmPart['slot'], brand: Brand, palette: Palette, change?: ArmChange,
): ArmPart {
  const side = slot === 'left_arm' ? -1 : 1;
  const surface = SURFACES[brand];
  return { slot, brand, palette, surface, draw: (j) => arm(brand, palette, side, j, change) };
}

export function legPart(
  slot: LegPart['slot'], brand: Brand, palette: Palette, change?: LegChange,
): LegPart {
  const side = slot === 'left_leg' ? -1 : 1;
  const surface = SURFACES[brand];
  return { slot, brand, palette, surface, draw: (j) => leg(brand, palette, side, j, change) };
}

const BONE: Palette = { light: '#fff6da', mid: '#d3bf90', dark: '#7a6140', glow: '#ff6a45' };
const RUST: Palette = { light: '#f0cd9a', mid: '#b4784a', dark: '#5c3620', glow: '#ff6a45' };
const SCRAP: Palette = { light: '#e6b88c', mid: '#ab6a41', dark: '#55301f', glow: '#e0d39a' };
const SALVAGE: Palette = { light: '#e3d6c4', mid: '#9d8672', dark: '#4e4034', glow: '#8fd6cc' };
const IRON: Palette = { light: '#eef2f7', mid: '#98a4b5', dark: '#434e61', glow: '#ffb02e' };
const CRAB: Palette = { light: '#ffa98c', mid: '#dc4631', dark: '#6f1b17', glow: '#ffd36e' };
const PILE: Palette = { light: '#fff2ad', mid: '#eeb01a', dark: '#7d5608', glow: '#fff6c2' };
const CARBON: Palette = { light: '#7fa9b8', mid: '#3c5f6f', dark: '#1d333f', glow: '#52ffd0' };
const SPRING: Palette = { light: '#efffb4', mid: '#7fcc3c', dark: '#2f6219', glow: '#fff27a' };

/** A carbon weave inside the slim torso, round its core. */
function weave(): string {
  const strands = [-80, -62, -44, -26, -8, 10, 28]
    .map((x) => stroke(`M ${x} -56 L ${x + 56} 48 M ${x + 56} -56 L ${x} 48`, '#52ffd0', 2))
    .join('');
  return clipped(QUICKSILVER_OUTLINE, strands)
    + circle([0, -16], 12, CARBON.dark, 2.5) + circle([0, -16], 6, CARBON.glow, 2);
}

const pileDriver: ArmChange = {
  // The piston stands out behind the elbow.
  behind: (_, { elbow, wrist }) => {
    const end = along(elbow, wrist, -0.5);
    return line(elbow, end, INK, 13) + line(elbow, end, STEEL, 8) + circle(end, 8, STEEL);
  },
  hand: (t) => poly(superellipse([0, 11], 24, 18, 5), SHADE)
    + [-12, 6].map((x) => poly([[x, -3], [x + 9, -3], [x - 1, 24], [x - 10, 24]], t.dark, 0)).join('')
    + poly(superellipse([0, 29], 26, 7, 4), STEEL),
};

const scrapArm: ArmChange = {
  over: ({ elbow, wrist }) => wear(elbow, wrist),
  // One claw is snapped short.
  hand: (t) => [[-13, 27], [0, 27], [13, 11]]
    .map(([off, reach]) => poly([[-5 + off * 0.3, 0], [off, reach], [5 + off * 0.3, 0]], t.glow, 2))
    .join(''),
};

/** A helmet square to the front: a visor right across it, a pod each side, one sight on top. */
function tacticalVisor(): string {
  const t = BRANDS.Quicksilver;
  return neck(t)
    + line([0, -26], [0, -43], INK, 9) + line([0, -26], [0, -43], t.mid, 5)
    + circle([0, -45], 6, t.glow)
    + [-1, 1].map((s) => poly(superellipse([s * 31, 0], 9, 14, 4), t.dark)).join('')
    + poly(superellipse([0, 0], 30, 28, 2.6), SHADE)
    + poly(superellipse([0, -3], 34, 10, 5), '#101a24')
    + poly(superellipse([0, -3], 28, 4.5, 4), t.glow, 2)
    + circle([13, -3], 6, '#ff5a4d', 2)
    + line([-11, 16], [11, 16], t.dark, 4);
}

/** By the part's id in `games/chimera_wilds/data.yaml`. */
export const PARTS: Record<string, Part> = {
  // Bone is not scaled.
  head_basic: {
    ...headPart('Mirefaith', BONE, () => gouge([[7, -30], [0, -21], [9, -15], [2, -6]]) + patch([-18, -20])),
    surface: 'plain',
  },
  head_tactical: { ...headPart('Quicksilver', BRANDS.Quicksilver), draw: tacticalVisor },
  head_iron: headPart('Tidalcapital', IRON, () => stroke('M -24 -20 Q 0 -30 24 -20', IRON.dark, 4)),
  chest_basic: chestPart('Mirefaith', RUST,
    () => patch([-24, -33]) + gouge([[16, -42], [22, -33], [17, -27], [24, -22]])),
  chest_heavy: chestPart('Icevault', BRANDS.Icevault,
    () => poly([[-40, 8], [0, 22], [40, 8], [38, 19], [0, 33], [-38, 19]], HAZARD, 2.5)),
  chest_light: chestPart('Quicksilver', CARBON, weave),
  arm_basic: armPart('left_arm', 'Trueflame', SCRAP, scrapArm),
  arm_pile: armPart('right_arm', 'Icevault', PILE, pileDriver),
  arm_grab: armPart('left_arm', 'Tidalcapital', CRAB),
  leg_basic: legPart('left_leg', 'Prismworks', SALVAGE, {
    over: (_, __, { knee, foot }) => wear(knee, foot),
  }),
  leg_sprint: legPart('right_leg', 'Trueflame', SPRING, {
    // A coil wound round the shin.
    over: (t, side, joints) => {
      const { knee } = joints;
      const heel = ankle(side, joints);
      return [0.3, 0.52, 0.74, 0.96].map((at) => {
        const from = along(knee, heel, at, -13);
        const to = along(knee, heel, at - 0.16, 13);
        return line(from, to, INK, 9) + line(from, to, t.glow, 4);
      }).join('');
    },
  }),
  leg_stomp: legPart('left_leg', 'Icevault', BRANDS.Icevault, {
    foot: (t, side, foot) => poly(superellipse(add(foot, [side * 4, 7]), 33, 13, 4), t.dark)
      + poly(superellipse(add(foot, [side * 4, 17]), 35, 5, 4), '#ff8f3f', 2.5),
  }),
};
