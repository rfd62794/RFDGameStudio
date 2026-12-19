// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GameShell, COMPACT_FOOTER_QUERY } from '../src/components/GameShell';

const css = readFileSync(resolve(__dirname, '../src/ui/base.css'), 'utf8');

function mockMatchMedia(matches: boolean) {
  (window as any).matchMedia = (query: string) => ({
    matches: query === COMPACT_FOOTER_QUERY ? matches : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
}

async function mount(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(node); });
  return { container, unmount: () => { root.unmount(); container.remove(); } };
}

const originalMM = window.matchMedia;
afterEach(() => { (window as any).matchMedia = originalMM; });

describe('GameShell responsive chrome (Phase F1)', () => {
  it('never hides the status slot on phones', () => {
    // No rule may set .game-shell-status { display: none }.
    const rules = css.match(/\.game-shell-status\s*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(r).not.toMatch(/display:\s*none/);
  });

  it('hides the raw monospace game id on small and short-landscape screens', () => {
    expect(css).toMatch(/@media \(max-width: 767px\), \(orientation: landscape\) and \(max-height: 450px\)\s*\{\s*\.game-shell-id \{ display: none; \}/);
  });

  it('keeps the footer open on desktop-sized screens', async () => {
    mockMatchMedia(false);
    const m = await mount(
      <GameShell gameLabel="SHOAL" gameId="shoal" footer={<span>footer note</span>}>
        <div />
      </GameShell>,
    );
    expect(m.container.querySelector('.game-shell-footer-toggle')).toBeNull();
    expect(m.container.textContent).toContain('footer note');
    m.unmount();
  });

  it('collapses the footer behind a toggle on phones and expands it on tap', async () => {
    mockMatchMedia(true);
    const m = await mount(
      <GameShell gameLabel="SHOAL" gameId="shoal" statusArea={<span>Score 3</span>} footer={<span>footer note</span>}>
        <div />
      </GameShell>,
    );
    const toggle = m.container.querySelector('.game-shell-footer-toggle') as HTMLButtonElement;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(m.container.textContent).not.toContain('footer note');
    expect(m.container.querySelector('.game-shell-status')?.textContent).toContain('Score 3');
    await act(async () => { toggle.click(); });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(m.container.textContent).toContain('footer note');
    m.unmount();
  });
});
