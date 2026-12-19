// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shared mobile kit (src/mobile): the auto-on rule, the stick-to-WASD mapping, press classification, viewport gap,
// HUD zones, and the DOM move pad / action buttons driving the same key events the keyboard sends.
import { describe, it, expect, afterEach } from 'vitest';
import {
  detect, screenClass, schemeForPointer, stickToKeys, stickVector, classifyPress,
  viewportGap, ensureViewportMeta, pickPreset, zoneRects, overlaps, controlSize,
  hudScale, mountViewport, syncHeld, createMovePad, createActionButtons, mountMobileKit, mountMobileShell, adoptArcadeReturn, injectMobileStyles,
} from '../src/mobile';

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.className = '';
  document.getElementById('mk-styles')?.remove();
});

describe('auto-on rule', () => {
  it('phone and tablet are touch, a touchscreen laptop stays mouse', () => {
    expect(detect({ coarse: true, hoverNone: true, maxTouchPoints: 5, width: 390, height: 844 }).scheme).toBe('touch');
    expect(detect({ coarse: false, hoverNone: true, maxTouchPoints: 5 }).scheme).toBe('touch');
    expect(detect({ coarse: false, hoverNone: false, maxTouchPoints: 10 }).scheme).toBe('mouse');
    expect(detect({}).scheme).toBe('mouse');
  });
  it('an override wins for the scheme only', () => {
    const d = detect({ coarse: true, hoverNone: true, width: 390, height: 844, override: 'mouse' });
    expect(d.scheme).toBe('mouse');
    expect(d.screen).toBe('phone');
    expect(detect({ override: 'touch' }).scheme).toBe('touch');
  });
  it('screen classes by the short side', () => {
    expect(screenClass(390, 844)).toBe('phone');
    expect(screenClass(820, 1180)).toBe('tablet');
    expect(screenClass(1920, 1080)).toBe('desktop');
  });
  it('the last real pointer switches a hybrid device; pen keeps the scheme', () => {
    expect(schemeForPointer('mouse', 'touch')).toBe('touch');
    expect(schemeForPointer('touch', 'mouse')).toBe('mouse');
    expect(schemeForPointer('touch', 'pen')).toBe('touch');
  });
});

describe('stick and presses', () => {
  it('eight-way sectors to WASD, dead zone holds nothing', () => {
    expect(stickToKeys(1, 0)).toEqual(['d']);
    expect(stickToKeys(0, -1)).toEqual(['w']);
    expect(stickToKeys(-0.7, 0.7).sort()).toEqual(['a', 's']);
    expect(stickToKeys(0.1, 0.1)).toEqual([]);
    expect(stickToKeys(NaN, 0)).toEqual([]);
  });
  it('drag vector is clamped and gated by the dead zone', () => {
    const v = stickVector(0, 0, 200, 0);
    expect(v.dx).toBe(1);
    expect(v.mag).toBe(1);
    expect(stickVector(0, 0, 5, 0).active).toBe(false);
  });
  it('tap, long-press and neither', () => {
    expect(classifyPress(100, 2)).toBe('tap');
    expect(classifyPress(500, 2)).toBe('longpress');
    expect(classifyPress(320, 2)).toBe('none');
    expect(classifyPress(100, 40)).toBe('none');
  });
});

describe('viewport', () => {
  it('gap is the covered bottom, never negative, capped', () => {
    expect(viewportGap({ layoutH: 800, vv: { height: 740, offsetTop: 0 } })).toBe(60);
    expect(viewportGap({ layoutH: 800, vv: { height: 900 } })).toBe(0);
    expect(viewportGap({ layoutH: 800, vv: { height: 100 } })).toBe(320);
    expect(viewportGap({ layoutH: 800, vv: null, floorPx: 12 })).toBe(12);
  });
  it('adds viewport-fit=cover to an existing viewport meta', () => {
    const m = document.createElement('meta');
    m.name = 'viewport';
    m.content = 'width=device-width, initial-scale=1.0';
    document.head.appendChild(m);
    ensureViewportMeta(document);
    expect(m.content).toContain('viewport-fit=cover');
    ensureViewportMeta(document);
    expect(m.content.match(/viewport-fit/g)!.length).toBe(1);
    m.remove();
  });
});

