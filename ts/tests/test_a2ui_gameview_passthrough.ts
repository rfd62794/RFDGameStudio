import { afterEach, describe, expect, it } from 'vitest';
import { buildHitList, hitTest } from '../src/ui/a2ui/canvas/hit';
import { mountCanvasA2ui } from '../src/ui/a2ui/canvas/adapter';
import { fakeCore, n, lay, rectOf, stubContext } from './_shared/a2uiCanvas';

const hud = () =>
  n('Column', 'root', {}, [
    n('Row', 'top', { justify: 'spaceBetween' }, [n('Text', 'score', { text: 'Score 10' }), n('Button', 'pause', { text: 'II' })]),
    n('GameView', 'world', { viewId: 'reef', weight: 1, outline: true }),
    n('Row', 'bottom', {}, [n('Button', 'menu', { text: 'Menu' })]),
  ]);

describe('A2UI canvas: GameView is reserved space that passes pointer input through', () => {
  const l = lay(hud(), [390, 844], 'mk-phone');
  const hits = buildHitList(l, 'mk-phone');

  it('GameView gets the rect between the HUD rows', () => {
    expect(rectOf(l, 'world')).toEqual({ x: 0, y: 52, w: 390, h: 844 - 44 - 44 - 16 });
  });

  it('a point in the GameView returns null', () => {
    const w = rectOf(l, 'world');
    expect(hitTest(hits, w.x + w.w / 2, w.y + w.h / 2)).toBeNull();
  });

  it('a control next to the GameView still wins inside its own rect', () => {
    const m = rectOf(l, 'menu');
    expect(hitTest(hits, m.x + 2, m.y + 2)?.id).toBe('menu');
  });

  it('transparent layout (Row, Text) passes through too', () => {
    const s = rectOf(l, 'score');
    expect(hitTest(hits, s.x + 2, s.y + 2)).toBeNull();
  });

  it('aspect sizes a GameView from the offered width', () => {
    const al = lay(n('Column', 'root', {}, [n('GameView', 'g', { aspect: 2 })]), [400, 800]);
    expect(rectOf(al, 'g')).toEqual({ x: 0, y: 0, w: 400, h: 200 });
    const ml = lay(n('Column', 'root', { align: 'start' }, [n('GameView', 'g', { minSize: { w: 120, h: 90 } })]), [400, 800]);
    expect(rectOf(ml, 'g')).toEqual({ x: 0, y: 0, w: 120, h: 90 });
  });

  it('a GameView under an open Modal is blocked by the scrim', () => {
    const tree = n('Column', 'root', {}, [
      n('GameView', 'world', { weight: 1 }),
      n('Modal', 'm', { trigger: 'pause', content: 'msg' }, [n('Button', 'pause', { text: 'Pause' }), n('Text', 'msg', { text: 'Paused' })]),
    ]);
    const ml = lay(tree, [800, 600], 'mk-desktop', undefined, { m: true });
    const mh = buildHitList(ml, 'mk-desktop');
    expect(hitTest(mh, 5, 5)).toMatchObject({ id: 'm', kind: 'scrim' });
  });
});

describe('A2UI canvas adapter: events it does not hit are left alone for the host to forward', () => {
  let cleanup: (() => void) | null = null;
  afterEach(() => {
    cleanup?.();
    cleanup = null;
    document.body.innerHTML = '';
  });

  it('does not preventDefault a pointer event in the GameView, does on a control', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 390;
    canvas.height = 844;
    document.body.appendChild(canvas);
    const { ctx } = stubContext(canvas);
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    const core = fakeCore(() => hud());
    const h = mountCanvasA2ui(canvas, core, { deviceClass: 'mk-phone', dpr: 1 });
    cleanup = h.destroy;

    const world = h.layout().get('world')!;
    const down = new MouseEvent('pointerdown', { clientX: world.x + 50, clientY: world.y + 50, bubbles: true, cancelable: true });
    canvas.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(false);
    expect(h.hitAt(world.x + 50, world.y + 50)).toBeNull();

    const menu = h.layout().get('menu')!;
    const down2 = new MouseEvent('pointerdown', { clientX: menu.x + 2, clientY: menu.y + 2, bubbles: true, cancelable: true });
    canvas.dispatchEvent(down2);
    expect(down2.defaultPrevented).toBe(true);
  });
});
