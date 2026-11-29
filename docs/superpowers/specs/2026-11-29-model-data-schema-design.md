# Model data schema: shapes, themes, textures, variants and declarative rules

Date: 2026-11-29. Status: DRAFT design for audit. Author: Claude (Sonnet 5.5) for the laptop overseer.
Companion files: `docs/schemas/*.schema.json`, `docs/schemas/examples/*.yaml`, `docs/directives/Model_Data_Schema_1_Schema_And_Loader_Directive.md`.

Every numbered decision below (D1, D2, ...) is PROPOSED, applies the laptop overseer's recommendations, and carries a reverse recipe. Nothing here is accepted until Robert or the laptop overseer says so.

## 1. Purpose

One small, original, data-only way to describe a thing (a crate, a lamp, later a creature), its colours, its surface, its variants and its simple behaviour rules, so that Town, the demos, Chimera myth sets, garden colour choices and the handhelds all draw from the same files and the same renderer. Data says WHAT; code says HOW.

## 2. Non-goals

- No existing demo, game, preset or asset is changed by this work.
- Model DESIGNS (real creatures, buildings) wait for the laptop's audit and are written without looking at old geometry (`paperDoll/chimeraSockets.ts`, `creaturePresets.ts`, `artGen/shapes.ts` are read here only as anchors to stay compatible with, never as sources to copy). Examples in this spec are abstract placeholders: a crate and a lamp.
- No image files, no sprite sheets, no binary asset pipeline.
- No scripting language in YAML. No third-party model format is imported or copied.
- No rendering code or loader is written by this draft; that is the directive's job.

## 3. Component stack

```
rig profile (anim #298: joints, roles, pivots)      <- already specified, reused as is
  -> shape        parts attached to joints          (docs/schemas/shape.schema.json)
  -> theme        palette with semantic slots       (theme.schema.json)
  -> texture      deterministic recipe              (texture.schema.json)
  -> variant      extends + differences, layered    (variant.schema.json)
  -> clip         animation bound by joint ROLE     (anim #298 clips, unchanged)
  -> rules        event / when / do, hard words     (rules.schema.json)
renderer module (ONE): projection + texture + theme -> pixels or SVG; reuses engine/shared/seededRandom (mulberry32, hashStringToSeed) via the engine/artGen re-export
```

