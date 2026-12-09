# Scrapyard dialogue focus: spotlight, speech panel, face-off and menu pause (Size M)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | main |
| Base commit | bd04373119f696abc6c6cdf28df6415dbf45c071 |
| Depends on | Scrapyard_Dialogue_Selector_And_Speech_Pages_Directive.md, Scrapyard_Battle_View_3_Host_Directive.md, Scrapyard_Battle_View_4_Screens_Directive.md |

**Status log**
- 2026-12-02 · claude-hometower · none → Draft — owner feedback: "The Before Fight and Mid-Fight Dialogue will need some polish, there needs to be a focus to draw the Player's attention better." Design from the laptop overseer; not queued
<!-- queue:end -->

**Base:** a builder branches from `main` after the selector (`games/chimera_scrapyard/dialogue.lua`, `dialogue.yaml`, `talks.lua`, `scripts/scrapyard_dialogue.py`) is on it. The selector pull request #329 was closed, but its files are on `main`; if `dialogue_pages` is missing from `games/chimera_scrapyard/dialogue.lua`, STOP and write why.

**Depends on:** the dialogue selector (above), `Scrapyard_Battle_View_3` (host) merged, and `Scrapyard_Battle_View_4` (screens: card and wide fight) merged or built alongside, with this directive started only after BV3 merges. **Builder order in `hosts/miyoo/screens/chimera_scrapyard.lua` (one builder per file area, never two at once):** Slice 2 -> BV3/BV4 -> this directive -> Hold-A autoplay -> voiced lines. If another builder holds that file, STOP and report.
**Read first:** `AGENTS.md`, `games/chimera_scrapyard/dialogue.lua` (`dialogue_pages`), `games/chimera_scrapyard/dialogue.yaml` (talk rows, `limits`), `scripts/scrapyard_dialogue.py`, `hosts/miyoo/screens/chimera_scrapyard.lua`, `games/chimera_scrapyard/ui.yaml`, `hosts/core/src/battle_view.rs`, `tests/test_miyoo_scrapyard_screen.py`, `hosts/miyoo/tests/golden_scrapyard/scenario.txt`.

## 1. Why this exists

Owner feedback: "The Before Fight and Mid-Fight Dialogue will need some polish, there needs to be a focus to draw the Player's attention better." Today a line is text under the picture; nothing says who speaks or where to look, and a mid-fight line competes with the move menu. This directive adds focus using shapes and palette only: no audio, no new art.

## 2. Scope

1. `hosts/miyoo/screens/chimera_scrapyard.lua` (shared file, see the builder order above)
2. `games/chimera_scrapyard/ui.yaml` (one new top key, `dialogue_focus`)
3. `games/chimera_scrapyard/dialogue.yaml`, `scripts/scrapyard_dialogue.py`, `games/chimera_scrapyard/talks.lua` (per-line fields only, section 3.5; regenerate `talks.lua` with the script)
4. `tests/test_miyoo_scrapyard_focus.py` <!-- new: tests/test_miyoo_scrapyard_focus.py -->
5. Golden frames in `hosts/miyoo/tests/golden_scrapyard_focus/` <!-- new: hosts/miyoo/tests/golden_scrapyard_focus -->
6. `hosts/miyoo/tests/golden_scrapyard/scenario.txt` and `hosts/miyoo/README.md`

## 3. The work

### 3.1 Speaker spotlight

While a page is shown and its line has `focus: speaker`, the speaking creature is drawn in full colour and the other side is drawn dimmed 30 to 40 percent by swapping to a dimmed palette (a palette dim, no alpha blend: the Miyoo does not blend). Each new page gives the speaker a 2 to 4 frame pop or bounce (a vertical offset table in `ui.yaml`). `focus: both` draws both in full colour; `focus: none` changes nothing. A page whose speaker is not a fighter (Handler, You) dims neither side. The dim percent and the offsets are data in `ui.yaml`, not literals in the script.

### 3.2 Speech panel

A bordered box anchored near the speaker with a tail pointing at them; a name tag in the speaker's colour (colour per person comes from `ui.yaml`, with one default); the text is revealed a few characters per frame. A skips to the end of the page, a second A advances. A small bouncing "press A" marker sits at the panel corner. The existing "Press A (n of N)" line stays where it is, below the panel. Page limits stay the data's (`limits` in `dialogue.yaml`: 3 lines of 36 characters); the panel must fit them at double size without clipping. Panel, border, tail and marker are rectangles and triangles, nothing else.

### 3.3 Mid-fight lines pause the menu

A mid-fight remark opens over a dimmed backdrop (same palette dim as 3.1) and the move menu is not drawn live behind it. On the last page the screen returns to the menu with the cursor, page and scroll exactly where they were; save, restore and `screen.restore` carry the paused state. No move can be chosen while a line is shown. At most one remark per three turns stays the selector's rule; nothing here changes it.

### 3.4 Pre-fight face-off

Before the first pre-fight line, the two fighters slide to their marks over a short fixed number of frames, hold 6 to 8 frames, then the line plays. It reuses the wide-fight screen of BV4 (sprites, arena, `shot = "wide"`); no new host field beyond what BV3 provides. The beat is frame-counted, never a wall-clock timer, so it is the same in the headless run and on the device. Skipping with A during the slide jumps to the hold.

