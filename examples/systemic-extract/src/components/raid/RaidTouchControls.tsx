// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import React, { useEffect, useState } from 'react';
import { mountMobileKit, type Scheme } from '../../../../../ts/src/mobile';

/**
 * Touch controls for the raid, from the shared Studio mobile kit (ts/src/mobile). On a phone or tablet the kit's
 * move pad holds W/A/S/D and the buttons press SPACE (charge), B (build) and E (use / deploy at a gate), so the
 * raid's existing keyboard handler drives everything and no game code changes. On a mouse device nothing is added.
 * ?touch=1 forces the touch scheme on a desktop, ?touch=0 turns it off.
 */
export const RaidTouchControls: React.FC<{ onScheme?: (s: Scheme) => void }> = ({ onScheme }) => {
  useEffect(() => {
    const kit = mountMobileKit({
      actions: [
        { id: 'charge', label: 'CHARGE', key: ' ' },
        { id: 'build', label: 'BUILD', key: 'b' },
        { id: 'use', label: 'USE', key: 'e' },
      ],
      onScheme,
    });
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
