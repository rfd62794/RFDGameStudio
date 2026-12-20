# Bridge Registry 1: one shared-parts registry, one vendor tool, the drift checks, Shoal Core as row 1

**Status:** Draft. Written, not queued, not dispatched. The owner queues it, after ADR-039 is accepted or changed.

**Repo:** RFDGameStudio. **Branch:** `directive/bridge-registry-1-shared-parts`, cut from `main`. **Stop and say so in the Status row if:** `ts/src/engine/kit/shoalCore` or `docs/SHOAL_CORE_CONTRACT.md` is missing; `ts/tests/golden/shoal_core_golden.json` is missing; `docs/reuse/shared-parts.json` already exists; `cd ts && npx vitest run test_kit_shoalCore_golden.ts test_kit_shoalCore_bundle.ts` fails before you change anything.

## Read first

`docs/adr/ADR-039-two-way-2d-3d-shared-framework-bridge.md` (section 2), `docs/ENGINE_KIT_PROVENANCE_SHOAL_CORE.md`, `docs/SHOAL_CORE_CONTRACT.md`, `ts/vite.shoal-core.config.ts`, `ts/tests/test_kit_shoalCore_bundle.ts`, and, read only, from ElderIchor branch `integrate/next`: `games/shoal-evolve/tools/vendor-core.mjs`, `games/shoal-evolve/src/vendor/PROVENANCE.json`, `content/arch/engine-kit.json` (top 40 lines and one `files` row).

## 1. Why this exists

Owner: improve one game and the others improve too. Today one part crosses one way with a tool that knows only that part. This step writes the shared list, the one vendor tool and the checks, in Studio, with the existing Shoal Core as the only row. It changes no game.

## 2. Scope (exact files)

**New:** `docs/reuse/shared-parts.json`, `docs/reuse/shared-parts.schema.json`, `tools/bridge/vendor.mjs`, `tools/bridge/check.mjs`, `docs/reuse/BRIDGE.md` (one page: how to add a part, how to move a pin, how a `behind` note is written), `ts/tests/test_bridge_registry.ts`, `ts/tests/test_bridge_vendor.ts`.

**Edited:** `docs/ENGINE_KIT_PROVENANCE_SHOAL_CORE.md` (one row for the tool and registry); `ts/package.json` (script `check:bridge`).

## 3. The work

1. **Schema.** The row shape in ADR-039 section 2.1: id, kind, home, path, entry, version, api, contract, golden (path and sha256), shape, adapters, users (2d and 3d, each with game id and pinned commit and an optional dated `behind` with reason). Closed lists for `kind`, `home`, `shape` (ADR-029).
2. **Row 1: `shoal-core`.** Home studio, path `ts/src/engine/kit/shoalCore`, entry `index.ts`, api 1, contract `docs/SHOAL_CORE_CONTRACT.md`, golden `ts/tests/golden/shoal_core_golden.json` with its real sha256, users 2d `shoal_demake` only if its game exists on `main` (otherwise empty), users 3d `shoal-evolve` with the pin read from the real `PROVENANCE.json` on ElderIchor `integrate/next` (read it with `gh api`; if not readable, put the pin from the quoted file in this repo's provenance doc and say so).
3. **`vendor.mjs`.** Generalises `vendor-core.mjs`: `node tools/bridge/vendor.mjs <part id> <built file> --commit <sha> --reason "<why>"` writes the vendored file with a two-line header and a record in the same JSON shape. Flags `--out <dir>`, `--check` (verify only). Writes nothing but those two files. Refuses without a reason.
4. **`check.mjs`.** Four offline checks: (a) sha256 of each vendored file equals its record; (b) the golden file's sha256 equals the registry; (c) each `users` entry matches real imports or records in this repo; (d) a pin that differs from the registry's current version needs a dated `behind` note. Exit 1 with one line per failure.
5. **Prove each can fail.** In scratch edits never committed: change a byte of a golden, a pin, a `users` id; show each check fail; restore with `git checkout -- <path>`.
6. **Tests.** `test_bridge_registry.ts` validates the file against the schema and that every `path` exists; `test_bridge_vendor.ts` vendors a tiny fixture into a temp directory and checks the record and header, and that `--check` catches a changed byte.
7. **No behaviour change.** Nothing under `ts/src/games`, `shoalCore` or the golden changes.

## 4. What NOT to do

No ElderIchor edits (its pointer-only change is a later directive in that repo). No second part yet. No network call in `check.mjs`. No weekly job yet. No change to `docs/children.json` or `ts/src/games/registry.ts`.

## 5. Verification

`cd ts && npx vitest run test_bridge_registry.ts test_bridge_vendor.ts test_kit_shoalCore_golden.ts test_kit_shoalCore_bundle.ts test_kit_private_terms.ts` then `node tools/bridge/check.mjs`. Paste real tails and the three failure outputs from step 5.

## 6. Rules for this run

Same as the Shoal Demake 1 directive, section 6: non-interactive, one simple command per call except the lines above, directive branch only, never push or deploy, files under 600 lines, new-file markers, Status to `Review`.

## 7. Completion criteria

(a) `shared-parts.json` validates and has the Shoal Core row; (b) `vendor.mjs` reproduces ElderIchor's `PROVENANCE.json` shape; (c) the four checks pass and each is shown to fail; (d) section 5 passes; (e) committed, not pushed.

## 8. Report

Findings first (files, the row, how the pin was read), real output tails, the three failure proofs, one recommended action per open item, and that nothing was pushed.

## Forbidden Actions

Pushing, deploying, touching main, ElderIchor, the site repo, `examples/`, any `dist*` directory, game code.

## Required from User

Queue it. After Review: a matching pointer directive in ElderIchor (`bridge` field in `engine-kit.json`, `kit-check` rule, vendored registry) is the next step.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | - |
| Branch | directive/bridge-registry-1-shared-parts |
| Base branch | main |
