// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/sfxRecipes: every Ready Hands name is a valid SfxEventDef; register works with SfxEngine and records without clobbering.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HARVEST_SFX, HARVEST_SFX_GAP, registerHarvestSfx } from '../src/ui/hud/sfxRecipes';
import { SfxEngine, BUILTIN_SFX_EVENTS } from '../src/engine/shared/sfx';
import type { SfxEventDef, SfxNote } from '../src/engine/shared/sfx/types';

const NAMES = [
  'start','pick','chop','rustle','slash','hit','down','crumble','coin',
  'hurt','campHit','feed','night','dusk','dawn','win','lose','tap',
];

const OVERLAPPING_BUILTINS = ['hit', 'coin', 'win', 'lose'] as const;

class FakeAudioParam {
  setValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

class FakeAudioContext {
  state = 'running';
  currentTime = 10;
  sampleRate = 8000;
  destination = {};
  oscillators: Array<{ type: string; frequency: FakeAudioParam }> = [];
  sources: Array<{ buffer: unknown }> = [];
  filters: Array<{ type: string; frequency: FakeAudioParam; Q: FakeAudioParam }> = [];

  createOscillator() {
    const osc = {
      type: '',
      frequency: new FakeAudioParam(),
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.oscillators.push(osc);
    return osc;
  }

  createGain() {
    return { gain: new FakeAudioParam(), connect: vi.fn() };
  }

  createBuffer(_channels: number, length: number, _rate: number) {
    return { getChannelData: () => new Float32Array(length) };
  }

  createBufferSource() {
    const src = { buffer: null as unknown, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    this.sources.push(src);
    return src;
  }

  createBiquadFilter() {
    const filter = {
      type: '',
      frequency: new FakeAudioParam(),
      Q: new FakeAudioParam(),
      connect: vi.fn(),
    };
    this.filters.push(filter);
    return filter;
  }
}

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
});

describe('registerHarvestSfx (SfxEngine)', () => {
  let createdContexts: FakeAudioContext[] = [];
  let hadWindow = false;
  let prevAudioContext: unknown;

  beforeEach(() => {
    createdContexts = [];
    hadWindow = typeof (globalThis as Record<string, unknown>).window !== 'undefined';
    if (!hadWindow) {
      (globalThis as Record<string, unknown>).window = {};
    }
    const w = (globalThis as Record<string, unknown>).window as Record<string, unknown>;
    prevAudioContext = w.AudioContext;
    w.AudioContext = class extends FakeAudioContext {
      constructor() {
        super();
        createdContexts.push(this);
      }
    };
  });

  afterEach(() => {
    const g = globalThis as Record<string, unknown>;
    if (!hadWindow) {
      delete g.window;
    } else {
      const w = g.window as Record<string, unknown>;
      if (prevAudioContext === undefined) delete w.AudioContext;
      else w.AudioContext = prevAudioContext;
    }
  });

  it('registers harvested recipes onto an SfxEngine instance and plays them', () => {
    const engine = new SfxEngine();
    const returned = registerHarvestSfx(engine);
    expect(returned).toBe(engine);
    for (const name of NAMES) {
      expect(engine.has(name), name).toBe(true);
    }

    engine.unlock();
    engine.play('pick'); // 1 noise burst + 1 square tone (420 -> 190 Hz)
    engine.play('dawn'); // 3 sine tones (523, 659, 784 Hz)
    expect(createdContexts).toHaveLength(1);
    expect(createdContexts[0].sources).toHaveLength(1);
    expect(createdContexts[0].filters).toHaveLength(1);
    expect(createdContexts[0].oscillators).toHaveLength(4);
    expect(createdContexts[0].oscillators[0].type).toBe('square');
    expect(createdContexts[0].oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(420, 10);
  });

  it('does not overwrite built-in or previously registered SFX names by default', () => {
    const engine = new SfxEngine();
    const customPick: SfxEventDef = [{ type: 'sine', from: 777, dur: 0.1, vol: 0.2 }];
    engine.register('pick', customPick);
    const registerSpy = vi.spyOn(engine, 'register');

    registerHarvestSfx(engine);

    const registeredNames = registerSpy.mock.calls.map(([name]) => name);
    for (const builtin of OVERLAPPING_BUILTINS) {
      expect(registeredNames).not.toContain(builtin);
    }
    expect(registeredNames).not.toContain('pick');
    expect(registeredNames).toContain('chop');
    expect(registeredNames).toContain('dawn');

    // Built-in `hit` (triangle 180Hz, no noise) and custom `pick` (sine 777Hz) remain intact.
    engine.unlock();
    engine.play('hit');
    engine.play('pick');
    expect(createdContexts[0].sources).toHaveLength(0);
    expect(createdContexts[0].oscillators).toHaveLength(2);
    expect(createdContexts[0].oscillators[0].type).toBe('triangle');
    expect(createdContexts[0].oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(180, 10);
    expect(createdContexts[0].oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(777, 10);
  });

  it('overwrites built-in and existing names when overwrite: true is passed', () => {
    const engine = new SfxEngine();
    const registerSpy = vi.spyOn(engine, 'register');

    registerHarvestSfx(engine, { overwrite: true });

    const registeredNames = registerSpy.mock.calls.map(([name]) => name);
    expect(registeredNames.sort()).toEqual([...NAMES].sort());

    // Harvest `hit` uses 1 noise burst + 1 square 240Hz tone.
    engine.unlock();
    engine.play('hit');
    expect(createdContexts[0].sources).toHaveLength(1);
    expect(createdContexts[0].oscillators[0].type).toBe('square');
    expect(createdContexts[0].oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(240, 10);
  });

  it('skips built-in names on a minimal { register } sink without has() unless overwrite: true', () => {
    const recorded = new Map<string, SfxEventDef>();
    registerHarvestSfx({ register: (name, def) => recorded.set(name, def) });
    for (const builtin of OVERLAPPING_BUILTINS) {
      expect(recorded.has(builtin)).toBe(false);
    }
    expect(recorded.has('pick')).toBe(true);

    registerHarvestSfx({ register: (name, def) => recorded.set(name, def) }, { overwrite: true });
    for (const builtin of OVERLAPPING_BUILTINS) {
      expect(recorded.has(builtin)).toBe(true);
    }
  });
});

describe('registerHarvestSfx (Record mode)', () => {
  it('adds the recipes without dropping existing names or built-ins', () => {
    const input = {
      ...BUILTIN_SFX_EVENTS,
      boom: [{ type: 'sine', from: 80, dur: 0.2, vol: 0.5 }] as SfxEventDef,
    };
    const ev = registerHarvestSfx(input);
    expect(ev.boom).toHaveLength(1);
    expect(ev.pick).toEqual(HARVEST_SFX.pick);
    expect(ev.hit).toBe(BUILTIN_SFX_EVENTS.hit);
    expect(ev.coin).toBe(BUILTIN_SFX_EVENTS.coin);
    expect(ev.win).toBe(BUILTIN_SFX_EVENTS.win);
    expect(ev.lose).toBe(BUILTIN_SFX_EVENTS.lose);
    expect(Object.prototype.hasOwnProperty.call(input, 'pick')).toBe(false);
  });

  it('overwrites matching keys in record mode when overwrite: true is passed', () => {
    const ev = registerHarvestSfx({ ...BUILTIN_SFX_EVENTS }, { overwrite: true });
    for (const builtin of OVERLAPPING_BUILTINS) {
      expect(ev[builtin]).toEqual(HARVEST_SFX[builtin]);
    }
  });
});
