# Chimera Scrapyard: Chapters, Beats and Pages, as data (plan)

2026-12-03. Design only. This writes no new story. It says how the game we already have should be laid out so
that the owner can add chapters later by editing data, and it says what already fits and what is missing.
Source: the owner's follow-on in hub mail #849529 ("Chapters -> Beats -> Pages as data, with fights partially
pre-scripted: fixed opening, fixed turning points, player choices between, a scripted ending beat").
Everything here is for all ages: the 36-character, 3-line, 3-page limits in `dialogue.yaml` stay the rule.

Builds on: `docs/design/Scrapyard_Short_Story_MVP_Design.md`, `docs/design/scrapyard_mvp/scenes.yaml`,
`games/chimera_scrapyard/dialogue.yaml`, and the stage fight rules of #343
(`games/chimera_scrapyard/stage_fight.yaml` / `games/chimera_scrapyard/stage_fight.lua`, already merged to `main`; absent on `#369` until `#369` resyncs with `main`).

## 1. The three words

| Word | Means | Today |
|---|---|---|
| Chapter | One stretch of the game with its own people, place and ending. Listed by name in the gallery. | `scenes.yaml` has none (one flat `story:` list). `dialogue.yaml` already numbers people and story talks by `chapter` 1-3. |
| Beat | One thing that happens, in order: a scene, a fight, or a choice. It has a stable id and a title. | A scene (`scene:` with `title` and `chapter` since the gallery work) or a `fight:` row. |
| Page | One screen the player reads: one text box over one picture, or one fight turn's words. | A box in a scene (`boxes:`), and a dialogue talk page `[speaker, line, line, line]`. |

Rule of thumb: a chapter is a list of beats, a beat is a list of pages. Ids never change once shipped, because
the save remembers what was seen (see section 6).

## 2. The data shape (proposed)

One file per chapter, `games/chimera_scrapyard/chapters/<id>.yaml`, read by the same generator that writes
`games/chimera_scrapyard/story_path.lua` today. The picture tool and the game keep reading one source.

```yaml
chapter: 1
title: The Yard
beats:
  - id: opening            # stable id, saved as story.opening
    title: The Fall        # at most 18 letters, shown in the gallery
    kind: scene
    pages: [...]           # exactly today's boxes: who, lines, backdrop, stage, effect
  - id: clank_fight
    kind: fight
    fight: clank           # a foe in stage_fight.yaml
    script:                # section 3
      ending: after_clank  # the beat that follows on win
  - id: after_clank
    kind: scene
    requires: {beat: clank_fight, result: won}
    effects: {take_part: ...}
```

- `requires` and `effects` need **persisted run-save flags** (in `games/chimera_scrapyard/logic.lua` and
  `games/chimera_scrapyard/save/shape.lua`) so a later chapter can ask "did you do X". (`s.flags` in
  `hosts/miyoo/screens/chimera_scrapyard.lua` is a transient screen-only UI table used by `foreground_of` and reset
  to `{}` on `resume`, `new_robot`, and `start_story`, not persisted run-save state.)
- A beat names everything it needs by id (foe, backdrop, part); it holds no rules. Rules stay in
  `games/chimera_scrapyard/logic.lua` / `games/chimera_scrapyard/stage_fight.lua` and their yaml (ADR-025: rules and screen are separate changes).
- Pictures stay drawn by code from the same data (art rules: shapes by code only, no generated art, a visual
  check before `hosts/miyoo/sprites/approved.json` changes).

## 3. Fights that are partly pre-scripted

A fight beat gets a small `script` block that says only *when words or turns are fixed*. The rules decide
everything else. Four parts, as the owner described:

| Part | Meaning | Fits in the data as |
|---|---|---|
| Fixed opening | The first turns always go the same way and the first words are always the same. | The foe's `pattern` in `stage_fight.yaml` already fixes the foe's first turns and stances. Add `opening: [pages]` for words said at the fight's start. |
| Fixed turning points | When a named thing happens, a scripted page runs once. | `on: core_opened`, `on: part_broken`, `on: foe_core_low`, `on: your_core_low`, each with `pages`. `stage_fight.lua` directly emits `core_opened`, `part_broken`, `core_damage` (with `side` and remaining `core`), and `fight_over`; the screen/adapter derives `foe_core_low` and `your_core_low` from `core_damage` crossing a core-HP threshold (against `core_max`). `dialogue.yaml` uses separate player-perspective `situation` keys (`their_core_open`, `your_core_open`, `your_core_low`, etc.) for random pool talks — not identical names, though turning points act like a `once: true` talk that is not random. |
| Player choices between | The player's own cards, targets and blocks decide the turns in between. | Nothing to add: the card choice in the stage fight is the choice. |
| Scripted ending | The last blow always lands as written: the foe yields, the scene that follows always runs. | `script.ending: <beat_id>` (`ending: <beat_id>` inside `script:`), run on `fight_over` when the player won. A loss stays "Try again at that fight, without replaying its scene" (MVP section 7). |

The fight stays winnable and fair: scripted words never change a number, only what is said, and the ending only
decides *which beat comes next*, not who wins.

## 4. What already fits

