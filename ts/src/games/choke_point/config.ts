import React from 'react';
import type { GameConfig } from '../../engine/types';

export const chokePointConfig: GameConfig = {
  gameId: 'choke_point',
  order: 120,
  moreGames: true,
  label: 'Choke Point',
  description: 'Turn-based tactical grid defense. Preview enemy movement and attacks, and deploy perfect blockers.',
  color: '#f87171',
  status: 'dev',
  arcadeSection: 'development',
  genre: 'tower-defense',
  tags: ['turn-based', 'tactical'],
  component: React.lazy(async () => {
    const { lazyArcadeComponent } = await import('../../../../packages/arcade-shell/src/lazyGame');
    return {
      default: lazyArcadeComponent(() => import('./App'), {
        gameId: 'choke_point',
        title: 'Choke Point',
        lcdScanlines: true,
        enableOffline: true,
      }),
    } as { default: React.ComponentType<any> };
  }),
};

export default chokePointConfig;
