// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { mulberry32 } from '../shared/seededRandom';
import { resolveColour } from './palette';
import {
  TIERS,
  TIER_CAPS,
  MAX_FLASHES_PER_SECOND,
  type Effect,
  type EvalOptions,
  type FxContext,
  type FxFrame,
  type Layer,
  type Point,
  type Prim,
  type Rect,
  type Tier,
} from './types';

const DEG = Math.PI / 180;

const tierIndex = (tier: Tier): number => TIERS.indexOf(tier);
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (u: number): number => 1 - (1 - u) * (1 - u);

function mix(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35) ^ Math.imul((c | 0) + 0x165667b1, 0x27d4eb2f);
  h ^= h >>> 13;
  return h | 0;
}

/** Tier-keyed value: a missing higher tier falls back to the nearest lower one. */
export function countFor(counts: { q0: number; q1: number; q2?: number; q3?: number }, tier: Tier): number {
  const q1 = counts.q1;
  const q2 = counts.q2 ?? q1;
  const q3 = counts.q3 ?? q2;
  return [counts.q0, q1, q2, q3][tierIndex(tier)];
}

const DETAIL = [1, 1, 2, 3];

export function layerStart(effect: Effect, ctx: FxContext, layer: Layer): number {
  const base = layer.start === 'impact' ? (ctx.events?.impact ?? effect.impact) : 0;
  return base + layer.offset;
}

/** Seconds from effect start at which the layer has fully finished. */
export function layerEnd(effect: Effect, layer: Layer, ctx?: FxContext): number {
  const start = layerStart(effect, ctx ?? ({ anchors: undefined } as unknown as FxContext), layer);
  const span = layer.type === 'emitter' ? layer.spread + layer.life[1] : layer.life;
  return start + span;
}

function anchorPoint(ctx: FxContext, name: keyof FxContext['anchors'], shift: [number, number], facing: number): Point {
  const a = ctx.anchors[name];
  return { x: a.x + shift[0] * facing, y: a.y + shift[1] };
}

function pick(list: string | string[], r: number): string {
  if (typeof list === 'string') return resolveColour(list);
  return resolveColour(list[Math.min(list.length - 1, Math.floor(r * list.length))]);
}

function colourAt(list: string | string[], i: number): string {
  if (typeof list === 'string') return resolveColour(list);
  return resolveColour(list[i % list.length]);
}

const PLUS_UNIT = [
  [-1, -0.35], [-0.35, -0.35], [-0.35, -1], [0.35, -1], [0.35, -0.35], [1, -0.35],
  [1, 0.35], [0.35, 0.35], [0.35, 1], [-0.35, 1], [-0.35, 0.35], [-1, 0.35],
];

function rotated(points: number[][], cx: number, cy: number, scale: number, rotDeg: number): number[] {
  const c = Math.cos(rotDeg * DEG);
  const s = Math.sin(rotDeg * DEG);
  const out: number[] = [];
  for (const [px, py] of points) {
    out.push(cx + (px * c - py * s) * scale, cy + (px * s + py * c) * scale);
  }
  return out;
}

