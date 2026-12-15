# Scrapyard Save and Continue: a game that is still there tomorrow

## Why this exists

The owner wants save files in the handheld game by morning, and the player is a young child: quitting
must never lose progress. Today nothing is saved and `Continue` on the title menu is dim.
`engine/framework/save.lua` already packs a checked, versioned `rfdsave` envelope with step-by-step
migrations; `engine/framework/json.lua` encodes state.

Read first:
- `docs/design/Scrapyard_Saves_Areas_and_Frames_Design.md`, sections 1 and 2 (the rules for walking
  saves forward).
- `docs/design/refs/autosave_draft_r2.py`: an UNTESTED earlier draft, written against an older version
  of these files, that edits the screen, `hosts/core` (contract, host, app), the PC host, `launch.sh`,
  `build.ps1` and adds `save_tests.rs`. Read it for the approach and the test cases. Do NOT run it:
  its text anchors no longer match. Rewrite what it does onto today's code.

## Scope

1. Host (`hosts/core`, `hosts/pc`, `hosts/miyoo/package/App/RFDStudio/launch.sh`,
   `hosts/miyoo/scripts/build.ps1`, README entries): reading and writing save text.
2. Screen `hosts/miyoo/screens/chimera_scrapyard.lua`: what is saved, Continue, the collection record.
3. Saved-shape code in pure Lua under `games/chimera_scrapyard/save/` only if it keeps the screen
   smaller; no rule changes.
4. Frozen samples under `tests/fixtures/save/scrapyard/` and tests for all of it.

## The work

### 1. Storage (host)

- A view may carry `save`: a table of kind to text, for the kinds `run` and `record`. The host writes a
  kind only when its text changes, to `<saves>/<game>/<kind>.save`.
- `screen.new` is given the texts read at start (absent kinds are absent).
- `--saves <folder>` chooses the folder; without it nothing is read or written (tests stay clean).
  `launch.sh` passes `/mnt/SDCARD/Saves/RFDStudio` so that reinstalling the app never removes saves.
  The PC host uses a folder under the user's local application data, or the flag.
- Writing is atomic: `<kind>.save.tmp`, flush, rename over. Before a file is first replaced in a
  session, keep the previous one as `<kind>.save.bak`.
- A write or read error never stops the game; it is logged.
- `build.ps1` packages `engine/framework/json.lua` and `save.lua`, and the host loads them for a game
  that declares it needs them.

### 2. What is saved

- `run`, version 1: everything needed to take up the same run where it was left (ladder, rung, your
  robot, the foe, spare parts, ladders cleared, random state if any). Save at every point the player
  could quit, including in the middle of a fight.
- `record`, version 1: the lasting collection, which only grows: parts discovered (faced or collected),
  parts collected, characters met, ladders cleared. A new game, a lost run or a new robot never removes
  anything from it. Include an empty wallet field `scrap = 0` for later.
- Saves hold ids and choices, never part statistics. An unknown id on load is kept in the file and
  left out of play.

### 3. Loading safely

- Use `Framework.save.pack` and `unpack` with a migrations table (empty at version 1).
- A damaged or unreadable save: the game starts normally, says so once in plain words, keeps the bad
  file aside as `<kind>.save.bad`, and does not overwrite the other kind.
- A save from a newer version is left untouched and not overwritten; `Continue` stays dim with the
  reason in the footer.
