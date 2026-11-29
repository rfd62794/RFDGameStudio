/** Labelled contact sheets as standalone HTML pages, for the visual check. */

import { createIdScope } from '../../artGen/primitives';
import { SIZE_PRESETS } from '../art/render';
import { TIERS, TIER_NAMES, type Tier } from '../art/types';
import type { Library } from '../art/library';
import { VIEWS } from '../art/views';

export const FONT_LINK =
  '<link rel="preconnect" href="https://fonts.googleapis.com">' +
  '<link href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Chakra+Petch:wght@500;700&display=swap" rel="stylesheet">';

export function sheetPage(title: string, width: number, body: string): string {
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${FONT_LINK}<style>` +
    `body{margin:0;width:${width}px;background:#0c111b;color:#e8eef8;font:14px 'Atkinson Hyperlegible',system-ui,sans-serif}` +
    `h1{font:700 22px 'Chakra Petch',system-ui,sans-serif;margin:0;padding:14px 16px 6px}` +
    `.row{display:flex;flex-wrap:wrap;gap:8px;padding:6px 16px;align-items:flex-end}` +
    `.cell{background:#151d2c;border:1px solid #2b3750;border-radius:8px;padding:6px;text-align:center}` +
    `.light{background:#eef1f6;color:#172033;border-color:#c5cddc}` +
    `.cell svg{display:block;margin:0 auto}.cap{font-size:12px;margin-top:4px;opacity:.85}` +
    `</style></head><body data-width="${width}"><h1>${title}</h1>${body}</body></html>`
  );
}

const cell = (svg: string, caption: string, light = false) =>
  `<div class="cell${light ? ' light' : ''}">${svg}<div class="cap">${caption}</div></div>`;

/** Every tier large, then the real preset sizes, then poses and palettes. */
export function tierSheet(library: Library, ids: readonly string[], title: string): string {
  const scope = createIdScope('t');
  const body = ids.map(id => {
    const def = library.get(id);
    const tall = def.design.height / def.design.width;
    const w = tall > 1.1 ? 208 : 240;
    const h = Math.round(w * tall);
    const small = Math.round(128 * tall);
    const big = TIERS.map(tier => cell(
      library.svg(id, { tier, width: w, height: h, ids: scope }),
      `${TIER_NAMES[tier]} · ${library.shapes(id, tier)} shapes`)).join('');
    const sizes = (['icon', 'small', 'medium'] as const).flatMap(size => {
      const p = SIZE_PRESETS[size];
      return [false, true].map(light => cell(
        library.svg(id, { size, ids: scope }), `${p.width} q${p.tier}`, light));
    }).join('');
    const poses = library.poses(id).slice(1).map(pose => cell(
      library.svg(id, { tier: 2, pose, width: 128, height: small, ids: scope }), pose)).join('');
    const variants = library.variants(id).slice(1).map(variant => cell(
      library.svg(id, { tier: 2, variant, width: 128, height: small, ids: scope }), variant, true)).join('');
    return (
      `<h1>${def.name} <small style="opacity:.6;font-size:13px">${id}</small></h1>` +
      `<div class="row">${big}</div><div class="row">${sizes}${poses}${variants}</div>`
    );
  }).join('');
  return sheetPage(title, 1320, body);
}

/** One row per asset: q0 to q3, small presets, every pose and one other palette. */
export function reviewSheet(library: Library, ids: readonly string[], title: string): string {
  const scope = createIdScope('r');
  const body = ids.map(id => {
    const def = library.get(id);
    const fit = (box: number) => {
      const k = box / Math.max(def.design.width, def.design.height);
      return { width: Math.round(def.design.width * k), height: Math.round(def.design.height * k), ids: scope };
    };
    const tiers = ([0, 1, 2, 3] as const).map(tier => cell(
      library.svg(id, { tier, ...fit(196) }), `q${tier} · ${library.shapes(id, tier)}`)).join('');
    const small = [
      cell(library.svg(id, { size: 'icon', ids: scope }), '32'),
      cell(library.svg(id, { size: 'small', ids: scope }), '64', true),
    ].join('');
    const poses = library.poses(id).slice(1).map(pose => cell(
      library.svg(id, { tier: 2, pose, ...fit(112) }), pose)).join('');
    const variant = library.variants(id).slice(1, 2).map(v => cell(
      library.svg(id, { tier: 2, variant: v, ...fit(112) }), v, true)).join('');
    return `<div class="row">${tiers}${small}${poses}${variant}<div class="cap">${id}</div></div>`;
  }).join('');
  return sheetPage(title, 1320, body);
}

export interface GridItem {
  id: string;
  pose?: string;
  variant?: string;
  label?: string;
}

/** Each terrain tile repeated 3 x 3, so seams show. */
export function tileSheet(library: Library, ids: readonly string[], title: string): string {
  const scope = createIdScope('tl');
  const body = ids.map(id => {
    const patch = [0, 1, 2].flatMap(row => [0, 1, 2].map(col => library.svg(id, {
      tier: 2, width: 64, height: 64, x: col * 64, y: row * 64, ids: scope,
    }))).join('');
    const tiers = ([0, 1, 3] as const).map(tier => cell(
      library.svg(id, { tier, width: 64, height: 64, ids: scope }), `q${tier}`)).join('');
    return `<div class="cell"><svg width="192" height="192" viewBox="0 0 192 192">${patch}</svg>` +
      `<div class="row" style="padding:6px 0 0">${tiers}</div><div class="cap">${library.get(id).name}</div></div>`;
  }).join('');
  return sheetPage(title, 1320, `<div class="row">${body}</div>`);
}

/** The four default views of each asset, labelled with how each was obtained. */
export function viewSheet(library: Library, ids: readonly string[], title: string): string {
  const scope = createIdScope('vw');
  const body = ids.map(id => {
    const def = library.get(id);
    const k = 230 / Math.max(def.design.width, def.design.height);
    const cells = VIEWS.map(view => cell(
      library.svg(id, {
        view, tier: 2, width: Math.round(def.design.width * k),
        height: Math.round(def.design.height * k), ids: scope,
      }),
      `${view}: ${library.coverage(id)[view]}`)).join('');
    return `<div class="row">${cells}<div class="cap">${id}</div></div>`;
  }).join('');
  return sheetPage(title, 1320, body);
}

/** A labelled grid at one tier and size. */
export function gridSheet(
  library: Library, items: readonly GridItem[], title: string,
  opts: { size: number; tier: Tier; width?: number; light?: boolean },
): string {
  const scope = createIdScope('g');
  const body = items.map(item => {
    const def = library.get(item.id);
    const tall = def.design.height / def.design.width;
    return cell(
      library.svg(item.id, {
        tier: opts.tier, pose: item.pose, variant: item.variant,
        width: opts.size, height: Math.round(opts.size * tall), ids: scope,
      }),
      item.label ?? def.name, opts.light);
  }).join('');
  return sheetPage(title, opts.width ?? 1320, `<div class="row">${body}</div>`);
}
