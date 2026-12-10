/**
 * Pure focus and intent handling for the A2UI canvas adapter.
 *
 * Mirrors engine/framework/focus.lua where it applies:
 * - Focusable components (Button, CheckBox, Slider, ChoicePicker) in reading order (tree order),
 *   only in the top layer: an open Modal traps focus like focus.lua's modal on the stack.
 * - Lists clamp (no wrap); a Modal wraps (focus.lua opens modals with wrap = true). This holds
 *   for next/prev and for up/down when no item lies further in that direction.
 * - up/down/left/right use a nearest-neighbour rule: left/right stay on the same line (items
 *   that overlap vertically, i.e. inside a Row) and clamp at its ends like a grid row;
 *   up/down go to the nearest item wholly above/below, preferring horizontal overlap.
 * - left/right on a Slider adjusts it by 5% of its range (snapped to `steps`); on a
 *   ChoicePicker it steps the selection (clamped, like focus.lua tabs).
 * - select/confirm activates: Button fires its action, CheckBox toggles, ChoicePicker cycles.
 * - cancel in a Modal (like Escape and a backdrop tap in the DOM renderer) fires its dismiss
 *   Button's action (`@metadata.extensions.rfd.dismiss`, else a Button whose action name is
 *   "close") and closes the Modal if it was opened by its trigger; activating that Button closes
 *   it the same way; with neither, the result is 'cancel' for the host to handle.
 * - With nothing focused, the first move focuses the first item (last for up/left/prev).
 * - Any intent shows the focus ring; the adapter hides it again on pointer input.
 */
import type { LayoutEntry, LayoutResult } from './layout';
import { INTERACTIVE_TYPES, actionName, boundPath, choiceOptions, choiceSelected, dismissIdOf, num, str } from './layout';
import type { Rect } from '../types';

export type Intent = 'up' | 'down' | 'left' | 'right' | 'next' | 'prev' | 'select' | 'confirm' | 'cancel';

export interface FocusState {
  focusedId: string | null;
  ringVisible: boolean;
}

export type Effect =
  | { kind: 'setData'; path: string; value: unknown }
  | { kind: 'action'; id: string }
  | { kind: 'openModal'; id: string }
  | { kind: 'closeModal'; id: string };

export type IntentOutcome = 'handled' | 'ignored' | 'cancel';

export interface IntentResult {
  state: FocusState;
  effects: Effect[];
  outcome: IntentOutcome;
}

export const INITIAL_FOCUS: FocusState = { focusedId: null, ringVisible: false };

/** Keyboard key to intent. Returns null for keys the adapter leaves alone. */
export function keyToIntent(key: string, shiftKey = false): Intent | null {
  switch (key) {
    case 'ArrowUp':
    case 'Up':
      return 'up';
    case 'ArrowDown':
    case 'Down':
      return 'down';
    case 'ArrowLeft':
    case 'Left':
      return 'left';
    case 'ArrowRight':
    case 'Right':
      return 'right';
    case 'Tab':
      return shiftKey ? 'prev' : 'next';
    case 'Enter':
      return 'confirm';
    case ' ':
    case 'Spacebar':
      return 'select';
    case 'Escape':
    case 'Esc':
      return 'cancel';
    default:
      return null;
  }
}

export function topLayer(layout: LayoutResult): number {
  let top = 0;
  for (const o of layout.overlays) top = Math.max(top, o.layer);
  return top;
}

/** Focusable entries of the top layer, in reading order. */
export function focusables(layout: LayoutResult): LayoutEntry[] {
  const top = topLayer(layout);
  return layout.order.filter((e) => e.layer === top && INTERACTIVE_TYPES.has(e.node.type) && !e.overlay);
}

function valuePath(e: LayoutEntry): string | null {
  return boundPath(e.node);
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

export function sliderRange(e: LayoutEntry): { min: number; max: number; steps: number } {
  const min = num(e.node.props.min, 0);
  const max = num(e.node.props.max, 100);
  const steps = num(e.node.props.steps, 0);
  return { min, max: max > min ? max : min, steps: steps >= 1 ? Math.floor(steps) : 0 };
}

export function snapSlider(e: LayoutEntry, v: number): number {
  const { min, max, steps } = sliderRange(e);
  let out = Math.min(max, Math.max(min, v));
  if (steps > 0 && max > min) {
    const step = (max - min) / steps;
    out = min + Math.round((out - min) / step) * step;
  }
  return round6(Math.min(max, Math.max(min, out)));
}

/** Slider value for a pointer at `x` over its track rect. */
export function sliderValueAt(e: LayoutEntry, track: Rect, x: number): number {
  const { min, max } = sliderRange(e);
  const t = track.w > 0 ? (x - track.x) / track.w : 0;
  return snapSlider(e, min + Math.min(1, Math.max(0, t)) * (max - min));
}

export function sliderStep(e: LayoutEntry, dir: -1 | 1): Effect[] {
  const path = valuePath(e);
  if (!path) return [];
  const { min, max } = sliderRange(e);
  const cur = num(e.node.props.value, min);
  const next = snapSlider(e, cur + dir * 0.05 * (max - min));
  return next === cur ? [] : [{ kind: 'setData', path, value: next }];
}

export function choiceSelect(e: LayoutEntry, value: string): Effect[] {
  const path = valuePath(e);
  if (!path) return [];
  const selected = choiceSelected(e.node);
  if (e.node.props.variant === 'multipleSelection') {
    const next = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value];
    return [{ kind: 'setData', path, value: next }];
  }
  if (selected.length === 1 && selected[0] === value) return [];
  const raw = e.node.props.value;
  return [{ kind: 'setData', path, value: typeof raw === 'string' ? value : [value] }];
}

