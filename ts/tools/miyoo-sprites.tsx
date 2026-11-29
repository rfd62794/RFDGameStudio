/**
 * Writes one SVG per Chimera Wilds part and pose for the Miyoo host, using the
 * studio's paper doll as it is. Each file holds the whole canvas with only that
 * part's slot drawn, so layers stack into the same figure.
 *
 * Usage (from ts/):  npx vite-node tools/miyoo-sprites.tsx -- <output folder>
 * Then rasterise:    hosts/miyoo/scripts/sprites.ps1 does both.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { calculatePose } from '../src/engine/paperDoll/chimeraAnimationEngine';
import { SvgCreatureRenderer } from '../src/engine/paperDoll/chimeraSvgCreatureRenderer';
import type { AnimationType, Brand, CreatureConfig, QualityTier, SlotType } from '../src/engine/paperDoll/chimeraTypes';

interface PartMapping {
  slot: string;
  brand: Brand;
  quality: QualityTier;
  cyberOrganic: number;
  match: 'good' | 'approximate' | 'placeholder';
  /** Brand colours swapped for this part only, as `#rrggbb` to `#rrggbb`. */
  recolour?: Record<string, string>;
}

interface Mapping {
  canvas: { width: number; height: number; viewBox: string };
  poses: Record<string, { animation: AnimationType; t: number }>;
  parts: Record<string, PartMapping>;
}

/** The renderer's draw order for a humanoid seen from the front: legs behind, arms in front. */
const DRAW_ORDER: SlotType[] = ['leftLeg', 'rightLeg', 'chest', 'head', 'leftArm', 'rightArm'];
/** Facing front, the renderer also draws a tail first. No part of this game is a tail. */
const TAILS = 1;
/** The names of these slots go left of the figure, the others right. */
const LEFT_COLUMN = ['head', 'left_arm', 'left_leg'];
const SLOT_NAMES: Record<SlotType, string> = {
  leftLeg: 'left_leg', leftArm: 'left_arm', chest: 'chest',
  head: 'head', rightLeg: 'right_leg', rightArm: 'right_arm',
};
/** One brand drives the motion for every part, so all layers share one skeleton. */
const POSE_BRAND: Brand = 'Icevault';

function creature(part: PartMapping): CreatureConfig {
  const one = { brand: part.brand, quality: part.quality, cyberOrganic: part.cyberOrganic };
  return {
    id: 'miyoo',
    name: 'miyoo',
    archetype: 'humanoid',
    slots: { head: one, chest: one, leftArm: one, rightArm: one, leftLeg: one, rightLeg: one },
  };
}

/** A grey silhouette with a dashed magenta outline: plainly not finished art. */
function markPlaceholder(group: Element): void {
  for (const node of [group, ...Array.from(group.querySelectorAll('*'))]) {
    node.removeAttribute('filter');
    const fill = node.getAttribute('fill');
    if (fill && fill !== 'none') node.setAttribute('fill', '#4B5563');
    if (node.getAttribute('stroke')) {
      node.setAttribute('stroke', '#FF00FF');
      node.setAttribute('stroke-dasharray', '5 3');
    }
  }
}

/** The renderer's own output with everything but one slot (or the shadow) removed. */
function layer(mapping: Mapping, part: PartMapping, pose: string, keep: SlotType | 'shadow'): string {
  const { animation, t } = mapping.poses[pose];
  const markup = renderToStaticMarkup(
    <SvgCreatureRenderer
      creature={creature(part)}
      pose={calculatePose(animation, t, 'humanoid', false, POSE_BRAND, 'front')}
      selectedSlot={null}
      facing="front"
      viewBox={mapping.canvas.viewBox}
    />,
  );
  const { window } = new JSDOM(markup, { contentType: 'image/svg+xml' });
  const svg = window.document.documentElement;
  const outer = Array.from(svg.children).find((node) => node.tagName === 'g');
  const shadow = outer && Array.from(outer.children).find((node) => node.tagName === 'ellipse');
  const root = outer && Array.from(outer.children).find((node) => node.tagName === 'g');
  const drawn = root ? Array.from(root.children) : [];
  if (!shadow || !root || drawn.length !== TAILS + DRAW_ORDER.length) {
    throw new Error(`the paper doll renderer's structure changed: ${drawn.length} parts under the root`);
  }
  drawn.slice(0, TAILS).forEach((node) => node.remove());
  const limbs = drawn.slice(TAILS);
  if (keep === 'shadow') {
    root.remove();
  } else {
    shadow.remove();
    limbs.forEach((node, index) => {
      if (DRAW_ORDER[index] !== keep) node.remove();
    });
    if (part.match === 'placeholder') markPlaceholder(limbs[DRAW_ORDER.indexOf(keep)]);
  }
  svg.setAttribute('width', String(mapping.canvas.width));
  svg.setAttribute('height', String(mapping.canvas.height));
  svg.removeAttribute('class');
  let text = new window.XMLSerializer().serializeToString(svg);
  for (const [from, to] of Object.entries(keep === 'shadow' ? {} : part.recolour ?? {})) {
    text = text.split(from).join(to);
  }
  return text;
}

function main(out: string): void {
  // Some poses add a random twitch; the sprites must be the same every time.
  Math.random = () => 0;
  const source = resolve(__dirname, '..', '..', 'hosts', 'miyoo', 'sprites', 'mapping.json');
  const mapping = JSON.parse(readFileSync(source, 'utf-8')) as Mapping;
  mkdirSync(out, { recursive: true });
  const jobs: {
    file: string; part: string | null; slot: string | null; pose: string; placeholder: boolean;
    side?: 'left' | 'right'; upper?: boolean;
  }[] = [];
  for (const pose of Object.keys(mapping.poses)) {
    for (const [id, part] of Object.entries(mapping.parts)) {
      const slot = DRAW_ORDER.find((candidate) => SLOT_NAMES[candidate] === part.slot);
      if (!slot) throw new Error(`${id}: unknown slot ${part.slot}`);
      const file = `${id}-${pose}`;
      writeFileSync(join(out, `${file}.svg`), layer(mapping, part, pose, slot));
      jobs.push({
        file, part: id, slot: part.slot, pose, placeholder: part.match === 'placeholder',
        side: LEFT_COLUMN.includes(part.slot) ? 'left' : 'right', upper: part.slot === 'chest',
      });
    }
    const file = `shadow-${pose}`;
    writeFileSync(join(out, `${file}.svg`), layer(mapping, Object.values(mapping.parts)[0], pose, 'shadow'));
    jobs.push({ file, part: null, slot: null, pose, placeholder: false });
  }
  writeFileSync(
    join(out, 'jobs.json'),
    JSON.stringify({
      canvas: mapping.canvas,
      draw_order: DRAW_ORDER.map((slot) => SLOT_NAMES[slot]),
      reveal_order: ['head', 'chest', 'left_arm', 'right_arm', 'left_leg', 'right_leg'],
      left_column: LEFT_COLUMN,
      jobs,
    }, null, 1),
  );
  console.log(`wrote ${jobs.length} SVG layers to ${out}`);
}

const target = process.argv[process.argv.length - 1];
if (!target || target.endsWith('.tsx')) throw new Error('pass the output folder');
main(resolve(target));
