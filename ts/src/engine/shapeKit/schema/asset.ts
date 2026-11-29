/** Schema of an authored asset file. Strict: an unknown key is an error. */

import { z } from 'zod';

const num = z.number().finite();
const pos = num.positive();
const name = z.string().regex(/^[a-z0-9][a-z0-9_]*$/);
const point = z.array(num).min(2).max(3);
const points = z.array(point).min(2);
const triple = z.tuple([num, num, num]);
const area = z.tuple([num, num, num, num]);
const colour = z.string().regex(/^#[0-9a-f]{6}$/);
const paint = z.union([colour, name]);
export const tierName = z.enum(['q0', 'q1', 'q2', 'q3', 'q4']);
export const assetId = z.string().regex(/^[a-z0-9_]+(\/[a-z0-9_]+){2}$/);

const form3d = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('box'), at: point.optional(), size: triple, turn: num.optional(), round: num.nonnegative().optional() }),
  z.strictObject({ type: z.literal('ellipsoid'), at: point.optional(), size: triple, turn: num.optional(), power: pos.optional() }),
  z.strictObject({ type: z.literal('taper'), points, radii: z.array(pos).min(2), smooth: z.boolean().optional() }),
  z.strictObject({ type: z.literal('extrude'), at: point.optional(), points: z.array(point).min(3), depth: num.nonnegative(), smooth: z.boolean().optional(), tension: num.optional() }),
  z.strictObject({ type: z.literal('lathe'), at: point.optional(), profile: z.array(z.tuple([num.nonnegative(), num])).min(2), smooth: z.boolean().optional() }),
]);

const view2d = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('poly'), points: z.array(point).min(3), smooth: z.boolean().optional(), tension: num.optional() }),
  z.strictObject({ type: z.literal('oval'), at: point, size: z.tuple([pos, pos]), turn: num.optional() }),
  z.strictObject({ type: z.literal('ngon'), at: point, r: pos, n: z.number().int().min(3), turn: num.optional(), scale: z.tuple([pos, pos]).optional() }),
  z.strictObject({ type: z.literal('star'), at: point, r: z.tuple([pos, pos]), n: z.number().int().min(3), turn: num.optional() }),
  z.strictObject({ type: z.literal('line'), points, width: pos, smooth: z.boolean().optional(), ink: z.boolean().optional() }),
  z.strictObject({ type: z.literal('eye'), at: point, r: pos, iris: paint.optional(), look: z.tuple([num, num]).optional(), style: z.enum(['round', 'slit', 'dot']).optional() }),
  z.strictObject({ type: z.literal('glow'), at: point, r: pos }),
  z.strictObject({ type: z.literal('scales'), area, size: pos, width: pos.optional() }),
  z.strictObject({ type: z.literal('feathers'), area, size: pos, width: pos.optional() }),
  z.strictObject({ type: z.literal('tufts'), points, count: z.number().int().positive(), size: pos, turn: num.optional(), width: pos.optional() }),
  z.strictObject({ type: z.literal('dots'), points: z.array(point).min(1), r: pos, count: z.number().int().positive().optional() }),
  z.strictObject({ type: z.literal('speckle'), area, count: z.number().int().positive(), r: z.tuple([pos, pos]) }),
  z.strictObject({ type: z.literal('stripes'), area, count: z.number().int().positive(), width: pos, turn: num.optional() }),
  z.strictObject({ type: z.literal('bricks'), area, size: z.tuple([pos, pos]), width: pos.optional() }),
  z.strictObject({ type: z.literal('grain'), area, count: z.number().int().positive(), width: pos.optional() }),
  z.strictObject({ type: z.literal('hexes'), area, r: pos, width: pos.optional() }),
  z.strictObject({ type: z.literal('fill'), texture: z.string().regex(/^texture\/[a-z0-9_]+\/[a-z0-9_]+$/), scale: pos.optional() }),
]);

export const jointRole = z.string().regex(
  /^(core|head|jaw|arm_[lr]|hand_[lr]|leg_[lr]|leg_[fb][lr]|tail|wing_[lr]|fin|lid|segment_[1-9]\d*)$/,
);
export const profileName = z.enum(['humanoid', 'quadruped', 'bird', 'fish', 'serpent', 'blob', 'prop']);

