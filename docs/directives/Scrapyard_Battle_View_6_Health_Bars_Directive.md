# Scrapyard battle view 6: fighting-game health bars across the top (Size S)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | feature/scrapyard-picture-story |
| Depends on | Scrapyard_Battle_View_2_Matchup_Rules_Directive.md, Scrapyard_Battle_View_3_Host_Directive.md, Scrapyard_Battle_View_4_Screens_Directive.md |

**Status log**
- 2026-12-01 · claude-laptop · none → Draft — written after the owner asked for fighting-game health bars; not queued
<!-- queue:end -->

**Base:** a builder branches from `feature/scrapyard-picture-story`, the branch that holds `hosts/core`, `hosts/miyoo`, the screens and the sprite gate. These documents must be merged into it (or into the branch the controller names) before dispatch.

**Depends on:** directives `Scrapyard_Battle_View_2` (rules), `3` (host) and `4` (screens) merged. No
other builder in `hosts/core` or `hosts/miyoo`. The test file `tests/test_chimera_scrapyard_matchup.py` comes from directive 2. If `fight_card` or the host's `shot` field is missing,
STOP and write why.
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(sections 6, 9, 10, 15), `hosts/core/src/battle_view.rs`, `render.rs`, `layout.rs`,
`hosts/miyoo/screens/chimera_scrapyard.lua`.

## 1. Why this exists

The owner asked for fighting-game health bars. Today the top of the wide shot is a name over a core bar
and pips. The rules already give `body` and `body_max` for each side (design section 9).

## 2. Scope

1. `hosts/core/src/battle_view.rs`, `render.rs`, `layout.rs`, `battle_screen_tests.rs`
2. `hosts/miyoo/screens/chimera_scrapyard.lua`, `games/chimera_scrapyard/ui.yaml` (key `battle_view.bars`)
3. `tests/test_miyoo_scrapyard_screen.py`, `hosts/miyoo/tests/golden_scrapyard/`

## 3. The work

- One wide bar per side across the top: yours left, mirrored on the right, between y 8 and about 30,
  inside the 8 pixel margin. The fill is `body / body_max` and drains toward the centre on the left bar
  and the mirror on the right.
- **Chip trail:** a second, paler band shows the health just lost and shrinks to the bar a fixed number
  of frames after a hit. It is presentation only: the host steps it by frame index (never wall clock in
  tests), it never changes game state, and a skipped animation (directive 5) jumps it to the end.
- **Round and KO markers:** small marks under each bar, one per round won of the fight count in the run
  (data from the screen), and a KO mark when `body` is 0 or the core is destroyed.
- **Name plates:** a plate under each bar with the owner name (the variant name after the rival's when
  present), drawn at double size and shortened first if it does not fit.
- Core text stays (`82/100`, or `OPEN 82`); the pips stay below the plate.
- Host friendly: bars are opaque filled rectangles and rows copied; no per-frame blending, no new
  picture. Shapes and code only. A bar change redraws only its rows.
- The screen sends numbers, shares and names; the host holds only layout constants. Constants live in
  `ui.yaml` `battle_view.bars` (bar size, chip delay in frames, colours by palette index).

## 4. What NOT to do

No change to `logic.lua`, `data.yaml`, `engine/`, sprites or `approved.json`. No rule in the screen: every
number comes from the rules. No AI-generated or imported picture. No timer that drives rules. No
franchise, film or game name anywhere. No device claim.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard_matchup.py
cargo test --locked --manifest-path hosts/core/Cargo.toml
cargo test --locked --manifest-path hosts/pc/Cargo.toml
powershell -File hosts/miyoo/scripts/build.ps1 -Test
git status --porcelain -- engine games/chimera_scrapyard/logic.lua hosts/miyoo/sprites
```

Expected: 0 failed, nothing skipped; the last prints nothing. Golden frames are rewritten only with
`UPDATE_GOLDEN=1`, looked at, and listed. Docker or a cached crate missing: STOP and report.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or
  machine paths.
- Do not weaken a test. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Bar fill is `body / body_max` for each side <!-- test: tests/test_miyoo_scrapyard_screen.py::test_health_bars_use_body_over_body_max -->
- [ ] Chip trail lags and then catches up by frame index <!-- test: hosts/core/src/battle_screen_tests.rs::chip_trail_lags_then_catches_up -->
- [ ] Round and KO markers follow the run <!-- test: tests/test_miyoo_scrapyard_screen.py::test_round_and_ko_markers_follow_the_fight -->
- [ ] Name plates fit at double size <!-- test: tests/test_miyoo_scrapyard_screen.py::test_name_plates_fit_inside_the_safe_margin -->
- [ ] No per-frame blending in the bars <!-- test: hosts/core/src/battle_screen_tests.rs::bars_blend_no_pixels -->
- [ ] Golden frames updated, viewed and listed

## Report

Test tails; golden frame names; the bar rows redrawn per frame and the PC `draw_us` figures labelled as
PC numbers. Controller afterwards: visual check, review, merge, package, device measurement.
