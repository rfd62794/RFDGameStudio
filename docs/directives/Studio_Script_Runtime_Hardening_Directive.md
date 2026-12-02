# Directive: Script runtime hardening — safe library list, text-only loads, step and memory budgets

**Assignee:** devin. **Size:** L. **Status:** Draft.
**Base branch:** `directive/scrapyard-pocket-play` — the only branch that carries `hosts/`
(`hosts/core`, `hosts/miyoo`, `hosts/pc`); `ts/src/engine/executor.ts` is byte-identical to
`origin/main`'s, so the web half is not forked work. If pocket-play has merged into
`integration/scrapyard-demo` by dispatch time, base that instead — it will then carry `hosts/`.
**Sequencing:** queues after the Scrapyard chain (`integration/scrapyard-demo` and the
`directive/scrapyard-pocket-play` line) and after narrow-testing slice 1
(`Affected_Tests_Own_Base_And_Fixture_Map_Directive`).

ADR-030 (`docs/adr/ADR-030-script-level-formats-layer-rules.md`, merged `f596ce67`) decides that
scripts are deterministic, have no file, network or clock access, use seeded randomness, and run
under step and memory budgets so a runaway script is stopped and logged.
`docs/research/studio-language-standards-2026-11-30.md` recommendation 1 is the measured gap this
closes. This is runtime/host plumbing (ADR-025): the sandbox lives in the hosts and the executor,
never in `engine/` rules, which stay data.

## Why this exists

- `hosts/core/src/contract.rs:84` does `let lua = Lua::new()`. In the vendored mlua 0.12.3 source
  (`Cargo.toml`: `mlua = "=0.12.3"`, features `lua54`, `vendored`), `Lua::new()` is
  `new_with(StdLib::ALL_SAFE, …)` and `ALL_SAFE` still contains `IO`, `OS` and `PACKAGE`
  (`src/stdlib.rs`: `ALL_SAFE = (1 << 30) - 1`). So today's Lua state can read and write files,
  read the clock and spawn processes through `os`, and load C modules through `package`.
- `dofile` and `loadfile` are base-library C functions that read files without the `io` library —
  removing `io`/`os`/`package` alone does not close file access; they must be removed explicitly.
- `ts/src/engine/executor.ts` calls `lualib.luaL_openlibs(this.L)`, which opens every standard
  library (base, package, coroutine, table, io, os, string, math, utf8, debug, fengari).
- No step or memory limit exists on either surface (research §2).
- `studio/contract.py`'s `FORBIDDEN` patterns already ban these calls at source level for
  contract-checked games; this directive enforces the same boundary at runtime for every script
  the studio runs, including games the contract suite does not check.

## Scope

In: `hosts/core/src/contract.rs`, new `hosts/core/src/sandbox.rs`, `hosts/core` test files,
`ts/src/engine/executor.ts`, `ts/src/fengari-web.d.ts`, one new small module under `ts/src/engine/`
if the executor grows unwieldy, new `ts/tests/test_lua_sandbox.ts`, new
`engine/sandbox_prelude.lua`, new `tests/test_sandbox_prelude.py`, a short docs note. Out:
everything else — no `games/` or `engine/` rule changes, no `math.random` work (that is the
seeded-randomness directive), no `studio/` runner changes (`studio/executor.py` on lupa and
`studio/fengari_run.js` are dev-side runners and stay permissive), no Cargo.toml/mlua or npm
dependency changes, no fengari→wasmoon swap (research recommendation 6 is a separate later trial),
no deploys.

## The work

