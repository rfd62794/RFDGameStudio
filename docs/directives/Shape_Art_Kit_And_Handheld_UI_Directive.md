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
