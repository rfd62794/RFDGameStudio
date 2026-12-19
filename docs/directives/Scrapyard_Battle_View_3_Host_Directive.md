# Scrapyard battle view 3: host support for shots, sizes, stances and the arena (Size M)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-battle-view-3-host-directive |
| Base branch | main |
| Depends on | Scrapyard_Battle_View_1_Art_Directive.md |
| Base commit | 534e136e3e2378956d3b6f2e0fdbabefaf14aaa1 |
| Head commit | 5f9c4b07f2dd80f1b3a03c98ef084317751f543e |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-29 · claude-laptop · none → Draft — written after the owner's mockup review; not queued
- 2026-12-02 16:35 · claude-hometower-overseer (delegated) · Draft → Review — built by Tower subagent; PR #345 merged to main as f1f94064; under delegate.envelope finished outside a dispatch [origin] base commit derived: merge-base of 5f9c4b07f2dd80f1b3a03c98ef084317751f543e and f1f94064c3d2ce4c8530a53362a6f69e33809d4d^1 spent: nothing recorded
- 2026-12-02 16:35 · claude-hometower-overseer (delegated) · Review → Done — note: PR #345 merged to main as f1f94064; fresh review approved; Tower Docker Rust 103/0/2 + miyoo 45/0; -Package, hosts/pc and --bench left to the laptop; under delegate.done_if_merged
<!-- queue:end -->

**Base:** a builder branches from `main`, which holds `hosts/core`, `hosts/miyoo`, the screens, the sprite gate and the battle view design spec.

**Depends on:** `Scrapyard_Battle_View_1_Art_Directive.md` merged with its sheet approvals. Runs before
demo directives 3 and 7. The base must
hold it. No other builder in `hosts/core` or `hosts/miyoo`. If `hosts/miyoo/sprites/battle/` is
missing, STOP and write why. If `hosts/core/src/` already draws a tutorial box (demo directive 3
landed first), STOP and report: the two layouts must be reconciled first.
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(sections 3, 5, 6, 7, 10, 11), `hosts/core/src/battle.rs`, `battle_view.rs`, `sprites.rs`,
`render.rs`, `layout.rs`, `host.rs`, `runner.rs`, `bench.rs`, `contract.rs`,
`battle_screen_tests.rs`, `hosts/miyoo/README.md`, `PERFORMANCE.md`,
`hosts/miyoo/sprites/battle/s55/layout.json` and `scene/layout.json`.

## 1. Why this exists

The host draws one battle layout with one size, one draw order, unsigned positions, no background
picture, and decodes every sprite at start. The chosen view needs three shots from three sizes of art
and an arena, inside the budgets of design section 10.

## 2. Scope

1. `hosts/core/src/` and its tests, including new `battle_view_tests.rs`
   <!-- new: hosts/core/src/battle_view_tests.rs -->
2. Golden frames in `hosts/miyoo/tests/golden_battle_view/`
   <!-- new: hosts/miyoo/tests/golden_battle_view -->
3. `hosts/miyoo/README.md`, `hosts/miyoo/PERFORMANCE.md` (how to measure)

## 3. The work

### 3.1 View contract (all new fields optional)

```text
battle = {
  shot       = "wide" | "card" | "impact",      -- absent: today's screen, pixel for pixel
  mine, theirs,                                 -- as today; figure.pose names a stance;
                                                -- core.short is the header text
  message, panel,                               -- as today
  foreground = "<scene layer name>" or nil,     -- wide only
  impact = { by = "mine"|"theirs", from = slot|"core", to = slot|"core",
             amount = "-12", glancing = bool }, -- impact only
  card   = { title, rows = { {label, mine, theirs, mine_share, theirs_share, lead} },
             mine = {name, line}, theirs = {name, line} },   -- card only; lead is
}                                                            -- "mine", "theirs" or "both"
```

The screen supplies every word, number, share and choice. The host learns no rule, event, stance
meaning or flag.

### 3.2 Layout constants

- Header (all shots with fighters except the card): per side a core bar at y 8, 22 rows, owner and
  `core.short` inside; pips at y 32 as today. Nothing above y 8.
- **wide:** `s55`; figure origins (300, 362) and mirrored (480, 362). Compact panel x 260 to 632 for
  buttons and for a single line of at most 23 characters: message wrapped to at most two lines at
  y 392, panel at y 436 to 472. Otherwise full panel: message at y 370, panel y 388 to 472 (grid cells
  40 high; four lines 20 apart). A message needing a third compact line uses the full panel.
- **card:** `s75` `guard` as given by the view; origins (98, 356) and mirrored (542, 356); title
  plate 400 wide at y 8; row panel 256 wide from y 62, five rows 58 apart, two bars from the middle;
  name plates at y 374; two buttons at y 436. Opaque fills; the pit picture is dimmed once at load.