const partShape = {
  id: z.string().regex(/^[a-z0-9][a-z0-9_]*$/),
  joint: name.optional(),
  mirror_joint: name.optional(),
  form: form3d.optional(),
  view2d: view2d.optional(),
  use: z.strictObject({
    asset: assetId,
    at: point.optional(),
    scale: pos.optional(),
    flip: z.boolean().optional(),
    turn: num.optional(),
    variant: name.optional(),
  }).optional(),
  paint: paint.optional(),
  tone: num.min(-1).max(1).optional(),
  tier: tierName.optional(),
  max_tier: tierName.optional(),
  flat: z.boolean().optional(),
  edge: z.boolean().optional(),
  sil: z.boolean().optional(),
  major: z.boolean().optional(),
  opacity: num.min(0).max(1).optional(),
  mirror: z.boolean().optional(),
  mirror_tone: num.min(-1).max(1).optional(),
  repeat: z.strictObject({
    count: z.number().int().min(2).max(64),
    step: point.optional(),
    turn: num.optional(),
    pivot: point.optional(),
    scale: pos.optional(),
  }).optional(),
  in: z.array(name).min(1).optional(),
  out: z.array(name).min(1).optional(),
};

const oneSource = (part: { form?: unknown; view2d?: unknown; use?: unknown }) =>
  [part.form, part.view2d, part.use].filter(v => v !== undefined).length === 1;

const texPart = z.strictObject(partShape)
  .refine(oneSource, 'a part has exactly one of form, view2d or use');

const part = z.strictObject({ ...partShape, tex: z.array(texPart).optional() })
  .refine(oneSource, 'a part has exactly one of form, view2d or use');

const jointPose = z.strictObject({
  rotate: z.union([num, triple]).optional(),
  move: point.optional(),
  scale: z.union([pos, z.tuple([pos, pos])]).optional(),
});

export const viewName = z.enum(['front', 'left', 'right', 'back']);

const viewSpec = z.strictObject({
  parts: z.array(part).min(1).optional(),
  reuse: z.array(name).min(1).optional(),
  joints: z.record(
    name, z.strictObject({ parent: name.optional(), at: point, role: jointRole.optional() }),
  ).optional(),
  mirror: z.boolean().optional(),
  project: z.boolean().optional(),
});

export const assetSchema = z.strictObject({
  asset: assetId,
  version: z.number().int().positive(),
  kind: z.enum(['humanoid', 'part', 'creature', 'prop', 'structure', 'nature', 'item', 'icon', 'tile', 'texture']),
  name: z.string().min(1),
  body_plan: z.string().min(1),
  profile: profileName,
  tags: z.array(name).optional(),
  seed: z.number().int().nonnegative(),
  design: z.strictObject({ width: pos, height: pos, origin: z.tuple([num, num]) }),
  anchors: z.record(name, point).optional(),
  line: pos.optional(),
  ground: z.strictObject({ rx: pos, ry: pos.optional(), at: point.optional() }).optional(),
  particles: z.enum(['spark', 'leaf', 'bubble', 'ember', 'snow', 'none']).optional(),
  mark: z.array(name).min(2).max(3),
  palettes: z.record(name, z.record(name, colour))
    .refine(p => 'default' in p, 'palettes needs a "default" entry'),
  skeleton: z.record(
    name, z.strictObject({ parent: name.optional(), at: point, role: jointRole.optional() }),
  ).optional(),
  parts: z.array(part).min(1),
  views: z.strictObject({
    facing: viewName.optional(),
    symmetric: z.boolean().optional(),
    front: viewSpec.optional(),
    left: viewSpec.optional(),
    right: viewSpec.optional(),
    back: viewSpec.optional(),
  }).optional(),
  poses: z.record(name, z.record(z.string(), jointPose))
    .refine(p => 'idle' in p, 'poses needs an "idle" entry'),
  provenance: z.strictObject({
    method: z.literal('code'),
    ai_image_model: z.literal(false),
    author: z.string().min(1),
    licence: z.string().min(1),
  }),
});
