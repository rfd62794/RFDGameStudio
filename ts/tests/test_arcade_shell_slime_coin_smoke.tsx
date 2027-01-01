// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { describe, it, expect, beforeEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import App from '../src/games/slime_coin/App';
import { wrapWithArcadeShell } from '../../packages/arcade-shell/src/wrap';
import { loadBestCombo, recordBestCombo } from '../src/games/slime_coin/utils/bestCombo';

const session = {
  files: { data: { round_config: { total_rounds: 15, base_hand_in: 10 } } },
} as never;

describe('slime coin arcade shell smoke', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('loads the wrapped SlimeCoin title', async () => {
    const Wrapped = wrapWithArcadeShell(App, {
      gameId: 'slime_coin',
      title: 'SlimeCoin',
      lcdScanlines: true,
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<Wrapped session={session} />);
    });
    expect(container.querySelector('[data-arcade-shell="slime_coin"]')).toBeTruthy();
    expect(container.textContent).toContain('SlimeCoin');
    expect(container.querySelector('[data-testid="arcade-title"]')).toBeTruthy();
    root.unmount();
  });

  it('saves a best combo through the shell savefile', () => {
    expect(loadBestCombo()).toBe(0);
    expect(recordBestCombo(6)).toBe(6);
    expect(recordBestCombo(3)).toBe(6);
    expect(loadBestCombo()).toBe(6);
  });
});
