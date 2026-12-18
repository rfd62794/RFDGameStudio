// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: HUD zones. A slim port of the author's own engine-kit HUD-zone layout (MIT, same author; see
// docs/MOBILE_KIT_PROVENANCE.md). Named screen zones are computed once from the visible size, the safe-area insets
// and the space the arcade back control reserves at the top; widgets register into a zone instead of hard-coding
// fixed positions. The move pad owns bottom-left and the action buttons own bottom-right on a touch scheme.

export type ZoneName = 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
export type Preset = 'phone-portrait' | 'phone-landscape' | 'tablet-portrait' | 'tablet-landscape' | 'desktop';

export interface Insets { top: number; right: number; bottom: number; left: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** Portrait phone / landscape phone / tablet / desktop (a fine pointer on a big landscape screen). */
export function pickPreset(vw: number, vh: number, fine: boolean): Preset {
  const short = Math.min(vw, vh);
  if (fine && vw >= 640 && vh >= 420) return 'desktop';
  if (vh > vw) return short >= 600 ? 'tablet-portrait' : 'phone-portrait';
  return vw >= 900 && vh >= 600 ? 'tablet-landscape' : 'phone-landscape';
}

/** Size of a touch control for a preset (px): at least the 44 px platform minimum. */
export function controlSize(preset: Preset): number {
  return preset === 'desktop' ? 40 : preset.startsWith('tablet') ? 64 : 56;
}

/**
 * Responsive HUD scale: 1 on a desktop, and on a touch screen the short side over a 390 px phone, clamped to
 * 0.9..1.3 so chips and text stay legible on a small phone and do not balloon on a tablet. Written to --mk-hud-scale.
 */
export function hudScale(vw: number, vh: number, preset: Preset): number {
  if (preset === 'desktop') return 1;
  const s = Math.min(vw, vh) / 390;
  const clamped = Math.max(0.9, Math.min(1.3, isFinite(s) ? s : 1));
  return Math.round(clamped * 100) / 100;
}

/**
 * Zone rectangles in CSS px. topReserve = px the arcade back control needs above the HUD; gap = the visual-viewport
 * gap at the bottom (browser bars). Bottom zones are as tall as the move pad needs on a touch preset.
 */
export function zoneRects(o: { vw: number; vh: number; preset: Preset; insets?: Partial<Insets>; topReserve?: number; gap?: number; margin?: number }): Record<ZoneName, Rect> {
  const ins: Insets = { top: 0, right: 0, bottom: 0, left: 0, ...(o.insets || {}) };
  const m = o.margin ?? 8;
  const top = Math.max(ins.top, m) + (o.topReserve ?? 0);
  const left = Math.max(ins.left, m);
  const right = o.vw - Math.max(ins.right, m);
  const bottom = o.vh - Math.max(ins.bottom, m) - (o.gap ?? 0);
  const third = (right - left) / 3;
  const topH = o.preset === 'desktop' ? 56 : 64;
  const botH = o.preset === 'desktop' ? 72 : controlSize(o.preset) * 2 + 24;
  return {
    'top-left': { x: left, y: top, w: third, h: topH },
    'top-center': { x: left + third, y: top, w: third, h: topH },
    'top-right': { x: left + 2 * third, y: top, w: third, h: topH },
    'bottom-left': { x: left, y: bottom - botH, w: third, h: botH },
    'bottom-center': { x: left + third, y: bottom - botH, w: third, h: botH },
    'bottom-right': { x: left + 2 * third, y: bottom - botH, w: third, h: botH },
  };
}

/** True when two rects overlap (used by tests and the debug overlay to prove nothing covers the title). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Write the zones as CSS custom properties (--mk-z-<zone>-x/y/w/h) and the bottom HUD lift (--mk-hud-lift). */
export function applyZones(root: HTMLElement, zones: Record<ZoneName, Rect>, vh: number): void {
  for (const [k, r] of Object.entries(zones)) {
    root.style.setProperty(`--mk-z-${k}-x`, r.x + 'px');
    root.style.setProperty(`--mk-z-${k}-y`, r.y + 'px');
    root.style.setProperty(`--mk-z-${k}-w`, r.w + 'px');
    root.style.setProperty(`--mk-z-${k}-h`, r.h + 'px');
  }
  const bl = zones['bottom-left'];
  root.style.setProperty('--mk-hud-lift', Math.max(0, Math.round(vh - bl.y)) + 'px');
}
