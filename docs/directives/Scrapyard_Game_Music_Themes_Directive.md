# Scrapyard music: three looping chiptune themes in the game (Size M)

**Owner's words (Robert, 2026-12-09):** "I don't need Menu Music, these should be in the game as short
looping tracks, there's at-least 2 or 3 different themes within." and "I welcome Open Source Music, as
well as Free Sheet Music that we can compile into ChipTune types".

**Order:** sound is step 4 of the owner's plan of 2026-12-09. It comes after fight animation smoothing, the
chapter content tool and the timing-test scene (step 3, no directive yet: it needs the owner's OK for story text).

**Read first:** `AGENTS.md`, `docs/design/Scrapyard_Data_First_and_Title_Music_Design.md`,
`studio/music/README.md` (present after step 0), `hosts/miyoo/README.md`, `hosts/core/src/runner.rs`,
`hosts/core/src/contract.rs`, `hosts/miyoo/src/main.rs`, `hosts/miyoo/src/device.rs`,
`hosts/miyoo/package/App/RFDStudio/launch.sh`, `hosts/miyoo/scripts/build.ps1`.

## 1. Why this exists

- The game is silent. `hosts/miyoo/src` has `device.rs`, `keys.rs`, `main.rs` and no audio code.
- Songs as YAML already exist (`studio/music`, PR #308, open), but nothing plays them in a game.
- `Studio_Music_Sfx_Yaml_Directive.md` (PR #309, in Review) covers sound **effects** only: no themes,
  no playback. Nothing in this directive repeats or needs it.
- Design section "Title music" is **superseded** by the owner's words above: no title or menu music.
- Earlier music was too quiet for the owner. About 0.60 of full scale with server volume -6 dB was
  clearly audible.

## 2. Scope, in order

0. **Prerequisite: PR #308 (`feat/studio-music`) is merged into main**, which brings the song tool and its test, absent until then: `tests/test_studio_music.py`. If
   `studio/music/synth.py` is absent from your worktree, stop and write Blocked "waiting on PR #308". Do not
   merge, copy or rewrite it yourself.
1. Three themes as data, with their origin record.
2. The Scrapyard screen names the theme for each part of the game.
3. The shared host core and the Miyoo host loop that theme.
4. Packaging renders the themes; the launch script handles the stock menu and volume.
5. Docs.

## 3. The work

### 3.1 Themes (`games/chimera_scrapyard/music/`)

- New files to create, in the `studio.music` format: `games/chimera_scrapyard/music/themes/yard.yaml`.
- New files to create beside it: `games/chimera_scrapyard/music/themes/fight.yaml`.
- New files to create beside it: `games/chimera_scrapyard/music/themes/queen.yaml`.
- All three are **original** notes. `yard` starts from `studio/music/songs/scrapyard_yard_theme.yaml`
  (copy it; leave that file and the approved sketch unchanged). Extend it to 32 beats (second round
  repeats the score at beat 16). Write `fight` (quicker, driving bass, E minor family) and `queen`
  (slower, heavier, uses the Yard's `queen` line `G3 A3 B3 D#4`). Notes use sharps only.
- Every theme: `rate: 48000`, 8 to 20 seconds long, loops cleanly (ends on a rest or a short note),
  `level: 19660` (0.60 of full scale).
- Loudness trap: the synth only scales **down**. A mix whose raw peak is below 1.0 comes out quieter than
  `level`. Make voice volumes large enough that the raw mix reaches 1.0 or more; the peak is then exactly
  `level`. Measured: the yard theme with every voice volume doubled and `level: 19660` peaks at 19660.
- `sources.yaml` beside `themes/`, one row per theme, all fields required:

```yaml
themes:
  yard:
    title: The Yard
    composer: Robert Dugger / RFD IT Services (agent-written for the studio)
    origin: "original; grown from studio/music/songs/scrapyard_yard_theme.yaml"
    composition_licence: original
    arrangement_licence: original
```

  A later outside tune needs both licences recorded (composition: `public-domain`, `CC0-1.0` or `MIT`;
  edition or arrangement: the same list), its https source in `origin`, and an entry in
  `docs/assets/third-party.yaml`. This run adds no outside music and downloads nothing.
- The stock menu's `bgm.mp3` is never used, copied, transcribed or imitated.

### 3.2 Screen (`hosts/miyoo/screens/chimera_scrapyard.lua`)

Add `view.music` in `screen.view`. Add no game rules.

| Part of the game | Modes | `view.music` |
|---|---|---|
| Menus: no music | `title`, `sure`, `gallery`, `credits`, `howto` | nil |
| Yard: story and between fights | `story`, `ladders`, `camp`, `salvage`, `equip`, `fix`, `swap`, `lost`, `cleared`, `champion`, `talk` | `"yard"` |
| Fight | `card`, `menu`, `list`, `targets`, `events`, `quit`, and `talk` while `s.after == "menu"` | `"fight"` |
| Boss fight | the Fight row when `s.run.story.fight == "queen"` or `s.run.ladder.final` | `"queen"` |

`s.run`, `s.run.story` and `s.run.ladder` can each be nil: guard them.

### 3.3 Host

- `hosts/core/src/contract.rs`: optional `view.music` (string of `a-z`, `0-9`, `_`); anything else is a
  contract error like an unknown `skin`. Absent means silence.
- `hosts/core/src/runner.rs`: `Front` gains `fn music(&mut self, _track: Option<&str>) {}` (default does
  nothing, so the PC host is unchanged); `play` calls it after each host refresh.
- New `hosts/core/src/audio.rs`, portable and tested on the PC:
  - `pub trait AudioSink: Send { fn write(&mut self, block: &[i16]) -> io::Result<()>; }` (blocking; it
    paces the player). A later Test Studio app extends this same trait, so keep the name.
  - WAV reader for 48000 Hz, mono, 16-bit PCM only (what `studio.music` writes); anything else is a
    named error. Output is interleaved stereo (each sample twice).
  - A player thread, the only writer: writes blocks of 2048 `i16` (4096 bytes), wraps from the end of
    the loop to the start inside a block, switches track when told, writes nothing when told silence,
    does not restart when told the track it is already playing. A write error ends audio, is logged
    once, and the game carries on. Dropping the player must not hang on a blocked write (no join).
- New `hosts/miyoo/src/audio.rs`: `AudioSink` over `/tmp/audio_fifo_server`. Open write-only, **never
  create** it, confirm it is a FIFO, open with `O_NONBLOCK` (so no reader is an error, not a hang), then
  clear `O_NONBLOCK` with `fcntl`. Write little-endian S16. Open lazily on the first track.
- `Device` implements `music`: load `<content root>/music/<name>.wav` when the name changes. A missing or
  bad file, or no sound server, means silence and one line on stderr; never a game error.
  `main.rs` passes the content root through.

Device facts (measured on the stock handheld, 2026-12-05): the server output is fixed at 48000 Hz,
stereo, S16; 960000 bytes written in 4096-byte blocks took exactly 5.00 s with the stock menu paused;
with the menu (`MainUI`) also writing the pipe, the sound was patchy.

### 3.4 Packaging and launch

`build.ps1 -Package`: when `games/$Game/music/themes` exists, render each theme to
`$App/content/music/<name>.wav` with `uv run python -m studio.music <yaml> <wav>` run from `$Repo`
(use `Invoke-Checked`; restore the location afterwards). No WAV is committed.

`launch.sh` (LF line endings): put this before the line that starts `./miyoo-host`, and leave that line
and the `exit 0` ending as they are. The byte strings were proven on the device; do not change them.

```sh
vol() { { printf '\377\377\377\377'; printf "$1"; dd if=/dev/zero bs=16 count=1 2>/dev/null; } > /tmp/rfd-vol.bin; dd if=/tmp/rfd-vol.bin of=/tmp/audio_fifo_ioctl_req bs=24 count=1 2>/dev/null; }
setup() { # 4 command bytes, 4 value bytes
  cat /tmp/audio_fifo_ioctl_res > /tmp/rfd-rep & r=$!
  { printf "$1"; printf "$2"; dd if=/dev/zero bs=12 count=1 2>/dev/null; printf '\004\000\000\000'; } > /tmp/rfd-req
  dd if=/tmp/rfd-req of=/tmp/audio_fifo_ioctl_req bs=24 count=1 2>/dev/null
  sleep 1; kill $r 2>/dev/null; wait $r 2>/dev/null
}
menu=""
restore() {
  [ -n "$menu" ] && kill -CONT $menu 2>/dev/null
  pidof audioserver >/dev/null && vol '\327\377\377\377'   # -41 dB, the after-boot level
}
if [ -d content/music ] && [ -p /tmp/audio_fifo_server ] && pidof audioserver >/dev/null; then
  menu=$(pidof MainUI)
  trap restore EXIT
  trap 'exit 0' INT TERM HUP
  if [ -n "$menu" ]; then
    # The watchdog exists before the pause: it resumes the menu if this script is killed.
    ( while kill -0 $$ 2>/dev/null; do sleep 2; done; kill -CONT $menu 2>/dev/null ) >/dev/null 2>&1 &
    kill -STOP $menu
  fi
  setup '\002\120\004\300' '\200\273\000\000'   # speed 48000
  setup '\006\120\004\300' '\002\000\000\000'   # channels 2
  vol '\372\377\377\377'                        # -6 dB
fi
```

No way to read the current server volume is known, so exit restores -41 dB. Write that in the README.

### 3.5 Docs

- Design doc: replace section "3. Title music" with the owner's words above, the table from 3.2 and the
  provenance rule.
- `hosts/miyoo/README.md`: a short "Music" section: the `music` view field, where themes live, the menu
  pause, the volume levels, and that device playback is **unproven** until checked on the handheld.

## 4. What NOT to do

- No title or menu music. No sound effects (PR #309 owns them). No mixing, volume setting or Settings page.
- No audio library, new crate or new Python dependency. No change to `studio/music/*.py`, the two songs
  in `studio/music/songs/`, game rules, drawing, golden frames, sprites or `hosts/pc` behaviour.
- Do not touch `hosts/miyoo/scripts/music_sketch.py` (another queued directive owns it).
- Never kill `MainUI` or `audioserver`. No device addresses in the repository.
- No download or fetch. No Docker, no `build.ps1` run, no device access.

## Forbidden Actions

- Killing `MainUI` or `audioserver`; downloading anything; `--no-verify`; pushing or merging to main.

## Required from User

Nothing for this run. The listening check on the handheld comes after it.

## 5. Verification

Tests to add:

- New file to create, `tests/test_scrapyard_music.py` (marked `chimera_scrapyard`): each theme loads; rate 48000; 8 to 20 seconds; rendered peak between
  18000 and 19660; the three renders differ; each theme has a complete `sources.yaml` row; no `.mp3`
  under `games/chimera_scrapyard` or `hosts/miyoo`; `launch.sh` has no CR bytes, sets the watchdog
  before `kill -STOP`, and traps `restore` on exit. Name two of its tests
  `test_each_theme_is_loud_short_and_looping` and `test_the_menu_is_always_resumed`.
- `tests/test_miyoo_scrapyard_screen.py`: title has no `music`; story is `yard`; a story fight against
  Clank is `fight`; the queen fight is `queen`; camp or salvage is `yard`.
- Rust: WAV reader (good and refused formats), block size and loop wrap with a recording sink, same track
  not restarted, silence writes nothing, a failing sink does not panic, `view.music` read and refused,
  and `play` handing the track to a fake `Front`.

Run, one command at a time. Expected: nothing newly failing or newly skipped.

```
uv run pytest -q tests/test_studio_music.py tests/test_scrapyard_music.py tests/test_third_party_assets.py
uv run pytest -q tests/test_miyoo_scrapyard_screen.py
cargo test --offline --manifest-path hosts/core/Cargo.toml
cargo test --offline --manifest-path hosts/miyoo/Cargo.toml
cargo test --offline --manifest-path hosts/pc/Cargo.toml
```

Measured 2026-12-09 on main `73f869b4` (Python 3.12.12), before any change:

| Command | Result |
|---|---|
| `tests/test_studio_music.py` + `tests/test_third_party_assets.py` (with #308) | 35 passed |
| `tests/test_miyoo_scrapyard_screen.py` (with #308) | 187 passed in about 9 minutes: allow at least 20 |
| cargo `hosts/core` | 103 passed, 2 ignored |
| cargo `hosts/miyoo` | all passed, 1 ignored |
| cargo `hosts/pc` | **1 failure already on main:** `battle_frames_match_the_device_goldens` (the PC run writes only `step-01`/`step-02` of the 66 golden frames) |

That PC failure is not yours: do not fix it, regenerate goldens or skip it; report it. Any other failure is yours.

`hosts/miyoo/src/audio.rs` is compiled only for Linux, so these Windows runs do not build it. Say so in
the report; the overseer runs `build.ps1 -Test -Package` (Docker) and the device check before merge.

## 6. Rules for this run

- Non-interactive: a tool call needing confirmation ends the run. No install, download or fetch. Read
  nothing outside the worktree. Do not search for anything missing: stop and write Blocked.
- One shell command at a time; no `&&`, `;`, `$(...)` or heredocs on the command line.
- Create no scratch files outside `.devin-scratch/`; delete nothing.
- Work only on your `directive/` branch; push that branch only. Never push or merge to main, never
  deploy, never use `--no-verify`.
- If a command is refused, stop and report it. Do not work around it.

## 7. Completion criteria

- [ ] Three themes and `sources.yaml` in the repo; no audio file committed. <!-- test: tests/test_scrapyard_music.py::test_each_theme_is_loud_short_and_looping -->
- [ ] `view.music` follows the table; menus are silent.
- [ ] Host loops the named theme; a missing server or file leaves the game playable and silent.
- [ ] `launch.sh` pauses a running menu and resumes it on exit, error and kill. <!-- test: tests/test_scrapyard_music.py::test_the_menu_is_always_resumed -->
- [ ] `build.ps1 -Package` renders the themes (code only; the overseer runs it).
- [ ] The five commands show no failure beyond the one listed as already on main; golden frames unchanged.
- [ ] Branch pushed; Status set to Review with the branch.

**Left for the overseer, not this run:** Docker build and package; on the handheld the owner hears three
clean loops at a good level, menus are silent, and the stock menu works after quit and after a killed game.

## Sandbox needs

- Exec(uv run pytest)
- Exec(cargo test)
- Exec(git status)
- Exec(git add)
- Exec(git commit)

## 8. Report

Head sha, files changed, each command's real tail, each theme's length in seconds, what was not built or
checked (device, Docker, `miyoo/src/audio.rs`), and any refused command verbatim.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |
| Depends on | Scrapyard_Fight_Animation_Smoothing_Directive.md, Scrapyard_Chapter_Command_Directive.md |

**Status log**
- 2026-12-09 22:02 · robert-claude-laptop · none → Queued — Owner 2026-12-09: short looping in-game themes, no menu music. Approve only after PR #308 is merged (brings studio/music).
<!-- queue:end -->
