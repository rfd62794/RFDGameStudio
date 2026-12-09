import React from 'react';
import type { GameConfig } from '../../engine/types';

export const chimeraWildsConfig: GameConfig = {
  gameId: 'chimera_wilds',
  order: 90,
  moreGames: true,
  label: 'Chimera Wilds',
  description: 'Face a single randomly-assembled six-part enemy in a one-roll D20 encounter',
  color: '#14b8a6',
  // RETIRED 2026-12-03, confirmed by Robert: superseded by the Miyoo demo
  // (hosts/miyoo runs games/chimera_wilds, supported per ADR-028).
  // Source kept; excluded from the registry so a re-export drops it
  // from the arcade listing.
  status: 'retired',
  arcadeSection: 'development',
  genre: 'combat-arena',
  tags: ['d20', 'single-encounter'],
  component: React.lazy(() => import('./App')),
};

export default chimeraWildsConfig;
