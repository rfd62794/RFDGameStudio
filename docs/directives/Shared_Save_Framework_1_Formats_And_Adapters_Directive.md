# Shared Save Framework 1: one save envelope and one storage contract, TS and Lua parity (layers 1 and 2)

**Depends on:** PR #302 (`directive/studio-game-framework`, adds `engine/framework/save.lua` and its tests in `tests/test_framework_core.py`) merged to main first. If `engine/framework/save.lua` is not on main when you start, STOP and write why in the Status row.

**Read first:** `docs/superpowers/specs/2026-11-29-shared-save-framework-design.md` (all), `ts/src/engine/shared/persistence.ts`, `ts/src/engine/shared/saveNamespace.ts`, `ts/src/engine/shared/saveMigrations.ts`, `engine/framework/save.lua`, the save tests in `tests/test_framework_core.py` (the `backend` fixture and `lua_json` helper from `tests/_framework_helpers.py`), `ts/tests/test_shared_persistence.ts`, `docs/adr/ADR-025-shared-core-many-hosts.md`.

## 1. Why this exists

Three save formats exist (raw or `{v,data}` in TS, `rfdsave` in Lua, a third planned in ElderIchor). This step makes ONE documented envelope with identical fixtures passing in TS and Lua, and one injected-IO storage contract with browser, file and memory adapters, without touching any game or changing how existing saves load. Layers 3 to 5 (ownership, sync, privacy) are NOT in this directive.

## 2. Scope

New files (exact names):
1. `ts/src/engine/shared/saveEnvelope.ts` <!-- new -->: `adler32(text)` over UTF-8 bytes; `packSave(version, state): string`; `unpackSave(text, currentVersion, registry?)` returning `{ ok: true, state, fromVersion } | { ok: false, reason }` with the same reason strings as `save.lua` (`save.lua:36-54`: "not a save file", "save failed its checksum", "save is from a newer version (n)", "no migration from version n to n+1", and the others); and `readAnySave(text, currentVersion, registry?)` accepting the `rfdsave` envelope, then legacy `{v, data}`, then raw JSON. Never throws.
2. `ts/src/engine/shared/storeIo.ts` <!-- new -->: the `StoreIO` type (`read`, `write`, `remove`, `list`) exactly as in design section 5, and `createMemoryStoreIO()`.
3. `ts/src/engine/shared/storeIoBrowser.ts` <!-- new -->: `createBrowserStoreIO(storage)` over an injected `Storage`-shaped object; never touches the global `localStorage`; reads never throw.
4. `ts/src/engine/shared/storeIoFile.ts` <!-- new -->: `createFileStoreIO(fsLike, root)` with injected `readFile`, `writeFile`, `rename`, `unlink`, `readdir`, `copyFile`; writes `<name>.tmp` then renames; an unreadable envelope is copied aside to `<name>.bad-<n>` and read as `null`; no import of `node:fs`.
5. `ts/src/engine/shared/saveStore.ts` <!-- new -->: `createSaveStore(io, gameId, version, registry?)` giving `load(slot)`, `save(slot, state)`, `clear(slot)`, `list()`; keys from `saveKey` in `saveNamespace.ts`; a newer-version save is never overwritten; a failed migration never writes.
6. Fixtures `tests/fixtures/save/*.save` and `tests/fixtures/save/*.expect.json` <!-- new -->, cases listed in design section 6, including the pinned `Wikipedia` checksum 300286872 and a unicode payload. Write the `.save` files once from the Lua `pack` output (not hand-typed) and commit them; mark legacy and raw cases `"ts_only": true` in the expect file.
7. Tests (written first, watched failing): `ts/tests/test_save_envelope.ts` <!-- new -->, `ts/tests/test_save_store_adapters.ts` <!-- new -->, `tests/test_save_fixtures_lua.py` <!-- new -->.

