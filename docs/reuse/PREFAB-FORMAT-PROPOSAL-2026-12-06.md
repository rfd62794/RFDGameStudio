# Proposal: a shared prefab format (draft, 2026-12-06)

**Status: Draft proposal. Not an ADR, not decided, no code.** Owner decides. A "prefab" here means a reusable building block described as data: something a game, a demo or the town can place by id. Companion to `docs/reuse/INVENTORY-ENGINE-GAMES-HOSTS-2026-12-05.md` and `docs/directives/Ready_Hands_Move_To_Studio_Directive.md`.

## 1. Finding: nothing live exists, but the parts do

Neither repo has a working prefab format. No live prefab format exists. The word `prefab` appears in dead code (`archive/rpgCore`), research docs, a `PrefabRoom` name in `examples/systemic-extract` and in an empty `prefab_address` field copied from an upstream table in Elder Ichor (`content/village/paving_tile_desc.json`). Several formats are close, and some that sound close are not:

| Candidate | Where | Verdict |
|---|---|---|
| ADR-029/030 hard/soft vocabulary (`schema: name@major.minor`, hard words, soft values, layers core < pack < region < place < person < event < player, list merge replace/append/prepend) | `docs/adr/ADR-029-studio-dsl-hard-soft-vocabulary.md`, `ADR-030-script-level-formats-layer-rules.md` | **Build on this.** Accepted; no runner exists yet. |
| Elder Ichor entity model: Entity = id + kind + version + components; Kind supplies default components; `extends` resolved flat at load | `docs/superpowers/specs/2026-11-21-entity-model-design.md` (elderichor, status draft); directive `Living_Town_26_Entity_Core_Directive.md` | **Closest match to the unit.** Draft only; code unverified. |
| Elder Ichor kind files | `content/src/{buildings,creatures,entities,crops}/*.yaml`, read by the content checker | Shipped de-facto kinds. Real data to test against. |
| Elder Ichor pack manifest | `content/packs/*/pack.json`, `agents/lib/packs.ts`, 18 tests: id, version, compat, provides, license, provenance | **Use as the bundle wrapper.** Most mature manifest in either repo. |
| Elder Ichor box models | `content/models/*.json` (bones, cubes, `kinds[]`) | Precedent for the visual part. Reference by id, do not embed. |
| Studio Zod schema registry | `ts/src/engine/schemas/index.ts` (`validateGameData`) | Pattern for TS validation. Only 4 games registered. |
| Studio paper doll BodyPlan and presets | `ts/src/engine/paperDoll/` (ADR-019) | Best "composed from named parts" precedent, but creature-art only. |
| Studio tuning knobs | `ts/src/engine/tuning/types.ts` | Model for soft ranges (min, max, step). |
| ADR-032 support registry | `docs/adr/ADR-032-support-registry-and-test-layers.md` | Capability words for a `requires` list. |

Do **not** reuse: Elder Ichor `presets` (gzip world-state snapshots, not prefabs; avoid the word), `KIT_FILES` (a code allow-list), Studio `shared/componentTypes.ts` (React props types, not components), `engine/primitives/entity.lua` (31 lines, required-field check only), `creatureArt` (a callback seam), and the BitCraft-derived `*_desc.json` tables (ADR-025 crossing rules).

## 2. Proposal

One record per prefab, YAML or JSON, following ADR-029/030:

```yaml
schema: prefab@1.0          # required (ADR-029)
id: ready-hands-tree        # hard: lowercase kebab, unique per layer
kind: gatherable            # hard: type name from a closed list
extends: null               # optional id; resolved flat at load, no runtime inheritance
version: 1
components:                 # each name is a hard word from a closed list
  renderable: { model: tree-small }   # id reference only (model lives elsewhere)
  footprint:  { w: 1, h: 1 }          # optional
  yield:      { item: wood, min: 1, max: 2 }   # soft numbers
requires: [web]             # optional, ADR-032 capability words
soft: { name: Tree, text: "A tree." }          # soft: never matched on
provenance: { source: ready-hands, license: MIT }
```

Rules: a prefab holds data and no logic (ADR-029 forbids rules in assets). An unknown hard word is a load error. A duplicate hard key across layers is an error. Lists merge by an explicit `replace`, `append` or `prepend`. A bundle of prefabs ships in a `pack.json` using Elder Ichor's existing fields. Validation: Zod in TS following the `schemas/index.ts` pattern, and a Lua twin in the style of `validate_entity`, both running one shared conformance case set (ADR-029's intent).

## 3. Why Ready Hands is the right first test, and what it does not need yet

Ready Hands' data files (`games/ready-hands/data/targets.json`, `weapons.json`, `waves.json`, `words.json`, and `camp.json` once PR #369 merges) are already "hard words plus soft numbers" in the elderichor repo, with `format: "ready-hands/1"` instead of a `schema:` line. They are the first real data to convert, but only after the move directive's smallest step has landed. Per ADR-034 (slow conversion) this proposal changes no file now.

## 4. Open questions for the owner

1. Is the draft entity model accepted as the unit, or does the first runner (ADR-029) land first?
2. Single format for Lua and TS, or one schema with two validators? (Proposed: one schema, two validators.)
3. Which repo owns the closed list of component names? (Proposed: the studio, versioned, with Elder Ichor pinning a locked copy, the mechanism AGENTS.md calls ADR-027; no ADR-027 file is on `main`.)
4. Home: `ts/src/engine/kit/` suits renderer-free TS only; the classic-JS side belongs to `packages/kit3d/` (does not exist yet). The schema file itself could live under `docs/` or `shared/`; unresolved.

## 5. Not checked

Nothing was run. The entity-model spec past section 3, `packs.ts` past line 40, the Zod chimera schemas, `docs/research/studio-language-standards-2026-11-30.md` and the Elder Ichor `docs/design/licensing-and-packs.md` were not read. Test counts come from grep. ADR-029's own "not decided" list includes the shape of a level 0 object, so this proposal fills a gap that ADR leaves open.
