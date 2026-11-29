/** Host-neutral UI descriptions: plain data a renderer or a native host can draw. */

import type { LayoutNode } from '../../ui_resolver';
import type { View } from '../art/types';

export type Tone = 'accent' | 'good' | 'warn' | 'bad' | 'muted';
export type Rarity = 'common' | 'rare' | 'epic' | 'legend';
export type Key = 'A' | 'B' | 'X' | 'Y' | 'L' | 'R' | 'START' | 'SELECT' | 'DPAD';
export type RiskLevel = 'low' | 'medium' | 'high' | 'extreme';
export type NodeState = 'done' | 'current' | 'open' | 'locked';

export interface ArtRef {
  art: string;
  pose?: string;
  variant?: string;
}

export interface ListItem {
  label: string;
  detail?: string;
  icon?: string;
  art?: string;
  value?: string;
  tone?: Tone;
  disabled?: boolean;
  toggle?: boolean;
  /** 0..1 */
  slider?: number;
}

export interface Slot {
  art?: string;
  variant?: string;
  icon?: string;
  label?: string;
  count?: number;
  rarity?: Rarity;
  locked?: boolean;
}

export type Component =
  | { component: 'titleBar'; title: string; subtitle?: string; stats?: { icon: string; value: string; tone?: Tone }[] }
  | { component: 'footerHints'; hints: { key: Key; label: string }[] }
  | { component: 'panel'; title?: string; lines?: string[]; icon?: string; tone?: Tone }
  | { component: 'buttons'; buttons: { label: string; icon?: string; danger?: boolean; disabled?: boolean }[]; cursor?: number; direction?: 'row' | 'column' }
  | { component: 'list'; title?: string; items: ListItem[]; cursor?: number }
  | { component: 'grid'; title?: string; cells: Slot[]; columns: number; cursor?: number }
  | { component: 'tabs'; tabs: string[]; active: number; shoulders?: boolean }
  | { component: 'statBars'; title?: string; stats: { label: string; value: number; max: number; tone?: Tone; delta?: number }[] }
  | { component: 'budgetMeter'; label: string; used: number; limit: number; pending?: number; unit?: string }
  | { component: 'riskBadge'; level: RiskLevel; note?: string }
  | { component: 'comparison'; left: string; right: string; rows: { label: string; a: number; b: number; lowerBetter?: boolean }[] }
  | { component: 'modal'; title: string; text?: string; options: { label: string; icon?: string }[]; cursor?: number }
  | { component: 'toast'; text: string; tone?: Tone; icon?: string }
  | { component: 'tooltip'; title?: string; text: string; pointer?: 'left' | 'right' | 'top' | 'bottom' }
  | { component: 'map'; nodes: { id: string; at: [number, number]; icon: string; state: NodeState; label?: string; risk?: RiskLevel }[]; edges: { from: string; to: string }[]; cursor?: string }
  | ({ component: 'slot'; selected?: boolean } & Slot)
  | { component: 'dialogue'; speaker: string; portrait?: ArtRef; text: string; choices?: string[]; cursor?: number }
  | { component: 'resources'; items: { icon: string; value: number; max?: number; label?: string; tone?: Tone }[] }
  | { component: 'stage'; actors: (ArtRef & { at: [number, number]; size: number; view?: View })[]; floor?: string; sky?: string; caption?: string }
  | { component: 'scene'; legend: Record<string, string>; map: string[]; sprites?: (ArtRef & { at: [number, number]; scale?: number })[]; cursor?: [number, number] }
  | { component: 'banner'; title: string; subtitle?: string; tone?: Tone }
  | { component: 'text'; text: string; size?: 'sm' | 'md' | 'lg' | 'xl'; align?: 'start' | 'middle' | 'end'; tone?: Tone }
  | { component: 'stack'; direction?: 'row' | 'column'; items: ({ flex: number } & { node: Component })[] };

export type ComponentName = Component['component'];

export interface Theme {
  colours: Record<
    'bg' | 'surface' | 'surface2' | 'border' | 'text' | 'muted' | 'accent' | 'onAccent' |
    'good' | 'warn' | 'bad' | 'focus', string>;
}

export interface ThemeFile {
  version: number;
  spacing: number;
  radius: number;
  font: { sm: number; md: number; lg: number; xl: number; xxl: number };
  family: { body: string; display: string };
  themes: Record<string, Theme>;
}

/** A catalogue file for one component type: what it is and example states. */
export interface ComponentDoc {
  id: string;
  version: number;
  use: string;
  focusable: boolean;
  examples: { name: string; size: [number, number]; props: Component }[];
}

export type SizeClass = 'handheld' | 'phone' | 'desktop';

export interface Overlay {
  id: string;
  /** Fractions of the screen: x, y, width, height. */
  rect: [number, number, number, number];
  node: Component;
}

export interface LayoutFile {
  layout: string;
  version: number;
  name: string;
  use: string;
  /** One resolver tree per size class; flex only, so every resolver agrees. */
  trees: Partial<Record<SizeClass, LayoutNode>>;
  regions: Record<string, Component>;
  /** Region properties replaced for one size class. */
  tweaks?: Partial<Record<SizeClass, Record<string, Component>>>;
  overlays?: Overlay[];
}
