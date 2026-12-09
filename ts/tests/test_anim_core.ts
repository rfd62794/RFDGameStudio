// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import {
  PROFILES, SETS, DEMO_RIGS, evaluate, requiredClipsFor, resolveClip, worldMatrices, transformPoint,
  Mixer, applyPartStates, restPose, loadClipYaml, loadRigYaml, AnimSchemaError, ease, parseClip,
  type Clip, type Profile, type Rig,
} from '../src/engine/anim';

const allClips = (p: Profile): Clip[] => Object.values(SETS[p].clips);
const samples = Array.from({ length: 21 }, (_, i) => i / 20);

describe('anim: schema and loader', () => {
  it('loads the documented YAML clip format', () => {
    const c = loadClipYaml(`
clip: humanoid/attack_melee
duration: 0.6
loop: false
tracks:
  arm_r:
    - {t: 0.0, rotate: 0}
    - {t: 0.35, rotate: -70, ease: out}
    - {t: 1.0, rotate: 0}
waves:
  head: {rotate: {amp: 2, cycles: 1, phase: 0.25}}
events:
  - {t: 0.5, name: impact}
`);
    expect(c.duration).toBe(0.6);
    expect(c.events?.[0].name).toBe('impact');
  });
  it('rejects bad clips with every problem listed', () => {
    expect(() => parseClip({ clip: 'x', duration: -1, loop: true, tracks: { wing_q: [{ t: 2, rotate: 1 }] } })).toThrow(AnimSchemaError);
    try { parseClip({ clip: 'x', duration: 1, loop: true, waves: { core: { y: { amp: 1, cycles: 1.5 } } } }); } catch (e) {
      expect((e as AnimSchemaError).problems[0]).toMatch(/whole cycles/);
    }
  });
  it('loads a rig from YAML and rejects a role used twice', () => {
    const rig = loadRigYaml(`
id: r
profile: blob
box: {w: 100, h: 100}
joints:
  - {id: core, role: core, parent: null, pivot: {x: 50, y: 50}}
  - {id: head, role: head, parent: core, pivot: {x: 0, y: -10}}
`);
    expect(rig.joints).toHaveLength(2);
    expect(() => loadRigYaml(`
id: r
profile: blob
box: {w: 1, h: 1}
joints:
  - {id: a, role: core, parent: null, pivot: {x: 0, y: 0}}
  - {id: b, role: core, parent: a, pivot: {x: 0, y: 0}}
`)).toThrow(/twice/);
  });
  it('all built-in clips pass the schema', () => {
    for (const p of PROFILES) for (const c of allClips(p)) expect(() => parseClip(c)).not.toThrow();
  });
});

describe('anim: easing', () => {
  it('hits 0 and 1 at the ends for every curve', () => {
    for (const k of ['linear', 'in', 'out', 'inOut', 'overshoot'] as const) {
      expect(ease(k, 0)).toBeCloseTo(0, 9);
      expect(ease(k, 1)).toBeCloseTo(1, 9);
    }
  });
  it('hold steps at the end, overshoot exceeds 1', () => {
    expect(ease('hold', 0.99)).toBe(0);
    expect(ease('hold', 1)).toBe(1);
    expect(Math.max(...samples.map((u) => ease('overshoot', u)))).toBeGreaterThan(1);
  });
});

describe('anim: evaluate', () => {
  it('same inputs give same output and inputs are not mutated', () => {
    for (const p of PROFILES) {
      const rig = DEMO_RIGS[p];
      const rigJson = JSON.stringify(rig);
      for (const c of allClips(p)) {
        const clipJson = JSON.stringify(c);
        for (const t of samples) {
          expect(evaluate(rig, c, t, 7)).toEqual(evaluate(rig, c, t, 7));
        }
        expect(JSON.stringify(c)).toBe(clipJson);
      }
      expect(JSON.stringify(rig)).toBe(rigJson);
    }
  });
  it('seed changes jittered idle phase but stays deterministic', () => {
    const rig = DEMO_RIGS.humanoid;
    const idle = SETS.humanoid.clips.idle;
    expect(evaluate(rig, idle, 0.3, 1)).not.toEqual(evaluate(rig, idle, 0.3, 2));
  });
  it('every loop matches at t=0 and t=1', () => {
    for (const p of PROFILES) for (const c of allClips(p).filter((x) => x.loop)) {
      const a = evaluate(DEMO_RIGS[p], c, 0, 3);
      const b = evaluate(DEMO_RIGS[p], c, 1, 3);
      for (const id of Object.keys(a)) {
        for (const k of ['rotate', 'translate', 'scale'] as const) {
          for (const ax of ['x', 'y', 'z'] as const) expect(b[id][k][ax]).toBeCloseTo(a[id][k][ax], 9);
        }
      }
    }
  });
  it('a rig lacking a role ignores that track', () => {
    const rig: Rig = { ...DEMO_RIGS.humanoid, joints: DEMO_RIGS.humanoid.joints.filter((j) => j.role === 'core') };
    expect(() => evaluate(rig, SETS.humanoid.clips.attack_melee, 0.5)).not.toThrow();
  });
});

