# Scrapyard battle view 1: sized fighters, stances, arena and foreground figure, drawn by code (Size L)

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Done |
| Assigned to | devin |
| Branch | directive/rfdgamestudio-scrapyard-battle-view-1-art-directive |
| Base branch | main |
| Base commit | f38d0919520be402f5686d98db6ae246fb231289 |
| Head commit | 6c0d611748d47191c66ebecf5569d46d0ae2a48b |
| Head remote | rfd62794/rfdgamestudio |

**Status log**
- 2026-11-29 · claude-laptop · none → Draft — written after the owner's mockup review; not queued
- 2026-12-02 09:17 · claude-hometower-overseer (delegated) · Draft → Queued — under delegate.envelope
- 2026-12-02 09:18 · claude-hometower-overseer (delegated) · Queued → Approved — under delegate.band-normal, delegate.rate-limit
- 2026-12-02 09:18 · dispatcher · Approved → In progress — dispatched devin on hometower in C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-battle-view-1-art-directive; lane=default; model=swe-2-1-high; perm=accept-edits; persona=steady-builder; agent_id=01M8VHY1A3PKQYQVWHN105N18D
- 2026-12-02 09:21 · dispatcher · launched pid=9640; worktree C:\GitHub\.worktrees\RFDGameStudio--rfdgamestudio-scrapyard-battle-view-1-art-directive; copied ts/src/games/game-metadata.json; provisioned: uv sync --frozen; permission-mode=accept-edits (no `## Sandbox needs` — default deny)
- 2026-12-02 11:01 · agentflow-tick · In progress → Blocked — process gone while the directive still reads In progress; the worktree holds uncommitted files; resume cap reached (2/2); wip commit failed; wip/rfdgamestudio-scrapyard-battle-view-1-art-directive@628c27d pushed
- 2026-12-02 13:06 · agentflow-tick · Blocked → Review — already merged at 0310b7656577b94ec263122b74ff6633e25322c0 [origin] spent: devin 100 min est. n/a
- 2026-12-02 13:28 · devin (delegated) · Review → Done — note: PR #336 merged into base main as bd043731; branch head 6c0d6117 verified ancestor of origin/main; under delegate.done_if_merged
<!-- queue:end -->

**Base:** a builder branches from `main`, which holds `hosts/core`, `hosts/miyoo`, the screens, the sprite gate and the battle view design spec.

**Depends on:** nothing merged. Runs before demo directives 3 and 7. No other builder in `hosts/miyoo`
(demo directive 6 in particular).
**Read first:** `AGENTS.md`, `docs/superpowers/specs/2026-11-29-scrapyard-battle-view-design.md`
(sections 3, 6, 7, 8, 10, 11), `hosts/miyoo/sprites/README.md`, `ts/tools/miyoo-sprites.ts`,
`ts/tools/miyoo-art/`, `hosts/miyoo/tools/rasterize/src/main.rs`, `hosts/miyoo/scripts/sprites.ps1`,
`hosts/miyoo/scripts/contact_sheet.py`, `hosts/miyoo/scripts/build.ps1`,
`hosts/miyoo/tests/approval.rs`, `hosts/miyoo/tests/sprites.rs`.

**Reference code:** none in the tree. The throwaway spike that drew the mockups lived on one machine and is not on `main`; do not look for it. Everything the builder needs (sizes, stances, anchors, budgets, the foreground figure) is in the design spec sections listed above and in this directive. Write the figure and stance code fresh in `ts/tools/miyoo-art/`.

## 1. Why this exists

The owner chose a wide fight view with fighters at about 55%, a comparison card, and impact frames at
about 75%, and earlier asked for several sizes of every sprite and more stances. Today there is one
size and three poses (`idle`, `beaten`, `triumph`), one draw order, and no background picture. Every
stance can be generated at every size, but only the stances the game uses go to the device. The
spike showed the sizes and stances work from the vector art, that the canvas must be wider, and that
its `down` and `cross` stances need redrawing.

## 2. Scope

