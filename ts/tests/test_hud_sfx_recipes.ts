// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/sfxRecipes: every Ready Hands name is a valid SfxEventDef; register merges.
import { describe, it, expect } from 'vitest';
import { HARVEST_SFX, HARVEST_SFX_GAP, registerHarvestSfx } from '../src/ui/hud/sfxRecipes';
import type { SfxNote } from '../src/engine/shared/sfx/types';

const NAMES = [
  'start','pick','chop','rustle','slash','hit','down','crumble','coin',
  'hurt','campHit','feed','night','dusk','dawn','win','lose','tap',
];

function valid(note: SfxNote): boolean {
  if (!(note.dur > 0) || !(note.vol >= 0 && note.vol <= 1)) return false;
  if ('kind' in note && note.kind === 'noise') {
    return !note.filterFreq || note.filterFreq > 0;
  }
  return 'type' in note && typeof (note as { type: string }).type === 'string' && (note as { from: number }).from > 0;
}

describe('HARVEST_SFX', () => {
  it('has a non-empty valid event for every Ready Hands name', () => {
    expect(Object.keys(HARVEST_SFX).sort()).toEqual([...NAMES].sort());
    for (const name of NAMES) {
      const ev = HARVEST_SFX[name];
      expect(ev.length, name).toBeGreaterThan(0);
      for (const note of ev) expect(valid(note), `${name} ${JSON.stringify(note)}`).toBe(true);
    }
  });
  it('keeps the original gap table for the short one-shots', () => {
    expect(HARVEST_SFX_GAP.hit).toBe(0.04);
    expect(HARVEST_SFX_GAP.hurt).toBe(0.15);
  });
  it('registerHarvestSfx adds the recipes without dropping existing names', () => {
    const ev = registerHarvestSfx({ boom: [{ type: 'sine', from: 80, dur: 0.2, vol: 0.5 }] });
    expect(ev.boom).toHaveLength(1);
    expect(ev.win.length).toBeGreaterThan(1);
  });
});
