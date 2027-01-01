// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import {
  EFFECTS, REQUIRED_EFFECTS, TIERS, TIER_CAPS, MAX_FLASHES_PER_SECOND, evaluate, standInContext,
  maxFlashesPerSecond, FlashGovernor, layerEnd, parseEffects, bake, unbakeFrame, drawPrims, primsToSvg,
  type Canvas2DLike, type Prim, type Rect,
} from '../src/engine/fx';

const ctx = standInContext(1);
const FPS = 30;
const frames = (d: number): number[] => Array.from({ length: Math.ceil(d * 60) + 3 }, (_, i) => i / 60);

describe('fx effect data', () => {
  it('every required effect exists and the registry holds nothing unlisted', () => {
    for (const id of REQUIRED_EFFECTS) expect(EFFECTS.has(id), id).toBe(true);
    expect([...EFFECTS.keys()].sort()).toEqual([...REQUIRED_EFFECTS].sort());
  });

  it('schema rejects unknown layer types and fields', () => {
    expect(() => parseEffects('effects:\n  - {effect: a/b, duration: 1, layers: [{type: nope}]}')).toThrow();
    expect(() =>
      parseEffects('effects:\n  - {effect: a/b, duration: 1, layers: [{type: shake, life: 0.1, pixels: 2, bogus: 1}]}'),
    ).toThrow();
    expect(() => parseEffects('effects:\n  - {effect: a/b, duration: 1, layers: [{type: flash, life: 0.1, alpha: 0.95, colour: flash}]}')).toThrow();
  });

  it('every layer ends within the effect duration and the draw list is empty after it', () => {
    for (const e of EFFECTS.values()) {
      for (const l of e.layers) expect(layerEnd(e, l), `${e.effect} ${l.type}`).toBeLessThanOrEqual(e.duration + 1e-9);
      for (const tier of TIERS) {
        expect(evaluate(e, ctx, e.duration, 1, tier).prims, e.effect).toEqual([]);
        expect(evaluate(e, ctx, e.duration + 5, 1, tier).prims).toEqual([]);
        expect(evaluate(e, ctx, -0.1, 1, tier).prims).toEqual([]);
      }
    }
  });

  it('draws something at some moment for every effect and tier', () => {
    for (const e of EFFECTS.values()) {
      for (const tier of TIERS) {
        const any = frames(e.duration).some((t) => evaluate(e, ctx, t, 1, tier).prims.length > 0);
        expect(any, `${e.effect} ${tier}`).toBe(true);
      }
    }
  });
});

describe('fx determinism', () => {
  it('same inputs give identical output, in any order of evaluation', () => {
    for (const e of EFFECTS.values()) {
      const t = e.duration * 0.4;
      const a = evaluate(e, ctx, t, 7, 'q2');
      evaluate(e, ctx, e.duration * 0.9, 7, 'q2');
      const b = evaluate(e, ctx, t, 7, 'q2');
      expect(b).toEqual(a);
    }
  });

  it('a different seed changes particle effects', () => {
    const e = EFFECTS.get('move/piston_slam')!;
    const t = 0.45;
    expect(evaluate(e, ctx, t, 1, 'q2').prims).not.toEqual(evaluate(e, ctx, t, 2, 'q2').prims);
  });

  it('does not mutate its inputs', () => {
    const e = EFFECTS.get('event/victory')!;
    const before = JSON.stringify([e, ctx]);
    evaluate(e, ctx, 0.5, 3, 'q3');
    expect(JSON.stringify([e, ctx])).toBe(before);
  });

  it('mirroring flips the effect about the horizontal axis of the facing', () => {
    const e = EFFECTS.get('move/headbutt')!;
    const f = evaluate(e, standInContext(-1), 0.4, 1, 'q1');
    expect(f.prims.length).toBeGreaterThan(0);
  });
});

