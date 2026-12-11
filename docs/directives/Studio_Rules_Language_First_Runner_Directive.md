# Directive: Studio DSL first runner — matcher, vocabulary, conformance cases, Scrapyard tutorial seed (Size L)

**Assignee:** devin. **Size:** L. **Status:** Draft.

ADR-029 (`docs/adr/ADR-029-studio-dsl-hard-soft-vocabulary.md`) and ADR-030
(`docs/adr/ADR-030-script-level-formats-layer-rules.md`), both on `main`, decided the Studio language
and left its first runner to this directive ("The first runner's directive settles the first two").
This builds **one** Lua runner plus the shared data it needs, proves it on the conformance cases,
and lands the first consumer's rules — ADR-029 conversion order items 1 and the tutorial slice of 2.
It does **not** convert Chimera Scrapyard (dialogue, lost items, secrets are later work), does not
build the TypeScript runner (order item 3), and does not start level-1 scripts (ADR-030 item 1).

**Depends on:** `integration/scrapyard-demo` containing `engine/systems/tutorial.lua` and
`tests/test_tutorial_system.py` (added by Scrapyard demo 2, commit `94d8a76f`; `tutorial.lua` is
287 lines, its test 520). If either is missing from the base, STOP and write why.

**Base branch:** `integration/scrapyard-demo`. The DSL is studio-wide, but its first runner must
grow from the real `tutorial.lua`, which exists **only** on this branch (verified: absent from
`origin/main`'s `engine/systems/`). The first consumer — the tutorial rules re-expressed — is
Scrapyard content that also lives only here. Basing on `main` would force duplicating or porting
`engine/systems/tutorial.lua` sideways, the exact second-implementation defect `docs/ENGINE_SYSTEMS.md`
names. `engine/` work on this branch reaches `main` through the normal integration merge path, same
as every other Scrapyard engine file. When a second runtime or a main-side consumer needs the DSL
before this branch merges, that is a later, explicit merge decision — not this directive's.

**Read first:** `AGENTS.md`; ADR-029 and ADR-030 **in full**; the research note
`docs/research/studio-language-standards-2026-11-30.md` (sections 4, 6 and recommendations 3, 4, 5 —
all three are requirements below); `engine/systems/tutorial.lua` and `tests/test_tutorial_system.py`
on the base; `studio/loader.py` (`load_engine_source`, the `engine_systems` mechanism);
`scripts/scrapyard_content.py` (the YAML→Lua emit pattern to reuse); `games/chimera_scrapyard/`
(`systems.yaml`, `logic.lua`, `data.yaml`); the tutorial content sources
`docs/superpowers/specs/2026-11-29-chimera-scrapyard-demo-design.md` §8 (the 15-step script table in
§8.4) and `docs/directives/Scrapyard_Demo_3_Miyoo_Tutorial_Directive.md` §3.1 (the eight hints); and
`docs/directives/Scrapyard_Dialogue_Selector_And_Speech_Pages_Directive.md` (see Coordination).

## 0. Rules that hold for this build

1. **Pure and deterministic.** `engine/systems/signals.lua` does matching, selection, validation and
   layer resolution only: no I/O, no clock, no randomness, no host imports (ADR-025 — rules never
   import a host). Lua 5.3/5.4 common subset, tested on `lupa.lua53`, `lupa.lua54` and default, the
   `test_tutorial_system.py` pattern. Iterate rules, objects and assets in **array order only** —
   never let `pairs()` order decide semantics (research recommendation 2). The same inputs give the
   same outputs on every runtime.
2. **Data first.** Rules, vocabulary and conformance cases are data files, not code. The only new
   Lua is the runner; the only new Python is the loader/validator/emitter.
3. **Additive only.** `engine/systems/tutorial.lua` is **not edited** — it stays the reference
   implementation the seed consumer is proven equivalent against. No existing file changes except
   where this directive names one. No `systems.yaml`, `lua_files` or `engine_systems` edits: demo 3
   owns wiring the tutorial into the game and the Miyoo host; this directive proves the runner in
   tests only.
4. **Both formats, one spec.** Rule and data files may be YAML or JSON (ADR-030 item 3) with
   identical validation after parsing. PyYAML's boolean trap is real (`{on: 1}` loads as
   `{True: 1}` — verified in the research note): `on`, `off`, `yes`, `no` are never valid hard words,
   and a non-string key in a hard position is a load error that says so.
