// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import {
  PROFILES, SETS, DEMO_RIGS, evaluate, svgWorldTransforms, svgLocalTransforms, boneTransforms, boneInputs,
  bake, frameTime, worldMatrices, worldAngleZ, restPose, ANGLE_STEP,
} from '../src/engine/anim';

describe('anim: svg adapter', () => {
  it('rest pose places parts at their world rest pivots', () => {
    const rig = DEMO_RIGS.humanoid;
    const t = svgWorldTransforms(rig, restPose(rig));
    expect(t.core.transform).toBe('matrix(1 0 0 1 50 54)');
    expect(t.head.transform).toBe('matrix(1 0 0 1 50 38)');
  });
  it('local transforms nest: composing them equals the flat ones', () => {
    const rig = DEMO_RIGS.humanoid;
    const pose = evaluate(rig, SETS.humanoid.clips.attack_melee, 0.4);
    const flat = svgWorldTransforms(rig, pose);
    const local = svgLocalTransforms(rig, pose);
    const parse = (s: string) => s.replace('matrix(', '').replace(')', '').split(' ').map(Number);
    const mulAff = (a: number[], b: number[]) => [
      a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
    ];
    const world: Record<string, number[]> = {};
    for (const j of rig.joints) {
      const l = parse(local[j.id].transform);
      world[j.id] = j.parent ? mulAff(world[j.parent], l) : l;
      parse(flat[j.id].transform).forEach((v, i) => expect(world[j.id][i]).toBeCloseTo(v, 1));
    }
  });
  it('hidden parts are flagged', () => {
    const rig = DEMO_RIGS.bird;
    const pose = restPose(rig);
    pose.wing_l.visible = false;
    expect(svgWorldTransforms(rig, pose).wing_l.visible).toBe(false);
  });
});

describe('anim: bone adapter', () => {
  it('gives parents-first bones with unit quaternions and rest positions', () => {
    for (const p of PROFILES) {
      const rig = DEMO_RIGS[p];
      const bones = boneTransforms(rig, evaluate(rig, SETS[p].clips.idle, 0.2));
      expect(bones.map((b) => b.id)).toEqual(boneInputs(rig).map((b) => b.id));
      for (const b of bones) {
        const n = Math.hypot(...b.rotation);
        expect(n).toBeCloseTo(1, 3);
      }
    }
  });
  it('encodes a 90 degree screen rotation as a z quaternion', () => {
    const rig = DEMO_RIGS.humanoid;
    const pose = restPose(rig);
    pose.arm_r.rotate.z = 90;
    const b = boneTransforms(rig, pose).find((x) => x.id === 'arm_r')!;
    expect(b.rotation[2]).toBeCloseTo(Math.SQRT1_2, 3);
    expect(b.rotation[3]).toBeCloseTo(Math.SQRT1_2, 3);
    expect(b.position).toEqual([12, -12, 0]);
  });
  it('uses all three axes', () => {
    const rig = DEMO_RIGS.humanoid;
    const pose = restPose(rig);
    pose.head.rotate.y = 90;
    const q = boneTransforms(rig, pose).find((x) => x.id === 'head')!.rotation;
    expect(q[1]).toBeCloseTo(Math.SQRT1_2, 3);
  });
});

describe('anim: bake', () => {
  it('q0 translates only; q1 adds 15 degree angles; q2 adds scale', () => {
    const rig = DEMO_RIGS.humanoid;
    const clip = SETS.humanoid.clips.attack_melee;
    const q0 = bake(rig, clip, 12, 0);
    const q1 = bake(rig, clip, 12, 1);
    const q2 = bake(rig, clip, 12, 2);
    expect(q0.frames[0].angle).toBeUndefined();
    expect(q1.frames[3].angle).toBeDefined();
    expect(q1.frames.flatMap((f) => f.angle!).every((a) => Math.abs(a / ANGLE_STEP - Math.round(a / ANGLE_STEP)) < 1e-9)).toBe(true);
    expect(q2.frames[0].sx).toBeDefined();
  });
  it('tables match the evaluator within one step', () => {
    for (const p of PROFILES) {
      const rig = DEMO_RIGS[p];
      for (const clip of Object.values(SETS[p].clips)) {
        const baked = bake(rig, clip, 12, 2, 5);
        const rest = worldMatrices(rig, restPose(rig));
        baked.frames.forEach((f, i) => {
          const w = worldMatrices(rig, evaluate(rig, clip, frameTime(clip, baked.frameCount, i), 5));
          rig.joints.forEach((j, idx) => {
            expect(Math.abs(f.dx[idx] - (w[j.id][12] - rest[j.id][12])), `${clip.clip} dx`).toBeLessThanOrEqual(0.5 + 1e-9);
            expect(Math.abs(f.dy[idx] - (w[j.id][13] - rest[j.id][13])), `${clip.clip} dy`).toBeLessThanOrEqual(0.5 + 1e-9);
            let d = Math.abs(f.angle![idx] - worldAngleZ(w[j.id]));
            d = Math.min(d, 360 - d);
            expect(d, `${clip.clip} angle`).toBeLessThanOrEqual(ANGLE_STEP / 2 + 1e-6);
          });
        });
      }
    }
  });
  it('places events on frames, once, and loops do not repeat frame 0 at the end', () => {
    const rig = DEMO_RIGS.humanoid;
    const melee = bake(rig, SETS.humanoid.clips.attack_melee, 20, 1);
    const all = Object.values(melee.events).flat();
    expect(all).toEqual(['impact']);
    const frame = Number(Object.keys(melee.events)[0]);
    expect(frameTime(SETS.humanoid.clips.attack_melee, melee.frameCount, frame)).toBeGreaterThanOrEqual(0.5);
    const walk = bake(rig, SETS.humanoid.clips.walk, 10, 1);
    expect(frameTime(SETS.humanoid.clips.walk, walk.frameCount, walk.frameCount - 1)).toBeLessThan(1);
  });
  it('is deterministic and serialisable', () => {
    const rig = DEMO_RIGS.quadruped;
    const a = bake(rig, SETS.quadruped.clips.walk, 12, 1, 4);
    expect(JSON.parse(JSON.stringify(a))).toEqual(bake(rig, SETS.quadruped.clips.walk, 12, 1, 4));
  });
});
