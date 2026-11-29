/** Cost limits per tier and the checks every asset must pass. */

import { createIdScope } from '../../artGen/primitives';
import type { Library } from './library';
import { countShapes, opsAt } from './render';
import { TIERS, type Op, type Tier } from './types';

export interface TierLimit {
  /** Drawn shapes, textures included. */
  shapes: number;
  /** Bytes of SVG text at the asset's design size. */
  svgBytes: number;
  /** Milliseconds to write the SVG once from a resolved shape list. */
  renderMs: number;
  /** Triangles of the 3D mesh. */
  triangles: number;
}

/** Starting limits from the directive; SVG bytes and time were set from measurements. */
export const TIER_LIMITS: Record<Tier, TierLimit> = {
  0: { shapes: 12, svgBytes: 12_000, renderMs: 60, triangles: 60 },
  1: { shapes: 30, svgBytes: 30_000, renderMs: 60, triangles: 200 },
  2: { shapes: 80, svgBytes: 70_000, renderMs: 80, triangles: 600 },
  3: { shapes: 250, svgBytes: 130_000, renderMs: 120, triangles: 2000 },
  4: { shapes: 600, svgBytes: 160_000, renderMs: 150, triangles: 8000 },
};

export interface CostRow {
  asset: string;
  tier: Tier;
  shapes: number;
  svgBytes: number;
  renderMs: number;
}

export function costRows(library: Library, ids: readonly string[] = library.ids()): CostRow[] {
  return ids.flatMap(asset => {
    const drawing = library.drawing(asset);
    return TIERS.map(tier => {
      const started = performance.now();
      const svg = library.svg(asset, { tier, ids: createIdScope('c') });
      const renderMs = Math.round((performance.now() - started) * 100) / 100;
      return { asset, tier, shapes: countShapes(drawing.ops, tier), svgBytes: svg.length, renderMs };
    });
  });
}

/** Shapes drawn outside the design box, where a host would cut them off. */
export function clippedShapes(
  ops: readonly Op[], width: number, height: number, tier: Tier, margin = 2,
): Op[] {
  return opsAt(ops, tier).filter(op => {
    if (op.k === 'glow') return false;
    const half = (op.w ?? 0) / 2;
    const [x0, y0, x1, y1] = op.box;
    return x0 - half < margin || y0 - half < margin ||
      x1 + half > width - margin || y1 + half > height - margin;
  });
}

export function assetProblems(library: Library, asset: string): string[] {
  const def = library.get(asset);
  const out: string[] = [];
  for (const pose of library.poses(asset)) {
    const drawing = library.drawing(asset, pose);
    for (const [name, [x, y]] of Object.entries(drawing.anchors)) {
      // Anchors of reused parts move with the pose; only the asset's own must stay inside.
      if (!name.includes('/') && (x < 0 || y < 0 || x > drawing.width || y > drawing.height)) {
        out.push(`${asset} ${pose}: anchor "${name}" outside the design box`);
      }
    }
    for (const tier of TIERS) {
      const shapes = countShapes(drawing.ops, tier);
      if (shapes > TIER_LIMITS[tier].shapes) {
        out.push(`${asset} ${pose} q${tier}: ${shapes} shapes, limit ${TIER_LIMITS[tier].shapes}`);
      }
      if (shapes === 0) out.push(`${asset} ${pose} q${tier}: draws nothing`);
      if (def.kind !== 'tile' && def.kind !== 'texture') {
        const cut = clippedShapes(drawing.ops, drawing.width, drawing.height, tier);
        if (cut.length) {
          out.push(`${asset} ${pose} q${tier}: ${cut.length} shapes leave the design box ${cut[0].box.join(',')}`);
        }
      }
    }
  }
  return out;
}