0. **Evidence sweep first — report before coding.** On the base branch, search every shipped Lua
   surface (`engine/`, `games/`, `examples/`, `studio/game_templates/`, `hosts/*/screens/`) for
   `io.`, `os.` (all functions, not only the clock), `package.`, `dofile`, `loadfile`,
   `loadstring`, `require`, `string.dump`, `collectgarbage`, `debug.`, and `load(`. Paste the
   findings in the report. Expected, verified 2026-11-30 on `origin/integration/scrapyard-demo`:
   the only real `os.*` uses are the clock calls older games make — `os.time`/`os.date`/`os.clock` in
   `games/shoal/state.lua` (lines 4, 48, 108) and `games/shoal/logic.lua` (lines 765, 769) and
   `os.time` for id strings across `games/slimeworld/{breeding,codex,favors,logic,logic_original,territory}.lua`;
   `math.random` is widespread and stays (the host seeds it; migrating it is the next directive);
   zero hits for `io.`, `package.`, `dofile`, `loadfile`, `loadstring`, `require`, `load(`,
   `string.dump`, `collectgarbage`, `debug.`. (Naive `os\.` greps also hit `pos.y`/`pos.x` fields
   and `studio.dev` — substring false positives, not library calls.) **If the sweep finds any
   file/clock/process call the list above does not name, STOP and report it** — a game that needs
   real `os`/`io` breaks under the sandbox and that is a scope decision, not a bug to patch around.
