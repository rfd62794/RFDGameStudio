// Shape kit UI: theme, component catalogue, layouts and the showcase page.
import { describe, expect, it } from 'vitest';
import { createIdScope } from '../src/engine/artGen/primitives';
import { createLibrary } from '../src/engine/shapeKit/art/library';
import { showcasePage } from '../src/engine/shapeKit/showcase/page';
import { COMPONENT_NAMES, MIN_TEXT, renderComponent } from '../src/engine/shapeKit/ui/render';
import { VIEWPORTS, renderScreen, resolveRegions, sizeClasses, toUiYaml } from '../src/engine/shapeKit/ui/screen';
import { fitText, textWidth, wrapText } from '../src/engine/shapeKit/ui/text';
import type { Component } from '../src/engine/shapeKit/ui/types';
import { loadAssets, loadUi } from '../tools/shapeKit/load';

const library = createLibrary(loadAssets().map(a => a.def));
const ui = loadUi();
const ctx = { library, theme: ui.theme };
const screens = ui.layouts.flatMap(layout => sizeClasses(layout).map(cls => ({ layout, cls })));

function parse(svg: string): Document {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.getElementsByTagName('parsererror').length).toBe(0);
  return doc;
}

/** Text that would leave the component that owns it, by the estimated width. */
function overflowing(doc: Document): string[] {
  return [...doc.getElementsByTagName('text')].flatMap(text => {
    let owner = text.parentElement;
    while (owner && !owner.getAttribute('data-component')) owner = owner.parentElement;
    const width = Number(owner?.getAttribute('width'));
    const height = Number(owner?.getAttribute('height'));
    const size = Number(text.getAttribute('font-size'));
    const display = text.getAttribute('font-family')!.includes('Chakra');
    const w = textWidth(text.textContent ?? '', size, display);
    const anchor = text.getAttribute('text-anchor');
    const x = Number(text.getAttribute('x')) - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0);
    const y = Number(text.getAttribute('y'));
    const outside = x < -1 || x + w > width + 1 || y - size < -2 || y > height + 2;
    return outside ? [`${owner?.getAttribute('data-component')}: ${text.textContent}`] : [];
  });
}

describe('layouts', () => {
  it('has at least twelve templates, each with a handheld tree', () => {
    expect(ui.layouts.length).toBeGreaterThanOrEqual(12);
    for (const layout of ui.layouts) expect(sizeClasses(layout)).toContain('handheld');
  });

  it('places every region inside the screen with no overlap', () => {
    for (const { layout, cls } of screens) {
      const rects = resolveRegions(layout, cls);
      const { w, h } = VIEWPORTS[cls];
      for (const r of rects) {
        expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, `${layout.layout} ${cls} ${r.id}`).toBe(true);
        expect(r.w > 0 && r.h > 0).toBe(true);
      }
      for (const [i, a] of rects.entries()) {
        for (const b of rects.slice(i + 1)) {
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart, `${layout.layout} ${cls}: ${a.id} and ${b.id}`).toBe(true);
        }
      }
    }
  });

  it('fills every region of every tree', () => {
    for (const { layout, cls } of screens) {
      const yaml = toUiYaml(layout, cls);
      expect(Object.keys(yaml.regions).sort(), `${layout.layout} ${cls}`).toEqual(
        resolveRegions(layout, cls).map(r => r.id).sort());
    }
  });

  it('renders valid screens whose text stays inside its component', () => {
    for (const { layout, cls } of screens) {
      const svg = renderScreen(layout, cls, ctx);
      const doc = parse(svg);
      expect(svg).not.toMatch(/<image|base64|data:/);
      expect(overflowing(doc), `${layout.layout} ${cls}`).toEqual([]);
      for (const text of doc.getElementsByTagName('text')) {
        const size = Number(text.getAttribute('font-size'));
        // Art may carry no text, so every text element is interface text.
        expect(size).toBeGreaterThanOrEqual(MIN_TEXT);
      }
    }
  }, 60_000);

  it('keeps ids unique on a page of screens and is deterministic', () => {
    const page = () => {
      const ids = createIdScope('p');
      return screens.map(({ layout, cls }) => renderScreen(layout, cls, { ...ctx, ids })).join('');
    };
    const first = page();
    const found = [...first.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    expect(new Set(found).size).toBe(found.length);
    expect(page()).toBe(first);
  }, 60_000);
});

describe('components', () => {
  it('catalogues every component the renderer draws', () => {
    expect(ui.components.map(c => c.id).sort()).toEqual([...COMPONENT_NAMES].sort());
  });

  it('renders every example in every theme with text inside', () => {
    for (const mode of Object.keys(ui.theme.themes)) {
      for (const doc of ui.components) {
        for (const example of doc.examples) {
          const [w, h] = example.size;
          const parsed = parse(renderComponent(example.props, { x: 0, y: 0, w, h }, { ...ctx, mode }));
          expect(overflowing(parsed), `${doc.id} ${example.name}`).toEqual([]);
        }
      }
    }
  });

  it('cuts long strings instead of spilling', () => {
    const long = 'An extraordinarily long label that no small screen could ever hold in one line';
    const cases: Component[] = [
      { component: 'titleBar', title: long, stats: [{ icon: 'coin', value: '123456' }] },
      { component: 'list', title: long, items: [{ label: long, detail: long, value: long }], cursor: 0 },
      { component: 'buttons', buttons: [{ label: long }, { label: long }], cursor: 1 },
      { component: 'modal', title: long, text: long, options: [{ label: long }] },
      { component: 'dialogue', speaker: long, text: long, choices: [long] },
      { component: 'toast', text: long },
      { component: 'comparison', left: long, right: long, rows: [{ label: long, a: 1, b: 2 }] },
      { component: 'footerHints', hints: [{ key: 'A', label: long }, { key: 'B', label: 'Back' }] },
      { component: 'budgetMeter', label: long, used: 1, limit: 2 },
    ];
    for (const props of cases) {
      const doc = parse(renderComponent(props, { x: 0, y: 0, w: 220, h: 200 }, ctx));
      expect(overflowing(doc), props.component).toEqual([]);
    }
  });

  it('fits and wraps text by estimated width', () => {
    expect(fitText('abc', 500, 14)).toBe('abc');
    expect(fitText('abcdefghijklmnop', 40, 14).endsWith('…')).toBe(true);
    const lines = wrapText('one two three four five six seven eight', 80, 14, 2);
    expect(lines.length).toBe(2);
    for (const line of lines) expect(textWidth(line, 14)).toBeLessThanOrEqual(80);
  });
});

describe('showcase page', () => {
  it('is one self-contained file under 8 MB', () => {
    const html = showcasePage({ library, ui, bytes: [], costs: [], script: '' });
    expect(html.length).toBeLessThan(8 * 1024 * 1024 - 100_000);
    expect(html).not.toMatch(/<image|<img|base64,|<iframe/);
    const external = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map(m => new URL(m[1]).host);
    expect(external.every(host => ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(host))).toBe(true);
    const found = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    expect(new Set(found).size).toBe(found.length);
  }, 60_000);
});
