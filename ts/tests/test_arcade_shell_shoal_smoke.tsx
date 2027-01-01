// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)

import { describe, it, expect } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import App from '../src/games/shoal/App';
import { wrapWithArcadeShell } from '../../packages/arcade-shell/src/wrap';

describe('shoal arcade shell smoke', () => {
  it('loads the wrapped Shoal demo title without changing game logic', async () => {
    const Wrapped = wrapWithArcadeShell(App, { gameId: 'shoal', title: 'Shoal', lcdScanlines: true });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(<Wrapped session={undefined as never} />);
    });
    expect(container.querySelector('[data-arcade-shell="shoal"]')).toBeTruthy();
    expect(container.textContent).toContain('Shoal');
    expect(container.querySelector('[data-testid="arcade-title"]')).toBeTruthy();
    root.unmount();
  });
});
