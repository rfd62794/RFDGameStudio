// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { Channel, Clip, Ease, Keyframe, Profile, WaveSet } from '../types';

export interface Entry { role: string; ch?: Channel; v: number }
export interface Gait { role: string; amp: number; phase: number; cycles?: number; ch?: Channel }
export interface Strike { role: string; wind: number; hit: number }

export interface Spec {
  head?: string;
  strike: Strike[];
  lunge: number;
  guard: Entry[];
  gait: Gait[];
  bob: number;
  bobCycles?: number;
  sway: Gait[];
  raise: Entry[];
  faint: { rotate: number; y: number; scale?: number; limbs: Entry[] };
  blink?: string;
}

type Tracks = Record<string, Keyframe[]>;

function kf(t: number, ch: Channel, v: number, ease?: Ease): Keyframe {
  return { t, [ch]: v, ...(ease ? { ease } : {}) } as Keyframe;
}

function track(tracks: Tracks, role: string, frames: Keyframe[]): void {
  const cur = tracks[role];
  if (!cur) { tracks[role] = frames; return; }
  // merge channels of the same role by time: keep each frame, channel tracks are sampled per channel
  tracks[role] = [...cur, ...frames].sort((a, b) => a.t - b.t);
}

function addWave(waves: Record<string, WaveSet>, role: string, ch: Channel, amp: number, cycles: number, phase = 0, jitter?: number): void {
  waves[role] = { ...(waves[role] ?? {}), [ch]: { amp, cycles, phase, ...(jitter ? { jitter } : {}) } };
}


function entryFrames(e: Entry, frames: [number, number, Ease?][]): Keyframe[] {
  return frames.map(([t, k, easeName]) => kf(t, e.ch ?? 'rotate', e.v * k, easeName));
}

