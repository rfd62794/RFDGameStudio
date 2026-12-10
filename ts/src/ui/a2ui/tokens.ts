/**
 * The one token file for A2UI renderers (plan §8.5). The DOM renderer turns it into CSS variables;
 * the canvas adapter reads the object. Values start from the basic catalog guide's defaults
 * (16 px body, 8 px leaf gap, 8 to 12 px radius, 16 px padding) and the studio look in
 * ts/src/ui/tokens.css (dark theme, Emerald accent). A2UI JSON never carries colours or sizes.
 */
import type { DeviceClass } from './types';

export interface A2uiTokens {
  color: {
    bg: string;
    surface: string;
    surfaceRaised: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentStrong: string;
    onAccent: string;
    focus: string;
    backdrop: string;
    green: string;
    red: string;
    yellow: string;
    amber: string;
  };
  /** Corner radii in px. */
  radius: { sm: number; md: number; lg: number; full: number };
  /** Spacing steps in px: xs gap inside a control, sm leaf gap, md panel padding, lg section gap. */
  space: { xs: number; sm: number; md: number; lg: number };
  font: { family: string; display: string; mono: string };
  /** Font sizes in px. */
  fontSize: { caption: number; body: number; title: number; heading: number };
  lineHeight: { tight: number; body: number };
  /** Smallest hit box for anything a person presses, in px (44 on touch screens). */
  touchTarget: number;
  /** Track and thumb of sliders, check boxes, stat bars, in px. */
  control: { box: number; track: number; thumb: number };
  /** Width of a centered dialog and the bottom sheet's top radius, in px. */
  modal: { maxWidth: number; sheetRadius: number };
  focusRingWidth: number;
}

const COLOR: A2uiTokens['color'] = {
  bg: '#0b1220',
  surface: '#111a2e',
  surfaceRaised: '#1a2540',
  border: '#2b3858',
  text: '#e5e9f2',
  textMuted: '#a3aec6',
  accent: '#34d399',
  accentStrong: '#10b981',
  onAccent: '#0b1220',
  focus: '#34d399',
  backdrop: 'rgba(11, 18, 32, 0.85)',
  green: '#34d399',
  red: '#f87171',
  yellow: '#fbbf24',
  amber: '#f59e0b',
};

const FONT: A2uiTokens['font'] = {
  family: "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  display: "'Sora', 'Inter', system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

const BASE: A2uiTokens = {
  color: COLOR,
  radius: { sm: 4, md: 8, lg: 12, full: 999 },
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  font: FONT,
  fontSize: { caption: 13, body: 16, title: 18, heading: 21 },
  lineHeight: { tight: 1.2, body: 1.5 },
  touchTarget: 32,
  control: { box: 18, track: 6, thumb: 18 },
  modal: { maxWidth: 480, sheetRadius: 16 },
  focusRingWidth: 2,
};

export const A2UI_TOKENS: Readonly<Record<DeviceClass, A2uiTokens>> = {
  'mk-desktop': BASE,
  'mk-tablet': { ...BASE, touchTarget: 44, control: { box: 22, track: 6, thumb: 24 }, modal: { maxWidth: 560, sheetRadius: 16 } },
  'mk-phone': {
    ...BASE,
    space: { xs: 4, sm: 8, md: 16, lg: 20 },
    fontSize: { caption: 13, body: 16, title: 18, heading: 20 },
    touchTarget: 44,
    control: { box: 22, track: 6, thumb: 24 },
    modal: { maxWidth: 600, sheetRadius: 16 },
  },
};

/**
 * Device class from the visible size, the Studio UI framework rule (PR #365, grok/mobile-kit
 * ts/src/mobile/touch.ts screenClass): short side under 600 phone, up to 1024 tablet, above that
 * desktop; a size of zero or less reads as desktop.
 */
export function deviceClassFor(width: number, height: number): DeviceClass {
  const s = Math.min(+width || 0, +height || 0);
  return s <= 0 ? 'mk-desktop' : s < 600 ? 'mk-phone' : s <= 1024 ? 'mk-tablet' : 'mk-desktop';
}

/** The tokens as CSS custom properties (`--a2ui-*`), for the DOM renderer's root element. */
export function tokenCssVars(t: A2uiTokens): Record<string, string> {
  const px = (n: number) => `${n}px`;
  const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(t.color)) vars[`--a2ui-color-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(t.radius)) vars[`--a2ui-radius-${k}`] = px(v);
  for (const [k, v] of Object.entries(t.space)) vars[`--a2ui-space-${k}`] = px(v);
  for (const [k, v] of Object.entries(t.font)) vars[`--a2ui-font-${k}`] = v;
  for (const [k, v] of Object.entries(t.fontSize)) vars[`--a2ui-font-size-${k}`] = px(v);
  for (const [k, v] of Object.entries(t.lineHeight)) vars[`--a2ui-line-height-${k}`] = String(v);
  for (const [k, v] of Object.entries(t.control)) vars[`--a2ui-control-${k}`] = px(v);
  vars['--a2ui-touch-target'] = px(t.touchTarget);
  vars['--a2ui-modal-max-width'] = px(t.modal.maxWidth);
  vars['--a2ui-sheet-radius'] = px(t.modal.sheetRadius);
  vars['--a2ui-focus-ring-width'] = px(t.focusRingWidth);
  return vars;
}
