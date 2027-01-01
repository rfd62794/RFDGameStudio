// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Breeding hatch reveal: the offspring morphs between both parents, then shows inherited traits.

import { useEffect, useState } from 'react';
import { SlimeVisual } from './SlimeVisual';
import {
  BREED_MORPH_MS,
  inheritedTraits,
  morphOffspring,
  sharedBreedPalette,
  traitSourceLabel,
} from '../breedMorph';
import type { Slime } from '../types';

export interface BreedHatchRevealProps {
  parentA: Slime;
  parentB: Slime;
  child: Slime;
  onDone: () => void;
}

export function BreedHatchReveal({ parentA, parentB, child, onDone }: BreedHatchRevealProps) {
  const [t, setT] = useState(0);
  const palette = sharedBreedPalette(parentA, parentB, child);
  const preview = morphOffspring(parentA, parentB, child, t);
  const done = t >= 1;
  const traits = inheritedTraits(parentA, parentB, child);

  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const next = Math.min(1, (now - start) / BREED_MORPH_MS);
      setT(next);
      if (next < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [parentA.id, parentB.id, child.id]);

  return (
    <div
      data-testid="sw-hatch-reveal"
      className="w-full rounded-lg border p-3 text-center space-y-2"
      style={{ background: palette.surface, borderColor: palette.accent, color: palette.text }}
    >
      <div className="text-[10px] font-mono tracking-wider uppercase" style={{ color: palette.accent }}>
        {done ? 'Offspring hatched' : 'Splicing both parents'}
      </div>
      <div className="flex items-center justify-center gap-3">
        <SlimeVisual slime={parentA} size="sm" />
        <SlimeVisual slime={preview} size="md" />
        <SlimeVisual slime={parentB} size="sm" />
      </div>
      {done && (
        <div data-testid="sw-inherited-traits" className="text-left space-y-1">
          <div className="font-mono text-xs font-bold">{child.name}</div>
          {traits.map((trait) => (
            <div key={trait.key} className="text-[10px] font-mono flex justify-between gap-2">
              <span>{trait.label}: {trait.value}</span>
              <span style={{ color: palette.accent }}>{traitSourceLabel(trait.source)}</span>
            </div>
          ))}
          <button
            type="button"
            data-testid="sw-hatch-done"
            onClick={onDone}
            className="mt-2 w-full py-2 text-[10px] font-mono uppercase tracking-wider rounded border"
            style={{ borderColor: palette.accent, color: palette.accent }}
          >
            Add to roster
          </button>
        </div>
      )}
    </div>
  );
}
