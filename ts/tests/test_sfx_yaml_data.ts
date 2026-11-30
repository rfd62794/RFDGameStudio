import { describe, it, expect } from 'vitest';
import {
  BUILTIN_SFX_EVENTS,
  SLITHER_ROGUE_SFX_EVENTS,
  SCRAPCRAWL_SFX_EVENTS,
  CHIMERA_WILDS_SFX_EVENTS,
  CHIMERA_SCRAPYARD_SFX_EVENTS,
} from '../src/engine/shared/sfx';
import { sfx } from '../src/engine/shared/sfx';
import { sound as slitherSound } from '../src/games/slither_rogue/utils/sound';
import { sound as scrapcrawlSound } from '../src/games/scrapcrawl/utils/sound';
import { sound as chimeraWildsSound } from '../src/games/chimera_wilds/utils/sound';
import type { SfxEventDef } from '../src/engine/shared/sfx';

/**
 * test_sfx_yaml_data
 *
 * The SFX event tables moved from inline literals to YAML
 * (studio/music/sfx/*.yaml) compiled into events.generated.ts. This pins
 * the pre-move literals: the move must not change how anything sounds.
 */

const BUILTIN_LITERALS: Record<string, SfxEventDef> = {
  click: [{ type: 'triangle', from: 660, to: 990, dur: 0.08, vol: 0.1 }],
  confirm: [
    { type: 'sine', from: 392, dur: 0.18, vol: 0.1 },
    { type: 'sine', from: 588, at: 0.1, dur: 0.22, vol: 0.1 },
  ],
  hit: [{ type: 'triangle', from: 180, to: 30, dur: 0.18, vol: 0.18 }],
  crit: [{ type: 'sawtooth', from: 350, to: 40, dur: 0.35, vol: 0.3 }],
  coin: [
    { type: 'sine', from: 987, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 1318, at: 0.08, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 1567, at: 0.16, dur: 0.2, vol: 0.12 },
  ],
  win: [
    { type: 'sine', from: 523.25, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 659.25, at: 0.08, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 783.99, at: 0.16, dur: 0.24, vol: 0.12 },
  ],
  lose: [
    { type: 'triangle', from: 392.0, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 311.13, at: 0.16, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 261.63, at: 0.32, dur: 0.34, vol: 0.12 },
  ],
  pickup: [{ type: 'triangle', from: 260, to: 520, dur: 0.15, vol: 0.12 }],
  blip: [{ type: 'sine', from: 480, to: 720, dur: 0.09, vol: 0.12 }],
  alert: [
    { type: 'square', from: 900, to: 300, dur: 0.12, vol: 0.1 },
    { type: 'sine', from: 1200, to: 1600, at: 0.05, dur: 0.1, vol: 0.08 },
  ],
  error: [
    { type: 'square', from: 120, to: 90, dur: 0.2, vol: 0.12 },
    { type: 'square', from: 380, at: 0.04, to: 140, dur: 0.16, vol: 0.06 },
  ],
  cheer: [{ type: 'sawtooth', from: 220, to: 440, dur: 0.6, vol: 0.08, attack: 0.4 }],
  splash: [{ kind: 'noise', dur: 0.25, vol: 0.14, filterType: 'lowpass', filterFreq: 900 }],
  whoosh: [
    { kind: 'noise', dur: 0.12, vol: 0.1, filterType: 'bandpass', filterFreq: 1800, filterQ: 1.2 },
  ],
};

const SLITHER_ROGUE_LITERALS: Record<string, SfxEventDef> = {
  sr_eat: [{ type: 'sine', from: 480, to: 720, dur: 0.09, vol: 0.12 }],
  sr_eat_golden: [
    { type: 'sine', from: 480, to: 720, dur: 0.09, vol: 0.12 },
    { type: 'sine', from: 960, to: 1440, at: 0.07, dur: 0.14, vol: 0.1 },
  ],
  sr_steal: [{ type: 'triangle', from: 260, to: 520, dur: 0.15, vol: 0.12 }],
  sr_stolen: [{ type: 'sawtooth', from: 200, to: 70, dur: 0.22, vol: 0.16 }],
  sr_shield_break: [
    { type: 'square', from: 900, to: 300, dur: 0.12, vol: 0.1 },
    { type: 'sine', from: 1200, to: 1600, at: 0.05, dur: 0.1, vol: 0.08 },
  ],
  sr_evolve_offer: [
    { type: 'sine', from: 392, dur: 0.18, vol: 0.1 },
    { type: 'sine', from: 588, at: 0.1, dur: 0.22, vol: 0.1 },
  ],
  sr_evolve: [
    { type: 'sine', from: 523.25, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 659.25, at: 0.08, dur: 0.2, vol: 0.12 },
    { type: 'sine', from: 783.99, at: 0.16, dur: 0.2, vol: 0.12 },
  ],
  sr_game_over: [
    { type: 'triangle', from: 392.0, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 311.13, at: 0.16, dur: 0.3, vol: 0.12 },
    { type: 'triangle', from: 261.63, at: 0.32, dur: 0.3, vol: 0.12 },
  ],
  sr_ui_confirm: [{ type: 'triangle', from: 660, to: 990, dur: 0.08, vol: 0.1 }],
};

