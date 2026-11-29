# Shape art kit and handheld UI system

## Why this exists

Robert, 2026-11-28: "We need to plan different Layout Options and UI Systems for the Miyoo as
well. All Graphics/Rendering/Image Methods need to be built to be reusable by the Studio, and we
may have components to help with this. Immediately better robots, but can you also do creatures,
animals, other things?"

Art rules (same day): maths and shapes only, no AI image models, every sprite gets a visual check
by the controller before it is used.

**Depends on:** the Miyoo support branch merged; coordinate with the open paper-doll branch (one
builder per area).

## What already exists (checked on origin/main)

- `ts/src/engine/artGen/shapes.ts`: renderShape, renderPolygonPoints, renderSpikyStar,
  renderEllipse, renderTeardropFin, renderRadialBurst, renderIrregularFragment,
  renderSigmoidBulge, canvas path helpers, svgToCanvas; `seededRandom.ts`.
- `engine/ui/resolver.lua`: `resolve_layout` and `resolve_viewport` turn a `ui.yaml` layout tree
  into pixel rectangles. Games already ship `ui.yaml`.
- `ts/src/ui/components/`: Badge, Button, Card, EmptyState, EndStateScreen, Modal, Panel,
  ProgressIndicator, StatBar, TabBar, TitleScreen and others.

## Part A: shape art kit (reusable by every host)

1. Extend `ts/src/engine/artGen/` with the missing primitives: superellipse, tapered limb
   segment, regular polygon with scale, smooth closed spline (Catmull-Rom to Bezier), shared
   outline and top-left-light gradient helpers. Existing outputs stay byte-identical.
2. A **drawable** is data: id, kind (mech part, creature, prop), layers with anchors and draw
   order, palette name, named poses given as joint coordinates, seed.
3. One export step renders drawables to SVG for the web and to cropped PNG layers plus a layout
   file for native hosts. Deterministic, with a check mode that fails on drift.
4. A contact sheet command lists every drawable and pose at device size and 3x.
5. Approval manifest with checksums; packaging fails on an unapproved or changed sprite.

First set: the mech parts, then creatures and props (fox, fish, owl, slime, beetle, tree, chest,
crystals were sampled on 2026-11-28; beetle legs need contrast on dark backgrounds, fox forelegs
need better joints, tree foliage should be rounder).

## Part B: handheld UI system (640x480, D-pad and A, B, START, SELECT, L, R)

Screens are declared in `ui.yaml` and resolved with `engine/ui/resolver.lua`; the host only draws
rectangles it is given and reports intents.

Layout options:

```
A. Centre stage            B. Split pick             C. Grid bag                D. Path map
+--------------------+     +---------+----------+    +--------------------+     +--------------------+
| title       stats  |     | list    | preview  |    | [] [] [] [] []     |     |      o---o         |
|  part   BIG   part |     | > item  |  art     |    | [] [] [] [] []     |     |  o--<     >--o     |
|  part   ART   part |     |   item  |  stats   |    | [] [] [] [] []     |     |      o---o         |
| result / actions   |     |   item  |  compare |    | details of cursor  |     | risk per branch    |
| hints              |     | hints              |    | hints              |     | hints              |
+--------------------+     +--------------------+    +--------------------+     +--------------------+
fights, reveal              builder, shop, zones      salvage inventory          run map
```

Components (each with a web counterpart where one exists): title bar, footer hints, list with
cursor, grid with cursor, stat bar, budget meter, risk badge, comparison panel, modal menu, map
node and edge, toast line. One focus model: D-pad moves focus, A confirms, B goes back, L and R
switch tabs, START opens the menu. Theme tokens (colours, spacing on an 8 px grid, two font
sizes minimum 14 px).

Tests: every screen's rectangles stay inside the screen with no overlap, at the longest strings;
golden frames per layout; focus order reaches every control.

## Part C: sprite schema, sizing and porting

Owner, 2026-11-28: "We also need to plan a Schema for Sprite Handling on the Miyoo including
Sprite Resizing and the Tools necessary, as well as Safe Size Presets, to make this easier to port
assets from game to game as well, within the studio."

### Source of truth

A sprite is described once, in design units, and rendered to each size. Games reference an id and
a preset, never a file path or pixel size.

```yaml
id: mech/icevault/head          # namespace/theme/name, unique in the studio
kind: part                      # part | creature | prop | ui | background
source: {module: art/mech, function: head, args: {theme: Icevault}}
design: {width: 256, height: 320}
anchors: {pivot: [128, 62], neck: [128, 86]}   # design units; every part kind lists the anchors it needs
layer: {slot: head, z: 60}
poses: {idle: {}, beaten: {tilt: -12}, triumph: {lift: 6}}   # joint coordinates or transforms
palette: icevault
outline: 3                      # design units; never below 2 output pixels
detail_min_px: 96               # shapes tagged detail are dropped below this output height
presets: [icon, small, medium, hero]
provenance: {method: code, author: studio, licence: MIT, ai_image_model: false}
```

