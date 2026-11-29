// @vitest-environment node
//
// engine/ui/resolver.lua must give the same rectangles as ts/src/engine/ui_resolver.ts.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LuaFactory } from 'wasmoon';
import { resolveViewport, type LayoutNode, type ResolvedBounds } from '../src/engine/ui_resolver';

const here = dirname(fileURLToPath(import.meta.url));

/** Fixed fractions at two depths, in both directions, mixed with flex. */
const FIXED_TREE: LayoutNode = {
  direction: 'column',
  children: [
    { id: 'header', height: 0.1 },
    {
      id: 'body',
      flex: 1,
      direction: 'row',
      children: [
        { id: 'side', width: 0.25, children: [{ id: 'side_top', height: 0.5 }] },
        { id: 'main', flex: 1 },
      ],
    },
    { id: 'footer', height: 0.05 },
  ],
};

describe('layout resolvers', () => {
  it('agree on a tree with fixed fractions', async () => {
    const lua = await new LuaFactory().createEngine();
    try {
      await lua.doString(readFileSync(resolve(here, '../../engine/ui/resolver.lua'), 'utf8'));
      const resolveLua = lua.global.get('resolve_viewport');
      for (const [w, h] of [[800, 600], [640, 480], [390, 844]]) {
        const want = resolveViewport(FIXED_TREE, w, h);
        const got = Object.values(resolveLua(FIXED_TREE, w, h)) as ResolvedBounds[];
        expect(got.map(r => r.id)).toEqual(want.map(r => r.id));
        got.forEach((r, i) => {
          for (const k of ['x', 'y', 'w', 'h'] as const) {
            expect(r[k], `${r.id}.${k} at ${w}x${h}`).toBeCloseTo(want[i][k], 6);
          }
        });
      }
    } finally {
      lua.global.close();
    }
  });
});
