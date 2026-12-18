// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Input layer: games declare actions; keyboard, gamepad and the kit's touch controls all feed them.
// Touch controls (move pad, action buttons) already dispatch synthetic key events, so they reach games through the
// keyboard path here and through any key listener a game already has: that is the backward-compatible route.

export type ActionPhase = 'down' | 'up';
export interface InputAction {
  id: string;
  /** KeyboardEvent.key values (case-insensitive for letters) */
  keys?: string[];
  /** standard-mapping gamepad button indices (0 = A/cross, 9 = start) */
  pad?: number[];
  /** how this action appears on touch: a kit action button, or nothing (the game handles taps itself) */
  touch?: 'button' | 'none';
  label?: string;
  hold?: boolean;
}

export const MOVE_KEYS: Record<string, [number, number]> = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
export const PAD_DEAD = 0.25;

/** the move vector from the set of held movement keys, normalised to length <= 1 */
export function vectorFromKeys(held: Iterable<string>): [number, number] {
  let x = 0, y = 0;
  for (const k of held) { const v = MOVE_KEYS[k.toLowerCase()]; if (v) { x += v[0]; y += v[1]; } }
  x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y));
  const m = Math.hypot(x, y);
  return m > 1 ? [x / m, y / m] : [x, y];
}

/** a gamepad left stick with a radial dead zone, rescaled so just past the dead zone is ~0 */
export function vectorFromStick(ax: number, ay: number, dead = PAD_DEAD): [number, number] {
  const m = Math.hypot(ax, ay);
  if (m < dead) return [0, 0];
  const s = Math.min(1, (m - dead) / (1 - dead)) / m;
  return [ax * s, ay * s];
}

/** which action a key belongs to, if any */
export function actionForKey(actions: InputAction[], key: string): InputAction | undefined {
  const k = key.length === 1 ? key.toLowerCase() : key;
  return actions.find((a) => a.keys?.some((x) => (x.length === 1 ? x.toLowerCase() : x) === k));
}

export interface InputOptions {
  win?: Window;
  actions: InputAction[];
  onAction?: (id: string, phase: ActionPhase, source: 'key' | 'pad') => void;
  onVector?: (x: number, y: number) => void;
}
export interface InputHandle {
  held: (id: string) => boolean;
  vector: () => [number, number];
  destroy: () => void;
}

export function createInput(o: InputOptions): InputHandle {
  const win = o.win ?? window;
  const doc = win.document;
  const keyDown = new Set<string>();
  const padDown = new Set<string>();
  const keysHeld = new Set<string>();
  let padVec: [number, number] = [0, 0];
  let lastVec: [number, number] = [0, 0];
  const padPrev = new Map<string, boolean>();
  let raf = 0;
  let blurred = false;

  const isHeld = (id: string) => keyDown.has(id) || padDown.has(id);
  const vec = (): [number, number] => {
    const k = vectorFromKeys(keysHeld);
    return k[0] || k[1] ? k : padVec;
  };
  const emitVec = () => {
    const v = vec();
    if (v[0] !== lastVec[0] || v[1] !== lastVec[1]) { lastVec = v; o.onVector?.(v[0], v[1]); }
  };
  const set = (id: string, on: boolean, src: 'key' | 'pad') => {
    const was = isHeld(id);
    const bucket = src === 'key' ? keyDown : padDown;
    if (on) bucket.add(id); else bucket.delete(id);
    const now = isHeld(id);
    if (now !== was) o.onAction?.(id, now ? 'down' : 'up', src);
  };
  const stopRaf = () => {
    if (raf) { win.cancelAnimationFrame(raf); raf = 0; }
  };
  const releasePad = () => {
    padVec = [0, 0];
    emitVec();
    padPrev.clear();
    for (const id of [...padDown]) set(id, false, 'pad');
  };
  const releaseAll = () => {
    stopRaf();
    keysHeld.clear();
    padVec = [0, 0];
    emitVec();
    for (const id of [...keyDown]) set(id, false, 'key');
    for (const id of [...padDown]) set(id, false, 'pad');
    padPrev.clear();
  };
  const hasConnectedPad = () => {
    const pads = win.navigator?.getGamepads?.() ?? [];
    return [...pads].some((p) => p && p.connected);
  };
  const onKey = (e: KeyboardEvent) => {
    const on = e.type === 'keydown';
    const k = e.key.toLowerCase();
    if (MOVE_KEYS[k]) { if (on) keysHeld.add(k); else keysHeld.delete(k); emitVec(); }
    const a = actionForKey(o.actions, e.key);
    if (a) set(a.id, on, 'key');
  };
  const poll = () => {
    raf = 0;
    if (blurred || doc?.hidden) { releasePad(); return; }
    const pads = win.navigator?.getGamepads?.() ?? [];
    const gp = [...pads].find((p) => p && p.connected);
    if (!gp) { releasePad(); return; }
    padVec = vectorFromStick(gp.axes[0] ?? 0, gp.axes[1] ?? 0);
    emitVec();
    for (const a of o.actions) {
      if (!a.pad?.length) continue;
      const p = a.pad.some((i) => !!gp.buttons[i]?.pressed);
      if (p !== (padPrev.get(a.id) ?? false)) { padPrev.set(a.id, p); set(a.id, p, 'pad'); }
    }
    raf = win.requestAnimationFrame(poll);
  };
  const onPad = () => { if (!raf && !blurred && !doc?.hidden) raf = win.requestAnimationFrame(poll); };
  const onPadDisconnect = () => {
    if (!hasConnectedPad()) { stopRaf(); releasePad(); }
  };
  const onBlur = () => { blurred = true; releaseAll(); };
  const onFocus = () => { blurred = false; if (hasConnectedPad()) onPad(); };
  const onVis = () => {
    if (doc?.hidden) releaseAll();
    else if (!blurred && hasConnectedPad()) onPad();
  };
  win.addEventListener('keydown', onKey);
  win.addEventListener('keyup', onKey);
  win.addEventListener('gamepadconnected', onPad);
  win.addEventListener('gamepaddisconnected', onPadDisconnect);
  win.addEventListener('blur', onBlur);
  win.addEventListener('focus', onFocus);
  doc?.addEventListener('visibilitychange', onVis);
  if (hasConnectedPad()) onPad();
  return {
    held: isHeld,
    vector: vec,
    destroy() {
      win.removeEventListener('keydown', onKey);
      win.removeEventListener('keyup', onKey);
      win.removeEventListener('gamepadconnected', onPad);
      win.removeEventListener('gamepaddisconnected', onPadDisconnect);
      win.removeEventListener('blur', onBlur);
      win.removeEventListener('focus', onFocus);
      doc?.removeEventListener('visibilitychange', onVis);
      stopRaf();
    },
  };
}
