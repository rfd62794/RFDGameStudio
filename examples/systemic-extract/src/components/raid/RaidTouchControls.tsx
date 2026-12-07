// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import React, { useEffect, useState } from 'react';
import { enrollGame, type Scheme } from '../../../../../ts/src/mobile';
import { STUDIO_UI } from '../../studio-ui';

/**
 * Touch controls for the raid, enrolled in the Studio UI framework (ts/src/mobile, manifest in studio-ui.ts). On a phone or tablet the kit's
 * move pad holds W/A/S/D and the buttons press SPACE (charge), B (build) and E (use / deploy at a gate), so the
 * raid's existing keyboard handler drives everything and no game code changes. On a mouse device nothing is added.
 * ?touch=1 forces the touch scheme on a desktop, ?touch=0 turns it off.
 */
export const RaidTouchControls: React.FC<{ onScheme?: (s: Scheme) => void }> = ({ onScheme }) => {
  useEffect(() => {
    // the declarative manifest lives in ../../studio-ui.ts
    const kit = enrollGame(STUDIO_UI, { onScheme });
    onScheme?.(kit.scheme());
    return () => kit.destroy();
  }, [onScheme]);
  return null;
};

/** The current input scheme, for hiding mouse-only widgets on touch. */
export function useTouchScheme(): [Scheme, (s: Scheme) => void] {
  const [s, set] = useState<Scheme>('mouse');
  return [s, set];
}
