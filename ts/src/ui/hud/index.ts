// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shared HUD helpers harvested from the demos. See docs/design/studio-component-harvest.md.
export {
  createBestRecord,
  createBestScore,
  createRoundsRecord,
  type BestRecord,
  type BestRecordOptions,
  type BestScore,
  type RoundsRecord,
} from './bestRecord';

export {
  impulse as shakeImpulse,
  tick as tickShake,
  tickDt as tickShakeDt,
  offset as shakeOffset,
  prefersReducedMotion,
  createShake,
  type ShakeOffset,
} from './shake';

export {
  nextConfirm,
  createConfirm,
  CONFIRM_WINDOW_MS,
  type ConfirmPrompt,
  type ConfirmEvent,
  type ConfirmHandle,
} from './confirm';

export {
  sanitizeSoundPrefs,
  loadSoundPrefs,
  writeSoundPrefs,
  createSoundPrefs,
  soundPrefsKey,
  type SoundPrefs,
} from './soundPrefs';
export { SoundToggle, SOUND_TOGGLE_STYLE, type SoundToggleProps } from './SoundToggle';

export {
  summarizeRun,
  drawCard,
  shareRun,
  saveCard,
  shareUrl,
  SHARE_CARD_WIDTH,
  SHARE_CARD_HEIGHT,
  type ShareSummary,
  type ShareResult,
  type ShareRunOpts,
  type ShareCardLook,
} from './share';

export { createCoach, createOnceHint, type CoachStep } from './coach';

export { createToasts, TOAST_STYLE, TOAST_DEFAULT_MS, type ToastItem, type ToastTone } from './toast';

export {
  HARVEST_SFX,
  HARVEST_SFX_GAP,
  registerHarvestSfx,
  createHarvestSfxPlayer,
  type HarvestSfxPlayer,
  type HarvestSfxPlayerOptions,
  type HarvestSfxSink,
} from './sfxRecipes';
