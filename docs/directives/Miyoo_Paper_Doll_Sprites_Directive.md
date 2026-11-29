# Miyoo paper-doll sprites: the rolled chimera on screen (Size M)

**Works in the host folder:** `hosts/miyoo/`.

**Depends on:** `docs/directives/Miyoo_Render_Harness_Directive.md`, `docs/adr/ADR-025-shared-core-many-hosts.md` (base commit `677970f3`).

**Read first:** `AGENTS.md`, `hosts/miyoo/README.md`, `ts/src/engine/paperDoll/chimeraSvgCreatureRenderer.tsx`.

## 0. State on 2026-11-28

**Done**

- Layers generated from the studio's paper doll and committed under `hosts/miyoo/sprites/`; a second build gives the same 40 files.
- The host composites them: the rolled parts, a part-by-part reveal, and a pose and panel colour for a win and a loss.
- An earlier side-view build was shown on the device. The owner reports it works and needs better art and spacing.

**Not done**

- `tests/golden.rs` fails: it still expects seed 42, and the scenario now says seed 2. The golden frames are the old text-only ones.
- The unit, headless and sprite tests have not run. Clippy reported one lint, which was fixed; it has not run since.
- The committed front view has not run on a device, and no package was built from it.
- Two parts show placeholders (`chest_light`, `leg_sprint`).
- Not pushed, not merged.

**Next, in order**

1. Make the golden test read the seed from `scenario.txt`, rebuild the goldens, and run every test.
2. Better art and a planned screen layout.

## 1. Why this exists

The owner asked for true image rendering on the Miyoo: a paper doll that shows the creature, not only text.

## 2. Scope

- `ts/tools/miyoo-sprites.tsx` and `hosts/miyoo/tools/rasterize/` generate the PNG layers on the laptop, the same bytes every time. The paper doll sources are used as they are.
- `hosts/miyoo/sprites/mapping.json` maps each part id in `games/chimera_wilds/data.yaml` to art, and says how well it matches.
- The screen script chooses parts and pose. The host only composites: no game rules.
- A reveal is a short, finite animation. There is no endless animation, so the screen is still when it is captured.

Out of scope: new art, sound, other games.

## 3. Verification

From the repo root:

```text
git diff --exit-code 33322f21 -- games engine
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
powershell -File hosts/miyoo/scripts/build.ps1 -Test -Package
```

Expected: the diff is empty; the sprites match; `cargo test` passes with 0 failed, including `sprites.rs` and `golden.rs`; the binary is a 32-bit ARM, statically linked executable.

## 4. Completion criteria

Done condition:

- [ ] Every part id resolves to a picture for every pose, checked by a test (written, not run).
- [ ] The figure shows the parts rolled, with a reveal and win and loss poses (built, not verified by tests).
- [ ] Golden frames include the pictures; one changed pixel fails.
- [x] Parts without matching art are marked on screen and listed.
- [x] `games/` and `engine/` unchanged.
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
<!-- queue:end -->
