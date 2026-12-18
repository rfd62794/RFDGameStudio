# Paper-doll sprites

Pictures for the creature figures on the Miyoo host: one layer per part, view and pose (the only view so far is `front`; a part without another view is shown from the front, mirrored when it faces left), a backdrop per pose, and `layout.json` (canvas size, layer positions, pivot and anchors per part, draw order, reveal order, ground line, safe margin). Everything here except `approved.json` and this file is generated. Do not edit it by hand.

## Rebuild

```
powershell -File hosts/miyoo/scripts/sprites.ps1
powershell -File hosts/miyoo/scripts/sprites.ps1 -Check
```

`ts/tools/miyoo-sprites.ts` draws each layer from the code in `ts/tools/miyoo-art/`; `tools/rasterize` renders the SVG with `resvg`, adds the heavy line round each part, and writes cropped RGBA PNG files. `-Check` rebuilds and fails if any file differs. The same sources give the same bytes.

## Visual check and approval

No sprite goes to a device until someone has looked at it.

```
uv run --no-project --with pillow==11.3.0 python hosts/miyoo/scripts/contact_sheet.py hosts/miyoo/out/review/sheets
```

This writes `parts.png` (every part in every pose), `bodies.png` (every chimera) and `checksums.json`. The checker, not the build, copies the checksums of what passed into `approved.json`, which starts empty. `scripts/build.ps1 -Package` runs `tests/approval.rs` first and stops for any file that is not listed or has changed since.

For review only, the six plain brand bodies (not themselves parts of either game) can be written as layers in the same job format, then rasterised with `tools/rasterize` like the game's:

```
cd ts && npx vite-node tools/miyoo-brand-jobs.ts -- ../hosts/miyoo/out/brand-work
```

## How the art is drawn

- Design units are the studio's "hero" size, 256 x 320, and the layers are rendered at that size: one unit is one pixel.
- Shapes only: polygons, circles, paths, superellipses and tapered limb segments computed from numbers.
- One light from the top left: a gradient, a hard-edged shadow and a rim of light clipped to each form, surface markings per brand (panel seams, rivets, vents, bands, scales, rings, facets), thin lines between forms and a heavy line round each part.
- A limb is drawn from joint to joint, so a pose is a set of joint coordinates (`miyoo-art/poses.ts`). Every part keeps 8 pixels clear of the canvas edge, every foot rests on one ground line, and every limb and head overlaps any torso.

## Which art each part gets

| Part | Name | Brand shapes | What makes it that part |
|---|---|---|---|
| `head_basic` | Cracked Skull | Mirefaith | Bone colours, crack, welded patch |
| `head_tactical` | Tactical Visor | Quicksilver | Wide visor, side pods, top sight |
| `head_iron` | Iron Dome | Tidalcapital | Iron grey helmet with a brow band |
| `chest_basic` | Ribcage Plating | Mirefaith | Rust colours, open ribs, patch and gouge |
| `chest_heavy` | Blast Shield Torso | Icevault | Armour block with a hazard chevron |
| `chest_light` | Carbon Mesh | Quicksilver | Dark weave in a narrow waist |
| `arm_basic` | Scrap Arm | Trueflame | Scrap colours, patch, a snapped claw |
| `arm_pile` | Pile Driver | Icevault | Yellow, piston behind the elbow, striped ram |
| `arm_grab` | Grapple Claw | Tidalcapital | Red ringed arm with a pincer |
| `leg_basic` | Salvage Leg | Prismworks | Dull crystal, patch and gouge |
| `leg_sprint` | Sprint Coil | Trueflame | Backward joint with a coil on the shin |
| `leg_stomp` | Stomp Boot | Icevault | Oversized boot with an orange sole |

The 18 Chimera Scrapyard brand parts (`<Brand>_<slot>`, drawn by `miyoo-art/brand-<brand>.ts`) each have their own picture:

| Slot | Trueflame (fire, forge iron) | Icevault (white ice) | Quicksilver (courier) |
|---|---|---|---|
| `head` | One lens under a flame crest | Frost cap and icicles | Fan of swept blades |
| `chest` | Anvil with a furnace | Ice ribs and shoulder crystals | Crossed straps and fins |
| `left_arm` | Hammer-face fist | Frozen beam and maul | Three curved talons |
| `right_arm` | Hammer with an eye | Giant's fist | Sealed letter in a clamp |
| `left_leg` | Bellows thigh | Icicle knee, snowshoe | Winged wheel |
| `right_leg` | Anvil foot | Tracked foot with white lugs | Coil spring foot |

