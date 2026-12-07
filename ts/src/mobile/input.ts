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
  const down = new Set<string>();
  const keysHeld = new Set<string>();
  let padVec: [number, number] = [0, 0];
  let lastVec: [number, number] = [0, 0];
  const padPrev = new Map<number, boolean>();
  let raf = 0;

  const vec = (): [number, number] => {
    const k = vectorFromKeys(keysHeld);
    return k[0] || k[1] ? k : padVec;
  };
  const emitVec = () => {
    const v = vec();
    if (v[0] !== lastVec[0] || v[1] !== lastVec[1]) { lastVec = v; o.onVector?.(v[0], v[1]); }
  };
  const set = (id: string, on: boolean, src: 'key' | 'pad') => {
    if (on === down.has(id)) return;
    if (on) down.add(id); else down.delete(id);
    o.onAction?.(id, on ? 'down' : 'up', src);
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
    const pads = win.navigator.getGamepads?.() ?? [];
    const gp = [...pads].find((p) => p && p.connected);
    if (!gp) return;
    padVec = vectorFromStick(gp.axes[0] ?? 0, gp.axes[1] ?? 0);
    emitVec();
    for (const a of o.actions) for (const i of a.pad ?? []) {
      const p = !!gp.buttons[i]?.pressed;
      if (p !== padPrev.get(i)) { padPrev.set(i, p); set(a.id, p, 'pad'); }
    }
    raf = win.requestAnimationFrame(poll);
  };
  const onPad = () => { if (!raf) raf = win.requestAnimationFrame(poll); };
  win.addEventListener('keydown', onKey);
  win.addEventListener('keyup', onKey);
  win.addEventListener('gamepadconnected', onPad);
  return {
    held: (id) => down.has(id),
    vector: vec,
    destroy() {
      win.removeEventListener('keydown', onKey);
      win.removeEventListener('keyup', onKey);
      win.removeEventListener('gamepadconnected', onPad);
      if (raf) win.cancelAnimationFrame(raf);
    },
  };
}
