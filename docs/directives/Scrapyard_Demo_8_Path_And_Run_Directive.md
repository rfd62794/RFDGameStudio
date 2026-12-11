# Scrapyard demo 8: maps, splitting path and the run (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M4.

**Depends on:** `Scrapyard_Demo_5_Zones_And_Variants_Directive.md` merged. **Base branch:** `main`
after it. If `games/chimera_scrapyard/zones.lua` is missing, STOP and write why.

**Read first:** `AGENTS.md`, `docs/directives/Chimera_Scrapyard_Zones_And_Path_Directive.md`
("Stage 3" and "Owner decisions": they apply and are not repeated here),
`docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md` (sections 7, 9, 11, 12),
`games/dissonance/logic/run_state.lua` (`generate_branching_map`, `evaluate_map_balance`,
`generate_balanced_map`, `select_branch`, `advance_node`), `rooms.lua`, `discovery.lua` (reference,
read only), `engine/systems/combat.lua` (`lcg_mix`).

## 1. Why this exists

Owner: "Eventually, we can make it a Roguelike with a set splitting path", "30 minute runs", and
later "Maps". Dissonance has the shape, but its generator uses `math.random`, which differs between
Lua 5.3, 5.4 and fengari, and its `lcg` wraps on 32-bit integers, so one map would differ between
hosts. At about 22 turns a fight (measured at `9ed7599d`), a run holds four or five fights.

## 2. Scope

1. `engine/systems/path_map.lua` <!-- new: engine/systems/path_map.lua -->
2. `games/chimera_scrapyard/run.lua` <!-- new: games/chimera_scrapyard/run.lua -->
3. `data.yaml`, regenerated `content.lua`, `systems.yaml` (add `path_map` to `engine_systems`,
   append `run.lua`), `logic.lua` only where the run needs it
4. `tests/test_path_map.py` <!-- new: tests/test_path_map.py -->,
   `tests/test_chimera_scrapyard_run.py` <!-- new: tests/test_chimera_scrapyard_run.py -->

## 3. The work

1. `path_map.lua`, game-neutral and pure: `path_map_build(template, seed)` gives nodes with layer,
   lane, type and links (same or neighbouring lane; one start; one end; every node reachable and able
   to reach the end), using `lcg_mix`; `path_map_branches(map, node_id)`.
2. Data: templates `short` (5 layers) and `long` (7 layers) naming the node types each layer allows,
   with a rest stop in the layer before the boss; maps First Shift (`short`), Night Shift (`long`),
   Foreman's Floor (`long`, harder), each a template, a fixed seed and its zones; node types `fight`,
   `repair`, `cache`, `boss`; the boss variant `foreman` with a full brand body.
3. Run interface (refusals as `{state, events}` with `invalid`):
   - `start_run(state, map_id)`; `list_branches(state)` rows `{id, type, zone_id, risk}`, risk from
     the stepped assessment of directive 5; `choose_node(state, node_id)`; no going back
   - fight nodes keep damage and destroyed parts; a lost fight ends the run
   - inside a run, `repair` (directive 5) is allowed only at a repair node; outside a run it is
     unchanged
   - `list_cache(state)` up to three parts, `take_cache(state, index)`; `leave_node(state)`
   - `end_run(state, kept_part_id)` returns the profile: unlocked parts (starter, defeated foes'
     parts, parts found), and one kept part, which keeps its damage and counts against the budget
   - `new_run(seed, {profile = ...})` offers unlocked parts and the kept part
   - `run_snapshot(state)` gives plain data with a version; `run_restore(data)` returns
     `{state, events}` and refuses an unknown version
4. Dissonance is not changed or loaded.

## 4. What NOT to do

No screen, host, TypeScript or art change. No file access in rules. No change to the pinned fixtures,
the tutorial script or other engine modules. No element or residue combat.

## 5. Verification

```
uv run python scripts/scrapyard_content.py --check
uv run pytest -q tests/test_path_map.py tests/test_chimera_scrapyard_run.py tests/test_chimera_scrapyard_zones.py tests/test_chimera_scrapyard_tutorial.py
uv run pytest -q -m "not e2e and not slow"
cd ts && npx vitest run tests/test_chimera_scrapyard_determinism.ts
```

Expected: all pass, 0 failed, nothing skipped. Tests: each map's layout is pinned and equal on
`lupa.lua53`, `lupa.lua54` and the default runtime; reachability for 500 seeds per template; damage
carries; repair cannot be free or paid with the fitted part; one kept part only; snapshot then restore
then play equals playing straight through; over 200 seeded runs with a simple strategy on each `long`
map, completed runs average at most 120 player turns (30 minutes at an assumed 15 s a turn) and 4 or
5 fights, and the Normal completion rate is between 25 and 60 percent (proposal). Mark slow tests
`slow` and run them once. If the turn budget cannot be met by data tuning, STOP and report figures;
do not change battle rules.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Portable Lua; no `math.random`. No new dependency; scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Merging waits for 0 failed.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Shared path module tested on three runtimes
- [ ] Three pinned maps; whole runs won and lost in tests
- [ ] Carry-over, repair, unlocks and snapshot tested
- [ ] Turn and fight budget met and reported

## Report

Pull request body: test tails, a drawing of each map in text, run length and completion figures,
repair value chosen, what could later move Dissonance onto the shared module.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 19:15 · agentflow-tick · none → Queued — suggested by heartbeat: Hold approval: demo 8 is slice rq-9 of Scrapyard_Rules_Queue_Directive; reconcile maps, saves and base first.
<!-- queue:end -->
