// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Deterministic breeding morph: offspring interpolates between both parents, then lands on the child.

import { describe, it, expect } from 'vitest';
import { inheritedTraits, morphOffspring, sharedBreedPalette } from '../src/games/slimeworld/breedMorph';
import type { Slime } from '../src/games/slimeworld/types';

function slime(partial: Partial<Slime> & Pick<Slime, 'id' | 'name' | 'color' | 'pattern'>): Slime {
  return {
    level: 1,
    xp: 0,
    stats: { hp: 1, atk: 1, def: 1, agi: 1, int: 1, chm: 1 },
    role: 'idle',
    generation: 1,
    createdAt: 1,
    hue: 0,
    saturation: 100,
    amplitude: 40,
    vertexCount: 6,
    irregularity: 10,
    accentHue: 0,
    ...partial,
  };
}

describe('slimeworld breeding morph', () => {
  const parentA = slime({ id: 'a', name: 'Alpha', color: 'Red', pattern: 'Solid', hue: 0, vertexCount: 4 });
  const parentB = slime({ id: 'b', name: 'Beta', color: 'Blue', pattern: 'Stripe', hue: 300, vertexCount: 12 });
  const child = slime({ id: 'c', name: 'Kid', color: 'Purple', pattern: 'Stripe', hue: 240, vertexCount: 8 });

  it('starts on parent A, passes the midpoint, and ends on the child', () => {
    const start = morphOffspring(parentA, parentB, child, 0);
    expect(start.color).toBe('Red');
    expect(start.vertexCount).toBe(4);
    const mid = morphOffspring(parentA, parentB, child, 0.5);
    expect(mid.vertexCount).toBe(8);
    const end = morphOffspring(parentA, parentB, child, 1);
    expect(end.color).toBe('Purple');
    expect(end.pattern).toBe('Stripe');
    expect(end.hue).toBe(240);
    expect(end.vertexCount).toBe(8);
  });

  it('names which parent each inherited trait came from', () => {
    const traits = inheritedTraits(parentA, parentB, child);
    expect(traits.find(t => t.key === 'pattern')?.source).toBe('parent_b');
    expect(traits.find(t => t.key === 'color')?.source).toBe('mutation');
  });

  it('uses the shared studio palette plus each slime colour', () => {
    const palette = sharedBreedPalette(parentA, parentB, child);
    expect(palette.accent).toBe('#34d399');
    expect(palette.parentA).toBe('#ef4444');
    expect(palette.parentB).toBe('#3b82f6');
  });
});
