/**
 * Pure geometry, colour and paint primitives for shape-drawn art.
 *
 * No DOM, no React, no imports: every function returns plain data or an SVG
 * string, so any host (web, native exporter, another project) can use it.
 * All output is deterministic. Numbers are written with at most one decimal.
 */

export type Pt = readonly [number, number];

/** Format a number for SVG output: one decimal at most, never "-0". */
export function fmt(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? '0' : String(r);
}

export function pointsAttr(points: readonly Pt[]): string {
  return points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ');
}

export function polar(cx: number, cy: number, r: number, angle: number): Pt {
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

/** Point a fraction t from a to b, pushed sideways by `off`. */
export function alongPoint(a: Pt, b: Pt, t: number, off = 0): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [a[0] + dx * t - (dy / len) * off, a[1] + dy * t + (dx / len) * off];
}

/** Mirror points about the vertical line x = axis. */
export function mirrorX(points: readonly Pt[], axis: number): Pt[] {
  return points.map(([x, y]) => [2 * axis - x, y] as Pt);
}

/** |x/a|^n + |y/b|^n = 1. n = 2 is an ellipse, larger n squares the corners. */
export function superellipsePoints(
  cx: number, cy: number, a: number, b: number, n: number, steps = 40,
): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (2 * Math.PI * i) / steps;
    const c = Math.cos(t);
    const s = Math.sin(t);
    out.push([
      cx + a * Math.sign(c) * Math.abs(c) ** (2 / n),
      cy + b * Math.sign(s) * Math.abs(s) ** (2 / n),
    ]);
  }
  return out;
}

/** Regular polygon, optionally stretched. `turn` is the angle of the first corner. */
export function ngonPoints(
  cx: number, cy: number, r: number, n: number, turn = -Math.PI / 2, sx = 1, sy = 1,
): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = turn + (2 * Math.PI * i) / n;
    out.push([cx + sx * r * Math.cos(a), cy + sy * r * Math.sin(a)]);
  }
  return out;
}

export function starPoints(
  cx: number, cy: number, outer: number, inner: number, n: number, turn = -Math.PI / 2,
): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n * 2; i++) {
    out.push(polar(cx, cy, i % 2 === 0 ? outer : inner, turn + (Math.PI * i) / n));
  }
  return out;
}

/** A limb segment: two circles joined by their outline, from joint a to joint b. */
export function taperPoints(a: Pt, b: Pt, ra: number, rb: number, steps = 8): Pt[] {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    out.push(polar(a[0], a[1], ra, ang + Math.PI / 2 + (Math.PI * i) / steps));
  }
  for (let i = 0; i <= steps; i++) {
    out.push(polar(b[0], b[1], rb, ang - Math.PI / 2 + (Math.PI * i) / steps));
  }
  return out;
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return 0.5 * (
    2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
    (3 * p1 - p0 - 3 * p2 + p3) * t * t * t
  );
}

/** Resample an open curve through the joints, interpolating a radius for each sample. */
export function sampleSpine(
  joints: readonly Pt[], radii: readonly number[], perSegment = 6,
): { points: Pt[]; radii: number[] } {
  const n = joints.length;
  const points: Pt[] = [];
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = joints[Math.max(0, i - 1)];
    const p1 = joints[i];
    const p2 = joints[i + 1];
    const p3 = joints[Math.min(n - 1, i + 2)];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      points.push([
        catmull(p0[0], p1[0], p2[0], p3[0], t),
        catmull(p0[1], p1[1], p2[1], p3[1], t),
      ]);
      out.push(radii[i] + (radii[i + 1] - radii[i]) * t);
    }
  }
  points.push(joints[n - 1]);
  out.push(radii[n - 1]);
  return { points, radii: out };
}

/**
 * Outline of a many-jointed tapered limb (leg, neck, tail, tentacle) as one
 * polygon with round ends. `smooth` curves the spine through the joints.
 */
