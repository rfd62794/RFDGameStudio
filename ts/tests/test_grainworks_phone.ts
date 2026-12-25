import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameRendererProps } from '../src/engine/types';
import App from '../src/games/grainworks/App';
import { BUILDING_DEFS } from '../src/games/grainworks/simulation/buildingDefs';
import { isUnlocked, unlockedDefs } from '../src/games/grainworks/components/buildPanelVisibility';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  vi.restoreAllMocks();
});

const GAME = resolve(import.meta.dirname, '../src/games/grainworks');
const read = (rel: string) => readFileSync(resolve(GAME, rel), 'utf8');

describe('GrainWorks progressive build panel', () => {
  it('shows only the 10 Tier 1 tools at Tier 1', () => {
    const shown = unlockedDefs(BUILDING_DEFS, 1).map((d) => d.id);
    expect(shown).toHaveLength(10);
    expect(shown).toContain('collector_dust');
    expect(shown).toContain('processor_compressor');
    expect(shown).not.toContain('collector_universal');
    expect(shown).not.toContain('processor_condenser');
    expect(shown).not.toContain('processor_plasma_forge');
  });

  it('reveals everything by Tier 3', () => {
    expect(unlockedDefs(BUILDING_DEFS, 3)).toHaveLength(BUILDING_DEFS.length);
    expect(isUnlocked({ unlockedAtTier: 2 }, 1)).toBe(false);
    expect(isUnlocked({ unlockedAtTier: 2 }, 2)).toBe(true);
  });

  it('BuildPanel filters its lists through unlockedDefs', () => {
    const panel = read('components/BuildPanel.tsx');
    expect(panel).toContain('const available = unlockedDefs(BUILDING_DEFS, currentTier);');
  });
});

describe('GrainWorks phone input and layout', () => {
  it('uses pointer events with touch-action none on the canvas', () => {
    const app = read('App.tsx');
    for (const handler of ['onPointerDown', 'onPointerMove', 'onPointerUp', 'onPointerCancel', 'onPointerLeave']) {
      expect(app, handler).toContain(handler);
    }
    expect(app).not.toContain('onMouseDown=');
    expect(app).toContain('touch-none');
  });

  it('has a Pan tool that drags the view', () => {
    expect(read('components/BuildPanel.tsx')).toContain("'BUILD' | 'DEMOLISH' | 'PAINT' | 'PAN'");
    expect(read('components/BuildPanel.tsx')).toContain('id="tool-pan"');
    expect(read('hooks/useCanvasInput.ts')).toContain("if (toolMode === 'PAN') {");
  });

  it('stacks the panel under the canvas on portrait phones/tablets and goes side-by-side on md+ landscape and lg+', () => {
    const app = read('App.tsx');
    expect(app).toContain('overflow-y-auto md:landscape:overflow-hidden lg:overflow-hidden');
    expect(app).toContain('flex-1 md:landscape:min-h-0 lg:min-h-0 flex flex-col md:landscape:flex-row lg:flex-row md:landscape:overflow-hidden lg:overflow-hidden relative');
    expect(app).toContain('w-full md:landscape:w-80 lg:w-80 shrink-0 h-72 md:h-80 md:landscape:h-auto lg:h-auto md:landscape:self-stretch lg:self-stretch min-h-0');
    // the run fills the screen: the shell is at least the viewport tall and the game column flexes into it
    expect(app).toContain('min-h-[100svh]');
    expect(app).toContain('w-full h-full flex-1 min-h-0');
    const panel = read('components/BuildPanel.tsx');
    expect(panel).toContain('w-full md:landscape:w-80 lg:w-80');
    expect(panel).toContain('flex-1 min-h-0 flex overflow-hidden');
    expect(panel).toContain('overflow-y-auto');
    expect(read('components/ReconstructionCatalog.tsx')).toContain('w-full md:landscape:w-80 lg:w-80');
    expect(read('components/Header.tsx')).toContain('shrink-0');
  });

  it('renders a scrollable shell and non-crushing BuildPanel sidebar for 768-1023px landscape phones and stacked viewports', async () => {
    const stub2d = new Proxy(
      {
        createImageData: (w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
          colorSpace: 'srgb',
        }),
        measureText: () => ({ width: 0 }),
      },
      { get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => {}) }
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      stub2d as unknown as CanvasRenderingContext2D
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    try {
      await act(async () => {
        root.render(React.createElement(App, { session: {} as GameRendererProps['session'] }));
      });
      const main = container.querySelector<HTMLElement>('.game-shell-main');
      expect(main).not.toBeNull();
      expect(main!.className).toContain('game-shell-main--scrollable');

      const gameColumn = main!.firstElementChild as HTMLElement | null;
      expect(gameColumn).not.toBeNull();
      expect(gameColumn!.className).toContain('overflow-y-auto');
      expect(gameColumn!.className).toContain('md:landscape:overflow-hidden');
      expect(gameColumn!.className).not.toMatch(/(?:^|\s)overflow-hidden(?:\s|$)/);

      const sandboxRow = Array.from(gameColumn!.children).find((el) =>
        el.className.includes('md:landscape:flex-row')
      ) as HTMLElement | undefined;
      expect(sandboxRow).toBeDefined();
      expect(sandboxRow!.className).toContain('flex-col');
      expect(sandboxRow!.className).toContain('lg:flex-row');
      expect(sandboxRow!.className).not.toMatch(/(?:^|\s)overflow-hidden(?:\s|$)/);

      const sidebar = sandboxRow!.children[1] as HTMLElement | undefined;
      expect(sidebar).toBeDefined();
      expect(sidebar!.className).toContain('shrink-0');
      expect(sidebar!.className).toContain('md:landscape:w-80');
      expect(sidebar!.className).toContain('md:landscape:h-auto');
      expect(sidebar!.querySelector('#tool-pan')).not.toBeNull();
      expect(sidebar!.textContent).toContain('TIER 1 GOAL');
      expect(sidebar!.innerHTML).toContain('h-[60px]');
      expect(sidebar!.innerHTML).toContain('overflow-y-auto');
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });

  it('header wraps the goal and swipes the controls on phones; touch wording for the grid hint', () => {
    const header = read('components/Header.tsx');
    expect(header).toContain('flex flex-wrap items-center gap-x-3 gap-y-2 max-w-full');
    expect(header).toContain('max-sm:overflow-x-auto');
    expect(read('components/InspectPanel.tsx')).toContain('pointer-coarse:inline');
  });

  it('shows a dismissible first-goal card at Tier 1 before any solid is stored', () => {
    const app = read('App.tsx');
    expect(app).toContain('currentTier === 1 && !goalCardDismissed');
    const card = read('components/FirstGoalCard.tsx');
    expect(card).toContain('Your first goal: collect 100 Structural Solid');
    expect(card).toContain('id="first-goal-dismiss"');
  });

  it('keeps App.tsx under 600 lines', () => {
    expect(read('App.tsx').split('\n').length).toBeLessThanOrEqual(600);
  });
});