function emitterPrims(
  layer: Extract<Layer, { type: 'emitter' }>,
  index: number,
  age: number,
  origin: Point,
  facing: number,
  seed: number,
  tier: Tier,
  reduced: boolean,
  out: Prim[],
): void {
  let n = countFor(layer.count, tier);
  if (reduced) n = Math.ceil(n / 2);
  const g = layer.gravity;
  const k = layer.drag;
  for (let i = 0; i < n; i++) {
    const rng = mulberry32(mix(seed, index, i));
    const angDeg0 = lerp(layer.angle[0], layer.angle[1], rng());
    const speed = lerp(layer.speed[0], layer.speed[1], rng());
    const plife = lerp(layer.life[0], layer.life[1], rng());
    const size = lerp(layer.size[0], layer.size[1], rng());
    const delay = rng() * layer.spread;
    const colourRoll = rng();
    const scatA = rng() * Math.PI * 2;
    const scatD = rng() * layer.scatter;
    const spinDir = rng() < 0.5 ? -1 : 1;
    const a = age - delay;
    if (a < 0 || a >= plife) continue;
    const u = a / plife;
    const angDeg = facing < 0 ? 180 - angDeg0 : angDeg0;
    const vx = Math.cos(angDeg * DEG) * speed;
    const vy = Math.sin(angDeg * DEG) * speed;
    let dx: number;
    let dy: number;
    let cvx: number;
    let cvy: number;
    if (k > 0) {
      const e = Math.exp(-k * a);
      dx = (vx * (1 - e)) / k;
      dy = (g / k) * a + ((vy - g / k) * (1 - e)) / k;
      cvx = vx * e;
      cvy = g / k + (vy - g / k) * e;
    } else {
      dx = vx * a;
      dy = vy * a + 0.5 * g * a * a;
      cvx = vx;
      cvy = vy + g * a;
    }
    const x = origin.x + Math.cos(scatA) * scatD + dx;
    const y = origin.y + Math.sin(scatA) * scatD + dy;
    const scale = lerp(1, layer.end_scale, u);
    const alpha = layer.alpha * (1 - u * u);
    const colour = pick(layer.colour, colourRoll);
    const rot = spinDir * layer.spin * a;
    const s = Math.max(0.5, size * scale);
    switch (layer.shape) {
      case 'dot':
        out.push({ k: 'circle', x, y, r: Math.max(1, s), fill: true, width: 1, colour, alpha });
        break;
      case 'smoke':
        out.push({
          k: 'circle', x, y, r: Math.max(1, size * (1 + u * 1.6)), fill: true, width: 1, colour, alpha: alpha * 0.55,
        });
        break;
      case 'square':
        out.push({ k: 'rect', x, y, w: Math.max(1, s * 2), h: Math.max(1, s * 2), rot, fill: true, width: 1, colour, alpha });
        break;
      case 'spark': {
        const sp = Math.hypot(cvx, cvy) || 1;
        const len = Math.min(14, Math.max(2, sp * 0.05)) * scale;
        out.push({
          k: 'line', x1: x, y1: y, x2: x - (cvx / sp) * len, y2: y - (cvy / sp) * len,
          width: Math.max(1, s * 0.7), colour, alpha,
        });
        break;
      }
      case 'triangle':
        out.push({
          k: 'polygon',
          pts: rotated([[0, -1], [0.87, 0.5], [-0.87, 0.5]], x, y, Math.max(1, s * 1.6), rot),
          fill: true, width: 1, colour, alpha,
        });
        break;
      case 'plus':
        out.push({
          k: 'polygon', pts: rotated(PLUS_UNIT, x, y, Math.max(1, s * 1.4), rot), fill: true, width: 1, colour, alpha,
        });
        break;
    }
  }
}

