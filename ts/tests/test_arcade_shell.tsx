// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { describe, it, expect, beforeEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { ArcadeShell } from '../../packages/arcade-shell/src/ArcadeShell';
import { wrapWithArcadeShell } from '../../packages/arcade-shell/src/wrap';
import { loadArcadeRecord, notePlay, noteScore, noteProgress, loadArcadeRun, saveArcadeRun, clearArcadeRun } from '../../packages/arcade-shell/src/saves';
import { bindGesture, loadScheme } from '../../packages/arcade-shell/src/controls';

async function mount(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(node);
  });
  return { container, root };
}

describe('arcade shell', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('shows a title screen, then play, then pause on Escape', async () => {
    const { container, root } = await mount(
      <ArcadeShell gameId="demo_shell" title="Demo Shell">
        <div>GAME</div>
      </ArcadeShell>,
    );
    expect(container.querySelector('[data-testid="arcade-title"]')).toBeTruthy();
    await act(async () => {
      container.querySelector('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('GAME');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(container.querySelector('[data-testid="arcade-pause"]')).toBeTruthy();
    root.unmount();
  });

  it('saves plays, scores and remapped gestures per demo', () => {
    notePlay('demo_shell');
    noteScore('demo_shell', 42);
    const rec = loadArcadeRecord('demo_shell');
    expect(rec.plays).toBe(1);
    expect(rec.bestScore).toBe(42);
    expect(rec.unlocks).toContain('first_play');
    const bound = bindGesture('demo_shell', 'swipe', 'pause');
    expect(bound.problems).toEqual([]);
    expect(loadScheme('demo_shell').current.bindings.swipe).toBe('pause');
  });

  it('keeps a best combo and a day-end run on the shell savefile', () => {
    expect(noteProgress('demo_shell', 'bestCombo', 7).best).toBe(7);
    expect(noteProgress('demo_shell', 'bestCombo', 4).best).toBe(7);
    expect(loadArcadeRecord('demo_shell').progress.bestCombo).toBe(7);
    saveArcadeRun('demo_shell', { day: 3, capital: 1400 });
    expect(loadArcadeRun('demo_shell')).toEqual({ day: 3, capital: 1400 });
    clearArcadeRun('demo_shell');
    expect(loadArcadeRun('demo_shell')).toBeNull();
  });

  it('wrap keeps the game mounted after Play', async () => {
    const Game = () => <div>PILOT</div>;
    const Wrapped = wrapWithArcadeShell(Game, { gameId: 'demo_wrap', title: 'Wrap Demo', lcdScanlines: true });
    const { container, root } = await mount(<Wrapped />);
    const play = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Play');
    await act(async () => {
      play?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('PILOT');
    expect(container.querySelector('[data-testid="arcade-scanlines"]')).toBeTruthy();
    root.unmount();
  });
});
