// @vitest-environment node
// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Factory Idle on phones and tablets: dynamic viewport / scrollable layout so StorefrontPanel is never
// clipped behind mobile browser bars, and touch interactions on SvgWorkshopGrid resolve cleanly on pointerup.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { FEEL } from '../src/mobile';
import { createTouchGridController } from '../../examples/factory-idle-precision-armory-phase2/src/engine/touchInteraction';
import type { ToolMode } from '../../examples/factory-idle-precision-armory-phase2/src/types';

const EXAMPLE = '../../examples/factory-idle-precision-armory-phase2/src/';

function readExample(rel: string): string {
  return readFileSync(new URL(EXAMPLE + rel, import.meta.url), 'utf8');
}

describe('Factory Idle mobile layout (Finding 1)', () => {
  it('App.tsx replaces h-screen + overflow-hidden with min-h-dvh + scrollable mobile layout', () => {
    const appSrc = readExample('App.tsx');
    expect(appSrc).toContain('id="fi-app"');
    expect(appSrc).toContain('min-h-dvh');
    expect(appSrc).toContain('lg:h-dvh');
    expect(appSrc).toContain('overflow-y-auto');
    expect(appSrc).toContain('lg:overflow-hidden');
    expect(appSrc).not.toContain('h-screen');
    expect(appSrc).not.toContain('w-screen');
  });

  it('StorefrontPanel.tsx removes fixed 40% height clipping on mobile while keeping lg split layout', () => {
    const panelSrc = readExample('components/StorefrontPanel.tsx');
    expect(panelSrc).toContain('id="fi-panel"');
    expect(panelSrc).toContain('min-h-[40dvh]');
    expect(panelSrc).toContain('lg:h-full');
    expect(panelSrc).toContain('lg:overflow-hidden');
    expect(panelSrc).not.toContain('h-[40%]');
    // Outer <aside> should not clip mobile panel height with bare overflow-hidden.
    const asideTag = panelSrc.match(/<aside id="fi-panel"[^>]*>/)?.[0] ?? '';
    expect(asideTag).not.toBe('');
    expect(asideTag.replace('lg:overflow-hidden', '')).not.toContain('overflow-hidden');
  });

  it('index.css adds --mk-vv-gap and safe-area-inset-bottom clearance for #fi-app', () => {
    const css = readExample('index.css');
    expect(css).toContain('#fi-app');
    expect(css).toContain('var(--mk-vv-gap, 0px)');
    expect(css).toContain('env(safe-area-inset-bottom');
  });
});

