// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Regression guard for Facility Escape mobile layout (PR #371):
// - 7-col grid tiles yield to track width via min(40px, 100%) instead of clipping at 360/375px
// - #fe-header restores sm:px-6 (1.5rem) padding at >=640px while preserving safe-area insets
// - #movement-help uses touch-friendly wording for both movement and carrier-action states
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const feRoot = resolve(import.meta.dirname, '../../examples/facility-escape');
const gameBoard = readFileSync(resolve(feRoot, 'src/components/GameBoard.tsx'), 'utf8');
const indexCss = readFileSync(resolve(feRoot, 'src/index.css'), 'utf8');
const appTsx = readFileSync(resolve(feRoot, 'src/App.tsx'), 'utf8');
const indexHtml = readFileSync(resolve(feRoot, 'index.html'), 'utf8');
const mainTsx = readFileSync(resolve(feRoot, 'src/main.tsx'), 'utf8');

describe('facility_escape mobile layout (PR #371)', () => {
  it('uses responsive min(40px, 100%) tile sizing instead of a fixed 40px floor', () => {
    expect(gameBoard).toContain('id="game-board-container"');
    expect(gameBoard).toContain('w-full flex flex-col items-center justify-center p-2 sm:p-4');
    expect(gameBoard).toContain('gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`');
    expect(gameBoard).toContain("minWidth: 'min(40px, 100%)'");
    expect(gameBoard).toContain("minHeight: 'min(40px, 100%)'");
    expect(gameBoard).not.toMatch(/minWidth:\s*'40px'/);
    expect(gameBoard).not.toMatch(/minHeight:\s*'40px'/);
  });

  it('uses touch-friendly wording in #movement-help for both movement and carrier-action states', () => {
    const helpMatch = gameBoard.match(/<div id="movement-help"[\s\S]*?<\/div>/);
    expect(helpMatch).not.toBeNull();
    const helpBlock = helpMatch![0];

    // Default movement reminder provides coarse-pointer Tap wording alongside fine-pointer Click wording.
    expect(helpBlock).toContain('pointer-coarse:inline');
    expect(helpBlock).toContain('Tap highlighted cells');

    // Carrier-action reminder avoids mouse-only "Click" wording.
    expect(helpBlock).toContain('Select any tile on the board to resolve carrier');
    expect(helpBlock).not.toContain('Click any tile on the board');
  });

  it('restores sm:px-6 (1.5rem) header padding at >=640px in index.css while keeping safe-area insets', () => {
    expect(indexCss).toContain('html.mk-has-return #fe-header');
    expect(indexCss).toContain('max(0.75rem, env(safe-area-inset-left))');
    expect(indexCss).toContain('max(0.75rem, env(safe-area-inset-right))');
    expect(indexCss).toMatch(
      /@media\s*\(min-width:\s*640px\)\s*\{[\s\S]*#fe-header\s*\{[^}]*max\(1\.5rem,\s*env\(safe-area-inset-left\)\)[^}]*max\(1\.5rem,\s*env\(safe-area-inset-right\)\)/,
    );
  });

  it('wires viewport-fit=cover, mobile kit shell, board-first ordering, and wrapping header', () => {
    expect(indexHtml).toContain('viewport-fit=cover');
    expect(mainTsx).toContain('mountMobileShell(window, document)');
    expect(appTsx).toContain('id="fe-header"');
    expect(appTsx).toContain('px-3 sm:px-6');
    expect(appTsx).toContain('flex-wrap');
    expect(appTsx).toContain('id="fe-board" className="lg:col-span-6 order-first lg:order-none');
    expect(appTsx).toContain('min-w-0');
  });
});
