# Lua games on the shared seeded RNG: `engine/framework/rng.lua` everywhere outcomes must replay (Size L)

**Depends on:** nothing blocking — `engine/framework/rng.lua` already exists on `main` and is
pinned identical across the `lua53`, `lua54` and `fengari` backends by
`tests/test_framework_core.py::test_rng_pinned_floats`. The sibling
`Studio_Seeded_Randomness_Directive.md` (Queued) is a different lane — it creates the TS twin
`ts/src/engine/shared/scriptRng.ts` and `engine/framework/ordered.lua`; this directive does not
wait for it. The two directives share exactly one file — `docs/ENGINE_SYSTEMS.md`: the sibling's
step 7 adds the `scriptRng.ts` table row, amends the seeded-generator paragraph and adds an
`ordered.lua` line, while this directive's step 7 appends one line naming `rng.lua` the session
stream. Both are append-style edits, so the conflict is trivial at most; if the sibling landed
first, place this directive's line alongside rather than rewriting its text. If
`Studio_Script_Runtime_Hardening_Directive.md` has landed by dispatch time, its `SEED`-global step
is already done — the step below is written to be
idempotent; verify and skip rather than duplicate.

**Read first:** `engine/framework/rng.lua` (the API being adopted — `Framework.rng` with
`new`/`next`/`int`/`chance`/`pick`/`shuffle`, float-safe split-multiply LCG, state is a plain
`{s = n}` table that survives saves), `docs/directives/Studio_Seeded_Randomness_Directive.md`
(the inventory it cites and the boundary it deferred — this directive IS that deferred
migration), `studio/loader.py` (`load_engine_source`, `PRIMITIVE_LOAD_ORDER`),
`hosts/core/src/contract.rs` (`PRIMITIVES` at line 17, the `sources` loop at ~line 98, the
`math.randomseed({seed}); SEED = {seed}` prelude at ~line 85), `ts/src/engine/loader.ts`
(`buildEngineSource`, `PRIMITIVE_ORDER`), `ts/src/engine/executor.ts` (`seedRandom` at ~line 67),
`studio/executor.py` (`math.randomseed` at ~line 62),
`hosts/miyoo/screens/chimera_wilds.lua` and `hosts/miyoo/screens/chimera_scrapyard.lua` (the two
Miyoo screen scripts), `games/dissonance/logic/run_state.lua` (the reseed-then-draw pattern —
see below), `games/shoal/logic.lua` (the `or math.random` fallback pattern — see below),
`tests/test_framework_core.py` (`test_rng_pinned_floats` — the pin that must stay green), and
`AGENTS.md` (portable Lua targets the 5.3/5.4 shared subset).

## 1. Why this exists

ADR-030 decides scripts use seeded randomness and stay deterministic. `math.random`'s sequence
differs between Lua 5.3 (fengari — the web host), Lua 5.4 (mlua/lupa — native hosts and Python
tests) and LuaJIT-family runtimes, so the same `SEED` replays differently per host today. The
framework's own seeded generator already exists and is already pinned identical on all three
runtimes; what never happened is the call-site migration — `Studio_Seeded_Randomness_Directive`
explicitly produced the audit and left the swap to this directive.

