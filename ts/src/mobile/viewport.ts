// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: viewport and safe areas. Ported from the author's own engine-kit viewport module (MIT, same author;
// see docs/MOBILE_KIT_PROVENANCE.md). The page is laid out in the VISIBLE rect: when the browser's own bars cover
// the bottom of the layout viewport, --mk-vv-gap carries that gap so bottom-anchored controls stay visible.

import { screenClass, type ScreenClass } from './touch';
import { hudScale, pickPreset } from './hudZones';

const num = (v: unknown, d: number, lo: number, hi: number) => {
  const n = Number(v);
  return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};

/** Device class from the visible size (short side < 600 phone). */
export function deviceClass(w: number, h: number): ScreenClass {
  return screenClass(w, h);
}

/** px the browser covers at the bottom of the layout viewport: never negative, capped at 40% of the height. */
export function viewportGap(o: { layoutH: number; vv?: { height?: number; offsetTop?: number } | null; floorPx?: number }): number {
  const lh = +o.layoutH || 0;
  const floor = num(o.floorPx ?? 0, 0, 0, 240);
  if (!o.vv || !lh) return Math.round(floor);
  const g = lh - ((+(o.vv.height ?? 0) || lh) + (+(o.vv.offsetTop ?? 0) || 0));
  return Math.round(Math.max(floor, Math.max(0, Math.min(g, lh * 0.4))));
}

export const VIEWPORT_CONTENT = 'width=device-width, initial-scale=1, viewport-fit=cover';

/** Make sure the page has a viewport meta with viewport-fit=cover, so env(safe-area-inset-*) is real. */
export function ensureViewportMeta(doc: Document): HTMLMetaElement {
  let meta = doc.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
  if (!meta) {
    meta = doc.createElement('meta');
    meta.name = 'viewport';
    meta.content = VIEWPORT_CONTENT;
    doc.head.appendChild(meta);
    return meta;
  }
  const c = meta.content || '';
  if (!/viewport-fit\s*=\s*cover/.test(c)) meta.content = c ? c.replace(/\s*$/, '') + ', viewport-fit=cover' : VIEWPORT_CONTENT;
  return meta;
}

export interface ViewportHandle {
  update: () => void;
  state: { gap: number; cls: ScreenClass; scale: number };
  destroy: () => void;
}

/** DOM adapter: track the visible rect, set --mk-vv-gap and html classes mk-phone|mk-tablet|mk-desktop. */
export function mountViewport(win: Window, doc: Document, opts: { floorPx?: number } = {}): ViewportHandle {
  const root = doc.documentElement;
  const state = { gap: -1, cls: 'desktop' as ScreenClass, scale: 1 };
  ensureViewportMeta(doc);
  function update() {
    const vv = win.visualViewport;
    const w = vv ? vv.width : win.innerWidth;
    const h = vv ? vv.height : win.innerHeight;
    const cls = deviceClass(w, h);
    if (cls !== state.cls) {
      root.classList.remove('mk-phone', 'mk-tablet', 'mk-desktop');
      root.classList.add('mk-' + cls);
      state.cls = cls;
    }
    // Responsive HUD scale: --mk-hud-scale (0.9..1.3 on touch-size screens, 1 on desktop) for HUD text / chips.
    const fine = !!win.matchMedia?.('(pointer: fine)').matches;
    const scale = hudScale(w, h, pickPreset(w, h, fine));
    if (scale !== state.scale) {
      state.scale = scale;
      root.style.setProperty('--mk-hud-scale', String(scale));
    }
    const g = viewportGap({ layoutH: root.clientHeight || win.innerHeight, vv, floorPx: opts.floorPx });
    if (g === state.gap) return;
    state.gap = g;
    root.style.setProperty('--mk-vv-gap', g + 'px');
    root.classList.toggle('mk-vvgap', g > 0);
  }
  const evs = ['resize', 'orientationchange'];
  evs.forEach((e) => win.addEventListener(e, update));
  win.visualViewport?.addEventListener('resize', update);
  win.visualViewport?.addEventListener('scroll', update);
  state.cls = 'desktop';
  root.classList.add('mk-desktop');
  update();
  return {
    update,
    state,
    destroy() {
      evs.forEach((e) => win.removeEventListener(e, update));
      win.visualViewport?.removeEventListener('resize', update);
      win.visualViewport?.removeEventListener('scroll', update);
      // leave no classes or properties behind, so a later mount starts clean
      root.classList.remove('mk-phone', 'mk-tablet', 'mk-desktop', 'mk-vvgap');
      root.style.removeProperty('--mk-vv-gap');
      root.style.removeProperty('--mk-hud-scale');
    },
  };
}
