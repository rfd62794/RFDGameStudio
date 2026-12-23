// Pure touch and mouse pointer interaction controller for SvgWorkshopGrid.
// Resolves touch taps on clean pointerup (never on pointerdown) so inspect-mode panning and
// long-press rotation do not trigger premature tile clicks or power toggles.
import { FEEL } from '../../../../ts/src/mobile';
import type { ToolMode } from '../types';

export interface GridCoord {
  x: number;
  y: number;
}

export interface TouchGestureState {
  id: number;
  tile: GridCoord;
  x0: number;
  y0: number;
  moved: boolean;
  longPressed: boolean;
  dragging: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

export interface TouchControllerDeps {
  getToolMode: () => ToolMode;
  onTileClick: (x: number, y: number) => void;
  onLongPressTile: (x: number, y: number) => void;
  onDragTile: (x: number, y: number) => void;
  onEndGesture: () => void;
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (id: ReturnType<typeof setTimeout>) => void;
  now?: () => number;
}

export interface PointerDownInput {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  tile: GridCoord | null;
  preventDefault: () => void;
  capturePointer?: () => void;
}

export interface PointerMoveInput {
  pointerId: number;
  clientX: number;
  clientY: number;
  tile: GridCoord | null;
}

export interface PointerEndInput {
  pointerId: number;
}

const SYNTHETIC_MOUSE_SUPPRESS_MS = 500;

export function createTouchGridController(deps: TouchControllerDeps) {
  const setTimer = deps.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => globalThis.clearTimeout(id));
  const now = deps.now ?? (() => Date.now());

  let active: TouchGestureState | null = null;
  let pointerDown = false;
  let dragStartTile: GridCoord | null = null;
  let lastTouchMs = -Infinity;

  function resetActive(): TouchGestureState | null {
    const cur = active;
    if (cur?.timer !== null && cur?.timer !== undefined) {
      clearTimer(cur.timer);
    }
    active = null;
    pointerDown = false;
    dragStartTile = null;
    deps.onEndGesture();
    return cur;
  }

  return {
    onMouseDown(tile: GridCoord): boolean {
      if (now() - lastTouchMs < SYNTHETIC_MOUSE_SUPPRESS_MS) return false;
      pointerDown = true;
      dragStartTile = tile;
      deps.onTileClick(tile.x, tile.y);
      return true;
    },

    onMouseUp(): void {
      pointerDown = false;
      dragStartTile = null;
    },

    isPointerDown(): boolean {
      return pointerDown;
    },

    getDragStartTile(): GridCoord | null {
      return dragStartTile;
    },

    setDragStartTile(tile: GridCoord | null): void {
      dragStartTile = tile;
    },

    onPointerDown(input: PointerDownInput): void {
      if (input.pointerType === 'mouse') {
        lastTouchMs = -Infinity;
        return;
      }
      lastTouchMs = now();
      if (active || !input.tile) return;

      const tile = input.tile;
      if (deps.getToolMode() !== 'inspect') {
        input.preventDefault();
        input.capturePointer?.();
        pointerDown = true;
        dragStartTile = tile;
      }

      const timer = setTimer(() => {
        if (active && active.id === input.pointerId && !active.moved) {
          active.longPressed = true;
          deps.onLongPressTile(tile.x, tile.y);
        }
      }, FEEL.pressMs + 100);

      active = {
        id: input.pointerId,
        tile,
        x0: input.clientX,
        y0: input.clientY,
        moved: false,
        longPressed: false,
        dragging: false,
        timer,
      };
    },

    onPointerMove(input: PointerMoveInput): void {
      if (!active || active.id !== input.pointerId) return;
      if (!active.moved && Math.hypot(input.clientX - active.x0, input.clientY - active.y0) > FEEL.tapMove) {
        active.moved = true;
        if (active.timer !== null) {
          clearTimer(active.timer);
          active.timer = null;
        }
      }
      if (deps.getToolMode() === 'inspect' || active.longPressed) return;
      const t = input.tile;
      if (t && (t.x !== active.tile.x || t.y !== active.tile.y)) {
        if (!active.dragging) {
          active.dragging = true;
          deps.onTileClick(active.tile.x, active.tile.y);
        }
        deps.onDragTile(t.x, t.y);
      }
    },

    onPointerUp(input: PointerEndInput): void {
      if (!active || active.id !== input.pointerId) return;
      lastTouchMs = now();
      const cur = resetActive();
      if (cur && !cur.moved && !cur.longPressed && !cur.dragging) {
        deps.onTileClick(cur.tile.x, cur.tile.y);
      }
    },

    onPointerCancel(input: PointerEndInput): void {
      if (!active || active.id !== input.pointerId) return;
      lastTouchMs = now();
      resetActive();
    },

    destroy(): void {
      if (active?.timer !== null && active?.timer !== undefined) {
        clearTimer(active.timer);
      }
      active = null;
      pointerDown = false;
      dragStartTile = null;
    },
  };
}
