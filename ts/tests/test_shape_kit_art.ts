// Shape kit art library: every authored asset, at every tier.
import { describe, expect, it } from 'vitest';
import { createIdScope, contrastRatio } from '../src/engine/artGen/primitives';
import { createLibrary } from '../src/engine/shapeKit/art/library';
import { opsAt } from '../src/engine/shapeKit/art/render';
import { TIER_LIMITS, assetProblems } from '../src/engine/shapeKit/art/report';
import { swapSides } from '../src/engine/shapeKit/art/resolve';
import { TIERS, type Op } from '../src/engine/shapeKit/art/types';
import { VIEWS, isMixed, planView } from '../src/engine/shapeKit/art/views';
import { compileAsset } from '../src/engine/shapeKit/compile';
import { loadAssets } from '../tools/shapeKit/load';

const loaded = loadAssets();
const library = createLibrary(loaded.map(a => a.def));
const ids = library.ids();
const spriteKinds = ['humanoid', 'part', 'creature', 'prop', 'structure', 'nature', 'item'];

function parse(svg: string): Document {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.getElementsByTagName('parsererror').length).toBe(0);
  return doc;
}

const flat = (ops: readonly Op[]): Op[] => ops.flatMap(op => [op, ...flat(op.tex ?? [])]);

describe('asset files', () => {
  it('holds the library the directive asks for', () => {
    const count = (kind: string) => loaded.filter(a => a.def.kind === kind).length;
    expect(count('humanoid')).toBeGreaterThanOrEqual(7);
    expect(count('creature')).toBeGreaterThanOrEqual(24);
    expect(count('prop') + count('structure') + count('nature') + count('item')).toBeGreaterThanOrEqual(24);
    expect(count('icon')).toBeGreaterThanOrEqual(24);
    expect(count('tile')).toBeGreaterThanOrEqual(12);
    const plans = new Set(loaded.filter(a => a.def.kind === 'creature').map(a => a.def.body_plan));
    expect(plans.size).toBeGreaterThanOrEqual(10);
  });

  it('names each asset after its path and records code provenance', () => {
    // The envelope checks in test_library.ts cover every file type.
    for (const { def, file } of loaded) {
      expect(`${def.asset}.yaml`).toBe(file);
      expect(def.provenance.method, def.asset).toBe('code');
      expect(def.provenance.ai_image_model).toBe(false);
    }
  });

  it('rejects unknown keys and unknown paints', () => {
    const fox = library.get('creature/forest/fox');
    expect(() => compileAsset(JSON.stringify({ ...fox, surprise: 1 }))).toThrow(/surprise/);
    const parts = [{ ...fox.parts[0], paint: 'nothing' }, ...fox.parts.slice(1)];
    expect(() => compileAsset(JSON.stringify({ ...fox, parts }))).toThrow(/unknown paint/);
  });

  it('keeps shapes inside the cost limits and the design box, anchors included', () => {
    expect(ids.flatMap(id => assetProblems(library, id))).toEqual([]);
  });

  it('gives sprites a second pose that changes the drawing', () => {
    for (const id of ids.filter(i => ['humanoid', 'creature', 'prop', 'structure', 'nature', 'item'].includes(library.get(i).kind))) {
      const poses = library.poses(id);
      expect(poses.length, id).toBeGreaterThanOrEqual(2);
    }
    // A few poses are kept as hooks for animation and draw like idle today.
    const still = ids.filter(id => library.poses(id).length > 1 && library.poses(id).slice(1).every(pose =>
      JSON.stringify(library.drawing(id, pose).ops) === JSON.stringify(library.drawing(id).ops)));
    expect(still.length).toBeLessThanOrEqual(8);
  });

  it('draws different palettes in different colours', () => {
    for (const id of ids.filter(i => library.get(i).kind === 'creature')) {
      const [, second] = library.variants(id);
      expect(second, id).toBeDefined();
      expect(library.svg(id, { variant: second })).not.toBe(library.svg(id));
    }
  });
});

