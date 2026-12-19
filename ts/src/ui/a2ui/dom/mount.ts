/**
 * The A2UI DOM renderer (plan §8.8, the reference renderer for parity): draws the resolved
 * A2uiNode tree from an A2uiCoreLike with plain DOM elements, keeps one element per node id
 * across updates (so focus and slider drags survive), and styles everything from tokens.ts.
 * Every component element carries data-a2ui-id="<id>".
 */
import { A2UI_TOKENS, tokenCssVars, type A2uiTokens } from '../tokens';
import type { A2uiCoreLike, A2uiNode, DeviceClass } from '../types';
import { A2UI_DOM_CSS } from './styles';

export interface MountOptions {
  deviceClass?: DeviceClass;
  /** Written to /device/touch when given (plan §9). */
  touch?: boolean;
  /** Token overrides for a game, merged over the device class's tokens. */
  tokens?: Partial<A2uiTokens>;
}

export interface A2uiDomHandle {
  /** The renderer's root element, inside the container. */
  readonly element: HTMLElement;
  /** The element drawn for a node id, or null. */
  find(id: string): HTMLElement | null;
  openModal(id: string): void;
  closeModal(id: string): void;
  setDeviceClass(deviceClass: DeviceClass): void;
  destroy(): void;
}

interface Entry {
  type: string;
  el: HTMLElement;
  /** Where children go; null when the type places them itself. */
  slot: HTMLElement | null;
  /** The element that takes aria-label, when not `el`. */
  a11y?: HTMLElement;
  update(node: A2uiNode): void;
  place?(kids: Map<string, HTMLElement>, node: A2uiNode): void;
}

const STYLE_ID = 'a2ui-dom-styles';
/** Counts mounts so element ids and radio group names stay unique when one surface is mounted twice on a page. */
let mountSeq = 0;
const FOCUSABLE = 'button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])';

function h<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (cls) el.className = cls;
  return el;
}

function str(v: unknown): string {
  return v === undefined || v === null ? '' : String(v);
}

function setAttr(el: Element, name: string, value: string | null | undefined): void {
  if (value === null || value === undefined || value === '') el.removeAttribute(name);
  else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

function flag(el: Element, name: string, on: boolean): void {
  if (on) el.setAttribute(name, '');
  else el.removeAttribute(name);
}

function syncChildren(parent: HTMLElement, kids: HTMLElement[]): void {
  kids.forEach((k, i) => {
    if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] ?? null);
  });
  while (parent.children.length > kids.length) parent.lastElementChild!.remove();
}

function rfd(node: A2uiNode): Record<string, unknown> {
  return ((node.metadata?.rfd as Record<string, unknown>) ?? {});
}

