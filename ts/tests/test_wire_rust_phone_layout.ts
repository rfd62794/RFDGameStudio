// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadGame } from '../src/engine/runtime';
import App from '../src/games/wire_rust/App';

const css = readFileSync(resolve(__dirname, '../src/games/wire_rust/styles.css'), 'utf8');

/** The rules inside the first @media block whose query contains `needle`. */
function mediaBlock(needle: string): string {
  const start = css.indexOf('@media (' + needle);
  expect(start, 'missing @media (' + needle + ')').toBeGreaterThan(-1);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error('unbalanced @media block');
}

describe('Wire & Rust phone layout', () => {
  it('stacks the two panels on tablets and phones, hand first', () => {
    const tablet = mediaBlock('max-width: 820px');
    expect(tablet).toMatch(/\.wire-rust-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
    expect(tablet).toMatch(/\.wire-rust-main\s*\{[^}]*order:\s*-1/);
  });

  it('shows the hand two cards wide on phones, with a tap-sized minimum height', () => {
    const phone = mediaBlock('max-width: 560px');
    expect(phone).toMatch(/\.wire-rust-hand\s*\{[^}]*repeat\(2,/);
    const minH = phone.match(/min-height:\s*([\d.]+)rem/);
    expect(minH).not.toBeNull();
    expect(parseFloat(minH![1]) * 16).toBeGreaterThanOrEqual(44);
  });

  it('keeps four cards per row on desktop and lets grid children shrink', () => {
    expect(css).toMatch(/\.wire-rust-hand\s*\{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/\.wire-rust-side,\s*\.wire-rust-main\s*\{[^}]*min-width:\s*0/);
  });

  it('marks the play panels and hand cards with those classes once a run starts', async () => {
    const session = loadGame('wire_rust');
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => { root.render(React.createElement(App, { session })); });
    const start = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('Start Run'));
    await act(async () => { start!.click(); });
    expect(container.querySelector('.wire-rust-side')).not.toBeNull();
    expect(container.querySelector('.wire-rust-main')).not.toBeNull();
    expect(container.querySelectorAll('.wire-rust-hand-card').length).toBeGreaterThan(0);
    // Stacked panels must stay reachable: the shell's main area has to scroll.
    expect(container.querySelector('.game-shell-main.game-shell-main--scrollable')).not.toBeNull();
    // Synergy badges wrap instead of overflowing the header on narrow phones.
    const synergyRow = container.querySelector('.wire-rust-main .flex.justify-end.mt-1');
    expect(synergyRow).not.toBeNull();
    expect(synergyRow!.classList.contains('flex-wrap')).toBe(true);
    root.unmount();
  });
});
