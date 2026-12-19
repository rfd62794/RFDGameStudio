import { describe, expect, it } from 'vitest';
import { n, lay, rectOf } from './_shared/a2uiCanvas';
import { DEFAULT_CANVAS_THEME } from '../src/ui/a2ui/canvas/layout';

describe('A2UI canvas layout: weight (flex-grow over a 0 basis)', () => {
  it('Row: weighted children share what fixed children and gaps leave', () => {
    // 400 - 32 (Text "abcd") - 2 * 8 = 352 free: weight 1 -> 88, weight 3 -> 264.
    const l = lay(
      n('Row', 'root', {}, [
        n('Text', 'fixed', { text: 'abcd' }),
        n('Card', 'one', { weight: 1 }),
        n('Card', 'three', { weight: 3 }),
      ]),
      [400, 300],
    );
    expect(rectOf(l, 'fixed')).toEqual({ x: 0, y: 0, w: 32, h: 300 });
    expect(rectOf(l, 'one')).toEqual({ x: 40, y: 0, w: 88, h: 300 });
    expect(rectOf(l, 'three')).toEqual({ x: 136, y: 0, w: 264, h: 300 });
  });

  it('Column: a weighted GameView takes the height left above a button row', () => {
    const l = lay(
      n('Column', 'root', {}, [
        n('Text', 'title', { text: 'Reef' }),
        n('GameView', 'world', { weight: 1, viewId: 'reef' }),
        n('Button', 'go', { text: 'Go' }),
      ]),
      [390, 844],
      'mk-phone',
    );
    expect(rectOf(l, 'world')).toEqual({ x: 0, y: 28, w: 390, h: 844 - 20 - 44 - 16 });
    expect(rectOf(l, 'go').y).toBe(844 - 44);
  });

  it('weights ignore intrinsic size (basis 0), like the resolver flex share', () => {
    const l = lay(
      n('Row', 'root', {}, [n('Text', 'a', { text: 'a very long label', weight: 1 }), n('Text', 'b', { text: 'b', weight: 1 })]),
      [208, 100],
    );
    expect(rectOf(l, 'a').w).toBe(100);
    expect(rectOf(l, 'b').w).toBe(100);
    expect(l.byId.get('a')!.text!.lines.length).toBe(2);
  });

  it('weighted children get nothing when there is no free space', () => {
    const l = lay(
      n('Column', 'root', {}, [n('Row', 'r', {}, [n('Text', 'a', { text: 'abcd' }), n('Card', 'w', { weight: 1 })])]),
      [36, 100],
    );
    expect(rectOf(l, 'w').w).toBe(0);
  });

  it('zero, negative and non-numeric weights are ignored', () => {
    const l = lay(
      n('Row', 'root', {}, [n('Text', 'a', { text: 'ab', weight: 0 }), n('Text', 'b', { text: 'ab', weight: -2 }), n('Text', 'c', { text: 'ab', weight: '3' })]),
      [400, 100],
    );
    expect(['a', 'b', 'c'].map((id) => rectOf(l, id).w)).toEqual([16, 16, 16]);
  });

  it('with gap 0 it matches engine/ui/resolver.lua for fixed fractions plus flex', () => {
    // resolver: header height 0.1, body flex 1, footer height 0.2 in a 600 tall column.
    const theme = { ...DEFAULT_CANVAS_THEME, gap: 0 };
    const l = lay(
      n('Column', 'root', {}, [
        n('Card', 'header', {}, [], { rfd: { size: 0.1 } }),
        n('Card', 'body', { weight: 1 }),
        n('Card', 'footer', {}, [], { rfd: { size: 0.2 } }),
      ]),
      [800, 600],
      'mk-desktop',
      theme,
    );
    expect(rectOf(l, 'header')).toEqual({ x: 0, y: 0, w: 800, h: 60 });
    expect(rectOf(l, 'body')).toEqual({ x: 0, y: 60, w: 800, h: 420 });
    expect(rectOf(l, 'footer')).toEqual({ x: 0, y: 480, w: 800, h: 120 });
  });
});
