import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountCanvasA2ui, type CanvasA2uiHandle } from '../src/ui/a2ui/canvas/adapter';
import type { A2uiNode } from '../src/ui/a2ui/types';
import { fakeCore, n, stubContext } from './_shared/a2uiCanvas';

const settings = (d: Record<string, unknown>): A2uiNode =>
  n('Modal', 'settings', { trigger: 'open', content: 'body' }, [
    n('Button', 'open', { action: { event: { name: 'open' } } }, [n('Text', 'openText', { text: 'Settings' })]),
    n('Column', 'body', {}, [
      n('Text', 'title', { text: '# Settings' }),
      n('CheckBox', 'sound', { label: 'Sound', value: d.sound, valuePath: '/sound' }),
      n('Slider', 'volume', { label: 'Volume', min: 0, max: 100, value: d.volume, valuePath: '/volume' }),
      n('ChoicePicker', 'controls', {
        label: 'Controls',
        options: [
          { label: 'Auto', value: 'auto' },
          { label: 'Touch', value: 'touch' },
          { label: 'Mouse', value: 'mouse' },
        ],
        value: d.controls,
        valuePath: '/controls',
      }),
      n('Button', 'close', { action: { event: { name: 'close' } } }, [n('Text', 'closeText', { text: 'Close' })]),
    ]),
  ]);

function mount(opts: Partial<Parameters<typeof mountCanvasA2ui>[2]> = {}) {
  const host = document.createElement('div');
  const canvas = document.createElement('canvas');
  canvas.width = 820;
  canvas.height = 1180;
  host.appendChild(canvas);
  document.body.appendChild(host);
  const { ctx, calls } = stubContext(canvas);
  canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
  const core = fakeCore(settings, { sound: false, volume: 50, controls: ['auto'] });
  const handle = mountCanvasA2ui(canvas, core, { deviceClass: 'mk-tablet', dpr: 2, ...opts });
  handle.openModal('settings');
  const deviceWrites = core.setDataCalls.splice(0);
  return { canvas, core, handle, calls, host, deviceWrites };
}

function tap(canvas: HTMLCanvasElement, x: number, y: number) {
  const down = new MouseEvent('pointerdown', { clientX: x, clientY: y, bubbles: true, cancelable: true });
  canvas.dispatchEvent(down);
  const up = new MouseEvent('pointerup', { clientX: x, clientY: y, bubbles: true, cancelable: true });
  canvas.dispatchEvent(up);
  return { down, up };
}

const centre = (h: CanvasA2uiHandle, id: string) => {
  const r = h.layout().get(id)!;
  return [r.x + r.w / 2, r.y + r.h / 2] as const;
};

