/** The generated catalogue and the checks the build fails on. */

import { createLibrary, type Library } from '../art/library';
import { assetProblems } from '../art/report';
import { countShapes } from '../art/render';
import { TIERS } from '../art/types';
import { effectCost, effectProblems, type EffectTier } from './effects';
import type { LibraryData } from './load';
import { prefabCost, resolvePrefab } from './prefab';

export interface CatalogEntry {
  id: string;
  type: string;
  name: string;
  version: number;
  tags: string[];
  dependencies: string[];
  used_by: string[];
  views?: Record<string, string>;
  /** Cost per tier: drawn shapes, or particles for effects. */
  costs?: Record<string, number>;
}

export interface Catalog {
  version: 1;
  counts: Record<string, number>;
  entries: CatalogEntry[];
}

export const artLibrary = (data: LibraryData): Library => createLibrary(data.assets);

export function checkLibrary(data: LibraryData, library: Library = artLibrary(data)): string[] {
  const problems: string[] = [];
  for (const def of data.assets) {
    // Textures wrap across their edges and tiles fill theirs, so only the shape limits apply.
    const found = assetProblems(library, def.asset);
    problems.push(...(def.kind === 'texture' ? found.filter(p => !p.includes('design box')) : found));
  }
  for (const [id, body] of data.effects) problems.push(...effectProblems(id, body));
  for (const id of data.prefabs.keys()) {
    const states = Object.keys(resolveStates(data, id));
    for (const state of states.length ? states : [undefined]) {
      try {
        resolvePrefab(data, library, id, { state });
      } catch (error) {
        problems.push((error as Error).message);
      }
    }
    for (const event of data.prefabs.get(id)?.events ?? []) {
      if (!data.effects.has(event.effect)) problems.push(`${id}: event effect ${event.effect} is not an effect`);
    }
  }
  return problems;
}

function resolveStates(data: LibraryData, id: string): Record<string, unknown> {
  const parent = data.entries.get(id)?.envelope.extends;
  return { ...(parent ? resolveStates(data, parent) : {}), ...data.prefabs.get(id)?.states };
}

export function buildCatalog(data: LibraryData, library: Library = artLibrary(data)): Catalog {
  const usedBy = new Map<string, string[]>();
  for (const [id, entry] of data.entries) {
    for (const dep of entry.dependencies) usedBy.set(dep, [...(usedBy.get(dep) ?? []), id]);
  }
  const entries = [...data.entries.keys()].sort().map(id => {
    const { envelope, dependencies } = data.entries.get(id)!;
    const out: CatalogEntry = {
      id, type: envelope.type, name: envelope.name, version: envelope.version, tags: envelope.tags,
      dependencies, used_by: (usedBy.get(id) ?? []).sort(),
    };
    if (library.has(id)) {
      out.views = library.coverage(id);
      out.costs = Object.fromEntries(TIERS.map(t => [`q${t}`, countShapes(library.drawing(id).ops, t)]));
    } else if (data.effects.has(id)) {
      out.costs = Object.fromEntries((['q0', 'q1', 'q2', 'q3'] as EffectTier[])
        .map(t => [t, effectCost(data.effects.get(id)!, t)]));
    } else if (data.prefabs.has(id)) {
      const resolved = resolvePrefab(data, library, id);
      out.costs = Object.fromEntries(TIERS.map(t => [`q${t}`, prefabCost(data, resolved, t)]));
    }
    return out;
  });
  const counts: Record<string, number> = {};
  for (const e of entries) counts[e.type] = (counts[e.type] ?? 0) + 1;
  return { version: 1, counts, entries };
}

/** One entry per line, so a change shows as one changed line. */
export function catalogText(catalog: Catalog): string {
  return (
    `{\n"version": ${catalog.version},\n"counts": ${JSON.stringify(catalog.counts)},\n"entries": [\n` +
    `${catalog.entries.map(e => JSON.stringify(e)).join(',\n')}\n]\n}\n`
  );
}

export function searchCatalog(catalog: Catalog, query: { type?: string; tag?: string }): CatalogEntry[] {
  return catalog.entries.filter(e =>
    (!query.type || e.type === query.type) && (!query.tag || e.tags.includes(query.tag)));
}
