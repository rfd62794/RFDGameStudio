/** The standard set of labelled contact sheets, one HTML page per sheet. */

import type { Library } from '../art/library';
import type { ArtKind } from '../art/types';
import { effectStill } from '../library/effects';
import type { LibraryData } from '../library/load';
import { prefabCost, renderPrefab, resolvePrefab } from '../library/prefab';
import { createIdScope } from '../../artGen/primitives';
import { renderComponent } from '../ui/render';
import { renderScreen, sizeClasses } from '../ui/screen';
import type { ComponentDoc, LayoutFile, SizeClass, ThemeFile } from '../ui/types';
import { gridSheet, sheetPage, tierSheet, tileSheet, viewSheet, type GridItem } from './sheets';

export const FLAGSHIP = [
  'humanoid/icevault/frame', 'creature/forest/fox', 'creature/ocean/fish',
  'creature/forest/owl', 'creature/blob/slime', 'prop/loot/chest',
];

/** Idle and the second pose of every asset of the given kinds. */
function posePairs(library: Library, ids: readonly string[]): GridItem[] {
  return ids.flatMap(id => library.poses(id).slice(0, 2).map(pose => ({
    id, pose, label: pose === 'idle' ? library.get(id).name : `${library.get(id).name}: ${pose}`,
  })));
}

export function contactSheets(library: Library): Record<string, string> {
  const of = (...kinds: ArtKind[]) => kinds.flatMap(kind => library.ids(kind));
  const creatures = of('creature');
  const half = Math.ceil(creatures.length / 2);
  const props = of('prop', 'structure', 'nature', 'item');
  const plain = (ids: readonly string[]) => ids.map(id => ({ id }));
  const frames = of('humanoid');
  return {
    flagship: tierSheet(library, FLAGSHIP, 'Flagship six, q0 to q4'),
    views: viewSheet(library, FLAGSHIP.concat('humanoid/mixed/salvage'), 'Front, left, right, back'),
    'views-creatures': viewSheet(
      library, creatures.filter(id => !FLAGSHIP.includes(id)), 'Creature views'),
    mechs: gridSheet(library, frames.flatMap(id => library.poses(id).map(
      pose => ({ id, pose, label: `${library.get(id).name}: ${pose}` }))), 'Mechs, q3', { size: 310, tier: 3 }),
    'mech-parts': gridSheet(library, plain(of('part')), 'Mech parts, q2', { size: 150, tier: 2 }),
    'creatures-1': gridSheet(library, posePairs(library, creatures.slice(0, half)), 'Creatures 1, q2', { size: 200, tier: 2 }),
    'creatures-2': gridSheet(library, posePairs(library, creatures.slice(half)), 'Creatures 2, q2', { size: 200, tier: 2 }),
    'creatures-q3': gridSheet(library, plain(creatures), 'Creatures, q3 detailed', { size: 250, tier: 3 }),
    'creatures-light': gridSheet(library, plain(creatures), 'Creatures on light, q1', { size: 120, tier: 1, light: true }),
    'creatures-icon': gridSheet(library, plain(creatures.concat(props)), 'Icon size, q0', { size: 48, tier: 0 }),
    'props-1': gridSheet(library, plain(props), 'Props and items, q2', { size: 200, tier: 2 }),
    'props-q3': gridSheet(library, plain(props), 'Props and items, q3', { size: 200, tier: 3 }),
    'props-poses': gridSheet(library, props.filter(id => library.poses(id).length > 1).map(
      id => ({ id, pose: library.poses(id)[1], label: `${library.get(id).name}: ${library.poses(id)[1]}` })),
    'Props and items, second pose', { size: 160, tier: 2 }),
    icons: gridSheet(library, plain(of('icon')), 'UI icons', { size: 64, tier: 2 }),
    tiles: tileSheet(library, of('tile'), 'Terrain tiles, 3 x 3 repeat'),
  };
}

export interface UiContent {
  theme: ThemeFile;
  components: ComponentDoc[];
  layouts: LayoutFile[];
}