1. **Shared prelude `engine/sandbox_prelude.lua` (new).** One Lua chunk, loaded by text by both
   hosts immediately after state creation and before any rules, screens or framework files. It is
   host plumbing, not a framework module: do NOT add it to `FRAMEWORK_ORDER` in
   `studio/framework_runtime.py`. Contents, in order:
   - `dofile = nil; loadfile = nil; loadstring = nil` (covers 5.3 and 5.4 base libs).
   - Text-only `load`: keep the original as an upvalue and re-export a wrapper that forces mode
   `"t"` — `local _load = load; load = function(ld, source, mode, env) return _load(ld, source, "t", env) end`.
     This rejects precompiled bytecode chunks (`load(binary)` fails with "attempt to load a binary
     chunk") on both Lua 5.4 and fengari's 5.3.
   - The deterministic `os` stand-in (semantics specced below, written once here so both runtimes
     run the identical text): `os` becomes a plain table with `time`, `clock`, `date`, `difftime` only.
     - One logical clock seeded from the run: `local sec = 0`, `local frac = 0`,
       `local base = 1700000000 + (tonumber(SEED) or 0) % 100000`.
     - `os.time()` returns `base + sec` then `sec = sec + 1` (unique, deterministic ids — slimeworld
       builds ids as `"slime_" .. os.time() .. "_" .. math.random(1000)`); `os.time(t)` returns `t`.
     - `os.clock()` advances `frac` by `0.001` per call and returns it (logical elapsed, not CPU).
     - `os.date("!*t")` and `os.date("!*t", t)` return the UTC civil-date table for the logical
       time via a days→civil conversion (the standard civil-from-days algorithm); `os.date()` with
       no args uses the current logical second. Any other format string calls `error()` naming the
       unsupported format — loud failure, never a silently wrong date. Verified: `"!*t"` is the
       only `os.date` call shape in the tree.
     - Everything else (`getenv`, `exit`, `remove`, `rename`, `tmpname`, `execute`, …) stays absent.
   - `SEED` is set by the hosts' existing seed prelude before this file runs; if it is ever absent,
     `tonumber(SEED) or 0` keeps the shim deterministic.
2. **Native/PC/handheld — `hosts/core`.** New `hosts/core/src/sandbox.rs` (small module, one
   responsibility) plus `contract.rs` wiring:
   - Replace `Lua::new()` with `Lua::new_with(StdLib::COROUTINE | StdLib::TABLE | StdLib::STRING |
     StdLib::UTF8 | StdLib::MATH, LuaOptions::default())?` — base (`_G`) is implicit in mlua; verify
     `pairs`/`print`/`collectgarbage` still exist. `DEBUG` cannot load through safe `new_with`
     anyway; `IO`/`OS`/`PACKAGE` are simply not requested.
   - After construction, exec `engine/sandbox_prelude.lua` via `include_str!` (path
     `../../../engine/sandbox_prelude.lua` from `hosts/core/src/`) as a text chunk.
   - Set `lua.set_memory_limit(...)` — start at 32 MiB; measure `lua.used_memory()` peak while
     loading and playing `chimera_scrapyard` and `chimera_wilds` in the existing host tests, keep
     the cap at roughly 4× the observed peak clamped to [16 MiB, 64 MiB], and record the measured
     peak and chosen cap in the report.
   - Instruction budget: `lua.set_global_hook(HookTriggers::new().every_nth_instruction(65_536), cb)`
     where `cb` adds 65_536 to a shared `Arc<AtomicUsize>` counter and returns
     `Err(mlua::Error::external(...))` naming the budget and `debug.current_line()`/`source()` once
     the counter passes `INSTRUCTION_BUDGET` (start at 4_000_000 per Rust→Lua call — roughly two
     orders of magnitude above a heavy rules call; verify against the demo's slowest call and
     record the measurement). Return `Ok(VmState::Continue)` while under budget. The `Debug` API is
     `current_line()`/`source()`/`event()` (mlua 0.12.3 `src/debug.rs`). Reset the counter
     at every Rust→Lua boundary: enumerate them (`contract.rs`'s chunk `exec`/`eval`, the screen
     `new.call`, and every `.call(`/`.exec(`/`.eval(` the crate makes on the session — grep
     `hosts/core/src/`) and reset before each. A coroutine would need the global hook, which
     `set_global_hook` already is; no `coroutine.*` use exists in shipped Lua (sweep confirms).
   - `.set_mode(ChunkMode::Text)` on every production `lua.load(...)` site in `contract.rs` (rules
     chunk, save-framework files, screen chunk). Leave test-only `.load` calls alone unless they
     share the path.
   - The `math.randomseed(seed); SEED = seed` prelude stays exactly as is.
3. **Web — `ts/src/engine/executor.ts` (+ `fengari-web.d.ts`, maybe a new `ts/src/engine/` module).**
   - Replace `lualib.luaL_openlibs(this.L)` with selective loads matching the native list: base
     (`_G` via `luaopen_base`), `coroutine`, `table`, `string`, `utf8`, `math` — using
     `lauxlib.luaL_requiref` + `lua.lua_pop` exactly as fengari's own `linit.js` does for
     `luaL_openlibs`. Library names come from `ts/node_modules/fengari/src/lualib.js`
     (`LUA_COLIBNAME` etc.); extend `fengari-web.d.ts` for every function used. Do not load
     `io`, `os`, `package`, `debug`, `fengari`, or `js` interop.
   - Exec the same `engine/sandbox_prelude.lua` — single source of truth: `import` it with Vite's
     `?raw` suffix (add a `declare module '*.lua?raw'` if `tsc` demands it) or, if `?raw` fails in
     this setup, document why and fall back to `node:fs` only where a fs read is legal — never a
     second hand-copied text.
   - Extend `seedRandom` to also set the `SEED` global (`math.randomseed(n); SEED = n`) so the web
     state matches the native one.
   - Budgets on fengari: `lua.lua_sethook(this.L, hookFn, lua.LUA_MASKCOUNT, 65_536)` where `hookFn`
     is a plain JS function `(L, ar)` (fengari calls hooks directly — see `ldebug.js` `luaD_hook`).
     It adds 65_536 to a counter reset in `call()` before `lua_pcall` and in the constructor before
     the initial `luaL_dostring`; past `INSTRUCTION_BUDGET` it pushes a message naming the budget and
     `ar.currentline`/`ar.event` and raises a Lua error via `lua_pushstring` + `lua.lua_error` (a JS
     throw also converts, but the Lua-error path is cleaner). Memory: register one C function
     `__sandbox_mem_bytes` with `lua_pushcfunction` that returns `collectgarbage("count") * 1024`;
     the hook polls it every 64th firing and errors past the same 32 MiB cap. `lua_sethook`,
     `LUA_MASKCOUNT`, `lua_pushcfunction`, `lua_error`, `lua_setglobal` are all exported by
     fengari's `lua.js` — declare what you use in `fengari-web.d.ts`.
   - Update the fengari mock in `ts/tests/test_executor.ts` for every new `lua.*`/`lauxlib.*`
     function the executor calls (same precedent as the `lua_checkstack` line).
4. **Tests.**
   - Rust (`hosts/core/src/`, follow the existing `*_tests.rs` pattern): a session for
     `chimera_scrapyard` asserts `io == nil`, `package == nil`, `dofile == nil`, `loadfile == nil`,
     `type(os.time) == "function"`, two sessions with the same seed produce identical `os.time()`
     sequences, `os.date("!*t")` returns a table with `year`/`month`/`day`, a binary `load` is
     rejected, a `while true do end` call fails with the budget error naming a line, and a large
     allocation fails with the memory error.
   - TS (`ts/tests/test_lua_sandbox.ts`): the same assertions through `LuaExecutor` — nil globals,
     deterministic `os` across two executors with one seed, `os.date("!*t")` shape, binary `load`
     rejected, runaway loop → `LuaError` mentioning the budget, big allocation → `LuaError`.
   - `tests/test_sandbox_prelude.py` (new, small): asserts `engine/sandbox_prelude.lua` exists,
     compiles as a Lua chunk under `run_lua`, and that `hosts/core/src/sandbox.rs` and the TS
     executor both reference the same file (guards against a drifted second copy).
   - Docs: a short section where engine docs live (`docs/GAME_FRAMEWORK.md` or `docs/ENGINE_SYSTEMS.md`)
     stating the sandbox contract — available: base, coroutine, table, string, utf8, math, the `os`
     shim; gone: `io`, `os` real functions, `package`, `dofile`, `loadfile`, `loadstring`, `require`,
     `debug`; budgets and where they are set.

## What NOT to do

- No changes to any `games/` or `engine/` rule file; no `math.random` migration (next directive);
  no `combat.lua`/`rng.lua` work.
- Do not add `sandbox_prelude.lua` to `FRAMEWORK_ORDER` or otherwise change what
  `studio/framework_runtime.py` loads for contract tests — dev runners stay permissive on purpose.
- No dependency or version changes: mlua stays `=0.12.3`, no fengari/wasmoon/lupa changes.
- Do not weaken, skip or delete existing tests; `cargo test`, `cargo clippy -D warnings`, the full
  `npx vitest run` and `npx tsc --noEmit` must stay green — every Lua game's bridge tests exercise
  the hardened executor, including shoal and slimeworld's `os.*` calls through the shim.
- No deploys, no protected repos, no commits outside the directive branch.

## Verification and reporting

- Paste the item-0 sweep output (the real grep results on the base branch).
- `cd hosts/core && cargo test` and `cd hosts/core && cargo clippy --all-targets -- -D warnings` —
  real tails; the new sandbox tests prove each boundary.
- `cd ts && npx vitest run` (full suite — proves no Lua game regressed, shoal/slimeworld included)
  and `cd ts && npx tsc --noEmit`.
- `uv run pytest tests/test_sandbox_prelude.py`.
- Report: files changed, the chosen budgets with the measured peaks behind them, sweep findings,
  and anything that had to deviate from this spec.

## Sandbox needs

- Exec(cd hosts/core && cargo test)
- Exec(cd hosts/core && cargo clippy --all-targets -- -D warnings)
- Exec(cd ts && npx vitest run)
- Exec(cd ts && npx tsc --noEmit)
- Exec(uv run pytest tests/test_sandbox_prelude.py)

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
- 2026-11-30 13:32 · devin-overseer (delegated) · Draft → Queued — Queued per Robert #828057 (research recs owner-approved) + #828729 queue order. Script runtime hardening: safe lib list, text-only loads, step/memory budgets (mlua hosts + fengari). Base directive/scrapyard-pocket-play. APPROVAL HELD until scrapyard chain + narrow slice 1 + ADR-031/032 steps clear.; under delegate.envelope
<!-- queue:end -->
