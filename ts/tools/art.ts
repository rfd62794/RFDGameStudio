// The library tool. Usage (from ts/):
//   npm run art -- check                       fail on any broken file, reference or limit
//   npm run art -- build                       check, then write library/catalog.json
//   npm run art -- search [--type t] [--tag g]
//   npm run art -- report                      counts by type and category
// Add --root <dir> (public) or --private-root <dir> to load more packs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { artLibrary, buildCatalog, catalogText, checkLibrary, searchCatalog } from '../src/engine/shapeKit/library/catalog';
import { LIBRARY_DIR, loadData, type Root } from './shapeKit/load';

function values(name: string): string[] {
  return process.argv.flatMap((a, i) => (a === name && process.argv[i + 1] ? [process.argv[i + 1]] : []));
}

function main(): number {
  const command = process.argv.slice(2).find(a => ['check', 'build', 'search', 'report'].includes(a));
  if (!command) {
    console.error('usage: art check|build|search|report');
    return 2;
  }
  const roots: Root[] = [
    { dir: LIBRARY_DIR, visibility: 'public' },
    ...values('--root').map(d => ({ dir: resolve(d), visibility: 'public' as const })),
    ...values('--private-root').map(d => ({ dir: resolve(d), visibility: 'private' as const })),
  ];
  const data = loadData(roots);
  const library = artLibrary(data);
  const catalog = buildCatalog(data, library);
  if (command === 'search') {
    const found = searchCatalog(catalog, { type: values('--type')[0], tag: values('--tag')[0] });
    console.log(found.map(e => `${e.id}  [${e.tags.join(', ')}]`).join('\n'));
    console.log(`${found.length} found`);
    return 0;
  }
  if (command === 'report') {
    const byCategory: Record<string, number> = {};
    for (const e of catalog.entries) {
      const key = e.id.split('/').slice(0, 2).join('/');
      byCategory[key] = (byCategory[key] ?? 0) + 1;
    }
    console.log(Object.entries(catalog.counts).map(([t, n]) => `${t.padEnd(10)} ${n}`).join('\n'));
    console.log(Object.entries(byCategory).map(([c, n]) => `${c}: ${n}`).join(', '));
    console.log(`${catalog.entries.length} files`);
    return 0;
  }
  const problems = checkLibrary(data, library);
  const file = join(LIBRARY_DIR, 'catalog.json');
  const wanted = catalogText(buildCatalog({ ...data }, library));
  if (command === 'build' && !problems.length && roots.length === 1) {
    writeFileSync(file, wanted);
    console.log(`wrote ${file}`);
  } else if (command === 'check' && roots.length === 1) {
    const current = existsSync(file) ? readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
    if (current !== wanted) problems.push('library/catalog.json is out of date: run `npm run art -- build`');
  }
  console.log(problems.join('\n') || `ok: ${catalog.entries.length} files, no problems`);
  return problems.length ? 1 : 0;
}

process.exit(main());
