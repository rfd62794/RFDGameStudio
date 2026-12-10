import { describe, expect, it } from 'vitest';
import { n, lay, rectOf } from './_shared/a2uiCanvas';

// Mock measure: 8px per character at 16px, line height 20px.
const texts = () => [n('Text', 'a', { text: 'abcd' }), n('Text', 'b', { text: 'abcd' }), n('Text', 'c', { text: 'abcd' })];
const ys = (l: ReturnType<typeof lay>) => ['a', 'b', 'c'].map((id) => rectOf(l, id).y);
const xs = (l: ReturnType<typeof lay>) => ['a', 'b', 'c'].map((id) => rectOf(l, id).x);

describe('A2UI canvas layout: justify on a Column (main axis vertical)', () => {
  // 3 children of 20px + 2 gaps of 8 = 76 used in 600: free 524.
  const col = (justify?: string) => lay(n('Column', 'root', justify ? { justify } : {}, texts()), [400, 600]);

  it('defaults to start with an 8px gap', () => {
    expect(ys(col())).toEqual([0, 28, 56]);
  });

  it('center, end', () => {
    expect(ys(col('center'))).toEqual([262, 290, 318]);
    expect(ys(col('end'))).toEqual([524, 552, 580]);
  });

  it('spaceBetween puts the free space between items', () => {
    expect(ys(col('spaceBetween'))).toEqual([0, 290, 580]);
  });

  it('spaceAround gives each item half a share on each side', () => {
    const [a, b, c] = ys(col('spaceAround'));
    expect(a).toBeCloseTo(524 / 6, 6);
    expect(b - a).toBeCloseTo(20 + 8 + 524 / 3, 6);
    expect(c - b).toBeCloseTo(20 + 8 + 524 / 3, 6);
  });

  it('spaceEvenly makes every gap equal, edges included', () => {
    expect(ys(col('spaceEvenly'))).toEqual([131, 131 + 20 + 8 + 131, 131 + 2 * (20 + 8 + 131)]);
  });

  it('stretch packs like start (CSS justify-content: stretch in flexbox)', () => {
    expect(ys(col('stretch'))).toEqual([0, 28, 56]);
  });

  it('spaceBetween with one child and with negative free space falls back to start', () => {
    const one = lay(n('Column', 'root', { justify: 'spaceBetween' }, [n('Text', 'a', { text: 'x' })]), [100, 100]);
    expect(rectOf(one, 'a').y).toBe(0);
    const tight = lay(n('Column', 'root', { justify: 'spaceBetween' }, texts()), [400, 60]);
    expect(ys(tight)).toEqual([0, 28, 56]);
  });
});

describe('A2UI canvas layout: justify on a Row (main axis horizontal)', () => {
  // 3 children of 32px + 2 gaps of 8 = 112 used in 400: free 288.
  const row = (justify?: string) => lay(n('Row', 'root', justify ? { justify } : {}, texts()), [400, 600]);
  it('start, center, end, spaceBetween', () => {
    expect(xs(row())).toEqual([0, 40, 80]);
    expect(xs(row('center'))).toEqual([144, 184, 224]);
    expect(xs(row('end'))).toEqual([288, 328, 368]);
    expect(xs(row('spaceBetween'))).toEqual([0, 184, 368]);
  });
  it('children keep their intrinsic width', () => {
    const l = row();
    expect(rectOf(l, 'a').w).toBe(32);
  });
});

describe('A2UI canvas layout: align (cross axis)', () => {
  const col = (align?: string) => lay(n('Column', 'root', align ? { align } : {}, texts()), [400, 600]);
  it('defaults to stretch: full content width', () => {
    expect(rectOf(col(), 'a')).toEqual({ x: 0, y: 0, w: 400, h: 20 });
  });
  it('start, center, end keep intrinsic width', () => {
    expect(rectOf(col('start'), 'a')).toEqual({ x: 0, y: 0, w: 32, h: 20 });
    expect(rectOf(col('center'), 'a')).toEqual({ x: 184, y: 0, w: 32, h: 20 });
    expect(rectOf(col('end'), 'a')).toEqual({ x: 368, y: 0, w: 32, h: 20 });
  });
  it('Row align: stretch fills the row height; center centers', () => {
    const kids = [n('Text', 'a', { text: 'ab' }), n('Text', 'b', { text: '# Big' })];
    const st = lay(n('Column', 'root', {}, [n('Row', 'r', {}, kids)]), [400, 600]);
    expect(rectOf(st, 'r').h).toBe(26.25);
    expect(rectOf(st, 'a').h).toBe(26.25);
    const ce = lay(n('Column', 'root', {}, [n('Row', 'r', { align: 'center' }, [n('Text', 'a', { text: 'ab' }), n('Text', 'b', { text: '# Big' })])]), [400, 600]);
    expect(rectOf(ce, 'a')).toEqual({ x: 0, y: 3.125, w: 16, h: 20 });
  });
});