Verified on `origin/main` 2026-12-06 (`git grep "math\.random("` plus `math.randomseed` and
`or math.random` sweeps — real call-site counts from this doc's own audit):

- **145 draw sites in 28 live files, plus 5 reseed sites.** `games/`: 125 sites in 22 files
  across 11 games —
  `slimeworld` 36 (`codex.lua` 19, `logic.lua` 11, `territory.lua` 4, `favors.lua` 1,
  `breeding.lua` 1), `slither_rogue` 23 (`logic.lua` 8, `state.lua` 7, `utils.lua` 6,
  `physics.lua` 2), `dissonance` 20 draws + 5 `math.randomseed` reseeds (`logic/run_state.lua`
  12 draws + 4 reseeds, `logic/rooms.lua` 7, `logic/enemies.lua` 1 draw + 1 reseed),
  `horse_racing` 15 (`logic.lua`), `mutant_battle_ball` 11 (`logic.lua`), `shoal` 6
  (`utils.lua` 2 calls, `entities.lua` 1 call, `logic.lua` 3 `st.prng or math.random`
  fallbacks), `brewfield` 5 (`logic.lua`), `scrapcrawl` 3 (`logic.lua`), `wire_rust` 3
  (`logic.lua`), `slime_coin` 2 (`logic.lua`), `choke_point` 1 (`logic.lua`).
  `engine/`: 17 sites in 4 files — `systems/genetics.lua` 9, `primitives/resolution.lua` 5,
  `primitives/action.lua` 2, `primitives/entity.lua` 1.
  `hosts/miyoo/screens/`: 3 sites in 2 files — `chimera_wilds.lua` 2, `chimera_scrapyard.lua` 1.
- **Already clean:** `games/chimera_scrapyard` and `games/chimera_wilds` — zero `math.random` in
  game files (they ride `engine/systems/combat.lua`'s seeded `lcg_*`). They are the two games the
  Miyoo host ships (`hosts/miyoo/package/App/RFDStudio/config.json`, `hosts/miyoo/screens/`).
- **The load-path gap:** `Framework.rng` reaches no PRODUCTION game session today.
  `hosts/core/src/contract.rs`
  embeds only `framework/json.lua` + `framework/save.lua` (and only for games with a `save/` dir);
  `studio/loader.py::load_engine_source` loads primitives + declared `engine_systems` only;
  `ts/src/engine/loader.ts::buildEngineSource` does the same for the web bundle. And `SEED` is set
  only by `contract.rs` and `tests/test_miyoo_scrapyard_screen.py` — `studio/executor.py` and
  `ts/src/engine/executor.ts` run `math.randomseed(seed)` but never set the `SEED` global.
  A fourth path already loads `rng.lua`: `studio/framework_runtime.py`'s `FRAMEWORK_ORDER`
  (`["json", "rng", "events", "scene", "focus", "save", "view", "harness"]`), and
  `studio/contract.py` composes `framework_sources()` + `game_sources()` into ONE Lua state for
  `run_harness` — `studio/dev.py` reaches the same composition through `check_game` (and again in
  `lua_syntax_errors`), and `tests/_framework_helpers.py` runs test bodies against the same
  `framework_sources()` state. So `Framework.rng` is already defined in contract/dev harness runs
  today; `SEED` is unset on that path, so a migrated file's `Framework.rng.new(SEED)` would fall
  back to `rng.lua`'s own normalization (`tonumber(seed) or 1` → seed 1) — still deterministic,
  same on every backend. Nothing in step 1 needs to change for this path; the audit names it so a
  builder isn't confused when `Framework.rng` is already present in harness runs.
- **Frozen copies that must NOT be migrated:** `games/slimeworld/logic_original.lua` (36 sites —
  the byte-identical pre-split backup pinned by `tests/test_slimeworld_file_split.py`),
  `tests/fixtures/slither_rogue/*.lua` (23 sites), `tests/fixtures/horse_racing/logic.lua` (15
  sites) — all recorded test inputs.
- **Adjacent, deliberately left:** `games/shoal/state.lua`'s `make_prng` — a private copy of the
  same LCG family `rng.lua` documents; already deterministic per file, not `math.random`, and any
  convergence is a separate decision with its own re-pinning. `combat.lua`'s `lcg_*` likewise
  stays, as does the chimera_scrapyard screen's private crowd LCG (`s.luck`).
- `math.randomseed(seed)` at session start stays exactly as is on every host — it still pins the
  stream for anything not yet migrated, and removing it is not part of this work.

## 2. Scope

In: the five loader/host touch-ups that put `Framework.rng` + `SEED` into every session; the 145
`math.random` draw sites + 5 `math.randomseed` reseed sites in the 28 live files named above; the
recorded goldens that legitimately shift (regenerated once, in this PR, with a written diff
report); `docs/ENGINE_SYSTEMS.md` (one line). Out: `tests/fixtures/**`,
`games/slimeworld/logic_original.lua`'s deletion (see the split-test rule — its content is
regenerated), `shoal/state.lua`'s `make_prng`, `combat.lua`'s `lcg_*`, any TS-native code, any
behavior change that is not the RNG-source swap, any game deletion.

### The swap patterns

**A. Shared-stream (default).** Each migrated file gets the idempotent guard near its top:

```lua
RFD_RNG = RFD_RNG or Framework.rng.new(SEED)
```

The first file loaded creates ONE session-wide stream and every later file shares it — mirroring
today's single shared `math.random` stream (all sources concatenate into one chunk on every host,
and screens run in the same Lua state). Then map each call site:

- `math.random()` → `Framework.rng.next(RFD_RNG)` (float in [0,1); weighted picks like
  `math.random() * total_weight` keep their shape, only the source changes)
- `math.random(hi)` → `Framework.rng.int(RFD_RNG, 1, hi)`
- `math.random(lo, hi)` → `Framework.rng.int(RFD_RNG, lo, hi)` (includes the scrapyard screen's
  `math.random(1, 1000000000)`)
