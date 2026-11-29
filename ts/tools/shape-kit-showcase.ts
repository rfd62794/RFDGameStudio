// Shape kit build. Usage (from ts/):
//   npx vite-node tools/shape-kit-showcase.ts -- [--out out/shape-kit] [--copy <dir>] [--review a,b]
// Writes showcase.html, report.json, bake.json and sheets/*.html into --out.
// For contact sheet PNGs and baked PNG sizes run tools/shape_kit_bake.py on the
// output folder, then run this again so the page picks up bytes.json.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { createIdScope } from '../src/engine/artGen/primitives';
import { createLibrary, type Library } from '../src/engine/shapeKit/art/library';
import { SIZE_PRESETS, type SizeName } from '../src/engine/shapeKit/art/render';
import { assetProblems, costRows } from '../src/engine/shapeKit/art/report';
import { TIERS } from '../src/engine/shapeKit/art/types';
import { contactSheets, librarySheets, uiSheets } from '../src/engine/shapeKit/showcase/contact';
import { showcasePage, type ByteRow, type CostSummary } from '../src/engine/shapeKit/showcase/page';
import { reviewSheet } from '../src/engine/shapeKit/showcase/sheets';
import { loadAssets, loadData, loadUi, type LoadedAsset } from './shapeKit/load';

const BAKED: SizeName[] = ['icon', 'small', 'medium', 'large', 'hero', 'web'];

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function bakeJobs(library: Library) {
  const ids = createIdScope('bake');
  return library.ids().flatMap(asset => BAKED.map(size => {
    const preset = SIZE_PRESETS[size];
    return {
      key: `${asset}|${size}`, width: preset.width, height: preset.height,
      svg: library.svg(asset, { size, ids }),
    };
  }));
}

function byteRows(library: Library, loaded: LoadedAsset[], out: string): ByteRow[] {
  const file = join(out, 'bytes.json');
  const baked: Record<string, { png: number }> = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8')) : {};
  return loaded.map(({ def, recipeBytes }) => ({
    asset: def.asset,
    recipe: recipeBytes,
    shapes: gzipSync(JSON.stringify(library.drawing(def.asset).ops)).length,
    png: Object.fromEntries(BAKED.flatMap(size => {
      const found = baked[`${def.asset}|${size}`];
      const { width, height } = SIZE_PRESETS[size];
      return found ? [[`${width}x${height}`, found.png]] : [];
    })),
  }));
}

function costSummary(library: Library): CostSummary[] {
  const rows = costRows(library);
  return TIERS.map(tier => {
    const at = rows.filter(r => r.tier === tier);
    const of = (key: 'shapes' | 'svgBytes' | 'renderMs') => ({
      average: Math.round((at.reduce((n, r) => n + r[key], 0) / at.length) * 100) / 100,
      max: Math.max(...at.map(r => r[key])),
    });
    return { tier, shapes: of('shapes'), svgBytes: of('svgBytes'), renderMs: of('renderMs') };
  });
}

async function main(): Promise<void> {
  const out = resolve(arg('--out', 'out/shape-kit'));
  const data = loadData();
  const loaded = loadAssets(data);
  const library = createLibrary(data.assets);
  const ui = loadUi(data);
  mkdirSync(join(out, 'sheets'), { recursive: true });
  for (const [name, html] of Object.entries({ ...contactSheets(library), ...uiSheets(library, ui), ...librarySheets(data, library) })) {
    writeFileSync(join(out, 'sheets', `${name}.html`), html);
  }
  const review = arg('--review', '');
  if (review) {
    const wanted = review.split(',');
    const ids = library.ids().filter(id => wanted.some(w => id.includes(w)));
    writeFileSync(join(out, 'sheets', 'review.html'), reviewSheet(library, ids, `Review ${review}`));
  }
  writeFileSync(join(out, 'bake.json'), JSON.stringify(bakeJobs(library)));

  const bundle = await build({
    entryPoints: [fileURLToPath(new URL('../src/engine/shapeKit/showcase/browser.ts', import.meta.url))],
    bundle: true, minify: true, format: 'iife', target: 'es2020', write: false,
  });
  const bytes = byteRows(library, loaded, out);
  const costs = costSummary(library);
  const html = showcasePage({ library, data, ui, bytes, costs, script: bundle.outputFiles[0].text });
  writeFileSync(join(out, 'showcase.html'), html);
  writeFileSync(join(out, 'report.json'), JSON.stringify({
    costs, bytes,
    coverage: Object.fromEntries(library.ids().map(id => [id, library.coverage(id)])),
  }, null, 1));
  const copy = arg('--copy', '');
  if (copy) {
    mkdirSync(copy, { recursive: true });
    copyFileSync(join(out, 'showcase.html'), join(copy, 'showcase.html'));
  }
  const problems = library.ids().flatMap(id => assetProblems(library, id));
  console.log(problems.join('\n') || 'no problems');
  console.log(`assets ${loaded.length}, showcase ${(html.length / 1048576).toFixed(2)} MB -> ${out}`);
  console.log(costs.map(c => `q${c.tier} shapes ${c.shapes.average}/${c.shapes.max} svg ${c.svgBytes.average}/${c.svgBytes.max} ms ${c.renderMs.average}/${c.renderMs.max}`).join('\n'));
}

await main();
