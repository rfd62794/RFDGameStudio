# Model data schema 1: schema files, loader, and a deterministic texture renderer

**Status: Draft.** Not queued. Waits for the laptop audit of model designs (the audit does not block this directive, which uses only placeholder shapes).
**Depends on:** `docs/superpowers/specs/2026-11-29-model-data-schema-design.md` accepted; PR #298 (`ts/src/engine/anim`, rig roles) merged, because the loader reuses its profile and role names.
**Queue-neutral:** carries no Queue block; the controller queues it.

**Read first:** the spec above, `docs/schemas/*.schema.json` and `docs/schemas/examples/*.yaml`, `ts/src/engine/shared/seededRandom.ts`, `ts/src/engine/artGen/seededRandom.ts`, `ts/src/engine/anim/schema.ts` and `rigs.ts` (from #298), ADR-014, ADR-025, AGENTS.md.

## 1. Why this exists

Shapes, themes, textures, variants and rules are specified and the example files validate against the JSON Schemas. Nothing loads them yet. This run makes the data real: a loader with the full validation rules, a deterministic texture renderer, and the TS side of the parity fixtures. No existing game changes.

## 2. Scope

New files (all under `ts/` unless noted; CRLF line endings under `ts/`):
1. `ts/src/engine/shared/model/types.ts`, `load.ts` (YAML to typed objects, schema marker check, validation rules 1 to 8 of the spec), `project.ts` (orthographic projection with outline, front/side/top, `flat` overrides), `theme.ts` (slots, contrast check), `texture.ts` (recipes to pixel rows, integer maths, mulberry32 from `shared/seededRandom`), `variant.ts` (layer order), `rules.ts` (validate only, plus a deterministic interpreter with a step limit), `index.ts`.
2. `docs/vocab/1.0.yaml`: the first hard vocabulary with the words used by the example rules (`craft.finished`, `has`, `take`, `give`) and nothing else.
3. `tests/fixtures/model/` inputs and committed expected outputs (hex tile rows, draw lists, rule traces).
4. Tests: `ts/tests/test_model_load.ts`, `test_model_variant.ts`, `test_model_theme.ts`, `test_model_texture.ts`, `test_model_project.ts`, `test_model_rules.ts`, `test_model_schemas.ts` (validates every file in `docs/schemas/examples/` against its schema with ajv, adding `ajv` and `yaml` to `ts/package.json` only if absent).
5. `tests/test_model_schemas.py`: validates the same examples with `jsonschema` (Python side).
Lua parity (`engine/model/*.lua`, `tests/test_model_parity.py`) is a SECOND directive after this one lands; this run only guarantees the fixtures are Lua-readable (plain text).

## 3. The work

Build in order: types, theme, texture, project, variant, load, rules. Texture patterns in this run: `solid checker stripe dots grain noise` (brick and weave: reserved in the schema, rejected by the loader with "pattern not implemented in model 1" until a later run). Write only against `docs/schemas/examples/` and new placeholder fixtures; do not read or copy `paperDoll`, `creaturePresets` or `artGen/shapes.ts` geometry.

## 4. What NOT to do

- Do not change any file under `ts/src/games/`, `games/`, `engine/` (Lua), or `ts/src/engine/paperDoll|anim|artGen` (re-export only if needed, and say so).
- Do not add image files or binary assets.
- Do not run the whole test suite, `npm test` without a filter, `pytest` without a file list, or a build.
- Do not add a loop, recursion, `eval` or dynamic code path to the rules interpreter.
- Do not edit the schemas without recording why in the report; schema changes go through the spec.

## 5. Verification (targeted; none runs the whole suite)

```
cd ts && npx vitest run tests/test_model_load.ts tests/test_model_variant.ts tests/test_model_theme.ts tests/test_model_texture.ts tests/test_model_project.ts tests/test_model_rules.ts tests/test_model_schemas.ts
cd ts && npx tsc --noEmit
C:\GitHub\RFDGameStudio\.venv\Scripts\python.exe -m pytest tests/test_model_schemas.py -q
```

## 6. Acceptance tests (named)

- `variant naming a missing part fails with the part name`
- `variant naming a missing role fails`
- `variant naming a missing theme fails`
- `extends cycle fails; depth over 4 fails`
- `layer order is base then myth then variant then damage`
- `theme with a pair under contrast.min fails and names the pair`
- `texture same seed gives identical rows twice; different seed differs`
- `texture fixtures match committed expected rows for seeds 0, 1, 4071, 4294967295`
- `projection of crate front, side, top matches committed draw lists`
- `flat override replaces only its part in only its view`
- `rules unknown event, condition or verb fails`
- `rules over step_limit fails at load; interpreter stops at step_limit`
- `rules trace for finish_plank matches committed trace`
- `every file in docs/schemas/examples validates (TS and Python)`
- `animation: the prop profile clip set evaluates on the crate rig by role` (uses #298 evaluate; read only)

## 7. Rules for this run

One commit per module group; no force pushes; light CPU (run only the listed commands); if a spec rule is ambiguous, stop and report rather than choose. State "unconfirmed" for anything not run.

## 8. Completion criteria

All acceptance tests above pass in the targeted commands; `tsc --noEmit` is clean; no file outside the section 2 list changed (`git diff --stat` shown in the report).

## 9. Report

Head sha, files added, the three command outputs (pass counts), schema changes if any, anything unconfirmed.

## Sandbox needs

Node and the repo venv; no network beyond `npm install` of `ajv` and `yaml` if missing.

## Forbidden Actions

Touching games, demos, Lua engine or paperDoll; deleting source (ADR-014); running the full suite.

## Required from User

Acceptance of the spec decisions D1 to D6 (or edits) before queueing.

## Queue

none.
