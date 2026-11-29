/** The 2D SVG renderer: draws a resolved shape list at one quality tier. */

import {
  INK, createIdScope, fmt, linearGradient, mixColour, parseHex, polar, pointsAttr, starPoints,
  type IdScope,
} from '../../artGen/primitives';
import { mulberry32 } from '../../shared/seededRandom';
import type { Drawing, Op, Particles, Tier, TierName } from './types';

export interface SizePreset {
  width: number;
  height: number;
  tier: Tier;
}

/** Output size and default tier are separate choices; each preset names both. */
export const SIZE_PRESETS = {
  icon: { width: 32, height: 32, tier: 0 },
  small: { width: 64, height: 64, tier: 1 },
  medium: { width: 128, height: 128, tier: 2 },
  large: { width: 192, height: 192, tier: 2 },
  hero: { width: 256, height: 320, tier: 3 },
  web: { width: 512, height: 512, tier: 4 },
  backdrop: { width: 640, height: 480, tier: 3 },
} as const satisfies Record<string, SizePreset>;

export type SizeName = keyof typeof SIZE_PRESETS;

export interface RenderOptions {
  /** Quality tier; defaults to the size preset's tier, else q2. */
  tier?: Tier | TierName;
  size?: SizeName;
  width?: number;
  height?: number;
  /** Position when nested inside another SVG. */
  x?: number;
  y?: number;
  /** Share one scope per page so ids never clash. */
  ids?: IdScope;
  /** Light edge that keeps dark shapes readable on dark backgrounds. */
  halo?: string | false;
  /** Crop the view to what is drawn (thumbnails of parts with roomy design boxes). */
  crop?: boolean;
  /** Solid colour behind the art. */
  background?: string;
  title?: string;
}

const OUTER = [7, 5, 4, 3.6, 3.6];
const INNER = [0, 2.2, 1.7, 1.2, 1.2];
export const DEFAULT_HALO = '#c4d6f5';

const SHADOW_TINT = '#451440';
const LIGHT_TINT = '#fff3d2';
const RIM_TINT = '#ffeec4';

export function tierNumber(tier: Tier | TierName): Tier {
  return (typeof tier === 'number' ? tier : Number(tier.slice(1))) as Tier;
}

/** The entries a tier draws, in order. */
export function opsAt(ops: readonly Op[], tier: Tier): Op[] {
  return ops.filter(op => op.min <= tier && tier <= op.max);
}

/** Drawn shapes at a tier, clipped textures included: the 2D cost measure. */
export function countShapes(ops: readonly Op[], tier: Tier): number {
  return opsAt(ops, tier).reduce(
    (n, op) => n + 1 + (op.tex ? countShapes(op.tex, tier) : 0), 0);
}

