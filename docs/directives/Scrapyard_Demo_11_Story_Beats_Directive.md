# Scrapyard demo 11: story beats and one beat format (Size M)

**Draft.** Not queued, approved or dispatched. Milestone M3 or later; rules and data only.

**Depends on:** `Scrapyard_Demo_4_Content_And_Parts_Directive.md` merged (it owns the content
generator and edits `logic.lua` and `systems.yaml`; both are touched here, so never together).
**Base branch:** `main` after it. If `scripts/scrapyard_content.py` is missing, STOP and write why.

**Read first:** `AGENTS.md`,
`docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md` (sections 4, 8 and **15**, the
proposal this directive builds; its sample file is the placeholder text), `engine/systems/tutorial.lua`
and `tests/test_tutorial_system.py` (the text box layer, `when` matching, hints; reference, read only),
`games/chimera_scrapyard/logic.lua`, `engine/systems/combat.lua` (`lcg_mix`),
`archive/rpgCore/src/shared/narrative/state_tracker.py` (the flag idea; read only, not imported).

## 1. Why this exists

Owner, November 29, 2026 (through the laptop overseer): story beats for the demo, as YAML, shown with
the existing text box, skippable, never blocking the demo bot, replayable from the seed, and one
Studio beat format for story, tutorial captions and the demo attract reel. Today the tutorial script
is a Lua table with its own shape, and there is nowhere to say "when this happens, show this".

Only the shape of an ordered beat list with a line, a duration, a clip range and sequence-level
settings was adapted from a private video pipeline. No code, path, name or data from it is copied;
everything is rewritten in Lua. Do not read or cite that pipeline.

## 2. Scope

New files:

1. `engine/systems/beats.lua` <!-- new: engine/systems/beats.lua -->  generic, game-neutral
2. `games/chimera_scrapyard/story.yaml` <!-- new: games/chimera_scrapyard/story.yaml -->  the sample
   of design section 15.5, with `status: proposal`
3. `games/chimera_scrapyard/story.lua` <!-- new: games/chimera_scrapyard/story.lua -->  generated,
   committed (one global `SCRAPYARD_STORY`)
4. `tests/test_beats_system.py` <!-- new: tests/test_beats_system.py -->
5. `tests/test_chimera_scrapyard_story.py` <!-- new: tests/test_chimera_scrapyard_story.py -->
6. `ts/tests/test_scrapyard_story_fengari.ts` <!-- new: ts/tests/test_scrapyard_story_fengari.ts -->

Edited files: `scripts/scrapyard_content.py` (also emits and checks `story.lua`),
`games/chimera_scrapyard/logic.lua` (thin story functions only), `games/chimera_scrapyard/systems.yaml`
(add `beats` to `engine_systems`, `story.lua` to `lua_files`).

## 3. The work

1. **Format.** Exactly the table of design section 15.2: file keys `format`, `kind` (`story`,
   `tutorial`, `reel`), `status`, `title`, `speakers`, `music`, `stack`, `beats`; beat keys `id`,
   `when`, `requires`, `forbids`, `sets`, `once`, `speaker`, `lines`, `advance`, `show`, `point`,
   `sound`, `voice`. `sound`, `voice` and `music` are strings or small tables passed through
   untouched; **no voice or sound is built**. Unknown beat keys are ignored.
2. **`beats.lua`**, pure, Lua 5.3/5.4 subset, no I/O, no clock, no `math.random`:
   - `beats_check(file)` returns a list of problems, empty when valid: unknown kind or trigger,
     duplicate or empty id, a line over 36 characters, more than 3 lines (more than 2 when a speaker is
     named), unknown speaker, `requires` naming a flag no beat sets, `advance` of an unknown shape,
     `show.replay` with `from_turn` above `to_turn`, a `tutorial` or `reel` beat carrying `when`.
   - `beats_new(file, seed)`, `beats_next(b, trigger, ctx)` returns `{state, shown}`: the beats whose
     `when` matches (every named key equals the trigger or `ctx` value, as tutorial hints match),
     whose `requires` are all set and `forbids` none set, and which are not spent when `once`; in
     file order; flags from `sets` are applied after the whole list is chosen so order inside one
     trigger cannot change the result.
   - `beats_skip(b)` marks every beat spent and applies every `sets`, in file order, exactly as if
     all had been shown.
   - `beats_stack(lines, n)` is the sliding window: the last `n` lines (default 3), joined in order.
   - `beats_view(beat, speakers)` returns the table the tutorial box already draws:
     `{id, mode = "say", lines, point}`, the speaker's shown name as the first line.
   - `beats_from_tutorial(script)` turns a `tutorial.lua` script into a `kind = "tutorial"` file:
     `say` steps `advance = "press"`, `choose` steps `advance = {choice = allow}`, `point` kept.
     Read only: `tutorial.lua` is not edited.