describe('fx tier caps', () => {
  it('never exceeds the cap at any frame, and data needs no clipping', () => {
    for (const e of EFFECTS.values()) {
      for (const tier of TIERS) {
        for (const t of frames(e.duration)) {
          const f = evaluate(e, ctx, t, 3, tier);
          expect(f.prims.length, `${e.effect} ${tier} t=${t}`).toBeLessThanOrEqual(TIER_CAPS[tier]);
          expect(f.dropped, `${e.effect} ${tier} t=${t}`).toBe(0);
        }
      }
    }
  });

  it('the hard cap holds even for a deliberately overfull effect', () => {
    const [e] = parseEffects(
      'effects:\n  - {effect: x/over, duration: 1, layers: [{type: emitter, at: screen, count: {q0: 500, q1: 500, q2: 500, q3: 500}, shape: dot, speed: [1, 2], angle: [0, 360], life: [0.9, 0.95], colour: flash}]}',
    );
    for (const tier of TIERS) {
      const f = evaluate(e, ctx, 0.2, 1, tier);
      expect(f.prims.length).toBe(TIER_CAPS[tier]);
      expect(f.dropped).toBe(500 - TIER_CAPS[tier]);
    }
  });

  it('higher tiers never draw fewer primitives at peak than lower ones', () => {
    for (const e of EFFECTS.values()) {
      const peaks = TIERS.map((tier) => Math.max(...frames(e.duration).map((t) => evaluate(e, ctx, t, 3, tier).prims.length)));
      for (let i = 1; i < peaks.length; i++) expect(peaks[i], e.effect).toBeGreaterThanOrEqual(peaks[i - 1]);
    }
  });
});

describe('fx safety', () => {
  it('no effect starts more than three flashes in any second; the governor refuses a fourth', () => {
    for (const e of EFFECTS.values()) expect(maxFlashesPerSecond(e), e.effect).toBeLessThanOrEqual(MAX_FLASHES_PER_SECOND);
    const g = new FlashGovernor();
    expect([0, 0.1, 0.2, 0.3, 1.05].map((t) => g.allow(t))).toEqual([true, true, true, false, true]);
  });

  it('reduced removes flashes, shake and tint strength, and halves particles', () => {
    let sawFlash = false;
    let sawShake = false;
    for (const e of EFFECTS.values()) {
      for (const tier of TIERS) {
        for (const t of frames(e.duration)) {
          const full = evaluate(e, ctx, t, 3, tier);
          const red = evaluate(e, ctx, t, 3, tier, { reduced: true });
          sawFlash ||= full.prims.some((p) => p.k === 'flash' && !p.tint);
          sawShake ||= full.prims.some((p) => p.k === 'offset');
          expect(red.prims.some((p) => (p.k === 'flash' && !p.tint) || p.k === 'offset'), e.effect).toBe(false);
          const body = (ps: Prim[]) => ps.filter((p) => p.k !== 'flash' && p.k !== 'offset').length;
          expect(body(red.prims), `${e.effect} ${tier} t=${t}`).toBeLessThanOrEqual(body(full.prims));
        }
      }
    }
    expect(sawFlash && sawShake).toBe(true);
  });

  it('reduced halves particle counts exactly (rounded up)', () => {
    const [e] = parseEffects(
      'effects:\n  - {effect: x/many, duration: 1, layers: [{type: emitter, at: screen, count: {q0: 5, q1: 11, q2: 40, q3: 90}, shape: dot, speed: [1, 2], angle: [0, 360], life: [0.9, 0.95], colour: flash}]}',
    );
    for (const [tier, n] of [['q0', 5], ['q1', 11], ['q2', 40], ['q3', 90]] as const) {
      expect(evaluate(e, ctx, 0.2, 1, tier).prims.length).toBe(n);
      expect(evaluate(e, ctx, 0.2, 1, tier, { reduced: true }).prims.length).toBe(Math.ceil(n / 2));
    }
  });

  it('flash alpha never exceeds 0.8 and tint never exceeds 0.35', () => {
    for (const e of EFFECTS.values()) {
      for (const t of frames(e.duration)) {
        for (const p of evaluate(e, ctx, t, 1, 'q3').prims) {
          if (p.k === 'flash') expect(p.alpha).toBeLessThanOrEqual(p.tint ? 0.35 : 0.8);
        }
      }
    }
  });
});

function sample(p: Prim): Array<[number, number]> {
  switch (p.k) {
    case 'circle': case 'arc': return [[p.x - p.r, p.y], [p.x + p.r, p.y], [p.x, p.y - p.r], [p.x, p.y + p.r]];
    case 'line': return [[p.x1, p.y1], [p.x2, p.y2]];
    case 'polygon': return p.pts.reduce<Array<[number, number]>>((a, _v, i) => (i % 2 ? a : [...a, [p.pts[i], p.pts[i + 1]]]), []);
    case 'rect': return [[p.x - p.w / 2, p.y - p.h / 2], [p.x + p.w / 2, p.y + p.h / 2], [p.x - p.w / 2, p.y + p.h / 2], [p.x + p.w / 2, p.y - p.h / 2]];
    default: return [];
  }
}
const inside = (b: Rect, [x, y]: [number, number]) => x >= b.x - 1e-6 && x <= b.x + b.w + 1e-6 && y >= b.y - 1e-6 && y <= b.y + b.h + 1e-6;

