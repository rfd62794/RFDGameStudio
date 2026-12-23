/**
 * Behaviour parity (plan §8.9 step 4): the demo's compiled settings.json (Shoal's Settings screen
 * plus a ChoicePicker and a second CheckBox), loaded through the
 * real core (createA2uiCore), drawn once by the DOM renderer and once by the canvas adapter. The
 * same scripted inputs must give the same data model and the same action messages from both.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createA2uiCore, type A2uiCore } from '../src/ui/a2ui/core';
import { mount } from '../src/ui/a2ui/dom/mount';
import { mountCanvasA2ui, type CanvasA2uiHandle } from '../src/ui/a2ui/canvas/adapter';
import type { A2uiAction, DeviceClass } from '../src/ui/a2ui/types';
import { stubContext } from './_shared/a2uiCanvas';

const settings = JSON.parse(readFileSync(resolve(__dirname, '../src/standalone/a2ui_demo/ui/settings.json'), 'utf8'));

/** One renderer behind the same scripted steps. */
interface Driver {
  core: A2uiCore;
  actions: A2uiAction[];
  isOpen(): boolean;
  click(id: string): void;
  chooseOption(id: string, value: string): void;
  setSlider(id: string, value: number): void;
  escape(): void;
  backdrop(): void;
  destroy(): void;
}

const cleanup: (() => void)[] = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
  document.body.innerHTML = '';
});