1. `ts/tools/miyoo-art/` (new files for stances, size rules, arena, foreground figure, burst)
2. `ts/tools/miyoo-battle-sprites.ts` <!-- new: ts/tools/miyoo-battle-sprites.ts -->
3. `hosts/miyoo/tools/rasterize/` and `hosts/miyoo/scripts/sprites.ps1`
4. Generated files under `hosts/miyoo/sprites/battle/` <!-- new: hosts/miyoo/sprites/battle -->
5. `hosts/miyoo/scripts/contact_sheet.py`, the one packaging copy in `hosts/miyoo/scripts/build.ps1`
6. `hosts/miyoo/tests/approval.rs`, `hosts/miyoo/tests/battle_sprites.rs`
   <!-- new: hosts/miyoo/tests/battle_sprites.rs -->
7. `tests/test_scrapyard_battle_art.py` <!-- new: tests/test_scrapyard_battle_art.py -->
8. `hosts/miyoo/sprites/README.md`

## 3. The work

### 3.1 Output

```text
hosts/miyoo/sprites/battle/s55/    layout.json, <part>-<stance>.png, shadow-<stance>.png
hosts/miyoo/sprites/battle/s75/    the same
hosts/miyoo/sprites/battle/s100/   the same
hosts/miyoo/sprites/battle/scene/  layout.json, backdrop-wide.png, backdrop-pit.png,
                                   foreground-a.png,
                                   burst-hit.png, burst-glance.png
hosts/miyoo/sprites/battle/used.json
```

`used.json` is generated from one table in the art code and lists what the game uses:

```json
{"s55": ["guard", "jab", "cross", "kick", "ram", "duck", "hit", "down", "triumph"],
 "s75": ["guard", "jab", "cross", "kick", "ram", "struck"],
 "s100": []}
```

Size `layout.json`: `canvas {width,height}`, `origin [x,y]` (the floor point inside the canvas),
`draw_order {stance: [slots]}`, `shadow {stance: layer}`,
`parts {id: {slot, views: {front: {stance: layer}}}}`. A layer is `file, x, y, anchors, provenance`.
Every part layer has anchor `middle` (where a hit on it is drawn); arms also `hand`; legs also `foot`.

Scene `layout.json`: `layers {name: {file, x, y, provenance}}`, name being the file name without
`.png`. A burst also has `origin [x,y]`, its centre inside its own picture.

The parts drawn are every id the art code registers (12 today), so later parts are covered without a
change here.

### 3.2 Sizes

Design canvas: viewBox x -112, y -40, width 480, height 360. Floor point (128, 302).

| Folder | Scale | Canvas | Origin | Outline px | Ink weight | Surface markings and rivets |
|---|---|---|---|---|---|---|
| s55 | 0.55 | 264 x 198 | 132, 188 | 1.6 | 1.45 | off (`plain` surface, no rivet dots) |
| s75 | 0.75 | 360 x 270 | 180, 257 | 2.0 | 1.2 | on |
| s100 | 1.0 | 480 x 360 | 240, 342 | 2.5 | 1.0 | on |

Ink weight `w`: every ink stroke of width `s` becomes `s + min(s, 3) * (w - 1)`. The outline width
comes from the job, not the fixed constant, in the rasteriser. A part touching the canvas edge stays
an error. Each size is rendered from vector shapes, never resampled.

### 3.3 Stances

Joint coordinates in design units, figure facing right, x right and y down. Torso `at`, turn in
degrees, `yaw` (x squash of the torso and its joints, 1 if absent). Head: turn and shift from the
torso point (0, -76). Arms: elbow from the shoulder, wrist from the elbow. Legs: knee and foot added to
the part's own standing knee and foot (`down` gives fixed canvas points; foot y less the brand drop).

