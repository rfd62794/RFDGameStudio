# Miyoo Shoal: the existing Lua rules on the handheld, harness cartridge first (Size L)

**Draft.** Not queued, approved or dispatched. The owner approved queuing it on 2026-12-18; the controller queues it and the owner promotes it.

**Works in:** `hosts/miyoo/` (screen script, sprites, README, PERFORMANCE.md) and, for the first slice only, one line of `scripts/site/export_miyoo_harness.py` in the sibling repository RFD_IT_Services_Site (its own branch, its own pull request).

**Depends on:** `hosts/web/` (ADR-035) and `hosts/core/` merged on `main`; `docs/adr/ADR-025-shared-core-many-hosts.md`; `docs/adr/ADR-028-automated-device-proof-miyoo-supported.md`. If any named file is missing, STOP and write why.

**Base branch:** `main` at dispatch.

**Read first:** `AGENTS.md`, ADR-025 (clauses 5, 7, 8 and 11), ADR-028, ADR-035, ADR-010 and ADR-013 (section 2 below says why they do not apply), ADR-031 (pinned Lua 5.4), `games/shoal/logic.lua`, `steering.lua`, `entities.lua`, `state.lua`, `games/shoal/data.yaml`, `games/shoal/docs/state/investigation_lua_runtime_tick_perf_shared_logic.md`, `hosts/miyoo/README.md`, `hosts/miyoo/PERFORMANCE.md`, `hosts/miyoo/screens/chimera_scrapyard.lua` (the screen-script convention), `hosts/miyoo/sprites/README.md`, `ts/tools/miyoo-art/`, `hosts/web/scripts/serve.js`, `hosts/web/page/harness.js`, and `scripts/site/export_miyoo_harness.py` with `tests/test_export_miyoo_harness.py` in RFD_IT_Services_Site.

## 1. Why this exists

The owner's idea, in session on 2026-12-18, not filed anywhere before this directive: put Shoal on the Miyoo.

Shoal's rules are already Lua (`games/shoal/logic.lua`, `steering.lua`, `entities.lua`, `state.lua`, with `utils.lua`), on the four-file contract. The handheld host already runs Lua games (Chimera Wilds, Chimera Scrapyard). So the port is a screen, art and a measurement, not a rewrite.

Why the rule on a second native target allows it:

- ADR-025 clause 11 holds back any second native target until the first native host has run one existing Lua game on the Miyoo with proof. ADR-028 decision 3 records that guard as satisfied (Chimera Wilds on the Miyoo Mini Plus, 2026-11-28). The rest of clause 11 still stands: native work needs a device in hand, and the owner has one.
- ADR-025 clause 5 reads "The 12 existing Lua games are the first cartridges for native hosts." Shoal is one of them.
- ADR-025 clause 7: a platform or host is done when an existing game runs on it with no change to that game's files. That is this directive's own test (`git diff` over `games/` and `engine/` is empty).

## 2. What does not apply, and why

- **ADR-010 and ADR-013 (no TypeScript-to-Lua translation; Lua never chosen for claimed portability).** Both guard against re-expressing working logic in a second language, which loses pieces silently. Nothing is translated here. Shoal's Lua rules are the original for the Lua games, and the Miyoo runs them as they are. ADR-025 kept ADR-013 for everything except the one clause on Lua for a new game with a native target, and this is not a new game. The TypeScript Shoal in `ts/src/games/shoal/` (ADR-018) is a separate implementation and is not touched. If a step ever needs a rule written a second time, that is a stop, not a workaround.
- The boundary rule (ADR-025 clause 4) does apply: rules never import a host, a host never holds game rules. The screen script draws and holds cursors; it decides nothing.

## 3. Scope, in order

Each step ends in a commit and a status line. Step 1 ships on its own. Do not start step 2 until step 1 is committed.