describe('A2UI canvas adapter (jsdom, stub 2D context)', () => {
  let handle: CanvasA2uiHandle | null = null;
  afterEach(() => {
    handle?.destroy();
    handle = null;
    document.body.innerHTML = '';
  });

  it('lays out and paints on mount, scaling the backing store by devicePixelRatio', () => {
    const m = mount();
    handle = m.handle;
    expect(m.canvas.width).toBe(1640);
    expect(m.canvas.height).toBe(2360);
    expect(m.handle.layout().get('settings')!.w).toBe(560);
    expect(m.deviceWrites).toEqual([['/device/class', 'mk-tablet']]);
    expect(m.calls).toContain('fillText');
    expect(m.calls).toContain('setTransform');
  });

  it('tap on a CheckBox calls setData on its valuePath', () => {
    const m = mount();
    handle = m.handle;
    const [x, y] = centre(m.handle, 'sound');
    const { up } = tap(m.canvas, x, y);
    expect(m.core.setDataCalls).toEqual([['/sound', true]]);
    expect(up.defaultPrevented).toBe(true);
    tap(m.canvas, x, y);
    expect(m.core.setDataCalls[m.core.setDataCalls.length - 1]).toEqual(['/sound', false]);
  });

  it('tap on a Button calls dispatchAction with its id (also through its Text child)', () => {
    const m = mount();
    handle = m.handle;
    const [x, y] = centre(m.handle, 'closeText');
    tap(m.canvas, x, y);
    expect(m.core.actions).toEqual(['close']);
  });

  it('a press that leaves the control before release does nothing', () => {
    const m = mount();
    handle = m.handle;
    const [x, y] = centre(m.handle, 'close');
    m.canvas.dispatchEvent(new MouseEvent('pointerdown', { clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const [sx, sy] = centre(m.handle, 'sound');
    m.canvas.dispatchEvent(new MouseEvent('pointerup', { clientX: sx, clientY: sy, bubbles: true, cancelable: true }));
    expect(m.core.actions).toEqual([]);
    expect(m.core.setDataCalls).toEqual([]);
  });

  it('dragging a Slider writes its value', () => {
    const m = mount();
    handle = m.handle;
    const track = m.handle.layoutResult().parts.get('volume#track')!;
    const y = track.y + 2;
    m.canvas.dispatchEvent(new MouseEvent('pointerdown', { clientX: track.x + track.w * 0.25, clientY: y, bubbles: true, cancelable: true }));
    m.canvas.dispatchEvent(new MouseEvent('pointermove', { clientX: track.x + track.w * 0.75, clientY: y, bubbles: true, cancelable: true }));
    m.canvas.dispatchEvent(new MouseEvent('pointerup', { clientX: track.x + track.w * 0.75, clientY: y, bubbles: true, cancelable: true }));
    expect(m.core.setDataCalls).toEqual([
      ['/volume', 25],
      ['/volume', 75],
    ]);
  });

  it('tap on a ChoicePicker chip selects it', () => {
    const m = mount();
    handle = m.handle;
    const chip = m.handle.layoutResult().parts.get('controls#2')!;
    tap(m.canvas, chip.x + 4, chip.y + 4);
    expect(m.core.setDataCalls).toEqual([['/controls', ['mouse']]]);
  });

  it('tap on the scrim dismisses the Modal like the DOM backdrop (close action, default prevented)', () => {
    const m = mount();
    handle = m.handle;
    const { down } = tap(m.canvas, 2, 2);
    expect(down.defaultPrevented).toBe(true);
    expect(m.core.actions).toEqual(['close']);
    expect(m.handle.layoutResult().overlays).toHaveLength(0);
  });

  it('keyboard: Tab focuses, Space toggles, Escape fires the close action', () => {
    const m = mount();
    handle = m.handle;
    const key = (k: string, shiftKey = false) => {
      const ev = new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true });
      m.canvas.dispatchEvent(ev);
      return ev;
    };
    expect(m.canvas.tabIndex).toBe(0);
    expect(m.handle.focusedId()).toBe('sound');
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(m.handle.focusedId()).toBe('volume');
    key('Tab', true);
    expect(m.handle.focusedId()).toBe('sound');
    key(' ');
    expect(m.core.setDataCalls).toEqual([['/sound', true]]);
    key('Tab');
    expect(m.handle.focusedId()).toBe('volume');
    key('ArrowRight');
    expect(m.core.setDataCalls[m.core.setDataCalls.length - 1]).toEqual(['/volume', 55]);
    expect(key('Escape').defaultPrevented).toBe(true);
    expect(m.core.actions).toEqual(['close']);
    expect(m.handle.layoutResult().overlays).toHaveLength(0);
    expect(key('q').defaultPrevented).toBe(false);
  });

  it('re-lays out when the core changes', () => {
    const m = mount();
    handle = m.handle;
    const before = m.handle.layoutResult();
    m.core.setData('/volume', 10);
    expect(m.handle.layoutResult()).not.toBe(before);
    expect(m.handle.layoutResult().byId.get('volume')!.node.props.value).toBe(10);
  });

  it('cancel with no close action calls onCancel and returns "cancel"', () => {
    const onCancel = vi.fn();
    const host = document.createElement('div');
    const canvas = document.createElement('canvas');
    host.appendChild(canvas);
    document.body.appendChild(host);
    const { ctx } = stubContext(canvas);
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    const core = fakeCore(() => n('Column', 'root', {}, [n('Button', 'b', { text: 'B' })]));
    handle = mountCanvasA2ui(canvas, core, { deviceClass: 'mk-desktop', onCancel });
    expect(handle.handleIntent('cancel')).toBe('cancel');
    expect(onCancel).toHaveBeenCalledTimes(1);
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    canvas.dispatchEvent(esc);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(esc.defaultPrevented).toBe(true);
  });

  it('Escape with nothing to close and no onCancel is left to the page (no preventDefault)', () => {
    const host = document.createElement('div');
    const canvas = document.createElement('canvas');
    host.appendChild(canvas);
    document.body.appendChild(host);
    const { ctx } = stubContext(canvas);
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    const core = fakeCore(() => n('Column', 'root', {}, [n('Button', 'b', { text: 'B' })]));
    handle = mountCanvasA2ui(canvas, core, { deviceClass: 'mk-desktop' });
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    canvas.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(false);
  });

  it('mirror: hidden DOM controls with data-a2ui-id and ARIA labels, wired to the core', () => {
    const m = mount({ mirror: true });
    handle = m.handle;
    const root = m.host.querySelector('[data-a2ui-mirror="test"]')!;
    expect(root).not.toBeNull();
    const sound = root.querySelector<HTMLInputElement>('[data-a2ui-id="sound"]')!;
    expect(sound.type).toBe('checkbox');
    expect(sound.getAttribute('aria-label')).toBe('Sound');
    const close = root.querySelector<HTMLButtonElement>('[data-a2ui-id="close"]')!;
    expect(close.textContent).toBe('Close');
    const vol = root.querySelector<HTMLInputElement>('[data-a2ui-id="volume"]')!;
    expect(vol.type).toBe('range');
    expect(vol.value).toBe('50');
    const r = m.handle.layout().get('sound')!;
    expect(sound.style.left).toBe(`${r.x}px`);
    expect(sound.style.top).toBe(`${r.y}px`);

    sound.click();
    expect(m.core.setDataCalls).toEqual([['/sound', true]]);
    expect(root.querySelector<HTMLInputElement>('[data-a2ui-id="sound"]')!.checked).toBe(true);
    const mouse = root.querySelector<HTMLButtonElement>('[data-a2ui-id="controls"] [data-a2ui-option="mouse"]')!;
    expect(mouse.getAttribute('role')).toBe('radio');
    mouse.click();
    expect(m.core.setDataCalls[m.core.setDataCalls.length - 1]).toEqual(['/controls', ['mouse']]);
    close.click();
    expect(m.core.actions).toEqual(['close']);
    expect(root.querySelector('[data-a2ui-id="sound"]')).toBeNull();
    expect(root.querySelector('[data-a2ui-id="open"]')).not.toBeNull();

    m.handle.destroy();
    handle = null;
    expect(m.host.querySelector('[data-a2ui-mirror]')).toBeNull();
  });

  it('with opts.rect on a shared canvas, clears only that rect (paint and destroy)', () => {
    const host = document.createElement('div');
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    host.appendChild(canvas);
    document.body.appendChild(host);
    const { ctx, log } = stubContext(canvas);
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    const core = fakeCore(() => n('Column', 'root', {}, [n('Button', 'b', { text: 'B' })]));
    const rect = { x: 10, y: 20, w: 200, h: 100 };
    const h = mountCanvasA2ui(canvas, core, { deviceClass: 'mk-desktop', dpr: 1, rect });
    const clears = () => log.filter((c) => c.name === 'clearRect').map((c) => c.args);
    expect(clears().length).toBeGreaterThan(0);
    expect(clears().every((a) => JSON.stringify(a) === JSON.stringify([10, 20, 200, 100]))).toBe(true);
    log.length = 0;
    h.destroy();
    expect(clears()).toEqual([[10, 20, 200, 100]]);
  });

  it('exposeRects publishes rects on window and removes them on destroy', () => {
    const m = mount({ exposeRects: true });
    handle = m.handle;
    const w = window as unknown as { __a2uiCanvasRects?: Record<string, unknown> };
    expect(w.__a2uiCanvasRects?.sound).toEqual(m.handle.layout().get('sound'));
    m.handle.destroy();
    handle = null;
    expect(w.__a2uiCanvasRects).toBeUndefined();
  });
});
