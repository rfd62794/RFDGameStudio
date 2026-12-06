# Miyoo Test Studio: design

Date: 2026-12-05. Approach approved by the owner the same day. "Inferred" marks anything not read in the code or measured on the device.

## Intent

A reusable app for trying audio, display and later concepts on the device, for any game, before a game depends on them. It runs on the same runtime and host as the games, so what it proves holds for them. Each later concept is one new page.

## Goals, non-goals, anti-goals

- Goals: an Audio page (play a tone, step volume in even dB steps, play a short effect), a Display page (colour bars, text sizes, frame time), an Input page (show pressed buttons); sound output as a shared-core capability any game can use.
- Non-goals: music or songs, sound in any existing game, sound on the PC, a settings or save system, other Miyoo models or firmware, a Supported claim under ADR-028 (that record covers Chimera Wilds only).
- Anti-goals: a second runtime, shell-script test tools, a third-party audio library, killing or replacing the stock `audioserver`, any change in how existing games look or behave.

## Constraints

- Portable code (synthesis, mixing, view fields) lives in `hosts/core`. Device calls sit behind one adapter in `hosts/miyoo`. Desktop builds and tests run with no device.
- Tests are required for every slice. The existing golden frames must not change.
- No ROMs, vendor files or device addresses in the repository.
- The binary is static ARMv7, so the `libpadsp` preload does not apply.

## Selection today

- `--game ID` (`core/src/app.rs`) loads `<root>/games/ID/{data,ui,systems}.yaml`, `logic.lua` or `systems.yaml: lua_files`, engine primitives from `<root>/engine`, and `<screens>/ID.lua` (`core/src/contract.rs`). There is no in-app chooser. `--sprites DIR` must hold a `layout.json`.
- On the device `launch.sh` names the game. `build.ps1 -Package -Game ID` rewrites that name and builds exactly one app folder, `App/RFDStudio`, with a fixed `config.json` and saves path. `pc-host` lists games that have both `games/ID/data.yaml` and a screen script.
- A view can express only title, figure, battle, menu, actions and similar: no free rectangles, colours, text sizes or sound. A screen gets only intents; releases and unmapped keys are dropped, X and SELECT are both `select`, and MENU opens the host's pause menu (`miyoo/src/keys.rs`, `core/src/host.rs`).

## Approaches

