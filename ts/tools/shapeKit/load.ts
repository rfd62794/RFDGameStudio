// Node-side loader: reads the authored YAML of one or more library roots.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLibrary, type LibraryData, type SourceFile } from '../../src/engine/shapeKit/library/load';
import type { AssetDef } from '../../src/engine/shapeKit/art/types';
import type { ComponentDoc, LayoutFile, ThemeFile } from '../../src/engine/shapeKit/ui/types';

const here = dirname(fileURLToPath(import.meta.url));
/** The public library at the repository root. */
export const LIBRARY_DIR = resolve(here, '..', '..', '..', 'library');

export function yamlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return yamlFiles(path);
      return entry.name.endsWith('.yaml') ? [path] : [];
    })
    .sort();
}

export const readText = (path: string): string =>
  readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

export interface Root {
  dir: string;
  visibility: 'public' | 'private';
}

export function sourcesOf(root: Root): SourceFile[] {
  return yamlFiles(root.dir).map(path => ({
    path: relative(root.dir, path).split(sep).join('/'),
    text: readText(path),
    root: root.dir,
    visibility: root.visibility,
  }));
}

export function loadData(roots: Root[] = [{ dir: LIBRARY_DIR, visibility: 'public' }]): LibraryData {
  return loadLibrary(roots.flatMap(sourcesOf));
}

export interface LoadedAsset {
  def: AssetDef;
  /** Path inside the library, forward slashes. */
  file: string;
  /** Size of the authored file with LF line endings. */
  recipeBytes: number;
}

export function loadAssets(data: LibraryData = loadData()): LoadedAsset[] {
  return data.assets.map(def => {
    const { source } = data.entries.get(def.asset)!;
    return { def, file: source.path, recipeBytes: Buffer.byteLength(source.text) };
  });
}

export interface UiData {
  theme: ThemeFile;
  components: ComponentDoc[];
  layouts: LayoutFile[];
}

export function loadUi(data: LibraryData = loadData()): UiData {
  if (!data.theme) throw new Error('the library has no theme token file');
  return { theme: data.theme, components: data.components, layouts: data.layouts };
}