## Poses

| Pose | Meaning | Body |
|---|---|---|
| `idle` | Standing | Arms held away from the body |
| `beaten` | The player won | Knees buckled, torso slumped, head hanging, arms limp |
| `triumph` | The player lost | Wide stance, right arm thrust up, left hand drawn to the hip |

## Provenance and licence

- **Method:** every sprite is made by code. `layout.json` records `{"method":"code","ai_image_model":false}` for each one. No image model made any picture, and no picture was imported, traced or embedded.
- **Authorship:** the shapes were written in this project as code, by its AI coding agents, and fall under the repository's MIT licence.
- **The studio's paper doll** (`ts/src/engine/paperDoll/`) is no longer used by this host and is unchanged.
- **Tools:** `resvg` (see `tools/rasterize/Cargo.lock`) runs only on the PC. The device reads PNG with the `png` crate (MIT or Apache-2.0).

## Battle view art (`battle/`)

The wide battle view has its own tree, generated by `ts/tools/miyoo-battle-sprites.ts` from `ts/tools/miyoo-art/` (`battle-stances.ts` holds the stance table, `battle-sizes.ts` the sizes and the `used.json` table) and rasterised by `tools/rasterize` like the paper doll. `sprites.ps1` builds both sets; `-Check` compares every file in every subfolder.

```text
battle/s65/ s75/ s100/   layout.json, <part>-<stance>.png, shadow-<stance>.png
battle/scene/            layout.json, backdrop-wide, backdrop-pit, foreground-a, burst-hit, burst-glance
battle/used.json         the stances the game uses, per size
```

- Three vector-rendered sizes (55%, 75%, 100% of the design canvas), each with its own outline width and ink weight. The 55% size draws no surface markings or rivets. Nothing is resampled.
- Ten stances: `guard jab cross kick ram duck hit struck down triumph`. Every registered part is drawn in every stance at every size; only the stances in `used.json` go to the device.
- Each part layer has anchor `middle`; arms also `hand`; legs also `foot`. `draw_order` is per stance. A scene burst's `origin` is its centre inside its own picture.
- Approval is by contact sheet, not file by file: `contact_sheet.py` writes `battle-s65.png`, `battle-s75.png` and `battle-scene.png` (plus `battle-s100.png`, reference only) and puts each group's digest in `checksums.json` under `sheets`. The digest is the SHA-256 of the lines `<path relative to sprites/> <file SHA-256>`, sorted by path, each ending in a newline, over `used.json`, the group's `layout.json` and its pictures. After looking at the sheets, whoever checks copies the digests into the `sheets` map of `approved.json`. `tests/approval.rs` refuses a group that is not listed, whose digest differs or whose listed picture is missing.
- `build.ps1 -Package` copies only `used.json`, `scene/`, and for each size with a listed stance its `layout.json` and listed pictures.
- Tests: `tests/test_scrapyard_battle_art.py` (every part and stance, scene provenance, `used.json`, budgets) and `hosts/miyoo/tests/battle_sprites.rs` (bounds, anchors, foreground and card placement).

## Reusable tools (data-driven, not Scrapyard-only)

- **Size as one setting:** `ts/tools/miyoo-art/battle-sizes.json` holds each size's scale, line weights and used stances and which size the wide (`wide`) and card/impact (`near`) shots draw. Canvas and floor point are derived. `tests/test_miyoo_art_tools.py` fails if `hosts/core/src/battle_art.rs` (`WIDE`, `NEAR`) or `battle/used.json` disagree with it.
- **Pose and part coverage:** `uv run --no-project --with pyyaml python hosts/miyoo/scripts/sprite_coverage.py` lists every part a game can field that lacks a layer for a stance a packaged size uses (exit 1). Games and sizes come from `games/*/data.yaml` and `battle/used.json`.
- **Model contact sheet:** `uv run --no-project --with pillow==11.3.0 --with pyyaml python hosts/miyoo/scripts/model_sheet.py OUT [--game G] [--size S] [--model M]` writes, per size and model (a part family, one part per slot), the whole figure and each named part in every used stance. Used for the visual check before `approved.json` changes.