- `list[math.random(1, #list)]` pick → `Framework.rng.pick(RFD_RNG, list)`
- Fisher-Yates loops of shape `j = math.random(i)` → `Framework.rng.shuffle(RFD_RNG, list)` where
  the loop is a verbatim shuffle; otherwise swap the `int` draw and keep the loop
- `st.prng or math.random` (shoal, 3 sites — called as `prng()`, a no-arg float) →
  `st.prng or function() return Framework.rng.next(RFD_RNG) end`

**B. Reseed-then-draw (dissonance).** Sites shaped `math.randomseed(s)` then `math.random(...)`
inside one function — `run_state.lua:320` (`generate_branching_map`), `:682`, `:692`, `:695`
(node-visit offers), `enemies.lua:65` — do NOT draw on the shared stream: they become a dedicated
local state `local _r = Framework.rng.new(s)` with that block's draws on `_r`, and the
`math.randomseed` line deleted. This preserves the deterministic-per-derived-seed semantics and
removes the global reseed side effect entirely.

`Framework.rng` is float-native: `int` returns `lo + math.floor(next * (hi - lo + 1))`, so very
wide ranges are distribution-approximate but identical on every runtime — deterministic is the
contract, and the pinned floats prove it. Seed normalization (`math.floor(n) % 2^31`, non-numeric
→ 1) is rng.lua's own.

## 3. The work

Phase order is required — Miyoo lane first per the approved scope, then the shared engine layer,
then the web games; goldens regenerate once at the end.

1. **Host wiring (no behavior change by itself — rng.lua only defines `Framework.rng`; nothing
   draws yet).**
   - `hosts/core/src/contract.rs`: add `engine.join("framework/rng.lua")` to `sources` BEFORE the
     `PRIMITIVES` loop so rules and screens (same Lua state) both see `Framework.rng`.
   - `studio/loader.py`: prepend `framework/rng.lua` to `load_engine_source`'s `parts` (before
     `PRIMITIVE_LOAD_ORDER`); tests composing `ENGINE_SOURCE` through it pick it up automatically.
   - `ts/src/engine/loader.ts`: prepend `getEngineLua('framework', 'rng.lua')` in
     `buildEngineSource` before `PRIMITIVE_ORDER`.
   - `ts/src/engine/executor.ts` `seedRandom`: `math.randomseed(${seed}); SEED = ${seed}` — mirror
     contract.rs (skip if already landed via the runtime-hardening directive).
   - `studio/executor.py` constructor: `math.randomseed({seed}); SEED = {seed}` — same mirror.
   - Note: a test that executes a migrated game file WITHOUT `load_engine_source`/`buildEngineSource`
     (bare `Executor(logic)` / `LuaExecutor(logic)`) has no `Framework` — the audit finds them;
     fix by passing engine source, never by re-adding `math.random`.
2. **Miyoo lane.** `hosts/miyoo/screens/chimera_wilds.lua` (2 sites: the `shuffled` Fisher-Yates →
   `Framework.rng.shuffle`; `s.roll = math.random(20)` → `Framework.rng.int(RFD_RNG, 1, 20)`) and
   `hosts/miyoo/screens/chimera_scrapyard.lua` (1 site: `new_seed`'s `math.random(1, 1000000000)` →
   `Framework.rng.int(RFD_RNG, 1, 1000000000)`). Re-confirm `games/chimera_wilds` and
   `games/chimera_scrapyard` have zero `math.random` and say so.
3. **Shared engine layer** (loaded into every session — do it before the game files so each game's
   verification sees its final stream): `engine/primitives/action.lua` (2), `entity.lua` (1),
   `resolution.lua` (5), `engine/systems/genetics.lua` (9 — consumed by `horse_racing` via
   `engine_systems`; slimeworld's `systems:` entry named `genetics` is its own manifest section,
   `engine_systems: []` — verify, don't assume).
4. **Web games** (all run on fengari through `ts/src/engine/loader.ts`), one commit per game,
   ordered: `dissonance` (3 files — pattern B applies), `slimeworld` (5 live files —
   `logic_original.lua` untouched), `slither_rogue` (4 files), `horse_racing` (1 file),
   `mutant_battle_ball`, `shoal` (3 files — fallback pattern), `brewfield`, `scrapcrawl`,
   `wire_rust`, `slime_coin`, `choke_point`. After each game, run that game's own tests only (per
   the narrow-testing rule).