function evalLayer(
  effect: Effect,
  layer: Layer,
  index: number,
  ctx: FxContext,
  t: number,
  seed: number,
  tier: Tier,
  reduced: boolean,
  out: { fixed: Prim[]; tint: Prim[]; flash: Prim[]; body: Prim[] },
): void {
  if (tierIndex(tier) < tierIndex(layer.tier_min)) return;
  const facing = ctx.facing ?? 1;
  const age = t - layerStart(effect, ctx, layer);
  if (age < 0) return;
  const D = DETAIL[tierIndex(tier)];

  switch (layer.type) {
    case 'flash': {
      if (reduced || age >= layer.life) return;
      const u = age / layer.life;
      out.flash.push({ k: 'flash', colour: pick(layer.colour, 0), alpha: layer.alpha * (1 - u) * (1 - u), tint: false });
      return;
    }
    case 'tint': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const env = Math.min(1, u / 0.15) * (1 - clamp01((u - 0.7) / 0.3));
      out.tint.push({
        k: 'flash', colour: pick(layer.colour, 0), alpha: layer.alpha * env * (reduced ? 0.5 : 1), tint: true,
      });
      return;
    }
    case 'shake': {
      if (reduced || age >= layer.life) return;
      const u = age / layer.life;
      const frame = Math.floor(t * 60);
      const r1 = mulberry32(mix(seed, index, frame));
      const amp = layer.pixels * (1 - u);
      out.fixed.push({ k: 'offset', dx: (r1() - 0.5) * 2 * amp, dy: (r1() - 0.5) * 2 * amp });
      return;
    }
    default:
      break;
  }

  const origin = anchorPoint(ctx, layer.at, layer.shift, facing);

  switch (layer.type) {
    case 'emitter':
      if (age < layer.spread + layer.life[1]) {
        emitterPrims(layer, index, age, origin, facing, seed, tier, reduced, out.body);
      }
      return;
    case 'ring': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const e = easeOut(u);
      out.body.push({
        k: 'circle', x: origin.x, y: origin.y, r: Math.max(1, lerp(layer.radius[0], layer.radius[1], e)),
        fill: false, width: Math.max(1, lerp(layer.width[0], layer.width[1], e)),
        colour: pick(layer.colour, 0), alpha: layer.alpha * (1 - u),
      });
      return;
    }
    case 'slash': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const a0 = facing < 0 ? 180 - layer.angle[0] : layer.angle[0];
      const a1 = facing < 0 ? 180 - layer.angle[1] : layer.angle[1];
      const head = a0 + (a1 - a0) * easeOut(clamp01(u / 0.55));
      const tail = a0 + (head - a0) * clamp01((u - 0.35) / 0.65);
      for (let j = 0; j < D; j++) {
        out.body.push({
          k: 'arc', x: origin.x, y: origin.y, r: Math.max(1, layer.radius - j * layer.width * 0.9),
          a0: tail, a1: head, width: Math.max(1, layer.width * (1 - j * 0.3) * (1 - u * 0.5)),
          colour: colourAt(layer.colour, j), alpha: Math.pow(1 - u, 1.2) * (1 - j * 0.25),
        });
      }
      return;
    }
    case 'beam': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const to = anchorPoint(ctx, layer.to, [0, 0], facing);
      const grow = easeOut(clamp01(u / 0.3));
      const ex = lerp(origin.x, to.x, grow);
      const ey = lerp(origin.y, to.y, grow);
      const alpha = 1 - clamp01((u - 0.5) / 0.5);
      for (let j = D - 1; j >= 1; j--) {
        out.body.push({
          k: 'line', x1: origin.x, y1: origin.y, x2: ex, y2: ey, width: layer.width * (1 + 2 * j),
          colour: colourAt(layer.colour, j), alpha: (0.25 / j) * alpha,
        });
      }
      out.body.push({
        k: 'line', x1: origin.x, y1: origin.y, x2: ex, y2: ey, width: Math.max(1, layer.width),
        colour: colourAt(layer.colour, 0), alpha,
      });
      return;
    }
    case 'speedlines': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const n = reduced ? Math.ceil(countFor(layer.count, tier) / 2) : countFor(layer.count, tier);
      const ang = (facing < 0 ? 180 - layer.angle : layer.angle) * DEG;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      for (let i = 0; i < n; i++) {
        const rng = mulberry32(mix(seed, index, i));
        const across = (rng() - 0.5) * layer.across;
        const len = lerp(layer.length[0], layer.length[1], rng());
        const bx = origin.x - dy * across;
        const by = origin.y + dx * across;
        const p = layer.travel * easeOut(u);
        out.body.push({
          k: 'line', x1: bx + dx * (p - len), y1: by + dy * (p - len), x2: bx + dx * p, y2: by + dy * p,
          width: 1, colour: pick(layer.colour, rng()), alpha: 1 - u,
        });
      }
      return;
    }
    case 'reticle': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const r = lerp(layer.radius[0], layer.radius[1], easeOut(u));
      const alpha = Math.min(1, u * 6) * (1 - clamp01((u - 0.75) / 0.25));
      const colour = pick(layer.colour, 0);
      out.body.push({ k: 'circle', x: origin.x, y: origin.y, r: Math.max(1, r), fill: false, width: 2, colour, alpha });
      const ticks = tier === 'q0' ? 2 : 4;
      for (let i = 0; i < ticks; i++) {
        const a = (u * 90 + (tier === 'q0' ? i * 180 : i * 90)) * DEG;
        out.body.push({
          k: 'line',
          x1: origin.x + Math.cos(a) * r * 0.6, y1: origin.y + Math.sin(a) * r * 0.6,
          x2: origin.x + Math.cos(a) * r * 1.35, y2: origin.y + Math.sin(a) * r * 1.35,
          width: 2, colour, alpha,
        });
      }
      return;
    }
    case 'shield': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const env = Math.min(1, u * 5) * (1 - clamp01((u - 0.7) / 0.3));
      const r = layer.radius * (1 + 0.04 * Math.sin(u * 12));
      const colour = pick(layer.colour, 0);
      out.body.push({ k: 'circle', x: origin.x, y: origin.y, r, fill: true, width: 1, colour, alpha: 0.22 * env });
      if (tierIndex(tier) >= 1) {
        out.body.push({ k: 'circle', x: origin.x, y: origin.y, r, fill: false, width: 2, colour, alpha: 0.8 * env });
      }
      const arcs = [0, 0, 2, 4][tierIndex(tier)];
      for (let i = 0; i < arcs; i++) {
        const a = u * 200 + (i * 360) / arcs;
        out.body.push({
          k: 'arc', x: origin.x, y: origin.y, r: r * 0.82, a0: a, a1: a + 50, width: 3, colour: '#ffffff', alpha: 0.7 * env,
        });
      }
      return;
    }
    case 'chain': {
      if (age >= layer.life) return;
      const u = age / layer.life;
      const to = anchorPoint(ctx, layer.to, [0, 0], facing);
      const n = reduced ? Math.ceil(countFor(layer.links, tier) / 2) : countFor(layer.links, tier);
      const reveal = Math.min(1, u * 3);
      const alpha = 1 - clamp01((u - 0.75) / 0.25);
      const len = Math.hypot(to.x - origin.x, to.y - origin.y) || 1;
      const px = -(to.y - origin.y) / len;
      const py = (to.x - origin.x) / len;
      for (let j = 0; j < n; j++) {
        const f = (j + 0.5) / n;
        if (f > reveal) continue;
        const sway = Math.sin(f * Math.PI * 2 + u * 10) * 3;
        out.body.push({
          k: 'circle', x: lerp(origin.x, to.x, f) + px * sway, y: lerp(origin.y, to.y, f) + py * sway,
          r: layer.link_radius, fill: false, width: 2, colour: colourAt(layer.colour, j), alpha,
        });
      }
      return;
    }
  }
}

