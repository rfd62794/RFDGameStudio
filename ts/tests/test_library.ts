// The studio asset library: one envelope, resolvable references, prefabs,
// textures, effects and the generated catalogue.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { artLibrary, buildCatalog, catalogText, checkLibrary, searchCatalog } from '../src/engine/shapeKit/library/catalog';
import { effectCost, effectProblems, effectStill, toFxEffect } from '../src/engine/shapeKit/library/effects';
import { loadLibrary, type SourceFile } from '../src/engine/shapeKit/library/load';
import { prefabCost, renderPrefab, resolvePrefab } from '../src/engine/shapeKit/library/prefab';
import { LIBRARY_DIR, loadData, sourcesOf } from '../tools/shapeKit/load';

const sources = sourcesOf({ dir: LIBRARY_DIR, visibility: 'public' });
const data = loadData();
const library = artLibrary(data);
const parse = (svg: string) => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(doc.getElementsByTagName('parsererror').length).toBe(0);
  return doc;
};

const palette = (id: string, extra = '', root: Partial<SourceFile> = {}): SourceFile => ({
  path: `${id}.yaml`,
  text: [
    `id: ${id}`, `type: ${id.split('/')[0]}`, 'version: 1', 'name: Test', 'tags: [test]',
    'provenance: {method: code, author: studio, licence: MIT, ai_image_model: false}', extra,
    'body: {colours: {base: "#112233"}}',
  ].join('\n'),
  ...root,
});

const prefab = (name: string, uses: string): SourceFile => ({
  path: `prefab/test/${name}.yaml`,
  text: [
    `id: prefab/test/${name}`, 'type: prefab', 'version: 1', 'name: Test', 'tags: [test]',
    'provenance: {method: code, author: studio, licence: MIT, ai_image_model: false}',
    `uses: [${uses}]`, `body: {nodes: [{id: a, use: ${uses}}]}`,
  ].join('\n'),
});

