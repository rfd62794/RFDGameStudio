// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { hashStringToSeed, mulberry32 } from '../shared/seededRandom';
import { ease } from './easing';
import type {
  Channel, Clip, ClipEvent, ClipSet, JointPose, Keyframe, PartStates, Pose, Rig,
} from './types';
import { resolveClip } from './schema';

export function restJoint(): JointPose {
  return {
    rotate: { x: 0, y: 0, z: 0 },
    translate: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    visible: true,
  };
}

export function restPose(rig: Rig): Pose {
  const pose: Pose = {};
  for (const j of rig.joints) pose[j.id] = restJoint();
  return pose;
}

function sampleTrack(kfs: Keyframe[], ch: Channel, t: number): number | undefined {
  const pts = kfs.filter((k) => typeof k[ch] === 'number');
  if (pts.length === 0) return undefined;
  if (t <= pts[0].t) return pts[0][ch] as number;
  const last = pts[pts.length - 1];
  if (t >= last.t) return last[ch] as number;
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i];
    if (t <= b.t) {
      const a = pts[i - 1];
      const span = b.t - a.t;
      const u = span <= 0 ? 1 : (t - a.t) / span;
      const av = a[ch] as number;
      return av + ((b[ch] as number) - av) * ease(b.ease, u);
    }
  }
  return last[ch] as number;
}

function applyChannel(p: JointPose, ch: Channel, v: number, additive: boolean): void {
  switch (ch) {
    case 'rotate': p.rotate.z += v; break;
    case 'rotateX': p.rotate.x += v; break;
    case 'rotateY': p.rotate.y += v; break;
    case 'x': p.translate.x += v; break;
    case 'y': p.translate.y += v; break;
    case 'z': p.translate.z += v; break;
    case 'scale':
      // scale is a multiplier on the rest scale: additive layering multiplies
      void additive;
      p.scale.x *= v; p.scale.y *= v; p.scale.z *= v; break;
  }
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Add one clip's contribution at normalized time t onto `into` (which is mutated). */
function accumulate(rig: Rig, clip: Clip, t: number, seed: number, into: Pose): void {
  const tt = clamp01(t);
  const roleToJoint = new Map(rig.joints.map((j) => [j.role, j.id]));
  for (const [role, kfs] of Object.entries(clip.tracks ?? {})) {
    const id = roleToJoint.get(role);
    if (!id) continue;
    for (const ch of ['rotate', 'rotateX', 'rotateY', 'x', 'y', 'z', 'scale'] as Channel[]) {
      const v = sampleTrack(kfs, ch, tt);
      if (v !== undefined) applyChannel(into[id], ch, v, true);
    }
  }
  for (const [role, ws] of Object.entries(clip.waves ?? {})) {
    const id = roleToJoint.get(role);
    if (!id) continue;
    for (const [ch, w] of Object.entries(ws) as [Channel, NonNullable<typeof ws[Channel]>][]) {
      let phase = w.phase ?? 0;
      if (w.jitter) phase += (mulberry32(hashStringToSeed(`${seed}:${role}:${ch}`))() - 0.5) * w.jitter;
      const v = w.amp * Math.sin(2 * Math.PI * (w.cycles * tt + phase));
      // scale waves ripple around 1
      applyChannel(into[id], ch, ch === 'scale' ? 1 + v : v, true);
    }
  }
}

/**
 * Pure evaluation of one clip at normalized time t (0..1). Same inputs, same output;
 * the rig and clip are never modified.
 */
export function evaluate(rig: Rig, clip: Clip, t: number, seed = 0): Pose {
  const pose = restPose(rig);
  accumulate(rig, clip, t, seed, pose);
  return pose;
}

/** Events with from < t <= to (a one-shot's events fire once when time passes them). t=0 events fire on the first call when `inclusiveStart`. */
export function eventsBetween(clip: Clip, from: number, to: number, inclusiveStart = false): ClipEvent[] {
  return (clip.events ?? []).filter((e) => (inclusiveStart ? e.t >= from : e.t > from) && e.t <= to);
}

const DROOP_DEG = 70;

/** Droop or hide parts. Clips keep running; a drooped part hangs and only keeps a fraction of its motion. */
export function applyPartStates(rig: Rig, pose: Pose, states: PartStates): Pose {
  const out: Pose = {};
  for (const j of rig.joints) {
    const src = pose[j.id];
    const p: JointPose = {
      rotate: { ...src.rotate }, translate: { ...src.translate }, scale: { ...src.scale }, visible: src.visible,
    };
    const st = states[j.role] ?? 'ok';
    if (st === 'hidden') p.visible = false;
    else if (st === 'drooped') {
      const side = /_(l|fl|bl)$/.test(j.role) ? -1 : 1;
      p.rotate.z = side * DROOP_DEG + src.rotate.z * 0.15;
      p.translate.x *= 0.25;
      p.translate.y *= 0.25;
    }
    out[j.id] = p;
  }
  return out;
}

export interface MixerShot { clip: Clip; time: number; fired: number }

export interface MixerResult { pose: Pose; events: ClipEvent[] }

/**
 * One looping base clip plus one-shot clips layered additively over it.
 * The mixer owns its own timing state; evaluate() stays pure.
 */
export class Mixer {
  private base: Clip | null = null;
  private baseTime = 0;
  private shots: MixerShot[] = [];
  private states: PartStates = {};

  constructor(private readonly rig: Rig, private readonly set: ClipSet, private readonly seed = 0) {}

  setBase(name: string): void {
    const clip = resolveClip(this.set, name);
    if (!clip) throw new Error(`no clip '${name}' for profile ${this.set.profile}`);
    if (this.base === clip) return;
    this.base = clip;
    this.baseTime = 0;
  }

  play(name: string): void {
    const clip = resolveClip(this.set, name);
    if (!clip) throw new Error(`no clip '${name}' for profile ${this.set.profile}`);
    this.shots = this.shots.filter((s) => s.clip !== clip);
    this.shots.push({ clip, time: 0, fired: -1 });
  }

  clearShots(): void {
    this.shots = [];
  }

  setPartState(role: string, state: PartStates[string]): void {
    this.states = { ...this.states, [role]: state };
  }

  get activeShots(): string[] {
    return this.shots.map((s) => s.clip.clip);
  }

  update(dt: number): MixerResult {
    const pose = restPose(this.rig);
    const events: ClipEvent[] = [];
    if (this.base) {
      this.baseTime += dt;
      const t = this.base.loop
        ? (this.baseTime / this.base.duration) % 1
        : clamp01(this.baseTime / this.base.duration);
      accumulate(this.rig, this.base, t, this.seed, pose);
    }
    const alive: MixerShot[] = [];
    for (const s of this.shots) {
      const prevT = s.time / s.clip.duration;
      s.time += dt;
      const t = clamp01(s.time / s.clip.duration);
      accumulate(this.rig, s.clip, t, this.seed, pose);
      for (const e of eventsBetween(s.clip, prevT, t, s.fired < 0)) events.push(e);
      s.fired = t;
      if (s.time < s.clip.duration || s.clip.holdEnd) alive.push(s);
    }
    this.shots = alive;
    return { pose: applyPartStates(this.rig, pose, this.states), events };
  }
}