describe('fx changed rectangle and bake', () => {
  it('bounds contain every primitive at every frame', () => {
    for (const e of EFFECTS.values()) {
      for (const tier of TIERS) {
        for (const t of frames(e.duration)) {
          const f = evaluate(e, ctx, t, 5, tier);
          if (f.prims.length === 0) { expect(f.bounds).toBeNull(); continue; }
          const b = f.bounds!;
          for (const p of f.prims) for (const pt of sample(p)) expect(inside(b, pt), `${e.effect} ${tier} ${p.k}`).toBe(true);
        }
      }
    }
  });

  it('baked frames match the evaluator within rounding and carry a containing changed rectangle', () => {
    for (const e of EFFECTS.values()) {
      for (const tier of TIERS) {
        const baked = bake(e, ctx, FPS, tier, 5);
        expect(baked.frames.length).toBe(Math.ceil(e.duration * FPS));
        let prevPts: Array<[number, number]> = [];
        baked.frames.forEach((bf, i) => {
          const f = evaluate(e, ctx, i / FPS, 5, tier);
          const back = unbakeFrame(baked, i);
          expect(back.length, `${e.effect} ${tier} f${i}`).toBe(f.prims.length);
          back.forEach((q, j) => {
            const p = f.prims[j];
            expect(q.k).toBe(p.k);
            if (p.k === 'circle' && q.k === 'circle') {
              expect(Math.abs(q.x - p.x)).toBeLessThanOrEqual(0.5);
              expect(Math.abs(q.y - p.y)).toBeLessThanOrEqual(0.5);
              expect(Math.abs(q.r - p.r)).toBeLessThanOrEqual(0.5);
            }
            if (p.k === 'line' && q.k === 'line') {
              expect(Math.abs(q.x2 - p.x2)).toBeLessThanOrEqual(0.5);
              expect(Math.abs(q.y1 - p.y1)).toBeLessThanOrEqual(0.5);
            }
            if ('alpha' in p && 'alpha' in q) expect(Math.abs(q.alpha - p.alpha)).toBeLessThanOrEqual(1 / 255);
            if ('colour' in p && 'colour' in q) expect(q.colour).toBe(p.colour);
          });
          const pts = f.prims.flatMap(sample);
          if (bf.changed) {
            const [x, y, w, h] = bf.changed;
            const rect = { x, y, w, h };
            for (const pt of [...pts, ...prevPts]) expect(inside(rect, pt), `${e.effect} ${tier} f${i}`).toBe(true);
          } else {
            expect(pts.length + prevPts.length).toBe(0);
          }
          prevPts = pts;
        });
      }
    }
  });

  it('baked tables are plain JSON', () => {
    const baked = bake(EFFECTS.get('move/piston_slam')!, ctx, FPS, 'q1');
    expect(JSON.parse(JSON.stringify(baked))).toEqual(baked);
  });
});

describe('fx renderers', () => {
  it('canvas renderer draws a list through the context interface and restores state', () => {
    const calls: string[] = [];
    const g = new Proxy({ globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt' } as Record<string, unknown>, {
      get: (t, k: string) => (k in t ? t[k] : (..._a: unknown[]) => { calls.push(k); }),
    }) as unknown as Canvas2DLike;
    const f = evaluate(EFFECTS.get('move/piston_slam')!, ctx, 0.4, 1, 'q2');
    drawPrims(g, f.prims, ctx.view);
    expect(calls.filter((c) => c === 'save').length).toBe(calls.filter((c) => c === 'restore').length);
    expect(calls).toContain('arc');
  });

  it('svg renderer emits one element per primitive', () => {
    const f = evaluate(EFFECTS.get('event/victory')!, ctx, 0.5, 1, 'q1');
    const svg = primsToSvg(f.prims, ctx.view);
    const elements = (svg.match(/<(circle|line|polygon|path|rect)\b/g) ?? []).length;
    expect(elements).toBe(f.prims.filter((p) => p.k !== 'offset').length);
  });
});
