// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
import { describe, it, expect } from 'vitest';
import { createState, step, WORLD, START_LIVES, ROUND_SECONDS } from '../src/games/__ID__/logic';
import type { GameState } from '../src/games/__ID__/logic';
import { BEST_KEY } from '../src/games/__ID__/save';

function run(seed: string, seconds: number, dx = 0.3): GameState {
  const s = createState(seed);
  for (let t = 0; t < seconds * 60; t++) step(s, { dx: Math.sin(t / 40) * dx * 3, dy: 0 }, 1 / 60);
  return s;
}

describe('__ID__ starter rules', () => {
  it('the same seed plays the same game', () => {
    expect(JSON.stringify(run('abc', 10))).toBe(JSON.stringify(run('abc', 10)));
  });

  it('a different seed plays differently', () => {
    expect(JSON.stringify(run('abc', 10).items)).not.toBe(JSON.stringify(run('xyz', 10).items));
  });

  it('keeps the player inside the world', () => {
    const s = createState('walls');
    for (let t = 0; t < 600; t++) step(s, { dx: 1, dy: -1 }, 1 / 60);
    expect(s.player.x).toBeLessThanOrEqual(WORLD.width);
    expect(s.player.y).toBeGreaterThanOrEqual(0);
  });

  it('collecting an orb scores and a bomb costs a life', () => {
    const s = createState('hits');
    s.items.push({ id: -1, kind: 'orb', x: s.player.x, y: s.player.y, r: 10, vy: 0 });
    step(s, { dx: 0, dy: 0 }, 1 / 60);
    expect(s.score).toBe(1);
    expect(s.events).toContain('pickup');
    s.items.push({ id: -2, kind: 'bomb', x: s.player.x, y: s.player.y, r: 10, vy: 0 });
    step(s, { dx: 0, dy: 0 }, 1 / 60);
    expect(s.lives).toBe(START_LIVES - 1);
    expect(s.events).toContain('hit');
  });

  it('ends on time and stays ended', () => {
    const s = createState('time');
    s.lives = 99;
    s.items = [];
    for (let t = 0; t < (ROUND_SECONDS + 2) * 60 && !s.over; t++) { s.items = []; step(s, { dx: 0, dy: 0 }, 1 / 60); }
    expect(s.over).toBe(true);
    const frozen = JSON.stringify(s);
    step(s, { dx: 1, dy: 0 }, 1 / 60);
    expect(JSON.stringify({ ...s, events: [] })).toBe(JSON.stringify({ ...JSON.parse(frozen), events: [] }));
  });

  it('uses the namespaced save key', () => {
    expect(BEST_KEY).toBe('rfd:__ID__:best:save');
  });
});