export function choiceStep(e: LayoutEntry, delta: number, wrap: boolean): Effect[] {
  const opts = choiceOptions(e.node);
  const n = opts.length;
  if (n === 0) return [];
  const cur = opts.findIndex((o) => o.value === choiceSelected(e.node)[0]);
  let next: number;
  if (cur < 0) next = delta > 0 ? 0 : n - 1;
  else if (wrap) next = (((cur + delta) % n) + n) % n;
  else next = Math.min(n - 1, Math.max(0, cur + delta));
  if (next === cur) return [];
  return choiceSelect(e, opts[next].value);
}

/** The Modal whose trigger subtree holds `e`, if that Modal is closed. */
function triggerModal(layout: LayoutResult, e: LayoutEntry): string | null {
  let cur: LayoutEntry | undefined = e;
  while (cur) {
    if (cur.triggerOf) {
      const modal = layout.byId.get(cur.triggerOf);
      return modal && !modal.overlay ? cur.triggerOf : null;
    }
    cur = cur.parentId ? layout.byId.get(cur.parentId) : undefined;
  }
  return null;
}

/** The open Modal (overlay entry) whose content holds `e`, if any. */
function enclosingModal(layout: LayoutResult, e: LayoutEntry): LayoutEntry | null {
  let cur: LayoutEntry | undefined = e.parentId ? layout.byId.get(e.parentId) : undefined;
  while (cur) {
    if (cur.overlay) return cur;
    cur = cur.parentId ? layout.byId.get(cur.parentId) : undefined;
  }
  return null;
}

/**
 * The dismiss Button of an open Modal: the one `@metadata.extensions.rfd.dismiss` names (the DOM
 * renderer's convention), else the first Button in its layer whose action name is "close".
 */
export function dismissButton(layout: LayoutResult, modalId: string): LayoutEntry | null {
  const modal = layout.byId.get(modalId);
  if (!modal?.overlay) return null;
  const named = dismissIdOf(modal.node);
  if (named) {
    const b = layout.byId.get(named);
    return b && b.node.type === 'Button' ? b : null;
  }
  return (
    layout.order.find((x) => x.layer === modal.overlay!.layer && x.node.type === 'Button' && actionName(x.node) === 'close' && enclosingModal(layout, x)?.id === modalId) ??
    null
  );
}

/** Whether the adapter opens and closes this Modal itself (it has a trigger and no `open` prop). */
export function modalIsLocal(layout: LayoutResult, modalId: string): boolean {
  const modal = layout.byId.get(modalId);
  return !!modal && typeof modal.node.props.open !== 'boolean' && modalHasTrigger(layout, modalId);
}

/**
 * Dismissing an open Modal (cancel intent, scrim tap), as the DOM renderer does: fire its dismiss
 * Button's action, then close it if the adapter controls it.
 */
export function dismissEffects(layout: LayoutResult, modalId: string): Effect[] {
  const fx: Effect[] = [];
  const b = dismissButton(layout, modalId);
  if (b) fx.push({ kind: 'action', id: b.id });
  if (modalIsLocal(layout, modalId)) fx.push({ kind: 'closeModal', id: modalId });
  return fx;
}

/** What activating a component does (shared by tap and select/confirm). */
export function activate(layout: LayoutResult, e: LayoutEntry): Effect[] {
  const fx: Effect[] = [];
  switch (e.node.type) {
    case 'Button': {
      fx.push({ kind: 'action', id: e.id });
      const modal = enclosingModal(layout, e);
      if (modal && dismissButton(layout, modal.id)?.id === e.id && modalIsLocal(layout, modal.id)) {
        fx.push({ kind: 'closeModal', id: modal.id });
      }
      break;
    }
    case 'CheckBox': {
      const path = valuePath(e);
      if (path) fx.push({ kind: 'setData', path, value: !e.node.props.value });
      break;
    }
    case 'ChoicePicker':
      fx.push(...choiceStep(e, 1, true));
      break;
    default:
      break;
  }
  const m = triggerModal(layout, e);
  if (m) fx.push({ kind: 'openModal', id: m });
  return fx;
}

