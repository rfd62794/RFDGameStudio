// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: one entry point a Studio game calls. See docs/MOBILE_KIT.md.
//   const kit = mountMobileKit({ actions: [{ id: 'fire', label: 'FIRE', key: ' ' }] });
//   ... kit.destroy() on unmount.
// On a mouse device it only sets up the viewport, classes and the arcade pill; the pad and buttons appear when the
// auto-on rule says touch (or ?touch=1 / ?touch=0 overrides it), and switch live on a hybrid device.

import { detect, schemeForPointer, type Scheme } from './touch';
import { mountViewport } from './viewport';
import { injectMobileStyles } from './styles';
import { adoptArcadeReturn } from './arcadeBack';
import { createMovePad, createActionButtons, type ActionDef, type MovePadHandle } from './movePad';

export * from './touch';
export * from './viewport';
export * from './hudZones';
export * from './movePad';
export * from './arcadeBack';
export * from './styles';

export interface MobileKitOptions {
  win?: Window;
  doc?: Document;
  /** show the move pad (default true) */
  movePad?: boolean;
  actions?: ActionDef[];
  /** analog vector for games that steer by vector */
  onVector?: (dx: number, dy: number) => void;
  emitKeys?: boolean;
  /** called when the scheme flips */
  onScheme?: (s: Scheme) => void;
  /** force a scheme (tests, settings) */
  override?: 'auto' | 'touch' | 'mouse';
}

export interface MobileKit {
  scheme: () => Scheme;
  destroy: () => void;
}

export function readOverride(win: Window): 'auto' | 'touch' | 'mouse' {
  try {
    const q = new URLSearchParams(win.location.search).get('touch');
    if (q === '1') return 'touch';
    if (q === '0') return 'mouse';
  } catch { /* no location */ }
  return 'auto';
}

export function detectFromWindow(win: Window, override?: 'auto' | 'touch' | 'mouse') {
  const mq = (q: string) => !!win.matchMedia?.(q).matches;
  return detect({
    coarse: mq('(pointer: coarse)'),
    hoverNone: mq('(hover: none)'),
    maxTouchPoints: win.navigator?.maxTouchPoints ?? 0,
    width: win.innerWidth,
    height: win.innerHeight,
    dpr: win.devicePixelRatio,
    override: override ?? readOverride(win),
  });
}

export function mountMobileKit(o: MobileKitOptions = {}): MobileKit {
  const win = o.win ?? window;
  const doc = o.doc ?? document;
  const root = doc.documentElement;
  injectMobileStyles(doc);
  const vp = mountViewport(win, doc);
  const ret = adoptArcadeReturn(doc);
  const override = o.override ?? readOverride(win);
  let scheme: Scheme = detectFromWindow(win, override).scheme;
  let pad: MovePadHandle | null = null;
  let btns: { destroy: () => void } | null = null;

  const build = () => {
    root.classList.toggle('mk-touch', scheme === 'touch');
    root.classList.toggle('mk-mouse', scheme !== 'touch');
    if (scheme === 'touch') {
      if (!pad && o.movePad !== false) pad = createMovePad({ doc, keyTarget: win, onVector: o.onVector, emitKeys: o.emitKeys });
      if (!btns && o.actions?.length) btns = createActionButtons(o.actions, { doc, keyTarget: win });
    } else {
      pad?.destroy(); pad = null;
      btns?.destroy(); btns = null;
    }
  };
  build();
  const onPointer = (e: PointerEvent) => {
    if (override !== 'auto') return;
    const next = schemeForPointer(scheme, e.pointerType);
    if (next !== scheme) { scheme = next; build(); o.onScheme?.(scheme); }
  };
  win.addEventListener('pointerdown', onPointer, true);
  return {
    scheme: () => scheme,
    destroy() {
      win.removeEventListener('pointerdown', onPointer, true);
      pad?.destroy(); btns?.destroy();
      vp.destroy(); ret.destroy();
      root.classList.remove('mk-touch', 'mk-mouse');
    },
  };
}

/**
 * The light shell every Studio GameShell page gets: viewport-fit=cover, safe-area classes and the arcade pill rule.
 * No move pad and no buttons; a game opts into those with mountMobileKit().
 */
export function mountMobileShell(win: Window = window, doc: Document = document): { destroy: () => void } {
  injectMobileStyles(doc);
  const vp = mountViewport(win, doc);
  const ret = adoptArcadeReturn(doc);
  // html.mk-touch / html.mk-mouse so a page can word its hints for fingers; follows the last real pointer.
  const root = doc.documentElement;
  const override = readOverride(win);
  let scheme: Scheme = detectFromWindow(win, override).scheme;
  const paint = () => { root.classList.toggle('mk-touch', scheme === 'touch'); root.classList.toggle('mk-mouse', scheme !== 'touch'); };
  paint();
  const onPointer = (e: PointerEvent) => {
    if (override !== 'auto') return;
    const next = schemeForPointer(scheme, e.pointerType);
    if (next !== scheme) { scheme = next; paint(); }
  };
  win.addEventListener('pointerdown', onPointer, true);
  return {
    destroy: () => {
      win.removeEventListener('pointerdown', onPointer, true);
      vp.destroy();
      ret.destroy();
      root.classList.remove('mk-touch', 'mk-mouse');
    },
  };
}
