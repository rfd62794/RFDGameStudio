import type { A2uiAction, A2uiCoreLike, A2uiNode, DeviceClass, Rect } from '../../src/ui/a2ui/types';
import { layoutA2ui, type CanvasTheme, type LayoutResult } from '../../src/ui/a2ui/canvas/layout';

/** Hand-made resolved node. */
export function n(
  type: string,
  id: string,
  props: Record<string, unknown> = {},
  children: A2uiNode[] = [],
  metadata?: Record<string, unknown>,
): A2uiNode {
  const node: A2uiNode = { id, type, props, children };
  if (metadata) node.metadata = metadata;
  return node;
}

/** Mock measure: every character is half the font size wide (8px at 16px). */
export function mockMeasure(text: string, font: string): number {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  const size = m ? Number(m[1]) : 16;
  return Array.from(text).length * size * 0.5;
}

export function lay(
  root: A2uiNode,
  viewport: Rect | [number, number],
  deviceClass: DeviceClass = 'mk-desktop',
  theme?: CanvasTheme,
  modalOpen?: Record<string, boolean>,
): LayoutResult {
  const vp = Array.isArray(viewport) ? { x: 0, y: 0, w: viewport[0], h: viewport[1] } : viewport;
  return layoutA2ui(root, { deviceClass, measure: mockMeasure, viewport: vp, theme, modalOpen });
}

export function rectOf(l: LayoutResult, id: string): Rect {
  const r = l.rects.get(id);
  if (!r) throw new Error(`no rect for ${id}`);
  return r;
}

function setPointer(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('/').slice(1).map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur: Record<string, unknown> = obj;
  parts.forEach((p, i) => {
    if (i === parts.length - 1) cur[p] = value;
    else {
      if (typeof cur[p] !== 'object' || cur[p] === null) cur[p] = {};
      cur = cur[p] as Record<string, unknown>;
    }
  });
}

function getPointer(obj: Record<string, unknown>, path: string): unknown {
  let cur: unknown = obj;
  for (const p of path.split('/').slice(1)) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  return cur;
}

export interface FakeCore extends A2uiCoreLike {
  data: Record<string, unknown>;
  setDataCalls: [string, unknown][];
  actions: string[];
}

/** A tiny in-memory core: `build(data)` returns the resolved tree for the current data. */
export function fakeCore(build: (data: Record<string, unknown>) => A2uiNode, data: Record<string, unknown> = {}): FakeCore {
  const subs = new Set<() => void>();
  const actionSubs = new Set<(a: A2uiAction) => void>();
  const core: FakeCore = {
    surfaceId: 'test',
    data,
    setDataCalls: [],
    actions: [],
    root: () => build(core.data),
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    getData: (path) => getPointer(core.data, path),
    setData(path, value) {
      core.setDataCalls.push([path, value]);
      setPointer(core.data, path, value);
      subs.forEach((f) => f());
    },
    dispatchAction(id) {
      core.actions.push(id);
      actionSubs.forEach((f) => f({ name: id, surfaceId: 'test', sourceComponentId: id, context: {} }));
    },
    onAction(fn) {
      actionSubs.add(fn);
      return () => actionSubs.delete(fn);
    },
  };
  return core;
}

/** A 2D context stub for jsdom (which has no canvas): every method is a no-op that is recorded (name, and name with arguments in `log`). */
export function stubContext(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; calls: string[]; log: { name: string; args: unknown[] }[] } {
  const calls: string[] = [];
  const log: { name: string; args: unknown[] }[] = [];
  const target: Record<string | symbol, unknown> = {
    canvas,
    font: '',
    measureText: (t: string) => ({ width: mockMeasure(t, String(target.font)) }),
  };
  const ctx = new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return (...args: unknown[]) => {
        calls.push(String(k));
        log.push({ name: String(k), args });
      };
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, log };
}
