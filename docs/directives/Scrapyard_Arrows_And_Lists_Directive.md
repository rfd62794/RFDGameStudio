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
- Goldens: run `hosts/miyoo/scripts/build.ps1 -UpdateGolden` and report every changed frame — menu frames WILL change where pages/lists exist; that's expected, eyeball them.
- Verification (all must pass):
  - `uv run pytest -q tests/test_miyoo_scrapyard_screen.py` (add tests: arrow shown only when actionable, page turns, window scroll, speech arrow)
  - `hosts/miyoo/scripts/build.ps1 -UpdateGolden` then `-Test -Package -PackageRoot out/arrows`
  - `cargo test --offline --manifest-path hosts/pc/Cargo.toml`
- Report: head sha, test lines, files changed, list of regenerated frames, anything not done.

## Report

Head sha, test result lines, files changed, regenerated frames, and anything not done.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-arrows-and-lists-directive |
| Base branch | directive/scrapyard-pocket-play |

**Status log**
- 2026-11-30 03:53 · devin-overseer (delegated) · Draft → Queued — overnight chain step 3: arrows/page-count/vertical-lists per design section 5, based on saves result (pocket-play@72bd00ff). Queued for approve+dispatch.; under delegate.envelope
<!-- queue:end -->
