# Web host

Step 1 of ADR-035: prove the shared native host can run as a WebAssembly/WASI
module and draw the same pixels as the PC host. The adapter is intentionally
thin: it starts `host-core` with the repository's own game, screen and sprite
folders. It holds no game rules and no copies of game files.

Step 1 is headless; step 2 (below) adds the playable page. The playable canvas page, live reload and save transfer
are later steps of the Scrapyard Web Harness directive (kept on branch `directive/rfdgamestudio-scrapyard-web-harness`, commit `fef48c7e`; not copied to main so the queue does not dispatch it twice).

## What the container builds

`hosts/web/Dockerfile` pins:

- base image `rust:1.90.0-bookworm@sha256:3914072ca0c3b8aad871db9169a651ccfce30cf58303e5d6f2db16d1d8a7e58f`;
- Rust 1.90.0 with target `wasm32-wasip1`;
- WASI SDK 34.0, archive SHA-256 `b761e3a0721dbae9c09a0059e5fdb2bf917d1b4a8a7b430fb3b5aafb0984b2c4`;
- Node.js 24.22.3, archive SHA-256 `4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb`. Node 24.15+ supports the modern WebAssembly exception opcodes the WASI build emits; Node 22.14.0 rejected the module with `Invalid opcode 0x1f`.

It builds two things:

- `web-host.wasm`: the WASI adapter in `hosts/web/src/main.rs` over
  `hosts/core`;
- `pc-host`: the real PC host source built in the same container, used as the
  native comparison oracle. The PC host is Windows-first; because Linux minifb
  refuses to compile without a window-system feature even for a headless run,
  the Dockerfile patches a container-local copy to select minifb's `x11`
  feature. `hosts/pc` itself is not changed, and the headless proof never opens
  a window. `pc-linux.Cargo.lock` pins that exact oracle build.

The WASI build uses the same WASI SDK linker/sysroot choices as mlua's wasm
setup plus `-Ctarget-feature=+exception-handling`: Lua's error handling needs
Wasm exceptions, and without the target feature Rust 1.90's LLVM backend cannot
select the exception cleanup instructions.

No game data, rules, screen script or sprite is copied into the image. At run
time the repository is mounted read-only at `/repo`, and a scratch folder is
mounted at `/work` for frames.

## Build and prove

From the worktree root in PowerShell:

```powershell
mkdir .devin-scratch\web-proof -Force | Out-Null
docker build -f hosts/web/Dockerfile -t rfdstudio-web-harness hosts
docker run --rm `
  -v "${PWD}:/repo:ro" `
  -v "${PWD}/.devin-scratch/web-proof:/work" `
  rfdstudio-web-harness
```

The default proof is seed `7`, script `confirm,confirm`. Pass another seed and
script after the image name if needed:

```powershell
docker run --rm -v "${PWD}:/repo:ro" -v "${PWD}/.devin-scratch/web-proof:/work" rfdstudio-web-harness 11 confirm,focus_down,confirm
```

A passing proof ends with:

```text
web proof: 3 frames pixel-identical for seed 7, script confirm,confirm
```

`scripts/prove.js` decodes every PNG itself (PNG chunks, zlib inflate and all
five row filters) and compares dimensions plus every RGB byte; it does not
compare only file hashes. The frames remain under
`.devin-scratch/web-proof/proof/{pc,web}` for inspection.

To run only the WASI module inside the image:

```powershell
docker run --rm -v "${PWD}:/repo:ro" -v "${PWD}/.devin-scratch/web-proof:/work" `
  --entrypoint node rfdstudio-web-harness `
  /opt/rfd-web/run-wasi.js /opt/rfd-web/web-host.wasm `
  --root /repo --game chimera_scrapyard --headless --seed 7 --script confirm,confirm --frames /work/manual-web
```

## Files

- `Dockerfile` - pinned build/proof container.
- `Cargo.toml`, `Cargo.lock`, `src/main.rs` - the WASI adapter crate.
- `pc-linux.Cargo.lock` - pins the container-local Linux build of the PC oracle.
- `scripts/run-wasi.js` - Node WASI launcher; preopens `/repo` and `/work`.
- `scripts/prove.js` - PC-versus-WASI frame comparison.

## Third-party pieces

| Piece | Version | Licence | Origin |
|---|---|---|---|
| Rust toolchain/container | 1.90.0, pinned image digest above | MIT OR Apache-2.0 | https://github.com/rust-lang/docker-rust |
| WASI SDK | 34.0, pinned SHA-256 above | Apache-2.0; wasi-libc portions Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | https://github.com/WebAssembly/wasi-sdk |
| Node.js | 24.22.3, pinned SHA-256 above | MIT | https://nodejs.org/ |
| `mlua`/`mlua-sys`/`lua-src` | locked transitively through `host-core` | MIT | https://github.com/mlua-rs/mlua |
| `x11-dl` | 2.21.0, PC oracle only | MIT | https://github.com/AltF02/x11-rs |

Nothing is copied into this repository from those projects; the container
downloads the pinned toolchain archives at build time.

## Step-1 boundary

The WASI module is a normal preview1 command module running under Node's WASI
host. It proves compilation, filesystem access, Lua execution, rendering and
pixel equality. It is not yet the browser adapter: browser instantiation,
canvas presentation, keyboard/touch input, persistent browser saves and live
reload are deliberately left to steps 2 and 3.