describe('HUD zones', () => {
  it('presets and control sizes meet the 44 px minimum', () => {
    expect(pickPreset(390, 844, false)).toBe('phone-portrait');
    expect(pickPreset(820, 1180, false)).toBe('tablet-portrait');
    expect(pickPreset(1280, 800, true)).toBe('desktop');
    for (const p of ['phone-portrait', 'tablet-portrait', 'desktop'] as const) expect(controlSize(p)).toBeGreaterThanOrEqual(40);
    expect(controlSize('phone-portrait')).toBeGreaterThanOrEqual(44);
  });
  it('top zones start below the arcade pill reserve and safe area; bottom zones clear the browser gap', () => {
    const z = zoneRects({ vw: 390, vh: 844, preset: 'phone-portrait', insets: { top: 47, bottom: 34 }, topReserve: 38, gap: 20 });
    expect(z['top-left'].y).toBe(47 + 38);
    const pill = { x: 6, y: 47, w: 36, h: 32 };
    expect(overlaps(pill, z['top-left'])).toBe(false);
    const bl = z['bottom-left'];
    expect(bl.y + bl.h).toBe(844 - 34 - 20);
    expect(overlaps(z['bottom-left'], z['bottom-right'])).toBe(false);
  });
});

describe('DOM move pad and buttons', () => {
  const keys = () => {
    const seen: string[] = [];
    const on = (e: KeyboardEvent) => seen.push(e.type + ':' + e.key);
    window.addEventListener('keydown', on);
    window.addEventListener('keyup', on);
    return { seen, off: () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); } };
  };
  it('syncHeld presses and releases only the difference', () => {
    const k = keys();
    let held = syncHeld(window, new Set(), ['w', 'd']);
    held = syncHeld(window, held, ['d']);
    syncHeld(window, held, []);
    k.off();
    expect(k.seen).toEqual(['keydown:w', 'keydown:d', 'keyup:w', 'keyup:d']);
  });
  it('the pad releases every held key on release', () => {
    const k = keys();
    const pad = createMovePad();
    expect(document.querySelector('.mk-pad')).not.toBeNull();
    pad.release();
    pad.destroy();
    k.off();
    expect(document.querySelector('.mk-pad')).toBeNull();
    expect(pad.held()).toEqual([]);
  });
  it('a quick tap presses the button key once; a long-press uses longKey', () => {
    let t = 0;
    const k = keys();
    createActionButtons([{ id: 'fire', label: 'FIRE', key: ' ', longKey: 'b' }], { now: () => t });
    const b = document.querySelector('.mk-action') as HTMLButtonElement;
    const ev = (type: string) => { const e = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent; Object.assign(e, { clientX: 0, clientY: 0 }); b.dispatchEvent(e); };
    ev('pointerdown'); t = 100; ev('pointerup');
    t = 1000; ev('pointerdown'); t = 1500; ev('pointerup');
    k.off();
    expect(k.seen).toEqual(['keydown: ', 'keyup: ', 'keydown:b', 'keyup:b']);
  });
});