describe('A2UI canvas layout: box model of containers', () => {
  it('Card: 16px padding around a column of children', () => {
    const l = lay(n('Column', 'root', {}, [n('Card', 'card', {}, [n('Text', 't1', { text: 'hello' }), n('Text', 't2', { text: 'x' })])]), [400, 600]);
    expect(rectOf(l, 'card')).toEqual({ x: 0, y: 0, w: 400, h: 16 + 20 + 8 + 20 + 16 });
    expect(rectOf(l, 't1')).toEqual({ x: 16, y: 16, w: 368, h: 20 });
    expect(rectOf(l, 't2').y).toBe(44);
  });

  it('Panel: title line (18px bold, 22.5px line) then an 8px gap', () => {
    const l = lay(n('Column', 'root', {}, [n('Panel', 'p', { title: 'Settings' }, [n('Text', 't', { text: 'x' })])]), [400, 600]);
    expect(rectOf(l, 't').y).toBe(16 + 22.5 + 8);
    expect(rectOf(l, 'p').h).toBe(16 + 22.5 + 8 + 20 + 16);
    expect(l.byId.get('p')?.title?.lines[0].segs[0].font).toContain('700 18px');
  });

  it('controls: 32px tall on desktop, 44px on phone; Button is label + 32 wide', () => {
    const tree = () => n('Column', 'root', { align: 'start' }, [n('Button', 'b', { text: 'OK' }), n('CheckBox', 'c', { label: 'Sound' })]);
    const d = lay(tree(), [400, 600], 'mk-desktop');
    expect(rectOf(d, 'b')).toEqual({ x: 0, y: 0, w: 16 + 32, h: 32 });
    expect(rectOf(d, 'c')).toEqual({ x: 0, y: 40, w: 18 + 8 + 40, h: 32 });
    const p = lay(tree(), [400, 600], 'mk-phone');
    expect(rectOf(p, 'b').h).toBe(44);
    expect(rectOf(p, 'c').y).toBe(52);
  });

  it('Button with a Text child centers the child', () => {
    const l = lay(n('Column', 'root', { align: 'start' }, [n('Button', 'b', {}, [n('Text', 'bt', { text: 'Close' })])]), [400, 600]);
    expect(rectOf(l, 'b')).toEqual({ x: 0, y: 0, w: 40 + 32, h: 32 });
    expect(rectOf(l, 'bt')).toEqual({ x: 16, y: 6, w: 40, h: 20 });
  });

  it('Slider, ChoicePicker and StatBar sizes', () => {
    const l = lay(
      n('Column', 'root', { align: 'start' }, [
        n('Slider', 's', { label: 'Volume', min: 0, max: 100, value: 50 }),
        n('ChoicePicker', 'cp', { label: 'Controls', options: [{ label: 'Auto', value: 'auto' }, { label: 'Touch', value: 'touch' }], value: ['auto'] }),
        n('StatBar', 'hp', { label: 'HP', value: 3, max: 10 }),
      ]),
      [400, 600],
    );
    expect(rectOf(l, 's')).toEqual({ x: 0, y: 0, w: 160, h: 20 + 4 + 32 });
    expect(l.parts.get('s#track')).toEqual({ x: 9, y: 24 + 16 - 3, w: 142, h: 6 });
    expect(rectOf(l, 'cp')).toEqual({ x: 0, y: 64, w: 56 + 8 + 64, h: 20 + 4 + 32 });
    expect(l.parts.get('cp#1')).toEqual({ x: 64, y: 64 + 24, w: 64, h: 32 });
    expect(rectOf(l, 'hp')).toEqual({ x: 0, y: 128, w: 120, h: 30 });
  });

  it('ChoicePicker chips wrap like flex-wrap', () => {
    const opts = ['aaaa', 'bbbb', 'cccc'].map((v) => ({ label: v, value: v }));
    const l = lay(n('Column', 'root', {}, [n('ChoicePicker', 'cp', { options: opts, value: [] })]), [120, 600]);
    expect(l.parts.get('cp#0')).toEqual({ x: 0, y: 0, w: 56, h: 32 });
    expect(l.parts.get('cp#1')).toEqual({ x: 64, y: 0, w: 56, h: 32 });
    expect(l.parts.get('cp#2')).toEqual({ x: 0, y: 40, w: 56, h: 32 });
    expect(rectOf(l, 'cp').h).toBe(72);
  });

  it('Row with wrapOnPhone stacks on mk-phone only', () => {
    const tree = () => n('Column', 'root', {}, [n('Row', 'r', {}, [n('Text', 'a', { text: 'ab' }), n('Text', 'b', { text: 'cd' })], { rfd: { wrapOnPhone: true } })]);
    expect(rectOf(lay(tree(), [400, 600], 'mk-desktop'), 'b')).toEqual({ x: 24, y: 0, w: 16, h: 20 });
    expect(rectOf(lay(tree(), [400, 600], 'mk-phone'), 'b')).toEqual({ x: 0, y: 28, w: 400, h: 20 });
  });
});

