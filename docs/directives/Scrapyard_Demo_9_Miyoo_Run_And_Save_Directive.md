# Scrapyard demo 9: map, stops, run end and saving on the Miyoo, the full demo (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M4.

**Depends on:** directives `Scrapyard_Demo_7` and `Scrapyard_Demo_8` merged, PR 302 (framework, for
`engine/framework/json.lua` and `save.lua`) merged, and no other builder in `hosts/miyoo`.
**Base branch:** `main` after them. If any named file is missing, STOP and write why.

**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md`
(sections 8, 10, 11, 14), `games/chimera_scrapyard/run.lua`, `engine/framework/json.lua`,
`save.lua`, `hosts/miyoo/screens/chimera_scrapyard.lua`, `hosts/core/src/` (shared runtime; device-only code stays in `hosts/miyoo/src/`: device.rs, keys.rs, main.rs; PC window in `hosts/pc/`),
`hosts/miyoo/scripts/build.ps1`.

## 1. Why this exists

The run exists in rules; the device cannot show a map or keep anything between launches. The host has
no save support, and the zones directive requires the run saved after every node and unlocks kept
between runs.

## 2. Scope

1. `hosts/miyoo/screens/chimera_scrapyard.lua`
2. `hosts/core/src/` (shared runtime; device-only code stays in `hosts/miyoo/src/`: device.rs, keys.rs, main.rs; PC window in `hosts/pc/`) (map drawing, save file, loading the two framework libraries)
3. `hosts/miyoo/scripts/build.ps1` (copy `engine/framework/*.lua`)
4. `tests/test_miyoo_scrapyard_screen.py`, host tests, scenarios and goldens,
   `hosts/miyoo/README.md`

## 3. The work

1. **Map screen:** choose a map; nodes and links drawn from the rules' data; current node marked;
   each next branch with type and risk (word and colour). One new map hint on the first visit, added
   to the screen as a hint text; the shared script is not changed.
2. **Stops:** repair (choose the part to spend and the slot, show health before and after) and cache
   (up to three parts, compare, take or leave).
3. **Run end:** result, parts unlocked, choose the one part to keep.
4. **Save:** the host loads the two framework libraries before the screen when present, and passes any
   saved text to `screen.new(data, ui, saved)`. A view field `save = text` is written to
   `save/slot1.txt` in the app folder by writing a temporary file and renaming it. The screen packs
   `run_snapshot`, the profile and "tutorial done" with `Framework.save`. A damaged or newer save is
   reported on screen, left untouched on disk, and play starts fresh without overwriting it.
5. **Title:** Continue (when a save has a run), Play, Tutorial.
6. **Demo entry** (only if design open question 2 has been answered yes at dispatch): starts the
   tutorial and a `short` run with an empty profile and never reads or writes the save.
7. Packaging never creates, includes or deletes `save/` content. Document that copying a new build
   must keep it.

## 4. What NOT to do

No change to `games/`, `engine/`, `ts/` or sprites. No rule in screen or host. No network access. No
new crate. Chimera Wilds behaviour and goldens unchanged.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard_run.py
uv run pytest -q -m "not e2e and not slow"
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard
```

Expected: all pass, 0 failed. Tests: a headless run from title to run end on each map; quit after each
node and relaunch resumes at the same place with the same state; truncated, edited and newer-version
saves are refused and preserved; map layout tests for all three maps stay on screen without overlap;
the tutorial still completes; press count for a whole scripted `long` run reported.

The full command needs the TypeScript node_modules folder under `ts/`. Without it, collection fails
in `tests/test_game_metadata.py` with `registry export failed` (seen November 29, 2026); if that
happens, STOP and report. Do not install anything.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
  If the Docker image is missing, STOP and report.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Merging waits for 0 failed. Claim no device.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] A whole run plays headless on each map
- [ ] Save, resume and damaged-save cases pass
- [ ] Packaging leaves `save/` alone
- [ ] Changed frames listed for the visual check

## Report

Pull request body: test tails, frame list, press count, save size. Controller afterwards: visual
check, device capture, and a timed run played by a person.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 19:14 · agentflow-tick · none → Queued — suggested by heartbeat: Hold approval: Demo 7 and 8 not landed; refresh map and save sections against the rules queue first.
<!-- queue:end -->
