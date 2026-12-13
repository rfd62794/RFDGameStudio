// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * Writes tests/fixtures/rng_parity_golden.json from the TypeScript generators.
 * Usage (from ts/): npx vite-node tools/gen-rng-parity-golden.ts [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serializeGolden, GOLDEN_PATH_FROM_ROOT } from '../tests/_shared/rngParityGolden';

const target = resolve(process.cwd(), '..', GOLDEN_PATH_FROM_ROOT);
const fresh = serializeGolden();
if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8');
  if (current !== fresh) { console.error('rng parity golden is stale; regenerate it'); process.exit(1); }
  console.log('rng parity golden is fresh');
} else {
  writeFileSync(target, fresh);
  console.log('wrote ' + target);
}