function overlapY(a: Rect, b: Rect): boolean {
  return Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
}

function overlapX(a: Rect, b: Rect): boolean {
  return Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1;
}

/** Nearest focusable from `cur` in direction `dir`, or null. Ties go to reading order. */
export function neighbour(list: LayoutEntry[], cur: LayoutEntry, dir: 'up' | 'down' | 'left' | 'right'): LayoutEntry | null {
  const a = cur.rect;
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  let best: LayoutEntry | null = null;
  let bestScore = Infinity;
  for (const e of list) {
    if (e === cur) continue;
    const b = e.rect;
    const bcx = b.x + b.w / 2;
    const bcy = b.y + b.h / 2;
    let score: number;
    if (dir === 'left' || dir === 'right') {
      if (!overlapY(a, b)) continue;
      const d = dir === 'left' ? acx - bcx : bcx - acx;
      if (d <= 0) continue;
      score = d;
    } else {
      if (overlapY(a, b)) continue;
      const d = dir === 'up' ? acy - bcy : bcy - acy;
      if (d <= 0) continue;
      const edge = dir === 'up' ? a.y - (b.y + b.h) : b.y - (a.y + a.h);
      const cross = overlapX(a, b) ? 0 : Math.abs(bcx - acx);
      score = Math.max(0, edge) + 2 * cross;
    }
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** Applies one intent. Pure: returns the next state and the effects for the adapter to run. */
export function applyIntent(layout: LayoutResult, state: FocusState, intent: Intent): IntentResult {
  const list = focusables(layout);
  const inModal = topLayer(layout) > 0;
  const cur = state.focusedId ? list.find((e) => e.id === state.focusedId) ?? null : null;
  const shown: FocusState = { focusedId: cur ? cur.id : null, ringVisible: true };
  const focus = (e: LayoutEntry | null): IntentResult =>
    e
      ? { state: { focusedId: e.id, ringVisible: true }, effects: [], outcome: 'handled' }
      : { state: shown, effects: [], outcome: 'ignored' };
  const done = (effects: Effect[]): IntentResult => ({ state: shown, effects, outcome: 'handled' });

  if (intent === 'cancel') {
    if (inModal) {
      const top = topLayer(layout);
      const ov = layout.overlays.find((o) => o.layer === top);
      const fx = ov ? dismissEffects(layout, ov.id) : [];
      if (fx.length) return done(fx);
    }
    return { state: shown, effects: [], outcome: 'cancel' };
  }

  if (list.length === 0) return { state: shown, effects: [], outcome: 'ignored' };

  if (!cur) {
    if (intent === 'select' || intent === 'confirm') return { state: shown, effects: [], outcome: 'ignored' };
    const back = intent === 'up' || intent === 'left' || intent === 'prev';
    return focus(back ? list[list.length - 1] : list[0]);
  }

  switch (intent) {
    case 'select':
    case 'confirm':
      return done(activate(layout, cur));
    case 'next':
    case 'prev': {
      const i = list.indexOf(cur);
      const d = intent === 'next' ? 1 : -1;
      let j = i + d;
      if (j < 0 || j >= list.length) {
        if (!inModal) return { state: shown, effects: [], outcome: 'ignored' };
        j = (j + list.length) % list.length;
      }
      return focus(list[j]);
    }
    case 'left':
    case 'right': {
      const d = intent === 'left' ? -1 : 1;
      if (cur.node.type === 'Slider' && valuePath(cur)) return done(sliderStep(cur, d));
      if (cur.node.type === 'ChoicePicker' && valuePath(cur)) return done(choiceStep(cur, d, false));
      return focus(neighbour(list, cur, intent));
    }
    case 'up':
    case 'down': {
      const n = neighbour(list, cur, intent);
      if (n) return focus(n);
      if (inModal) return focus(intent === 'down' ? list[0] : list[list.length - 1]);
      return { state: shown, effects: [], outcome: 'ignored' };
    }
    default:
      return { state: shown, effects: [], outcome: 'ignored' };
  }
}

function modalHasTrigger(layout: LayoutResult, modalId: string): boolean {
  for (const e of layout.order) if (e.triggerOf === modalId) return true;
  return false;
}

/** Label used for the accessibility mirror and for read-back. */
export function a11yLabel(e: LayoutEntry): string {
  const n = e.node;
  const own = n.accessibility?.label;
  if (own) return own;
  if (n.type === 'Button') {
    const child = n.children[0];
    if (child && child.type === 'Text') return str(child.props.text).replace(/[#*]/g, '').trim();
    return str(n.props.text ?? n.props.label);
  }
  return str(n.props.label);
}