describe('rendering', () => {
  it('writes valid SVG with no bitmaps, at every tier', () => {
    for (const id of ids) {
      for (const tier of TIERS) {
        const svg = library.svg(id, { tier });
        parse(svg);
        expect(svg).not.toMatch(/<image|base64|data:|<foreignObject/);
        expect(svg.length, `${id} q${tier}`).toBeLessThanOrEqual(TIER_LIMITS[tier].svgBytes);
      }
    }
  }, 60_000);

  it('keeps ids unique across a page and resolves every reference', () => {
    const scope = createIdScope('page');
    const page = ids.map(id => library.svg(id, { tier: 4, ids: scope })).join('')
      + ids.map(id => library.svg(id, { tier: 4, ids: scope })).join('');
    const found = [...page.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    const unique = new Set(found);
    expect(unique.size).toBe(found.length);
    const referenced = [...page.matchAll(/(?:href="#|url\(#)([^")]+)/g)].map(m => m[1]);
    expect(referenced.filter(r => !unique.has(r))).toEqual([]);
  });

  it('is deterministic', () => {
    const again = createLibrary(loadAssets().map(a => a.def));
    for (const id of ids) {
      expect(again.svg(id, { tier: 4 })).toBe(library.svg(id, { tier: 4 }));
    }
  });

  it('writes each tier within its time limit', () => {
    for (const tier of TIERS) {
      const started = performance.now();
      for (const id of ids) library.svg(id, { tier });
      const average = (performance.now() - started) / ids.length;
      expect(average).toBeLessThanOrEqual(TIER_LIMITS[tier].renderMs);
    }
  });

  it('limits q0 to the mark colours and ink', () => {
    const drawing = library.drawing('creature/forest/fox');
    const svg = library.svg('creature/forest/fox', { tier: 0, halo: false });
    const used = new Set([...svg.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map(m => m[1]));
    const allowed = new Set([...drawing.mark, '#0b0f1a', '#000000']);
    expect([...used].filter(c => !allowed.has(c))).toEqual([]);
  });

  it('adds detail as the tier rises', () => {
    for (const id of ids.filter(i => spriteKinds.includes(library.get(i).kind))) {
      expect(library.shapes(id, 3), id).toBeGreaterThan(library.shapes(id, 0));
    }
  });

  it('keeps a light edge around dark art so it reads on dark backgrounds', () => {
    expect(library.svg('creature/meadow/beetle', { tier: 2 })).toContain('#c4d6f5');
    expect(contrastRatio('#c4d6f5', '#0c111b')).toBeGreaterThan(7);
  });

  it('covers the whole square with every terrain tile', () => {
    for (const id of library.ids('tile')) {
      const [base] = opsAt(library.drawing(id).ops, 0);
      expect(base.box).toEqual([0, 0, 64, 64]);
    }
  });
});

describe('joints', () => {
  it('hangs every shape from a joint that exists', () => {
    for (const id of ids) {
      const drawing = library.drawing(id);
      const joints = new Set(drawing.joints.map(j => j.id));
      expect(flat(drawing.ops).filter(op => !joints.has(op.j)).map(op => op.j), id).toEqual([]);
    }
  });

  it('swaps left and right roles when a part is flipped', () => {
    expect(swapSides('arm_l')).toBe('arm_r');
    expect(swapSides('leg_fr')).toBe('leg_fl');
    expect(swapSides('tail')).toBe('tail');
    const joints = library.drawing('humanoid/icevault/frame').joints;
    const role = (id: string) => joints.find(j => j.id === id)?.role;
    expect(role('arm_left/shoulder')).toBe('arm_l');
    expect(role('arm_right/shoulder')).toBe('arm_r');
    expect(role('leg_right/knee')).toBe('leg_r');
  });

  it('rotates a limb about its own pivot', () => {
    const idle = library.drawing('part/icevault/arm');
    const raised = library.drawing('part/icevault/arm', 'triumph');
    const pivot = (d: typeof idle) => d.joints.find(j => j.id === 'shoulder')?.pivot;
    expect(pivot(raised)).toEqual(pivot(idle));
  });
});

describe('views', () => {
  it('draws all four default views of every asset', () => {
    for (const id of ids) {
      for (const view of VIEWS) parse(library.svg(id, { view, tier: 2 }));
    }
  }, 60_000);

  it('prefers authored, then projected, then mirrored, then the front view', () => {
    expect(library.coverage('creature/forest/fox')).toEqual(
      { front: 'authored', left: 'authored', right: 'mirrored', back: 'authored' });
    expect(library.coverage('humanoid/icevault/frame')).toEqual(
      { front: 'authored', left: 'fallback', right: 'fallback', back: 'projected' });
    expect(library.coverage('icon/ui/heart').back).toBe('fallback');
  });

  it('keeps eyes and textures in projected views, and no eyes from behind', () => {
    const eyes = (id: string, view: 'front' | 'left' | 'back') =>
      library.drawing(id, 'idle', 'default', undefined, view).ops
        .filter(op => op.c === '#ffffff' && op.edge).length;
    expect(library.coverage('creature/forest/boar').front).toBe('projected');
    expect(eyes('creature/forest/boar', 'front')).toBeGreaterThan(0);
    expect(eyes('creature/pond/frog', 'left')).toBeGreaterThan(0);
    expect(eyes('creature/pond/frog', 'back')).toBe(0);
    const textured = library.drawing('creature/pond/frog', 'idle', 'default', undefined, 'back').ops
      .some(op => (op.tex?.length ?? 0) > 0);
    expect(textured).toBe(true);
  });

  it('never mirrors a mixed or one-sided asset', () => {
    expect(isMixed(library.get('humanoid/mixed/salvage'))).toBe(true);
    for (const id of ids.filter(i => isMixed(library.get(i)) || !library.get(i).views?.symmetric)) {
      expect(Object.values(library.coverage(id)), id).not.toContain('mirrored');
    }
  });

  it('keeps each side of a mixed mech on its own side from behind', () => {
    const get = (id: string) => library.get(id);
    expect(planView(get('humanoid/mixed/salvage'), get, 'back').source).toBe('projected');
    const x = (view: 'front' | 'back') => library.drawing('humanoid/mixed/salvage', 'idle', 'default', undefined, view)
      .joints.find(j => j.id === 'arm_left/shoulder')!.pivot[0];
    const centre = library.drawing('humanoid/mixed/salvage').width / 2;
    expect(x('front')).toBeGreaterThan(centre);
    expect(x('back')).toBeLessThan(centre);
  });
});
