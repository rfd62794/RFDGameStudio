// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// React binding: enroll on mount, tear down on unmount. Handlers are read through a ref so they can change freely.
import { useEffect, useRef, useState } from 'react';
import { enrollGame, type EnrolledGame, type EnrollOptions, type StudioUiManifest } from './enroll';

export function useStudioUi(manifest: StudioUiManifest, opts: Omit<EnrollOptions, 'win' | 'doc'> = {}): EnrolledGame | null {
  const ref = useRef(opts);
  ref.current = opts;
  const [ui, setUi] = useState<EnrolledGame | null>(null);
  useEffect(() => {
    const g = enrollGame(manifest, {
      override: ref.current.override,
      onScheme: (s) => ref.current.onScheme?.(s),
      onAction: (...a) => ref.current.onAction?.(...a),
      onVector: (...a) => ref.current.onVector?.(...a),
    });
    setUi(g);
    return () => { g.destroy(); setUi(null); };
    // a game's manifest is a module constant; re-enrol only if the game changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest.gameId]);
  return ui;
}
