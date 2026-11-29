/**
 * For review only: the six plain brand mechs as layers, in the same job format
 * as the game sprites, so the rasteriser and contact sheet can show them. None
 * of these layers is part of the game.
 *
 * Usage (from ts/):  npx vite-node tools/miyoo-brand-jobs.ts -- <output folder>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { arm } from './miyoo-art/arms';
import { head } from './miyoo-art/heads';
import { leg } from './miyoo-art/legs';
import { BRANDS, SURFACES, type Brand } from './miyoo-art/palettes';
import type { Part } from './miyoo-art/parts';
import {
  CANVAS, DRAW_ORDER, GROUND, LEFT_COLUMN, MARGIN, POSES, REVEAL_ORDER, place,
} from './miyoo-art/poses';
import { gradient } from './miyoo-art/shapes';
import { torso } from './miyoo-art/torsos';

function mech(brand: Brand): Part[] {
  const made = { brand, palette: BRANDS[brand], surface: SURFACES[brand] };
  const t = BRANDS[brand];
  return [
    { ...made, slot: 'head', draw: () => head(brand, t) },
    { ...made, slot: 'chest', draw: () => torso(brand, t) },
    { ...made, slot: 'left_arm', draw: (j) => arm(brand, t, -1, j) },
    { ...made, slot: 'right_arm', draw: (j) => arm(brand, t, 1, j) },
    { ...made, slot: 'left_leg', draw: (j) => leg(brand, t, -1, j) },
    { ...made, slot: 'right_leg', draw: (j) => leg(brand, t, 1, j) },
  ];
}

const target = process.argv[process.argv.length - 1];
if (!target || target.endsWith('.ts')) throw new Error('pass the output folder');
const out = resolve(target);
mkdirSync(out, { recursive: true });
const { width, height } = CANVAS;
const document = (content: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" `
  + `height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
const jobs: unknown[] = [];
for (const [name, pose] of Object.entries(POSES)) {
  for (const brand of Object.keys(BRANDS) as Brand[]) {
    for (const part of mech(brand)) {
      const id = `${brand}-${part.slot}`;
      const { content } = place(part, pose);
      writeFileSync(join(out, `${id}-${name}.svg`), document(gradient(part.palette) + content));
      jobs.push({
        file: `${id}-${name}`, part: id, slot: part.slot, pose: name, view: 'front',
        pivot: [0, 0], anchors: { label: [0, 0] }, label_y: 0,
      });
    }
  }
  writeFileSync(join(out, `shadow-${name}.svg`), document(
    `<ellipse cx="${width / 2}" cy="${GROUND}" rx="112" ry="7" fill="#05080b" stroke="${pose.floor}" `
    + 'stroke-width="2.5"/>',
  ));
  jobs.push({ file: `shadow-${name}`, part: null, slot: null, pose: name });
}
writeFileSync(join(out, 'jobs.json'), JSON.stringify({
  canvas: CANVAS, ground: GROUND, margin: MARGIN, draw_order: DRAW_ORDER, reveal_order: REVEAL_ORDER,
  left_column: LEFT_COLUMN, jobs,
}, null, 1));
console.log(`wrote ${jobs.length} review layers`);