Do NOT edit `persistence.ts`, `saveNamespace.ts`, `saveMigrations.ts`, `engine/framework/save.lua`, or any file under `ts/src/games/` or `games/`. If a fixture reveals a Lua bug, STOP and report.

## 3. Acceptance tests (names)

`ts/tests/test_save_envelope.ts`:
- `adler32 matches the pinned Wikipedia value 300286872`
- `adler32 hashes UTF-8 bytes, not UTF-16 units`
- `packSave then unpackSave round trips state`
- `unpackSave migrates v1 to v2 through a registry and reports fromVersion`
- `unpackSave refuses: not json, wrong magic, incomplete, bad checksum, newer version, missing migration`
- `every tests/fixtures/save fixture gives its expected outcome` (iterates the directory)
- `readAnySave loads legacy {v,data} and raw JSON unchanged` (shapes as written by `writeSave`)
- `unpackSave never throws on garbage input`

`ts/tests/test_save_store_adapters.ts`:
- `memory adapter read write remove list`
- `browser adapter uses only the injected storage and survives a throwing storage`
- `file adapter writes tmp then renames`
- `file adapter failed rename leaves the previous file whole`
- `file adapter sets an unreadable file aside and reads null`
- `saveStore never overwrites a newer-version save`
- `saveStore failed migration writes nothing`
- `saveStore keys follow saveKey and reject bad game ids`
- `nothing written contains a non-allowlisted field name` (scans fixtures and adapter output against the allowlist `magic`, `version`, `check`, `payload`)

`tests/test_save_fixtures_lua.py`: `test_fixture_matches_expectation[<name>]`, parametrised over `tests/fixtures/save` and run on every backend of the existing `backend` fixture (lua53, lua54, fengari), skipping `ts_only` cases. Any subprocess uses `sys.executable`, never bare `python`.

## 4. What NOT to do

- No game, no `loadSave` caller, no stored key changes; no cookies, accounts, sync UI or privacy screens; no new dependency; no `node:fs` or global `localStorage` in the `shared/` modules; no file over 200 lines (split instead); nothing stored beyond the envelope fields.
- Do not run the whole test suite.

## 5. Verification (does NOT run the whole suite)

Notes: `python` on PATH is only the Windows Store stub, so use `uv run` or the project interpreter, and tests that spawn a process use `sys.executable`. A fresh worktree has no generated files; before the TS run do the prep steps of the `scripts/check.ps1` sequence only: `uv sync --frozen`, then `npm ci` in `ts/` if `ts/node_modules` is missing, then `uv run --no-sync python -m studio_mcp.game_metadata` (writes the game-metadata JSON the TS tests read).

```text
cd ts && npx vitest run test_save_envelope.ts test_save_store_adapters.ts test_shared_persistence.ts
cd ts && npx tsc --noEmit
uv run --no-sync python -m pytest -q tests/test_save_fixtures_lua.py tests/test_framework_core.py -k save
```

Expected: both new TS files pass (at least 17 tests), `test_shared_persistence.ts` unchanged and green, `tsc` no new errors, Lua fixtures pass on all three backends. `git diff --stat origin/main` lists only the new files named in section 2.

## Completion criteria

- [ ] All files in section 2 exist, nothing else changed.
- [ ] Tests were red first; real tails of the three commands pasted.
- [ ] The same fixtures pass in TS and Lua (fixture count and backends stated).
- [ ] `test_shared_persistence.ts` green, proving legacy saves load unchanged.
- [ ] Status row set to Review.

## Required from User

none. Design questions Q2 and Q4 stay open; this step does not depend on them.

<!-- queue:start -->
## Queue

| Field | Value |
|---|---|
| Status | Draft |
| Assigned to | - |
| Branch | - |
| Base branch | - |

**Status log**
- 2026-11-29 · claude · none → Draft — Robert's Shared Reusable Save Data Framework request; layers 1 and 2 only
<!-- queue:end -->