- **impact:** `s75`; attacker origin (178, 398), or mirrored (462, 398) when `by` is `theirs`. Strike
  point: `hand` for an arm, `foot` for a leg, `middle` for head or chest; `core` means chest. Target:
  the `middle` anchor of `to`. Move the defender sideways only, so the target is 18 pixels past the
  strike point. Its origin stays at least 120 pixels from the attacker's, and no further right than 560
  (or left than 80 when the attacker is `theirs`). Draw defender, attacker, the burst centred on the
  target (`burst-glance` when glancing), then the amount at scale 4 with a dark shadow, above the
  target, below the header and on screen. Message at y 414, panel line at y 446.

Figures may start left of or above the screen and are clipped on all four sides. Each stance's own draw
order applies; mirroring works as today. Marks (ring, core diamond) and grey broken parts work at
every size.

### 3.3 Pictures and memory

- Read `used.json`, then the layouts of the sizes it uses. Only listed stances are ever loaded, on
  the PC as on the device. Decode battle part pictures on demand. When a view with `shot` names worn
  parts, hold every listed stance of `s55` and `s75` for those twelve and drop other parts.
- Background: one opaque picture copied row by row (`copy_from_slice` or equal), no blending per frame.
  The wide picture with the foreground layer is composed only when the foreground name changes.
- The existing full-size art loads and draws as today.
- Log `battle_load files N bytes B ms T` after a load, and `battle_mem held_bytes B rss_kb K` (rss from
  the process status on Linux; `-` elsewhere). `bytes` count decoded pictures.
- A part with no battle picture, or a stance not listed for that size, is reported and left out, as
  today for a missing picture. A `shot` with no battle folder, or
  an unknown scene layer, is an error shown the way other view errors are.
- Dev reload rebuilds the picture store.

### 3.4 Frames

Golden frames from fixed views built in the tests, one each: wide compact, wide full panel, wide with the foreground layer, wide with the foreground absent from the view, card, impact by each side, glancing impact. The new test
rewrites them only when the environment variable `UPDATE_GOLDEN` is `1`, as
`hosts/miyoo/tests/golden.rs` does; unset it before the verification run, and list the frames in the
report.

## 4. What NOT to do

No change to screen scripts, `games/`, `engine/`, `ts/`, sprites, `approved.json`, or any existing
golden frame (they must pass unchanged). No timers or animation. No new crate. No game id or game word
in `hosts/core` beyond the contract above.

## 5. Verification

Tests first. From the repository root:

```
cargo test --locked --manifest-path hosts/core/Cargo.toml
cargo test --locked --manifest-path hosts/miyoo/Cargo.toml
cargo test --locked --manifest-path hosts/pc/Cargo.toml
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
git status --porcelain -- hosts/miyoo/screens hosts/miyoo/sprites hosts/miyoo/tests/golden hosts/miyoo/tests/golden_scrapyard games engine
```

Expected: 0 failed; the last prints nothing. On the base the author saw `hosts/core` pass 51 tests with
1 ignored and `hosts/miyoo` pass. The build needs Docker; if the image or a crate is missing and would
download, STOP and report.

Tests required, for every shot and every stance listed for its size, of the starter and one other body,
on both sides, with the longest strings: all text is on screen and no text overlaps other text; in the wide shot no fighter
pixel falls in the header or a panel; negative origins clip without panic; stance draw order is
followed, mirrored too; background pixels equal the source where nothing is drawn; composing happens
once per foreground change; held decoded bytes for a fight are at most 16 MiB and held battle part
layers at most 4.5 MiB; a stance outside `used.json` is never loaded; blended fighter pixels per shot are within design 10.2; in the impact shot the
sideways distance from strike to target is 18 pixels (to rounding) for every `from` and `to` that the
position limits do not stop, and the stopped ones are listed in the test output.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or
  machine paths.
- Do not weaken a test or a budget. Claim no device. Status row: Review only when every box is met.

## 7. Completion criteria

- [ ] A view without `shot` renders exactly as before (existing goldens unchanged)
- [ ] Three shots render with golden frames
- [ ] Load, memory and pixel limits tested; log lines present
- [ ] PC host runs the new tests' scenes; device build and package pass
- [ ] The existing screen tests still pass <!-- test: tests/test_miyoo_scrapyard_screen.py::test_a_whole_fight_is_won_salvaged_refitted_and_followed_by_the_next -->

## Report

Test tails; golden frame names; held bytes, files and PC load time; PC `--bench` figures labelled as
PC; any constant you changed and why. Controller afterwards: visual check of frames, review, merge, and
the device measurement of design 10.3.
