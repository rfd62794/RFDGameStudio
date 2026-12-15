/**
 * A2UI pilot demo (studio tech demo, not an arcade game): Shoal's Settings screen with two extra
 * demonstration inputs (Controls, Reduced motion), compiled once to A2UI 1.0 JSON
 * (src/standalone/a2ui_demo/ui/settings.json), drawn side by side by the DOM renderer and
 * the canvas adapter over one shared core, in phone / tablet / desktop device frames, with a live
 * readout of the shared data model and an action log.
 *
 * Query parameters:
 *   ?device=phone|tablet|desktop  device frame (default: desktop, or the window's class when solo)
 *   ?view=both|dom|canvas         which renderers to show in the frames (default both)
 *   ?open=1                       open the Settings modal at start
 *   ?solo=dom|canvas              one renderer filling the window, no chrome (parity e2e tests);
 *                                 the canvas publishes window.__a2uiCanvasRects
 *   ?parity=1                     layout parity report: each device frame loaded twice in iframes
 *                                 (solo DOM, solo canvas, Settings open) and every component's box
 *                                 compared within 2px or 2%; result JSON in #parity-result
 * window.__a2uiDemo exposes { core, dom, canvas, actions } for tests; solo pages also expose
 * window.__a2uiParity = { domRects, compareRects } so an e2e test measures with the same code.
 */
import settingsJson from './ui/settings.json';
import { createA2uiCore, type A2uiCore } from '../../ui/a2ui/core';
import { mount, type A2uiDomHandle } from '../../ui/a2ui/dom/mount';
import { mountCanvasA2ui, type CanvasA2uiHandle } from '../../ui/a2ui/canvas/adapter';
import { deviceClassFor } from '../../ui/a2ui/tokens';
import type { A2uiAction, A2uiCoreLike, DeviceClass, Rect } from '../../ui/a2ui/types';
import { compareRects, domRects, parityTable, type ParityRow } from './parity';

export type DemoDevice = 'phone' | 'tablet' | 'desktop';
export type DemoView = 'both' | 'dom' | 'canvas';

/** Device frames (CSS px) for the switch: the plan §8.9 parity viewports. */
export const DEMO_FRAMES: Record<DemoDevice, { w: number; h: number; deviceClass: DeviceClass; touch: boolean }> = {
  phone: { w: 390, h: 844, deviceClass: 'mk-phone', touch: true },
  tablet: { w: 820, h: 1180, deviceClass: 'mk-tablet', touch: true },
  desktop: { w: 1280, h: 800, deviceClass: 'mk-desktop', touch: false },
};

export interface DemoHandle {
  core: A2uiCore;
  dom: A2uiDomHandle | null;
  canvas: CanvasA2uiHandle | null;
  /** Every action the core dispatched, in order. */
  actions: A2uiAction[];
  setDevice(device: DemoDevice): void;
  destroy(): void;
}

interface LogEntry {
  renderer: 'dom' | 'canvas';
  action: A2uiAction;
  at: number;
}

/**
 * A view of the shared core for one renderer: everything passes through, and dispatchAction notes
 * which renderer fired, so the action log can say so.
 */