### 3.5 Data (per-line fields)

Each talk row may carry, beside its pages, an optional `page_fx` list with one entry per page (shape shown in the file's existing flow style):

```yaml
- {id: wobble.meet, who: wobble, kind: beat, when: meet, once: true,
   pages: [[wobble, "BOO. I am the Scary One."]],
   page_fx: [{focus: speaker, emphasis: pop}]}
# optional, RESERVED, read but not acted on here:  voice: <id>   autoplay: <true|false>
```

- `focus: speaker | both | none` (default `speaker` mid-fight and pre-fight, `none` elsewhere).
- `emphasis: shake | pop | none` (default `pop`; `shake` is a short horizontal offset table on the speaker, also data).
- `voice` and `autoplay` are reserved optional fields owned by two sibling directives (`Scrapyard_Voiced_Lines`, `Scrapyard_Hold_A_Autoplay`, being drafted separately). This directive only keeps them legal and preserved: the generator and the screen accept them, pass them through, and ignore them. It does NOT implement audio or autoplay.
- Rows without `page_fx` behave as today plus the defaults above. Ids never change (the save remembers what was heard). No new story text from builders.

### 3.6 Keeping state, goldens

Bump `screen.version` and carry the focus state (current page, reveal count, paused menu cursor) in `screen.restore`. Add a headless frame golden for one pre-fight line (face-off hold, then the panel) and one mid-fight line (dimmed backdrop, panel) in `hosts/miyoo/tests/golden_scrapyard_focus/`. Look at every new frame by eye BEFORE regenerating goldens; goldens are regenerated only on a machine with cargo and checked by a human or the controller, never invented by the builder.

## 4. What NOT to do

No audio of any kind. No franchise, film or game name anywhere. No new art outside shapes and the existing palette. No host change beyond what BV3 provides (`hosts/core` is not edited). No change to `logic.lua`, the selector's picking rules, the save format beyond section 3.6, `engine/`, `ts/` or Chimera Wilds frames. No timer. No new story text. Do not implement `voice` or `autoplay`; do not draft their directives.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_scrapyard_focus.py tests/test_miyoo_scrapyard_screen.py tests/test_chimera_scrapyard_dialogue.py
cargo test --locked --manifest-path hosts/pc/Cargo.toml
uv run pytest -q -m "not e2e and not slow"
git status --porcelain -- hosts/core engine ts games/chimera_scrapyard/logic.lua
```

The device build script (`hosts/miyoo/scripts/build.ps1 -Test -Package -Game chimera_scrapyard`) is run by the controller on the Tower, not by the builder. Expected: 0 failed, nothing skipped; the last command prints nothing. Golden regeneration (`-UpdateGolden`) only where cargo is present and a human or the controller reviews the frames. Docker or cargo missing: STOP and report; do not hand-edit PNGs.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test. Claim no device. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Speaker full colour, other side dimmed by palette <!-- test: tests/test_miyoo_scrapyard_focus.py::test_speaker_is_lit_and_the_other_side_dimmed -->
- [ ] Pop on each new page <!-- test: tests/test_miyoo_scrapyard_focus.py::test_each_new_page_pops_the_speaker -->
- [ ] Panel, tail and name tag fit the data limits <!-- test: tests/test_miyoo_scrapyard_focus.py::test_panel_fits_three_lines_of_36 -->
- [ ] Text reveals per frame; A skips then advances <!-- test: tests/test_miyoo_scrapyard_focus.py::test_a_skips_to_the_end_then_advances -->
- [ ] Mid-fight line pauses the menu and restores the cursor <!-- test: tests/test_miyoo_scrapyard_focus.py::test_mid_fight_line_restores_the_menu_cursor -->
- [ ] Pause survives save and restore <!-- test: tests/test_miyoo_scrapyard_focus.py::test_paused_menu_survives_restore -->
- [ ] Face-off slides, holds 6 to 8 frames, then speaks <!-- test: tests/test_miyoo_scrapyard_focus.py::test_face_off_holds_then_the_line_plays -->
- [ ] `focus` and `emphasis` are read from data with defaults <!-- test: tests/test_miyoo_scrapyard_focus.py::test_focus_and_emphasis_come_from_data -->
- [ ] `voice` and `autoplay` are kept and ignored <!-- test: tests/test_miyoo_scrapyard_focus.py::test_reserved_fields_pass_through_unused -->
- [ ] Headless goldens for one pre-fight and one mid-fight line, viewed by eye first <!-- test: tests/test_miyoo_scrapyard_focus.py::test_focus_goldens_exist_for_both_lines -->
- [ ] Existing dialogue and screen tests unchanged and green; Chimera Wilds frames unchanged

## Report

Test tails; the new golden frames (listed, with who looked); the `--script` strings that reach a pre-fight line and a mid-fight line (seed noted); anything cramped at 640x480. Controller afterwards: visual check, regenerate goldens on a cargo machine if needed, review, merge.
