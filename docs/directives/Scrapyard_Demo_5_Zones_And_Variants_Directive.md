# Scrapyard demo 5: zone types, zones, enemy variants and shown risk (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M3.

**Depends on:** `Scrapyard_Demo_4_Content_And_Parts_Directive.md` merged. **Base branch:** `main`
after it. If `scripts/scrapyard_content.py` is missing, STOP and write why.

**Read first:** `AGENTS.md`, `docs/directives/Chimera_Scrapyard_Zones_And_Path_Directive.md`
("Stage 2": its work, labels and done criteria apply in full and are not repeated here),
`docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md` (sections 5.2, 7, 11),
`games/chimera_scrapyard/`, `games/dissonance/logic/enemies.lua` (tiered pools; read only).

## 1. Why this exists

Owner: "You need to be able to select an Area/Zone, with the Risk Level displayed, based on your
Current Chimera Mech", and later "Zone Types & Templates, Enemie Variants". Measured on November 29,
2026 at `9ed7599d`: 200 greedy fights take about 3.5 s on a laptop with lupa, so three zones would
take about 10 s against a budget of under 1 s, and the handheld is slower.

## 2. Scope

1. `games/chimera_scrapyard/zones.lua` <!-- new: games/chimera_scrapyard/zones.lua -->
2. `games/chimera_scrapyard/data.yaml`, regenerated `content.lua`, `systems.yaml` (append
   `zones.lua`), and `logic.lua` only where the interface below needs it
3. `tests/test_chimera_scrapyard_zones.py` <!-- new: tests/test_chimera_scrapyard_zones.py -->

## 3. The work

1. Data: `zone_types` (`salvage_yard`, `brand_territory`, `stronghold`); zones Rust Yard
   (`salvage_yard`, mixes in Quicksilver, meant to read Low for the starter), Cold Storage
   (`brand_territory`, Icevault, Moderate), Slag Row (`stronghold`, Trueflame, High); `variants`:
   `rusted`, `standard`, `plated`, `overclocked`, each a set of modifiers to part health, accuracy,
   endurance, power or core. Zones list their allowed variants and weights. Variants use no skills.
2. Foes: `generate_foe(state, zone_id)` draws parts and a variant from the zone, seeded through
   `lcg_mix`; scrap parts roll stats inside their declared ranges. Without `zone_id` it returns
   today's result.
3. Interface, refusals shaped as the rest of the game (`{state, events}` with an `invalid` event):
   - `list_zones(state)` returns `{id, name, type, description, theme}` rows
   - `assess_zone(state, zone_id)` returns `{zone_id, win_percent, label, reason, fights}`
   - `assess_begin(state, zone_id)` and `assess_step(job, count)`: the same result computed a few
     fights at a time, for screens; `job.done` and `job.result`
   - `enter_zone(state, zone_id)` starts a fight with the player's parts as damaged as they are; the
     core starts full and a destroyed chest starts exposed (proposal; report if it plays badly)
   - `repair(state, spent_part_id, slot)`, between fights only: consumes one bagged part and restores
     health to a fitted part; never free, and a fitted part cannot pay for itself. Propose the amount,
     and whether a destroyed part can be repaired, from balance tests
4. A salvaged part keeps its rolled stats and variant changes to its health.
5. Speed: measure first. Make simulation cheap (for example no full copy per turn inside the
   assessment) while a test proves it gives the same winners as `take_turn` for the same seeds. If
   three zones of 200 fights still take 1 s or more, STOP and report the figure and the fight count
   that would fit. Do not change the count yourself.

## 4. What NOT to do

No map, run or saving. No screen, host, TypeScript or art change. No change to the pinned
fixtures, the tutorial script, `engine/` or Dissonance. Default `begin_fight` still repairs.

## 5. Verification

```
uv run python scripts/scrapyard_content.py --check
uv run pytest -q tests/test_chimera_scrapyard.py tests/test_chimera_scrapyard_parts.py tests/test_chimera_scrapyard_zones.py tests/test_chimera_scrapyard_tutorial.py
uv run pytest -q -m "not e2e and not slow"
cd ts && npx vitest run tests/test_chimera_scrapyard_determinism.ts
```

Expected: all pass, 0 failed, nothing skipped. Beyond the stage 2 criteria, tests cover: same foe and
assessment on `lupa.lua53`, `lupa.lua54` and the default runtime; stepped and one-call assessment are
equal; assessment changes neither state nor seed sequence; every variant and brand can appear; rolled
stats stay in range; repair spends exactly one part and refuses every other case.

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

- [ ] Three zones, three types, four variants in data
- [ ] Interface tested, including every refusal
- [ ] Risk labels order the three zones correctly for the starter build
- [ ] Time budget met and reported, or the run stopped with figures

## Report

Pull request body: test tails, assessment times before and after, win rate per zone and difficulty,
variant frequencies, numbers tuned.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | claude |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 14:14 · agentflow-tick · none → Queued — suggested by heartbeat: Reconcile only: demo 5 appears already built; verify merge state and criteria, do not dispatch a rebuild.
<!-- queue:end -->