3. **Story functions in `logic.lua`** (the game's rules, thin): `story_new(seed)` loads
   `SCRAPYARD_STORY`; `story_next(story, trigger, ctx)`; `story_skip(story)`. Triggers are the closed
   list `run_start`, `ladder_chosen`, `rung_reached`, `before_final_foe`, `set_completed`, `win`,
   `loss`. Rung and ladder values come from `ctx`; no rule here reads a run, a zone or a map.
   A helper `story_set_completed(parts)` is true when all six fitted parts share one `brand`
   (proposal; design open question 3).
4. **Never blocks the bot.** Story state is a separate table. `new_run`, `generate_foe`, `begin_fight`,
   `take_turn`, `salvage`, `equip` and every simulation neither read nor write it. Nothing in the
   rules waits for a beat.
5. **Replay from the seed.** `story_new(seed)` is a pure function of the file and the seed; beat
   choice is a pure function of the file, the seed and the ordered triggers. No beat uses randomness
   in this directive. A `show.replay = {seed, from_turn, to_turn}` beat is data only: its range must
   lie inside the fight that seed produces under the greedy policy (tested), and a host later replays
   it with the existing rules.
6. **Generator.** `scripts/scrapyard_content.py` also converts `story.yaml` to `story.lua` with sorted
   keys and stable output, and `--check` fails when the committed file differs.
7. **Title.** `story.yaml` carries `title: "Chimera Mech Scrap Crawl"`. `data.yaml` keeps
   `game.id: chimera_scrapyard` and its present name; no id, folder, registry or test fixture is
   renamed, and the shown title is never an id. `scrapcrawl` is not touched.
8. **Content rules for the story file.** `status: proposal` stays until the owner approves the text;
   this directive does not set `approved`. No other people: speakers are log, core, memory, handler (a picture), rebel (a signal) and you. The only names
   are the sample's. Nothing is taken from any other work, and no other work is named in any file,
   test, comment or commit message.

## 4. What NOT to do

No screen, host, Rust, TypeScript or art change (the screen hook that draws a beat in the tutorial
box, the skip control and the wiring of triggers from run events are a later Miyoo directive, not
written here). No new battle rule, effect or event. No edit to `engine/systems/tutorial.lua`, to
the tutorial script, to `data.yaml` part data, to the pinned fixtures or to Chimera Wilds. No voice,
sound or music playback. No timers. No change to any existing game id.

## 5. Verification

Python on the PATH here may be only the Windows Store stub: tests start Lua through `sys.executable`
(never a bare `python`), and the repository's own interpreter is
`C:\GitHub\RFDGameStudio\.venv\Scripts\python.exe` (or `uv run`). Do not run the whole suite.

```
uv run python scripts/scrapyard_content.py --check
uv run pytest -q tests/test_beats_system.py tests/test_chimera_scrapyard_story.py tests/test_tutorial_system.py tests/test_chimera_scrapyard.py
cd ts && npx vitest run tests/test_scrapyard_story_fengari.ts
```

Same commands without `uv`: replace `uv run` by `C:\GitHub\RFDGameStudio\.venv\Scripts\python.exe -m`
(so `... python.exe -m pytest -q ...`; for the script, `...python.exe scripts/scrapyard_content.py --check`).

Expected: all pass, 0 failed, nothing skipped (a skipped fengari test counts as a failure).

Acceptance tests, by name:

`tests/test_beats_system.py`
- `test_valid_story_file_has_no_problems`
- `test_check_rejects` (parametrized: unknown trigger, duplicate id, line over 36, four lines,
  three body lines with a speaker, unknown speaker, requires a flag nothing sets, bad advance,
  replay range reversed, `when` inside a tutorial file)
- `test_beats_new_and_next_do_not_mutate_input`
- `test_next_matches_trigger_and_filters`
- `test_requires_and_forbids_use_flags_set_by_earlier_beats`
- `test_once_beat_is_not_shown_twice`
- `test_sets_apply_after_the_whole_trigger_is_chosen`
- `test_skip_equals_showing_everything` (same flags and spent beats)
- `test_stack_window_keeps_last_n_lines`
- `test_view_has_the_say_shape_with_speaker_first_line`
- `test_same_file_seed_triggers_same_result`
- `test_from_tutorial_adapter_keeps_text_and_choice_locks` (a small inline script; no edit to
  `tutorial.lua`)
- `test_only_named_globals_defined`

`tests/test_chimera_scrapyard_story.py`
- `test_story_yaml_is_valid_and_status_is_proposal`
- `test_story_covers_all_seven_triggers`
- `test_story_lua_matches_yaml` (drift)
- `test_every_story_line_fits_the_text_box` (36 characters, at most 2 body lines)
- `test_game_id_unchanged_and_title_is_set` (`chimera_scrapyard`; `scrapcrawl` untouched)
- `test_bot_run_is_identical_with_and_without_story` (greedy policy over at least 50 seeds: equal
  event logs and final states)
- `test_story_calls_never_change_the_run`
- `test_replay_from_seed_same_beats_and_flags`
- `test_replay_range_lies_inside_the_seeded_fight` (for each `show.replay`, if present)
- `test_set_completed_needs_six_parts_of_one_brand`
- `test_skip_never_blocks_progress`

`ts/tests/test_scrapyard_story_fengari.ts`
- `story beats give the same shown list and flags on fengari and lupa` (fixed seed and trigger list)

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree. Do not search for a missing file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Portable Lua for 5.3 and 5.4; no `math.random`. No new dependency; scratch only in `.devin-scratch/`.
- Public repository: no secrets, private names, device addresses or machine paths.
- Do not weaken a test to get a pass. Merging waits for 0 failed.
- Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] `beats.lua`, generator extension, `story.lua` committed and drift-checked
- [ ] Story, tutorial adapter and reel kinds all validate with one `beats_check`
- [ ] Bot run identical with and without story
- [ ] Replay from the seed and skip proven
- [ ] Native and fengari tests pass; `status: proposal` still set