describe('A2UI canvas layout: Modal', () => {
  const tree = () =>
    n('Modal', 'm', { trigger: 'open', content: 'body' }, [
      n('Button', 'open', { text: 'Open' }),
      n('Column', 'body', {}, [n('Text', 't', { text: 'Hi' }), n('Button', 'close', { text: 'Close', action: { event: { name: 'close' } } })]),
    ]);
  const OPEN = { m: true };

  it('is a centered dialog (max 480 wide) on desktop and tablet; the overlay adds no padding', () => {
    const l = lay(tree(), [1280, 800], 'mk-desktop', undefined, OPEN);
    const contentH = 20 + 8 + 32;
    expect(rectOf(l, 'm')).toEqual({ x: 400, y: (800 - contentH) / 2, w: 480, h: contentH });
    expect(rectOf(l, 'body')).toEqual(rectOf(l, 'm'));
    expect(l.overlays[0].sheet).toBe(false);
    const t = lay(tree(), [390, 844], 'mk-tablet', undefined, OPEN);
    expect(rectOf(t, 'm').w).toBe(390 - 32);
  });

  it('is a bottom sheet on phone', () => {
    const l = lay(tree(), [390, 844], 'mk-phone', undefined, OPEN);
    const contentH = 20 + 8 + 44;
    expect(rectOf(l, 'm')).toEqual({ x: 0, y: 844 - contentH, w: 390, h: contentH });
    expect(l.overlays[0].sheet).toBe(true);
  });

  it('paints above the main tree (higher layer and z)', () => {
    const l = lay(n('Column', 'root', {}, [n('Text', 'under', { text: 'u' }), tree()]), [800, 600], 'mk-desktop', undefined, OPEN);
    expect(l.byId.get('t')!.layer).toBe(1);
    expect(l.byId.get('t')!.z).toBeGreaterThan(l.byId.get('under')!.z);
    expect(l.byId.get('t')!.clip).toEqual(rectOf(l, 'm'));
  });

  it('with a trigger it starts closed and takes the trigger size in flow', () => {
    const withTrigger = n('Column', 'root', { align: 'start' }, [
      n('Modal', 'm', { trigger: 'open', content: 'body' }, [n('Button', 'open', { text: 'Open' }), n('Text', 'body', { text: 'Hi' })]),
    ]);
    const closed = lay(withTrigger, [800, 600]);
    expect(closed.overlays).toHaveLength(0);
    expect(rectOf(closed, 'm')).toEqual(rectOf(closed, 'open'));
    expect(closed.rects.has('body')).toBe(false);
    const open = lay(withTrigger, [800, 600], 'mk-desktop', undefined, { m: true });
    expect(open.overlays).toHaveLength(1);
    expect(open.rects.has('body')).toBe(true);
  });
});
