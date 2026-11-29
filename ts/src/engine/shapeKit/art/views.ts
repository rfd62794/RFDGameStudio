/**
 * The four default views. Per view the first that applies wins:
 *   1. authored layers (the asset's own facing, or `views.<view>`),
 *   2. a projection of the 3D forms, turned to that camera,
 *   3. a left-right mirror, for assets declared symmetric,
 *   4. a fallback to the front view, which coverage reports.
 */

import type { AssetDef, Joint, Part, View, ViewSource, ViewSpec } from './types';

export const VIEWS: readonly View[] = ['front', 'left', 'right', 'back'];

/** Degrees the model is turned for each camera, from a front-facing model. */
const ANGLE: Record<View, number> = { front: 0, left: -90, back: 180, right: 90 };

const OPPOSITE: Partial<Record<View, View>> = { left: 'right', right: 'left' };

export type AssetLookup = (id: string) => AssetDef;

export const facingOf = (def: AssetDef): View => def.views?.facing ?? 'front';

export function has3D(def: AssetDef, lookup: AssetLookup, seen: Set<string> = new Set()): boolean {
  if (seen.has(def.asset)) return false;
  seen.add(def.asset);
  const check = (part: Part): boolean =>
    part.form !== undefined || (part.use !== undefined && has3D(lookup(part.use.asset), lookup, seen));
  return def.parts.some(check);
}

/** True when two halves reuse different assets, so a mirror would swap them. */
export function isMixed(def: AssetDef): boolean {
  const halves = new Map<string, Set<string>>();
  for (const part of def.parts) {
    if (!part.use) continue;
    const key = part.id.replace(/_(left|right)$/, '');
    const set = halves.get(key) ?? new Set<string>();
    set.add(`${part.use.asset}/${part.use.variant ?? 'default'}`);
    halves.set(key, set);
  }
  const themes = new Set(def.parts.flatMap(p => (p.use ? [p.use.asset.split('/')[1]] : [])));
  return themes.size > 1 || [...halves.values()].some(set => set.size > 1);
}

export const isSymmetric = (def: AssetDef): boolean =>
  def.views?.symmetric === true && !isMixed(def);

export interface ViewPlan {
  view: View;
  source: ViewSource;
  /** Degrees to turn the model about the vertical axis (projection). */
  yaw: number;
  mirrored: boolean;
  /** Layers to draw when they differ from the asset's own. */
  parts?: Part[];
  /** Joint positions for those layers. */
  joints?: Record<string, Joint>;
}

/** The asset's own layers named by `reuse`, in the order the asset lists them. */
function layersOf(def: AssetDef, spec: ViewSpec): Part[] {
  const wanted = new Set(spec.reuse);
  return [...(spec.parts ?? []), ...def.parts.filter(p => wanted.has(p.id))];
}

export function planView(def: AssetDef, lookup: AssetLookup, view: View): ViewPlan {
  const facing = facingOf(def);
  const spec = view === facing ? undefined : def.views?.[view];
  const authored: ViewPlan = { view, source: 'authored', yaw: 0, mirrored: false };
  if (view === facing) return authored;
  if (spec?.parts) return { ...authored, parts: layersOf(def, spec), joints: spec.joints };
  const other = OPPOSITE[view];
  const otherSpec = other ? def.views?.[other] : undefined;
  const canMirror = isSymmetric(def) && other !== undefined &&
    (other === facing || otherSpec?.parts !== undefined);
  const mirror = (): ViewPlan => ({
    view, source: 'mirrored', yaw: 0, mirrored: true,
    parts: other === facing || !otherSpec ? undefined : layersOf(def, otherSpec),
    joints: other === facing ? undefined : otherSpec?.joints,
  });
  if (spec?.mirror && canMirror) return mirror();
  if (spec?.project !== false && has3D(def, lookup)) {
    const yaw = (ANGLE[view] - ANGLE[facing] + 360) % 360;
    return { view, source: 'projected', yaw, mirrored: false };
  }
  if (canMirror) return mirror();
  // Fall back to the front view, or to the facing view when front is no better.
  if (view !== 'front') {
    const front = planView(def, lookup, 'front');
    if (front.source !== 'fallback') return { ...front, view, source: 'fallback' };
  }
  return { view, source: 'fallback', yaw: 0, mirrored: false };
}

export function viewCoverage(def: AssetDef, lookup: AssetLookup): Record<View, ViewSource> {
  return Object.fromEntries(
    VIEWS.map(view => [view, planView(def, lookup, view).source]),
  ) as Record<View, ViewSource>;
}
