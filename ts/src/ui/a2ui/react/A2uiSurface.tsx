// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * A2uiSurface: mount one A2UI screen (the JSON that `npm run a2ui:build` writes from a
 * ui/<screen>.yaml) inside a React tree, drawn by the DOM renderer.
 *
 * Distilled from the Shoal Settings pilot (games/shoal/components/ShoalSettings.tsx) so a new game
 * can add a settings panel, an end card or a menu without copying that file:
 *
 *   <A2uiSurface
 *     screen={settingsJson}
 *     data={{ '/settings/sound': soundOn, '/settings/volume': 80 }}   // pushed into the data model
 *     onChange={(core) => sfx.setMuted(core.getData('/settings/sound') === false)}
 *     onAction={(name) => name === 'restart' && restart()}
 *   />
 *
 * The device class follows the window size. Presses on the surface do not reach listeners the game
 * put on window (a game canvas with pointer capture keeps working underneath). The canvas adapter
 * (ui/a2ui/canvas) is not wrapped here: a game that wants it mounts it directly, as Shoal does.
 */
import { useEffect, useRef } from 'react';
import { createA2uiCore, type A2uiCore } from '../core';
import { mount } from '../dom/mount';
import { deviceClassFor } from '../tokens';

export interface A2uiSurfaceProps {
  /** The compiled screen: an A2UI 1.0 message list (the .json beside the .yaml). */
  screen: unknown;
  /** Data model values by JSON Pointer. Applied on mount and again whenever the object changes. */
  data?: Record<string, unknown>;
  /** Called after any value in the data model changes (including the ones `data` pushed). */
  onChange?: (core: Pick<A2uiCore, 'getData'>) => void;
  /** Called with the action name of any Button the player presses. */
  onAction?: (name: string) => void;
  className?: string;
}

function coarsePointer(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

export function A2uiSurface({ screen, data, onChange, onAction, className }: A2uiSurfaceProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const coreRef = useRef<A2uiCore | null>(null);
  const onChangeRef = useRef(onChange);
  const onActionRef = useRef(onAction);
  const dataRef = useRef(data);
  onChangeRef.current = onChange;
  onActionRef.current = onAction;
  dataRef.current = data;

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const core = createA2uiCore(screen);
    coreRef.current = core;
    for (const [path, value] of Object.entries(dataRef.current ?? {})) core.setData(path, value);
    const offData = core.subscribe(() => onChangeRef.current?.(core));
    const offAction = core.onAction((a) => onActionRef.current?.(a.name));

    let deviceClass = deviceClassFor(window.innerWidth, window.innerHeight);
    const ui = mount(layer, core, { deviceClass, touch: coarsePointer() });
    const stop = (e: Event) => e.stopPropagation();
    const stopped = ['pointerdown', 'pointermove', 'pointerup'] as const;
    stopped.forEach((t) => layer.addEventListener(t, stop));
    const onResize = () => {
      const next = deviceClassFor(window.innerWidth, window.innerHeight);
      if (next === deviceClass) return;
      deviceClass = next;
      ui.setDeviceClass(next);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      stopped.forEach((t) => layer.removeEventListener(t, stop));
      offAction();
      offData();
      ui.destroy();
      core.dispose();
      coreRef.current = null;
      layer.replaceChildren();
    };
  }, [screen]);

  // The game changed a value (a header mute button, a loaded save): show it in the surface.
  useEffect(() => {
    const core = coreRef.current;
    if (!core || !data) return;
    for (const [path, value] of Object.entries(data)) {
      if (core.getData(path) !== value) core.setData(path, value);
    }
  }, [data]);

  return <div ref={layerRef} className={className} data-a2ui-surface="dom" />;
}
