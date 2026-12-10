/**
 * A2UI canvas adapter: mounts an A2uiCoreLike surface on an HTMLCanvasElement.
 *
 * - Re-lays out and repaints on core.subscribe, on resize and once web fonts are ready.
 * - Pointer: tap on Button dispatches its action, on CheckBox toggles the path its `value` is
 *   bound to (`node.bindings.value` from the core, or `props.valuePath` on hand-made nodes), on a
 *   ChoicePicker chip selects it (tap on the picker body cycles), drag on a Slider sets it.
 *   A tap on the scrim of an open Modal dismisses it (as the DOM renderer's backdrop).
 *   Pointer events that hit nothing, or land on a GameView, are left alone (no preventDefault),
 *   so a game listening on the same canvas, or on window, still gets them. An overlay canvas does
 *   not hand DOM events to the elements beneath it: the host either forwards them itself (`hitAt`
 *   says whether a point is the surface's) or keeps the overlay no larger than the surface needs
 *   (as Shoal's Settings layer does while the panel is closed).
 * - With `rect`, the surface lays out in that area of a shared canvas and clears only that area.
 * - Keyboard: arrows, Tab/Shift+Tab, Enter, Space, Escape become intents (see focus.ts).
 * - `mirror`: a visually hidden DOM copy of the interactive nodes, placed over their canvas rects,
 *   with ARIA labels and `data-a2ui-id`, for screen readers and stable e2e selectors.
 * - `exposeRects`: writes the node rects to `window.__a2uiCanvasRects` after every layout.
 */
import type { A2uiCoreLike, DeviceClass, Rect } from '../types';
import {
  boundPath,
  canvasThemeFor,
  choiceOptions,
  choiceSelected,
  layoutA2ui,
  num,
  rectsToObject,
  str,
  type CanvasTheme,
  type LayoutEntry,
  type LayoutResult,
  textStyle,
  type MeasureFn,
} from './layout';
import { createMeasureCache } from './text';
import { buildHitList, hitTest, type HitEntry } from './hit';
import {
  INITIAL_FOCUS,
  a11yLabel,
  activate,
  applyIntent,
  choiceSelect,
  dismissEffects,
  focusables,
  modalIsLocal,
  keyToIntent,
  sliderRange,
  sliderValueAt,
  snapSlider,
  topLayer,
  type Effect,
  type FocusState,
  type Intent,
  type IntentOutcome,
} from './focus';
import { paintA2ui } from './paint';

export interface CanvasMountOptions {
  deviceClass: DeviceClass;
  /** Default: `canvasThemeFor(deviceClass)`, the shared box model from tokens.ts. */
  theme?: CanvasTheme;
  /** Written to /device/touch when given (plan §9), like the DOM renderer. */
  touch?: boolean;
  /** Area of the canvas (CSS px, canvas-local) the surface lays out in. Default: the whole canvas. */
  rect?: Rect;
  /** Hidden DOM mirror of interactive nodes (accessibility, test selectors). */
  mirror?: boolean;
  /** Publish rects on `window.__a2uiCanvasRects` for parity tests. */
  exposeRects?: boolean;
  /** Override devicePixelRatio. */
  dpr?: number;
  /** Override text measuring (default: ctx.measureText). */
  measure?: MeasureFn;
  /** Where keydown is listened for. Default: the mirror when on, else the canvas. null: none. */
  keyTarget?: EventTarget | null;
  /** Called when a cancel intent is not handled by the surface (no Modal open). Escape is then default-prevented. */
  onCancel?: () => void;
}

