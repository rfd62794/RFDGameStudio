/**
 * Shoal's Settings panel, the A2UI pilot screen (src/games/shoal/ui/settings.json), mounted over
 * the reef. Its own trigger button ("Settings") sits at the reef's top-left corner and opens the
 * panel. Drawn by the DOM renderer by default; with ?a2ui=canvas it is drawn by the canvas adapter
 * on an overlay canvas instead. An overlay canvas does not hand events to the reef beneath it, so
 * the layer is shrunk to the trigger while the panel is closed (the rest of the reef gets its own
 * clicks) and grows to the whole reef only while it is open.
 *
 * Every input on the screen drives Shoal: /settings/sound and /settings/volume reach its sound
 * engine; the header's mute button and this panel stay in step. The device class follows the
 * window size (tokens.deviceClassFor).
 */
import { useEffect, useRef } from 'react';
import settingsJson from '../ui/settings.json';
import { createA2uiCore, type A2uiCore } from '../../../ui/a2ui/core';
import { mount } from '../../../ui/a2ui/dom/mount';
import { mountCanvasA2ui } from '../../../ui/a2ui/canvas/adapter';
import { deviceClassFor } from '../../../ui/a2ui/tokens';
import { sound } from '../utils/sound';
import type { SettingsRenderer } from './settingsRenderer';

/** Shoal's sound engine <- the settings data model (volume 0..100 -> 0..1). */
export function applySoundSettings(core: Pick<A2uiCore, 'getData'>): { enabled: boolean; volume: number } {
  const enabled = core.getData('/settings/sound') !== false;
  const raw = Number(core.getData('/settings/volume'));
  const volume = Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) / 100 : sound.getVolume();
  sound.setEnabled(enabled);
  sound.setVolume(volume);
  return { enabled, volume };
}

function coarsePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

interface Props {
  renderer: SettingsRenderer;
  /** Sound on, as the header's mute button last set it. */
  soundOn: boolean;
  /** Called when the panel turns sound on or off. */
  onSoundChange: (on: boolean) => void;
}

export default function ShoalSettings({ renderer, soundOn, onSoundChange }: Props) {
  const layerRef = useRef<HTMLDivElement>(null);
  const coreRef = useRef<A2uiCore | null>(null);
  const onSoundRef = useRef(onSoundChange);
  onSoundRef.current = onSoundChange;

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const core = createA2uiCore(settingsJson);
    coreRef.current = core;
    core.setData('/settings/sound', sound.isSoundEnabled());
    core.setData('/settings/volume', Math.round(sound.getVolume() * 100));
    let lastOn = sound.isSoundEnabled();
    const offData = core.subscribe(() => {
      const { enabled } = applySoundSettings(core);
      if (enabled !== lastOn) {
        lastOn = enabled;
        onSoundRef.current(enabled);
      }
    });

    let deviceClass = deviceClassFor(window.innerWidth, window.innerHeight);
    const touch = coarsePointer();
    const stop = (e: Event) => e.stopPropagation();
    // The reef listens for pointer events on window: keep presses on the panel off the reef.
    const stopped = ['pointerdown', 'pointermove', 'pointerup'] as const;
    stopped.forEach((t) => layer.addEventListener(t, stop));

    let setDeviceClass: (dc: typeof deviceClass) => void;
    let destroyRenderer: () => void;
    let offAction = () => {};
    if (renderer === 'canvas') {
      const canvas = document.createElement('canvas');
      canvas.className = 'shoal-a2ui-surface';
      layer.appendChild(canvas);
      const handle = mountCanvasA2ui(canvas, core, { deviceClass, touch, mirror: true });
      const size = (open: boolean) => {
        const t = handle.layout().get('openSettings');
        layer.classList.toggle('shoal-a2ui-open', open);
        layer.style.width = open || !t ? '' : `${Math.ceil(t.w)}px`;
        layer.style.height = open || !t ? '' : `${Math.ceil(t.h)}px`;
        handle.refresh();
      };
      size(false);
      offAction = core.onAction((a) => {
        if (a.name === 'open') size(true);
        else if (a.name === 'close') size(false);
      });
      setDeviceClass = (dc) => {
        handle.setDeviceClass(dc);
        if (!layer.classList.contains('shoal-a2ui-open')) size(false);
      };
      destroyRenderer = () => handle.destroy();
    } else {
      const ui = mount(layer, core, { deviceClass, touch });
      setDeviceClass = (dc) => ui.setDeviceClass(dc);
      destroyRenderer = () => ui.destroy();
    }

    const onResize = () => {
      const next = deviceClassFor(window.innerWidth, window.innerHeight);
      if (next === deviceClass) return;
      deviceClass = next;
      setDeviceClass(next);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      stopped.forEach((t) => layer.removeEventListener(t, stop));
      offAction();
      offData();
      destroyRenderer();
      core.dispose();
      coreRef.current = null;
      layer.replaceChildren();
    };
  }, [renderer]);

  // The header's mute button changed sound: show it in the panel.
  useEffect(() => {
    const core = coreRef.current;
    if (core && core.getData('/settings/sound') !== soundOn) core.setData('/settings/sound', soundOn);
  }, [soundOn]);

  return <div ref={layerRef} className={`shoal-a2ui-layer shoal-a2ui-${renderer}`} data-a2ui-renderer={renderer} />;
}
