/**
 * Reads library files (any number of roots) into checked, compiled documents.
 * Takes file text, so it needs no file system.
 */

import { load } from 'js-yaml';
import { z } from 'zod';
import { compileAsset, compileComponentDoc, compileLayout, compileTheme, formatIssues } from '../compile';
import {
  ASSET_TYPES, effectBody, envelopeSchema, paletteBody, prefabBody, textureBody,
  type EffectBody, type Envelope, type PrefabBody,
} from '../schema/library';
import type { AssetDef, Palette } from '../art/types';
import type { ComponentDoc, LayoutFile, ThemeFile } from '../ui/types';

export interface SourceFile {
  /** Path inside its root, forward slashes: type/category/name.yaml */
  path: string;
  text: string;
  root?: string;
  /** A public file may not depend on a private one. */
  visibility?: 'public' | 'private';
}

export interface Entry {
  envelope: Envelope;
  source: SourceFile;
  /** Ids this file refers to. */
  dependencies: string[];
}

export interface LibraryData {
  entries: Map<string, Entry>;
  /** Everything drawable: sprites, parts, icons, tiles and textures. */
  assets: AssetDef[];
  palettes: Map<string, Palette>;
  effects: Map<string, EffectBody>;
  prefabs: Map<string, PrefabBody>;
  theme?: ThemeFile;
  components: ComponentDoc[];
  layouts: LayoutFile[];
}

const REFERENCE = /^(creature|humanoid|part|prop|structure|nature|item|icon|tile|palette|texture|effect|prefab|token|component|layout)\/[a-z0-9_]+\/[a-z0-9_]+$/;

