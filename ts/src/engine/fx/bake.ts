// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { evaluate, unionRect } from './evaluate';
import { resolveColour } from './palette';
import type { Effect, EvalOptions, FxContext, Prim, Rect, Tier } from './types';

/**
 * Compact per-frame draw lists for native hosts. Every primitive is a flat integer array whose
 * first entry is the opcode; colours are indexes into `palette`, alpha is 0..255, angles are whole
 * degrees, coordinates are whole pixels. A host only reads the table.
 *
 *   0 circle  [0, x, y, r, fill, width, colour, alpha]
 *   1 line    [1, x1, y1, x2, y2, width, colour, alpha]
 *   2 polygon [2, fill, width, colour, alpha, x0, y0, x1, y1, ...]
 *   3 arc     [3, x, y, r, a0, a1, width, colour, alpha]
 *   4 rect    [4, x, y, w, h, rot, fill, width, colour, alpha]
 *   5 flash   [5, colour, alpha, tint]
 *   6 offset  [6, dx, dy]
 */
export const OP = { circle: 0, line: 1, polygon: 2, arc: 3, rect: 4, flash: 5, offset: 6 } as const;

export interface BakedFrame {
  prims: number[][];
  /** Rectangle [x, y, w, h] a host must redraw: this frame's bounds joined with the previous frame's. */
  changed: [number, number, number, number] | null;
}

export interface BakedEffect {
  effect: string;
  fps: number;
  tier: Tier;
  view: [number, number];
  palette: string[];
  frames: BakedFrame[];
}

const r = (v: number): number => Math.round(v) + 0;
const a255 = (a: number): number => r(Math.max(0, Math.min(1, a)) * 255);

function intRect(b: Rect | null): Rect | null {
  if (!b) return null;
  const x0 = Math.floor(b.x) - 1;
  const y0 = Math.floor(b.y) - 1;
  return { x: x0, y: y0, w: Math.ceil(b.x + b.w) + 1 - x0, h: Math.ceil(b.y + b.h) + 1 - y0 };
}

export function bake(
  effect: Effect,
  ctx: FxContext,
  fps: number,
  tier: Tier,
  seed = 1,
  opts: EvalOptions = {},
): BakedEffect {
  const palette: string[] = [];
  const col = (c: string): number => {
    const hex = resolveColour(c);
    let i = palette.indexOf(hex);
    if (i < 0) i = palette.push(hex) - 1;
    return i;
  };
  const n = Math.ceil(effect.duration * fps);
  const frames: BakedFrame[] = [];
  let prev: Rect | null = null;
  for (let i = 0; i < n; i++) {
    const f = evaluate(effect, ctx, i / fps, seed, tier, opts);
    const prims = f.prims.map((p): number[] => {
      switch (p.k) {
        case 'circle': return [OP.circle, r(p.x), r(p.y), r(p.r), p.fill ? 1 : 0, r(p.width), col(p.colour), a255(p.alpha)];
        case 'line': return [OP.line, r(p.x1), r(p.y1), r(p.x2), r(p.y2), r(p.width), col(p.colour), a255(p.alpha)];
        case 'polygon': return [OP.polygon, p.fill ? 1 : 0, r(p.width), col(p.colour), a255(p.alpha), ...p.pts.map(r)];
        case 'arc': return [OP.arc, r(p.x), r(p.y), r(p.r), r(p.a0), r(p.a1), r(p.width), col(p.colour), a255(p.alpha)];
        case 'rect': return [OP.rect, r(p.x), r(p.y), r(p.w), r(p.h), r(p.rot), p.fill ? 1 : 0, r(p.width), col(p.colour), a255(p.alpha)];
        case 'flash': return [OP.flash, col(p.colour), a255(p.alpha), p.tint ? 1 : 0];
        case 'offset': return [OP.offset, r(p.dx), r(p.dy)];
      }
    });
    const cur = intRect(f.bounds);
    const u = unionRect(prev, cur);
    frames.push({ prims, changed: u ? [u.x, u.y, u.w, u.h] : null });
    prev = cur;
  }
  return { effect: effect.effect, fps, tier, view: [ctx.view.w, ctx.view.h], palette, frames };
}

/** Decode one baked frame back to draw-list primitives (used by tests and the web preview). */
export function unbakeFrame(baked: BakedEffect, index: number): Prim[] {
  const pal = baked.palette;
  return baked.frames[index].prims.map((a): Prim => {
    switch (a[0]) {
      case OP.circle: return { k: 'circle', x: a[1], y: a[2], r: a[3], fill: a[4] === 1, width: a[5], colour: pal[a[6]], alpha: a[7] / 255 };
      case OP.line: return { k: 'line', x1: a[1], y1: a[2], x2: a[3], y2: a[4], width: a[5], colour: pal[a[6]], alpha: a[7] / 255 };
      case OP.polygon: return { k: 'polygon', fill: a[1] === 1, width: a[2], colour: pal[a[3]], alpha: a[4] / 255, pts: a.slice(5) };
      case OP.arc: return { k: 'arc', x: a[1], y: a[2], r: a[3], a0: a[4], a1: a[5], width: a[6], colour: pal[a[7]], alpha: a[8] / 255 };
      case OP.rect: return { k: 'rect', x: a[1], y: a[2], w: a[3], h: a[4], rot: a[5], fill: a[6] === 1, width: a[7], colour: pal[a[8]], alpha: a[9] / 255 };
      case OP.flash: return { k: 'flash', colour: pal[a[1]], alpha: a[2] / 255, tint: a[3] === 1 };
      default: return { k: 'offset', dx: a[1], dy: a[2] };
    }
  });
}