export function primBounds(p: Prim, view: { w: number; h: number }): Rect | null {
  switch (p.k) {
    case 'offset':
      return null;
    case 'flash':
      return { x: 0, y: 0, w: view.w, h: view.h };
    case 'circle':
    case 'arc': {
      const e = p.r + p.width / 2;
      return { x: p.x - e, y: p.y - e, w: e * 2, h: e * 2 };
    }
    case 'line': {
      const h = p.width / 2;
      const x0 = Math.min(p.x1, p.x2) - h;
      const y0 = Math.min(p.y1, p.y2) - h;
      return { x: x0, y: y0, w: Math.max(p.x1, p.x2) + h - x0, h: Math.max(p.y1, p.y2) + h - y0 };
    }
    case 'polygon': {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let i = 0; i < p.pts.length; i += 2) {
        x0 = Math.min(x0, p.pts[i]);
        x1 = Math.max(x1, p.pts[i]);
        y0 = Math.min(y0, p.pts[i + 1]);
        y1 = Math.max(y1, p.pts[i + 1]);
      }
      const h = p.width / 2;
      return { x: x0 - h, y: y0 - h, w: x1 - x0 + 2 * h, h: y1 - y0 + 2 * h };
    }
    case 'rect': {
      const e = Math.hypot(p.w, p.h) / 2 + p.width / 2;
      return { x: p.x - e, y: p.y - e, w: e * 2, h: e * 2 };
    }
  }
}

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  const x0 = Math.min(a.x, b.x);
  const y0 = Math.min(a.y, b.y);
  return { x: x0, y: y0, w: Math.max(a.x + a.w, b.x + b.w) - x0, h: Math.max(a.y + a.h, b.y + b.h) - y0 };
}

