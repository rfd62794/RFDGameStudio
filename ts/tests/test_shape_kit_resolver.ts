// @vitest-environment node
//
// Shape kit layout trees give the same rectangles in the Lua resolver as in the
// TypeScript one, because they use flex only.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LuaFactory } from 'wasmoon';
import { VIEWPORTS, sizeClasses } from '../src/engine/shapeKit/ui/screen';
import { resolveViewport } from '../src/engine/ui_resolver';
import { loadUi } from '../tools/shapeKit/load';

const here = dirname(fileURLToPath(import.meta.url));

describe('shape kit layout trees', () => {
  it('resolve to the same rectangles in engine/ui/resolver.lua', async () => {
    const lua = await new LuaFactory().createEngine();
    try {
      await lua.doString(readFileSync(resolve(here, '../../engine/ui/resolver.lua'), 'utf8'));
      const resolveLua = lua.global.get('resolve_viewport');
      let checked = 0;
      for (const layout of loadUi().layouts) {
        for (const cls of sizeClasses(layout)) {
          const { w, h } = VIEWPORTS[cls];
          const tree = layout.trees[cls]!;
          const expected = resolveViewport(tree, w, h);
          const actual = Object.values(resolveLua(tree, w, h)) as typeof expected;
          expect(actual.length, `${layout.layout} ${cls}`).toBe(expected.length);
          actual.forEach((r, i) => {
            expect(r.id).toBe(expected[i].id);
            for (const k of ['x', 'y', 'w', 'h'] as const) expect(r[k]).toBeCloseTo(expected[i][k], 6);
          });
          checked += 1;
        }
      }
      expect(checked).toBeGreaterThanOrEqual(36);
    } finally {
      lua.global.close();
    }
  });
});
