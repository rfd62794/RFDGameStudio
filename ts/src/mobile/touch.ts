// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: touch input, pure logic (no DOM). Ported from the author's own engine-kit touch module
// (MIT, same author; see docs/MOBILE_KIT_PROVENANCE.md). Capability signals only, never a user-agent string.

export const STICK_DEAD = 14; // px a drag must travel before the stick starts
export const STICK_MAX = 48; // px of stick travel for magnitude 1
export const KEY_DEAD = 0.3; // stick magnitude below which no movement key is held
export const SECTOR = Math.sin(Math.PI / 8); // eight-way sector edge (22.5 degrees)

export type Scheme = 'touch' | 'mouse';
export type ScreenClass = 'phone' | 'tablet' | 'desktop';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Screen class from the short side in CSS px: under 600 phone, 600..1024 tablet, above desktop. */
export function screenClass(w: number, h: number): ScreenClass {
  const s = Math.min(+w || 0, +h || 0);
  return s <= 0 ? 'desktop' : s < 600 ? 'phone' : s <= 1024 ? 'tablet' : 'desktop';
}

export interface DetectInput {
  coarse?: boolean;
  hoverNone?: boolean;
  maxTouchPoints?: number;
  width?: number;
  height?: number;
  dpr?: number;
  override?: 'auto' | 'touch' | 'mouse';
}

/**
 * The auto-on rule. Touch when the primary pointer is a finger: coarse and cannot hover, or coarse with touch
 * points, or cannot hover with touch points (tablets in "desktop site" mode). A touchscreen laptop (fine pointer
 * that can hover) stays mouse. A non-auto override wins for the scheme, never for the screen class.
 */
export function detect(o: DetectInput = {}): { scheme: Scheme; screen: ScreenClass; renderScale: number } {
  const pts = +(o.maxTouchPoints ?? 0) || 0;
  const touch = (!!o.coarse && !!o.hoverNone) || (!!o.coarse && pts > 0) || (!!o.hoverNone && pts > 0);
  let scheme: Scheme = touch ? 'touch' : 'mouse';
  if (o.override === 'touch' || o.override === 'mouse') scheme = o.override;
  return { scheme, screen: screenClass(o.width ?? 0, o.height ?? 0), renderScale: clamp(+(o.dpr ?? 1) || 1, 1, 2) };
}

/** Live switching on a hybrid device: the last real pointer decides; a pen or unknown pointer keeps the current scheme. */
export function schemeForPointer(current: Scheme, pointerType: string): Scheme {
  return pointerType === 'touch' ? 'touch' : pointerType === 'mouse' ? 'mouse' : current;
}

/** A stick vector (each axis -1..1) to the movement keys WASD holds: eight sectors, magnitude only gates the dead zone. */
export function stickToKeys(dx: number, dy: number, dead: number = KEY_DEAD): Array<'w' | 'a' | 's' | 'd'> {
  const m = Math.hypot(dx, dy);
  if (!isFinite(m) || m < dead) return [];
  const out: Array<'w' | 'a' | 's' | 'd'> = [];
  if (dy < -SECTOR * m) out.push('w');
  if (dx < -SECTOR * m) out.push('a');
  if (dy > SECTOR * m) out.push('s');
  if (dx > SECTOR * m) out.push('d');
  return out;
}

/** Stick vector from a drag: origin and current point -> {dx, dy, mag} with dx/dy in -1..1. */
export function stickVector(ox: number, oy: number, x: number, y: number, max: number = STICK_MAX) {
  const dx = clamp((x - ox) / max, -1, 1);
  const dy = clamp((y - oy) / max, -1, 1);
  return { dx, dy, mag: Math.min(1, Math.hypot(x - ox, y - oy) / max), active: Math.hypot(x - ox, y - oy) > STICK_DEAD };
}

/** Touch feel defaults (ms / px). tapMs <= pressMs. */
export const FEEL = { tapMove: 10, tapMs: 300, pressMs: 350 };

/** What a released press was: a tap, a long-press, or neither (moved too far / held between the two). */
export function classifyPress(heldMs: number, travelPx: number, feel = FEEL): 'tap' | 'longpress' | 'none' {
  if (travelPx > feel.tapMove) return 'none';
  if (heldMs >= feel.pressMs) return 'longpress';
  if (heldMs < feel.tapMs) return 'tap';
  return 'none';
}