5. **No silent failure.** Every load problem is an error naming the file (and line where the loader
   has it); every signal resolves to a defined outcome including an explicit fallback; every rename
   is reported, never silent.
6. **Scope fence.** Nothing under `hosts/`, `ts/`, `packages/`, other `games/`, other `engine/`
   systems, or protected repos. No whole-suite runs; the pre-push hook's affected-tests selection
   applies as usual.

## 1. Deliverables (all new files unless noted)

| File | What it is |
|---|---|
| `engine/systems/signals.lua` | The Lua runner: check, resolve, match, choose. Grew from `tutorial.lua`'s `when_matches` flat-equality core, generalized per ADR-029/030. Pure, global functions prefixed `signals_`. |
| `engine/dsl/vocabulary.json` | The first vocabulary, canonical, versioned. Read identically by Python (`json`), Lua (`engine/dsl/vocabulary.lua` mirror) and any future TS runner (`JSON.parse`). |
| `engine/dsl/vocabulary.lua` | **Generated** Lua-table mirror of `vocabulary.json` (sets global `DSL_VOCABULARY`), committed, drift-checked. Lets `signals.lua` self-validate with no JSON parser dependency. |
| `engine/dsl/conformance/*.json` | The one conformance case set, as data (format in §6). |
| `studio/dsl.py` | Python loader: parse YAML/JSON, validate with file:line errors, resolve layers, emit Lua. CLI: `python -m studio.dsl check …`, `python -m studio.dsl emit-lua …`, `--check` drift mode. |
| `games/chimera_scrapyard/rules/tutorial.yaml` | The seed consumer's rules: the tutorial's step/choice/hint logic in the level-0 shape (§7). |
| `games/chimera_scrapyard/tutorial_rules.lua` | **Generated** resolved rules (global `SCRAPYARD_TUTORIAL_RULES`), committed, drift-checked — the `content.lua` precedent. |
| `games/chimera_scrapyard/tutorial_dsl.lua` | The seed adapter: the same six-function surface as `tutorial.lua` (`check/new/view/permits/signal/skip`), backed by `signals.lua` + the generated rules. Game-side rules code, pure. |
| `tests/test_dsl_loader.py`, `tests/test_dsl_conformance.py`, `tests/test_chimera_scrapyard_tutorial_dsl.py` | New tests (§9). |
| `docs/STUDIO_DSL.md` | Short spec page: the level-0 shape, match/choice/layer semantics, the hard/soft position table, forward-compat constraints. Future runners (TS, ElderIchor) read this, not this directive. |

## 2. The level-0 shape (what the directive settles — ADR-030 "Not decided here")

A rule/data file is YAML or JSON, parsed to the same structure:

```yaml
schema: studio.rules@1.0        # required: <name>@<major.minor>, strict parse
id: scrapyard.tutorial          # required document id (id format; consumer files use their prefix)
layer: pack                     # required: one of core, pack, region, place, person, event, player

objects:
  - id: scrapyard.tutorial.flow  # globally unique object id
    kind: rule_set               # hard word from object_kinds
    properties:                  # optional; typed scalar declarations, soft (never matched)
      pace: {type: int, min: 1, max: 5, value: 3}
    rules:
      - id: meet.say             # unique within this object only
        when: {step: meet, kind: press}          # hard condition words; scalar or list values
        then: {verb: advance}                   # hard verb + typed params
      - id: meet.other
        when: {step: meet}                      # fewer conditions = less specific
        then: {verb: refuse, reason: locked}
      - id: fallback                            # REQUIRED per object: empty/absent when
        when: {}
        then: {verb: none}

assets:                          # optional; named soft records rules reference by id
  - id: scrapyard.held
    kind: hint                    # hard word from asset_kinds
    lines: ["A limb is held."]    # soft fields, typed and ranged, never matchable
    point: {what: side, side: player}
```

Rules, stated exactly:

- **Required fields.** A rule requires `id` and `then`; `when` is optional (absent or empty = the
  fallback match-everything rule). An object requires `id`, `kind` and `rules`; `rules` must contain
  at least one fallback rule (§4). An asset requires `id`, `kind` and its kind's declared fields.