| Piece | State |
|---|---|
| Scenes as data (`scenes.yaml`): backdrop, stage, boxes, effects, order, fights between scenes | Done. A beat of kind `scene` is today's scene. |
| Generated path (`story_path.lua`) with scene titles and chapters | Done in the gallery-beats PR. |
| Stable ids and a save that remembers what was seen | Done: the record's `heard` set (talk ids and `story.<scene>`), no version change. |
| Dialogue as data with `chapter`, `once`, `kind: story` (`wake`, `first_win`, `chapter_end`, `choice`), page and line limits | Done. Chapters 1-3 already have people and story talks. |
| Situation words for fight events | Done: 18 situations in `dialogue.yaml` (random pool counterpart to turning-point triggers). |
| Fight rules with fixed foe patterns, height, stance, core opening, events | Done on `main` in #343 (`games/chimera_scrapyard/stage_fight.lua` / `stage_fight.yaml`; absent on `#369` until `#369` resyncs with `main`). |
| Gallery listing of seen beats by title and chapter | Done (hidden until seen). |

## 5. What is missing

| Gap | Smallest fix |
|---|---|
| Chapters in the story data (`scenes.yaml` is one flat list; the `chapter` key is a label only) | Split into `chapters/<id>.yaml`, one chapter per file; the generator emits a chapter list and each chapter's beats. No change to what plays. |
| A fight beat can only say "fight this foe, then go on" | Add `script` (section 3) read by the screen; the screen already receives the rules' events. |
| Turning points are random situation talks, not fixed | Add `on:` triggers that name a talk id and play it once, in order, ahead of the random pool. |
| `requires` / `effects` on beats | Persist run `flags` in `logic.lua` / `save/shape.lua` (`s.flags` on the screen is transient UI-only) and add a small evaluator in `logic.lua` with tests. |
| One shared id for page (for "seen page" and the gallery's page counter) | `<beat>.<n>`; the gallery already pages by picture number. |
| Chapter 2 and 3 are dialogue-only; they have no scenes or art | Not ours to write: **no new story content without the owner.** The plan only provides the slots. |
| A chapter-end screen and a way to pick the next chapter (title, Continue) | The save needs `chapter` and `beat` position for Continue alongside persistent run `flags`. The run save (`RUN_VERSION = 1`) already stores `run.story` (including `story.page`); adding `chapter`, `beat`, and `flags` is one run-save version step (`RUN_VERSION` 1 -> 2), with a fixture and migration test (precedent: `RECORD_MIGRATIONS` v1->v4 in `games/chimera_scrapyard/save/shape.lua`). |
| Validator | A build check: every id unique, every `requires` names an earlier beat, every fight exists, every line fits 36 x 3 x 3 and every title fits 18. Like the existing coverage checks. |

## 6. Saving and the gallery

- Seen beats are `story.<beat id>` in `heard` (owner decision, 9:47 PM Dec 3). Renaming a beat id would lose its
  seen state, so ids never change; words and titles can.
- The gallery lists seen beats only, by chapter then title. `SCRAPYARD_DEV.show_all_beats` lists all, for
  development only.
- Run position (`chapter`, `beat`) and persistent run `flags` (for `requires`/`effects`) stay in the run save;
  adding them together is **one save-format step** (`RUN_VERSION` 1 -> 2 in `games/chimera_scrapyard/save/shape.lua`)
  in this plan, and needs the owner's go-ahead because it bumps the run-save version.

## 7. Order of work (each its own small PR, each ends in a build that plays)

1. Chapter files and generator (no behaviour change; the story plays exactly as today). Test: the generated path
   matches the old one.
2. Validator in the build (ids, titles, line limits, fights).
3. Fight `script`: opening words and `on:` turning points, using #343's events. Tests: a seeded fight plays the
   fixed opening, the turning point runs once, a loss does not replay it.
4. `requires` / `effects` evaluator in `logic.lua` with tests; first use is the existing "take the pile driver" step (`story.right_arm_missing`), with cross-chapter persistence wired via step 5's run-save bump.
5. One run-save version step (`RUN_VERSION` 1 -> 2, only with the owner's yes) adding `chapter`, `beat`, and persistent run `flags` so Continue resumes in chapter N and flags survive `resume`.
6. Chapter 2 and 3 scenes: only when the owner supplies or approves the story.

#343 is already merged to `main`; steps 1-3 only need `#366` / `#369` to land or sync with `main` (step 3 reads `stage_fight.lua`'s events).

## 8. Questions for the owner

1. Should the three current fights each get one fixed turning point (for example `on: core_opened`),
   or should fights stay fully free until `script.ending`?
   - Recommendation: Give each current fight one fixed `on: core_opened` turning point (once, ahead of the random pool) so key story beats land while keeping player card choices free until `script.ending`.
2. Should a lost fight re-run the fixed `opening` words, or skip them on retry?
   - Recommendation: Skip the fixed `opening` words on retry after a loss, matching `docs/design/Scrapyard_Short_Story_MVP_Design.md` section 7 ("Try again at that fight, without replaying its scene").
3. May the run save take `chapter`, `beat`, and persistent run `flags` in one version step (`RUN_VERSION` 1 -> 2)
   so Continue can resume in a later chapter and `requires`/`effects` survive `resume`?
   - Recommendation: Yes — bundle `chapter`, `beat`, and persistent run `flags` into one run-save version step (`RUN_VERSION` 1 -> 2 in `games/chimera_scrapyard/save/shape.lua`), following the existing `RECORD_MIGRATIONS` (v1->v4) fixture and migration test precedent.
4. Are the scene titles in the gallery right ("The Fall", "Meet Clank", ...)? They are labels only; change freely.
   - Recommendation: Keep the current titles from `#369` (`games/chimera_scrapyard/story_path.lua`) for now; they are display labels only (never saved as ids) and can be updated in data anytime without touching saves.
