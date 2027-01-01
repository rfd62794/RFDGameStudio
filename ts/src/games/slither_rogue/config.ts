import React from 'react';
import type { GameConfig } from '../../engine/types';

export const slitherRogueConfig: GameConfig = {
  gameId:      'slither_rogue',
  order: 60,
  label:       'Snake Roguelike',
  description: 'Slither.io meets roguelike. Steal segments, collect evolution cards, dominate the arena.',
  color:       '#34d399',   // green
  status:      'beta',
  arcadeSection: 'development',
  genre:       'roguelike',
  tags:        ['io-style', 'evolution-cards'],
  component:   React.lazy(async () => {
    const { lazyArcadeComponent } = await import('../../../../packages/arcade-shell/src/lazyGame');
    return {
      default: lazyArcadeComponent(() => import('./App'), {
        gameId: 'slither_rogue',
        title: 'Snake Roguelike',
        lcdScanlines: true,
        enableOffline: true,
      }),
    } as { default: React.ComponentType<any> };
  }),
};

export default slitherRogueConfig;
