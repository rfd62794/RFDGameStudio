// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/confirm: two-press guard, timeout, cancel. Same on phone, tablet and desktop.
import { describe, it, expect } from 'vitest';
import { nextConfirm, createConfirm } from '../src/ui/hud/confirm';

describe('nextConfirm', () => {
  it('arms on the first press and confirms on the second', () => {
    expect(nextConfirm('idle', 'press')).toEqual({ state: 'armed', confirmed: false });
    expect(nextConfirm('armed', 'press')).toEqual({ state: 'idle', confirmed: true });
  });
  it('timeout or cancel return to idle without confirming', () => {
    expect(nextConfirm('armed', 'timeout')).toEqual({ state: 'idle', confirmed: false });
    expect(nextConfirm('armed', 'cancel')).toEqual({ state: 'idle', confirmed: false });
    expect(nextConfirm('idle', 'timeout')).toEqual({ state: 'idle', confirmed: false });
  });
});

describe('createConfirm', () => {
  it('needs two presses inside the window', () => {
    let t = 1000;
    const c = createConfirm({ windowMs: 2000, now: () => t });
    expect(c.press()).toBe(false);
    expect(c.state()).toBe('armed');
    expect(c.armedUntil()).toBe(3000);
    expect(c.press()).toBe(true);
    expect(c.state()).toBe('idle');
  });
  it('watch expires the window so a late second press only re-arms', () => {
    let t = 1000;
    const c = createConfirm({ windowMs: 2000, now: () => t });
    c.press();
    t = 3000;
    c.watch(t);
    expect(c.state()).toBe('idle');
    expect(c.press()).toBe(false);
    expect(c.state()).toBe('armed');
  });
  it('cancel drops the armed state', () => {
    const c = createConfirm();
    c.press();
    c.cancel();
    expect(c.state()).toBe('idle');
    expect(c.press()).toBe(false);
  });
});
