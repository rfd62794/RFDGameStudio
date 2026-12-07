// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/sfxRecipes: every Ready Hands name is a valid SfxEventDef; register merges.
import { describe, it, expect } from 'vitest';
import { HARVEST_SFX, HARVEST_SFX_GAP, registerHarvestSfx, createHarvestSfxPlayer } from '../src/ui/hud/sfxRecipes';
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

describe('createHarvestSfxPlayer', () => {
  it('drops a repeat of the same name inside its gap and plays again after it', () => {
    const played: string[] = [];
    let t = 10;
    const player = createHarvestSfxPlayer({ play: (name) => played.push(name) }, { now: () => t });
    expect(player.play('hit')).toBe(true);
    t = 10.03; // gap for hit is 0.04
    expect(player.play('hit')).toBe(false);
    t = 10.05; // past the 0.04s hit gap (10.04 can be < 0.04 in floating point)
    expect(player.play('hit')).toBe(true);
    expect(played).toEqual(['hit', 'hit']);
  });

  it('throttles each name independently', () => {
    const played: string[] = [];
    let t = 0;
    const player = createHarvestSfxPlayer({ play: (name) => played.push(name) }, { now: () => t });
    expect(player.play('hurt')).toBe(true); // gap 0.15
    expect(player.play('coin')).toBe(true); // gap 0.06
    t = 0.05;
    expect(player.play('hurt')).toBe(false);
    expect(player.play('coin')).toBe(false);
    t = 0.06;
    expect(player.play('coin')).toBe(true);
    expect(player.play('hurt')).toBe(false);
    expect(played).toEqual(['hurt', 'coin', 'coin']);
  });

  it('does not throttle a name that has no gap entry', () => {
    const played: string[] = [];
    const player = createHarvestSfxPlayer({ play: (name) => played.push(name) }, { now: () => 1 });
    expect(player.play('tap')).toBe(true);
    expect(player.play('tap')).toBe(true);
    expect(played).toEqual(['tap', 'tap']);
  });
});