export interface CanvasA2uiHandle {
  destroy(): void;
  /** Node rects by id from the latest layout (CSS px, canvas-local). */
  layout(): Map<string, Rect>;
  /** The full latest layout (entries, parts, overlays). */
  layoutResult(): LayoutResult;
  handleIntent(intent: Intent): IntentOutcome;
  focusedId(): string | null;
  /** Hit-test a canvas-local CSS px point; null means the point is not the surface's (forward it to the game). */
  hitAt(x: number, y: number): HitEntry | null;
  /** Force a re-layout and repaint. */
  refresh(): void;
  /** Open or close a Modal that has a trigger, like the DOM renderer's openModal/closeModal (no action). */
  openModal(id: string): void;
  closeModal(id: string): void;
  /** Switch device class (theme, bottom sheet, touch targets) and write it to /device/class. */
  setDeviceClass(deviceClass: DeviceClass): void;
}

type RectsWindow = Window & { __a2uiCanvasRects?: Record<string, Rect> };

export function mountCanvasA2ui(canvas: HTMLCanvasElement, core: A2uiCoreLike, opts: CanvasMountOptions): CanvasA2uiHandle {
  let deviceClass: DeviceClass = opts.deviceClass;
  let theme = opts.theme ?? canvasThemeFor(deviceClass);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('mountCanvasA2ui: canvas has no 2D context');
  const dprOf = () => opts.dpr ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1) ?? 1;
  const baseMeasure: MeasureFn =
    opts.measure ??
    ((text, font) => {
      ctx.font = font;
      return ctx.measureText(text).width;
    });
  let measure = createMeasureCache(baseMeasure);

  let destroyed = false;
  let focus: FocusState = { ...INITIAL_FOCUS };
  const modalOpen: Record<string, boolean> = {};
  let current: LayoutResult = layoutA2ui(null, { deviceClass: deviceClass, measure, viewport: { x: 0, y: 0, w: 0, h: 0 } });
  let hits: HitEntry[] = [];
  let lastCss = { w: canvas.width, h: canvas.height };

  /** Layout size in CSS px: clientWidth/Height first (not changed by a CSS transform on an ancestor). */
  function cssSize(): { w: number; h: number } {
    const r = canvas.getBoundingClientRect();
    if (canvas.clientWidth > 0 && canvas.clientHeight > 0) lastCss = { w: canvas.clientWidth, h: canvas.clientHeight };
    else if (r.width > 0 && r.height > 0) lastCss = { w: r.width, h: r.height };
    return lastCss;
  }

  function syncBackingStore(css: { w: number; h: number }): void {
    const dpr = dprOf();
    const bw = Math.max(1, Math.round(css.w * dpr));
    const bh = Math.max(1, Math.round(css.h * dpr));
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
  }

  // ---- accessibility mirror ------------------------------------------------

  let mirrorRoot: HTMLDivElement | null = null;
  const mirrorEls = new Map<string, HTMLElement>();
  if (opts.mirror && canvas.parentElement && typeof document !== 'undefined') {
    mirrorRoot = document.createElement('div');
    mirrorRoot.setAttribute('data-a2ui-mirror', core.surfaceId);
    Object.assign(mirrorRoot.style, { position: 'absolute', pointerEvents: 'none', overflow: 'hidden', margin: '0', padding: '0' });
    canvas.parentElement.insertBefore(mirrorRoot, canvas.nextSibling);
  }

  function place(el: HTMLElement, r: Rect): void {
    Object.assign(el.style, {
      position: 'absolute',
      left: `${r.x}px`,
      top: `${r.y}px`,
      width: `${r.w}px`,
      height: `${r.h}px`,
      opacity: '0',
      margin: '0',
      pointerEvents: 'none',
    });
  }

  function mirrorElFor(e: LayoutEntry): HTMLElement | null {
    const type = e.node.type;
    const key = `${type}:${e.id}`;
    let el = mirrorEls.get(key) ?? null;
    if (!el) {
      if (type === 'Button') {
        const b = document.createElement('button');
        b.type = 'button';
        b.addEventListener('click', () => mirrorActivate(e.id));
        el = b;
      } else if (type === 'CheckBox') {
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.addEventListener('change', () => mirrorActivate(e.id));
        el = c;
      } else if (type === 'Slider') {
        const s = document.createElement('input');
        s.type = 'range';
        s.addEventListener('input', () => {
          const le = current.byId.get(e.id);
          const path = le ? boundPath(le.node) : null;
          if (le && path) runEffects([{ kind: 'setData', path, value: snapSlider(le, Number(s.value)) }]);
        });
        el = s;
      } else if (type === 'ChoicePicker') {
        const g = document.createElement('div');
        g.setAttribute('role', 'radiogroup');
        el = g;
      } else if (type === 'Text' && e.node.accessibility?.live) {
        el = document.createElement('div');
      } else {
        return null;
      }
      el.setAttribute('data-a2ui-id', e.id);
      el.addEventListener('focus', () => {
        focus = { focusedId: e.id, ringVisible: !quietFocus };
        repaint();
      });
      mirrorEls.set(key, el);
    }
    return el;
  }

  function updateMirror(): void {
    if (!mirrorRoot) return;
    const css = cssSize();
    Object.assign(mirrorRoot.style, {
      left: `${canvas.offsetLeft}px`,
      top: `${canvas.offsetTop}px`,
      width: `${css.w}px`,
      height: `${css.h}px`,
    });
    const top = topLayer(current);
    const seen = new Set<string>();
    const ordered: HTMLElement[] = [];
    for (const e of current.order) {
      if (e.node.accessibility?.hidden) continue;
      const el = mirrorElFor(e);
      if (!el) continue;
      seen.add(`${e.node.type}:${e.id}`);
      place(el, e.rect);
      const lbl = a11yLabel(e);
      if (lbl) el.setAttribute('aria-label', lbl);
      const desc = e.node.accessibility?.description;
      if (desc) el.setAttribute('aria-description', desc);
      const readOnly = boundPath(e.node) === null;
      const inert = e.layer < top;
      if (el instanceof HTMLButtonElement) {
        el.textContent = lbl;
        el.disabled = inert;
      } else if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        el.checked = !!e.node.props.value;
        el.disabled = readOnly || inert;
      } else if (el instanceof HTMLInputElement && el.type === 'range') {
        const { min, max, steps } = sliderRange(e);
        el.min = String(min);
        el.max = String(max);
        el.step = steps > 0 ? String((max - min) / steps) : 'any';
        el.value = String(num(e.node.props.value, min));
        el.disabled = readOnly || inert;
      } else if (e.node.type === 'ChoicePicker') {
        syncChoiceGroup(el, e, readOnly || inert);
      } else if (e.node.type === 'Text') {
        el.setAttribute('aria-live', String(e.node.accessibility?.live));
        el.textContent = str(e.node.props.text);
      }
      ordered.push(el);
    }
    for (const [k, el] of mirrorEls) {
      if (!seen.has(k)) {
        el.remove();
        mirrorEls.delete(k);
      }
    }
    // Move an element only when it is out of place: moving a focused element would blur it.
    ordered.forEach((el, i) => {
      if (mirrorRoot!.children[i] !== el) mirrorRoot!.insertBefore(el, mirrorRoot!.children[i] ?? null);
    });
  }

  /**
   * Move DOM focus to a control's mirror element without showing the focus ring, the way the DOM
   * renderer's controls take focus when clicked or when a Modal opens (so Escape reaches the
   * adapter's key listener on the mirror).
   */
  let quietFocus = false;
  function focusMirrorEl(id: string | null | undefined): void {
    if (!mirrorRoot || !id) return;
    for (const [k, found] of mirrorEls) {
      if (k.endsWith(`:${id}`) && typeof found.focus === 'function') {
        let el: HTMLElement = found;
        if (el.matches('div[role=radiogroup]')) {
          const b = el.querySelector<HTMLElement>('[aria-checked=true]') ?? el.querySelector<HTMLElement>('button');
          if (!b) return;
          el = b;
        }
        quietFocus = true;
        try {
          el.focus({ preventScroll: true });
        } finally {
          quietFocus = false;
        }
        return;
      }
    }
  }

  function syncChoiceGroup(group: HTMLElement, e: LayoutEntry, disabled: boolean): void {
    const options = choiceOptions(e.node);
    const sel = choiceSelected(e.node);
    while (group.children.length > options.length) group.lastElementChild?.remove();
    options.forEach((o, i) => {
      let b = group.children[i] as HTMLButtonElement | undefined;
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.addEventListener('click', () => {
          const le = current.byId.get(e.id);
          const opt = le ? choiceOptions(le.node)[i] : undefined;
          if (le && opt) runEffects(choiceSelect(le, opt.value));
        });
        group.appendChild(b);
      }
      b.textContent = o.label;
      b.setAttribute('data-a2ui-option', o.value);
      b.setAttribute('aria-checked', String(sel.includes(o.value)));
      b.disabled = disabled;
      const r = current.parts.get(`${e.id}#${i}`);
      if (r) {
        place(b, { x: r.x - e.rect.x, y: r.y - e.rect.y, w: r.w, h: r.h });
      }
    });
  }

  function mirrorActivate(id: string): void {
    const e = current.byId.get(id);
    if (e) runEffects(activate(current, e));
  }

  function focusMirror(): void {
    if (!mirrorRoot || !focus.focusedId) return;
    const active = typeof document !== 'undefined' ? document.activeElement : null;
    if (!active || !(mirrorRoot.contains(active) || active === canvas)) return;
    for (const [k, el] of mirrorEls) {
      if (k.endsWith(`:${focus.focusedId}`) && el !== active) {
        el.focus({ preventScroll: true });
        return;
      }
    }
  }

  // ---- layout and paint ------------------------------------------------------

  function relayout(): void {
    if (destroyed) return;
    const css = cssSize();
    syncBackingStore(css);
    const viewport = opts.rect ?? { x: 0, y: 0, w: css.w, h: css.h };
    current = layoutA2ui(core.root(), { theme, deviceClass: deviceClass, measure, viewport, modalOpen });
    hits = buildHitList(current, deviceClass, theme);
    if (focus.focusedId && !focusables(current).some((e) => e.id === focus.focusedId)) {
      focus = { ...focus, focusedId: null };
    }
    if (opts.exposeRects && typeof window !== 'undefined') {
      (window as RectsWindow).__a2uiCanvasRects = rectsToObject(current.rects);
    }
    updateMirror();
    repaint();
  }

  function repaint(): void {
    if (destroyed) return;
    paintA2ui(ctx!, current, {
      theme,
      deviceClass: deviceClass,
      dpr: dprOf(),
      measure,
      focusedId: focus.focusedId,
      ringVisible: focus.ringVisible,
      canvasSize: { w: canvas.width, h: canvas.height },
      clearRect: opts.rect,
    });
  }

  function runEffects(fx: Effect[]): void {
    let local = false;
    for (const f of fx) {
      if (f.kind === 'setData') core.setData(f.path, f.value);
      else if (f.kind === 'action') core.dispatchAction(f.id);
      else if (f.kind === 'openModal' || f.kind === 'closeModal') {
        modalOpen[f.id] = f.kind === 'openModal';
        local = true;
      }
    }
    if (local) {
      relayout();
      const first = focusables(current)[0];
      const opened = fx.some((f) => f.kind === 'openModal');
      const closed = fx.find((f) => f.kind === 'closeModal');
      if (first && opened) {
        focusMirrorEl(first.id);
        focus = { ...focus, focusedId: first.id };
      } else if (closed) {
        const trigger = current.order.find((e) => e.triggerOf === closed.id);
        focusMirrorEl(trigger?.id);
        focus = { ...focus, focusedId: trigger && focusables(current).some((e) => e.id === trigger.id) ? trigger.id : null };
      }
      repaint();
    }
  }

  // ---- pointer -----------------------------------------------------------------

  let press: HitEntry | null = null;
  let drag: { id: string; pointerId: number | undefined } | null = null;

  function local(ev: MouseEvent): { x: number; y: number } {
    const r = canvas.getBoundingClientRect();
    const css = lastCss;
    const sx = r.width > 0 ? css.w / r.width : 1;
    const sy = r.height > 0 ? css.h / r.height : 1;
    return { x: (ev.clientX - r.left) * sx, y: (ev.clientY - r.top) * sy };
  }

  function setSliderFromX(id: string, x: number): void {
    const e = current.byId.get(id);
    const track = current.parts.get(`${id}#track`);
    const path = e ? boundPath(e.node) : null;
    if (!e || !track || !path) return;
    const v = sliderValueAt(e, track, x);
    if (v !== num(e.node.props.value, NaN)) core.setData(path, v);
  }

  const onPointerDown = (ev: Event) => {
    const pe = ev as PointerEvent;
    const { x, y } = local(pe);
    const h = hitTest(hits, x, y);
    if (!h) return;
    ev.preventDefault();
    focus = { focusedId: focus.focusedId, ringVisible: false };
    if (h.kind === 'scrim' || h.kind === 'surface') {
      press = h.kind === 'scrim' ? h : null;
      repaint();
      return;
    }
    focus = { focusedId: h.id, ringVisible: false };
    const e = current.byId.get(h.id);
    if (e?.node.type === 'Slider' && h.kind === 'control') {
      drag = { id: h.id, pointerId: pe.pointerId };
      if (pe.pointerId !== undefined) {
        try {
          canvas.setPointerCapture?.(pe.pointerId);
        } catch {
          /* pointer capture is best effort */
        }
      }
      setSliderFromX(h.id, x);
      press = null;
    } else {
      press = h;
    }
    repaint();
  };

  const onPointerMove = (ev: Event) => {
    if (!drag) return;
    const pe = ev as PointerEvent;
    if (drag.pointerId !== undefined && pe.pointerId !== undefined && pe.pointerId !== drag.pointerId) return;
    ev.preventDefault();
    setSliderFromX(drag.id, local(pe).x);
  };

  const onPointerUp = (ev: Event) => {
    if (drag) {
      const id = drag.id;
      drag = null;
      ev.preventDefault();
      focusMirrorEl(id);
      return;
    }
    const p = press;
    press = null;
    if (!p) return;
    const { x, y } = local(ev as PointerEvent);
    const h = hitTest(hits, x, y);
    if (!h || h.id !== p.id || h.kind !== p.kind || h.optionIndex !== p.optionIndex) return;
    ev.preventDefault();
    if (h.kind === 'scrim') {
      if (modalIsLocal(current, h.id)) runEffects(dismissEffects(current, h.id));
      return;
    }
    const e = current.byId.get(h.id);
    if (!e) return;
    let fx: Effect[];
    if (h.kind === 'option' && h.optionIndex !== undefined) {
      const opt = choiceOptions(e.node)[h.optionIndex];
      fx = opt ? choiceSelect(e, opt.value) : [];
    } else {
      fx = activate(current, e);
    }
    runEffects(fx);
    if (!fx.some((f) => f.kind === 'openModal' || f.kind === 'closeModal')) focusMirrorEl(h.id);
  };

  const onPointerCancel = () => {
    press = null;
    drag = null;
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);

  // ---- keyboard ------------------------------------------------------------------

  function handleIntent(intent: Intent): IntentOutcome {
    const res = applyIntent(current, focus, intent);
    focus = res.state;
    runEffects(res.effects);
    if (res.outcome === 'cancel') opts.onCancel?.();
    focusMirror();
    repaint();
    return res.outcome;
  }

  const onKeyDown = (ev: Event) => {
    const ke = ev as KeyboardEvent;
    if (ke.defaultPrevented || ke.altKey || ke.ctrlKey || ke.metaKey) return;
    const intent = keyToIntent(ke.key, ke.shiftKey);
    if (!intent) return;
    const outcome = handleIntent(intent);
    if (outcome === 'handled' || (outcome === 'cancel' && opts.onCancel)) {
      ke.preventDefault();
      if (intent === 'select') spaceHandled = true;
    }
  };

  // Space activates a focused native control on keyup; when the adapter already handled the
  // keydown, stop that second activation (mirror checkbox, mirror button).
  let spaceHandled = false;
  const onKeyUp = (ev: Event) => {
    const ke = ev as KeyboardEvent;
    if ((ke.key === ' ' || ke.key === 'Spacebar') && spaceHandled) {
      spaceHandled = false;
      ke.preventDefault();
    }
  };

  const keyTarget: EventTarget | null = opts.keyTarget !== undefined ? opts.keyTarget : (mirrorRoot ?? canvas);
  if (keyTarget === canvas && canvas.tabIndex < 0) canvas.tabIndex = 0;
  keyTarget?.addEventListener('keydown', onKeyDown);
  keyTarget?.addEventListener('keyup', onKeyUp);

  // ---- resize, fonts, data ------------------------------------------------------------

  const unsubscribe = core.subscribe(() => relayout());
  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => relayout());
    ro.observe(canvas);
  }
  // Without a ResizeObserver, window resize stands in for it. With one, window resize only
  // re-lays out when the pixel ratio changed (browser zoom), so a plain resize is not done twice.
  let lastDpr = dprOf();
  const onResize = () => {
    const dpr = dprOf();
    if (ro && dpr === lastDpr) return;
    lastDpr = dpr;
    relayout();
  };
  const windowResize = typeof window !== 'undefined';
  if (windowResize) window.addEventListener('resize', onResize);
  const fonts = typeof document !== 'undefined' ? (document as Document & { fonts?: FontFaceSet }).fonts : undefined;
  fonts?.ready?.then(() => {
    if (destroyed) return;
    measure = createMeasureCache(baseMeasure);
    relayout();
  });

  function writeDevice(): void {
    core.setData('/device/class', deviceClass);
    if (opts.touch !== undefined) core.setData('/device/touch', opts.touch);
  }

  writeDevice();
  relayout();
  if (fonts?.load) {
    const want = [textStyle(theme, 'body').font, textStyle(theme, 'body', true).font, textStyle(theme, 'h1').font, textStyle(theme, 'caption', true).font];
    Promise.all(want.map((f) => fonts.load(f).catch(() => []))).then(() => {
      if (destroyed) return;
      measure = createMeasureCache(baseMeasure);
      relayout();
    });
  }

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribe();
      ro?.disconnect();
      if (windowResize) window.removeEventListener('resize', onResize);
      if (typeof window !== 'undefined' && opts.exposeRects) delete (window as RectsWindow).__a2uiCanvasRects;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      keyTarget?.removeEventListener('keydown', onKeyDown);
      keyTarget?.removeEventListener('keyup', onKeyUp);
      mirrorRoot?.remove();
      mirrorEls.clear();
      if (opts.rect) {
        ctx.setTransform(dprOf(), 0, 0, dprOf(), 0, 0);
        ctx.clearRect(opts.rect.x, opts.rect.y, opts.rect.w, opts.rect.h);
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    },
    layout: () => new Map(current.rects),
    layoutResult: () => current,
    handleIntent,
    focusedId: () => focus.focusedId,
    hitAt: (x, y) => hitTest(hits, x, y),
    refresh: relayout,
    openModal: (id) => runEffects([{ kind: 'openModal', id }]),
    closeModal: (id) => runEffects([{ kind: 'closeModal', id }]),
    setDeviceClass(dc) {
      deviceClass = dc;
      if (!opts.theme) theme = canvasThemeFor(dc);
      writeDevice();
      relayout();
    },
  };
}
