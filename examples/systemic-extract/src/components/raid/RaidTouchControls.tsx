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
    // While any Systemic Extract modal is open (help, raid result, ECS inspector: marked data-sx-modal), hide the kit's
    // pad and buttons and stop them taking taps, so a touch on CHARGE etc. can never drive the raid through a modal.
    const root = document.documentElement;
    const sync = () => {
      const open = document.querySelector('[data-sx-modal]') !== null;
      root.classList.toggle('mk-modal-open', open);
      if (open) {
        // a modal can open mid-drag (e.g. the raid ends): drop any held pointer so the pad releases its movement keys
        // (the pad only releases for its own pointer id, which we cannot read, so cancel every plausible id)
        for (const el of document.querySelectorAll('.mk-pad')) {
          for (let id = 0; id <= 32; id++) el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id }));
        }
      }
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      root.classList.remove('mk-modal-open');
      kit.destroy();
    };
  }, [onScheme]);
  return null;
};

/** The current input scheme, for hiding mouse-only widgets on touch. */
export function useTouchScheme(): [Scheme, (s: Scheme) => void] {
  const [s, set] = useState<Scheme>('mouse');
  return [s, set];
}