describe('arcade return pill and mount', () => {
  it('marks the page when the site pill is present and names it', () => {
    const a = document.createElement('a');
    a.id = 'rfd-arcade-return';
    a.textContent = '← RFD Arcade';
    document.body.appendChild(a);
    const h = adoptArcadeReturn(document);
    expect(document.documentElement.classList.contains('mk-has-return')).toBe(true);
    expect(a.getAttribute('aria-label')).toBe('RFD Arcade');
    h.destroy();
  });
  it('stylesheet keeps the pill in the safe area and controls in the safe area and above browser bars', () => {
    const css = injectMobileStyles(document).textContent!;
    expect(css).toContain('#rfd-arcade-return{top:max(6px,env(safe-area-inset-top))!important');
    expect(css).toMatch(/\.mk-pad\{left:calc\(max\(14px,env\(safe-area-inset-left\)\)/);
    expect(css).toContain('var(--mk-vv-gap,0px)');
    expect(injectMobileStyles(document)).toBe(document.getElementById('mk-styles'));
  });
  it('mouse scheme adds no pad; touch override adds pad and buttons; destroy removes them', () => {
    const mouse = mountMobileKit({ override: 'mouse', actions: [{ id: 'a', label: 'A', key: 'a' }] });
    expect(document.querySelector('.mk-pad')).toBeNull();
    mouse.destroy();
    const kit = mountMobileKit({ override: 'touch', actions: [{ id: 'a', label: 'A', key: 'a' }] });
    expect(kit.scheme()).toBe('touch');
    expect(document.querySelector('.mk-pad')).not.toBeNull();
    expect(document.querySelectorAll('.mk-action').length).toBe(1);
    expect(document.documentElement.classList.contains('mk-touch')).toBe(true);
    kit.destroy();
    expect(document.querySelector('.mk-pad')).toBeNull();
  });
  it('the light shell sets the scheme class and adds no pad', () => {
    const sh = mountMobileShell(window, document);
    expect(document.documentElement.classList.contains('mk-mouse')).toBe(true);
    expect(document.querySelector('.mk-pad')).toBeNull();
    sh.destroy();
    expect(document.documentElement.classList.contains('mk-mouse')).toBe(false);
  });
});

describe('responsive HUD scale and viewport cleanup', () => {
  it('hudScale is 1 on desktop and clamped 0.9..1.3 on touch presets', () => {
    expect(hudScale(1280, 800, 'desktop')).toBe(1);
    expect(hudScale(390, 844, 'phone-portrait')).toBe(1);
    expect(hudScale(320, 568, 'phone-portrait')).toBe(0.9);
    expect(hudScale(820, 1180, 'tablet-portrait')).toBe(1.3);
    expect(hudScale(NaN, 800, 'phone-portrait')).toBe(1);
  });
  it('mountViewport writes --mk-hud-scale and destroy leaves nothing behind', () => {
    const vp = mountViewport(window, document);
    expect(document.documentElement.style.getPropertyValue('--mk-hud-scale')).not.toBe('');
    expect(vp.state.scale).toBeGreaterThanOrEqual(0.9);
    vp.destroy();
    expect(document.documentElement.style.getPropertyValue('--mk-vv-gap')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--mk-hud-scale')).toBe('');
    expect(/mk-(phone|tablet|desktop)/.test(document.documentElement.className)).toBe(false);
  });
});

describe('move pad hardening', () => {
  const ev = (type: string, init: Record<string, unknown>) => {
    const e = new Event(type, { bubbles: true, cancelable: true }) as any;
    Object.assign(e, { pointerId: 1, pointerType: 'touch', button: 0, clientX: 0, clientY: 0 }, init);
    return e as PointerEvent;
  };
  it('a right mouse button does not start the stick', () => {
    const pad = createMovePad({ emitKeys: false });
    pad.el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect;
    pad.el.dispatchEvent(ev('pointerdown', { pointerType: 'mouse', button: 2, clientX: 100, clientY: 50 }));
    expect(pad.el.classList.contains('held')).toBe(false);
    pad.destroy();
  });
  it('without pointer capture, a lift on the window still releases the held keys', () => {
    const downs: string[] = []; const ups: string[] = [];
    const kd = (e: KeyboardEvent) => downs.push(e.key); const ku = (e: KeyboardEvent) => ups.push(e.key);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    const pad = createMovePad();
    pad.el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect;
    pad.el.setPointerCapture = () => { throw new Error('no capture'); };
    pad.el.dispatchEvent(ev('pointerdown', { clientX: 100, clientY: 50 }));
    expect(downs).toContain('d');
    window.dispatchEvent(ev('pointerup', {}));
    expect(ups).toContain('d');
    expect(pad.held()).toEqual([]);
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    pad.destroy();
  });
  it('touch controls sit below the game modals (z-index 35 < help z-40, result/inspector z-50)', () => {
    const css = injectMobileStyles(document).textContent ?? '';
    const m = css.match(/\.mk-pad,\.mk-actions\{position:fixed;z-index:(\d+)/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeLessThan(40);
  });
  it('html.mk-modal-open hides the pad and buttons and stops them taking taps', () => {
    injectMobileStyles(document);
    const pad = createMovePad({ emitKeys: false });
    const btns = createActionButtons([{ id: 'charge', label: 'CHARGE', key: ' ' }]);
    document.documentElement.classList.add('mk-modal-open');
    expect(getComputedStyle(pad.el).visibility).toBe('hidden');
    expect(getComputedStyle(pad.el).pointerEvents).toBe('none');
    expect(getComputedStyle(btns.el).visibility).toBe('hidden');
    document.documentElement.classList.remove('mk-modal-open');
    expect(getComputedStyle(pad.el).visibility).not.toBe('hidden');
    pad.destroy(); btns.destroy();
  });
});
