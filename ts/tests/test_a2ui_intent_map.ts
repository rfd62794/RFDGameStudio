import { describe, expect, it } from 'vitest';
import { applyIntent, keyToIntent, sliderValueAt, type FocusState } from '../src/ui/a2ui/canvas/focus';
import { n, lay } from './_shared/a2uiCanvas';

const at = (id: string): FocusState => ({ focusedId: id, ringVisible: false });

describe('A2UI canvas intents: keyboard map', () => {
  it.each([
    ['ArrowUp', false, 'up'],
    ['ArrowDown', false, 'down'],
    ['ArrowLeft', false, 'left'],
    ['ArrowRight', false, 'right'],
    ['Tab', false, 'next'],
    ['Tab', true, 'prev'],
    ['Enter', false, 'confirm'],
    [' ', false, 'select'],
    ['Escape', false, 'cancel'],
    ['a', false, null],
    ['Shift', true, null],
  ] as const)('%s (shift %s) -> %s', (key, shift, intent) => {
    expect(keyToIntent(key, shift)).toBe(intent);
  });
});

describe('A2UI canvas intents: what each intent does to the focused component', () => {
  const tree = (data: { sound: boolean; vol: number; ctl: string[]; steps?: number }) =>
    n('Column', 'root', {}, [
      n('CheckBox', 'sound', { label: 'Sound', value: data.sound, valuePath: '/sound' }),
      n('Slider', 'vol', { label: 'Volume', min: 0, max: 200, value: data.vol, valuePath: '/vol', ...(data.steps ? { steps: data.steps } : {}) }),
      n('ChoicePicker', 'ctl', {
        options: [
          { label: 'Auto', value: 'auto' },
          { label: 'Touch', value: 'touch' },
          { label: 'Mouse', value: 'mouse' },
        ],
        value: data.ctl,
        valuePath: '/ctl',
      }),
      n('Button', 'close', { text: 'Close', action: { event: { name: 'close' } } }),
      n('CheckBox', 'ro', { label: 'Read only', value: true }),
    ]);
  const l = lay(tree({ sound: false, vol: 100, ctl: ['auto'] }), [800, 600]);

  it('any intent shows the focus ring', () => {
    expect(applyIntent(l, at('sound'), 'down').state.ringVisible).toBe(true);
  });

  it('select and confirm toggle a CheckBox through its valuePath', () => {
    expect(applyIntent(l, at('sound'), 'select').effects).toEqual([{ kind: 'setData', path: '/sound', value: true }]);
    expect(applyIntent(l, at('sound'), 'confirm').effects).toEqual([{ kind: 'setData', path: '/sound', value: true }]);
  });

  it('a CheckBox without valuePath is read-only', () => {
    expect(applyIntent(l, at('ro'), 'select').effects).toEqual([]);
  });

  it('confirm on a Button dispatches its action', () => {
    expect(applyIntent(l, at('close'), 'confirm').effects).toEqual([{ kind: 'action', id: 'close' }]);
  });

  it('left/right adjust a Slider by 5% of its range and clamp', () => {
    expect(applyIntent(l, at('vol'), 'right').effects).toEqual([{ kind: 'setData', path: '/vol', value: 110 }]);
    expect(applyIntent(l, at('vol'), 'left').effects).toEqual([{ kind: 'setData', path: '/vol', value: 90 }]);
    const top = lay(tree({ sound: false, vol: 195, ctl: ['auto'] }), [800, 600]);
    expect(applyIntent(top, at('vol'), 'right').effects).toEqual([{ kind: 'setData', path: '/vol', value: 200 }]);
    const max = lay(tree({ sound: false, vol: 200, ctl: ['auto'] }), [800, 600]);
    const r = applyIntent(max, at('vol'), 'right');
    expect(r.effects).toEqual([]);
    expect(r.state.focusedId).toBe('vol');
  });

  it('Slider steps snap the result', () => {
    const s = lay(tree({ sound: false, vol: 100, ctl: ['auto'], steps: 4 }), [800, 600]);
    // range 200, 4 steps of 50: 100 + 10 snaps back to 100 -> no change; from 80 it snaps to 100.
    expect(applyIntent(s, at('vol'), 'right').effects).toEqual([]);
    const s2 = lay(tree({ sound: false, vol: 80, ctl: ['auto'], steps: 4 }), [800, 600]);
    expect(applyIntent(s2, at('vol'), 'right').effects).toEqual([{ kind: 'setData', path: '/vol', value: 100 }]);
  });

  it('a Slider maps a pointer x on its track to a value', () => {
    const e = l.byId.get('vol')!;
    const track = l.parts.get('vol#track')!;
    expect(sliderValueAt(e, track, track.x)).toBe(0);
    expect(sliderValueAt(e, track, track.x + track.w / 2)).toBe(100);
    expect(sliderValueAt(e, track, track.x + track.w + 50)).toBe(200);
  });

  it('left/right step a ChoicePicker and clamp at the ends', () => {
    expect(applyIntent(l, at('ctl'), 'right').effects).toEqual([{ kind: 'setData', path: '/ctl', value: ['touch'] }]);
    expect(applyIntent(l, at('ctl'), 'left').effects).toEqual([]);
    const last = lay(tree({ sound: false, vol: 0, ctl: ['mouse'] }), [800, 600]);
    expect(applyIntent(last, at('ctl'), 'right').effects).toEqual([]);
  });

  it('select on a ChoicePicker cycles and wraps', () => {
    const last = lay(tree({ sound: false, vol: 0, ctl: ['mouse'] }), [800, 600]);
    expect(applyIntent(last, at('ctl'), 'select').effects).toEqual([{ kind: 'setData', path: '/ctl', value: ['auto'] }]);
  });

  it('a ChoicePicker bound to a plain string keeps writing a string', () => {
    const s = lay(
      n('Column', 'root', {}, [n('ChoicePicker', 'p', { options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], value: 'a', valuePath: '/p' })]),
      [400, 400],
    );
    expect(applyIntent(s, at('p'), 'right').effects).toEqual([{ kind: 'setData', path: '/p', value: 'b' }]);
  });

  it('left/right on other components move focus instead of changing values', () => {
    const r = applyIntent(l, at('close'), 'right');
    expect(r.effects).toEqual([]);
    expect(r.state.focusedId).toBe('close');
  });
});
