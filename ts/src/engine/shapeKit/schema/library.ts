/** The one envelope every library file uses, and the body schemas of the newer types. */

import { z } from 'zod';
import { assetId, tierName } from './asset';

const text = z.string().min(1);
const num = z.number().finite();
const pos = num.positive();
const name = z.string().regex(/^[a-z0-9][a-z0-9_]*$/);
const point = z.tuple([num, num]);
const colour = z.string().regex(/^#[0-9a-f]{6}$/);

export const ASSET_TYPES = ['creature', 'humanoid', 'part', 'prop', 'structure', 'nature', 'item', 'icon', 'tile'] as const;
export const LIBRARY_TYPES = [
  ...ASSET_TYPES, 'palette', 'texture', 'effect', 'prefab', 'token', 'component', 'layout',
] as const;
export type LibraryType = (typeof LIBRARY_TYPES)[number];

const param = z.union([
  z.strictObject({ default: text, options: z.array(text).min(1) }),
  z.strictObject({ default: num, min: num, max: num }),
]);

export const envelopeSchema = z.strictObject({
  id: assetId,
  type: z.enum(LIBRARY_TYPES),
  version: z.number().int().positive(),
  name: text,
  tags: z.array(name),
  provenance: z.strictObject({
    method: z.literal('code'),
    author: text,
    licence: text,
    ai_image_model: z.literal(false),
  }),
  params: z.record(name, param).optional(),
  uses: z.array(assetId).optional(),
  extends: assetId.optional(),
  variants: z.record(name, z.strictObject({ params: z.record(name, z.union([text, num])) })).optional(),
  body: z.record(z.string(), z.unknown()),
});
export type Envelope = z.infer<typeof envelopeSchema>;

export const paletteBody = z.strictObject({ colours: z.record(name, colour) });

export const textureBody = z.strictObject({
  palette: z.union([assetId, z.record(name, colour)]),
  size: z.number().int().positive().multipleOf(8),
  seed: z.number().int().nonnegative(),
  layers: z.array(z.record(z.string(), z.unknown())).min(1),
});

// ---------------------------------------------------------------------------
// Effects. The layer vocabulary matches the effects module (`engine/fx`); a
// library effect converts to it by dropping the envelope.
// ---------------------------------------------------------------------------

export const EFFECT_ANCHORS = [
  'source_part', 'target_part', 'source_core', 'target_core', 'ground', 'screen',
] as const;
export const PARTICLE_SHAPES = ['dot', 'square', 'spark', 'triangle', 'plus', 'smoke'] as const;
export const MAX_FLASHES_PER_SECOND = 3;
/** Most particles alive in one effect, per tier (the effects module's caps). */
export const EFFECT_CAPS = { q0: 12, q1: 40, q2: 120, q3: 300 } as const;

const range = z.tuple([num, num]);
const colours = z.union([text, z.array(text).min(1)]);
const count = z.number().int().min(0);
const counts = z.strictObject({ q0: count, q1: count, q2: count.optional(), q3: count.optional() });
const anchor = z.enum(EFFECT_ANCHORS);
const startEvent = z.enum(['start', 'impact']);
const timing = {
  start: startEvent.optional(),
  offset: num.optional(),
  tier_min: tierName.exclude(['q4']).optional(),
};
const placed = { ...timing, at: anchor, shift: point.optional() };
const life = pos;

export const effectLayer = z.discriminatedUnion('type', [
  z.strictObject({
    ...placed, type: z.literal('emitter'), count: counts, shape: z.enum(PARTICLE_SHAPES), speed: range,
    angle: range, gravity: num.optional(), drag: num.min(0).optional(), life: range, size: range.optional(),
    end_scale: num.min(0).optional(), spread: num.min(0).optional(), scatter: num.min(0).optional(),
    spin: num.optional(), alpha: num.min(0).max(1).optional(), colour: colours,
  }),
  z.strictObject({ ...placed, type: z.literal('ring'), life, radius: range, width: range, alpha: num.min(0).max(1).optional(), colour: colours }),
  z.strictObject({ ...placed, type: z.literal('slash'), life, radius: pos, angle: range, width: pos, colour: colours }),
  z.strictObject({ ...placed, type: z.literal('beam'), to: anchor, life, width: pos, colour: colours }),
  z.strictObject({ ...placed, type: z.literal('speedlines'), count: counts, angle: num, length: range, travel: num.optional(), across: num.min(0).optional(), life, colour: colours }),
  z.strictObject({ ...placed, type: z.literal('reticle'), life, radius: range, colour: colours }),
  z.strictObject({ ...placed, type: z.literal('shield'), life, radius: pos, colour: colours }),
  z.strictObject({ ...placed, type: z.literal('chain'), to: anchor, links: counts, link_radius: pos.optional(), life, colour: colours }),
  z.strictObject({ ...timing, type: z.literal('flash'), life, alpha: num.min(0).max(0.8), colour: colours }),
  z.strictObject({ ...timing, type: z.literal('shake'), life, pixels: pos.max(12) }),
  z.strictObject({ ...timing, type: z.literal('tint'), life, alpha: num.min(0).max(0.35), colour: colours }),
]);
export type EffectLayer = z.infer<typeof effectLayer>;

export const effectBody = z.strictObject({
  duration: pos,
  impact: num.min(0),
  loop: z.boolean().optional(),
  layers: z.array(effectLayer).min(1),
});
export type EffectBody = z.infer<typeof effectBody>;

// ---------------------------------------------------------------------------
// Prefabs: compositions of other files, with no geometry of their own.
// ---------------------------------------------------------------------------

const settings = z.strictObject({
  pose: text.optional(),
  palette: text.optional(),
  view: z.enum(['front', 'left', 'right', 'back']).optional(),
  scale: pos.optional(),
});

export const prefabNode = z.strictObject({
  id: name,
  use: assetId,
  /** Coordinates, or "node.anchor" of an earlier node. */
  at: z.union([point, z.string().regex(/^[a-z0-9_]+\.[a-z0-9_]+$/)]).optional(),
  with: settings.optional(),
  tier: tierName.optional(),
  /** Swap reused parts of an assembled asset: part id to asset id. */
  slots: z.record(name, assetId).optional(),
  repeat: z.strictObject({
    count: z.number().int().min(2).max(64),
    step: point.optional(),
    mirror: z.boolean().optional(),
  }).optional(),
});
export type PrefabNode = z.infer<typeof prefabNode>;

export const prefabBody = z.strictObject({
  design: z.strictObject({ width: pos, height: pos, origin: point }).optional(),
  rig: z.enum(['humanoid', 'quadruped', 'bird', 'fish', 'serpent', 'blob', 'prop']).optional(),
  nodes: z.array(prefabNode).optional(),
  /** Effects bound to animation clip events. */
  events: z.array(z.strictObject({ clip: name, event: name, effect: assetId, anchor: text })).optional(),
  states: z.record(name, z.strictObject({
    show: z.array(name).optional(),
    hide: z.array(name).optional(),
    with: z.record(name, settings).optional(),
  })).optional(),
  /** Parameter values an extending prefab changes. */
  params: z.record(name, z.union([text, num])).optional(),
});
export type PrefabBody = z.infer<typeof prefabBody>;