function domDriver(deviceClass: DeviceClass): Driver {
  const core = createA2uiCore(settings);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const ui = mount(host, core, { deviceClass, touch: deviceClass !== 'mk-desktop' });
  const actions: A2uiAction[] = [];
  core.onAction((a) => actions.push(a));
  const q = <T extends HTMLElement = HTMLElement>(id: string, sel = '') => host.querySelector<T>(`[data-a2ui-id="${id}"]${sel ? ' ' + sel : ''}`)!;
  const layer = () => q('root', '.a2ui-modal-layer');
  const d: Driver = {
    core,
    actions,
    isOpen: () => !layer().hidden,
    click(id) {
      const el = q(id);
      (el.querySelector<HTMLInputElement>('input') ?? el).click();
    },
    chooseOption(id, value) {
      q<HTMLInputElement>(id, `input[value="${value}"]`).click();
    },
    setSlider(id, value) {
      const input = q<HTMLInputElement>(id, 'input');
      input.value = String(value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    escape() {
      const active = document.activeElement;
      (active && host.contains(active) ? active : q('close')).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    },
    backdrop() {
      layer().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    },
    destroy() {
      ui.destroy();
      core.dispose();
    },
  };
  cleanup.push(() => d.destroy());
  return d;
}

function canvasDriver(deviceClass: DeviceClass, size: [number, number], mirror = false): Driver & { handle: CanvasA2uiHandle } {
  const core = createA2uiCore(settings);
  const host = document.createElement('div');
  const canvas = document.createElement('canvas');
  canvas.width = size[0];
  canvas.height = size[1];
  host.appendChild(canvas);
  document.body.appendChild(host);
  const { ctx } = stubContext(canvas);
  canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
  const handle = mountCanvasA2ui(canvas, core, { deviceClass, dpr: 1, touch: deviceClass !== 'mk-desktop', mirror });
  const actions: A2uiAction[] = [];
  core.onAction((a) => actions.push(a));
  const pointer = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const tapAt = (x: number, y: number) => {
    pointer('pointerdown', x, y);
    pointer('pointerup', x, y);
  };
  const centre = (id: string) => {
    const r = handle.layout().get(id);
    if (!r) throw new Error(`no canvas rect for ${id}`);
    return [r.x + r.w / 2, r.y + r.h / 2] as const;
  };
  const d = {
    core,
    actions,
    handle,
    isOpen: () => handle.layoutResult().overlays.some((o) => o.id === 'root'),
    click(id: string) {
      tapAt(...centre(id));
    },
    chooseOption(id: string, value: string) {
      const node = handle.layoutResult().byId.get(id)!.node;
      const i = (node.props.options as { value: string }[]).findIndex((o) => o.value === value);
      const chip = handle.layoutResult().parts.get(`${id}#${i}`)!;
      tapAt(chip.x + chip.w / 2, chip.y + chip.h / 2);
    },
    setSlider(id: string, value: number) {
      const track = handle.layoutResult().parts.get(`${id}#track`)!;
      const x = track.x + (track.w * value) / 100;
      pointer('pointerdown', x, track.y + track.h / 2);
      pointer('pointerup', x, track.y + track.h / 2);
    },
    escape() {
      // With the mirror on, keys go where DOM focus is, as in the DOM renderer.
      const target = mirror ? document.activeElement : canvas;
      if (mirror) expect(host.contains(target), 'focus sits in the canvas mirror').toBe(true);
      target!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    },
    backdrop() {
      tapAt(2, 2);
    },
    destroy() {
      handle.destroy();
      core.dispose();
    },
  };
  cleanup.push(() => d.destroy());
  return d;
}

type Step = [string, (d: Driver) => void];

const SCRIPT: Step[] = [
  ['open', (d) => d.click('openSettings')],
  ['toggle sound', (d) => d.click('sound')],
  ['volume 25', (d) => d.setSlider('volume', 25)],
  ['controls touch', (d) => d.chooseOption('controls', 'touch')],
  ['controls mouse', (d) => d.chooseOption('controls', 'mouse')],
  ['toggle reduced motion', (d) => d.click('reducedMotion')],
  ['close button', (d) => d.click('close')],
  ['reopen', (d) => d.click('openSettings')],
  ['toggle sound again', (d) => d.click('sound')],
  ['escape', (d) => d.escape()],
  ['reopen again', (d) => d.click('openSettings')],
  ['backdrop', (d) => d.backdrop()],
];

const summary = (a: A2uiAction) => ({ name: a.name, surfaceId: a.surfaceId, sourceComponentId: a.sourceComponentId, context: a.context });

describe('A2UI behaviour parity: DOM renderer and canvas adapter on the real settings screen', () => {
  const cases: [DeviceClass, [number, number]][] = [
    ['mk-phone', [390, 844]],
    ['mk-tablet', [820, 1180]],
    ['mk-desktop', [1280, 800]],
  ];
  const withMirror = cases.flatMap(([dc, size]) => [[dc, size, false], [dc, size, true]] as [DeviceClass, [number, number], boolean][]);
  it.each(withMirror)('test_a2ui_behaviour_parity %s %j mirror %s: same inputs give the same data model and actions', (deviceClass, size, mirror) => {
    const dom = domDriver(deviceClass);
    const cnv = canvasDriver(deviceClass, size, mirror);
    expect(cnv.core.snapshot()).toEqual(dom.core.snapshot());
    expect(dom.isOpen()).toBe(false);
    expect(cnv.isOpen()).toBe(false);
    for (const [name, step] of SCRIPT) {
      step(dom);
      step(cnv);
      expect(cnv.core.snapshot(), `data model after "${name}"`).toEqual(dom.core.snapshot());
      expect(cnv.actions.map(summary), `actions after "${name}"`).toEqual(dom.actions.map(summary));
      expect(cnv.isOpen(), `modal open after "${name}"`).toBe(dom.isOpen());
    }
    expect(dom.core.snapshot()).toEqual({
      settings: { sound: true, volume: 25, controls: ['mouse'], reducedMotion: true },
      device: { class: deviceClass, touch: deviceClass !== 'mk-desktop' },
    });
    expect(dom.actions.map((a) => a.name)).toEqual(['open', 'close', 'open', 'close', 'open', 'close']);
    expect(dom.actions.map((a) => a.sourceComponentId)).toEqual(['openSettings', 'close', 'openSettings', 'close', 'openSettings', 'close']);
  });

  it('test_a2ui_behaviour_parity_bindings: the canvas adapter writes through core bindings, not props.valuePath', () => {
    const cnv = canvasDriver('mk-desktop', [1280, 800]);
    expect(cnv.handle.layoutResult().byId.has('openSettings')).toBe(true);
    const node = cnv.core.root()!;
    const walk = (n: typeof node): typeof node[] => [n, ...n.children.flatMap(walk)];
    const inputs = walk(node).filter((n) => ['CheckBox', 'Slider', 'ChoicePicker'].includes(n.type));
    expect(inputs.map((n) => [n.id, n.bindings?.value, n.props.valuePath])).toEqual([
      ['sound', '/settings/sound', undefined],
      ['volume', '/settings/volume', undefined],
      ['controls', '/settings/controls', undefined],
      ['reducedMotion', '/settings/reducedMotion', undefined],
    ]);
    expect(node.metadata).toEqual({ rfd: { dismiss: 'close' } });
  });
});
