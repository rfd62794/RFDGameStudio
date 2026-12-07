# Scrapyard fight animation smoothing: two selectable effect sets, multi-frame fighter motion, louder music (Size M)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | devin |
| Branch | - |
| Base branch | release/scrapyard-playtest-fixes-1205 |
| Depends on | none |

**Status log**
- 2026-12-06 · claude-laptop · none → Draft — written after the owner's playtest of the installed Miyoo build; not queued
<!-- queue:end -->

**Base:** a builder branches from `origin/release/scrapyard-playtest-fixes-1205` at head `4e0999446070`
(PR #394, unmerged). **This directive must be re-based onto `main` after #394 merges**; until then, do not
branch from `main`, which lacks what this touches.

**Read first:** `AGENTS.md`, `hosts/miyoo/PERFORMANCE.md`, `hosts/miyoo/README.md` (the battle shots and stances
sections), `hosts/core/src/shots.rs`, `hosts/core/src/runner.rs`, `hosts/miyoo/screens/chimera_scrapyard.lua`
(lines 2085-2100, 2780-2870). `Scrapyard_Battle_View_5_Attack_Animations_Directive.md` (Draft, never built) wants
a large TypeScript animation pipeline; this directive is the small host-side step and must not build any of it.

## 1. Why this exists

Owner playtest of the installed Miyoo build, 2026-12-06, verbatim: "It plays fine, it's a good frame, the attack
effects need to be smooth, and work toward smooth multi-frame movement, and less jumpy static image feeling. But it
has great vibes." Asked whether he wanted big and flashy or small and crunchy effects: "We can try all/both
effects." On the music (2026-12-05 and 12-06): "the music sounds nice and clean, just so quiet."

What the code does today (read at head `4e099944`):

- A hit is one still frame. The impact shot is `impact_shot` (`hosts/core/src/shots.rs:385`): both fighters in a
  fixed stance, one burst picture (`art.burst`, `shots.rs:397`, `hosts/core/src/battle_art.rs:467`, files
  `hosts/miyoo/sprites/battle/scene/burst-hit.png` and `burst-glance.png`) and the damage number. No frame
  sequence, no shake, no flash. The wide shot is `wide` (`shots.rs:178`); a fighter is placed once by `fighter`
  (`shots.rs:136`) at `WIDE_ORIGINS` (`shots.rs:30`).
- Motion is stance swaps. Lua picks a stance per side in `stance_of` (`chimera_scrapyard.lua:2782`) and the shot
  in `chimera_scrapyard.lua:2832-2867` (impact when `s.queue[s.at].impact`, line 2840).
- The hook for motion already exists and is unused: `Combatant.clip` (`hosts/core/src/battle_view.rs`) is filled
  by Lua (`clip()` at `chimera_scrapyard.lua:2091`, set at 2186 and 2226) and only printed in the headless log
  (`hosts/core/src/app.rs:173`). `hosts/core/src/battle.rs:124` has the comment "The animation tables to come will
  move each layer here". The renderer never reads it.
- The run loop is event-driven, so nothing animates by itself. `runner::play` (`hosts/core/src/runner.rs:100`)
  draws once per press. The only timed drawing is `reveal` (`runner.rs:51`, steps held `REVEAL_HOLD` = 70 ms,
  `runner.rs:16`, drawn with `host.draw(canvas, Some(shown))` and `front.hold`). A view can ask for `tick`
  (`contract.rs:259`, `host.rs:285`), which sends the screen a `tick` intent whenever no press is waiting; the
  Scrapyard screen sets it only for ladders (`chimera_scrapyard.lua:2858`).

Frame and memory budget, all from `hosts/miyoo/PERFORMANCE.md` (paste, do not look up):

- Goal: a steady 60 frames a second (16.7 ms a frame).
- Draw limits from the battle view design: average / slowest `draw_us` of 20,000 / 40,000 for the wide shot,
  24,000 / 40,000 for the card, 28,000 / 40,000 for the impact frame. In a fight, at most 500 ms to open a card
  (`battle_load`) and 48 MB resident (`battle_mem held_bytes B rss_kb K`).
- Device numbers (stock firmware, `ondemand` governor, menu running, November 29): the copy to `/dev/fb0` with
  `neon` is about 1.9 ms; in the Chimera Wilds screen drawing takes about 10 ms and the bench gives 54 to 56 frames
  a second because the pan waits for the display. A PC run is NOT a device measurement.
- **The bigger `s65` fighters (`WIDE` in `battle_art.rs:25`, the fight shot) have never been measured on the
  device.** Today's numbers come from the Chimera Wilds screen and the PC. Nothing in this directive may claim a
  device figure.

## 2. Scope

In, in this order:

1. `hosts/core/src/shots.rs`, `hosts/core/src/battle_art.rs`, `hosts/core/src/battle_view.rs`,
   `hosts/core/src/runner.rs`, `hosts/core/src/host.rs`, `hosts/core/src/contract.rs` (only what an effect
   frame index and the chosen effect set need), and the tests `hosts/core/src/battle_screen_tests.rs`,
   `hosts/core/src/battle_view_tests.rs`, `hosts/core/src/runner_tests.rs`.
2. `hosts/miyoo/screens/chimera_scrapyard.lua` (send the effect set and the clip to the host; nothing else),
   `games/chimera_scrapyard/ui.yaml` (new key `battle_view.fx`), `tests/test_miyoo_scrapyard_screen.py`.
3. New effect pictures, shapes only, under `hosts/miyoo/sprites/battle/scene/` and the key list for them in
   `hosts/miyoo/sprites/battle/scene/layout.json`, plus any generator script under `hosts/miyoo/scripts/`.
4. `hosts/miyoo/PERFORMANCE.md` (a "Fight effects" section: how to measure, limits, device figures marked
   "pending").
5. The music level (item 3 of "The work"): only the file that starts music playback on the device, if one exists
   in this checkout.

## 3. The work

Do the items in order. Commit after each. Item 2 must not start until item 1 passes its tests.

### 3.1 Two selectable effect sets (the first goal)

Short, multi-frame hit effects, in two sets chosen by one setting so the owner can compare them on the device:

- `flashy`: big bursts that grow and fade over 4 to 6 frames, a screen flash (a few frames of a lightened
  frame), and a screen shake (offset the whole scene a few pixels, decaying).
- `crunchy`: small tight impact sparks at the contact point over 3 to 4 frames, with a one-frame hit stutter (hold
  the struck fighter's pose one extra step) and no flash and no shake.

The setting is `battle_view.fx` in `games/chimera_scrapyard/ui.yaml`, value `flashy` or `crunchy`, **default
`flashy`**. It is content, so the owner can change it on the device without a new binary. Lua passes it to the
host in the battle view (add one optional field to `Battle`, read in `battle_view.rs` like its neighbours). A
missing key is an error at game start with the same message shape the existing keys use
(`battle_view.fx`), exactly as `tests/test_miyoo_scrapyard_screen.py:2732` checks for the other keys. An unknown
value is also an error naming the two allowed values. Both sets also honour a reduced-motion rule: no shake and no
flash if `battle_view.reduced_motion` is true (add it, default false).

Play the effect as a sequence of frames, the way `reveal` already does (`runner.rs:51`, a counted range of
steps each drawn then held), not by adding a general clock: when the view is an impact shot, the loop draws the
effect frames `1..=N` with `host.draw`, passing the frame index down to `shots::plan` (extend the `shown`
argument path used by `reveal`; `Host::draw` is at `host.rs:432`), then draws the settled frame. Frame holds are
constants next to `REVEAL_HOLD`. Presses made during an effect wait for the loop to ask for them, as they do in a
reveal. The effect must be skippable by the next press without stalling input for more than one frame hold.
Effect pictures are looked up by name and frame (`burst-hit-flashy-1`...), found through the existing
`scene_entries` mechanism (`battle_art.rs:131`, `burst()` at 467); a missing picture means that frame is skipped,
never a crash.

Art rules, HARD: shapes only, drawn by a script in `hosts/miyoo/scripts/` from rectangles, circles, lines and
polygons. **No AI-generated or imported picture.** Keep the existing palette and look; same format and same
`layout.json` conventions as `burst-hit.png`. All-ages: sparks and bursts only, nothing gory.

### 3.2 Smooth multi-frame fighter motion (the second goal)

Between the existing stance pictures, add timing-driven in-between motion without new art per frame: for the
lunge (attacker moves toward the target and back), the recoil (defender pushed back and settling) and idle
breathing (a one or two pixel rise and fall of the fighter's floor point), compute a per-frame offset from the
clip name that Lua already sends (`Combatant.clip`, values include `skill`, a move clip, `hit`, `part_destroyed`,
`victory`, `faint`; see `chimera_scrapyard.lua:2091-2100`) and the frame index, then apply it where the figure is
placed: `fighter` (`shots.rs:136`) and the wide origin. Existing stance pictures stay the keyframes; this adds only
offsets, so the look and every stance mapping in `ui.yaml` `battle_view.stances` stay as they are. Offsets are a
small table of integers in code (a few frames each), not a rule, and the renderer still knows no rule. Idle
breathing needs a view that asks for `tick` while a fight is being shown (today only ladders do); if you add it,
it must send `tick` only while the wide shot is on screen and settled, and stop during effects and text reveals.

### 3.3 A measurement step and a cap (required, because s65 was never measured)

- Add a bench-able way to draw each effect frame on the wide and impact shots, so the existing command in
  `hosts/miyoo/PERFORMANCE.md` ("Measuring the battle shots": `--bench 600` with a script reaching the shot)
  reports `draw_us` for an effect frame. Document it in the "Fight effects" section of `PERFORMANCE.md`.
- Add hard caps as named constants with a test each: at most 6 effect frames per hit, at most 2 extra effect
  pictures composed per frame, and the `s65` fighters never blended more than they are today (no new per-pixel
  blending of the whole figure; bursts and flashes may blend, a flash is a row-filled lighten, not a per-pixel
  call). Shake is an offset of the existing scene, not a second scene copy.
- Limits to hold an effect frame to are the existing ones above (20,000 average and 40,000 slowest for the wide
  shot, 28,000 and 40,000 for the impact frame; 48 MB resident). Record the PC `draw_us` you get, labelled as PC
  numbers. In `PERFORMANCE.md` add a table row per effect set with the device column left as "pending device
  measurement". **Do not claim a device figure.** A figure over a limit is reported, not hidden by raising the
  limit; if a set cannot meet the limits on the PC, reduce its frames and report.

### 3.4 Raise the music to the proven default (the third goal)

Facts, pasted because you cannot read them elsewhere. On the stock Miyoo, `audioserver` owns the sound device.
Raw audio is played by writing 48 kHz stereo signed 16-bit samples in 4096-byte blocks into the pipe
`/tmp/audio_fifo_server`. Its output is fixed 48000 / S16 / stereo. The server's own volume is changed through
the same server's control pipe with a 24-byte request: int32 command, 16 bytes of value, int32 argument length 4
(speed is `C0045002`, channels `C0045006`; the volume command is cmd -1, and the owner heard -18 dB, then -12,
then -6, setting it back to -41 after a test). The owner heard three steps in a tone test, amplitude / server
volume `.10/-18`, `.35/-12`, `.60/-6`, and said the last is clearly audible; **the proven audible default is tone
amplitude 0.60 with the server at -6 dB**. On 12-06 he said the demo's music is "so quiet". The menu process
(`MainUI`) also writes that pipe while it runs, which makes playback patchy; the app runs with the menu stopped.

Do this: find in this checkout the single place that starts music playback or sets its level (search
`hosts/miyoo/package/` including `launch.sh`, and `hosts/miyoo/src/` for `audio`, `fifo`, `music`, `volume`). As of
this directive's base no such code exists: a search of `hosts/` finds only `hosts/miyoo/scripts/music_sketch.py`,
which writes a 22,050 Hz WAV, and `launch.sh` starts no audio. **If you find no playback path, do not write one,
do not search outside the worktree and do not hunt: skip this item, write in the Status row that the music
playback lives outside this repo, and report that.** If you do find one, raise its level to the proven default
above (a named constant, not a magic number), and add a test or a documented check for the value.

## 4. What NOT to do

- No install to the device, no flash, no telnet, no touching any device. The owner A/Bs on the device afterwards.
- No merge, no push to main or to the release branch, no deploy, no history rewrite. Branch and push your own
  `directive/...` branch only if the queue tells you to.
- No change to story pages or story scene logic: nothing under `games/chimera_scrapyard/dialogue.*`, `lore.yaml`,
  `hosts/miyoo/scripts/story_art.py`, `title_art.py`, `world_map_art.py`, and no change to `logic.lua`,
  `data.yaml`, `engine/`, or any rule or outcome. Effects and motion are presentation only.
- No redesign: keep the existing frame, layout, palette, header, panel, bars and stance mapping.
- No AI-generated or imported art. No sprite or art taken from any other game or film. No new picture of a body
  part: only effect pictures (sparks, bursts, flashes).
- No general animation engine and none of `Scrapyard_Battle_View_5` (no TypeScript, no `ts/` change, no `tools/`
  baker).
- No change to the `hosts/pc` or `hosts/web` crates beyond what compiling against `hosts/core` forces.
- Protected repos (TeleseroAdminSuite2026, DialerListPulse) are out of bounds, always.
- No new dependency and no change to any `Cargo.lock`. `--locked` must keep passing.

## 5. Verification

Python is 3.12 under `uv` (`uv run python --version` prints `Python 3.12.12`). The commands below were run on the
base head and passed before this directive was written: `uv run pytest -q tests/test_miyoo_scrapyard_screen.py` gave 187 passed (about 8 minutes, so run it once, at the end); `cargo test --locked --manifest-path
hosts/core/Cargo.toml battle` gave 32 passed, 0 failed, 1 ignored (about 48 s), and `cargo test --locked
--manifest-path hosts/miyoo/Cargo.toml --test scrapyard --test battle_sprites` ended 11 passed, 0 failed (about
150 s). Run the narrow set, each from the worktree root:

```
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
cargo test --locked --manifest-path hosts/core/Cargo.toml battle
cargo test --locked --manifest-path hosts/core/Cargo.toml runner
cargo test --locked --manifest-path hosts/miyoo/Cargo.toml --test scrapyard --test battle_sprites
git status --porcelain -- engine games/chimera_scrapyard/logic.lua games/chimera_scrapyard/data.yaml
```

Expected: 0 failed, no new skips; the last prints nothing. The full suite runs at merge, not here. Golden frames
under `hosts/miyoo/tests/golden_battle_view/` change only with `UPDATE_GOLDEN=1`, only for frames that should
change, and every changed frame is looked at and listed. Visual check, required before claiming done: render the
effect frames of both sets to PNG with the headless runner or the golden test and view them; confirm shapes only,
nothing outside the frame, nothing gory. Docker or a cached crate missing: STOP and report; do not install.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the working directory. Do not search, glob or hunt for something missing: STOP and write
  why in the Status row.
- Commit only on your directive branch. No push to main, no merge, no deploy, no history rewrite.
- Create no scratch or debug files; if one is needed it goes under `.devin-scratch/` and stays.
- Do not weaken or delete a test; 0 failed and no new skips.
- Public repository: no secrets, private names, device addresses or machine paths in anything you write.
- Status row: set Review only when every box in section 7 is met. If a tool call is genuinely blocked, stop and
  write why in the Status row.

## 7. Completion criteria

- [ ] `battle_view.fx` is read from `ui.yaml`, default `flashy`; a missing key or unknown value is a named error <!-- test: tests/test_miyoo_scrapyard_screen.py -->
- [ ] Both effect sets play multi-frame on a hit, and a press skips the rest within one frame hold <!-- test: hosts/core/src/runner_tests.rs -->
- [ ] `crunchy` has no flash and no shake; `reduced_motion` removes both from `flashy` <!-- test: hosts/core/src/battle_screen_tests.rs -->
- [ ] Lunge, recoil and idle breathing offsets follow the clip and frame, stance pictures unchanged <!-- test: hosts/core/src/battle_screen_tests.rs -->
- [ ] The frame and picture caps are constants with a test each <!-- test: hosts/core/src/battle_view_tests.rs -->
- [ ] `PERFORMANCE.md` has the "Fight effects" section with PC figures labelled PC and the device column "pending"
- [ ] Music level raised to tone amplitude 0.60 and server -6 dB where playback exists, or the Status row says it is outside this repo
- [ ] Changed golden frames viewed and listed; effect frames of both sets viewed
- [ ] The narrow commands in section 5 end with 0 failed

## Report

Test tails (the real last lines of each command); effect frame names and the golden frames you changed; PC
`draw_us` average and max for each effect frame on the wide and impact shots, labelled as PC numbers; whether the
music playback path was found, and where. Controller afterwards: visual check, review, rebase onto `main` after
#394 merges, full suite, package, then the device measurement of the `s65` fighters and effects and the owner's
on-device A/B of `flashy` against `crunchy`.