/**
 * Pure function of (effect, context, time, seed, tier, options). Returns the draw list for one
 * instant. No state is kept between calls, so effects can be scrubbed, replayed or precomputed.
 */
export function evaluate(
  effect: Effect,
  ctx: FxContext,
  t: number,
  seed: number,
  tier: Tier,
  opts: EvalOptions = {},
): FxFrame {
  const reduced = opts.reduced === true;
  const sets = { fixed: [] as Prim[], tint: [] as Prim[], flash: [] as Prim[], body: [] as Prim[] };
  if (t >= 0 && t < effect.duration) {
    effect.layers.forEach((layer, i) => evalLayer(effect, layer, i, ctx, t, seed, tier, reduced, sets));
  }
  const cap = TIER_CAPS[tier];
  const fixed = [...sets.fixed, ...sets.tint, ...sets.flash];
  const room = Math.max(0, cap - fixed.length);
  const body = sets.body.slice(0, room);
  const dropped = sets.body.length - body.length + Math.max(0, fixed.length - cap);
  const prims = [...sets.fixed, ...sets.tint, ...body, ...sets.flash].slice(0, cap);
  let bounds: Rect | null = null;
  for (const p of prims) bounds = unionRect(bounds, primBounds(p, ctx.view));
  const shake = prims.find((p) => p.k === 'offset');
  if (shake && shake.k === 'offset') {
    const pad = Math.ceil(Math.max(Math.abs(shake.dx), Math.abs(shake.dy))) + 1;
    if (bounds) bounds = { x: bounds.x - pad, y: bounds.y - pad, w: bounds.w + 2 * pad, h: bounds.h + 2 * pad };
    bounds = unionRect(bounds, { x: 0, y: 0, w: ctx.view.w, h: ctx.view.h });
  }
  return { t, prims, bounds, dropped };
}

/** Largest number of flash layers that begin inside any one-second window of the effect. */
export function maxFlashesPerSecond(effect: Effect, ctx?: FxContext): number {
  const starts: number[] = [];
  for (const l of effect.layers) {
    if (l.type === 'flash') starts.push(layerStart(effect, ctx ?? ({} as FxContext), l));
  }
  starts.sort((a, b) => a - b);
  let best = 0;
  for (let i = 0; i < starts.length; i++) {
    let n = 0;
    for (let j = i; j < starts.length && starts[j] < starts[i] + 1; j++) n++;
    best = Math.max(best, n);
  }
  return best;
}

/**
 * Host-side guard for several effects overlapping: asks before starting a flash and refuses the
 * fourth inside one second. Pass `reduced` frames through `evaluate` for the per-effect option.
 */
export class FlashGovernor {
  private times: number[] = [];
  allow(nowSeconds: number): boolean {
    this.times = this.times.filter((s) => s > nowSeconds - 1);
    if (this.times.length >= MAX_FLASHES_PER_SECOND) return false;
    this.times.push(nowSeconds);
    return true;
  }
}
