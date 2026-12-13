// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Enrollment: one declarative manifest per game, one call. See docs/design/studio-ui-framework.md.
//   export const STUDIO_UI: StudioUiManifest = { gameId: 'facility_escape', controls: 'tap', hud: { coach: 'Tap a cell' } };
//   const ui = enrollGame(STUDIO_UI);  ...  ui.destroy();
import { mountMobileKit, mountMobileShell, type Scheme } from './index';
import type { ActionDef } from './movePad';
import { createInput, type InputAction, type InputHandle, type ActionPhase } from './input';
import { createHud, type HudHandle } from './hud';

export type ControlKind = 'none' | 'tap' | 'pad' | 'pad+actions';

export interface StudioUiManifest {
  gameId: string;
  /** what touch players get: nothing extra, tap-the-world, a move pad, or a move pad plus action buttons */
  controls: ControlKind;
  actions?: InputAction[];
  hud?: {
    /** one-time coach hint (dismissed by tap, remembered per browser) */
    coach?: string;
    /** touch-only coach text; falls back to `coach` */
    coachTouch?: string;
  };
  /** free-form layout hints, exposed as html classes su-<hint> for the game's CSS */
  layout?: Record<string, boolean>;
}

export interface EnrollOptions {
  win?: Window;
  doc?: Document;
  onAction?: (id: string, phase: ActionPhase, source: 'key' | 'pad') => void;
  onVector?: (x: number, y: number) => void;
  /** called when the touch/mouse scheme flips (pad games only) */
  onScheme?: (s: Scheme) => void;
  /** force a scheme (tests) */
  override?: 'auto' | 'touch' | 'mouse';
}

export interface EnrolledGame {
  manifest: StudioUiManifest;
  /** current touch/mouse scheme (always 'mouse' for games that do not use the pad) */
  scheme: () => Scheme;
  input: InputHandle;
  hud: HudHandle;
  destroy: () => void;
}

/** a manifest's touch buttons as kit action buttons (only actions that ask for one and have a key to press) */
export function kitButtons(m: StudioUiManifest): ActionDef[] {
  if (m.controls !== 'pad+actions') return [];
  return (m.actions ?? [])
    .filter((a) => a.touch === 'button' && a.keys?.length)
    .map((a) => ({ id: a.id, label: a.label ?? a.id.toUpperCase(), key: a.keys![0] as ActionDef['key'] }));
}

/** html classes a manifest sets: su-enrolled, su-controls-<kind>, su-<hint> for each true layout hint */
export function manifestClasses(m: StudioUiManifest): string[] {
  const c = ['su-enrolled', `su-controls-${m.controls.replace('+', '-')}`];
  for (const [k, v] of Object.entries(m.layout ?? {})) if (v) c.push(`su-${k.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase())}`);
  return c;
}

/** problems with a manifest, empty when it is fine (used by tests and by enrollGame in dev) */
export function validateManifest(m: StudioUiManifest): string[] {
  const p: string[] = [];
  if (!/^[a-z0-9_-]+$/.test(m.gameId)) p.push(`gameId "${m.gameId}" should be the registry id (lowercase, _ or -)`);
  const ids = new Set<string>();
  for (const a of m.actions ?? []) { if (ids.has(a.id)) p.push(`duplicate action "${a.id}"`); ids.add(a.id); }
  if (m.controls === 'pad+actions' && !kitButtons(m).length) p.push('controls "pad+actions" needs at least one action with touch: "button" and a key');
  return p;
}

export function enrollGame(m: StudioUiManifest, o: EnrollOptions = {}): EnrolledGame {
  const win = o.win ?? window;
  const doc = o.doc ?? document;
  const root = doc.documentElement;
  const problems = validateManifest(m);
  if (problems.length) console.warn(`[studio-ui] ${m.gameId}: ${problems.join('; ')}`);
  const classes = manifestClasses(m);
  root.classList.add(...classes);
  root.dataset.studioGame = m.gameId;

  const usesPad = m.controls === 'pad' || m.controls === 'pad+actions';
  const shell = usesPad
    ? mountMobileKit({ win, doc, movePad: true, actions: kitButtons(m), override: o.override, onScheme: o.onScheme })
    : mountMobileShell(win, doc);
  const input = createInput({ win, actions: m.actions ?? [], onAction: o.onAction, onVector: o.onVector });
  const hud = createHud({ doc });
  const touch = root.classList.contains('mk-touch') || !!win.matchMedia?.('(pointer: coarse)').matches;
  const coach = touch ? m.hud?.coachTouch ?? m.hud?.coach : m.hud?.coach;
  if (coach) hud.coach(`${m.gameId}`, coach);

  return {
    manifest: m,
    scheme: () => ('scheme' in shell ? (shell as { scheme: () => Scheme }).scheme() : root.classList.contains('mk-touch') ? 'touch' : 'mouse'),
    input,
    hud,
    destroy() {
      input.destroy();
      hud.destroy();
      shell.destroy();
      root.classList.remove(...classes);
      delete root.dataset.studioGame;
    },
  };
}
