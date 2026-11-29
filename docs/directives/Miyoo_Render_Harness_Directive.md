# Miyoo render harness: repeatable runs, golden frames, device comparison (Size S)

**Works in the host folder:** `hosts/miyoo/`.

**Depends on:** `docs/directives/Miyoo_Host_Phase1_Directive.md`, `docs/adr/ADR-028-automated-device-proof-miyoo-supported.md` (base commit `13bc443c`).

**Read first:** `AGENTS.md`, ADR-025, ADR-028, `hosts/miyoo/README.md`.

## 0. State on 2026-11-28

**Done**

- Host: an optional harness file (seed and input script), `--frames` PNG output in headless mode, golden frames with a pixel test that writes diff images.
- Device tooling (outside this repository): a `render` action that runs the scenario on the device and compares it with the goldens. Tested against a stand-in device.

**Not done**

- The render check ran on the device on 2026-11-28 about 19:56: 11 of 11 frames pixel-identical to the goldens, `exit 0`. Buttons were injected by software. Result: `docs/state/miyoo-host/phase1.md` (section "Render harness run") and `docs/state/miyoo-host/render-run.log`.
- Frame-time budgets are provisional; they come from one device run.
- Not pushed, not merged.

**Next, in order**

1. Push this branch with a normal `git push`.
2. Done 2026-11-28: the rebuilt package ran the render check on the device.
3. Done: the result is recorded under `docs/state/miyoo-host/`.

## 1. Why this exists

ADR-028 makes an automated framebuffer capture device proof. A proof that can be repeated needs the same seed and inputs every time, and an expected picture to compare with.

## 2. Scope

**Host (`hosts/miyoo/`)**

- `--seed N` and `--script intents` stay. `--harness FILE` reads both from an optional file; flags win; a missing file means normal play; a malformed file is an error.
- On the device only the seed applies. Buttons come from the device, so the device input path is what gets tested.
- `launch.sh` passes `--harness harness.txt`, a file in the app folder that normally does not exist.
- `--headless --frames DIR` writes `step-NN.png` for the start and after each intent, from the same renderer the device uses. The intent that quits draws no frame.
- `tests/golden/scenario.txt` and its `step-NN.png` frames. `tests/golden.rs` fails on any changed, missing or extra frame and writes diff images under `target/tmp/`.

**Device tooling (not in this repository)**

- Write the harness file, open the app, press the script's buttons, capture each frame, compare pixel by pixel with the goldens, check frame times in `run.log` against budgets, write a report, and remove the harness file.

Out of scope: sound, other games, other devices, any change to the game or its screen.

## 3. Verification

From the repo root:

```text
git diff --exit-code 33322f21 -- games engine
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
```

Expected: the diff is empty; `cargo test` passes with 0 failed, including `golden.rs`; `file` reports a 32-bit ARM, statically linked executable.

After a change that is meant to alter the picture: `powershell -File hosts/miyoo/scripts/build.ps1 -UpdateGolden`, look at every changed PNG, and commit them with the change.

## 4. Completion criteria

Done condition:

- [x] A run with the same seed and script gives the same frames, checked by a test.
- [x] Golden frames are committed; one changed pixel fails the test and writes a diff image.
- [x] The device tooling's tests pass against the stand-in device.
- [x] `games/` and `engine/` unchanged.
- [ ] The render check passes on the Miyoo Mini Plus: every frame identical to its golden, frame times within budget, `exit 0`, and no harness file left on the device. The 2026-11-28 run shows identical frames and `exit 0`; the budget check and harness-file removal are not confirmed in the committed record.
- [x] The device result is recorded under `docs/state/miyoo-host/`.

## 5. What NOT to do

- No change under `games/` or `engine/`. No game rules in `src/`.
- Never commit a device address, user name or password.
- Never update goldens only to make a device difference pass.
- No `--no-verify`, no force push, no merge, no deploy to any site.

## Forbidden Actions

- Merging or pushing to main; force-pushing; `--no-verify` or any other way around the pre-push hook; editing `games/`, `engine/` or `archive/`; writing a device address or credential into any file; deploying to any site; touching protected repos.

## Required from User

Nothing by hand. The controller needs the device on a trusted network for the run, and turns its Wi-Fi off afterwards, because the stock network access is not protected.

## 6. Report

Findings first (what ran, what differed), then evidence (test tail, report path, `run.log` summary), then the recommended action.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Blocked |
| Assigned to | claude |
| Branch | directive/miyoo-render-harness |
| Base branch | docs/miyoo-supported |
| Base commit | 13bc443c5e00f7e5a3771b64199b9254e19d3b34 |

**Status log**
- 2026-11-28 19:35 · claude · none → Blocked: committed locally; waiting for the push and the device run by the controller
<!-- queue:end -->