/** Every string in a body that names another library file. */
export function referencesIn(value: unknown): string[] {
  if (typeof value === 'string') return REFERENCE.test(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(referencesIn);
  if (value && typeof value === 'object') return Object.values(value).flatMap(referencesIn);
  return [];
}

function parse<T>(schema: z.ZodType<T>, value: unknown, file: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(formatIssues(file, result.error));
  return result.data;
}

export function readEnvelope(source: SourceFile): Entry {
  const envelope = parse(envelopeSchema, load(source.text, { filename: source.path }), source.path);
  const fail = (message: string) => { throw new Error(`${source.path}: ${message}`); };
  if (`${envelope.id}.yaml` !== source.path) fail(`id "${envelope.id}" does not match the file path`);
  if (envelope.id.split('/')[0] !== envelope.type) fail(`type "${envelope.type}" does not match the id`);
  const dependencies = [...new Set([
    ...referencesIn(envelope.body), ...(envelope.extends ? [envelope.extends] : []),
  ])].filter(id => id !== envelope.id).sort();
  const declared = new Set(envelope.uses ?? []);
  const undeclared = dependencies.filter(id => !declared.has(id));
  if (undeclared.length) fail(`uses is missing ${undeclared.join(', ')}`);
  const unused = [...declared].filter(id => !dependencies.includes(id));
  if (unused.length) fail(`uses lists files it does not refer to: ${unused.join(', ')}`);
  return { envelope, source, dependencies };
}

/** Parameters stay in range: choices include their default, numbers sit between the limits. */
function checkParams(entry: Entry): void {
  for (const [key, value] of Object.entries(entry.envelope.params ?? {})) {
    const ok = 'options' in value
      ? value.options.includes(value.default)
      : value.min <= value.default && value.default <= value.max;
    if (!ok) throw new Error(`${entry.source.path}: parameter "${key}" has a default out of range`);
  }
}

export function loadLibrary(sources: readonly SourceFile[]): LibraryData {
  const entries = new Map<string, Entry>();
  for (const source of sources) {
    const entry = readEnvelope(source);
    const other = entries.get(entry.envelope.id);
    if (other) throw new Error(`${source.path}: id is already used by ${other.source.root ?? ''}/${other.source.path}`);
    checkParams(entry);
    entries.set(entry.envelope.id, entry);
  }
  for (const entry of entries.values()) {
    for (const id of entry.dependencies) {
      const target = entries.get(id);
      if (!target) throw new Error(`${entry.source.path}: refers to missing file ${id}`);
      if (entry.source.visibility !== 'private' && target.source.visibility === 'private') {
        throw new Error(`${entry.source.path}: a public file may not depend on private ${id}`);
      }
    }
  }
  checkCycles(entries);

  const data: LibraryData = {
    entries, assets: [], palettes: new Map(), effects: new Map(), prefabs: new Map(),
    components: [], layouts: [],
  };
  const of = (type: string) => [...entries.values()].filter(e => e.envelope.type === type);
  for (const e of of('palette')) {
    data.palettes.set(e.envelope.id, parse(paletteBody, e.envelope.body, e.source.path).colours);
  }
  const palette = (value: unknown, file: string): unknown => {
    if (typeof value !== 'string') return value;
    const found = data.palettes.get(value);
    if (!found) throw new Error(`${file}: "${value}" is not a palette`);
    return found;
  };
  for (const e of [...entries.values()]) {
    const { envelope: v, source } = e;
    if ((ASSET_TYPES as readonly string[]).includes(v.type)) {
      const body = { ...v.body } as Record<string, unknown>;
      body.palettes = Object.fromEntries(Object.entries((body.palettes ?? {}) as Record<string, unknown>)
        .map(([key, value]) => [key, palette(value, source.path)]));
      const def = compileAsset(JSON.stringify({
        asset: v.id, version: v.version, kind: v.type, name: v.name, tags: v.tags,
        provenance: v.provenance, ...body,
      }), source.path);
      const options = v.params?.palette;
      if (options && 'options' in options) {
        const missing = options.options.filter(o => !(o in def.palettes));
        if (missing.length) throw new Error(`${source.path}: no palette ${missing.join(', ')}`);
      }
      data.assets.push(def);
    } else if (v.type === 'texture') {
      const body = parse(textureBody, v.body, source.path);
      const colours = palette(body.palette, source.path) as Palette;
      data.assets.push(compileAsset(JSON.stringify({
        asset: v.id, version: v.version, kind: 'texture', name: v.name, tags: v.tags,
        provenance: v.provenance, body_plan: 'texture', profile: 'prop', seed: body.seed,
        design: { width: body.size, height: body.size, origin: [body.size / 2, body.size / 2] },
        line: body.size / 200, particles: 'none', mark: Object.keys(colours).slice(0, 3),
        palettes: { default: colours }, parts: body.layers, poses: { idle: {} },
      }), source.path));
    } else if (v.type === 'effect') {
      data.effects.set(v.id, parse(effectBody, v.body, source.path));
    } else if (v.type === 'prefab') {
      data.prefabs.set(v.id, parse(prefabBody, v.body, source.path));
    } else if (v.type === 'token') {
      data.theme = compileTheme(JSON.stringify({ version: v.version, ...v.body }), source.path);
    } else if (v.type === 'component') {
      const { renderer, ...rest } = v.body;
      data.components.push(compileComponentDoc(
        JSON.stringify({ id: renderer, version: v.version, ...rest }), source.path));
    } else if (v.type === 'layout') {
      data.layouts.push(compileLayout(JSON.stringify({
        layout: v.id.split('/')[2], version: v.version, name: v.name, ...v.body,
      }), source.path));
    }
  }
  const byId = <T>(key: (item: T) => string) => (a: T, b: T) => key(a).localeCompare(key(b));
  data.assets.sort(byId(a => a.asset));
  data.components.sort(byId(c => c.id));
  data.layouts.sort(byId(l => l.layout));
  return data;
}

/** Longest chain of files that include one another. */
export const MAX_NESTING = 5;

export function checkCycles(entries: ReadonlyMap<string, Entry>): void {
  const depth = new Map<string, number>();
  const visit = (id: string, trail: string[]): number => {
    if (trail.includes(id)) throw new Error(`reference cycle: ${[...trail, id].join(' -> ')}`);
    const known = depth.get(id);
    if (known !== undefined) return known;
    const entry = entries.get(id);
    const deepest = Math.max(0, ...(entry?.dependencies ?? []).map(d => visit(d, [...trail, id])));
    // Only prefabs count towards the nesting limit.
    const mine = deepest + (entry?.envelope.type === 'prefab' ? 1 : 0);
    if (mine > MAX_NESTING) throw new Error(`${id}: prefabs nest deeper than ${MAX_NESTING}`);
    depth.set(id, mine);
    return mine;
  };
  for (const id of entries.keys()) visit(id, []);
}