export function chainPoints(
  joints: readonly Pt[], radii: readonly number[], smooth = true, capSteps = 5,
): Pt[] {
  if (joints.length !== radii.length || joints.length < 2) {
    throw new Error('chainPoints needs at least two joints and one radius per joint');
  }
  const spine = smooth && joints.length > 2
    ? sampleSpine(joints, radii, 5)
    : { points: [...joints], radii: [...radii] };
  const p = spine.points;
  const r = spine.radii;
  const n = p.length;
  const dir: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[Math.min(n - 1, i + 1)];
    dir.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) out.push(polar(p[i][0], p[i][1], r[i], dir[i] + Math.PI / 2));
  for (let s = 1; s < capSteps; s++) {
    out.push(polar(p[n - 1][0], p[n - 1][1], r[n - 1], dir[n - 1] + Math.PI / 2 - (Math.PI * s) / capSteps));
  }
  for (let i = n - 1; i >= 0; i--) out.push(polar(p[i][0], p[i][1], r[i], dir[i] - Math.PI / 2));
  for (let s = 1; s < capSteps; s++) {
    out.push(polar(p[0][0], p[0][1], r[0], dir[0] - Math.PI / 2 - (Math.PI * s) / capSteps));
  }
  return out;
}

export function polygonPath(points: readonly Pt[]): string {
  return `M${points.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`;
}

function bezierSegment(p0: Pt, p1: Pt, p2: Pt, p3: Pt, tension: number): string {
  const k = tension / 6;
  return (
    `C${fmt(p1[0] + (p2[0] - p0[0]) * k)} ${fmt(p1[1] + (p2[1] - p0[1]) * k)} ` +
    `${fmt(p2[0] - (p3[0] - p1[0]) * k)} ${fmt(p2[1] - (p3[1] - p1[1]) * k)} ` +
    `${fmt(p2[0])} ${fmt(p2[1])}`
  );
}

/** Closed Catmull-Rom curve through the points, written as cubic Beziers. */
export function smoothClosedPath(points: readonly Pt[], tension = 1): string {
  const n = points.length;
  let d = `M${fmt(points[0][0])} ${fmt(points[0][1])}`;
  for (let i = 0; i < n; i++) {
    d += bezierSegment(
      points[(i - 1 + n) % n], points[i], points[(i + 1) % n], points[(i + 2) % n], tension,
    );
  }
  return `${d}Z`;
}

/** Open Catmull-Rom curve through the points. */
export function smoothOpenPath(points: readonly Pt[], tension = 1): string {
  const n = points.length;
  let d = `M${fmt(points[0][0])} ${fmt(points[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    d += bezierSegment(
      points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)], tension,
    );
  }
  return d;
}

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

export function parseHex(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`expected #rrggbb, got "${hex}"`);
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function mixColour(a: string, b: string, t: number): string {
  const x = parseHex(a);
  const y = parseHex(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

export const lighten = (c: string, t: number): string => mixColour(c, '#ffffff', t);
export const darken = (c: string, t: number): string => mixColour(c, '#0a0c1a', t);

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------------------
// Paint
// ---------------------------------------------------------------------------

export const INK = '#0b0f1a';

export interface GradientStop {
  offset: number;
  colour: string;
}

export function linearGradient(
  id: string, stops: readonly GradientStop[], vector: readonly [number, number, number, number] = [0, 0, 0.7, 1],
): string {
  const [x1, y1, x2, y2] = vector;
  const body = stops.map(s => `<stop offset="${s.offset}" stop-color="${s.colour}"/>`).join('');
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${body}</linearGradient>`;
}

/** Volume from one base colour: lit from the top left, shaded to the bottom right. */
export function topLeftLightGradient(id: string, base: string, light = 0.42, shade = 0.42): string {
  return linearGradient(id, [
    { offset: 0, colour: lighten(base, light) },
    { offset: 0.48, colour: base },
    { offset: 1, colour: darken(base, shade) },
  ]);
}

export function outlineAttrs(width: number, colour: string = INK): string {
  return width > 0
    ? ` stroke="${colour}" stroke-width="${fmt(width)}" stroke-linejoin="round" stroke-linecap="round"`
    : '';
}

/** Turn any label into a safe id fragment. */
export function slug(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
}

export interface IdScope {
  /** A new id fragment, unique within this scope and the same on every run. */
  next(label: string): string;
}

/** One scope per page lets many sprites share a document without id clashes. */
export function createIdScope(prefix = 'sk'): IdScope {
  let count = 0;
  return {
    next(label: string): string {
      count += 1;
      return `${prefix}${count}-${slug(label)}`;
    },
  };
}
