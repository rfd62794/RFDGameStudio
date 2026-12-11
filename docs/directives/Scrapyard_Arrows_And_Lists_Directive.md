# Scrapyard Arrows, Page Count and Vertical Lists

**Priority:** HIGH (overnight handheld chain, step 3)
**Base branch:** `directive/scrapyard-pocket-play` @ `72bd00ff` (carries SAVE v1)
**Scope:** `hosts/miyoo/screens/chimera_scrapyard.lua`, `hosts/core` view plumbing and pocket-skin drawing (`contract.rs` `View`/`Menu`, `battle_view.rs` `Panel`, `battle.rs`/`layout.rs`/`render.rs` as needed), `tests/test_miyoo_scrapyard_screen.py`, `hosts/core` tests, regenerated golden frames. **Do NOT touch** `engine/`, `games/` rules or data, or any other screen. (Scope corrected 2026-11-30 after review: the first pass proved the view-model fields are dropped at the Lua→Rust boundary — `Session::view`/`Panel` read a fixed field set — so the renderer half lives in `hosts/core` and must change for arrows to appear.)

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

## Review findings — CHANGES-NEEDED (2026-11-30, head `15e8b131`)

The view-model half is correct and well-tested, but **nothing reaches the screen**: every hint the
screen sets is dropped at the Lua→Rust boundary, so on the handheld no arrow or page count can ever
draw. Verified by reading the parse path, not by trusting the zero golden diff:

- `chimera_scrapyard.lua` sets `panel.can_up/can_down/can_left/can_right`, `panel.page/pages` on
  `battle.panel`, and top-level `view.can_*/page/pages` on the gallery view.
- `hosts/core/src/battle_view.rs` `panel()` parses `kind` into a closed enum —
  `Buttons{items,focus}`, `Grid{cells,focus}`, `Lines(items)` — and reads only those keys; every new
  field is ignored.
- `hosts/core/src/contract.rs` `Session::view()` builds a fixed `View` struct (`figure`, `battle`,
  `skin`, `result`, `title`, `status`, `footer`, `notice`, `actions`, `focus`, `tick`, `hold`,
  `backdrop`, `menu`, `prompt`, `crowd`, `start`, `home`, `save`, `bad`); top-level `can_*`/`page`/
  `pages` are never read. `Menu` is `{items, focus, dim}` only.
- `git grep can_up|can_down|can_left|can_right` outside the screen file finds only unrelated code;
  no renderer consumes any hint. Goldens show zero diffs for exactly this reason — the frames
  cannot change.

**What the fix run must do** (the scope line above is corrected to match):

1. Carry the hints across the boundary: extend `Panel` (per-kind optional `page`/`pages`/
   `can_left`/`can_right`/`can_up`/`can_down`), `Menu`, and/or `View` in `contract.rs` +
   `battle_view.rs` so the fields the screen already sets arrive in Rust. Absent fields must keep
   today's behaviour (no arrows, no count) — the plain skin and single-page views stay identical.
2. Draw them in the pocket skin (`battle.rs`/`layout.rs`/`render.rs` as the existing pocket cursor
   and menu box do): red arrows on the edges that have somewhere to go, a `1/2`-style page count,
   the small down arrow where `Press A` sits while a next page exists. Arrows lit only when the
   hint says a direction reaches more; no blink.
3. The gallery view's top-level hints need a home in `View` (or move them onto a panel the parser
   already reads — your call, but they must reach pixels).
4. Goldens WILL now legitimately differ — that is the point of the change. Run the golden tests,
   list every frame that differs and why it is correct per spec; the controller regenerates,
   eyeballs and commits them (same division as before — do not run `build.ps1`).
5. Verify intent→page-turn end to end where the spec says "moving the cursor past an edge scrolls":
   the arrows are hints; the paging itself must already work via existing intents — prove it in a
   test (e.g. `focus_right` on page 1 of the moves grid turns to page 2 and the view reports
   `page = 2`).
6. All previous verification still applies: `uv run pytest -q
   tests/test_miyoo_scrapyard_screen.py`, `cargo test` in `hosts/miyoo` (golden diffs reported, not
   fixed), `cargo test --offline --manifest-path hosts/pc/Cargo.toml` — pc goldens may differ too
   now; report them the same way. Add Rust-side tests for the new Panel/View fields and the drawn
   arrows where the existing `battle_screen_tests.rs`/`layout_screen_tests.rs`/`skin_tests.rs`
   patterns allow.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-arrows-and-lists-directive |