- **`when` / `then`, never `on`.** The only keys a rule may have are `id`, `when`, `then`. `when`
  is a flat map of hard condition words to scalar or list-of-scalar values (list = membership, any-of).
  No nesting, no expressions, no loops, no function calls — a string is a literal string.
- **`then`** is one map: `verb` (hard word) plus that verb's declared params. Soft params carry values
  through untouched; they can never appear in `when` (they are not hard words, so they fail as unknown
  hard words automatically).
- **Document keys** are exactly `schema`, `id`, `layer`, `objects`, `assets`; anything else is an
  unknown-hard-word load error. **Object keys** are `id`, `kind`, `properties`, `rules` — and
  `events`, `variables`, `functions` are rejected by name as *reserved for level 1* (ADR-030).
- **`properties`** entries are `{type: int|number|string|bool, min?, max?, value}` — `value` required,
  checked against type and range; values are soft.
- **`assets`** entries are `{id, kind, <the kind's declared soft fields>}`. A `then` param of type
  `asset:<kind>` must name a declared asset of that kind — checked at resolve time; a missing asset is
  a load error (ADR-029: "a rule may name an asset; a missing one is a load error").
- **Mergeable lists** (`objects`, `rules`) may be written plain (schema default merge mode) or as
  `{merge: replace|append|prepend, items: [...]}`; the vocabulary declares each field's default and
  allowed modes. `assets` is a list of entries that resolve merges **by id** (same id = one soft
  record, fields merged nearest-layer-wins — §4).
- **Formats:** `.yaml`, `.yml` (via `yaml.safe_load`) and `.json` (via `json.loads`) parse to the same
  doc; all validation is post-parse and identical. Non-string keys in hard positions (the `on:` →
  `True` trap and friends) are load errors naming file and line.
- **`schema:` versions.** The vocabulary records a major.minor per schema name (`studio.rules`,
  `studio.vocabulary`, `studio.conformance`). A file's **major must equal** the registry's; its minor
  must be **≤** the registry's (a minor only adds — ADR-029). Any other combination is a load error.
  This is the ADR-030 "layer major-version check vs core", applied per schema name.

### Hard and soft positions (the "which fields are hard and soft" declaration)

The vocabulary — not the file — declares which positions are hard, so a file cannot reclassify its own
fields. Hard positions: `when` keys (conditions), `then.verb`, `then` params typed `hard`/`enum`/
`asset`, `object.kind`, `asset.kind`, `layer`, `schema`. Soft positions: `assets` fields,
`properties` values, `then` params typed `soft`. Soft values are read as values (type- and
range-checked) and **never matched to decide behaviour** — enforced structurally, since they are not
condition words.

### Forward compatibility — the level-1 seam (ADR-030 §1, research rec 5)

Level 0 is designed so level 1 sits on top without reshaping it:

- **The object shape is the level-0 subset of the level-1 object.** Level 1 adds `events`
  (create/step/interact-style), `variables` and `functions` to objects; those keys are rejected by
  name in level-0 files today, so no level-0 file can ever collide with them. Level 1 lands under a
  new schema declaration — level-0 files keep working unchanged (a minor only adds; a new level is a
  new schema name or major, never a silent reinterpretation).
- **The script library is exactly the level-0 hard words.** Every condition, verb, event, flag,
  slot, kind and asset kind in `vocabulary.json` is the permanent callable surface a level-1 script
  may use — level 1 combines them and adds no abilities (ADR-030 item 1). That is why the §3 word
  list is the decision, not a suggestion: names are API.
- **The fixed event set with defined order** is `signal_kinds` — level 0's precedent for rec 5's
  "small fixed event set with a defined order"; level 1 will declare its own ordered event set the
  same way.
- **Typed properties declared up front** is the `properties` mechanism — level 1 formalizes it;
  level 0 already validates type and range.

## 3. The first vocabulary (`engine/dsl/vocabulary.json`)

Version `studio.vocabulary@1.0`. Content to implement (final wording may tighten, the categories and
members are the decision):

