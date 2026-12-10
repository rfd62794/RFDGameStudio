/**
 * Usage (from ts/):
 *   npm run a2ui:build                         compile every src/games/<id>/ui/*.yaml and
 *                                              src/standalone/<id>/ui/*.yaml to *.json beside it
 *   npm run a2ui:build -- src/games/shoal/ui   compile only the screens in these folders
 *   npm run a2ui:build -- --check              fail when a compiled file is missing or out of date
 * Each screen is checked against the rfd-studio catalog; issues print as file:line: message.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { A2uiBuildError, compileScreen, screenJson } from '../src/ui/a2ui/build';

const TS_ROOT = resolve(__dirname, '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const dirs = args.filter((a) => !a.startsWith('--')).map((d) => resolve(TS_ROOT, d));
if (!dirs.length) {
  for (const home of ['games', 'standalone']) {
    const base = join(TS_ROOT, 'src', home);
    for (const g of readdirSync(base)) if (existsSync(join(base, g, 'ui'))) dirs.push(join(base, g, 'ui'));
  }
}

let failed = 0;
for (const dir of dirs) {
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort()) {
    const src = join(dir, name);
    const out = src.replace(/\.yaml$/, '.json');
    const shown = relative(TS_ROOT, src);
    try {
      const text = screenJson(compileScreen(readFileSync(src, 'utf8').replace(/\r\n/g, '\n'), shown));
      if (check) {
        if (!existsSync(out) || readFileSync(out, 'utf8').replace(/\r\n/g, '\n') !== text) {
          console.error(`${relative(TS_ROOT, out)}: out of date; run npm run a2ui:build`);
          failed++;
        }
      } else {
        writeFileSync(out, text);
        console.log(`${shown} -> ${relative(TS_ROOT, out)}`);
      }
    } catch (e) {
      console.error(e instanceof A2uiBuildError ? e.message : `${shown}: ${(e as Error).message}`);
      failed++;
    }
  }
}
process.exit(failed ? 1 : 0);
