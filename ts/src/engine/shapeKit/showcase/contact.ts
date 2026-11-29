/** The standard set of labelled contact sheets, one HTML page per sheet. */

import type { Library } from '../art/library';
import type { ArtKind } from '../art/types';
import { gridSheet, tierSheet, tileSheet, viewSheet, type GridItem } from './sheets';

export const FLAGSHIP = [
  'mech/icevault/frame', 'creature/forest/fox', 'creature/ocean/fish',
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
  const props = of('prop', 'item');
  const plain = (ids: readonly string[]) => ids.map(id => ({ id }));
  const frames = of('mech');
  return {
    flagship: tierSheet(library, FLAGSHIP, 'Flagship six, q0 to q4'),
    views: viewSheet(library, FLAGSHIP.concat('mech/mixed/salvage'), 'Front, left, right, back'),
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
