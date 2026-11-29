/** Places a prefab's nodes (assets, effects, other prefabs) and draws the result. */

import { createIdScope, fmt, type IdScope, type Pt } from '../../artGen/primitives';
import { countShapes, renderDrawing, tierNumber } from '../art/render';
import { resolveDrawing } from '../art/resolve';
import { facingOf } from '../art/views';
import type { AssetDef, Drawing, Tier, View } from '../art/types';
import type { Library } from '../art/library';
import type { PrefabBody, PrefabNode } from '../schema/library';
import { effectCost, effectStill, type EffectTier } from './effects';
import { MAX_NESTING, type LibraryData } from './load';

export interface PrefabOptions {
  state?: string;
  params?: Record<string, string | number>;
}

export type Instance =
  | { kind: 'asset'; node: string; x: number; y: number; scale: number; flip: boolean; minTier: Tier; drawing: Drawing }
  | { kind: 'effect'; node: string; x: number; y: number; scale: number; minTier: Tier; effect: string };

export interface ResolvedPrefab {
  id: string;
  design: { width: number; height: number; origin: Pt };
  /** Draw order. Coordinates are prefab space: x right, y up. */
  instances: Instance[];
}

/** A prefab with its parents folded in: nodes are replaced by id, new ones appended. */
export function expandPrefab(data: LibraryData, id: string, trail: string[] = []): PrefabBody {
  const body = data.prefabs.get(id);
  const entry = data.entries.get(id);
  if (!body || !entry) throw new Error(`unknown prefab "${id}"`);
  if (trail.includes(id)) throw new Error(`prefab cycle at "${id}"`);
  if (!entry.envelope.extends) return body;
  const parent = expandPrefab(data, entry.envelope.extends, [...trail, id]);
  const nodes = new Map((parent.nodes ?? []).map(n => [n.id, n]));
  for (const node of body.nodes ?? []) nodes.set(node.id, { ...nodes.get(node.id), ...node });
  return {
    ...parent, ...body, nodes: [...nodes.values()],
    states: { ...parent.states, ...body.states },
    params: { ...parent.params, ...body.params },
  };
}

/** Parameter values: the envelope defaults (parents first), the body's changes, then the caller's. */
export function prefabParams(
  data: LibraryData, id: string, given: Record<string, string | number> = {},
): Record<string, string | number> {
  const chain: string[] = [];
  for (let at: string | undefined = id; at; at = data.entries.get(at)?.envelope.extends) chain.unshift(at);
  const out: Record<string, string | number> = {};
  for (const link of chain) {
    for (const [key, p] of Object.entries(data.entries.get(link)?.envelope.params ?? {})) out[key] = p.default;
  }
  Object.assign(out, expandPrefab(data, id).params, given);
  for (const link of chain) {
    for (const [key, p] of Object.entries(data.entries.get(link)?.envelope.params ?? {})) {
      const value = out[key];
      const ok = 'options' in p ? p.options.includes(String(value)) : Number(value) >= p.min && Number(value) <= p.max;
      if (!ok) throw new Error(`${id}: parameter "${key}" = ${value} is out of range`);
    }
  }
  return out;
}

const substitute = (value: string | undefined, params: Record<string, string | number>) =>
  value?.startsWith('$') ? String(params[value.slice(1)]) : value;

/** The asset with some of its reused parts swapped. */
export function withSlots(def: AssetDef, slots: Record<string, string>): AssetDef {
  const missing = Object.keys(slots).filter(s => !def.parts.some(p => p.id === s && p.use));
  if (missing.length) throw new Error(`${def.asset}: no slot ${missing.join(', ')}`);
  return {
    ...def,
    asset: def.asset,
    views: { ...def.views, symmetric: false },
    parts: def.parts.map(p => (p.use && slots[p.id] ? { ...p, use: { ...p.use, asset: slots[p.id] } } : p)),
  };
}

