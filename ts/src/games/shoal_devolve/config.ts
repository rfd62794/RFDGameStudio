// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import React from 'react';
import type { GameConfig } from '../../engine/types';

export const shoalDevolveConfig: GameConfig = {
  gameId: 'shoal_devolve',
  order: 320,
  moreGames: true,
  label: 'Shoal Devolve',
  description: 'Side-view 2D reverse-port of Shoal Evolve: eat, survive, grow and morph through Pond, Sunlit Reef and Surreal Ocean. Shared Core with Shoal Evolve (3D); also runs on Miyoo Mini Plus.',
  color: '#5fd0c4',
  status: 'dev',
  genre: 'roguelike',
  tags: ['side-view', 'evolution', 'eat-and-grow', 'miyoo'],
  component: React.lazy(() => import('./App')),
};

export default shoalDevolveConfig;
