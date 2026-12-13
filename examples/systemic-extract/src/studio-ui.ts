// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import type { StudioUiManifest } from '../../../ts/src/mobile';

/** Systemic Extract's Studio UI enrollment: the raid keeps its keyboard handler; touch gets the kit pad and buttons. */
export const STUDIO_UI: StudioUiManifest = {
  gameId: 'systemic_extract',
  controls: 'pad+actions',
  actions: [
    { id: 'charge', keys: [' '], touch: 'button', label: 'CHARGE' },
    { id: 'build', keys: ['b'], touch: 'button', label: 'BUILD' },
    { id: 'use', keys: ['e'], touch: 'button', label: 'USE' },
  ],
};