export function resolvePrefab(
  data: LibraryData, library: Library, id: string, opts: PrefabOptions = {}, depth = 1,
): ResolvedPrefab {
  if (depth > MAX_NESTING) throw new Error(`${id}: prefabs nest deeper than ${MAX_NESTING}`);
  const body = expandPrefab(data, id);
  const params = prefabParams(data, id, opts.params);
  const state = opts.state ?? Object.keys(body.states ?? {})[0];
  const rule = state ? body.states?.[state] : undefined;
  if (opts.state && !rule) throw new Error(`${id}: no state "${opts.state}"`);
  const design = body.design ?? { width: 320, height: 240, origin: [160, 200] };
  const instances: Instance[] = [];
  const anchors = new Map<string, Pt>();

  const placeOf = (node: PrefabNode): Pt => {
    if (!node.at) return [0, 0];
    if (typeof node.at !== 'string') return [node.at[0], node.at[1]];
    const found = anchors.get(node.at);
    if (!found) throw new Error(`${id}: no anchor "${node.at}" before node "${node.id}"`);
    return found;
  };

  for (const node of body.nodes ?? []) {
    if (rule?.hide?.includes(node.id)) continue;
    const settings = { ...node.with, ...rule?.with?.[node.id] };
    const palette = substitute(settings.palette, params);
    const scale = settings.scale ?? 1;
    const [x0, y0] = placeOf(node);
    const copies = node.repeat?.count ?? 1;
    const minTier = node.tier ? tierNumber(node.tier) : 0;
    for (let i = 0; i < copies; i++) {
      const flip = node.repeat?.mirror === true && i % 2 === 1;
      const x = (flip ? -x0 : x0) + (node.repeat?.step?.[0] ?? 0) * i;
      const y = y0 + (node.repeat?.step?.[1] ?? 0) * i;
      if (data.effects.has(node.use)) {
        instances.push({ kind: 'effect', node: node.id, x, y, scale, minTier, effect: node.use });
      } else if (data.prefabs.has(node.use)) {
        const child = resolvePrefab(data, library, node.use, {}, depth + 1);
        instances.push(...child.instances.map(c => ({
          ...c, node: `${node.id}/${c.node}`, x: x + c.x * scale, y: y + c.y * scale,
          scale: c.scale * scale, minTier: Math.max(c.minTier, minTier) as Tier,
        })));
      } else {
        const base = library.get(node.use);
        const def = node.slots ? withSlots(base, node.slots) : base;
        const variant = palette && def.palettes[palette] ? palette : 'default';
        if (palette && !def.palettes[palette]) throw new Error(`${id}: ${node.use} has no palette "${palette}"`);
        const view: View = settings.view ?? facingOf(def);
        const drawing = resolveDrawing(def, library.get, settings.pose ?? 'idle', variant, {}, view);
        instances.push({ kind: 'asset', node: node.id, x, y, scale, flip, minTier, drawing });
        if (i === 0) {
          const [ox, oy] = def.design.origin;
          for (const [name, [sx, sy]] of Object.entries(drawing.anchors)) {
            anchors.set(`${node.id}.${name}`, [x + (sx - ox) * scale, y + (oy - sy) * scale]);
          }
        }
      }
    }
  }
  return { id, design: { ...design, origin: [design.origin[0], design.origin[1]] }, instances };
}

const effectTier = (tier: Tier): EffectTier => `q${Math.min(3, tier)}` as EffectTier;

/** Drawn shapes plus effect particles at a tier, prefab children included. */
export function prefabCost(data: LibraryData, prefab: ResolvedPrefab, tier: Tier): number {
  return prefab.instances.filter(i => i.minTier <= tier).reduce((total, i) => total + (
    i.kind === 'asset'
      ? countShapes(i.drawing.ops, tier)
      : effectCost(data.effects.get(i.effect)!, effectTier(tier))
  ), 0);
}

export function renderPrefab(
  data: LibraryData, prefab: ResolvedPrefab,
  opts: { tier?: Tier; ids?: IdScope; width?: number } = {},
): string {
  const tier = opts.tier ?? 2;
  const ids = opts.ids ?? createIdScope('pf');
  const { width, height, origin } = prefab.design;
  const body = prefab.instances.filter(i => i.minTier <= tier).map(i => {
    const x = origin[0] + i.x;
    const y = origin[1] - i.y;
    if (i.kind === 'effect') {
      return effectStill(`${prefab.id}/${i.node}`, data.effects.get(i.effect)!, [x, y], effectTier(tier), i.scale);
    }
    const d = i.drawing;
    const [px, py] = d.anchors.pivot;
    const svg = renderDrawing(d, {
      tier, ids, width: d.width * i.scale, height: d.height * i.scale,
      x: x - px * i.scale, y: y - py * i.scale,
    });
    return i.flip ? `<g transform="translate(${fmt(2 * x)} 0) scale(-1 1)">${svg}</g>` : svg;
  }).join('');
  const w = opts.width ?? width;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}" height="${fmt((w * height) / width)}" ` +
    `viewBox="0 0 ${width} ${height}" role="img" aria-label="${prefab.id}">${body}</svg>`
  );
}
