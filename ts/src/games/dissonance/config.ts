import React from 'react';
import type { GameConfig } from '../../engine/types';

const config: GameConfig = {
  gameId: 'dissonance',
  order: 10,
  label: 'Dissonance Depths',
  description: 'A turn-based deckbuilding roguelike — Culture-based card combinations, gated Build Archetype synergies, and a 5-floor descent through a fracturing station AI.',
  color: '#ef4444',
  status: 'dev',
  arcadeSection: 'featured',
  genre: 'roguelike',
  tags: ['deckbuilding', 'turn-based'],
  relatedGames: ['dissonance_prototype'],
  component: React.lazy(() => import('./App')),
};

export default config;
