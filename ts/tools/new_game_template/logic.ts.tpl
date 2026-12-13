// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
/**
 * __LABEL__: game rules. Pure and deterministic: no DOM, no Date, no Math.random.
 *
 * The state is plain JSON, so it can be saved, replayed and tested. Randomness
 * comes from the shared seeded generator (engine/shared/seededRandom): each
 * spawn derives its own stream from (seed, spawn index), so a state never needs
 * to carry a generator and the same seed always plays the same game.
 *
 * Replace the rules below with your game; keep the shape (createState / step /
 * events) and the tests and the App keep working.
 */
import { clamp, dist2, normalize } from '../../engine/shared/math';
import { mulberry32, hashStringToSeed } from '../../engine/shared/seededRandom';

export const WORLD = { width: 360, height: 480 } as const;
export const PLAYER_RADIUS = 16;
export const PLAYER_SPEED = 240;
export const START_LIVES = 3;
export const ROUND_SECONDS = 45;

export type ItemKind = 'orb' | 'bomb';

export interface Item {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  r: number;
  vy: number;
}

/** What happened during a step; the App turns these into sound and shake. */
export type GameEvent = 'pickup' | 'hit' | 'win' | 'lose';

export interface GameState {
  seed: string;
  time: number;
  timeLeft: number;
  score: number;
  lives: number;
  player: { x: number; y: number };
  items: Item[];
  spawned: number;
  nextSpawnAt: number;
  over: boolean;
  events: GameEvent[];
}

export interface Input {
  /** -1..1 on each axis; the App maps keys and touch onto this. */
  dx: number;
  dy: number;
}

export function createState(seed: string): GameState {
  return {
    seed,
    time: 0,
    timeLeft: ROUND_SECONDS,
    score: 0,
    lives: START_LIVES,
    player: { x: WORLD.width / 2, y: WORLD.height - 60 },
    items: [],
    spawned: 0,
    nextSpawnAt: 0.5,
    over: false,
    events: [],
  };
}

/** Seconds between spawns; shortens as the round goes on. */
export function spawnInterval(time: number): number {
  return clamp(0.8 - time * 0.01, 0.25, 0.8);
}

function spawnItem(state: GameState): Item {
  const rng = mulberry32(hashStringToSeed(`${state.seed}:spawn:${state.spawned}`));
  const r = 10 + rng() * 6;
  const kind: ItemKind = rng() < 0.25 ? 'bomb' : 'orb';
  return {
    id: state.spawned,
    kind,
    x: r + rng() * (WORLD.width - 2 * r),
    y: -r,
    r,
    vy: 90 + rng() * 80 + state.time * 3,
  };
}

/** Advance the game by dt seconds. Mutates and returns the state. */
export function step(state: GameState, input: Input, dt: number): GameState {
  state.events = [];
  if (state.over) return state;
  const step_dt = clamp(dt, 0, 0.1);

  const [nx, ny] = normalize(input.dx, input.dy);
  state.player.x = clamp(state.player.x + nx * PLAYER_SPEED * step_dt, PLAYER_RADIUS, WORLD.width - PLAYER_RADIUS);
  state.player.y = clamp(state.player.y + ny * PLAYER_SPEED * step_dt, PLAYER_RADIUS, WORLD.height - PLAYER_RADIUS);

  state.time += step_dt;
  state.timeLeft = Math.max(0, ROUND_SECONDS - state.time);

  while (state.time >= state.nextSpawnAt) {
    state.items.push(spawnItem(state));
    state.spawned += 1;
    state.nextSpawnAt += spawnInterval(state.time);
  }

  const kept: Item[] = [];
  for (const item of state.items) {
    item.y += item.vy * step_dt;
    const reach = item.r + PLAYER_RADIUS;
    if (dist2(item.x, item.y, state.player.x, state.player.y) <= reach * reach) {
      if (item.kind === 'orb') {
        state.score += 1;
        state.events.push('pickup');
      } else {
        state.lives -= 1;
        state.events.push('hit');
      }
      continue;
    }
    if (item.y - item.r <= WORLD.height) kept.push(item);
  }
  state.items = kept;

  if (state.lives <= 0) {
    state.over = true;
    state.events.push('lose');
  } else if (state.timeLeft <= 0) {
    state.over = true;
    state.events.push('win');
  }
  return state;
}
