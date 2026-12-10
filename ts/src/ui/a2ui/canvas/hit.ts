/**
 * Pure hit-testing for the A2UI canvas adapter.
 *
 * - The hit list is built from a layout: interactive controls, ChoicePicker option chips,
 *   opaque surfaces (Card, Panel, open Modal panel), the Modal scrim, and GameView rects.
 * - Only the top-most layer under the point counts (an open Modal's scrim covers the viewport,
 *   so nothing beneath it can be hit).
 * - In that layer: a control whose own rect holds the point wins (highest z); else a control
 *   whose rect padded out to the minimum touch target holds it (nearest centre); else the
 *   top-most surface or scrim, which blocks the game but does nothing.
 * - A GameView on top, or nothing at all, returns null: the point is not the surface's, and the
 *   adapter leaves the event alone. That is not a DOM pass-through: an overlay canvas still
 *   receives the event, and the element beneath it does not. The host forwards such events to
 *   the game itself, or keeps the overlay no larger than the surface needs.
 */
import type { DeviceClass, Rect } from '../types';
import { canvasThemeFor, choiceOptions, type CanvasTheme, type LayoutResult } from './layout';

export type HitKind = 'control' | 'option' | 'surface' | 'scrim' | 'gameview';

export interface HitEntry {
  /** Node id (for an option chip, the ChoicePicker's id). */
  id: string;
  rect: Rect;
  /** `rect` grown to the minimum touch target (controls and options only). */
  padded: Rect;
  z: number;
  layer: number;
  kind: HitKind;
  /** For kind 'option': index into the ChoicePicker's options. */
  optionIndex?: number;
}

const CONTROL_TYPES = new Set(['Button', 'CheckBox', 'Slider', 'ChoicePicker']);
const SURFACE_TYPES = new Set(['Card', 'Panel']);

export function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const btm = Math.min(a.y + a.h, b.y + b.h);
  if (r <= x || btm <= y) return null;
  return { x, y, w: r - x, h: btm - y };
}

export function padToTarget(r: Rect, min: number): Rect {
  const w = Math.max(r.w, min);
  const h = Math.max(r.h, min);
  return { x: r.x - (w - r.w) / 2, y: r.y - (h - r.h) / 2, w, h };
}

export function contains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function buildHitList(
  layout: LayoutResult,
  deviceClass: DeviceClass,
  theme: CanvasTheme = canvasThemeFor(deviceClass),
): HitEntry[] {
  const min = theme.minTouch[deviceClass];
  const out: HitEntry[] = [];
  const push = (e: Omit<HitEntry, 'padded'>, clip: Rect | undefined, pad: boolean) => {
    const rect = clip ? intersect(e.rect, clip) : e.rect;
    if (!rect) return;
    let padded = pad ? padToTarget(e.rect, min) : rect;
    if (clip && pad) padded = intersect(padded, clip) ?? rect;
    out.push({ ...e, rect, padded });
  };
  for (const e of layout.order) {
    const t = e.node.type;
    if (e.overlay) {
      out.push({ id: e.id, rect: e.overlay.scrim, padded: e.overlay.scrim, z: e.z - 0.5, layer: e.layer, kind: 'scrim' });
      out.push({ id: e.id, rect: e.overlay.panel, padded: e.overlay.panel, z: e.z, layer: e.layer, kind: 'surface' });
      continue;
    }
    if (CONTROL_TYPES.has(t)) {
      push({ id: e.id, rect: e.rect, z: e.z, layer: e.layer, kind: 'control' }, e.clip, true);
      if (t === 'ChoicePicker') {
        choiceOptions(e.node).forEach((_, i) => {
          const r = layout.parts.get(`${e.id}#${i}`);
          if (r) push({ id: e.id, rect: r, z: e.z + 0.1, layer: e.layer, kind: 'option', optionIndex: i }, e.clip, true);
        });
      }
    } else if (SURFACE_TYPES.has(t)) {
      push({ id: e.id, rect: e.rect, z: e.z, layer: e.layer, kind: 'surface' }, e.clip, false);
    } else if (t === 'GameView') {
      push({ id: e.id, rect: e.rect, z: e.z, layer: e.layer, kind: 'gameview' }, e.clip, false);
    }
  }
  return out;
}

const isControl = (h: HitEntry) => h.kind === 'control' || h.kind === 'option';

/** The entry at (x, y) in CSS px, or null when the point is not the surface's (the host's game should get the event). */
export function hitTest(list: HitEntry[], x: number, y: number): HitEntry | null {
  let top = -1;
  for (const h of list) {
    if ((contains(h.rect, x, y) || (isControl(h) && contains(h.padded, x, y))) && h.layer > top) top = h.layer;
  }
  if (top < 0) return null;
  const layer = list.filter((h) => h.layer === top);

  let best: HitEntry | null = null;
  for (const h of layer) {
    if (isControl(h) && contains(h.rect, x, y) && (!best || h.z > best.z)) best = h;
  }
  if (best) return best;

  let bestD = Infinity;
  for (const h of layer) {
    if (!isControl(h) || !contains(h.padded, x, y)) continue;
    const cx = h.rect.x + h.rect.w / 2;
    const cy = h.rect.y + h.rect.h / 2;
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bestD || (d === bestD && best && h.z > best.z)) {
      bestD = d;
      best = h;
    }
  }
  if (best) return best;

  for (const h of layer) {
    if (!isControl(h) && contains(h.rect, x, y) && (!best || h.z > best.z)) best = h;
  }
  if (!best || best.kind === 'gameview') return null;
  return best;
}
