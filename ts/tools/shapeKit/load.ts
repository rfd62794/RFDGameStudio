// Node-side loader: reads and checks the authored YAML under shapeKit/data.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileAsset, compileComponentDoc, compileLayout, compileTheme } from '../../src/engine/shapeKit/compile';
import type { AssetDef } from '../../src/engine/shapeKit/art/types';
import type { ComponentDoc, LayoutFile, ThemeFile } from '../../src/engine/shapeKit/ui/types';

const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = resolve(here, '..', '..', 'src', 'engine', 'shapeKit', 'data');
export const ASSET_DIR = join(DATA_DIR, 'assets');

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

export interface LoadedAsset {
  def: AssetDef;
  /** Path under data/assets, forward slashes. */
  file: string;
  /** Size of the authored file with LF line endings. */
  recipeBytes: number;
}

export function loadAssets(dir: string = ASSET_DIR): LoadedAsset[] {
  return yamlFiles(dir).map(path => {
    const file = relative(dir, path).split(sep).join('/');
    const text = readText(path);
    return { def: compileAsset(text, file), file, recipeBytes: Buffer.byteLength(text) };
  });
}

export interface UiData {
  theme: ThemeFile;
  components: ComponentDoc[];
  layouts: LayoutFile[];
}

export function loadUi(dir: string = join(DATA_DIR, 'ui')): UiData {
  const each = <T>(sub: string, compile: (text: string, file: string) => T): T[] =>
    yamlFiles(join(dir, sub)).map(path => compile(readText(path), relative(dir, path)));
  return {
    theme: compileTheme(readText(join(dir, 'theme.yaml'))),
    components: each('components', compileComponentDoc),
    layouts: each('layouts', compileLayout),
  };
}
