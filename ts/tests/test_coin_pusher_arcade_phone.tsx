// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Coin Pusher Arcade on phones: tap-to-drop on the board, a scrollable shell,
// and phone-visible controls (the shell hides its status area at <=640px).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import type { GameRendererProps } from '../src/engine/types';
import App from '../src/games/coin_pusher_arcade/App';

// jsdom has no Web Audio; the sound manager is not what is under test.
vi.mock('../src/games/coin_pusher_arcade/utils/sound', () => ({
  sound: new Proxy({ toggleMute: () => false, isMuted: () => false }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : () => undefined),
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function drops(container: HTMLElement): number {
  const m = /DROPS QUEUE\s*(\d+)/i.exec(container.textContent ?? '');
  expect(m, 'DROPS QUEUE readout').not.toBeNull();
  return Number(m![1]);
}

describe('Coin Pusher Arcade phone controls', () => {
  let container: HTMLDivElement;
  let root: Root;
  let dropX: number[];
  const onDrop = (e: Event) => dropX.push((e as CustomEvent<{ x: number }>).detail.x);

  beforeEach(async () => {
    // jsdom has no 2D canvas; the board loop only needs a context to draw.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    dropX = [];
    window.addEventListener('request-coin-drop', onDrop);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(App, { session: {} as GameRendererProps['session'] }));
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    window.removeEventListener('request-coin-drop', onDrop);
    vi.restoreAllMocks();
  });

  it('lets the page scroll, so the DROP COIN button and pocket hand are reachable on a phone', () => {
    expect(container.querySelector('.game-shell-main--scrollable')).not.toBeNull();
  });

  it('drops at the tapped X and spends one drop when the board is tapped', async () => {
    const canvas = container.querySelector<HTMLCanvasElement>('#coin-pusher-canvas')!;
    expect(canvas).not.toBeNull();
    const before = drops(container);
    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 123 }));
    });
    expect(dropX).toEqual([123]);
    expect(drops(container)).toBe(before - 1);
  });

  it('DROP COIN still drops near the middle without an X from the click event', async () => {
    const before = drops(container);
    const btn = container.querySelector<HTMLButtonElement>('#cabinet-drop-btn')!;
    await act(async () => { btn.click(); });
    expect(dropX).toHaveLength(1);
    expect(Number.isFinite(dropX[0])).toBe(true);
    expect(drops(container)).toBe(before - 1);
  });

  it('has 44px help, mute and restart buttons for phones, and no keyboard-only wording', () => {
    for (const id of ['help-btn-phone', 'mute-btn-phone', 'restart-btn-phone']) {
      const el = container.querySelector<HTMLElement>('#' + id);
      expect(el, id).not.toBeNull();
      expect(el!.className).toContain('h-11'); // 2.75rem = 44px
      expect(el!.className).toContain('w-11');
    }
    expect(container.textContent).toContain('Tap the board');
    expect(container.textContent).not.toContain('Click anywhere');
  });
});
