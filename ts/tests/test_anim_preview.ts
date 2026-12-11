// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import { DEMO_RIGS, SETS, PROFILES } from '../src/engine/anim';
import { filmstripSvg, previewHtml } from '../src/engine/anim/preview';

describe('anim: preview output', () => {
  it('page is self-contained and lists every profile', () => {
    const html = previewHtml({ rigs: DEMO_RIGS, sets: SETS });
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link /);
    for (const p of PROFILES) expect(html).toContain(`"${p}":{"shapes"`);
  });
  it('a filmstrip has eight frame cells and marks the event', () => {
    const svg = filmstripSvg(DEMO_RIGS.humanoid, SETS.humanoid.clips.attack_melee);
    expect(svg.match(/<rect width="100" height="100"/g)).toHaveLength(8);
    expect(svg).toContain('impact');
  });
});
