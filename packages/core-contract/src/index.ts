// Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
// General core contract for renderer-free, seeded, deterministic game families.
// A core creates state from a seed and config, steps that state with inputs, and can snapshot and restore.

export type Seed = number | string

export interface StepResult<State, Event, Intent> {
  state: State
  events: Event[]
  intents: Intent[]
}

export interface CoreContract<State, Config, Input, Event, Intent = never, Snap = unknown> {
  create(seed: Seed, config?: Config): State
  step(state: State, inputs: Input, dt: number): StepResult<State, Event, Intent>
  snapshot(state: State): Snap
  restore(snap: Snap): State
}

export interface DeterminismOk {
  ok: true
}

export interface DeterminismMismatch {
  ok: false
  first: unknown
  second: unknown
}

export type DeterminismResult = DeterminismOk | DeterminismMismatch

function sameSnapshot(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Run the same seed, config and inputs twice and compare the final snapshots. */
export function checkDeterminism<State, Config, Input, Event, Intent, Snap>(
  core: CoreContract<State, Config, Input, Event, Intent, Snap>,
  seed: Seed,
  inputs: readonly Input[],
  dt: number,
  config?: Config,
): DeterminismResult {
  const run = (): Snap => {
    let state = core.create(seed, config)
    for (const input of inputs) state = core.step(state, input, dt).state
    return core.snapshot(state)
  }
  const first = run()
  const second = run()
  if (sameSnapshot(first, second)) return { ok: true }
  return { ok: false, first, second }
}