export function componentSheet(library: Library, ui: UiContent, mode: string): string {
  const ids = createIdScope(`cs-${mode}`);
  const bg = ui.theme.themes[mode].colours.bg;
  const body = ui.components.flatMap(doc => doc.examples.map(example => {
    const [w, h] = example.size;
    const svg = renderComponent(example.props, { x: 0, y: 0, w, h }, { library, theme: ui.theme, mode, ids });
    return `<div class="cell" style="background:${bg}">${svg}<div class="cap" style="color:#8b96ad">${doc.id}: ${example.name}</div></div>`;
  })).join('');
  return sheetPage(`UI components, ${mode} theme`, 1320, `<div class="row" style="align-items:flex-start">${body}</div>`);
}

export function layoutSheet(
  library: Library, ui: UiContent, cls: SizeClass, mode = 'dark',
): string {
  const ids = createIdScope(`ls-${cls}-${mode}`);
  const body = ui.layouts.filter(l => sizeClasses(l).includes(cls)).map(layout =>
    `<div class="cell">${renderScreen(layout, cls, { library, theme: ui.theme, mode, ids })}` +
    `<div class="cap">${layout.name}: ${layout.use}</div></div>`).join('');
  const width = cls === 'desktop' ? 2660 : cls === 'phone' ? 2080 : 1360;
  return sheetPage(`Layouts at ${cls} size, ${mode} theme`, width, `<div class="row">${body}</div>`);
}

export function uiSheets(library: Library, ui: UiContent): Record<string, string> {
  return {
    'components-dark': componentSheet(library, ui, 'dark'),
    'components-light': componentSheet(library, ui, 'light'),
    'layouts-handheld': layoutSheet(library, ui, 'handheld'),
    'layouts-phone': layoutSheet(library, ui, 'phone'),
    'layouts-desktop': layoutSheet(library, ui, 'desktop'),
    'layouts-handheld-light': layoutSheet(library, ui, 'handheld', 'light'),
  };
}

export function textureSheet(library: Library): string {
  const ids = createIdScope('tx');
  const body = library.ids('texture').map(id => {
    const patch = [0, 1, 2].flatMap(row => [0, 1, 2].map(col => library.svg(id, {
      tier: 2, width: 64, height: 64, x: col * 64, y: row * 64, ids,
    }))).join('');
    const tiers = ([0, 1, 3] as const).map(tier =>
      `<div>${library.svg(id, { tier, width: 56, height: 56, ids })}<div class="cap">q${tier}</div></div>`).join('');
    return `<div class="cell"><svg width="192" height="192" viewBox="0 0 192 192">${patch}</svg>` +
      `<div class="row" style="padding:6px 0 0">${tiers}</div><div class="cap">${library.get(id).name}</div></div>`;
  }).join('');
  return sheetPage('Textures, 3 x 3 repeat', 1320, `<div class="row">${body}</div>`);
}

/** Every state of every prefab; effects are a still moment. */
export function prefabCells(data: LibraryData, library: Library, ids = createIdScope('pre')): string[] {
  return [...data.prefabs.keys()].sort().flatMap(id => {
    const states = Object.keys(resolvePrefab(data, library, id).instances.length ? data.prefabs.get(id)?.states ?? {} : {});
    return (states.length ? states : [undefined]).map(state => {
      const resolved = resolvePrefab(data, library, id, { state });
      const name = data.entries.get(id)!.envelope.name;
      return `<div class="cell">${renderPrefab(data, resolved, { tier: 3, ids, width: 420 })}` +
        `<div class="cap">${name}${state ? `: ${state}` : ''} (${prefabCost(data, resolved, 3)} shapes and particles at q3)</div></div>`;
    });
  });
}

export function effectCells(data: LibraryData): string[] {
  return [...data.effects.keys()].sort().map(id => {
    const effect = data.effects.get(id)!;
    return `<div class="cell"><svg width="200" height="170" viewBox="0 0 200 170" xmlns="http://www.w3.org/2000/svg">` +
      `<rect width="200" height="170" fill="#0b0f1a"/>${effectStill(id, effect, [100, 90], 'q2', 0.8)}</svg>` +
      `<div class="cap">${data.entries.get(id)!.envelope.name}: ${effect.layers.map(l => l.type).join(', ')}</div></div>`;
  });
}

export function librarySheets(data: LibraryData, library: Library): Record<string, string> {
  return {
    textures: textureSheet(library),
    prefabs: sheetPage('Prefabs (effects shown as one still moment)', 1320, `<div class="row">${prefabCells(data, library).join('')}</div>`),
    effects: sheetPage('Effects, one still moment at q2', 1320, `<div class="row">${effectCells(data).join('')}</div>`),
  };
}
