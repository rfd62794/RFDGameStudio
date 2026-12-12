# Scrapyard demo 2: shared tutorial layer in portable Lua (Size S)

**Draft.** Not queued, approved or dispatched. Milestone M2.

**Depends on:** nothing. **Base branch:** any branch holding this file and the design document
(the branch docs/chimera-scrapyard-demo, or `main` after it merges).

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(section 8), `docs/adr/ADR-025-shared-core-many-hosts.md`, `engine/systems/inventory.lua`,
`studio/loader.py`, `tests/test_dissonance_run_state.py` (how a Lua test is written here).

## 1. Why this exists

Owner, November 29, 2026: "We also need text boxes and a tutorial UI frame with arrows and pacing and
locked button choices to guide the players." The repository has fire-once onboarding in TypeScript
(`ts/src/ui/components/OnboardingGate.tsx`) but nothing in Lua that locks choices or names a thing to
point at. Hosts load `engine/systems/<name>.lua` for each name in a game's `engine_systems`, so a
module there reaches the Python, browser and handheld loaders with no loader change.

## 2. Scope

New files only:

1. `engine/systems/tutorial.lua` <!-- new: engine/systems/tutorial.lua -->
2. `tests/test_tutorial_system.py` <!-- new: tests/test_tutorial_system.py -->

## 3. The work

Pure global functions, all prefixed `tutorial_`, no state outside the arguments, no input mutated, no
I/O, no clock, no randomness. Lua subset shared by 5.3 and 5.4.

Script:

```lua
{ version = 1,
  steps = {
    { id = "meet", mode = "say", lines = { "..." }, point = { what = "side", side = "player" } },
    { id = "fight", mode = "choose", allow = { set = "menu", id = "fight" }, lines = { "..." } },
  },
  hints = { { id = "held", when = { type = "status_applied", status = "held" }, lines = { "..." } } } }
```

Extra fields (such as `seed` or a step's `expect`) are ignored by the module.

| Function | Behaviour |
|---|---|
| `tutorial_check(script)` | list of problem strings, empty when valid |
| `tutorial_new(script)` | state at the first step; raises on an invalid script |
| `tutorial_view(t)` | nil, or `{id, mode, lines, point, allow}`; `mode` is `say`, `choose` or `hint` |
| `tutorial_permits(t, signal)` | `true`, or `false, "locked"` |
| `tutorial_signal(t, signal)` | new state, events |
| `tutorial_skip(t)` | new state: no more steps or hints |

Signals are `{kind="press"}`, `{kind="choice", set=, id=}`, `{kind="cancel"}`, `{kind="inspect"}` and
`{kind="event", type=, ...}`.

- While steps remain: a `say` step permits only `press`; a `choose` step permits only the matching
  `choice`. `cancel` and `inspect` are refused. `event` signals change nothing and consume no hint.
- `press` advances a `say` step and does nothing to a `choose` step. The matching choice advances a
  `choose` step. A refused signal changes nothing.
- After the last step: every signal is permitted. A hint becomes visible when every field of its
  `when` equals the event signal's field; each fires once; several wait in script order; `press`
  dismisses the visible one. A hint never refuses anything.
- Events returned: `{type="tutorial_step", id}`, `{type="tutorial_hint", id}`,
  `{type="tutorial_done"}` (once, when the last step is passed).

`tutorial_check` rejects: missing or duplicate ids across steps and hints; unknown mode; a `choose`
step without `allow.set` (`menu`, `move`, `skill`, `target`, `salvage`, `equip`) and `allow.id`; more
than 3 lines or a line over 36 characters; more than 3 `say` steps in a row; no `choose` step among
the first 4 steps when any step exists; a `point.what` outside `choice`, `side`, `core`, `pips`,
`part`, `message`; a `point.side` outside `player`, `foe`; a hint without `when`.

## 4. What NOT to do

Nothing about Scrapyard, screens, pixels or buttons. No change to any existing file, including other
engine modules, loaders, games, hosts and TypeScript. Do not use or copy the framework branch.

## 5. Verification

```
uv run pytest -q tests/test_tutorial_system.py
uv run pytest -q -m "not e2e and not slow"
```

Expected: first passes with nothing skipped; second 0 failed. The test runs every behaviour above on
`lupa.lua53`, `lupa.lua54` and the default `lupa` runtime (all three import on the base), loads the
module through `studio.loader.load_engine_source(["tutorial"])`, includes a negative case for every
`tutorial_check` rule, and proves non-mutation by comparing the Lua tables before and after.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- No new dependency; no scratch files outside `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken, skip or delete a test. Run the full command on the untouched base first; report any
  failure there. Merging waits for 0 failed.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Module with the six functions, no other global
- [ ] Tests pass on all three runtimes
- [ ] Full command reports 0 failed
- [ ] `git diff --stat` against the base shows the two new files only

## Report

Pull request body: test tails, any interface point that was unclear and how it was decided.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 04:12 · agentflow-tick · none → Queued — suggested by heartbeat: Self-contained Size S Lua module + tests; build work goes to Devin first.
<!-- queue:end -->