5. **The slimeworld split-test golden.** `test_slimeworld_file_split.py`'s
   `test_concatenated_output_byte_identical_to_original` cannot survive the swap — it exists to
   prove the file split was byte-safe, which is settled history. Regenerate
   `games/slimeworld/logic_original.lua` by concatenating the MIGRATED split files in the test's
   `LUA_FILES_ORDER`, commit that in this PR, and say plainly in the diff report that the frozen
   backup now holds post-swap content (it is the anchor for future concat checks, not a
   preservation artifact — the pre-swap content lives in git history).
6. **Golden regeneration, last commit, with a written diff report.** Every recorded output that
   captures RNG draws shifts — regenerate through each suite's OWN mechanism, never hand-edit:
   - `UPDATE_GOLDEN=1 cargo test -p miyoo` → `hosts/miyoo/tests/golden/` (chimera_wilds),
     `hosts/miyoo/tests/golden_scrapyard/` (chimera_scrapyard) — name every changed step/frame.
   - `hosts/miyoo/tests/saved_runs/seed-{7,151}/chimera_scrapyard/{run,record}.save` — regenerate
     via the mechanism `hosts/miyoo/tests/` uses to record them (read `scrapyard.rs`/`headless.rs`
     for how), name what changed.
   - `games/slimeworld/logic_original.lua` — step 5 above.
   - `tests/test_slimeworld_mediation_resolution.py`, `tests/test_miyoo_scrapyard_screen.py`,
     `tests/test_miyoo_scrapyard_story.py` — run and report which assertions embed recorded
     values; regenerate only through the test's own update mechanism if one exists, else report
     the failure diff for review.
   - Verify (don't assume) whether `tests/fixtures/chimera_scrapyard_pinned.json`,
     `chimera_scrapyard_ladder_baseline.json` and `ts/tests/test_chimera_scrapyard_determinism.ts`
     shift: chimera rules are `math.random`-free, but primitives migrated in step 3 share every
     session — if scrapyard rule code reaches a migrated primitive, the pins legitimately move and
     get regenerated through the record mechanism with the diff named.
   - Audit pass: grep `tests/` and `ts/tests/` for recorded-value assertions over the migrated
     games (`test_shoal*`, `test_slimeworld_*`, `test_dissonance_*`, `test_wire_rust`,
     `test_scrapcrawl`, `test_choke_point`, `test_brewfield`, `test_slime_coin_*`,
     `test_slither_rogue_run_loop`, `test_choke_point_waves`, `test_scrapcrawl_run_end`,
     `test_executor*`, `test_loader*`, `test_multi_return_*`) — report which moved and which were
     regenerated; `tests/fixtures/slither_rogue/` and `tests/fixtures/horse_racing/` stay frozen
     and their consumers must stay green unchanged.
   - `tests/test_framework_core.py::test_rng_pinned_floats` must pass UNCHANGED — it pins the
     algorithm itself.
7. **`docs/ENGINE_SYSTEMS.md`:** one line naming `engine/framework/rng.lua` as the seeded stream
   all Lua rule and screen code draws from (canonical: `Framework.rng`, session stream `RFD_RNG`
   seeded from `SEED`, derived-seed blocks use a local `Framework.rng.new(s)`), cross-referencing
   `scriptRng.ts`/`seededRandom.ts` without copying their text.

## 4. What NOT to do

- No behavior change beyond the RNG-source swap per file: no refactors, no renaming, no reordering
  draws, no "while I'm here" fixes. A site that cannot swap cleanly stays on `math.random` and is
  listed in the report.
- Never delete a game, a game file, or `games/slimeworld/logic_original.lua` (step 5 regenerates
  its content, it is never removed).
- Do not touch `tests/fixtures/**`, `engine/systems/combat.lua`, `engine/framework/rng.lua`'s
  algorithm, `ts/src/engine/shared/seededRandom.ts`, `games/shoal/state.lua`'s `make_prng`, or the
  chimera_scrapyard screen's `s.luck` crowd LCG.
- Goldens regenerate ONLY through each suite's own mechanism (`UPDATE_GOLDEN=1`, record scripts,
  the concat in step 5) and ONLY with a written diff report in the commit/PR — never silently,
  never hand-edited to match.
- No Miyoo device claims: anything about hardware behavior stays "expected"/"emulated" — the
  golden runs are PC headless runs; no device proof exists here.
- Do not touch the private-terms guard (`ts/tests/test_kit_private_terms.ts` — never decode its
  patterns into any file, comment, test name, or report), `archive/`, `docs/children.json`, or
  `tests/fixtures/demo_lists_snapshot.json`.
- No new dependencies; no deploys; no commits to main; no pushing.

## 5. Verification

- `uv run pytest tests/test_framework_core.py tests/test_framework_contract.py` — the rng pins and
  contract suite stay green (real tail).