## Report

Pull request body: test tails, the beat table (id, trigger, flags), the open questions of design
section 15.7 still open, anything in the sample that needed shortening.

## 8. Premise and three acts (proposal, revised November 29, 2026; owner changed the story)

Read design section **15.8 to 15.15** before the work. It adds to the sample file and changes no
rule. The reveal is the end of Act 1 (Rust Yard), not late on Slag Row. In this directive:

1. `story.yaml` carries the beats of 15.13 (lines L01 to L44, the three acts) in addition to the 15.5
   sample; `wake` uses L01 and L02. Speakers: `log`, `core`, `memory`, `handler`, `rebel`, `you`.
   `status: proposal`.
2. The triggers of 15.10 use only the seven existing triggers. `beats_new` and `beats_next` need no
   change. The caller passes `ladder`, `rung` and `top` in the context for `win` and `loss`.
3. `show` may carry `{handler: "solid"}`, `"flicker"` or `"gone"`; it is data, passed through
   untouched. No handler art, screen or host change in this directive (a later Miyoo directive).
4. A flag set by a beat applies only after the whole trigger moment is chosen, so a beat that needs
   another beat's flag must sit on a different trigger moment. `beats_check` already reports a flag
   required but never set; the story test below also checks the acts chain.
5. Extra tests, by name, in `tests/test_chimera_scrapyard_story.py`:
   - `test_one_flashback_per_ladder` (the `crash_*`, `rig_*` and `face_*` beats fire on one rung each)
   - `test_reveal_is_end_of_act_one` (`unmask_*` fire on a Rust Yard win with `top: true`)
   - `test_acts_chain_through_flags` (`act1_done`, `act2_done`, `handler_gone`, `answer_seen`)
   - `test_skip_leaves_every_act_flag_set`
   - `test_story_uses_no_trigger_outside_the_seven`
   - `test_handler_variants_are_only_solid_flicker_gone`
   - `test_story_has_no_name_of_a_person_or_another_work` (a short banned-word list kept in the test)
