# Scrapyard battle view: a stand-in picture for parts with no battle art, and three small fixes (Size S)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | directive/rfdgamestudio-scrapyard-battle-view-4-screens-directive |
| Depends on | Scrapyard_Battle_View_3_Host_Directive.md, Scrapyard_Battle_View_4_Screens_Directive.md |

**Status log**
- 2026-12-02 · claude-hometower-overseer · none → Draft — written with its implementation, after the laptop overseer chose a code-drawn stand-in before new art; not queued
<!-- queue:end -->

**Base:** the branch of the battle view 4 pull request, which holds the wide, card and impact shots.
Branch from it and open the pull request against it.

**Depends on:** directives `Scrapyard_Battle_View_3` (host) and `Scrapyard_Battle_View_4` (screens).
**Read first:** `AGENTS.md`, `hosts/core/src/battle_art.rs`, `hosts/core/src/shots.rs`,
`hosts/core/src/battle.rs`, `hosts/miyoo/sprites/README.md`, `ts/tools/miyoo-art/palettes.ts`.

## 1. Why this exists

The battle art packages 12 parts. The game has 30 (`games/chimera_scrapyard/data.yaml`): the 18 brand
parts of Trueflame, Icevault and Quicksilver have no battle picture. Today the host reports each as
missing and leaves it out, so a rival wearing them visibly loses parts on screen (a rival with two of
four parts of such a set shows no head and no chest). New art for 18 parts is a larger job; the cheaper
first step is a shape drawn in code for each slot, in the part's brand colours, so that nobody loses a
part and the real pictures can replace the stand-ins one set at a time.

## 2. Scope

New files:

1. `hosts/core/src/battle_fallback.rs` (new): the stand-in shapes and the brand colour table.
2. `tests/test_miyoo_battle_part_fallback.py` (new).
3. `hosts/miyoo/tests/golden_battle_view/wide-stand-in-trueflame.png`, `wide-stand-in-icevault.png`,
   `wide-stand-in-quicksilver.png`, `impact-stand-in-icevault.png` (new frames).

Changed files: `hosts/core/src/battle_art.rs`, `hosts/core/src/lib.rs`, `hosts/core/src/shots.rs`,
`hosts/core/src/battle.rs`, `hosts/core/src/battle_view_tests.rs`, and the golden frames whose pixels
change under 3.3: `hosts/miyoo/tests/golden_battle_view/` and `hosts/miyoo/tests/golden_scrapyard/`.

## 3. The work

### 3.1 The stand-in

A worn part with no entry in the size's `layout.json` is given a stand-in when its id is
`<Brand>_<slot>` with a brand in the colour table and a slot of the body (`head`, `chest`, `left_arm`,
`right_arm`, `left_leg`, `right_leg`). Any other id is reported and left out, as before.

- Geometry comes from the data, not from the code: the stand-in takes the place, the picture size (read
  from the PNG header) and the `middle`, `hand` and `foot` anchors of the first part of that slot, by
  id, in every stance the size lists. So it sits where a part of that slot sits in every pose, the draw
  order of the stance applies, mirroring and the grey of a broken part work as for any part, and the
  host can still aim a blow at it or from it.
- Shape per slot, from signed distances (no random numbers, same pixels every run): head, an ellipse with
  a visor band and a glowing eye; chest, a rounded box with a dark panel and a glowing core; arm, a
  capsule from shoulder to the hand anchor with a fist; leg, a capsule from the hip to the foot anchor
  with a foot. A dark line round every shape, a light rim on the upper left, soft edges.
- Colours are the brand's `light`, `mid`, `dark` and `glow` from `ts/tools/miyoo-art/palettes.ts`,
  repeated in one table in `battle_fallback.rs`; a test keeps the two equal.
- The stand-in is held like a picture (`held`, dropped when the part is no longer worn) and counts in the
  part layer budget; twelve of them in every listed stance stay inside it. It decodes no file.

### 3.2 Tests

- Every one of the 30 part ids in `data.yaml` is drawn, with opaque pixels, in every listed stance of
  `s55` and `s75`, and has an aim point.
- A fight whose rival wears a whole Trueflame, Icevault or Quicksilver set draws all six slots, in
  three stances; the frame is the same on a second run, and taking any one of the six parts off changes
  the frame.
- Twelve stand-ins worn at once stay inside the part budget; an id that is not a brand slot id stays
  missing without an error.
- Golden frames: three wide frames (one rival set each) and one impact frame.

### 3.3 Three small fixes in the wide shot

- The moves grid sits inside the box's edge, so the second row's detail line no longer touches the
  bottom edge; a short cell lifts its detail line to end inside the cell.
- The page count (`n/m`) is drawn on the line above the panel at its right end, not on the box's edge.
- The impact amount is drawn with a dark ring round every glyph, in addition to its shadow, so it reads
  over a yellow part.

Not changed: the plate's variant cut ("Clank 2/4 Stan"). That is the screen's rule from battle view 4
(a plate holds 14 characters; the variant is shortened first), pinned by a screen test; changing it is a
decision for the screen's owner, not part of this directive.

## 4. What NOT to do

No change to screen scripts, `games/`, `engine/`, `ts/`, existing sprites or `approved.json`. No new
picture file, no new crate, no timer. Chimera Wilds frames stay unchanged.

## 5. Verification

```
uv run pytest -q tests/test_miyoo_battle_part_fallback.py tests/test_miyoo_scrapyard_screen.py
cargo test --locked --manifest-path hosts/core/Cargo.toml
cargo clippy --locked --all-targets --manifest-path hosts/core/Cargo.toml -- -D warnings
cargo test --locked --manifest-path hosts/miyoo/Cargo.toml -- --include-ignored
```

The Rust steps run in the build image. Every changed or new golden frame is looked at before it is
committed, and the golden frames are committed apart from the code.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Public repository: no secrets, private names, device addresses or machine paths. No franchise, film or
  game name anywhere. Do not weaken a test. Claim no device.

## 7. Completion criteria

- [ ] All 30 part ids draw <!-- test: hosts/core/src/battle_view_tests.rs::every_part_id_of_the_game_resolves_to_a_sprite_or_a_stand_in_in_every_stance -->
- [ ] Every rival set draws all six slots <!-- test: hosts/core/src/battle_view_tests.rs::a_fight_with_every_rival_set_draws_all_six_slots_and_never_loses_a_part -->
- [ ] Twelve stand-ins inside the budget <!-- test: hosts/core/src/battle_view_tests.rs::twelve_stand_in_parts_worn_at_once_stay_inside_the_part_layer_budget -->
- [ ] Palettes equal the art's <!-- test: tests/test_miyoo_battle_part_fallback.py::test_the_stand_in_palettes_equal_the_art_palettes -->
- [ ] Page count and grid clear the box edge <!-- test: hosts/core/src/battle_view_tests.rs::the_page_count_sits_above_the_wide_panel_and_the_grid_ends_inside_its_edge -->
- [ ] Golden frames viewed and listed; Chimera Wilds frames unchanged

## Report

Test tails; the golden frames added and changed, each described; what the stand-ins look like; the
state of the plate cut.
