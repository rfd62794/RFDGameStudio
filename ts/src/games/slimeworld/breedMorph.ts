// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Pure breeding morph: interpolate an offspring's visible traits between both parents, then onto the hatched child.

import { COLOR_SPECS } from './gameLogic';
import type { Slime, SlimeColor, SlimePattern } from './types';

export const BREED_MORPH_MS = 1400;

export type TraitSource = 'parent_a' | 'parent_b' | 'blend' | 'mutation';

export interface InheritedTrait {
  key: string;
  label: string;
  value: string;
  source: TraitSource;
}

export interface BreedPalette {
  accent: string;
  surface: string;
  text: string;
  parentA: string;
  parentB: string;
  child: string;
}

/** Studio shared palette (tokens.css) plus each slime colour from COLOR_SPECS. */
export function sharedBreedPalette(parentA: Slime, parentB: Slime, child: Slime): BreedPalette {
  return {
    accent: '#34d399',
    surface: '#111a2e',
    text: '#e5e9f2',
    parentA: COLOR_SPECS[parentA.color].rgb,
    parentB: COLOR_SPECS[parentB.color].rgb,
    child: COLOR_SPECS[child.color].rgb,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function num(slime: Slime, key: keyof Slime, fallback: number): number {
  const v = slime[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function pickColor(a: SlimeColor, b: SlimeColor, t: number): SlimeColor {
  return t < 0.5 ? a : b;
}

function pickPattern(a: SlimePattern, b: SlimePattern, t: number): SlimePattern {
  return t < 0.5 ? a : b;
}

/** t=0 is parent A, t=0.5 is the midpoint of both parents, t=1 is the hatched child. */
export function morphOffspring(parentA: Slime, parentB: Slime, child: Slime, t: number): Slime {
  const u = Math.max(0, Math.min(1, t));
  const mid = {
    hue: lerp(num(parentA, 'hue', 0), num(parentB, 'hue', 0), 0.5),
    saturation: lerp(num(parentA, 'saturation', 100), num(parentB, 'saturation', 100), 0.5),
    amplitude: lerp(num(parentA, 'amplitude', 40), num(parentB, 'amplitude', 40), 0.5),
    vertexCount: Math.round(lerp(num(parentA, 'vertexCount', 8), num(parentB, 'vertexCount', 8), 0.5)),
    irregularity: lerp(num(parentA, 'irregularity', 10), num(parentB, 'irregularity', 10), 0.5),
    accentHue: lerp(num(parentA, 'accentHue', 0), num(parentB, 'accentHue', 0), 0.5),
  };
  const from = u < 0.5
    ? {
        hue: num(parentA, 'hue', 0),
        saturation: num(parentA, 'saturation', 100),
        amplitude: num(parentA, 'amplitude', 40),
        vertexCount: num(parentA, 'vertexCount', 8),
        irregularity: num(parentA, 'irregularity', 10),
        accentHue: num(parentA, 'accentHue', 0),
        color: parentA.color,
        pattern: parentA.pattern,
      }
    : {
        hue: mid.hue,
        saturation: mid.saturation,
        amplitude: mid.amplitude,
        vertexCount: mid.vertexCount,
        irregularity: mid.irregularity,
        accentHue: mid.accentHue,
        color: pickColor(parentA.color, parentB.color, 1),
        pattern: pickPattern(parentA.pattern, parentB.pattern, 1),
      };
  const to = u < 0.5
    ? {
        hue: mid.hue,
        saturation: mid.saturation,
        amplitude: mid.amplitude,
        vertexCount: mid.vertexCount,
        irregularity: mid.irregularity,
        accentHue: mid.accentHue,
        color: pickColor(parentA.color, parentB.color, 0.5),
        pattern: pickPattern(parentA.pattern, parentB.pattern, 0.5),
      }
    : {
        hue: num(child, 'hue', mid.hue),
        saturation: num(child, 'saturation', mid.saturation),
        amplitude: num(child, 'amplitude', mid.amplitude),
        vertexCount: num(child, 'vertexCount', mid.vertexCount),
        irregularity: num(child, 'irregularity', mid.irregularity),
        accentHue: num(child, 'accentHue', mid.accentHue),
        color: child.color,
        pattern: child.pattern,
      };
  const local = u < 0.5 ? u * 2 : (u - 0.5) * 2;
  return {
    ...child,
    id: 'morph-preview',
    name: child.name,
    color: local < 1 ? from.color : to.color,
    pattern: local < 1 ? from.pattern : to.pattern,
    hue: lerp(from.hue, to.hue, local),
    saturation: lerp(from.saturation, to.saturation, local),
    amplitude: lerp(from.amplitude, to.amplitude, local),
    vertexCount: Math.round(lerp(from.vertexCount, to.vertexCount, local)),
    irregularity: lerp(from.irregularity, to.irregularity, local),
    accentHue: lerp(from.accentHue, to.accentHue, local),
  };
}

function sourceOf<T>(child: T, a: T, b: T): TraitSource {
  if (child === a && child === b) return 'blend';
  if (child === a) return 'parent_a';
  if (child === b) return 'parent_b';
  return 'mutation';
}

export function inheritedTraits(parentA: Slime, parentB: Slime, child: Slime): InheritedTrait[] {
  return [
    { key: 'color', label: 'Colour', value: child.color, source: sourceOf(child.color, parentA.color, parentB.color) },
    { key: 'pattern', label: 'Pattern', value: child.pattern, source: sourceOf(child.pattern, parentA.pattern, parentB.pattern) },
    {
      key: 'shape',
      label: 'Vertices',
      value: String(child.vertexCount ?? 8),
      source: sourceOf(child.vertexCount ?? 8, parentA.vertexCount ?? 8, parentB.vertexCount ?? 8),
    },
    {
      key: 'hue',
      label: 'Hue',
      value: String(Math.round(child.hue ?? 0)),
      source: sourceOf(Math.round(child.hue ?? 0), Math.round(parentA.hue ?? 0), Math.round(parentB.hue ?? 0)),
    },
  ];
}

export function traitSourceLabel(source: TraitSource): string {
  if (source === 'parent_a') return 'from Parent Alpha';
  if (source === 'parent_b') return 'from Parent Beta';
  if (source === 'blend') return 'from both parents';
  return 'mutation';
}