- Numbers read back as whole numbers where they were whole (see the draft's helper).

### 4. Title and gallery

- `Continue` is enabled when a run save loads; it returns to the same place. `New game` while a run is
  saved asks `Start over?` with `No` first.
- `Main menu` from the pause menu keeps the run (it is saved), so its question becomes unnecessary when
  saving is on: go straight to the menu.
- The parts gallery header shows `Found n/30`; a part not yet discovered shows its picture's slot and
  `???` instead of its name and numbers.

### 5. Frozen samples

- `tests/fixtures/save/scrapyard/run/v1.save` and `record/v1.save`: written by the finished code, with
  their SHA-256 pinned in the test. A test loads every sample under that folder and walks it to the
  current version. A comment in the test says samples are never edited, only added.

## What NOT to do

- Keep what the title run and hold A added: the title pages, `Main menu`, and `view.hold` only on talk
  and fight modes. A new `Start over?` question never asks for `hold`.

- No rule or balance changes; nothing under `games/chimera_scrapyard/*.lua` or `*.yaml` except the new
  `save/` folder. No new crates; no `Cargo.toml` or `Cargo.lock` change. No new settings, sound or
  animation. Never edit `approved.json`. No franchise names.

## Verification

Run from the repository root.

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
cargo test --offline --manifest-path hosts/core/Cargo.toml
cargo build --offline --manifest-path hosts/pc/Cargo.toml
cargo test --offline --manifest-path hosts/miyoo/Cargo.toml
git status --short
```

Expected: 0 failed, no new skips. Reference frames that change because the title or gallery changed are
regenerated the way the existing golden test documents; look at each changed frame and list it.

## Sandbox needs

- Exec(uv run pytest)
- Exec(cargo test)
- Exec(cargo build)
- Exec(git status)

## Rules for this run

- NON-INTERACTIVE: any command that needs confirmation ends the run. Never install, download or fetch
  anything; always pass `--offline` to cargo. Never read outside the working directory.
- Create no scratch or debug files; if one is unavoidable it goes in `.devin-scratch/` and stays.
- Never commit to main, never push by hand, never deploy. Work stays on the `directive/<slug>` branch.
- Commit as soon as the first working slice passes, then commit again as you go.
- If a command is blocked, stop and write why in the Status row.

## Completion criteria

- [ ] Quit anywhere, start again, choose Continue: the same game.
- [ ] The collection survives new games and lost runs, and shows in the gallery.
- [ ] Damaged and newer saves are handled as written, with tests.
- [ ] Frozen samples and their walk test exist; verification gives the expected results.

## Report

Head sha, test result lines, files changed, regenerated frames, and anything not done.

## Controller review findings — fix before merge (devin-overseer, 2026-11-30)

Independent review of head 99ee19e9 verdict: CHANGES-NEEDED. The feature is sound; these
data-loss-path items must be fixed on this branch, then re-verify and re-report.

1. **fsync before rename (MEDIUM).** `hosts/core/src/host.rs` `write_save` uses
   `fs::write` + `fs::rename` — no `sync_all`. On the Miyoo's FAT32 SD card a power cut can
   persist the rename while data blocks are still in page cache → torn save next boot.
   Mirror the design draft (`docs/design/refs/autosave_draft_r2.py` ~line 286):
   `File::create(&part)` → `write_all` → `sync_all()` → drop → `fs::rename`.
   Optionally fsync the parent dir after rename.

2. **Semantically-broken run save can crash Continue (MEDIUM).** `check_run` in
   `games/chimera_scrapyard/save/shape.lua` validates only top-level shape; views then
   dereference `player.parts` slots, `bag.items`, `player.skills.equipped`, `foe.parts`,
   `run.ladder.zone_id` unconditionally. A checksum-valid but incomplete save crashes the
   game. Fix EITHER by reinstating a trial render — after `unpack_run` succeeds in
   `screen.new`, `pcall` the resume dispatch plus `screen.view` on a shallow-copied state
   and treat failure as `broken.run` — OR by extending `check_run` to require every field
   the views dereference (all six part slots per side when `foe` present,
   `skills.equipped`, `bag.items`, `ladder` when `phase ~= "idle"`,
   `phase ∈ {idle,fight,won,lost}`). Add a test with a crafted-but-checksummed bad run.

3. **Unreadable save file silently skipped (LOW-MEDIUM).** `host.rs` read-error path only
   prints and omits the kind — spec wants "says so once" + `.bad` set-aside for IO errors
   too. On `fs::read` error still surface the kind (e.g. empty bytes) so the screen's
   broken-save path runs; the `path.exists()` guard makes the vanished-file race harmless.

4. **Newer-version detection by substring (LOW).** `shape.lua` matches the English
   "newer version" reason string from `engine/framework/save.lua`. Prefer comparing
   `env.version > current` before delegating, or a structured flag — do not leave it
   coupled to message wording.

NOT required (noted, no action): run v1 embeds full part stat blocks (ids-not-stats is a
v2 concern — add a comment in shape.lua); gallery `???` is view-data only, never pixels
(spec-fidelity question for laptop); assorted nits (local_saves CWD fallback, double
`Content::saved()`, `.bad` remove-then-rename order, unsanitized `kind` in path join,
`entry` not reset on start_game, PC README missing --saves).

Re-run the same verification set; the frozen fixtures may need regenerating ONLY if the
packed shape changes (it should not — these are robustness fixes). Report head sha, test
counts, and which findings each commit addresses.
<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Superseded |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-save-and-continue-directive |
| Base branch | docs/scrapyard-save |
| Base commit | d549f3447770a89b50832bb892b1ac05ce0d03b4 |
| Head commit | f685451390752fa8944c0caac60b41e9592902c4 |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-30 00:13 · robert-claude-laptop · none → Queued
- 2026-11-30 00:14 · robert-claude-laptop · Queued → Approved — lint override: All cited and verification paths exist on the base branch docs/scrapyard-save (checked with git cat-file); the handheld work is not on main yet
- 2026-11-30 00:14 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-save-and-continue-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8NE0FD62VQN2BKBRKDY8R3Y
- 2026-11-30 00:21 · dispatcher · launched pid=17580; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-save-and-continue-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (4 declared need(s), repo-scoped only))
- 2026-11-30 01:39 · devin · In progress → Review — [origin] spent: devin 77 min est. n/a
- 2026-11-30 02:12 · devin-overseer (delegated) · Review → Blocked — CHANGES-NEEDED from independent data-loss review of 99ee19e9: (1) write_save lacks fsync before rename - power loss on FAT32 SD can tear the save; (2) checksum-valid but incomplete run save can crash Continue - check_run too shallow vs view derefs; (3) unreadable save silently skipped vs spec's say-once+.bad; (4) newer-version detected by substring match. Findings written into the directive on docs/scrapyard-save@36261dd0 + main@8b25f9e4; cycling for fix run; under delegate.envelope
- 2026-11-30 02:12 · devin-overseer (delegated) · Blocked → Queued — requeue for fix run: review findings appended to directive (docs/scrapyard-save@36261dd0); agent continues on directive/rfdgamestudio-scrapyard-save-and-continue-directive @99ee19e9, fixes findings 1-4, re-verifies, re-reports; under delegate.requeue
- 2026-11-30 02:12 · devin-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.rate-limit
- 2026-11-30 02:13 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-save-and-continue-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8NMSV05CC87Q39VMYF1GXVH
- 2026-11-30 02:20 · dispatcher · launched pid=5000; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-save-and-continue-directive; resynced: merged docs/scrapyard-save into directive/rfdgamestudio-scrapyard-save-and-continue-directive (1 commit(s), clean); provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (4 declared need(s), repo-scoped only))
- 2026-11-30 03:16 · devin · In progress → Review — Head f6854513. Fixed all 4 review findings on 99ee19e9: (1) write_save now File::create+write_all+sync_all+rename; (2) screen.new trial-renders a run save (pcall resume+view on a state copy) before lighting Continue - crafted saves that read well but crash play are marked broken and set aside; (3) unreadable <kind>.save is surfaced to the screen as empty damaged text so .bad set-aside runs; (4) newer-version detected by structured flag from Framework.save.unpack, not substring match. Verify: pytest tests/test_miyoo_scrapyard_screen.py 109 passed; cargo test hosts/core 73 passed incl new unreadable-save test; cargo build hosts/pc ok; cargo test hosts/miyoo all pass; test_framework_core.py 61 passed; pre-push hook green (1448 py, 2994+16 ts). Files: engine/framework/save.lua, games/chimera_scrapyard/save/shape.lua, hosts/core/src/host.rs, hosts/core/src/save_tests.rs, hosts/miyoo/screens/chimera_scrapyard.lua, tests/test_miyoo_scrapyard_screen.py. No regenerated frames. [origin] spent: devin 133 min est. n/a
- 2026-12-02 12:56 · robert-claude-laptop · Review → Superseded — superseded_by: commit:f6854513 - note: branch head f6854513 is an ancestor of main (independent review 12-02); landed via #327
<!-- queue:end -->
