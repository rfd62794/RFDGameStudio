# Studio asset library: data only, with prefabs

## Why this exists

Owner, 2026-11-28: "I want to have pre-fabs in Assets, in Data/YAML to make reuse rapid, this
includes particle effects where possible, how do we plan a proper asset library using ONLY Data,
of a Wide Range and Categories, Types, etc?"

Builds on `Shape_Art_Kit_And_Handheld_UI_Directive.md` (Parts A to F) and unifies it with the
animation and effects directives. Where file formats differ, this document governs.

## The rule

**Content is data. Code is a small, fixed vocabulary.** A file may name forms, layer types, easing
curves and renderers that code provides. It may not contain code or expressions. When something
cannot be expressed, add one primitive to the vocabulary, reviewed and tested, then use it from
data. Parameter use is limited to references (`$name`) and numeric `scale`.

## Layout

```
library/<type>/<category>/<name>.yaml     host neutral, at the repository root
library/catalog.json                      generated, never edited
ts/src/engine/{shapeKit,anim,fx}/         vocabulary and renderers only
```

Several roots may be loaded: the public `library/` and private packs kept elsewhere in the same
format. An id is unique across roots; a public file may not depend on a private one.

## One envelope for every file

```yaml
id: creature/forest/fox          # type/category/name, lower case, stable
type: creature
version: 1
name: Fox
tags: [forest, animal, small]
provenance: {method: code, author: studio, licence: MIT, ai_image_model: false}
params:                           # what a user of this file may change
  palette: {default: default, options: [default, arctic, shadow]}
  scale: {default: 1, min: 0.5, max: 2}
uses: [texture/organic/fur, rig/profile/quadruped]
body: {}                          # type specific content
```

## Types and categories

| Group | Types | Example categories |
|---|---|---|
| Foundation | palette, material, texture | biome, brand, organic, stone, wood, metal, cloth |
| Characters | creature, humanoid, part | forest, ocean, cave, polar; mech slot by brand |
| Objects | prop, structure, nature, item | furniture, container, tool, food, light, wall, roof, fence, tree, rock, equipment, loot |
| World | tile, backdrop, scatter | terrain, edge, water, sky, interior |
| Effects | effect | impact, slash, projectile, trail, aura, ambient, weather, status, interface |
| Motion | rig, clip, motion_set | humanoid, quadruped, bird, fish, serpent, blob, prop |
| Interface | token, icon, component, layout, screen | battle, inventory, shop, map, menu; handheld, phone, desktop |
| Sound (later) | sound | hit, step, interface, ambient |
| Composition | prefab, pack | character, structure, encounter, scene, screen; theme packs |

## Prefabs

A prefab composes other files and adds no geometry of its own.

```yaml
id: prefab/camp/campfire
type: prefab
version: 1
params: {warmth: {default: ember, options: [ember, spirit]}}
body:
  nodes:
    - {id: logs, use: prop/camp/log_ring}
    - {id: flame, use: effect/ambient/flame, at: logs.top, with: {palette: $warmth}}
    - {id: smoke, use: effect/ambient/smoke, at: flame.top, tier: q2}
    - {id: seat, use: prop/furniture/log_seat, at: [-60, 0], repeat: {count: 2, mirror: true}}
  states:
    lit: {show: [flame, smoke]}
    out: {hide: [flame], with: {smoke: {rate: 0.3}}}
```

- Placement is by coordinates or by another node's named anchor.
- A character prefab binds parts to slots, a rig, a motion set and effects to clip events.
- `extends` gives one parent with deep overrides; `variants` name common changes. No cycles,
  nesting at most 5 deep.
- Effects attach by anchor and event, so any prefab gains particles without code.

## Checks (the build fails on any)

Schema per type; every reference resolves; parameters in range; no cycles; deterministic output;
per-tier cost totals including prefab children; four default views or a reported gap; effects end
or are marked looping, and obey the flash limit; provenance and licence present; visual approval
by checksum for anything shipped to a game.

## Catalog and tools

`art new <type>` (from a template), `build`, `check`, `search --type --tag`, `sheet`, `diff`,
`port <id> --to <game>`, `pack`, `report`. The catalog holds id, type, tags, dependencies, used-by,
views, tiers, costs and a thumbnail path. The showcase browses it with filters and previews
prefabs, motion and effects.

## Waves (targets, not promises)

| Wave | Content |
|---|---|
| 1 | envelope, `library/` root, catalog, checks; migrate existing files; 20 palettes, 24 textures, 20 effects |
| 2 | 60 objects and nature, 40 creatures, six mech brands, 24 tiles |
| 3 | 40 prefabs; interface components and layouts; motion sets bound to prefabs |
| 4 | private packs, imports, sound recipes |

Every wave ends with a coverage report by type and category and a controller visual check.

## What NOT to do

No per-asset code. No generated images in git. No private or unproven material in the public
library. No change to shipped games until one adopts the library by its own directive. No push to
main, merge or deploy.

## Verification

`cd ts && npx vitest run <library tests>`, `npx tsc --noEmit`, and the `art check` command over all
roots.

## Report

Counts by type and category, check output, contact sheets, files that still need code.