describe('the library', () => {
  it('holds wave one', () => {
    const count = (type: string) => [...data.entries.values()].filter(e => e.envelope.type === type).length;
    expect(count('palette')).toBeGreaterThanOrEqual(20);
    expect(count('texture')).toBeGreaterThanOrEqual(24);
    expect(count('effect')).toBeGreaterThanOrEqual(20);
    expect(count('prefab')).toBeGreaterThanOrEqual(3);
    expect(count('component')).toBeGreaterThanOrEqual(20);
    expect(count('layout')).toBeGreaterThanOrEqual(12);
  });

  it('passes every check', () => {
    expect(checkLibrary(data, library)).toEqual([]);
  }, 60_000);

  it('has an up to date catalogue', () => {
    const file = readFileSync(join(LIBRARY_DIR, 'catalog.json'), 'utf8').replace(/\r\n/g, '\n');
    expect(file).toBe(catalogText(buildCatalog(data, library)));
  }, 60_000);

  it('records who uses each file and can be searched', () => {
    const catalog = buildCatalog(data, library);
    const leg = catalog.entries.find(e => e.id === 'part/icevault/leg')!;
    expect(leg.used_by).toContain('humanoid/icevault/frame');
    expect(leg.dependencies).toContain('palette/brand/icevault');
    expect(searchCatalog(catalog, { type: 'effect', tag: 'ambient' }).length).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('is deterministic whatever order the files arrive in', () => {
    const again = loadLibrary([...sources].reverse());
    expect(again.assets).toEqual(data.assets);
  });
});

describe('envelope rules', () => {
  it('rejects a wrong path, an unknown key and an undeclared reference', () => {
    const good = palette('palette/test/a');
    expect(() => loadLibrary([{ ...good, path: 'palette/test/b.yaml' }])).toThrow(/does not match/);
    expect(() => loadLibrary([palette('palette/test/a', 'surprise: 1')])).toThrow(/surprise/);
    const undeclared = prefab('p', 'prefab/test/q');
    expect(() => loadLibrary([{ ...undeclared, text: undeclared.text.replace(/uses: .*/, '') }])).toThrow(/uses is missing/);
  });

  it('rejects missing references, cycles and duplicate ids', () => {
    expect(() => loadLibrary([prefab('a', 'prefab/test/b')])).toThrow(/missing file/);
    expect(() => loadLibrary([prefab('a', 'prefab/test/b'), prefab('b', 'prefab/test/a')])).toThrow(/cycle/);
    expect(() => loadLibrary([palette('palette/test/a'), palette('palette/test/a')])).toThrow(/already used/);
  });

  it('stops prefabs nesting deeper than five', () => {
    const chain = [1, 2, 3, 4, 5, 6].map(i => prefab(`n${i}`, i === 6 ? 'palette/test/a' : `prefab/test/n${i + 1}`));
    expect(() => loadLibrary([...chain, palette('palette/test/a')])).toThrow(/deeper than 5/);
  });

  it('never lets a public file depend on a private one', () => {
    const secret = palette('palette/test/secret', '', { visibility: 'private' });
    const open = prefab('open', 'palette/test/secret');
    expect(() => loadLibrary([secret, { ...open, visibility: 'public' }])).toThrow(/public file may not depend/);
    expect(() => loadLibrary([secret, { ...open, visibility: 'private' }])).not.toThrow();
  });

  it('rejects a parameter default outside its range', () => {
    expect(() => loadLibrary([palette('palette/test/a', 'params: {scale: {default: 4, min: 1, max: 2}}')]))
      .toThrow(/out of range/);
  });
});

describe('textures', () => {
  const ids = library.ids('texture');
  it('draws as valid SVG at every tier', () => {
    expect(ids.length).toBeGreaterThanOrEqual(24);
    for (const id of ids) for (const tier of [0, 1, 2, 3] as const) parse(library.svg(id, { tier }));
  });

  it('wraps: whatever crosses one edge comes back on the opposite edge', () => {
    for (const id of ids) {
      const { ops, width, height } = library.drawing(id);
      for (const op of ops) {
        // Every path command is absolute, so a subpath is placed by its first point.
        const starts = [...op.d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]);
        const has = (x: number, y: number) =>
          starts.some(([a, b]) => Math.abs(a - x) < 0.21 && Math.abs(b - y) < 0.21);
        for (const [x, y] of starts) {
          if (x < -6) expect(has(x + width, y), `${id}: ${x},${y} left`).toBe(true);
          if (y < -6) expect(has(x, y + height), `${id}: ${x},${y} top`).toBe(true);
        }
      }
    }
  });

  it('can fill a form of another asset', () => {
    const filled = library.drawing('structure/farm/fence').ops.some(op => (op.tex?.length ?? 0) > 3);
    expect(filled).toBe(true);
    parse(library.svg('structure/farm/fence', { tier: 3 }));
  });
});

describe('effects', () => {
  it('converts to the effects module format', () => {
    for (const [id, body] of data.effects) {
      const fx = toFxEffect(id, body);
      expect(fx.effect).toMatch(/^[a-z]+\/[a-z0-9_]+$/);
      expect(Object.keys(fx).sort()).toEqual(['duration', 'effect', 'impact', 'layers']);
    }
  });

  it('ends or is marked looping, and obeys the flash limit', () => {
    const base = data.effects.get('effect/impact/heavy_hit')!;
    expect(effectProblems('effect/impact/heavy_hit', base)).toEqual([]);
    expect(effectProblems('x', { ...base, duration: 0.2 }).join()).toMatch(/not marked looping/);
    const flash = base.layers.find(l => l.type === 'flash')!;
    expect(effectProblems('x', { ...base, layers: [flash, flash, flash, flash] }).join()).toMatch(/flashes/);
  });

  it('costs more particles at higher tiers and previews deterministically', () => {
    for (const [id, body] of data.effects) {
      expect(effectCost(body, 'q3'), id).toBeGreaterThanOrEqual(effectCost(body, 'q0'));
      const still = effectStill(id, body, [100, 100]);
      expect(still).toBe(effectStill(id, body, [100, 100]));
      parse(`<svg xmlns="http://www.w3.org/2000/svg">${still}</svg>`);
    }
  });
});

describe('prefabs', () => {
  it('draws every prefab in every state', () => {
    for (const id of data.prefabs.keys()) {
      for (const state of [undefined, 'lit', 'out', 'ready', 'charged', 'day', 'dusk']) {
        let resolved;
        try {
          resolved = resolvePrefab(data, library, id, { state });
        } catch (error) {
          expect((error as Error).message).toContain('no state');
          continue;
        }
        const svg = renderPrefab(data, resolved, { tier: 3 });
        parse(svg);
        const found = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
        expect(new Set(found).size).toBe(found.length);
        expect(renderPrefab(data, resolved, { tier: 3 })).toBe(svg);
      }
    }
  }, 60_000);

  it('places a node on another node anchor and applies states', () => {
    const lit = resolvePrefab(data, library, 'prefab/camp/campfire', { state: 'lit' });
    const logs = lit.instances.find(i => i.node === 'logs')!;
    const flame = lit.instances.find(i => i.node === 'flame')!;
    expect(flame.y).toBeGreaterThan(logs.y);
    const out = resolvePrefab(data, library, 'prefab/camp/campfire', { state: 'out' });
    expect(out.instances.some(i => i.node === 'flame')).toBe(false);
  });

  it('mirrors repeated nodes and takes parameters, also through extends', () => {
    const seats = resolvePrefab(data, library, 'prefab/camp/campfire').instances.filter(i => i.node === 'seat');
    expect(seats.map(s => s.x)).toEqual([-122, 122]);
    const variant = (id: string, params?: Record<string, string>) => {
      const logs = resolvePrefab(data, library, id, { params }).instances.find(i => i.node === 'logs')!;
      return logs.kind === 'asset' ? logs.drawing.variant : '';
    };
    expect(variant('prefab/camp/campfire')).toBe('default');
    expect(variant('prefab/camp/campfire', { warmth: 'spirit' })).toBe('spirit');
    expect(variant('prefab/camp/campfire_spirit')).toBe('spirit');
    expect(() => variant('prefab/camp/campfire', { warmth: 'plasma' })).toThrow(/out of range/);
  });

  it('swaps parts into slots', () => {
    const body = resolvePrefab(data, library, 'prefab/character/salvager').instances.find(i => i.node === 'body')!;
    expect(body.kind).toBe('asset');
    if (body.kind === 'asset') {
      expect(Object.keys(body.drawing.anchors)).toContain('arm_left/hand');
      const plain = library.drawing('humanoid/icevault/frame');
      expect(body.drawing.ops).not.toEqual(plain.ops);
    }
  });

  it('adds up the cost of its children per tier', () => {
    const farm = resolvePrefab(data, library, 'prefab/scene/farm_corner');
    expect(prefabCost(data, farm, 3)).toBeGreaterThan(prefabCost(data, farm, 0));
  });
});
