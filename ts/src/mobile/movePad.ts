// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Mobile kit: the touch move pad and action buttons. Ported from the author's own engine-kit move pad (MIT, same
// author; see docs/MOBILE_KIT_PROVENANCE.md): a thumb joystick with a dead zone and travel, drawn as a ring and a
// knob, that drives the SAME movement keys the keyboard holds, plus big buttons that press existing key actions
// (tap = one press; an optional long-press = another key). Nothing touches the page until createMovePad() /
// createActionButtons() is called. A game needs no new input code: its keydown / keyup listeners keep working.

import { stickToKeys, stickVector, classifyPress, FEEL, STICK_MAX } from './touch';

export const MOVE_PAD_DATA = {
  words: { base: 'Move', baseLabel: 'Move: drag your thumb' },
  numbers: { stickDead: 0.18, knobTravel: 28 },
};

type Key = string;

/** Fire a key on the target the game listens to (window by default). */
export function pressKey(target: EventTarget, key: Key, type: 'keydown' | 'keyup'): void {
  const code = key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key;
  const ev = new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true });
  target.dispatchEvent(ev);
}

/** Hold exactly the keys in `next`, releasing the ones no longer held. Returns the new held set. */
export function syncHeld(target: EventTarget, held: Set<Key>, next: Key[]): Set<Key> {
  const want = new Set(next);
  for (const k of held) if (!want.has(k)) pressKey(target, k, 'keyup');
  for (const k of want) if (!held.has(k)) pressKey(target, k, 'keydown');
  return want;
}

export interface MovePadOptions {
  doc?: Document;
  /** where key events go (default window) */
  keyTarget?: EventTarget;
  /** called with the analog vector each change, for games that read a vector instead of keys */
  onVector?: (dx: number, dy: number) => void;
  /** set false to only report vectors (no key events) */
  emitKeys?: boolean;
  parent?: HTMLElement;
  label?: string;
}

export interface MovePadHandle {
  el: HTMLElement;
  release: () => void;
  destroy: () => void;
  held: () => string[];
}

export function createMovePad(opts: MovePadOptions = {}): MovePadHandle {
  const doc = opts.doc ?? document;
  const target = opts.keyTarget ?? doc.defaultView ?? window;
  const emitKeys = opts.emitKeys !== false;
  const base = doc.createElement('div');
  base.className = 'mk-pad';
  base.setAttribute('role', 'application');
  base.setAttribute('aria-label', opts.label ?? MOVE_PAD_DATA.words.baseLabel);
  const knob = doc.createElement('i');
  knob.className = 'mk-pad-knob';
  const word = doc.createElement('b');
  word.className = 'mk-pad-word';
  word.textContent = MOVE_PAD_DATA.words.base;
  base.append(knob, word);
  (opts.parent ?? doc.body).appendChild(base);

  const win = doc.defaultView;
  let held = new Set<Key>();
  let pid: number | null = null;
  let ox = 0;
  let oy = 0;
  const travel = MOVE_PAD_DATA.numbers.knobTravel;

  const setVec = (dx: number, dy: number) => {
    knob.style.transform = `translate(${Math.round(dx * travel)}px,${Math.round(dy * travel)}px)`;
    opts.onVector?.(dx, dy);
    if (emitKeys) held = syncHeld(target, held, stickToKeys(dx, dy, MOVE_PAD_DATA.numbers.stickDead));
  };
  const unhook = () => {
    win?.removeEventListener('pointermove', onMove);
    win?.removeEventListener('pointerup', onUp);
    win?.removeEventListener('pointercancel', onUp);
  };
  const release = () => {
    unhook();
    pid = null;
    base.classList.remove('held');
    setVec(0, 0);
  };
  const onDown = (e: PointerEvent) => {
    if (pid !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return; // only the primary button starts the stick
    pid = e.pointerId;
    const r = base.getBoundingClientRect();
    ox = r.left + r.width / 2;
    oy = r.top + r.height / 2;
    base.classList.add('held');
    try { base.setPointerCapture(e.pointerId); } catch {
      // capture not available: follow the finger on the window so a lift outside the pad still releases the keys
      win?.addEventListener('pointermove', onMove);
      win?.addEventListener('pointerup', onUp);
      win?.addEventListener('pointercancel', onUp);
    }
    e.preventDefault();
    const v = stickVector(ox, oy, e.clientX, e.clientY, STICK_MAX);
    setVec(v.dx, v.dy);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    const v = stickVector(ox, oy, e.clientX, e.clientY, STICK_MAX);
    setVec(v.dx, v.dy);
  };
  const onUp = (e: PointerEvent) => { if (e.pointerId === pid) release(); };
  base.addEventListener('pointerdown', onDown);
  base.addEventListener('pointermove', onMove);
  base.addEventListener('pointerup', onUp);
  base.addEventListener('pointercancel', onUp);
  const onBlur = () => release();
  win?.addEventListener('blur', onBlur);
  return {
    el: base,
    release,
    held: () => [...held],
    destroy() {
      release();
      win?.removeEventListener('blur', onBlur);
      base.remove();
    },
  };
}

export interface ActionDef {
  id: string;
  label: string;
  /** key pressed on tap (keydown + keyup) */
  key: Key;
  /** optional key pressed on long-press instead */
  longKey?: Key;
  /** or call this instead of pressing a key */
  onTap?: () => void;
  onLongPress?: () => void;
}

export function createActionButtons(defs: ActionDef[], opts: { doc?: Document; keyTarget?: EventTarget; parent?: HTMLElement; now?: () => number } = {}) {
  const doc = opts.doc ?? document;
  const target = opts.keyTarget ?? doc.defaultView ?? window;
  const now = opts.now ?? (() => performance.now());
  const wrap = doc.createElement('div');
  wrap.className = 'mk-actions';
  const tap = (k: Key) => { pressKey(target, k, 'keydown'); pressKey(target, k, 'keyup'); };
  for (const d of defs) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'mk-action';
    b.dataset.action = d.id;
    b.textContent = d.label;
    b.setAttribute('aria-label', d.label);
    let t0 = 0, x0 = 0, y0 = 0;
    b.addEventListener('pointerdown', (e) => { t0 = now(); x0 = e.clientX; y0 = e.clientY; e.preventDefault(); });
    b.addEventListener('pointerup', (e) => {
      const kind = classifyPress(now() - t0, Math.hypot(e.clientX - x0, e.clientY - y0), FEEL);
      if (kind === 'longpress' && (d.longKey || d.onLongPress)) { d.onLongPress ? d.onLongPress() : tap(d.longKey!); }
      else if (kind !== 'none' || !(d.longKey || d.onLongPress)) { d.onTap ? d.onTap() : tap(d.key); }
    });
    // keyboard / assistive activation (no pointer)
    b.addEventListener('click', (e) => { if ((e as MouseEvent).detail === 0) { d.onTap ? d.onTap() : tap(d.key); } });
    wrap.appendChild(b);
  }
  (opts.parent ?? doc.body).appendChild(wrap);
  return { el: wrap, destroy: () => wrap.remove() };
}
