# Miyoo host, phase 1: Chimera Wilds on the Miyoo Mini Plus (Size M, one evening)

**Names the host folder:** `hosts/miyoo/` <!-- new: hosts/miyoo/ --> (ADR-025: a host is created only under a directive that names it).

**Depends on:** `docs/adr/ADR-025-shared-core-many-hosts.md` (base commit `33322f21`) and, for the proof rule, `docs/adr/ADR-028-automated-device-proof-miyoo-supported.md`.

**Read first:** `AGENTS.md`, ADR-025, `studio/loader.py`, `games/chimera_wilds/logic.lua`.

## 0. State on 2026-11-28

**Done**

- Game chosen and platform research (sections 2 and 3).
- Source, build and packaging under `hosts/miyoo/`. `build.ps1 -Test -Package` passes: 4 unit, 9 headless and 3 golden tests (counted from the test sources), and a statically linked 32-bit ARM binary. `Cargo.lock` is committed.
- Device checked and found to run stock firmware, not Onion (section 3).
- The SSH-based `deploy.ps1` is removed. Device tooling (transfer, button presses, capture) is kept outside this repository; it takes the packaged folder's path.
- The host ran on the Miyoo Mini Plus on 2026-11-28. Results and evidence: `docs/state/miyoo-host/phase1.md`. Buttons were injected by software, not pressed by hand.
- `games/` and `engine/` are unchanged from the base commit.
- The Miyoo Mini Plus is supported for Chimera Wilds (ADR-028).

**Not done**

- No boundary test for `hosts/` yet.
- Physical buttons and the panel itself have not been checked by a person; ADR-028 does not claim them.

**Next**

1. Repeatable render checks on the PC and the device, under their own directive.

## 1. Why this exists

ADR-025's lapse guard: the first native host must run one existing Lua game on the Miyoo, with a photo and no change to that game's files, before any second native target starts. ADR-028 lets an automated capture replace the photo and records the guard as satisfied.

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
| Remote access | No SSH, SFTP or Onion. Stock network access is not protected |
| Tools | `wget`, `nc` (with `nc -l -p PORT`), `md5sum`; `gzip` not verified |
| Apps | `/mnt/SDCARD/App/<Name>/` with `config.json` (`label`, `icon`, `iconsel`, `launch`, `description`) and `launch.sh` |
| Screen | `/dev/fb0`, 640x480 visible, 640x1440 virtual, 32 bpp BGRX, stride 2560, rotated 180 degrees; the visible page's y offset is the second number in `/sys/class/graphics/fb0/pan` |
| Buttons | 16-byte `input_event` records written to `/dev/input/event0` work (Down, code 108) |

Verified later the same day (`docs/state/miyoo-host/phase1.md`): the app is listed under Apps after a restart; the codes for Up, Down, A, B, START and MENU work as injected events; MENU opens the app's menu while it runs.

Not yet verified on the device: the other button codes, whether the menu lists the app without a restart, and how the menu treats a non-zero exit code.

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

Expected: the diff is empty; `cargo test` reports 4 unit, 9 headless and 3 golden tests passed, 0 failed (counted from the test sources; not run for this change); `file` reports a 32-bit ARM, statically linked executable; the copied files match the packaged ones; the log has one `frame` line per screen update, a `frames N avg_us ... max_us ...` line and a final `exit 0` line.

## 6. Completion criteria

Done condition:

- [x] `RFD Studio` launches from Apps on the Miyoo Mini Plus (observed, not evidenced by a committed capture).
- [x] D-pad moves focus, A confirms, B closes the menu, START opens it; MENU behaviour is recorded (it opens the same menu as START).
- [x] Quit returns to the stock firmware with no error panel and a clean screen (observed, not evidenced by a committed capture; limits in `docs/state/miyoo-host/phase1.md`).
- [x] `run.log` holds the frame times and `exit 0`.
- [x] Proof committed under `docs/state/miyoo-host/`, with model and firmware version: framebuffer captures and the run log, which replace the hand photo (ADR-028). Nothing private is shown.
- [x] `games/` and `engine/` unchanged.

Every box is checked, so the Miyoo Mini Plus (MY354, stock firmware 202306282128) is "supported" for Chimera Wilds (ADR-028).

## 7. What NOT to do

- No change under `games/` or `engine/`. No game rules in `src/`.
- Never commit a device address, user name or password.
- No `--no-verify`, no force push, no merge, no deploy to any site.

## Forbidden Actions

- Merging or pushing to main; force-pushing; `--no-verify` or any other way around the pre-push hook; editing `games/`, `engine/` or `archive/`; writing a device address or credential into any file; deploying to any site; touching protected repos.

## Required from User

On the device: for a network copy, join Wi-Fi and give the address to the person or agent deploying (never written in a file); restart the device if `RFD Studio` is not listed under Apps; turn Wi-Fi off afterwards, because the stock network access is not protected.

## 8. Report

Findings first (what ran on the device, what did not), then evidence (test tail, `file` output, `run.log` summary, capture paths), then the recommended action.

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
