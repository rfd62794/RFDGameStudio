/** A set of compiled assets that can be drawn by id. */

import { countShapes, renderDrawing, type RenderOptions } from './render';
import { resolveDrawing } from './resolve';
import type { ArtKind, AssetDef, Drawing, Palette, Tier, View, ViewSource } from './types';
import { facingOf, viewCoverage } from './views';

export interface DrawOptions extends RenderOptions {
  pose?: string;
  variant?: string;
  /** Camera view; defaults to the view the asset is authored in. */
  view?: View;
  /** Replace palette roles, for example to tint an icon to a theme colour. */
  colours?: Palette;
}

export interface Library {
  ids(kind?: ArtKind): string[];
  has(id: string): boolean;
  get(id: string): AssetDef;
  poses(id: string): string[];
  variants(id: string): string[];
  /** The shape list for one pose and palette variant. */
  drawing(id: string, pose?: string, variant?: string, colours?: Palette, view?: View): Drawing;
  /** How each of the four default views is obtained. */
  coverage(id: string): Record<View, ViewSource>;
  /** The SVG for an asset. */
  svg(id: string, opts?: DrawOptions): string;
  shapes(id: string, tier: Tier, pose?: string): number;
}

export function createLibrary(defs: readonly AssetDef[]): Library {
  const byId = new Map<string, AssetDef>();
  for (const def of defs) {
    if (byId.has(def.asset)) throw new Error(`duplicate asset id "${def.asset}"`);
    byId.set(def.asset, def);
  }
  const cache = new Map<string, Drawing>();
  const get = (id: string): AssetDef => {
    const def = byId.get(id);
    if (!def) throw new Error(`unknown asset "${id}"`);
    return def;
  };
  const drawing = (
    id: string, pose = 'idle', variant = 'default', colours?: Palette, view?: View,
  ): Drawing => {
    const camera = view ?? facingOf(get(id));
    const key = `${id}|${pose}|${variant}|${camera}|${colours ? JSON.stringify(colours) : ''}`;
    let found = cache.get(key);
    if (!found) {
      found = resolveDrawing(get(id), get, pose, variant, colours, camera);
      cache.set(key, found);
    }
    return found;
  };
  return {
    ids: kind => [...byId.values()].filter(d => !kind || d.kind === kind).map(d => d.asset),
    has: id => byId.has(id),
    get,
    poses: id => Object.keys(get(id).poses),
    variants: id => Object.keys(get(id).palettes),
    drawing,
    svg: (id, opts = {}) =>
      renderDrawing(drawing(id, opts.pose, opts.variant, opts.colours, opts.view), opts),
    coverage: id => viewCoverage(get(id), get),
    shapes: (id, tier, pose) => countShapes(drawing(id, pose).ops, tier),
  };
}
