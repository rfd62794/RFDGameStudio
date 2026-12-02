/** The studio's six brands as colours bright enough for a dark screen. */
import type { Palette, Surface } from './shapes';

export type Brand =
  | 'Trueflame' | 'Icevault' | 'Quicksilver' | 'Prismworks' | 'Mirefaith' | 'Tidalcapital';

/** What marks each brand's larger forms. */
export const SURFACES: Record<Brand, Surface> = {
  Trueflame: 'vents',
  Icevault: 'panels',
  Quicksilver: 'bands',
  Prismworks: 'facets',
  Mirefaith: 'scales',
  Tidalcapital: 'rings',
};

export const BRANDS: Record<Brand, Palette> = {
  Trueflame: { light: '#ffb259', mid: '#e8542a', dark: '#7a1d18', glow: '#ffe36e' },
  Icevault: { light: '#e6f8ff', mid: '#5fb6e8', dark: '#1f5a86', glow: '#9dfcff' },
  Quicksilver: { light: '#f4f7fb', mid: '#9fb0c4', dark: '#44546b', glow: '#52ffd0' },
  Prismworks: { light: '#ffd9fb', mid: '#c25fe0', dark: '#4d2280', glow: '#7ef3ff' },
  Mirefaith: { light: '#e2f7a1', mid: '#74b544', dark: '#2a5527', glow: '#f2ff5a' },
  Tidalcapital: { light: '#b9fff0', mid: '#22a9a0', dark: '#0d4a5c', glow: '#ffc857' },
};
