// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// Shoal Core as a CoreContract: create(seed, config), step, snapshot and restore.
// Gameplay stays on the existing createGame / game.step path. Restore rebuilds by replaying the recorded inputs.
import { STEP } from './data'
import { createGame, snapshot as viewSnapshot } from './game'
import type { Game, GameEvent, GameOptions, Input, Snapshot } from './types'

type Seed = number | string
type StepResult<State, Event, Intent> = { state: State; events: Event[]; intents: Intent[] }
type CoreContract<State, Config, Input, Event, Intent = never, Snap = unknown> = {
  create(seed: Seed, config?: Config): State
  step(state: State, inputs: Input, dt: number): StepResult<State, Event, Intent>
  snapshot(state: State): Snap
  restore(snap: Snap): State
}

export type ShoalCoreConfig = Omit<GameOptions, 'seed'>

export interface ShoalCoreState {
  game: Game
  seed: Seed
  config: ShoalCoreConfig
  steps: Array<{ inputs: Input; dt: number }>
}

export interface ShoalCoreSnapshot {
  seed: Seed
  config: ShoalCoreConfig
  steps: Array<{ inputs: Input; dt: number }>
  view: Snapshot
}

function cloneConfig(config: ShoalCoreConfig | undefined): ShoalCoreConfig {
  return config ? JSON.parse(JSON.stringify(config)) as ShoalCoreConfig : {}
}

function cloneInput(input: Input): Input {
  return JSON.parse(JSON.stringify(input ?? {})) as Input
}

export function create(seed: Seed, config?: ShoalCoreConfig): ShoalCoreState {
  const cfg = cloneConfig(config)
  return { game: createGame({ seed, ...cfg }), seed, config: cfg, steps: [] }
}

export function step(state: ShoalCoreState, inputs: Input, dt: number = STEP): StepResult<ShoalCoreState, GameEvent, never> {
  const recorded = cloneInput(inputs)
  state.game.step(recorded, dt)
  state.steps.push({ inputs: recorded, dt })
  return { state, events: state.game.events.slice(), intents: [] }
}

export function snapshot(state: ShoalCoreState): ShoalCoreSnapshot {
  return {
    seed: state.seed,
    config: cloneConfig(state.config),
    steps: state.steps.map((s) => ({ inputs: cloneInput(s.inputs), dt: s.dt })),
    view: viewSnapshot(state.game),
  }
}

export function restore(snap: ShoalCoreSnapshot): ShoalCoreState {
  const state = create(snap.seed, snap.config)
  for (const s of snap.steps) step(state, s.inputs, s.dt)
  return state
}

export const shoalCoreContract: CoreContract<ShoalCoreState, ShoalCoreConfig, Input, GameEvent, never, ShoalCoreSnapshot> = {
  create,
  step,
  snapshot,
  restore,
}
