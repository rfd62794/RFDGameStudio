// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { Prim } from './types';

/** The slice of CanvasRenderingContext2D the renderer uses, so tests can pass a recorder. */
export interface Canvas2DLike {
  globalAlpha: number;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean): void;
  fill(): void;
  stroke(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
}

const DEG = Math.PI / 180;

/**
 * Draws a draw list. The effect is the only thing drawn: the host paints its own scene first and
 * applies nothing else. A shake `offset` primitive moves every other primitive in the list.
 */
export function drawPrims(g: Canvas2DLike, prims: readonly Prim[], view: { w: number; h: number }): void {
  g.save();
  g.lineCap = 'round';
  for (const p of prims) {
    if (p.k === 'offset') g.translate(p.dx, p.dy);
  }
  for (const p of prims) {
    if (p.k === 'offset') continue;
    g.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    switch (p.k) {
      case 'flash':
        g.fillStyle = p.colour;
        g.fillRect(-64, -64, view.w + 128, view.h + 128);
        break;
      case 'circle':
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        if (p.fill) {
          g.fillStyle = p.colour;
          g.fill();
        } else {
          g.strokeStyle = p.colour;
          g.lineWidth = p.width;
          g.stroke();
        }
        break;
      case 'line':
        g.beginPath();
        g.moveTo(p.x1, p.y1);
        g.lineTo(p.x2, p.y2);
        g.strokeStyle = p.colour;
        g.lineWidth = p.width;
        g.stroke();
        break;
      case 'polygon': {
        g.beginPath();
        g.moveTo(p.pts[0], p.pts[1]);
        for (let i = 2; i < p.pts.length; i += 2) g.lineTo(p.pts[i], p.pts[i + 1]);
        g.closePath();
        if (p.fill) {
          g.fillStyle = p.colour;
          g.fill();
        } else {
          g.strokeStyle = p.colour;
          g.lineWidth = p.width;
          g.stroke();
        }
        break;
      }
      case 'arc':
        g.beginPath();
        g.arc(p.x, p.y, p.r, p.a0 * DEG, p.a1 * DEG, p.a1 < p.a0);
        g.strokeStyle = p.colour;
        g.lineWidth = p.width;
        g.stroke();
        break;
      case 'rect':
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot * DEG);
        if (p.fill) {
          g.fillStyle = p.colour;
          g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        } else {
          g.strokeStyle = p.colour;
          g.lineWidth = p.width;
          g.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        g.restore();
        break;
    }
  }
  g.restore();
}
