/**
 * Layout parity helpers (plan §8.9 step 2). The DOM renderer is the reference: each component's
 * box is read by its data-a2ui-id, and the canvas adapter's rects come from its layout pass
 * (window.__a2uiCanvasRects). Used by the demo's ?parity=1 page and by the e2e test
 * tests/e2e/test_a2ui_canvas_parity.py, which runs the same comparison in headless Chromium.
 */
import type { Rect } from '../../ui/a2ui/types';

/** Tolerance: a delta passes when it is within `px` or within `pct` of the component's size on that axis. */
export const PARITY_TOLERANCE = { px: 2, pct: 0.02 };

/**
 * Boxes of the DOM renderer's components by id, in the page's CSS px. An open Modal's box is its
 * dialog (the canvas adapter maps a Modal's id to the dialog rect while open); the content of a
 * closed Modal and the accessibility mirror of a canvas on the same page are skipped.
 */
export function domRects(doc: Document): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  doc.querySelectorAll<HTMLElement>('.a2ui-root [data-a2ui-id]').forEach((el) => {
    if (el.closest('[data-a2ui-mirror]') || el.closest('.a2ui-modal-layer[hidden]')) return;
    const id = el.getAttribute('data-a2ui-id')!;
    let box: Element = el;
    if (el.classList.contains('a2ui-modal')) {
      const layer = el.querySelector<HTMLElement>(':scope > .a2ui-modal-layer');
      const dialog = layer?.querySelector('[role=dialog]');
      if (layer && !layer.hidden && dialog) box = dialog;
    }
    const r = box.getBoundingClientRect();
    out[id] = { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  return out;
}

export interface ParityRow {
  id: string;
  dom: Rect | null;
  canvas: Rect | null;
  /** Largest absolute delta over x, y, w, h (Infinity when one side is missing). */
  worst: number;
  ok: boolean;
}

function within(d: number, size: number): boolean {
  return Math.abs(d) <= Math.max(PARITY_TOLERANCE.px, PARITY_TOLERANCE.pct * Math.abs(size));
}

/** Compare every id present on either side. */
export function compareRects(dom: Record<string, Rect>, canvas: Record<string, Rect>): ParityRow[] {
  const ids = [...new Set([...Object.keys(dom), ...Object.keys(canvas)])].sort();
  return ids.map((id) => {
    const a = dom[id] ?? null;
    const b = canvas[id] ?? null;
    if (!a || !b) return { id, dom: a, canvas: b, worst: Infinity, ok: false };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dw = b.w - a.w;
    const dh = b.h - a.h;
    const ok = within(dx, a.w) && within(dy, a.h) && within(dw, a.w) && within(dh, a.h);
    return { id, dom: a, canvas: b, worst: Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dw), Math.abs(dh)), ok };
  });
}

const round = (n: number) => Math.round(n * 100) / 100;

/** A plain-text table of a comparison, one line per component. */
export function parityTable(rows: ParityRow[]): string {
  const fmt = (r: Rect | null) => (r ? `${round(r.x)},${round(r.y)} ${round(r.w)}x${round(r.h)}` : 'missing');
  return rows
    .map((r) => `${r.ok ? 'ok  ' : 'FAIL'} ${r.id.padEnd(18)} dom ${fmt(r.dom).padEnd(26)} canvas ${fmt(r.canvas).padEnd(26)} worst ${round(r.worst)}px`)
    .join('\n');
}
