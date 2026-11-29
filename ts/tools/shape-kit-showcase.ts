// Shape kit build. Usage (from ts/):
//   npx vite-node tools/shape-kit-showcase.ts -- [--out out/shape-kit]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createLibrary } from '../src/engine/shapeKit/art/library';
import { assetProblems } from '../src/engine/shapeKit/art/report';
import { contactSheets } from '../src/engine/shapeKit/showcase/contact';
import { reviewSheet } from '../src/engine/shapeKit/showcase/sheets';
import { loadAssets } from './shapeKit/load';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

function main(): void {
  const out = resolve(arg('--out', 'out/shape-kit'));
  const loaded = loadAssets();
  const library = createLibrary(loaded.map(a => a.def));
  mkdirSync(join(out, 'sheets'), { recursive: true });
  for (const [name, html] of Object.entries(contactSheets(library))) {
    writeFileSync(join(out, 'sheets', `${name}.html`), html);
  }
  const review = arg('--review', '');
  if (review) {
    const wanted = review.split(',');
    const ids = library.ids().filter(id => wanted.some(w => id.includes(w)));
    writeFileSync(join(out, 'sheets', 'review.html'), reviewSheet(library, ids, `Review ${review}`));
  }
  const problems = library.ids().flatMap(id => assetProblems(library, id));
  console.log(problems.join('\n') || 'no problems');
  console.log(`assets ${loaded.length} -> ${out}`);
}

main();