| Base branch | directive/scrapyard-pocket-play |
| Base commit | 72bd00ffcc5220fb96eccafb57d5bcc1b508bdeb |
| Head commit | b4f164ecbe3861cf3b1e514f2debce9a12196082 |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-30 03:53 · devin-overseer (delegated) · Draft → Queued — overnight chain step 3: arrows/page-count/vertical-lists per design section 5, based on saves result (pocket-play@72bd00ff). Queued for approve+dispatch.; under delegate.envelope
- 2026-11-30 03:56 · devin-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing expected: declared base directive/scrapyard-pocket-play carries hosts/miyoo screens+goldens, SAVE v1, and the directive itself is on main; handheld work not on main yet (same class as prior base-branched approvals). Overnight chain step 3; sandbox needs declared (4 Exec grants, agent reports golden diffs for controller regen).; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-30 03:56 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-arrows-and-lists-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8NTQ7WWKBKAMH3SARG68EQ9
- 2026-11-30 04:05 · dispatcher · launched pid=19240; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-arrows-and-lists-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (4 declared need(s), repo-scoped only))
- 2026-11-30 05:07 · devin · In progress → Review — Done. Head 15e8b131. Arrow/page-count hints added to the chimera_scrapyard.lua view model per design doc section 5: paged grids (moves/skills list) get page/pages + can_left/can_right, lit only when a page lies that way; long lists (targets, salvage, fix, swap) get can_up/can_down, lit only when more rows lie that way; fix marks hurt parts sideways and spares up/down; howto pages count 1/3 and point sideways only; the gallery view counts its 30 part pages and lights all four wrap directions; speech (talk) and turn read-out (events) get can_down while a next page exists, and focus_down is now wired into both handlers so the arrow's direction does something. Field contract documented in a comment above lines(). Renderer untouched: hosts/core reads a fixed field set and ignores extras, so all new fields are view-model only. Files changed: hosts/miyoo/screens/chimera_scrapyard.lua, tests/test_miyoo_scrapyard_screen.py (11 new tests: page count/edge arrows on the moves grid, page turn past the side, no arrows on single-page views (skills grid, equip, camp buttons), arrows + row scroll on the targets list, one-row lists light nothing, salvage/fix axes, howto paging sideways only, gallery page count + wrap arrows, speech down-arrow + focus_down advancing, events read-out arrow). Verification: uv run pytest -q tests/test_miyoo_scrapyard_screen.py -> 129 passed. cargo test in hosts/miyoo -> all pass: keys 2, approval 2 (1 ignored packaging gate), golden 4 (frames_match_the_goldens + battle_frames_match_the_goldens both ok), headless 11, scrapyard 10, sprites 6. cargo test --offline --manifest-path hosts/pc/Cargo.toml -> 20 + 4 + 2 pass incl. creature_frames_match_the_device_goldens + battle_frames_match_the_device_goldens. Golden diffs: NONE - zero frames differ on either host, as expected since rendering reads only the old fields and the scenario script's focus_down presses don't reach talk/events. Pre-push hook: full affected suites green (Python suite + 2987 TS tests + build test). [origin] spent: devin 62 min est. n/a
- 2026-11-30 05:19 · devin-overseer (delegated) · Review → Blocked — CHANGES-NEEDED @15e8b131: view-model half correct, but every arrow/page hint is dropped at the Lua->Rust boundary (Panel enum + Session::view read fixed fields only) - nothing can draw; goldens zero-diff confirms. Directive amended @a6d57a1a: scope now includes hosts/core view plumbing + pocket-skin drawing; fix-run carries hints across + draws arrows/count. Findings section in the directive.; under delegate.envelope
- 2026-11-30 05:19 · devin-overseer (delegated) · Blocked → Queued — requeue for renderer fix-run on same branch directive/rfdgamestudio-scrapyard-arrows-and-lists-directive @15e8b131, base directive/scrapyard-pocket-play @72bd00ff. Directive updated @a6d57a1a with review findings + corrected scope (hosts/core Panel/View/Menu plumbing + pocket-skin arrow/page-count drawing). Goldens will legitimately differ - agent reports diffs, controller regenerates.; under delegate.requeue
- 2026-11-30 05:20 · devin-overseer (delegated) · Queued → Approved — lint override: dispatch-path-missing expected: declared base directive/scrapyard-pocket-play @72bd00ff carries hosts/miyoo + SAVE v1; handheld chain work not on main (same class as prior base-branched approvals). Fix-run continues same branch @15e8b131; scope now correctly includes hosts/core renderer half per amended directive @a6d57a1a.; under delegate.band-normal, delegate.self-drafted, delegate.rate-limit
- 2026-11-30 05:20 · dispatcher · Approved → In progress — dispatched devin on personal-laptop in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-arrows-and-lists-directive; lane=default; model=swe-2-high; perm=smart; persona=steady-builder; agent_id=01M8NZH2RPGQMXNBWDT1CE1KA0
- 2026-11-30 05:27 · dispatcher · launched pid=3216; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-arrows-and-lists-directive; provisioned: uv sync --frozen; permission-mode=smart (`## Sandbox needs` declared (4 declared need(s), repo-scoped only))
- 2026-11-30 06:26 · devin · In progress → Review — Head sha b4f164ec, pushed to origin/directive/rfdgamestudio-scrapyard-arrows-and-lists-directive (pre-push hook: all checks passed, 2994 TS tests + full Python suite green). What was done: the Lua view-model already set page/pages/can_left/can_right/can_up/can_down on panels and on the gallery view; this run plumbed them through the Lua->Rust boundary and drew them in the pocket skin only. contract.rs: new pub struct More {left,right,up,down: bool; page,pages: Option<usize>} + fn more(&Table), carried on View and Menu (absent fields = no arrow). battle_view.rs: Panel variants are now structs carrying a per-kind more. layout.rs: new Way/Arrow/Count plan fields + more_on() helper; menu_box attaches menu.more in pocket, plan() draws view.more (gallery) on the chrome in pocket. battle.rs draws each panel's more via more_on. render.rs draws the four-way arrows (cursor-triangle math rotated) and scale-1 page counts in CURSOR red. app.rs/test match sites updated for the struct variants. Plain view untouched (skin_tests::without_a_skin_the_plain_view_is_pixel_for_pixel_what_it_was still passes; chimera_wilds goldens still match). New tests (all pass): battle_screen_tests.rs gains move_count helper + 5 tests (paged grid reports pages, turns them, draws right arrow + n/m count and stops at the last page; single-page panel draws nothing; scrolling list reports up/down and moves one row; talk marks a next page and down reads it; gallery reports its book and draws all four ways + count). skin_tests.rs gains the_arrows_and_count_are_lit_only_where_the_page_goes_on (pixel probes on the deterministic 3-page howto + a one-page panel). Test results: uv run pytest -q tests/test_miyoo_scrapyard_screen.py -> 129 passed. cargo test --manifest-path hosts/core/Cargo.toml -> 78 passed, 1 failed (expected golden diff, below), 2 ignored. cargo test --manifest-path hosts/miyoo/Cargo.toml -> keys 2 passed; approval 2 passed+1 ignored; golden 3 passed, 1 failed (expected, below). cargo test --offline --manifest-path hosts/pc/Cargo.toml -> 24 passed, 1 failed (expected, below). Golden frames that differ (NOT regenerated, per directive; diff images in hosts/miyoo/target/tmp/golden-scrapyard-diff/ and hosts/pc/target/tmp/golden_scrapyard/): hosts/core skin_tests::the_scrapyard_reference_frame_is_what_the_screen_draws (same frame as miyoo step-02), miyoo battle_frames_match_the_goldens and pc battle_frames_match_the_device_goldens, identical 27 frames: step-02 (howto page 1: right arrow + '1/3'), step-03 (howto page 2: left+right arrows + '2/3'), step-04 (howto page 3: left arrow + '3/3'), step-08 (greet/talk: down arrow for next page), step-11 (moves grid page 1: right arrow + '1/2'), step-12 (targets list: up+down arrows), step-13..18 (foe/you event lines: down arrow for next page), step-21 (moves grid page 1: right arrow + '1/2'), step-22 (targets list: up+down), step-23..25 (event lines: down), step-28 (moves grid: right + '1/2'), step-29 (targets: up+down), step-30..35 (event lines: down), step-37 (salvage list: up+down arrows), step-44 (second fight moves grid: right arrow + '1/2'). Every diff is only the new red arrows and/or the n/m page count; no other pixels changed, verified by eye on the magenta diff images. Frames with no pages/rows to show (single-page panels, menus, backdrop screens) are byte-identical. Not done: goldens not regenerated (docker/build.ps1 -UpdateGolden is outside sandbox, per directive); reviewer should run build.ps1 -UpdateGolden after accepting the diffs. [origin] spent: devin 121 min est. n/a
- 2026-11-30 10:24 · agentflow-tick · Review → Blocked — pre-check: no commits beyond directive/scrapyard-pocket-play
- 2026-11-30 10:38 · devin-overseer (delegated) · Blocked → Done — note: work merged into declared base directive/scrapyard-pocket-play @3be90e56 (branch==base head; tick pre-check 'no commits beyond base' false-blocked at 10:24). Full chain: view-model 15e8b131 + renderer b4f164ec + verified goldens 36192e27 + clippy 3be90e56; packaged out/arrows/RFDStudio green; handheld install pending device online (tracked in MORNING_REPORT, not this directive's merge gate). Under autopilot done_marks.; under delegate.done_if_merged
<!-- queue:end -->
