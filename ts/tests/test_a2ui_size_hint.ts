import { describe, expect, it } from 'vitest';
import { n, lay, rectOf } from './_shared/a2uiCanvas';

describe('A2UI canvas layout: @metadata.rfd.size (fraction of the parent main axis)', () => {
  it('Column child gets size * parent content height', () => {
    const l = lay(n('Column', 'root', {}, [n('Card', 'top', {}, [], { rfd: { size: 0.25 } }), n('Text', 't', { text: 'x' })]), [400, 600]);
    expect(rectOf(l, 'top')).toEqual({ x: 0, y: 0, w: 400, h: 150 });
    expect(rectOf(l, 't').y).toBe(158);
  });

  it('Row child gets size * parent content width, inside a padded Card', () => {
    const l = lay(
      n('Card', 'root', {}, [n('Row', 'r', {}, [n('Card', 'left', {}, [], { rfd: { size: 0.5 } }), n('Card', 'right', { weight: 1 })])]),
      [432, 200],
    );
    // Card content box: 400 wide. left = 200; right takes 400 - 200 - 8.
    expect(rectOf(l, 'left')).toEqual({ x: 16, y: 16, w: 200, h: 32 });
    expect(rectOf(l, 'right')).toEqual({ x: 224, y: 16, w: 192, h: 32 });
  });

  it('size wins over weight on the same child', () => {
    const l = lay(n('Row', 'root', {}, [n('Card', 'a', { weight: 5 }, [], { rfd: { size: 0.1 } }), n('Card', 'b', { weight: 1 })]), [1008, 100]);
    expect(rectOf(l, 'a').w).toBeCloseTo(100.8, 6);
    expect(rectOf(l, 'b').w).toBeCloseTo(1008 - 100.8 - 8, 6);
  });

  it('gaps come on top of fractions (CSS flex-basis %, no shrink)', () => {
    const l = lay(n('Column', 'root', {}, [n('Card', 'a', {}, [], { rfd: { size: 0.5 } }), n('Card', 'b', {}, [], { rfd: { size: 0.5 } })]), [100, 600]);
    expect(rectOf(l, 'a')).toEqual({ x: 0, y: 0, w: 100, h: 300 });
    expect(rectOf(l, 'b')).toEqual({ x: 0, y: 308, w: 100, h: 300 });
  });

  it('out-of-range or non-numeric sizes are ignored', () => {
    const l = lay(
      n('Column', 'root', {}, [
        n('Text', 'zero', { text: 'x' }, [], { rfd: { size: 0 } }),
        n('Text', 'big', { text: 'x' }, [], { rfd: { size: 1.5 } }),
        n('Text', 'str', { text: 'x' }, [], { rfd: { size: '0.5' } }),
      ]),
      [100, 600],
    );
    expect(['zero', 'big', 'str'].map((id) => rectOf(l, id).h)).toEqual([20, 20, 20]);
  });

  it('a sized GameView keeps its rect in a phone layout', () => {
    const l = lay(
      n('Column', 'root', {}, [n('GameView', 'world', { viewId: 'reef' }, [], { rfd: { size: 0.75 } }), n('Button', 'menu', { text: 'Menu' })]),
      [390, 844],
      'mk-phone',
    );
    expect(rectOf(l, 'world')).toEqual({ x: 0, y: 0, w: 390, h: 633 });
    expect(rectOf(l, 'menu').y).toBe(641);
  });
});