export function buildSet(profile: Profile, s: Spec): { clips: Record<string, Clip>; } {
  const clips: Record<string, Clip> = {};
  const name = (n: string) => `${profile}/${n}`;

  // idle
  {
    const waves: Record<string, WaveSet> = {};
    addWave(waves, 'core', 'scale', 0.02, 1, 0, 0.1);
    addWave(waves, 'core', 'y', 0.8, 1, 0.25);
    if (s.head) addWave(waves, s.head, 'rotate', 2, 1, 0.25, 0.1);
    for (const w of s.sway) addWave(waves, w.role, w.ch ?? 'rotate', w.amp * 0.4, 1, w.phase);
    if (s.blink) addWave(waves, s.blink, 'rotate', 8, 1, 0);
    clips.idle = { clip: name('idle'), duration: 1.6, loop: true, waves };
  }
  // walk
  {
    const waves: Record<string, WaveSet> = {};
    for (const g of s.gait) addWave(waves, g.role, g.ch ?? 'rotate', g.amp, g.cycles ?? 1, g.phase);
    for (const w of s.sway) addWave(waves, w.role, w.ch ?? 'rotate', w.amp, w.cycles ?? 2, w.phase);
    addWave(waves, 'core', 'y', -s.bob, s.bobCycles ?? 2, 0);
    clips.walk = { clip: name('walk'), duration: 0.8, loop: true, waves };
  }
  // enter
  {
    const tracks: Tracks = {
      core: [
        { t: 0, y: -30, scale: 1 },
        { t: 0.6, y: 0, scale: 1, ease: 'in' },
        { t: 0.7, y: 0, scale: 0.9, ease: 'out' },
        { t: 1, y: 0, scale: 1, ease: 'overshoot' },
      ],
    };
    clips.enter = { clip: name('enter'), duration: 0.9, loop: false, tracks, events: [{ t: 0.6, name: 'land' }] };
  }
  // attack_melee
  {
    const tracks: Tracks = {};
    for (const st of s.strike) {
      track(tracks, st.role, [
        kf(0, 'rotate', 0), kf(0.3, 'rotate', st.wind, 'out'), kf(0.5, 'rotate', st.hit, 'in'), kf(1, 'rotate', 0, 'out'),
      ]);
    }
    track(tracks, 'core', [
      { t: 0, x: 0 }, { t: 0.3, x: -s.lunge * 0.3, ease: 'out' }, { t: 0.5, x: s.lunge, ease: 'in' }, { t: 1, x: 0, ease: 'out' },
    ]);
    clips.attack_melee = { clip: name('attack_melee'), duration: 0.6, loop: false, tracks, events: [{ t: 0.5, name: 'impact' }] };
  }
  // attack_ranged
  {
    const tracks: Tracks = {};
    for (const st of s.strike) {
      track(tracks, st.role, [
        kf(0, 'rotate', 0), kf(0.4, 'rotate', st.wind, 'out'), kf(0.55, 'rotate', st.hit * 0.5, 'overshoot'), kf(1, 'rotate', 0, 'inOut'),
      ]);
    }
    track(tracks, 'core', [
      { t: 0, rotate: 0 }, { t: 0.4, rotate: 3, ease: 'out' }, { t: 0.55, rotate: -4, ease: 'in' }, { t: 1, rotate: 0, ease: 'out' },
    ]);
    clips.attack_ranged = { clip: name('attack_ranged'), duration: 0.7, loop: false, tracks, events: [{ t: 0.55, name: 'release' }] };
  }
  // guard (loops, holds a braced pose)
  {
    const tracks: Tracks = {};
    for (const e of s.guard) track(tracks, e.role, [kf(0, e.ch ?? 'rotate', e.v), kf(1, e.ch ?? 'rotate', e.v)]);
    track(tracks, 'core', [{ t: 0, y: 2 }, { t: 1, y: 2 }]);
    const waves: Record<string, WaveSet> = {};
    addWave(waves, 'core', 'scale', 0.015, 2, 0);
    clips.guard = { clip: name('guard'), duration: 0.8, loop: true, tracks, waves };
  }
  // skill
  {
    const tracks: Tracks = {};
    const roles = s.raise.length ? s.raise : s.strike.map((x) => ({ role: x.role, v: x.wind }));
    for (const e of roles) {
      track(tracks, e.role, entryFrames(e, [[0, 0], [0.4, 1, 'overshoot'], [0.65, 1, 'linear'], [1, 0, 'inOut']]));
    }
    track(tracks, 'core', [
      { t: 0, scale: 1, y: 0 }, { t: 0.45, scale: 1.08, y: -3, ease: 'out' }, { t: 0.65, scale: 1.08, y: -3, ease: 'linear' }, { t: 1, scale: 1, y: 0, ease: 'inOut' },
    ]);
    clips.skill = { clip: name('skill'), duration: 0.9, loop: false, tracks, events: [{ t: 0.5, name: 'cast' }] };
  }
  // hit
  {
    const tracks: Tracks = {
      core: [
        { t: 0, x: 0, rotate: 0 }, { t: 0.2, x: -6, rotate: -8, ease: 'out' }, { t: 1, x: 0, rotate: 0, ease: 'out' },
      ],
    };
    if (s.head) track(tracks, s.head, [kf(0, 'rotate', 0), kf(0.2, 'rotate', 12, 'out'), kf(1, 'rotate', 0, 'out')]);
    clips.hit = { clip: name('hit'), duration: 0.35, loop: false, tracks, events: [{ t: 0, name: 'hit' }] };
  }
  // part_destroyed
  {
    const tracks: Tracks = {
      core: [{ t: 0, scale: 1 }, { t: 0.2, scale: 0.93, ease: 'out' }, { t: 1, scale: 1, ease: 'out' }],
    };
    const waves: Record<string, WaveSet> = {};
    addWave(waves, 'core', 'x', 2.5, 4, 0);
    addWave(waves, 'core', 'rotate', 3, 3, 0.25);
    clips.part_destroyed = { clip: name('part_destroyed'), duration: 0.6, loop: false, tracks, waves, events: [{ t: 0.1, name: 'break' }] };
  }
  // faint (holds its last pose)
  {
    const tracks: Tracks = {
      core: [
        { t: 0, rotate: 0, y: 0, scale: 1 },
        { t: 0.7, rotate: s.faint.rotate, y: s.faint.y, scale: s.faint.scale ?? 1, ease: 'in' },
        { t: 0.85, rotate: s.faint.rotate, y: s.faint.y - 2, scale: s.faint.scale ?? 1, ease: 'out' },
        { t: 1, rotate: s.faint.rotate, y: s.faint.y, scale: s.faint.scale ?? 1, ease: 'in' },
      ],
    };
    for (const e of s.faint.limbs) track(tracks, e.role, entryFrames(e, [[0, 0], [0.7, 1, 'out'], [1, 1, 'linear']]));
    clips.faint = { clip: name('faint'), duration: 1.0, loop: false, holdEnd: true, tracks, events: [{ t: 0.7, name: 'down' }] };
  }
  // victory
  {
    const tracks: Tracks = {};
    for (const e of s.raise) track(tracks, e.role, [kf(0, e.ch ?? 'rotate', e.v), kf(1, e.ch ?? 'rotate', e.v)]);
    const waves: Record<string, WaveSet> = {};
    for (const e of s.raise) if (!e.ch || e.ch === 'rotate') addWave(waves, e.role, 'rotate', 8, 2, 0);
    addWave(waves, 'core', 'y', -3, 2, 0);
    clips.victory = { clip: name('victory'), duration: 1.2, loop: true, tracks, waves, events: [{ t: 0.25, name: 'cheer' }] };
  }
  return { clips };
}

export function propSet(): Record<string, Clip> {
  const open: Clip = {
    clip: 'prop/open', duration: 0.6, loop: false, holdEnd: true,
    tracks: { lid: [kf(0, 'rotate', 0), kf(0.7, 'rotate', -105, 'overshoot'), kf(1, 'rotate', -100, 'out')] },
    events: [{ t: 0.6, name: 'open' }],
  };
  const close: Clip = {
    clip: 'prop/close', duration: 0.5, loop: false,
    tracks: { lid: [kf(0, 'rotate', -100), kf(0.8, 'rotate', 0, 'in'), kf(1, 'rotate', 0, 'out')] },
    events: [{ t: 0.8, name: 'shut' }],
  };
  const idle: Clip = {
    clip: 'prop/idle', duration: 2, loop: true,
    waves: { core: { scale: { amp: 0.01, cycles: 1, phase: 0 } } },
  };
  const shake: Clip = {
    clip: 'prop/shake', duration: 0.5, loop: false,
    tracks: { core: [{ t: 0, rotate: 0 }, { t: 1, rotate: 0 }] },
    waves: { core: { x: { amp: 3, cycles: 5, phase: 0 }, rotate: { amp: 4, cycles: 4, phase: 0 } }, lid: { rotate: { amp: 5, cycles: 6, phase: 0.25 } } },
    events: [{ t: 0.1, name: 'rattle' }],
  };
  return { idle, open, close, shake };
}
