// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { Prim } from './types';

const f = (n: number): string => (Math.round(n * 100) / 100).toString();

function style(p: { fill?: boolean; width?: number; colour: string; alpha: number }): string {
  const a = Math.max(0, Math.min(1, p.alpha));
  return p.fill
    ? `fill="${p.colour}" fill-opacity="${f(a)}" stroke="none"`
    : `fill="none" stroke="${p.colour}" stroke-opacity="${f(a)}" stroke-width="${f(p.width ?? 1)}" stroke-linecap="round"`;
}

function arcPath(x: number, y: number, r: number, a0: number, a1: number): string {
  const rad = Math.PI / 180;
  const sx = x + Math.cos(a0 * rad) * r;
  const sy = y + Math.sin(a0 * rad) * r;
  const ex = x + Math.cos(a1 * rad) * r;
  const ey = y + Math.sin(a1 * rad) * r;
  const sweep = a1 >= a0 ? 1 : 0;
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  return `M${f(sx)} ${f(sy)}A${f(r)} ${f(r)} 0 ${large} ${sweep} ${f(ex)} ${f(ey)}`;
}

/** SVG markup (no wrapper) for a draw list: the same list the canvas renderer draws. */
export function primsToSvg(prims: readonly Prim[], view: { w: number; h: number }): string {
  let dx = 0;
  let dy = 0;
  for (const p of prims) if (p.k === 'offset') { dx += p.dx; dy += p.dy; }
  const parts: string[] = [];
  for (const p of prims) {
    switch (p.k) {
      case 'flash':
        parts.push(`<rect x="0" y="0" width="${view.w}" height="${view.h}" fill="${p.colour}" fill-opacity="${f(p.alpha)}"/>`);
        break;
      case 'circle':
        parts.push(`<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(p.r)}" ${style(p)}/>`);
        break;
      case 'line':
        parts.push(`<line x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}" ${style({ ...p, fill: false })}/>`);
        break;
      case 'polygon': {
        const pts: string[] = [];
        for (let i = 0; i < p.pts.length; i += 2) pts.push(`${f(p.pts[i])},${f(p.pts[i + 1])}`);
        parts.push(`<polygon points="${pts.join(' ')}" ${style(p)}/>`);
        break;
      }
      case 'arc':
        parts.push(`<path d="${arcPath(p.x, p.y, p.r, p.a0, p.a1)}" ${style({ ...p, fill: false })}/>`);
        break;
      case 'rect':
        parts.push(
          `<rect x="${f(-p.w / 2)}" y="${f(-p.h / 2)}" width="${f(p.w)}" height="${f(p.h)}" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)})" ${style(p)}/>`,
        );
        break;
      case 'offset':
        break;
    }
  }
  return dx || dy ? `<g transform="translate(${f(dx)} ${f(dy)})">${parts.join('')}</g>` : parts.join('');
}
