/**
 * Writes the SVG sources of the wide battle view sprites: every registered
 * Chimera Wilds part and Chimera Scrapyard brand part in every fighting stance at three vector-rendered sizes,
 * plus the arena, foreground and impact burst layers. `jobs.json` in each
 * folder tells the rasteriser how to crop and index them.
 *
 * The output depends on nothing but these sources: no picture is read, and no
 * image model is involved.
 *
 * Usage (from ts/):  npx vite-node tools/miyoo-battle-sprites.ts -- <output folder>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { backdropPit, backdropWide } from './miyoo-art/arena';
import { battleShadow, placeBattle } from './miyoo-art/battle-figure';
import { BATTLE_STANCES, STANCE_NAMES } from './miyoo-art/battle-stances';
import { BATTLE_SIZES, DESIGN, USED_STANCES, type BattleSize } from './miyoo-art/battle-sizes';
import { burstGlance, burstHit } from './miyoo-art/burst';
import { foregroundA } from './miyoo-art/foreground';
import { BRAND_PARTS } from './miyoo-art/brand-parts';
import { PARTS } from './miyoo-art/parts';
import { gradient, type Point } from './miyoo-art/shapes';

interface SizeJob {
  file: string;
  part: string | null;
  slot: string | null;
  pose: string;
  view?: 'front';
  anchors?: Record<string, Point>;
}

interface SceneJob {
  file: string;
  origin?: Point;
}

function document(content: string, width: number, height: number, viewBox?: string): string {
  const box = viewBox ?? `0 0 ${width} ${height}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `
    + `viewBox="${box}">${content}</svg>`;
}

const battleDocument = (content: string, size: BattleSize): string => document(
  content,
  size.canvas.width,
  size.canvas.height,
  `${DESIGN.x} ${DESIGN.y} ${DESIGN.width} ${DESIGN.height}`,
);

const rounded = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

function scalePoint(size: BattleSize, [x, y]: Point): Point {
  return rounded([(x - DESIGN.x) * size.scale, (y - DESIGN.y) * size.scale]);
}

function writeSize(out: string, size: BattleSize): number {
  mkdirSync(out, { recursive: true });
  const jobs: SizeJob[] = [];
  for (const stanceName of STANCE_NAMES) {
    const stance = BATTLE_STANCES[stanceName];
    for (const [id, part] of Object.entries({ ...PARTS, ...BRAND_PARTS })) {
      const placed = placeBattle(
        part,
        stance,
        size.plain ? 'plain' : part.surface,
        size.ink,
        !size.plain,
      );
      const file = `${id}-${stanceName}`;
      writeFileSync(join(out, `${file}.svg`), battleDocument(gradient(part.palette) + placed.content, size));
      jobs.push({
        file,
        part: id,
        slot: part.slot,
        pose: stanceName,
        view: 'front',
        anchors: Object.fromEntries(
          Object.entries(placed.anchors).map(([name, point]) => [name, scalePoint(size, point)]),
        ),
      });
    }
    const shadow = `shadow-${stanceName}`;
    writeFileSync(join(out, `${shadow}.svg`), battleDocument(battleShadow(stance), size));
    jobs.push({ file: shadow, part: null, slot: null, pose: stanceName });
  }
  writeFileSync(
    join(out, 'jobs.json'),
    JSON.stringify({
      canvas: size.canvas,
      origin: size.origin,
      outline: size.outline,
      draw_order: Object.fromEntries(
        STANCE_NAMES.map((name) => [name, BATTLE_STANCES[name].order]),
      ),
      jobs,
    }, null, 1),
  );
  return jobs.length;
}

function writeScene(out: string): void {
  mkdirSync(out, { recursive: true });
  const layers: Record<string, { content: string; origin?: Point }> = {
    'backdrop-wide': { content: backdropWide() },
    'backdrop-pit': { content: backdropPit() },
    'foreground-a': { content: foregroundA() },
    'burst-hit': { content: burstHit(), origin: [320, 240] },
    'burst-glance': { content: burstGlance(), origin: [320, 240] },
  };
  const jobs: SceneJob[] = [];
  for (const [file, layer] of Object.entries(layers)) {
    writeFileSync(join(out, `${file}.svg`), document(layer.content, 640, 480));
    jobs.push({ file, ...(layer.origin ? { origin: layer.origin } : {}) });
  }
  writeFileSync(
    join(out, 'jobs.json'),
    JSON.stringify({ canvas: { width: 640, height: 480 }, scene: true, jobs }, null, 1),
  );
}

function main(out: string): void {
  mkdirSync(out, { recursive: true });
  let count = 0;
  for (const size of Object.values(BATTLE_SIZES)) {
    count += writeSize(join(out, size.id), size);
  }
  writeScene(join(out, 'scene'));
  writeFileSync(join(out, 'used.json'), `${JSON.stringify(USED_STANCES, null, 1)}\n`);
  console.log(`wrote ${count} battle SVG layers and 5 scene layers to ${out}`);
}

const target = process.argv[process.argv.length - 1];
if (!target || target.endsWith('.ts')) throw new Error('pass the output folder');
main(resolve(target));