### Safe size presets (output pixels, multiples of 8)

| Preset | Size | Use on 640x480 |
|---|---|---|
| icon | 32 x 32 | list rows, badges |
| small | 64 x 64 | grid bag, map nodes |
| medium | 128 x 128 | preview panel, enemy |
| large | 192 x 192 | split-screen art |
| hero | 256 x 320 | centre-stage creature |
| backdrop | 640 x 480 | full screen |
| gb | 16 x 16, 4 colours | later GB export (experimental) |
| gbc | 32 x 32 | later GBC export (experimental) |
| gba | 64 x 64, 15 colours + clear | later GBA export (experimental) |

Safe area: 8 px from every screen edge. A sprite keeps its aspect ratio, is centred on its pivot
inside the preset box, and parts of one body always render at the same scale.

### Resizing rules

1. Code-drawn sprites are **re-rendered** at the target size. Bitmaps are never upscaled.
2. Pivot and anchors scale with the art and snap to whole pixels; layers must still join.
3. Outlines scale but stay at least 2 px; detail shapes drop below `detail_min_px`.
4. Imported bitmaps (licence required) may only be reduced, with premultiplied alpha; pixel art
   only by whole factors with nearest-neighbour.
5. Console presets reduce to a fixed palette and are checked by eye like everything else.

### Output (host-neutral)

Per preset: `atlas.png` (largest 1024 x 1024) and `atlas.json` with, per sprite and pose: rect,
trim offset, pivot, anchors, z and source checksum. Web and native hosts read the same files.

Budgets on the Miyoo: decoded sprites for one screen at most 8 MB; draw time within the host's
frame budget. Both are checked by tests.

### Tools (one command, `art`)

| Command | Does |
|---|---|
| `art build [--preset]` | renders sources into atlases, deterministic |
| `art check` | fails on drift, missing anchors, size or budget breaches, unapproved sprites |
| `art sheet` | labelled contact sheet at each preset and 3x, for the visual check |
| `art approve <id>` | records the checksum after the check |
| `art port <id> --to <game>` | adds the sprite to a game's manifest and reports missing anchors or presets |
| `art import <file>` | brings in a licensed image; refuses without source, author and licence |

A game lists what it uses in `art.yaml` (id, preset, poses). Porting a sprite to another game is
adding that line.

## Settled 2026-11-28

- Sprites come from the project's own shape-drawing code. Import no outside art for now.
- The controller does the visual check and records approvals.
- Finish the missing themes. `wolf.png` (test fixture) and `hero.png` (unused, archive) come from a 3D creature model system noted for later exploration.

## Part D: quality tiers and storage

Owner, 2026-11-28: "your basics work, but I feel like we can do better, and need to plan on
different quality level images and sizes for each item anyways, if we can convert them to
code/data, they're cheaper to store and regenerate compared to Raw Images."

### Quality tiers

Quality and size are separate choices. Size picks a default tier; a game or device may override it.

| Tier | Name | Default for | Adds to the tier before |
|---|---|---|---|
| q0 | mark | icon 32 | strong silhouette, 2 or 3 flat colours, heavy outline |
| q1 | flat | small 64 | every main part, flat colour, one shadow shape |
| q2 | shaded | medium 128, large 192 | hard-edged shadow and highlight clipped to each form, eyes and joints |
| q3 | detailed | hero | maths textures (scales, fur tufts, feathers, panel lines, rivets), rim light, thick outer and thin inner lines |
| q4 | showcase | web 512 and up | glow, particles, scene backing |

Each shape carries `min_tier`, so one description gives every tier. A lower tier is drawn on
purpose (simpler, thicker), not a shrunken copy of a higher one. Build proportions from joints and
volumes before adding surface detail.

### Storage layers

| Layer | Contents | Kept in git |
|---|---|---|
| recipe | id, generator, parameters, palette, seed, poses | yes |
| shape list | resolved shapes, for hosts without the generator and for hand tuning | only when hand tuned |
| baked atlas | PNG per size and tier a game actually uses | no: build cache, with checksums |

Measured on the first 12 samples (one pose, 2026-11-28, average per sprite): compressed shape data
1.6 KB (all sizes); unoptimised PNG 1.6 KB at 32, 4.1 KB at 64, 10 KB at 128, 18 KB at 192, 29 KB
at 256x320, 63 KB for all five. At icon size data gives no saving. A recipe averaged 76 bytes, but
relies on shared drawing code. The Miyoo bakes on the PC at build time.

The `art` tool gains `--tier`, reports bytes per item per layer, and `art convert` for the owner's
own drawings and licensed non-AI art (pixel art into palette and runs without loss; flat art into
polygons, recording source and licence). AI-generated images are never converted.

