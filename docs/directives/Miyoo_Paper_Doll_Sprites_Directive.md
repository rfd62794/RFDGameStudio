# Miyoo paper-doll sprites: the rolled chimera on screen (Size M)

**Works in the host folder:** `hosts/miyoo/`.

**Depends on:** `docs/directives/Miyoo_Render_Harness_Directive.md`, `docs/adr/ADR-025-shared-core-many-hosts.md` (base commit `677970f3`).

**Read first:** `AGENTS.md`, `hosts/miyoo/README.md`, `hosts/miyoo/sprites/README.md`, `ts/tools/miyoo-art/`.

## 0. State on 2026-11-28

**Done**

- The golden test takes its seed from `scenario.txt`.
- A planned screen layout: the figure in the middle at 256 x 320, each part's name beside it with a line to the part, one result line, two actions side by side. `src/layout.rs` holds the spacing as constants.
- New code-drawn art for all twelve parts in three poses, replacing the paper-doll layers. No placeholders remain.
- An approval gate: packaging fails for any sprite that `sprites/approved.json` does not list as it is.
- An earlier side-view build was shown on the device. The owner reports it works and needs better art and spacing.

**Not done**

- The visual check of the new sprites. `approved.json` is empty, so no package can be built.
- This layout and art have not run on a device.
- Not pushed, not merged.

**Next, in order**

1. The controller checks the contact sheets and records approvals.
2. Build the package and run the render check on the device.

## 1. Why this exists

The owner asked for true image rendering on the Miyoo: a paper doll that shows the creature, not only text.

## 2. Scope

- `ts/tools/miyoo-sprites.ts`, `ts/tools/miyoo-art/` and `hosts/miyoo/tools/rasterize/` generate the PNG layers on the laptop, the same bytes every time. Sprites come from shapes computed in code: no image model, no imported pictures.
- `ts/tools/miyoo-art/parts.ts` gives each part id in `games/chimera_wilds/data.yaml` its art. `ts/src/` is unchanged.
- The screen script chooses parts, names and pose. The host only lays out and composites: no game rules.
- A reveal is a short, finite animation. There is no endless animation, so the screen is still when it is captured.

Out of scope: sound, other games, the studio-wide art kit and its quality tiers.

## 3. Verification

From the repo root:

```text
git diff --exit-code 33322f21 -- games engine
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
```

Expected: the diff is empty; the sprites match; `cargo test` passes with 0 failed, including `sprites.rs` and `golden.rs`; the binary is a 32-bit ARM, statically linked executable. `-Package` stops at the approval gate until every sprite is approved.

## 4. Completion criteria

Done condition:

- [x] Every part id resolves to a picture for every pose, checked by a test.
- [x] The figure shows the parts rolled, with a reveal and three different poses, checked by tests.
- [x] Names overlap neither each other nor the figure for any of the 36 chimeras, checked by a test.
- [x] Golden frames include the pictures; one changed pixel fails.
- [x] `games/` and `engine/` unchanged.
- [ ] The sprites pass the visual check and are recorded in `approved.json`.
- [ ] The render check passes on the Miyoo Mini Plus, and draw times are recorded.

## 5. What NOT to do

- No change under `games/` or `engine/`. No game rules in `src/`.
- Never edit a generated sprite by hand, or update goldens only to make a device difference pass.
- No `--no-verify`, no force push, no merge, no deploy to any site.

## Forbidden Actions

- Merging or pushing to main; force-pushing; `--no-verify` or any other way around the pre-push hook; editing `games/`, `engine/` or `archive/`; writing a device address or credential into any file; deploying to any site; touching protected repos.

## Required from User

Nothing by hand.

## 6. Report

Findings first (what shows, what differs), then evidence (test tail, preview image, `run.log` times), then the recommended action.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Blocked |
| Assigned to | claude |
| Branch | directive/miyoo-paper-doll |
| Base branch | merge/miyoo-clean |
| Base commit | 677970f3 |

**Status log**
- 2026-11-28 20:10 · claude · none → Blocked: committed locally; waiting for the device run by the controller
- 2026-11-28 · claude · Blocked: new layout and art committed locally; waiting for the visual check
<!-- queue:end -->
