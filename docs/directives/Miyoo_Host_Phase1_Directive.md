# Miyoo host, phase 1: Chimera Wilds on the Miyoo Mini Plus (Size M, one evening)

**Names the host folder:** `hosts/miyoo/` <!-- new: hosts/miyoo/ --> (ADR-025: a host is created only under a directive that names it).

**Depends on:** `docs/adr/ADR-025-shared-core-many-hosts.md` (base commit `33322f21`).

**Read first:** `AGENTS.md`, ADR-025, `studio/loader.py`, `games/chimera_wilds/logic.lua`.

## 0. State on 2026-11-28

**Done**

- Game chosen and platform research (sections 2 and 3).
- Source, build, packaging and deploy files written under `hosts/miyoo/`. They are in a **local commit on branch `directive/miyoo-host-phase1`**, in the laptop worktree for this branch.

**Not done**

- Nothing has been compiled, tested, packaged or run. No Docker image pulled. `Cargo.lock` does not exist yet. The `mlua` and `yaml-rust2` calls were written without the crate sources at hand, so expect compile fixes.
- **The code commit is not on the remote.** The pre-push hook (`scripts/hook_scope.py`) runs the full Python and TypeScript stages for any path under `hosts/`, and test runs were not allowed in this session. Only the commit holding this directive was pushed (the hook skips docs-only pushes). The hook was not bypassed.
- No boundary test for `hosts/` yet. No device proof.

**Next, in order**

1. Run the checks and push the code commit with a normal `git push`.
2. `build.ps1 -Test -Package`; fix compile errors; commit `hosts/miyoo/Cargo.lock`.
3. Deploy, play, photograph, record the proof (section 6).

## 1. Why this exists

ADR-025's lapse guard: the first native host must run one existing Lua game on the Miyoo, with a photo and no change to that game's files, before any second native target starts.

## 2. The game: `games/chimera_wilds`

- Smallest candidate: 67 lines of `logic.lua`, two functions, four-file contract complete.
- `engine_systems: []`; only the standard primitives load.
- One-press, menu-style turns; no timing or analogue input.
- The win rule is entirely in Lua. The caller owns only random part selection and the d20 roll, so the host needs no game rules.
- Rejected: `wire_rust` and `scrapcrawl` keep run rules (win, loss, HP) in TypeScript (`ts/src/games/wire_rust/run.ts`, `ts/src/games/scrapcrawl/utils/runEnd.ts`), which a native host would have to copy.

## 3. Platform research (checked 2026-11-28, Onion commit `07505ea5`)

| Fact | Source |
|---|---|
| SigmaStar SSD202D, dual Cortex-A7, 128 MB, vendor 4.9 kernel | https://github.com/kvnshroom/miyoo-mini-plus-linux , https://github.com/linux-chenxing/linux-chenxing.org/discussions/41 |
| Community toolchain: Arm GNU 8.3-2019.03, arm-linux-gnueabihf, Debian buster image | https://github.com/shauninman/union-miyoomini-toolchain , https://github.com/OnionUI/dev-miyoomini-toolchain |
| glibc, not uClibc; Mini Plus firmware provides 2.28 | https://github.com/boomchu-123/slot-flip/pull/44 (a 2.31 build failed with `GLIBC_2.30 not found`) |
| Onion's `dropbear` uses `/lib/ld-linux-armhf.so.3` and needs at most `GLIBC_2.28`; its `sftp-server` has no `PT_INTERP`, so a static ARM binary ships on the device | Local inspection of the two files in https://github.com/OnionUI/Onion/tree/main/static/build/.tmp_update/bin |
| 640x480 at 32 bpp on `/dev/fb0`, pages flipped with `FBIOPAN_DISPLAY` | https://github.com/OnionUI/Onion/blob/main/src/common/system/display.h , https://github.com/OnionUI/Onion/blob/main/src/clock/gfx.c |
| Framebuffer is rotated 180 degrees | Note in `gfx.c` above; rotation path in `display.h` |
| Buttons are key events on `/dev/input/event0`: A=SPACE, B=LEFTCTRL, X=LEFTSHIFT, Y=LEFTALT, L1=E, R1=T, START=ENTER, SELECT=RIGHTCTRL, MENU=ESC | https://github.com/OnionUI/Onion/blob/main/src/common/system/keymap_hw.h , https://github.com/OnionUI/Onion/blob/main/src/keymon/keymon.c |
| App = folder in `/mnt/SDCARD/App/` with `config.json` (`label`, `icon`, `launch`, `description`) and `launch.sh`; MainUI exits, the app runs, MainUI returns; exit codes of 128 and above show an error panel | https://github.com/OnionUI/Onion/tree/main/static/packages/App , https://github.com/OnionUI/Onion/blob/main/static/build/.tmp_update/runtime.sh |
| SSH and SFTP: Apps, Tweaks, Network, SSH; default account documented there | https://onionui.github.io/docs/network/ssh |
| `armv7-unknown-linux-gnueabihf`: Tier 2 with host tools, glibc 2.17 and kernel 3.2 minimum | https://doc.rust-lang.org/rustc/platform-support.html |
| `mlua` 0.12.3 (Rust 1.88 or later), `lua54` and `vendored` features | https://github.com/mlua-rs/mlua , https://crates.io/crates/mlua |

