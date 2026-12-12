import { describe, it, expect } from 'vitest';
import slimeworld from '../src/games/slimeworld/config';
import horseRacing from '../src/games/horse_racing/config';
import { GAME_REGISTRY } from '../src/games/registry';

describe('public status labels (Tier B evidence not yet recorded)', () => {
  it('slimeworld is labelled beta', () => {
    expect(slimeworld.status).toBe('beta');
  });

  it('horse_racing is labelled beta', () => {
    expect(horseRacing.status).toBe('beta');
  });

  it('only shoal and slime_coin are labelled stable', () => {
    // slime_coin was promoted to stable once the shelf refill fix landed (baadc1eb, #351).
    const stable = GAME_REGISTRY.filter(g => g.status === 'stable').map(g => g.gameId).sort();
    expect(stable).toEqual(['shoal', 'slime_coin']);
  });
});
