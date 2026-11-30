# Scrapyard Arrows, Page Count and Vertical Lists

**Priority:** HIGH (overnight handheld chain, step 3)
**Base branch:** `directive/scrapyard-pocket-play` @ `72bd00ff` (carries SAVE v1)
**Scope:** `hosts/miyoo/screens/chimera_scrapyard.lua`, `tests/test_miyoo_scrapyard_screen.py`, regenerated golden frames. **Do NOT touch** `hosts/core`, `engine/`, `games/` rules or data, or any other screen.

## Spec

From `docs/design/Scrapyard_Characters_and_Dialogue_Design.md` §5 ("Menus that show there is more") and §6 order item 1:

1. **Paged grids** (moves grid and any other sideways-paged view): red arrows on the left and right edges when pages lie that way, plus a page count `1/2` style indicator.
2. **Long lists** (bag, salvage, equip, gallery, characters — wherever a list scrolls): show one row at a time up and down; arrows above and below the list when more rows lie that way.
3. **Speech**: a small down arrow where `Press A` is shown now, indicating a next page.
4. **Scrolling**: moving the cursor past an edge scrolls — sideways turns a page, up/down moves the window one row.
5. **Arrow visibility rule**: an arrow is shown ONLY when pressing that way does something. Arrows stay lit (no blink) until the animation timer exists.

## Rules

- Screen-only change. The view model may need new fields (e.g. `saves`-style hints like page counts, can-left/can-right, window bounds) computed in `screen.view`; intents already exist (`focus_left/right/up/down`, `tab_next`, etc.) — reuse them, add screen-local handling only if a direction currently does nothing on a paged view.
- Pocket skin only where it already applies; plain view must stay pixel-identical where the spec adds nothing (no arrows on single-page views, no `1/1` counts).
- Goldens: `cargo test --test golden` in `hosts/miyoo` WILL fail where menu frames legitimately change (page indicators/arrows appear). Do NOT regenerate goldens yourself — docker/build.ps1 is outside your sandbox. Instead run it, list exactly which golden frames differ and why each change is correct per the spec, and report them; the controller regenerates + eyeballs + commits the goldens.
- Verification (all must pass):
  - `uv run pytest -q tests/test_miyoo_scrapyard_screen.py` (add tests: arrow shown only when actionable, page turns, window scroll, speech arrow)
  - `cargo test` in `hosts/miyoo` — everything except the golden frame-compare tests must pass; golden diffs are reported, not fixed
  - `cargo test --offline --manifest-path hosts/pc/Cargo.toml`
- Report: head sha, test lines, files changed, list of golden frames that differ + why each is correct, anything not done.

## Sandbox needs

- Exec(uv run pytest)
- Exec(cargo test)
- Exec(cargo build)
- Exec(git status)

## Report

Head sha, test result lines, files changed, golden frames that differ (with reasons), and anything not done.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | In progress |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-arrows-and-lists-directive |
| Base branch | directive/scrapyard-pocket-play |
| Base commit | 72bd00ffcc5220fb96eccafb57d5bcc1b508bdeb |

**Status log**
- 2026-11-30 03:53 · devin-overseer (delegated) · Draft → Queued — overnight chain step 3: arrows/page-count/vertical-lists per design section 5, based on saves result (pocket-play@72bd00ff). Queued for approve+dispatch.; under delegate.envelope
- 2026-11-30 03:56 · devin-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing expected: declared base directive/scrapyard-pocket-play carries hosts/miyoo screens+goldens, SAVE v1, and the directive itself is on main; handheld work not on main yet (same class as prior base-branched approvals). Overnight chain step 3; sandbox needs declared (4 Exec grants, agent reports golden diffs for controller regen).; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-30 03:56 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-arrows-and-lists-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8NTQ7WWKBKAMH3SARG68EQ9
- 2026-11-30 04:05 · dispatcher · launched pid=19240; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-arrows-and-lists-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (4 declared need(s), repo-scoped only))
<!-- queue:end -->