export function mount(container: HTMLElement, core: A2uiCoreLike, opts: MountOptions = {}): A2uiDomHandle {
  const doc = container.ownerDocument;
  if (!doc.getElementById(STYLE_ID)) {
    const style = h(doc, 'style');
    style.id = STYLE_ID;
    style.textContent = A2UI_DOM_CSS;
    doc.head.appendChild(style);
  }
  let deviceClass: DeviceClass = opts.deviceClass ?? 'mk-desktop';
  const scope = `a2ui${++mountSeq}-${core.surfaceId}`;
  const rootEl = h(doc, 'div', 'a2ui-root');
  rootEl.dataset.a2uiSurface = core.surfaceId;
  container.appendChild(rootEl);

  const entries = new Map<string, Entry>();
  const openModals = new Set<string>();
  const dismissOf = new Map<string, string>();
  const modalStack: string[] = [];

  function applyDevice(): void {
    rootEl.classList.remove('a2ui-mk-phone', 'a2ui-mk-tablet', 'a2ui-mk-desktop');
    rootEl.classList.add(`a2ui-${deviceClass}`);
    const tokens = { ...A2UI_TOKENS[deviceClass], ...opts.tokens } as A2uiTokens;
    for (const [k, v] of Object.entries(tokenCssVars(tokens))) rootEl.style.setProperty(k, v);
    core.setData('/device/class', deviceClass);
    if (opts.touch !== undefined) core.setData('/device/touch', opts.touch);
  }

  function writeBack(node: A2uiNode, prop: string, value: unknown): void {
    const path = node.bindings?.[prop];
    if (path) core.setData(path, value);
  }

  function setModal(id: string, open: boolean): void {
    const e = entries.get(id);
    if (!e || e.type !== 'Modal') return;
    const layer = e.el.querySelector<HTMLElement>(':scope > .a2ui-modal-layer');
    if (!layer || open === openModals.has(id)) return;
    if (open) {
      openModals.add(id);
      modalStack.push(id);
      layer.hidden = false;
      layer.querySelector<HTMLElement>(FOCUSABLE)?.focus();
      const panel = layer.querySelector<HTMLElement>(':scope > [role=dialog]');
      if (panel && !panel.contains(doc.activeElement)) panel.focus();
    } else {
      openModals.delete(id);
      modalStack.splice(modalStack.indexOf(id), 1);
      const hadFocus = layer.contains(doc.activeElement);
      layer.hidden = true;
      if (hadFocus) e.el.querySelector<HTMLElement>(':scope > .a2ui-modal-trigger ' + FOCUSABLE)?.focus();
    }
    syncKeyListener();
  }

  function create(node: A2uiNode): Entry {
    const id = node.id;
    switch (node.type) {
      case 'Text': {
        const el = h(doc, 'span', 'a2ui-text');
        return {
          type: node.type, el, slot: null,
          update(n) {
            const text = str(n.props.text);
            const m = /^(#{1,6})\s+([\s\S]*)$/.exec(text);
            setAttr(el, 'role', m ? 'heading' : null);
            setAttr(el, 'aria-level', m ? String(m[1].length) : null);
            setAttr(el, 'data-variant', str(n.props.variant) || 'body');
            const shown = m ? m[2] : text;
            if (el.textContent !== shown) el.textContent = shown;
          },
        };
      }
      case 'Row':
      case 'Column': {
        const el = h(doc, 'div', node.type === 'Row' ? 'a2ui-row' : 'a2ui-column');
        return {
          type: node.type, el, slot: el,
          update(n) {
            setAttr(el, 'data-justify', str(n.props.justify) || 'start');
            setAttr(el, 'data-align', str(n.props.align) || 'stretch');
            flag(el, 'data-wrap-phone', n.type === 'Row' && !!rfd(n).wrapOnPhone);
          },
        };
      }
      case 'Card': {
        const el = h(doc, 'div', 'a2ui-card');
        return { type: node.type, el, slot: el, update() {} };
      }
      case 'Panel': {
        const el = h(doc, 'section', 'a2ui-panel');
        const title = h(doc, 'h2', 'a2ui-panel-title');
        title.id = `${scope}-${id}-title`;
        const body = h(doc, 'div', 'a2ui-panel-body');
        el.append(title, body);
        return {
          type: node.type, el, slot: body,
          update(n) {
            const t = str(n.props.title);
            if (title.textContent !== t) title.textContent = t;
            setAttr(el, 'aria-labelledby', t ? title.id : null);
            setAttr(el, 'data-padding', str(n.props.padding) || 'md');
          },
        };
      }
      case 'Divider': {
        const el = h(doc, 'div', 'a2ui-divider');
        el.setAttribute('role', 'separator');
        return {
          type: node.type, el, slot: null,
          update(n) {
            const axis = str(n.props.axis) || 'horizontal';
            setAttr(el, 'data-axis', axis);
            setAttr(el, 'aria-orientation', axis);
          },
        };
      }
      case 'Button': {
        const el = h(doc, 'button', 'a2ui-button');
        el.type = 'button';
        el.addEventListener('click', () => {
          core.dispatchAction(id);
          const modal = dismissOf.get(id);
          if (modal) setModal(modal, false);
        });
        return { type: node.type, el, slot: el, update(n) { setAttr(el, 'data-variant', str(n.props.variant) || 'default'); } };
      }
      case 'CheckBox': {
        const el = h(doc, 'label', 'a2ui-checkbox');
        const input = h(doc, 'input');
        input.type = 'checkbox';
        const label = h(doc, 'span', 'a2ui-checkbox-label');
        el.append(input, label);
        let current = node;
        input.addEventListener('change', () => writeBack(current, 'value', input.checked));
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            input.click();
          }
        });
        return {
          type: node.type, el, slot: null, a11y: input,
          update(n) {
            current = n;
            input.checked = !!n.props.value;
            const t = str(n.props.label);
            if (label.textContent !== t) label.textContent = t;
          },
        };
      }
      case 'Slider': {
        const el = h(doc, 'label', 'a2ui-slider');
        const head = h(doc, 'span', 'a2ui-slider-head');
        const label = h(doc, 'span', 'a2ui-slider-label');
        const out = h(doc, 'span', 'a2ui-slider-value');
        const input = h(doc, 'input');
        input.type = 'range';
        head.append(label, out);
        el.append(head, input);
        let current = node;
        input.addEventListener('input', () => writeBack(current, 'value', Number(input.value)));
        return {
          type: node.type, el, slot: null, a11y: input,
          update(n) {
            current = n;
            const min = Number(n.props.min ?? 0);
            const max = Number(n.props.max ?? 100);
            const steps = Number(n.props.steps);
            input.min = String(min);
            input.max = String(max);
            input.step = steps > 0 ? String((max - min) / steps) : 'any';
            const v = String(Number(n.props.value ?? min));
            if (input.value !== v) input.value = v;
            label.textContent = str(n.props.label);
            out.textContent = v;
            head.hidden = label.textContent === '';
          },
        };
      }
      case 'ChoicePicker': {
        const el = h(doc, 'div', 'a2ui-choice');
        el.setAttribute('role', 'group');
        const label = h(doc, 'span', 'a2ui-choice-label');
        label.id = `${scope}-${id}-label`;
        const list = h(doc, 'div', 'a2ui-choice-options');
        el.append(label, list);
        el.setAttribute('aria-labelledby', label.id);
        let current = node;
        let shape = '';
        const selected = () => [...list.querySelectorAll<HTMLInputElement>('input')].filter((i) => i.checked).map((i) => i.value);
        return {
          type: node.type, el, slot: null,
          update(n) {
            current = n;
            const multi = n.props.variant === 'multipleSelection';
            const options = (n.props.options as { label: unknown; value: string }[] | undefined) ?? [];
            const nextShape = JSON.stringify([multi, options]);
            if (nextShape !== shape) {
              shape = nextShape;
              list.replaceChildren(...options.map((o) => {
                const opt = h(doc, 'label', 'a2ui-choice-option');
                const input = h(doc, 'input');
                input.type = multi ? 'checkbox' : 'radio';
                input.name = `${scope}-${id}`;
                input.value = o.value;
                input.addEventListener('change', () => writeBack(current, 'value', selected()));
                const text = h(doc, 'span');
                text.textContent = str(o.label);
                opt.append(input, text);
                return opt;
              }));
            }
            const value = new Set((n.props.value as string[] | undefined) ?? []);
            list.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
              i.checked = value.has(i.value);
              flag(i.parentElement!, 'data-checked', i.checked);
            });
            label.textContent = str(n.props.label);
            setAttr(el, 'data-display', str(n.props.displayStyle) || 'checkbox');
          },
        };
      }
      case 'Modal': {
        const el = h(doc, 'div', 'a2ui-modal');
        const trigger = h(doc, 'div', 'a2ui-modal-trigger');
        const layer = h(doc, 'div', 'a2ui-modal-layer');
        layer.hidden = true;
        const panel = h(doc, 'div');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.tabIndex = -1;
        layer.appendChild(panel);
        el.append(trigger, layer);
        trigger.addEventListener('click', () => setModal(id, true));
        layer.addEventListener('click', (ev) => {
          if (ev.target === layer) closeTop();
        });
        return {
          type: node.type, el, slot: null, a11y: panel,
          update(n) {
            const sheet = deviceClass === 'mk-phone';
            panel.className = `a2ui-modal-panel ${sheet ? 'a2ui-sheet' : 'a2ui-dialog'}`;
            flag(layer, 'data-sheet', sheet);
            for (const [b, m] of dismissOf) if (m === id) dismissOf.delete(b);
            const dismiss = str(rfd(n).dismiss);
            if (dismiss) dismissOf.set(dismiss, id);
          },
          place(kids, n) {
            syncChildren(trigger, [kids.get(str(n.props.trigger))].filter(Boolean) as HTMLElement[]);
            syncChildren(panel, [kids.get(str(n.props.content))].filter(Boolean) as HTMLElement[]);
          },
        };
      }
      case 'StatBar': {
        const el = h(doc, 'div', 'a2ui-statbar');
        el.setAttribute('role', 'progressbar');
        const label = h(doc, 'span', 'a2ui-statbar-label');
        const value = h(doc, 'span', 'a2ui-statbar-value');
        const track = h(doc, 'div', 'a2ui-statbar-track');
        const fill = h(doc, 'div', 'a2ui-statbar-fill');
        track.appendChild(fill);
        el.append(label, value, track);
        return {
          type: node.type, el, slot: null,
          update(n) {
            const max = Number(n.props.max ?? 100) || 100;
            const v = Number(n.props.value ?? 0);
            label.textContent = str(n.props.label);
            value.textContent = n.props.max === undefined || n.props.max === null ? String(v) : `${v}/${max}`;
            value.hidden = n.props.showValue === false;
            fill.style.width = `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
            setAttr(el, 'data-tone', str(n.props.tone) || 'accent');
            setAttr(el, 'aria-valuemin', '0');
            setAttr(el, 'aria-valuemax', String(max));
            setAttr(el, 'aria-valuenow', String(v));
            setAttr(el, 'aria-label', str(n.props.label));
          },
        };
      }
      case 'Badge': {
        const el = h(doc, 'span', 'a2ui-badge');
        return {
          type: node.type, el, slot: null,
          update(n) {
            el.textContent = str(n.props.label);
            setAttr(el, 'data-variant', str(n.props.variant) || 'muted');
          },
        };
      }
      case 'GameView': {
        const el = h(doc, 'div', 'a2ui-gameview');
        return {
          type: node.type, el, slot: null,
          update(n) {
            setAttr(el, 'data-view-id', str(n.props.viewId));
            const aspect = Number(n.props.aspect);
            el.style.aspectRatio = aspect > 0 ? String(aspect) : '';
            const min = (n.props.minSize as { width?: number; height?: number } | undefined) ?? {};
            el.style.minWidth = min.width ? `${min.width}px` : '';
            el.style.minHeight = min.height ? `${min.height}px` : '';
          },
        };
      }
      default: {
        const el = h(doc, 'div', 'a2ui-unknown');
        return {
          type: node.type, el, slot: el,
          update(n) { el.dataset.a2uiType = n.type; },
        };
      }
    }
  }

  function envelope(e: Entry, node: A2uiNode): void {
    setAttr(e.el, 'data-a2ui-id', node.id);
    const weight = Number(node.props.weight);
    const size = Number(rfd(node).size);
    e.el.style.flex = size > 0 ? `0 0 ${size * 100}%` : weight > 0 ? `${weight} 1 0%` : '';
    const a = node.accessibility ?? {};
    const target = e.a11y ?? e.el;
    if (a.label !== undefined) setAttr(target, 'aria-label', a.label);
    setAttr(target, 'aria-description', a.description);
    setAttr(e.el, 'aria-live', a.live && a.live !== 'off' ? a.live : null);
    setAttr(e.el, 'aria-hidden', a.hidden ? 'true' : null);
  }

  function render(node: A2uiNode, seen: Set<string>): HTMLElement {
    seen.add(node.id);
    let e = entries.get(node.id);
    if (!e || e.type !== node.type) {
      e?.el.remove();
      e = create(node);
      entries.set(node.id, e);
    }
    e.update(node);
    envelope(e, node);
    const kids = new Map<string, HTMLElement>();
    for (const c of node.children) kids.set(c.id, render(c, seen));
    if (e.place) e.place(kids, node);
    else if (e.slot) syncChildren(e.slot, [...kids.values()]);
    return e.el;
  }

  function draw(): void {
    const root = core.root();
    const seen = new Set<string>();
    syncChildren(rootEl, root ? [render(root, seen)] : []);
    for (const [id, e] of [...entries]) {
      if (!seen.has(id)) {
        entries.delete(id);
        openModals.delete(id);
        if (modalStack.includes(id)) modalStack.splice(modalStack.indexOf(id), 1);
        if (e.type === 'Modal') for (const [b, m] of [...dismissOf]) if (m === id) dismissOf.delete(b);
      }
    }
    syncKeyListener();
  }

  function closeTop(): void {
    const id = modalStack[modalStack.length - 1];
    if (!id) return;
    const dismiss = [...dismissOf].find(([, m]) => m === id)?.[0];
    if (dismiss) core.dispatchAction(dismiss);
    setModal(id, false);
  }

  /**
   * Keys reach the open modal through a document listener, so Escape and the Tab trap still work
   * when focus has fallen to the body. Keys aimed at other parts of the page are left alone.
   */
  function onKey(ev: KeyboardEvent): void {
    const top = modalStack[modalStack.length - 1];
    if (!top) return;
    const target = ev.target as Node | null;
    if (target !== doc.body && target !== doc.documentElement && !(target && rootEl.contains(target))) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeTop();
      return;
    }
    if (ev.key === 'Tab') {
      const panel = entries.get(top)?.el.querySelector<HTMLElement>(':scope > .a2ui-modal-layer > [role=dialog]');
      const items = panel ? [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => !x.hasAttribute('disabled')) : [];
      if (!items.length) {
        ev.preventDefault();
        panel?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!panel!.contains(doc.activeElement) || doc.activeElement === panel) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      } else if (ev.shiftKey && doc.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && doc.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  }

  let listening = false;
  function syncKeyListener(): void {
    const want = modalStack.length > 0;
    if (want === listening) return;
    listening = want;
    if (want) doc.addEventListener('keydown', onKey);
    else doc.removeEventListener('keydown', onKey);
  }

  const unsubscribe = core.subscribe(draw);
  applyDevice();
  draw();

  return {
    element: rootEl,
    find: (id) => entries.get(id)?.el ?? null,
    openModal: (id) => setModal(id, true),
    closeModal: (id) => setModal(id, false),
    setDeviceClass(dc) {
      deviceClass = dc;
      applyDevice();
      draw();
    },
    destroy() {
      unsubscribe();
      modalStack.length = 0;
      openModals.clear();
      syncKeyListener();
      rootEl.remove();
      entries.clear();
      dismissOf.clear();
    },
  };
}
