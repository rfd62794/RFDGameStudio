# PC harness: the native Lua games in a window on a Windows PC (Size M)

**Works in the host folders:** `hosts/core/` (new), `hosts/pc/` (new), `hosts/miyoo/`.

**Depends on:** `docs/adr/ADR-025-shared-core-many-hosts.md`, `docs/adr/ADR-028-automated-device-proof-miyoo-supported.md`, `docs/directives/Miyoo_Render_Harness_Directive.md`, branch `directive/scrapyard-demo-1-miyoo-fight` (base commit `22634c49`).

**Read first:** `AGENTS.md`, ADR-025, ADR-028, `hosts/miyoo/README.md`.

**Approved by the owner on 2026-11-29:** "yes, build the PC window mode" and "I need the PC Harness to be reusable for the Game Studio".

## 1. Why this exists

The owner wants to play and demo the native Lua games on his Windows PC with the same look and feel as the Miyoo, and to reuse the harness for other studio games and later hosts. ADR-025 says a host is a thin adapter, so the shared part moves into a library that every native host uses. There is no second renderer and no second game loop.

## 2. New directories

This directive names, and so allows, these directories:

| Directory | Holds |
|---|---|
| `hosts/core/` | Library crate `host-core`: the platform-neutral native runtime |
| `hosts/core/src/` | Its source and unit tests |
| `hosts/pc/` | Crate `pc-host`: the Windows window host |
| `hosts/pc/src/` | Its source and unit tests |
| `hosts/pc/tests/` | Tests of the built PC host, including the golden frames |
| `hosts/pc/profiles/` | Device profile data files (first: `miyoo-mini-plus.yaml`) |
| `hosts/pc/scripts/` | `play.ps1`, the launcher |
| `hosts/pc/out/` | Run-time files such as the reload marker. Ignored by git, never committed |

`target/` build folders are ignored as in `hosts/miyoo/`.

## 3. Scope

**`hosts/core/`** receives, by `git mv`: the contract loader, host and reload, layout, render, sprites, the battle screen layout, intents, the harness file, the `Screen` trait with the framebuffer copy methods, the row turn, the bench, and their tests. It gains the run loop (reveal pacing and the dev reload poll) behind a trait for a screen with buttons, and the shared command line.

The row turn keeps its NEON code, compiled only for 32-bit ARM Linux. The copy methods, the in-memory framebuffer and the bench all use it; splitting it out would change device code for no gain to a PC.

**`hosts/miyoo/`** keeps: the framebuffer and input device code, the Linux key codes, the screen scripts, the sprites and their approval gate, the golden frames, the Dockerfile and the packaging script. Its command line, output and package contents do not change. Screen scripts and sprites stay where they are, so that content work on them is not disturbed.

**`hosts/pc/`**:

- A native window through `minifb` (MIT OR Apache-2.0), pinned to an exact version, a dependency of this crate only. Its origin and licence are recorded in `hosts/pc/README.md`.
- 640x480, integer scale (default 2), nearest neighbour. Closing the window quits. An idle window stays responsive without keeping the CPU busy.
- The same intents from the same keys as the device: arrows; Space = confirm; Left Ctrl = cancel; Left Shift and Right Ctrl = select; E = tab_prev; T = tab_next; Enter and Esc = open_menu. One intent for each key press, no auto repeat; presses made during a reveal are queued.
- Key map, scale, frame delay and the screen and sprite folders come from a profile data file. Another profile needs no code.
- No game id in the harness code. Any game with a screen script runs with `--game <id>`; `--list` shows which do.
- `--headless`, `--frames`, `--script`, `--seed`, `--harness`, `--bench` and `--dev` work as on the device host. `--scale N` and `--frame-delay-ms N` override the profile. The delay (default 0) approximates the device's slower drawing.
- The dev reload marker is `hosts/pc/out/reload`.
- `hosts/pc/scripts/play.ps1` builds and runs against the repository root.
- `hosts/pc/README.md` says how to add a game and what a PC run does not prove.

## 4. Non-goals

- No resolution other than 640x480.
- No change under `games/` or `engine/`, no change to screen scripts or sprites, no golden frame updated.
- No sound, gamepad, installer, or operating system other than Windows for the window.
- No device support claim. A PC run is never device proof (ADR-028).
- No push, merge, pull request or device work.

## 5. Verification

Tests are written first for the key mapping, the profile loading and the run loop (fake screen and buttons).

From the repository root, on Windows:

```text
cargo test --locked --manifest-path hosts/core/Cargo.toml
cargo test --locked --manifest-path hosts/miyoo/Cargo.toml
cargo test --locked --manifest-path hosts/pc/Cargo.toml
cargo clippy --locked --all-targets --manifest-path hosts/<crate>/Cargo.toml -- -D warnings
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
uv run pytest tests/test_miyoo_scrapyard_screen.py
git diff --exit-code 22634c49 -- games engine hosts/miyoo/screens hosts/miyoo/sprites hosts/miyoo/tests/golden hosts/miyoo/tests/golden_scrapyard
```

Expected: 0 failed; the golden frames match natively in both the Miyoo and the PC crates; the device build still produces a static 32-bit ARM binary and the app folder; the last command prints nothing. A window run with a fixed seed is captured as a picture of that window only.

## 6. Completion criteria

- [ ] `hosts/pc` and `hosts/miyoo` use one runtime, `hosts/core`, with no copied renderer or loop.
- [ ] The golden frames are pixel-identical from the PC host.
- [ ] The device build, tests and package pass.
- [ ] The window opens with a fixed seed and shows the game.
- [ ] `games/`, `engine/`, screen scripts, sprites and golden frames are unchanged.

## What NOT to do

- No game rules in any host. No game id in `hosts/pc/src` or `hosts/pc/scripts`.
- No change to another worktree, the main checkout, or Home Tower's content branches.
- No `--no-verify`, no force push, no push, merge or deploy, no touching the device.

## Report

Findings first (what moved, what differs), then the test output tails, the picture's path, and what is not done.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | devin |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-12-02 08:06 · agentflow-tick · none → Queued — suggested by heartbeat: Self-contained, fully specified Rust build with exact verification; Devin first per standing rule.
<!-- queue:end -->
