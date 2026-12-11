import { describe, expect, it } from 'vitest';
import { buildHitList, hitTest, padToTarget } from '../src/ui/a2ui/canvas/hit';
import { n, lay, rectOf } from './_shared/a2uiCanvas';

const settings = () =>
  n('Column', 'root', { align: 'start' }, [
    n('Card', 'card', {}, [
      n('Column', 'col', { align: 'start' }, [
        n('Text', 'title', { text: 'Settings' }),
        n('CheckBox', 'sound', { label: 'Sound', value: true, valuePath: '/sound' }),
        n('ChoicePicker', 'ctl', { options: [{ label: 'Auto', value: 'auto' }, { label: 'Touch', value: 'touch' }], value: ['auto'], valuePath: '/ctl' }),
        n('Button', 'close', { text: 'Close' }),
      ]),
    ]),
  ]);

describe('A2UI canvas hit-testing', () => {
  const l = lay(settings(), [800, 600], 'mk-desktop');
  const hits = buildHitList(l, 'mk-desktop');

  it('a point inside a control returns that control', () => {
    const r = rectOf(l, 'close');
    expect(hitTest(hits, r.x + 2, r.y + 2)?.id).toBe('close');
    const s = rectOf(l, 'sound');
    expect(hitTest(hits, s.x + 1, s.y + s.h / 2)).toMatchObject({ id: 'sound', kind: 'control' });
  });

  it('ChoicePicker chips report their option index', () => {
    const chip = l.parts.get('ctl#1')!;
    expect(hitTest(hits, chip.x + 3, chip.y + 3)).toMatchObject({ id: 'ctl', kind: 'option', optionIndex: 1 });
  });

  it('a non-interactive point on a Card is a surface (blocks, does nothing)', () => {
    const t = rectOf(l, 'title');
    expect(hitTest(hits, t.x + 1, t.y + 1)).toMatchObject({ id: 'card', kind: 'surface' });
  });

  it('empty space returns null (pass-through)', () => {
    expect(hitTest(hits, 790, 590)).toBeNull();
  });

  it('small controls are padded to the 44px touch target on mk-phone', () => {
    const tree = n('Column', 'root', { align: 'start' }, [n('Row', 'r', {}, [n('CheckBox', 'tiny', { value: false, valuePath: '/x' })])]);
    const pl = lay(tree, [390, 844], 'mk-phone');
    const r = rectOf(pl, 'tiny');
    expect(r).toEqual({ x: 0, y: 0, w: 22, h: 44 });
    const ph = buildHitList(pl, 'mk-phone');
    expect(ph[0].padded).toEqual({ x: -11, y: 0, w: 44, h: 44 });
    expect(hitTest(ph, 30, 20)?.id).toBe('tiny');
    expect(hitTest(ph, 33, 20)).toBeNull();
  });

  it('padding is 32px off-phone', () => {
    expect(padToTarget({ x: 10, y: 10, w: 20, h: 20 }, 32)).toEqual({ x: 4, y: 4, w: 32, h: 32 });
  });

  it('an exact hit beats a neighbour whose padding overlaps', () => {
    const tree = n('Row', 'root', { align: 'start' }, [n('CheckBox', 'a', { value: false }), n('CheckBox', 'b', { value: false })]);
    const pl = lay(tree, [390, 844], 'mk-phone');
    const ph = buildHitList(pl, 'mk-phone');
    // a: x 0..22 (padded -11..33), b: x 30..52 (padded 19..63). x=31 is inside b itself.
    expect(hitTest(ph, 31, 10)?.id).toBe('b');
    // x=26 is in the gap: inside both paddings; a's centre (11) is 15 away, b's (41) is 15 away -> later (top-most) wins.
    expect(hitTest(ph, 26, 10)?.id).toBe('b');
    expect(hitTest(ph, 24, 10)?.id).toBe('a');
  });

  it('an open Modal scrim blocks everything beneath it; its controls stay live', () => {
    const tree = n('Column', 'root', {}, [
      n('Button', 'under', { text: 'Under' }),
      n('Modal', 'm', { trigger: 'open', content: 'body' }, [
        n('Button', 'open', { text: 'Open' }),
        n('Column', 'body', {}, [n('Button', 'ok', { text: 'OK' }), n('Text', 'note', { text: 'note' })]),
      ]),
    ]);
    const ml = lay(tree, [800, 600], 'mk-desktop', undefined, { m: true });
    const mh = buildHitList(ml, 'mk-desktop');
    const u = rectOf(ml, 'under');
    expect(hitTest(mh, u.x + 1, u.y + 1)).toMatchObject({ id: 'm', kind: 'scrim' });
    const ok = rectOf(ml, 'ok');
    expect(hitTest(mh, ok.x + 1, ok.y + 1)?.id).toBe('ok');
    const panel = rectOf(ml, 'm');
    expect(hitTest(mh, panel.x + panel.w - 2, panel.y + panel.h - 2)).toMatchObject({ id: 'm', kind: 'surface' });
  });
});