**Verdict:** Rust with `mlua` is realistic; no evidence against it was found. It is not proven until the binary runs on the device.

**Chosen build:** `rust:1.95.0` slim bookworm (pinned by digest) with Debian's armhf cross compiler, target `armv7-unknown-linux-gnueabihf`, **statically linked**. A dynamic build against Debian's newer glibc would fail on the 2.28 device; static linking avoids that. No SDL and no vendor `MI_*` libraries.

**Fallbacks:** if the static binary fails on the device, link dynamically with the `aemiii91/miyoomini-toolchain` image (about 816 MB compressed). If direct framebuffer writes show nothing, use that toolchain's SDL 1.2. Both keep Rust and `mlua`.

## 4. Scope (one evening)

- Load `chimera_wilds` through the contract in the same order as `studio/loader.py`.
- Software-render title, status, part list, result, two actions and a Resume/Quit menu.
- Translate buttons to intents in `src/intent.rs`; the screen script and game see only intent names.
- Log each frame's draw and present time, and a summary on exit, to `run.log`.
- `screens/chimera_wilds.lua` is the screen layer: presentation, the shuffle and the roll.

Out of scope: sound, saves, a game picker, other games, images, scaling, other devices.

## 5. Verification

From the repo root:

```text
git diff --exit-code 33322f21 -- games engine
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
powershell -File hosts/miyoo/scripts/deploy.ps1 -DeviceHost <ip> -User <user>
powershell -File hosts/miyoo/scripts/deploy.ps1 -DeviceHost <ip> -User <user> -Log
```

Expected: the diff is empty; `cargo test` reports 2 unit and 4 headless tests passed, 0 failed; `file` reports a 32-bit ARM, statically linked executable; the log has one `frame` line per screen update and ends with a `frames N avg_us ... max_us ...` line.

## 6. Completion criteria

Done condition:

- [ ] `RFD Studio` launches from Apps on the Miyoo Mini Plus.
- [ ] D-pad moves focus, A confirms, B closes the menu, START opens it; MENU behaviour is recorded.
- [ ] Quit returns to the Onion menu with no error panel and a clean screen.
- [ ] `run.log` holds the frame times.
- [ ] Photo of the game on the device committed as `docs/state/miyoo-host/phase1.jpg` <!-- new: docs/state/miyoo-host/phase1.jpg -->, with model, firmware and Onion version. The photo shows nothing private.
- [ ] `games/` and `engine/` unchanged.

Until every box is checked the Miyoo is "expected", not "supported".

## 7. What NOT to do

- No change under `games/` or `engine/`. No game rules in `src/`.
- Never commit a device address, user name or password.
- No `--no-verify`, no force push, no merge, no deploy to any site.

## Forbidden Actions

- Merging or pushing to main; force-pushing; `--no-verify` or any other way around the pre-push hook; editing `games/`, `engine/` or `archive/`; writing a device address or credential into any file; deploying to any site; touching protected repos.

## Required from User

On the device: confirm Onion is installed and note its version and the firmware version; join Wi-Fi; Apps, Tweaks, Network, SSH: enable, keep authentication on; note the IP; type the password at the copy prompt; open Apps, `RFD Studio` (restart the device if it is not listed); press the buttons; quit with START, Down, A; photograph the game; turn SSH off afterwards.

## 8. Report

Findings first (what ran on the device, what did not), then evidence (test tail, `file` output, `run.log` summary, photo path), then the recommended action.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Blocked |
| Assigned to | claude |
| Branch | directive/miyoo-host-phase1 |
| Base branch | main |
| Base commit | 33322f21812344c325c089531dfe7d48f6fcb42f |

**Status log**
- 2026-11-28 15:58 · claude · none → Blocked: code written but unbuilt and unpushed; waiting for a free laptop to run the pre-push checks and the Docker build
<!-- queue:end -->
