// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * Writes tests/golden/shoal_golden.json from the TypeScript Shoal sim.
 * Usage (from ts/): npx vite-node tools/gen-shoal-golden.ts [--check]
 * The vectors only change when the sim's behaviour changes on purpose.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createShoalSimulation } from '../src/games/shoal/simulation';
import { GOLDEN_PATH_FROM_TS, recordAll, serializeGolden } from '../tests/_shared/shoalGolden';

const target = resolve(process.cwd(), GOLDEN_PATH_FROM_TS);
const fresh = serializeGolden(recordAll(createShoalSimulation));
if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8');
  if (current !== fresh) { console.error('shoal golden is stale; regenerate it'); process.exit(1); }
  console.log('shoal golden is fresh');
} else {
  writeFileSync(target, fresh);
  console.log('wrote ' + target);
}
