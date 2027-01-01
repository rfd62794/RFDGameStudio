// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// tsc emits extensionless relative imports. Node ESM needs the .js suffix on the built files.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist', import.meta.url));

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (full.endsWith('.js') || full.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

const spec = /((?:from|import)\s+['"])(\.[^'"]+)(['"])/g;

for (const file of walk(dist)) {
  const before = readFileSync(file, 'utf8');
  const after = before.replace(spec, (all, start, path, end) => {
    if (path.endsWith('.js') || path.endsWith('.json')) return all;
    return start + path + '.js' + end;
  });
  if (after !== before) writeFileSync(file, after);
}