function tagged(core: A2uiCore, renderer: 'dom' | 'canvas', note: (r: 'dom' | 'canvas') => void): A2uiCoreLike {
  return {
    surfaceId: core.surfaceId,
    root: () => core.root(),
    subscribe: (fn) => core.subscribe(fn),
    getData: (p) => core.getData(p),
    setData: (p, v) => core.setData(p, v),
    dispatchAction: (id) => {
      note(renderer);
      core.dispatchAction(id);
    },
    onAction: (fn) => core.onAction(fn),
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function param(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

/** Solo mode: one renderer fills the window; device class follows the window size. */
function startSolo(root: HTMLElement, which: 'dom' | 'canvas'): DemoHandle {
  const core = createA2uiCore(settingsJson);
  const forced = param('device') as DemoDevice | null;
  const classNow = () => (forced && DEMO_FRAMES[forced] ? DEMO_FRAMES[forced].deviceClass : deviceClassFor(window.innerWidth, window.innerHeight));
  let deviceClass = classNow();
  const touch = forced && DEMO_FRAMES[forced] ? DEMO_FRAMES[forced].touch : deviceClass !== 'mk-desktop';
  const actions: A2uiAction[] = [];
  core.onAction((a) => actions.push(a));
  (window as Window & { __a2uiParity?: unknown }).__a2uiParity = { domRects, compareRects };
  root.className = 'demo-solo';
  let dom: A2uiDomHandle | null = null;
  let canvas: CanvasA2uiHandle | null = null;
  if (which === 'dom') {
    dom = mount(root, core, { deviceClass, touch });
    if (param('open') === '1') dom.openModal('root');
  } else {
    const c = el('canvas', 'demo-canvas');
    root.appendChild(c);
    canvas = mountCanvasA2ui(c, core, { deviceClass, touch, mirror: true, exposeRects: true });
    if (param('open') === '1') canvas.openModal('root');
  }
  const onResize = () => {
    const next = classNow();
    if (next === deviceClass) return;
    deviceClass = next;
    dom?.setDeviceClass(next);
    canvas?.setDeviceClass(next);
  };
  window.addEventListener('resize', onResize);
  return {
    core,
    dom,
    canvas,
    actions,
    setDevice() {},
    destroy() {
      window.removeEventListener('resize', onResize);
      dom?.destroy();
      canvas?.destroy();
      core.dispose();
    },
  };
}

/** The demo page: frames side by side, a device switch, the shared data model and the action log. */
export function startA2uiDemo(root: HTMLElement): DemoHandle {
  if (param('parity') === '1') return startParity(root);
  const solo = param('solo');
  if (solo === 'dom' || solo === 'canvas') return publish(startSolo(root, solo));

  const view: DemoView = (['both', 'dom', 'canvas'] as const).find((v) => v === param('view')) ?? 'both';
  let device: DemoDevice = (param('device') as DemoDevice) in DEMO_FRAMES ? (param('device') as DemoDevice) : 'desktop';
  const core = createA2uiCore(settingsJson);
  let firedBy: 'dom' | 'canvas' | null = null;
  const note = (r: 'dom' | 'canvas') => {
    firedBy = r;
  };
  const log: LogEntry[] = [];
  const actions: A2uiAction[] = [];

  root.className = 'demo';
  const header = el('header', 'demo-header');
  header.append(
    el('h1', 'demo-title', 'A2UI pilot: Shoal Settings, one JSON, two renderers'),
    el('p', 'demo-sub', 'Studio tech demo. Left: DOM renderer. Right: canvas adapter. Both read src/standalone/a2ui_demo/ui/settings.json (Shoal\'s Settings screen plus Controls and Reduced motion, which only show the data model) through one A2UI core and share its data model.'),
  );
  const controls = el('div', 'demo-controls');
  const deviceButtons = (Object.keys(DEMO_FRAMES) as DemoDevice[]).map((d) => {
    const b = el('button', 'demo-chip', `${d} ${DEMO_FRAMES[d].w}x${DEMO_FRAMES[d].h}`);
    b.type = 'button';
    b.dataset.device = d;
    b.addEventListener('click', () => setDevice(d));
    return b;
  });
  const fit = el('label', 'demo-fit');
  const fitBox = el('input');
  fitBox.type = 'checkbox';
  fitBox.checked = true;
  fit.append(fitBox, document.createTextNode(' scale frames to fit'));
  const openBoth = el('button', 'demo-chip', 'open both');
  openBoth.type = 'button';
  openBoth.addEventListener('click', () => {
    dom?.openModal('root');
    canvas?.openModal('root');
  });
  controls.append(...deviceButtons, fit, openBoth);
  header.appendChild(controls);

  const stage = el('div', 'demo-stage');
  const side = el('aside', 'demo-side');
  const dataPre = el('pre', 'demo-data');
  const logList = el('ol', 'demo-log');
  side.append(el('h2', '', 'Shared data model'), dataPre, el('h2', '', 'Action log'), logList);
  const body = el('div', 'demo-body');
  body.append(stage, side);
  root.append(header, body);

  function makeFrame(label: string): { outer: HTMLElement; frame: HTMLElement } {
    const outer = el('figure', 'demo-frame-outer');
    const cap = el('figcaption', 'demo-caption', label);
    const box = el('div', 'demo-frame-box');
    const frame = el('div', 'demo-frame');
    box.appendChild(frame);
    outer.append(cap, box);
    stage.appendChild(outer);
    return { outer, frame };
  }

  let dom: A2uiDomHandle | null = null;
  let canvas: CanvasA2uiHandle | null = null;
  const domFrame = view !== 'canvas' ? makeFrame('DOM renderer') : null;
  const canvasFrame = view !== 'dom' ? makeFrame('Canvas adapter') : null;
  const f0 = DEMO_FRAMES[device];
  if (domFrame) dom = mount(domFrame.frame, tagged(core, 'dom', note), { deviceClass: f0.deviceClass, touch: f0.touch });
  let canvasEl: HTMLCanvasElement | null = null;
  if (canvasFrame) {
    canvasEl = el('canvas', 'demo-canvas');
    canvasFrame.frame.appendChild(canvasEl);
    sizeFrames();
    canvas = mountCanvasA2ui(canvasEl, tagged(core, 'canvas', note), { deviceClass: f0.deviceClass, touch: f0.touch, mirror: true, exposeRects: true });
  }

  function sizeFrames(): void {
    const f = DEMO_FRAMES[device];
    const frames = [domFrame, canvasFrame].filter(Boolean) as { outer: HTMLElement; frame: HTMLElement }[];
    const avail = Math.max(200, stage.clientWidth - 24 * frames.length);
    const scale = fitBox.checked ? Math.min(1, avail / frames.length / f.w, Math.max(0.2, (window.innerHeight - 140) / f.h)) : 1;
    for (const { outer, frame } of frames) {
      frame.style.width = `${f.w}px`;
      frame.style.height = `${f.h}px`;
      frame.style.transform = `scale(${scale})`;
      const box = outer.querySelector<HTMLElement>('.demo-frame-box')!;
      box.style.width = `${f.w * scale}px`;
      box.style.height = `${f.h * scale}px`;
    }
    deviceButtons.forEach((b) => b.toggleAttribute('data-on', b.dataset.device === device));
  }

  function setDevice(d: DemoDevice): void {
    device = d;
    sizeFrames();
    const f = DEMO_FRAMES[d];
    dom?.setDeviceClass(f.deviceClass);
    canvas?.setDeviceClass(f.deviceClass);
    core.setData('/device/touch', f.touch);
    const url = new URL(window.location.href);
    url.searchParams.set('device', d);
    window.history.replaceState(null, '', url);
  }

  function renderData(): void {
    dataPre.textContent = JSON.stringify(core.snapshot(), null, 2);
  }

  function renderLog(): void {
    logList.replaceChildren(
      ...log.slice(-30).reverse().map((e) => {
        const li = el('li');
        const t = new Date(e.at).toLocaleTimeString();
        li.textContent = `${t}  ${e.renderer.padEnd(6)}  ${e.action.name}  (from ${e.action.sourceComponentId})`;
        return li;
      }),
    );
  }

  const offData = core.subscribe(renderData);
  const offAction = core.onAction((a) => {
    actions.push(a);
    log.push({ renderer: firedBy ?? 'dom', action: a, at: Date.now() });
    firedBy = null;
    renderLog();
  });
  fitBox.addEventListener('change', () => {
    sizeFrames();
    canvas?.refresh();
  });
  const onResize = () => {
    sizeFrames();
    canvas?.refresh();
  };
  window.addEventListener('resize', onResize);

  sizeFrames();
  setDevice(device);
  renderData();
  renderLog();
  if (param('open') === '1') openBoth.click();

  return publish({
    core,
    dom,
    canvas,
    actions,
    setDevice,
    destroy() {
      offData();
      offAction();
      window.removeEventListener('resize', onResize);
      dom?.destroy();
      canvas?.destroy();
      core.dispose();
      root.replaceChildren();
    },
  });
}

function frameUrl(solo: 'dom' | 'canvas', device: DemoDevice): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('solo', solo);
  url.searchParams.set('device', device);
  url.searchParams.set('open', '1');
  return url.toString();
}

function loadFrame(host: HTMLElement, src: string, w: number, h: number): Promise<Window> {
  return new Promise((resolve) => {
    const f = el('iframe', 'parity-frame');
    f.width = String(w);
    f.height = String(h);
    f.style.width = `${w}px`;
    f.style.height = `${h}px`;
    f.addEventListener('load', () => resolve(f.contentWindow!), { once: true });
    f.src = src;
    host.appendChild(f);
  });
}

async function settled(w: Window): Promise<void> {
  await w.document.fonts?.ready;
  for (let i = 0; i < 3; i++) await new Promise((r) => w.requestAnimationFrame(() => r(null)));
  await new Promise((r) => setTimeout(r, 150));
}

/** ?parity=1: the layout parity report for the three device frames. */
function startParity(root: HTMLElement): DemoHandle {
  root.className = 'demo-parity';
  const pre = el('pre', 'demo-data', 'Measuring…');
  const result = el('pre');
  result.id = 'parity-result';
  result.hidden = true;
  const frames = el('div', 'parity-frames');
  root.append(el('h1', 'demo-title', 'A2UI layout parity: DOM renderer vs canvas adapter'), pre, result, frames);
  const core = createA2uiCore(settingsJson);
  void (async () => {
    const report: Record<string, { rows: ParityRow[]; worst: number; ok: boolean }> = {};
    const text: string[] = [];
    for (const d of Object.keys(DEMO_FRAMES) as DemoDevice[]) {
      const f = DEMO_FRAMES[d];
      const [dw, cw] = await Promise.all([loadFrame(frames, frameUrl('dom', d), f.w, f.h), loadFrame(frames, frameUrl('canvas', d), f.w, f.h)]);
      await Promise.all([settled(dw), settled(cw)]);
      const canvasRects = (cw as Window & { __a2uiCanvasRects?: Record<string, Rect> }).__a2uiCanvasRects ?? {};
      const rows = compareRects(domRects(dw.document), canvasRects);
      const worst = Math.max(0, ...rows.map((r) => r.worst));
      report[d] = { rows, worst, ok: rows.length > 0 && rows.every((r) => r.ok) };
      text.push(`${d} ${f.w}x${f.h}: ${report[d].ok ? 'PASS' : 'FAIL'}, worst delta ${Math.round(worst * 100) / 100}px`, parityTable(rows), '');
      pre.textContent = text.join('\n');
    }
    result.textContent = JSON.stringify(report);
    result.hidden = false;
  })();
  return publish({ core, dom: null, canvas: null, actions: [], setDevice() {}, destroy() { core.dispose(); root.replaceChildren(); } });
}

function publish(h: DemoHandle): DemoHandle {
  (window as Window & { __a2uiDemo?: DemoHandle }).__a2uiDemo = h;
  return h;
}