1. **FIRST SLICE: the harness cartridge.** Shoal plays in the web harness, no device needed.
   - `hosts/miyoo/screens/shoal.lua`: a minimal, text-only screen that starts the rules (`init_game`), advances them with `tick` and shows what `get_state_summary()` gives (fish, sharks, algae, chunks, tick count) with the D-pad moving a cursor over the actions Pause, Faster, Slower, Restart. The harness lists a game only when `hosts/miyoo/screens/<game>.lua` exists (`serve.js`, `games()`), so without this file the exporter change alone ships nothing. This file is the base that steps 2 and 3 grow, not scratch.
   - `scripts/site/export_miyoo_harness.py` in RFD_IT_Services_Site: the single constant `GAME = "chimera_scrapyard"` becomes a list (`GAMES = ["chimera_scrapyard", "shoal"]`). The three places that use it follow (the existence check, the file walk, the manifest's `"game"` and `"games"`); the manifest's `"game"` stays `chimera_scrapyard`, the default. `tests/test_export_miyoo_harness.py` gets a case for two games. Check that the page's game selector (`harness.js`, `manifest.games`) shows both from the static manifest, and say what you found.
   - The exported file list stays inside the cartridge boundary (`publishable`: no markdown, nothing under `docs/`). Report the exported file count and size before and after.
   - Done when: a headless run of `shoal` in the web harness with a fixed seed and script gives the same frames as the PC host (the proof ADR-035 requires of a game), and the exported arcade copy lists both games.
2. **The benchmark: the ARM question, asked on a PC first.** Run the miyoo host on a PC with a scratch Shoal screen at **10, 30, 60 and 120 fish** (the game's default is 60 fish and 8 sharks, `data.yaml`; set the count by changing the data table the screen passes, never the file). Measure three numbers per count: **rules ms** (`tick_game`), **draw ms** (the host drawing the frame) and **frame ms** (the whole loop). Use the host's own bench and `run.log` (`PERFORMANCE.md`, "Measuring"), median of three runs of 600 frames. Add a section "Shoal, PC numbers" to `hosts/miyoo/PERFORMANCE.md` with the table, and say plainly that a PC run does not predict the device (the same page says it for the Chimera screens).
   - Numbers slot, FILLED 2026-12-18 (a probe ran outside the directive, on the controller's PC: the host built in 60s, driven by the host's own loader, 3 runs of 300 steps each after 60 warm-up, sharks at the data file's 8:60 ratio): 10 fish = rules 0.80ms avg (p95 1.11), draw 0.12ms, frame 0.92ms; 30 fish = rules 1.80 (2.35), draw 0.18, frame 1.98 (2.54); 60 fish = rules 3.33 (4.10), draw 0.25, frame 3.59 (4.37); 120 fish = rules 7.24 (8.74), draw 0.34, frame 7.58 (9.14). Rules are ~93% of the cost; the flock evolves during the run (10 grew to 15, 120 fell to 84); Lua init costs ~100-600ms once at load, not per frame. The PC holds 30fps at every size by a wide margin. Device extrapolation (NOT a measurement): the only measured PC-to-device ratio is ~12x for pixel work (Wilds: 0.85ms PC vs ~10ms device); the Lua interpreter on the Cortex-A7 is estimated 12-30x slower, giving rules of roughly 10-33ms at 10 fish, 22-84ms at 30, 40-145ms at 60, plus ~12ms draw/copy/pan - so 10-30 fish is plausible at 20-30fps and 60 fish at 30fps is unlikely. `tick_game` clamps dt at 0.1, so a 15Hz rules step is an available mitigation. The earlier fengari figures (43-92ms/tick) are a different runtime and not comparable. Only a device run (step 5) answers the ARM question.
   - Context, not a result: the earlier investigation measured 43 to 92 ms per tick for the rules in fengari under Node on the laptop, dominated by the nearby-creature loops in `update_creatures` (`investigation_lua_runtime_tick_perf_shared_logic.md`). That is a different runtime and a faster CPU. It says the work is real, not what the Miyoo will do.
   - The benchmark decides what step 3 may promise. Write the verdict in the report: the highest count that holds the frame budget on the PC, the budget the device screen is to be held to (a steady 60 frames a second is the stated goal in `PERFORMANCE.md`; Shoal is not required to reach it, but the report names what it does reach), and whether the rules or the drawing is the cost. If rules cost alone is over budget at 30 fish, STOP after this step and report; the later steps wait for the owner.
   - The scratch screen and any scratch drawing support live in `.devin-scratch/` or on a throwaway branch. Nothing from them merges except the numbers.
3. **The screen script: `hosts/miyoo/screens/shoal.lua`, grown from step 1.** A D-pad moves a cursor over the reef; fish and sharks are drawn from the part-based sprite pipeline (step 4's bake), scaled from the 1200 by 800 world to the screen; A and B cull or feed as the rules' `input.tool` allows (`cull`, `fish`, `shark`, `algae` in `handle_input`); MENU opens the pause menu as on the other screens.
   - Hand-written, as the existing convention is: `chimera_scrapyard.lua` is a presentation-only script in the host's folder, with the rules' interface listed at the top. This script follows it, including a header listing the interface it uses (`init_game`, `tick_game`, `build_render_state`'s fields `world`, `fish`, `sharks`, `algae`, `chunks`, `stats`, `events`). No tool generates it.
   - **Honest unknown, the host's drawing primitives.** The host's `View` (`hosts/core/src/contract.rs`) draws a figure, a menu, a prompt and a `crowd` of at most four half-size figures. It has no way to draw tens of small sprites at world positions. If step 2's numbers say the drawing is affordable, this step may add the one host field that is missing (a list of small sprites with positions, drawn from the sprite folder), as its own commit with its own tests, additive and optional, in `hosts/core/src/`. Chimera Wilds and Chimera Scrapyard goldens must stay byte-identical. If the field is not needed, or the owner would rather not touch the shared host, stop and ask. Do not put drawing or rules in the screen script to get around it.
   - Randomness: `data.yaml` has `spawn.seed: null`, which makes the rules fall back to `os.time()`. The screen passes the host's seed into the data table it hands `init_game`, so the same seed and buttons give the same frames, the property every other host proof depends on (ADR-035, "Drawing").
4. **The sprite bake: fish and shark.** Add Shoal's pictures to `ts/tools/miyoo-art/` the way the Chimera parts are done: shapes computed in code, one light from the top left, a heavy line round each form, no image model, no imported pictures (`sprites/README.md`, "How the art is drawn"). A fish and a shark each need a body, fins and tail in a few poses (the rules give an `angle` and `mature` per creature, so at least facing left and right, and a small and a grown size), a palette that takes the rules' lineage `color` (`lineage_color`), the algae nodule and the flesh chunk, and a water backdrop. Rebuild with `powershell -File hosts/miyoo/scripts/sprites.ps1`, then `-Check`.
   - Every new sprite is looked at before it goes to a device: run the contact sheet (`hosts/miyoo/scripts/contact_sheet.py`) and record approvals in `sprites/approved.json` only through the checker, never by hand. `build.ps1 -Package` stops at any file not approved. The controller does the visual check.
   - Order note: step 3's screen can be written and tested with the placeholder shapes the host already has; it is finished only once the bake lands and the golden frames are taken from the real art.
5. **The device run on the Miyoo Mini Plus, the owner's hands.** The same run Chimera Wilds and Chimera Scrapyard got, following ADR-028's evidence pattern: `powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game shoal`, copy the package to the device, run it, and keep the framebuffer capture and the run log. Record under `docs/state/miyoo-host/`: the model and firmware (MY354, stock firmware 202306282128 unless the owner says otherwise), the capture, `run.log` with `draw_us`, `present_us`, `copy_us` and the rules' time per tick, how input was produced, and the fish count the device held. The builder does not claim a device; the controller writes the result after the owner's run.

## 4. The gates

**Tests, the repo's conventions** (from the repo root, through `uv run`, never bare `python`; Python 3.12):

```
git diff --exit-code <base> -- games engine
uv run pytest -q -m shoal
uv run pytest -q -m "not e2e and not slow"
cargo test --offline --locked --manifest-path hosts/core/Cargo.toml
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game shoal
```

In RFD_IT_Services_Site: `uv run --extra dev pytest tests/test_export_miyoo_harness.py tests/test_deploy_games.py`.

Expected: all pass, 0 failed, no new skips. The diff over `games/` and `engine/` is empty. Per the standing rule, a push runs only the affected tests; the full suite runs before any merge. Tests to add: a headless run of the Shoal screen from start through a scripted press sequence with a fixed seed (same seed and buttons give the same frames, on the PC host and the web build); the screen's numbers match the rules' `get_state_summary()` after the same number of ticks; golden frames for the new screen, rewritten only on purpose and each frame looked at; layout tests that the cursor, the footer and the counts stay on screen and do not overlap at 10 and 120 fish.

**ADR-025 clause 11 conditions** (all three hold or the work stops):

1. The guard is satisfied: ADR-028 decision 3 (the first native host ran an existing Lua game on the Miyoo with proof). Cite it in the pull request.
2. A device is in hand: the owner's Mini Plus, step 5.
3. The game's files do not change: the empty diff above is the ADR-025 clause 7 test.

Also: the boundary rule holds (the screen has no rules, the rules import no host); "supported" is written only after step 5 has recorded proof, and until then the words are "expected" or "emulated" (ADR-025 status table). The web harness and the PC run are emulated, not the device.

**Honest unknowns carried, not hidden**

- **ARM performance.** Shoal's rules were the slow part in its own history (the O(n squared) nearby-creature loops). The Mini Plus CPU is far slower than the laptop. The PC benchmark (step 2) answers whether it is worth going on, and it runs before any device run; it still does not answer what the device does, which only step 5 can. Do not turn a PC number into a device claim.
- **The host has no draw-at-position primitive** for many small sprites (step 3). Resolved only by the benchmark's verdict and an owner decision, in that order.
- **The screen script is hand-written** by convention. It is therefore the one place a rule could creep in by habit; review it against the boundary rule.
- **A framebuffer capture is not the panel** and injected presses are not the buttons (ADR-028's stated limits). The proof is claimed no wider than that.
- **A probe of the rules may already be running.** Its numbers are used only if they arrive, labelled, in the slot named in step 2.

## 5. What NOT to do

- No change under `games/` or `engine/`. No Shoal rule written in the screen, the host or the exporter. No translation of anything to or from TypeScript.
- No change to the TypeScript Shoal, `ts/src/`, or other games' screens, sprites or goldens. Chimera Wilds and Chimera Scrapyard behaviour and frames stay byte-identical.
- Never edit a generated sprite by hand or update goldens only to make a difference pass. Do not hand-edit `approved.json`.
- No `--no-verify`, no force push, no merge, no deploy. The exporter change in RFD_IT_Services_Site is committed on its own branch; uploading to the arcade is the controller's, through the safe-deploy rules, after merge. No deploy config or key is opened.
- No new crate and no new third-party piece without ADR-026's permissive-licence record (`docs/assets/third-party.yaml`) and a named check of the studio first (ADR-037).
- No claim that Shoal is supported on the Miyoo before step 5's record exists.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. Docker and Node are needed for the sprite bake and the device build; if either is missing, STOP at that step and report. Do not install or download.
- Read nothing outside the worktree except the named sibling repository. Do not search for a missing file: STOP and write why.
- Commit on the directive branch only, one commit per step. Scratch only in `.devin-scratch/`.
- Public repository: no secrets, device addresses, private names or machine paths in any file.
- Do not weaken a test. Merging waits for 0 failed. Status row: Review only when the boxes below that the builder can reach are met; step 5 belongs to the controller and the owner.

## 7. Completion criteria

- [ ] Step 1: Shoal runs in the web harness with PC-identical frames; the exporter lists both games; its test passes
- [ ] Step 2: PERFORMANCE.md has the Shoal PC table at 10, 30, 60 and 120 fish, with rules, draw and frame ms and a written verdict
- [ ] Step 3: `hosts/miyoo/screens/shoal.lua` plays headless with a fixed seed; any host field added is additive with its own tests
- [ ] Step 4: fish, shark, algae, chunk and backdrop sprites baked; `-Check` clean; contact sheets ready for the visual check
- [ ] The diff over `games/` and `engine/` is empty; other games' goldens unchanged
- [ ] Step 5 (controller and owner): device capture, run log and record under `docs/state/miyoo-host/`

## Report

Findings first (the benchmark verdict, what drew and what did not), then evidence (real test and bench output tails, exported file count and size, the changed frame list), then a recommended action per step. Controller afterwards: visual check of the sprites, queue the device run for the owner, and write the ADR-028-style record once the capture exists.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | - |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-18 · claude-subagent · none → Draft — written for the controller to queue; the owner approved queuing it on 2026-12-18 ("Miyoo Shoal: the existing Lua rules, the screen script, the sprite bake, a benchmark + device run, with the harness cartridge as its first shippable slice").
- 2026-12-19 08:38 · robert-claude-laptop · Draft → Queued — Owner, typed in session 2026-12-19: has the Miyoo device and "fully approve the planning for a 2D Miyoo Port of Shoal". Queued by the controller as the directive's header says; not yet approved or dispatched.
<!-- queue:end -->