describe('SvgWorkshopGrid touch resolution (Finding 2)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function makeHarness(initialMode: ToolMode = 'inspect') {
    let mode: ToolMode = initialMode;
    let clock = 10_000;
    const onTileClick = vi.fn();
    const onLongPressTile = vi.fn();
    const onDragTile = vi.fn();
    const onEndGesture = vi.fn();
    const ctrl = createTouchGridController({
      getToolMode: () => mode,
      onTileClick,
      onLongPressTile,
      onDragTile,
      onEndGesture,
      now: () => clock,
    });
    return {
      ctrl,
      setMode: (m: ToolMode) => { mode = m; },
      advanceClock: (ms: number) => { clock += ms; },
      onTileClick,
      onLongPressTile,
      onDragTile,
      onEndGesture,
    };
  }

  it('in inspect mode, touch pointerdown does not preventDefault or fire onTileClick prematurely', () => {
    const { ctrl, onTileClick, onLongPressTile } = makeHarness('inspect');
    const preventDefault = vi.fn();
    const capturePointer = vi.fn();

    ctrl.onPointerDown({
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault,
      capturePointer,
    });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(capturePointer).not.toHaveBeenCalled();
    expect(onTileClick).not.toHaveBeenCalled();

    // Pan past tapMove threshold, then lift -> no click and no rotation.
    ctrl.onPointerMove({
      pointerId: 1,
      clientX: 100 + FEEL.tapMove + 8,
      clientY: 100,
      tile: { x: 2, y: 1 },
    });
    ctrl.onPointerUp({ pointerId: 1 });
    expect(onTileClick).not.toHaveBeenCalled();
    expect(onLongPressTile).not.toHaveBeenCalled();
  });

  it('in inspect mode, pointercancel during pan cancels without firing onTileClick', () => {
    const { ctrl, onTileClick, onEndGesture } = makeHarness('inspect');
    ctrl.onPointerDown({
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault: vi.fn(),
    });
    ctrl.onPointerCancel({ pointerId: 1 });
    expect(onTileClick).not.toHaveBeenCalled();
    expect(onEndGesture).toHaveBeenCalledTimes(1);
  });

  it('in inspect mode, clean touch tap fires onTileClick once on pointerup and ignores synthetic mousedown', () => {
    const { ctrl, onTileClick, advanceClock } = makeHarness('inspect');
    ctrl.onPointerDown({
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault: vi.fn(),
    });
    expect(onTileClick).not.toHaveBeenCalled();

    advanceClock(80);
    ctrl.onPointerUp({ pointerId: 1 });
    expect(onTileClick).toHaveBeenCalledTimes(1);
    expect(onTileClick).toHaveBeenCalledWith(1, 1);

    // Trailing browser compatibility mousedown within 500ms must be ignored.
    advanceClock(20);
    expect(ctrl.onMouseDown({ x: 1, y: 1 })).toBe(false);
    expect(onTileClick).toHaveBeenCalledTimes(1);

    // Later real mouse pointerdown resets touch suppression so hybrid mouse clicks work immediately.
    ctrl.onPointerDown({
      pointerId: 2,
      pointerType: 'mouse',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault: vi.fn(),
    });
    expect(ctrl.onMouseDown({ x: 1, y: 1 })).toBe(true);
    expect(onTileClick).toHaveBeenCalledTimes(2);
  });

  it('in inspect mode, touch long-press rotates without firing onTileClick', () => {
    vi.useFakeTimers();
    const { ctrl, onTileClick, onLongPressTile } = makeHarness('inspect');
    ctrl.onPointerDown({
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault: vi.fn(),
    });
    expect(onTileClick).not.toHaveBeenCalled();

    vi.advanceTimersByTime(FEEL.pressMs + 100);
    expect(onLongPressTile).toHaveBeenCalledTimes(1);
    expect(onLongPressTile).toHaveBeenCalledWith(1, 1);
    expect(onTileClick).not.toHaveBeenCalled();

    ctrl.onPointerUp({ pointerId: 1 });
    expect(onTileClick).not.toHaveBeenCalled();
  });

  it('in conveyor mode, clean tap places on pointerup and drag paints across tiles', () => {
    const { ctrl, onTileClick, onDragTile } = makeHarness('conveyor');
    const preventDefault = vi.fn();
    const capturePointer = vi.fn();

    // Clean tap
    ctrl.onPointerDown({
      pointerId: 1,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault,
      capturePointer,
    });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(capturePointer).toHaveBeenCalledTimes(1);
    expect(onTileClick).not.toHaveBeenCalled();
    ctrl.onPointerUp({ pointerId: 1 });
    expect(onTileClick).toHaveBeenCalledTimes(1);
    expect(onTileClick).toHaveBeenCalledWith(1, 1);

    // Drag across tiles (1,1) -> (2,1)
    onTileClick.mockClear();
    ctrl.onPointerDown({
      pointerId: 2,
      pointerType: 'touch',
      clientX: 100,
      clientY: 100,
      tile: { x: 1, y: 1 },
      preventDefault: vi.fn(),
    });
    ctrl.onPointerMove({
      pointerId: 2,
      clientX: 172,
      clientY: 100,
      tile: { x: 2, y: 1 },
    });
    ctrl.onPointerUp({ pointerId: 2 });
    expect(onTileClick).toHaveBeenCalledTimes(1);
    expect(onTileClick).toHaveBeenCalledWith(1, 1);
    expect(onDragTile).toHaveBeenCalledTimes(1);
    expect(onDragTile).toHaveBeenCalledWith(2, 1);
  });

  it('SvgWorkshopGrid.tsx delegates pointer and mouse lifecycle to createTouchGridController with separate onPointerCancel', () => {
    const gridSrc = readExample('components/SvgWorkshopGrid.tsx');
    expect(gridSrc).toContain('createTouchGridController');
    expect(gridSrc).toContain('onPointerUp={onSvgPointerUp}');
    expect(gridSrc).toContain('onPointerCancel={onSvgPointerCancel}');
  });
});
