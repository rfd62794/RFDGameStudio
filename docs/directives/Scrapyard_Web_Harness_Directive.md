# Directive: Web harness (the shared native host in a browser)

**Read first:** `hosts/pc/README.md`, `hosts/core/src/{lib,host,runner,app}.rs` on the base branch, and ADR-035.

**Base branch:** `directive/rfdgamestudio-scrapyard-dialogue-selector-and-s-ec8622` (it holds `hosts/`; main does
not yet).

## Why this exists

The owner (2026-11-30): "I want a Web Harness that allows faster development, with compatibility with our Miyoo
Harness." A PC window host already runs the handheld's game files through the shared host, `hosts/core`. The browser
has no such adapter: the web arcade cannot draw the handheld screen scripts.

Measured on 2026-11-30 at `52e5a41a`:

- `cargo test --offline --locked --manifest-path hosts/core/Cargo.toml`: 79 passed, 0 failed, 2 ignored.
- The PC host built and ran `chimera_scrapyard` headless with `--seed 7 --script confirm,confirm --frames DIR`,
  writing `step-00.png` to `step-02.png`.

## Scope

A new folder `hosts/web/` (adapter, page, build container, tests, README). Nothing outside it.

## Facts you need

- `mlua` 0.12.3, `docs/wasm32.md`: Lua 5.4 compiles for `wasm32-wasip1` and `wasm32-wasip2`, and for
  `wasm32-unknown-unknown` with a WASI C runtime. It needs the WASI SDK (the document's example is version 34) and
  Wasm exceptions, which Lua's error handling uses. The script that sets compilers and linker flags is
  `tests/wasm/setup.sh` in the mlua repository; it is not in the published crate. Enable `vendored`.
  ADR-025's note that mlua reaches the web only through emscripten is out of date.
- Public in `hosts/core`: `host::Content { root, screens, sprites, game, seed, saves }`;
  `Host::start(content, dev)`, `view`, `sprites`, `refresh`, `wants_tick`, `wants_hold`, `tick`,
  `apply(intent) -> Result<bool>`, `poll`, `watch(marker)`, `draw(&mut Canvas, Option<usize>)`;
  `runner::{reveal, REVEAL_HOLD, HOLD_DELAY, HOLD_EVERY, RELOAD_POLL}`.
- `runner::play` blocks while waiting for a press. A web page cannot block its main thread. Drive `Host` from the
  browser's frame callback in the adapter instead of calling `play`.
- The host reads and writes ordinary files (`std::fs`) and reads the clock (`Instant`, `SystemTime`). A WASI target
  with a file system held in memory provides both; `wasm32-unknown-unknown` alone does not provide the clock.
- Device keys: `hosts/pc/profiles/miyoo-mini-plus.yaml`. Screen: 640 by 480.

## The work

Do the steps in order. Commit after each. If step 1 cannot be made to work, stop there and report why.

1. **Prove it.** A pinned build container (`hosts/web/Dockerfile`: exact base image digest, Rust version, WASI SDK
   version and checksum) builds an adapter over `hosts/core` for a WASI web target. Run `chimera_scrapyard` headless
   in that build (Node or a headless browser) with a seed and a script. Its frames must have the same pixels as the
   PC host's frames for the same seed and script.
2. **Play it.** One local page: the game on a canvas, keyboard keys from the device profile, on-screen buttons for
   touch, reveal and held-A timing as `runner.rs` defines them, Quit returning to a start screen. Saves use the same
   file names and bytes as the device and persist in the browser.
3. **Develop with it.** Editing game data, rules, screen script or sprites reloads the running page with no Rust
   build, using the host's existing reload marker. A save file can be imported and exported, so a handheld save
   opens in the browser and back.

## What NOT to do

- No change to `hosts/core`, `hosts/miyoo`, `hosts/pc`, screen scripts, `games/` or sprites. If the adapter needs one,
  stop and write exactly which change and why.
- No second copy of any game file and no game rule in the adapter.
- No publishing, deploy or arcade change. The local server listens on `127.0.0.1` only.
- New third-party pieces only under MIT, Apache-2.0 or a similarly permissive licence; record name, version, licence
  and origin in `hosts/web/README.md`. Otherwise stop.
- No personal paths, addresses or private names anywhere.

## Verification

- `cargo test --offline --locked --manifest-path hosts/core/Cargo.toml`: unchanged from the base, 0 failed.
- A test in `hosts/web/` that runs one seed and script on the web build and on the PC host and fails on any pixel
  difference. Put the exact command in the README and its real output in the report.
- Step 2: the same script played through the page's key handling reaches the same final frame.
- Step 3: change one line of game data and show the page reflect it without a Rust build; export a save and load it
  with the PC host.

## Rules for this run

- This work needs a container build and downloads. A run that cannot use Docker or the network stops at once and says
  so in the Status row; it does not look for another way.
- Commit on the directive branch in small steps. Never commit to main, push to main, merge or deploy. Never
  `--no-verify`.
- Create no scratch files outside `.devin-scratch/`.

## Completion criteria

- [ ] Step 1: pinned container builds; web frames match PC frames pixel for pixel.
- [ ] Step 2: playable page with keyboard and touch; saves persist.
- [ ] Step 3: live reload without a Rust build; save import and export both ways.
- [ ] README gives the exact commands; no change outside `hosts/web/`.

## Report

Head sha, how far the steps got, test output, build time and download size, third-party list, and anything in the
shared host that would need to change.

## Sandbox needs

- Exec(cargo build)
- Exec(cargo test)
- Exec(git status)
- Exec(git diff)
- Exec(git log)
- Exec(git add)
- Exec(git commit)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-11-30 21:18 · robert-claude-laptop · none → Queued — Owner 2026-11-30 approved: a web harness compatible with the Miyoo harness. Needs Docker and downloads; step 1 touches only hosts/web.
<!-- queue:end -->
