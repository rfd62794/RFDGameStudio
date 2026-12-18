import { describe, expect, it } from 'vitest';
import { INITIAL_FOCUS, applyIntent, focusables, type FocusState, type Intent } from '../src/ui/a2ui/canvas/focus';
import type { LayoutResult } from '../src/ui/a2ui/canvas/layout';
import { n, lay } from './_shared/a2uiCanvas';

function walk(l: LayoutResult, intents: Intent[], start: FocusState = INITIAL_FOCUS): (string | null)[] {
  let s = start;
  const out: (string | null)[] = [];
  for (const i of intents) {
    s = applyIntent(l, s, i).state;
    out.push(s.focusedId);
  }
  return out;
}

const at = (id: string): FocusState => ({ focusedId: id, ringVisible: true });

// A vertical list of three, then a Row of two buttons, then one more checkbox.
const screen = () =>
  n('Column', 'root', { align: 'start' }, [
    n('Text', 'title', { text: '# Settings' }),
    n('CheckBox', 'a', { label: 'Sound', valuePath: '/a' }),
    n('CheckBox', 'b', { label: 'Music', valuePath: '/b' }),
    n('CheckBox', 'c', { label: 'Reduced motion', valuePath: '/c' }),
    n('Row', 'buttons', {}, [n('Button', 'ok', { text: 'OK' }), n('Button', 'cancel', { text: 'Cancel' })]),
    n('CheckBox', 'd', { label: 'Hints', valuePath: '/d' }),
  ]);

describe('A2UI canvas focus: order and movement (focus.lua list/grid rules)', () => {
  const l = lay(screen(), [800, 600]);

  it('focusables are the interactive nodes in reading order', () => {
    expect(focusables(l).map((e) => e.id)).toEqual(['a', 'b', 'c', 'ok', 'cancel', 'd']);
  });

  it('first move focuses the first item (last for up/prev); confirm with nothing focused is ignored', () => {
    expect(walk(l, ['down'])).toEqual(['a']);
    expect(walk(l, ['next'])).toEqual(['a']);
    expect(walk(l, ['up'])).toEqual(['d']);
    expect(walk(l, ['prev'])).toEqual(['d']);
    expect(applyIntent(l, INITIAL_FOCUS, 'confirm').outcome).toBe('ignored');
  });

  it('list: down/up step one item and clamp at the ends (wrap = false)', () => {
    expect(walk(l, ['down', 'down', 'down'], at('a'))).toEqual(['b', 'c', 'ok']);
    expect(walk(l, ['up', 'up'], at('a'))).toEqual(['a', 'a']);
    expect(applyIntent(l, at('d'), 'down').outcome).toBe('ignored');
  });

  it('Row: left/right move to the nearest neighbour on the same line and clamp (grid row)', () => {
    expect(walk(l, ['right', 'right'], at('ok'))).toEqual(['cancel', 'cancel']);
    expect(walk(l, ['left', 'left'], at('cancel'))).toEqual(['ok', 'ok']);
    expect(walk(l, ['left'], at('a'))).toEqual(['a']);
  });

  it('up/down leave a Row for the nearest item above/below', () => {
    expect(walk(l, ['down'], at('cancel'))).toEqual(['d']);
    expect(walk(l, ['up'], at('cancel'))).toEqual(['c']);
    expect(walk(l, ['up'], at('d'))).toEqual(['ok']);
  });

  it('next/prev follow reading order and stop at the ends outside a Modal', () => {
    expect(walk(l, ['next', 'next', 'next', 'next', 'next'], at('a'))).toEqual(['b', 'c', 'ok', 'cancel', 'd']);
    expect(applyIntent(l, at('d'), 'next').outcome).toBe('ignored');
    expect(applyIntent(l, at('a'), 'prev').outcome).toBe('ignored');
  });

  it('nearest neighbour picks by geometry inside a grid of Rows', () => {
    const grid = n('Column', 'root', { align: 'start' }, [
      n('Row', 'r1', {}, [n('Button', 'g1', { text: 'One' }), n('Button', 'g2', { text: 'Two' }), n('Button', 'g3', { text: 'Six' })]),
      n('Row', 'r2', {}, [n('Button', 'g4', { text: 'Fou' }), n('Button', 'g5', { text: 'Fiv' }), n('Button', 'g6', { text: 'Six' })]),
    ]);
    const gl = lay(grid, [800, 600]);
    expect(walk(gl, ['down', 'right', 'up', 'right', 'down', 'right'], at('g1'))).toEqual(['g4', 'g5', 'g2', 'g3', 'g6', 'g6']);
  });
});

