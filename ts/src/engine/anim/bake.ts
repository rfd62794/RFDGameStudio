// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { evaluate } from './evaluate';
import { worldAngleZ, worldMatrices } from './math';
import type { Clip, Rig } from './types';

export type BakeQuality = 0 | 1 | 2;

export const ANGLE_STEP = 15;

export interface BakedPart {
  id: string;
  role: string;
  parent: string | null;
  /** rest pivot in design units, so a host can place the part at rest + (dx, dy) */
  rest: [number, number];
}

export interface BakedFrame {
  /** world displacement of each part's pivot from rest, whole design units, per part index */
  dx: number[];
  dy: number[];
  /** q1+: world rotation about the screen axis in degrees, a multiple of 15 */
  angle?: number[];
  /** q2: world scale (x, y) rounded to 0.05 */
  sx?: number[];
  sy?: number[];
  /** indices of hidden parts */
  hidden?: number[];
}

export interface BakedClip {
  clip: string;
  fps: number;
  quality: BakeQuality;
  loop: boolean;
  frameCount: number;
  parts: BakedPart[];
  frames: BakedFrame[];
  /** frame index to event names */
  events: Record<number, string[]>;
}

export function frameTime(clip: Clip, frameCount: number, index: number): number {
  if (clip.loop) return index / frameCount;
  return frameCount <= 1 ? 0 : index / (frameCount - 1);
}

export function bakedFrameCount(clip: Clip, fps: number): number {
  return Math.max(2, Math.round(clip.duration * fps));
}

const snap = (v: number, step: number) => {
  const s = Math.round(v / step) * step;
  return Object.is(s, -0) ? 0 : s;
};

/**
 * Flat frame table for native hosts. A host reads it and draws each part at
 * rest + (dx, dy), turned by `angle` about its own pivot. No hierarchy math needed.
 * q0: translation only. q1: adds angles (15 degree steps). q2: adds scale.
 */
export function bake(rig: Rig, clip: Clip, fps: number, quality: BakeQuality, seed = 0): BakedClip {
  const frameCount = bakedFrameCount(clip, fps);
  const parts: BakedPart[] = rig.joints.map((j) => ({ id: j.id, role: j.role, parent: j.parent, rest: [j.pivot.x, j.pivot.y] }));
  const restW = worldMatrices(rig, evaluate(rig, { clip: 'rest', duration: 1, loop: false }, 0));
  const frames: BakedFrame[] = [];
  const events: Record<number, string[]> = {};
  for (let i = 0; i < frameCount; i++) {
    const t = frameTime(clip, frameCount, i);
    const pose = evaluate(rig, clip, t, seed);
    const w = worldMatrices(rig, pose);
    const f: BakedFrame = { dx: [], dy: [] };
    if (quality >= 1) f.angle = [];
    if (quality >= 2) { f.sx = []; f.sy = []; }
    const hidden: number[] = [];
    rig.joints.forEach((j, idx) => {
      f.dx.push(Math.round(w[j.id][12] - restW[j.id][12]));
      f.dy.push(Math.round(w[j.id][13] - restW[j.id][13]));
      if (f.angle) f.angle.push(snap(worldAngleZ(w[j.id]), ANGLE_STEP));
      if (f.sx && f.sy) {
        f.sx.push(snap(Math.hypot(w[j.id][0], w[j.id][1]), 0.05));
        f.sy.push(snap(Math.hypot(w[j.id][4], w[j.id][5]), 0.05));
      }
      if (!pose[j.id].visible) hidden.push(idx);
    });
    if (hidden.length) f.hidden = hidden;
    frames.push(f);
  }
  for (const e of clip.events ?? []) {
    // the frame whose time is closest at-or-after the event
    let idx = 0;
    for (let i = 0; i < frameCount; i++) { if (frameTime(clip, frameCount, i) >= e.t - 1e-9) { idx = i; break; } idx = i; }
    (events[idx] ??= []).push(e.name);
  }
  return { clip: clip.clip, fps, quality, loop: clip.loop, frameCount, parts, frames, events };
}