- After each phase: the phase's own tests (`uv run pytest tests/test_<game>.py`, miyoo:
  `cargo test -p miyoo` if the Rust toolchain is present — else the Python mirrors
  `uv run pytest tests/test_miyoo_scrapyard_screen.py tests/test_miyoo_scrapyard_story.py`;
  note which actually ran).
- `uv run pytest` full suite before marking Review; `cd ts && npx vitest run` and
  `cd ts && npx tsc --noEmit` for the web surface (real tails).
- A final `git grep math\.random` over `games/`, `engine/`, `hosts/` must show hits ONLY in:
  `games/slimeworld/logic_original.lua`, `tests/fixtures/`, `games/shoal/state.lua`'s `make_prng`
  (if it references `math.random` at all — verify), `combat.lua`, host seeding preludes,
  comments/docs, and anything explicitly reported as unswappable. Paste the count summary.

## 6. Rules for this run

- This run is NON-INTERACTIVE. A tool call that needs a confirmation is rejected and the run ends
  mid-task.
- ONE simple command per tool call. No `;`, `&&`, `||`, `|` chains and no redirects, with the
  single exception of the sanctioned verification line forms `cd ts && npx vitest run
  <bare-filename> [<bare-filename> ...]` and `cd ts && npx tsc --noEmit`. Use Read, Glob and Grep,
  not `ls`/`cat`. Git commands run in the worktree as the working directory; never use `git -C`.
- Do not install, download or fetch anything. Do not read outside this worktree. If a path is
  missing or a quoted line differs from the file, STOP and write why in the Status row.
- Do not run `git merge origin/main`. Never commit to main, never push, never deploy. Work stays
  on your `directive/<slug>` branch; commit there. Only Robert merges.
- Do not create scratch or debug files in the repo; use `.devin-scratch/` if you need one.
  Deleting files is not permitted.
- No absolute paths inside this repo in any file you write; use repo-relative paths. Files already
  CRLF keep CRLF; new files use CRLF to match.
- Do not search, glob, or hunt beyond what this directive names. If something expected is missing,
  write it in the Status row.
- When every Completion criteria box is checked and the verification tails are in the log line,
  set the Status row to **Review**. Never set it to Done. If you stop partway, set it to Blocked
  and write why.

## Sandbox needs

- Exec(uv run pytest tests/test_framework_core.py tests/test_framework_contract.py)
- Exec(uv run pytest)
- Exec(cd ts && npx vitest run)
- Exec(cd ts && npx tsc --noEmit)
- Exec(cargo test -p miyoo) — if the Rust toolchain is present; else the Python mirrors above

## Forbidden Actions

- Committing to or pushing main; pushing at all; deploying; installing or fetching anything;
  reading outside the worktree; touching protected repos; editing `archive/`,
  `docs/children.json`, `tests/fixtures/demo_lists_snapshot.json`, or `ts/tests/test_kit_private_terms.ts`'s
  decoded patterns.
- Any behavior change beyond the RNG-source swap per file.
- Deleting any game or game file, including `logic_original.lua`.
- Regenerating any golden, pin, fixture or save without a written diff report in the same PR.
- Claiming Miyoo hardware support — "expected"/"emulated" only without recorded proof on the
  reference device.

## Required from User

none.

## Completion criteria

- [ ] `framework/rng.lua` is in all three session load paths and `SEED` is set in
  `ts/src/engine/executor.ts` and `studio/executor.py` (or verified already set).
- [ ] All 145 draw sites + 5 reseed sites swapped (or exceptions reported with reasons); the final
  grep shows only the sanctioned remaining hits.
- [ ] Miyoo screens migrated first; chimera games re-confirmed `math.random`-free.
- [ ] Every shifted golden/pin/save regenerated via its own mechanism with a named diff report;
  `logic_original.lua` regenerated per step 5, never deleted.
- [ ] `test_rng_pinned_floats` passes unchanged; fixture consumers (`test_executor`,
  `test_slither_rogue*`) stay green untouched.
- [ ] Full `uv run pytest`, `npx vitest run`, `tsc --noEmit` tails pasted; `docs/ENGINE_SYSTEMS.md`
  line added.
- [ ] Status row set to Review with a one-line log entry.

## Report

Findings first: per-phase site counts swapped, exceptions, which goldens/pins/saves moved and the
diff summary. Evidence second: real test tails and the final `math.random` grep count. Recommended
action: review, merge.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | directive/lua-shared-rng-migration |
| Base branch | main |

**Status log**
- 2026-12-06 · devin-subagent · none → Queued
<!-- queue:end -->