Facts verified in the repo (origin/main db9b5c09 and PR #298 commit eb163e40): `ts/src/engine/anim` defines rigs as joints with `id, role, parent, pivot`, profiles `humanoid quadruped bird fish serpent blob prop`, one role per rig, clips keyed by role, baked frame tables for handhelds. `mulberry32` and `hashStringToSeed` live in `ts/src/engine/shared/seededRandom.ts`, re-exported by `ts/src/engine/artGen/seededRandom.ts`. `paperDoll/chimeraSockets.ts` fixes chest sockets on a 400 x 480 viewBox with local pivot at (0,0) per attached asset. The Miyoo layout anchors were not located as a separate file (unconfirmed; ADR-025 and `docs/DIRECTION.md` mention Miyoo as a device only).

### D1. Own naming, not Bedrock's (PROPOSED)

| Concept | Common convention (not used) | Our name | Rationale ("own naming") |
|---|---|---|---|
| skeleton node | bone | `joint` (with `role`) | matches the anim framework's existing `joint` and `role` |
| box or cylinder | cube | `part` with `form` | a part has a form; room for new forms without a new top-level list |
| centre shift | origin | `offset` | relative to its joint, always |
| extent | size | `span` | avoids a bare ambiguous word |
| joint position | pivot | `rest` | the anim file calls it `pivot`; the loader maps `rest` to `pivot` so rigs stay compatible |
| texture mapping | uv | none | textures are recipes applied by the renderer, never mapped images |
| attach point | locator | the part's `joint` + `offset` | one mechanism, not two |

Reverse recipe: rename fields in the five schemas and the loader's field table; no data exists yet, so cost is near zero until the first design lands.

## 4. Schemas

All schemas are JSON Schema draft 2020-12, `additionalProperties: false`, with a `schema: <kind>/<major>` marker. Identifiers match `^[a-z][a-z0-9_]*$`. YAML is parsed in YAML 1.1 safe mode in Python and by the `yaml` package in TS; to avoid the YAML 1.1 trap where a bare `on` becomes `true`, the rule trigger key is `event` (found while validating the examples).

### 4.1 shape (`shape/1`)

| Field | Type | Req | Meaning |
|---|---|---|---|
| `id`, `label` | ident, text | id | name; label is soft |
| `units` | `cell` | no | shared grid unit; pixels come from renderer scale |
| `rig.profile` | enum of the 7 anim profiles | yes | picks the role set |
| `rig.joints[]` | `{id, role, parent, rest[x,y,z]}` | yes | parents first, one role per rig |
| `proportions` | map name -> positive number | no | named ratios the loader may scale by |
| `parts[]` | see below | yes | the geometry |
| part `id, joint` | ident | yes | joint must exist |
| part `form` | `box` or `cylinder` | yes | cylinder uses span x as diameter, y as height |
| part `span`, `offset` | `[x,y,z]` numbers | span yes | extent; centre relative to joint |
| part `tone` | slot name | no | fill from the active theme |
| part `skin` | texture id | no | recipe from `texture/1` |
| part `line` | `{width, tone}` | no | outline of the projected shape |
| part `flat` | `{front?, side?, top?: {path, tone}}` | no | hand-authored 2D override for that view only |

2D views (D2): front, side and top are derived by orthographic projection of each part along x, z or y, drawn in joint draw order with the outline, depth-sorted per view by a fixed rule (parent order, then part list order). A `flat` override replaces only that part in only that view. Reverse recipe: drop `flat` support; every view is derived.

Example 1 `docs/schemas/examples/shape.crate.yaml` (plain crate with a lid joint):

```yaml
schema: shape/1
id: crate
rig:
  profile: prop
  joints:
    - {id: body, role: core, parent: null, rest: [0, 0, 0]}
    - {id: lid, role: cover, parent: body, rest: [0, 1.0, 0]}
parts:
  - {id: box, joint: body, form: box, span: [2, 2, 2], tone: base, skin: plank}
  - {id: lid_slab, joint: lid, form: box, span: [2.1, 0.2, 2.1], offset: [0, 0.1, 0], tone: shade}
```

Example 2 `shape.lamp.yaml`: a cylinder post and base on joint `foot`, a glowing box `shade_cap` on joint `head` (role `light`, with weave skin).

### 4.2 theme (`theme/1`)

| Field | Type | Req | Meaning |
|---|---|---|---|
| `id`, `label` | ident, text | id | swap by id |
| `slots.base, shade, accent, glow` | `#rrggbb` | yes | semantic slots |
| `slots.line` | `#rrggbb` | no | outline colour; defaults to `shade` darkened by the loader (D3 rule) |
| `contrast.min` | number 1..21 | no | default 3 |
| `contrast.pairs[]` | `[slotA, slotB]` | no | pairs the loader must pass at WCAG relative-luminance ratio >= `min` |

Examples: `theme.workshop_day.yaml`, `theme.workshop_night.yaml` (same four slot names, different colours). Parts never name a colour, only a slot, so a theme swap is one string.

### D3. Slot set is closed at five names (PROPOSED)

`base shade accent glow line`. A new slot is a schema version bump. Reverse recipe: allow extra named slots in a `more` map; textures and parts would then validate slot names against the theme at load rather than the schema.

### 4.3 texture (`texture/1`)

| Field | Type | Req | Meaning |
|---|---|---|---|
| `id` | ident | yes | |
| `pattern` | `solid checker stripe dots grain noise brick weave` | yes | fixed tested set; adding one is code plus tests |
| `seed` | uint32 | yes | fed to mulberry32 via the shared helper |
| `scale` | int 1..16 | yes | cell size in tile pixels |
| `tile` | `{w,h}` 1..64 | no | default 16 x 16 |
| `slots` | 1..3 slot names | yes | ground, mark, optional third |
| `params` | map name -> integer | no | integers only (angle in 45 degree steps, density 0..100, jitter 0..100) |

Examples: `texture.plank.yaml` (grain), `texture.weave.yaml` (checker).

### D4. Textures are integer-only recipes (PROPOSED)

All maths in the renderer is integer or fixed-point, because floating-point differences between TS and Lua would break "same pixels from the same seed". The PRNG is mulberry32 with 32-bit integer maths (`Math.imul` in TS; explicit masking in portable Lua 5.1 style). Reverse recipe: allow float params and loosen the parity fixture to a per-channel tolerance of 1.

### 4.4 variant (`variant/1`)

| Field | Type | Req | Meaning |
|---|---|---|---|
| `id`, `extends` | ident | yes | extends a shape or another variant |
| `layer` | `brand myth variant damage` | yes | order of application |
| `theme` | theme id | no | swap palette |
| `parts.<id>` | `{hide, skin, tone, span, offset}` | no | per part differences only |
| `roles.<role>` | `{state: normal / drooped / hidden}` | no | maps to the anim mixer's part states |

Application order is fixed: base shape, then `brand` or `myth` layers, then `variant`, then `damage`, each in file-declared order within a layer. Later wins per field. Examples: `variant.crate_mossy.yaml` (variant layer, night theme), `variant.lamp_broken.yaml` (damage layer, hides a part and a role).

### 4.5 rules (`rules/1`) and the vocabulary

See section 7. Example `rules.workshop.yaml`.

## 5. Validation rules (loader, beyond JSON Schema)

1. Every `part.joint` exists in `rig.joints`; joint parents precede children; one role per rig; roots exactly one.
2. Every `part.skin`, `variant.theme`, `variant.parts.*.skin` resolves to a loaded texture or theme.
3. A variant naming a missing part id, missing role, or missing theme FAILS with the path of the variant and the missing name. Same for a `damage` layer role not in the rig.
4. `extends` chains terminate at a shape; cycles fail; depth at most 4.
5. Themes: all four required slots present; every `contrast.pairs` entry meets `contrast.min`; hex only.
6. Textures: pattern is in the tested set; params are known to that pattern; slot count matches the pattern.
7. Rules: every event, condition and verb exists in the shared vocabulary at the file's `vocab` version; argument names and types match; unknown word FAILS; step count per event at most `step_limit` (max 32); no word can invoke a rule (no recursion), no iteration word exists.
8. All failures list every problem in one pass, with file, path and word, so an agent can fix them in one round.

## 6. Animation by joint role

Clips and sets from #298 are keyed by role (`core`, `head`, `arm_l`, ...). A shape of profile P gets every clip in P's built-in set without edits because tracks address roles, not part names. Per-rig adjustments (scale, contact heights) live in the rig file as `proportions` and are read by the adapter; they never rewrite clips. A rig missing a role ignores that role's tracks (existing #298 behaviour). Props such as the crate and lamp use the `prop` profile and may add custom roles (`cover`, `light`) with their own small clip files. Whether `cover` and `light` should be added to the shared prop profile or stay shape-local is an open question (Q3).

## 7. Data versus code

Data selects; code executes. Workshop and building definitions, recipes, footprints, stages and interaction points are YAML. Behaviours are a fixed, tested set in code that data SELECTS by id. On top, bounded declarative rules:

```yaml
schema: rules/1
vocab: "1.0"
step_limit: 8
rules:
  - id: finish_plank
    event: craft.finished
    when:
      - has: {slot: wood, min: 2}
    do:
      - take: {slot: wood, amount: 2}
      - give: {slot: plank, amount: 1}
```

Word classes: HARD words (events, conditions, verbs, slots) come from one closed, versioned, shared vocabulary file; SOFT words (names, labels, notes, tuning numbers) are text and tuning, never parsed. A composed word may be defined in data from hard words (name, parameters, a body of hard words with no self reference); once defined and covered by a fixture it becomes hard in the next vocabulary version. A new primitive verb is code plus tests plus a version bump. Determinism: no loops or recursion, a step limit per event, rules fire in file order, no clock or random word unless it takes an explicit seed.

### D5. Rules vocabulary is shared across components (PROPOSED)

Growth, combat, crafting and saves each publish their words (for example `growth.stage_reached`, `combat.hit`, `craft.finished`, `save.loaded`; verbs `give take set add emit start_timer`) into one `vocab/*.yaml` set with owner, version and a fixture per word, so a genre blend such as a crafting-combat game composes words from both. The example words above are illustrative and unconfirmed against any existing vocabulary. Reverse recipe: keep per-component vocabularies and validate each rules file against exactly one.

### D6. Hard/soft standard hookup (PROPOSED, unconfirmed source)

The brief `docs/briefs/2026-11-23-hard-soft-standard.md` was not present on origin/main or any fetched branch. This spec follows the task description of that standard (hard = closed, versioned, tested, parsed; soft = text and tuning). If the brief differs, the brief wins and section 7 is amended. Reverse recipe: none needed beyond editing section 7.

## 8. TS and Lua parity fixture strategy

- Fixture directory `tests/fixtures/model/` holds inputs (YAML) and expected outputs as plain text: texture tiles as hex rows, projected views as sorted draw lists with integer-rounded coordinates (1/64 cell), rule traces as event/step lines.
- One TS test and one Lua test (`tests/test_model_*.lua` through the existing Python harness) read the same files and compare byte for byte. Neither side generates the expectation; it is committed.
- The seeds in fixtures include 0, 1, 4071 and 4294967295 to catch 32-bit wrap differences.
- The shared module is written in a Lua-portable subset (no bit operators beyond what portable Lua offers; masking by arithmetic); this is why textures are integer-only (D4).
- Running Lua on the Tower: runtime availability for portable Lua in the test harness is unconfirmed.

## 9. Adoption pilot

1. chimera_wilds and mutant_battle_ball first: Chimera myth sets map to `myth` layer variants; mutant_battle_ball brands (`mirefaith`, `prismworks`, `icevault` in its `data.yaml`) map to `brand` layer themes. Pilot is one placeholder object per game, not a port of existing art.
2. Then slimeworld (garden colour choices as theme swaps) and shoal.
3. Gate: each step needs the laptop audit of designs first; the pilot adds data and a call site, changing no existing render path (ADR-014 spirit: never delete demo source; the new path is additive).

## 10. Risks

- Projection plus outline looks crude next to hand art. Mitigation: `flat` overrides, and a gallery page for review before adoption.
- Two implementations (TS, Lua) drift. Mitigation: committed fixtures, both run in CI-light tests.
- Vocabulary grows without bound. Mitigation: owner and fixture required per word; deprecations by version.
- Contrast checks reject a brand's colours. Mitigation: per-theme `contrast.min`, with the failing pair named.
- Scope creep into a scripting language. Mitigation: no nesting, no loops, step limit, closed vocabulary.

## 11. Open questions (each with a recommendation)

- Q1. Should the loader live in `ts/src/engine/shared/model/` or `ts/src/engine/kit/`? Recommend `shared/model/`, per ADR-014 (shared first) and ADR-025 (shared core, many hosts); kit3d only draws.
- Q2. Is `vocab` per file or per project? Recommend per file, so old files keep validating against their stated version.
- Q3. Add `cover` and `light` to the shared prop profile? Recommend yes after the pilot, shape-local until then.
- Q4. Float coordinates in `span` and `offset` (parity risk)? Recommend allow them but round to 1/64 cell before any compared output.
- Q5. Where do vocab files live? Recommend `docs/vocab/` (source of truth, versioned) with a generated TS and Lua table, never hand-copied.
- Q6. Texture size cap? Recommend 64 x 64 tile, 3 slots, so the Miyoo can precompute at load.
- Q7. Does `line` default need a rule? Recommend the loader derive it as `shade` at 60 percent luminance, documented in the field table.
- Q8. Should schema files also be exported to the status site? Recommend no for now.

## 12. Unconfirmed

Hard/soft brief text; Miyoo anchor file; portable Lua runtime on the test machine; any existing vocabulary of event words; whether `ts/node_modules` has ajv (it did not in the new worktree, so validation used Python `jsonschema` 4.26 from the main checkout venv).
