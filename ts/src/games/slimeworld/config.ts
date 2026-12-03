import React from 'react';
import type { GameConfig } from '../../engine/types';

export const slimeworldConfig: GameConfig = {
  gameId:      'slimeworld',
  order: 20,
  moreGames: true,
  label:       'SlimeWorld',
  description: 'Breed, dispatch, and conquer planet nodes with slime specimens. Color/shape/accent genetics, territory claims, garrison mechanics.',
  color:       '#22c55e',
  status:      'beta',
  arcadeSection: 'featured',
  genre:       'creature-collector',
  tags:        ['territory-control', 'genetics'],
  relatedGames: ['slimegarden', 'slimebreeder'],
  component:   React.lazy(() => import('./App')),
};

export default slimeworldConfig;
