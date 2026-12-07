// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Header mute toggle. Generalized from ts/src/games/dissonance/components/SoundToggle.tsx
// (@d733ab45; MIT, same author). Uses the shared Button and a 44px hit target so it
// stays tappable on a phone. See docs/design/studio-component-harvest.md (H6).

import { useState } from 'react';
import { Button } from '../components/Button';
import { createSoundPrefs, type SoundPrefs } from './soundPrefs';

export interface SoundToggleProps {
  prefsKey: string;
  engine?: { setMuted?(m: boolean): void; setVolume?(v: number): void };
  id?: string;
  className?: string;
}

export function SoundToggle({ prefsKey, engine, id, className }: SoundToggleProps) {
  const [handle] = useState(() => createSoundPrefs(prefsKey, engine));
  const [prefs, setPrefs] = useState<SoundPrefs>(() => handle.load());
  const muted = prefs.muted;

  const toggle = () => {
    setPrefs(handle.toggle());
  };

  return (
    <Button
      id={id}
      className={['hud-sound-toggle', className].filter(Boolean).join(' ')}
      onClick={toggle}
      variant="neutral"
      size="sm"
      label={muted ? 'Sound off' : 'Sound on'}
      title={muted ? 'Unmute sound' : 'Mute sound'}
    />
  );
}

/** Extra CSS a host may include; tokens only, 44px minimum hit target. */
export const SOUND_TOGGLE_STYLE = `
.hud-sound-toggle{min-height:44px;min-width:44px;padding:0 var(--space-3,0.75rem);}
@media (max-width:599px){.hud-sound-toggle{font-size:var(--font-size-sm,0.8rem);}}
`;
