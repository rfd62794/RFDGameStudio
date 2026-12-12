/**
 * Writes one SVG per Chimera Wilds part, Chimera Scrapyard brand part and pose
 * for the Miyoo host, from the code-drawn art in `miyoo-art/`. Each file holds the whole canvas with only
 * that part drawn, so layers stack into one figure. `jobs.json` tells the
 * rasteriser what each file is, its pivot and anchors, and where the part's name
 * goes.
 *
 * The output depends on nothing but these sources: no picture is read, and no
 * image model is involved.
 *
 * Usage (from ts/):  npx vite-node tools/miyoo-sprites.ts -- <output folder>
 * Then rasterise:    hosts/miyoo/scripts/sprites.ps1 does both.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BRAND_PARTS } from './miyoo-art/brand-parts';
import { PARTS } from './miyoo-art/parts';
import {
  CANVAS, DRAW_ORDER, GROUND, LEFT_COLUMN, MARGIN, POSES, REVEAL_ORDER, place, type Pose,
} from './miyoo-art/poses';
import { gradient, type Point } from './miyoo-art/shapes';

interface Job {
  file: string;
  part: string | null;
  slot: string | null;
  pose: string;
  /** Which drawing of the part this is. Only the front exists so far. */
  view?: 'front';
  pivot?: Point;
  anchors?: Record<string, Point>;
  label_y?: number;
}

function document(content: string): string {
  const { width, height } = CANVAS;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `
    + `viewBox="0 0 ${width} ${height}">${content}</svg>`;
}

/** A soft light behind the figure, and a floor shadow ringed in the pose's colour. */
function backdrop(pose: Pose): string {
  const centre = CANVAS.width / 2;
  return '<radialGradient id="light"><stop offset="0" stop-color="#2f4357"/>'
    + '<stop offset="0.6" stop-color="#243445" stop-opacity="0.7"/>'
    + '<stop offset="1" stop-color="#243445" stop-opacity="0"/></radialGradient>'
    + `<ellipse cx="${centre}" cy="158" rx="118" ry="148" fill="url(#light)"/>`
    + `<ellipse cx="${centre}" cy="${GROUND}" rx="112" ry="7" fill="#05080b" fill-opacity="0.55" `
    + `stroke="${pose.floor}" stroke-width="2.5"/>`;
}

const rounded = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

function main(out: string): void {
  mkdirSync(out, { recursive: true });
  const jobs: Job[] = [];
  for (const [name, pose] of Object.entries(POSES)) {
    for (const [id, part] of Object.entries({ ...PARTS, ...BRAND_PARTS })) {
      const { content, anchors, pivot } = place(part, pose);
      const file = `${id}-${name}`;
      writeFileSync(join(out, `${file}.svg`), document(gradient(part.palette) + content));
      const named = Object.fromEntries(
        Object.entries(anchors).map(([key, point]) => [key, rounded(point)]),
      );
      jobs.push({
        file, part: id, slot: part.slot, pose: name, view: 'front', pivot: rounded(pivot), anchors: named,
        label_y: Math.round(anchors.label[1]) + (pose.nameShift[part.slot] ?? 0),
      });
    }
    const file = `shadow-${name}`;
    writeFileSync(join(out, `${file}.svg`), document(backdrop(pose)));
    jobs.push({ file, part: null, slot: null, pose: name });
  }
  writeFileSync(
    join(out, 'jobs.json'),
    JSON.stringify({
      canvas: CANVAS,
      ground: GROUND,
      margin: MARGIN,
      draw_order: DRAW_ORDER,
      reveal_order: REVEAL_ORDER,
      left_column: LEFT_COLUMN,
      jobs,
    }, null, 1),
  );
  console.log(`wrote ${jobs.length} SVG layers to ${out}`);
}

const target = process.argv[process.argv.length - 1];
if (!target || target.endsWith('.ts')) throw new Error('pass the output folder');
main(resolve(target));
