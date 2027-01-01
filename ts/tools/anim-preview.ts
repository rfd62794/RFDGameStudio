// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMO_RIGS, SETS, PROFILES } from '../src/engine/anim';
import { filmstripSvg, previewHtml } from '../src/engine/anim/preview';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, '../src/engine/anim/preview'));

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), previewHtml({ rigs: DEMO_RIGS, sets: SETS }));

let count = 0;
for (const p of PROFILES) {
  const dir = join(out, 'filmstrips', p);
  mkdirSync(dir, { recursive: true });
  for (const [name, clip] of Object.entries(SETS[p].clips)) {
    writeFileSync(join(dir, `${name}.svg`), filmstripSvg(DEMO_RIGS[p], clip));
    count++;
  }
}
console.log(`wrote ${out}/index.html and ${count} filmstrips`);
