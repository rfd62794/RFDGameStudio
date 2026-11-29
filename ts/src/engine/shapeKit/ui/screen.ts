/** Layout files resolved with the studio's layout resolver and filled with components. */

import { createIdScope } from '../../artGen/primitives';
import { resolveViewport, type LayoutNode } from '../../ui_resolver';
import { renderComponent, type Rect, type UiContext } from './render';
import type { Component, LayoutFile, SizeClass } from './types';

export const VIEWPORTS: Record<SizeClass, { w: number; h: number }> = {
  handheld: { w: 640, h: 480 },
  phone: { w: 390, h: 844 },
  desktop: { w: 1280, h: 720 },
};

export interface RegionRect extends Rect {
  id: string;
}

export const sizeClasses = (layout: LayoutFile): SizeClass[] =>
  (Object.keys(VIEWPORTS) as SizeClass[]).filter(cls => layout.trees[cls]);

/** Whole-pixel rectangles: edges are rounded, so neighbours can never overlap. */
export function snapRect(r: Rect): Rect {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  return { x, y, w: Math.round(r.x + r.w) - x, h: Math.round(r.y + r.h) - y };
}

export function resolveRegions(layout: LayoutFile, cls: SizeClass): RegionRect[] {
  const tree: LayoutNode | undefined = layout.trees[cls];
  if (!tree) throw new Error(`${layout.layout}: no ${cls} tree`);
  const { w, h } = VIEWPORTS[cls];
  return resolveViewport(tree, w, h).map(b => ({ id: b.id, ...snapRect(b) }));
}

export function regionNode(layout: LayoutFile, cls: SizeClass, id: string): Component | undefined {
  return layout.tweaks?.[cls]?.[id] ?? layout.regions[id];
}

/** The shape of a games/<id>/ui.yaml file for one size class. */
export function toUiYaml(layout: LayoutFile, cls: SizeClass) {
  return {
    layout_tree: layout.trees[cls] as LayoutNode,
    regions: Object.fromEntries(
      resolveRegions(layout, cls)
        .filter(r => regionNode(layout, cls, r.id))
        .map(r => [r.id, regionNode(layout, cls, r.id) as Component])),
  };
}

export function renderScreen(
  layout: LayoutFile, cls: SizeClass, ctx: UiContext, opts: { overlays?: boolean } = {},
): string {
  const ids = ctx.ids ?? createIdScope('scr');
  const inner = { ...ctx, ids };
  const { w, h } = VIEWPORTS[cls];
  const bg = ctx.theme.themes[ctx.mode ?? 'dark'].colours.bg;
  let body = `<rect width="${w}" height="${h}" fill="${bg}"/>`;
  for (const region of resolveRegions(layout, cls)) {
    const node = regionNode(layout, cls, region.id);
    if (node) body += renderComponent(node, region, inner);
  }
  if (opts.overlays !== false) {
    for (const overlay of layout.overlays ?? []) {
      const [x, y, ow, oh] = overlay.rect;
      body += renderComponent(overlay.node, snapRect({ x: x * w, y: y * h, w: ow * w, h: oh * h }), inner);
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ` +
    `role="img" aria-label="${layout.layout} ${cls}">${body}</svg>`
  );
}