## Step 2: the playable page

`src/browser.rs` is a second binary, `web-host-browser`, linked as a WASI
reactor (`build.rs`) so a web page can drive `host-core` one call at a time
(`web_start`, `web_apply`, `web_draw`, `web_tick`, ...) instead of the blocking
`runner::play`. The page (`page/`) does what `runner::play` does: reveal steps
held for `REVEAL_HOLD`, held A repeating after `HOLD_DELAY` every `HOLD_EVERY`,
ticks while a screen asks for them. The module reports those constants, so they
are not copied. Keys come from `hosts/pc/profiles/miyoo-mini-plus.yaml`, read at
run time. On-screen buttons (D-pad, A/B/X, L1/R1, SELECT/MENU/START) send the
same intents for touch. Quit from the game's menu returns to the start screen.
Saves use the device's names and bytes (`<saves>/<game>/<kind>.save`) in an
in-memory WASI folder and persist in `localStorage`.

The page has phone, tablet and desktop layouts: on narrow screens the buttons sit
under the screen, and on wide screens they sit beside it.

Browsers refuse a module that mixes legacy and new (exnref) Wasm exception
instructions. Rust emits the legacy ones and the WASI SDK's libraries emit the new
ones, so the Dockerfile runs Binaryen's `wasm-opt --translate-to-exnref` on the
browser module only. The browser needs Wasm exnref support: current Chrome,
Edge and Firefox do, and so does Safari 18.4 or later.

```bash
bash hosts/web/scripts/build-browser.sh        # pinned container -> hosts/web/out/*.wasm
bash hosts/web/scripts/build-browser-windows-local.sh  # Windows fallback when Docker/WSL2 is unavailable
cd hosts/web && npm ci                         # WASI shim (+ Playwright for the check)
node scripts/serve.js                          # http://127.0.0.1:8765/  (127.0.0.1 only)
npx playwright install chromium && node tests/browser.test.js
```

`tests/browser.test.js` runs headless Chromium as iPhone 13, Pixel 7, iPad Mini
(landscape) and a 1366x820 desktop. It plays seed 7, script `confirm,confirm`:
touch on the A button for the phones and tablet, and the profile's Space key on
desktop. After every press it compares the canvas pixel for pixel with the
step-1 WASI build's headless frames (step 1 proves those are the PC host's). It
also checks that nothing leaves the viewport and that saves persist across a
reload, and writes screenshots to `hosts/web/out/shots/`.

**Save storage when the browser misbehaves.** A stored save that is not base64 is
ignored instead of stopping the game. When the browser refuses to store a save
(storage full or blocked), play goes on and the page notes it in
`window.__harness.storageWarning`. A `.save` the host removes (a damaged save it
sets aside as `<kind>.save.bad`) is dropped from storage too, so it does not
return on reload. After a quit, *Export saves* exports what is stored, so a save
imported on the start panel comes out unchanged. *Import saves* refuses a file
larger than 1 MiB. A live-reload scan that fails (a file gone between listing and
fetch) is skipped and tried again on the next scan.

```bash
cd hosts/web && node tests/saves.test.js
```

`node tests/serve.test.js` (no browser) checks the server's path containment: `contain()` is run under both POSIX and Windows (`path.win32`) rules, and the live server is sent raw request lines with `..`, encoded and double-encoded dots and separators, backslashes, drive letters, NUL, trailing dots and a symlink that leaves the served folder. All must be refused (400/403/404).

| Piece | Version | Licence | Origin |
|---|---|---|---|
| `@bjorn3/browser_wasi_shim` | 0.4.2 (npm, served from node_modules) | MIT OR Apache-2.0 | https://github.com/bjorn3/browser_wasi_shim |
| Binaryen (`wasm-opt`) | version_134.a, pinned SHA-256 in the Dockerfile | Apache-2.0 | https://github.com/WebAssembly/binaryen |
| Playwright (dev, browser check only) | 1.66.0 | Apache-2.0 | https://github.com/microsoft/playwright |

## Step 3: develop with it

- **Live reload, no Rust build.** Open `/?dev=1` or tick *Live reload*. The host
  starts with `--dev`. Every 500 ms the page compares the server's manifest
  (size + mtime per served file). It loads only the changed files into the
  module's in-memory filesystem and rewrites the host's own `reload` marker, and
  `Host::poll` reloads exactly as it does on the PC (state kept when the screen
  allows it, the error banner on a bad edit). Game data, rules, screen scripts
  and sprites all reload this way.
- **Saves both ways.** *Export saves* downloads the game's `<kind>.save` files
  byte for byte, which are the device's own files. *Import saves* takes
  `<kind>.save` files from a handheld and starts the game again on them.
- `serve.js --root DIR` serves another checkout or a copy.

```bash
cd hosts/web && node tests/dev.test.js
```

It copies the served folders to a temporary directory and opens the page as a
Pixel 7 with `?dev=1`. It then changes one line of the screen script
(`TITLE_PROMPT`) and requires the host to log `reload ok` and the frame to
change. It exports the save, starts the step-1 WASI build (the PC host's
`host-core`) on it headless with `--saves` and requires no complaint, then
imports it into a fresh desktop browser.