describe('anim: sets', () => {
  it('every profile has every required clip (own or aliased)', () => {
    for (const p of PROFILES) for (const n of requiredClipsFor(p)) {
      expect(resolveClip(SETS[p], n), `${p}/${n}`).toBeDefined();
    }
  });
  it('every clip only uses roles the demo rig has', () => {
    for (const p of PROFILES) {
      const roles = new Set(DEMO_RIGS[p].joints.map((j) => j.role));
      for (const c of allClips(p)) {
        for (const r of [...Object.keys(c.tracks ?? {}), ...Object.keys(c.waves ?? {})]) expect(roles.has(r), `${c.clip} ${r}`).toBe(true);
      }
    }
  });
  it('aliases point at real clips', () => {
    for (const p of PROFILES) for (const [from, to] of Object.entries(SETS[p].aliases ?? {})) {
      expect(SETS[p].clips[from]).toBeUndefined();
      expect(SETS[p].clips[to]).toBeDefined();
    }
  });
});

describe('anim: hierarchy and bounds', () => {
  it('child pivots follow parents in sampled frames', () => {
    const rig = DEMO_RIGS.humanoid;
    for (const c of allClips('humanoid')) for (const t of samples) {
      const pose = evaluate(rig, c, t, 1);
      const w = worldMatrices(rig, pose);
      for (const j of rig.joints) {
        if (!j.parent) continue;
        // independent check: child world pivot = parent world matrix applied to child's pivot + translate
        const tr = pose[j.id].translate;
        const [px, py] = transformPoint(w[j.parent], j.pivot.x + tr.x, j.pivot.y + tr.y);
        expect(w[j.id][12]).toBeCloseTo(px, 6);
        expect(w[j.id][13]).toBeCloseTo(py, 6);
      }
    }
  });
  it('a rotated parent carries its child by the analytic rotation', () => {
    const rig = DEMO_RIGS.humanoid;
    const pose = restPose(rig);
    pose.arm_r.rotate.z = 90;
    const w = worldMatrices(rig, pose);
    const arm = rig.joints.find((j) => j.id === 'arm_r')!;
    const hand = rig.joints.find((j) => j.id === 'hand_r')!;
    // hand pivot (0,16) rotated 90 degrees clockwise on screen becomes (-16, 0)
    expect(w.hand_r[12]).toBeCloseTo(50 + arm.pivot.x - hand.pivot.y, 6);
    expect(w.hand_r[13]).toBeCloseTo(54 + arm.pivot.y, 6);
  });
  it('parts stay within the design box plus 10 percent', () => {
    for (const p of PROFILES) {
      const rig = DEMO_RIGS[p];
      for (const c of allClips(p)) for (const t of samples) {
        const w = worldMatrices(rig, evaluate(rig, c, t, 1));
        for (const j of rig.joints) {
          const pts = [[0, 0], [j.tip?.x ?? 0, j.tip?.y ?? 0]];
          for (const [lx, ly] of pts) {
            const [x, y] = transformPoint(w[j.id], lx, ly);
            const msg = `${c.clip} t=${t} ${j.id}`;
            expect(x, msg).toBeGreaterThanOrEqual(-0.1 * rig.box.w);
            expect(x, msg).toBeLessThanOrEqual(1.1 * rig.box.w);
            expect(y, msg).toBeGreaterThanOrEqual(-0.1 * rig.box.h);
            expect(y, msg).toBeLessThanOrEqual(1.1 * rig.box.h);
          }
        }
      }
    }
  });
});

describe('anim: part states', () => {
  it('hides and droops parts while clips continue', () => {
    const rig = DEMO_RIGS.humanoid;
    const pose = evaluate(rig, SETS.humanoid.clips.attack_melee, 0.5);
    const out = applyPartStates(rig, pose, { arm_l: 'drooped', head: 'hidden' });
    expect(out.head.visible).toBe(false);
    expect(Math.abs(out.arm_l.rotate.z)).toBeGreaterThan(60);
    expect(out.arm_r).toEqual(pose.arm_r);
    expect(pose.head.visible).toBe(true);
  });
  it('mixer keeps animating other parts while a part is destroyed', () => {
    const m = new Mixer(DEMO_RIGS.humanoid, SETS.humanoid, 1);
    m.setBase('walk');
    m.setPartState('arm_l', 'hidden');
    const a = m.update(0.1).pose;
    const b = m.update(0.1).pose;
    expect(a.arm_l.visible).toBe(false);
    expect(a.leg_l.rotate.z).not.toBe(b.leg_l.rotate.z);
  });
});

describe('anim: mixer and events', () => {
  it('events fire once per one-shot', () => {
    for (const p of PROFILES) {
      const set = SETS[p];
      for (const name of requiredClipsFor(p)) {
        const clip = resolveClip(set, name)!;
        if (clip.loop || !clip.events?.length) continue;
        const m = new Mixer(DEMO_RIGS[p], set, 1);
        m.setBase('idle');
        m.play(name);
        const fired: string[] = [];
        for (let i = 0; i < 200; i++) fired.push(...m.update(0.02).events.map((e) => e.name));
        expect(fired.sort(), `${p}/${name}`).toEqual(clip.events.map((e) => e.name).sort());
      }
    }
  });
  it('a one-shot layers over the base and is removed afterwards, except holdEnd', () => {
    const m = new Mixer(DEMO_RIGS.humanoid, SETS.humanoid, 1);
    m.setBase('idle');
    const base = m.update(0.01).pose;
    m.play('attack_melee');
    const mid = m.update(0.29).pose;
    expect(mid.arm_r.rotate.z).not.toBe(base.arm_r.rotate.z);
    for (let i = 0; i < 40; i++) m.update(0.02);
    expect(m.activeShots).toEqual([]);
    m.play('faint');
    for (let i = 0; i < 80; i++) m.update(0.02);
    expect(m.activeShots).toEqual(['humanoid/faint']);
    expect(m.update(0.02).pose.core.rotate.z).toBeCloseTo(85, 3);
  });
});
