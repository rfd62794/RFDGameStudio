# Scrapyard demo 4: content from data, extended parts library and build budget (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M3.

**Depends on:** `Scrapyard_Demo_3_Miyoo_Tutorial_Directive.md` merged (both change `systems.yaml`).
**Base branch:** `main` after it, also holding
`docs/directives/Chimera_Scrapyard_Zones_And_Path_Directive.md` (merged from the
branch docs/directive-chimera-scrapyard-zones). If either is missing, STOP and write why.

**Read first:** `AGENTS.md`, that zones directive (sections "Parts catalogue and the Miyoo demo" and
"Build budget and art gate"; follow them, they are not repeated here),
`docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md` (sections 7 and 11),
`games/chimera_scrapyard/`, `tests/test_chimera_scrapyard.py`,
`ts/tests/test_chimera_scrapyard_determinism.ts`,
`ts/src/engine/paperDoll/chimeraBrands.ts` (brand identities; read only).

## 1. Why this exists

`logic.lua` holds hand-copied tables of 12 parts, 13 moves and 4 skills, kept equal to `data.yaml` by
tests. That does not scale to the approved library (a full body per brand, themed sets, a scrap pool).
There is one right arm and one right leg today, so a build budget cannot force real choices.

## 2. Scope

1. `scripts/scrapyard_content.py` <!-- new: scripts/scrapyard_content.py --> and the generated,
   committed `games/chimera_scrapyard/content.lua` <!-- new: games/chimera_scrapyard/content.lua -->
2. `games/chimera_scrapyard/data.yaml`, `logic.lua`, `systems.yaml`
3. `tests/test_chimera_scrapyard.py`,
   `tests/test_chimera_scrapyard_parts.py` <!-- new: tests/test_chimera_scrapyard_parts.py -->
4. `ts/tests/test_chimera_scrapyard_determinism.ts` (load `content.lua` before `logic.lua`)

## 3. The work

1. **Generator.** Writes `content.lua`, one global `SCRAPYARD_CONTENT`, from the top-level content
   sections of `data.yaml`, with sorted keys and stable output; sections added later are emitted with
   no generator change. `--check` exits 1 when the committed file differs. `lua_files` becomes
   `[content.lua, tutorial.lua, logic.lua]`. `logic.lua` reads the global; its mirrored tables go.
2. **Pools.** Every part has `pool`: `scrap` for the 12 existing parts (ids, names and stats
   unchanged), or a brand id. Default `generate_foe` draws only from the 12 starter ids.
3. **Wave 1 brands:** Icevault, Trueflame, Quicksilver, six parts each, ids `<brand>_<slot>`, each
   with `name`, stats, `description` and one move (arms may have two) with an id unique across all
   parts, using only existing kinds and effect names. Stats follow the brand identity.
4. **Scrap ranges.** Each scrap part declares stat ranges around its present values (proposal: plus
   or minus 10 percent). Nothing rolls them yet.
5. **Themed sets:** bonuses at 2, 4 and 6 parts of a brand, as data, applied when a creature is
   prepared. State each bonus in plain words in the data.
6. **Budget:** one cost formula in data with per-part overrides; caps Easy 120, Normal 100, Hard 85
   (approved starting values). `new_run(seed, opts)` takes optional `{difficulty, build}`;
   `build_cost(parts)`; `check_build(parts, difficulty)` returns `{ok, cost, cap, reason, bonuses}`;
   `new_run` raises an
   error for an invalid or over-budget build (screens call `check_build` first); `equip` refuses
   with reason `over budget`. With no difficulty there is no cap and results equal
   today's.

## 4. What NOT to do

No zones, variants or map. No screen, host or art change. No change to
`tests/fixtures/chimera_scrapyard_pinned.json`, to Chimera Wilds, to `engine/` or to the tutorial
script. No new battle rule or effect.

## 5. Verification

```
uv run python scripts/scrapyard_content.py --check
uv run pytest -q tests/test_chimera_scrapyard.py tests/test_chimera_scrapyard_parts.py tests/test_chimera_scrapyard_tutorial.py tests/test_miyoo_scrapyard_screen.py
uv run pytest -q -m "not e2e and not slow"
cd ts && npx vitest run tests/test_chimera_scrapyard_determinism.ts
```

Expected: all pass, 0 failed, nothing skipped. Tests: drift check can fail; 30 parts, at least 4 in
every slot; unique move ids; pinned fights unchanged; starter build costs 85 or
less; each full brand body costs at most 120 and more than 100; refusals leave state unchanged; set
bonuses at 2, 4 and 6; a seeded search over affordable builds finds none above the difficulty's
greedy win-rate ceiling (proposal: Easy 90, Normal 80, Hard 70 percent; mark slow tests `slow` and
run them once with `uv run pytest -q -m slow tests/test_chimera_scrapyard_parts.py`).

Existing tests that compare the old mirrored tables or require exactly Chimera Wilds' part count are
rewritten to assert the same facts for the scrap pool and the generated file. List each in the report.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Portable Lua for 5.3 and 5.4; no `math.random`. No new dependency; scratch only in
  `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test to get a pass. Merging waits for 0 failed.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Generator, drift check and generated file
- [ ] 30 parts, three themed sets, budget and refusals tested
- [ ] Pinned fights and tutorial replay unchanged
- [ ] Native and fengari tests pass

## Report

Pull request body: test tails, the part table with cost and brand, win rates per difficulty, tuned
numbers and why, tests rewritten.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 09:59 · agentflow-tick · none → Queued — suggested by heartbeat: Build-only, fully specified; assign to devin; requires Demo 3 and zones directive merged first.
<!-- queue:end -->
