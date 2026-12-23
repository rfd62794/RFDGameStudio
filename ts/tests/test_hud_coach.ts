// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// ui/hud/coach: first-match steps, memory, reset; one-shot hint persistence.
import { describe, it, expect, beforeEach } from 'vitest';
import { createCoach, createOnceHint } from '../src/ui/hud/coach';

beforeEach(() => localStorage.clear());

type Ctx = { moved: boolean; worked: boolean; night: number; phase: string };
type Seen = { moved: boolean; worked: boolean };

function readyHandsCoach() {
  return createCoach<Ctx, Seen>({
    memory: () => ({ moved: false, worked: false }),
    note(ctx, seen) {
      if (ctx.moved) seen.moved = true;
      if (ctx.worked) seen.worked = true;
    },
    steps: [
      { key: 'dusk', when: (c) => c.phase === 'dusk' && c.night === 1 },
      { key: 'night', when: (c) => c.phase === 'night' && c.night === 1 },
      { key: 'move', when: (c, s) => c.night === 1 && c.phase === 'day' && !s.moved && !s.worked },
      { key: 'approach', when: (c, s) => c.night === 1 && c.phase === 'day' && !s.worked },
    ],
  });
}

describe('createCoach', () => {
  it('shows the first matching line and remembers what the player did', () => {
    const c = readyHandsCoach();
    const day = { moved: false, worked: false, night: 1, phase: 'day' };
    expect(c.next(day)).toBe('move');
    expect(c.next({ ...day, moved: true })).toBe('approach');
    expect(c.next({ ...day, moved: true, worked: true })).toBe(null);
    expect(c.next({ moved: true, worked: true, night: 1, phase: 'dusk' })).toBe('dusk');
    expect(c.next({ moved: true, worked: true, night: 2, phase: 'day' })).toBe(null);
  });
  it('reset forgets the memory', () => {
    const c = readyHandsCoach();
    c.next({ moved: true, worked: true, night: 1, phase: 'day' });
    c.reset();
    expect(c.next({ moved: false, worked: false, night: 1, phase: 'day' })).toBe('move');
  });
});

describe('createOnceHint', () => {
  it('is unseen until dismissed, then stays dismissed', () => {
    const h = createOnceHint('hint');
    expect(h.seen()).toBe(false);
    h.dismiss();
    expect(h.seen()).toBe(true);
    expect(createOnceHint('hint').seen()).toBe(true);
    h.reset();
    expect(h.seen()).toBe(false);
  });
});
