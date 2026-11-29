# Miyoo host, phase 1: Chimera Wilds on the Miyoo Mini Plus (Size M, one evening)

**Names the host folder:** `hosts/miyoo/` <!-- new: hosts/miyoo/ --> (ADR-025: a host is created only under a directive that names it).

**Depends on:** `docs/adr/ADR-025-shared-core-many-hosts.md` (base commit `33322f21`).

**Read first:** `AGENTS.md`, ADR-025, `studio/loader.py`, `games/chimera_wilds/logic.lua`.

## 0. State on 2026-11-28

**Done**

- Game chosen and platform research (sections 2 and 3).
- Source, build and packaging under `hosts/miyoo/`. `build.ps1 -Test -Package` passes: 2 unit and 4 headless tests, and a statically linked 32-bit ARM binary. `Cargo.lock` is committed.
- Device checked and found to run stock firmware, not Onion (section 3).
- The SSH-based `deploy.ps1` is removed. Device tooling (transfer, button presses, capture) is kept outside this repository; it takes the packaged folder's path.

**Not done**

- Nothing from this host has run on the device.
- **The code commits are not on the remote.** They are local commits on branch `directive/miyoo-host-phase1`. The pre-push hook (`scripts/hook_scope.py`) runs the full Python and TypeScript stages for any path under `hosts/`. The hook has not been bypassed.
- No boundary test for `hosts/` yet. No device proof.

**Next, in order**

1. Run the checks and push the code commits with a normal `git push`.
2. Put the packaged folder on the device, play, photograph, record the proof (section 6).

## 1. Why this exists

ADR-025's lapse guard: the first native host must run one existing Lua game on the Miyoo, with a photo and no change to that game's files, before any second native target starts.

## 2. The game: `games/chimera_wilds`

- Smallest candidate: 67 lines of `logic.lua`, two functions, four-file contract complete.
- `engine_systems: []`; only the standard primitives load.
- One-press, menu-style turns; no timing or analogue input.
- The win rule is entirely in Lua. The caller owns only random part selection and the d20 roll, so the host needs no game rules.
- Rejected: `wire_rust` and `scrapcrawl` keep run rules (win, loss, HP) in TypeScript (`ts/src/games/wire_rust/run.ts`, `ts/src/games/scrapcrawl/utils/runEnd.ts`), which a native host would have to copy.

## 3. Platform facts

### Verified on the device (2026-11-28, stock firmware)

These replace any assumption below that the device runs Onion.

| Item | Observed |
|---|---|
| Model and firmware | Miyoo Mini Plus, MY354, stock firmware 202306282128 |
| System | Kernel 4.9.84 armv7l, BusyBox 1.20.2, about 54 MB RAM available, `/tmp` is a 50 MB tmpfs |
| Remote access | No SSH, SFTP or Onion. A telnet service gives a root shell without a login |
| Tools | `wget`, `nc` (with `nc -l -p PORT`), `md5sum`; `gzip` not verified |
| Apps | `/mnt/SDCARD/App/<Name>/` with `config.json` (`label`, `icon`, `iconsel`, `launch`, `description`) and `launch.sh` |
| Screen | `/dev/fb0`, 640x480 visible, 640x960 virtual, 32 bpp BGRX, stride 2560, rotated 180 degrees; the visible page's y offset is the second number in `/sys/class/graphics/fb0/pan` |
| Buttons | 16-byte `input_event` records written to `/dev/input/event0` work (Down, code 108) |

Not yet verified on the device: the other button codes, whether the menu lists the app without a restart, how the menu treats an app's exit code, and what MENU does while an app runs.

### Research (checked 2026-11-28, Onion commit `07505ea5`)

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

The rows above about Onion's `dropbear`, `sftp-server`, app menu and SSH settings describe Onion, which this device does not run.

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
```

Then copy `hosts/miyoo/out/App/RFDStudio/` to `/mnt/SDCARD/App/` on the device, run it from Apps, quit, and read `run.log` in that folder.

Expected: the diff is empty; `cargo test` reports 2 unit and 4 headless tests passed, 0 failed; `file` reports a 32-bit ARM, statically linked executable; the copied files match the packaged ones; the log has one `frame` line per screen update, a `frames N avg_us ... max_us ...` line and a final `exit 0` line.

## 6. Completion criteria

Done condition:

- [ ] `RFD Studio` launches from Apps on the Miyoo Mini Plus.
- [ ] D-pad moves focus, A confirms, B closes the menu, START opens it; MENU behaviour is recorded.
- [ ] Quit returns to the stock menu with no error panel and a clean screen.
- [ ] `run.log` holds the frame times and `exit 0`.
- [ ] Photo of the game on the device committed as `docs/state/miyoo-host/phase1.jpg` <!-- new: docs/state/miyoo-host/phase1.jpg -->, with model and firmware version. The photo shows nothing private.
- [ ] `games/` and `engine/` unchanged.

Until every box is checked the Miyoo is "expected", not "supported".

## 7. What NOT to do

- No change under `games/` or `engine/`. No game rules in `src/`.
- Never commit a device address, user name or password.
- No `--no-verify`, no force push, no merge, no deploy to any site.

## Forbidden Actions

- Merging or pushing to main; force-pushing; `--no-verify` or any other way around the pre-push hook; editing `games/`, `engine/` or `archive/`; writing a device address or credential into any file; deploying to any site; touching protected repos.

## Required from User

On the device: for a network copy, join Wi-Fi and give the address to the person or agent deploying (never written in a file); restart the device if `RFD Studio` is not listed under Apps; try the physical buttons; photograph the game; turn Wi-Fi off afterwards, because the stock telnet service has no password.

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