## Part E: assets as data, for 2D and 3D

Owner, 2026-11-28: "It's not a matter of Image Storage, it becomes a matter of repeatability for
reusable Cheap 2D/3D Components of varying quality and graphical expense, assets as YAML, or some
other method, is invaluable, and can be improved over time."

This part governs Parts A to D where they differ: **an asset is a data file; code only implements
forms and renderers.**

### Format

YAML is the authored source, checked against a schema and compiled to JSON that hosts read.

```yaml
asset: creature/fox
version: 3
skeleton:
  root: {at: [0, 0, 0]}
  neck: {parent: root, at: [0, 10, 4]}
parts:
  - {id: body, joint: root, form: {type: ellipsoid, size: [12, 9, 14]}, paint: fur, tier: q0}
  - {id: tail, joint: root, form: {type: taper, from: [0, 2, -6], to: [0, 9, -15], radii: [3, 1]}, paint: fur, tier: q0}
  - {id: whiskers, joint: neck, view2d: {type: lines, points: [[4, 0], [9, 1]]}, paint: ink, tier: q3}
palettes: {default: {fur: "#e8702a", ink: "#05070c"}}
poses: {idle: {}, alert: {neck: {rotate: [-12, 0, 0]}}}
```

- **Forms** have a 2D and a 3D meaning: box, ellipsoid, taper, extruded polygon, lathe. Existing
  box models are the box case.
- **2D-only layers** (`view2d`) hold outlines and detail a projection cannot give. A flat asset may
  use only these and then has no 3D output.
- Parts reuse other assets by id, so a head, wheel or door is made once.

### Cost tiers (starting limits per asset; measure, then adjust; tests enforce)

| Tier | 2D shapes | 3D triangles |
|---|---|---|
| q0 | 12 | 60 |
| q1 | 30 | 200 |
| q2 | 80 | 600 |
| q3 | 250 | 2,000 |
| q4 | 600 | 8,000 |

Each build reports shapes, triangles, bytes and draw time per asset and tier. A device declares the
highest tier it affords.

### Repeatable and improvable

- Same data, tool version and seed give identical output.
- A game lists assets in `art.yaml`; `art.lock` pins version and checksum. Nothing changes in a
  game until it takes the update.
- `art diff` shows old and new side by side at every tier; the controller checks it by eye.
- Improving a form or renderer upgrades every asset that uses it, through the same diff and check.

### Views

Owner, 2026-11-28: "We need to be able to show your Chimera Mech & The Opposing Mech, meaning we
need them left/right until we have front/back images for all parts." Every asset layer names its
`view` (`front` now; `back` and `side` later). Battle screens place the two sides left and right
and mirror the opponent at draw time. A back view replaces the mirrored front part by part once
every part in use has one.

**Default views** (owner, 2026-11-28): front, left, right and back for models and sprites. Each
view resolves in order: authored 2D layers; projection of the 3D forms (yaw 0, 90, 180, 270); a
left/right mirror for symmetric assets only; otherwise the front view, reported as missing.
Asymmetric assets are not mirrored as finished art. The battle screen's flip of the opponent is a
stopgap until side views exist.

## Part F: textures, common objects and imports

Owner, 2026-11-28: "The Box Models need to be converted into the Asset Library where possible, as
well as Common Objects, Textures, etc, into Data/YAML where possible."

- **Textures are data:** a YAML recipe of maths layers (fill, stripes, spots, checker, brick,
  planks, noise, scales, weave, rivets, grain, ripple) with palette, scale and seed. It tiles
  without seams, resolves per quality tier, applies to a 2D shape or a 3D face, and bakes for
  small devices.
- **Common objects** (crate, barrel, door, fence, wall, roof, table, chair, lamp, well, signpost,
  rock, bush, tree, tools, food, containers) are assets built from 3D forms, so all four views
  come from one file, and they reuse each other by id.
- **Box models** become the `box` form through a converter from a neutral cuboid-and-bone input.
  Marks and paint become texture layers.
- **Provenance gate:** an asset enters this public repository only with a record showing where it
  was made and its licence. Material from a private project is converted into private staging and
  crosses only after that record exists, following the AGENTS.md crossing checklist: no upstream
  names or data, no private prefixes, fresh history.
- A coverage report lists what converted fully, what lost detail and what stays unconverted.

## What NOT to do

No game rules in a host. No imported art without the licence rule and a visual check. No AI
image models. No change to how existing web games look. No push to main, merge or deploy.

## Verification

```
cd ts && npx vitest run
uv run pytest -q -m "not e2e and not slow"
```
plus the host's golden tests for the screens added.

## Report

Contact sheet path, test tails, which existing components were reused, and what stayed duplicated.
