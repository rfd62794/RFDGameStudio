// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/toast: stack cap, timeout, dismiss, subscribe. Same on phone, tablet and desktop.
import { describe, it, expect } from 'vitest';
import { createToasts } from '../src/ui/hud/toast';

describe('createToasts', () => {
  it('pushes, caps at 3, and dismisses', () => {
    const t = createToasts({ now: () => 0, defaultMs: 0 });
    t.push('a'); t.push('b'); t.push('c'); t.push('d');
    expect(t.items().map((i) => i.text)).toEqual(['b', 'c', 'd']);
    t.dismiss(t.items()[0].id);
    expect(t.items().map((i) => i.text)).toEqual(['c', 'd']);
    t.clear();
    expect(t.items()).toEqual([]);
  });
  it('watch drops expired toasts and keeps sticky ones', () => {
    let now = 1000;
    const t = createToasts({ now: () => now, defaultMs: 500 });
    t.push('flash');
    t.push('stay', 'info', 0);
    now = 1499;
    t.watch();
    expect(t.items().map((i) => i.text)).toEqual(['flash', 'stay']);
    now = 1500;
    t.watch();
    expect(t.items().map((i) => i.text)).toEqual(['stay']);
  });
  it('subscribe is notified, and tones are kept', () => {
    const seen: number[] = [];
    const t = createToasts({ defaultMs: 0 });
    const off = t.subscribe((items) => { seen.push(items.length); });
    t.push('New best', 'good');
    expect(t.items()[0].tone).toBe('good');
    off();
    t.push('x');
    expect(seen).toEqual([1]);
  });
});