const SCRAPCRAWL_LITERALS: Record<string, SfxEventDef> = {
  sc_move: [{ type: 'triangle', from: 320, to: 420, dur: 0.07, vol: 0.08 }],
  sc_scavenge: [
    { type: 'triangle', from: 440, to: 660, dur: 0.12, vol: 0.12 },
    { type: 'sine', from: 880, to: 1174, at: 0.09, dur: 0.16, vol: 0.1 },
  ],
  sc_hazard: [{ type: 'sawtooth', from: 220, to: 70, dur: 0.25, vol: 0.14 }],
  sc_break: [
    { type: 'square', from: 140, to: 360, dur: 0.08, vol: 0.1 },
    { type: 'square', from: 110, to: 60, at: 0.09, dur: 0.18, vol: 0.12 },
  ],
  sc_craft: [
    { type: 'square', from: 520, to: 260, dur: 0.08, vol: 0.1 },
    { type: 'sine', from: 1040, to: 780, at: 0.06, dur: 0.12, vol: 0.08 },
  ],
  sc_ui_confirm: [{ type: 'triangle', from: 660, to: 990, dur: 0.08, vol: 0.1 }],
};

const CHIMERA_WILDS_LITERALS: Record<string, SfxEventDef> = {
  cw_roll: [
    { type: 'square', from: 900, dur: 0.06, vol: 0.08 },
    { type: 'square', from: 650, at: 0.07, dur: 0.06, vol: 0.08 },
    { type: 'square', from: 400, at: 0.13, dur: 0.06, vol: 0.08 },
  ],
  cw_win: [
    { type: 'sine', from: 523, dur: 0.22, vol: 0.12 },
    { type: 'sine', from: 659, at: 0.09, dur: 0.22, vol: 0.12 },
    { type: 'sine', from: 784, at: 0.18, dur: 0.22, vol: 0.12 },
  ],
  cw_loss: [{ type: 'sawtooth', from: 220, to: 90, dur: 0.4, vol: 0.12 }],
};

describe('generated SFX tables equal the pre-move literals', () => {
  it('BUILTIN_SFX_EVENTS matches the old events.ts registry', () => {
    expect(BUILTIN_SFX_EVENTS).toEqual(BUILTIN_LITERALS);
  });

  it('SLITHER_ROGUE_SFX_EVENTS matches the old register() calls', () => {
    expect(SLITHER_ROGUE_SFX_EVENTS).toEqual(SLITHER_ROGUE_LITERALS);
  });

  it('SCRAPCRAWL_SFX_EVENTS matches the old register() calls', () => {
    expect(SCRAPCRAWL_SFX_EVENTS).toEqual(SCRAPCRAWL_LITERALS);
  });

  it('CHIMERA_WILDS_SFX_EVENTS matches the old register() calls', () => {
    expect(CHIMERA_WILDS_SFX_EVENTS).toEqual(CHIMERA_WILDS_LITERALS);
  });
});

describe('registered engines still expose the same events', () => {
  it('the shared singleton has every built-in event', () => {
    for (const name of Object.keys(BUILTIN_LITERALS)) {
      expect(sfx.has(name)).toBe(true);
    }
  });

  it('each game facade registers its generated events', () => {
    for (const name of Object.keys(SLITHER_ROGUE_LITERALS)) {
      expect(slitherSound.has(name)).toBe(true);
    }
    for (const name of Object.keys(SCRAPCRAWL_LITERALS)) {
      expect(scrapcrawlSound.has(name)).toBe(true);
    }
    for (const name of Object.keys(CHIMERA_WILDS_LITERALS)) {
      expect(chimeraWildsSound.has(name)).toBe(true);
    }
  });
});

describe('chimera scrapyard starter data', () => {
  it('ships the six starter events as unwired data', () => {
    expect(Object.keys(CHIMERA_SCRAPYARD_SFX_EVENTS)).toEqual([
      'select',
      'back',
      'hit',
      'break',
      'win',
      'lose',
    ]);
    for (const def of Object.values(CHIMERA_SCRAPYARD_SFX_EVENTS)) {
      expect(def.length).toBeGreaterThan(0);
    }
  });
});
