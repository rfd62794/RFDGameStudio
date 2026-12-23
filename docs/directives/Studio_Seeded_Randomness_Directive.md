# Directive: One seeded RNG for Lua and TypeScript rule code, plus ordered iteration

> **Superseded** by RNG Option 2 (approved by Robert Floyd Dugger on Dec 12, 2026, 6:42 PM ET: "I approve RNG Option 2: migrate the Studio's Lua RNG to match TypeScript, with parity tests as the merge gate."). `engine/framework/rng.lua` is now mulberry32, bit-identical to `ts/src/engine/shared/seededRandom.ts`, with the parity gate in `tests/test_rng_parity.py` (PR #415). This directive's plan to grow one generator from Scrapyard's is no longer the direction.

**Assignee:** devin. **Size:** M. **Status:** Draft.
**Base branch:** `integration/scrapyard-demo` — the current-form
`ts/tests/test_chimera_scrapyard_determinism.ts` (reads `content.lua` + `logic.lua`, skips `basic`
moves), `engine/systems/tutorial.lua`, the full `games/chimera_scrapyard/` and the pinned fixtures
exist only there; every other file this touches (`engine/framework/rng.lua`,
`engine/systems/combat.lua`, `ts/src/engine/shared/seededRandom.ts`, `ts/src/engine/executor.ts`,
`tests/_framework_helpers.py`) is identical on `origin/main`, so nothing forks. If the Scrapyard
chain has merged to `main` by dispatch time, base `main` instead — same files, same work.
**Sequencing:** queues after the Scrapyard chain (`integration/scrapyard-demo` and the
`directive/scrapyard-pocket-play` line) and after narrow-testing slice 1
(`Affected_Tests_Own_Base_And_Fixture_Map_Directive`).

ADR-030 decides scripts use seeded randomness and stay deterministic.
`docs/research/studio-language-standards-2026-11-30.md` recommendation 2 is the gap this closes:
"One random source and ordered iteration in rule code, grown from Scrapyard's generator; older
games move when converted." The determinism test is the model: `ts/tests/test_chimera_scrapyard_determinism.ts`
replays the Lua rules through the fengari `LuaExecutor` and holds them to values pinned from the
native runtimes in `tests/fixtures/chimera_scrapyard_pinned.json`.

## Why this exists

The randomness inventory on `origin/integration/scrapyard-demo` (verified 2026-11-30):

- **TS canonical:** `mulberry32`/`hashStringToSeed` in `ts/src/engine/shared/seededRandom.ts`,
  guarded by `ts/tests/test_seeded_random_single_copy.ts` (roadmap M7.2: one canonical
  implementation). It is the right generator for TS-native sims and stays untouched.
- **Lua framework:** `engine/framework/rng.lua` (`Framework.rng`: `new`/`next`/`int`/`chance`/
  `pick`/`shuffle`, float-safe split-multiply LCG, state is a plain `{s = n}` table that survives
  saves) is already pinned identical across the `lua53`, `lua54` and `fengari` contract backends
  by `tests/test_framework_core.py::test_rng_pinned_floats` — but no game or TS code consumes it.
- **Scrapyard's own:** `engine/systems/combat.lua` `lcg_mulmod`/`lcg_next`/`lcg_mix`/`resolve_hit`
  (glibc-style `x * 1103515245 + 12345 mod 2^31`), pinned by
  `tests/fixtures/chimera_scrapyard_pinned.json` and the vitest determinism test — a stateless
  seeded-roll helper, already identical on native and fengari.
- **Legacy private copies:** `games/shoal/state.lua` `make_prng` (same LCG family) and widespread
  `math.random` in `engine/primitives/*`, `engine/systems/*` and `games/*/logic.lua`. The hosts
  already `math.randomseed(seed)` at session start, but `math.random`'s sequence differs between
  Lua 5.3 (fengari), Lua 5.4 (mlua/lupa) and LuaJIT-family runtimes — that is the real determinism
  gap.
- **Iteration order:** `pairs()` order is unspecified and differs across Lua versions/implementations
  (and is hash-seed dependent on 5.4). `engine/framework/` uses `pairs()` in ~30 sites; where the
  order reaches an output array (`scene.lua` scene-id collection, `view.lua` slot ids, intent
  lists), two runtimes can legitimately disagree today.

## Scope

In: new `ts/src/engine/shared/scriptRng.ts`, `ts/src/engine/shared/index.ts`,
new `ts/tests/test_script_rng_parity.ts`, new `tests/test_shared_rng_parity.py`,
new `tests/fixtures/shared_rng_pinned.json`, new `engine/framework/ordered.lua`,
`studio/framework_runtime.py` (`FRAMEWORK_ORDER` only), order-sensitive `pairs()` migration inside
`engine/framework/*.lua`, `docs/ENGINE_SYSTEMS.md`. Out: everything else — no `games/` changes, no
`engine/systems/` or `engine/primitives/` changes, no `math.random` call-site migration, no
`combat.lua`/`rng.lua` algorithm changes, no `studio/` runner changes beyond the one
`FRAMEWORK_ORDER` line, no dependency changes. Older games (shoal, slimeworld, brewfield,
dissonance, …) migrate only when they are converted — explicitly out of scope now; the audit list
this run produces is their migration map.

Two boundaries the audit must respect (verified 2026-11-30):

- `hosts/core/src/contract.rs` embeds only `engine/framework/json.lua` + `save.lua` into four-file
  game sessions — `rng.lua`/`ordered.lua` are NOT loaded there, and `hosts/` does not exist on this
  base anyway (it lives on the `directive/scrapyard-pocket-play` line). Wiring the new framework
  modules into session load is host work that follows the script-runtime-hardening directive — do
  not attempt it here. `json.lua` already sorts keys for `encode` and `save.lua` has no `pairs()`
  sites, so neither needs `Framework.ordered`; if the audit finds an order-sensitive site in them,
  list it rather than adding a dependency the session load cannot satisfy.
- `studio/executor.py` (lupa) and `studio/fengari_run.js` load game sources without the framework
  for regular games; `Framework.rng`/`ordered` reach rule code through `framework_runtime.py`
  (contract suite) today. Same boundary, same answer.

## The work

1. **Inventory first — report before coding.** (a) Every randomness source in rule-adjacent code:
   `math.random` counts per file under `engine/` and `games/`, the `Framework.rng` users (none
   today), the `combat.lua` lcg users, `make_prng` users. (b) Every `pairs()` site under
   `engine/` and `games/chimera_scrapyard/`, each classified `order-sensitive` (iteration order can
   reach an output array, a selection, a save or an error message) or `insensitive` (copy, count,
   membership, already-sorted downstream such as `Framework.json.encode`). Paste both lists in the
   report.
2. **`ts/src/engine/shared/scriptRng.ts` (new).** The TypeScript twin of `engine/framework/rng.lua`,
   bit-for-bit. State is a plain `{ s: number }` object (save-safe, exactly like the Lua `{s = n}`);
   expose the same surface as `Framework.rng` — `new(seed)`, `next(r)`, `int(r, lo, hi)`,
   `chance(r, p)`, `pick(r, list)`, `shuffle(r, list)` (as an exported `scriptRng` object or
   equivalently named functions; `shuffle` mutates and returns the list like Lua; `pick` on an
   empty list returns `null`, the `nil` equivalent). `pick` draws `int(r, 1, list.length)` and
   returns `list[draw - 1]`, matching Lua's 1-based index. The recurrence, verbatim:
   `s = (((s * 16842) % 2147483648) * 65536 + s * 19173 + 12345) % 2147483648`, `next` returns
   `s / 2147483648`. Mind the details: parenthesize exactly (JS `%`/`*` precedence differs from the
   Lua line's grouping); every intermediate stays below 2^53 so IEEE-754 doubles make TS and Lua
   identical; seed normalization must reproduce Lua's floored `%` for negative and non-integer
   seeds (`Math.floor(seed) % 2147483648`, then `+ 2147483648` if negative; non-finite → 1, the
   `tonumber(seed) or 1` equivalent). `int` is `lo + Math.floor(next(r) * (hi - lo + 1))`.
   Header comment: this is the Lua-parity RNG —
   the twin of `engine/framework/rng.lua` — and deliberately NOT `mulberry32`, which stays the
   canonical generator for TS-native sims (cross-reference `seededRandom.ts` and
   `test_seeded_random_single_copy.ts`). Add `export * from './scriptRng';` to
   `ts/src/engine/shared/index.ts`.
   Why not port `mulberry32` into Lua instead: it needs 32-bit wraparound multiply and XOR/shift
   bitwise ops; fengari's integers are 32-bit while Lua 5.3/5.4's are 64-bit, so a portable port
   degenerates into a float-domain bitwise emulator — slow and error-prone. The framework LCG is
   already float-native and pinned on three runtimes; porting it to TS is ~40 lines and exact.
3. **`engine/framework/ordered.lua` (new) + `FRAMEWORK_ORDER`.** The ordered-iteration guarantee:
   `Framework.ordered.keys(t)` returns an array of the table's keys in a total order — numbers
   ascending first, then strings byte-wise, then anything else by `tostring()` — and
   `Framework.ordered.pairs(t)` returns an iterator for
   `for k, v in Framework.ordered.pairs(t)`. The order is explicit comparison, never `pairs()`
   order, so it is identical on lua53, lua54 and fengari. Insert `"ordered"` into
   `FRAMEWORK_ORDER` in `studio/framework_runtime.py` right after `"rng"`
   (`["json", "rng", "ordered", "events", …]`); `dev.py`'s directory glob picks the file up on its
   own.
4. **Migrate the order-sensitive `pairs()` sites in `engine/framework/*.lua`** to
   `Framework.ordered.*`. Classification from item 1 drives this; expected candidates include the
   scene-id and intent collection in `scene.lua` and the slot-id collection in `view.lua` — verify,
   don't assume. Leave insensitive sites alone (a copy loop does not need sorting). If a migration
   changes a contract-suite output, the sorted order is the correct new behavior: re-run the suite,
   and if a recorded fixture disagrees regenerate it through the suite's own mechanism and say so —
   never hand-edit a fixture to match.
5. **`combat.lua` stays as is.** Its `lcg_*`/`resolve_hit` are stateless seeded rolls pinned by
   `chimera_scrapyard_pinned.json`; migrating them is a Scrapyard conversion decision with
   re-pinning, not this directive. `make_prng`, `math.random` and the private TS copies likewise
   wait for their games' conversion. Document this boundary in the report and in
   `docs/ENGINE_SYSTEMS.md`.
6. **The parity fixture and tests — the determinism test is the model.**
   - Generate `tests/fixtures/shared_rng_pinned.json` FROM the Lua side (authoritative): for seeds
     `[0, 1, 42, 2147483647, 2147483648, 4294967295, -1, -7.5, 0.5, 1000000000000]` record ~24
     `next()` floats each plus `int`/`chance`/`pick`/`shuffle` cases (a fixed list shuffled, an
     empty-list `pick`, `int` over a wide range). Use `studio.framework_runtime.run_lua` on backend
     `lua54` (a `uv run python` one-liner or a scratch pytest is fine); the file's first key notes
     how it was generated and who consumes it.
   - `tests/test_shared_rng_parity.py` (new, `pytestmark = pytest.mark.shared`): for every backend
     in `BACKEND_PARAMS` (`lua53`, `lua54`, `fengari` — fengari skips cleanly when node is absent,
     matching `available_backends()`), replay the fixture's expressions through `lua_json`/
     `run_lua` and assert equality (`pytest.approx`, `abs=1e-12`, same as
     `test_rng_pinned_floats`).
   - `ts/tests/test_script_rng_parity.ts` (new): `readFileSync` the same fixture (resolve like
     `test_chimera_scrapyard_determinism.ts` does), drive `scriptRng` through every recorded case,
     assert with `toBeCloseTo(…, 12)` for floats and `toEqual` for ints/bools/lists.
7. **`docs/ENGINE_SYSTEMS.md`.** Add the `scriptRng.ts` row to the systems table (entry point,
   consumers `none yet`, test `ts/tests/test_script_rng_parity.ts`, seeded `yes`) and amend the
   "one allowed seeded generator" paragraph honestly: `mulberry32` stays canonical for TS-native
   sims; `scriptRng.ts` is the deliberate second generator — the TypeScript twin of
   `engine/framework/rng.lua` for script-layer parity — and `test_script_rng_parity.ts` +
   `test_shared_rng_parity.py` hold the two implementations to one sequence. Add a line naming
   `engine/framework/ordered.lua` as the ordered-iteration helper new rule code must use instead of
   bare `pairs()` where order can reach an output.

## What NOT to do

- No `games/` edits, no `engine/systems/` or `engine/primitives/` edits, no `math.random` removal —
  older games migrate only when converted; this run produces the audit, not the migration.
- No algorithm change to `engine/framework/rng.lua` (its pins stay valid) or to `mulberry32`.
- Do not touch `tests/fixtures/chimera_scrapyard_pinned.json` or
  `chimera_scrapyard_ladder_baseline.json`; if scrapyard outputs legitimately change, that is a
  finding to report, not a fixture to rewrite.
- No new dependencies (npm or cargo); no `studio/` runner changes beyond the one `FRAMEWORK_ORDER`
  line; no deploys, no protected repos, no commits outside the directive branch.

## Verification and reporting

- `uv run pytest tests/test_shared_rng_parity.py tests/test_framework_core.py tests/test_framework_contract.py` — real tails; the parity test must pass on all three backends (note in the report which backends actually ran).
- `uv run pytest tests/test_chimera_scrapyard.py tests/test_chimera_scrapyard_record.py` — the pinned-fixture consumers stay green. Do NOT run `tests/test_scrapyard_balance.py` (~23 minutes) or `-m chimera_scrapyard` — this change touches no game code path they exercise.
- `cd ts && npx vitest run test_script_rng_parity test_seeded_random_single_copy test_chimera_scrapyard_determinism` then the full `cd ts && npx vitest run`, and `cd ts && npx tsc --noEmit` — real tails.
- Report: the item-1 inventories (randomness sources, `pairs()` classifications), the fixture's
  seed list, files changed, which order-sensitive sites were migrated vs listed, and test counts.

## Sandbox needs

- Exec(uv run pytest tests/test_shared_rng_parity.py)
- Exec(uv run pytest tests/test_framework_core.py tests/test_framework_contract.py)
- Exec(uv run pytest -m chimera_scrapyard)
- Exec(uv run python)
- Exec(cd ts && npx vitest run)
- Exec(cd ts && npx tsc --noEmit)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | - |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-11-30 13:32 · devin-overseer (delegated) · none → Draft — under delegate.envelope
- 2026-11-30 13:33 · devin-overseer (delegated) · Draft → Queued — Queued per Robert #828057 + #828729 queue order. One seeded RNG shared Lua/TS + ordered iteration (research rec 2). Base integration/scrapyard-demo. APPROVAL HELD until scrapyard chain + narrow slice 1 + ADR-031/032 steps clear.; under delegate.envelope
<!-- queue:end -->
