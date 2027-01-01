// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { z } from 'zod';

export const TIERS = ['q0', 'q1', 'q2', 'q3'] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_CAPS: Record<Tier, number> = { q0: 12, q1: 40, q2: 120, q3: 300 };

export const MAX_FLASHES_PER_SECOND = 3;

export const ANCHOR_NAMES = [
  'source_part',
  'target_part',
  'source_core',
  'target_core',
  'ground',
  'screen',
] as const;
export type AnchorName = (typeof ANCHOR_NAMES)[number];

export const START_EVENTS = ['start', 'impact'] as const;
export type StartEvent = (typeof START_EVENTS)[number];

export const PARTICLE_SHAPES = ['dot', 'square', 'spark', 'triangle', 'plus', 'smoke'] as const;
export type ParticleShape = (typeof PARTICLE_SHAPES)[number];

const range = z.tuple([z.number(), z.number()]);
const colour = z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]);
const counts = z
  .object({
    q0: z.number().int().min(0),
    q1: z.number().int().min(0),
    q2: z.number().int().min(0).optional(),
    q3: z.number().int().min(0).optional(),
  })
  .strict();
const anchor = z.enum(ANCHOR_NAMES);
const startEvent = z.enum(START_EVENTS);
const tierName = z.enum(TIERS);

const base = {
  at: anchor,
  start: startEvent.default('start'),
  offset: z.number().default(0),
  shift: z.tuple([z.number(), z.number()]).default([0, 0]),
  tier_min: tierName.default('q0'),
};

const emitter = z
  .object({
    ...base,
    type: z.literal('emitter'),
    count: counts,
    shape: z.enum(PARTICLE_SHAPES),
    speed: range,
    angle: range,
    gravity: z.number().default(0),
    drag: z.number().min(0).default(0),
    life: range,
    size: range.default([2, 3]),
    end_scale: z.number().min(0).default(0.3),
    spread: z.number().min(0).default(0),
    scatter: z.number().min(0).default(0),
    spin: z.number().default(0),
    alpha: z.number().min(0).max(1).default(1),
    colour,
  })
  .strict();

const ring = z
  .object({
    ...base,
    type: z.literal('ring'),
    life: z.number().positive(),
    radius: range,
    width: range,
    alpha: z.number().min(0).max(1).default(1),
    colour,
  })
  .strict();

const slash = z
  .object({
    ...base,
    type: z.literal('slash'),
    life: z.number().positive(),
    radius: z.number().positive(),
    angle: range,
    width: z.number().positive(),
    colour,
  })
  .strict();

const beam = z
  .object({
    ...base,
    type: z.literal('beam'),
    to: anchor,
    life: z.number().positive(),
    width: z.number().positive(),
    colour,
  })
  .strict();

const speedlines = z
  .object({
    ...base,
    type: z.literal('speedlines'),
    count: counts,
    angle: z.number(),
    length: range,
    travel: z.number().default(80),
    across: z.number().min(0).default(50),
    life: z.number().positive(),
    colour,
  })
  .strict();

const reticle = z
  .object({
    ...base,
    type: z.literal('reticle'),
    life: z.number().positive(),
    radius: range,
    colour,
  })
  .strict();

const shield = z
  .object({
    ...base,
    type: z.literal('shield'),
    life: z.number().positive(),
    radius: z.number().positive(),
    colour,
  })
  .strict();

const chain = z
  .object({
    ...base,
    type: z.literal('chain'),
    to: anchor,
    links: counts,
    link_radius: z.number().positive().default(4),
    life: z.number().positive(),
    colour,
  })
  .strict();

const flash = z
  .object({
    type: z.literal('flash'),
    start: startEvent.default('start'),
    offset: z.number().default(0),
    tier_min: tierName.default('q0'),
    life: z.number().positive(),
    alpha: z.number().min(0).max(0.8),
    colour,
  })
  .strict();

const shake = z
  .object({
    type: z.literal('shake'),
    start: startEvent.default('start'),
    offset: z.number().default(0),
    tier_min: tierName.default('q0'),
    life: z.number().positive(),
    pixels: z.number().positive().max(12),
  })
  .strict();

const tint = z
  .object({
    type: z.literal('tint'),
    start: startEvent.default('start'),
    offset: z.number().default(0),
    tier_min: tierName.default('q0'),
    life: z.number().positive(),
    alpha: z.number().min(0).max(0.35),
    colour,
  })
  .strict();

export const LayerSchema = z.discriminatedUnion('type', [
  emitter,
  ring,
  slash,
  beam,
  speedlines,
  reticle,
  shield,
  chain,
  flash,
  shake,
  tint,
]);

export const EffectSchema = z
  .object({
    effect: z.string().regex(/^[a-z]+\/[a-z0-9_]+$/),
    duration: z.number().positive(),
    impact: z.number().min(0).default(0),
    layers: z.array(LayerSchema).min(1),
  })
  .strict();

export const EffectFileSchema = z.object({ effects: z.array(EffectSchema).min(1) }).strict();

export type Layer = z.infer<typeof LayerSchema>;
export type Effect = z.infer<typeof EffectSchema>;
export type LayerType = Layer['type'];

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FxContext {
  anchors: Record<AnchorName, Point>;
  view: { w: number; h: number };
  /** +1 when the source stands left of the target, -1 when mirrored. */
  facing?: 1 | -1;
  /** Clip event times in seconds from effect start; overrides the effect's own `impact`. */
  events?: Partial<Record<StartEvent, number>>;
}

export interface EvalOptions {
  reduced?: boolean;
}

export type Prim =
  | { k: 'circle'; x: number; y: number; r: number; fill: boolean; width: number; colour: string; alpha: number }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; width: number; colour: string; alpha: number }
  | { k: 'polygon'; pts: number[]; fill: boolean; width: number; colour: string; alpha: number }
  | { k: 'arc'; x: number; y: number; r: number; a0: number; a1: number; width: number; colour: string; alpha: number }
  | { k: 'rect'; x: number; y: number; w: number; h: number; rot: number; fill: boolean; width: number; colour: string; alpha: number }
  | { k: 'flash'; colour: string; alpha: number; tint: boolean }
  | { k: 'offset'; dx: number; dy: number };

export interface FxFrame {
  t: number;
  prims: Prim[];
  /** Rectangle enclosing every primitive drawn this frame, or null when nothing is drawn. */
  bounds: Rect | null;
  /** Primitives removed by the tier cap (data should keep this at zero). */
  dropped: number;
}