| Stance | Torso at, turn, yaw | Head turn, shift | Left arm elbow / wrist | Right arm elbow / wrist | Left leg knee / foot | Right leg knee / foot | Order | Shadow x, half |
|---|---|---|---|---|---|---|---|---|
| guard | 122,150, 5, .9 | 5, 4,4 | -26,34 / 24,-32 | 30,36 / 14,-40 | -16,8 / -18,0 | 18,6 / 22,0 | H | 130,106 |
| jab | 142,148, 9, .86 | 7, 6,3 | -24,34 / 22,-30 | 48,-14 / 46,-12 | -8,10 / -20,0 | 28,8 / 34,0 | H | 140,112 |
| cross | 170,160, 18, .66 | 12, 6,6 | 54,18 / 60,-12 | 26,44 / 8,-14 | 16,18 / -14,0 | 50,14 / 46,0 | C | 155,122 |
| ram | 152,176, 26, .9 | 14, 4,6 | -44,4 / -24,-36 | 38,20 / 44,-10 | -8,26 / -46,0 | 54,22 / 46,0 | R | 140,128 |
| duck | 134,194, 14, .94 | 8, 8,14 | -28,28 / 24,-30 | 24,32 / 6,-40 | -30,28 / -20,0 | 34,26 / 22,0 | H | 132,112 |
| hit | 102,150, -20 | -30, -6,5 | -36,26 / -34,4 | 44,-4 / 26,-32 | -30,10 / -34,0 | 14,-6 / 18,-26 | S | 112,108 |
| struck | 112,150, -12 | -26, -4,2 | -38,14 / -32,-16 | -26,32 / -30,14 | -24,8 / -26,0 | 8,2 / 8,0 | K | 118,104 |
| down | 124,244, -86, .9 | -68, -12,14 | -40,-14 / -42,-6 | 40,-14 / 36,22 | fixed 232,276 / 290,302 | fixed 218,196 / 252,302 | D | 136,172 |
| triumph | 128,140, 0 | -9, 0,0 | -36,22 / 8,34 | 27,-17 / 1,-40 | -11,0 / -20,0 | 11,0 / 20,0 | S | 128,112 |

Draw orders, back to front (LL, RL legs; LA, RA arms; C chest; H head):

| Code | Order |
|---|---|
| S | LL RL C LA RA H |
| H | LL RL C H LA RA |
| C | LL RL RA C H LA |
| R | LA LL RL C H RA |
| D | RA RL LA C LL H |
| K | RA LL RL C LA H |

- **Redraw `cross` and `down`.** The numbers above are the spike's and read poorly; start from them.
  `cross`: the left fist clearly travels toward the opponent, with the head and chest not hidden behind
  the arm. `down`: unmistakably lying on the floor, head, chest and four limbs separable.
- **Add `kick`:** a front kick with the right leg for a right leg move; the same stance serves a left
  leg move. The kicking foot is the figure's furthest point toward the opponent, hands in guard.
- Today's `idle`, `beaten` and `triumph` files and `layout.json` stay byte identical.

### 3.4 Scene art

Reference the spike's `arena.ts`. `backdrop-wide` (low wide shot, raised ring, floor line at y 362)
and `backdrop-pit` (closer, floor line at y 398) are opaque 640x480 pictures with no alpha: evening
sky, flat mesas, scrap heaps, a crane, ring posts, ropes, spotlights. **Spectator figures are drawn as simple code-drawn silhouettes**.
No words in any picture.

Foreground figure, 640x480 coordinates, lower left, seen from behind, about one eighth of the screen:
`foreground-a`. File and code names say `foreground`.

Constraints, tested: no foreground pixel that is solid (alpha 128 or more) coincides with a solid fighter
pixel, for every part and every `s55` stance in `used.json`, placed with its origin at (300, 362) and,
mirrored, at (480, 362). `foreground-a` keeps at least 3,000 solid pixels above y 388. All those fighter
pixels lie between y 52 and 369. Card placement (`s75` `guard`, origin (98, 356) and mirrored (542, 356))
keeps every solid pixel on screen. Bursts are at most 210 x 210 pixels and 45,000 pixels in area.

### 3.5 Gate, packaging, sheets

- `sprites.ps1` builds both sets; `-Check` compares every file in every subfolder.
- Approval of the new art is by contact sheet, not picture by picture. A group is `s55`, `s75` or
  `scene`. Its files are `used.json`, the group's `layout.json`, and its pictures: for a size, every part
  and shadow picture of a stance listed in `used.json`; for `scene`, every scene picture. The group digest
  is the SHA-256 of the lines `<path relative to sprites/ with "/"> <file SHA-256>`, one per file, sorted
  by path, each ending in a newline. `s100` lists no stance and needs no approval.
- `approved.json` keeps its per-file `sprites` map for today's art, unchanged in meaning, and gains a
  `sheets` map from group to digest. `approval.rs` fails for a group that is not listed, whose digest
  differs, or whose listed picture is missing; it keeps its present checks for the per-file map.
