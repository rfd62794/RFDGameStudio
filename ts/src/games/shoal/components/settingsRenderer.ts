/** Which A2UI renderer draws Shoal's Settings panel (kept apart from ShoalSettings, which loads lazily). */
export type SettingsRenderer = 'dom' | 'canvas';

/** ?a2ui=canvas selects the canvas adapter; anything else the DOM renderer. */
export function settingsRendererFrom(search: string): SettingsRenderer {
  return new URLSearchParams(search).get('a2ui') === 'canvas' ? 'canvas' : 'dom';
}