describe('A2UI canvas focus: Modal (focus.lua modal: top layer, wrap = true, back closes)', () => {
  const withModal = (closeButton: boolean) =>
    n('Column', 'root', {}, [
      n('Button', 'under', { text: 'Under' }),
      n('Modal', 'm', { trigger: 'open', content: 'body' }, [
        n('Button', 'open', { text: 'Open' }),
        n('Column', 'body', {}, [
          n('CheckBox', 'x', { label: 'X', valuePath: '/x' }),
          n('CheckBox', 'y', { label: 'Y', valuePath: '/y' }),
          closeButton ? n('Button', 'close', { text: 'Close', action: { event: { name: 'close' } } }) : n('Text', 'note', { text: 'no close' }),
        ]),
      ]),
    ]);

  it('only the Modal content is focusable', () => {
    expect(focusables(lay(withModal(true), [800, 600], 'mk-desktop', undefined, { m: true })).map((e) => e.id)).toEqual(['x', 'y', 'close']);
  });

  it('next and down wrap inside the Modal', () => {
    const l = lay(withModal(true), [800, 600], 'mk-desktop', undefined, { m: true });
    expect(walk(l, ['next', 'next', 'next'], at('x'))).toEqual(['y', 'close', 'x']);
    expect(walk(l, ['down'], at('close'))).toEqual(['x']);
    expect(walk(l, ['up'], at('x'))).toEqual(['close']);
    expect(walk(l, ['prev'], at('x'))).toEqual(['close']);
  });

  it('cancel fires the Button whose action is "close", then closes the Modal', () => {
    const r = applyIntent(lay(withModal(true), [800, 600], 'mk-desktop', undefined, { m: true }), at('x'), 'cancel');
    expect(r.outcome).toBe('handled');
    expect(r.effects).toEqual([
      { kind: 'action', id: 'close' },
      { kind: 'closeModal', id: 'm' },
    ]);
  });

  it('cancel without a close Button still closes the Modal', () => {
    const r = applyIntent(lay(withModal(false), [800, 600], 'mk-desktop', undefined, { m: true }), at('x'), 'cancel');
    expect(r.outcome).toBe('handled');
    expect(r.effects).toEqual([{ kind: 'closeModal', id: 'm' }]);
  });

  it('a Modal is closed until its trigger opens it', () => {
    expect(focusables(lay(withModal(true), [800, 600])).map((e) => e.id)).toEqual(['under', 'open']);
  });

  it('cancel on a Modal opened by its trigger closes it locally', () => {
    const tree = n('Column', 'root', {}, [
      n('Modal', 'm', { trigger: 'open', content: 'body' }, [n('Button', 'open', { text: 'Open' }), n('Column', 'body', {}, [n('CheckBox', 'x', { valuePath: '/x' })])]),
    ]);
    const closed = lay(tree, [800, 600]);
    const press = applyIntent(closed, at('open'), 'confirm');
    expect(press.effects).toEqual([
      { kind: 'action', id: 'open' },
      { kind: 'openModal', id: 'm' },
    ]);
    const open = lay(tree, [800, 600], 'mk-desktop', undefined, { m: true });
    expect(applyIntent(open, at('x'), 'cancel').effects).toEqual([{ kind: 'closeModal', id: 'm' }]);
  });

  it('cancel with no Modal open returns "cancel"', () => {
    expect(applyIntent(lay(screen(), [800, 600]), at('a'), 'cancel').outcome).toBe('cancel');
  });
});