- `build.ps1 -Package` copies only `used.json`, `scene/`, and for each size with a listed stance its
  `layout.json` and listed pictures. A test compares that file set with the three groups.
- Sheets, one per group, at screen size and labelled: `battle-s55.png` and `battle-s75.png` (every part in
  every used stance of that size, with the starter body and one body of the other parts whole in each),
  `battle-scene.png` (backgrounds, foreground pictures, bursts, and still previews of the three shots).
  `battle-s100.png` is written for reference only. `checksums.json` gains the `sheets` digests, and each
  sheet has its digest written on it.

### 3.6 Budgets (tested in Python from the picture sizes)

Sum of width x height of the six cropped part layers of two figures, worst pair among the stances used at
that size, starter body against `head_iron chest_light arm_basic arm_pile leg_basic leg_sprint`: `s55`
at most 70,000; `s75` guard pair at most 110,000; `s75` any attack stance with `struck` at most 120,000.
Decoded bytes (width x height x 4), 12 parts: the used stances of `s55` plus `s75` at most 4.5 MiB; every
generated part layer of all three sizes at most 12 MiB. The files that would be packaged from `battle/`
take at most 5 MB on disk. If a limit is exceeded, report the figures and STOP; do not raise it.

## 4. What NOT to do

Do not edit `hosts/miyoo/sprites/approved.json`. No change to `hosts/core`, screen scripts, `games/`,
`engine/`, golden frames or the web paper doll. No imported, traced or AI-made picture. No franchise,
film or game name anywhere. No brand part art. No new dependency.

## 5. Verification

```
powershell -File hosts/miyoo/scripts/sprites.ps1
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
uv run pytest -q tests/test_scrapyard_battle_art.py
powershell -File hosts/miyoo/scripts/build.ps1 -Test
uv run --no-project --with pillow==11.3.0 python hosts/miyoo/scripts/contact_sheet.py hosts/miyoo/out/review/sheets
cd ts && npx tsc --noEmit
git status --porcelain -- ":(glob)hosts/miyoo/sprites/*.png" hosts/miyoo/sprites/layout.json hosts/miyoo/sprites/approved.json hosts/miyoo/tests/golden hosts/miyoo/tests/golden_scrapyard
```

Expected: every command exits 0 with 0 failed; the last prints nothing; `tsc` reports nothing new
against the base. `-Package` is expected to refuse the new files until approval, so do not run it. The
sprite script needs Docker and `ts/node_modules`; the sheets need `pillow` already cached. If any is
missing or would download, STOP and report. None of these was run by the author of this directive for
the new files.

## 6. Rules for this run

- Non-interactive: a tool call that needs confirmation ends the run. No install, download or fetch.
- Read nothing outside the worktree (the `git show` above is inside it). Do not search for a missing
  file: STOP and write why.
- Commit only on the directive branch. No push to main, no merge, no deploy, no history rewrite.
- Scratch only in `.devin-scratch/`. Public repository: no secrets, private names, device addresses or
  machine paths.
- Do not weaken a test. Status row: Review only when every box below is met.

## 7. Completion criteria

- [ ] Every registered part has all ten stances at all three sizes <!-- test: tests/test_scrapyard_battle_art.py::test_every_part_has_every_stance_at_every_size -->
- [ ] Scene files exist with provenance <!-- test: tests/test_scrapyard_battle_art.py::test_scene_files_are_listed_with_code_provenance -->
- [ ] `used.json` names only generated stances <!-- test: tests/test_scrapyard_battle_art.py::test_used_stances_are_listed_and_generated -->
- [ ] Pixel, byte and disk budgets hold <!-- test: tests/test_scrapyard_battle_art.py::test_sprite_budgets -->
- [ ] Overlap, bounds and anchor tests pass in `battle_sprites.rs`
- [ ] Sheet approval gate and packaging of used stances only; legacy files unchanged; rebuild check clean
- [ ] Sheets and `checksums.json` written

## Report

Sheet file names; the measured pixel, byte and disk figures beside each limit; which stances look weak
by your own eye; anything you moved from the stated geometry. Controller afterwards: look at the three
sheets, record each approved digest in the `sheets` map of `approved.json`, then merge.
