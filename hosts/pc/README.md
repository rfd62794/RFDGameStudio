# PC host

Runs the studio's native Lua games in a window on a Windows PC, with the same renderer, screen scripts, sprites and buttons as the device host the profile names. It is a thin adapter over `hosts/core` (ADR-025). See `docs/directives/PC_Harness_Directive.md`.

## Play

Needs Rust and the MSVC build tools. From the repository root:

```
powershell -File hosts/pc/scripts/play.ps1 -List
powershell -File hosts/pc/scripts/play.ps1 -Game chimera_scrapyard
```

| Option | Meaning |
|---|---|
| `-Game ID` | The game to run |
| `-List` | The games that can run |
| `-Scale N` | Size of the 640x480 screen, 1 to 8 (profile: 2). 2 fits a 1080p display |
| `-Seed N` | The same seed gives the same game |
| `-Dev` | Keeps running through errors and reloads changed files on `-Reload` |
| `-Reload` | Asks a running `-Dev` window to load data, rules, screen and sprites again |
| `-FrameDelayMs N` | Waits before each frame; about 32 is the Miyoo's median drawing time |
| `-DeviceProfile NAME` | A file in `profiles/`, or a path to a `.yaml` file |

Close the window to quit, or open the menu and choose Quit. Alt+F4 does not close it.

## Keys

From `profiles/miyoo-mini-plus.yaml`; the window's title names the keys for A, B and the menu:

| PC key | Miyoo button | Intent |
|---|---|---|
| Arrows | D-pad | focus up, down, left, right |
| Space | A | confirm |
| Left Ctrl | B | cancel |
| Left Shift, Right Ctrl | X, SELECT | select |
| E, T | L1, R1 | previous tab, next tab |
| Enter, Esc | START, MENU | open menu |

One press is one intent; holding a key does not repeat it. Presses made while a new figure is being revealed wait their turn.

## Profiles

A profile holds the device's name, scale, frame delay, screen and sprite folders (from the repository root) and key map. Key names are `minifb`'s (`Space`, `LeftCtrl`, `A`, `Key1`, `NumPadEnter`, ...); intents are the shared ones. Add a file to `profiles/` and pass `-DeviceProfile`; no code changes. The screen is 640x480 for every profile.

## Repeatable runs and checks

Flags `play.ps1` does not know go to the host, which takes the same ones as the device host (see `hosts/core/src/app.rs`):

```
powershell -File hosts/pc/scripts/play.ps1 -Game chimera_scrapyard -Seed 7 --headless --script confirm,confirm --frames out/frames
powershell -File hosts/pc/scripts/play.ps1 -Game chimera_scrapyard --headless --bench 200
powershell -File hosts/pc/scripts/play.ps1 -Game chimera_scrapyard --harness harness.txt
```

As on the device, a harness script runs only with `--headless` or `--bench`; in a window only its seed applies. `--bench` draws through a framebuffer in memory, so it measures this PC, not a device.

```
cargo test --locked --manifest-path hosts/pc/Cargo.toml
```

`tests/golden.rs` runs the built PC host on the Miyoo host's golden scenarios and compares every pixel.

## How to add a game

1. Put the game in `games/<id>/` on the four-file contract: `data.yaml`, `ui.yaml`, `systems.yaml`, `logic.lua`. Write the rules in the Lua shared by 5.3 and 5.4.
2. Add a screen script `<id>.lua` to the profile's screen folder (`hosts/miyoo/screens/` for the Miyoo profile). It returns `new(data, ui)`, `view(state)` and `handle(state, intent)`; `version` and `restore` keep the state over a reload. Follow the screens already there. The screen holds no rules.
3. If it shows parts as pictures, they come from the profile's sprite folder (see `hosts/miyoo/sprites/README.md`).
4. `play.ps1 -List` shows it; `play.ps1 -Game <id> -Dev` runs it.

No code in this host names a game. A screen script added to the Miyoo's folder is also what the device host would load.

## What a PC run does not prove

A PC run is not device proof (ADR-028) and supports no claim that a game or device is supported. In particular it does not show:

- that the game runs, or runs fast enough, on the device: the processor, memory and C library differ, and `-FrameDelayMs` only imitates the wait;
- the device's panel: orientation, size, colour or brightness;
- the device's buttons, input driver or framebuffer code, which this host does not run;
- that the packaged app holds the files it needs.

The window is built and tried on Windows only.

## Third-party code

| Crate | Version | Licence | Source |
|---|---|---|---|
| `minifb` (the window) | 0.29.0, pinned | MIT OR Apache-2.0 | https://github.com/emoon/rust_minifb (crates.io) |
| `raw-window-handle` | 0.6.2 | MIT OR Apache-2.0 OR Zlib | https://github.com/rust-windowing/raw-window-handle |
| `winapi` | 0.3.9 | MIT OR Apache-2.0 | https://github.com/retep998/winapi-rs |
| `web-time` | 1.1.0 | MIT OR Apache-2.0 | https://github.com/daxpedda/web-time |
| `cc`, `find-msvc-tools` (build only) | 1.12.0, 0.1.16 | MIT OR Apache-2.0 | https://github.com/rust-lang/cc-rs |
| `shlex` (build only) | 2.0.1 | MIT OR Apache-2.0 | https://github.com/comex/rust-shlex |

Nothing is copied into this repository; the crates are fetched from crates.io and checked against `Cargo.lock`, which also names crates `minifb` uses only on other systems and that a Windows build does not compile. The window crate and its dependencies belong to this crate only, so device builds do not include them. The shared runtime's crates are listed in `hosts/core/Cargo.toml`.
