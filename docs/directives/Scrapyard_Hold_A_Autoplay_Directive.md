# Scrapyard Hold A autoplay: variable pacing, a safe bot for fights and a visible AUTO badge (Size M)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Model | swe-2-1-high |
| Branch | - |
| Base branch | main |
| Base commit | 8c1efff056087297600b9a2303ffda449f68e376 |
| Depends on | Scrapyard_Story_Path_Slice2_Directive.md, Scrapyard_Dialogue_Focus_Directive.md |

**Status log**
- 2026-12-02 · antigravity · none → Draft — owner wish: a distracted player holds A and the game plays itself at a readable pace, stopping wherever a real choice is needed. Design from the laptop overseer; not queued
<!-- queue:end -->

**Base:** a builder branches from `main` after the picture-story stack (#327) is on it (it is) and after Slice 2 (#339) has merged. Slice 2 edits the same file, `hosts/miyoo/screens/chimera_scrapyard.lua`; if #339 is not merged, STOP and write why.

**Depends on:** #327 (on `main`), Slice 2 (#339, `Scrapyard_Story_Path_Slice2_Directive.md`), BV3/BV4 (`Scrapyard_Battle_View_3_Host_Directive.md`, `Scrapyard_Battle_View_4_Screens_Directive.md`), and Dialogue focus (#338, `Scrapyard_Dialogue_Focus_Directive.md`). **Sequencing order (one builder per file area in `hosts/miyoo/screens/chimera_scrapyard.lua`, never two at once):** Slice 2 (#339) -> BV3/BV4 -> Dialogue focus (#338) -> Hold-A -> Voiced lines. Hold-A runs with a silent manifest (no voiced duration) until Voiced lines land. If another builder holds `hosts/miyoo/screens/chimera_scrapyard.lua`, STOP and report.

**Overlaps:** `Scrapyard_Scene_Screen_Directive.md` and Slice 2 (#339) own the `Quit game` row (Scene_Screen item 7, which closes the app); autoplay must treat it as a stop and never confirm it, not change it. `Scrapyard_Dialogue_Focus_Directive.md` (#338) reserved the optional per-line `autoplay: <true|false>` and `voice: <id>` fields and made the generator pass them through unused; this directive keeps `autoplay: <true|false>` as a scalar boolean, gives it meaning without re-planning the pass-through, and adds a separate optional `beat: long | none` timing hint. `Scrapyard_Battle_View_4_Screens_Directive.md` (BV4) moves the fight screens: if BV4 is not merged, the fight part of this directive (section 3.4) STOPs and is reported rather than guessed. `Scrapyard_Voiced_Lines_Directive.md` <!-- new: docs/directives/Scrapyard_Voiced_Lines_Directive.md --> writes the audio manifest (`dur_ms`) read in 3.2 once it lands.

**Read first:** `AGENTS.md`, `hosts/miyoo/screens/chimera_scrapyard.lua` (`HOLD`, `view.hold`, `best_action`, `handlers.quit`, `handlers.sure`, `handlers.title`), `hosts/core/src/runner.rs` (`HOLD_DELAY`, `HOLD_EVERY`), `hosts/core/src/host.rs` (the `view.hold` check near line 287), `hosts/core/src/runner_tests.rs`, `games/chimera_scrapyard/dialogue.yaml`, `games/chimera_scrapyard/ui.yaml`, `scripts/scrapyard_dialogue.py`, `tests/test_miyoo_scrapyard_screen.py`, `tests/test_miyoo_scrapyard_story.py`, `hosts/miyoo/tests/golden_scrapyard/scenario.txt`.

## 1. Why this exists

Owner wish: for a distracted player, holding A should play the game for them, on most screens, at a pace a person can follow. Today holding A repeats the press every 150 ms after a 400 ms delay (`HOLD_DELAY` and `HOLD_EVERY` in `hosts/core/src/runner.rs`) on the screens listed in `HOLD` (`story`, `talk`, `events`, `menu`, `list`, `targets`), and only while `view.hold` is true. That is a fast key repeat: it flies past a long line, and it would happily pick Quit if the cursor sat there. This directive adds a paced, safe autoplay on top of that hook.

## 2. Scope

1. `hosts/miyoo/screens/chimera_scrapyard.lua` (shared file, see the sequencing order above)
2. `games/chimera_scrapyard/ui.yaml` (one new top key, `autoplay`)
3. `games/chimera_scrapyard/dialogue.yaml`, `scripts/scrapyard_dialogue.py`, `games/chimera_scrapyard/talks.lua` (per-line scalar `autoplay: <true|false>` semantics and separate optional `beat: long | none` timing hint, section 3.5; regenerate `talks.lua` with the script)
4. `hosts/core/src/runner.rs` and `hosts/core/src/runner_tests.rs` (only if the screen cannot own the pace; see 3.1)
5. `tests/test_miyoo_scrapyard_autoplay.py` <!-- new: tests/test_miyoo_scrapyard_autoplay.py -->
6. Golden frames in `hosts/miyoo/tests/golden_scrapyard_autoplay/` <!-- new: hosts/miyoo/tests/golden_scrapyard_autoplay -->
7. `hosts/miyoo/tests/golden_scrapyard/scenario.txt` and `hosts/miyoo/README.md`

## 3. The work

### 3.1 Where the pace lives

Holding A keeps its meaning: a held A is a stream of A presses, but the gap between them is chosen by the screen, not by the fixed 150 ms repeat. The screen owns the pace so it is data and so it is the same in the headless run and on the device. Pacing is counted in frames (or in the fake clock's ticks), never in wall-clock reads inside the screen, so a test that holds A for N frames sees the same result every time. Touch `hosts/core/src/runner.rs` only if the screen has no way to ask for the next repeat; the change then is the smallest one, `HOLD_DELAY` and `HOLD_EVERY` stay as the default for every screen that does not opt in, and `hosts/core/src/runner_tests.rs` keeps its current expectations. Releasing A stops everything at once: no queued press, no pending dwell.

### 3.2 Variable pacing

- **Dwell from text length.** Each shown page waits `clamp(len / cps, min_s, max_s)` seconds before the next automatic A, where `len` is the page's visible characters, `cps` is a reading speed in characters per second, and `min_s` and `max_s` bound it. All three are data in `ui.yaml` under `autoplay`, not literals in the script. A page the player has not finished seeing (the reveal is still running) never advances.
- **Voiced lines.** When an audio manifest entry exists for the page (see `Scrapyard_Voiced_Lines_Directive.md`), the dwell is the entry's `dur_ms` plus a short beat, and the clamp is skipped so a spoken line is never cut. No entry: the text dwell above. The manifest is optional and missing audio changes nothing.
- **Beats.** Boss lines and big events (a part breaks, a core opens, a fight ends, a chapter ends) add a longer beat, as a multiplier or extra frames from `ui.yaml`. A line may carry the separate optional field `beat: long` to ask for one, or `beat: none` to suppress it (section 3.5); `beat` is a timing hint distinct from #338's visual `emphasis` field.
- **Speed tiers.** Three to five named tiers (for example slow, normal, quick) scale `cps` and the beats. While A is held, L moves one tier slower and R one tier faster; the tier is kept for the session and in `screen.restore`, and it is shown in the badge. L and R keep their normal meaning when A is not held.
- **Visible AUTO badge.** While autoplay is running, a small "AUTO" marker with the tier is drawn in a screen corner that no existing text uses (rectangles and text only, no new art). It disappears the frame A is released.

### 3.3 Which screens

Every screen mode — including every `HOLD` and reading mode (`menu`, `list`, `targets`, `events`, `story`, `talk`, `howto`, `credits`) as well as `title`, `sure`, `quit`, `cleared`, `champion`, `inspect`, `gallery`, `ladders`, `salvage`, `equip`, `camp`, `fix`, `swap`, and `lost` — gets an explicit `autoplay: advance | pause | stop` flag in `ui.yaml`:

- `advance`: A is pressed for the player at the paced rate (`story`, `talk`, `events`, `howto`, `credits`, `list`, `targets`, `cleared`, `champion`, and `inspect`).
- `menu`: must be either `stop`, or `advance` with the `Quit` row explicitly excluded (so holding A on the fight `menu` never confirms `Quit`; if the cursor sits on `Quit`, autoplay stops).
- `pause`: autoplay waits, drawing the badge as paused, and resumes on its own when the screen changes (a transition, an animation).
- `stop`: autoplay does nothing and the badge goes away; the player must press A themselves (`title` — which holds the `Quit game` row from Scene_Screen item 7 / Slice 2 that closes the app directly — plus `sure`, `quit`, `ladders`, `salvage`, `equip`, `camp`, `fix`, `swap`, `lost`, `gallery`, and any other choice that costs, risks or cannot be undone).

Default for a mode with no entry is `stop`, so a new screen is never auto-confirmed by accident. Inspect screens, which `view.hold` excludes today (`not s.inspect`), are covered by an explicit `inspect` flag instead and advance (or close) at the paced rate.

### 3.4 Fights: hold A on the move menu

On the fight `menu` (`Fight`, `Skill`, `Look`, `Quit`), if `menu` is set to `advance` rather than `stop`, autoplay explicitly excludes the `Quit` row (if the cursor sits on `Quit`, autoplay STOPs instead of confirming it). On `list` and `targets` (and when entering them from `menu`), holding A uses the screen's existing picker, `best_action(s)` (and the `best_target` it already calls), to move the cursor to the sensible move and then confirm it, with the same variable pacing between the events that follow. No new bot, no new rules, no change to `logic.lua`: the fight is exactly the one a player would have played by choosing the highlighted move. Because `best_action(s)` in `hosts/miyoo/screens/chimera_scrapyard.lua` (line 874) returns `pick or 1` both when row 1 is usable and when no action is usable, autoplay must check `actions(s)[pick] and actions(s)[pick].usable` itself; if that row is not usable, autoplay STOPs and shows the menu rather than confirming it. A mid-fight remark from the Dialogue Focus directive pauses the menu, so autoplay reads the remark at the text dwell first, then continues.

### 3.5 Safety: never confirm what cannot be undone

Autoplay NEVER confirms a destructive or irreversible action or prompt. It STOPS, leaves the screen or prompt visible with its safe default highlighted, and waits for a real press of A. This covers both direct-exit rows and confirmation prompts: the `Quit game` row on the title menu (Scene_Screen item 7 / Slice 2, which closes the app directly without a prompt), the `Quit` row on the fight `menu`, the `Save and quit?` (`quit`) prompt, `Start over?` (`sure`), any overwrite of a saved run, and any choice that spends, risks or discards (for example giving up a part). Every such mode carries `autoplay: stop` in `ui.yaml` (or excludes the `Quit` row for `menu`), and tests verify both the `Quit game` row and every destructive prompt. Releasing A stops immediately. Autoplay works across save and continue: the badge state and tier survive `screen.restore`, and a resumed run does not start playing by itself until A is held again.

Per-line fields, optional, in the shape of the file's flow style (matching #338):

```yaml
- {id: wobble.meet, who: wobble, kind: beat, when: meet, once: true,
   pages: [[wobble, "BOO. I am the Scary One."]],
   autoplay: true, beat: long}
```

- `autoplay: <true|false>` keeps #338's reserved scalar boolean shape as is (`autoplay: false` stops autoplay on that line, behaving as `stop`; `autoplay: true` or omitted follows the defaults in section 3.2).
- `beat: long | none` is a separate optional key that adds or removes the longer beat (timing hint only; distinct from #338's visual `emphasis` field).
- Rows without these fields behave as the defaults in section 3.2. Ids never change; no new story text from builders.

### 3.6 Keeping state, goldens

Bump `screen.version` and carry the speed tier, the dwell counter and the paused flag in `screen.restore`. Add a headless frame golden for the AUTO badge on a talk page and on a paused prompt in `hosts/miyoo/tests/golden_scrapyard_autoplay/`. Look at every new frame by eye BEFORE regenerating goldens; goldens are regenerated only on a machine with cargo and checked by a human or the controller, never invented by the builder.

### 3.7 Headless tests with a fake clock

Tests hold A for N frames on the script driver and assert: (a) a page advances only after its dwell; (b) a longer page waits longer, within `min_s` and `max_s`; (c) a held A stops at every `stop` screen and at the destructive prompts, leaving them on screen, AND holding A with the cursor on the `Quit game` row (title menu) or the fight `menu`'s `Quit` row never confirms Quit / never closes the app; (d) releasing A mid-dwell stops at once; (e) L and R while A is held change the tier and the next dwell, and do nothing when A is not held; (f) with a voiced entry the dwell equals its duration plus the beat; (g) on the fight menu the chosen action is the one `best_action` returns only when `actions(s)[pick].usable` is true, and autoplay stops when no action is usable (even though `best_action` returns `1`); (h) save, restore and continue keep the tier. No test reads a real clock or opens a sound device.

## 4. What NOT to do

No auto-confirm of Quit, Start over?, overwrite, spend, risk or discard. No new bot and no change to `logic.lua`, the selector's picking rules, the save format beyond section 3.6, `engine/`, `ts/` or Chimera Wilds frames. No wall-clock timer in the screen. No audio and no audible test; the voiced duration is read from a manifest only. No franchise, film or game name anywhere. No new art outside shapes, text and the existing palette. No new story text. Do not change the Quit game row (the scene-screen and Slice 2 directives own it).

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_autoplay.py tests/test_miyoo_scrapyard_screen.py tests/test_miyoo_scrapyard_story.py tests/test_chimera_scrapyard_dialogue.py
cargo test --offline --manifest-path hosts/pc/Cargo.toml
uv run pytest -q -m "not e2e and not slow"
git status --short -- engine ts games/chimera_scrapyard/logic.lua
```

The device build script is run by the controller on the Tower, not by the builder. Expected: 0 failed, nothing skipped; the last command prints nothing. Golden regeneration only where cargo is present and a human or the controller reviews the frames. Cargo missing: STOP and report; do not hand-edit PNGs.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Claim no device. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] A page advances only after its dwell, counted in frames <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_held_a_advances_after_the_dwell -->
- [ ] Dwell follows text length within the data's min and max <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_dwell_scales_with_text_within_bounds -->
- [ ] Voiced entry sets the dwell to its duration plus a beat; no entry falls back to text <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_voiced_duration_sets_the_dwell -->
- [ ] Boss lines and big events add a longer beat (data-driven and overridable via per-line `beat: long | none`) <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_long_beats_are_longer -->
- [ ] L and R while A is held change the speed tier, and only then <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_l_and_r_change_the_tier_only_while_a_is_held -->
- [ ] AUTO badge shows while running and clears on release <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_auto_badge_shows_and_clears -->
- [ ] Holding A on the move menu plays `best_action(s)` only after checking `actions(s)[pick].usable`, and stops when no action is usable <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_fight_menu_uses_best_action -->
- [ ] Autoplay stops at Quit, Start over?, overwrite and spend or risk prompts, and leaves them on screen <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_autoplay_stops_at_every_destructive_prompt -->
- [ ] Autoplay never confirms the `Quit game` row on the title menu (does not close the app) or the `Quit` row on the fight `menu` <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_autoplay_never_confirms_quit_game_row -->
- [ ] Releasing A stops at once, with no queued press <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_release_stops_immediately -->
- [ ] Every HOLD and reading mode (`menu`, `list`, `targets`, `events`, `story`, `talk`, `howto`, `credits`) and every other mode has an explicit `autoplay` flag in `ui.yaml`, the default is `stop`, `menu` is `stop` or excludes its `Quit` row, and the destructive modes are `stop` <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_every_mode_has_a_flag_and_default_is_stop -->
- [ ] Tier and state survive save, restore and continue <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_tier_survives_restore -->
- [ ] Per-line scalar `autoplay: <true|false>` (matching #338) and separate `beat: long | none` are read from data with defaults <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_line_autoplay_and_beat_fields_come_from_data -->
- [ ] Headless goldens for the badge on a talk page and a paused prompt, viewed by eye first <!-- test: tests/test_miyoo_scrapyard_autoplay.py::test_autoplay_goldens_exist -->
- [ ] Existing dialogue, story and screen tests unchanged and green; the runner's default repeat unchanged; Chimera Wilds frames unchanged

## Report

Test tails; the new golden frames (listed, with who looked); the `--script` strings that hold A through a talk, a fight and a destructive prompt (seed noted); the default values chosen for cps, min, max, beats and tiers; anything cramped at 640x480. Controller afterwards: visual check, regenerate goldens on a cargo machine if needed, try it by hand on a PC in daylight with no audio, review, merge.