function nearest(colour: string, allowed: readonly string[]): string {
  const a = parseHex(colour);
  let best = allowed[0];
  let score = Infinity;
  for (const option of allowed) {
    const b = parseHex(option);
    const d = 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
    if (d < score) {
      score = d;
      best = option;
    }
  }
  return best;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const PARTICLE_COLOUR: Record<Exclude<Particles, 'none'>, [string, string]> = {
  spark: ['#ffe27a', '#6d7cff'],
  leaf: ['#9be36a', '#2f9c78'],
  bubble: ['#a8ecff', '#1f7fb8'],
  ember: ['#ffae4a', '#c23a2b'],
  snow: ['#eefaff', '#4f8fd0'],
};

export function renderDrawing(drawing: Drawing, opts: RenderOptions = {}): string {
  const preset = opts.size ? SIZE_PRESETS[opts.size] : undefined;
  const tier = tierNumber(opts.tier ?? preset?.tier ?? 2);
  const width = opts.width ?? preset?.width ?? drawing.width;
  const height = opts.height ?? preset?.height ?? drawing.height;
  const ids = opts.ids ?? createIdScope('sk');
  const pre = ids.next(
    `${drawing.asset}-${drawing.pose}-${drawing.variant}-${drawing.view}-q${tier}-${width}x${height}`);
  const U = drawing.unit;
  const view = opts.crop
    ? contentBox(drawing, tier)
    : ([0, 0, drawing.width, drawing.height] as const);
  const pxPerUnit = Math.min(width / view[2], height / view[3]);
  const outer = Math.max(OUTER[tier] * U, 2 / pxPerUnit);
  const inner = INNER[tier] > 0 ? Math.max(INNER[tier] * U, 1 / pxPerUnit) : 0;
  const haloColour = opts.halo === undefined ? DEFAULT_HALO : opts.halo;
  const halo = haloColour && drawing.unit > 0.5 ? haloColour : false;

  const defs: string[] = [];
  let paths = 0;
  let clips = 0;
  const idOf = new Map<Op, string>();
  /** Each outline is written once in <defs> and reused by every pass. */
  const ref = (op: Op): string => {
    let id = idOf.get(op);
    if (!id) {
      paths += 1;
      id = `${pre}-s${paths}`;
      idOf.set(op, id);
      defs.push(`<path id="${id}" d="${op.d}"/>`);
    }
    return id;
  };
  const use = (op: Op): string => `<use href="#${ref(op)}"`;
  const colourOf = (c: string) => (tier === 0 ? nearest(c, [...drawing.mark, INK]) : c);
  const alpha = (o?: number) => (o === undefined || o >= 1 ? '' : ` opacity="${o}"`);
  const lineWidth = (w: number) => Math.max(w * (tier === 0 ? 1.35 : 1), 1.1 / pxPerUnit);

  const shaded = (op: Op, colour: string): string => {
    const [x0, y0, x1, y1] = op.box;
    const w = x1 - x0;
    const h = y1 - y0;
    const size = Math.min(w, h);
    const s = clamp(size * 0.17, 1.5 * U, 15 * U);
    const shadow = mixColour(colour, SHADOW_TINT, 0.3);
    const shift = (k: number) => ` transform="translate(${fmt(-s * k)} ${fmt(-s * k * 1.15)})"`;
    let out = '';
    if (tier >= 3) {
      out += `${use(op)} fill="${mixColour(colour, SHADOW_TINT, 0.5)}"/>`;
      out += `${use(op)} fill="${shadow}"${shift(0.42)}/>`;
    } else {
      out += `${use(op)} fill="${shadow}"/>`;
    }
    out += `${use(op)} fill="${colour}"${shift(1)}/>`;
    if (tier >= 2 && size >= 13 * U) {
      const cx = x0 + w * 0.34;
      const cy = y0 + h * 0.23;
      out +=
        `<ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(w * 0.19)}" ry="${fmt(h * 0.1)}" ` +
        `transform="rotate(-24 ${fmt(cx)} ${fmt(cy)})" fill="${mixColour(colour, LIGHT_TINT, 0.42)}"/>`;
    }
    return out;
  };

  const rim = (op: Op, colour: string): string => {
    const [x0, y0, x1, y1] = op.box;
    const size = Math.min(x1 - x0, y1 - y0);
    if (size < 9 * U) return '';
    const r = clamp(size * 0.04, 0.9 * U, 3 * U);
    return (
      `${use(op)} fill="none" stroke="${mixColour(colour, RIM_TINT, 0.6)}" stroke-width="${fmt(r * 1.7)}" ` +
      `transform="translate(${fmt(-r * 1.25)} ${fmt(-r * 1.1)})" opacity="0.85"/>`
    );
  };

  const draw = (op: Op): string => {
    const c = colourOf(op.c);
    switch (op.k) {
      case 'glow': {
        const gid = `${ref(op)}-g`;
        defs.push(
          `<radialGradient id="${gid}"><stop offset="0" stop-color="${c}" stop-opacity="0.9"/>` +
          `<stop offset="0.45" stop-color="${c}" stop-opacity="0.35"/>` +
          `<stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`);
        return `${use(op)} fill="url(#${gid})"${alpha(op.o)}/>`;
      }
      case 'line': {
        const w = lineWidth(op.w ?? 1);
        let out = '';
        if (op.ink && inner > 0) {
          out += `${use(op)} fill="none" stroke="${INK}" stroke-width="${fmt(w + inner * 2)}" stroke-linecap="round" stroke-linejoin="round"${alpha(op.o)}/>`;
        }
        return `${out}${use(op)} fill="none" stroke="${c}" stroke-width="${fmt(w)}" stroke-linecap="round" stroke-linejoin="round"${alpha(op.o)}/>`;
      }
      case 'flat':
      case 'form': {
        const [x0, y0, x1, y1] = op.box;
        const shade = op.k === 'form' && (tier >= 2 || (tier === 1 && op.major === true)) &&
          Math.min(x1 - x0, y1 - y0) >= 6 * U;
        const tex = op.tex ? opsAt(op.tex, tier) : [];
        const light = op.k === 'form' && tier >= 3;
        let body: string;
        if (shade || tex.length || light) {
          const base = shade ? shaded(op, c) : `${use(op)} fill="${c}"/>`;
          clips += 1;
          const cid = `${pre}-c${clips}`;
          const inside = base + tex.map(draw).join('') + (light ? rim(op, c) : '');
          defs.push(`<clipPath id="${cid}">${use(op)}/></clipPath>`);
          body = `<g clip-path="url(#${cid})">${inside}</g>`;
          if (op.o !== undefined && op.o < 1) body = `<g opacity="${op.o}">${body}</g>`;
        } else {
          body = `${use(op)} fill="${c}"${alpha(op.o)}/>`;
        }
        if (op.edge && inner > 0) {
          body += `${use(op)} fill="none" stroke="${INK}" stroke-width="${fmt(inner)}" stroke-linejoin="round"/>`;
        }
        return body;
      }
    }
  };

  const visible = opsAt(drawing.ops, tier);
  const silhouette = visible.filter(op => op.sil);
  const underlay = (colour: string, extra: number): string => {
    const filled = silhouette.filter(op => op.k !== 'line');
    const lines = silhouette.filter(op => op.k === 'line');
    return (
      `<g fill="${colour}" stroke="${colour}" stroke-width="${fmt(extra * 2)}" stroke-linejoin="round" stroke-linecap="round">` +
      filled.map(op => `${use(op)}/>`).join('') + '</g>' +
      lines.map(op =>
        `${use(op)} fill="none" stroke="${colour}" stroke-width="${fmt(lineWidth(op.w ?? 1) + extra * 2)}" stroke-linejoin="round" stroke-linecap="round"/>`,
      ).join('')
    );
  };

  let body = '';
  if (tier === 4) body += backing(drawing, pre, defs);
  if (drawing.ground) {
    body += `<path d="${drawing.ground.d}" fill="#000000" opacity="${tier === 0 ? 0.25 : 0.32}"/>`;
  }
  if (halo && silhouette.length) {
    body += `<g opacity="0.5">${underlay(halo, outer + 2.2 * U)}</g>`;
  }
  if (silhouette.length) body += underlay(INK, outer);
  body += visible.map(draw).join('');
  if (tier === 4) body += particles(drawing);

  const position = opts.x === undefined ? '' : ` x="${fmt(opts.x)}" y="${fmt(opts.y ?? 0)}"`;
  const label = (opts.title ?? drawing.asset).replace(/[&<>"]/g, '');
  const back = opts.background
    ? `<rect width="${drawing.width}" height="${drawing.height}" fill="${opts.background}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg"${position} width="${fmt(width)}" height="${fmt(height)}" ` +
    `viewBox="${view.map(fmt).join(' ')}" role="img" aria-label="${label}">` +
    `<defs>${defs.join('')}</defs>${back}${body}</svg>`
  );
}

/** [x, y, width, height] around everything a tier draws, outline included. */
export function contentBox(drawing: Drawing, tier: Tier): [number, number, number, number] {
  const solid = opsAt(drawing.ops, tier).filter(op => op.k !== 'glow');
  if (!solid.length) return [0, 0, drawing.width, drawing.height];
  const margin = 9 * drawing.unit;
  const x0 = Math.min(...solid.map(op => op.box[0])) - margin;
  const y0 = Math.min(...solid.map(op => op.box[1])) - margin;
  const x1 = Math.max(...solid.map(op => op.box[2])) + margin;
  const y1 = Math.max(...solid.map(op => op.box[3])) + margin;
  return [x0, y0, x1 - x0, y1 - y0];
}

/** q4 scene backing: a lit disc and a floor behind the subject. */
function backing(drawing: Drawing, pre: string, defs: string[]): string {
  if (drawing.particles === 'none') return '';
  const [light, deep] = PARTICLE_COLOUR[drawing.particles];
  const w = drawing.width;
  const h = drawing.height;
  const r = Math.min(w, h) * 0.48;
  const id = `${pre}-bg`;
  defs.push(linearGradient(`${id}-d`, [
    { offset: 0, colour: mixColour(deep, light, 0.35) },
    { offset: 1, colour: mixColour(deep, INK, 0.7) },
  ], [0, 0, 0, 1]));
  let rays = '';
  for (let i = 0; i < 9; i++) {
    const a = (-Math.PI * (i + 0.5)) / 9;
    const p = [[w / 2, h * 0.55], polar(w / 2, h * 0.55, r, a - 0.07), polar(w / 2, h * 0.55, r, a + 0.07)] as const;
    rays += `<polygon points="${pointsAttr(p)}" fill="${light}" opacity="0.14"/>`;
  }
  return (
    `<circle cx="${fmt(w / 2)}" cy="${fmt(h / 2)}" r="${fmt(r)}" fill="url(#${id}-d)"/>${rays}` +
    `<ellipse cx="${fmt(w / 2)}" cy="${fmt(drawing.anchors.pivot[1])}" rx="${fmt(r * 0.86)}" ry="${fmt(r * 0.13)}" fill="${light}" opacity="0.28"/>`
  );
}

/** q4 particles floating in a ring around the subject. */
function particles(drawing: Drawing): string {
  if (drawing.particles === 'none') return '';
  const kind = drawing.particles;
  const [light] = PARTICLE_COLOUR[kind];
  const rng = mulberry32(drawing.seed + 17);
  const w = drawing.width;
  const h = drawing.height;
  const U = drawing.unit;
  let out = '';
  for (let i = 0; i < 14; i++) {
    const a = ((i + rng() * 0.7) / 14) * Math.PI * 2;
    const reach = 0.39 + rng() * 0.07;
    const x = w / 2 + Math.cos(a) * w * reach;
    const y = h / 2 + Math.sin(a) * h * reach;
    const r = (2.2 + rng() * 3.4) * U;
    if (kind === 'spark') {
      out += `<polygon points="${pointsAttr(starPoints(x, y, r * 1.5, r * 0.35, 4))}" fill="${light}"/>`;
    } else if (kind === 'leaf') {
      out += `<ellipse cx="${fmt(x)}" cy="${fmt(y)}" rx="${fmt(r * 1.3)}" ry="${fmt(r * 0.55)}" transform="rotate(${fmt(rng() * 180)} ${fmt(x)} ${fmt(y)})" fill="${light}"/>`;
    } else if (kind === 'bubble') {
      out += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r)}" fill="none" stroke="${light}" stroke-width="${fmt(1.4 * U)}"/>`;
    } else {
      out += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r * 0.55)}" fill="${light}"/>`;
    }
  }
  return out;
}