- **`signal_kinds`** — the fixed, ordered level-0 event set (research rec 5's "small fixed event set
  with a defined order" applied at level 0): `["press", "choice", "cancel", "inspect", "event"]`.
  Array order is canonical and preserved everywhere.
- **`object_kinds`**: `["rule_set"]` — the only level-0 kind.
- **`asset_kinds`**: `hint` (fields `lines`: list of 1–3 strings ≤36 chars; `point`: `{what` ∈
  `choice|side|core|pips|part|message`, optional `side` ∈ `player|foe`, optional `id`, optional `slot`}`) and
  `card` (fields `mode` ∈ `say|choose`, `lines`, optional `point`, optional `allow` = `{set`, `id`}` —
  the step-card content the tutorial adapter renders).
- **`conditions`**: `kind` (enum → signal_kinds), `event` (event word), `side` (enum `player|foe`),
  `slot` (enum `head|chest|left_arm|right_arm|left_leg|right_leg` — the six slots already shared by
  `chimera_scrapyard`, `chimera_wilds`, `mutant_battle_ball` data, so they are core words),
  `set` (enum `menu|move|skill|target|salvage|equip` — tutorial.lua's `ALLOW_SETS`, already engine
  vocabulary), `id` (id format, consumer-local values like choice ids), `status` (id format,
  consumer-local), `result` (enum `won|lost|draw`), `turn` (int, range 0–10000), `step` (id format,
  consumer-enriched current step), `flag` (flag word, read from the match context — §4).
- **`verbs`**: `advance` (no params); `refuse` (`reason` enum `locked|invalid` required, `message`
  soft string ≤80 optional); `show_hint` (`hint` = asset ref kind `hint`, required); `set_flag`
  (`flag` word + `value` bool); `clear_flag` (`flag` word); `emit` (`event` word param); `none`
  (no params — the explicit no-op fallbacks use).
- **`events`**: core list empty; consumer namespace `scrapyard` (prefix `scrapyard.`) with
  `core_exposed`, `part_destroyed`, `status_applied`, `turn_start`, `fight_over`, `salvage`,
  `move_spent` — exactly the set `Scrapyard_Demo_3_Miyoo_Tutorial_Directive.md` §3.1's hints need.
- **`flags`**: `scrapyard`: `tutorial_done`, `hints_off` (the adapter's documented flag words).
- **`namespaces`**: `{scrapyard: {prefix: "scrapyard."}}` — the reserved consumer prefix (ADR-030 §4).
  Enforced: event/flag words consumers use must carry their prefix; object and asset ids in
  non-core layers must carry a declared consumer prefix, consistently within one file.
- **`renames`**: recorded old→new spellings, old accepted (research rec 4). Seed entries: condition
  key `type` → `event` (the tutorial format's `when.type` migrates), and the seven unprefixed
  Scrapyard event values → their `scrapyard.`-prefixed forms, so legacy tutorial-style rules load.
  Every applied rename is reported in the resolve result — never silent.
- **`versions`**: `studio.rules@1.0`, `studio.vocabulary@1.0`, `studio.conformance@1.0`.
- **`list_merge`**: `objects` and `rules` default `append`, allowed `replace|append|prepend`.

## 4. Rule-choice and layer semantics (research recommendations 3 and 4 — requirements)

**Matching.** `signals_match(rules, signal, context, vocab)` returns every rule whose `when` fully
holds, ranked: **specificity descending** (count of `when` keys), tie-break **resolved position
descending** — the later rule in merge order wins (CSS-like; lets a higher layer or a later file steer
at equal specificity). `when` semantics are `tutorial.lua`'s `when_matches` generalized: every key
equal (scalar) or member (list); a missing signal field never matches; `when.flag` reads
`context.flags[name]` instead of the signal; `when` empty/absent matches everything. Signal `kind`
must be a declared signal kind — anything else is an error, not a silent pass. Unknown signal fields
are ignored (signals are liberal; rules are strict — a typo'd `when` key is a load error, an
extra signal field is harmless).

**Choice.** `signals_choose` returns rank 1. **Required fallback:** every object's rule list must
contain ≥1 rule with empty `when` (load error otherwise), so a choice never comes back empty —
"an always-available fallback" (storylets, research §4). **No silent failure:** match results carry
each rule's qualified id (`<object>.<rule>`), resolved index and specificity, and whether the winner
was the fallback; consumers always see what fired.

**Layers** (ADR-029 + ADR-030 §4, fixed merge order lowest→highest:
`core, pack, region, place, person, event, player`):

- `signals_resolve(files, vocab)` takes `{name, layer, doc}` entries, sorts by the fixed layer order
  (stable within a layer), validates each, then merges. It is a **pure function** returning the
  resolved doc plus a `sources` report — which file and layer supplied each object and each asset
  field — and the list of renames applied.
- **Hard keys never collide:** two definitions of the same object id anywhere in the resolved set
  is a load error naming **both** files and layers — across layers and within one. (Doc `id` is a
  required label, format-checked, not uniqueness-enforced.) Objects are atomic: a layer adds whole
  objects, never edits another layer's rules.
- **Soft merges nearest-layer-wins, field by field:** the same asset id in two layers deep-merges;
  the higher layer's present fields win, absent fields inherit; `kind` must agree (a kind mismatch is
  an error — kind is hard). `sources` reports the supplying file+layer per asset field.
- **Lists** honor their declared `merge` mode; numbers carry the ranges declared in the vocabulary
  (out of range = load error).
- **Write-trust** (ADR-029: "each layer states who may write it") is recorded as metadata only in
  v1 — every file in this repo is equally trusted today; per-layer writer enforcement is a later
  hard word, flagged here so it is not silently forgotten.

## 5. The Lua runner API (`engine/systems/signals.lua`)

Global functions, `signals_` prefix, pure (state only via arguments), Lua 5.3/5.4 subset:

- `signals_check(doc, vocab)` → array of problem strings, empty when valid (the `tutorial_check`
  convention). Single-doc validation: shape, hard words, types, ranges, reserved keys, per-object
  fallback, renames applied-and-recorded.
- `signals_resolve(files, vocab)` → resolved `{objects, assets, sources, renames}` or `error()` whose
  message names the file (and object/rule/asset id) — cross-file rules: layer order, hard-key
  collisions, asset merges, `then` asset references, consumer prefixes.
- `signals_match(rules, signal, context, vocab)` → ranked array of `{rule, id, index, specificity,
  fallback}` as in §4. `rules` is an object's rule list (matching is always within one object — the
  consumer chooses which object's rules a signal faces).
- `signals_choose(rules, signal, context, vocab)` → rank 1 or `nil, reason`.

`vocab` is the `DSL_VOCABULARY` table (from generated `engine/dsl/vocabulary.lua`) or an explicit
argument — the module never reads files itself.

## 6. Conformance cases (`engine/dsl/conformance/*.json`)

One case per file, `schema: studio.conformance@1.0`:

```json
{"id": "match.specificity-wins",
 "files": [{"name": "core.yaml", "layer": "core", "doc": {"objects": [...]}}],
 "signals": [{"kind": "event", "event": "scrapyard.salvage"}],
 "context": {"flags": {"scrapyard.tutorial_done": true}},
 "expect": {"match": [["scrapyard.tutorial.flow.salvage", "scrapyard.tutorial.flow.any"]],
            "choose": ["scrapyard.tutorial.flow.salvage"]}}
```

`doc` is the parsed form (no YAML needed inside a case); `text` may substitute a YAML/JSON string to
exercise the loader path. `expect` keys, all optional but at least one required: `match`/`choose`
(per-signal ranked/winning qualified rule ids), `sources` (exact resolved source map), `renames`
(exact applied-rename list), `error` (substring the load must fail with). Required coverage — the
list every future runner must pass:

1. Flat equality and list-membership `when` matching; missing signal field never matches.
2. Specificity ordering, the later-position tie-break, and the fallback firing last.
3. Missing fallback → load error; `on:`/`off:`/`yes:`/`no:` keys → load error naming file:line.
4. Unknown hard word in `when`, `then.verb`, `object.kind`, `asset.kind` → load error.
5. A soft field used in `when` → load error (soft is never matchable); soft param carried through
   in effects untouched.
6. `schema` major mismatch and minor-too-new → load error; missing/malformed `schema:` → load error.
7. Two layers, same hard key → error naming both; list `merge` replace/append/prepend each proven.
8. Asset id merge across layers: higher layer wins per field, `sources` reports each field's layer;
   kind mismatch → error; `then` naming a missing asset → error.
9. Renames: old spelling accepted, canonical form used, rename reported.
10. Numeric range violations (`turn`, message length, `lines` count/length) → load error.
11. Both formats: at least one case loads from YAML text and one from JSON text through the Python
    loader; results identical to the `doc` form.
12. Determinism: a many-rule case whose result is identical across `lupa.lua53`, `lua54`, default —
    and the resolved order never depends on `pairs()`.
13. Layer-major check: a file whose schema major differs from the vocabulary's → load error.

## 7. The seed consumer — Scrapyard tutorial rules

**In scope:** `games/chimera_scrapyard/rules/tutorial.yaml` expressing the tutorial script's
*rules* — per-step permit/advance/refuse logic and the eight hints of demo-3 §3.1 — plus the card and
hint assets (step cards from design §8.4: `lines`, `point`, `mode`, `allow`). **Out of scope:** the
step *sequence* itself (order, index, hint queue, fired-once bookkeeping — consumer state in the
adapter, exactly as `tutorial.lua` holds it today; sequencing is level-1 territory), `expect`/`seed`
test metadata (stays test-side), wiring into `systems.yaml`/`lua_files`/`engine_systems` (demo 3
owns that), dialogue/lost-items/secrets conversion, and any change to `tutorial.lua`.

**Shape of the encoding** (the pattern the agent follows for all 15 steps): one object
`scrapyard.tutorial.flow` (`kind: rule_set`) whose rules key on the `step` condition — the adapter
enriches each signal with the current step id, so `{step: meet, kind: press} → advance` and
`{step: meet} → refuse` reproduce `tutorial_permits`/`tutorial_signal` exactly, with the
specificity ordering doing the work (`{step: fight, kind: choice, set: menu, id: fight} → advance`
out-ranks `{step: fight, kind: choice} → refuse` which out-ranks `{step: fight} → refuse`). One
object `scrapyard.tutorial.hints` holds the eight hint rules (`kind: event` + event/side/status/
result/turn conditions → `show_hint` naming the hint asset); its `when: {}` fallback emits `none`, so
non-event signals and already-fired hints resolve cleanly. Step cards and hint text live in `assets`
(`kind: card`/`hint`) — soft values carried as values, never matched.

**The adapter** `games/chimera_scrapyard/tutorial_dsl.lua` implements the same six functions as
`tutorial.lua` over `signals.lua` + `SCRAPYARD_TUTORIAL_RULES`: it keeps the step index, hint queue
and fired set (consumer state), translates legacy signals (`type` → `event`, unprefixed event values
→ `scrapyard.` names — the vocabulary's recorded renames cover rule-side spellings; the adapter owns
the signal-side mapping), maps effects (`advance` → step+1 + `tutorial_step`/`tutorial_done` events,
`refuse` → `false,"locked"` + optional message, `show_hint` → queue + `tutorial_hint` event, `none` →
no-op, `set_flag`/`clear_flag`/`emit` → state/events), and **sorts simultaneously-fired hints by
declaration index** — `test_multiple_matching_hints_queue_in_script_order` proves legacy order is
script order, not specificity order. `tutorial_dsl_check` validates the resolved rules plus the
adapter's step table (unique step ids; each step names a `card` asset; coverage of every step by
`flow` rules is *not* required — a missing rule simply falls through to `refuse`, which the
equivalence test catches).

**Generated artifacts:** `studio/dsl.py emit-lua` produces `engine/dsl/vocabulary.lua` (global
`DSL_VOCABULARY`) and `games/chimera_scrapyard/tutorial_rules.lua` (global
`SCRAPYARD_TUTORIAL_RULES`, resolved doc as Lua tables — reuse the `scrapyard_content.py` emit
approach: sorted keys, JSON strings, `--check` drift mode). Both committed; a test regenerates and
compares.

## 8. What NOT to do

- No edit to `engine/systems/tutorial.lua`, `studio/loader.py`, `scripts/scrapyard_content.py`,
  `systems.yaml`, `lua_files`, `engine_systems`, hosts, `ts/`, or any other game/engine file.
- No second matcher anywhere: the dialogue selector directive must not grow its own `when` engine —
  see Coordination; if it already has one when you read it, say so in the report, do not fix it here.
- No level-1 constructs (events/variables/functions/loops/expressions), no new hard words beyond the
  §3 list without flagging them in the report as vocabulary additions needing review.
- No YAML-in-Lua parsing, no JSON parser duplication — `signals.lua` consumes tables; text parsing
  lives in `studio/dsl.py` (Python) and generated Lua mirrors.
- No whole-suite runs, no merges, no pushes beyond the directive branch, no protected repos.

## 9. Verification and reporting

- `uv run pytest tests/test_dsl_loader.py tests/test_dsl_conformance.py tests/test_chimera_scrapyard_tutorial_dsl.py tests/test_tutorial_system.py` — green on `lupa.lua53`, `lua54` and default runtimes; 0 failed, no new skips.
- Conformance: every case in `engine/dsl/conformance/` passes through **both** the Python resolve path and the Lua `signals_*` path with identical results (the case set is the contract a future TS runner must also pass — say so in `docs/STUDIO_DSL.md`).
- `uv run python -m studio.dsl check games/chimera_scrapyard/rules/tutorial.yaml` clean; `emit-lua --check` shows `vocabulary.lua` and `tutorial_rules.lua` drift-free.
- **Equivalence proof (paste the real tail):** `games/chimera_scrapyard/rules/tutorial.yaml` encodes
  the demo-3 §3.1 script (15 steps from design §8.4 + the eight hints); the same scripted signal
  stream is driven through `tutorial_*` (legacy script built from the same tables) and
  `tutorial_dsl_*`, asserting identical `view`/`permits`/event sequences step for step — including
  multi-hint queue order and `tutorial_done` firing once. Focused cases may also build small inline
  DSL docs mirroring `test_tutorial_system.py`'s `base_script()` (its `held`/`held_foe`/`won` hints)
  to prove multi-match ordering; the shipped file is the demo-3 content.
- Report: files changed/added, vocabulary word counts per category, conformance case count, the equivalence output tail, generated-file drift status, and anything not met.

## 10. Sandbox needs

- Exec(uv run pytest)
- Exec(uv run python -m studio.dsl)

## Coordination

- **Dialogue selector — second-matcher check (verified 2026-11-30; status updated same day):**
  `docs/directives/Scrapyard_Dialogue_Selector_And_Speech_Pages_Directive.md` specified "a pure Lua
  selector (`dialogue.lua` or the game's existing rules module)" matching `when` situation/moment
  tags itself — a second matcher as written. It was **dispatched 2026-11-30 ~18:07Z** (pid 22268,
  base `directive/scrapyard-pocket-play`) for the same-evening Miyoo Chapter-1 build, before this
  directive could amend it — Robert's urgency order wins; its `when` matching stays selector policy
  for that build. When `signals.lua` lands, the dialogue conversion (ADR-029 order item 2 —
  explicitly out of scope here) routes `when` evaluation through `signals_match`/`signals_choose`:
  pool order and shuffled bags remain selector policy; condition matching becomes the DSL's job.
  Its `when` tags become `scrapyard.`-namespaced conditions/events at that conversion.
- **`engine/systems/signals.lua` name:** adopted deliberately — `Scrapyard_Rules_Queue_Directive.md`
  rq-11 already anticipates exactly this path ("if the shared module `engine/systems/signals.lua`
  is not on the base, reuse `tutorial.lua` matching through a thin wrapper"). When rq-11 runs, the
  module exists and that fallback clause is moot.
- **Base branch:** `integration/scrapyard-demo` per the header note — `tutorial.lua` and the first
  consumer exist only there; the DSL reaches `main` with the integration branch, same as the rest of
  the Scrapyard engine work.
- **Robert-level choices:** none left open. Every decision above is data or reversible code — the
  vocabulary word list grows by minor version without code change, the `scrapyard.` prefix and file
  locations can move, and write-trust enforcement is flagged as later work rather than decided here.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Queued |
| Assigned to | - |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-11-30 13:23 · devin-overseer (delegated) · none → Draft — under delegate.envelope
- 2026-11-30 13:24 · devin-overseer (delegated) · Draft → Queued — Queued per Robert #827701 + #828166: DSL first runner (matcher+signals from tutorial.lua, vocabulary, when/then level-0 shape, conformance cases; Chimera Scrapyard tutorial seed). Base integration/scrapyard-demo. APPROVAL HELD until the Scrapyard chain and narrow-testing slice 1 clear per 'slowly'/queue order #828729 - do not approve early.; under delegate.envelope
<!-- queue:end -->
