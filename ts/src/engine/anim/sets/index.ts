// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { ClipSet, Profile } from '../types';
import { buildSet, propSet, type Spec } from './builders';


const humanoid: Spec = {
  head: 'head',
  strike: [{ role: 'arm_r', wind: 55, hit: -90 }, { role: 'hand_r', wind: 10, hit: -10 }],
  lunge: 6,
  guard: [{ role: 'arm_l', v: -80 }, { role: 'arm_r', v: -80 }, { role: 'hand_l', v: -20 }, { role: 'hand_r', v: -20 }],
  gait: [
    { role: 'leg_l', amp: 28, phase: 0 }, { role: 'leg_r', amp: 28, phase: 0.5 },
    { role: 'arm_l', amp: 20, phase: 0.5 }, { role: 'arm_r', amp: 20, phase: 0 },
  ],
  bob: 1.5,
  sway: [],
  raise: [{ role: 'arm_r', v: -150 }, { role: 'arm_l', v: 150 }],
  faint: { rotate: 85, y: 28, limbs: [{ role: 'arm_l', v: 30 }, { role: 'arm_r', v: -30 }, { role: 'head', v: 20 }] },
};

const quadruped: Spec = {
  head: 'head',
  strike: [{ role: 'head', wind: -25, hit: 35 }, { role: 'jaw', wind: 25, hit: -5 }],
  lunge: 8,
  guard: [{ role: 'head', v: 15 }, { role: 'leg_fl', v: -10 }, { role: 'leg_fr', v: -10 }],
  gait: [
    { role: 'leg_fl', amp: 25, phase: 0 }, { role: 'leg_br', amp: 25, phase: 0 },
    { role: 'leg_fr', amp: 25, phase: 0.5 }, { role: 'leg_bl', amp: 25, phase: 0.5 },
  ],
  bob: 1.2,
  sway: [{ role: 'tail', amp: 10, phase: 0.25, cycles: 2 }],
  raise: [{ role: 'head', v: -30 }, { role: 'leg_fl', v: -50 }, { role: 'leg_fr', v: -50 }],
  faint: { rotate: 12, y: 12, limbs: [{ role: 'head', v: 30 }, { role: 'leg_fl', v: -60 }, { role: 'leg_fr', v: -60 }, { role: 'tail', v: 20 }] },
};

const bird: Spec = {
  head: 'head',
  strike: [{ role: 'head', wind: -30, hit: 40 }],
  lunge: 5,
  guard: [{ role: 'wing_l', v: 50 }, { role: 'wing_r', v: -50 }],
  gait: [{ role: 'leg_l', amp: 30, phase: 0 }, { role: 'leg_r', amp: 30, phase: 0.5 }, { role: 'head', amp: 6, phase: 0.25, cycles: 2 }],
  bob: 2,
  sway: [{ role: 'tail', amp: 8, phase: 0.25, cycles: 2 }],
  raise: [{ role: 'wing_l', v: 130 }, { role: 'wing_r', v: -130 }],
  faint: { rotate: 80, y: 24, limbs: [{ role: 'wing_l', v: 20 }, { role: 'wing_r', v: -20 }, { role: 'head', v: 25 }] },
};

const fish: Spec = {
  head: 'head',
  strike: [{ role: 'head', wind: -12, hit: 18 }, { role: 'jaw', wind: 35, hit: 0 }],
  lunge: 10,
  guard: [{ role: 'fin', v: -25 }, { role: 'tail', v: 10 }],
  gait: [{ role: 'tail', amp: 18, phase: 0, cycles: 2 }, { role: 'fin', amp: 8, phase: 0.25, cycles: 2 }],
  bob: 1.5,
  bobCycles: 1,
  sway: [],
  raise: [{ role: 'head', v: -20 }, { role: 'tail', v: 20 }],
  faint: { rotate: 170, y: -6, limbs: [{ role: 'tail', v: 10 }, { role: 'fin', v: 15 }] },
};

const serpent: Spec = {
  head: 'head',
  strike: [{ role: 'head', wind: -20, hit: 30 }, { role: 'jaw', wind: 30, hit: 0 }],
  lunge: 10,
  guard: [
    { role: 'segment_1', v: 30 }, { role: 'segment_2', v: -30 }, { role: 'segment_3', v: 30 }, { role: 'segment_4', v: -30 }, { role: 'head', v: -15 },
  ],
  gait: [
    { role: 'segment_1', amp: 14, phase: 0 }, { role: 'segment_2', amp: 14, phase: 0.18 },
    { role: 'segment_3', amp: 14, phase: 0.36 }, { role: 'segment_4', amp: 14, phase: 0.54 }, { role: 'tail', amp: 18, phase: 0.72 },
  ],
  bob: 0.8,
  sway: [],
  raise: [{ role: 'head', v: -40 }, { role: 'segment_1', v: -20 }],
  faint: { rotate: 10, y: 14, limbs: [{ role: 'head', v: 40 }, { role: 'segment_2', v: 25 }, { role: 'segment_3', v: -25 }, { role: 'tail', v: 20 }] },
};

const blob: Spec = {
  head: 'head',
  strike: [{ role: 'jaw', wind: 40, hit: -5 }, { role: 'head', wind: -10, hit: 12 }],
  lunge: 10,
  guard: [{ role: 'head', v: 10 }, { role: 'core', ch: 'scale', v: 0.92 }],
  gait: [{ role: 'core', ch: 'scale', amp: 0.06, phase: 0.25, cycles: 2 }],
  bob: 6,
  sway: [],
  raise: [{ role: 'head', v: -10 }, { role: 'jaw', v: 25 }],
  faint: { rotate: 0, y: 9, scale: 0.5, limbs: [{ role: 'lid', v: 20 }, { role: 'jaw', v: 10 }] },
  blink: 'lid',
};

const SPECS: Record<Exclude<Profile, 'prop'>, Spec> = { humanoid, quadruped, bird, fish, serpent, blob };

const ALIASES: Partial<Record<Profile, Record<string, string>>> = {
  fish: { enter: 'walk' },
  serpent: { enter: 'walk' },
  blob: { attack_ranged: 'skill' },
};

export function buildProfileSet(profile: Profile): ClipSet {
  if (profile === 'prop') return { profile, clips: propSet() };
  const { clips } = buildSet(profile, SPECS[profile]);
  const aliases = ALIASES[profile];
  if (aliases) for (const k of Object.keys(aliases)) delete clips[k];
  return { profile, clips, ...(aliases ? { aliases } : {}) };
}

export const SETS: Record<Profile, ClipSet> = {
  humanoid: buildProfileSet('humanoid'),
  quadruped: buildProfileSet('quadruped'),
  bird: buildProfileSet('bird'),
  fish: buildProfileSet('fish'),
  serpent: buildProfileSet('serpent'),
  blob: buildProfileSet('blob'),
  prop: buildProfileSet('prop'),
};

