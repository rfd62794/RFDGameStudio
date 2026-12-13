/**
 * The layout parity helpers behind the demo's ?parity=1 page and the e2e parity test: the
 * tolerance rule, and that the DOM side and the canvas side name the same components on the real
 * settings screen (so a browser run compares every box, not a subset).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createA2uiCore } from '../src/ui/a2ui/core';
import { mount } from '../src/ui/a2ui/dom/mount';
import { mountCanvasA2ui } from '../src/ui/a2ui/canvas/adapter';
import { compareRects, domRects, parityTable } from '../src/standalone/a2ui_demo/parity';
import { stubContext } from './_shared/a2uiCanvas';

const settings = JSON.parse(readFileSync(resolve(__dirname, '../src/standalone/a2ui_demo/ui/settings.json'), 'utf8'));

afterEach(() => {
  document.body.innerHTML = '';
});

describe('A2UI layout parity helpers', () => {
  it('passes deltas within 2px or 2% of the DOM size, and fails beyond', () => {
    const dom = { a: { x: 0, y: 0, w: 100, h: 40 }, b: { x: 0, y: 0, w: 400, h: 40 }, c: { x: 0, y: 0, w: 100, h: 40 } };
    const canvas = { a: { x: 2, y: -2, w: 98, h: 42 }, b: { x: 8, y: 0, w: 400, h: 40 }, c: { x: 2.5, y: 0, w: 100, h: 40 } };
    const rows = compareRects(dom, canvas);
    expect(rows.map((r) => [r.id, r.ok, r.worst])).toEqual([
      ['a', true, 2],
      ['b', true, 8],
      ['c', false, 2.5],
    ]);
  });

  it('fails a component that only one side has', () => {
    const rows = compareRects({ a: { x: 0, y: 0, w: 10, h: 10 } }, { b: { x: 0, y: 0, w: 10, h: 10 } });
    expect(rows.map((r) => [r.id, r.ok, r.worst])).toEqual([
      ['a', false, Infinity],
      ['b', false, Infinity],
    ]);
    expect(parityTable(rows)).toContain('missing');
  });

  it('names the same components on both sides of the settings screen, open and closed', () => {
    for (const open of [false, true]) {
      document.body.innerHTML = '';
      const domHost = document.createElement('div');
      document.body.appendChild(domHost);
      const domCore = createA2uiCore(settings);
      const ui = mount(domHost, domCore, { deviceClass: 'mk-desktop' });
      const canvasHost = document.createElement('div');
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 800;
      canvasHost.appendChild(canvas);
      document.body.appendChild(canvasHost);
      const { ctx } = stubContext(canvas);
      canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
      const cnvCore = createA2uiCore(settings);
      const handle = mountCanvasA2ui(canvas, cnvCore, { deviceClass: 'mk-desktop', dpr: 1, mirror: true, exposeRects: true });
      if (open) {
        ui.openModal('root');
        handle.openModal('root');
      }
      const exposed = (window as Window & { __a2uiCanvasRects?: Record<string, unknown> }).__a2uiCanvasRects ?? {};
      const domIds = Object.keys(domRects(document)).sort();
      expect(Object.keys(exposed).sort(), `open=${open}`).toEqual(domIds);
      expect(domIds).toContain('openSettings');
      if (open) expect(domIds).toEqual(expect.arrayContaining(['sound', 'volume', 'controls', 'reducedMotion', 'close']));
      handle.destroy();
      ui.destroy();
      cnvCore.dispose();
      domCore.dispose();
    }
  });
});