| Approach | Trade-off | Verdict |
|---|---|---|
| App on `hosts/core` + `hosts/miyoo` | Needs a few new seams in core; everything proven is reusable by games | Chosen (owner) |
| Separate Rust program | Free to draw and read keys; duplicates framebuffer, input and packaging, and proves nothing about the games' path | Rejected (owner) |
| Shell scripts on the device | Fastest for a one-off probe; no tests, no screen, no mixing, not reusable | Rejected (owner) |
| Play pre-rendered WAVs from `studio/music` (#308, #309) | No Rust synth; depends on unmerged PRs, adds generated files, cannot vary a tone live | Rejected |
| App content in `games/test_studio` | No new flag; a tool would sit among game cartridges, and `ts/tests/test_engine_data_schemas.ts` pins how many of them lack a schema | Rejected |

## Existing work

- #308 (open) `studio/music`: songs as YAML, Python renderer; its README says native hosts should read the same data later. #309 (open, stacked on #308): effects as YAML in the web `SfxEventDef` shape. #388 (open, stacked on #387): TS recipes on that shape. #298 (draft): animation, TS only, no overlap.
- Reuse: the core synth takes the same note fields (`type, from, to, at, dur, vol, attack`; noise later). Do not import or depend on those branches; put the few Test Studio notes in its own `data.yaml`. Their web volumes (about 0.1 to 0.3) will likely be quiet on the device (inferred).
- Collision risk in `hosts/`: #394 edits `build.ps1`; #376 edits `launch.sh` and adds `ship.ps1`; #374 edits `layout.rs` and `render.rs`; #348 edits `lib.rs`. Branch each slice from fresh main and check these first.

## Design

### App content

- `hosts/apps/test_studio/`: `data.yaml` (needs `game.id/name/version/studio`; tones, effects, volume steps), `ui.yaml`, `systems.yaml`, `logic.lua`-style files via `lua_files`. No game rules.
- One page = one file in `pages/`, listed in `lua_files`, that adds `{title, handle, view}` to a `PAGES` table. A new concept is one file and one line (plus a host seam only if it needs a new capability).
- `hosts/miyoo/screens/test_studio.lua`: the frame. L1/R1 change page, B goes back or does nothing, the host's MENU quits.
- `hosts/apps/test_studio/sprites/layout.json`: a minimal empty one (that core accepts empty `parts` and `shadow` is inferred; test it).

### Seams in `hosts/core`

1. `app.rs`, `host.rs`, `contract.rs`: `--games DIR` flag, default `<root>/games`; `Content` carries it. `pc/src/games.rs` honours it.
2. `contract.rs`, `layout.rs`: optional `view.draw = { fills = {{x,y,w,h,colour}}, texts = {{x,y,scale,colour,text}} }`, mapped to `Plan.fills` and `Plan.texts` between the title bar and footer. Colour is `0xRRGGBB`; scale 1 to 4; off-screen is clipped.
3. `contract.rs`, `host.rs`: optional `view.sound = { key = n, notes = {...} }`, played once each time `key` changes (as `figure.key` does for reveals), and `view.volume_db = n`, applied when it changes. Audio opens lazily on first use, so other games never touch it.
4. New `audio.rs`: pure `render(notes) -> samples` (48000 Hz, S16LE, stereo), a mixer that sums voices with saturation into 1024-frame (4096-byte) blocks, and a player thread that is the only writer.

```rust
pub trait AudioSink: Send {
    fn write(&mut self, block: &[i16]) -> io::Result<()>;   // blocking; paces the player
    fn set_volume_db(&mut self, db: i32) -> io::Result<()>;
}
// app::Platform gains: fn audio(&mut self) -> Option<Result<Box<dyn AudioSink>>> { None }
```

5. Host facts for screens: a Lua global `HOST` (set like `SEED`, before `view`) with `audio` (`ok`, `none`, or the error), `frame` (last draw and present microseconds, from `runner.rs`) and, on request, `keys`. Headless leaves `frame` empty so output stays deterministic.
6. Frame time is measured on A: the page sets `tick = true` for 60 frames, then stops. A page that always ticks would make the headless runner fail in `settle`.
7. Raw buttons: only while `view.raw_input = true`, `Front` reports every key press and release as a label (new `Event` variant in `runner.rs`; `keys.rs` names the codes, unknown ones as `code N`). Other screens still see intents only.

### Miyoo adapter (`miyoo/src/audio.rs`, beside `device.rs`)

- Open `/tmp/audio_fifo_server` for writing only, never creating it; confirm it is a FIFO; open non-blocking first so a missing server is an error and not a hang, then switch to blocking. Write 4096-byte blocks. A write error ends audio and is logged and shown; the app keeps running.
- At start send SPEED (`0xC0045002`) = 48000 and CHANNELS (`0xC0045006`) = 2 to `/tmp/audio_fifo_ioctl_req`: int32 cmd, 16 bytes value, int32 argument length 4; read the 28-byte reply from `_res` with a timeout. Failure is logged, not fatal. These persist across programs and are left at 48000/2.
- Volume has its own layout (proven 2026-12-05): 24 bytes = int32 -1, int32 dB, 16 zero bytes, in one write to `_req`; no reply. It is not the setup record above.
- Restore: if the app changed the volume, send -41 dB (the after-boot level; no way to read the current one is known) on exit. The sink does it when it drops; a kill or power-off skips it.
- Record builders and the mixer are plain functions, tested on the PC.

### Menu coexistence: first device check

The server does not mix, and a second writer (MainUI) stutters. Whether MainUI is gone when an app is launched from the menu is untested. The Test Studio `launch.sh` writes `ps` to `run.log` before starting the host. 

If it is still running, the adapter pauses it (`SIGSTOP`) before opening audio and MUST resume it (`SIGCONT`) on every exit path; never kill it. Pausing and resuming was done by hand on 2026-12-05 and the menu resumed fine. The sink's drop covers quit and errors. For a crash or kill, `launch.sh` sends `SIGCONT` after the host exits and on its own exit trap, and a separate background watchdog sends it once the host or `launch.sh` is gone. The watchdog must be in place before the first pause. A hung host, or all of these killed at once, leaves the menu paused until a power cycle.

### Packaging

`build.ps1 -Package -App test_studio` builds `out/App/RFDTestStudio/` from `miyoo/package/App/RFDTestStudio/{config.json,launch.sh}`, copying the app to `content/games/test_studio`, its screen, sprites and engine primitives. No `--saves`. Without `-App` the output is unchanged. `launch.sh` stays LF.

### Files

`hosts/core/src/{audio.rs (new), app.rs, host.rs, contract.rs, layout.rs, runner.rs, lib.rs}`; `hosts/miyoo/src/{audio.rs (new), main.rs, device.rs, keys.rs}`; `hosts/miyoo/{screens/test_studio.lua, package/App/RFDTestStudio/, scripts/build.ps1, README.md, tests/test_studio.rs}`; `hosts/pc/src/{games.rs, main.rs}`; `hosts/apps/test_studio/`.

## Left to the builder

Page wording and layout, tone frequency and effect notes, envelope shape (a few ms of fade to avoid clicks), threading details, how the player idles with no voices (stopping writes is assumed fine; listen for pops), and whether to shrink the FIFO buffer. That no second buffer delay exists (FIFO or server) is unproven: the 5.00 s timing does not rule it out. A full default 64 KiB pipe would add about 0.34 s (inferred): measure press-to-sound and, if slow, try `F_SETPIPE_SZ` or pacing.

## Decisions

Settled under the owner's standing rule to take the recommendation and record it.

| Decision | Why | Reverse or change |
|---|---|---|
| Content in `hosts/apps/`, `--games` flag | Keeps tools out of the game catalogue | Move to `games/`, drop the flag, update the schema count |
| Separate app folder `RFDTestStudio` | Installing it never replaces a game | Package with `-Game`-style swap into `RFDStudio` |
| Sound as keyed view fields | `view` is read repeatedly; matches `figure.key`; screens stay pure | Add a screen callback that returns events |
| Mix in the host, one writer | The server does not mix | None while the stock server is used |
| Server volume, 6 dB steps, -36 to -6, start -12 | Tests the real control; the owner hears -6 clearly | Raise the cap in `data.yaml`; the stock maximum is about -3 dB |
| Restore to -41 dB on exit | No known read of the current volume | Change the constant, or read the stock setting once one is proven |
| Pause a still-running MainUI, resume with a watchdog | A second writer causes stutter; pause and resume worked by hand | Drop the adapter step |
| PC has no sink | No audio library; tests use a recording sink | Add a PC adapter later |
| Raw key names on the Input page: an exception to ADR-025 clause 8 for this test app only, recorded here, no new ADR | "Show pressed buttons" cannot be done with intents; clause 8 still binds games | Remove the flag and show intents |
| Input page: the same L1 or R1 twice in a row changes page | One press must be visible | Change in the page file |

## Build slices

Each is one PR. Done always includes: new tests pass, `build.ps1 -Test` has 0 failures, existing goldens unchanged.

1. **Shell and Display (no sound).** `--games`, `view.draw`, packaging, colour bars and text sizes. Done: headless frames from PC and Miyoo builds; on the device the app opens and quits, and `run.log` answers the MainUI question.
2. **Core audio.** `audio.rs`, `view.sound`, `volume_db`, `AudioSink`. Done: tests show sample count per duration, determinism, saturation, one play per key, no sink opened for existing games.
3. **Miyoo adapter and Audio page.** Done: record-layout tests; on the device the owner hears tone, steps and effect with no stutter, the volume is restored after quit, and a paused menu resumes after both a quit and a killed host.
4. **Frame time.** Done: headless run ends; the device shows draw and present numbers that match `run.log`.
5. **Input page.** Intents plus raw labels. Done: tests with a fake `Front`; on the device every button shows its own name, including X apart from SELECT, and quitting still works.

## Settled after the builder check (overseer's call; change by editing this section)

- Input page, raw mode: raw key labels replace intents for every key except MENU. MENU shows its label and also
  opens the pause menu; the pause menu runs on intents as usual. START only shows its label.
- Done check for any slice that touches `hosts/core` or `hosts/pc`: also run `cargo test` and `cargo clippy` in
  `hosts/pc` (`build.ps1 -Test` covers only core and miyoo).
